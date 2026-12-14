import { AlertTriangle, Lightbulb, Newspaper, PackageSearch, Scale, ShieldAlert, ShoppingCart, TrendingUp, Users, type LucideIcon } from 'lucide-react-native';
import React from 'react';

import { demandForecast, purchaseOpportunities, recommendation } from '@/ai/engine';
import { go } from '@/components/common';
import { Button, Card, Group, IconBadge, ListRow, Row, T } from '@/components/core';
import { Restricted, Screen } from '@/components/screen';
import { compact } from '@/lib/format';
import { creditRows, mismatches, partyName, performance, stockRows, suppliers, traders } from '@/store/selectors';
import { useApp } from '@/store/store';
import type { Tone } from '@/theme';

function Insight({ icon, tone, title, children, cta, onPress, delay }: { icon: LucideIcon; tone: Tone; title: string; children: React.ReactNode; cta: string; onPress: () => void; delay: number }) {
  return (
    <Card delay={delay} style={{ gap: 6 }} pad={14}>
      <Row gap={10}><IconBadge icon={icon} tone={tone} size={34} /><T v="heading">{title}</T></Row>
      {children}
      <Button small kind="secondary" title={cta} onPress={onPress} />
    </Card>
  );
}

export default function Insights() {
  const s = useApp();
  if (s.role !== 'owner') return <Restricted what="AI insights" />;
  const rec = recommendation(s, 'p_a56');
  const forecast = demandForecast(s).slice(0, 4);
  const risk = creditRows(s, 'ALL').filter((r) => r.status !== 'Healthy').slice(0, 3);
  const sups = [...suppliers(s)].sort((a, b) => b.reliability - a.reliability);
  const slow = stockRows(s, 'ALL').filter((r) => r.slow);
  const dependent = traders(s).map((u) => performance(s, u.id)).filter((p) => p.dependency !== 'Healthy').sort((a, b) => b.topShare - a.topShare)[0];
  return (
    <Screen title="Intelligence" eyebrow="Computed from your deal history">
      <Insight delay={0} icon={ShoppingCart} tone="good" title="Purchase recommendation" cta="Open purchase check" onPress={() => go('/purchases/check?product=p_a56')}>
        <T muted>{rec.text} Suggested quantity: {rec.qty || 'hold'}{rec.qty ? ' units' : ''}.</T>
      </Insight>
      <Insight delay={60} icon={TrendingUp} tone="info" title="Demand prediction" cta="Ask for the forecast" onPress={() => go('/ai?q=Predict+demand')}>
        {forecast.map((f) => <ListRow key={f.product.id} title={f.product.model} sub={`${f.trend >= 0 ? 'Rising' : 'Softening'} over 60 days`} value={`${f.next30} / 30d`} tone={f.trend >= 0 ? 'good' : 'warn'} onPress={() => go(`/product/${f.product.id}`)} />)}
      </Insight>
      <Insight delay={120} icon={ShieldAlert} tone="bad" title="Client risk" cta="Credit control" onPress={() => go('/clients')}>
        {risk.map((r) => <ListRow key={r.client.id} title={r.client.name} sub={`${r.days} days overdue`} value={compact(r.owed)} tone={r.status === 'Risk' ? 'bad' : 'warn'} onPress={() => go(`/client/${r.client.id}`)} />)}
      </Insight>
      <Insight delay={180} icon={Scale} tone="accent" title="Supplier reliability" cta="All suppliers" onPress={() => go('/clients?kind=supplier')}>
        {sups.map((p) => <ListRow key={p.id} title={p.name} sub={`${p.onTimePct}% on time`} value={`${p.reliability}/100`} tone={p.reliability >= 88 ? 'good' : p.reliability >= 80 ? 'warn' : 'bad'} onPress={() => go(`/client/${p.id}`)} />)}
      </Insight>
      <Insight delay={220} icon={PackageSearch} tone="warn" title="Slow-moving inventory" cta="Offer to buyer groups" onPress={() => go('/alerts/broadcast')}>
        <T muted>{slow.length ? `${slow.map((r) => `${r.product.model} (${r.age} days)`).join(', ')}. ${compact(slow.reduce((a, r) => a + r.value, 0))} of capital is tied up.` : 'No stock is older than 90 days.'}</T>
      </Insight>
      <Insight delay={260} icon={AlertTriangle} tone="warn" title="Price discrepancies" cta="Open compliance" onPress={() => go('/compliance')}>
        {mismatches(s).map((m) => <ListRow key={m.ref} title={m.ref} sub={m.text} chevron onPress={() => go(`/deal/${m.dealId}`)} />)}
      </Insight>
      <Insight delay={300} icon={Lightbulb} tone="good" title="Business opportunities" cta="Draft the purchase order" onPress={() => go('/ai?q=Draft+a+purchase+order+for+the+latest+supplier+deal')}>
        {purchaseOpportunities(s).map((o) => <ListRow key={o.product.id} title={o.product.model} sub={partyName(s, o.offer.supplierId)} value={`save £${o.saving}`} tone="good" onPress={() => go(`/purchases/check?product=${o.product.id}`)} />)}
      </Insight>
      {dependent ? (
        <Insight delay={340} icon={Users} tone="info" title="Concentration watch" cta="View performance" onPress={() => go(`/team/${dependent.user.id}`)}>
          <T muted>{dependent.user.name} relies on {dependent.topClient} for {Math.round(dependent.topShare * 100)}% of sales.</T>
        </Insight>
      ) : null}
      <Group><ListRow left={<IconBadge icon={Newspaper} size={34} />} title="Market news" sub="What is moving in each country you trade with" chevron onPress={() => go('/ai/news')} /></Group>
    </Screen>
  );
}
