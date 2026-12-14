/** Website deals: one list with clear filters, or a board by phase. Clicking a deal opens its page. */
import { useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';

import { DEAL_LABEL } from '@/components/common';
import { STAGE_LABEL, STAGES } from '@/data/seed';
import type { Deal, StageKey } from '@/data/types';
import { compact, date, money, toGBP } from '@/lib/format';
import { canSeeProfit, dealMargin, dealProfit, dealTitle, dealUnits, dealValue, partyName, productById, userById, visibleDeals } from '@/store/selectors';
import type { AppState } from '@/data/types';
import { nextStage, useApp } from '@/store/store';
import { useAssistContext } from '../assist';
import { Avatar, Card, Cell, Chips, go, Page, Pill, SearchField, Segmented, Status, Steps, Table, type Col } from '../ui';

/** What is traded, in a few words: "130 × Galaxy A56 5G +1". */
export const dealWhat = (s: AppState, d: Deal) => d.lines.length ? `${dealUnits(d)} × ${productById(s, d.lines[0].productId).model}${d.lines.length > 1 ? ` +${d.lines.length - 1}` : ''}` : 'No products yet';

type Tab = 'all' | 'pending' | 'active' | 'completed' | 'cancelled';
type Kind = 'any' | Deal['type'];

const PHASE: { key: string; title: string; stages: StageKey[] }[] = [
  { key: 'paper', title: 'Paperwork', stages: ['check', 'deposit', 'po', 'supplierInvoice', 'proforma', 'buyerPO'] },
  { key: 'pay', title: 'Payments', stages: ['advance', 'payment', 'supplierPayment'] },
  { key: 'ship', title: 'Shipping', stages: ['prealert', 'arrival', 'shipAlert', 'shipping', 'awb'] },
  { key: 'close', title: 'Invoice and close', stages: ['invoice', 'complete'] },
];

export default function Deals() {
  const s = useApp();
  useAssistContext({ page: 'deals' });
  const p = useLocalSearchParams<{ tab?: Tab }>();
  const [tab, setTab] = useState<Tab>(p.tab ?? 'active');
  const [kind, setKind] = useState<Kind>('any');
  const [view, setView] = useState<'list' | 'board'>('list');
  const [q, setQ] = useState('');
  const profitOk = canSeeProfit(s);
  const all = visibleDeals(s);
  const count = (t: Tab) => all.filter((d) => t === 'all' || d.status === t).length;
  const words = q.trim().toLowerCase();
  const rows = useMemo(() => all
    .filter((d) => (tab === 'all' ? d.status !== 'draft' : d.status === tab) && (kind === 'any' || d.type === kind))
    .filter((d) => !words || `${d.ref} ${dealTitle(s, d)} ${partyName(s, d.clientId)} ${partyName(s, d.supplierId)}`.toLowerCase().includes(words))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [all, tab, kind, words, s]);
  const active = all.filter((d) => d.status === 'active');
  const activeValue = active.reduce((a, d) => a + toGBP(dealValue(d), d.currency), 0);

  const cols: Col<Deal>[] = [
    { key: 'deal', header: 'Deal', w: 'minmax(0,2.2fr)', sort: (d) => partyName(s, d.clientId ?? d.supplierId), render: (d) => <Cell left={<Avatar name={partyName(s, d.clientId ?? d.supplierId)} size={36} />} main={partyName(s, d.clientId ?? d.supplierId)} sub={`${d.ref} · ${dealWhat(s, d)}`} /> },
    { key: 'type', header: 'Type', w: 120, sort: (d) => d.type, render: (d) => <span className="w-small">{DEAL_LABEL[d.type]} · {d.company}</span> },
    { key: 'progress', header: 'Progress', w: 'minmax(0,1.3fr)', sort: (d) => STAGES[d.type].filter((k) => d.done[k]).length / STAGES[d.type].length, render: (d) => {
      const n = nextStage(d); const st = STAGES[d.type];
      return <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><Steps done={st.filter((k) => d.done[k]).length} total={st.length} tone={d.status === 'completed' ? 'good' : 'accent'} /><span className="w-cap w-ell">{d.status === 'active' && n ? `Next: ${STAGE_LABEL[n].title}` : d.status === 'completed' ? 'Closed' : d.status === 'pending' ? 'Waiting for approval' : '—'}</span></div>;
    } },
    { key: 'value', header: 'Value', w: 120, align: 'right', sort: (d) => toGBP(dealValue(d), d.currency), render: (d) => <span className="w-strong">{money(dealValue(d), d.currency)}</span> },
    ...(profitOk ? [{ key: 'margin', header: 'Profit', w: 110, align: 'right' as const, sort: (d: Deal) => toGBP(dealProfit(d), d.currency), render: (d: Deal) => d.type === 'buy' ? <span className="w-cap">—</span> : <div><div className="w-strong" style={{ color: 'var(--good)' }}>{compact(dealProfit(d))}</div><div className="w-cap">{dealMargin(d).toFixed(1)}%</div></div> }] : []),
    { key: 'status', header: 'Status', w: 150, sort: (d) => d.status, render: (d) => <Status s={d.status} /> },
    { key: 'date', header: 'Started', w: 92, align: 'right', sort: (d) => d.createdAt, render: (d) => <span className="w-small">{date(d.createdAt)}</span> },
  ];

  return (
    <Page title="Deals" sub={`${active.length} in progress · ${compact(activeValue)}`}
      actions={<Segmented items={[{ key: 'list', label: 'List' }, { key: 'board', label: 'Board' }] as const} value={view} onChange={setView} />}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        {view === 'list' ? (
          <Chips value={tab} onChange={setTab} items={[
            { key: 'active', label: 'In progress', count: count('active') },
            { key: 'pending', label: 'Waiting approval', count: count('pending') },
            { key: 'completed', label: 'Done', count: count('completed') },
            { key: 'cancelled', label: 'Cancelled' },
            { key: 'all', label: 'All' },
          ] as const} />
        ) : null}
        <div style={{ flex: 1 }} />
        <Segmented items={[{ key: 'any', label: 'All types' }, { key: 'sell', label: 'Selling' }, { key: 'buy', label: 'Buying' }, { key: 'b2b', label: 'Back-to-back' }] as const} value={kind} onChange={setKind} />
        <SearchField value={q} onChange={setQ} placeholder="Search deals" width={240} />
      </div>
      {view === 'list'
        ? <Table cols={cols} rows={rows} rowKey={(d) => d.id} onRow={(d) => go(`/deal/${d.id}`)} empty="No deals match" />
        : <Board deals={all.filter((d) => (kind === 'any' || d.type === kind) && (!words || `${d.ref} ${dealTitle(s, d)}`.toLowerCase().includes(words)))} />}
    </Page>
  );
}

function Board({ deals }: { deals: Deal[] }) {
  const s = useApp();
  const pending = deals.filter((d) => d.status === 'pending');
  const active = deals.filter((d) => d.status === 'active');
  const cols = [
    { key: 'pending', title: 'Waiting approval', list: pending },
    ...PHASE.map((ph) => ({ key: ph.key, title: ph.title, list: active.filter((d) => { const n = nextStage(d); return n ? ph.stages.includes(n) : ph.key === 'close'; }) })),
  ];
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols.length}, minmax(220px, 1fr))`, gap: 14, overflowX: 'auto', paddingBottom: 6 }} className="w-scroll">
      {cols.map((c) => (
        <div key={c.key} style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 6px' }}>
            <span className="w-strong">{c.title}</span>
            <span className="w-cap">{c.list.length} · {compact(c.list.reduce((a, d) => a + toGBP(dealValue(d), d.currency), 0))}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, background: 'var(--hover)', borderRadius: 24, padding: 8, minHeight: 200 }}>
            {c.list.map((d, i) => {
              const st = STAGES[d.type]; const n = nextStage(d);
              return (
                <Card key={d.id} pad={14} onClick={() => go(`/deal/${d.id}`)} className="w-rise" style={{ borderRadius: 20, animationDelay: `${i * 40}ms` }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Avatar name={partyName(s, d.clientId ?? d.supplierId)} size={30} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="w-strong w-ell" style={{ fontSize: 13.5 }}>{partyName(s, d.clientId ?? d.supplierId)}</div>
                      <div className="w-cap w-ell">{d.ref}</div>
                    </div>
                  </div>
                  <div className="w-small w-ell" style={{ marginTop: 10 }}>{dealWhat(s, d)}</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '8px 0' }}>
                    <span className="w-strong">{money(dealValue(d), d.currency)}</span>
                    <Pill>{DEAL_LABEL[d.type]}</Pill>
                  </div>
                  <Steps done={st.filter((k) => d.done[k]).length} total={st.length} />
                  <div className="w-cap w-ell" style={{ marginTop: 6 }}>{d.status === 'pending' ? `By ${userById(s, d.employeeId)?.name.split(' ')[0] ?? '—'}` : n ? `Next: ${STAGE_LABEL[n].title}` : 'Ready to close'}</div>
                </Card>
              );
            })}
            {!c.list.length ? <div className="w-cap" style={{ textAlign: 'center', padding: 24 }}>Nothing here</div> : null}
          </div>
        </div>
      ))}
    </div>
  );
}
