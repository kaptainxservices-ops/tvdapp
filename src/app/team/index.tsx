import { Percent } from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';

import { go } from '@/components/common';
import { Avatar, Button, Card, Group, ListRow, Pill, Progress, Row, Section, Stat, T } from '@/components/core';
import { Bars } from '@/components/charts';
import { Restricted, Screen } from '@/components/screen';
import { compact } from '@/lib/format';
import { canSeeProfit, performance, traders } from '@/store/selectors';
import { useApp } from '@/store/store';
import WebTeam from '@/web/pages/team';
import { withWeb } from '@/web/route';

function MobileTeam() {
  const s = useApp();
  if (s.role === 'employee') return <Restricted what="Team performance" />;
  const profit = canSeeProfit(s);
  const rows = traders(s).map((u) => performance(s, u.id)).sort((a, b) => b.sales - a.sales);
  const total = (f: (r: (typeof rows)[number]) => number) => rows.reduce((a, r) => a + f(r), 0);
  const best = [...rows].sort((a, b) => b.profit - a.profit)[0];
  const risky = rows.filter((r) => r.dependency === 'Risky');
  return (
    <Screen title="Team" eyebrow="An honest view">
      <Card swatch="slate" style={{ gap: 14 }}>
        <Row gap={14}><Stat label="Total employees" value={String(s.users.filter((u) => u.role !== 'owner').length)} /><Stat label="Active" value={String(s.users.filter((u) => u.role !== 'owner' && u.active).length)} /><Stat label="Total deals" value={String(total((r) => r.deals.length))} /></Row>
        <Row gap={14}><Stat label="Sales generated" value={compact(total((r) => r.sales))} />{profit ? <Stat label="Profit generated" tone="good" value={compact(total((r) => r.profit))} /> : null}<Stat label="Average win rate" value={`${(total((r) => r.winRate) / rows.length).toFixed(0)}%`} /></Row>
      </Card>
      {s.role === 'owner' ? (
        <Card style={{ gap: 6 }}>
          <T v="overline" muted>Summary for the owner</T>
          <T>{best.user.name} generated the most profit. {risky.length ? `${risky.map((r) => r.user.name.split(' ')[0]).join(' and ')} depend${risky.length === 1 ? 's' : ''} heavily on one client.` : 'No one is dangerously dependent on a single client.'} {compact(total((r) => r.overdue))} of the team’s sales is overdue.</T>
        </Card>
      ) : null}
      <Button icon={Percent} title="Commission sheet" onPress={() => go('/team/commission')} />
      <Section title="People">
        {rows.map((r, i) => (
          <Card key={r.user.id} delay={i * 45} onPress={() => go(`/team/${r.user.id}`)} label={r.user.name} style={{ gap: 9 }}>
            <Row gap={12}>
              <Avatar name={r.user.name} size={46} />
              <View style={{ flex: 1 }}><T v="strong">{r.user.name}</T><T v="caption" faint>{r.user.title}</T></View>
              <View style={{ alignItems: 'flex-end' }}><T v="figure" style={{ fontSize: 22 }}>{compact(r.sales)}</T><T v="caption" faint>{profit ? `${compact(r.profit)} profit` : `${r.deals.length} deals`}</T></View>
            </Row>
            <Progress value={r.sales / (rows[0].sales || 1)} />
            <Row wrap><Pill label={r.dependency} tone={r.dependency === 'Risky' ? 'bad' : r.dependency === 'Watch' ? 'warn' : 'good'} /><Pill label={`${r.winRate.toFixed(0)}% win rate`} />{r.user.probation ? <Pill label="Probation" tone="warn" /> : null}</Row>
          </Card>
        ))}
      </Section>
      <Section title="Client dependency"><Card><Bars data={rows.map((r) => ({ label: `${r.user.name.split(' ')[0]} · ${r.topClient ?? '—'}`, value: r.topShare * 100, display: `${Math.round(r.topShare * 100)}%` }))} /><T v="caption" faint style={{ marginTop: 10 }}>Healthy up to 38% from one client, Watch up to 55%, Risky above.</T></Card></Section>
      <Section title="Operations"><Group>{s.users.filter((u) => u.role === 'admin').map((u) => <ListRow key={u.id} left={<Avatar name={u.name} />} title={u.name} sub={u.title} value={`${s.tasks.filter((x) => x.assigneeId === u.id && !x.done).length} tasks`} onPress={() => go('/tasks')} />)}</Group></Section>
    </Screen>
  );
}

export default withWeb(MobileTeam, WebTeam);
