/** Website stock: what is on the shelf, what is running low, what is sitting too long. Click a model for its history and stock actions. */
import React, { useMemo, useState } from 'react';

import { ProductArt } from '@/components/common';
import { OFFERS } from '@/data/seed';
import { compact, money } from '@/lib/format';
import { canSeeCost, partyName, stockRows, stockTotals, type StockRow } from '@/store/selectors';
import { useApp } from '@/store/store';
import { useAssistContext, short } from '../assist';
import { Donut } from '../charts';
import { Btn, Card, Cell, Chips, go, Grid, Page, Pill, SearchField, Stat, Table, type Col } from '../ui';

type Filter = 'all' | 'low' | 'slow' | 'transit';
const PALETTE = ['#2F5D8A', '#5C6E80', '#8FB6DA', '#BCD8F0', '#9C8758', '#5F8370'];

export default function Stock() {
  const s = useApp();
  useAssistContext({ page: 'stock' });
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const costOk = canSeeCost(s);
  const all = useMemo(() => stockRows(s), [s]);
  const t = stockTotals(all);
  const words = q.trim().toLowerCase();
  const rows = all.filter((r) => (filter === 'all' || (filter === 'low' && r.low) || (filter === 'slow' && r.slow) || (filter === 'transit' && r.transit > 0))
    && (!words || `${r.product.brand} ${r.product.model} ${r.product.storage} ${r.product.colour}`.toLowerCase().includes(words)));
  const byBrand = useMemo(() => {
    const m = new Map<string, number>();
    all.forEach((r) => m.set(r.product.brand, (m.get(r.product.brand) ?? 0) + r.value));
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([label, value], i) => ({ label, value, color: PALETTE[i] }));
  }, [all]);

  const cols: Col<StockRow>[] = [
    { key: 'p', header: 'Model', w: 'minmax(0,2fr)', sort: (r) => r.product.model, render: (r) => <Cell left={<ProductArt product={r.product} size={38} />} main={`${r.product.brand} ${r.product.model}`} sub={`${r.product.storage} · ${r.product.colour}`} /> },
    { key: 'a', header: 'Free', w: 80, align: 'right', sort: (r) => r.available, render: (r) => <span className="w-strong" style={{ color: r.low ? 'var(--warn)' : undefined }}>{r.available}</span> },
    { key: 'r', header: 'Reserved', w: 90, align: 'right', sort: (r) => r.reserved, render: (r) => <span className="w-small">{r.reserved || '—'}</span> },
    { key: 't', header: 'Arriving', w: 90, align: 'right', sort: (r) => r.transit, render: (r) => <span className="w-small">{r.transit || '—'}</span> },
    { key: 's', header: 'Sold, 60 days', w: 110, align: 'right', sort: (r) => r.sold60, render: (r) => <span className="w-small">{r.sold60}</span> },
    ...(costOk ? [{ key: 'v', header: 'Value', w: 100, align: 'right' as const, sort: (r: StockRow) => r.value, render: (r: StockRow) => <span className="w-strong">{compact(r.value)}</span> }] : []),
    { key: 'age', header: 'Oldest', w: 90, align: 'right', sort: (r) => r.age, render: (r) => <span className="w-small" style={{ color: r.slow ? 'var(--bad)' : undefined }}>{r.qty ? `${r.age} days` : '—'}</span> },
    { key: 'st', header: '', w: 110, align: 'right', render: (r) => r.low ? <Pill tone="warn">Running low</Pill> : r.slow ? <Pill tone="bad">Slow</Pill> : <Pill tone="good">Healthy</Pill> },
  ];

  const low = all.filter((r) => r.low && r.sold60 > 0).sort((a, b) => b.sold60 - a.sold60).slice(0, 3);

  return (
    <Page title="Stock" sub={`${t.available.toLocaleString()} units free across ${all.filter((r) => r.qty).length} models`}>
      <Grid cols={costOk ? 'repeat(3, minmax(0,1fr)) minmax(0,1.3fr)' : 'repeat(3, minmax(0,1fr))'}>
        <Card><Stat label="On the shelf" value={t.qty.toLocaleString()} sub={`${t.reserved.toLocaleString()} reserved for deals`} /></Card>
        <Card lift onClick={() => setFilter('low')}><Stat label="Running low" value={t.low} tone={t.low ? 'warn' : undefined} sub="Below reorder level" /></Card>
        <Card lift onClick={() => setFilter('slow')}><Stat label="Sitting too long" value={t.slow} tone={t.slow ? 'bad' : undefined} sub="Older than 90 days" /></Card>
        {costOk ? (
          <Card pad={16}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <Donut parts={byBrand} size={96} stroke={10} center={compact(t.value)} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                <div className="w-cap" style={{ marginBottom: 2 }}>Stock value by brand</div>
                {byBrand.slice(0, 4).map((b) => <div key={b.label} className="w-small" style={{ display: 'flex', alignItems: 'center', gap: 7 }}><span style={{ width: 8, height: 8, borderRadius: 4, background: b.color }} /><span className="w-ell" style={{ flex: 1 }}>{b.label}</span><span>{compact(b.value)}</span></div>)}
              </div>
            </div>
          </Card>
        ) : null}
      </Grid>

      {low.length ? (
        <Card pad={18}>
          <div className="w-strong" style={{ marginBottom: 10 }}>Reorder soon</div>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${low.length}, minmax(0,1fr))`, gap: 12 }}>
            {low.map((r) => {
              const offer = OFFERS.filter((o) => o.productId === r.product.id).sort((a, b) => a.price - b.price)[0];
              return (
                <div key={r.product.id} style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'var(--surfaceAlt)', borderRadius: 18, padding: 12 }}>
                  <ProductArt product={r.product} size={40} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="w-strong w-ell">{r.product.model}</div>
                    <div className="w-cap w-ell">{r.available} free · {r.sold60} sold in 60 days{offer && costOk ? ` · ${money(offer.price)} from ${short(partyName(s, offer.supplierId))}` : ''}</div>
                  </div>
                  <Btn size="xs" kind="secondary" onClick={() => go(offer ? `/deal/new?type=buy&supplier=${offer.supplierId}&product=${r.product.id}&buy=${offer.price}&qty=50` : '/deal/new?type=buy')}>Reorder</Btn>
                </div>
              );
            })}
          </div>
        </Card>
      ) : null}

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <Chips value={filter} onChange={setFilter} items={[
          { key: 'all', label: 'All models', count: all.length },
          { key: 'low', label: 'Running low', count: t.low },
          { key: 'slow', label: 'Slow', count: t.slow },
          { key: 'transit', label: 'Arriving', count: all.filter((r) => r.transit > 0).length },
        ] as const} />
        <div style={{ flex: 1 }} />
        <SearchField value={q} onChange={setQ} placeholder="Search models" width={240} />
      </div>
      <Table cols={cols} rows={rows} rowKey={(r) => r.product.id} onRow={(r) => go(`/product/${r.product.id}`)} initialSort={{ key: costOk ? 'v' : 'a', dir: 'desc' }} page={20} />
    </Page>
  );
}
