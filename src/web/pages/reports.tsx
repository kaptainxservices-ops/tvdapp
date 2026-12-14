/** Website reports: pick a report on the left, read it on the right: the headline, a chart of the biggest rows, then every row. */
import { useLocalSearchParams } from 'expo-router';
import { Download, FileSpreadsheet } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';

import { GROUPS, headline, META, REPORTS, rows as reportRows, type Report, type Row_ } from '@/app/reports';
import { confirm, toast } from '@/components/overlay';
import { canSeeBanks, canSeeProfit, me } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { useAssistContext } from '../assist';
import { Bars } from '../charts';
import { Badge, Btn, Card, cx, Empty, go, Grid, Page, SearchField, Segmented, Table } from '../ui';

const RANGES = [{ key: '30', label: '30 days' }, { key: '90', label: '90 days' }, { key: '365', label: '12 months' }, { key: 'all', label: 'All time' }] as const;

export default function Reports() {
  const s = useApp();
  useAssistContext({ page: 'reports' });
  const p = useLocalSearchParams<{ r?: string }>();
  const profitOk = canSeeProfit(s);
  const hidden: Report[] = [...(!profitOk ? ['Profit by deal', 'Profit by client', 'Profit by product', 'Monthly profit', 'Company comparison'] as Report[] : []), ...(!canSeeBanks(s) ? ['Bank ledger', 'Bank summary'] as Report[] : [])];
  const visible = REPORTS.filter((r) => !hidden.includes(r));
  const [open, setOpen] = useState<Report>(visible.includes(p.r as Report) ? (p.r as Report) : 'Sales by client');
  const [range, setRange] = useState<(typeof RANGES)[number]['key']>('365');
  const [q, setQ] = useState('');
  const data = useMemo(() => reportRows(s, open, { scope: s.scope, days: range === 'all' ? undefined : Number(range) }), [s, open, range]);
  if (s.role === 'employee') return <Page title="Reports"><Card><Empty title="Reports are for owners and admins" sub="Your own results are under My results." action={<Btn onClick={() => go(`/team/${me(s).id}`)}>My results</Btn>} /></Card></Page>;
  const m = META[open];
  const words = q.trim().toLowerCase();
  const shown = data.filter((r) => !words || `${r.label} ${r.sub ?? ''} ${r.note ?? ''}`.toLowerCase().includes(words));
  const exportAs = (kind: string) => confirm({ title: `Export to ${kind}?`, message: `${open} · ${data.length} rows with the current filters.`, confirm: 'Export', onConfirm: () => { act.logEvent(`Exported ${open}`, kind); toast(`${kind} ready (simulated)`); } });

  return (
    <Page title="Reports" sub={`${visible.length} reports · ${s.scope === 'ALL' ? 'both companies' : `TVD ${s.scope}`}`}>
      <Grid cols="260px minmax(0,1fr)" gap={24}>
        <div style={{ position: 'sticky', top: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {GROUPS.map((g) => {
            const list = visible.filter((r) => META[r].kind === g.k);
            if (!list.length) return null;
            return (
              <div key={g.k}>
                <div className="w-cap" style={{ padding: '0 12px 6px', fontFamily: 'Inter_500Medium' }}>{g.title}</div>
                {list.map((r) => (
                  <button key={r} type="button" onClick={() => { setOpen(r); setQ(''); }} className={cx('w-nav', open === r && 'on')} style={{ height: 38, fontSize: 13.5 }}>{r}</button>
                ))}
              </div>
            );
          })}
        </div>
        <div key={open} style={{ display: 'flex', flexDirection: 'column', gap: 18, minWidth: 0 }} className="w-fade">
          <Card pad={22}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <Badge icon={m.icon} swatch={m.swatch} size={46} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="w-section">{open}</div>
                <div className="w-cap">{m.sub}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="w-figure">{headline(open, data)}</div>
                <div className="w-cap">{data.length} {m.noun}</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
              <Segmented items={RANGES} value={range} onChange={setRange} />
              <div style={{ flex: 1 }} />
              <Btn size="sm" kind="secondary" icon={FileSpreadsheet} onClick={() => exportAs('Excel')}>Excel</Btn>
              <Btn size="sm" kind="secondary" icon={Download} onClick={() => exportAs('PDF')}>PDF</Btn>
            </div>
          </Card>
          {m.share && data.length ? (
            <Card pad={22}>
              <div className="w-strong" style={{ marginBottom: 16 }}>Biggest {Math.min(8, data.length)}</div>
              <Bars rows={data.slice(0, 8).map((r) => ({ label: r.label, sub: r.sub, value: Math.max(0, r.value), display: r.display }))} onPick={(label) => { const r = data.find((x) => x.label === label); if (r?.route) go(r.route); }} />
            </Card>
          ) : null}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="w-strong" style={{ flex: 1 }}>Every row</div>
            <SearchField value={q} onChange={setQ} placeholder={`Search ${m.noun}`} width={240} />
          </div>
          <Table<Row_> rows={shown} rowKey={(r) => r.label + (r.sub ?? '') + r.display} onRow={(r) => (r.route ? go(r.route) : undefined)} page={15} empty="Nothing in this period" cols={[
            { key: 'l', header: m.noun.charAt(0).toUpperCase() + m.noun.slice(1), w: 'minmax(0,2fr)', sort: (r) => r.label, render: (r) => <div style={{ minWidth: 0 }}><div className="w-strong w-ell">{r.label}</div>{r.sub ? <div className="w-cap w-ell">{r.sub}</div> : null}</div> },
            { key: 'n', header: '', w: 'minmax(0,1fr)', render: (r) => <span className="w-small w-ell">{r.note ?? ''}</span> },
            ...(m.share ? [{ key: 'sh', header: 'Share', w: 90, align: 'right' as const, sort: (r: Row_) => r.value, render: (r: Row_) => { const t = data.reduce((a, x) => a + Math.max(0, x.value), 0); return <span className="w-small">{t ? `${Math.round((Math.max(0, r.value) / t) * 100)}%` : '—'}</span>; } }] : []),
            { key: 'v', header: 'Value', w: 140, align: 'right', sort: (r) => r.value, render: (r) => <span className="w-strong">{r.display}</span> },
          ]} />
        </div>
      </Grid>
    </Page>
  );
}
