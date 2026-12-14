import { useLocalSearchParams } from 'expo-router';
import { Check, FileCheck, Plus, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';

import { go } from '@/components/common';
import { Button, Card, Chips, Group, KV, ListRow, Row, Stat, T } from '@/components/core';
import { Trend } from '@/components/charts';
import { confirm, openSheet, toast } from '@/components/overlay';
import { Restricted, Screen } from '@/components/screen';
import { compact, date, money, monthName, TODAY } from '@/lib/format';
import { bankBalance, canSeeBanks, partyName, userById } from '@/store/selectors';
import { act, PAY_LABEL, useApp } from '@/store/store';
import { font, useTheme } from '@/theme';
import { GrainCard } from '@/components/premium';
import { SWATCH_ORDER } from '@/theme';

type Filter = 'All' | 'Incoming' | 'Outgoing' | 'Transfers' | 'Unmatched';

export default function BankLedger() {
  const t = useTheme();
  const s = useApp();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [filter, setFilter] = useState<Filter>('All');
  const [limit, setLimit] = useState(20);
  const bank = s.banks.find((b) => b.id === id);
  if (!bank || !canSeeBanks(s)) return <Restricted what="Bank ledgers" />;
  const all = s.payments.filter((p) => p.bankId === bank.id).sort((a, b) => b.at.localeCompare(a.at));
  let running = bankBalance(s, bank.id);
  const withBalance = all.map((p) => { const after = running; running -= p.amount; return { p, after }; });
  const list = withBalance.filter(({ p }) => filter === 'All' || (filter === 'Incoming' && p.amount > 0) || (filter === 'Outgoing' && p.amount < 0) || (filter === 'Transfers' && p.kind.startsWith('transfer')) || (filter === 'Unmatched' && !p.matched));
  const incoming = all.filter((p) => p.amount > 0).reduce((a, p) => a + p.amount, 0);
  const outgoing = all.filter((p) => p.amount < 0).reduce((a, p) => a - p.amount, 0);
  const months = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(TODAY.getUTCFullYear(), TODAY.getUTCMonth() - (5 - i), 1)));
  const balances = months.map((m) => {
    const end = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1)).toISOString();
    return bank.opening + all.filter((p) => p.at < end).reduce((a, p) => a + p.amount, 0);
  });
  const unmatched = all.filter((p) => !p.matched).length;

  const detail = (index: number) => {
    const { p, after } = list[index];
    openSheet(PAY_LABEL[p.kind], (close) => {
      const doc = s.docs.find((d) => d.id === p.docId);
      const deal = s.deals.find((d) => d.id === p.dealId);
      return (
        <View style={{ gap: 4 }}>
          <KV k="Amount" v={money(p.amount, p.currency, 2)} strong />
          <KV k="Balance after" v={money(after, p.currency, 2)} />
          <KV k="Client / supplier" v={partyName(s, p.partyId)} />
          <KV k="Date" v={date(p.at)} />
          <KV k="Company" v={s.companies[p.company].short} />
          <KV k="Bank" v={bank.name} />
          <KV k="Currency" v={p.currency} />
          <KV k="Rate" v={p.rate.toFixed(4)} />
          <KV k="Linked document" v={doc?.ref ?? deal?.ref ?? '—'} />
          <KV k="Posted by" v={userById(s, p.byId)?.name ?? '—'} />
          <KV k="Reference" v={p.ref} />
          <KV k="Statement" v={p.matched ? 'Matched' : 'Not yet matched'} tone={p.matched ? 'good' : 'warn'} />
          {doc ? <Button small kind="secondary" title="Open document" onPress={() => { close(); go(`/doc/${doc.id}`); }} style={{ marginTop: 8 }} /> : null}
          {deal ? <Button small kind="secondary" title="Open deal" onPress={() => { close(); go(`/deal/${deal.id}`); }} style={{ marginTop: 8 }} /> : null}
        </View>
      );
    });
  };

  return (
    <Screen eyebrow={`TVD ${bank.company} · ${bank.currency}`} title={bank.name}>
      <GrainCard swatch={SWATCH_ORDER[s.banks.indexOf(bank) % SWATCH_ORDER.length]} radius={34} style={{ padding: 18, gap: 12 }}>
        <T v="overline" color="rgba(255,255,255,0.8)">Current balance</T>
        <T v="display" color={'#FFFFFF'} numberOfLines={1} adjustsFontSizeToFit>{money(bankBalance(s, bank.id), bank.currency)}</T>
        <Trend onInk height={90} labels={months.map((m) => monthName(m.getUTCMonth()))} format={(n) => compact(n, bank.currency)} series={[{ name: 'Month-end balance', values: balances, color: '#FFFFFF' }]} />
      </GrainCard>
      <Card style={{ gap: 12, borderRadius: 34 }}>
        <Row between><T v="body">Month by month</T><T v="small" faint style={{ fontFamily: font.lightItalic }}>{TODAY.getUTCFullYear()}</T></Row>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {Array.from({ length: 8 }, (_, i) => new Date(Date.UTC(TODAY.getUTCFullYear(), TODAY.getUTCMonth() - (7 - i), 1))).map((m) => {
            const end = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1)).toISOString();
            const moves = all.filter((p) => p.at >= m.toISOString() && p.at < end);
            const net = moves.reduce((a, p) => a + p.amount, 0);
            const state = !moves.length ? 'none' : net >= 0 ? 'up' : 'down';
            return (
              <View key={m.toISOString()} accessibilityLabel={`${monthName(m.getUTCMonth())}: ${state === 'none' ? 'no movement' : `${net >= 0 ? 'in' : 'out'} ${money(Math.abs(net), bank.currency)}`}`}
                style={{ width: '23%', flexGrow: 1, height: 84, borderRadius: 20, backgroundColor: t.surfaceAlt, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 11 }}>
                <T v="caption" muted>{monthName(m.getUTCMonth())}</T>
                {state === 'up' ? <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: t.lime, alignItems: 'center', justifyContent: 'center' }}><Check size={15} color={t.onLime} strokeWidth={2} /></View>
                  : state === 'down' ? <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: t.outline, alignItems: 'center', justifyContent: 'center' }}><X size={13} color={t.text2} strokeWidth={1.6} /></View>
                  : <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: t.outline }} />}
              </View>
            );
          })}
        </View>
        <Row gap={14}><Row gap={6}><View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: t.lime }} /><T v="caption" muted>More in than out</T></Row><Row gap={6}><View style={{ width: 9, height: 9, borderRadius: 5, borderWidth: 1, borderColor: t.outline }} /><T v="caption" muted>More out</T></Row></Row>
      </Card>
      <Card swatch="sand"><Row gap={14}><Stat label="Incoming" tone="good" value={compact(incoming, bank.currency)} /><Stat label="Outgoing" value={compact(outgoing, bank.currency)} /><Stat label="Opening" value={compact(bank.opening, bank.currency)} /></Row></Card>
      <Row gap={8}>
        <Button flex small icon={Plus} title="Record payment" onPress={() => go(`/payment/new?bank=${bank.id}`)} />
        <Button flex small kind="secondary" title="Transfer out" onPress={() => go(`/payment/new?kind=transfer_out&bank=${bank.id}`)} />
      </Row>
      <Button small kind="ghost" icon={FileCheck} title={unmatched ? `Match bank statement · ${unmatched} unmatched` : 'Bank statement fully matched'} disabled={!unmatched}
        onPress={() => confirm({ title: 'Match statement?', message: 'Imports a sample statement and matches transactions by amount and date (simulated).', confirm: 'Match', onConfirm: () => toast(`${act.matchStatement(bank.id)} transactions matched`) })} />
      <Chips value={filter} onChange={setFilter} options={['All', 'Incoming', 'Outgoing', 'Transfers', 'Unmatched'] as const} />
      <Group empty="No transactions">
        {list.slice(0, limit).map(({ p, after }, i) => (
          <ListRow key={p.id} title={p.partyId ? partyName(s, p.partyId) : p.ref} sub={`${PAY_LABEL[p.kind]} · ${date(p.at)}`} value={`${p.amount > 0 ? '+' : ''}${money(p.amount, p.currency)}`} valueSub={`Bal ${money(after, p.currency)}`} tone={p.amount > 0 ? 'good' : undefined} onPress={() => detail(i)} />
        ))}
      </Group>
      {list.length > limit ? <Button small kind="secondary" title="Show more" onPress={() => setLimit(limit + 30)} /> : null}
    </Screen>
  );
}
