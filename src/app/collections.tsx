/**
 * Payments tracking, both directions. The top shows only what needs attention;
 * full history and roll-ups sit behind "See all".
 */
import { useLocalSearchParams } from 'expo-router';
import { Plus } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';

import { go, ScopeSwitch } from '@/components/common';
import { canRecord, Instalments, METHODS, openRecordPayment, type Side } from '@/components/collect';
import { openBulkReminder } from '@/components/remind';
import { Avatar, Button, Card, Empty, Group, ListRow, Pill, Row, SearchBar, Section, Segmented, Stat, T } from '@/components/core';
import { commonFields, FilterButton, type FilterField, type FilterValues } from '@/components/filters';
import { Restricted, Screen } from '@/components/screen';
import type { Deal, Payment } from '@/data/types';
import { compact, daysAgo, money, TODAY, toGBP } from '@/lib/format';
import {
  inScope, canSeeCost, dealBalance, dealCollected, dealPaidOut, dealPayable, dealReceivable, isMasked, partyName, supplierBalance, suppliers, visibleClients, visibleDeals,
} from '@/store/selectors';
import { useApp } from '@/store/store';

const IN = ['received', 'advance_received', 'deposit'];
const OUT = ['paid', 'advance_paid'];

/** Show a handful, then a quiet "See all" underneath. */
function useMore(n: number) {
  const [all, setAll] = useState(false);
  return { take: <X,>(l: X[]) => (all ? l : l.slice(0, n)), toggle: (len: number, what: string) => (len > n ? <Button small kind="ghost" title={all ? 'Show fewer' : `See all ${len} ${what}`} onPress={() => setAll(!all)} /> : null) };
}

export default function Payments() {
  const s = useApp();
  const p = useLocalSearchParams<{ client?: string; side?: Side }>();
  const outAllowed = s.role !== 'employee' && canSeeCost(s);
  const [side, setSide] = useState<Side>(p.side === 'supplier' && outAllowed ? 'supplier' : 'buyer');
  const buyer = side === 'buyer';
  const [q, setQ] = useState('');
  const [f, setF] = useState<FilterValues>(p.client ? { party: p.client } : {});
  const due = useMore(4);
  const recent = useMore(6);
  const people = useMore(4);
  const parties = buyer ? visibleClients(s) : suppliers(s);
  const ids = useMemo(() => new Set(parties.map((c) => c.id)), [parties]);

  const base = commonFields(s);
  const fields: FilterField[] = [
    { key: 'party', label: buyer ? 'Client' : 'Supplier', options: [{ key: '', label: 'Any' }, ...parties.map((c) => ({ key: c.id, label: c.name }))] },
    base.company, base.date,
    { key: 'bank', label: 'Bank account', options: [{ key: '', label: 'Any' }, ...s.banks.map((b) => ({ key: b.id, label: b.name }))] },
    { key: 'method', label: 'How it was paid', options: [{ key: '', label: 'Any' }, ...METHODS.map((m) => ({ key: m, label: m }))] },
    { key: 'status', label: 'Balance', options: [{ key: '', label: 'Any' }, { key: 'overdue', label: 'Overdue' }, { key: 'part', label: 'Part paid' }, { key: 'unpaid', label: 'Nothing paid yet' }] },
  ];
  const words = q.trim().toLowerCase();
  const cutoff = f.date ? new Date(TODAY.getTime() - Number(f.date) * 86_400_000).toISOString().slice(0, 10) : '';
  const partyOf = (d: Deal) => (buyer ? d.clientId : d.supplierId);

  const history = s.payments.filter((x: Payment) => (buyer ? IN : OUT).includes(x.kind) && !!x.partyId && ids.has(x.partyId)
    && (!f.party || x.partyId === f.party) && (f.company ? x.company === f.company : inScope(s.scope, x.company)) && (!f.bank || x.bankId === f.bank)
    && (!f.method || x.method === f.method) && (!cutoff || x.at.slice(0, 10) >= cutoff)
    && (!words || [partyName(s, x.partyId), s.deals.find((d) => d.id === x.dealId)?.ref, x.ref, x.note].join(' ').toLowerCase().includes(words)))
    .sort((a, b) => b.at.localeCompare(a.at));

  const open = visibleDeals(s, 'ALL').filter((d) => ['active', 'completed'].includes(d.status) && (buyer ? d.type !== 'buy' : d.type !== 'sell') && !!partyOf(d)).map((d) => {
    const doc = buyer ? s.docs.find((x) => x.dealId === d.id && x.type === 'INV') ?? s.docs.find((x) => x.dealId === d.id && x.type === 'PI') : s.docs.find((x) => x.dealId === d.id && x.type === 'PO');
    const left = buyer ? dealBalance(s, d) : supplierBalance(s, d);
    const done = buyer ? dealCollected(s, d) : dealPaidOut(s, d);
    const total = buyer ? dealReceivable(s, d) : dealPayable(s, d);
    return { d, left, done, total, late: left > 0 && doc ? Math.max(0, daysAgo(doc.due)) : 0 };
  }).filter((r) => r.left > 0 && (!f.party || partyOf(r.d) === f.party) && (f.company ? r.d.company === f.company : inScope(s.scope, r.d.company))
    && (f.status !== 'overdue' || r.late > 0) && (f.status !== 'part' || r.done > 0) && (f.status !== 'unpaid' || r.done === 0)
    && (!words || `${partyName(s, partyOf(r.d))} ${r.d.ref}`.toLowerCase().includes(words)))
    .sort((a, b) => b.late - a.late || toGBP(b.left, b.d.currency) - toGBP(a.left, a.d.currency));

  const byParty = [...new Set([...history.map((h) => h.partyId!), ...open.map((o) => partyOf(o.d)!)])].map((id) => ({
    id, paid: history.filter((h) => h.partyId === id).reduce((a, h) => a + Math.abs(toGBP(h.amount, h.currency)), 0),
    left: open.filter((o) => partyOf(o.d) === id).reduce((a, o) => a + toGBP(o.left, o.d.currency), 0),
    late: open.filter((o) => partyOf(o.d) === id && o.late).reduce((a, o) => a + toGBP(o.left, o.d.currency), 0),
  })).sort((a, b) => b.late - a.late || b.left - a.left);

  if (s.role === 'employee' && !ids.size) return <Restricted what="Client payments" />;
  const sumPaid = history.reduce((a, h) => a + Math.abs(toGBP(h.amount, h.currency)), 0);
  const sumLeft = open.reduce((a, o) => a + toGBP(o.left, o.d.currency), 0);
  const sumLate = open.reduce((a, o) => a + (o.late ? toGBP(o.left, o.d.currency) : 0), 0);
  const active = Object.entries(f).filter(([, v]) => v);

  return (
    <Screen title="Payments" eyebrow="Tracking" gap={14}
      footer={canRecord(s) ? <Button icon={Plus} title={buyer ? 'Record a payment received' : 'Record a payment to a supplier'} onPress={() => openRecordPayment({ side, clientId: f.party })} /> : undefined}>
      <ScopeSwitch />
      {outAllowed ? <Segmented value={side} onChange={(k) => { setSide(k); setF({}); }} options={[{ key: 'buyer', label: 'From clients' }, { key: 'supplier', label: 'To suppliers' }]} /> : null}

      <Card swatch="slate" style={{ gap: 4 }}>
        <Row gap={14}>
          <Stat label={buyer ? 'Received' : 'Paid'} value={compact(sumPaid)} tone="good" />
          <Stat label={buyer ? 'Still owed' : 'Still to pay'} value={compact(sumLeft)} />
          <Stat label="Overdue" value={compact(sumLate)} tone={sumLate ? 'bad' : 'good'} />
        </Row>
        <T v="caption" faint>In pounds{active.length ? ' · filtered' : ''}</T>
      </Card>

      <Row gap={8}>
        <View style={{ flex: 1 }}><SearchBar value={q} onChange={setQ} placeholder={buyer ? 'Client, deal or reference' : 'Supplier, deal or reference'} /></View>
        <FilterButton fields={fields} value={f} onApply={setF} />
      </Row>
      {active.length ? (
        <Row wrap gap={6}>
          {active.map(([k, v]) => { const fl = fields.find((x) => x.key === k); return <Pill key={k} label={`${fl?.label}: ${fl?.options.find((o) => o.key === v)?.label ?? v}`} tone="accent" />; })}
          <Button small kind="ghost" title="Clear all" onPress={() => setF({})} />
        </Row>
      ) : null}

      <Section title={buyer ? 'Waiting for payment' : 'Due to suppliers'} action={buyer && open.some((r) => r.late) ? 'Remind overdue' : undefined} onAction={openBulkReminder}>
        {open.length ? (
          <Group>
            {due.take(open).map((r) => (
              <ListRow key={r.d.id} title={partyName(s, partyOf(r.d))} sub={`${r.d.ref} · ${money(r.done, r.d.currency)} of ${money(r.total, r.d.currency)} paid`}
                value={money(r.left, r.d.currency)} valueSub={r.late ? `${r.late}d overdue` : 'not yet due'} tone={r.late ? 'bad' : 'warn'} chevron onPress={() => go(`/deal/${r.d.id}`)} />
            ))}
          </Group>
        ) : <Empty title={buyer ? 'Nothing owed' : 'Nothing due'} sub={active.length || words ? 'No deal matches these filters.' : 'Every deal is paid up.'} />}
        {due.toggle(open.length, 'deals')}
      </Section>

      <Section title="Recent payments">
        {history.length ? (
          <Instalments first={99} list={recent.take(history)}
            hidden={buyer && s.role === 'employee' && history.some((x) => x.partyId && isMasked(s, x.partyId, 'payments'))}
            titleOf={(x) => `${partyName(s, x.partyId)}${x.dealId ? ` · ${s.deals.find((d) => d.id === x.dealId)?.ref ?? ''}` : ''}`} />
        ) : <Empty title="No payments match" sub={active.length || words ? 'Try clearing a filter.' : 'Payments will appear here.'} />}
        {recent.toggle(history.length, 'payments')}
      </Section>

      {byParty.length > 1 ? (
        <Section title={buyer ? 'By client' : 'By supplier'}>
          <Group>
            {people.take(byParty).map((r) => (
              <ListRow key={r.id} left={<Avatar name={partyName(s, r.id)} size={34} />} title={partyName(s, r.id)} sub={`${compact(r.paid)} ${buyer ? 'received' : 'paid'}`}
                value={r.left ? compact(r.left) : 'Settled'} valueSub={r.late ? `${compact(r.late)} overdue` : r.left ? (buyer ? 'owed' : 'to pay') : undefined} tone={r.late ? 'bad' : r.left ? 'warn' : 'good'}
                chevron onPress={() => setF({ ...f, party: r.id })} />
            ))}
          </Group>
          {people.toggle(byParty.length, buyer ? 'clients' : 'suppliers')}
          <T v="caption" faint center>Tap a name to filter everything above to them.</T>
        </Section>
      ) : null}
    </Screen>
  );
}
