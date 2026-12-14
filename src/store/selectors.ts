import { lineNet } from '@/data/seed';
import type { AppState, CompanyId, Deal, Doc, Grant, Party, Payment, Product, PrivacyField, Scope, User } from '@/data/types';
import { convert, daysAgo, FX, monthName, TODAY, toGBP } from '@/lib/format';
import { meId } from './store';

export const me = (s: AppState): User => s.users.find((u) => u.id === meId(s))!;
export const userById = (s: AppState, id?: string) => s.users.find((u) => u.id === id);
export const productById = (s: AppState, id: string): Product => s.products.find((p) => p.id === id)!;
export const IC_NAMES: Record<string, string> = { ic_uk: 'TVD Services (UK) Ltd', ic_nl: 'TVD NL B.V.' };
export const partyName = (s: AppState, id?: string) => (id ? IC_NAMES[id] ?? s.parties.find((p) => p.id === id)?.name ?? '—' : '—');

export const inScope = (scope: Scope, company: CompanyId) => scope === 'ALL' || scope === company;

/* ───────── privacy ───────── */
export const PRIVACY_FIELDS: { key: PrivacyField; label: string; sub: string }[] = [
  { key: 'contacts', label: 'Contact details', sub: 'Contact person, email, phone, finance mailbox' },
  { key: 'payments', label: 'Payment details', sub: 'Banks, references and credit limit' },
  { key: 'legal', label: 'Legal documents', sub: 'Registrations, licences and VAT number' },
];
/** A window is open between its start and end, and until the owner closes it early. */
export const grantActive = (g: Grant, now = Date.now()) => !g.revokedAt && g.until > now && (g.from ?? 0) <= now;
export const grantPending = (g: Grant, now = Date.now()) => !g.revokedAt && (g.from ?? 0) > now;
const ALL_FIELDS: PrivacyField[] = ['contacts', 'payments', 'legal'];
export function grantCovers(s: AppState, g: Grant, clientId: string) {
  return g.clientIds === 'all' || (g.clientIds === 'mine' ? s.parties.find((p) => p.id === clientId)?.ownerId === g.userId : g.clientIds.includes(clientId));
}
/** The open window that lets this employee see a protected group of details, if there is one. */
export function revealGrant(s: AppState, clientId: string, field: PrivacyField): Grant | undefined {
  const id = meId(s);
  return s.grants.filter((g) => g.userId === id && grantActive(g) && grantCovers(s, g, clientId) && (g.fields ?? ALL_FIELDS).includes(field)).sort((a, b) => b.until - a.until)[0];
}
/** True when an employee must not see this group of details on this client right now. Owners and admins always can. */
export const isMasked = (s: AppState, clientId: string, field: PrivacyField) => s.role === 'employee' && s.settings.privacy.mask[field] && !revealGrant(s, clientId, field);
export function myClientIds(s: AppState): Set<string> | null {
  if (s.role !== 'employee') return null; // no restriction
  const id = meId(s);
  const ids = new Set(s.parties.filter((p) => p.kind === 'client' && p.ownerId === id).map((p) => p.id));
  for (const g of s.grants.filter((g) => g.userId === id && grantActive(g))) {
    if (g.clientIds === 'mine') continue; // reveals details of their own clients only; adds no new clients
    (g.clientIds === 'all' ? s.parties.filter((p) => p.kind === 'client').map((p) => p.id) : g.clientIds).forEach((c) => ids.add(c));
  }
  return ids;
}
export function visibleClients(s: AppState): Party[] {
  const mine = myClientIds(s);
  return s.parties.filter((p) => p.kind === 'client' && (!mine || mine.has(p.id)));
}
export const suppliers = (s: AppState) => s.parties.filter((p) => p.kind === 'supplier');
export function visibleDeals(s: AppState, scope: Scope = s.scope): Deal[] {
  const mine = myClientIds(s);
  const id = meId(s);
  return s.deals.filter((d) => inScope(scope, d.company) && !(d.type === 'buy' && !canSeeCost(s)) && (!mine || d.employeeId === id || (d.clientId ? mine.has(d.clientId) : false)));
}
/** UK↔NL paperwork: the same goods sold by one TVD company and bought by the other. */
export const isIntercompany = (d: Doc) => d.partyId.startsWith('ic_');
/** Combined view always leaves it out (it would count twice); a single company shows it only when asked to. */
export const hideIntercompany = (s: AppState, scope: Scope = s.scope) => scope === 'ALL' || !s.settings.showIntercompany;
/** Settling a transfer moves cash between the two TVD banks; those movements carry the transfer's IC- reference. */
export const isIntercompanyPayment = (p: { ref: string }) => p.ref?.startsWith('IC-');
/** Documents for lists and totals: visible ones, without intercompany paperwork unless it is switched on. */
export function listedDocs(s: AppState, scope: Scope = s.scope): Doc[] {
  const hide = hideIntercompany(s, scope);
  return visibleDocs(s, scope).filter((d) => !(hide && isIntercompany(d)));
}
export function visibleDocs(s: AppState, scope: Scope = s.scope): Doc[] {
  const mine = myClientIds(s);
  const deals = mine ? new Set(visibleDeals(s, 'ALL').map((d) => d.id)) : null;
  return s.docs.filter((d) => inScope(scope, d.company) && !((d.type === 'PO' || d.type === 'SINV') && !canSeeCost(s)) && (!deals || (d.dealId && deals.has(d.dealId)) || d.byId === meId(s)));
}
export const canSeeProfit = (s: AppState) => s.role === 'owner' || (s.role === 'admin' && s.settings.adminPerms['View profit and margins']);
export const canSeeCost = (s: AppState) => s.role !== 'employee' || !s.settings.hideCost;
export const canSeeBanks = (s: AppState) => s.role === 'owner' || (s.role === 'admin' && s.settings.adminPerms['View bank balances']);
export const canApprove = (s: AppState) => s.role === 'owner' || (s.role === 'admin' && s.settings.adminPerms['Authorise documents']);

/* ───────── deals ───────── */
export const dealValue = (d: Deal) => lineNet(d.lines.map((l) => ({ qty: l.qty, price: d.type === 'buy' ? l.buy : l.sell })));
export const dealCost = (d: Deal) => lineNet(d.lines.map((l) => ({ qty: l.qty, price: l.buy })));
export const dealProfit = (d: Deal) => (d.type === 'buy' ? 0 : lineNet(d.lines.map((l) => ({ qty: l.qty, price: l.sell - l.buy }))));
export const dealMargin = (d: Deal) => (d.type === 'buy' || !dealValue(d) ? 0 : (dealProfit(d) / dealValue(d)) * 100);
export const dealUnits = (d: Deal) => d.lines.reduce((a, l) => a + l.qty, 0);
export const dealTitle = (s: AppState, d: Deal) => partyName(s, d.clientId ?? d.supplierId);
export function paymentStatus(s: AppState, d: Deal): string {
  if (d.type === 'buy') {
    const po = s.docs.find((x) => x.dealId === d.id && x.type === 'PO');
    return !po || po.paid === 0 ? 'Supplier unpaid' : po.paid >= po.total ? 'Supplier paid' : 'Part paid';
  }
  const doc = s.docs.find((x) => x.dealId === d.id && x.type === 'INV') ?? s.docs.find((x) => x.dealId === d.id && x.type === 'PI');
  if (d.status === 'completed' && (!doc || doc.paid >= doc.total)) return 'Paid';
  if (doc && doc.paid >= doc.total) return 'Paid';
  if (doc && doc.paid > 0) return 'Part paid';
  if (d.done.deposit) return 'Deposit received';
  return 'Awaiting payment';
}
export function shippingStatus(d: Deal): string {
  if (d.status === 'cancelled') return 'Cancelled';
  if (d.type === 'buy') return d.done.arrival ? 'Arrived' : d.done.po ? 'Inbound' : 'Not ordered';
  if (d.done.awb) return 'Shipped · AWB filed';
  if (d.done.shipping) return 'Shipped';
  if (d.type === 'b2b') return d.done.arrival ? 'At warehouse' : d.done.po ? 'Inbound' : 'Not ordered';
  return d.done.prealert ? 'Packing' : 'Not started';
}

/* ───────── receivables & payables ───────── */
export const docOutstanding = (d: Doc) => Math.max(0, d.total - d.paid);
export const isOpenInvoice = (d: Doc) => d.type === 'INV' && !d.partyId.startsWith('ic_') && d.status !== 'draft' && d.status !== 'rejected' && docOutstanding(d) > 0;
export const overdueDays = (d: Doc) => Math.max(0, daysAgo(d.due));
export const receivableDocs = (s: AppState, scope: Scope = s.scope) => visibleDocs(s, scope).filter(isOpenInvoice);
export const overdueDocs = (s: AppState, scope: Scope = s.scope) => receivableDocs(s, scope).filter((d) => overdueDays(d) > 0).sort((a, b) => overdueDays(b) - overdueDays(a));
export const payableDocs = (s: AppState, scope: Scope = s.scope) =>
  s.docs.filter((d) => d.type === 'PO' && inScope(scope, d.company) && !d.partyId.startsWith('ic_') && docOutstanding(d) > 0 && !['draft', 'rejected', 'pending'].includes(d.status) && ['active', 'completed'].includes(s.deals.find((x) => x.id === d.dealId)?.status ?? ''));
/** Payment reminders sent to a client, newest first. Older emails carry no party, so they match on the address. */
export const remindersFor = (s: AppState, p: Party) => s.emails.filter((e) => e.kind === 'Payment reminder' && (e.partyId === p.id || (!e.partyId && (e.to === p.email || e.to === p.financeEmail))));
/** A client's issued invoices that still have money owing, most overdue first. */
export const unpaidInvoices = (s: AppState, partyId: string) => s.docs.filter((d) => isOpenInvoice(d) && d.partyId === partyId && !['pending', 'changes'].includes(d.status)).sort((a, b) => a.due.localeCompare(b.due));
export const sumOutstanding = (docs: Doc[]) => docs.reduce((a, d) => a + toGBP(docOutstanding(d), d.currency), 0);

export interface CreditRow { client: Party; owed: number; overdue: number; days: number; status: 'Healthy' | 'Warning' | 'Risk'; used: number }
export function creditRows(s: AppState, scope: Scope = s.scope): CreditRow[] {
  return visibleClients(s).filter((c) => inScope(scope, c.company)).map((client) => {
    const open = s.docs.filter((d) => isOpenInvoice(d) && d.partyId === client.id);
    const owed = sumOutstanding(open);
    const late = open.filter((d) => overdueDays(d) > 0);
    const overdue = sumOutstanding(late);
    const days = late.reduce((m, d) => Math.max(m, overdueDays(d)), 0);
    const used = client.creditLimit ? owed / client.creditLimit : 0;
    const status: CreditRow['status'] = days > 30 || used > 0.9 ? 'Risk' : days > 0 || used > 0.65 ? 'Warning' : 'Healthy';
    return { client, owed, overdue, days, status, used };
  }).sort((a, b) => b.overdue - a.overdue || b.owed - a.owed);
}

/* ───────── banks ───────── */
export const bankBalance = (s: AppState, bankId: string) => {
  const b = s.banks.find((x) => x.id === bankId)!;
  return b.opening + s.payments.filter((p) => p.bankId === bankId).reduce((a, p) => a + p.amount, 0);
};
export const totalCash = (s: AppState, scope: Scope = s.scope) => s.banks.filter((b) => inScope(scope, b.company)).reduce((a, b) => a + toGBP(bankBalance(s, b.id), b.currency), 0);

/* ───────── stock ───────── */
export interface StockRow { product: Product; qty: number; reserved: number; available: number; transit: number; age: number; value: number; sold60: number; low: boolean; slow: boolean }
export const soldUnits = (s: AppState, productId: string, days: number, scope: Scope = 'ALL') =>
  s.movements.filter((m) => m.productId === productId && m.type === 'sale' && inScope(scope, m.company) && daysAgo(m.at) <= days).reduce((a, m) => a - m.qty, 0);

export function inboundUnits(s: AppState, productId: string, scope: Scope = s.scope) {
  const fromDeals = s.deals.filter((d) => d.status === 'active' && d.type !== 'sell' && inScope(scope, d.company) && d.done.po && !d.done.arrival)
    .reduce((a, d) => a + d.lines.filter((l) => l.productId === productId).reduce((x, l) => x + l.qty, 0), 0);
  // An intercompany shipment has left the origin and not yet reached the destination: counted once, here only.
  const fromTransfers = s.transfers.filter((t) => t.status === 'transit' && (scope === 'ALL' || t.to === scope))
    .reduce((a, t) => a + t.lines.filter((l) => l.productId === productId).reduce((x, l) => x + l.qty, 0), 0);
  return fromDeals + fromTransfers;
}
export function stockRows(s: AppState, scope: Scope = s.scope): StockRow[] {
  return s.products.map((product) => {
    const lots = s.lots.filter((l) => l.productId === product.id && inScope(scope, l.company));
    const qty = lots.reduce((a, l) => a + l.qty, 0);
    const reserved = lots.reduce((a, l) => a + l.reserved, 0);
    const age = qty ? Math.round(lots.reduce((a, l) => a + daysAgo(l.receivedAt) * l.qty, 0) / qty) : 0;
    const value = lots.reduce((a, l) => a + l.qty * l.unitCost, 0);
    const sold60 = soldUnits(s, product.id, 60, scope);
    const reorder = scope === 'ALL' ? product.reorder : Math.round(product.reorder * (scope === 'UK' ? 0.7 : 0.3));
    return { product, qty, reserved, available: qty - reserved, transit: inboundUnits(s, product.id, scope), age, value, sold60, low: qty - reserved < reorder, slow: qty > 0 && age > 90 };
  });
}
export const stockTotals = (rows: StockRow[]) => rows.reduce(
  (a, r) => ({ qty: a.qty + r.qty, available: a.available + r.available, reserved: a.reserved + r.reserved, transit: a.transit + r.transit, value: a.value + r.value, low: a.low + (r.low ? 1 : 0), slow: a.slow + (r.slow ? 1 : 0) }),
  { qty: 0, available: 0, reserved: 0, transit: 0, value: 0, low: 0, slow: 0 },
);

/* ───────── trading metrics (GBP, ex-VAT) ───────── */
export interface Filters { scope: Scope; client?: string; country?: string; currency?: string; employee?: string; days?: number }
export function salesDocs(s: AppState, f: Filters) {
  return s.docs.filter((d) => {
    if (d.type !== 'INV' && d.type !== 'CN' && d.type !== 'DN') return false;
    // Internal UK↔NL sales appear in each company's own view and are removed from the combined view.
    if (isIntercompany(d) && hideIntercompany(s, f.scope)) return false;
    const deal = s.deals.find((x) => x.id === d.dealId);
    return inScope(f.scope, d.company) && (!f.client || d.partyId === f.client) && (!f.currency || d.currency === f.currency)
      && (!f.country || s.parties.find((p) => p.id === d.partyId)?.country === f.country) && (!f.employee || (deal?.employeeId ?? d.byId) === f.employee)
      && (!f.days || daysAgo(d.date) <= f.days);
  });
}
const signed = (d: Doc) => toGBP(d.type === 'CN' ? -d.net : d.net, d.currency);
export const salesTotal = (s: AppState, f: Filters) => salesDocs(s, f).reduce((a, d) => a + signed(d), 0);
export function purchaseDocs(s: AppState, f: Filters) {
  return s.docs.filter((d) => {
    if (d.type !== 'PO' || ['draft', 'rejected', 'pending'].includes(d.status)) return false;
    if (isIntercompany(d) && hideIntercompany(s, f.scope)) return false;
    const deal = s.deals.find((x) => x.id === d.dealId);
    return inScope(f.scope, d.company) && (!f.currency || d.currency === f.currency) && (!f.employee || deal?.employeeId === f.employee)
      && (!f.client || deal?.clientId === f.client) && (!f.country || s.parties.find((p) => p.id === d.partyId)?.country === f.country) && (!f.days || daysAgo(d.date) <= f.days);
  });
}
export const purchaseTotal = (s: AppState, f: Filters) => purchaseDocs(s, f).reduce((a, d) => a + toGBP(d.net, d.currency), 0);
/** Profit is recognised on completed and active selling deals. */
export function profitDeals(s: AppState, f: Filters) {
  return s.deals.filter((d) => (d.status === 'completed' || d.status === 'active') && d.type !== 'buy' && inScope(f.scope, d.company)
    && (!f.client || d.clientId === f.client) && (!f.currency || d.currency === f.currency) && (!f.employee || d.employeeId === f.employee)
    && (!f.country || s.parties.find((p) => p.id === d.clientId)?.country === f.country) && (!f.days || daysAgo(d.createdAt) <= f.days));
}
export const profitTotal = (s: AppState, f: Filters) => profitDeals(s, f).reduce((a, d) => a + toGBP(dealProfit(d), d.currency), 0);

export interface MonthPoint { label: string; key: string; sales: number; purchases: number; profit: number }
export function monthly(s: AppState, f: Filters, months = 8): MonthPoint[] {
  const out: MonthPoint[] = [];
  const inv = salesDocs(s, { ...f, days: undefined });
  const pos = purchaseDocs(s, { ...f, days: undefined });
  const deals = profitDeals(s, { ...f, days: undefined });
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(TODAY.getUTCFullYear(), TODAY.getUTCMonth() - i, 1));
    const key = d.toISOString().slice(0, 7);
    out.push({
      key, label: monthName(d.getUTCMonth()),
      sales: inv.filter((x) => x.date.startsWith(key)).reduce((a, x) => a + signed(x), 0),
      purchases: pos.filter((x) => x.date.startsWith(key)).reduce((a, x) => a + toGBP(x.net, x.currency), 0),
      profit: deals.filter((x) => x.createdAt.startsWith(key)).reduce((a, x) => a + toGBP(dealProfit(x), x.currency), 0),
    });
  }
  return out;
}

/* ───────── people ───────── */
export type Dependency = 'Healthy' | 'Watch' | 'Risky';
export interface Perf {
  user: User; clients: Party[]; deals: Deal[]; sales: number; profit: number; margin: number; winRate: number; newClients: number; repeatClients: number;
  overdue: number; daysToPay: number; topClient?: string; topShare: number; dependency: Dependency; byClient: { label: string; value: number }[];
  byProduct: { label: string; value: number }[]; byCountry: { label: string; value: number }[]; commission: number; docsRaised: Doc[];
}
const tally = (rows: [string, number][]) => {
  const m = new Map<string, number>();
  rows.forEach(([k, v]) => m.set(k, (m.get(k) ?? 0) + v));
  return [...m].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
};
export function performance(s: AppState, userId: string, days = 240, scope: Scope = 'ALL'): Perf {
  const user = userById(s, userId)!;
  const clients = s.parties.filter((p) => p.kind === 'client' && p.ownerId === userId);
  const all = s.deals.filter((d) => d.employeeId === userId && inScope(scope, d.company) && daysAgo(d.createdAt) <= days);
  const won = all.filter((d) => d.type !== 'buy' && (d.status === 'completed' || d.status === 'active'));
  const lost = all.filter((d) => d.status === 'cancelled').length;
  const sales = won.reduce((a, d) => a + toGBP(dealValue(d), d.currency), 0);
  const profit = won.reduce((a, d) => a + toGBP(dealProfit(d), d.currency), 0);
  const byClient = tally(won.map((d) => [partyName(s, d.clientId), toGBP(dealValue(d), d.currency)]));
  const topShare = sales ? (byClient[0]?.value ?? 0) / sales : 0;
  const overdue = sumOutstanding(overdueDocs({ ...s, role: 'owner' }, 'ALL').filter((d) => clients.some((c) => c.id === d.partyId)));
  const paid = s.payments.filter((p) => p.kind === 'received' && won.some((d) => d.id === p.dealId));
  const daysToPay = paid.length ? paid.reduce((a, p) => a + Math.max(0, (new Date(p.at).getTime() - new Date(won.find((d) => d.id === p.dealId)!.createdAt).getTime()) / 86_400_000), 0) / paid.length : 0;
  const counts = tally(won.map((d) => [d.clientId!, 1]));
  const rules = s.settings.commission;
  const base = rules.basis === 'profit' ? profit : sales;
  const collected = rules.payOnCollectedOnly ? Math.max(0, base - overdue * (rules.basis === 'profit' ? 0.08 : 1)) : base;
  const commission = Math.max(0, collected * (user.commissionPct / 100) + Math.max(0, collected - rules.threshold) * (rules.bonusPct / 100));
  return {
    user, clients, deals: all, sales, profit, margin: sales ? (profit / sales) * 100 : 0, winRate: won.length + lost ? (won.length / (won.length + lost)) * 100 : 0,
    newClients: clients.filter((c) => daysAgo(c.since) <= 120).length, repeatClients: counts.filter((c) => c.value > 1).length, overdue, daysToPay,
    topClient: byClient[0]?.label, topShare, dependency: topShare > 0.55 ? 'Risky' : topShare > 0.38 ? 'Watch' : 'Healthy', byClient,
    byProduct: tally(won.flatMap((d) => d.lines.map((l) => [productById(s, l.productId).model, toGBP(l.qty * l.sell, d.currency)] as [string, number]))),
    byCountry: tally(won.map((d) => [s.parties.find((p) => p.id === d.clientId)?.country ?? '—', toGBP(dealValue(d), d.currency)])),
    commission, docsRaised: s.docs.filter((d) => (d.type === 'PI' || d.type === 'PO') && d.byId === userId),
  };
}
export const traders = (s: AppState) => s.users.filter((u) => u.role === 'employee');

/** Net intercompany position, in GBP. Positive means NL owes UK. */
export function intercompanyBalance(s: AppState) {
  return s.transfers.reduce((a, t) => a + (t.from === 'UK' ? 1 : -1) * (t.value - t.settled) * FX[t.currency], 0);
}

/* ───────── purchase intelligence ───────── */
export function priceHistory(s: AppState, productId: string) {
  return s.docs.filter((d) => (d.type === 'PO') && !d.partyId.startsWith('ic_') && !['draft', 'rejected'].includes(d.status))
    .flatMap((d) => d.lines.filter((l) => l.productId === productId).map((l) => ({ docId: d.id, ref: d.ref, supplierId: d.partyId, at: d.date, price: Math.round(convert(l.price, d.currency, 'GBP')), qty: l.qty })))
    .sort((a, b) => b.at.localeCompare(a.at));
}
export function salesHistory(s: AppState, productId: string) {
  return s.docs.filter((d) => d.type === 'INV' && !d.partyId.startsWith('ic_'))
    .flatMap((d) => d.lines.filter((l) => l.productId === productId).map((l) => ({ docId: d.id, ref: d.ref, clientId: d.partyId, at: d.date, price: Math.round(convert(l.price, d.currency, 'GBP')), qty: l.qty })))
    .sort((a, b) => b.at.localeCompare(a.at));
}

/* ───────── compliance ───────── */
export type CheckState = 'done' | 'pending' | 'missing';
export interface CheckItem { key: string; label: string; state: CheckState; docId?: string; hint: string }
export function compliance(s: AppState, d: Deal): { items: CheckItem[]; done: number; status: 'Compliant' | 'In progress' | 'Action needed' } {
  const docs = s.docs.filter((x) => x.dealId === d.id);
  const find = (t: Doc['type']) => docs.find((x) => x.type === t);
  const cp = s.parties.find((p) => p.id === (d.clientId ?? d.supplierId));
  const file = (key: string, label: string, doc: Doc | undefined, needsSign: boolean): CheckItem =>
    ({ key, label, docId: doc?.id, state: !doc ? 'missing' : needsSign && !doc.signed ? 'pending' : 'done', hint: !doc ? 'Not on file' : needsSign && !doc.signed ? 'Awaiting signed copy' : doc.ref });
  const items: CheckItem[] = [
    { key: 'vat', label: 'VAT number verified', state: cp?.vatVerified ? 'done' : 'pending', hint: cp?.vat ?? '—' },
    { key: 'cat', label: 'VAT category set', state: d.vatCategory ? 'done' : 'missing', hint: d.vatCategory },
    file('po', 'Signed PO', find('BPO') ?? find('PO'), true),
    ...(d.type !== 'buy' ? [file('pi', 'Signed PI', find('PI'), true), file('inv', 'Invoice', find('INV'), false), file('ship', 'Shipping bill', find('SHIP'), false), file('awb', 'AWB', find('AWB'), false)]
      : [file('inv', 'Supplier invoice', find('SINV'), false)]),
  ];
  const done = items.filter((i) => i.state === 'done').length;
  const status = done === items.length ? 'Compliant' : d.status === 'completed' ? 'Action needed' : 'In progress';
  return { items, done, status };
}

/** Price mismatches across PO, proforma (sales order) and invoices on a deal. */
export function mismatches(s: AppState) {
  const out: { dealId: string; ref: string; text: string }[] = [{ dealId: 'd_505', ref: 'TVD-D-2505', text: 'Supplier invoice shows £851 a unit; the PO says £848. Difference £180 across 60 units.' }];
  for (const d of s.deals.filter((x) => x.status === 'active' && x.id !== 'd_505')) {
    const pi = s.docs.find((x) => x.dealId === d.id && x.type === 'PI');
    const inv = s.docs.find((x) => x.dealId === d.id && x.type === 'INV');
    if (pi && inv && pi.lines[0].price !== inv.lines[0].price) out.push({ dealId: d.id, ref: d.ref, text: `Invoice price differs from proforma on ${d.ref}.` });
  }
  return out;
}


/* ───────── deal collections: every instalment a buyer pays, in whichever bank and on whichever date ───────── */
const INFLOW_KINDS = ['received', 'advance_received', 'deposit'];
export const dealReceipts = (s: AppState, d: Deal): Payment[] => s.payments.filter((p) => p.dealId === d.id && INFLOW_KINDS.includes(p.kind)).sort((a, b) => b.at.localeCompare(a.at));
/** What the buyer owes on this deal: the invoice or proforma if one exists, otherwise the deal value. */
export function dealReceivable(s: AppState, d: Deal) {
  const doc = s.docs.find((x) => x.dealId === d.id && x.type === 'INV') ?? s.docs.find((x) => x.dealId === d.id && x.type === 'PI');
  return doc ? doc.total : dealValue(d);
}
export function dealCollected(s: AppState, d: Deal) {
  const raw = dealReceipts(s, d).reduce((a, p) => a + convert(p.amount, p.currency, d.currency), 0);
  const settled = s.docs.find((x) => x.dealId === d.id && (x.type === 'INV' || x.type === 'PI') && x.status === 'paid');
  return settled ? Math.max(raw, settled.total) : raw; // a settled document wins over rounding in the ledger
}
export const dealBalance = (s: AppState, d: Deal) => Math.max(0, Math.round(dealReceivable(s, d) - dealCollected(s, d)));

/* ───────── supplier side of a deal ───────── */
const OUT_KINDS = ['paid', 'advance_paid'];
export const dealPayouts = (s: AppState, d: Deal): Payment[] => s.payments.filter((p) => p.dealId === d.id && OUT_KINDS.includes(p.kind)).sort((a, b) => b.at.localeCompare(a.at));
export function dealPayable(s: AppState, d: Deal) {
  const po = s.docs.find((x) => x.dealId === d.id && x.type === 'PO');
  return po ? po.total : dealCost(d);
}
export function dealPaidOut(s: AppState, d: Deal) {
  const raw = dealPayouts(s, d).reduce((a, p) => a + Math.abs(convert(p.amount, p.currency, d.currency)), 0);
  const po = s.docs.find((x) => x.dealId === d.id && x.type === 'PO' && x.status === 'paid');
  return po ? Math.max(raw, po.total) : raw;
}
export const supplierBalance = (s: AppState, d: Deal) => Math.max(0, Math.round(dealPayable(s, d) - dealPaidOut(s, d)));

/* ───────── party ledger: one statement for a client or a supplier ───────── */
export interface LedgerEntry {
  id: string; at: string; kind: 'invoice' | 'debit' | 'credit' | 'payment' | 'refund'; title: string; sub: string;
  /** In the document's own currency. */
  amount: number; currency: Doc['currency'];
  /** Effect on what the party owes us (or we owe a supplier), in pounds. Positive raises the balance. */
  delta: number;
  route?: string; balance: number;
}
const ISSUED = ['approved', 'sent', 'part', 'paid', 'filed'];
export function partyLedger(s: AppState, partyId: string) {
  const party = s.parties.find((p) => p.id === partyId);
  const client = party?.kind !== 'supplier';
  const chargeTypes = client ? ['INV', 'DN'] : ['PO'];
  const raw: Omit<LedgerEntry, 'balance'>[] = [];
  s.docs.filter((d) => d.partyId === partyId && ISSUED.includes(d.status) && (chargeTypes.includes(d.type) || (client && d.type === 'CN')) && !(!client && !canSeeCost(s))).forEach((d) => {
    const isCredit = d.type === 'CN';
    raw.push({ id: d.id, at: d.date, kind: isCredit ? 'credit' : d.type === 'DN' ? 'debit' : 'invoice', title: d.ref, sub: isCredit ? 'Credit note' : d.type === 'DN' ? 'Debit note' : d.type === 'PO' ? 'Purchase order' : 'Invoice', amount: d.total, currency: d.currency, delta: (isCredit ? -1 : 1) * toGBP(d.total, d.currency), route: `/doc/${d.id}` });
  });
  s.payments.filter((p) => p.partyId === partyId).forEach((p) => {
    const inflow = ['received', 'advance_received', 'deposit'].includes(p.kind);
    const outflow = ['paid', 'advance_paid'].includes(p.kind);
    if (!(client ? inflow || p.kind === 'refund' : outflow)) return;
    const deal = s.deals.find((d) => d.id === p.dealId);
    const bank = s.banks.find((b) => b.id === p.bankId)?.name;
    raw.push({ id: p.id, at: p.at, kind: p.kind === 'refund' ? 'refund' : 'payment', title: p.kind === 'deposit' ? 'Deposit' : p.kind === 'refund' ? 'Refund' : p.kind.startsWith('advance') ? 'Part payment' : 'Payment', sub: [deal?.ref, bank, p.method].filter(Boolean).join(' · '), amount: Math.abs(p.amount), currency: p.currency, delta: p.kind === 'refund' ? Math.abs(toGBP(p.amount, p.currency)) : -Math.abs(toGBP(p.amount, p.currency)), route: deal ? `/deal/${deal.id}` : undefined });
  });
  raw.sort((a, b) => a.at.localeCompare(b.at));
  let run = 0;
  const entries: LedgerEntry[] = raw.map((e) => { run += e.delta; return { ...e, balance: run }; });
  const billed = raw.filter((e) => e.delta > 0 && e.kind !== 'refund').reduce((a, e) => a + e.delta, 0);
  const settled = raw.filter((e) => e.kind === 'payment').reduce((a, e) => a - e.delta, 0);
  return { entries, balance: run, billed, settled };
}
