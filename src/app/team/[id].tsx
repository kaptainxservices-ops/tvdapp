import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { DealRow, DocRow, go } from '@/components/common';
import { Avatar, Button, Card, Chips, Group, KV, ListRow, Pill, Row, Section, Stat, T } from '@/components/core';
import { Bars, Donut } from '@/components/charts';
import { Restricted, Screen } from '@/components/screen';
import { compact, money } from '@/lib/format';
import { canSeeCost, canSeeProfit, me, performance } from '@/store/selectors';
import { useApp } from '@/store/store';
import { useTheme } from '@/theme';

export default function Employee() {
  const t = useTheme();
  const s = useApp();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [kind, setKind] = useState<'ALL' | 'PI' | 'PO'>('ALL');
  const [all, setAll] = useState(false);
  const user = s.users.find((u) => u.id === id);
  const self = id === me(s).id;
  if (!user || (s.role === 'employee' && !self)) return <Restricted what="This profile" />;
  const r = performance(s, id);
  const filteredDocs = r.docsRaised.filter((d) => kind === 'ALL' || d.type === kind);
  const shownDocs = all ? filteredDocs : filteredDocs.slice(0, 8);
  const profit = canSeeProfit(s) || (self && canSeeCost(s));
  const tone = r.dependency === 'Risky' ? 'bad' : r.dependency === 'Watch' ? 'warn' : 'good';
  const color = tone === 'bad' ? t.bad : tone === 'warn' ? t.warn : t.good;
  const spread = (title: string, data: { label: string; value: number }[]) => (
    <Card style={{ gap: 10 }}><T v="overline" muted>{title}</T><Bars data={data.slice(0, 4).map((d) => ({ ...d, display: compact(d.value) }))} />{!data.length ? <T muted>No sales yet.</T> : null}</Card>
  );
  return (
    <Screen eyebrow={user.title} title={user.name}>
      <Row gap={14}>
        <Avatar name={user.name} size={76} ring />
        <View style={{ flex: 1, gap: 6 }}>
          <Row wrap><Pill label={user.role === 'admin' ? 'Admin' : 'Employee'} /><Pill label={user.active ? 'Active' : 'Inactive'} tone={user.active ? 'good' : 'bad'} />{user.probation ? <Pill label="Probation" tone="warn" /> : null}</Row>
          <T v="small" muted>{r.clients.length} assigned clients · commission {user.commissionPct}%</T>
        </View>
      </Row>
      <Card swatch="olive" style={{ gap: 14 }}>
        <Row gap={14}><Stat label="Deals" value={String(r.deals.length)} /><Stat label="Sales" value={compact(r.sales)} />{profit ? <Stat label="Profit" tone="good" value={compact(r.profit)} /> : null}</Row>
        <Row gap={14}>{profit ? <Stat label="Average margin" value={`${r.margin.toFixed(1)}%`} /> : null}<Stat label="Win rate" value={`${r.winRate.toFixed(0)}%`} /><Stat label="Overdue" tone={r.overdue ? 'bad' : 'good'} value={compact(r.overdue)} /></Row>
        <Row gap={14}><Stat label="New clients" value={String(r.newClients)} /><Stat label="Repeat clients" value={String(r.repeatClients)} /><Stat label="Speed to payment" value={`${r.daysToPay.toFixed(1)}d`} /></Row>
      </Card>

      <Section title="Client dependency">
        <Card>
          <Row gap={18}>
            <Donut size={104} parts={[{ value: r.topShare, color }, { value: 1 - r.topShare, color: t.surfaceAlt }]}><T v="figure">{Math.round(r.topShare * 100)}%</T></Donut>
            <View style={{ flex: 1, gap: 5 }}>
              <Pill label={r.dependency} tone={tone} />
              <T v="small" muted>{r.topClient ? `Share of sales from ${r.topClient}.` : 'No sales recorded yet.'}</T>
            </View>
          </Row>
        </Card>
      </Section>
      {spread('Spread across clients', r.byClient)}
      {spread('Spread across products', r.byProduct)}
      {spread('Spread across countries', r.byCountry)}

      <Section title="Commission"><Card><KV k="Basis" v={`${user.commissionPct}% of ${s.settings.commission.basis}`} /><KV k="Estimated, Apr–Nov" v={money(r.commission)} strong /><Button small kind="secondary" title={s.role === 'employee' ? 'View my sheet' : 'Open commission sheet'} onPress={() => go('/team/commission')} style={{ marginTop: 8 }} /></Card></Section>

      <Section title="Assigned clients"><Group empty="No clients mapped">{r.clients.map((c) => <ListRow key={c.id} title={c.name} sub={c.country} chevron onPress={() => go(`/client/${c.id}`)} />)}</Group></Section>
      <Section title="Recent deals"><Group empty="No deals">{r.deals.slice(0, 5).map((d) => <DealRow key={d.id} s={s} d={d} />)}</Group></Section>
      <Section title={`Every PO and PI raised · ${r.docsRaised.length}`}>
        <Chips value={kind} onChange={(k) => { setKind(k); setAll(false); }} options={(['ALL', 'PI', 'PO'] as const).map((k) => ({ key: k, label: k === 'ALL' ? 'All' : k === 'PI' ? 'Proforma (PI)' : 'Purchase (PO)', count: k === 'ALL' ? r.docsRaised.length : r.docsRaised.filter((d) => d.type === k).length }))} bleed={false} />
        <Group empty={kind === 'ALL' ? 'None raised' : `No ${kind === 'PI' ? 'proforma invoices' : 'purchase orders'} raised`}>{shownDocs.map((d) => <DocRow key={d.id} s={s} d={d} />)}</Group>
        {filteredDocs.length > 8 ? <Button small kind="ghost" title={all ? 'Show fewer' : `Show all ${filteredDocs.length}`} onPress={() => setAll(!all)} /> : null}
      </Section>
      {s.role === 'owner' ? <Button title="Send an instruction" onPress={() => go(`/ai?q=${encodeURIComponent(`Tell ${user.name.split(' ')[0]} to review overdue clients today`)}`)} /> : null}
    </Screen>
  );
}
