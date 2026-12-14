import type {
  AppState, Bank, CompanyId, Currency, Deal, Doc, DocStatus, DocType, Line, Lot, Movement, Party, Payment, Product, StageKey, User,
} from './types';
import { addDays, FX, TODAY } from '@/lib/format';

export const SEED_VERSION = 14;

export const VAT_CATEGORIES: Record<string, number> = {
  'Standard 20%': 0.2,
  'Standard 21% (NL)': 0.21,
  'Zero-rated export': 0,
  'Reverse charge (domestic)': 0,
  'EU supply — reverse charge': 0,
  'Import VAT': 0.2,
  'Postponed VAT accounting': 0,
};

/** Open supplier offers used by the purchase check. Prices in GBP. */
export const OFFERS: { productId: string; supplierId: string; price: number; qty: number; at: string }[] = [
  { productId: 'p_a56', supplierId: 's_atlas', price: 198, qty: 300, at: '2026-11-28' },
  { productId: 'p_a56', supplierId: 's_bright', price: 209, qty: 500, at: '2026-11-24' },
  { productId: 'p_a56', supplierId: 's_gulf', price: 221, qty: 150, at: '2026-11-19' },
  { productId: 'p_17pro', supplierId: 's_gulf', price: 842, qty: 120, at: '2026-11-27' },
  { productId: 'p_17pro', supplierId: 's_nordic', price: 861, qty: 60, at: '2026-11-22' },
  { productId: 'p_17', supplierId: 's_atlas', price: 612, qty: 200, at: '2026-11-26' },
  { productId: 'p_17', supplierId: 's_bright', price: 628, qty: 80, at: '2026-11-20' },
  { productId: 'p_16', supplierId: 's_bright', price: 468, qty: 250, at: '2026-11-25' },
  { productId: 'p_s26', supplierId: 's_gulf', price: 889, qty: 70, at: '2026-11-23' },
  { productId: 'p_airpods', supplierId: 's_nordic', price: 151, qty: 400, at: '2026-11-27' },
  { productId: 'p_airpods', supplierId: 's_atlas', price: 164, qty: 200, at: '2026-11-18' },
  { productId: 'p_ipad', supplierId: 's_rdam', price: 421, qty: 90, at: '2026-11-21' },
  { productId: 'p_watch', supplierId: 's_gulf', price: 268, qty: 100, at: '2026-11-17' },
  { productId: 'p_mba', supplierId: 's_rdam', price: 742, qty: 40, at: '2026-11-15' },
  { productId: 'p_pixel', supplierId: 's_nordic', price: 548, qty: 50, at: '2026-11-12' },
  { productId: 'p_redmi', supplierId: 's_bright', price: 176, qty: 600, at: '2026-11-26' },
];

const products: Product[] = [
  ['p_17pro', 'Apple', 'iPhone 17 Pro', 'Smartphones', '256GB', 'Deep Blue', '6.3" · A19 Pro · eSIM', 855, 928, 40, '#2F3F66'],
  ['p_17', 'Apple', 'iPhone 17', 'Smartphones', '256GB', 'Sage', '6.3" · A19 · Dual SIM', 622, 681, 60, '#8FA08A'],
  ['p_16', 'Apple', 'iPhone 16', 'Smartphones', '128GB', 'Ultramarine', '6.1" · A18', 474, 526, 50, '#4B5FC0'],
  ['p_s26', 'Samsung', 'Galaxy S26 Ultra', 'Smartphones', '512GB', 'Titanium Black', '6.9" · 12GB RAM', 902, 989, 25, '#2B2C30'],
  ['p_a56', 'Samsung', 'Galaxy A56 5G', 'Smartphones', '128GB', 'Graphite', '6.7" · 8GB RAM', 211, 244, 120, '#55595F'],
  ['p_pixel', 'Google', 'Pixel 10 Pro', 'Smartphones', '256GB', 'Porcelain', '6.3" · Tensor G5', 561, 618, 20, '#C9C2B4'],
  ['p_redmi', 'Xiaomi', 'Redmi Note 14 Pro', 'Smartphones', '256GB', 'Midnight', '6.67" · 8GB RAM', 181, 209, 100, '#1F2740'],
  ['p_airpods', 'Apple', 'AirPods Pro 3', 'Audio', '—', 'White', 'USB-C · ANC', 160, 184, 80, '#D8D9DC'],
  ['p_ipad', 'Apple', 'iPad Air 11" M3', 'Tablets', '128GB', 'Starlight', 'Wi-Fi · M3', 429, 479, 30, '#D9CFBE'],
  ['p_tab', 'Samsung', 'Galaxy Tab S10 FE', 'Tablets', '128GB', 'Silver', '10.9" · Wi-Fi', 318, 355, 15, '#AEB4BB'],
  ['p_watch', 'Apple', 'Watch Series 11', 'Wearables', '46mm', 'Jet Black', 'GPS · Sport Band', 276, 318, 30, '#17181B'],
  ['p_mba', 'Apple', 'MacBook Air 13" M4', 'Laptops', '512GB', 'Sky Blue', '16GB unified', 755, 836, 12, '#9DB3C6'],
].map(([id, brand, model, category, storage, colour, spec, cost, price, reorder, swatch]) => ({ id, brand, model, category, storage, colour, spec, cost, price, reorder, swatch } as Product));

const users: User[] = [
  { id: 'u_owner', name: 'Vikram Desai', role: 'owner', title: 'Owner & Director', commissionPct: 0, probation: false, active: true, twoStep: true, deviceApproved: true },
  { id: 'u_priya', name: 'Sameer Shah', role: 'admin', title: 'Operations Admin', commissionPct: 0, probation: false, active: true, twoStep: true, deviceApproved: true },
  { id: 'u_rahul', name: 'Rahul Mehta', role: 'employee', title: 'Senior Trader · UK', commissionPct: 8, probation: false, active: true, twoStep: true, deviceApproved: true },
  { id: 'u_dhruv', name: 'Dhruv Patel', role: 'employee', title: 'Trader · UK', commissionPct: 7, probation: false, active: true, twoStep: true, deviceApproved: true },
  { id: 'u_aisha', name: 'Aisha Khan', role: 'employee', title: 'Account Manager · UK', commissionPct: 7, probation: false, active: true, twoStep: false, deviceApproved: true },
  { id: 'u_sanne', name: 'Sanne de Vries', role: 'employee', title: 'Senior Trader · NL', commissionPct: 8, probation: false, active: true, twoStep: true, deviceApproved: true },
  { id: 'u_daan', name: 'Daan Bakker', role: 'employee', title: 'Junior Trader · NL', commissionPct: 5, probation: true, active: true, twoStep: false, deviceApproved: false },
];

type P = [string, string, 'client' | 'supplier', string, string, CompanyId, string, number, string, number, number];
const partyRows: P[] = [
  ['c_abc', 'ABC Trading Ltd', 'client', 'United Kingdom', 'Hassan Ali', 'UK', 'u_rahul', 150000, '2023-04-12', 0, 0],
  ['c_north', 'Northline Mobile', 'client', 'United Kingdom', 'Emma Clarke', 'UK', 'u_rahul', 90000, '2024-02-03', 0, 0],
  ['c_cresc', 'Crescent Distribution', 'client', 'United Arab Emirates', 'Omar Haddad', 'UK', 'u_dhruv', 220000, '2022-09-19', 0, 0],
  ['c_harbour', 'Harbour Tech Wholesale', 'client', 'Ireland', 'Niamh Byrne', 'UK', 'u_aisha', 80000, '2025-01-22', 0, 0],
  ['c_merid', 'Meridian Retail Group', 'client', 'United Kingdom', 'James Porter', 'UK', 'u_aisha', 120000, '2023-11-08', 0, 0],
  ['c_sahara', 'Sahara Connect', 'client', 'Morocco', 'Yasmine Idrissi', 'UK', 'u_dhruv', 60000, '2026-09-14', 0, 0],
  ['c_vdijk', 'Van Dijk Telecom BV', 'client', 'Netherlands', 'Pieter van Dijk', 'NL', 'u_sanne', 140000, '2023-06-30', 0, 0],
  ['c_kestrel', 'Kestrel Electronics GmbH', 'client', 'Germany', 'Lena Vogel', 'NL', 'u_sanne', 100000, '2024-07-17', 0, 0],
  ['c_lumo', 'Lumo Benelux', 'client', 'Belgium', 'Karim Peeters', 'NL', 'u_daan', 45000, '2026-08-02', 0, 0],
  ['c_pennine', 'Pennine Wireless', 'client', 'United Kingdom', 'Grace Whitaker', 'UK', 'u_aisha', 75000, '2024-10-09', 0, 0],
  ['c_aurora', 'Aurora Mobile BV', 'client', 'Netherlands', 'Femke Jansen', 'NL', 'u_sanne', 70000, '2025-03-18', 0, 0],
  ['s_atlas', 'Atlas Mobile Supply', 'supplier', 'United Kingdom', 'Tom Reeves', 'UK', 'u_priya', 0, '2022-03-01', 92, 94],
  ['s_gulf', 'Gulf Gadget FZE', 'supplier', 'United Arab Emirates', 'Faisal Noor', 'UK', 'u_priya', 0, '2021-10-15', 84, 81],
  ['s_bright', 'Brightway Shenzhen', 'supplier', 'China', 'Li Wen', 'UK', 'u_priya', 0, '2023-02-20', 73, 68],
  ['s_nordic', 'Nordic Surplus AB', 'supplier', 'Sweden', 'Elsa Lind', 'NL', 'u_priya', 0, '2024-05-11', 88, 90],
  ['s_rdam', 'Rotterdam Parts BV', 'supplier', 'Netherlands', 'Joost Mulder', 'NL', 'u_priya', 0, '2022-12-05', 95, 97],
];
const parties: Party[] = partyRows.map(([id, name, kind, country, contact, company, ownerId, creditLimit, since, reliability, onTimePct], i) => ({
  id, name, kind, country, contact, company, ownerId, creditLimit, since, reliability, onTimePct,
  email: `${contact.split(' ')[0].toLowerCase()}@${name.split(' ')[0].toLowerCase()}.example`,
  phone: `+44 7700 900${String(110 + i)}`,
  vat: `${country === 'Netherlands' ? 'NL' : country === 'Germany' ? 'DE' : 'GB'}${String(284_100_000 + i * 73_411).slice(0, 9)}`,
  vatVerified: !['c_sahara', 'c_lumo', 's_bright'].includes(id),
}));

[['c_abc', 'accounts@abc.example'], ['c_north', 'finance@northline.example'], ['c_vdijk', 'boekhouding@vandijk.example']].forEach(([id, mail]) => { const p = parties.find((x) => x.id === id); if (p) p.financeEmail = mail; });

const banks: Bank[] = [
  { id: 'b_barc', company: 'UK', name: 'Barclays Business', currency: 'GBP', account: '4038 2291', sortOrIban: '20-45-77', swift: 'BARCGB22', opening: 612000 },
  { id: 'b_hsbc', company: 'UK', name: 'HSBC Euro', currency: 'EUR', account: '7719 0453', sortOrIban: 'GB29 HBUK 4012 7671 9045 3', swift: 'HBUKGB4B', opening: 188000 },
  { id: 'b_wise', company: 'UK', name: 'Wise USD', currency: 'USD', account: '8310 6672', sortOrIban: 'Routing 026073150', swift: 'CMFGUS33', opening: 460000 },
  { id: 'b_ing', company: 'NL', name: 'ING Zakelijk', currency: 'EUR', account: '0006 8841 29', sortOrIban: 'NL42 INGB 0006 8841 29', swift: 'INGBNL2A', opening: 395000 },
  { id: 'b_abn', company: 'NL', name: 'ABN AMRO GBP', currency: 'GBP', account: '0512 7734 08', sortOrIban: 'NL18 ABNA 0512 7734 08', swift: 'ABNANL2A', opening: 145000 },
];

export function priceIn(gbp: number, c: Currency) { return Math.round(gbp / FX[c]); }
export const lineNet = (lines: { qty: number; price: number }[]) => lines.reduce((s, l) => s + l.qty * l.price, 0);

export const STAGES: Record<Deal['type'], StageKey[]> = {
  sell: ['proforma', 'buyerPO', 'prealert', 'payment', 'shipping', 'awb', 'invoice', 'complete'],
  buy: ['check', 'po', 'supplierInvoice', 'supplierPayment', 'arrival', 'complete'],
  b2b: ['deposit', 'po', 'supplierInvoice', 'advance', 'proforma', 'buyerPO', 'arrival', 'shipAlert', 'payment', 'supplierPayment', 'shipping', 'awb', 'invoice', 'complete'],
};
export const STAGE_LABEL: Record<StageKey, { title: string; action: string }> = {
  check: { title: 'Purchase check', action: 'Mark checked' },
  deposit: { title: 'Buyer deposit', action: 'Record deposit' },
  po: { title: 'Purchase order', action: 'Generate PO' },
  supplierInvoice: { title: 'Supplier invoice', action: 'Attach invoice' },
  advance: { title: 'Advance to supplier', action: 'Record advance' },
  proforma: { title: 'Proforma invoice', action: 'Generate proforma' },
  buyerPO: { title: "Buyer's PO", action: "Attach buyer's PO" },
  prealert: { title: 'Pre-alert sent', action: 'Send pre-alert' },
  arrival: { title: 'Goods arrival', action: 'Confirm arrival' },
  shipAlert: { title: 'Shipping alert', action: 'Send shipping alert' },
  supplierPayment: { title: 'Supplier payment', action: 'Pay supplier' },
  payment: { title: 'Payment received', action: 'Record payment' },
  shipping: { title: 'Shipping', action: 'Mark shipped' },
  awb: { title: 'Airway bill (AWB)', action: 'Attach AWB' },
  invoice: { title: 'Final invoice', action: 'Generate invoice' },
  complete: { title: 'Deal completion', action: 'Complete deal' },
};
export const STAGE_DOC: Partial<Record<StageKey, DocType>> = { po: 'PO', supplierInvoice: 'SINV', proforma: 'PI', buyerPO: 'BPO', shipping: 'SHIP', awb: 'AWB', invoice: 'INV' };
export const DOC_LABEL: Record<DocType, string> = {
  PO: 'Purchase Order', PI: 'Proforma Invoice', INV: 'Sales Invoice', SINV: 'Supplier Invoice', CN: 'Credit Note',
  DN: 'Debit Note', SHIP: 'Shipping Bill', AWB: 'Air Waybill', BPO: "Buyer's Purchase Order", OTHER: 'Supporting Document',
};

export function buildSeed(): AppState {
  const deals: Deal[] = [];
  const docs: Doc[] = [];
  const payments: Payment[] = [];
  const movements: Movement[] = [];
  const counters: Record<string, number> = {};
  const nextRef = (company: CompanyId, type: DocType) => {
    const k = `${company}-${type}`;
    counters[k] = (counters[k] ?? (company === 'UK' ? 1040 : 2210)) + 1;
    return `${company === 'UK' ? 'TVD' : 'TVDNL'}-${type}-${counters[k]}`;
  };
  const prod = (id: string) => products.find((p) => p.id === id)!;
  const bankFor = (company: CompanyId, c: Currency) => (banks.find((b) => b.company === company && b.currency === c) ?? banks.find((b) => b.company === company)!).id;

  const addDoc = (d: Deal, type: DocType, date: string, status: DocStatus, paid = false): Doc => {
    const supplierSide = type === 'PO' || type === 'SINV';
    const lines = d.lines.map((l) => ({ productId: l.productId, qty: l.qty, price: supplierSide ? l.buy : l.sell }));
    const vatCategory = d.vatCategory;
    const vatRate = VAT_CATEGORIES[vatCategory] ?? 0;
    const net = lineNet(lines);
    const total = Math.round(net * (1 + vatRate));
    const doc: Doc = {
      id: `doc_${docs.length + 1}`, ref: type === 'SINV' ? `SUP-${5300 + docs.length}` : type === 'AWB' ? `AWB 176-${48210000 + docs.length * 37}` : nextRef(d.company, type),
      type, company: d.company, partyId: (supplierSide ? d.supplierId : d.clientId)!, dealId: d.id, currency: d.currency, lines, vatCategory, vatRate, net, total,
      paid: paid ? total : 0, bankId: bankFor(d.company, d.currency), date, due: addDays(date, 14), status, byId: d.employeeId, terms: d.terms,
      signed: type === 'BPO' || status === 'paid', attachments: [], history: [{ at: date, byId: d.employeeId, action: 'Created' }],
    };
    docs.push(doc);
    return doc;
  };
  // A running counter, not payments.length: markOverdue removes payments, which made length-based ids repeat.
  let payNo = 0;
  const addPay = (d: Deal, doc: Doc | undefined, kind: Payment['kind'], amount: number, date: string, partyId: string) => {
    const bankId = doc?.bankId ?? bankFor(d.company, d.currency);
    const bank = banks.find((b) => b.id === bankId)!;
    const inflow = kind === 'received' || kind === 'advance_received' || kind === 'deposit';
    const converted = Math.round((amount * FX[d.currency]) / FX[bank.currency]);
    payNo += 1;
    payments.push({
      id: `pay_${payNo}`, at: date, company: d.company, bankId, partyId, dealId: d.id, docId: doc?.id, kind,
      amount: inflow ? converted : -converted, currency: bank.currency, rate: FX[d.currency] / FX[bank.currency], byId: 'u_priya',
      ref: `TXN${String(70_000 + payNo * 13)}`, matched: true,
    });
  };
  const complete = (type: Deal['type'], at: string, by: string): Deal['done'] =>
    Object.fromEntries(STAGES[type].map((s, i) => [s, { at: addDays(at, Math.min(i, 9)), byId: by }]));

  // ───── Eight months of completed history ─────
  const ukClients = ['c_abc', 'c_cresc', 'c_merid', 'c_abc', 'c_pennine', 'c_sahara', 'c_abc', 'c_harbour', 'c_cresc', 'c_north', 'c_merid', 'c_abc', 'c_pennine', 'c_cresc', 'c_harbour'];
  const nlClients = ['c_vdijk', 'c_kestrel', 'c_aurora', 'c_vdijk', 'c_lumo', 'c_vdijk', 'c_aurora'];
  const turn = { UK: 0, NL: 0 };
  const mix = ['p_17pro', 'p_17', 'p_a56', 'p_16', 'p_airpods', 'p_s26', 'p_redmi', 'p_ipad', 'p_a56', 'p_watch', 'p_17', 'p_mba'];
  const sup = ['s_atlas', 's_gulf', 's_bright', 's_nordic', 's_rdam'];
  const volume = [6, 7, 6, 8, 9, 9, 11, 10]; // April → November
  let n = 0;
  volume.forEach((count, m) => {
    for (let i = 0; i < count; i++, n++) {
      const company: CompanyId = i % 3 === 2 ? 'NL' : 'UK';
      const list = company === 'UK' ? ukClients : nlClients;
      const clientId = list[turn[company]++ % list.length];
      const client = parties.find((p) => p.id === clientId)!;
      const pid = mix[(n * 5 + m) % mix.length];
      const p = prod(pid);
      const currency: Currency = company === 'NL' ? 'EUR' : clientId === 'c_cresc' ? 'USD' : clientId === 'c_harbour' ? 'EUR' : 'GBP';
      const qty = p.cost > 600 ? 20 + ((n * 7) % 35) : p.cost > 300 ? 30 + ((n * 11) % 40) : 60 + ((n * 17) % 120);
      const drift = 1 + ((n % 5) - 2) * 0.012;
      const buy = priceIn(p.cost * drift, currency);
      const sell = priceIn(p.price * drift * (1 + ((n % 4) - 1) * 0.008), currency);
      const type: Deal['type'] = n % 3 === 0 ? 'b2b' : 'sell';
      const day = Math.min(24, 2 + ((i * 23) / count) | 0) + (m === 7 ? 0 : 2);
      const createdAt = new Date(Date.UTC(2026, 3 + m, m === 7 ? Math.min(day, 17) : day, 10)).toISOString();
      const d: Deal = {
        id: `d_h${n}`, ref: `TVD-D-${2400 + n}`, type, company, clientId, supplierId: sup[(n + m) % sup.length], employeeId: client.ownerId, currency,
        lines: [{ productId: pid, qty, buy, sell }], vatCategory: client.country === 'United Kingdom' ? (company === 'UK' ? 'Reverse charge (domestic)' : 'Zero-rated export') : company === 'NL' ? 'EU supply — reverse charge' : 'Zero-rated export',
        terms: n % 2 ? '100% advance' : '30% deposit, balance before shipping', status: 'completed', createdAt, source: type === 'b2b' && n % 2 === 0 ? 'mercer' : 'manual', done: {},
      };
      d.done = complete(type, createdAt, d.employeeId);
      deals.push(d);
      const po = addDoc(d, 'PO', createdAt, 'paid', true);
      addDoc(d, 'SINV', addDays(createdAt, 1), 'filed', true);
      addDoc(d, 'PI', addDays(createdAt, 1), 'sent');
      const inv = addDoc(d, 'INV', addDays(createdAt, 6), 'paid', true);
      addDoc(d, 'AWB', addDays(createdAt, 5), 'filed');
      if (n % 4 !== 0) addDoc(d, 'SHIP', addDays(createdAt, 5), 'filed');
      addPay(d, po, 'paid', po.total, addDays(createdAt, 2), d.supplierId!);
      addPay(d, inv, 'received', inv.total, addDays(createdAt, 5), clientId);
      movements.push({ id: `mv_h${n}`, at: addDays(createdAt, 5), productId: pid, company, warehouse: company === 'UK' ? 'London Heathrow' : 'Rotterdam', qty: -qty, type: 'sale', ref: inv.ref, byId: d.employeeId, dealId: d.id });
    }
  });

  // Three genuinely overdue invoices.
  const markOverdue = (clientId: string, daysOld: number, paidShare: number) => {
    const inv = [...docs].reverse().find((x) => x.type === 'INV' && x.partyId === clientId && x.paid > 0)!;
    inv.paid = Math.round(inv.total * paidShare);
    inv.status = paidShare > 0 ? 'part' : 'sent';
    inv.date = addDays(TODAY, -daysOld - 14);
    inv.due = addDays(TODAY, -daysOld);
    const pay = payments.find((p) => p.docId === inv.id)!;
    if (paidShare === 0) payments.splice(payments.indexOf(pay), 1);
    else { pay.amount = Math.round(pay.amount * paidShare); pay.kind = 'received'; }
  };
  markOverdue('c_abc', 12, 0.4);
  markOverdue('c_harbour', 34, 0);
  markOverdue('c_vdijk', 6, 0.5);
  // Open invoices that are not yet due, so outstanding and overdue differ.
  markOverdue('c_cresc', -9, 0);
  markOverdue('c_merid', -6, 0.3);
  markOverdue('c_kestrel', -11, 0);

  // ───── Live deals ─────
  const live = (
    id: string, ref: string, type: Deal['type'], company: CompanyId, clientId: string | undefined, supplierId: string | undefined, employeeId: string,
    currency: Currency, lines: Line[], status: Deal['status'], days: number, done: StageKey[], extra: Partial<Deal> = {},
  ) => {
    const createdAt = addDays(TODAY, -days);
    const d: Deal = {
      id, ref, type, company, clientId, supplierId, employeeId, currency, lines, status, createdAt, source: 'manual', done: {},
      vatCategory: company === 'NL' ? 'EU supply — reverse charge' : 'Reverse charge (domestic)', terms: '30% deposit, balance before shipping', ...extra,
    };
    done.forEach((s, i) => { d.done[s] = { at: addDays(createdAt, Math.min(i * 0.7, days)), byId: employeeId }; });
    deals.push(d);
    done.forEach((s, i) => {
      const type_ = STAGE_DOC[s];
      if (type_) addDoc(d, type_, d.done[s]!.at, type_ === 'PI' || type_ === 'PO' || type_ === 'INV' ? 'sent' : 'filed');
      const at = d.done[s]!.at;
      if (s === 'deposit') addPay(d, undefined, 'deposit', Math.round(lineNet(lines.map((l) => ({ qty: l.qty, price: l.sell }))) * 0.2), at, clientId!);
      if (s === 'advance' || s === 'supplierPayment') {
        const po = docs.find((x) => x.dealId === id && x.type === 'PO')!;
        const amount = s === 'advance' ? Math.round(po.total * 0.3) : po.total - po.paid;
        addPay(d, po, s === 'advance' ? 'advance_paid' : 'paid', amount, at, supplierId!);
        po.paid += amount;
        po.status = po.paid >= po.total ? 'paid' : 'part';
      }
      if (s === 'payment') { const pi = docs.find((x) => x.dealId === id && x.type === 'PI')!; pi.paid = pi.total; pi.status = 'paid'; addPay(d, pi, 'received', pi.total, at, clientId!); }
      void i;
    });
    return d;
  };

  live('d_501', 'TVD-D-2501', 'sell', 'UK', 'c_north', undefined, 'u_rahul', 'GBP', [{ productId: 'p_17', qty: 40, buy: 622, sell: 684 }], 'pending', 1, []);
  live('d_502', 'TVD-D-2502', 'b2b', 'UK', 'c_cresc', 's_gulf', 'u_dhruv', 'USD', [{ productId: 'p_17pro', qty: 80, buy: 1066, sell: 1168 }], 'pending', 0, [], { source: 'mercer', vatCategory: 'Zero-rated export' });
  live('d_503', 'TVD-D-2503', 'buy', 'UK', undefined, 's_atlas', 'u_aisha', 'GBP', [{ productId: 'p_a56', qty: 200, buy: 198, sell: 244 }], 'pending', 1, ['check'], { vatCategory: 'Standard 20%', terms: 'Net 7' });
  live('d_504', 'TVD-D-2504', 'sell', 'NL', 'c_lumo', undefined, 'u_daan', 'EUR', [{ productId: 'p_airpods', qty: 60, buy: 186, sell: 213 }], 'pending', 2, []);
  live('d_505', 'TVD-D-2505', 'b2b', 'UK', 'c_abc', 's_atlas', 'u_rahul', 'GBP', [{ productId: 'p_17pro', qty: 60, buy: 848, sell: 921 }], 'active', 6, ['deposit', 'po', 'supplierInvoice', 'advance', 'proforma', 'buyerPO'], { source: 'mercer' });
  live('d_506', 'TVD-D-2506', 'buy', 'UK', undefined, 's_bright', 'u_dhruv', 'GBP', [{ productId: 'p_16', qty: 100, buy: 468, sell: 526 }], 'active', 5, ['check', 'po', 'supplierInvoice', 'supplierPayment'], { vatCategory: 'Import VAT', terms: '100% advance' });
  live('d_507', 'TVD-D-2507', 'sell', 'UK', 'c_merid', undefined, 'u_aisha', 'GBP', [{ productId: 'p_a56', qty: 90, buy: 211, sell: 243 }, { productId: 'p_airpods', qty: 40, buy: 160, sell: 186 }], 'active', 4, ['proforma', 'buyerPO', 'prealert']);
  live('d_508', 'TVD-D-2508', 'sell', 'NL', 'c_vdijk', undefined, 'u_sanne', 'EUR', [{ productId: 'p_ipad', qty: 35, buy: 499, sell: 561 }], 'active', 5, ['proforma', 'buyerPO', 'prealert', 'payment']);
  live('d_509', 'TVD-D-2509', 'sell', 'UK', 'c_sahara', undefined, 'u_dhruv', 'USD', [{ productId: 'p_redmi', qty: 150, buy: 229, sell: 262 }], 'cancelled', 18, ['proforma'], { vatCategory: 'Zero-rated export', notes: 'Client could not complete VAT verification.' });

  // A proforma waiting for admin review.
  const pend = addDoc(deals.find((d) => d.id === 'd_501')!, 'PI', addDays(TODAY, -1), 'pending');
  pend.history.push({ at: addDays(TODAY, -1), byId: 'u_rahul', action: 'Submitted for approval' });

  // ───── Stock ─────
  const lotRows: [string, CompanyId, string, number, number, number][] = [
    ['p_17pro', 'UK', 'London Heathrow', 54, 0, 12], ['p_17pro', 'NL', 'Rotterdam', 18, 0, 20],
    ['p_17', 'UK', 'London Heathrow', 96, 0, 18], ['p_17', 'UK', 'Manchester', 22, 0, 41], ['p_17', 'NL', 'Rotterdam', 31, 0, 16],
    ['p_16', 'UK', 'London Heathrow', 28, 0, 52], ['p_16', 'NL', 'Eindhoven', 16, 0, 64],
    ['p_s26', 'UK', 'London Heathrow', 14, 0, 33], ['p_s26', 'NL', 'Rotterdam', 8, 0, 29],
    ['p_a56', 'UK', 'London Heathrow', 168, 90, 22], ['p_a56', 'NL', 'Rotterdam', 44, 0, 35],
    ['p_pixel', 'UK', 'Manchester', 37, 0, 126], ['p_pixel', 'NL', 'Eindhoven', 12, 0, 98],
    ['p_redmi', 'UK', 'Manchester', 214, 0, 47],
    ['p_airpods', 'UK', 'London Heathrow', 132, 40, 15], ['p_airpods', 'NL', 'Rotterdam', 58, 0, 21],
    ['p_ipad', 'NL', 'Rotterdam', 61, 35, 26], ['p_ipad', 'UK', 'London Heathrow', 19, 0, 44],
    ['p_tab', 'UK', 'Manchester', 29, 0, 142], ['p_tab', 'NL', 'Eindhoven', 11, 0, 117],
    ['p_watch', 'UK', 'London Heathrow', 23, 0, 38],
    ['p_mba', 'UK', 'London Heathrow', 7, 0, 55], ['p_mba', 'NL', 'Rotterdam', 3, 0, 61],
  ];
  const lots: Lot[] = lotRows.map(([productId, company, warehouse, qty, reserved, age], i) => {
    const receivedAt = addDays(TODAY, -age);
    movements.push({ id: `mv_l${i}`, at: receivedAt, productId, company, warehouse, qty: qty + 20, type: 'arrival', ref: `${company === 'UK' ? 'TVD' : 'TVDNL'}-GRN-${310 + i}`, byId: 'u_priya' });
    if (reserved) movements.push({ id: `mv_r${i}`, at: addDays(TODAY, -4), productId, company, warehouse, qty: -reserved, type: 'reserve', ref: company === 'UK' ? 'TVD-D-2507' : 'TVD-D-2508', byId: company === 'UK' ? 'u_aisha' : 'u_sanne' });
    return { id: `lot_${i}`, productId, company, warehouse, qty, reserved, receivedAt, unitCost: prod(productId).cost };
  });
  movements.push({ id: 'mv_wo', at: addDays(TODAY, -9), productId: 'p_a56', company: 'UK', warehouse: 'London Heathrow', qty: -2, type: 'writeoff', ref: 'WO-0091', byId: 'u_priya', reason: 'Samples sent to Northline Mobile' });
  movements.sort((a, b) => b.at.localeCompare(a.at));
  payments.sort((a, b) => b.at.localeCompare(a.at));

  const x = (id: string, daysOld: number, company: CompanyId, category: string, bankId: string, party: string, amount: number) => {
    payments.unshift({ id: `pay_x${id}`, at: addDays(TODAY, -daysOld), company, bankId, kind: category === 'Bank charges' ? 'charge' : 'expense', amount: -amount, currency: banks.find((b) => b.id === bankId)!.currency, rate: 1, byId: 'u_priya', ref: category, matched: daysOld > 3 });
    return { id, at: addDays(TODAY, -daysOld), company, category, bankId, party, amount };
  };
  const expenses = [
    x('e1', 2, 'UK', 'Bank charges', 'b_barc', 'Barclays', 38), x('e2', 3, 'UK', 'Freight', 'b_barc', 'SkyLine Cargo', 2840),
    x('e3', 8, 'NL', 'Warehousing', 'b_ing', 'Maasvlakte Storage', 1650), x('e4', 12, 'UK', 'Insurance', 'b_barc', 'Hiscox', 1120),
    x('e5', 15, 'NL', 'Freight', 'b_ing', 'DHL Global', 1985), x('e6', 24, 'UK', 'Software', 'b_barc', 'Elastic Email', 89),
    x('e7', 33, 'UK', 'Office', 'b_barc', 'Regus Hounslow', 2400), x('e8', 41, 'NL', 'Bank charges', 'b_ing', 'ING', 44),
  ];
  payments.sort((a, b) => b.at.localeCompare(a.at));

  // Paperwork for the two seeded intercompany transfers.
  ([['IC-0041', 'UK', 'NL', 'EUR', 'p_17', 25, 745, 2], ['IC-0038', 'NL', 'UK', 'GBP', 'p_ipad', 10, 441, 26]] as const).forEach(([ic, from, to, currency, productId, qty, price, age]) => {
    // Sender: proforma and sales invoice. Receiver: purchase order and the supplier bill.
    ([['PI', from, to], ['PO', to, from], ['INV', from, to], ['SINV', to, from]] as const).forEach(([type, company, other]) => {
      const date = addDays(TODAY, -age);
      docs.push({
        id: `doc_${docs.length + 1}`, ref: nextRef(company, type), type, company, partyId: other === 'UK' ? 'ic_uk' : 'ic_nl', currency,
        lines: [{ productId, qty, price }], vatCategory: 'EU supply — reverse charge', vatRate: 0, net: qty * price, total: qty * price, paid: 0,
        bankId: bankFor(company, currency), date, due: addDays(date, 30), status: 'approved', byId: 'u_priya', terms: 'Intercompany · settle monthly',
        notes: `Intercompany transfer ${ic}`, attachments: [], history: [{ at: date, byId: 'u_priya', action: 'Created' }],
      });
    });
  });
  docs.sort((a, b) => b.date.localeCompare(a.date));
  deals.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const h = (hours: number) => new Date(TODAY.getTime() - hours * 3_600_000).toISOString();

  return {
    version: SEED_VERSION,
    signedIn: false,
    role: 'owner',
    scope: 'ALL',
    companies: {
      UK: { id: 'UK', name: 'TVD Services (UK) Ltd', short: 'TVD UK', vat: 'GB 318 4452 09', reg: '11482930', address: 'Unit 7, Skyport Drive, Harmondsworth, London UB7 0LB', currency: 'GBP', invPrefix: 'TVD', nextNo: 1600, terms: '30% deposit, balance before shipping', defaultBankId: 'b_barc' },
      NL: { id: 'NL', name: 'TVD NL B.V.', short: 'TVD NL', vat: 'NL 8624 51 907 B01', reg: 'KvK 85120447', address: 'Waalhaven Zuidzijde 21, 3089 JH Rotterdam', currency: 'EUR', invPrefix: 'TVDNL', nextNo: 2800, terms: '100% advance', defaultBankId: 'b_ing' },
    },
    users, parties, products, lots, movements, deals, docs, banks, payments, expenses,
    leads: [
      { id: 'l1', name: 'Orbit Wireless Ltd', country: 'United Kingdom', byId: 'u_rahul', at: h(30), status: 'held' },
      { id: 'l2', name: 'Baltic Phone House', country: 'Estonia', byId: 'u_sanne', at: h(52), status: 'conflict', conflictById: 'u_daan' },
    ],
    grants: [],
    accessRequests: [],
    accessLog: [],
    transfers: [
      { id: 't1', ref: 'IC-0041', from: 'UK', to: 'NL', currency: 'EUR', lines: [{ productId: 'p_17', qty: 25, buy: 723, sell: 745 }], value: 18625, status: 'transit', sentAt: addDays(TODAY, -2), settled: 0 },
      { id: 't2', ref: 'IC-0038', from: 'NL', to: 'UK', currency: 'GBP', lines: [{ productId: 'p_ipad', qty: 10, buy: 429, sell: 441 }], value: 4410, status: 'received', sentAt: addDays(TODAY, -26), receivedAt: addDays(TODAY, -23), settled: 0 },
    ],
    tasks: [
      { id: 'tk1', assigneeId: 'u_rahul', title: 'Chase ABC Trading for the invoice balance', priority: 'High', due: addDays(TODAY, 1), related: 'ABC Trading Ltd', done: false, byId: 'u_owner', at: h(20) },
      { id: 'tk2', assigneeId: 'u_aisha', title: 'Confirm Meridian payment before Tuesday dispatch', priority: 'Normal', due: addDays(TODAY, 2), related: 'TVD-D-2507', done: false, byId: 'u_priya', at: h(26) },
      { id: 'tk3', assigneeId: 'u_sanne', title: 'Raise final invoice for Van Dijk iPads', priority: 'Normal', due: addDays(TODAY, 1), related: 'TVD-D-2508', done: false, byId: 'u_priya', at: h(8) },
      { id: 'tk4', assigneeId: 'u_priya', title: 'Verify Lumo Benelux VAT number', priority: 'High', due: addDays(TODAY, 0), related: 'Lumo Benelux', done: false, byId: 'u_owner', at: h(44) },
      { id: 'tk5', assigneeId: 'u_dhruv', title: 'Follow up Sahara Connect VAT documents', priority: 'Low', due: addDays(TODAY, 5), related: 'Sahara Connect', done: true, byId: 'u_owner', at: h(200) },
    ],
    notices: [
      { id: 'n1', kind: 'approval', title: 'New deal awaiting approval', body: 'Dhruv submitted a Mercer back-to-back deal with Crescent Distribution.', at: h(1), read: false, route: '/deal/d_502', forRoles: ['owner', 'admin'] },
      { id: 'n2', kind: 'ai', title: 'New AI business opportunity', body: 'Galaxy A56 offered at £198 — £13 under your average cost.', at: h(3), read: false, route: '/purchases/check?product=p_a56', forRoles: ['owner'] },
      { id: 'n3', kind: 'overdue', title: 'Client payment overdue', body: 'Harbour Tech Wholesale is 34 days overdue.', at: h(5), read: false, route: '/clients', forRoles: ['owner', 'admin'] },
      { id: 'n4', kind: 'pi', title: 'Employee submitted a PI', body: 'Rahul submitted a proforma for Northline Mobile.', at: h(22), read: false, route: '/documents?lens=sales', forRoles: ['owner', 'admin'] },
      { id: 'n5', kind: 'stock', title: 'Stock running low', body: 'MacBook Air 13" M4 is below its reorder level.', at: h(26), read: true, route: '/product/p_mba', forRoles: ['owner', 'admin', 'employee'] },
      { id: 'n6', kind: 'price', title: 'Supplier price discrepancy detected', body: 'Supplier invoice on TVD-D-2505 differs from the PO by £3 a unit.', at: h(29), read: false, route: '/ai/insights', forRoles: ['owner'] },
      { id: 'n7', kind: 'payment', title: 'Payment received', body: 'Van Dijk Telecom paid in full for TVD-D-2508.', at: h(31), read: true, route: '/deal/d_508', forRoles: ['owner', 'admin'] },
      { id: 'n8', kind: 'arrival', title: 'Pre-alert sent', body: 'Warehouse is packing TVD-D-2507 while payment is pending.', at: h(50), read: true, route: '/deal/d_507', forRoles: ['owner', 'admin', 'employee'], forUserId: 'u_aisha' },
      { id: 'n9', kind: 'task', title: 'New instruction from Vikram', body: 'Chase ABC Trading for the invoice balance.', at: h(20), read: false, route: '/tasks', forRoles: ['employee'], forUserId: 'u_rahul' },
    ],
    activity: [
      { id: 'a1', at: h(1), userId: 'u_dhruv', action: 'Submitted deal for approval', target: 'TVD-D-2502', company: 'UK' },
      { id: 'a2', at: h(8), userId: 'u_priya', action: 'Recorded payment', target: 'TVD-D-2508', company: 'NL' },
      { id: 'a3', at: h(14), userId: 'u_daan', action: 'Opened 31 client records in 4 minutes', target: 'Client directory', company: 'NL', unusual: true },
      { id: 'a4', at: h(22), userId: 'u_rahul', action: 'Submitted proforma', target: 'Northline Mobile', company: 'UK' },
      { id: 'a5', at: h(30), userId: 'u_priya', action: 'Changed unit price', target: 'TVD-D-2505', before: '£924', after: '£921', company: 'UK' },
      { id: 'a6', at: h(49), userId: 'u_owner', action: 'Changed credit limit', target: 'Crescent Distribution', before: '£180,000', after: '£220,000', company: 'UK' },
      { id: 'a7', at: h(56), userId: 'u_priya', action: 'Wrote off stock (samples)', target: 'Galaxy A56 5G', before: '170', after: '168', company: 'UK' },
    ],
    memories: [
      { id: 'm1', category: 'Clients', subject: 'ABC Trading Ltd', text: 'Usually pays 8–12 days late but always in full. Prefers Deep Blue Pro models.', updatedAt: h(70) },
      { id: 'm2', category: 'Clients', subject: 'Crescent Distribution', text: 'Largest USD buyer. Asks for combined AWB across deals.', updatedAt: h(190) },
      { id: 'm3', category: 'Suppliers', subject: 'Brightway Shenzhen', text: 'Two late shipments since September. Do not pay 100% advance on large orders.', updatedAt: h(120) },
      { id: 'm4', category: 'Suppliers', subject: 'Rotterdam Parts BV', text: 'Most reliable supplier — 97% on time.', updatedAt: h(300) },
      { id: 'm5', category: 'Employees', subject: 'Rahul Mehta', text: 'Strongest closer. Revenue leans heavily on ABC Trading.', updatedAt: h(90) },
      { id: 'm6', category: 'Deals', subject: 'TVD-D-2505', text: 'ABC wants dispatch the same day goods arrive.', updatedAt: h(40) },
      { id: 'm7', category: 'Preferences', subject: 'Margin floor', text: 'Flag any deal below a 5% margin before approval.', updatedAt: h(500) },
      { id: 'm8', category: 'Notes', subject: 'Q1 plan', text: 'Look at a second UAE supplier for Pro models before March.', updatedAt: h(400) },
    ],
    emails: [
      { id: 'em1', at: h(50), kind: 'Pre-alert', to: 'james@meridian.example', subject: 'Pre-alert · TVD-D-2507', body: 'Your order is being packed while payment is pending.', dealId: 'd_507', byId: 'u_aisha', attachments: [] },
    ],
    chat: [],
    commissionApproved: {},
    groups: [
      { id: 'g_uk', name: 'UK wholesale buyers', memberIds: ['c_abc', 'c_north', 'c_merid'], createdAt: h(900), ownerId: 'u_owner' },
      { id: 'g_export', name: 'Export buyers', memberIds: ['c_cresc', 'c_sahara', 'c_harbour'], createdAt: h(800), ownerId: 'u_owner' },
      { id: 'g_benelux', name: 'Benelux & DACH', memberIds: ['c_vdijk', 'c_kestrel', 'c_lumo'], createdAt: h(700), ownerId: 'u_owner' },
    ],
    groupMsgs: [
      { id: 'gm1', groupId: 'g_uk', at: h(96), byId: 'u_owner', text: 'Available this week: iPhone 16 128GB and Redmi Note 14 Pro. Reply to reserve.', productIds: ['p_16', 'p_redmi'], reach: 3 },
      { id: 'gm2', groupId: 'g_uk', at: h(310), byId: 'u_owner', text: 'Galaxy A56 5G in stock, volume pricing on 100+.', productIds: ['p_a56'], reach: 3 },
      { id: 'gm3', groupId: 'g_export', at: h(150), byId: 'u_owner', text: 'Fresh iPhone 17 Pro allocation landed.', productIds: ['p_17pro'], reach: 3 },
    ],
    dms: [
      { id: 'dm1', at: h(26), fromId: 'u_priya', toId: 'u_owner', text: 'Two proformas are waiting for your approval.', read: true },
      { id: 'dm2', at: h(25), fromId: 'u_owner', toId: 'u_priya', text: 'Thanks, I will clear them this afternoon.', read: true },
      { id: 'dm3', at: h(6), fromId: 'u_rahul', toId: 'u_owner', text: 'ABC Trading promised payment on Friday. I will confirm.', read: false },
      { id: 'dm4', at: h(30), fromId: 'u_sanne', toId: 'u_owner', text: 'Van Dijk wants to add 20 more iPads to the next order.', read: true },
      { id: 'tb1', at: h(50), fromId: 'u_owner', toId: 'team', text: 'Team, month-end is Friday. Please close every proforma that has been paid.', read: true },
      { id: 'tb2', at: h(49), fromId: 'u_priya', toId: 'team', text: 'Noted. I will chase the open ones today.', read: true },
      { id: 'tb3', at: h(8), fromId: 'u_rahul', toId: 'team', text: 'Heads up: Atlas has 200 A56 units at a good price if anyone has buyers.', read: false },
    ],
    legalDocs: [
      { id: 'ld1', partyId: 'c_abc', name: 'Certificate of incorporation.pdf', kind: 'Incorporation', at: h(2400) },
      { id: 'ld2', partyId: 'c_abc', name: 'VAT registration.pdf', kind: 'VAT registration', at: h(2400) },
      { id: 'ld3', partyId: 'c_vdijk', name: 'KvK extract.pdf', kind: 'Incorporation', at: h(1900) },
    ],
    statements: [
      { id: 'st1', bankId: 'b_barc', name: 'Barclays October 2026.csv', at: h(700), period: 'October 2026', rows: 184 },
    ],
    carries: [
      { id: 'cf1', partyId: 'c_merid', kind: 'client credit', amount: 3200, currency: 'GBP', from: 'FY 2025–26', to: 'FY 2026–27', note: 'Credit note CN for returned units, applied to next order', at: '2026-04-01T09:00:00.000Z' },
      { id: 'cf2', partyId: 's_atlas', kind: 'supplier credit', amount: 5400, currency: 'GBP', from: 'FY 2025–26', to: 'FY 2026–27', note: 'Unused advance with supplier', at: '2026-04-01T09:00:00.000Z' },
    ],
    settings: {
      theme: 'system', privacy: { mask: { contacts: true, payments: true, legal: true }, maxHours: 168, requireReason: true }, hideCost: false, hideContacts: false, watermark: true, blockExport: true, approvedDevicesOnly: true, twoStep: true, unusualAlerts: true,
      notify: { Approvals: true, Payments: true, Overdue: true, Arrivals: true, 'Low stock': true, 'AI insights': true, 'Team activity': false },
      commission: { basis: 'profit', threshold: 5000, bonusPct: 2, payOnCollectedOnly: false },
      masters: {
        Currencies: ['GBP — Pound sterling', 'EUR — Euro', 'USD — US dollar'],
        Countries: ['United Kingdom', 'Netherlands', 'Ireland', 'Germany', 'Belgium', 'United Arab Emirates', 'China', 'Sweden', 'Morocco'],
        'Product categories': ['Smartphones', 'Tablets', 'Laptops', 'Audio', 'Wearables'],
        Brands: ['Apple', 'Samsung', 'Google', 'Xiaomi'],
        Colours: ['Deep Blue', 'Sage', 'Ultramarine', 'Titanium Black', 'Graphite', 'Porcelain', 'Midnight', 'Starlight', 'Silver', 'Jet Black', 'Sky Blue', 'White'],
        Storage: ['128GB', '256GB', '512GB', '1TB'],
        Specifications: ['eSIM', 'Dual SIM', 'Wi-Fi', 'Wi-Fi + Cellular', 'GPS'],
        Warehouses: ['London Heathrow', 'Manchester', 'Rotterdam', 'Eindhoven'],
        'Shipping agents': ['SkyLine Cargo', 'DHL Global', 'Kuehne+Nagel', 'Aramex'],
        'Expense categories': ['Freight', 'Warehousing', 'Insurance', 'Bank charges', 'Software', 'Office'],
        'Payment terms': ['100% advance', '30% deposit, balance before shipping', 'Net 7', 'Net 14', 'Net 30'],
      },
      templates: {
        'Pre-alert': { subject: 'Pre-alert · {deal}', body: 'Dear {contact},\n\nWe are preparing your order {deal} ({products}). Packing has started while payment is pending.\n\nKind regards,\n{company}' },
        'Arrival alert': { subject: 'Goods arrived · {deal}', body: 'Dear {contact},\n\nThe goods for {deal} ({products}) have arrived at our warehouse and passed inbound checks.\n\nKind regards,\n{company}' },
        'Shipping alert': { subject: 'Your shipment is on its way · {deal}', body: 'Dear {contact},\n\n{deal} ({products}) has been dispatched. The AWB and shipping documents are attached.\n\nKind regards,\n{company}' },
        'Payment reminder': { subject: 'Payment reminder · {deal}', body: 'Dear {contact},\n\nOur records show an outstanding balance of {amount} on {deal}. Please arrange payment at your earliest convenience.\n\nKind regards,\n{company}' },
        'Send documents': { subject: 'Documents · {deal}', body: 'Dear {contact},\n\nPlease find attached the documents for {deal}.\n\nKind regards,\n{company}' },
      },
      fy: 'FY 2026–27',
      lastBackup: h(7),
      vat: { ...VAT_CATEGORIES },
      rules: { approvalLimit: 50000, marginFloor: 5, creditWarnPct: 65, creditRiskPct: 90, reminderDays: 3, paymentTermsDays: 14 },
      displayCurrency: 'DEAL',
      fx: { ...FX },
      fxPrev: { ...FX },
      fxAt: TODAY.toISOString(),
      adminPerms: { 'Authorise documents': true, 'Record payments': true, 'View bank balances': true, 'View profit and margins': false, 'Manage client mapping': true, 'Edit masters': true },
    },
  };
}
