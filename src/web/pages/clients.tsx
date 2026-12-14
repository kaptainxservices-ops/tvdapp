/** Website clients and suppliers: who they are, what they buy, what they owe. Click one for the full account. */
import React, { useMemo, useState } from 'react';

import { compact, daysAgo, toGBP } from '@/lib/format';
import { creditRows, dealValue, supplierBalance, userById, visibleClients } from '@/store/selectors';
import { useApp } from '@/store/store';
import { useAssistContext } from '../assist';
import { Avatar, Cell, Chips, go, Page, Pill, Progress, SearchField, Segmented, Table, type Col } from '../ui';
import type { Party } from '@/data/types';

type Filter = 'all' | 'owe' | 'late' | 'quiet';

export default function Clients() {
  const s = useApp();
  useAssistContext({ page: 'clients' });
  const [kind, setKind] = useState<'client' | 'supplier'>('client');
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const credit = useMemo(() => new Map(creditRows(s).map((r) => [r.client.id, r])), [s]);
  const stats = useMemo(() => {
    const m = new Map<string, { value: number; last?: string; count: number; weOwe: number }>();
    s.deals.filter((d) => d.status !== 'cancelled' && (s.scope === 'ALL' || d.company === s.scope)).forEach((d) => {
      for (const id of [d.clientId, d.supplierId]) {
        if (!id) continue;
        const r = m.get(id) ?? { value: 0, count: 0, weOwe: 0 };
        if (daysAgo(d.createdAt) <= 365) r.value += toGBP(dealValue(d), d.currency);
        r.count += 1;
        if (!r.last || d.createdAt > r.last) r.last = d.createdAt;
        if (id === d.supplierId) r.weOwe += toGBP(supplierBalance(s, d), d.currency);
        m.set(id, r);
      }
    });
    return m;
  }, [s]);
  const base = kind === 'client' ? visibleClients(s).filter((c) => s.scope === 'ALL' || c.company === s.scope) : s.parties.filter((p) => p.kind === 'supplier');
  const words = q.trim().toLowerCase();
  const rows = base.filter((p) => {
    const c = credit.get(p.id); const st = stats.get(p.id);
    if (filter === 'owe' && !c?.owed) return false;
    if (filter === 'late' && !c?.overdue) return false;
    if (filter === 'quiet' && (!st?.last || daysAgo(st.last) < 60)) return false;
    return !words || `${p.name} ${p.country} ${p.contact}`.toLowerCase().includes(words);
  });
  const owed = base.reduce((a, p) => a + (credit.get(p.id)?.owed ?? 0), 0);
  const late = base.filter((p) => credit.get(p.id)?.overdue).length;

  const clientCols: Col<Party>[] = [
    { key: 'n', header: 'Client', w: 'minmax(0,2fr)', sort: (p) => p.name, render: (p) => <Cell left={<Avatar name={p.name} size={36} />} main={p.name} sub={`${p.country} · TVD ${p.company}`} /> },
    { key: 'o', header: 'Looked after by', w: 'minmax(0,1fr)', sort: (p) => userById(s, p.ownerId)?.name ?? '', render: (p) => <span className="w-small w-ell">{userById(s, p.ownerId)?.name ?? '—'}</span> },
    { key: 'v', header: 'Bought, 12 months', w: 140, align: 'right', sort: (p) => stats.get(p.id)?.value ?? 0, render: (p) => <span className="w-strong">{compact(stats.get(p.id)?.value ?? 0)}</span> },
    { key: 'ow', header: 'Owes you', w: 120, align: 'right', sort: (p) => credit.get(p.id)?.owed ?? 0, render: (p) => { const c = credit.get(p.id); return c?.overdue ? <div><div className="w-strong" style={{ color: 'var(--bad)' }}>{compact(c.owed)}</div><div className="w-cap" style={{ color: 'var(--bad)' }}>{c.days} days late</div></div> : <span className="w-small">{c?.owed ? compact(c.owed) : '—'}</span>; } },
    { key: 'cr', header: 'Credit used', w: 140, sort: (p) => credit.get(p.id)?.used ?? 0, render: (p) => { const c = credit.get(p.id); if (!p.creditLimit) return <span className="w-cap">No limit</span>; const u = c?.used ?? 0; return <div><Progress value={u} tone={u > 0.9 ? 'bad' : u > 0.65 ? 'warn' : 'good'} /><div className="w-cap" style={{ marginTop: 4 }}>{Math.round(u * 100)}% of {compact(p.creditLimit)}</div></div>; } },
    { key: 'l', header: 'Last order', w: 110, align: 'right', sort: (p) => stats.get(p.id)?.last ?? '', render: (p) => { const l = stats.get(p.id)?.last; return l ? <span className="w-small" style={{ color: daysAgo(l) > 60 ? 'var(--warn)' : undefined }}>{daysAgo(l) <= 0 ? 'Today' : `${daysAgo(l)} days ago`}</span> : <span className="w-cap">Never</span>; } },
  ];
  const supplierCols: Col<Party>[] = [
    { key: 'n', header: 'Supplier', w: 'minmax(0,2fr)', sort: (p) => p.name, render: (p) => <Cell left={<Avatar name={p.name} size={36} />} main={p.name} sub={p.country} /> },
    { key: 'v', header: 'Bought from them, 12 months', w: 200, align: 'right', sort: (p) => stats.get(p.id)?.value ?? 0, render: (p) => <span className="w-strong">{compact(stats.get(p.id)?.value ?? 0)}</span> },
    { key: 'ow', header: 'You owe', w: 110, align: 'right', sort: (p) => stats.get(p.id)?.weOwe ?? 0, render: (p) => <span className="w-small">{stats.get(p.id)?.weOwe ? compact(stats.get(p.id)!.weOwe) : '—'}</span> },
    { key: 't', header: 'On time', w: 110, align: 'right', sort: (p) => p.onTimePct, render: (p) => <Pill tone={p.onTimePct >= 90 ? 'good' : p.onTimePct >= 80 ? 'warn' : 'bad'}>{p.onTimePct}%</Pill> },
    { key: 'r', header: 'Reliability', w: 140, sort: (p) => p.reliability, render: (p) => <div><Progress value={p.reliability / 100} tone={p.reliability >= 85 ? 'good' : p.reliability >= 75 ? 'warn' : 'bad'} /><div className="w-cap" style={{ marginTop: 4 }}>{p.reliability} / 100</div></div> },
    { key: 'l', header: 'Last order', w: 110, align: 'right', sort: (p) => stats.get(p.id)?.last ?? '', render: (p) => { const l = stats.get(p.id)?.last; return <span className="w-small">{l ? (daysAgo(l) <= 0 ? 'Today' : `${daysAgo(l)} days ago`) : 'Never'}</span>; } },
  ];

  return (
    <Page title={kind === 'client' ? 'Clients' : 'Suppliers'}
      sub={kind === 'client' ? `${base.length} clients · ${compact(owed)} owed to you${late ? ` · ${late} paying late` : ''}` : `${base.length} suppliers`}
      actions={<Segmented items={[{ key: 'client', label: 'Clients' }, { key: 'supplier', label: 'Suppliers' }] as const} value={kind} onChange={(k) => { setKind(k); setFilter('all'); }} />}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        {kind === 'client' ? (
          <Chips value={filter} onChange={setFilter} items={[
            { key: 'all', label: 'All', count: base.length },
            { key: 'owe', label: 'Owe you money', count: base.filter((p) => credit.get(p.id)?.owed).length },
            { key: 'late', label: 'Paying late', count: late },
            { key: 'quiet', label: 'Quiet for 60 days', count: base.filter((p) => { const l = stats.get(p.id)?.last; return l && daysAgo(l) >= 60; }).length },
          ] as const} />
        ) : null}
        <div style={{ flex: 1 }} />
        <SearchField value={q} onChange={setQ} placeholder={`Search ${kind === 'client' ? 'clients' : 'suppliers'}`} width={260} />
      </div>
      <Table cols={kind === 'client' ? clientCols : supplierCols} rows={rows} rowKey={(p) => p.id} onRow={(p) => go(`/client/${p.id}`)}
        initialSort={{ key: 'v', dir: 'desc' }} empty={`No ${kind === 'client' ? 'clients' : 'suppliers'} match`} />
      <div className="w-cap" style={{ textAlign: 'center' }}>Add a client or supplier from New at the top.</div>
    </Page>
  );
}
