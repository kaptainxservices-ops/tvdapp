/**
 * Website Mercer, in full: matches (a buyer who wants stock paired with a supplier who has it), every supplier offer
 * against what you usually pay, what buyers will want next month, and the matches you already turned into deals.
 */
import { useLocalSearchParams } from 'expo-router';
import { ArrowRight, Check, TrendingDown, TrendingUp } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';

import { ProductArt } from '@/components/common';
import { toast } from '@/components/overlay';
import { averageCost, demandForecast } from '@/ai/engine';
import { MERCER_MATCHES, type MercerMatch } from '@/data/mercer';
import { OFFERS } from '@/data/seed';
import { compact, date, money } from '@/lib/format';
import { canSeeCost, canSeeProfit, creditRows, dealValue, partyName, productById, salesHistory, stockRows, visibleClients, visibleDeals } from '@/store/selectors';
import { useApp } from '@/store/store';
import { useAssistContext, short } from '../assist';
import { Ring } from '../charts';
import { Avatar, Btn, Card, Cell, Chips, Empty, go, Grid, Hero, KV, Page, Pill, SearchField, Segmented, Status, Table, type Col } from '../ui';
import { dealWhat } from './deals';

const cur = (m: MercerMatch) => (m.company === 'NL' ? 'EUR' : 'GBP');
const importHref = (m: MercerMatch) => `/deal/new?type=b2b&mercer=1&client=${m.client}&supplier=${m.supplier}&product=${m.product}&qty=${m.qty}&buy=${m.buy}&sell=${m.sell}&company=${m.company}`;
const profitOf = (m: MercerMatch) => (m.sell - m.buy) * m.qty;
const hidden = new Set<string>();

type Tab = 'matches' | 'offers' | 'demand' | 'imported';

export default function Mercer() {
  const s = useApp();
  useAssistContext({ page: 'mercer' });
  const p = useLocalSearchParams<{ m?: string; tab?: Tab }>();
  const [tab, setTab] = useState<Tab>(p.tab ?? 'matches');
  const [, force] = useState(0);
  const profitOk = canSeeProfit(s);
  const used = new Set(s.deals.filter((d) => d.source === 'mercer').map((d) => `${d.clientId}-${d.lines[0]?.productId}-${d.lines[0]?.qty}`));
  const mine = new Set(visibleClients(s).map((c) => c.id));
  const open = MERCER_MATCHES.filter((m) => mine.has(m.client) && !used.has(`${m.client}-${m.product}-${m.qty}`) && !hidden.has(m.id) && (s.scope === 'ALL' || m.company === s.scope));
  const imported = visibleDeals(s).filter((d) => d.source === 'mercer');
  const offers = OFFERS;
  const total = open.reduce((a, m) => a + profitOf(m), 0);
  const sales = open.reduce((a, m) => a + m.sell * m.qty, 0);

  return (
    <Page title="Mercer" sub="Buyers who want stock, matched with suppliers who have it">
      <Hero swatch="dusk" style={{ padding: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 28, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 260 }}>
            <div className="w-cap" style={{ fontFamily: 'Inter_500Medium', letterSpacing: 0.4 }}>OPEN MATCHES</div>
            <div style={{ fontFamily: 'Inter_300Light', fontSize: 24, lineHeight: '32px', letterSpacing: -0.6, marginTop: 6, maxWidth: 560 }}>
              {open.length ? `${open.length} buyers are asking for stock that a supplier can ship now${profitOk ? `, worth ${compact(total)} in profit` : ''}.` : 'No open matches right now. New ones appear as Mercer finds them.'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <div className="w-hero-tile" style={{ minWidth: 120 }}><div className="w-cap">Matches</div><div style={{ fontFamily: 'Inter_300Light', fontSize: 26 }}>{open.length}</div></div>
            <div className="w-hero-tile" style={{ minWidth: 120 }}><div className="w-cap">{profitOk ? 'Possible profit' : 'Possible sales'}</div><div style={{ fontFamily: 'Inter_300Light', fontSize: 26 }}>{compact(profitOk ? total : sales)}</div></div>
            <div className="w-hero-tile" style={{ minWidth: 120 }}><div className="w-cap">Turned into deals</div><div style={{ fontFamily: 'Inter_300Light', fontSize: 26 }}>{imported.length}</div></div>
          </div>
        </div>
      </Hero>
      <Chips value={tab} onChange={setTab} items={[
        { key: 'matches', label: 'Matches', count: open.length },
        { key: 'offers', label: 'Supplier offers', count: offers.length },
        { key: 'demand', label: 'Buyer demand' },
        { key: 'imported', label: 'Turned into deals', count: imported.length },
      ] as const} />
      {tab === 'matches' ? <Matches list={open} initial={p.m} onHide={(id) => { hidden.add(id); force((n) => n + 1); toast('Match hidden'); }} /> : null}
      {tab === 'offers' ? <Offers /> : null}
      {tab === 'demand' ? <Demand /> : null}
      {tab === 'imported' ? (
        <Table rows={imported} rowKey={(d) => d.id} onRow={(d) => go(`/deal/${d.id}`)} empty="No Mercer matches turned into deals yet" cols={[
          { key: 'd', header: 'Deal', w: 'minmax(0,2fr)', render: (d) => <Cell left={<Avatar name={partyName(s, d.clientId)} size={34} />} main={partyName(s, d.clientId)} sub={`${d.ref} · ${dealWhat(s, d)}`} /> },
          { key: 'sup', header: 'Supplier', w: 'minmax(0,1.3fr)', render: (d) => <span className="w-small w-ell">{partyName(s, d.supplierId)}</span> },
          { key: 'v', header: 'Value', w: 120, align: 'right', render: (d) => <span className="w-strong">{money(dealValue(d), d.currency)}</span> },
          { key: 'st', header: 'Status', w: 150, render: (d) => <Status s={d.status} /> },
          { key: 'at', header: 'Started', w: 90, align: 'right', render: (d) => <span className="w-small">{date(d.createdAt)}</span> },
        ]} />
      ) : null}
    </Page>
  );
}

function Matches({ list, initial, onHide }: { list: MercerMatch[]; initial?: string; onHide: (id: string) => void }) {
  const s = useApp();
  const profitOk = canSeeProfit(s);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<'profit' | 'score' | 'size'>('profit');
  const words = q.trim().toLowerCase();
  const rows = useMemo(() => list
    .filter((m) => !words || [partyName(s, m.client), partyName(s, m.supplier), productById(s, m.product).model, m.offer].join(' ').toLowerCase().includes(words))
    .sort((a, b) => (sort === 'profit' ? profitOf(b) - profitOf(a) : sort === 'score' ? b.score - a.score : b.qty * b.sell - a.qty * a.sell)), [list, words, sort, s]);
  const [sel, setSel] = useState<string | undefined>(initial);
  useEffect(() => { if (initial) setSel(initial); }, [initial]);
  const m = rows.find((x) => x.id === sel) ?? rows[0];
  if (!list.length) return <Card><Empty title="No open matches" sub="Every match has been turned into a deal or hidden. New ones appear as Mercer finds them." /></Card>;
  return (
    <Grid cols="minmax(0,1fr) minmax(0,440px)">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <SearchField value={q} onChange={setQ} placeholder="Search buyer, supplier or product" width={280} />
          <div style={{ flex: 1 }} />
          <Segmented items={[{ key: 'profit', label: profitOk ? 'Most profit' : 'Biggest' }, { key: 'score', label: 'Best match' }, ...(profitOk ? [{ key: 'size' as const, label: 'Biggest' }] : [])]} value={sort} onChange={setSort} />
        </div>
        <div className="w-card" style={{ padding: 6 }}>
          <div className="w-list">
            {rows.map((x) => {
              const pr = productById(s, x.product);
              return (
                <div key={x.id} className={`w-row click${m?.id === x.id ? ' sel' : ''}`} onClick={() => setSel(x.id)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') setSel(x.id); }}>
                  <ProductArt product={pr} size={44} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="w-strong w-ell">{x.qty} × {pr.model}</div>
                    <div className="w-small w-ell">{partyName(s, x.client)} <span style={{ color: 'var(--text3)' }}>from</span> {partyName(s, x.supplier)}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="w-strong" style={{ color: profitOk ? 'var(--good)' : undefined }}>{profitOk ? `+${compact(profitOf(x))}` : compact(x.sell * x.qty)}</div>
                    <div className="w-cap">{profitOk ? `${(((x.sell - x.buy) / x.sell) * 100).toFixed(1)}% margin` : `TVD ${x.company}`}</div>
                  </div>
                  <Ring value={x.score / 100} size={40} stroke={4} color="var(--accent)" track="var(--surfaceAlt)"><span style={{ fontSize: 11.5, fontFamily: 'Inter_500Medium' }}>{x.score}</span></Ring>
                </div>
              );
            })}
            {!rows.length ? <div className="w-small" style={{ padding: 24, textAlign: 'center' }}>Nothing matches that search</div> : null}
          </div>
        </div>
      </div>
      {m ? <MatchDetail key={m.id} m={m} onHide={() => onHide(m.id)} /> : <div />}
    </Grid>
  );
}

function MatchDetail({ m, onHide }: { m: MercerMatch; onHide: () => void }) {
  const s = useApp();
  const profitOk = canSeeProfit(s);
  const costOk = canSeeCost(s);
  const pr = productById(s, m.product);
  const buyer = s.parties.find((x) => x.id === m.client);
  const seller = s.parties.find((x) => x.id === m.supplier);
  const credit = creditRows({ ...s, role: 'owner' }, 'ALL').find((r) => r.client.id === m.client);
  const paid = salesHistory(s, m.product).filter((h) => h.clientId === m.client);
  const avg = averageCost(s, m.product);
  const others = OFFERS.filter((o) => o.productId === m.product && o.supplierId !== m.supplier).sort((a, b) => a.price - b.price);
  const free = stockRows(s, m.company).find((r) => r.product.id === m.product)?.available ?? 0;
  const why = [
    paid.length ? `${buyer?.name.split(' ')[0]} has bought ${pr.model} ${paid.length} ${paid.length === 1 ? 'time' : 'times'} before, last at £${paid[0].price}.` : `${buyer?.name.split(' ')[0]} buys similar models from you.`,
    costOk ? (m.buy < avg ? `£${Math.round(avg - m.buy)} a unit below what you usually pay (£${Math.round(avg)}).` : `Close to what you usually pay (£${Math.round(avg)}).`) : null,
    seller ? `${seller.name.split(' ')[0]} ships on time ${seller.onTimePct}% of the time.` : null,
    free < m.qty ? `You only have ${free} free in ${m.company}, so buying back-to-back avoids a stock gap.` : `You also have ${free} in stock if the supplier falls through.`,
  ].filter(Boolean) as string[];
  return (
    <div style={{ position: 'sticky', top: 0, display: 'flex', flexDirection: 'column', gap: 14 }} className="w-in">
      <Hero swatch="slate" style={{ padding: 22 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ background: 'rgba(255,255,255,.9)', borderRadius: 16, padding: 4 }}><ProductArt product={pr} size={48} /></div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="w-cap">{m.id} · TVD {m.company}</div>
            <div style={{ fontSize: 20, letterSpacing: -0.5 }} className="w-ell">{m.qty} × {pr.brand} {pr.model}</div>
          </div>
        </div>
        <div className="w-display" style={{ fontSize: 44, lineHeight: '50px', marginTop: 16 }}>{profitOk ? `+${money(profitOf(m), cur(m))}` : money(m.sell * m.qty, cur(m))}</div>
        <div className="w-small">{profitOk ? 'Profit if you take it' : 'Sale value'}</div>
        <div style={{ display: 'grid', gridTemplateColumns: costOk ? '1fr 1fr 1fr' : '1fr', gap: 8, marginTop: 16 }}>
          {costOk ? <div className="w-hero-tile"><div className="w-cap">Buy each</div><div style={{ fontSize: 17 }}>{money(m.buy, cur(m))}</div></div> : null}
          <div className="w-hero-tile"><div className="w-cap">Sell each</div><div style={{ fontSize: 17 }}>{money(m.sell, cur(m))}</div></div>
          {costOk ? <div className="w-hero-tile"><div className="w-cap">Margin</div><div style={{ fontSize: 17 }}>{(((m.sell - m.buy) / m.sell) * 100).toFixed(1)}%</div></div> : null}
        </div>
        <div style={{ marginTop: 12 }}><Pill onHero>{m.offer}</Pill></div>
      </Hero>
      <Card pad={18}>
        <div className="w-strong" style={{ marginBottom: 10 }}>Why it is a good match</div>
        {why.map((w) => <div key={w} className="w-small" style={{ display: 'flex', gap: 10, padding: '5px 0', color: 'var(--text)' }}><Check size={15} color="var(--good)" style={{ flexShrink: 0, marginTop: 2 }} />{w}</div>)}
      </Card>
      <Card pad={18}>
        <KV rows={[
          ['Buyer', <button key="b" type="button" onClick={() => go(`/client/${m.client}`)} className="w-strong" style={{ color: 'var(--accent)' }}>{buyer?.name}</button>],
          ['Their account', credit?.overdue ? <Pill key="c" tone="bad">{compact(credit.overdue)} overdue</Pill> : credit?.owed ? <span key="c" className="w-small">{compact(credit.owed)} owed, on time</span> : <Pill key="c" tone="good">Nothing owed</Pill>],
          ['Supplier', <button key="s" type="button" onClick={() => go(`/client/${m.supplier}`)} className="w-strong" style={{ color: 'var(--accent)' }}>{seller?.name}</button>],
          ...(costOk && others[0] ? [['Next best offer', <span key="o" className="w-small">{partyName(s, others[0].supplierId)} at £{others[0].price}</span>] as [string, React.ReactNode]] : []),
        ]} />
      </Card>
      <div style={{ display: 'flex', gap: 10 }}>
        <Btn kind="ghost" onClick={onHide}>Not now</Btn>
        <div style={{ flex: 1 }} />
        <Btn kind="primary" icon={ArrowRight} onClick={() => go(importHref(m))}>Turn into a deal</Btn>
      </div>
    </div>
  );
}

function Offers() {
  const s = useApp();
  const costOk = canSeeCost(s);
  type O = (typeof OFFERS)[number] & { avg: number; delta: number };
  const rows: O[] = OFFERS.map((o) => { const avg = averageCost(s, o.productId); return { ...o, avg, delta: o.price - avg }; });
  const cols: Col<O>[] = [
    { key: 'p', header: 'Product', w: 'minmax(0,1.6fr)', sort: (o) => productById(s, o.productId).model, render: (o) => { const pr = productById(s, o.productId); return <Cell left={<ProductArt product={pr} size={36} />} main={`${pr.brand} ${pr.model}`} sub={`${pr.storage} · ${pr.colour}`} />; } },
    { key: 's', header: 'Supplier', w: 'minmax(0,1.3fr)', sort: (o) => partyName(s, o.supplierId), render: (o) => { const sup = s.parties.find((x) => x.id === o.supplierId); return <Cell main={sup?.name ?? '—'} sub={sup ? `${sup.onTimePct}% on time · ${sup.country}` : undefined} />; } },
    { key: 'q', header: 'Units', w: 80, align: 'right', sort: (o) => o.qty, render: (o) => <span className="w-small">{o.qty}</span> },
    { key: 'pr', header: 'Price', w: 90, align: 'right', sort: (o) => o.price, render: (o) => <span className="w-strong">£{o.price}</span> },
    ...(costOk ? [{ key: 'd', header: 'Against usual', w: 140, align: 'right' as const, sort: (o: O) => o.delta, render: (o: O) => <Pill tone={o.delta < -1 ? 'good' : o.delta > 1 ? 'bad' : 'neutral'}>{o.delta < -1 ? `£${Math.round(-o.delta)} cheaper` : o.delta > 1 ? `£${Math.round(o.delta)} dearer` : 'Same'}</Pill> }] : []),
    { key: 'at', header: 'Offered', w: 84, align: 'right', sort: (o) => o.at, render: (o) => <span className="w-small">{date(o.at)}</span> },
    { key: 'go', header: '', w: 90, align: 'right', render: (o) => <Btn size="xs" kind="secondary" onClick={(e) => { e.stopPropagation(); go(`/deal/new?type=buy&supplier=${o.supplierId}&product=${o.productId}&buy=${o.price}&qty=${Math.min(100, o.qty)}`); }}>Buy</Btn> },
  ];
  return <Table cols={cols} rows={rows} rowKey={(o) => `${o.productId}-${o.supplierId}`} initialSort={costOk ? { key: 'd', dir: 'asc' } : undefined} />;
}

function Demand() {
  const s = useApp();
  const rows = demandForecast(s).filter((d) => d.next30 > 0).slice(0, 12).map((d) => {
    const st = stockRows(s, 'ALL').find((r) => r.product.id === d.product.id);
    const have = (st?.available ?? 0) + (st?.transit ?? 0);
    const best = OFFERS.filter((o) => o.productId === d.product.id).sort((a, b) => a.price - b.price)[0];
    const asking = MERCER_MATCHES.filter((m) => m.product === d.product.id);
    return { ...d, have, gap: Math.max(0, d.next30 - have), best, asking };
  });
  return (
    <Table rows={rows} rowKey={(r) => r.product.id} onRow={(r) => go(`/product/${r.product.id}`)} cols={[
      { key: 'p', header: 'Product', w: 'minmax(0,1.6fr)', render: (r) => <Cell left={<ProductArt product={r.product} size={36} />} main={`${r.product.brand} ${r.product.model}`} sub={r.asking.length ? `${r.asking.map((a) => short(partyName(s, a.client))).join(', ')} asking now` : r.product.storage} /> },
      { key: 'n', header: 'Next 30 days', w: 130, align: 'right', render: (r) => <div><div className="w-strong">{r.next30} units</div><div className="w-cap" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: r.trend >= 0 ? 'var(--good)' : 'var(--bad)' }}>{r.trend >= 0 ? <TrendingUp size={12} color="currentColor" /> : <TrendingDown size={12} color="currentColor" />}{Math.round(Math.abs(r.trend) * 100)}%</div></div> },
      { key: 'h', header: 'You have', w: 110, align: 'right', render: (r) => <span className="w-small">{r.have}</span> },
      { key: 'g', header: 'To buy', w: 100, align: 'right', render: (r) => r.gap ? <Pill tone="warn">{r.gap}</Pill> : <Pill tone="good">Covered</Pill> },
      { key: 'b', header: 'Best offer', w: 'minmax(0,1fr)', render: (r) => r.best ? <span className="w-small w-ell">£{r.best.price} · {partyName(s, r.best.supplierId)}</span> : <span className="w-cap">No offer</span> },
      { key: 'go', header: '', w: 90, align: 'right', render: (r) => r.gap && r.best ? <Btn size="xs" kind="secondary" onClick={(e) => { e.stopPropagation(); go(`/deal/new?type=buy&supplier=${r.best!.supplierId}&product=${r.product.id}&buy=${r.best!.price}&qty=${Math.ceil(r.gap / 10) * 10}`); }}>Buy {Math.ceil(r.gap / 10) * 10}</Btn> : null },
    ]} />
  );
}

