import { useLocalSearchParams } from 'expo-router';
import { ArrowRightLeft, Lock, PackageMinus, PackagePlus, SlidersHorizontal } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';

import { go, ProductArt } from '@/components/common';
import { Button, Card, Chips, Field, Group, haptic, KV, ListRow, Progress, Row, Section, Segmented, Stat, T } from '@/components/core';
import { Trend } from '@/components/charts';
import { Select, Stepper } from '@/components/form';
import { confirm, openSheet, toast } from '@/components/overlay';
import { Screen } from '@/components/screen';
import type { CompanyId } from '@/data/types';
import { ago, date, daysAgo, monthName, TODAY } from '@/lib/format';
import { canSeeCost, partyName, priceHistory, productById, salesHistory, stockRows, userById, myClientIds } from '@/store/selectors';
import { act, defaultWarehouse, useApp } from '@/store/store';
import { useTheme } from '@/theme';
import WebProduct from '@/web/pages/product';
import { withWeb } from '@/web/route';

export type Action = 'arrive' | 'reserve' | 'transfer' | 'writeoff' | 'adjust';
export const TITLES: Record<Action, string> = { arrive: 'Stock arrival', reserve: 'Reserve stock', transfer: 'Stock transfer', writeoff: 'Write off stock', adjust: 'Stock adjustment' };

export function StockAction({ productId, action, close }: { productId: string; action: Action; close: () => void }) {
  const s = useApp();
  const [company, setCompany] = useState<CompanyId>(s.scope === 'NL' ? 'NL' : 'UK');
  const houses = company === 'UK' ? ['London Heathrow', 'Manchester'] : ['Rotterdam', 'Eindhoven'];
  const lots = s.lots.filter((l) => l.productId === productId && l.company === company && l.qty > 0);
  const [warehouse, setWarehouse] = useState(defaultWarehouse(company));
  const [to, setTo] = useState(houses[1]);
  const [qty, setQty] = useState(action === 'arrive' ? 20 : 1);
  const [reason, setReason] = useState('');
  const [direction, setDirection] = useState<'add' | 'remove'>('remove');
  const free = stockRows(s, company).find((r) => r.product.id === productId)!.available;
  const lotFree = (lots.find((l) => l.warehouse === warehouse)?.qty ?? 0) - (lots.find((l) => l.warehouse === warehouse)?.reserved ?? 0);
  const limit = action === 'arrive' || (action === 'adjust' && direction === 'add') ? 100000 : action === 'transfer' || action === 'adjust' ? lotFree : free;
  const needsReason = action === 'writeoff' || action === 'adjust' || action === 'reserve';
  const ok = qty > 0 && qty <= limit && (!needsReason || reason.trim().length > 1) && (action !== 'transfer' || to !== warehouse);

  const run = () => {
    close();
    confirm({
      title: `${TITLES[action]}?`, message: 'Stock, movement history and reports update immediately.', confirm: 'Confirm', danger: action === 'writeoff',
      details: [['Quantity', `${action === 'adjust' && direction === 'remove' ? '−' : ''}${qty}`], ['Company', `TVD ${company}`], ...(needsReason ? [[action === 'reserve' ? 'For' : 'Reason', reason] as [string, string]] : [])],
      onConfirm: () => {
        if (action === 'arrive') act.receiveStock({ productId, company, warehouse, qty });
        if (action === 'reserve') act.reserve({ productId, company, qty, ref: reason.trim() });
        if (action === 'transfer') act.warehouseMove({ productId, company, from: warehouse, to, qty });
        if (action === 'writeoff') act.writeOff({ productId, company, qty, reason: reason.trim() });
        if (action === 'adjust') act.adjustStock({ productId, company, warehouse, delta: direction === 'add' ? qty : -qty, reason: reason.trim() });
        toast('Stock updated');
      },
    });
  };

  return (
    <View style={{ gap: 14 }}>
      <Segmented value={company} onChange={(c) => { setCompany(c); setWarehouse(defaultWarehouse(c)); setTo(c === 'UK' ? 'Manchester' : 'Eindhoven'); }} options={[{ key: 'UK', label: 'TVD UK' }, { key: 'NL', label: 'TVD NL' }]} />
      {action === 'arrive' || action === 'transfer' || action === 'adjust' ? <Select label={action === 'transfer' ? 'From warehouse' : 'Warehouse'} value={warehouse} selected={warehouse} onPick={setWarehouse} items={houses.map((h) => ({ key: h, title: h, value: `${lots.find((l) => l.warehouse === h)?.qty ?? 0} units` }))} /> : null}
      {action === 'transfer' ? <><Select label="To warehouse" value={to} selected={to} onPick={setTo} items={houses.map((h) => ({ key: h, title: h }))} /><T v="caption" faint>To move stock between UK and NL, use the intercompany transfer.</T></> : null}
      {action === 'adjust' ? <Segmented value={direction} onChange={setDirection} options={[{ key: 'remove', label: 'Remove' }, { key: 'add', label: 'Add' }]} /> : null}
      <Stepper label="quantity" value={qty} onChange={setQty} />
      {qty > limit ? <T v="small" color="#E0483E">Only {Math.max(0, limit)} units are free here.</T> : null}
      {action === 'writeoff' ? <Chips bleed={false} value={reason} onChange={setReason} options={['Samples', 'Gifts', 'Damaged', 'Lost']} /> : null}
      {needsReason ? <Field label={action === 'reserve' ? 'Reserved for (client or deal)' : 'Reason (required)'} value={reason} onChangeText={setReason} /> : null}
      <Button title="Review" disabled={!ok} onPress={run} />
    </View>
  );
}

function MobileProduct() {
  const t = useTheme();
  const s = useApp();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [tab, setTab] = useState<'overview' | 'history' | 'movement'>('overview');
  const [unit, setUnit] = useState(0);
  const product = s.products.find((p) => p.id === id);
  if (!product) return <Screen title="Not found">{null}</Screen>;
  const p = productById(s, id);
  const row = stockRows(s, s.role === 'employee' ? 'ALL' : s.scope).find((r) => r.product.id === id)!;
  const lots = s.lots.filter((l) => l.productId === id && l.qty > 0);
  const cost = canSeeCost(s);
  const mine = myClientIds(s);
  const purchases = priceHistory(s, id);
  const sales = salesHistory(s, id).filter((x) => !mine || mine.has(x.clientId));
  const moves = s.movements.filter((m) => m.productId === id).slice(0, 25);
  const serials = Array.from({ length: 4 }, (_, i) => `35${String(2_900_000 + id.length * 7919 + i * 104_729)}${String(100000 + i * 3571)}`);
  const months = Array.from({ length: 8 }, (_, i) => new Date(Date.UTC(TODAY.getUTCFullYear(), TODAY.getUTCMonth() - (7 - i), 1)));
  const series = (list: { at: string; price: number }[], fallback: number) => {
    let last = list[list.length - 1]?.price ?? fallback;
    return months.map((m) => {
      const inMonth = list.filter((x) => x.at.startsWith(m.toISOString().slice(0, 7)));
      if (inMonth.length) last = Math.round(inMonth.reduce((a, x) => a + x.price, 0) / inMonth.length);
      return last;
    });
  };
  const open = (a: Action) => openSheet(TITLES[a], (close) => <StockAction productId={id} action={a} close={close} />, p.model);
  const manage = s.role !== 'employee';

  return (
    <Screen eyebrow={`${p.brand} · ${p.category}`} title={p.model}>
      <Animated.View entering={ZoomIn.duration(400)} style={{ height: 230, borderRadius: 28, backgroundColor: t.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <View style={{ position: 'absolute', width: 260, height: 260, borderRadius: 130, borderWidth: 1, borderColor: 'rgba(211,174,114,0.25)' }} />
        <View style={{ position: 'absolute', width: 190, height: 190, borderRadius: 95, borderWidth: 1, borderColor: 'rgba(211,174,114,0.18)' }} />
        <ProductArt product={p} size={170} />
        <T v="caption" color={t.onInk2} style={{ position: 'absolute', bottom: 12 }}>{p.colour} · {p.storage}</T>
      </Animated.View>

      <Card swatch="sage"><Row gap={12}><Stat label="Available" value={String(row.available)} tone={row.low ? 'bad' : 'good'} /><Stat label="Reserved" value={String(row.reserved)} /><Stat label="In transit" value={String(row.transit)} /><Stat label="Stock age" value={`${row.age}d`} tone={row.slow ? 'warn' : undefined} /></Row></Card>

      {manage ? (
        <View style={{ gap: 8 }}>
          <Row gap={8}><Button flex small icon={PackagePlus} title="Arrival" onPress={() => open('arrive')} /><Button flex small kind="secondary" icon={Lock} title="Reserve" onPress={() => open('reserve')} /><Button flex small kind="secondary" icon={ArrowRightLeft} title="Transfer" onPress={() => open('transfer')} /></Row>
          <Row gap={8}><Button flex small kind="secondary" icon={PackageMinus} title="Write off" onPress={() => open('writeoff')} /><Button flex small kind="secondary" icon={SlidersHorizontal} title="Adjust" onPress={() => open('adjust')} /></Row>
        </View>
      ) : null}
      <Row gap={8}>
        <Button flex small kind="accent" title="Sell: new proforma" onPress={() => go(`/pi/new?product=${id}`)} />
        {manage ? <Button flex small kind="secondary" title="Buy: purchase check" onPress={() => go(`/purchases/check?product=${id}`)} /> : null}
      </Row>

      <Segmented value={tab} onChange={setTab} options={[{ key: 'overview', label: 'Overview' }, { key: 'history', label: 'History' }, { key: 'movement', label: 'Movement' }]} />

      {tab === 'overview' ? (
        <>
          <Card>
            <KV k="Brand" v={p.brand} /><KV k="Model" v={p.model} /><KV k="Specifications" v={p.spec} /><KV k="Colour" v={p.colour} /><KV k="Storage" v={p.storage} />
            <KV k="List price" v={`£${p.price}`} />{cost ? <KV k="Cost price" v={`£${p.cost}`} /> : <KV k="Cost price" v="Hidden by the owner" />}<KV k="Reorder level" v={String(p.reorder)} />
          </Card>
          <Section title="Warehouse distribution">
            <Card style={{ gap: 14 }}>
              {lots.length === 0 ? <T muted>No stock on hand.</T> : lots.map((l) => (
                <View key={l.id} style={{ gap: 5 }}>
                  <Row between><T v="strong">{l.warehouse}</T><T v="strong">{l.qty}</T></Row>
                  <Progress value={l.qty / Math.max(...lots.map((x) => x.qty))} />
                  <T v="caption" faint>TVD {l.company} · {l.qty - l.reserved} available · {l.reserved} reserved · {daysAgo(l.receivedAt)} days old</T>
                </View>
              ))}
            </Card>
          </Section>
          <Section title="IMEI / serial tracking">
            <Group>
              {serials.map((n, i) => <ListRow key={n} title={n} sub={`Serial SN-${p.id.slice(2).toUpperCase()}-${4100 + i * 17} · ${lots[i % Math.max(1, lots.length)]?.warehouse ?? 'Dispatched'}`} value={i === 3 ? 'Sold' : i === unit ? 'Selected' : 'In stock'} onPress={() => { haptic('select'); setUnit(i); openSheet('Unit record', () => <View><KV k="IMEI" v={n} /><KV k="Product" v={`${p.brand} ${p.model}`} /><KV k="Status" v={i === 3 ? 'Sold' : 'In stock'} /><KV k="Warehouse" v={lots[0]?.warehouse ?? '—'} /><KV k="Received on" v={lots[0] ? date(lots[0].receivedAt) : '—'} /><KV k="Purchase order" v={purchases[0]?.ref ?? '—'} /></View>); }} />)}
            </Group>
            <T v="caption" faint center>Sample of units on record</T>
          </Section>
        </>
      ) : null}

      {tab === 'history' ? (
        <>
          <Section title="Price history (GBP)">
            <Card><Trend labels={months.map((m) => monthName(m.getUTCMonth()))} format={(n) => `£${Math.round(n)}`} series={[{ name: 'Sale price', values: series(sales, p.price), color: t.accent }, ...(cost ? [{ name: 'Purchase price', values: series(purchases, p.cost), color: t.info }] : [])]} /></Card>
          </Section>
          {cost ? <Section title="Purchase history"><Group empty="No purchases yet">{purchases.slice(0, 8).map((x) => <ListRow key={x.docId} title={partyName(s, x.supplierId)} sub={`${x.ref} · ${date(x.at)} · ${x.qty} units`} value={`£${x.price}`} onPress={() => go(`/doc/${x.docId}`)} />)}</Group></Section> : null}
          <Section title="Sales history"><Group empty="No sales yet">{sales.slice(0, 8).map((x) => <ListRow key={x.docId} title={partyName(s, x.clientId)} sub={`${x.ref} · ${date(x.at)} · ${x.qty} units`} value={`£${x.price}`} onPress={() => go(`/doc/${x.docId}`)} />)}</Group></Section>
        </>
      ) : null}

      {tab === 'movement' ? (
        <Card>
          {moves.length === 0 ? <T muted>No movements yet.</T> : moves.map((m, i) => {
            const doc = s.docs.find((d) => d.ref === m.ref);
            const href = m.dealId ? `/deal/${m.dealId}` : doc ? `/doc/${doc.id}` : undefined;
            return (
              <Animated.View key={m.id} entering={FadeInDown.delay(Math.min(i, 8) * 40)} style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ alignItems: 'center' }}>
                  <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: m.qty > 0 ? t.good : m.type === 'writeoff' ? t.bad : t.accent, marginTop: 4 }} />
                  {i < moves.length - 1 ? <View style={{ flex: 1, width: 1.5, backgroundColor: t.line }} /> : null}
                </View>
                <View style={{ flex: 1, paddingBottom: 14 }}>
                  <Row between><T v="strong" style={{ textTransform: 'capitalize' }}>{m.type.replace('_', ' ')}</T><T v="strong" color={m.qty > 0 ? t.good : undefined}>{m.qty > 0 ? '+' : ''}{m.qty}</T></Row>
                  <T v="small" muted>{m.warehouse} · TVD {m.company}{m.reason ? ` · ${m.reason}` : ''}</T>
                  <T v="caption" faint>{ago(m.at)} · {userById(s, m.byId)?.name}</T>
                  {href ? <T v="caption" color={t.accent} accessibilityRole="link" onPress={() => go(href)}>{m.ref} →</T> : <T v="caption" faint>{m.ref}</T>}
                </View>
              </Animated.View>
            );
          })}
        </Card>
      ) : null}
    </Screen>
  );
}

export default withWeb(MobileProduct, WebProduct);
