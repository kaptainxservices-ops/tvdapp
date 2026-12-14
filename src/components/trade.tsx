/**
 * The selling and buying views of the Documents hub. They used to be two separate screens
 * (Sales, Purchases) listing the same documents; now they are lenses on one place.
 */
import { BarChart3, Plus, SearchCheck, Wallet } from 'lucide-react-native';
import React, { useState } from 'react';

import type { Deal, Doc } from '@/data/types';
import { compact, toGBP } from '@/lib/format';
import {
  me, monthly, myClientIds, partyName, payableDocs, purchaseDocs, receivableDocs, salesDocs, sumOutstanding, visibleDeals, visibleDocs,
} from '@/store/selectors';
import { useApp } from '@/store/store';
import { useTheme } from '@/theme';
import { Columns } from './charts';
import { DealRow, go } from './common';
import { Button, Card, Chips, Group, Row, Stat, T } from './core';

const match = (words: string, ...parts: (string | undefined)[]) => !words || parts.join(' ').toLowerCase().includes(words);
const empty = (filtered: boolean) => (filtered ? 'Nothing here matches your filters' : 'Nothing in this list');

/** Both views take the hub's filters (date, VAT category, party, currency, company) and apply them to lists and totals alike. */
interface LensProps { words: string; keep: (d: Doc) => boolean; filtered: boolean; renderDoc: (d: Doc) => React.ReactNode }

export function SalesLens({ words, keep, filtered, renderDoc }: LensProps) {
  const s = useApp();
  const employee = s.role === 'employee';
  const [tab, setTab] = useState<'pending' | 'approved' | 'open' | 'done'>('pending');
  const [limit, setLimit] = useState(15);
  const own = visibleDocs(s).filter((d) => !d.partyId.startsWith('ic_')).sort((a, b) => b.date.localeCompare(a.date));
  // A proforma counts as invoiced whatever the filters hide, so it never shows up as still to invoice.
  const invoiced = new Set(own.filter((d) => d.type === 'INV').map((d) => d.dealId));
  const docs = own.filter(keep);
  const pis = docs.filter((d) => d.type === 'PI');
  const lists = {
    pending: pis.filter((d) => ['pending', 'draft', 'changes', 'rejected'].includes(d.status)),
    approved: pis.filter((d) => ['approved', 'sent', 'paid', 'part'].includes(d.status) && !(d.dealId && invoiced.has(d.dealId))),
    open: receivableDocs(s).filter(keep),
    done: docs.filter((d) => d.type === 'INV' && d.status === 'paid'),
  };
  const list = lists[tab].filter((d) => match(words, d.ref, partyName(s, d.partyId)));
  const mine = { scope: s.scope, employee: employee ? me(s).id : undefined };
  const sales = salesDocs(s, mine).filter(keep).reduce((a, d) => a + toGBP(d.type === 'CN' ? -d.net : d.net, d.currency), 0);
  return (
    <>
      <Card swatch="sage">
        <Row gap={14}>
          <Stat label={filtered ? 'Matching sales' : employee ? 'My sales' : 'Total sales'} value={compact(sales)} />
          <Stat label="To approve" value={String(lists.pending.length)} tone={lists.pending.length ? 'warn' : 'good'} />
          <Stat label="To collect" value={compact(sumOutstanding(lists.open))} tone={lists.open.length ? 'bad' : 'good'} />
        </Row>
      </Card>
      <Row gap={8}>
        <Button flex small icon={Plus} title="New proforma" onPress={() => go('/pi/new')} />
        <Button flex small kind="secondary" icon={Wallet} title="Payments" onPress={() => go('/collections')} />
        <Button flex small kind="secondary" icon={BarChart3} title={employee ? 'My performance' : 'By person'} onPress={() => go(employee ? `/team/${me(s).id}` : '/reports?r=Sales+by+employee')} />
      </Row>
      <Chips value={tab} onChange={(k) => { setTab(k); setLimit(15); }} options={[
        { key: 'pending', label: 'Proformas to approve', count: lists.pending.length }, { key: 'approved', label: 'Proformas to invoice', count: lists.approved.length },
        { key: 'open', label: 'Unpaid invoices', count: lists.open.length }, { key: 'done', label: 'Paid', count: lists.done.length },
      ]} />
      <Group empty={empty(filtered)}>{list.slice(0, limit).map(renderDoc)}</Group>
      {list.length > limit ? <Button small kind="ghost" title={`Show more · ${list.length - limit}`} onPress={() => setLimit(limit + 30)} /> : null}
    </>
  );
}

export function PurchasesLens({ words, keep, keepDeal, filtered, renderDoc }: LensProps & { keepDeal: (d: Deal) => boolean }) {
  const s = useApp();
  const t = useTheme();
  const [tab, setTab] = useState<'arrival' | 'pending' | 'approved' | 'history'>('arrival');
  const [limit, setLimit] = useState(15);
  const employee = !!myClientIds(s);
  const f = { scope: s.scope, employee: employee ? me(s).id : undefined };
  const inView = purchaseDocs(s, f).filter(keep);
  const pos = inView.filter((d) => match(words, d.ref, partyName(s, d.partyId)));
  const deals = visibleDeals(s).filter((d) => d.type !== 'sell' && keepDeal(d) && match(words, d.ref, partyName(s, d.supplierId), partyName(s, d.clientId)));
  const pending = deals.filter((d) => d.status === 'pending');
  const awaiting = deals.filter((d) => d.status === 'active' && !d.done.arrival);
  const approved = pos.filter((d) => ['approved', 'sent', 'part'].includes(d.status) && !d.partyId.startsWith('ic_'));
  const net = (list: Doc[]) => list.reduce((a, x) => a + toGBP(x.net, x.currency), 0);
  const months = monthly(s, f, 6).map((m) => ({ label: m.label, purchases: net(inView.filter((x) => x.date.startsWith(m.key))) }));
  const n = tab === 'arrival' ? awaiting.length : tab === 'pending' ? pending.length : tab === 'approved' ? approved.length : pos.length;
  return (
    <>
      <Card swatch="sand" style={{ gap: 14 }}>
        <Row gap={14}>
          <Stat label={filtered ? 'Matching purchases' : 'Total purchases'} value={compact(net(inView))} />
          <Stat label="Waiting" value={String(pending.length)} tone={pending.length ? 'warn' : 'good'} />
          <Stat label="On the way" value={String(awaiting.length)} />
        </Row>
        <Columns data={months.map((m) => ({ label: m.label, values: [m.purchases] }))} colors={[t.info]} />
        {!employee ? <Row between><T v="small" muted>Owed to suppliers</T><T v="strong">{compact(sumOutstanding(payableDocs(s).filter(keep)))}</T></Row> : null}
      </Card>
      <Row gap={8}>
        <Button flex small icon={Plus} title="New PO" onPress={() => go('/po/new')} />
        <Button flex small kind="secondary" icon={SearchCheck} title="Price check" onPress={() => go('/purchases/check')} />
        {!employee ? <Button flex small kind="secondary" icon={Wallet} title="Pay suppliers" onPress={() => go('/collections?side=supplier')} /> : null}
      </Row>
      <Chips value={tab} onChange={(k) => { setTab(k); setLimit(15); }} options={[
        { key: 'arrival', label: 'On the way', count: awaiting.length }, { key: 'pending', label: 'Waiting approval', count: pending.length },
        { key: 'approved', label: 'Open orders', count: approved.length }, { key: 'history', label: 'All orders', count: pos.length },
      ]} />
      <Group empty={empty(filtered)}>
        {tab === 'arrival' ? awaiting.slice(0, limit).map((d) => <DealRow key={d.id} s={s} d={d} />)
          : tab === 'pending' ? pending.slice(0, limit).map((d) => <DealRow key={d.id} s={s} d={d} />)
          : (tab === 'approved' ? approved : pos).slice(0, limit).map(renderDoc)}
      </Group>
      {n > limit ? <Button small kind="ghost" title={`Show more · ${n - limit}`} onPress={() => setLimit(limit + 30)} /> : null}
    </>
  );
}
