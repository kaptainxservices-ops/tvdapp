import { router, useLocalSearchParams } from 'expo-router';
import { Eye, Paperclip, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Chips, Field, KV, Pill, Press, Row, Segmented, T } from '@/components/core';
import { DocumentPaper } from '@/components/document';
import { priceInput, Select, Stepper } from '@/components/form';
import { confirm, openSheet, pick, toast } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { lineNet, OFFERS } from '@/data/seed';
import type { CompanyId, Currency, Doc } from '@/data/types';
import { addDays, convert, FX, money, SYM, TODAY } from '@/lib/format';
import { partyName, productById, suppliers } from '@/store/selectors';
import { act, bankFor, useApp } from '@/store/store';
import { useWindowDimensions } from 'react-native';
import { useTheme } from '@/theme';
import { celebrate } from '@/components/delight';

export default function NewPO() {
  const t = useTheme();
  const s = useApp();
  const { width } = useWindowDimensions();
  const p = useLocalSearchParams<{ product?: string; supplier?: string; price?: string; qty?: string }>();
  const [company, setCompany] = useState<CompanyId>((s.parties.find((x) => x.id === p.supplier)?.company) ?? (s.scope === 'NL' ? 'NL' : 'UK'));
  const [supplierId, setSupplier] = useState(p.supplier);
  const [productId, setProduct] = useState(p.product);
  const [qty, setQty] = useState(Number(p.qty) || 50);
  const [currency, setCurrency] = useState<Currency>('GBP');
  const [price, setPrice] = useState(p.price ?? (p.product ? String(productById(s, p.product).cost) : ''));
  const [terms, setTerms] = useState('Net 7');
  const [delivery, setDelivery] = useState(company === 'UK' ? 'London Heathrow' : 'Rotterdam');
  const [notes, setNotes] = useState('');
  const [files, setFiles] = useState<string[]>([]);
  const [tried, setTried] = useState(false);

  const unit = priceInput(price);
  const usual = productId ? convert(productById(s, productId).cost, 'GBP', currency) : 0;
  const mismatch = usual && unit > 0 && Math.abs(unit - usual) / usual > 0.05 ? ((unit - usual) / usual) * 100 : 0;
  const ok = !!supplierId && !!productId && qty > 0 && unit > 0;
  const vatCategory = company === 'NL' ? 'EU supply — reverse charge' : 'Standard 20%';
  const net = productId ? lineNet([{ qty, price: unit }]) : 0;
  const total = Math.round(net * (company === 'UK' ? 1.2 : 1));
  const preview = (): Doc => ({
    id: 'preview', ref: `${s.companies[company].invPrefix}-PO-DRAFT`, type: 'PO', company, partyId: supplierId!, currency, lines: [{ productId: productId!, qty, price: unit }],
    vatCategory, vatRate: company === 'UK' ? 0.2 : 0, net, total, paid: 0, bankId: bankFor(s, company, currency), date: TODAY.toISOString(), due: addDays(TODAY, 7), status: 'draft',
    byId: '', terms, notes: `Deliver to ${delivery}.${notes ? ` ${notes}` : ''}`, attachments: files, history: [],
  });
  const paperWidth = Math.min(width, 520) - 72;
  const changeCurrency = (c: Currency) => { if (unit) setPrice(String(Math.round((unit * FX[currency]) / FX[c]))); setCurrency(c); };
  const need = () => { setTried(true); toast('Add a supplier, product, quantity and price first', true); };

  const issue = () => {
    if (!ok) return need();
    confirm({
      title: s.role === 'employee' ? 'Submit for approval?' : 'Issue purchase order?', message: 'This creates a buying deal and its PO.', confirm: s.role === 'employee' ? 'Submit' : 'Issue PO',
      details: [['Supplier', partyName(s, supplierId)], ['Total', money(total, currency)]],
      onConfirm: () => {
        const r = act.createPO({ company, supplierId: supplierId!, productId: productId!, qty, price: unit, currency, terms, delivery, notes, attachments: files });
        celebrate('plane'); setTimeout(() => toast(s.role === 'employee' ? 'Sent for approval' : 'Purchase order issued'), 900);
        router.replace(`/deal/${r.dealId}`);
      },
    });
  };

  return (
    <Screen title="Purchase order" eyebrow="New"
      footer={
        <>
          {mismatch ? <T v="small" color={t.warn}>{`Price is ${Math.abs(mismatch).toFixed(0)}% ${mismatch > 0 ? 'above' : 'below'} the usual cost of ${money(productById(s, productId!).cost, currency)}. Check it before issuing.`}</T> : null}
          <KV k={`Total ${company === 'UK' ? 'incl. VAT' : '(reverse charge)'}`} v={money(total, currency)} strong />
          <Row gap={10}>
            <Button flex kind="secondary" icon={Eye} title="Preview" onPress={() => (ok ? openSheet('PO preview', () => <View style={{ alignItems: 'center', paddingBottom: 12 }}><DocumentPaper state={s} doc={preview()} width={paperWidth} /></View>) : need())} />
            <Button flex title={s.role === 'employee' ? 'Submit' : 'Issue PO'} onPress={issue} style={{ flex: 2 }} />
          </Row>
        </>
      }>
      <Segmented value={company} onChange={(c) => { setCompany(c); setDelivery(c === 'UK' ? 'London Heathrow' : 'Rotterdam'); }} options={[{ key: 'UK', label: 'TVD UK' }, { key: 'NL', label: 'TVD NL' }]} />
      <Select label="Supplier" value={supplierId ? partyName(s, supplierId) : undefined} selected={supplierId} error={tried && !supplierId ? 'Choose a supplier' : undefined}
        onPick={(k) => { setSupplier(k); const o = OFFERS.find((x) => x.supplierId === k && x.productId === productId); if (o) setPrice(String(Math.round(o.price / FX[currency]))); }}
        items={suppliers(s).map((x) => ({ key: x.id, title: x.name, sub: `Reliability ${x.reliability}/100` }))} />
      <Select label="Product" value={productId ? productById(s, productId).model : undefined} selected={productId} error={tried && !productId ? 'Choose a product' : undefined}
        onPick={(k) => { setProduct(k); const o = OFFERS.find((x) => x.productId === k && x.supplierId === supplierId); setPrice(String(Math.round((o?.price ?? productById(s, k).cost) / FX[currency]))); }}
        items={s.products.map((x) => ({ key: x.id, title: x.model, sub: `${x.storage} · ${x.colour}` }))} />
      <View style={{ gap: 6 }}><T v="caption" muted>Quantity</T><Stepper label="quantity" value={qty} onChange={setQty} /></View>
      <View style={{ gap: 6 }}><T v="caption" muted>Currency</T><Chips bleed={false} value={currency} onChange={changeCurrency} options={['GBP', 'EUR', 'USD'] as const} /></View>
      <Field label="Unit price" prefix={SYM[currency]} keyboardType="decimal-pad" value={price} onChangeText={setPrice} error={tried && !unit ? 'Enter a unit price' : undefined} />
      {productId && unit > 0 && (unit * FX[currency]) > productById(s, productId).cost * 1.01 ? <T v="small" color={t.warn}>You have bought this cheaper before. Check the purchase history first.</T> : null}
      <View style={{ gap: 6 }}><T v="caption" muted>Payment terms</T><Chips bleed={false} value={terms} onChange={setTerms} options={s.settings.masters['Payment terms']} /></View>
      <Select label="Delivery to" value={delivery} selected={delivery} onPick={setDelivery} items={s.settings.masters.Warehouses.map((w) => ({ key: w, title: w }))} />
      <Field label="Notes" multiline value={notes} onChangeText={setNotes} placeholder="Packing, inspection or shipping instructions" />
      <Card style={{ gap: 10 }}>
        <Row between><T v="strong">Attachments</T><Button small kind="secondary" icon={Paperclip} title="Attach" onPress={() => pick('Attach from Files (simulated)', ['Supplier quotation.pdf', 'IMEI list.xlsx', 'Product photos.zip', 'Signed terms.pdf'].map((n) => ({ key: n, title: n })), (n) => setFiles((f) => (f.includes(n) ? f : [...f, n])))} /></Row>
        {files.length === 0 ? <T v="small" faint>No files attached.</T> : files.map((f) => (
          <Row key={f} between><Pill label={f} icon={Paperclip} /><Press accessibilityLabel={`Remove ${f}`} hitSlop={10} onPress={() => setFiles(files.filter((x) => x !== f))}><X size={16} color={t.text3} /></Press></Row>
        ))}
      </Card>
    </Screen>
  );
}
