import { ArrowRight, Boxes, Plane, Plus, Warehouse } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { go } from '@/components/common';
import { Button, Card, Chips, Group, KV, ListRow, Row, Section, Segmented, Status, T } from '@/components/core';
import { LineEditor } from '@/components/form';
import { confirm, openSheet, toast } from '@/components/overlay';
import { Restricted, Screen } from '@/components/screen';
import { lineNet } from '@/data/seed';
import type { CompanyId, Currency, Line, Transfer } from '@/data/types';
import { compact, convert, date, FX, money } from '@/lib/format';
import { intercompanyBalance, productById, stockRows, stockTotals } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { useTheme } from '@/theme';
import { celebrate } from '@/components/delight';
import { GrainCard } from '@/components/premium';
import WebTransfers from '@/web/pages/transfers';
import { withWeb } from '@/web/route';

const units = (t: Transfer) => t.lines.reduce((a, l) => a + l.qty, 0);

function Flight({ active }: { active: boolean }) {
  const t = useTheme();
  const x = useSharedValue(0);
  const [w, setW] = useState(0);
  useEffect(() => { x.value = active ? withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.sin) }), -1, false) : 0.5; }, [active, x]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * Math.max(0, w - 20) }] }));
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flex: 1, height: 24, justifyContent: 'center' }}>
      <View style={{ borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: t.line }} />
      <Animated.View style={[{ position: 'absolute', left: 0 }, a]}><Plane size={20} color={active ? t.warn : t.text3} /></Animated.View>
    </View>
  );
}

function Route({ from, to, qty, moving }: { from: CompanyId; to: CompanyId; qty: number; moving: boolean }) {
  const t = useTheme();
  const node = (c: CompanyId) => (
    <View style={{ alignItems: 'center', gap: 4, width: 76 }}>
      <View style={{ width: 46, height: 46, borderRadius: 16, backgroundColor: t.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}><Warehouse size={20} color={t.text} /></View>
      <T v="caption">{c} Warehouse</T>
    </View>
  );
  return (
    <Row gap={8}>
      {node(from)}
      <View style={{ flex: 1, alignItems: 'center' }}>
        <T v="caption" color={moving ? t.warn : t.good}>{moving ? `In transit · ${qty}` : `Delivered · ${qty}`}</T>
        <Row gap={0} style={{ alignSelf: 'stretch' }}><Flight active={moving} /></Row>
      </View>
      {node(to)}
    </Row>
  );
}

/** A stock transfer between the two TVD companies. Prices start at cost: the group makes no profit selling to itself. */
export function NewTransfer({ close, initialFrom = 'UK' }: { close: () => void; initialFrom?: CompanyId }) {
  const s = useApp();
  const [from, setFrom] = useState<CompanyId>(initialFrom);
  const [currency, setCurrency] = useState<Currency>(initialFrom === 'UK' ? 'EUR' : 'GBP');
  const [lines, setLines] = useState<Line[]>([]);
  const [review, setReview] = useState(false);
  const to: CompanyId = from === 'UK' ? 'NL' : 'UK';
  const stock = stockRows(s, from);
  const short = lines.find((l) => l.qty > stock.find((r) => r.product.id === l.productId)!.available);
  const value = lineNet(lines.map((l) => ({ qty: l.qty, price: l.sell })));
  // A product just added starts at its cost price in the transfer currency; you can still change it.
  const setAtCost = (next: Line[]) => setLines(next.map((l) => (lines.some((o) => o.productId === l.productId) ? l : { ...l, sell: Math.round(convert(productById(s, l.productId).cost, 'GBP', currency)) })));
  const create = () => confirm({
    title: 'Create transfer?', message: `${s.companies[from].short} issues a proforma and invoice; ${s.companies[to].short} gets a purchase order and the supplier bill. The stock goes into transit until ${s.companies[to].short} books it in.`, confirm: 'Create transfer',
    details: [['Route', `${from} → ${to}`], ['Value', money(value, currency)]],
    onConfirm: () => { const ref = act.createTransfer({ from, to, currency, lines }); celebrate('plane'); setTimeout(() => toast(`${ref} created · 4 documents, 2 in each company`), 900); },
  });
  if (review) {
    return (
      <View style={{ gap: 12 }}>
        <Route from={from} to={to} qty={lines.reduce((a, l) => a + l.qty, 0)} moving />
        <Card>
          <KV k="From" v={s.companies[from].name} /><KV k="To" v={s.companies[to].name} />
          {lines.map((l) => <KV key={l.productId} k={productById(s, l.productId).model} v={`${l.qty} × ${money(l.sell, currency)}`} />)}
          <KV k="Total" v={money(value, currency)} strong />
        </Card>
        <Group>
          <ListRow title="Proforma invoice" sub={`Issued by ${s.companies[from].short}`} value={money(value, currency)} />
          <ListRow title="Purchase order" sub={`Raised by ${s.companies[to].short}`} value={money(value, currency)} />
          <ListRow title="Invoice" sub={`Issued by ${s.companies[from].short}`} value={money(value, currency)} />
          <ListRow title="Supplier bill" sub={`Booked by ${s.companies[to].short}`} value={money(value, currency)} />
        </Group>
        <Row gap={10}><Button flex kind="secondary" title="Back" onPress={() => setReview(false)} /><Button flex title="Create" onPress={() => { close(); create(); }} /></Row>
      </View>
    );
  }
  return (
    <View style={{ gap: 14 }}>
      <T v="caption" muted>Originating company</T>
      <Segmented value={from} onChange={(c) => { setFrom(c); setLines([]); setCurrency(c === 'UK' ? 'EUR' : 'GBP'); }} options={[{ key: 'UK', label: 'TVD UK → NL' }, { key: 'NL', label: 'TVD NL → UK' }]} />
      <KV k="Destination" v={s.companies[to].name} />
      <T v="caption" muted>Currency</T>
      <Chips bleed={false} value={currency} onChange={(c) => { setLines(lines.map((l) => ({ ...l, buy: Math.round((l.buy * FX[currency]) / FX[c]), sell: Math.round((l.sell * FX[currency]) / FX[c]) }))); setCurrency(c); }} options={['GBP', 'EUR', 'USD'] as const} />
      <LineEditor s={s} company={from} lines={lines} currency={currency} onChange={setAtCost} mode="all" />
      <T v="caption" faint>Prices start at cost, so neither company books a profit on the move. Change a price to add a margin.</T>
      {short ? <T v="small" color="#E0483E">Only {stock.find((r) => r.product.id === short.productId)!.available} units of {productById(s, short.productId).model} are free in TVD {from}.</T> : null}
      <Button title="Review transfer" disabled={!lines.length || !!short || lines.some((l) => !(l.qty > 0 && l.sell > 0))} onPress={() => setReview(true)} />
    </View>
  );
}

function MobileTransfers() {
  const t = useTheme();
  const s = useApp();
  if (s.role === 'employee') return <Restricted what="Intercompany transfers" />;
  const balance = intercompanyBalance(s);
  const uk = stockTotals(stockRows(s, 'UK')).qty;
  const nl = stockTotals(stockRows(s, 'NL')).qty;
  const transit = s.transfers.filter((x) => x.status === 'transit').reduce((a, x) => a + units(x), 0);
  return (
    <Screen title="UK ↔ NL" eyebrow="Intercompany">
      <GrainCard swatch="rose" radius={34} style={{ padding: 18, gap: 6 }}>
        <T v="overline" color="rgba(255,255,255,0.8)">Running balance</T>
        <T v="display" color={'#FFFFFF'}>{compact(Math.abs(balance))}</T>
        <T v="small" color={'rgba(255,255,255,0.72)'}>{balance === 0 ? 'Both companies are settled' : balance > 0 ? 'TVD NL owes TVD UK' : 'TVD UK owes TVD NL'} · GBP equivalent</T>
      </GrainCard>
      <Card style={{ gap: 10 }}>
        <Row between>{([['In UK', uk], ['In transit', transit], ['In NL', nl], ['Total owned', uk + nl + transit]] as const).map(([a, b]) => <View key={a}><T v="caption" faint>{a}</T><T v="figure" style={{ fontSize: 22 }}>{b}</T></View>)}</Row>
        <Row><Boxes size={14} color={t.good} /><T v="caption" muted style={{ flex: 1 }}>Goods in transit sit in neither warehouse, so nothing is counted twice.</T></Row>
      </Card>
      <Button icon={Plus} title="New transfer" onPress={() => openSheet('New transfer', (close) => <NewTransfer close={close} />)} />
      <Section title="Transfers">
        {s.transfers.map((x) => {
          const docs = s.docs.filter((d) => d.notes === `Intercompany transfer ${x.ref}`);
          return (
            <Card key={x.id} style={{ gap: 12 }}>
              <Row between><View><T v="heading">{x.ref}</T><T v="caption" faint>Sent {date(x.sentAt)}{x.receivedAt ? ` · received ${date(x.receivedAt)}` : ''}</T></View><Status s={x.status} /></Row>
              <Route from={x.from} to={x.to} qty={units(x)} moving={x.status === 'transit'} />
              <T v="small" muted>{x.lines.map((l) => `${l.qty} × ${productById(s, l.productId).model}`).join(', ')} · {money(x.value, x.currency)}</T>
              <Row gap={7}>{docs.map((d) => <Button key={d.id} flex small kind="secondary" icon={ArrowRight} title={({ PI: 'Proforma', PO: 'PO', INV: 'Invoice', SINV: 'Bill' } as Record<string, string>)[d.type] ?? d.type} onPress={() => go(`/doc/${d.id}`)} />)}</Row>
              {x.status === 'transit' ? <Button small title="Confirm arrival" onPress={() => confirm({ title: `Receive ${x.ref}?`, message: `${units(x)} units move from transit into the ${x.to} warehouse.`, confirm: 'Receive', onConfirm: () => { act.receiveTransfer(x.id); celebrate('stamp', 'Received'); setTimeout(() => toast('Stock received'), 700); } })} />
                : x.settled < x.value ? <Button small kind="ghost" title={`Settle ${money(x.value - x.settled, x.currency)}`} onPress={() => confirm({ title: 'Settle intercompany balance?', message: `TVD ${x.to} pays TVD ${x.from}. Both bank ledgers update.`, confirm: 'Settle', onConfirm: () => { act.settleTransfer(x.id); toast('Settled on both ledgers'); } })} />
                : <T v="caption" faint center>Settled</T>}
            </Card>
          );
        })}
      </Section>
    </Screen>
  );
}

export default withWeb(MobileTransfers, WebTransfers);
