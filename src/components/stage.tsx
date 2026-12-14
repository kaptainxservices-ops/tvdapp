import { openRecordPayment } from '@/components/collect';
import { celebrate } from '@/components/delight';
import { confirm, pick, toast } from '@/components/overlay';
import { STAGE_LABEL } from '@/data/seed';
import type { Deal, StageKey } from '@/data/types';
import { dealBalance, dealCost, dealUnits, dealValue } from '@/store/selectors';
import { act, getState, nextStage } from '@/store/store';

const MONEY_STAGES: StageKey[] = ['deposit', 'advance', 'supplierPayment', 'payment'];

function suggested(d: Deal, stage: StageKey) {
  const s = getState();
  const po = s.docs.find((x) => x.dealId === d.id && x.type === 'PO');
  const pi = s.docs.find((x) => x.dealId === d.id && x.type === 'PI');
  if (stage === 'deposit') return Math.round(dealValue(d) * 0.2);
  if (stage === 'advance') return Math.round(dealCost(d) * 0.3);
  if (stage === 'supplierPayment') return po ? po.total - po.paid : dealCost(d);
  return dealBalance(s, d);
}

export function runNextStage(d: Deal) {
  const stage = nextStage(d);
  if (!stage) return;
  const label = STAGE_LABEL[stage];
  if (MONEY_STAGES.includes(stage)) return openRecordPayment({ dealId: d.id, side: stage === 'advance' || stage === 'supplierPayment' ? 'supplier' : 'buyer', stage, suggest: suggested(d, stage), title: label.title });
  if (stage === 'arrival') {
    const warehouses = d.company === 'UK' ? ['London Heathrow', 'Manchester'] : ['Rotterdam', 'Eindhoven'];
    return pick('Confirm arrival into', warehouses.map((w) => ({ key: w, title: w, sub: `${dealUnits(d)} units` })), (warehouse) => { act.runStage(d.id, { warehouse }); celebrate('stamp', 'Received'); setTimeout(() => toast(`Goods booked into ${warehouse}. Stock updated.`), 700); });
  }
  const effects: Partial<Record<StageKey, string>> = {
    po: d.type === 'b2b' ? 'Generates the supplier PO and the buyer proforma together.' : 'Generates the purchase order to the supplier.', proforma: 'Generates the proforma invoice for the buyer.', prealert: 'Emails the buyer so packing starts while payment is pending.',
    shipAlert: 'Emails the buyer that dispatch is being prepared.', shipping: 'Removes the goods from stock and files the shipping bill.', invoice: 'Generates the final sales invoice from this deal.', complete: 'Closes the deal and fixes the margin.',
  };
  confirm({ title: label.action, message: effects[stage] ?? `Records "${label.title}" on ${d.ref}.`, confirm: label.action, onConfirm: () => { act.runStage(d.id); if (stage === 'complete') celebrate('confetti'); else if (['po', 'proforma', 'prealert', 'shipAlert', 'invoice'].includes(stage)) celebrate('plane'); toast(`${label.title} done`); } });
}

