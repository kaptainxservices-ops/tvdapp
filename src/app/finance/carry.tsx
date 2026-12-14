import { ArrowRight, BellRing, Plus, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, Card, Chips, Field, Group, ListRow, Row, Section, T } from '@/components/core';
import { priceInput, Select } from '@/components/form';
import { celebrate } from '@/components/delight';
import { openSheet, toast, undoable } from '@/components/overlay';
import { Restricted, Screen } from '@/components/screen';
import type { Currency } from '@/data/types';
import { dateFull, money, SYM } from '@/lib/format';
import { canSeeBanks, partyName } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { useTheme } from '@/theme';

const YEARS = ['2025/26', '2026/27', '2027/28'];

function AddCarry({ close }: { close: () => void }) {
  const s = useApp();
  const [partyId, setParty] = useState<string | undefined>();
  const [kind, setKind] = useState<'client credit' | 'supplier credit'>('client credit');
  const [currency, setCurrency] = useState<Currency>('GBP');
  const [amount, setAmount] = useState('');
  const [from, setFrom] = useState('2025/26');
  const [to, setTo] = useState('2026/27');
  const [note, setNote] = useState('');
  const list = s.parties.filter((p) => p.kind === (kind === 'client credit' ? 'client' : 'supplier'));
  const v = priceInput(amount);
  return (
    <View style={{ gap: 14 }}>
      <Chips bleed={false} value={kind} onChange={(k) => { setKind(k); setParty(undefined); }} options={[{ key: 'client credit', label: 'Client credit' }, { key: 'supplier credit', label: 'Supplier credit' }] as const} />
      <Select label={kind === 'client credit' ? 'Client' : 'Supplier'} value={list.find((p) => p.id === partyId)?.name} selected={partyId} onPick={setParty} items={list.map((p) => ({ key: p.id, title: p.name, sub: p.country }))} />
      <Chips bleed={false} value={currency} onChange={setCurrency} options={['GBP', 'EUR', 'USD'] as const} />
      <Field label="Credit balance to carry" prefix={SYM[currency]} keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
      <Row gap={10}>
        <View style={{ flex: 1, gap: 6 }}><T v="caption" muted>From year</T><Chips bleed={false} value={from} onChange={setFrom} options={YEARS} /></View>
      </Row>
      <View style={{ gap: 6 }}><T v="caption" muted>Into year</T><Chips bleed={false} value={to} onChange={setTo} options={YEARS} /></View>
      <Field label="Note" value={note} onChangeText={setNote} placeholder="e.g. Overpayment on IC invoice" />
      <Button title="Carry forward" disabled={!partyId || !(v > 0) || from === to} onPress={() => { act.addCarry({ partyId: partyId!, kind, amount: v, currency, from, to, note: note.trim() || 'Carried at year end' }); close(); toast(`Carried into ${to}`); }} />
    </View>
  );
}

export default function Carry() {
  const t = useTheme();
  const s = useApp();
  if (!canSeeBanks(s)) return <Restricted what="Credit carry-forward" />;
  const total = (k: 'client credit' | 'supplier credit') => s.carries.filter((c) => c.kind === k);
  return (
    <Screen title="Carry forward" eyebrow="Between financial years" footer={<Button icon={Plus} title="Carry a credit forward" onPress={() => openSheet('Carry a credit forward', (close) => <AddCarry close={close} />)} />}>
      <T muted>Tap the bell on a supplier credit to remind them to apply it. Unused client and supplier credit moves into the new financial year so nothing is lost at the cut-off.</T>
      {(['client credit', 'supplier credit'] as const).map((k) => (
        <Section key={k} title={k === 'client credit' ? 'Client credits' : 'Supplier credits'}>
          <Group empty="Nothing carried yet">
            {total(k).map((c) => (
              <ListRow key={c.id} title={partyName(s, c.partyId)} sub={`${c.from} → ${c.to} · ${c.note} · ${dateFull(c.at)}`} value={money(c.amount, c.currency)} tone="good"
                right={<Row gap={14}>{k === 'supplier credit' ? <Pressable hitSlop={10} accessibilityLabel="Remind supplier" onPress={() => { const p = s.parties.find((x) => x.id === c.partyId); if (!p) return; act.sendEmail({ kind: 'Reminder', to: p.email, subject: `Credit note reminder: ${money(c.amount, c.currency)}`, body: `Please apply or refund the ${money(c.amount, c.currency)} credit we hold with you.`, attachments: [] }); celebrate('plane'); setTimeout(() => toast(`Reminder sent to ${p.name} (simulated)`), 900); }}><BellRing size={16} color={t.accent} /></Pressable> : null}<Pressable hitSlop={10} accessibilityLabel="Remove carry-forward" onPress={() => undoable('Carry-forward removed', () => act.removeCarry(c.id))}><Trash2 size={16} color={t.bad} /></Pressable></Row>} />
            ))}
          </Group>
        </Section>
      ))}
      <Card style={{ gap: 4 }}><Row gap={8}><ArrowRight size={15} color={t.accent} /><T v="strong">How it works</T></Row><T v="small" muted>The balance is recorded as an opening credit in the new year. It is applied against the next invoice or purchase order for that party.</T></Card>
    </Screen>
  );
}
