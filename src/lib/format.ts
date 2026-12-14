import type { Currency } from '@/data/types';

/** The prototype runs against a fixed demo date so mock data stays internally consistent. */
export const TODAY = new Date('2026-11-29T09:30:00Z');
export const nowISO = () => {
  const real = new Date();
  const d = new Date(TODAY);
  d.setUTCHours(real.getUTCHours(), real.getUTCMinutes(), real.getUTCSeconds(), real.getUTCMilliseconds());
  return d.toISOString();
};

/** Indicative rates to GBP. */
export const FX: Record<Currency, number> = { GBP: 1, EUR: 0.86, USD: 0.79 };
export const toGBP = (amount: number, c: Currency) => amount * FX[c];
export const convert = (amount: number, from: Currency, to: Currency) => (amount * FX[from]) / FX[to];
export const SYM: Record<Currency, string> = { GBP: '£', EUR: '€', USD: '$' };

const group = (n: number, dp: number) => {
  const [i, f] = Math.abs(n).toFixed(dp).split('.');
  return i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (f ? `.${f}` : '');
};
export const num = (n: number) => (n < 0 ? '−' : '') + group(Math.round(n), 0);
export const money = (n: number, c: Currency = 'GBP', dp = 0) => `${n < -0.004 ? '−' : ''}${SYM[c]}${group(n, dp)}`;
export const compact = (n: number, c: Currency = 'GBP') => {
  const a = Math.abs(n);
  const s = n < 0 ? '−' : '';
  if (a >= 1_000_000) return `${s}${SYM[c]}${(a / 1_000_000).toFixed(2)}m`;
  if (a >= 10_000) return `${s}${SYM[c]}${(a / 1000).toFixed(0)}k`;
  if (a >= 1000) return `${s}${SYM[c]}${(a / 1000).toFixed(1)}k`;
  return `${s}${SYM[c]}${a.toFixed(0)}`;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const monthName = (m: number) => MONTHS[(m + 12) % 12];
export const date = (iso: string) => { const d = new Date(iso); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
export const dateFull = (iso: string) => { const d = new Date(iso); return `${date(iso)} ${d.getUTCFullYear()}`; };
export const dateLong = (d: Date) => `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
export const time = (iso: string) => { const d = new Date(iso); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
export const daysBetween = (a: string | Date, b: string | Date) => Math.floor((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000);
export const daysAgo = (iso: string) => daysBetween(iso, TODAY);
export const addDays = (iso: string | Date, n: number) => new Date(new Date(iso).getTime() + n * 86_400_000).toISOString();
/** Exact date and time, never "4d ago". The year is added only when it differs from the demo year. */
export const ago = (iso: string) => {
  const d = new Date(iso);
  const year = d.getUTCFullYear() === TODAY.getUTCFullYear() ? '' : ` ${d.getUTCFullYear()}`;
  return `${date(iso)}${year}, ${time(iso)}`;
};
export const initials = (name: string) => name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
let seq = 0;
export const uid = (p = 'id') => `${p}_${Date.now().toString(36)}${(seq++).toString(36)}`;
