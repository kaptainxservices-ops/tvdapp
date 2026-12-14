/**
 * The assistant's suggestions. Simulated: every suggestion is a rule over the live mock data, no model is called.
 * Each page tells the assistant where you are (`useAssistContext`), and the panel shows what matters there:
 * money you can save, risks to act on, ways to grow, and things waiting for you. At most a handful at once.
 */
import { useEffect, useSyncExternalStore } from 'react';

import { MERCER_MATCHES } from '@/data/mercer';
import { OFFERS } from '@/data/seed';
import type { AppState, CompanyId, Currency, Deal, Line } from '@/data/types';
import { compact, convert, daysAgo, date, FX, money, plural, toGBP } from '@/lib/format';
import { purchaseOpportunities } from '@/ai/engine';
import {
  canApprove, canSeeBanks, canSeeCost, canSeeProfit, compliance, docOutstanding, myClientIds, creditRows, dealBalance, dealMargin, dealProfit, dealTitle, dealValue, intercompanyBalance, me, overdueDays, overdueDocs,
  partyName, payableDocs, performance, priceHistory, productById, salesHistory, stockRows, sumOutstanding, traders, visibleDeals,
} from '@/store/selectors';
import { nextStage } from '@/store/store';
import { openReminder } from '@/components/remind';
import { STAGE_LABEL } from '@/data/seed';

export type Kind = 'save' | 'risk' | 'grow' | 'todo';
export interface Action { label: string; href?: string; prompt?: string; run?: () => void }
export interface Suggestion { id: string; kind: Kind; title: string; body: string; figure?: string; actions: Action[]; field?: 'supplier' | 'client' | 'price' | 'qty' | 'terms' }

/** What a deal looks like while it is being built (the deal builder publishes it). */
export interface DraftDeal { type: Deal['type']; company: CompanyId; currency: Currency; clientId?: string; supplierId?: string; lines: Line[]; terms: string }

export type Ctx =
  | { page: 'home' } | { page: 'deals' } | { page: 'deal'; id: string } | { page: 'new-deal'; draft: DraftDeal } | { page: 'mercer' }
  | { page: 'clients' } | { page: 'client'; id: string } | { page: 'stock' } | { page: 'documents' } | { page: 'money' } | { page: 'reports' } | { page: 'team' }
  | { page: 'tasks' } | { page: 'doc'; id: string } | { page: 'product'; id: string } | { page: 'other' };

/* ───────── where you are ───────── */
let current: Ctx = { page: 'other' };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
export function setAssistContext(c: Ctx) { current = c; emit(); }
export const useAssistCtx = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => current, () => current);
/** Pages call this so the assistant knows what you are looking at. */
export function useAssistContext(c: Ctx) {
  const key = JSON.stringify(c);
  useEffect(() => { setAssistContext(c); return () => { if (JSON.stringify(current) === key) setAssistContext({ page: 'other' }); }; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

/* ───────── building blocks ───────── */
const pct = (n: number) => `${n.toFixed(1)}%`;
/** A company's short name for a sentence: "Crescent", but "Van Dijk" rather than "Van". */
const PREFIX = /^(van|von|de|der|den|du|la|le|el|al|the)$/i;
export const short = (name: string) => { const w = name.split(' '); return PREFIX.test(w[0]) && w[1] ? `${w[0]} ${w[1]}` : w[0]; };

function overdue(s: AppState): Suggestion | null {
  if (s.role === 'employee') {
    const mine = overdueDocs({ ...s, role: 'owner' }, 'ALL').filter((d) => s.parties.find((p) => p.id === d.partyId)?.ownerId === me(s).id);
    if (!mine.length) return null;
    return { id: 'overdue-mine', kind: 'risk', title: `${plural(new Set(mine.map((d) => d.partyId)).size, 'of your clients')} paying late`, body: `${compact(sumOutstanding(mine))} is overdue. Late money lowers your commission, so a friendly nudge today helps.`, figure: compact(sumOutstanding(mine)), actions: [{ label: 'See who', href: '/collections' }] };
  }
  const docs = overdueDocs(s);
  if (!docs.length) return null;
  const clients = new Set(docs.map((d) => d.partyId)).size;
  const oldest = docs[0];
  return {
    id: 'overdue', kind: 'risk', title: `${compact(sumOutstanding(docs))} is overdue`, figure: compact(sumOutstanding(docs)),
    body: `${plural(clients, 'client')} ${clients === 1 ? 'is' : 'are'} late. ${partyName(s, oldest.partyId)} is the oldest at ${overdueDays(oldest)} days.`,
    actions: [{ label: 'Send reminders', href: '/collections' }, { label: `Open ${short(partyName(s, oldest.partyId))}`, href: `/client/${oldest.partyId}` }],
  };
}

function approvals(s: AppState): Suggestion | null {
  if (!canApprove(s)) return null;
  const p = visibleDeals(s).filter((d) => d.status === 'pending');
  if (!p.length) return null;
  const v = p.reduce((a, d) => a + toGBP(dealValue(d), d.currency), 0);
  return { id: 'approve', kind: 'todo', title: `${plural(p.length, 'deal')} waiting for you`, body: `Worth ${compact(v)} together. ${p[0].ref} for ${dealTitle(s, p[0])} is first in line.`, actions: [{ label: 'Review', href: `/deal/${p[0].id}` }, { label: 'All waiting', href: '/deals?tab=pending' }] };
}

function cheapBuys(s: AppState): Suggestion[] {
  return purchaseOpportunities(s).map((o) => {
    const sup = partyName(s, o.offer.supplierId);
    return {
      id: `buy-${o.product.id}`, kind: 'save' as const, title: `${o.product.model} is cheap this week`, figure: `−£${o.saving}`,
      body: `${sup} offers ${o.offer.qty} units at £${o.offer.price}, £${o.saving} under what you usually pay.`,
      actions: [{ label: 'Start a buying deal', href: `/deal/new?type=buy&supplier=${o.offer.supplierId}&product=${o.product.id}&buy=${o.offer.price}&qty=${Math.min(100, o.offer.qty)}` }, { label: 'Ask why', prompt: `Should I buy ${o.product.model} now?` }],
    };
  });
}

function slowStock(s: AppState): Suggestion | null {
  const slow = stockRows(s).filter((r) => r.slow);
  if (!slow.length) return null;
  const v = slow.reduce((a, r) => a + r.value, 0);
  const top = slow.sort((a, b) => b.value - a.value)[0];
  const buyers = salesHistory(s, top.product.id).map((x) => x.clientId).filter((c, i, a) => a.indexOf(c) === i).slice(0, 3);
  return {
    id: 'slow', kind: 'grow', title: `${compact(v)} sitting on the shelf`, figure: compact(v),
    body: `${plural(slow.length, 'model')} older than 90 days. ${top.product.model} is the biggest${buyers.length ? `; ${buyers.map((b) => short(partyName(s, b))).join(', ')} bought it before` : ''}.`,
    actions: [{ label: 'Offer to past buyers', href: buyers[0] ? `/pi/new?client=${buyers[0]}` : '/inventory' }, { label: 'See stock', href: '/inventory' }],
  };
}

function lowStock(s: AppState): Suggestion | null {
  const low = stockRows(s).filter((r) => r.low && r.sold60 > 0).sort((a, b) => b.sold60 - a.sold60)[0];
  if (!low) return null;
  const offer = OFFERS.filter((o) => o.productId === low.product.id).sort((a, b) => a.price - b.price)[0];
  return {
    id: `low-${low.product.id}`, kind: 'todo', title: `${low.product.model} is running low`, body: `${low.available} free, and you sold ${low.sold60} in 60 days.${offer ? ` Best offer: ${partyName(s, offer.supplierId)} at £${offer.price}.` : ''}`,
    actions: [offer ? { label: 'Reorder', href: `/deal/new?type=buy&supplier=${offer.supplierId}&product=${low.product.id}&buy=${offer.price}&qty=50` } : { label: 'Reorder', href: '/deal/new?type=buy' }],
  };
}

function mercerTop(s: AppState, n = 1): Suggestion[] {
  const profitOk = canSeeProfit(s);
  return [...MERCER_MATCHES].filter((m) => s.scope === 'ALL' || m.company === s.scope).sort((a, b) => (b.sell - b.buy) * b.qty - (a.sell - a.buy) * a.qty).slice(0, n).map((m) => ({
    id: `mercer-${m.id}`, kind: 'grow' as const, title: `${short(partyName(s, m.client))} wants ${m.qty} ${productById(s, m.product).model}`,
    figure: profitOk ? `+${compact((m.sell - m.buy) * m.qty)}` : undefined,
    body: `${partyName(s, m.supplier)} can supply at £${m.buy}; the buyer pays £${m.sell}.${profitOk ? ` ${pct(((m.sell - m.buy) / m.sell) * 100)} margin.` : ''} Match score ${m.score}.`,
    actions: [{ label: 'Open in Mercer', href: `/mercer?m=${m.id}` }],
  }));
}

/** On Mercer: buyers in open matches who already owe you overdue money. */
function matchRisks(s: AppState): Suggestion[] {
  const credit = creditRows({ ...s, role: 'owner' }, 'ALL');
  return MERCER_MATCHES.filter((m) => s.scope === 'ALL' || m.company === s.scope).flatMap((m) => {
    const c = credit.find((r) => r.client.id === m.client);
    if (!c?.overdue) return [];
    return [{
      id: `mrisk-${m.id}`, kind: 'risk' as const, title: `${short(c.client.name)} is ${c.days} days late on ${compact(c.overdue)}`,
      body: `Before you take their ${productById(s, m.product).model} match, ask for a deposit or for the old invoices to be paid.`,
      actions: [{ label: 'Open the match', href: `/mercer?m=${m.id}` }, { label: 'Their account', href: `/client/${m.client}` }],
    }];
  }).slice(0, 2);
}

/** Clients who usually order on a rhythm and have gone quiet. */
function quietClients(s: AppState, only?: string): Suggestion[] {
  const out: Suggestion[] = [];
  for (const c of s.parties.filter((p) => p.kind === 'client' && (!only || p.id === only))) {
    if (s.role === 'employee' && c.ownerId !== me(s).id) continue;
    const ds = s.deals.filter((d) => d.clientId === c.id && d.status !== 'cancelled').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    if (ds.length < 3) continue;
    const gaps = ds.slice(1).map((d, i) => daysAgo(ds[i].createdAt) - daysAgo(d.createdAt));
    const avg = Math.round(gaps.reduce((a, g) => a + g, 0) / gaps.length);
    const since = daysAgo(ds[ds.length - 1].createdAt);
    if (avg < 5 || since < avg * 1.3) continue;
    const fav = ds.flatMap((d) => d.lines).reduce<Record<string, number>>((m, l) => ({ ...m, [l.productId]: (m[l.productId] ?? 0) + l.qty }), {});
    const pid = Object.entries(fav).sort((a, b) => b[1] - a[1])[0]?.[0];
    const p = pid ? productById(s, pid) : undefined;
    const free = p ? stockRows(s, c.company).find((r) => r.product.id === p.id)?.available ?? 0 : 0;
    out.push({
      id: `quiet-${c.id}`, kind: 'grow', title: `${short(c.name)} usually orders every ${avg} days`,
      body: `Their last order was ${since} days ago.${p ? ` They buy ${p.model} most${free ? `, and you have ${free} free` : ''}.` : ''}`,
      actions: [{ label: 'Send a proforma', href: `/pi/new?client=${c.id}${p ? `&product=${p.id}` : ''}` }, ...(only ? [] : [{ label: 'Open client', href: `/client/${c.id}` }])],
    });
  }
  return out.slice(0, only ? 1 : 2);
}

function intercompany(s: AppState): Suggestion | null {
  if (s.role === 'employee') return null;
  const b = intercompanyBalance(s);
  if (Math.abs(b) < 5000) return null;
  return { id: 'ic', kind: 'todo', title: `${b > 0 ? 'TVD NL owes TVD UK' : 'TVD UK owes TVD NL'} ${compact(Math.abs(b))}`, body: 'From stock moved between the two companies. Settling keeps both sets of books clean.', actions: [{ label: 'Settle transfers', href: '/transfers' }] };
}

function toPay(s: AppState): Suggestion | null {
  if (!canSeeBanks(s)) return null;
  const docs = payableDocs(s);
  if (!docs.length) return null;
  const soon = docs.filter((d) => daysAgo(d.due) >= -7);
  return { id: 'topay', kind: 'todo', title: `${compact(sumOutstanding(docs))} to pay suppliers`, body: `${plural(soon.length, 'order')} fall due within a week. Paying on time keeps your best prices.`, actions: [{ label: 'See what to pay', href: '/finance' }] };
}

/* ───────── a deal being built ───────── */
function draftAdvice(s: AppState, d: DraftDeal): Suggestion[] {
  const out: Suggestion[] = [];
  const toCur = (gbp: number) => Math.round(convert(gbp, 'GBP', d.currency));
  const fromCur = (v: number) => convert(v, d.currency, 'GBP');
  const rules = s.settings.rules;
  for (const l of d.lines) {
    const p = productById(s, l.productId);
    if (d.type !== 'sell' && l.buy > 0) {
      const buyGBP = fromCur(l.buy);
      const offers = OFFERS.filter((o) => o.productId === p.id && o.supplierId !== d.supplierId).sort((a, b) => a.price - b.price);
      const hist = priceHistory(s, p.id).filter((h) => h.supplierId !== d.supplierId).sort((a, b) => a.price - b.price);
      const best = [...offers.map((o) => ({ sup: o.supplierId, price: o.price, when: o.at, what: 'offers' })), ...hist.slice(0, 3).map((h) => ({ sup: h.supplierId, price: h.price, when: h.at, what: 'sold you' }))].sort((a, b) => a.price - b.price)[0];
      if (best && best.price < buyGBP - 2) {
        const save = (buyGBP - best.price) * l.qty;
        out.push({
          id: `cheaper-${p.id}-${best.sup}`, kind: 'save', field: 'supplier', figure: `−${compact(save)}`,
          title: `${p.model}: ${partyName(s, best.sup)} is cheaper`,
          body: `${partyName(s, best.sup)} ${best.what} it at £${best.price} (${date(best.when)}), £${Math.round(buyGBP - best.price)} a unit less than this price. On ${l.qty} units that saves ${compact(save)}.`,
          actions: [{ label: 'Switch supplier', run: () => draftBus.emit({ supplierId: best.sup, productId: p.id, buy: toCur(best.price) }) }, { label: 'Compare suppliers', prompt: `Compare suppliers for ${p.model}` }],
        });
      }
      const own = priceHistory(s, p.id).find((h) => h.supplierId === d.supplierId);
      if (own && buyGBP > own.price + 2 && !(best && best.price < buyGBP - 2)) {
        out.push({ id: `own-${p.id}`, kind: 'save', field: 'price', title: 'You paid them less last time', body: `${partyName(s, d.supplierId)} charged £${own.price} for ${p.model} on ${date(own.at)}. Ask them to hold that price.`, actions: [{ label: `Use £${own.price}`, run: () => draftBus.emit({ productId: p.id, buy: toCur(own.price) }) }] });
      }
    }
    if (d.type !== 'buy' && l.sell > 0 && d.clientId) {
      const last = salesHistory(s, p.id).find((h) => h.clientId === d.clientId);
      const sellGBP = fromCur(l.sell);
      if (last && sellGBP < last.price - 2) {
        out.push({ id: `under-${p.id}`, kind: 'save', field: 'price', figure: `+${compact((last.price - sellGBP) * l.qty)}`, title: `${short(partyName(s, d.clientId))} paid more last time`, body: `They paid £${last.price} for ${p.model} on ${date(last.at)}. You are quoting £${Math.round(sellGBP)}.`, actions: [{ label: `Quote £${last.price}`, run: () => draftBus.emit({ productId: p.id, sell: toCur(last.price) }) }] });
      }
    }
    if (d.type === 'sell') {
      const row = stockRows(s, d.company).find((r) => r.product.id === p.id);
      const other = stockRows(s, d.company === 'UK' ? 'NL' : 'UK').find((r) => r.product.id === p.id);
      if (row && row.available < l.qty) {
        out.push({ id: `stock-${p.id}`, kind: 'risk', field: 'qty', title: `Only ${row.available} ${p.model} free in ${d.company}`,
          body: other && other.available >= l.qty - row.available ? `TVD ${d.company === 'UK' ? 'NL' : 'UK'} has ${other.available} free. Move stock across, or buy and sell back-to-back.` : 'Make it a back-to-back deal so you buy what you sell.',
          actions: [{ label: 'Make it back-to-back', run: () => draftBus.emit({ type: 'b2b' }) }] });
      }
    }
    if (d.type === 'buy') {
      const m = MERCER_MATCHES.find((x) => x.product === p.id);
      if (m) out.push({ id: `demand-${p.id}`, kind: 'grow', title: `${short(partyName(s, m.client))} is asking for ${p.model}`, body: `Mercer has a buyer for ${m.qty} at £${m.sell}. Sell it as you buy it.`, actions: [{ label: 'Make it back-to-back', run: () => draftBus.emit({ type: 'b2b', clientId: m.client }) }] });
    }
  }
  if (d.type !== 'buy' && d.lines.length && d.lines.every((l) => l.sell > 0 && l.buy > 0) && canSeeProfit(s)) {
    const fake = { ...d, id: '', ref: '', employeeId: '', vatCategory: '', status: 'draft', createdAt: '', done: {}, source: 'manual' } as Deal;
    const m = dealMargin(fake);
    if (m < rules.marginFloor) out.push({ id: 'margin', kind: 'risk', field: 'price', title: `Margin ${pct(m)} is below your ${rules.marginFloor}% floor`, body: `This deal earns ${money(dealProfit(fake), d.currency)}. It will need owner approval unless the price goes up.`, actions: [] });
  }
  if (d.clientId && d.type !== 'buy') {
    const c = creditRows({ ...s, role: 'owner' }, 'ALL').find((r) => r.client.id === d.clientId);
    if (c) {
      const fake = { ...d, id: '', ref: '', employeeId: '', vatCategory: '', status: 'draft', createdAt: '', done: {}, source: 'manual' } as Deal;
      const after = c.owed + toGBP(dealValue(fake), d.currency);
      if (c.overdue > 0) out.push({ id: 'client-late', kind: 'risk', field: 'client', title: `${short(c.client.name)} owes ${compact(c.overdue)} overdue`, body: `${c.days} days late. Ask for a deposit before you ship, or for the old invoices to be cleared.`, actions: [{ label: 'See their account', href: `/client/${c.client.id}` }] });
      else if (c.client.creditLimit && after > c.client.creditLimit) out.push({ id: 'client-limit', kind: 'risk', field: 'client', title: 'This takes them over their credit limit', body: `They would owe ${compact(after)} against a ${compact(c.client.creditLimit)} limit. Ask for a deposit.`, actions: [] });
    }
  }
  if (d.supplierId) {
    const sup = s.parties.find((p) => p.id === d.supplierId);
    if (sup && sup.reliability < 80) out.push({ id: 'sup-rel', kind: 'risk', field: 'supplier', title: `${short(sup.name)} delivers late often`, body: `Reliability ${sup.reliability}/100, ${sup.onTimePct}% on time. Keep the buyer's delivery date loose.`, actions: [] });
  }
  return out;
}

/** The deal builder listens here so a suggestion can change the draft ("Switch supplier"). */
type Patch = Partial<{ type: Deal['type']; supplierId: string; clientId: string; productId: string; buy: number; sell: number }>;
const draftSubs = new Set<(p: Patch) => void>();
export const draftBus = { emit: (p: Patch) => draftSubs.forEach((f) => f(p)), on: (f: (p: Patch) => void) => { draftSubs.add(f); return () => { draftSubs.delete(f); }; } };

function dealAdvice(s: AppState, d: Deal): Suggestion[] {
  const out: Suggestion[] = [];
  const next = nextStage(d);
  if (d.status === 'pending' && canApprove(s)) out.push({ id: 'd-approve', kind: 'todo', title: 'Waiting for your approval', body: `${money(dealValue(d), d.currency)}${canSeeProfit(s) && d.type !== 'buy' ? ` at ${pct(dealMargin(d))} margin` : ''}.`, actions: [] });
  if (d.status === 'active' && next) out.push({ id: 'd-next', kind: 'todo', title: `Next: ${STAGE_LABEL[next].title}`, body: 'Do it from the deal page; documents and emails follow automatically.', actions: [] });
  const bal = dealBalance(s, d);
  if (d.status === 'active' && bal > 0 && d.type !== 'buy') {
    const late = overdueDocs({ ...s, role: 'owner' }, 'ALL').filter((x) => x.partyId === d.clientId);
    if (late.length) out.push({ id: 'd-late', kind: 'risk', title: `${short(partyName(s, d.clientId))} is late on other invoices`, body: `${compact(sumOutstanding(late))} overdue. Hold shipping until this deal's ${money(bal, d.currency)} is paid.`, actions: [{ label: 'Send a reminder', href: `/client/${d.clientId}` }] });
  }
  const c = compliance(s, d);
  const missing = c.items.filter((i) => i.state === 'missing' && ['po', 'pi'].includes(i.key));
  if (missing.length && d.status === 'active') out.push({ id: 'd-docs', kind: 'risk', title: `${missing.map((m) => m.label).join(' and ')} missing`, body: 'Auditors and VAT checks ask for these. Upload the signed copy when you have it.', actions: [] });
  if (d.type === 'buy' && d.status === 'active') {
    const p = d.lines[0] && productById(s, d.lines[0].productId);
    const m = p && MERCER_MATCHES.find((x) => x.product === p.id);
    if (m && p) out.push({ id: 'd-sell', kind: 'grow', title: `Already a buyer for this stock`, body: `${partyName(s, m.client)} wants ${m.qty} ${p.model} at £${m.sell}.`, actions: [{ label: 'Open in Mercer', href: `/mercer?m=${m.id}` }] });
  }
  return out;
}

function clientAdvice(s: AppState, id: string): Suggestion[] {
  const out: Suggestion[] = [];
  const c = creditRows({ ...s, role: 'owner' }, 'ALL').find((r) => r.client.id === id);
  if (c?.overdue) out.push({ id: 'c-late', kind: 'risk', title: `${compact(c.overdue)} overdue`, body: `${c.days} days late. A reminder today, firm if this is the second time.`, actions: [{ label: 'Write reminder', href: '/collections' }] });
  if (c && c.used > s.settings.rules.creditWarnPct / 100) out.push({ id: 'c-limit', kind: 'risk', title: `${Math.round(c.used * 100)}% of their credit is used`, body: 'Ask for deposits on new deals until this comes down.', actions: [] });
  out.push(...quietClients(s, id));
  const party = s.parties.find((p) => p.id === id);
  if (party?.kind === 'supplier') {
    const cheaper = OFFERS.filter((o) => o.supplierId === id).map((o) => ({ o, best: OFFERS.filter((x) => x.productId === o.productId).sort((a, b) => a.price - b.price)[0] })).find((x) => x.best.supplierId !== id);
    if (cheaper) out.push({ id: 's-cheaper', kind: 'save', title: `Others beat them on ${productById(s, cheaper.o.productId).model}`, body: `${partyName(s, cheaper.best.supplierId)} offers £${cheaper.best.price} against their £${cheaper.o.price}. Use it to negotiate.`, actions: [] });
  }
  return out;
}

function teamAdvice(s: AppState): Suggestion[] {
  if (s.role === 'employee') return [];
  return traders(s).map((u) => performance(s, u.id)).filter((p) => p.dependency === 'Risky').slice(0, 2).map((p) => ({
    id: `dep-${p.user.id}`, kind: 'risk' as const, title: `${p.user.name.split(' ')[0]} relies on one client`, body: `${Math.round(p.topShare * 100)}% of their sales come from ${p.topClient}. Help them open two new accounts.`, actions: [{ label: 'Open profile', href: `/team/${p.user.id}` }],
  }));
}

/** On a document: is it late, does the margin hold, is the client over their limit, could you have bought cheaper. */
function docAdvice(s: AppState, id: string): Suggestion[] {
  const doc = s.docs.find((x) => x.id === id);
  if (!doc || doc.partyId.startsWith('ic_')) return [];
  const out: Suggestion[] = [];
  const who = short(partyName(s, doc.partyId));
  const owed = docOutstanding(doc);
  const late = owed > 0 && doc.type === 'INV' && !['draft', 'pending', 'changes', 'rejected'].includes(doc.status) ? overdueDays(doc) : 0;
  if (late) {
    const others = overdueDocs({ ...s, role: 'owner' }, 'ALL').filter((x) => x.partyId === doc.partyId && x.id !== doc.id);
    out.push({
      id: `doc-late-${id}`, kind: 'risk', title: `${who} is ${plural(late, 'day')} late`, figure: money(owed, doc.currency),
      body: others.length ? `They also owe ${compact(sumOutstanding(others))} on ${plural(others.length, 'other invoice')}. Send one reminder for all of it.` : 'A friendly reminder today usually gets it paid this week.',
      actions: [{ label: others.length ? 'Remind about all of it' : 'Send a reminder', run: () => openReminder(doc.partyId, [doc.id, ...others.map((o) => o.id)]) }],
    });
  }
  const deal = s.deals.find((d) => d.id === doc.dealId);
  if (doc.status === 'pending' && canApprove(s) && deal && deal.type !== 'buy' && canSeeProfit(s)) {
    const m = dealMargin(deal);
    if (m < s.settings.rules.marginFloor) out.push({ id: 'doc-margin', kind: 'risk', title: `Margin ${pct(m)} is under your ${s.settings.rules.marginFloor}% floor`, body: `Deal ${deal.ref} earns ${money(dealProfit(deal), deal.currency)}. Approve only if there is a good reason.`, actions: [{ label: 'Open the deal', href: `/deal/${deal.id}` }] });
  }
  if (['PI', 'INV'].includes(doc.type) && ['pending', 'approved'].includes(doc.status)) {
    const c = creditRows({ ...s, role: 'owner' }, 'ALL').find((r) => r.client.id === doc.partyId);
    if (c && c.used > 1) out.push({ id: 'doc-limit', kind: 'risk', title: `${who} is over their credit limit`, body: `They already owe ${compact(c.owed)}. Ask for a deposit before this goes out.`, actions: [{ label: 'Their account', href: `/client/${doc.partyId}` }] });
  }
  if (doc.type === 'PO' && canSeeCost(s)) {
    for (const l of doc.lines) {
      const best = OFFERS.filter((o) => o.productId === l.productId && o.supplierId !== doc.partyId).sort((a, b) => a.price - b.price)[0];
      const paid = toGBP(l.price, doc.currency);
      if (best && best.price < paid - 2) {
        const model = productById(s, l.productId).model;
        out.push({ id: `doc-cheaper-${l.productId}`, kind: 'save', figure: `−${compact((paid - best.price) * l.qty)}`, title: `${short(partyName(s, best.supplierId))} is cheaper on ${model}`, body: `They offer £${best.price} against £${Math.round(paid)} on this order. Ask ${who} to match it next time.`, actions: [{ label: 'Compare suppliers', prompt: `Compare suppliers for ${model}` }] });
        break;
      }
    }
  }
  return out;
}

/** On a product: a cheaper offer, how long stock lasts, who wants it, and who to sell old stock to. */
function productAdvice(s: AppState, id: string): Suggestion[] {
  const p = s.products.find((x) => x.id === id);
  if (!p) return [];
  const out: Suggestion[] = [];
  const manage = s.role !== 'employee';
  const row = stockRows(s).find((r) => r.product.id === id);
  const offer = OFFERS.filter((o) => o.productId === id).sort((a, b) => a.price - b.price)[0];
  const recent = priceHistory(s, id).slice(0, 5);
  const usual = recent.length ? Math.round(recent.reduce((a, h) => a + h.price, 0) / recent.length) : p.cost;
  const buyHref = offer ? `/deal/new?type=buy&supplier=${offer.supplierId}&product=${id}&buy=${offer.price}&qty=${Math.min(100, offer.qty)}` : '/deal/new?type=buy';
  if (manage && canSeeCost(s) && offer && offer.price < usual - 2) {
    out.push({ id: `p-cheap-${id}`, kind: 'save', figure: `−£${usual - offer.price}`, title: `${short(partyName(s, offer.supplierId))} has it for £${offer.price}`, body: `£${usual - offer.price} a unit under the £${usual} you usually pay. ${offer.qty} units on offer.`, actions: [{ label: 'Start a buying deal', href: buyHref }] });
  }
  if (row?.low && row.sold60 > 0) {
    const days = Math.max(1, Math.round(row.available / (row.sold60 / 60)));
    out.push({ id: `p-low-${id}`, kind: 'todo', title: `About ${plural(days, 'day')} of stock left`, body: `${row.available} free, and you sold ${row.sold60} in the last 60 days.`, actions: manage ? [{ label: 'Reorder', href: buyHref }] : [] });
  }
  const m = MERCER_MATCHES.find((x) => x.product === id && (s.scope === 'ALL' || x.company === s.scope));
  if (m) out.push({ id: `p-mercer-${m.id}`, kind: 'grow', title: `${short(partyName(s, m.client))} wants ${m.qty}`, body: `A Mercer buyer will pay £${m.sell}${row && row.available >= m.qty ? `, and you have ${row.available} free to fill it now` : ''}.`, actions: [{ label: 'Open in Mercer', href: `/mercer?m=${m.id}` }] });
  if (row?.slow) {
    const mine = myClientIds(s);
    const buyers = salesHistory(s, id).map((x) => x.clientId).filter((c, i, a) => a.indexOf(c) === i && (!mine || mine.has(c))).slice(0, 3);
    if (buyers.length) out.push({ id: `p-slow-${id}`, kind: 'grow', title: 'Old stock: offer it to past buyers', body: `The oldest units are ${row.age} days old. ${buyers.map((b) => short(partyName(s, b))).join(', ')} bought it before.`, actions: [{ label: `Offer to ${short(partyName(s, buyers[0]))}`, href: `/pi/new?client=${buyers[0]}&product=${id}` }] });
  }
  return out;
}

/** On tasks: what is late, and whose it is. */
function taskAdvice(s: AppState): Suggestion[] {
  const lead = s.role !== 'employee';
  const late = s.tasks.filter((t) => !t.done && daysAgo(t.due) > 0 && (lead || t.assigneeId === me(s).id));
  if (!late.length) return [];
  const verb = late.length === 1 ? 'is' : 'are';
  if (!lead) return [{ id: 't-late', kind: 'todo', title: `${plural(late.length, 'task')} ${verb} past due`, body: `Start with "${late[0].title}".`, actions: [] }];
  const by = late.reduce<Record<string, number>>((a, t) => ({ ...a, [t.assigneeId]: (a[t.assigneeId] ?? 0) + 1 }), {});
  const [uid, n] = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
  const name = s.users.find((u) => u.id === uid)?.name.split(' ')[0] ?? 'Someone';
  return [{ id: 't-late', kind: 'todo', title: `${plural(late.length, 'task')} ${verb} late`, body: `${name} has ${n} of them. A quick check-in usually clears these.`, actions: [{ label: `Message ${name}`, href: `/chat/${uid}` }] }];
}

/** Everything the assistant would say about this page, most useful first, capped so it never overwhelms. */
export function suggestionsFor(s: AppState, c: Ctx): Suggestion[] {
  const list: (Suggestion | null)[] = [];
  switch (c.page) {
    case 'home': list.push(approvals(s), overdue(s), ...cheapBuys(s).slice(0, 1), ...mercerTop(s), ...quietClients(s).slice(0, 1), lowStock(s), slowStock(s), intercompany(s)); break;
    case 'deals': list.push(approvals(s), ...mercerTop(s), ...quietClients(s).slice(0, 1)); break;
    case 'deal': { const d = s.deals.find((x) => x.id === c.id); if (d) list.push(...dealAdvice(s, d)); break; }
    case 'new-deal': list.push(...draftAdvice(s, c.draft)); break;
    case 'mercer': list.push(...matchRisks(s), ...cheapBuys(s)); break;
    case 'clients': list.push(overdue(s), ...quietClients(s)); break;
    case 'client': list.push(...clientAdvice(s, c.id)); break;
    case 'stock': list.push(lowStock(s), slowStock(s), ...cheapBuys(s)); break;
    case 'documents': list.push(approvals(s), overdue(s)); break;
    case 'money': list.push(overdue(s), toPay(s), intercompany(s)); break;
    case 'reports': list.push(overdue(s), slowStock(s)); break;
    case 'team': list.push(...teamAdvice(s)); break;
    case 'tasks': list.push(...taskAdvice(s), approvals(s)); break;
    case 'doc': list.push(...docAdvice(s, c.id)); break;
    case 'product': list.push(...productAdvice(s, c.id)); break;
    default: list.push(approvals(s), overdue(s));
  }
  const seen = new Set<string>();
  return list.filter((x): x is Suggestion => !!x && !seen.has(x.id) && !!seen.add(x.id)).slice(0, c.page === 'new-deal' ? 8 : 5);
}

export const KIND_LABEL: Record<Kind, string> = { save: 'Save money', risk: 'Watch out', grow: 'Opportunity', todo: 'To do' };
export { FX };
