/** Simulated Mercer feed: each match pairs a buyer's request with a supplier's offer. */
import type { CompanyId } from './types';

export interface MercerMatch {
  id: string; client: string; supplier: string; product: string; qty: number;
  buy: number; sell: number; score: number; company: CompanyId; offer: string;
}

export const MERCER_MATCHES: MercerMatch[] = [
  { id: 'MCR-8841', client: 'c_merid', supplier: 's_gulf', product: 'p_s26', qty: 30, buy: 889, sell: 968, score: 94, company: 'UK', offer: 'Offer valid 48 hours · ships from Dubai' },
  { id: 'MCR-8837', client: 'c_abc', supplier: 's_atlas', product: 'p_17', qty: 80, buy: 612, sell: 669, score: 89, company: 'UK', offer: 'Next-day delivery · UK stock' },
  { id: 'MCR-8829', client: 'c_kestrel', supplier: 's_rdam', product: 'p_ipad', qty: 40, buy: 490, sell: 545, score: 81, company: 'NL', offer: 'EU stock · invoice in EUR' },
  { id: 'MCR-8826', client: 'c_north', supplier: 's_atlas', product: 'p_17pro', qty: 25, buy: 846, sell: 915, score: 92, company: 'UK', offer: 'Sealed boxes · 30-day warranty' },
  { id: 'MCR-8822', client: 'c_cresc', supplier: 's_gulf', product: 'p_a56', qty: 200, buy: 219, sell: 246, score: 88, company: 'UK', offer: 'Bulk price over 150 units' },
  { id: 'MCR-8819', client: 'c_vdijk', supplier: 's_nordic', product: 'p_pixel', qty: 35, buy: 712, sell: 779, score: 86, company: 'NL', offer: 'Offer valid until Friday' },
  { id: 'MCR-8815', client: 'c_harbour', supplier: 's_bright', product: 'p_airpods', qty: 120, buy: 158, sell: 182, score: 78, company: 'UK', offer: 'Air freight included' },
  { id: 'MCR-8811', client: 'c_aurora', supplier: 's_rdam', product: 'p_tab', qty: 60, buy: 318, sell: 352, score: 84, company: 'NL', offer: 'Collect from Rotterdam' },
  { id: 'MCR-8807', client: 'c_pennine', supplier: 's_atlas', product: 'p_watch', qty: 45, buy: 271, sell: 309, score: 80, company: 'UK', offer: 'UK stock · mixed sizes' },
  { id: 'MCR-8803', client: 'c_lumo', supplier: 's_nordic', product: 'p_redmi', qty: 150, buy: 196, sell: 224, score: 76, company: 'NL', offer: 'Partial shipments allowed' },
];
