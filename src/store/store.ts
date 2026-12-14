/**
 * Local application state — the "backend" of the prototype.
 * Every mutation goes through `mutate`, which clones, applies, persists and notifies,
 * so a change in one module is immediately visible everywhere else.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { buildSeed, DOC_LABEL, lineNet, SEED_VERSION, STAGE_DOC, STAGE_LABEL, STAGES, VAT_CATEGORIES } from '@/data/seed';
import type {
  ActionDraft, AppState, BuyerGroup, Carry, ChatMsg, CompanyId, Currency, Deal, Doc, DocStatus, DocType, Email, Line, Memory, MoveType, Notice, Payment, PayKind, PayMethod, PrivacyField, Role, Scope, Settings, StageKey, Task,
 ReminderTone, } from '@/data/types';
import { addDays, convert, FX, money, nowISO, uid } from '@/lib/format';

const KEY = 'tvd-state-v1';
let state: AppState = buildSeed();
let hydrated = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const getState = () => state;
export const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useApp = () => useSyncExternalStore(subscribe, getState, getState);
export const useHydrated = () => useSyncExternalStore(subscribe, () => hydrated, () => hydrated);

/** Address of the whole-team broadcast channel inside the direct-message list. */
export const TEAM = 'team';

export async function hydrate() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as AppState;
      if (saved.version === SEED_VERSION) {
        // Older saves predate the privacy controls: fill them in rather than losing the user's data.
        saved.accessRequests ??= []; saved.accessLog ??= [];
        saved.settings.privacy ??= { mask: { contacts: true, payments: true, legal: true }, maxHours: 168, requireReason: true };
        // Saves made before the seed fix can hold two payments with one id: give the repeats a fresh id.
        const seen = new Set<string>();
        saved.payments.forEach((p) => { if (seen.has(p.id)) p.id = uid('pay'); seen.add(p.id); });
        state = saved; Object.assign(FX, saved.settings.fx);
      }
    }
  } catch {
    // A corrupt or unavailable cache falls back to the seed data.
  }
  // The website is a shared demo link: open straight into the app. Sign-in is simulated anyway, so nothing is
  // protected by it. The phone app keeps its Face ID screen, and Lock in the account menu still shows it here.
  if (Platform.OS === 'web' && !state.signedIn) state = { ...state, signedIn: true };
  hydrated = true;
  emit();
  // Rates drift a little each time the app opens, like a live feed would.
  setTimeout(() => act.refreshRates(), 1200);
}

let timer: ReturnType<typeof setTimeout> | undefined;
function persist() {
  clearTimeout(timer);
  timer = setTimeout(() => { AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {}); }, 250);
}

function mutate<T>(fn: (s: AppState) => T): T {
  const draft = JSON.parse(JSON.stringify(state)) as AppState;
  const result = fn(draft);
  state = draft;
  persist();
  emit();
  return result;
}

/* ───────── push notification listeners ───────── */
type PushListener = (n: Notice) => void;
let pushListener: PushListener | undefined;
export const onPush = (l: PushListener) => { pushListener = l; return () => { pushListener = undefined; }; };

/* ───────── helpers (operate on a draft) ───────── */
export const meId = (s: AppState) => (s.role === 'owner' ? 'u_owner' : s.role === 'admin' ? 'u_priya' : 'u_rahul');

function log(s: AppState, action: string, target: string, company?: CompanyId, before?: string, after?: string) {
  s.activity.unshift({ id: uid('a'), at: nowISO(), userId: meId(s), action, target, company, before, after });
}

function notify(s: AppState, n: Omit<Notice, 'id' | 'at' | 'read'>, delay = 700) {
  const notice: Notice = { ...n, id: uid('n'), at: nowISO(), read: false };
  s.notices.unshift(notice);
  setTimeout(() => { if (notice.forRoles.includes(state.role) && (!notice.forUserId || notice.forUserId === meId(state))) pushListener?.(notice); }, delay);
}

function nextRef(s: AppState, company: CompanyId, type: DocType | 'D' | 'IC' | 'GRN' | 'WO') {
  const c = s.companies[company];
  c.nextNo += 1;
  return `${c.invPrefix}-${type}-${c.nextNo}`;
}

export const bankFor = (s: AppState, company: CompanyId, currency: Currency) =>
  (s.banks.find((b) => b.company === company && b.currency === currency) ?? s.banks.find((b) => b.id === s.companies[company].defaultBankId)!).id;

const party = (s: AppState, id?: string) => s.parties.find((p) => p.id === id);
const productName = (s: AppState, id: string) => s.products.find((p) => p.id === id)?.model ?? id;
export const defaultWarehouse = (company: CompanyId) => (company === 'UK' ? 'London Heathrow' : 'Rotterdam');

interface DocInput {
  type: DocType; company: CompanyId; partyId: string; dealId?: string; currency: Currency; lines: Doc['lines']; vatCategory: string;
  terms: string; status: DocStatus; bankId?: string; notes?: string; attachments?: string[]; stockEffect?: boolean; ref?: string;
}
function makeDoc(s: AppState, i: DocInput): Doc {
  const vatRate = s.settings.vat?.[i.vatCategory] ?? VAT_CATEGORIES[i.vatCategory] ?? 0;
  const net = lineNet(i.lines);
  const date = nowISO();
  const doc: Doc = {
    id: uid('doc'), ref: i.ref ?? nextRef(s, i.company, i.type), type: i.type, company: i.company, partyId: i.partyId, dealId: i.dealId, currency: i.currency,
    lines: i.lines, vatCategory: i.vatCategory, vatRate, net, total: Math.round(net * (1 + vatRate)), paid: 0,
    bankId: i.bankId ?? bankFor(s, i.company, i.currency), date, due: addDays(date, 14), status: i.status, byId: meId(s), terms: i.terms, notes: i.notes,
    attachments: i.attachments ?? [], stockEffect: i.stockEffect, history: [{ at: date, byId: meId(s), action: 'Created' }],
  };
  s.docs.unshift(doc);
  return doc;
}

function docFromDeal(s: AppState, d: Deal, type: DocType, status: DocStatus) {
  const supplierSide = type === 'PO' || type === 'SINV';
  return makeDoc(s, {
    type, company: d.company, partyId: (supplierSide ? d.supplierId : d.clientId) ?? d.supplierId!, dealId: d.id, currency: d.currency,
    lines: d.lines.map((l) => ({ productId: l.productId, qty: l.qty, price: supplierSide ? l.buy : l.sell })), vatCategory: d.vatCategory, terms: d.terms, status,
    ref: type === 'SINV' ? `SUP-${6000 + s.docs.length}` : type === 'AWB' ? `AWB 176-${48300000 + s.docs.length * 41}` : undefined,
  });
}

function move(s: AppState, productId: string, company: CompanyId, warehouse: string, qty: number, type: MoveType, ref: string, extra: { reason?: string; dealId?: string } = {}) {
  s.movements.unshift({ id: uid('mv'), at: nowISO(), productId, company, warehouse, qty, type, ref, byId: meId(s), ...extra });
}

function addStock(s: AppState, productId: string, company: CompanyId, warehouse: string, qty: number, reserved = 0, unitCost?: number) {
  const lot = s.lots.find((l) => l.productId === productId && l.company === company && l.warehouse === warehouse);
  if (lot) {
    if (lot.qty === 0) lot.receivedAt = nowISO();
    lot.qty += qty;
    lot.reserved += reserved;
  } else {
    s.lots.push({ id: uid('lot'), productId, company, warehouse, qty, reserved, receivedAt: nowISO(), unitCost: unitCost ?? s.products.find((p) => p.id === productId)!.cost });
  }
}

/** Takes `qty` from a company's lots, oldest first. `fromReserved` consumes reservations too. */
function takeStock(s: AppState, productId: string, company: CompanyId, qty: number, fromReserved: boolean) {
  const lots = s.lots.filter((l) => l.productId === productId && l.company === company).sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
  let left = qty;
  for (const lot of lots) {
    const free = fromReserved ? lot.qty : lot.qty - lot.reserved;
    const take = Math.min(left, Math.max(0, free));
    lot.qty -= take;
    if (fromReserved) lot.reserved = Math.max(0, Math.min(lot.qty, lot.reserved - take));
    left -= take;
    if (!left) break;
  }
  return lots[0]?.warehouse ?? defaultWarehouse(company);
}

function reserveStock(s: AppState, productId: string, company: CompanyId, qty: number, dealId: string, ref: string) {
  let left = qty;
  for (const lot of s.lots.filter((l) => l.productId === productId && l.company === company)) {
    const take = Math.min(left, lot.qty - lot.reserved);
    if (take > 0) { lot.reserved += take; left -= take; move(s, productId, company, lot.warehouse, -take, 'reserve', ref, { dealId }); }
    if (!left) break;
  }
}
function releaseStock(s: AppState, d: Deal) {
  for (const line of d.lines) {
    let left = line.qty;
    for (const lot of s.lots.filter((l) => l.productId === line.productId && l.company === d.company)) {
      const give = Math.min(left, lot.reserved);
      if (give > 0) { lot.reserved -= give; left -= give; move(s, line.productId, d.company, lot.warehouse, give, 'release', d.ref, { dealId: d.id }); }
    }
  }
}

export interface PaymentInput { kind: PayKind; bankId: string; amount: number; currency: Currency; partyId?: string; docId?: string; dealId?: string; toBankId?: string; ref?: string; at?: string; method?: PayMethod; note?: string }
const INFLOW: PayKind[] = ['received', 'advance_received', 'deposit', 'transfer_in'];
export const PAY_LABEL: Record<PayKind, string> = {
  received: 'Payment received', advance_received: 'Advance received', deposit: 'Buyer deposit', paid: 'Payment paid', advance_paid: 'Advance paid',
  refund: 'Refund', charge: 'Bank charge', expense: 'Expense', transfer_in: 'Transfer in', transfer_out: 'Transfer out',
};

function postPayment(s: AppState, i: PaymentInput) {
  const bank = s.banks.find((b) => b.id === i.bankId)!;
  const inflow = INFLOW.includes(i.kind);
  const amount = Math.round(convert(i.amount, i.currency, bank.currency) * 100) / 100;
  const base: Payment = {
    id: uid('pay'), at: i.at ?? nowISO(), recordedAt: nowISO(), method: i.method, note: i.note, company: bank.company, bankId: bank.id, partyId: i.partyId, dealId: i.dealId, docId: i.docId, kind: i.kind,
    amount: inflow ? amount : -amount, currency: bank.currency, rate: FX[i.currency] / FX[bank.currency], byId: meId(s),
    ref: i.ref || `TXN${80_000 + s.payments.length * 7}`, matched: false,
  };
  s.payments.unshift(base);
  if (i.kind === 'transfer_out' && i.toBankId) {
    const to = s.banks.find((b) => b.id === i.toBankId)!;
    s.payments.unshift({ ...base, id: uid('pay'), company: to.company, bankId: to.id, kind: 'transfer_in', currency: to.currency, amount: Math.round(convert(i.amount, i.currency, to.currency) * 100) / 100 });
  }
  if (i.kind === 'charge') s.expenses.unshift({ id: uid('ex'), at: base.at, company: bank.company, category: 'Bank charges', bankId: bank.id, party: bank.name, amount });
  const doc = s.docs.find((d) => d.id === i.docId);
  if (doc && i.kind !== 'charge' && i.kind !== 'refund') {
    doc.paid = Math.min(doc.total, Math.round(doc.paid + convert(i.amount, i.currency, doc.currency)));
    if (doc.type === 'INV' || doc.type === 'PO' || doc.type === 'PI') doc.status = doc.paid >= doc.total ? 'paid' : 'part';
    doc.history.push({ at: base.at, byId: meId(s), action: `${PAY_LABEL[i.kind]} ${money(i.amount, i.currency)}` });
  }
  log(s, PAY_LABEL[i.kind], `${bank.name} · ${money(i.amount, i.currency)}`, bank.company);
  return base;
}

function markStage(s: AppState, d: Deal, stage: StageKey, at?: string) {
  d.done[stage] = { at: at ?? nowISO(), byId: meId(s) };
}

export const nextStage = (d: Deal): StageKey | undefined => STAGES[d.type].find((k) => !d.done[k]);

/* ───────── actions ───────── */
export const act = {
  signIn: () => mutate((s) => { s.signedIn = true; log(s, 'Signed in with two-step verification', 'This device'); }),
  signOut: () => mutate((s) => { s.signedIn = false; }),
  setRole: (role: Role) => mutate((s) => { s.role = role; if (role === 'employee') s.scope = 'UK'; if (role === 'owner') s.scope = 'ALL'; }),
  setScope: (scope: Scope) => mutate((s) => { s.scope = scope; }),
  setSettings: (patch: Partial<Settings>) => mutate((s) => { Object.assign(s.settings, patch); }),
  reset: () => mutate((s) => { const fresh = buildSeed(); fresh.signedIn = true; fresh.settings.theme = s.settings.theme; Object.assign(s, fresh); }),

  createDeal: (i: { type: Deal['type']; company: CompanyId; clientId?: string; supplierId?: string; currency: Currency; lines: Line[]; terms: string; vatCategory: string; source?: 'manual' | 'mercer'; notes?: string }) =>
    mutate((s) => {
      const owner = party(s, i.clientId)?.ownerId;
      const d: Deal = {
        ...i, id: uid('d'), ref: nextRef(s, i.company, 'D'), employeeId: s.role === 'employee' ? meId(s) : owner ?? meId(s), status: 'pending',
        createdAt: nowISO(), done: {}, source: i.source ?? 'manual',
      };
      s.deals.unshift(d);
      log(s, 'Created deal', d.ref, d.company);
      notify(s, { kind: 'approval', title: 'New deal awaiting approval', body: `${d.ref} · ${party(s, d.clientId ?? d.supplierId)?.name}`, route: `/deal/${d.id}`, forRoles: ['owner', 'admin'] });
      return d.id;
    }),

  approveDeal: (id: string) => mutate((s) => {
    const d = s.deals.find((x) => x.id === id)!;
    d.status = 'active';
    if (d.type === 'sell') d.lines.forEach((l) => reserveStock(s, l.productId, d.company, l.qty, d.id, d.ref));
    const pi = s.docs.find((x) => x.dealId === id && x.type === 'PI' && x.status === 'pending');
    if (pi) { pi.status = 'approved'; pi.history.push({ at: nowISO(), byId: meId(s), action: 'Approved' }); }
    log(s, 'Approved deal', d.ref, d.company, 'Pending', 'Active');
    notify(s, { kind: 'approval', title: 'Deal approved', body: `${d.ref} is now active.`, route: `/deal/${d.id}`, forRoles: ['employee', 'admin'], forUserId: undefined });
  }),

  cancelDeal: (id: string, why: string) => mutate((s) => {
    const d = s.deals.find((x) => x.id === id)!;
    if (d.type === 'sell' && d.status === 'active' && !d.done.shipping) releaseStock(s, d);
    log(s, 'Cancelled deal', d.ref, d.company, d.status, 'Cancelled');
    d.status = 'cancelled';
    d.notes = why;
  }),

  runStage: (id: string, opts: { bankId?: string; amount?: number; warehouse?: string; at?: string; method?: PayMethod; ref?: string } = {}) => mutate((s) => {
    const d = s.deals.find((x) => x.id === id)!;
    const stage = nextStage(d);
    if (!stage || d.status !== 'active') return;
    const value = lineNet(d.lines.map((l) => ({ qty: l.qty, price: l.sell })));
    const cost = lineNet(d.lines.map((l) => ({ qty: l.qty, price: l.buy })));
    const docType = STAGE_DOC[stage];
    let doc: Doc | undefined;
    if (docType) {
      const existing = s.docs.find((x) => x.dealId === d.id && x.type === docType);
      doc = existing ?? docFromDeal(s, d, docType, docType === 'PO' || docType === 'INV' || docType === 'PI' ? 'approved' : 'filed');
      if (stage === 'buyerPO') doc.signed = true;
    }
    const po = s.docs.find((x) => x.dealId === d.id && x.type === 'PO');
    const pi = s.docs.find((x) => x.dealId === d.id && x.type === 'PI');
    const bankId = opts.bankId ?? bankFor(s, d.company, d.currency);
    // The date the money actually moved, which may be earlier than the day it is recorded.
    const when = { at: opts.at, method: opts.method, ref: opts.ref };
    const post = (i: PaymentInput) => { if (i.amount > 0) postPayment(s, { ...i, ...when }); };
    if (stage === 'deposit') post({ kind: 'deposit', bankId, amount: opts.amount ?? Math.round(value * 0.2), currency: d.currency, partyId: d.clientId, dealId: d.id });
    if (stage === 'advance') post({ kind: 'advance_paid', bankId, amount: opts.amount ?? Math.round(cost * 0.3), currency: d.currency, partyId: d.supplierId, dealId: d.id, docId: po?.id });
    if (stage === 'supplierPayment') {
      const loose = s.payments.filter((p) => p.dealId === d.id && !p.docId && (p.kind === 'paid' || p.kind === 'advance_paid')).reduce((a, p) => a + Math.abs(convert(p.amount, p.currency, d.currency)), 0);
      post({ kind: 'paid', bankId, amount: opts.amount ?? Math.max(0, (po ? po.total - po.paid : cost) - Math.round(loose)), currency: d.currency, partyId: d.supplierId, dealId: d.id, docId: po?.id });
    }
    if (stage === 'payment') {
      const deposits = s.payments.filter((p) => p.dealId === d.id && p.kind === 'deposit').reduce((a, p) => a + convert(p.amount, p.currency, d.currency), 0);
      // Part payments recorded before a proforma existed are tied to the deal but not to a document.
      const loose = s.payments.filter((p) => p.dealId === d.id && !p.docId && (p.kind === 'received' || p.kind === 'advance_received')).reduce((a, p) => a + convert(p.amount, p.currency, d.currency), 0);
      const due = Math.max(0, (pi ? pi.total - pi.paid : value) - Math.round(deposits) - Math.round(loose));
      if (due > 0 || opts.amount) postPayment(s, { ...when, kind: 'received', bankId, amount: opts.amount ?? due, currency: d.currency, partyId: d.clientId, dealId: d.id, docId: pi?.id });
      notify(s, { kind: 'payment', title: 'Payment received', body: `${party(s, d.clientId)?.name} · ${d.ref}`, route: `/deal/${d.id}`, forRoles: ['owner', 'admin'] });
      if (opts.amount !== undefined && opts.amount < due) return; // partial payment: the stage stays open
      const settled = s.docs.find((x) => x.id === pi?.id);
      if (settled) { settled.paid = settled.total; settled.status = 'paid'; } // deposits already held cover the rest
    }
    if (stage === 'arrival') {
      const warehouse = opts.warehouse ?? defaultWarehouse(d.company);
      d.lines.forEach((l) => {
        const gbp = Math.round(l.buy * FX[d.currency]);
        addStock(s, l.productId, d.company, warehouse, l.qty, d.type === 'b2b' ? l.qty : 0, gbp);
        move(s, l.productId, d.company, warehouse, l.qty, 'arrival', nextRef(s, d.company, 'GRN'), { dealId: d.id });
      });
      notify(s, { kind: 'arrival', title: 'Goods arrived', body: `${d.ref} booked into ${warehouse}.`, route: `/deal/${d.id}`, forRoles: ['owner', 'admin', 'employee'] });
    }
    if (stage === 'shipping') {
      d.lines.forEach((l) => { const wh = takeStock(s, l.productId, d.company, l.qty, true); move(s, l.productId, d.company, wh, -l.qty, 'sale', d.ref, { dealId: d.id }); });
    }
    if (stage === 'prealert' || stage === 'shipAlert') {
      const kind = stage === 'prealert' ? 'Pre-alert' : 'Shipping alert';
      const c = party(s, d.clientId)!;
      s.emails.unshift({ id: uid('em'), at: nowISO(), kind, to: c.email, subject: `${kind} · ${d.ref}`, body: `${kind} for ${d.ref}.`, dealId: d.id, byId: meId(s), attachments: [] });
    }
    if (stage === 'invoice' && doc) {
      const received = s.payments.filter((p) => p.dealId === d.id && (p.kind === 'received' || p.kind === 'advance_received' || p.kind === 'deposit')).reduce((a, p) => a + convert(p.amount, p.currency, d.currency), 0);
      doc.paid = Math.min(doc.total, Math.round(received));
      doc.status = doc.paid >= doc.total - 1 ? 'paid' : doc.paid > 0 ? 'part' : 'sent';
      if (doc.status === 'paid') doc.paid = doc.total;
    }
    markStage(s, d, stage, ['deposit', 'advance', 'supplierPayment', 'payment'].includes(stage) ? opts.at : undefined);
    if (stage === 'po' && d.type === 'b2b' && !d.done.proforma) {
      if (!s.docs.some((x) => x.dealId === d.id && x.type === 'PI')) docFromDeal(s, d, 'PI', 'approved');
      markStage(s, d, 'proforma');
    }
    if (!nextStage(d)) d.status = 'completed';
    log(s, STAGE_LABEL[stage].title, d.ref, d.company);
  }),

  createPO: (i: { company: CompanyId; supplierId: string; productId: string; qty: number; price: number; currency: Currency; terms: string; delivery: string; notes: string; attachments: string[] }) =>
    mutate((s) => {
      const p = s.products.find((x) => x.id === i.productId)!;
      const authorised = s.role !== 'employee';
      const d: Deal = {
        id: uid('d'), ref: nextRef(s, i.company, 'D'), type: 'buy', company: i.company, supplierId: i.supplierId, employeeId: meId(s), currency: i.currency,
        lines: [{ productId: i.productId, qty: i.qty, buy: i.price, sell: Math.round(p.price / FX[i.currency]) }],
        vatCategory: i.company === 'NL' ? 'EU supply — reverse charge' : 'Standard 20%', terms: i.terms, status: authorised ? 'active' : 'pending', createdAt: nowISO(), done: {}, source: 'manual', notes: i.notes, delivery: i.delivery,
      };
      s.deals.unshift(d);
      markStage(s, d, 'check');
      const doc = docFromDeal(s, d, 'PO', authorised ? 'sent' : 'pending');
      doc.notes = i.notes;
      doc.attachments = i.attachments;
      markStage(s, d, 'po');
      log(s, 'Raised purchase order', `${doc.ref} · ${party(s, i.supplierId)?.name}`, i.company);
      if (!authorised) notify(s, { kind: 'approval', title: 'Purchase order awaiting approval', body: doc.ref, route: `/doc/${doc.id}`, forRoles: ['owner', 'admin'] });
      return { dealId: d.id, docId: doc.id };
    }),

  createPI: (i: { company: CompanyId; clientId: string; currency: Currency; lines: Line[]; vatCategory: string; terms: string; notes?: string; submit: boolean }) =>
    mutate((s) => {
      const d: Deal = {
        id: uid('d'), ref: nextRef(s, i.company, 'D'), type: 'sell', company: i.company, clientId: i.clientId, employeeId: s.role === 'employee' ? meId(s) : party(s, i.clientId)?.ownerId ?? meId(s),
        currency: i.currency, lines: i.lines, vatCategory: i.vatCategory, terms: i.terms, status: 'pending', createdAt: nowISO(), done: {}, source: 'manual', notes: i.notes,
      };
      s.deals.unshift(d);
      const doc = docFromDeal(s, d, 'PI', i.submit ? 'pending' : 'draft');
      doc.notes = i.notes;
      markStage(s, d, 'proforma');
      if (i.submit) {
        doc.history.push({ at: nowISO(), byId: meId(s), action: 'Submitted for approval' });
        notify(s, { kind: 'pi', title: 'Employee submitted a PI', body: `${doc.ref} · ${party(s, i.clientId)?.name}`, route: `/doc/${doc.id}`, forRoles: ['owner', 'admin'] });
      }
      log(s, 'Created proforma invoice', `${doc.ref} · ${party(s, i.clientId)?.name}`, i.company);
      return { dealId: d.id, docId: doc.id };
    }),

  docAction: (id: string, action: 'submit' | 'approve' | 'reject' | 'changes' | 'send', note?: string) => mutate((s) => {
    const doc = s.docs.find((x) => x.id === id)!;
    const map = { submit: ['pending', 'Submitted for approval'], approve: ['approved', 'Approved'], reject: ['rejected', 'Rejected'], changes: ['changes', 'Changes requested'], send: ['sent', 'Sent to counterparty'] } as const;
    const [status, label] = map[action];
    log(s, `${label} · ${DOC_LABEL[doc.type]}`, doc.ref, doc.company, doc.status, status);
    if (!(action === 'send' && (doc.status === 'paid' || doc.status === 'part' || doc.status === 'filed'))) doc.status = status;
    doc.history.push({ at: nowISO(), byId: meId(s), action: note ? `${label}: ${note}` : label });
    const d = s.deals.find((x) => x.id === doc.dealId);
    if (d && d.status === 'pending' && action === 'approve' && (doc.type === 'PI' || doc.type === 'PO')) {
      d.status = 'active';
      if (d.type === 'sell') d.lines.forEach((l) => reserveStock(s, l.productId, d.company, l.qty, d.id, d.ref));
    }
    if (action === 'send') s.emails.unshift({ id: uid('em'), at: nowISO(), kind: DOC_LABEL[doc.type], to: party(s, doc.partyId)?.email ?? '', subject: `${DOC_LABEL[doc.type]} ${doc.ref}`, body: 'Please find the document attached.', dealId: doc.dealId, byId: meId(s), attachments: [doc.ref] });
    if (action === 'reject' || action === 'changes') notify(s, { kind: 'pi', title: label, body: `${doc.ref}${note ? ` · ${note}` : ''}`, route: `/doc/${doc.id}`, forRoles: ['employee'], forUserId: doc.byId });
  }),

  invoiceFromProforma: (id: string) => mutate((s) => {
    const pi = s.docs.find((x) => x.id === id)!;
    const existing = s.docs.find((x) => x.type === 'INV' && x.dealId === pi.dealId);
    if (existing) return existing.id;
    const inv = makeDoc(s, { type: 'INV', company: pi.company, partyId: pi.partyId, dealId: pi.dealId, currency: pi.currency, lines: pi.lines, vatCategory: pi.vatCategory, terms: pi.terms, status: 'approved', bankId: pi.bankId });
    inv.paid = pi.paid;
    inv.status = inv.paid >= inv.total ? 'paid' : inv.paid > 0 ? 'part' : 'approved';
    log(s, 'Converted proforma to invoice', `${pi.ref} → ${inv.ref}`, pi.company);
    return inv.id;
  }),

  /** Issues one invoice per currency, with each line converted into the currency chosen for it. */
  splitInvoices: (id: string, currencies: Currency[]) => mutate((s) => {
    const pi = s.docs.find((x) => x.id === id)!;
    const existing = s.docs.filter((x) => x.type === 'INV' && x.dealId === pi.dealId);
    if (existing.length) return existing[0].id;
    const made = [...new Set(currencies)].map((currency) => makeDoc(s, {
      type: 'INV', company: pi.company, partyId: pi.partyId, dealId: pi.dealId, currency, vatCategory: pi.vatCategory, terms: pi.terms, status: 'approved',
      lines: pi.lines.filter((_, i) => currencies[i] === currency).map((l) => ({ ...l, price: Math.round(convert(l.price, pi.currency, currency)) })),
    }));
    log(s, `Issued ${made.length} invoices by currency`, pi.ref, pi.company);
    return made[0].id;
  }),

  setDocBank: (id: string, bankId: string) => mutate((s) => { const d = s.docs.find((x) => x.id === id)!; d.bankId = bankId; d.history.push({ at: nowISO(), byId: meId(s), action: `Bank set to ${s.banks.find((b) => b.id === bankId)!.name}` }); }),
  attach: (docId: string, name: string) => mutate((s) => { const d = s.docs.find((x) => x.id === docId)!; d.attachments.push(name); d.history.push({ at: nowISO(), byId: meId(s), action: `Attached ${name}` }); log(s, 'Attached file', `${name} → ${d.ref}`, d.company); }),
  uploadDoc: (i: { type: DocType; dealId: string }) => mutate((s) => { const d = s.deals.find((x) => x.id === i.dealId)!; const doc = docFromDeal(s, d, i.type, 'filed'); if (i.type === 'BPO' || i.type === 'PI') doc.signed = true; log(s, `Uploaded ${DOC_LABEL[i.type]}`, d.ref, d.company); return doc.id; }),
  signDoc: (id: string) => mutate((s) => { const d = s.docs.find((x) => x.id === id)!; d.signed = true; d.history.push({ at: nowISO(), byId: meId(s), action: 'Signed copy filed' }); log(s, 'Filed signed copy', d.ref, d.company); }),
  verifyVat: (partyId: string) => mutate((s) => { const p = party(s, partyId)!; p.vatVerified = true; log(s, 'Verified VAT number', p.name, p.company, 'Pending', 'Verified'); }),

  createNote: (i: { type: 'CN' | 'DN'; invoiceId: string; qty: number; price: number; reason: string; stockEffect: boolean }) => mutate((s) => {
    const inv = s.docs.find((x) => x.id === i.invoiceId)!;
    const line = { productId: inv.lines[0].productId, qty: i.qty, price: i.price };
    const doc = makeDoc(s, { type: i.type, company: inv.company, partyId: inv.partyId, dealId: inv.dealId, currency: inv.currency, lines: [line], vatCategory: inv.vatCategory, terms: inv.terms, status: 'approved', notes: i.reason, stockEffect: i.stockEffect });
    if (i.type === 'CN') {
      inv.paid = Math.min(inv.total, inv.paid + doc.total);
      if (inv.paid >= inv.total) inv.status = 'paid';
      if (i.stockEffect) { addStock(s, line.productId, inv.company, defaultWarehouse(inv.company), line.qty); move(s, line.productId, inv.company, defaultWarehouse(inv.company), line.qty, 'return', doc.ref, { reason: i.reason, dealId: inv.dealId }); }
    } else {
      inv.total += doc.total;
      if (inv.status === 'paid') inv.status = 'part';
    }
    inv.history.push({ at: nowISO(), byId: meId(s), action: `${DOC_LABEL[i.type]} ${doc.ref} applied` });
    log(s, `Raised ${DOC_LABEL[i.type].toLowerCase()}`, `${doc.ref} against ${inv.ref}`, inv.company);
    return doc.id;
  }),

  recordPayment: (i: PaymentInput) => mutate((s) => {
    const p = postPayment(s, i);
    if (i.kind === 'received') notify(s, { kind: 'payment', title: 'Payment received', body: `${party(s, i.partyId)?.name ?? 'Client'} · ${money(i.amount, i.currency)}`, route: `/finance/bank/${i.bankId}`, forRoles: ['owner', 'admin'] });
    return p.id;
  }),
  /** One instalment on a deal, either side: a buyer paying in, or us paying a supplier. Any bank, any past date. */
  recordDealPayment: (i: { dealId: string; side?: 'buyer' | 'supplier'; bankId: string; amount: number; currency: Currency; at?: string; method?: PayMethod; ref?: string; note?: string; final?: boolean }) => mutate((s) => {
    const d = s.deals.find((x) => x.id === i.dealId)!;
    const supplier = i.side === 'supplier';
    const doc = supplier ? s.docs.find((x) => x.dealId === d.id && x.type === 'PO') : s.docs.find((x) => x.dealId === d.id && x.type === 'INV') ?? s.docs.find((x) => x.dealId === d.id && x.type === 'PI');
    const kind: PayKind = supplier ? (i.final ? 'paid' : 'advance_paid') : i.final ? 'received' : 'advance_received';
    const p = postPayment(s, { kind, bankId: i.bankId, amount: i.amount, currency: i.currency, partyId: supplier ? d.supplierId : d.clientId, dealId: d.id, docId: doc?.id, at: i.at, method: i.method, ref: i.ref, note: i.note });
    if (!supplier) notify(s, { kind: 'payment', title: i.final ? 'Balance received' : 'Part payment received', body: `${party(s, d.clientId)?.name} · ${d.ref} · ${money(i.amount, i.currency)}`, route: `/deal/${d.id}`, forRoles: ['owner', 'admin'] });
    return p.id;
  }),
  matchStatement: (bankId: string) => mutate((s) => { let n = 0; s.payments.forEach((p) => { if (p.bankId === bankId && !p.matched) { p.matched = true; n++; } }); log(s, 'Matched bank statement', `${n} transactions`); return n; }),

  writeOff: (i: { productId: string; company: CompanyId; qty: number; reason: string }) => mutate((s) => {
    const wh = takeStock(s, i.productId, i.company, i.qty, false);
    move(s, i.productId, i.company, wh, -i.qty, 'writeoff', nextRef(s, i.company, 'WO'), { reason: i.reason });
    s.expenses.unshift({ id: uid('ex'), at: nowISO(), company: i.company, category: 'Stock write-off', bankId: s.companies[i.company].defaultBankId, party: i.reason, amount: i.qty * s.products.find((p) => p.id === i.productId)!.cost });
    log(s, `Wrote off ${i.qty} units (${i.reason})`, productName(s, i.productId), i.company);
  }),
  adjustStock: (i: { productId: string; company: CompanyId; warehouse: string; delta: number; reason: string }) => mutate((s) => {
    if (i.delta >= 0) addStock(s, i.productId, i.company, i.warehouse, i.delta);
    else takeStock(s, i.productId, i.company, -i.delta, false);
    move(s, i.productId, i.company, i.warehouse, i.delta, 'adjust', 'ADJ', { reason: i.reason });
    log(s, `Adjusted stock ${i.delta > 0 ? '+' : ''}${i.delta}`, productName(s, i.productId), i.company);
  }),
  receiveStock: (i: { productId: string; company: CompanyId; warehouse: string; qty: number }) => mutate((s) => {
    addStock(s, i.productId, i.company, i.warehouse, i.qty);
    move(s, i.productId, i.company, i.warehouse, i.qty, 'arrival', nextRef(s, i.company, 'GRN'));
    log(s, `Booked in ${i.qty} units`, productName(s, i.productId), i.company);
  }),
  reserve: (i: { productId: string; company: CompanyId; qty: number; ref: string }) => mutate((s) => {
    reserveStock(s, i.productId, i.company, i.qty, '', i.ref);
    log(s, `Reserved ${i.qty} units for ${i.ref}`, productName(s, i.productId), i.company);
  }),
  warehouseMove: (i: { productId: string; company: CompanyId; from: string; to: string; qty: number }) => mutate((s) => {
    const lot = s.lots.find((l) => l.productId === i.productId && l.company === i.company && l.warehouse === i.from)!;
    lot.qty -= i.qty;
    addStock(s, i.productId, i.company, i.to, i.qty);
    move(s, i.productId, i.company, i.from, -i.qty, 'transfer_out', 'WH-MOVE');
    move(s, i.productId, i.company, i.to, i.qty, 'transfer_in', 'WH-MOVE');
    log(s, `Moved ${i.qty} units ${i.from} → ${i.to}`, productName(s, i.productId), i.company);
  }),

  createTransfer: (i: { from: CompanyId; to: CompanyId; currency: Currency; lines: Line[] }) => mutate((s) => {
    const value = lineNet(i.lines.map((l) => ({ qty: l.qty, price: l.sell })));
    s.companies[i.from].nextNo += 1;
    const ref = `IC-${String(s.companies[i.from].nextNo).padStart(4, '0')}`;
    const lines = i.lines.map((l) => ({ productId: l.productId, qty: l.qty, price: l.sell }));
    const vatCategory = 'EU supply — reverse charge';
    const base = { currency: i.currency, lines, vatCategory, terms: 'Intercompany · settle monthly', status: 'approved' as const, notes: `Intercompany transfer ${ref}` };
    const fromName = i.from === 'UK' ? 'ic_uk' : 'ic_nl';
    const toName = i.to === 'UK' ? 'ic_uk' : 'ic_nl';
    makeDoc(s, { ...base, type: 'PI', company: i.from, partyId: toName });
    makeDoc(s, { ...base, type: 'PO', company: i.to, partyId: fromName });
    makeDoc(s, { ...base, type: 'INV', company: i.from, partyId: toName });
    // The receiving company books the same invoice as a supplier bill, so both sets of books match.
    makeDoc(s, { ...base, type: 'SINV', company: i.to, partyId: fromName });
    i.lines.forEach((l) => { const wh = takeStock(s, l.productId, i.from, l.qty, false); move(s, l.productId, i.from, wh, -l.qty, 'transfer_out', ref); });
    s.transfers.unshift({ id: uid('t'), ref, from: i.from, to: i.to, currency: i.currency, lines: i.lines, value, status: 'transit', sentAt: nowISO(), settled: 0 });
    log(s, 'Created intercompany transfer', `${ref} · ${i.from} → ${i.to}`, i.from);
    return ref;
  }),
  receiveTransfer: (id: string) => mutate((s) => {
    const t = s.transfers.find((x) => x.id === id)!;
    if (t.status === 'received') return;
    t.status = 'received';
    t.receivedAt = nowISO();
    t.lines.forEach((l) => { addStock(s, l.productId, t.to, defaultWarehouse(t.to), l.qty); move(s, l.productId, t.to, defaultWarehouse(t.to), l.qty, 'transfer_in', t.ref); });
    log(s, 'Received intercompany transfer', t.ref, t.to);
    notify(s, { kind: 'arrival', title: 'Goods arrived', body: `${t.ref} booked into ${defaultWarehouse(t.to)}.`, route: '/transfers', forRoles: ['owner', 'admin'] });
  }),
  settleTransfer: (id: string) => mutate((s) => {
    const t = s.transfers.find((x) => x.id === id)!;
    const amount = t.value - t.settled;
    postPayment(s, { kind: 'paid', bankId: bankFor(s, t.to, t.currency), amount, currency: t.currency, ref: t.ref });
    postPayment(s, { kind: 'received', bankId: bankFor(s, t.from, t.currency), amount, currency: t.currency, ref: t.ref });
    t.settled = t.value;
    // The invoice, supplier bill and purchase order of this transfer are now paid on both sides.
    s.docs.filter((d) => d.notes === `Intercompany transfer ${t.ref}` && ['INV', 'SINV', 'PO'].includes(d.type)).forEach((d) => { d.paid = d.total; d.status = 'paid'; });
    log(s, 'Settled intercompany transfer', t.ref, t.to);
  }),

  sendEmail: (e: Omit<Email, 'id' | 'at' | 'byId'>) => mutate((s) => { s.emails.unshift({ ...e, id: uid('em'), at: nowISO(), byId: meId(s) }); log(s, `Sent ${e.kind}`, e.to); }),
  /** A payment reminder: one email for the chosen invoices, noted on each invoice's history. */
  sendReminder: (i: { partyId: string; docIds: string[]; tone: ReminderTone; to: string; subject: string; body: string; statement: boolean }) => mutate((s) => {
    const p = s.parties.find((x) => x.id === i.partyId)!;
    const docs = s.docs.filter((d) => i.docIds.includes(d.id));
    const label = i.tone === 'final' ? 'Final notice' : i.tone === 'firm' ? 'Firm reminder' : 'Friendly reminder';
    s.emails.unshift({ id: uid('em'), at: nowISO(), kind: 'Payment reminder', tone: i.tone, partyId: p.id, to: i.to, subject: i.subject, body: i.body, dealId: docs[0]?.dealId, byId: meId(s), attachments: [...docs.map((d) => d.ref), ...(i.statement ? [`Statement ${p.name}.pdf`] : [])] });
    docs.forEach((d) => d.history.push({ at: nowISO(), byId: meId(s), action: `${label} sent to ${i.to}` }));
    log(s, `Sent ${label.toLowerCase()}`, `${p.name} · ${docs.map((d) => d.ref).join(', ')}`, p.company);
  }),
  saveTemplate: (name: string, t: { subject: string; body: string }) => mutate((s) => { s.settings.templates[name] = t; log(s, 'Edited email template', name); }),

  addTask: (t: Pick<Task, 'assigneeId' | 'title' | 'priority' | 'due' | 'related'>) => mutate((s) => {
    s.tasks.unshift({ ...t, id: uid('tk'), done: false, byId: meId(s), at: nowISO() });
    notify(s, { kind: 'task', title: `Instruction sent to ${s.users.find((u) => u.id === t.assigneeId)?.name.split(' ')[0]}`, body: t.title, route: '/tasks', forRoles: ['owner', 'employee', 'admin'] });
    log(s, 'Assigned task', `${s.users.find((u) => u.id === t.assigneeId)?.name}: ${t.title}`);
  }),
  toggleTask: (id: string) => mutate((s) => { const t = s.tasks.find((x) => x.id === id)!; t.done = !t.done; log(s, t.done ? 'Completed task' : 'Reopened task', t.title); }),

  assignClient: (clientId: string, userId: string) => mutate((s) => {
    const c = party(s, clientId)!;
    const before = s.users.find((u) => u.id === c.ownerId)?.name;
    c.ownerId = userId;
    log(s, 'Reassigned client', c.name, c.company, before, s.users.find((u) => u.id === userId)?.name);
  }),
  reassignAll: (fromId: string, toId: string) => mutate((s) => {
    const mine = s.parties.filter((p) => p.kind === 'client' && p.ownerId === fromId);
    mine.forEach((c) => { c.ownerId = toId; });
    log(s, `Reassigned ${mine.length} clients`, `${s.users.find((u) => u.id === fromId)?.name} → ${s.users.find((u) => u.id === toId)?.name}`);
    return mine.length;
  }),
  registerLead: (name: string, country: string) => mutate((s) => {
    const clash = s.leads.find((l) => l.name.trim().toLowerCase() === name.trim().toLowerCase());
    if (clash) { clash.status = 'conflict'; clash.conflictById = meId(s); log(s, 'Lead conflict raised', name); return false; }
    s.leads.unshift({ id: uid('l'), name, country, byId: meId(s), at: nowISO(), status: 'held' });
    log(s, 'Registered lead', name);
    return true;
  }),
  mapLead: (id: string, userId: string) => mutate((s) => {
    const l = s.leads.find((x) => x.id === id)!;
    l.status = 'mapped';
    l.byId = userId;
    s.parties.push({ id: uid('c'), name: l.name, kind: 'client', country: l.country, contact: 'Accounts team', email: 'accounts@client.example', phone: '—', vat: 'Not provided', vatVerified: false, company: userId === 'u_sanne' || userId === 'u_daan' ? 'NL' : 'UK', ownerId: userId, creditLimit: 25000, since: nowISO(), reliability: 0, onTimePct: 0 });
    log(s, 'Mapped lead to employee', `${l.name} → ${s.users.find((u) => u.id === userId)?.name}`);
  }),
  addParty: (i: { name: string; kind: 'client' | 'supplier'; country: string; company: CompanyId }) => mutate((s) => {
    s.parties.push({ id: uid(i.kind === 'client' ? 'c' : 's'), ...i, contact: 'Accounts team', email: 'accounts@partner.example', phone: '—', vat: 'Not provided', vatVerified: false, ownerId: meId(s), creditLimit: i.kind === 'client' ? 25000 : 0, since: nowISO(), reliability: i.kind === 'supplier' ? 70 : 0, onTimePct: i.kind === 'supplier' ? 70 : 0 });
    log(s, `Added ${i.kind}`, i.name, i.company);
  }),
  setCreditLimit: (id: string, limit: number) => mutate((s) => { const c = party(s, id)!; log(s, 'Changed credit limit', c.name, c.company, money(c.creditLimit), money(limit)); c.creditLimit = limit; }),
  grantAccess: (g: { userId: string; clientIds: string[] | 'all' | 'mine'; hours: number; fields: PrivacyField[]; reason?: string; startsInHours?: number }) => mutate((s) => {
    const hours = Math.min(g.hours, s.settings.privacy.maxHours);
    const from = Date.now() + (g.startsInHours ?? 0) * 3_600_000;
    s.grants.push({ id: uid('g'), userId: g.userId, clientIds: g.clientIds, from, until: from + hours * 3_600_000, fields: g.fields, reason: g.reason, byId: meId(s), at: nowISO() });
    const who = s.users.find((u) => u.id === g.userId)!.name;
    const what = g.clientIds === 'all' ? 'all clients' : g.clientIds === 'mine' ? 'their own clients' : `${g.clientIds.length} client${g.clientIds.length === 1 ? '' : 's'}`;
    s.accessLog.unshift({ id: uid('al'), at: nowISO(), userId: g.userId, kind: 'grant', action: `Access given for ${hours}h`, detail: `${what} · ${g.fields.length ? g.fields.join(', ') : 'view only'}${g.reason ? ` · ${g.reason}` : ''}` });
    log(s, `Granted ${hours}h access`, who);
  }),
  revokeGrant: (id: string) => mutate((s) => {
    const g = s.grants.find((x) => x.id === id); if (!g || g.revokedAt) return;
    g.revokedAt = Date.now();
    s.accessLog.unshift({ id: uid('al'), at: nowISO(), userId: g.userId, kind: 'revoke', action: 'Access closed early', detail: s.users.find((u) => u.id === g.userId)?.name });
    log(s, 'Revoked temporary access', s.users.find((u) => u.id === g.userId)?.name ?? id);
  }),
  extendGrant: (id: string, hours: number) => mutate((s) => {
    const g = s.grants.find((x) => x.id === id); if (!g) return;
    g.until = Math.max(g.until, Date.now()) + hours * 3_600_000; g.revokedAt = undefined;
    s.accessLog.unshift({ id: uid('al'), at: nowISO(), userId: g.userId, kind: 'grant', action: `Access extended by ${hours}h`, detail: s.users.find((u) => u.id === g.userId)?.name });
  }),
  setPrivacy: (patch: Partial<AppState['settings']['privacy']> & { field?: PrivacyField; on?: boolean }) => mutate((s) => {
    const { field, on, ...rest } = patch;
    Object.assign(s.settings.privacy, rest);
    if (field) s.settings.privacy.mask[field] = !!on;
    s.accessLog.unshift({ id: uid('al'), at: nowISO(), userId: meId(s), kind: 'policy', action: field ? `${on ? 'Hidden' : 'Shown'} by default: ${field}` : 'Privacy limits changed' });
  }),
  requestAccess: (clientId: string, fields: PrivacyField[], reason: string, hours: number) => mutate((s) => {
    s.accessRequests.unshift({ id: uid('ar'), userId: meId(s), clientId, fields, reason, hours, at: nowISO(), status: 'pending' });
    const c = party(s, clientId);
    s.accessLog.unshift({ id: uid('al'), at: nowISO(), userId: meId(s), clientId, kind: 'request', action: `Asked to see ${fields.join(', ')}`, detail: reason });
    notify(s, { kind: 'access', title: 'Access request', body: `${s.users.find((u) => u.id === meId(s))?.name} · ${c?.name}`, route: '/map-clients', forRoles: ['owner', 'admin'] });
  }),
  decideRequest: (id: string, approve: boolean, hours?: number) => mutate((s) => {
    const r = s.accessRequests.find((x) => x.id === id); if (!r || r.status !== 'pending') return;
    r.status = approve ? 'approved' : 'denied'; r.decidedAt = nowISO();
    if (approve) {
      const h = Math.min(hours ?? r.hours, s.settings.privacy.maxHours);
      s.grants.push({ id: uid('g'), userId: r.userId, clientIds: [r.clientId], from: Date.now(), until: Date.now() + h * 3_600_000, fields: r.fields, reason: r.reason, byId: meId(s), at: nowISO() });
      s.accessLog.unshift({ id: uid('al'), at: nowISO(), userId: r.userId, clientId: r.clientId, kind: 'grant', action: `Request approved for ${h}h`, detail: r.fields.join(', ') });
    } else s.accessLog.unshift({ id: uid('al'), at: nowISO(), userId: r.userId, clientId: r.clientId, kind: 'deny', action: 'Request declined', detail: r.fields.join(', ') });
  }),
  /** An employee tapping "reveal" on masked details. Every reveal is written to the audit trail. */
  logReveal: (clientId: string, field: PrivacyField) => mutate((s) => {
    s.accessLog.unshift({ id: uid('al'), at: nowISO(), userId: meId(s), clientId, kind: 'reveal', action: `Viewed ${field}`, detail: party(s, clientId)?.name });
  }),
  updateUser: (id: string, patch: Partial<AppState['users'][number]>) => mutate((s) => { const u = s.users.find((x) => x.id === id)!; Object.assign(u, patch); log(s, 'Updated user', u.name); }),
  addUser: (name: string, role: Role) => mutate((s) => { s.users.push({ id: uid('u'), name, role, title: role === 'admin' ? 'Admin' : 'Trader', commissionPct: 5, probation: true, active: true, twoStep: false, deviceApproved: false }); log(s, 'Invited user', name); }),

  addMemory: (m: Omit<Memory, 'id' | 'updatedAt'>) => mutate((s) => { s.memories.unshift({ ...m, id: uid('m'), updatedAt: nowISO() }); }),
  editMemory: (id: string, text: string) => mutate((s) => { const m = s.memories.find((x) => x.id === id)!; m.text = text; m.updatedAt = nowISO(); }),
  deleteMemory: (id: string) => mutate((s) => { s.memories = s.memories.filter((x) => x.id !== id); }),

  pushChat: (m: Omit<ChatMsg, 'id' | 'at'>) => mutate((s) => { const id = uid('msg'); s.chat.push({ ...m, id, at: nowISO() }); return id; }),
  updateDraft: (msgId: string, patch: Partial<ActionDraft>) => mutate((s) => { const m = s.chat.find((x) => x.id === msgId); if (m?.draft) Object.assign(m.draft, patch); }),
  clearChat: () => mutate((s) => { s.chat = []; }),

  readNotice: (id: string) => mutate((s) => { const n = s.notices.find((x) => x.id === id); if (n) n.read = true; }),
  readAll: () => mutate((s) => { s.notices.forEach((n) => { n.read = true; }); }),
  simulatePush: (i: Omit<Notice, 'id' | 'at' | 'read'>) => mutate((s) => { notify(s, i, 50); }),

  addMaster: (group: string, value: string) => mutate((s) => { s.settings.masters[group].push(value); log(s, `Added to ${group}`, value); }),
  removeMaster: (group: string, value: string) => mutate((s) => { s.settings.masters[group] = s.settings.masters[group].filter((v) => v !== value); log(s, `Removed from ${group}`, value); }),
  updateCompany: (id: CompanyId, patch: Partial<AppState['companies']['UK']>) => mutate((s) => { Object.assign(s.companies[id], patch); log(s, 'Updated company settings', s.companies[id].name, id); }),
  addBank: (i: { company: CompanyId; name: string; currency: Currency; opening: number }) => mutate((s) => { s.banks.push({ id: uid('b'), ...i, account: '0000 0000', sortOrIban: 'To be completed', swift: '—' }); log(s, 'Added bank account', i.name, i.company); }),
  addExpense: (i: { company: CompanyId; category: string; bankId: string; party: string; amount: number }) => mutate((s) => {
    s.expenses.unshift({ ...i, id: uid('ex'), at: nowISO() });
    const bank = s.banks.find((b) => b.id === i.bankId)!;
    s.payments.unshift({ id: uid('pay'), at: nowISO(), company: i.company, bankId: i.bankId, kind: i.category === 'Bank charges' ? 'charge' : 'expense', amount: -i.amount, currency: bank.currency, rate: 1, byId: meId(s), ref: `${i.category} · ${i.party}`, matched: false });
    log(s, 'Recorded expense', `${i.category} · ${money(i.amount, bank.currency)}`, i.company);
  }),
  approveCommission: (key: string) => mutate((s) => { s.commissionApproved[key] = true; log(s, 'Approved commission', key); }),
  runBackup: () => mutate((s) => { s.settings.lastBackup = nowISO(); log(s, 'Backup completed', 'Owner laptop'); }),

  /* ───────── exchange rates (simulated live feed) ───────── */
  refreshRates: () => mutate((s) => {
    const base: Record<Currency, number> = { GBP: 1, EUR: 0.86, USD: 0.79 };
    const prev = { ...s.settings.fx };
    (['EUR', 'USD'] as const).forEach((c) => {
      const drift = 1 + (Math.random() - 0.5) * 0.008;
      const next = Math.max(base[c] * 0.97, Math.min(base[c] * 1.03, prev[c] * drift));
      s.settings.fx[c] = Math.round(next * 10_000) / 10_000;
    });
    s.settings.fxPrev = prev;
    s.settings.fxAt = nowISO();
    Object.assign(FX, s.settings.fx);
  }),
  setDisplayCurrency: (c: Currency | 'DEAL') => mutate((s) => { s.settings.displayCurrency = c; }),

  /* ───────── undo ───────── */
  snapshot: () => JSON.stringify(state),
  restoreSnapshot: (snap: string) => mutate((s) => { const saved = JSON.parse(snap) as AppState; Object.assign(s, saved); Object.assign(FX, saved.settings.fx); }),

  /* ───────── editable tax and rules ───────── */
  setVat: (name: string, rate: number) => mutate((s) => { const before = s.settings.vat[name]; s.settings.vat[name] = rate; log(s, before === undefined ? 'Added tax category' : 'Changed tax rate', name, undefined, before === undefined ? undefined : `${Math.round(before * 100)}%`, `${Math.round(rate * 100)}%`); }),
  removeVat: (name: string) => mutate((s) => { delete s.settings.vat[name]; log(s, 'Removed tax category', name); }),
  setRules: (patch: Partial<Settings['rules']>) => mutate((s) => { Object.assign(s.settings.rules, patch); log(s, 'Edited business rules', Object.keys(patch).join(', ')); }),

  /* ───────── buyer groups ───────── */
  createGroup: (name: string, memberIds: string[]) => mutate((s) => { const id = uid('g'); s.groups.push({ id, name, memberIds, createdAt: nowISO(), ownerId: meId(s) }); log(s, 'Created buyer group', name); return id; }),
  updateGroup: (id: string, patch: Partial<Pick<BuyerGroup, 'name' | 'memberIds'>>) => mutate((s) => { const g = s.groups.find((x) => x.id === id)!; Object.assign(g, patch); log(s, 'Edited buyer group', g.name); }),
  deleteGroup: (id: string) => mutate((s) => { const g = s.groups.find((x) => x.id === id); s.groups = s.groups.filter((x) => x.id !== id); s.groupMsgs = s.groupMsgs.filter((m) => m.groupId !== id); if (g) log(s, 'Deleted buyer group', g.name); }),
  sendGroupMessage: (i: { groupId: string; text: string; productIds: string[] }) => mutate((s) => {
    const g = s.groups.find((x) => x.id === i.groupId)!;
    const members = g.memberIds.map((m) => party(s, m)).filter(Boolean);
    members.forEach((m) => s.emails.unshift({ id: uid('em'), at: nowISO(), kind: 'Stock broadcast', to: m!.email, subject: `Available stock from TVD`, body: i.text, byId: meId(s), attachments: [] }));
    s.groupMsgs.push({ id: uid('gm'), groupId: g.id, at: nowISO(), byId: meId(s), text: i.text, productIds: i.productIds, reach: members.length });
    log(s, 'Sent group broadcast', `${g.name} · ${members.length} buyers`);
    return members.length;
  }),

  /* ───────── team chat ───────── */
  sendDM: (toId: string, text: string) => {
    mutate((s) => { s.dms.push({ id: uid('dm'), at: nowISO(), fromId: meId(s), toId, text, read: true }); });
    const replies = ['Got it, thanks.', 'On it.', 'Understood. I will update you shortly.', 'Thanks, I will check and come back to you.', 'Done. Let me know if you need anything else.'];
    const me = meId(state);
    setTimeout(() => mutate((s) => { s.dms.push({ id: uid('dm'), at: nowISO(), fromId: toId, toId: me, text: replies[Math.floor(Math.random() * replies.length)], read: false }); }), 1600);
  },
  readThread: (withId: string) => mutate((s) => { s.dms.forEach((m) => { if (m.fromId === withId && m.toId === meId(s)) m.read = true; }); }),
  /** Team broadcast: one message to every teammate. A couple of them acknowledge it (simulated). */
  postTeam: (text: string) => {
    mutate((s) => { s.dms.push({ id: uid('dm'), at: nowISO(), fromId: meId(s), toId: TEAM, text, read: true }); });
    const me = meId(state);
    const others = state.users.filter((u) => u.active && u.id !== me).map((u) => u.id).sort(() => Math.random() - 0.5).slice(0, 2);
    const acks = ['Noted 👍', 'Got it, thanks.', 'Will do.', 'On it.', 'Understood.'];
    others.forEach((id, i) => setTimeout(() => mutate((s) => { s.dms.push({ id: uid('dm'), at: nowISO(), fromId: id, toId: TEAM, text: acks[Math.floor(Math.random() * acks.length)], read: false }); }), 1400 + i * 1500));
  },
  readTeam: () => mutate((s) => { s.dms.forEach((m) => { if (m.toId === TEAM && m.fromId !== meId(s)) m.read = true; }); }),

  /* ───────── client finance contacts, legal documents ───────── */
  setFinanceEmail: (partyId: string, email: string) => mutate((s) => { const p = party(s, partyId)!; p.financeEmail = email || undefined; log(s, 'Saved finance department email', p.name, p.company); }),
  addLegalDoc: (i: { partyId: string; name: string; kind: string }) => mutate((s) => { s.legalDocs.unshift({ id: uid('ld'), ...i, at: nowISO() }); log(s, 'Added legal document', `${i.name} → ${party(s, i.partyId)?.name}`); }),
  deleteLegalDoc: (id: string) => mutate((s) => { s.legalDocs = s.legalDocs.filter((x) => x.id !== id); }),
  sendLegalDocs: (ids: string[], to: string) => mutate((s) => {
    const docs = s.legalDocs.filter((d) => ids.includes(d.id));
    docs.forEach((d) => { d.sentTo = to; d.sentAt = nowISO(); });
    s.emails.unshift({ id: uid('em'), at: nowISO(), kind: 'Legal documents', to, subject: 'Company documents', body: 'Please find the requested company documents attached.', byId: meId(s), attachments: docs.map((d) => d.name) });
    log(s, 'Emailed legal documents', `${docs.length} → ${to}`);
  }),

  /* ───────── bank statements, financial year ───────── */
  addStatement: (i: { bankId: string; name: string; period: string }) => mutate((s) => { s.statements.unshift({ id: uid('st'), ...i, at: nowISO(), rows: 120 + Math.floor(Math.random() * 90) }); log(s, 'Uploaded bank statement', i.name); }),
  deleteStatement: (id: string) => mutate((s) => { s.statements = s.statements.filter((x) => x.id !== id); }),
  addCarry: (i: Omit<Carry, 'id' | 'at'>) => mutate((s) => { s.carries.unshift({ ...i, id: uid('cf'), at: nowISO() }); log(s, 'Carried credit forward', `${party(s, i.partyId)?.name} · ${money(i.amount, i.currency)} → ${i.to}`); }),
  removeCarry: (id: string) => mutate((s) => { s.carries = s.carries.filter((x) => x.id !== id); }),

  /* ───────── delete helpers (always used with undo) ───────── */
  deleteTask: (id: string) => mutate((s) => { s.tasks = s.tasks.filter((x) => x.id !== id); }),
  removeAttachment: (docId: string, name: string) => mutate((s) => { const d = s.docs.find((x) => x.id === docId)!; d.attachments = d.attachments.filter((a) => a !== name); d.history.push({ at: nowISO(), byId: meId(s), action: `Removed ${name}` }); }),
  discardDoc: (id: string) => mutate((s) => { s.docs = s.docs.filter((x) => x.id !== id); }),
  logEvent: (action: string, target: string) => mutate((s) => log(s, action, target)),
};
