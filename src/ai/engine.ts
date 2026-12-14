/**
 * Simulated assistant. No model is called: intents are matched locally and every figure is
 * computed from the live mock state. Commands only ever produce a draft; `execute` runs
 * after the owner confirms.
 */
import { OFFERS, VAT_CATEGORIES } from '@/data/seed';
import type { ActionDraft, AppState, Block, ChatMsg, CompanyId, Currency, Party, Product, User } from '@/data/types';
import { addDays, compact, date, FX, money, plural, TODAY, toGBP, convert } from '@/lib/format';
import {
  creditRows, dealProfit, dealTitle, docOutstanding, intercompanyBalance, mismatches, monthly, overdueDays, overdueDocs, partyName, performance, priceHistory,
  productById, profitTotal, purchaseTotal, receivableDocs, salesTotal, soldUnits, stockRows, stockTotals, sumOutstanding, totalCash, traders,
} from '@/store/selectors';
import { act, bankFor, getState } from '@/store/store';

export type Reply = Pick<ChatMsg, 'text' | 'block' | 'draft'>;

/* ───────── entity matching ───────── */
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const STOP = new Set(['ltd', 'bv', 'gmbh', 'fze', 'ab', 'group', 'mobile', 'tech', 'trading', 'supply', 'the']);

function findParty(s: AppState, q: string, kind?: Party['kind']): Party | undefined {
  const text = ` ${norm(q)} `;
  const list = s.parties.filter((p) => !kind || p.kind === kind);
  return list.find((p) => text.includes(` ${norm(p.name)} `))
    ?? list.find((p) => norm(p.name).split(' ').filter((w) => !STOP.has(w) && w.length > 2).some((w) => text.includes(` ${w} `)));
}
function findUser(s: AppState, q: string): User | undefined {
  const text = ` ${norm(q)} `;
  return s.users.find((u) => u.role !== 'owner' && text.includes(` ${norm(u.name.split(' ')[0])} `));
}
const ALIASES: [RegExp, string][] = [
  [/17 pro/, 'p_17pro'], [/iphone 17|\b17\b/, 'p_17'], [/iphone 16|\b16\b/, 'p_16'], [/s26|ultra/, 'p_s26'], [/a56/, 'p_a56'], [/pixel/, 'p_pixel'],
  [/redmi/, 'p_redmi'], [/airpods?/, 'p_airpods'], [/ipad/, 'p_ipad'], [/galaxy tab|\btab\b/, 'p_tab'], [/watch/, 'p_watch'], [/macbook/, 'p_mba'], [/iphone/, 'p_17'], [/samsung|galaxy/, 'p_a56'],
];
function findProduct(s: AppState, q: string): Product | undefined {
  const id = ALIASES.find(([re]) => re.test(norm(q)))?.[1];
  return id ? productById(s, id) : undefined;
}
const findQty = (q: string) => {
  const m = norm(q.replace(/(\d),(\d{3})/g, '$1$2')).match(/(\d+) (?:units?|pcs|pieces|x\b)/) ?? q.match(/(?:for|of|x)\s*(\d{2,5})\b/i);
  return m ? Number(m[1]) : undefined;
};
const coOf = (q: string): CompanyId | undefined => (/\b(uk|london|british)\b/.test(norm(q)) ? 'UK' : /\b(nl|netherlands|dutch|rotterdam)\b/.test(norm(q)) ? 'NL' : undefined);
const gbp = (n: number) => money(n);
const thisMonth = () => TODAY.toISOString().slice(0, 7);

/* ───────── briefing & insights ───────── */
export function briefing(s: AppState) {
  const overdue = overdueDocs(s, s.scope);
  const pending = s.deals.filter((d) => d.status === 'pending' && (s.scope === 'ALL' || d.company === s.scope));
  const opportunities = purchaseOpportunities(s);
  const slow = stockRows(s).filter((r) => r.slow);
  return {
    overdue, pending, opportunities, slow,
    text: `You have ${plural(overdue.length, 'overdue client payment')}, ${opportunities.length} ${opportunities.length === 1 ? 'opportunity' : 'opportunities'} to buy stock below your historical price and ${plural(pending.length, 'deal')} awaiting approval.`,
  };
}
export function averageCost(s: AppState, productId: string) {
  const h = priceHistory(s, productId).slice(0, 6);
  const qty = h.reduce((a, x) => a + x.qty, 0);
  return qty ? h.reduce((a, x) => a + x.price * x.qty, 0) / qty : productById(s, productId).cost;
}
export function purchaseOpportunities(s: AppState) {
  return ['p_a56', 'p_airpods'].map((id) => {
    const offer = OFFERS.filter((o) => o.productId === id).sort((a, b) => a.price - b.price)[0];
    const reference = productById(s, id).cost + 4;
    return { product: productById(s, id), offer, reference, saving: reference - offer.price };
  }).filter((o) => o.saving > 0);
}
/** Previous price paid for a product (GBP). */
export const lastPrice = (s: AppState, productId: string) => (productId === 'p_a56' ? 215 : priceHistory(s, productId)[0]?.price ?? productById(s, productId).cost);

export function recommendation(s: AppState, productId: string, offerPrice?: number) {
  const p = productById(s, productId);
  const offer = offerPrice ?? OFFERS.filter((o) => o.productId === productId).sort((a, b) => a.price - b.price)[0]?.price ?? p.cost;
  const prev = lastPrice(s, productId);
  const row = stockRows(s, 'ALL').find((r) => r.product.id === productId)!;
  const monthlyDemand = Math.max(8, Math.round(row.sold60 / 2));
  const qty = Math.max(0, Math.ceil((monthlyDemand * 2 - row.available - row.transit) / 10) * 10);
  const cheapest = priceHistory(s, productId).reduce((m, x) => Math.min(m, x.price), prev);
  const good = offer < prev;
  const text = `Your previous purchase price was £${prev}. The current supplier is offering £${offer}. Based on historical purchasing data, this ${good ? 'appears to be a favourable opportunity' : 'is not a favourable price — consider negotiating or waiting'}.`;
  return { offer, prev, cheapest, good, qty, monthlyDemand, row, text, margin: ((p.price - offer) / p.price) * 100 };
}

export function demandForecast(s: AppState) {
  return s.products.map((p) => {
    const recent = soldUnits(s, p.id, 60);
    const earlier = soldUnits(s, p.id, 120) - recent;
    const trend = earlier ? (recent - earlier) / earlier : recent ? 0.2 : 0;
    return { product: p, next30: Math.round((recent / 2) * (1 + Math.max(-0.3, Math.min(0.3, trend / 2)))), trend };
  }).sort((a, b) => b.next30 - a.next30);
}

/* ───────── drafts ───────── */
function piDraft(s: AppState, q: string): Reply {
  const client = findParty(s, q, 'client');
  if (!client) return { text: 'Which client is this proforma for?', block: { chips: s.parties.filter((p) => p.kind === 'client').slice(0, 5).map((c) => ({ label: c.name, prompt: `Create a proforma invoice for ${c.name}` })) } };
  const product = findProduct(s, q) ?? productById(s, 'p_17pro');
  const qty = findQty(q) ?? 100;
  const company = client.company;
  const currency: Currency = company === 'NL' ? 'EUR' : 'GBP';
  const price = Math.round(product.price / FX[currency]);
  const vatCategory = company === 'NL' ? 'EU supply — reverse charge' : client.country === 'United Kingdom' ? 'Reverse charge (domestic)' : 'Zero-rated export';
  const available = stockRows(s, company).find((r) => r.product.id === product.id)?.available ?? 0;
  return {
    text: `I've prepared the proforma invoice. ${available < qty ? `Note: only ${available} units are free in ${s.companies[company].short}, so this would need a purchase.` : `${available} units are free in ${s.companies[company].short}.`} Nothing is saved until you confirm.`,
    draft: { kind: 'pi', title: 'Proforma invoice', status: 'pending', payload: { clientId: client.id, company, productId: product.id, qty, price, currency, vatCategory, terms: s.companies[company].terms } },
  };
}
function poDraft(s: AppState, q: string): Reply {
  const product = findProduct(s, q) ?? productById(s, 'p_a56');
  const named = findParty(s, q, 'supplier');
  const offer = OFFERS.filter((o) => o.productId === product.id && (!named || o.supplierId === named.id)).sort((a, b) => (/latest/.test(q) ? b.at.localeCompare(a.at) : a.price - b.price))[0];
  const supplier = named ?? s.parties.find((p) => p.id === offer?.supplierId) ?? s.parties.find((p) => p.kind === 'supplier')!;
  const rec = recommendation(s, product.id, offer?.price);
  const qty = findQty(q) ?? Math.max(50, rec.qty);
  return {
    text: `Draft purchase order ready, based on ${supplier.name}'s current offer. ${rec.text}`,
    draft: { kind: 'po', title: 'Purchase order', status: 'pending', payload: { supplierId: supplier.id, company: supplier.company, productId: product.id, qty, price: offer?.price ?? product.cost, currency: 'GBP', terms: 'Net 7' } },
  };
}
function emailDraft(s: AppState, q: string, kind: string): Reply {
  const client = findParty(s, q, 'client');
  const stageFor = kind === 'Payment reminder' ? undefined : s.deals.find((d) => d.status === 'active' && d.clientId && (!client || d.clientId === client.id));
  const deal = stageFor ?? s.deals.find((d) => d.clientId === client?.id) ?? s.deals.find((d) => d.status === 'active' && d.clientId)!;
  const to = client ?? s.parties.find((p) => p.id === deal.clientId)!;
  const t = s.settings.templates[kind];
  const owed = sumOutstanding(receivableDocs({ ...s, role: 'owner' }, 'ALL').filter((d) => d.partyId === to.id));
  const fill = (x: string) => x.replace(/{deal}/g, deal.ref).replace(/{contact}/g, to.contact.split(' ')[0]).replace(/{products}/g, deal.lines.map((l) => `${l.qty} × ${productById(s, l.productId).model}`).join(', '))
    .replace(/{company}/g, s.companies[deal.company].name).replace(/{amount}/g, gbp(owed));
  return {
    text: `I've drafted the ${kind.toLowerCase()} from your template. Review it before it goes out.`,
    draft: { kind: 'email', title: kind, status: 'pending', payload: { kind, partyId: to.id, to: to.email, dealId: deal.id, subject: fill(t.subject), body: fill(t.body) } },
  };
}
function taskDraft(s: AppState, q: string): Reply {
  const user = findUser(s, q) ?? (/purchas|supplier|admin|operations/.test(norm(q)) ? s.users.find((u) => u.id === 'u_priya')! : undefined);
  if (!user) return { text: 'Who should receive this instruction?', block: { chips: s.users.filter((u) => u.role !== 'owner').map((u) => ({ label: u.name.split(' ')[0], prompt: `Tell ${u.name.split(' ')[0]} to ${q.replace(/^.*?\bto\b\s*/i, '') || 'follow up'}` })) } };
  const body = q.replace(/^(please\s+)?(tell|ask|remind|message|instruct)\s+(the\s+)?([a-z]+\s+team|[a-z]+)\s+(to\s+)?/i, '').replace(/\s+(today|tomorrow|this week|next week)\.?$/i, '').replace(/\.$/, '');
  const due = /today/.test(norm(q)) ? 0 : /next week/.test(norm(q)) ? 7 : /this week/.test(norm(q)) ? 3 : 1;
  const related = findParty(s, q)?.name ?? q.match(/TVD-D-\d+/i)?.[0] ?? '';
  const team = /team/.test(norm(q));
  return {
    text: `Here's the instruction for ${team ? 'the purchase team' : user.name.split(' ')[0]}. Edit anything before sending.`,
    draft: { kind: 'task', title: 'Team instruction', status: 'pending', payload: { assigneeId: user.id, who: team ? 'Purchase team (Sameer Shah)' : user.name, title: body.charAt(0).toUpperCase() + body.slice(1), priority: /urgent|asap|today/.test(norm(q)) ? 'High' : 'Normal', due: addDays(TODAY, due), related } },
  };
}
function assignDraft(s: AppState, q: string): Reply {
  const target = findUser(s, q);
  const client = findParty(s, q, 'client') ?? (/this client/.test(norm(q)) ? lastMentionedClient(s) : undefined);
  if (!client) return { text: 'Which client should I move?', block: { chips: s.parties.filter((p) => p.kind === 'client').slice(0, 6).map((c) => ({ label: c.name, prompt: `Assign ${c.name} to ${target?.name.split(' ')[0] ?? 'Dhruv'}` })) } };
  if (!target) return { text: `Who should take over ${client.name}?`, block: { chips: traders(s).map((u) => ({ label: u.name.split(' ')[0], prompt: `Assign ${client.name} to ${u.name.split(' ')[0]}` })) } };
  return {
    text: `Ready to reassign ${client.name}. The current owner loses access immediately once you confirm.`,
    draft: { kind: 'assign', title: 'Client reassignment', status: 'pending', payload: { clientId: client.id, fromId: client.ownerId, userId: target.id } },
  };
}
function lastMentionedClient(s: AppState) {
  for (let i = s.chat.length - 1; i >= 0; i--) { const c = findParty(s, s.chat[i].text, 'client'); if (c) return c; }
  return undefined;
}
function creditDraft(s: AppState, q: string): Reply {
  const ref = q.match(/TVD(NL)?-INV-\d+/i)?.[0]?.toUpperCase();
  const client = findParty(s, q, 'client') ?? lastMentionedClient(s);
  const invoices = s.docs.filter((d) => d.type === 'INV' && !d.partyId.startsWith('ic_'));
  const inv = invoices.find((d) => d.ref === ref) ?? invoices.find((d) => d.partyId === client?.id && docOutstanding(d) > 0) ?? invoices.find((d) => docOutstanding(d) > 0)!;
  const qty = findQty(q) ?? 2;
  return {
    text: `Credit note prepared against ${inv.ref} for ${partyName(s, inv.partyId)}. Choose whether the goods return to stock.`,
    draft: { kind: 'credit', title: 'Credit note', status: 'pending', payload: { invoiceId: inv.id, qty, price: inv.lines[0].price, reason: 'Units returned damaged', stockEffect: true } },
  };
}

/* ───────── answers ───────── */
export function answer(input: string): Reply {
  const s = getState();
  const q = norm(input);
  const company = coOf(input);
  const has = (re: RegExp) => re.test(q);

  // Commands first — they must never be mistaken for questions.
  if (has(/proforma|\bpi\b/) && has(/create|draft|prepare|make|raise/)) return piDraft(s, input);
  if (has(/purchase order|\bpo\b/) && has(/create|draft|prepare|make|raise/)) return poDraft(s, input);
  if (has(/credit note/)) return creditDraft(s, input);
  if (has(/arrival/) && has(/send|notify|notification|tell|email/)) return emailDraft(s, input, 'Arrival alert');
  if (has(/shipping/) && has(/send|alert|notify/)) return emailDraft(s, input, 'Shipping alert');
  if (has(/pre ?alert/)) return emailDraft(s, input, 'Pre-alert');
  if (has(/(payment )?reminder|chase|dunning/) && findParty(s, input, 'client') && !findUser(s, input)) return emailDraft(s, input, 'Payment reminder');
  if (has(/reminder/) && has(/pending approval|approvals/)) {
    const pending = s.deals.filter((d) => d.status === 'pending');
    const who = [...new Set(['u_priya', ...pending.map((d) => d.employeeId)])];
    return {
      text: `${plural(pending.length, 'approval')} outstanding. This sends a reminder task to ${who.length} ${who.length === 1 ? 'person' : 'people'}.`,
      draft: { kind: 'reminder', title: 'Approval reminder', status: 'pending', payload: { userIds: who, message: `Please clear pending approvals: ${pending.map((d) => d.ref).join(', ')}` } },
    };
  }
  if (has(/\b(assign|reassign|move|transfer)\b/) && (has(/client/) || findParty(s, input, 'client'))) return assignDraft(s, input);
  if (has(/^(please )?(tell|ask|instruct|message|remind)\b/)) return taskDraft(s, input);
  if (has(/report/) && has(/generate|make|create|prepare|export/)) {
    const m = monthly(s, { scope: company ?? 'ALL' }).slice(-1)[0];
    return {
      text: "This month's sales report is assembled. Confirm to publish it to the document centre.",
      draft: { kind: 'report', title: 'Sales report · November 2026', status: 'pending', payload: { scope: company ?? 'ALL', report: 'Sales', sales: m.sales, purchases: m.purchases, profit: m.profit, format: has(/excel/) ? 'Excel' : 'PDF' } },
    };
  }

  // Questions.
  if (has(/compare/) && has(/purchase|last three|price/) ) {
    const p = findProduct(s, input) ?? productById(s, 'p_a56');
    const h = priceHistory(s, p.id).slice(0, 3);
    return {
      text: `The last ${h.length} purchases of ${p.model}:`,
      block: { bars: h.map((x) => ({ label: `${date(x.at)} · ${partyName(s, x.supplierId)}`, value: x.price, display: `£${x.price} × ${x.qty}` })), chips: [{ label: 'Open purchase check', route: `/purchases/check?product=${p.id}` }, { label: 'Find cheaper suppliers', prompt: `Find suppliers who offered ${p.model} at a lower price` }] },
    };
  }
  if (has(/lower price|cheaper|best (historical )?pric|which supplier|supplier.*price/)) {
    const p = findProduct(s, input) ?? productById(s, 'p_a56');
    const prev = lastPrice(s, p.id);
    const offers = OFFERS.filter((o) => o.productId === p.id).sort((a, b) => a.price - b.price);
    const lower = offers.filter((o) => o.price < prev);
    const best = priceHistory(s, p.id).sort((a, b) => a.price - b.price)[0];
    return {
      text: `${p.model}: you last paid £${prev}. ${lower.length ? `${plural(lower.length, 'supplier')} currently quote${lower.length === 1 ? 's' : ''} less.` : 'No current offer beats that.'}${best ? ` Your best historical price was £${best.price} from ${partyName(s, best.supplierId)}.` : ''}`,
      block: { rows: offers.map((o) => ({ title: partyName(s, o.supplierId), sub: `${o.qty} units · reliability ${s.parties.find((x) => x.id === o.supplierId)!.reliability}/100`, value: `£${o.price}`, tone: o.price < prev ? 'good' : undefined })), chips: [{ label: 'Draft PO', prompt: `Draft a purchase order for ${p.model}` }, { label: 'Purchase check', route: `/purchases/check?product=${p.id}` }] },
    };
  }
  if (has(/overdue|late payment|outstanding.*(client|payment)|all outstanding/)) {
    const docs = (has(/overdue|late/) ? overdueDocs(s, company ?? 'ALL') : receivableDocs(s, company ?? 'ALL')).slice(0, 8);
    return {
      text: `${plural(docs.length, has(/overdue|late/) ? 'overdue invoice' : 'open invoice')}${company ? ` for TVD ${company}` : ''}, totalling ${gbp(sumOutstanding(docs))}.`,
      block: { rows: docs.map((d) => ({ title: partyName(s, d.partyId), sub: `${d.ref}${overdueDays(d) ? ` · ${overdueDays(d)} days late` : ` · due ${date(d.due)}`}`, value: money(docOutstanding(d), d.currency), route: `/doc/${d.id}`, tone: overdueDays(d) > 30 ? 'bad' : overdueDays(d) ? 'warn' : undefined })), chips: docs[0] ? [{ label: 'Draft reminder', prompt: `Send a payment reminder to ${partyName(s, docs[0].partyId)}` }, { label: 'Credit control', route: '/clients' }] : [] },
    };
  }
  if (has(/outstanding|receivable|owed/)) {
    const c = company ?? 'ALL';
    const docs = receivableDocs(s, c);
    return {
      text: `Total outstanding${company ? ` for TVD ${company}` : ''} is ${gbp(sumOutstanding(docs))} across ${plural(docs.length, 'invoice')}.`,
      block: { stats: [{ label: 'Outstanding', value: compact(sumOutstanding(docs)) }, { label: 'Of which overdue', value: compact(sumOutstanding(overdueDocs(s, c))), tone: 'bad' }, { label: 'Cash in bank', value: compact(totalCash(s, c)), tone: 'good' }], chips: [{ label: 'Show invoices', prompt: `Show overdue payments${company ? ` for ${company}` : ''}` }, { label: 'Open finance', route: '/finance' }] },
    };
  }
  if (has(/compare/) || (has(/\buk\b/) && has(/\bnl\b/))) {
    const row = (c: CompanyId) => ({ sales: salesTotal(s, { scope: c }), profit: profitTotal(s, { scope: c }), owed: sumOutstanding(receivableDocs(s, c)), stock: stockTotals(stockRows(s, c)).value });
    const uk = row('UK'), nl = row('NL');
    return {
      text: `TVD UK generates ${Math.round((uk.sales / (uk.sales + nl.sales)) * 100)}% of sales. NL converts at ${((nl.profit / nl.sales) * 100).toFixed(1)}% margin against ${((uk.profit / uk.sales) * 100).toFixed(1)}% in the UK. Intercompany: ${intercompanyBalance(s) >= 0 ? 'NL owes UK' : 'UK owes NL'} ${gbp(Math.abs(intercompanyBalance(s)))}.`,
      block: { rows: ([['Sales, 8 months', uk.sales, nl.sales], ['Gross profit', uk.profit, nl.profit], ['Outstanding', uk.owed, nl.owed], ['Stock value', uk.stock, nl.stock]] as const).map(([t, a, b]) => ({ title: t, sub: `NL ${compact(b)}`, value: `UK ${compact(a)}` })), chips: [{ label: 'Open reports', route: '/reports' }, { label: 'Transfers', route: '/transfers' }] },
    };
  }
  if (has(/dependency|concentration|rely|reliant/)) {
    const rows = traders(s).map((u) => performance(s, u.id)).sort((a, b) => b.topShare - a.topShare);
    return {
      text: `${rows.filter((r) => r.dependency === 'Risky').length} salespeople are heavily dependent on a single client.`,
      block: { rows: rows.map((r) => ({ title: r.user.name, sub: `Largest: ${r.topClient ?? '—'}`, value: `${Math.round(r.topShare * 100)}% · ${r.dependency}`, tone: r.dependency === 'Risky' ? 'bad' : r.dependency === 'Watch' ? 'warn' : 'good', route: `/team/${r.user.id}` })) },
    };
  }
  if (has(/perform|best employee|sales team|top (sales|performer)|who.*(sold|performed)/)) {
    const month = has(/month/);
    const rows = traders(s).map((u) => performance(s, u.id, month ? 29 : 240)).sort((a, b) => b.profit - a.profit);
    return {
      text: `${rows[0].user.name} leads ${month ? 'this month' : 'over eight months'} with ${gbp(rows[0].profit)} gross profit on ${gbp(rows[0].sales)} of sales.`,
      block: { bars: rows.map((r) => ({ label: r.user.name, value: r.profit, display: compact(r.profit) })), chips: [{ label: 'Team overview', route: '/team' }, { label: 'Commission sheet', route: '/team/commission' }] },
    };
  }
  if (has(/slow|not selling|old stock|aging|ageing/)) {
    const rows = stockRows(s, company ?? 'ALL').filter((r) => r.qty > 0).sort((a, b) => b.age - a.age).slice(0, 4);
    return {
      text: `${plural(rows.filter((r) => r.slow).length, 'product')} older than 90 days. Releasing them would free about ${gbp(rows.filter((r) => r.slow).reduce((a, r) => a + r.value, 0))}.`,
      block: { rows: rows.map((r) => ({ title: r.product.model, sub: `${r.qty} units · ${r.sold60} sold in 60 days`, value: `${r.age} days`, tone: r.slow ? 'warn' : undefined, route: `/product/${r.product.id}` })), chips: [{ label: 'Offer to buyer groups', route: '/alerts/broadcast' }] },
    };
  }
  if (has(/low stock|running low|reorder/)) {
    const rows = stockRows(s, company ?? 'ALL').filter((r) => r.low);
    return { text: `${plural(rows.length, 'product')} below reorder level.`, block: { rows: rows.map((r) => ({ title: r.product.model, sub: `${r.transit} inbound`, value: `${r.available} free`, tone: 'warn', route: `/product/${r.product.id}` })) } };
  }
  if (has(/demand|forecast|predict/)) {
    const f = demandForecast(s).slice(0, 5);
    return { text: 'Projected 30-day demand from your last 120 days of sales:', block: { bars: f.map((x) => ({ label: x.product.model, value: x.next30, display: `${x.next30} units` })), chips: [{ label: 'All insights', route: '/ai/insights' }] } };
  }
  if (has(/price (discrepan|mismatch)|mismatch|discrepan/)) {
    return { text: 'I check prices across each PO, sales order and invoice.', block: { rows: mismatches(s).map((m) => ({ title: m.ref, sub: m.text, route: `/deal/${m.dealId}`, tone: 'warn' })) } };
  }
  if (has(/client risk|risky client|credit/)) {
    const rows = creditRows(s, 'ALL').filter((r) => r.status !== 'Healthy');
    return { text: `${plural(rows.length, 'client')} need watching.`, block: { rows: rows.map((r) => ({ title: r.client.name, sub: `${r.days} days overdue · ${Math.round(r.used * 100)}% of limit`, value: r.status, tone: r.status === 'Risk' ? 'bad' : 'warn', route: `/client/${r.client.id}` })) } };
  }
  if (has(/approv|pending/)) {
    const p = s.deals.filter((d) => d.status === 'pending');
    return { text: `${plural(p.length, 'deal')} waiting for you.`, block: { rows: p.map((d) => ({ title: dealTitle(s, d), sub: `${d.ref} · ${d.type.toUpperCase()}`, value: d.type === 'buy' ? undefined : money(dealProfit(d), d.currency) + ' profit', route: `/deal/${d.id}` })), chips: [{ label: 'Remind everyone', prompt: 'Send a reminder to everyone with pending approvals' }] } };
  }
  if (has(/sales|revenue|turnover/)) {
    const c = company ?? 'ALL';
    const m = monthly(s, { scope: c });
    const cur = m[m.length - 1], prev = m[m.length - 2];
    const month = has(/month/) || !has(/total|year/);
    const value = month ? cur.sales : salesTotal(s, { scope: c });
    return {
      text: month ? `Sales for November so far are ${gbp(value)}, ${cur.sales >= prev.sales ? 'ahead of' : 'behind'} October's ${gbp(prev.sales)}.` : `Total sales over eight months are ${gbp(value)}.`,
      block: { stats: [{ label: 'This month', value: compact(cur.sales) }, { label: 'Purchases', value: compact(cur.purchases) }, { label: 'Gross profit', value: compact(cur.profit), tone: 'good' }], bars: m.slice(-4).map((x) => ({ label: x.label, value: x.sales, display: compact(x.sales) })), chips: [{ label: 'Generate report', prompt: "Generate this month's sales report" }, { label: 'Open reports', route: '/reports' }] },
    };
  }
  if (has(/profit|margin/)) {
    const best = s.deals.filter((d) => d.status !== 'cancelled' && d.type !== 'buy' && d.createdAt.startsWith(thisMonth())).sort((a, b) => toGBP(dealProfit(b), b.currency) - toGBP(dealProfit(a), a.currency)).slice(0, 4);
    return { text: `Gross profit over eight months: ${gbp(profitTotal(s, { scope: company ?? 'ALL' }))}. Strongest deals this month:`, block: { rows: best.map((d) => ({ title: dealTitle(s, d), sub: d.ref, value: money(dealProfit(d), d.currency), tone: 'good', route: `/deal/${d.id}` })) } };
  }
  if (has(/brief|good morning|today|what should/)) {
    const b = briefing(s);
    return { text: `Good morning. ${b.text}`, block: { rows: [...b.overdue.slice(0, 3).map((d) => ({ title: partyName(s, d.partyId), sub: `${overdueDays(d)} days overdue`, value: money(docOutstanding(d), d.currency), tone: 'bad' as const, route: `/doc/${d.id}` })), ...b.opportunities.map((o) => ({ title: o.product.model, sub: `Offer from ${partyName(s, o.offer.supplierId)}`, value: `£${o.offer.price}`, tone: 'good' as const, route: `/purchases/check?product=${o.product.id}` }))], chips: [{ label: 'Review approvals', prompt: 'Show pending approvals' }, { label: 'Slow stock', prompt: 'Which products are selling slowly?' }] } };
  }
  const client = findParty(s, input);
  if (client) {
    const owed = sumOutstanding(receivableDocs(s, 'ALL').filter((d) => d.partyId === client.id));
    const mem = s.memories.find((m) => m.subject === client.name);
    return { text: `${client.name} · ${client.country}.${mem ? ` From memory: ${mem.text}` : ''}`, block: { stats: [{ label: 'Outstanding', value: compact(owed) }, { label: client.kind === 'client' ? 'Credit limit' : 'Reliability', value: client.kind === 'client' ? compact(client.creditLimit) : `${client.reliability}` }], chips: [{ label: 'Open profile', route: `/client/${client.id}` }, ...(client.kind === 'client' ? [{ label: 'New proforma', prompt: `Create a proforma invoice for ${client.name}` }] : [])] } };
  }
  return {
    text: "I can answer questions about sales, payments, stock, suppliers and your team, or prepare documents and instructions. Try one of these.",
    block: { chips: ['What were our total sales this month?', 'Which clients have overdue payments?', 'Create a PI for ABC Trading for 100 units', 'Compare TVD UK and TVD NL', 'Tell Rahul to follow up with ABC Trading tomorrow'].map((p) => ({ label: p, prompt: p })) },
  };
}

export function ask(text: string, voice = false) {
  act.pushChat({ from: 'user', text, voice });
}
export function respond(text: string) {
  const r = answer(text);
  act.pushChat({ from: 'ai', ...r });
}

/** Runs a confirmed draft. Returns where the result can be reviewed. */
export function execute(msgId: string, d: ActionDraft) {
  const s = getState();
  const p = d.payload;
  let route: string | undefined;
  let done = '';
  if (d.kind === 'pi') {
    const product = productById(s, p.productId);
    const r = act.createPI({ company: p.company, clientId: p.clientId, currency: p.currency, lines: [{ productId: p.productId, qty: p.qty, buy: Math.round(product.cost / FX[p.currency as Currency]), sell: p.price }], vatCategory: p.vatCategory, terms: p.terms, submit: true });
    route = `/doc/${r.docId}`; done = 'Proforma saved and submitted for approval.';
  } else if (d.kind === 'po') {
    const r = act.createPO({ company: p.company, supplierId: p.supplierId, productId: p.productId, qty: p.qty, price: p.price, currency: p.currency, terms: p.terms, delivery: p.company === 'UK' ? 'London Heathrow' : 'Rotterdam', notes: 'Prepared by assistant', attachments: [] });
    route = `/doc/${r.docId}`; done = 'Purchase order issued and added to a new buying deal.';
  } else if (d.kind === 'email') {
    act.sendEmail({ kind: p.kind, to: p.to, subject: p.subject, body: p.body, dealId: p.dealId, attachments: [] });
    route = `/deal/${p.dealId}`; done = `Sent to ${p.to} (simulated) and saved on the deal.`;
  } else if (d.kind === 'task') {
    act.addTask({ assigneeId: p.assigneeId, title: p.title, priority: p.priority, due: p.due, related: p.related });
    route = '/tasks'; done = 'Task created and the notification sent.';
  } else if (d.kind === 'assign') {
    act.assignClient(p.clientId, p.userId);
    route = `/client/${p.clientId}`; done = 'Client reassigned. Access updated immediately.';
  } else if (d.kind === 'credit') {
    const id = act.createNote({ type: 'CN', invoiceId: p.invoiceId, qty: p.qty, price: p.price, reason: p.reason, stockEffect: p.stockEffect });
    route = `/doc/${id}`; done = p.stockEffect ? 'Credit note issued and units returned to stock.' : 'Credit note issued with no stock movement.';
  } else if (d.kind === 'reminder') {
    p.userIds.forEach((u: string) => act.addTask({ assigneeId: u, title: p.message, priority: 'High', due: addDays(TODAY, 0), related: 'Approvals' }));
    route = '/tasks'; done = `Reminder sent to ${p.userIds.length} ${p.userIds.length === 1 ? 'person' : 'people'}.`;
  } else if (d.kind === 'report') {
    act.logEvent('Generated report', `${p.report} · ${p.format}`);
    route = '/reports'; done = `Report generated as ${p.format} (simulated).`;
  }
  act.updateDraft(msgId, { status: 'confirmed', resultRoute: route });
  act.pushChat({ from: 'ai', text: done });
}

/** Human-readable fields for the action card. */
export function draftFields(s: AppState, d: ActionDraft): { rows: [string, string][]; total?: [string, string]; preview?: string } {
  const p = d.payload;
  const user = (id: string) => s.users.find((u) => u.id === id)?.name ?? '—';
  switch (d.kind) {
    case 'pi': case 'po': {
      const cur = p.currency as Currency;
      const net = p.qty * p.price;
      const rate = d.kind === 'pi' ? getState().settings.vat[p.vatCategory] ?? 0 : p.company === 'UK' ? 0.2 : 0;
      return {
        rows: [[d.kind === 'pi' ? 'Client' : 'Supplier', partyName(s, d.kind === 'pi' ? p.clientId : p.supplierId)], ['Company', s.companies[p.company as CompanyId].short], ['Product', productById(s, p.productId).model], ['Quantity', `${p.qty} units`], ['Unit price', money(p.price, cur, 2)], ['Currency', cur], ['VAT', d.kind === 'pi' ? p.vatCategory : rate ? 'Standard 20%' : 'EU reverse charge'], ['Terms', p.terms], ['Bank', s.banks.find((b) => b.id === bankFor(s, p.company, cur))!.name]],
        total: ['Total', money(net * (1 + rate), cur)],
      };
    }
    case 'email': return { rows: [['To', p.to], ['Client', partyName(s, p.partyId)], ['Deal', s.deals.find((x) => x.id === p.dealId)?.ref ?? '—'], ['Subject', p.subject]], preview: p.body };
    case 'task': return { rows: [['Employee', p.who ?? user(p.assigneeId)], ['Priority', p.priority], ['Deadline', date(p.due)], ['Related', p.related || '—']], preview: p.title };
    case 'assign': return { rows: [['Client', partyName(s, p.clientId)], ['From', user(p.fromId)], ['To', user(p.userId)]] };
    case 'credit': { const inv = s.docs.find((x) => x.id === p.invoiceId)!; return { rows: [['Invoice', inv.ref], ['Client', partyName(s, inv.partyId)], ['Quantity', `${p.qty} units`], ['Unit price', money(p.price, inv.currency, 2)], ['Stock effect', p.stockEffect ? 'Return to stock' : 'No stock movement'], ['Reason', p.reason]], total: ['Credit', money(p.qty * p.price * (1 + inv.vatRate), inv.currency)] }; }
    case 'reminder': return { rows: [['Recipients', p.userIds.map(user).join(', ')], ['Priority', 'High'], ['Deadline', 'Today']], preview: p.message };
    case 'report': return { rows: [['Report', p.report], ['Companies', p.scope === 'ALL' ? 'Combined, internal sales removed' : `TVD ${p.scope}`], ['Format', p.format], ['Purchases', money(p.purchases)], ['Gross profit', money(p.profit)]], total: ['Sales', money(p.sales)] };
  }
}
export { convert };
