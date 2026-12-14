import { ArrowLeftRight, BellRing, CalendarClock, LineChart, Plus, Receipt } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { ClientDirectory } from '@/components/clients';
import { go, PaymentRow, ScopeSwitch } from '@/components/common';
import { AnimatedNumber, Button, Card, Group, IconBadge, KV, ListRow, Press, Row, Section, Segmented, Stat, T } from '@/components/core';
import { canRecord, openPaymentChooser } from '@/components/collect';
import { CircleAction } from '@/components/premium';
import { lastReminderText, openBulkReminder, overdueClients } from '@/components/remind';
import { Spark } from '@/components/charts';
import { Screen } from '@/components/screen';
import { compact, convert, date, money, toGBP } from '@/lib/format';
import { bankBalance, canSeeBanks, docOutstanding, inScope, overdueDays, overdueDocs, partyName, payableDocs, receivableDocs, sumOutstanding, totalCash, hideIntercompany, isIntercompanyPayment } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { useTheme } from '@/theme';
import { GrainCard } from '@/components/premium';
import WebMoney from '@/web/pages/money';
import { withWeb } from '@/web/route';

const FY_RANGE: Record<string, [string, string]> = { 'FY 2025–26': ['2025-04-01', '2026-03-31'], 'FY 2026–27': ['2026-04-01', '2027-03-31'] };

function Finance() {
  const t = useTheme();
  const s = useApp();
  const [showAll, setShowAll] = useState(false);
  const scope = s.scope;
  const receivable = sumOutstanding(receivableDocs(s));
  const payable = sumOutstanding(payableDocs(s));
  const overdue = sumOutstanding(overdueDocs(s));
  const [start, end] = FY_RANGE[s.settings.fy];
  const prior = s.settings.fy === 'FY 2025–26';
  const pays = s.payments.filter((p) => inScope(scope, p.company) && !(hideIntercompany(s, scope) && isIntercompanyPayment(p)) && p.at >= start && p.at.slice(0, 10) <= end);
  const sum = (kinds: string[]) => pays.filter((p) => kinds.includes(p.kind)).reduce((a, p) => a + Math.abs(toGBP(p.amount, p.currency)), 0);
  const banks = s.banks.filter((b) => inScope(scope, b.company));
  const canBanks = canSeeBanks(s);
  const late = overdueClients(s);
  const toPay = payableDocs(s).sort((a, b) => a.due.localeCompare(b.due));

  // Credit balances brought forward: unapplied money held for clients at each year end.
  const carried = scope === 'NL' ? [['Kestrel Electronics GmbH', 1840]] : scope === 'UK' ? [['Crescent Distribution', 4200], ['Northline Mobile', 650]] : [['Crescent Distribution', 4200], ['Kestrel Electronics GmbH', 1840], ['Northline Mobile', 650]];
  const creditNotes = s.docs.filter((d) => d.type === 'CN' && inScope(scope, d.company));
  const creditTotal = carried.reduce((a, c) => a + (c[1] as number), 0) + creditNotes.reduce((a, d) => a + toGBP(d.total, d.currency), 0);

  return (
    <Screen back={false} tabbed title="Money" eyebrow={s.settings.fy} gap={18}>
      <ScopeSwitch />
      <Segmented value={s.settings.fy} onChange={(fy) => act.setSettings({ fy })} options={Object.keys(FY_RANGE).map((k) => ({ key: k, label: k }))} />
      {prior ? (
        <Card style={{ gap: 6 }}>
          <T v="heading">Year closed · balances carried forward</T>
          <T v="small" muted>Client credit balances at 31 March 2026 were carried into FY 2026–27 automatically.</T>
          {carried.map(([n, v]) => <KV key={n as string} k={n as string} v={`${money(v as number)} carried forward`} tone="good" />)}
          <T v="caption" faint>Sample trading history in this prototype starts April 2026.</T>
        </Card>
      ) : null}

      {/* Where the money stands. Each figure opens the list behind it. */}
      <Animated.View entering={FadeInDown.duration(400)}><GrainCard swatch="olive" radius={30} style={{ padding: 20, gap: 14 }}>
        <T v="overline" color="rgba(255,255,255,0.8)">{canBanks ? 'Cash in all banks · in pounds' : 'Owed to you'}</T>
        <AnimatedNumber v="display" color={'#FFFFFF'} value={canBanks ? totalCash(s) : receivable} format={(n) => money(n)} style={{ fontSize: 44, lineHeight: 50 }} numberOfLines={1} adjustsFontSizeToFit />
        <Row gap={10}>
          {([['To collect', receivable, () => go('/collections')], ['Overdue', overdue, () => go('/collections')], ['To pay', payable, () => go('/collections?side=supplier')]] as const).map(([a, b, f]) => (
            <Press key={a} onPress={f} accessibilityLabel={`${a} ${compact(b)}`} style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 14, padding: 11 }}>
              <T v="caption" color={'rgba(255,255,255,0.72)'}>{a}</T><T v="figure" color="#FFFFFF" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 23 }}>{compact(b)}</T>
            </Press>
          ))}
        </Row>
      </GrainCard></Animated.View>

      {/* The four things you do here */}
      <Row gap={4} style={{ alignItems: 'flex-start' }}>
        {canRecord(s) ? <CircleAction filled icon={Plus} label="Payment" onPress={openPaymentChooser} /> : null}
        <CircleAction icon={ArrowLeftRight} label="Transfer" onPress={() => go('/payment/new?kind=transfer_out')} />
        <CircleAction icon={Receipt} label="Expense" onPress={() => go('/finance/expenses')} />
        <CircleAction icon={LineChart} label="Analysis" onPress={() => go('/finance/analysis')} />
      </Row>

      <Section title="To collect" action="See all" onAction={() => go('/collections')}>
        <Group empty="No client is overdue">
          {late.slice(0, 3).map((r) => <ListRow key={r.p.id} title={r.p.name} sub={`${r.late} days late · ${lastReminderText(s, r.p).toLowerCase()}`} value={compact(r.owed)} tone="bad" chevron onPress={() => go(`/client/${r.p.id}`)} />)}
        </Group>
        {late.length ? <Button small kind="secondary" icon={BellRing} title={`Remind ${late.length === 1 ? 'the overdue client' : `all ${late.length} overdue clients`}`} onPress={openBulkReminder} /> : null}
      </Section>

      <Section title="To pay" action="See all" onAction={() => go('/collections?side=supplier')}>
        <Group empty="Nothing due to suppliers">
          {toPay.slice(0, 3).map((d) => <ListRow key={d.id} title={partyName(s, d.partyId)} sub={`${d.ref} · ${overdueDays(d) ? `${overdueDays(d)} days late` : `due ${date(d.due)}`}`} value={money(docOutstanding(d), d.currency)} tone={overdueDays(d) ? 'bad' : undefined} chevron onPress={() => go(`/doc/${d.id}`)} />)}
        </Group>
      </Section>

      {canBanks ? (
        <Section title="Accounts" action={s.role === 'owner' ? 'Manage' : undefined} onAction={() => go('/settings/banks')}>
          {banks.map((b, i) => {
            const own = s.payments.filter((p) => p.bankId === b.id);
            let running = bankBalance(s, b.id);
            const trail = own.slice(0, 14).map((p) => { const v = running; running -= p.amount; return v; }).reverse();
            return (
              <Card key={b.id} delay={i * 50} onPress={() => go(`/finance/bank/${b.id}`)} label={`${b.name} balance`}>
                <Row between>
                  <View style={{ flex: 1 }}>
                    <T v="strong">{b.name}</T>
                    <T v="caption" faint>TVD {b.company} · {b.currency} · {b.account}</T>
                    <T v="figure">{money(bankBalance(s, b.id), b.currency)}</T>
                    {b.currency !== 'GBP' ? <T v="caption" faint>≈ {money(convert(bankBalance(s, b.id), b.currency, 'GBP'))}</T> : null}
                  </View>
                  <Spark values={trail.length > 1 ? trail : [1, 1]} color={t.accent} width={90} height={38} />
                </Row>
              </Card>
            );
          })}
        </Section>
      ) : <T v="small" muted center>Bank balances are hidden for your role.</T>}

      <Section title="Latest transactions">
        <Group empty="No transactions in this year">{pays.slice(0, showAll ? 30 : 6).map((p) => <PaymentRow key={p.id} s={s} p={p} />)}</Group>
        {pays.length > 6 ? <Button small kind="ghost" title={showAll ? 'Show fewer' : 'Show more'} onPress={() => setShowAll(!showAll)} /> : null}
      </Section>

      <Section title="This financial year">
        <Card style={{ gap: 14 }}>
          <Row gap={14}><Stat label="Advances received" value={compact(sum(['advance_received', 'deposit']))} /><Stat label="Advances paid" value={compact(sum(['advance_paid']))} /></Row>
          <Row gap={14}><Stat label="Refunds" value={compact(sum(['refund']))} /><Stat label="Bank charges" value={compact(sum(['charge']))} /></Row>
          <Row gap={14}><Stat label="Outstanding payments" value={compact(receivable + payable)} /><Stat label="Credit balances" value={compact(creditTotal)} /></Row>
        </Card>
        <Group>
          <ListRow left={<IconBadge icon={CalendarClock} size={34} />} title="Year-end carry-forward" sub="Unused client and supplier credit" chevron onPress={() => go('/finance/carry')} />
          <ListRow left={<IconBadge icon={ArrowLeftRight} size={34} />} title="UK ↔ NL transfers" sub="Stock and balances between the companies" chevron onPress={() => go('/transfers')} />
        </Group>
      </Section>
    </Screen>
  );
}

function MobileFinanceTab() {
  const role = useApp().role;
  if (role === 'employee') return <Screen back={false} tabbed title="My clients" eyebrow="Private to you"><ClientDirectory /></Screen>;
  return <Finance />;
}

export default withWeb(MobileFinanceTab, WebMoney);
