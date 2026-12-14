import type { AppState, Currency } from '@/data/types';
import { convert, money } from './format';

/** Formats an amount in the currency the owner chose to view deals in ("DEAL" keeps each deal's own currency). */
export function showMoney(s: AppState, amount: number, currency: Currency, dp = 0) {
  const view = s.settings.displayCurrency;
  if (view === 'DEAL' || view === currency) return money(amount, currency, dp);
  return `≈ ${money(convert(amount, currency, view), view, dp)}`;
}

/** "1 GBP = 1.1627 EUR" style line, plus when it was fetched. */
export function rateLine(s: AppState) {
  const f = s.settings.fx;
  const at = new Date(s.settings.fxAt);
  const pad = (n: number) => String(n).padStart(2, '0');
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `1 GBP = ${(1 / f.EUR).toFixed(4)} EUR · ${(1 / f.USD).toFixed(4)} USD · updated ${at.getUTCDate()} ${MONTHS[at.getUTCMonth()]} ${pad(at.getUTCHours())}:${pad(at.getUTCMinutes())}`;
}
