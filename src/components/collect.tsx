/**
 * Deal money, both sides: what the buyer has paid in and what we have paid the supplier.
 * Each instalment keeps its own bank, date and method, so a deal settled in three parts
 * across two banks reads clearly.
 */
import { BellRing, ChevronDown, Lock, Plus } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';

import type { Currency, Deal, PayMethod, Payment, StageKey } from '@/data/types';
import { addDays, convert, date, dateFull, money, nowISO, SYM } from '@/lib/format';
import {
  dealBalance, dealCollected, dealPaidOut, dealPayable, dealPayouts, dealReceipts, dealReceivable, isMasked, partyName, supplierBalance, visibleDeals, unpaidInvoices,
} from '@/store/selectors';
import { act, getState, useApp } from '@/store/store';
import { useTheme } from '@/theme';
import { Button, Card, Chips, Field, Press, Progress, Row, T } from './core';
import { priceInput, Select } from './form';
import { confirm, openSheet, pick, toast } from './overlay';
import { go } from './common';
import { openReminder } from './remind';
import { celebrate } from './delight';

export type Side = 'buyer' | 'supplier';
export const METHODS: PayMethod[] = ['Bank transfer', 'Cash', 'Cheque', 'Card', 'Other'];
export const todayYMD = () => nowISO().slice(0, 10);
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(v).getTime());
/** Today keeps the real clock time; any earlier day is stored at midday so it never slips a date across time zones. */
export const ymdToISO = (v: string) => (v === todayYMD() ? undefined : `${v}T12:00:00.000Z`);

export const canRecord = (s: ReturnType<typeof getState>) => s.role === 'owner' || (s.role === 'admin' && s.settings.adminPerms['Record payments']);

const KIND_LABEL: Record<string, string> = { deposit: 'Deposit', advance_received: 'Part payment', received: 'Payment', advance_paid: 'Advance paid', paid: 'Payment paid' };
export const instalmentLabel = (p: Payment) => KIND_LABEL[p.kind] ?? 'Payment';

/** One small control for "when did the money move": quick days, or any past date. */
export function DatePick({ value, onChange, label = 'Date paid' }: { value: string; onChange: (v: string) => void; label?: string }) {
  const quick = [0, 1, 2].map((n) => addDays(nowISO(), -n).slice(0, 10));
  const [other, setOther] = useState(!quick.includes(value));
  const ok = isDate(value) && value <= todayYMD();
  return (
    <View style={{ gap: 7 }}>
      <T v="caption" muted>{label}</T>
      <Chips bleed={false} value={other ? 'other' : value} onChange={(k) => { if (k === 'other') { setOther(true); return; } setOther(false); onChange(k); }}
        options={[{ key: quick[0], label: 'Today' }, { key: quick[1], label: 'Yesterday' }, { key: quick[2], label: date(quick[2]) }, { key: 'other', label: 'Other date' }]} />
      {other ? <Field value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" autoCapitalize="none" autoFocus error={value && !ok ? 'Use a date up to today, like 2026-11-20' : undefined} /> : null}
    </View>
  );
}
export const dateValid = (v: string) => isDate(v) && v <= todayYMD();

/* ───────── record a payment ───────── */
interface SheetProps { side: Side; dealId?: string; clientId?: string; stage?: StageKey; suggest?: number; close: () => void }

function PaymentSheet({ side, dealId, clientId, stage, suggest, close }: SheetProps) {
  const s = useApp();
  const t = useTheme();
  const buyer = side === 'buyer';
  const owedOn = (x: Deal) => (buyer ? dealBalance(s, x) : supplierBalance(s, x));
  const choices = visibleDeals(s, 'ALL').filter((d) => ['active', 'completed'].includes(d.status) && (buyer
    ? d.type !== 'buy' && (!clientId || d.clientId === clientId) && dealBalance(s, d) > 0
    : d.type !== 'sell' && (!clientId || d.supplierId === clientId) && supplierBalance(s, d) > 0));
  const [id, setId] = useState<string | undefined>(dealId ?? (choices.length === 1 ? choices[0].id : undefined));
  const d = s.deals.find((x) => x.id === id);
  const banks = s.banks.filter((b) => !d || b.company === d.company);
  const [bankId, setBank] = useState<string | undefined>();
  const bank = s.banks.find((b) => b.id === (bankId ?? banks.find((b) => d && b.currency === d.currency)?.id ?? banks[0]?.id));
  const [currency, setCurrency] = useState<Currency | undefined>();
  // Stage payments post in the deal currency; free payments follow the bank unless changed.
  const cur: Currency = stage && d ? d.currency : currency ?? bank?.currency ?? 'GBP';
  const balance = d ? (buyer ? dealBalance(s, d) : supplierBalance(s, d)) : 0;
  const total = d ? (buyer ? dealReceivable(s, d) : dealPayable(s, d)) : 0;
  const [amount, setAmount] = useState(suggest ? String(suggest) : '');
  const [when, setWhen] = useState(todayYMD());
  const [more, setMore] = useState(false);
  const [method, setMethod] = useState<PayMethod>('Bank transfer');
  const [ref, setRef] = useState('');
  const [note, setNote] = useState('');

  const value = priceInput(amount);
  const inDeal = d ? convert(value, cur, d.currency) : 0;
  const after = Math.max(0, balance - inDeal);
  const ok = !!d && !!bank && value > 0 && dateValid(when);
  const verb = buyer ? 'received' : 'paid';
  const quick = d && balance > 0 ? ([['Full', 1], ['Half', 0.5], ['30%', 0.3]] as const).map(([k, f]) => ({ k, v: Math.round(convert(balance, d.currency, cur) * f) })) : [];

  const submit = () => {
    if (!d || !bank) return;
    const final = inDeal >= balance - 0.5;
    confirm({
      title: `${money(value, cur)} ${verb} on ${dateFull(when)}?`, message: `${buyer ? 'Into' : 'From'} ${bank.name}. ${after ? `${money(after, d.currency)} will still be ${buyer ? 'owed' : 'due'}.` : buyer ? 'This settles the buyer side.' : 'This settles the supplier.'}`,
      confirm: 'Record payment',
      onConfirm: () => {
        const at = ymdToISO(when);
        if (stage) act.runStage(d.id, { bankId: bank.id, amount: value, at, method, ref: ref.trim() || undefined });
        else act.recordDealPayment({ dealId: d.id, side, bankId: bank.id, amount: value, currency: cur, at, method, ref: ref.trim() || undefined, note: note.trim() || undefined, final });
        close(); celebrate('coins'); setTimeout(() => toast(final ? (buyer ? 'Buyer fully paid' : 'Supplier fully paid') : 'Payment recorded'), 700);
      },
    });
  };

  return (
    <View style={{ gap: 16 }}>
      {!dealId ? (
        <Select label="Deal" value={d ? d.ref : undefined} placeholder={choices.length ? 'Choose a deal' : 'No deal is waiting for payment'} selected={id}
          onPick={(k) => { setId(k); setBank(undefined); setCurrency(undefined); setAmount(''); }} items={choices.map((x) => ({ key: x.id, title: x.ref, sub: partyName(s, buyer ? x.clientId : x.supplierId), value: money(owedOn(x), x.currency) }))} />
      ) : null}

      {d ? (
        <View style={{ backgroundColor: t.surfaceAlt, borderRadius: 18, padding: 14, gap: 8 }}>
          <Row between>
            <T v="caption" muted>{buyer ? `Owed by ${partyName(s, d.clientId)}` : `Due to ${partyName(s, d.supplierId)}`}</T>
            <T v="caption" faint>{money(total - balance, d.currency)} of {money(total, d.currency)}</T>
          </Row>
          <T v="figure" style={{ fontSize: 26 }}>{balance ? money(balance, d.currency) : 'Nothing left to pay'}</T>
          <Progress value={total ? Math.min(1, (total - balance) / total) : 0} tone={balance ? 'accent' : 'good'} />
        </View>
      ) : null}

      <View style={{ gap: 8 }}>
        <Field label="Amount" prefix={SYM[cur]} keyboardType="decimal-pad" value={amount} onChangeText={setAmount} placeholder="0" />
        {quick.length ? <Chips bleed={false} value={(quick.find((q) => q.v === value)?.k ?? '') as string} onChange={(k) => setAmount(String(quick.find((q) => q.k === k)!.v))} options={quick.map((q) => ({ key: q.k, label: `${q.k} · ${money(q.v, cur)}` }))} /> : null}
      </View>

      <View style={{ gap: 7 }}>
        <T v="caption" muted>{buyer ? 'Received into' : 'Paid from'}</T>
        <Chips bleed={false} value={bank?.id ?? ''} onChange={(k) => { setBank(k); setCurrency(undefined); }} options={banks.map((b) => ({ key: b.id, label: `${b.name} · ${b.currency}` }))} />
      </View>

      <DatePick value={when} onChange={setWhen} label={buyer ? 'Date the money arrived' : 'Date we paid'} />

      <Press onPress={() => setMore(!more)} accessibilityLabel={more ? 'Hide details' : 'Add details'} style={{ paddingVertical: 4 }}>
        <Row between>
          <T v="strong">{more ? 'Fewer details' : 'Add details'}</T>
          <Row gap={6}><T v="caption" faint numberOfLines={1}>{[method, ref || null, !stage && cur !== bank?.currency ? cur : null].filter(Boolean).join(' · ')}</T><ChevronDown size={15} color={t.text3} style={{ transform: [{ rotate: more ? '180deg' : '0deg' }] }} /></Row>
        </Row>
      </Press>
      {more ? (
        <View style={{ gap: 14 }}>
          <View style={{ gap: 6 }}><T v="caption" muted>How it was paid</T><Chips bleed={false} value={method} onChange={setMethod} options={METHODS} /></View>
          {!stage ? <View style={{ gap: 6 }}><T v="caption" muted>Currency of the payment</T><Chips bleed={false} value={cur} onChange={setCurrency} options={['GBP', 'EUR', 'USD'] as const} /></View> : null}
          <Field label="Bank reference" value={ref} onChangeText={setRef} autoCapitalize="characters" placeholder="Optional" />
          {!stage ? <Field label="Note" value={note} onChangeText={setNote} placeholder="Optional, e.g. paid by their second entity" /> : null}
        </View>
      ) : null}

      {d && value > 0 ? (
        <T v="small" color={inDeal > balance + 0.5 ? t.warn : t.text2} center>
          {inDeal > balance + 0.5 ? `That is ${money(inDeal - balance, d.currency)} more than is ${buyer ? 'owed' : 'due'}.` : after ? `After this, ${money(after, d.currency)} still ${buyer ? 'owed' : 'due'}.` : 'This settles it in full.'}
          {cur !== d.currency ? ` (≈ ${money(inDeal, d.currency)})` : ''}
        </T>
      ) : null}
      <Button title={value > 0 ? `Record ${money(value, cur)}` : 'Enter an amount'} disabled={!ok} onPress={submit} />
    </View>
  );
}

export function openRecordPayment(o: { dealId?: string; clientId?: string; side?: Side; stage?: StageKey; suggest?: number; title?: string }) {
  const side = o.side ?? 'buyer';
  openSheet(o.title ?? (side === 'buyer' ? 'Payment from buyer' : 'Payment to supplier'), (close) => <PaymentSheet side={side} dealId={o.dealId} clientId={o.clientId} stage={o.stage} suggest={o.suggest} close={close} />);
}

/* ───────── show instalments ───────── */
/** One instalment: a date tile, the bank, and the amount. Bank and reference hide from employees without payment access. */
export function Instalment({ p, hidden, title }: { p: Payment; hidden?: boolean; title?: string }) {
  const t = useTheme();
  const s = useApp();
  const bank = s.banks.find((b) => b.id === p.bankId);
  const d = new Date(p.at);
  const incoming = p.amount > 0;
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 11, paddingHorizontal: 14 }}>
      <View style={{ width: 44, height: 46, borderRadius: 12, backgroundColor: t.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
        <T v="strong" style={{ fontSize: 17, lineHeight: 19 }}>{d.getUTCDate()}</T>
        <T v="caption" faint style={{ fontSize: 10, lineHeight: 12 }}>{date(p.at).split(' ')[1].toUpperCase()}</T>
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <T v="strong" numberOfLines={1}>{title ?? (hidden ? instalmentLabel(p) : bank?.name ?? 'Bank')}</T>
        <Row gap={4}>{hidden ? <Lock size={10} color={t.text3} /> : null}<T v="caption" faint numberOfLines={1}>{hidden ? 'Bank details hidden' : [title ? bank?.name : instalmentLabel(p), p.method, p.ref].filter(Boolean).join(' · ')}</T></Row>
        {p.note && !hidden ? <T v="caption" muted numberOfLines={1}>{p.note}</T> : null}
      </View>
      <T v="strong" color={incoming ? t.good : t.text} style={{ fontVariant: ['tabular-nums'] }}>{incoming ? '+' : '−'}{money(Math.abs(p.amount), p.currency)}</T>
    </View>
  );
}

/** A list that shows the latest few and tucks the rest behind "See all". */
export function Instalments({ list, hidden, titleOf, first = 3 }: { list: Payment[]; hidden?: boolean; titleOf?: (p: Payment) => string | undefined; first?: number }) {
  const t = useTheme();
  const [all, setAll] = useState(false);
  if (!list.length) return null;
  const shown = all ? list : list.slice(0, first);
  return (
    <Card pad={0}>
      {shown.map((p, i) => <View key={p.id} style={i ? { borderTopWidth: 1, borderColor: t.line } : undefined}><Instalment p={p} hidden={hidden} title={titleOf?.(p)} /></View>)}
      {list.length > first ? (
        <Press onPress={() => setAll(!all)} accessibilityLabel={all ? 'Show fewer payments' : `See all ${list.length} payments`} style={{ borderTopWidth: 1, borderColor: t.line, paddingVertical: 12, alignItems: 'center' }}>
          <T v="small" color={t.accent}>{all ? 'Show fewer' : `See all ${list.length} payments`}</T>
        </Press>
      ) : null}
    </Card>
  );
}

/** One side of a deal's money: how far along it is, the last few instalments, and a single action. */
export function MoneyCard({ d, side }: { d: Deal; side: Side }) {
  const s = useApp();
  const t = useTheme();
  const buyer = side === 'buyer';
  const list = buyer ? dealReceipts(s, d) : dealPayouts(s, d);
  const total = buyer ? dealReceivable(s, d) : dealPayable(s, d);
  const done = buyer ? dealCollected(s, d) : dealPaidOut(s, d);
  const left = buyer ? dealBalance(s, d) : supplierBalance(s, d);
  const hidden = buyer && !!d.clientId && isMasked(s, d.clientId, 'payments');
  const can = canRecord(s) && (d.status === 'active' || d.status === 'completed') && left > 0;
  const banks = new Set(list.map((p) => p.bankId)).size;
  // The buyer's unpaid invoices on this deal, for a reminder.
  const chase = buyer && d.clientId && left > 0 ? unpaidInvoices(s, d.clientId).filter((x) => x.dealId === d.id) : [];
  return (
    <View style={{ gap: 10 }}>
      <Card style={{ gap: 10 }}>
        <Row between>
          <View style={{ flex: 1 }}>
            <T v="caption" faint>{buyer ? 'Received' : 'Paid'} · {list.length} payment{list.length === 1 ? '' : 's'}{banks > 1 ? ` · ${banks} banks` : ''}</T>
            <T v="figure" style={{ fontSize: 22 }}>{money(done, d.currency)}</T>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <T v="caption" faint>{buyer ? 'Still owed' : 'Still to pay'}</T>
            <T v="figure" color={left ? t.warn : t.good} style={{ fontSize: 22 }}>{left ? money(left, d.currency) : 'Settled'}</T>
          </View>
        </Row>
        <Progress value={total ? Math.min(1, done / total) : 0} tone={left ? 'accent' : 'good'} />
        {can || chase.length ? (
          <Row gap={8}>
            {chase.length ? <Button flex small kind={can ? 'secondary' : 'primary'} icon={BellRing} title="Remind buyer" onPress={() => openReminder(d.clientId!, chase.map((x) => x.id))} /> : null}
            {can ? <Button flex small kind={buyer ? 'primary' : 'secondary'} icon={Plus} title={buyer ? 'Record payment' : 'Record supplier payment'} onPress={() => openRecordPayment({ dealId: d.id, side })} /> : null}
          </Row>
        ) : null}
      </Card>
      {list.length ? <Instalments list={list} hidden={hidden} /> : <T v="caption" faint center>{buyer ? 'Nothing received yet.' : 'Nothing paid yet.'}</T>}
    </View>
  );
}

/** Record a payment: against a client deal, a supplier deal, or a plain bank entry. */
export const openPaymentChooser = () => pick('Record a payment', [
  { key: 'buyer', title: 'Money in from a client', sub: 'Against a deal or invoice, with its date and bank' },
  { key: 'supplier', title: 'Money out to a supplier', sub: 'Against an order, with its date and bank' },
  { key: 'other', title: 'Other bank entry', sub: 'Refund, bank charge, interest, or anything without a deal' },
], (k) => (k === 'other' ? go('/payment/new') : openRecordPayment({ side: k as 'buyer' | 'supplier' })));
