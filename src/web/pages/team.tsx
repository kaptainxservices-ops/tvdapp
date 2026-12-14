/** Website team: how each salesperson is doing, who relies too much on one client, and the commission sheet. */
import { Percent } from 'lucide-react-native';
import React, { useMemo } from 'react';

import { compact } from '@/lib/format';
import { canSeeProfit, performance, traders } from '@/store/selectors';
import { useApp } from '@/store/store';
import { useAssistContext } from '../assist';
import { Bars } from '../charts';
import { Avatar, Btn, Card, Empty, go, Grid, Hero, Page, Pill, Progress, Section } from '../ui';

export default function Team() {
  const s = useApp();
  useAssistContext({ page: 'team' });
  const profitOk = canSeeProfit(s);
  const rows = useMemo(() => traders(s).map((u) => performance(s, u.id)).sort((a, b) => b.sales - a.sales), [s]);
  if (s.role === 'employee') return <Page title="Team"><Card><Empty title="Team results are for owners and admins" /></Card></Page>;
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((a, r) => a + f(r), 0);
  const best = [...rows].sort((a, b) => b.profit - a.profit)[0];
  const risky = rows.filter((r) => r.dependency === 'Risky');
  const top = rows[0]?.sales || 1;
  return (
    <Page title="Team" sub={`${rows.length} salespeople · ${compact(sum((r) => r.sales))} sold in 8 months`}
      actions={s.role === 'owner' ? <Btn kind="secondary" icon={Percent} onClick={() => go('/team/commission')}>Commission sheet</Btn> : undefined}>
      <Hero swatch="sage" style={{ padding: 24 }}>
        <div style={{ display: 'flex', gap: 28, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 280, fontFamily: 'Inter_300Light', fontSize: 23, lineHeight: '31px', letterSpacing: -0.6 }}>
            {best ? `${best.user.name} ${profitOk ? 'made the most profit' : 'sold the most'}. ` : ''}
            {risky.length ? `${risky.map((r) => r.user.name.split(' ')[0]).join(' and ')} ${risky.length === 1 ? 'relies' : 'rely'} too much on one client.` : 'Nobody relies too much on a single client.'}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <div className="w-hero-tile" style={{ minWidth: 120 }}><div className="w-cap">Sales</div><div style={{ fontFamily: 'Inter_300Light', fontSize: 25 }}>{compact(sum((r) => r.sales))}</div></div>
            {profitOk ? <div className="w-hero-tile" style={{ minWidth: 120 }}><div className="w-cap">Profit</div><div style={{ fontFamily: 'Inter_300Light', fontSize: 25 }}>{compact(sum((r) => r.profit))}</div></div> : null}
            <div className="w-hero-tile" style={{ minWidth: 120 }}><div className="w-cap">Win rate</div><div style={{ fontFamily: 'Inter_300Light', fontSize: 25 }}>{rows.length ? Math.round(sum((r) => r.winRate) / rows.length) : 0}%</div></div>
          </div>
        </div>
      </Hero>
      <Grid cols="repeat(auto-fill, minmax(300px, 1fr))">
        {rows.map((r) => (
          <Card key={r.user.id} lift onClick={() => go(`/team/${r.user.id}`)} pad={20}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Avatar name={r.user.name} size={46} />
              <div style={{ flex: 1, minWidth: 0 }}><div className="w-strong w-ell">{r.user.name}</div><div className="w-cap w-ell">{r.user.title}</div></div>
              <div style={{ textAlign: 'right' }}><div className="w-figure" style={{ fontSize: 24, lineHeight: '28px' }}>{compact(r.sales)}</div><div className="w-cap">{profitOk ? `${compact(r.profit)} profit` : `${r.deals.length} deals`}</div></div>
            </div>
            <div style={{ margin: '14px 0 12px' }}><Progress value={r.sales / top} /></div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <Pill tone={r.dependency === 'Risky' ? 'bad' : r.dependency === 'Watch' ? 'warn' : 'good'}>{r.dependency === 'Healthy' ? 'Spread across clients' : r.dependency === 'Watch' ? 'Watch client spread' : 'Relies on one client'}</Pill>
              <Pill>{r.winRate.toFixed(0)}% win rate</Pill>
              {r.overdue ? <Pill tone="bad">{compact(r.overdue)} late</Pill> : null}
              {r.user.probation ? <Pill tone="info">Probation</Pill> : null}
            </div>
          </Card>
        ))}
      </Grid>
      <Section title="How much each person relies on their biggest client" sub="Above 55% is risky: losing that client would hurt">
        <Card pad={22}><Bars rows={rows.map((r) => ({ label: r.user.name, sub: r.topClient ?? '—', value: r.topShare * 100, display: `${Math.round(r.topShare * 100)}%`, color: r.dependency === 'Risky' ? 'var(--bad)' : r.dependency === 'Watch' ? 'var(--warn)' : 'var(--good)' }))} /></Card>
      </Section>
    </Page>
  );
}
