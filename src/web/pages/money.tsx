/** Website money: cash in every account, who owes you, who you owe, and the latest movements. */
import { ArrowLeftRight, CalendarClock, LineChart, Plus, Receipt, ShieldAlert } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';

import { canRecord, openPaymentChooser, openRecordPayment } from '@/components/collect';
import { openReminder } from '@/components/remind';
import { BankCard } from '@/components/wallet';
import { DOC_LABEL } from '@/data/seed';
import type { Payment } from '@/data/types';
import { compact, date, money, toGBP } from '@/lib/format';
import { canSeeBanks, docOutstanding, me, overdueDays, overdueDocs, partyName, payableDocs, receivableDocs, sumOutstanding, totalCash, hideIntercompany, isIntercompanyPayment } from '@/store/selectors';
import { useApp } from '@/store/store';
import { useAssistContext } from '../assist';
import { Avatar, Badge, Btn, Card, CountUp, go, Grid, Hero, List, Page, Row, Section, Segmented, Table, type Col } from '../ui';

const IN = ['received', 'advance_received', 'deposit', 'transfer_in'];
const KIND: Record<string, string> = { received: 'Payment in', advance_received: 'Part payment in', deposit: 'Deposit in', paid: 'Payment out', advance_paid: 'Advance out', refund: 'Refund', charge: 'Bank charge', expense: 'Expense', transfer_in: 'Transfer in', transfer_out: 'Transfer out' };

export default function Money() {
  const s = useApp();
  useAssistContext({ page: 'money' });
  const banksOk = canSeeBanks(s);
  const employee = s.role === 'employee';
  const mine = (partyId: string) => !employee || s.parties.find((p) => p.id === partyId)?.ownerId === me(s).id;
  const recv = receivableDocs(s).filter((d) => mine(d.partyId)).sort((a, b) => overdueDays(b) - overdueDays(a) || a.due.localeCompare(b.due));
  const late = overdueDocs(s).filter((d) => mine(d.partyId));
  const pay = banksOk ? payableDocs(s).sort((a, b) => a.due.localeCompare(b.due)) : [];
  const [cur, setCur] = useState<'ALL' | 'GBP' | 'EUR' | 'USD'>('ALL');
  const banks = s.banks.filter((b) => (s.scope === 'ALL' || b.company === s.scope) && (cur === 'ALL' || b.currency === cur));
  const txns = useMemo(() => s.payments.filter((p) => (s.scope === 'ALL' || p.company === s.scope) && !(hideIntercompany(s) && isIntercompanyPayment(p)) && (!employee || (p.partyId && mine(p.partyId)))).sort((a, b) => b.at.localeCompare(a.at)), [s]); // eslint-disable-line react-hooks/exhaustive-deps

  const cols: Col<Payment>[] = [
    { key: 'at', header: 'Date', w: 90, sort: (p) => p.at, render: (p) => <span className="w-small">{date(p.at)}</span> },
    { key: 'who', header: 'With', w: 'minmax(0,1.6fr)', sort: (p) => partyName(s, p.partyId), render: (p) => <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}><Avatar name={p.partyId ? partyName(s, p.partyId) : KIND[p.kind] ?? 'Bank'} size={30} /><span className="w-strong w-ell">{p.partyId ? partyName(s, p.partyId) : p.note ?? KIND[p.kind]}</span></div> },
    { key: 'k', header: 'Type', w: 140, sort: (p) => p.kind, render: (p) => <span className="w-small">{KIND[p.kind] ?? p.kind}</span> },
    ...(banksOk ? [{ key: 'b', header: 'Account', w: 'minmax(0,1fr)', render: (p: Payment) => <span className="w-small w-ell">{s.banks.find((b) => b.id === p.bankId)?.name ?? '—'}</span> }] : []),
    { key: 'a', header: 'Amount', w: 130, align: 'right', sort: (p) => toGBP(p.amount, p.currency) * (IN.includes(p.kind) ? 1 : -1), render: (p) => <span className="w-strong" style={{ color: IN.includes(p.kind) ? 'var(--good)' : undefined }}>{IN.includes(p.kind) ? '+' : '−'}{money(p.amount, p.currency)}</span> },
  ];

  return (
    <Page title={employee ? 'Payments' : 'Money'} sub={employee ? 'What your clients owe' : 'Cash, money owed to you and money you owe'}
      actions={canRecord(s) ? <Btn kind="primary" icon={Plus} onClick={() => openPaymentChooser()}>Record payment</Btn> : undefined}>
      <Grid cols={banksOk ? 'minmax(0,1.2fr) repeat(3, minmax(0,1fr))' : 'repeat(2, minmax(0,1fr))'}>
        {banksOk ? (
          <Hero swatch="olive" style={{ padding: 22 }}>
            <div className="w-cap" style={{ fontFamily: 'Inter_500Medium', letterSpacing: 0.4 }}>IN THE BANK</div>
            <div className="w-figure" style={{ fontSize: 38, lineHeight: '46px', marginTop: 6 }}><CountUp value={totalCash(s)} format={(n) => money(n)} /></div>
            <div className="w-small">Across {s.banks.filter((b) => s.scope === 'ALL' || b.company === s.scope).length} accounts, in GBP</div>
          </Hero>
        ) : null}
        <Card lift onClick={() => go('/collections')}><div className="w-cap">Clients owe you</div><div className="w-figure">{compact(sumOutstanding(recv))}</div><div className="w-cap">{recv.length} open invoices</div></Card>
        <Card lift onClick={() => go('/collections')}><div className="w-cap">Overdue</div><div className="w-figure" style={{ color: late.length ? 'var(--bad)' : undefined }}>{compact(sumOutstanding(late))}</div><div className="w-cap">{late.length ? `${new Set(late.map((d) => d.partyId)).size} clients late` : 'Nothing late'}</div></Card>
        {banksOk ? <Card lift onClick={() => go('/collections?side=supplier')}><div className="w-cap">You owe suppliers</div><div className="w-figure">{compact(sumOutstanding(pay))}</div><div className="w-cap">{pay.length} orders to pay</div></Card> : null}
      </Grid>

      {banksOk ? (
        <Section title="Accounts" right={<Segmented items={[{ key: 'ALL', label: 'All' }, { key: 'GBP', label: 'GBP' }, { key: 'EUR', label: 'EUR' }, { key: 'USD', label: 'USD' }] as const} value={cur} onChange={setCur} />}>
          <div style={{ display: 'flex', gap: 16, overflowX: 'auto', padding: '4px 2px 14px' }} className="w-scroll">
            {banks.map((b, i) => (
              <div key={b.id} role="link" tabIndex={0} onClick={() => go(`/finance/bank/${b.id}`)} onKeyDown={(e) => { if (e.key === 'Enter') go(`/finance/bank/${b.id}`); }} style={{ flexShrink: 0, borderRadius: 24, transition: 'transform .25s', cursor: 'pointer' }} className="w-rise" aria-label={`${b.name} account`}
                onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-4px)'; }} onMouseLeave={(e) => { e.currentTarget.style.transform = ''; }}>
                <View pointerEvents="none"><BankCard bank={b} width={272} index={i} /></View>
              </div>
            ))}
          </div>
        </Section>
      ) : null}

      <Grid cols={banksOk ? 'minmax(0,1fr) minmax(0,1fr)' : '1fr'}>
        <Section title="To collect" action="See all" onAction={() => go('/collections')}>
          <List empty="Nobody owes you money">
            {recv.slice(0, 6).map((d) => (
              <Row key={d.id} onClick={() => go(`/doc/${d.id}`)} left={<Avatar name={partyName(s, d.partyId)} size={36} />} title={partyName(s, d.partyId)}
                sub={`${DOC_LABEL[d.type]} ${d.ref} · ${overdueDays(d) ? `${overdueDays(d)} days late` : `due ${date(d.due)}`}`}
                value={money(docOutstanding(d), d.currency)} valueTone={overdueDays(d) ? 'bad' : undefined}
                right={overdueDays(d) ? <Btn size="xs" kind="secondary" onClick={(e) => { e.stopPropagation(); openReminder(d.partyId, [d.id]); }}>Remind</Btn> : canRecord(s) ? <Btn size="xs" kind="ghost" onClick={(e) => { e.stopPropagation(); openRecordPayment({ clientId: d.partyId, side: 'buyer', dealId: d.dealId, suggest: docOutstanding(d) }); }}>Paid?</Btn> : undefined} />
            ))}
          </List>
        </Section>
        {banksOk ? (
          <Section title="To pay" action="See all" onAction={() => go('/collections?side=supplier')}>
            <List empty="Nothing to pay">
              {pay.slice(0, 6).map((d) => (
                <Row key={d.id} onClick={() => go(`/doc/${d.id}`)} left={<Avatar name={partyName(s, d.partyId)} size={36} />} title={partyName(s, d.partyId)}
                  sub={`${DOC_LABEL[d.type]} ${d.ref} · due ${date(d.due)}`} value={money(docOutstanding(d), d.currency)}
                  right={canRecord(s) ? <Btn size="xs" kind="secondary" onClick={(e) => { e.stopPropagation(); openRecordPayment({ clientId: d.partyId, side: 'supplier', dealId: d.dealId, suggest: docOutstanding(d) }); }}>Pay</Btn> : undefined} />
              ))}
            </List>
          </Section>
        ) : null}
      </Grid>

      <Section title="Latest movements"><Table cols={cols} rows={txns} rowKey={(p) => p.id} page={10} initialSort={{ key: 'at', dir: 'desc' }} /></Section>

      {!employee ? (
        <Grid cols="repeat(5, minmax(0,1fr))" gap={14}>
          {[
            { icon: Receipt, t: 'Expenses', sub: 'Spending by category', href: '/finance/expenses' },
            { icon: LineChart, t: 'Analysis', sub: 'Cash flow and trends', href: '/finance/analysis' },
            { icon: ShieldAlert, t: 'Credit control', sub: 'Limits and risk', href: '/finance/credit' },
            { icon: ArrowLeftRight, t: 'UK and NL', sub: 'Transfers between companies', href: '/transfers' },
            { icon: CalendarClock, t: 'Year end', sub: 'Credit carried forward', href: '/finance/carry' },
          ].map((x) => (
            <Card key={x.t} lift pad={16} onClick={() => go(x.href)}>
              <Badge icon={x.icon} size={34} />
              <div className="w-strong" style={{ marginTop: 10 }}>{x.t}</div>
              <div className="w-cap">{x.sub}</div>
            </Card>
          ))}
        </Grid>
      ) : null}
    </Page>
  );
}
