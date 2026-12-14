import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Chips, Field, KV, Press, T } from '@/components/core';
import { useTheme } from '@/theme';
import { priceInput, Select } from '@/components/form';
import { confirm, toast } from '@/components/overlay';
import { goBack, Restricted, Screen } from '@/components/screen';
import type { Currency, PayKind } from '@/data/types';
import { convert, money, SYM } from '@/lib/format';
import { bankBalance, canSeeBanks, docOutstanding, partyName, suppliers, visibleClients } from '@/store/selectors';
import { act, bankFor, PAY_LABEL, useApp } from '@/store/store';
import { celebrate } from '@/components/delight';
import { DatePick, dateValid, METHODS, todayYMD, ymdToISO } from '@/components/collect';
import type { PayMethod } from '@/data/types';
import { dateFull } from '@/lib/format';

const KINDS: PayKind[] = ['received', 'advance_received', 'advance_paid', 'paid', 'deposit', 'refund', 'charge', 'transfer_out'];
const label = (k: PayKind) => (k === 'transfer_out' ? 'Bank transfer' : PAY_LABEL[k]);

export default function NewPayment() {
  const s = useApp();
  const t = useTheme();
  const p = useLocalSearchParams<{ kind?: PayKind; doc?: string; bank?: string; client?: string }>();
  const doc = s.docs.find((d) => d.id === p.doc);
  const [kind, setKind] = useState<PayKind>(p.kind ?? 'received');
  const [partyId, setParty] = useState(doc?.partyId ?? p.client);
  const [bankId, setBank] = useState(p.bank ?? doc?.bankId ?? bankFor(s, 'UK', 'GBP'));
  const [toBankId, setTo] = useState<string>();
  const bank = s.banks.find((b) => b.id === bankId)!;
  const [currency, setCurrency] = useState<Currency>(doc?.currency ?? bank.currency);
  const [amount, setAmount] = useState(doc ? String(kind.startsWith('advance') ? Math.round(docOutstanding(doc) * 0.3) : docOutstanding(doc)) : '');
  const [docId, setDocId] = useState(doc?.id);
  const [ref, setRef] = useState('');
  const [when, setWhen] = useState(todayYMD());
  const [method, setMethod] = useState<PayMethod>('Bank transfer');
  if (s.role === 'employee' || (s.role === 'admin' && !s.settings.adminPerms['Record payments'])) return <Restricted what="Recording payments" />;

  const supplierSide = kind === 'paid' || kind === 'advance_paid';
  const needsParty = !['charge', 'transfer_out'].includes(kind);
  const linkDoc = s.docs.find((d) => d.id === docId);
  const candidates = s.docs.filter((d) => d.partyId === partyId && (supplierSide ? d.type === 'PO' : d.type === 'INV' || d.type === 'PI') && docOutstanding(d) > 0 && !['rejected', 'draft', 'pending'].includes(d.status));
  // A proforma that has already become an invoice is the same debt: offer the invoice only, oldest first.
  const openDocs = candidates.filter((d) => !(d.type === 'PI' && d.dealId && s.docs.some((x) => x.type === 'INV' && x.dealId === d.dealId)))
    .sort((a, b) => (a.type === 'INV' ? 0 : 1) - (b.type === 'INV' ? 0 : 1) || a.due.localeCompare(b.due));
  const value = priceInput(amount);
  const target = s.banks.find((b) => b.id === toBankId);
  const parties = supplierSide ? suppliers(s) : kind === 'refund' ? [...visibleClients(s), ...suppliers(s)] : visibleClients(s);
  const outflow = !['received', 'advance_received', 'deposit'].includes(kind);
  const ok = value > 0 && dateValid(when) && (!needsParty || !!partyId) && (kind !== 'transfer_out' || (!!toBankId && toBankId !== bankId));
  const partial = linkDoc && value < docOutstanding(linkDoc) ? docOutstanding(linkDoc) - value : 0;
  const inBank = convert(value, currency, bank.currency);
  const after = bankBalance(s, bank.id) + (outflow ? -inBank : inBank);

  const link = (id: string) => { const d = s.docs.find((x) => x.id === id); setDocId(id || undefined); if (d) { setAmount(String(docOutstanding(d))); setCurrency(d.currency); setBank(d.bankId); } };
  const pill = (key: string, text: string, onPress: () => void, on?: boolean) => (
    <Press key={key} onPress={onPress} accessibilityLabel={text} style={{ height: 38, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: on ? t.text : t.outline, backgroundColor: on ? t.ink : 'transparent', justifyContent: 'center' }}>
      <T v="small" color={on ? t.onInk : t.text}>{text}</T>
    </Press>
  );

  const submit = () => confirm({
    title: `${label(kind)}?`, message: 'Posts to the bank ledger and updates linked documents.', confirm: 'Post payment',
    details: [['Amount', money(value, currency, 2)], ['Date', dateFull(when)], ['Bank', bank.name], ...(target ? [['To', target.name] as [string, string]] : []), ...(needsParty ? [['Counterparty', partyName(s, partyId)] as [string, string]] : []), ...(partial ? [['Remaining after', money(partial, currency)] as [string, string]] : [])],
    onConfirm: () => {
      act.recordPayment({ kind, bankId, amount: value, currency, partyId: needsParty ? partyId : undefined, docId: linkDoc?.id, dealId: linkDoc?.dealId, toBankId, ref: ref.trim() || undefined, at: ymdToISO(when), method: kind === 'charge' || kind === 'transfer_out' ? undefined : method });
      celebrate('coins'); setTimeout(() => toast(`${label(kind)} posted`), 700);
      if (p.doc) goBack(); else router.replace(canSeeBanks(s) ? `/finance/bank/${bankId}` : '/finance');
    },
  });

  return (
    <Screen title="Record payment" eyebrow="Ledger entry" footer={<Button title={value > 0 ? `Review · ${money(value, currency)}` : 'Enter an amount'} disabled={!ok} onPress={submit} />}>
      <Chips bleed value={kind} onChange={(k) => { setKind(k); setDocId(undefined); if ((k === 'paid' || k === 'advance_paid') !== supplierSide) setParty(undefined); }} options={KINDS.map((k) => ({ key: k, label: label(k) }))} />
      {needsParty ? (
        <Select label={supplierSide ? 'Supplier' : 'Counterparty'} value={partyId ? partyName(s, partyId) : undefined} selected={partyId} onPick={(k) => { setParty(k); setDocId(undefined); }} items={parties.map((x) => ({ key: x.id, title: x.name, sub: x.country }))} />
      ) : null}
      {needsParty && kind !== 'refund' && kind !== 'deposit' ? (
        <Select label="Apply to document (optional)" value={linkDoc ? `${linkDoc.ref} · ${money(docOutstanding(linkDoc), linkDoc.currency)} due` : undefined} placeholder="Not linked" selected={docId}
          onPick={link}
          items={[{ key: '', title: 'Not linked' }, ...openDocs.map((d) => ({ key: d.id, title: d.ref, value: money(docOutstanding(d), d.currency) }))]} />
      ) : null}
      {needsParty && partyId && !linkDoc && openDocs.length && kind !== 'refund' && kind !== 'deposit' ? (
        <View style={{ gap: 8 }}>
          <T v="caption" muted>Open for {partyName(s, partyId)} — tap one to fill the amount</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{openDocs.slice(0, 4).map((d) => pill(d.id, `${d.ref} · ${money(docOutstanding(d), d.currency)}`, () => link(d.id)))}</View>
        </View>
      ) : null}
      <Select label={kind === 'transfer_out' ? 'From account' : 'Bank account'} value={`${bank.name} · ${bank.currency}`} selected={bankId} onPick={(k) => { setBank(k); if (!linkDoc) setCurrency(s.banks.find((b) => b.id === k)!.currency); }}
        items={s.banks.map((b) => ({ key: b.id, title: b.name, sub: `TVD ${b.company}`, value: b.currency }))} />
      {kind === 'transfer_out' ? <Select label="To account" value={target ? `${target.name} · ${target.currency}` : undefined} selected={toBankId} onPick={setTo} items={s.banks.filter((b) => b.id !== bankId).map((b) => ({ key: b.id, title: b.name, sub: `TVD ${b.company}`, value: b.currency }))} /> : null}
      <View style={{ gap: 6 }}><T v="caption" muted>Currency</T><Chips bleed={false} value={currency} onChange={setCurrency} options={['GBP', 'EUR', 'USD'] as const} /></View>
      <Field label="Amount" prefix={SYM[currency]} keyboardType="decimal-pad" value={amount} onChangeText={setAmount} error={amount && !(value > 0) ? 'Enter an amount above zero' : undefined} />
      {linkDoc ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {([['Full', 1], ['Half', 0.5], ['30% advance', 0.3]] as const).map(([k, f]) => { const v = Math.round(docOutstanding(linkDoc) * f); return pill(k, `${k} · ${money(v, linkDoc.currency)}`, () => setAmount(String(v)), value === v); })}
        </View>
      ) : null}
      {partial ? <T v="small" muted>Partial payment: {money(partial, currency)} will remain outstanding.</T> : null}
      <DatePick value={when} onChange={setWhen} label={outflow ? 'Date paid' : 'Date received'} />
      {kind !== 'charge' && kind !== 'transfer_out' ? <View style={{ gap: 6 }}><T v="caption" muted>How it was paid</T><Chips bleed={false} value={method} onChange={setMethod} options={METHODS} /></View> : null}
      <Field label="Bank reference (optional)" value={ref} onChangeText={setRef} autoCapitalize="characters" />
      {value > 0 && canSeeBanks(s) ? (
        <Card>
          <KV k="Rate to bank currency" v={(convert(1, currency, bank.currency)).toFixed(4)} />
          <KV k="Balance now" v={money(bankBalance(s, bank.id), bank.currency)} />
          <KV k="Balance after" v={money(after, bank.currency)} strong tone={after < 0 ? 'bad' : undefined} />
        </Card>
      ) : null}
    </Screen>
  );
}
