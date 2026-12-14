/**
 * Website UK ↔ NL transfers: stock one TVD company sells to the other to put it where it sells best.
 * Each transfer books two documents in each company (proforma and invoice for the sender; purchase order and
 * supplier bill for the receiver), then the stock arrives, then the two companies settle.
 */
import { ArrowRight, Check } from 'lucide-react-native';
import React, { useState } from 'react';

import { NewTransfer } from '@/app/transfers';
import { celebrate } from '@/components/delight';
import { confirm, openSheet, toast } from '@/components/overlay';
import { DOC_LABEL } from '@/data/seed';
import type { CompanyId, Doc, Transfer } from '@/data/types';
import { compact, date, money } from '@/lib/format';
import { intercompanyBalance, productById, stockRows, stockTotals } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { Btn, Card, Chips, Empty, go, Grid, Icon, Page, Pill, Section } from '../ui';

type Filter = 'all' | 'transit' | 'settle' | 'done';
const units = (t: Transfer) => t.lines.reduce((a, l) => a + l.qty, 0);
const SHORT: Partial<Record<Doc['type'], string>> = { PI: 'Proforma', INV: 'Invoice', PO: 'Purchase order', SINV: 'Supplier bill' };

export default function WebTransfers() {
  const s = useApp();
  const [filter, setFilter] = useState<Filter>('all');
  if (s.role === 'employee') return <Page title="UK ↔ NL"><Card><Empty title="Transfers between the companies are for the owner and admins" /></Card></Page>;

  const balance = intercompanyBalance(s);
  const uk = stockTotals(stockRows(s, 'UK')).qty;
  const nl = stockTotals(stockRows(s, 'NL')).qty;
  const moving = s.transfers.filter((t) => t.status === 'transit');
  const toSettle = s.transfers.filter((t) => t.status === 'received' && t.settled < t.value);
  const shown = s.transfers.filter((t) => filter === 'all' || (filter === 'transit' && t.status === 'transit') || (filter === 'settle' && t.status === 'received' && t.settled < t.value) || (filter === 'done' && t.status === 'received' && t.settled >= t.value));
  const start = (from: CompanyId) => openSheet('New transfer', (close) => <NewTransfer close={close} initialFrom={from} />);

  return (
    <Page title="UK ↔ NL" sub="Stock moved between your two companies, and what each owes the other" width={1240}
      actions={<>
        <Btn onClick={() => start('NL')}>NL → UK</Btn>
        <Btn kind="primary" onClick={() => start('UK')}>UK → NL</Btn>
      </>}>
      <Grid cols="minmax(0,1.2fr) minmax(0,1fr)" style={{ alignItems: 'stretch' }}>
        <div className="w-hero rose" style={{ padding: 26, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="w-cap" style={{ fontFamily: 'Inter_500Medium', letterSpacing: 0.4 }}>BETWEEN THE COMPANIES</span>
          <div className="w-display">{compact(Math.abs(balance))}</div>
          <div className="w-small">{Math.abs(balance) < 1 ? 'Both companies are settled' : balance > 0 ? 'TVD NL owes TVD UK' : 'TVD UK owes TVD NL'} · GBP equivalent</div>
          <div style={{ flex: 1 }} />
          <div className="w-small" style={{ marginTop: 14 }}>
            These sales and purchases cancel out across the group, so the combined view leaves them out. In TVD UK or TVD NL on their own, switch them on with “Transfers” at the top.
          </div>
        </div>
        <Card style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="w-section">Where the stock is</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr auto 1fr', alignItems: 'center', gap: 10 }}>
            <Spot label="In UK" value={uk} />
            <Icon icon={ArrowRight} size={16} color="var(--text3)" />
            <Spot label="On the way" value={moving.reduce((a, t) => a + units(t), 0)} tone={moving.length ? 'var(--warn)' : undefined} />
            <Icon icon={ArrowRight} size={16} color="var(--text3)" />
            <Spot label="In NL" value={nl} />
          </div>
          <div className="w-small">Stock on the way sits in neither warehouse, so nothing is counted twice.</div>
        </Card>
      </Grid>

      <Section title="Transfers" sub={`${s.transfers.length} in total`}
        right={<Chips value={filter} onChange={setFilter} items={[
          { key: 'all', label: 'All' }, { key: 'transit', label: 'On the way', count: moving.length || undefined },
          { key: 'settle', label: 'To settle', count: toSettle.length || undefined }, { key: 'done', label: 'Settled' },
        ]} />}>
        {shown.length === 0 ? <Card><Empty title="Nothing here" sub="Start a transfer with UK → NL or NL → UK at the top." /></Card> : shown.map((t) => <TransferCard key={t.id} t={t} />)}
      </Section>
    </Page>
  );
}

function Spot({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <div className="w-cap">{label}</div>
      <div className="w-figure" style={{ color: tone }}>{value.toLocaleString()}</div>
    </div>
  );
}

function TransferCard({ t }: { t: Transfer }) {
  const s = useApp();
  const docs = s.docs.filter((d) => d.notes === `Intercompany transfer ${t.ref}`);
  const ORDER = ['PI', 'INV', 'PO', 'SINV'];
  const side = (c: CompanyId) => docs.filter((d) => d.company === c).sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));
  const owed = t.value - t.settled;
  const receive = () => confirm({
    title: `Receive ${t.ref}?`, message: `${units(t)} units move from transit into the TVD ${t.to} warehouse.`, confirm: 'Receive',
    onConfirm: () => { act.receiveTransfer(t.id); celebrate('stamp', 'Received'); setTimeout(() => toast('Stock received'), 700); },
  });
  const settle = () => confirm({
    title: 'Settle this transfer?', message: `TVD ${t.to} pays TVD ${t.from} ${money(owed, t.currency)}. Both bank ledgers update, and the invoice and supplier bill are marked paid.`, confirm: 'Settle',
    onConfirm: () => { act.settleTransfer(t.id); toast('Settled in both companies'); },
  });

  return (
    <Card className="w-fade" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.1fr) minmax(0,1.4fr) auto', gap: 24, alignItems: 'center' }}>
      <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="w-heading">{t.ref}</span>
          <Pill tone="accent">{t.from} → {t.to}</Pill>
        </div>
        <div className="w-small w-ell">{t.lines.map((l) => `${l.qty} × ${productById(s, l.productId).model}`).join(', ')}</div>
        <div className="w-cap">{money(t.value, t.currency)} · sent {date(t.sentAt)}{t.receivedAt ? ` · arrived ${date(t.receivedAt)}` : ''}</div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, minWidth: 0 }}>
        {([t.from, t.to] as CompanyId[]).map((c) => (
          <div key={c} style={{ background: 'var(--surfaceAlt)', borderRadius: 16, padding: '10px 12px', minWidth: 0 }}>
            <div className="w-cap" style={{ marginBottom: 4 }}>TVD {c} · {c === t.from ? 'sells' : 'buys'}</div>
            {side(c).map((d) => (
              <a key={d.id} className="w-link w-small" role="link" tabIndex={0} onClick={() => go(`/doc/${d.id}`)} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '2px 0' }}>
                <span className="w-ell">{SHORT[d.type] ?? DOC_LABEL[d.type]}</span>
                {d.paid >= d.total && d.total > 0 ? <Check size={14} color="var(--good)" /> : null}
              </a>
            ))}
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, minWidth: 150 }}>
        {t.status === 'transit' ? <>
          <Pill tone="warn">On the way</Pill>
          <Btn size="sm" kind="primary" onClick={receive}>Confirm arrival</Btn>
        </> : owed > 0 ? <>
          <Pill tone="info">Arrived · {money(owed, t.currency)} to settle</Pill>
          <Btn size="sm" onClick={settle}>Settle</Btn>
        </> : <Pill tone="good">Settled</Pill>}
      </div>
    </Card>
  );
}
