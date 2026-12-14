/** Website product: how much you have and where, what you pay and charge for it, and every movement. */
import { useLocalSearchParams } from 'expo-router';
import { ArrowRightLeft, ChevronDown, Lock, PackageMinus, PackagePlus, SlidersHorizontal } from 'lucide-react-native';
import React, { useState } from 'react';

import { StockAction, TITLES, type Action } from '@/app/product/[id]';
import { ProductArt } from '@/components/common';
import { openSheet } from '@/components/overlay';
import { ago, date, daysAgo, monthName, TODAY } from '@/lib/format';
import { canSeeCost, myClientIds, partyName, priceHistory, productById, salesHistory, stockRows, userById } from '@/store/selectors';
import { useApp } from '@/store/store';
import { useAssistContext } from '../assist';
import { Legend, Trend } from '../charts';
import { Btn, Card, Empty, go, Grid, KV, List, Menu, Page, Pill, Progress, Row, Section } from '../ui';

export default function WebProduct() {
  const s = useApp();
  const { id } = useLocalSearchParams<{ id: string }>();
  useAssistContext({ page: 'product', id });
  const [allMoves, setAllMoves] = useState(false);
  const product = s.products.find((p) => p.id === id);
  if (!product) return <Page title="Not found" back={{ label: 'Stock', href: '/inventory' }}><Card><Empty title="This product no longer exists" /></Card></Page>;

  const p = productById(s, id);
  const row = stockRows(s, s.role === 'employee' ? 'ALL' : s.scope).find((r) => r.product.id === id)!;
  const lots = s.lots.filter((l) => l.productId === id && l.qty > 0);
  const cost = canSeeCost(s);
  const manage = s.role !== 'employee';
  const mine = myClientIds(s);
  const purchases = priceHistory(s, id);
  const sales = salesHistory(s, id).filter((x) => !mine || mine.has(x.clientId));
  const moves = s.movements.filter((m) => m.productId === id);
  const serials = Array.from({ length: 4 }, (_, i) => `35${String(2_900_000 + id.length * 7919 + i * 104_729)}${String(100000 + i * 3571)}`);
  const months = Array.from({ length: 8 }, (_, i) => new Date(Date.UTC(TODAY.getUTCFullYear(), TODAY.getUTCMonth() - (7 - i), 1)));
  const series = (list: { at: string; price: number }[], fallback: number) => {
    let last = list[list.length - 1]?.price ?? fallback;
    return months.map((m) => {
      const inMonth = list.filter((x) => x.at.startsWith(m.toISOString().slice(0, 7)));
      if (inMonth.length) last = Math.round(inMonth.reduce((a, x) => a + x.price, 0) / inMonth.length);
      return last;
    });
  };
  const open = (a: Action) => openSheet(TITLES[a], (close) => <StockAction productId={id} action={a} close={close} />, p.model);
  const lines = [
    { name: 'Sale price', color: 'var(--accent)', values: series(sales, p.price) },
    ...(cost ? [{ name: 'Purchase price', color: 'var(--info)', values: series(purchases, p.cost) }] : []),
  ];
  const biggest = Math.max(1, ...lots.map((l) => l.qty));

  return (
    <Page back={{ label: 'Stock', href: '/inventory' }} width={1280} title={p.model} sub={`${p.brand} · ${p.colour} · ${p.storage}`}
      actions={<>
        {manage ? (
          <Menu width={230} items={[
            { key: 'arrive', label: 'Stock arrival', icon: PackagePlus, onSelect: () => open('arrive') },
            { key: 'reserve', label: 'Reserve for a client', icon: Lock, onSelect: () => open('reserve') },
            { key: 'transfer', label: 'Move between warehouses', icon: ArrowRightLeft, onSelect: () => open('transfer') },
            { key: 'adjust', label: 'Adjust the count', icon: SlidersHorizontal, onSelect: () => open('adjust') },
            { key: 'writeoff', label: 'Write off', icon: PackageMinus, danger: true, divider: true, onSelect: () => open('writeoff') },
          ]} trigger={(on, toggle) => <Btn onClick={toggle}>Change stock <span style={{ display: 'flex', transform: on ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }}><ChevronDown size={15} /></span></Btn>} />
        ) : null}
        {manage ? <Btn onClick={() => go(`/purchases/check?product=${id}`)}>Buy more</Btn> : null}
        <Btn kind="primary" onClick={() => go(`/pi/new?product=${id}`)}>Sell</Btn>
      </>}>
      <Grid cols="minmax(0,1fr) 360px" gap={24}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22, minWidth: 0 }}>
          <div className="w-hero slate w-rise" style={{ padding: 26, display: 'flex', gap: 28, alignItems: 'center' }}>
            <div style={{ width: 170, height: 170, borderRadius: 85, background: 'rgba(255,255,255,.08)', border: '1px solid rgba(255,255,255,.14)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <ProductArt product={p} size={140} />
            </div>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <div className="w-cap">Free to sell</div>
                <div className="w-display">{row.available.toLocaleString()}<span className="w-small" style={{ marginLeft: 10, letterSpacing: 0 }}>units</span></div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 10 }}>
                <div className="w-hero-tile"><div className="w-cap">Reserved</div><div className="w-heading" style={{ color: '#fff' }}>{row.reserved}</div></div>
                <div className="w-hero-tile"><div className="w-cap">On the way</div><div className="w-heading" style={{ color: '#fff' }}>{row.transit}</div></div>
                <div className="w-hero-tile"><div className="w-cap">Oldest stock</div><div className="w-heading" style={{ color: '#fff' }}>{row.age} days</div></div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {row.low ? <Pill tone="bad" onHero>Below reorder level ({p.reorder})</Pill> : null}
                {row.slow ? <Pill tone="warn" onHero>Slow: over 90 days old</Pill> : null}
                <Pill onHero>Sold {row.sold60} in 60 days</Pill>
              </div>
            </div>
          </div>

          <Section title="Prices" sub="Average per month, in GBP" right={<Legend items={lines.map((l) => ({ label: l.name, color: l.color }))} />}>
            <Card><Trend labels={months.map((m) => monthName(m.getUTCMonth()))} lines={lines} fmt={(n) => `£${Math.round(n)}`} height={210} fit /></Card>
          </Section>

          <Grid cols={cost ? 'repeat(2, minmax(0,1fr))' : 'minmax(0,1fr)'}>
            {cost ? (
              <Section title="Bought from">
                <List empty="No purchases yet">
                  {purchases.slice(0, 6).map((x) => <Row key={x.docId} title={partyName(s, x.supplierId)} sub={`${x.ref} · ${date(x.at)} · ${x.qty} units`} value={`£${x.price}`} onClick={() => go(`/doc/${x.docId}`)} />)}
                </List>
              </Section>
            ) : null}
            <Section title="Sold to">
              <List empty="No sales yet">
                {sales.slice(0, 6).map((x) => <Row key={x.docId} title={partyName(s, x.clientId)} sub={`${x.ref} · ${date(x.at)} · ${x.qty} units`} value={`£${x.price}`} onClick={() => go(`/doc/${x.docId}`)} />)}
              </List>
            </Section>
          </Grid>

          <Section title="Movements" sub={`${moves.length} in total`} action={moves.length > 8 ? (allMoves ? 'Show fewer' : 'Show all') : undefined} onAction={() => setAllMoves(!allMoves)}>
            <Card style={{ display: 'flex', flexDirection: 'column' }}>
              {moves.length === 0 ? <div className="w-small">No movements yet.</div> : (allMoves ? moves : moves.slice(0, 8)).map((m, i, arr) => {
                const doc = s.docs.find((d) => d.ref === m.ref);
                const href = m.dealId ? `/deal/${m.dealId}` : doc ? `/doc/${doc.id}` : undefined;
                const color = m.qty > 0 ? 'var(--good)' : m.type === 'writeoff' ? 'var(--bad)' : 'var(--accent)';
                return (
                  <div key={m.id} className="w-fade" style={{ display: 'flex', gap: 14 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <span style={{ width: 10, height: 10, borderRadius: 5, background: color, marginTop: 5 }} />
                      {i < arr.length - 1 ? <span style={{ flex: 1, width: 1.5, background: 'var(--line)' }} /> : null}
                    </div>
                    <div style={{ flex: 1, paddingBottom: 14, display: 'flex', gap: 12, minWidth: 0 }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="w-strong" style={{ textTransform: 'capitalize' }}>{m.type.replace('_', ' ')}</div>
                        <div className="w-small">{m.warehouse} · TVD {m.company}{m.reason ? ` · ${m.reason}` : ''} · {ago(m.at)} by {userById(s, m.byId)?.name.split(' ')[0] ?? 'system'}</div>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <div className="w-strong" style={{ color: m.qty > 0 ? 'var(--good)' : undefined }}>{m.qty > 0 ? '+' : ''}{m.qty}</div>
                        {href ? <a className="w-link w-cap" role="link" tabIndex={0} onClick={() => go(href)}>{m.ref}</a> : <span className="w-cap">{m.ref}</span>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </Card>
          </Section>
        </div>

        <aside style={{ position: 'sticky', top: 8, display: 'flex', flexDirection: 'column', gap: 20 }}>
          <Card pad={18}>
            <KV rows={[
              ['Brand', p.brand], ['Category', p.category], ['Specifications', p.spec], ['List price', `£${p.price}`],
              ['Cost price', cost ? `£${p.cost}` : <span className="w-small">Hidden by the owner</span>], ['Reorder level', String(p.reorder)],
            ]} />
          </Card>
          <Section title="Warehouses">
            <Card style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {lots.length === 0 ? <div className="w-small">No stock on hand.</div> : lots.map((l) => (
                <div key={l.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="w-strong">{l.warehouse}</span><span className="w-strong">{l.qty}</span></div>
                  <Progress value={l.qty / biggest} />
                  <div className="w-cap">TVD {l.company} · {l.qty - l.reserved} free · {l.reserved} reserved · {daysAgo(l.receivedAt)} days old</div>
                </div>
              ))}
            </Card>
          </Section>
          <Section title="Units on record" sub="IMEI sample">
            <List>
              {serials.map((n, i) => <Row key={n} title={<span style={{ fontVariantNumeric: 'tabular-nums' }}>{n}</span>} sub={`SN-${p.id.slice(2).toUpperCase()}-${4100 + i * 17} · ${lots[i % Math.max(1, lots.length)]?.warehouse ?? 'Dispatched'}`} right={<Pill tone={i === 3 ? 'neutral' : 'good'}>{i === 3 ? 'Sold' : 'In stock'}</Pill>} />)}
            </List>
          </Section>
        </aside>
      </Grid>
    </Page>
  );
}
