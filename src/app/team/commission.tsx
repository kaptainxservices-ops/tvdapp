import { Check, SlidersHorizontal } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';

import { go } from '@/components/common';
import { Avatar, Button, Card, Chips, KV, Row, Stat, Status, T } from '@/components/core';
import { confirm, toast } from '@/components/overlay';
import { Restricted, Screen } from '@/components/screen';
import type { AppState } from '@/data/types';
import { canSeeCost, canSeeProfit, dealProfit, dealValue, me, traders } from '@/store/selectors';
import { money, monthName, toGBP } from '@/lib/format';
import { act, useApp } from '@/store/store';

const MONTHS = ['2026-11', '2026-10', '2026-09', '2026-08'];

/** Monthly commission on the owner's rules: rate on the basis, plus a bonus above the threshold. */
export function commissionFor(s: AppState, userId: string, month: string) {
  const user = s.users.find((u) => u.id === userId)!;
  const deals = s.deals.filter((d) => d.employeeId === userId && d.createdAt.startsWith(month) && d.type !== 'buy' && (d.status === 'completed' || d.status === 'active'));
  const counted = s.settings.commission.payOnCollectedOnly ? deals.filter((d) => d.status === 'completed' && !s.docs.some((x) => x.dealId === d.id && x.type === 'INV' && x.paid < x.total)) : deals;
  const sales = counted.reduce((a, d) => a + toGBP(dealValue(d), d.currency), 0);
  const profit = counted.reduce((a, d) => a + toGBP(dealProfit(d), d.currency), 0);
  const { basis, threshold, bonusPct } = s.settings.commission;
  const base = basis === 'profit' ? profit : sales;
  const amount = Math.max(0, base * (user.commissionPct / 100) + Math.max(0, base - threshold) * (bonusPct / 100));
  return { user, sales, profit, amount };
}

export default function Commission() {
  const s = useApp();
  const [month, setMonth] = useState(MONTHS[0]);
  if (s.role === 'admin' && !canSeeProfit(s)) return <Restricted what="The commission sheet" />;
  const people = s.role === 'employee' ? [me(s)] : traders(s);
  const rows = people.map((u) => ({ ...commissionFor(s, u.id, month), key: `${month}:${u.id}` }));
  const rules = s.settings.commission;
  const label = (m: string) => `${monthName(Number(m.slice(5)) - 1)} ${m.slice(0, 4)}`;
  return (
    <Screen title="Commission" eyebrow={label(month)}>
      <Chips value={month} onChange={setMonth} options={MONTHS.map((m) => ({ key: m, label: label(m) }))} />
      <Card swatch="sand" style={{ gap: 10 }}>
        <Row gap={14}><Stat label="Total commission" value={money(rows.reduce((a, r) => a + r.amount, 0))} /><Stat label="Approved" value={`${rows.filter((r) => s.commissionApproved[r.key]).length}/${rows.length}`} /></Row>
        <T v="small" muted>Rule: personal rate on {rules.basis}, plus {rules.bonusPct}% above {money(rules.threshold)}{rules.payOnCollectedOnly ? ', on collected deals only' : ''}.</T>
        {s.role === 'owner' ? <Button small kind="secondary" icon={SlidersHorizontal} title="Change rules" onPress={() => go('/settings/commission')} /> : null}
      </Card>
      {rows.map((r) => (
        <Card key={r.key} style={{ gap: 4 }}>
          <Row gap={12}><Avatar name={r.user.name} /><View style={{ flex: 1 }}><T v="strong">{r.user.name}</T><T v="caption" faint>{r.user.commissionPct}% rate</T></View><Status s={s.commissionApproved[r.key] ? 'approved' : 'pending'} /></Row>
          <KV k="Sales" v={money(r.sales)} />
          {canSeeCost(s) ? <KV k="Profit" v={money(r.profit)} /> : null}
          <KV k="Commission percentage" v={`${r.user.commissionPct}%`} />
          <KV k="Calculated commission" v={money(r.amount, 'GBP', 2)} strong />
          {s.role === 'owner' && !s.commissionApproved[r.key] ? <Button small icon={Check} title="Approve" onPress={() => confirm({ title: 'Approve commission?', message: label(month), confirm: 'Approve', details: [['Employee', r.user.name], ['Amount', money(r.amount, 'GBP', 2)]], onConfirm: () => { act.approveCommission(r.key); toast('Commission approved'); } })} /> : null}
        </Card>
      ))}
    </Screen>
  );
}
