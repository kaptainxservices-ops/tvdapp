/**
 * Simulated reading of an uploaded bank statement. The figures are generated deterministically from the bank, month and
 * sector so the same statement always gives the same analysis. A real build would parse the file and classify each line.
 */
import type { AppState } from '@/data/types';
import { toGBP } from '@/lib/format';

export const SECTORS = ['Stock purchases', 'Freight & shipping', 'Salaries & commission', 'Warehousing', 'Tax & VAT', 'Rent & office', 'Insurance', 'Software & tools', 'Bank & FX charges', 'Other'] as const;
export type Sector = (typeof SECTORS)[number];

const BASE: Record<Sector, number> = {
  'Stock purchases': 310000, 'Freight & shipping': 14500, 'Salaries & commission': 28000, Warehousing: 6200, 'Tax & VAT': 22000,
  'Rent & office': 4800, Insurance: 2100, 'Software & tools': 1250, 'Bank & FX charges': 980, Other: 3200,
};
/** Month-on-month movement, chosen so the demo tells a clear story. */
const MONTH: Record<string, Partial<Record<Sector, number>>> = {
  '2026-09': { 'Freight & shipping': 0.95, 'Software & tools': 0.9, Other: 1.1 },
  '2026-10': { 'Stock purchases': 0.92, 'Freight & shipping': 0.85, Warehousing: 0.97, 'Tax & VAT': 1.1, 'Bank & FX charges': 0.9, Other: 0.8 },
  '2026-11': { 'Stock purchases': 1.12, 'Freight & shipping': 1.18, 'Salaries & commission': 1.02, Warehousing: 1.08, 'Tax & VAT': 0.9, 'Software & tools': 1.35, 'Bank & FX charges': 1.25, Other: 1.3 },
};
export const PERIODS = [{ key: '2026-09', label: 'September' }, { key: '2026-10', label: 'October' }, { key: '2026-11', label: 'November' }];
export const prevPeriod = (key: string) => PERIODS[Math.max(0, PERIODS.findIndex((p) => p.key === key) - 1)].key;

const hash = (str: string) => { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; };

/** GBP spend per sector for one month across the chosen banks. */
export function spendFor(s: AppState, month: string, bankIds: string[]) {
  const all = s.banks.reduce((a, b) => a + toGBP(b.opening, b.currency), 0);
  const share = bankIds.reduce((a, id) => { const b = s.banks.find((x) => x.id === id)!; return a + toGBP(b.opening, b.currency); }, 0) / all;
  return SECTORS.map((sector) => {
    const jitter = 0.96 + hash(`${bankIds.join()}${month}${sector}`) * 0.08;
    return { sector, amount: Math.round(BASE[sector] * (MONTH[month]?.[sector] ?? 1) * share * jitter) };
  });
}

const VENDORS: Record<Sector, string[]> = {
  'Stock purchases': ['Atlas Mobile Supply', 'Gulf Gadget FZE', 'Rotterdam Parts BV', 'Nordic Surplus AB'],
  'Freight & shipping': ['SkyLine Cargo', 'DHL Global', 'Kuehne+Nagel', 'Aramex'],
  'Salaries & commission': ['Payroll run', 'Commission payout', 'Employer pension'],
  Warehousing: ['Maasvlakte Storage', 'Heathrow Bonded Store'],
  'Tax & VAT': ['HMRC VAT', 'Belastingdienst', 'Corporation tax instalment'],
  'Rent & office': ['Regus Hounslow', 'Rotterdam office lease'],
  Insurance: ['Hiscox', 'Allianz cargo cover'],
  'Software & tools': ['Elastic Email', 'Xero', 'Microsoft 365', 'Notion'],
  'Bank & FX charges': ['Bank fees', 'FX conversion spread', 'SWIFT charges'],
  Other: ['Customs clearance', 'Courier', 'Travel', 'Sundry'],
};

export function transactions(s: AppState, month: string, bankIds: string[]) {
  const spend = spendFor(s, month, bankIds);
  const out: { sector: Sector; vendor: string; amount: number; day: number }[] = [];
  spend.forEach(({ sector, amount }) => {
    const names = VENDORS[sector];
    const n = Math.min(names.length, sector === 'Stock purchases' ? 3 : 2);
    for (let i = 0; i < n; i++) {
      const w = (i === 0 ? 0.55 : i === 1 ? 0.3 : 0.15);
      out.push({ sector, vendor: names[Math.floor(hash(`${month}${sector}${i}`) * names.length)], amount: Math.round(amount * w), day: 1 + Math.floor(hash(`${month}${sector}${i}d`) * 27) });
    }
  });
  return out.sort((a, b) => b.amount - a.amount);
}

export function insights(now: { sector: Sector; amount: number }[], before: { sector: Sector; amount: number }[]) {
  const rows = now.map((n) => { const p = before.find((b) => b.sector === n.sector)!.amount || 1; return { ...n, prev: p, delta: (n.amount - p) / p }; });
  const total = rows.reduce((a, r) => a + r.amount, 0);
  const prevTotal = rows.reduce((a, r) => a + r.prev, 0);
  const risers = rows.filter((r) => r.delta > 0.1 && r.amount > 800).sort((a, b) => b.amount - b.prev - (a.amount - a.prev));
  const out: { tone: 'warn' | 'good' | 'accent'; title: string; text: string }[] = [];
  const top = [...rows].sort((a, b) => b.amount - a.amount)[0];
  out.push({ tone: 'accent', title: `${top.sector} is ${Math.round((top.amount / total) * 100)}% of all spending`, text: 'This is normal for a trading business. Watch the margin on each deal rather than the total.' });
  risers.slice(0, 2).forEach((r) => {
    const extra = r.amount - r.prev;
    const advice: Partial<Record<Sector, string>> = {
      'Freight & shipping': 'Consolidating shipments into fewer, fuller air-freight runs usually cuts the per-unit cost. Ask SkyLine and DHL for a volume quote.',
      'Software & tools': 'Check for tools added this month and for duplicate subscriptions you can cancel.',
      'Bank & FX charges': 'More conversions are being done at the bank rate. Moving large conversions to a multi-currency account could save part of this.',
      Warehousing: 'Storage grew with stock. Slow-moving lots cost you here every month, so selling them through a broadcast helps.',
      Other: 'Several unclassified payments. Tag them so they show up in the right sector next month.',
      'Stock purchases': 'Buying is up with demand. Make sure each purchase check shows a margin above your 5% floor.',
    };
    out.push({ tone: 'warn', title: `${r.sector} up ${Math.round(r.delta * 100)}% on last month`, text: `About £${extra.toLocaleString('en-GB')} more than before. ${advice[r.sector] ?? 'Review the largest payments in this sector.'}` });
  });
  const fell = rows.filter((r) => r.delta < -0.08 && r.amount > 800).sort((a, b) => a.delta - b.delta)[0];
  if (fell) out.push({ tone: 'good', title: `${fell.sector} down ${Math.round(Math.abs(fell.delta) * 100)}%`, text: 'Good movement. Keep doing whatever changed here.' });
  return { rows, total, prevTotal, items: out };
}
