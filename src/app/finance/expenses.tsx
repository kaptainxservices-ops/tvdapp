import { Plus } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';

import { ScopeSwitch } from '@/components/common';
import { Button, Card, Chips, Field, Group, ListRow, Section, Segmented, T } from '@/components/core';
import { Bars } from '@/components/charts';
import { priceInput, Select } from '@/components/form';
import { openSheet, toast } from '@/components/overlay';
import { Restricted, Screen } from '@/components/screen';
import { compact, date, money, toGBP } from '@/lib/format';
import { inScope } from '@/store/selectors';
import { act, useApp } from '@/store/store';

function NewExpense({ close }: { close: () => void }) {
  const s = useApp();
  const [bankId, setBank] = useState('b_barc');
  const [category, setCategory] = useState(s.settings.masters['Expense categories'][0]);
  const [party, setParty] = useState('');
  const [amount, setAmount] = useState('');
  const bank = s.banks.find((b) => b.id === bankId)!;
  return (
    <View style={{ gap: 14 }}>
      <Chips bleed={false} value={category} onChange={setCategory} options={s.settings.masters['Expense categories']} />
      <Select label="Paid from" value={`${bank.name} · ${bank.currency}`} selected={bankId} onPick={setBank} items={s.banks.map((b) => ({ key: b.id, title: b.name, sub: `TVD ${b.company}` }))} />
      <Field label="Party" value={party} onChangeText={setParty} placeholder="Who was paid?" />
      <Field label={`Amount (${bank.currency})`} keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
      <Button title="Record expense" disabled={!party.trim() || !priceInput(amount)} onPress={() => { act.addExpense({ company: bank.company, category, bankId, party: party.trim(), amount: priceInput(amount) }); close(); toast('Expense posted to the ledger'); }} />
    </View>
  );
}

export default function Expenses() {
  const s = useApp();
  const [by, setBy] = useState<'category' | 'bank' | 'party'>('category');
  if (s.role === 'employee') return <Restricted what="Expenses" />;
  const list = s.expenses.filter((e) => inScope(s.scope, e.company)).sort((a, b) => b.at.localeCompare(a.at));
  const bankOf = (id: string) => s.banks.find((b) => b.id === id)!;
  const groups = new Map<string, number>();
  list.forEach((e) => { const k = by === 'category' ? e.category : by === 'bank' ? bankOf(e.bankId).name : e.party; groups.set(k, (groups.get(k) ?? 0) + toGBP(e.amount, bankOf(e.bankId).currency)); });
  return (
    <Screen title="Expenses" eyebrow="By category, bank and party">
      <ScopeSwitch />
      <Button icon={Plus} title="Add expense" onPress={() => openSheet('New expense', (close) => <NewExpense close={close} />)} />
      <Segmented value={by} onChange={setBy} options={[{ key: 'category', label: 'Category' }, { key: 'bank', label: 'Bank' }, { key: 'party', label: 'Party' }]} />
      <Card style={{ gap: 12 }}>
        <T v="figure">{money([...groups.values()].reduce((a, b) => a + b, 0))}</T>
        <Bars data={[...groups].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value, display: compact(value) }))} />
      </Card>
      <Section title="Entries">
        <Group empty="No expenses">{list.map((e) => <ListRow key={e.id} title={e.category} sub={`${e.party} · ${bankOf(e.bankId).name} · ${date(e.at)}`} value={money(e.amount, bankOf(e.bankId).currency)} />)}</Group>
      </Section>
    </Screen>
  );
}
