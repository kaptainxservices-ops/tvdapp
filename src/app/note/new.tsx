import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Field, KV, Segmented, T } from '@/components/core';
import { priceInput, Select, Stepper } from '@/components/form';
import { confirm, toast } from '@/components/overlay';
import { Restricted, Screen } from '@/components/screen';
import { money, SYM } from '@/lib/format';
import { canApprove, partyName, visibleDocs } from '@/store/selectors';
import { act, useApp } from '@/store/store';

export default function NewNote() {
  const s = useApp();
  const p = useLocalSearchParams<{ type?: 'CN' | 'DN'; invoice?: string }>();
  const invoices = visibleDocs(s, 'ALL').filter((d) => d.type === 'INV' && !d.partyId.startsWith('ic_'));
  const [type, setType] = useState<'CN' | 'DN'>(p.type ?? 'CN');
  const [invoiceId, setInvoice] = useState(p.invoice ?? invoices[0]?.id);
  const inv = invoices.find((d) => d.id === invoiceId);
  const [qty, setQty] = useState(1);
  const [price, setPrice] = useState(String(inv?.lines[0].price ?? ''));
  const [reason, setReason] = useState('');
  const [effect, setEffect] = useState<'stock' | 'none'>('stock');
  if (!canApprove(s) || !inv) return <Restricted what="Credit and debit notes" />;
  const unit = priceInput(price);
  const total = Math.round(qty * unit * (1 + inv.vatRate));
  const tooMuch = type === 'CN' && total > inv.total;
  const ok = qty > 0 && unit > 0 && reason.trim().length > 2 && !tooMuch;
  const name = type === 'CN' ? 'credit note' : 'debit note';
  return (
    <Screen title={type === 'CN' ? 'Credit note' : 'Debit note'} eyebrow="Adjust an invoice"
      footer={<Button title={`Issue ${name}`} disabled={!ok} onPress={() => confirm({
        title: `Issue ${name}?`, message: type === 'CN' ? (effect === 'stock' ? 'The invoice balance falls and the units return to stock.' : 'The invoice balance falls. Stock is unchanged.') : 'The amount is added to the invoice.', confirm: 'Issue',
        details: [['Against', inv.ref], ['Total', money(total, inv.currency)]],
        onConfirm: () => { const id = act.createNote({ type, invoiceId: inv.id, qty, price: unit, reason: reason.trim(), stockEffect: type === 'CN' && effect === 'stock' }); toast(`${type === 'CN' ? 'Credit' : 'Debit'} note issued`); router.replace(`/doc/${id}`); },
      })} />}>
      <Segmented value={type} onChange={setType} options={[{ key: 'CN', label: 'Credit note' }, { key: 'DN', label: 'Debit note' }]} />
      <Select label="Against invoice" value={`${inv.ref} · ${partyName(s, inv.partyId)}`} selected={invoiceId} onPick={(k) => { setInvoice(k); setPrice(String(invoices.find((d) => d.id === k)!.lines[0].price)); }}
        items={invoices.slice(0, 40).map((d) => ({ key: d.id, title: d.ref, sub: partyName(s, d.partyId), value: money(d.total, d.currency) }))} />
      {type === 'CN' ? (
        <View style={{ gap: 6 }}>
          <T v="caption" muted>Stock effect</T>
          <Segmented value={effect} onChange={setEffect} options={[{ key: 'stock', label: 'With stock effect' }, { key: 'none', label: 'Without' }]} />
          <T v="small" muted>{effect === 'stock' ? 'Goods come back into the warehouse.' : 'A price or service credit. No goods move.'}</T>
        </View>
      ) : null}
      <View style={{ gap: 6 }}><T v="caption" muted>Quantity</T><Stepper label="quantity" value={qty} onChange={setQty} /></View>
      <Field label="Unit amount" prefix={SYM[inv.currency]} keyboardType="decimal-pad" value={price} onChangeText={setPrice} error={tooMuch ? 'A credit cannot exceed the invoice total' : undefined} />
      <Field label="Reason" multiline value={reason} onChangeText={setReason} placeholder="Shown on the document" />
      <Card><KV k="Invoice total" v={money(inv.total, inv.currency)} /><KV k={`This ${name}`} v={money(total, inv.currency)} strong /></Card>
    </Screen>
  );
}
