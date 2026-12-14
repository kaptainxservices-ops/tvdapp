/** Website home: the day at a glance. One briefing, the money, four numbers, the trend, what needs you, and deals in motion. */
import { AlertTriangle, ArrowUpRight, FileText, Handshake, ListChecks, Sparkles } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { Orb } from '@/components/orb';
import { purchaseOpportunities } from '@/ai/engine';
import { STAGE_LABEL, STAGES } from '@/data/seed';
import type { Deal } from '@/data/types';
import { compact, daysAgo, money, plural, toGBP } from '@/lib/format';
import {
  canApprove, canSeeBanks, canSeeCost, canSeeProfit, dealProfit, dealTitle, dealValue, me, monthly, overdueDays, overdueDocs, partyName, payableDocs, receivableDocs, stockRows,
  stockTotals, sumOutstanding, totalCash, visibleDeals,
} from '@/store/selectors';
import { nextStage, useApp } from '@/store/store';
import { useAssistContext } from '../assist';
import { dealWhat } from './deals';
import { Legend, Spark, Trend } from '../charts';
import { openAssistant } from '../shell';
import { Avatar, Badge, Btn, Card, CountUp, go, Grid, Hero, List, Page, Pill, Row, Section, Stat, Steps } from '../ui';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

export function DealLine({ d, onClick }: { d: Deal; onClick?: () => void }) {
  const s = useApp();
  const stages = STAGES[d.type];
  const done = stages.filter((k) => d.done[k]).length;
  const next = nextStage(d);
  return (
    <Row onClick={onClick ?? (() => go(`/deal/${d.id}`))}
      left={<Avatar name={partyName(s, d.clientId ?? d.supplierId)} size={38} />}
      title={partyName(s, d.clientId ?? d.supplierId)}
      sub={
        <span style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="w-ell">{dealWhat(s, d)} · {next ? `Next: ${STAGE_LABEL[next].title}` : 'Ready to close'}</span>
          <Steps done={done} total={stages.length} />
        </span>
      }
      value={money(dealValue(d), d.currency)} valueSub={`${done} of ${stages.length}`} />
  );
}

export default function Home() {
  const s = useApp();
  useAssistContext({ page: 'home' });
  const user = me(s);
  const profitOk = canSeeProfit(s);
  const banksOk = canSeeBanks(s);
  const now = new Date();
  const months = useMemo(() => monthly(s, { scope: s.scope }, 7), [s]);
  const cur = months[months.length - 1], prev = months[months.length - 2];
  const late = overdueDocs(s);
  const owedToUs = sumOutstanding(receivableDocs(s));
  const weOwe = banksOk ? sumOutstanding(payableDocs(s)) : 0;
  const deals = visibleDeals(s);
  const pending = canApprove(s) ? deals.filter((d) => d.status === 'pending') : [];
  const active = deals.filter((d) => d.status === 'active').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const opps = purchaseOpportunities(s);
  const saving = opps.reduce((a, o) => a + o.saving * Math.min(100, o.offer.qty), 0);
  const stock = stockTotals(stockRows(s));
  const docsWaiting = canApprove(s) ? s.docs.filter((d) => d.status === 'pending' && (s.scope === 'ALL' || d.company === s.scope)) : [];
  const tasks = s.tasks.filter((t) => !t.done && t.assigneeId === user.id).sort((a, b) => a.due.localeCompare(b.due));
  const activeValue = active.reduce((a, d) => a + toGBP(dealValue(d), d.currency), 0);
  const change = prev?.sales ? ((cur.sales - prev.sales) / prev.sales) * 100 : 0;

  const line = [
    pending.length ? `${plural(pending.length, 'deal')} ${pending.length === 1 ? 'waits' : 'wait'} for your approval` : null,
    late.length ? `${compact(sumOutstanding(late))} is overdue from ${plural(new Set(late.map((d) => d.partyId)).size, 'client')}` : null,
    opps.length ? `${opps[0].product.model} is selling below your usual price` : null,
  ].filter(Boolean) as string[];
  const sentence = line.length ? `${line.slice(0, -1).join(', ')}${line.length > 1 ? ' and ' : ''}${line[line.length - 1]}.` : 'Nothing urgent today. A good day to call clients who have gone quiet.';

  const needs: { key: string; icon: typeof Handshake; tone: 'warn' | 'bad' | 'info' | 'neutral'; title: string; sub: string; value?: string; href: string }[] = [
    ...pending.slice(0, 3).map((d) => ({ key: d.id, icon: Handshake, tone: 'warn' as const, title: `Approve ${d.ref}`, sub: `${partyName(s, d.clientId ?? d.supplierId)} · ${dealWhat(s, d)}`, value: money(dealValue(d), d.currency), href: `/deal/${d.id}` })),
    ...late.slice(0, 3).map((d) => ({ key: d.id, icon: AlertTriangle, tone: 'bad' as const, title: partyName(s, d.partyId), sub: `${d.ref} · ${overdueDays(d)} days late`, value: money(d.total - d.paid, d.currency), href: `/client/${d.partyId}` })),
    ...docsWaiting.slice(0, 2).map((d) => ({ key: d.id, icon: FileText, tone: 'info' as const, title: `Check ${d.ref}`, sub: `${partyName(s, d.partyId)} · waiting for approval`, value: money(d.total, d.currency), href: `/doc/${d.id}` })),
    ...tasks.slice(0, 2).map((t) => ({ key: t.id, icon: ListChecks, tone: 'neutral' as const, title: t.title, sub: `Due ${daysAgo(t.due) > 0 ? `${daysAgo(t.due)} days ago` : daysAgo(t.due) === 0 ? 'today' : `in ${-daysAgo(t.due)} days`}`, href: '/tasks' })),
  ].slice(0, 5);

  return (
    <Page title={`${greet()}, ${user.name.split(' ')[0]}`} sub={`${DAYS[now.getDay()]} ${now.getDate()} ${MONTHS[now.getMonth()]}`}>
      {/* the day, and the money */}
      <Grid cols={banksOk ? 'minmax(0,1.5fr) minmax(0,1fr)' : '1fr'} style={{ alignItems: 'stretch' }}>
        <Hero swatch="slate" style={{ padding: 26, minHeight: 236, display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 34, height: 34 }} pointerEvents="none"><Orb size={34} /></View>
            <span className="w-cap" style={{ fontFamily: 'Inter_500Medium', letterSpacing: 0.4 }}>YOUR ASSISTANT</span>
          </div>
          <div style={{ fontFamily: 'Inter_300Light', fontSize: 25, lineHeight: '33px', letterSpacing: -0.7, marginTop: 14, maxWidth: 620 }}>{sentence}</div>
          <div style={{ flex: 1 }} />
          <div style={{ display: 'flex', gap: 10, marginTop: 20, flexWrap: 'wrap' }}>
            {[
              pending.length ? { k: 'Waiting for you', v: String(pending.length), href: '/deals?tab=pending' } : null,
              { k: 'Overdue', v: compact(sumOutstanding(late)), href: '/collections' },
              opps.length ? { k: 'Savings found', v: compact(saving), href: '/inventory' } : null,
            ].filter(Boolean).map((x) => (
              <button key={x!.k} type="button" className="w-hero-tile" onClick={() => go(x!.href)} style={{ color: '#fff', textAlign: 'left', minWidth: 132, transition: 'background-color .2s' }}>
                <div className="w-cap">{x!.k}</div>
                <div style={{ fontFamily: 'Inter_300Light', fontSize: 24, lineHeight: '30px', letterSpacing: -0.7 }}>{x!.v}</div>
              </button>
            ))}
            <div style={{ flex: 1 }} />
            <Btn kind="light" icon={Sparkles} onClick={() => openAssistant()} style={{ alignSelf: 'flex-end' }}>What should I do first?</Btn>
          </div>
        </Hero>
        {banksOk ? (
          <Hero swatch="olive" onClick={() => go('/finance')} style={{ padding: 26, minHeight: 236, display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="w-cap" style={{ fontFamily: 'Inter_500Medium', letterSpacing: 0.4 }}>MONEY IN THE BANK</span>
              <ArrowUpRight size={18} color="#fff" />
            </div>
            <div className="w-display" style={{ marginTop: 10 }}><CountUp value={totalCash(s)} format={(n) => money(n)} /></div>
            <div style={{ flex: 1 }} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 18 }}>
              <div className="w-hero-tile"><div className="w-cap">Clients owe you</div><div style={{ fontSize: 19, fontFamily: 'Inter_400Regular', letterSpacing: -0.4 }}>{compact(owedToUs)}</div></div>
              <div className="w-hero-tile"><div className="w-cap">You owe suppliers</div><div style={{ fontSize: 19, fontFamily: 'Inter_400Regular', letterSpacing: -0.4 }}>{compact(weOwe)}</div></div>
            </div>
          </Hero>
        ) : null}
      </Grid>

      {/* four numbers */}
      <Grid cols="repeat(auto-fit, minmax(210px, 1fr))" style={{ alignItems: 'stretch' }}>
        <Card lift onClick={() => go('/reports?r=Sales%20by%20client')}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <Stat label="Sales this month" value={<CountUp value={cur?.sales ?? 0} format={compact} />} />
            <span className="w-wide-only"><Spark values={months.map((m) => m.sales)} /></span>
          </div>
          <div style={{ marginTop: 8 }}><Pill tone={change >= 0 ? 'good' : 'bad'}>{change >= 0 ? '↑' : '↓'} {Math.abs(change).toFixed(0)}% on last month</Pill></div>
        </Card>
        {profitOk ? (
          <Card lift onClick={() => go('/reports?r=Monthly%20profit')}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <Stat label="Profit this month" value={<CountUp value={cur?.profit ?? 0} format={compact} />} />
              <span className="w-wide-only"><Spark values={months.map((m) => m.profit)} color="var(--good)" /></span>
            </div>
            <div style={{ marginTop: 8 }}><Pill tone="good">{cur?.sales ? ((cur.profit / cur.sales) * 100).toFixed(1) : '0'}% margin</Pill></div>
          </Card>
        ) : (
          <Card lift onClick={() => go(`/team/${user.id}`)}>
            <Stat label="My deals this month" value={deals.filter((d) => daysAgo(d.createdAt) <= 30).length} />
            <div style={{ marginTop: 8 }}><Pill tone="info">See my results</Pill></div>
          </Card>
        )}
        <Card lift onClick={() => go('/deals?tab=active')}>
          <Stat label="Deals in progress" value={active.length} />
          <div className="w-cap" style={{ marginTop: 8 }}>Worth {compact(activeValue)}</div>
        </Card>
        <Card lift onClick={() => go('/inventory')}>
          {canSeeCost(s) ? <Stat label="Stock on the shelf" value={<CountUp value={stock.value} format={compact} />} /> : <Stat label="Units free to sell" value={<CountUp value={stock.available} format={(n) => Math.round(n).toLocaleString()} />} />}
          <div className="w-cap" style={{ marginTop: 8 }}>{canSeeCost(s) ? `${stock.available.toLocaleString()} units free` : `${stock.low} models running low`}</div>
        </Card>
      </Grid>

      {/* trend + needs you: one row, both boxes the same height; the chart grows to fill its box */}
      <Grid cols="minmax(0,1.55fr) minmax(0,1fr)" style={{ alignItems: 'stretch' }}>
        <Section title={`Sales${profitOk ? ' and profit' : ''}`} sub="Last 7 months, in GBP"
          right={<Legend items={[{ label: 'Sales', color: 'var(--accent)' }, ...(profitOk ? [{ label: 'Profit', color: 'var(--good)' }] : [])]} />}>
          <Card pad={22} style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
            <FillTrend labels={months.map((m) => m.label)} lines={[{ name: 'Sales', color: 'var(--accent)', values: months.map((m) => m.sales) }, ...(profitOk ? [{ name: 'Profit', color: 'var(--good)', values: months.map((m) => m.profit) }] : [])]} />
          </Card>
        </Section>
        <Section title="Needs you" sub={needs.length ? `${plural(needs.length, 'thing')} to do · they clear as you go` : 'All clear'}>
          <List empty="Nothing needs you right now" style={{ flex: 1 }}>
            {needs.map((n) => (
              <Row key={n.key} onClick={() => go(n.href)} left={<Badge icon={n.icon} tone={n.tone} size={36} />} title={n.title} sub={n.sub} value={n.value} valueTone={n.tone === 'bad' ? 'bad' : undefined} />
            ))}
          </List>
        </Section>
      </Grid>

      {/* deals in motion + best clients: same header shape, same height */}
      <Grid cols="minmax(0,1.55fr) minmax(0,1fr)" style={{ alignItems: 'stretch' }}>
        <Section title="Deals in motion" sub={active.length ? `${plural(active.length, 'deal')} in progress · ${compact(activeValue)}` : 'Nothing in progress'} action="All deals" onAction={() => go('/deals')}>
          <List empty="No deals in progress" style={{ flex: 1 }}>{active.slice(0, 5).map((d) => <DealLine key={d.id} d={d} />)}</List>
        </Section>
        <Section title="Best clients" sub="Sales in the last 90 days" action="All clients" onAction={() => go('/clients')}>
          <TopClients n={Math.max(3, Math.min(5, active.length))} />
        </Section>
      </Grid>
    </Page>
  );
}

function TopClients({ n }: { n: number }) {
  const s = useApp();
  const profitOk = canSeeProfit(s);
  const rows = useMemo(() => {
    const m = new Map<string, { sales: number; profit: number }>();
    visibleDeals(s).filter((d) => d.type !== 'buy' && d.clientId && d.status !== 'cancelled' && daysAgo(d.createdAt) <= 90).forEach((d) => {
      const r = m.get(d.clientId!) ?? { sales: 0, profit: 0 };
      r.sales += toGBP(dealValue(d), d.currency); r.profit += toGBP(dealProfit(d), d.currency);
      m.set(d.clientId!, r);
    });
    return [...m].sort((a, b) => b[1].sales - a[1].sales).slice(0, n);
  }, [s, n]);
  const max = Math.max(1, ...rows.map((r) => r[1].sales));
  return (
    <List empty="No sales yet" style={{ flex: 1 }}>
      {rows.map(([id, r]) => (
        <Row key={id} onClick={() => go(`/client/${id}`)} left={<Avatar name={partyName(s, id)} size={36} />} title={partyName(s, id)}
          sub={<span style={{ display: 'block', height: 5, borderRadius: 3, background: 'var(--surfaceAlt)', marginTop: 7 }}><span className="w-bar" style={{ display: 'block', height: '100%', width: `${(r.sales / max) * 100}%`, borderRadius: 3, background: 'var(--accent)' }} /></span>}
          value={compact(r.sales)} valueSub={profitOk ? `${compact(r.profit)} profit` : undefined} />
      ))}
    </List>
  );
}

/** The trend chart sized to whatever height its box ends up with, so it lines up with the box beside it. */
function FillTrend(props: Omit<React.ComponentProps<typeof Trend>, 'height'>) {
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((e) => setH(Math.round(e[0].contentRect.height)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} style={{ flex: 1, minHeight: 240, position: 'relative' }}>
      {h ? <div style={{ position: 'absolute', inset: 0 }}><Trend {...props} height={h} /></div> : null}
    </div>
  );
}
