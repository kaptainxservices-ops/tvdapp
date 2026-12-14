import { useLocalSearchParams } from 'expo-router';
import { AlertTriangle, Sparkles } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { recommendation } from '@/ai/engine';
import { go } from '@/components/common';
import { Button, Card, Field, Group, ListRow, Row, Section, Stat, T } from '@/components/core';
import { Bars, Columns } from '@/components/charts';
import { priceInput, Select } from '@/components/form';
import { Orb } from '@/components/orb';
import { openSheet } from '@/components/overlay';
import { Restricted, Screen } from '@/components/screen';
import { OFFERS } from '@/data/seed';
import { date, monthName, TODAY } from '@/lib/format';
import { canSeeCost, partyName, priceHistory, productById, soldUnits, stockRows } from '@/store/selectors';
import { useApp } from '@/store/store';
import { useTheme } from '@/theme';
import { GrainCard } from '@/components/premium';

export default function PurchaseCheck() {
  const t = useTheme();
  const s = useApp();
  const params = useLocalSearchParams<{ product?: string }>();
  const [productId, setProduct] = useState(params.product ?? 'p_a56');
  const [custom, setCustom] = useState('');
  const product = productById(s, productId);
  const hidden = !canSeeCost(s);
  const offers = OFFERS.filter((o) => o.productId === productId).sort((a, b) => a.price - b.price);
  const rec = recommendation(s, productId, priceInput(custom) || undefined);
  const history = priceHistory(s, productId);
  const rows = stockRows(s, 'ALL').find((r) => r.product.id === productId)!;
  const demand = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(TODAY.getUTCFullYear(), TODAY.getUTCMonth() - (5 - i), 1));
    const key = d.toISOString().slice(0, 7);
    return { label: monthName(d.getUTCMonth()), values: [s.movements.filter((m) => m.productId === productId && m.type === 'sale' && m.at.startsWith(key)).reduce((a, m) => a - m.qty, 0)] };
  });
  const cheapest = offers[0];

  const analyse = () => openSheet('Further analysis', (close) => (
    <View style={{ gap: 10 }}>
      <Row><Orb size={44} /><T v="small" muted style={{ flex: 1 }}>Simulated analysis from your own deal history.</T></Row>
      <T>• Offer £{rec.offer} against a lowest-ever price of £{rec.cheapest}.</T>
      <T>• At your list price of £{product.price} the gross margin would be {rec.margin.toFixed(1)}%.</T>
      <T>• Demand is about {rec.monthlyDemand} units a month; {rows.available} are free and {rows.transit} are inbound.</T>
      <T>• {rec.qty ? `Buying ${rec.qty} units covers roughly two months.` : 'You already hold two months of cover. Buy only if the price is exceptional.'}</T>
      {cheapest && s.parties.find((p) => p.id === cheapest.supplierId)!.reliability < 80 ? <T color={t.warn}>• The cheapest supplier has a weak delivery record.</T> : null}
      {s.role === 'owner' ? <Button icon={Sparkles} title="Continue with the assistant" onPress={() => { close(); go(`/ai?q=${encodeURIComponent(`Compare the last three purchases of the ${product.model}`)}`); }} /> : null}
    </View>
  ));

  if (hidden) return <Restricted what="Cost price history" />;
  return (
    <Screen title="Purchase check" eyebrow="Before you buy"
      footer={<Button title={`Create PO at £${rec.offer}`} onPress={() => go(`/po/new?product=${productId}&price=${rec.offer}&qty=${rec.qty || 50}${cheapest ? `&supplier=${cheapest.supplierId}` : ''}`)} />}>
      <Select label="Product" value={`${product.brand} ${product.model}`} selected={productId} onPick={(k) => { setProduct(k); setCustom(''); }} items={s.products.map((p) => ({ key: p.id, title: p.model, sub: `${p.brand} · ${p.storage}` }))} />
      <Field label="Price you are being offered (optional)" prefix="£" keyboardType="decimal-pad" value={custom} onChangeText={setCustom} placeholder={String(cheapest?.price ?? product.cost)} />

      <Animated.View key={`${productId}${rec.offer}`} entering={FadeInDown.duration(350)}><GrainCard swatch="sage" radius={34} style={{ padding: 18, gap: 12 }}>
        <Row gap={10}><Orb size={40} /><T v="overline" color="rgba(255,255,255,0.8)">AI purchase recommendation</T></Row>
        <T color={'#FFFFFF'} style={{ fontSize: 16, lineHeight: 24 }}>{rec.text}</T>
        <Row gap={10}>
          {[['Previous', `£${rec.prev}`], ['Offer', `£${rec.offer}`], ['Suggested qty', rec.qty ? String(rec.qty) : 'Hold']].map(([a, b], i) => (
            <View key={a} style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 14, padding: 10 }}>
              <T v="caption" color={'rgba(255,255,255,0.72)'}>{a}</T><T v="figure" color={i === 1 ? (rec.good ? '#FFFFFF' : '#FFFFFF') : '#FFFFFF'}>{b}</T>
            </View>
          ))}
        </Row>
        <Button small kind="accent" title="Ask AI for further analysis" onPress={analyse} />
      </GrainCard></Animated.View>

      {rec.offer > rec.cheapest ? (
        <Card style={{ borderColor: t.warn, gap: 6 }}>
          <Row><AlertTriangle size={17} color={t.warn} /><T v="strong">You have bought this cheaper before</T></Row>
          <T v="small" muted>Lowest recorded purchase: £{rec.cheapest}. This offer is £{rec.offer - rec.cheapest} higher.</T>
          <Button small kind="secondary" title="Is this a good deal?" onPress={analyse} />
        </Card>
      ) : null}

      <Section title="Supplier prices now">
        <Card><Bars data={offers.map((o) => ({ label: `${partyName(s, o.supplierId)} · ${o.qty} available`, value: o.price, display: `£${o.price}` }))} />{!offers.length ? <T muted>No current offers for this product.</T> : null}</Card>
      </Section>

      <Section title="Current inventory">
        <Card swatch="slate"><Row gap={14}><Stat label="Available" value={String(rows.available)} /><Stat label="Reserved" value={String(rows.reserved)} /><Stat label="Inbound" value={String(rows.transit)} /></Row></Card>
      </Section>

      <Section title="Historical demand">
        <Card swatch="slate" style={{ gap: 10 }}>
          <Columns data={demand} colors={[t.accent]} />
          <Row gap={14}><Stat label="Sold, 30 days" value={String(soldUnits(s, productId, 30))} /><Stat label="Velocity" value={`${(soldUnits(s, productId, 60) / 60).toFixed(1)}/day`} /><Stat label="Days of cover" value={soldUnits(s, productId, 60) ? String(Math.round(rows.available / (soldUnits(s, productId, 60) / 60))) : '—'} /></Row>
        </Card>
      </Section>

      <Section title="Previous purchase prices">
        <Group empty="Never purchased before">{history.slice(0, 6).map((h) => <ListRow key={h.docId + h.ref} title={partyName(s, h.supplierId)} sub={`${h.ref} · ${date(h.at)} · ${h.qty} units`} value={`£${h.price}`} onPress={() => go(`/doc/${h.docId}`)} />)}</Group>
      </Section>
    </Screen>
  );
}
