import { FileUp, Lightbulb, Trash2, TrendingDown, TrendingUp } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { insights, PERIODS, prevPeriod, SECTORS, spendFor, transactions } from '@/ai/spend';
import { Bars, Donut } from '@/components/charts';
import { Button, Card, Chips, Group, IconBadge, ListRow, Pill, Row, Section, Skeleton, T } from '@/components/core';
import { pick, toast, undoable } from '@/components/overlay';
import { Restricted, Screen } from '@/components/screen';
import { compact, dateFull, money } from '@/lib/format';
import { canSeeBanks } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { toneColors, useTheme } from '@/theme';

const COLORS = ['#5C6E0E', '#B9837C', '#5C6E80', '#C9A85E', '#5F8370', '#8A6E4B', '#D0493F', '#9C9B96', '#B9D03C', '#2F3943'];

export default function Analysis() {
  const t = useTheme();
  const s = useApp();
  const [bank, setBank] = useState('ALL');
  const [month, setMonth] = useState('2026-11');
  const [reading, setReading] = useState(false);
  if (!canSeeBanks(s)) return <Restricted what="Spending analysis" />;
  const ids = bank === 'ALL' ? s.banks.map((b) => b.id) : [bank];
  const now = spendFor(s, month, ids);
  const before = spendFor(s, prevPeriod(month), ids);
  const { rows, total, prevTotal, items } = insights(now, before);
  const delta = prevTotal ? (total - prevTotal) / prevTotal : 0;
  const monthLabel = PERIODS.find((p) => p.key === month)!.label;
  const statements = s.statements.filter((x) => bank === 'ALL' || x.bankId === bank);

  const upload = () => {
    const targets = bank === 'ALL' ? s.banks : s.banks.filter((b) => b.id === bank);
    pick('Which bank is the statement from?', targets.map((b) => ({ key: b.id, title: b.name, sub: `${b.currency} · ${b.account}` })), (bankId) => {
      const b = s.banks.find((x) => x.id === bankId)!;
      pick('Choose a file (simulated)', PERIODS.map((p) => ({ key: p.label, title: `${b.name} ${p.label} 2026.csv`, sub: 'Bank export' })).concat([{ key: 'Transaction history', title: `${b.name} transaction history.pdf`, sub: 'Full history' }]), (period) => {
        setReading(true);
        setTimeout(() => {
          act.addStatement({ bankId, name: `${b.name} ${period === 'Transaction history' ? 'transaction history.pdf' : `${period} 2026.csv`}`, period: period === 'Transaction history' ? 'All periods' : `${period} 2026` });
          setReading(false);
          setBank(bankId);
          toast('Statement read. Spending sorted into sectors.');
        }, 1400);
      });
    });
  };

  return (
    <Screen title="Spending analysis" eyebrow="Statements and expenses">
      <Card style={{ gap: 12 }}>
        <Row gap={12}>
          <IconBadge icon={FileUp} tone="accent" />
          <View style={{ flex: 1 }}><T v="strong">Upload a bank statement</T><T v="small" muted>Pick a bank and a statement or transaction history. The assistant sorts every payment into a sector.</T></View>
        </Row>
        <Button title="Upload statement" icon={FileUp} onPress={upload} />
      </Card>

      <Chips value={bank} onChange={setBank} options={[{ key: 'ALL', label: 'All banks' }, ...s.banks.map((b) => ({ key: b.id, label: b.name }))]} />
      <Chips value={month} onChange={setMonth} options={PERIODS.map((p) => ({ key: p.key, label: p.label }))} />

      {reading ? (
        <Card style={{ gap: 12 }}><T v="strong">Reading statement…</T><Skeleton h={16} /><Skeleton h={16} w="80%" /><Skeleton h={120} /></Card>
      ) : (
        <>
          <Animated.View entering={FadeInDown.duration(380)}>
            <Card style={{ gap: 14 }}>
              <View style={{ gap: 6 }}>
                <T v="small" muted>Total spending · {monthLabel} · GBP equivalent</T>
                <T v="display" style={{ fontSize: 34, lineHeight: 40 }}>{money(total)}</T>
                <View style={{ alignSelf: 'flex-start' }}><Pill label={`${delta >= 0 ? '+' : ''}${(delta * 100).toFixed(1)}% vs ${PERIODS.find((p) => p.key === prevPeriod(month))!.label}`} tone={delta > 0.05 ? 'warn' : delta < -0.05 ? 'good' : 'neutral'} icon={delta >= 0 ? TrendingUp : TrendingDown} /></View>
              </View>
              <Row gap={18}>
                <Donut size={118} width={14} parts={rows.map((r, i) => ({ value: r.amount, color: COLORS[i % COLORS.length] }))}><T v="figure" style={{ fontSize: 18 }}>{SECTORS.length}</T><T v="caption" faint>sectors</T></Donut>
                <View style={{ flex: 1, gap: 6 }}>
                  {rows.slice().sort((a, b) => b.amount - a.amount).slice(0, 4).map((r) => (
                    <Row key={r.sector} between><Row gap={6} style={{ flex: 1 }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS[SECTORS.indexOf(r.sector) % COLORS.length] }} /><T v="small" muted numberOfLines={1} style={{ flex: 1 }}>{r.sector}</T></Row><T v="strong">{compact(r.amount)}</T></Row>
                  ))}
                </View>
              </Row>
            </Card>
          </Animated.View>

          <Section title="Where the money went">
            <Group>
              {rows.slice().sort((a, b) => b.amount - a.amount).map((r) => {
                const up = r.delta > 0.03;
                const down = r.delta < -0.03;
                const c = toneColors(t, up && r.delta > 0.1 ? 'warn' : down ? 'good' : 'neutral');
                return (
                  <ListRow key={r.sector}
                    left={<View style={{ width: 10, height: 34, borderRadius: 5, backgroundColor: COLORS[SECTORS.indexOf(r.sector) % COLORS.length] }} />}
                    title={r.sector} sub={`${Math.round((r.amount / total) * 100)}% of spending · last month ${compact(r.prev)}`}
                    value={compact(r.amount)} right={<View style={{ backgroundColor: c.bg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}><T v="caption" color={c.fg}>{r.delta >= 0 ? '+' : ''}{Math.round(r.delta * 100)}%</T></View>} />
                );
              })}
            </Group>
          </Section>

          <Section title="This month against last">
            <Card style={{ gap: 12 }}>
              <T v="caption" muted>{monthLabel}</T>
              <Bars data={rows.slice().sort((a, b) => b.amount - a.amount).slice(0, 6).map((r) => ({ label: r.sector, value: r.amount, display: compact(r.amount) }))} />
              <T v="caption" muted>{PERIODS.find((p) => p.key === prevPeriod(month))!.label}</T>
              <Bars color={t.text3} data={rows.slice().sort((a, b) => b.amount - a.amount).slice(0, 6).map((r) => ({ label: r.sector, value: r.prev, display: compact(r.prev) }))} />
            </Card>
          </Section>

          <Section title="What the assistant suggests">
            <Group>{items.map((i) => <ListRow key={i.title} left={<IconBadge icon={Lightbulb} tone={i.tone} />} title={i.title} sub={i.text} />)}</Group>
          </Section>

          <Section title="Largest payments">
            <Group>{transactions(s, month, ids).slice(0, 8).map((x, i) => <ListRow key={i} title={x.vendor} sub={`${x.sector} · ${x.day} ${monthLabel.slice(0, 3)}`} value={money(x.amount)} />)}</Group>
          </Section>
        </>
      )}

      <Section title="Uploaded statements">
        <Group empty="No statements uploaded yet">
          {statements.map((x) => (
            <ListRow key={x.id} title={x.name} sub={`${s.banks.find((b) => b.id === x.bankId)?.name} · ${x.period} · ${x.rows} transactions · uploaded ${dateFull(x.at)}`}
              right={<Pressable hitSlop={12} accessibilityLabel={`Remove ${x.name}`} onPress={() => undoable('Statement removed', () => act.deleteStatement(x.id))}><Trash2 size={17} color={t.bad} /></Pressable>} />
          ))}
        </Group>
      </Section>
      <T v="caption" faint center>Figures are simulated for the prototype. A real build reads the uploaded file line by line.</T>
    </Screen>
  );
}
