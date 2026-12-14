import { Boxes, RefreshCw, TriangleAlert } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';

import { go, ProductArt, ScopeSwitch } from '@/components/common';
import { AnimatedNumber, Button, Card, Chips, Empty, Group, ListRow, Pill, Press, Progress, Row, SearchBar, Section, Segmented, Stat, T } from '@/components/core';
import { Bars, Donut } from '@/components/charts';
import { FilterButton, type FilterValues } from '@/components/filters';
import { toast } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { ago, compact, num } from '@/lib/format';
import { canSeeCost, inScope, productById, stockRows, stockTotals } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { useTheme } from '@/theme';
import WebStock from '@/web/pages/stock';
import { withWeb } from '@/web/route';

type Tab = 'catalogue' | 'alerts' | 'movements';
type Show = 'All' | 'Low stock' | 'Slow-moving' | 'In transit' | 'Reserved';

function MobileInventory() {
  const t = useTheme();
  const s = useApp();
  const [tab, setTab] = useState<Tab>('catalogue');
  const [show, setShow] = useState<Show>('All');
  const [q, setQ] = useState('');
  const [f, setF] = useState<FilterValues>({});
  const [by, setBy] = useState<'Brand' | 'Model' | 'Spec' | 'Colour' | 'Warehouse'>('Brand');
  const [synced, setSynced] = useState('09:00');
  const all = stockRows(s);
  const totals = stockTotals(all);
  const warehouses = s.settings.masters.Warehouses;
  const lots = s.lots.filter((l) => inScope(s.scope, l.company));
  const rows = all.filter((r) => (!q || `${r.product.brand} ${r.product.model} ${r.product.colour} ${r.product.storage}`.toLowerCase().includes(q.toLowerCase()))
    && (!f.brand || r.product.brand === f.brand) && (!f.category || r.product.category === f.category) && (!f.colour || r.product.colour === f.colour) && (!f.storage || r.product.storage === f.storage)
    && (!f.warehouse || lots.some((l) => l.productId === r.product.id && l.warehouse === f.warehouse && l.qty > 0))
    && (show === 'All' || (show === 'Low stock' && r.low) || (show === 'Slow-moving' && r.slow) || (show === 'In transit' && r.transit > 0) || (show === 'Reserved' && r.reserved > 0)));
  const opt = (key: string, label: string, values: string[]) => ({ key, label, options: [{ key: '', label: 'Any' }, ...[...new Set(values)].map((v) => ({ key: v, label: v }))] });

  const breakdown = new Map<string, number>();
  lots.forEach((l) => {
    const p = productById(s, l.productId);
    const k = by === 'Brand' ? p.brand : by === 'Model' ? p.model : by === 'Spec' ? `${p.storage} ${p.category}` : by === 'Colour' ? p.colour : l.warehouse;
    breakdown.set(k, (breakdown.get(k) ?? 0) + l.qty);
  });
  const old = lots.filter((l) => l.qty > 0 && (Date.parse('2026-11-29') - Date.parse(l.receivedAt)) / 86_400_000 > 90);

  return (
    <Screen back={false} tabbed title="Inventory" eyebrow="Live stock" gap={14}>
      <ScopeSwitch />
      <Card swatch="olive" style={{ gap: 14 }}>
        <Row gap={16}>
          <Donut size={116} width={11} parts={[{ value: totals.available, color: '#FFFFFF' }, { value: totals.reserved, color: 'rgba(255,255,255,0.6)' }, { value: totals.transit, color: '#FFD9A8' }]}>
            <AnimatedNumber v="figure" value={all.length} format={num} />
            <T v="caption" faint>products</T>
          </Donut>
          <View style={{ flex: 1, gap: 6 }}>
            {([['Available', totals.available, '#FFFFFF', 'All'], ['Reserved', totals.reserved, 'rgba(255,255,255,0.6)', 'Reserved'], ['In transit', totals.transit, '#FFD9A8', 'In transit']] as const).map(([a, v, c, k]) => (
              <Press key={a} accessibilityLabel={`${a} ${v}`} onPress={() => { setShow(k); setTab('catalogue'); }}>
                <Row between><Row><View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: c }} /><T v="small" muted>{a}</T></Row><AnimatedNumber v="strong" value={v} format={num} /></Row>
              </Press>
            ))}
          </View>
        </Row>
        <Row gap={12}>
          <Stat label="Stock value" value={canSeeCost(s) ? compact(totals.value) : 'Hidden'} />
          <Stat label="Low stock" tone="warn" value={String(totals.low)} />
          <Stat label="Slow-moving" tone="bad" value={String(totals.slow)} />
        </Row>
      </Card>

      <Segmented value={tab} onChange={setTab} options={[{ key: 'catalogue', label: 'Catalogue' }, { key: 'alerts', label: 'Alerts' }, { key: 'movements', label: 'Movements' }]} />

      {tab === 'catalogue' ? (
        <>
          <SearchBar value={q} onChange={setQ} placeholder="Search brand, model, colour" />
          <Chips value={show} onChange={setShow} options={['All', 'Low stock', 'Slow-moving', 'In transit', 'Reserved'] as const} />
          <Row between>
            <FilterButton value={f} onApply={setF} fields={[opt('brand', 'Brand', s.products.map((p) => p.brand)), opt('category', 'Category', s.products.map((p) => p.category)), opt('storage', 'Storage', s.products.map((p) => p.storage)), opt('colour', 'Colour', s.products.map((p) => p.colour)), opt('warehouse', 'Warehouse', warehouses)]} />
            <T v="caption" faint>{rows.length} shown</T>
          </Row>
          {rows.length === 0 ? <Empty icon={Boxes} title="No products match" /> : rows.map((r, i) => (
            <Animated.View key={r.product.id} entering={FadeInDown.delay(Math.min(i, 6) * 35)} layout={LinearTransition.springify().damping(22)}>
              <Card pad={13} onPress={() => go(`/product/${r.product.id}`)} label={`${r.product.model}, ${r.available} available`} style={{ gap: 9 }}>
                <Row gap={12}>
                  <ProductArt product={r.product} size={58} />
                  <View style={{ flex: 1 }}>
                    <T v="caption" faint>{r.product.brand}</T>
                    <T v="strong" numberOfLines={1}>{r.product.model}</T>
                    <T v="small" muted>{r.product.storage} · {r.product.colour}</T>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}><T v="figure">{r.available}</T><T v="caption" faint>available</T></View>
                </Row>
                <Progress height={4} value={r.available / Math.max(r.product.reorder * 2, r.available)} tone={r.low ? 'bad' : r.slow ? 'warn' : 'good'} />
                <Row wrap gap={6}>
                  {r.low ? <Pill label="Low stock" tone="bad" /> : null}
                  {r.slow ? <Pill label="Slow-moving" tone="warn" /> : null}
                  {r.reserved ? <Pill label={`${r.reserved} reserved`} tone="info" /> : null}
                  {r.transit ? <Pill label={`${r.transit} in transit`} tone="accent" /> : null}
                  <T v="caption" faint>{r.age} days avg age</T>
                </Row>
              </Card>
            </Animated.View>
          ))}
          <Card style={{ gap: 12 }}>
            <T v="overline" muted>Stock by attribute</T>
            <Chips bleed={false} value={by} onChange={setBy} options={['Brand', 'Model', 'Spec', 'Colour', 'Warehouse'] as const} />
            <Bars data={[...breakdown].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([label, value]) => ({ label, value, display: `${value}` }))} />
          </Card>
          <Card style={{ gap: 8 }}>
            <T v="strong">tvdservices.katainx.com</T>
            <T v="small" muted>Website inventory sync (simulated) · last synced {synced}</T>
            <Button small kind="secondary" icon={RefreshCw} title="Sync now" onPress={() => { setSynced('just now'); act.logEvent('Synced inventory', 'tvdservices.katainx.com'); toast('Website stock updated (simulated)'); }} />
          </Card>
        </>
      ) : null}

      {tab === 'alerts' ? (
        <Animated.View entering={FadeIn} style={{ gap: 16 }}>
          <Section title="Low stock"><Group empty="Everything is above reorder level">{all.filter((r) => r.low).map((r) => <ListRow key={r.product.id} left={<ProductArt product={r.product} size={38} />} title={r.product.model} sub={`Reorder level ${r.product.reorder} · ${r.transit} inbound`} value={`${r.available}`} tone="bad" onPress={() => go(`/purchases/check?product=${r.product.id}`)} />)}</Group></Section>
          <Section title="Slow-moving"><Group empty="Nothing is moving slowly">{all.filter((r) => r.slow).map((r) => <ListRow key={r.product.id} left={<ProductArt product={r.product} size={38} />} title={r.product.model} sub={`${r.sold60} sold in 60 days`} value={`${r.age}d`} tone="warn" onPress={() => go(`/product/${r.product.id}`)} />)}</Group></Section>
          <Section title="Old inventory · over 90 days"><Group empty="No old lots">{old.map((l) => <ListRow key={l.id} title={productById(s, l.productId).model} sub={`${l.warehouse} · received ${ago(l.receivedAt)}`} value={`${l.qty} units`} onPress={() => go(`/product/${l.productId}`)} />)}</Group></Section>
          <Section title="Stock discrepancies">
            <Card style={{ gap: 8 }}>
              <Row><TriangleAlert size={16} color={t.warn} /><T v="strong">Galaxy A56 · London Heathrow</T></Row>
              <T v="small" muted>Cycle count found 2 fewer units than the system on 27 Nov.</T>
              <Button small kind="secondary" title="Review and adjust" onPress={() => go('/product/p_a56')} />
            </Card>
          </Section>
        </Animated.View>
      ) : null}

      {tab === 'movements' ? (
        <Group empty="No movements">
          {s.movements.filter((m) => inScope(s.scope, m.company)).slice(0, 30).map((m) => <ListRow key={m.id} title={productById(s, m.productId).model} sub={`${m.type.replace('_', ' ')} · ${m.warehouse} · ${m.ref} · ${ago(m.at)}`} value={`${m.qty > 0 ? '+' : ''}${m.qty}`} tone={m.qty > 0 ? 'good' : 'neutral'} onPress={() => go(`/product/${m.productId}`)} />)}
        </Group>
      ) : null}
    </Screen>
  );
}

export default withWeb(MobileInventory, WebStock);
