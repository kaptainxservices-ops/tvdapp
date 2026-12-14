/** Website deal page: the money on top, the next step always one click away, then products, steps, payments and paperwork. */
import { useLocalSearchParams } from 'expo-router';
import { Check, ChevronDown, Mail, MoreHorizontal, Paperclip, ShieldCheck, X } from 'lucide-react-native';
import React, { useState } from 'react';

import { canRecord, openRecordPayment } from '@/components/collect';
import { DEAL_LABEL, ProductArt } from '@/components/common';
import { celebrate } from '@/components/delight';
import { confirm, pick, toast } from '@/components/overlay';
import { runNextStage } from '@/components/stage';
import { DOC_LABEL, STAGE_DOC, STAGE_LABEL, STAGES } from '@/data/seed';
import type { Deal } from '@/data/types';
import { compact, date, money } from '@/lib/format';
import {
  canApprove, canSeeCost, canSeeProfit, compliance, creditRows, dealBalance, dealMargin, dealPayable, dealPaidOut, dealProfit, dealReceivable, dealCollected, dealUnits, dealValue,
  partyName, productById, supplierBalance, userById,
} from '@/store/selectors';
import { act, nextStage, useApp } from '@/store/store';
import { useAssistContext } from '../assist';
import { Ring } from '../charts';
import { Avatar, Btn, Card, Empty, go, Grid, Hero, Icon, KV, List, Menu, Page, Pill, Progress, Row, Section, Status } from '../ui';

const SW = { sell: 'olive', buy: 'slate', b2b: 'dusk' } as const;

export default function DealPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useApp();
  useAssistContext({ page: 'deal', id });
  const d = s.deals.find((x) => x.id === id);
  if (!d) return <Page title="Deal not found" back={{ label: 'Deals', href: '/deals' }}><Empty title="This deal no longer exists" action={<Btn onClick={() => go('/deals')}>Back to deals</Btn>} /></Page>;
  return <DealView d={d} />;
}

function DealView({ d }: { d: Deal }) {
  const s = useApp();
  const profitOk = canSeeProfit(s);
  const costOk = canSeeCost(s);
  const stages = STAGES[d.type];
  const done = stages.filter((k) => d.done[k]).length;
  const next = nextStage(d);
  const party = partyName(s, d.clientId ?? d.supplierId);
  const docs = s.docs.filter((x) => x.dealId === d.id && (costOk || (x.type !== 'PO' && x.type !== 'SINV')));

  const approve = () => confirm({ title: `Approve ${d.ref}?`, message: d.type === 'sell' ? 'Stock will be reserved for this client.' : 'The deal becomes active.', confirm: 'Approve', details: [['Value', money(dealValue(d), d.currency)]], onConfirm: () => { act.approveDeal(d.id); celebrate('stamp', 'Approved'); } });
  const reject = () => confirm({ title: `Reject ${d.ref}?`, message: 'The deal moves to Cancelled.', danger: true, confirm: 'Reject deal', onConfirm: () => { act.cancelDeal(d.id, 'Rejected at approval'); toast('Deal rejected'); } });
  const attach = () => pick('Attach a document', (['SINV', 'BPO', 'SHIP', 'AWB', 'OTHER'] as const).map((k) => ({ key: k, title: DOC_LABEL[k], sub: 'Choose from Files (simulated)' })), (type) => { act.uploadDoc({ type: type as 'SINV', dealId: d.id }); toast(`${DOC_LABEL[type as 'SINV']} attached`); });

  const actions = (
    <>
      {d.status === 'pending' && canApprove(s) ? <><Btn kind="danger" icon={X} onClick={reject}>Reject</Btn><Btn kind="primary" icon={Check} onClick={approve}>Approve deal</Btn></> : null}
      {d.status === 'pending' && !canApprove(s) ? <Pill tone="warn">Waiting for approval</Pill> : null}
      {d.status === 'active' && next ? <Btn kind="primary" onClick={() => runNextStage(d)}>{STAGE_LABEL[next].action}</Btn> : null}
      <Menu width={240} items={[
        { key: 'mail', label: 'Email documents', icon: Mail, onSelect: () => go(`/alerts/email?deal=${d.id}&type=Send+documents`) },
        { key: 'attach', label: 'Attach a document', icon: Paperclip, onSelect: attach },
        { key: 'comp', label: 'Compliance checklist', icon: ShieldCheck, onSelect: () => go(`/compliance?deal=${d.id}`) },
        ...((d.status === 'active' || d.status === 'pending') && canApprove(s) ? [
          { key: 'd', label: '', divider: true, onSelect: () => {} },
          { key: 'cancel', label: 'Cancel deal', icon: X, danger: true, onSelect: () => confirm({ title: `Cancel ${d.ref}?`, message: 'Reserved stock is released. Posted payments stay in the ledger.', danger: true, confirm: 'Cancel deal', onConfirm: () => { act.cancelDeal(d.id, 'Cancelled by user'); toast('Deal cancelled'); } }) },
        ] : []),
      ]} trigger={(_, toggle) => <Btn kind="secondary" icon={MoreHorizontal} onClick={toggle} title="More" style={{ paddingLeft: 14, paddingRight: 14 }} />} />
    </>
  );

  return (
    <Page back={{ label: 'Deals', href: '/deals' }} title={party} sub={<span style={{ display: 'inline-flex', gap: 10, alignItems: 'center' }}>{d.ref} · {DEAL_LABEL[d.type]} · TVD {d.company} <Status s={d.status} /></span>} actions={actions}>
      <Grid cols="minmax(0,1.6fr) minmax(0,1fr)">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
          <Hero swatch={SW[d.type]} style={{ padding: 26 }}>
            <div style={{ display: 'flex', gap: 24, alignItems: 'center' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="w-cap" style={{ fontFamily: 'Inter_500Medium', letterSpacing: 0.4 }}>DEAL VALUE</div>
                <div className="w-display" style={{ marginTop: 6 }}>{money(dealValue(d), d.currency)}</div>
                <div style={{ display: 'flex', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
                  {profitOk && d.type !== 'buy' ? <div className="w-hero-tile"><div className="w-cap">Profit</div><div style={{ fontSize: 19 }}>{money(dealProfit(d), d.currency)}</div></div> : null}
                  {profitOk && d.type !== 'buy' ? <div className="w-hero-tile"><div className="w-cap">Margin</div><div style={{ fontSize: 19 }}>{dealMargin(d).toFixed(1)}%</div></div> : null}
                  <div className="w-hero-tile"><div className="w-cap">Units</div><div style={{ fontSize: 19 }}>{dealUnits(d).toLocaleString()}</div></div>
                  <div className="w-hero-tile"><div className="w-cap">Terms</div><div style={{ fontSize: 15, lineHeight: '23px' }}>{d.terms}</div></div>
                </div>
              </div>
              <Ring value={done / stages.length} size={124} stroke={8}>
                <div style={{ fontFamily: 'Inter_300Light', fontSize: 30, letterSpacing: -1 }}>{done}<span style={{ opacity: 0.6, fontSize: 18 }}>/{stages.length}</span></div>
                <div className="w-cap">steps done</div>
              </Ring>
            </div>
          </Hero>

          <Section title="Products">
            <List>
              {d.lines.map((l) => {
                const p = productById(s, l.productId);
                return (
                  <Row key={l.productId} onClick={() => go(`/product/${p.id}`)} left={<ProductArt product={p} size={44} />} title={`${p.brand} ${p.model}`}
                    sub={`${p.storage} · ${p.colour} · ${l.qty} units × ${money(l.sell || l.buy, d.currency)}`}
                    value={money(l.qty * (d.type === 'buy' ? l.buy : l.sell), d.currency)}
                    valueSub={profitOk && d.type !== 'buy' ? `${money(l.qty * (l.sell - l.buy), d.currency)} profit` : costOk && d.type !== 'sell' ? `Cost ${money(l.buy, d.currency)} each` : undefined} />
                );
              })}
            </List>
          </Section>

          <Section title="Steps" sub={next && d.status === 'active' ? `Next: ${STAGE_LABEL[next].title}` : d.status === 'completed' ? 'All done' : undefined}><Timeline d={d} /></Section>

          <Section title={`Documents · ${docs.length}`} action="Attach" onAction={attach}>
            <List empty="No documents yet">
              {docs.map((x) => <Row key={x.id} onClick={() => go(`/doc/${x.id}`)} title={`${DOC_LABEL[x.type]} ${x.ref}`} sub={`${partyName(s, x.partyId)} · ${date(x.date)}`} value={money(x.total, x.currency)} right={<Status s={x.status} />} chevron />)}
            </List>
          </Section>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0, position: 'sticky', top: 0 }}>
          <Section title="Money">
            {d.type !== 'buy' ? <MoneySide d={d} side="buyer" /> : null}
            {d.type !== 'sell' && costOk ? <MoneySide d={d} side="supplier" /> : null}
          </Section>
          <Section title="People">
            <List>
              {d.clientId ? <PartyRow id={d.clientId} role="Buyer" /> : null}
              {d.supplierId && costOk ? <PartyRow id={d.supplierId} role="Supplier" /> : null}
              <Row left={<Avatar name={userById(s, d.employeeId)?.name ?? '—'} size={36} />} title={userById(s, d.employeeId)?.name ?? '—'} sub="Deal owner" onClick={() => go(`/team/${d.employeeId}`)} chevron />
            </List>
          </Section>
          <Compliance d={d} />
          <Card>
            <KV rows={[['VAT', <span key="v" className="w-small">{d.vatCategory}</span>], ['Started', date(d.createdAt)], ['Source', d.source === 'mercer' ? 'Mercer match' : 'Manual'], ...(d.delivery ? [['Delivery', d.delivery] as [string, string]] : [])]} />
          </Card>
        </div>
      </Grid>
    </Page>
  );
}

function MoneySide({ d, side }: { d: Deal; side: 'buyer' | 'supplier' }) {
  const s = useApp();
  const total = side === 'buyer' ? dealReceivable(s, d) : dealPayable(s, d);
  const paid = side === 'buyer' ? dealCollected(s, d) : dealPaidOut(s, d);
  const left = side === 'buyer' ? dealBalance(s, d) : supplierBalance(s, d);
  return (
    <Card>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span className="w-strong">{side === 'buyer' ? 'From the buyer' : 'To the supplier'}</span>
        <span className="w-cap">{total ? Math.round((paid / total) * 100) : 0}% {side === 'buyer' ? 'received' : 'paid'}</span>
      </div>
      <div style={{ margin: '12px 0 10px' }}><Progress value={total ? paid / total : 0} tone={left ? 'accent' : 'good'} height={8} /></div>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <div><div className="w-cap">{side === 'buyer' ? 'Received' : 'Paid'}</div><div className="w-strong">{money(paid, d.currency)}</div></div>
        <div style={{ textAlign: 'right' }}><div className="w-cap">Still due</div><div className="w-strong" style={{ color: left ? 'var(--warn)' : 'var(--good)' }}>{left ? money(left, d.currency) : 'Settled'}</div></div>
      </div>
      {left && canRecord(s) && d.status === 'active' ? <Btn kind="secondary" size="sm" style={{ width: '100%', marginTop: 14 }} onClick={() => openRecordPayment({ dealId: d.id, side, suggest: left })}>Record {side === 'buyer' ? 'a payment in' : 'a payment out'}</Btn> : null}
    </Card>
  );
}

function PartyRow({ id, role }: { id: string; role: string }) {
  const s = useApp();
  const p = s.parties.find((x) => x.id === id);
  const c = creditRows({ ...s, role: 'owner' }, 'ALL').find((r) => r.client.id === id);
  if (!p) return null;
  return (
    <Row onClick={() => go(`/client/${id}`)} left={<Avatar name={p.name} size={36} />} title={p.name} sub={`${role} · ${p.country}`}
      value={c?.owed ? compact(c.owed) : undefined} valueSub={c?.overdue ? `${compact(c.overdue)} late` : c?.owed ? 'owed' : undefined} valueTone={c?.overdue ? 'bad' : undefined} chevron />
  );
}

function Timeline({ d }: { d: Deal }) {
  const s = useApp();
  const next = nextStage(d);
  const [open, setOpen] = useState<string | null>(null);
  const stages = STAGES[d.type];
  return (
    <Card pad={18}>
      {stages.map((key, i) => {
        const done = d.done[key];
        const current = key === next && d.status === 'active';
        const docType = STAGE_DOC[key];
        const doc = docType ? s.docs.find((x) => x.dealId === d.id && x.type === docType) : undefined;
        const isOpen = open === key;
        return (
          <div key={key} style={{ display: 'flex', gap: 14 }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 24 }}>
              {done ? <span style={{ width: 24, height: 24, borderRadius: 12, background: 'var(--good)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Check size={13} strokeWidth={3} color="#fff" /></span>
                : <span style={{ width: 24, height: 24, borderRadius: 12, border: `2px solid ${current ? 'var(--accent)' : 'var(--line)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{current ? <span className="w-pulse" style={{ width: 10, height: 10, borderRadius: 5, background: 'var(--accent)' }} /> : null}</span>}
              {i < stages.length - 1 ? <span style={{ flex: 1, width: 2, minHeight: 14, background: done ? 'var(--good)' : 'var(--line)', margin: '3px 0' }} /> : null}
            </div>
            <div style={{ flex: 1, minWidth: 0, paddingBottom: i < stages.length - 1 ? 14 : 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 24 }}>
                <button type="button" onClick={() => setOpen(isOpen ? null : key)} style={{ flex: 1, textAlign: 'left', minWidth: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="w-strong" style={{ color: done || current ? 'var(--text)' : 'var(--text3)' }}>{STAGE_LABEL[key].title}</span>
                  <span className="w-cap">{done ? `${date(done.at)} · ${userById(s, done.byId)?.name.split(' ')[0] ?? ''}` : current ? 'Next step' : ''}</span>
                  {done && doc ? <Icon icon={ChevronDown} size={14} color="var(--text3)" /> : null}
                </button>
                {current ? <Btn kind="primary" size="xs" onClick={() => runNextStage(d)}>{STAGE_LABEL[key].action}</Btn> : null}
              </div>
              {isOpen && doc ? (
                <div className="w-fade" style={{ marginTop: 8, background: 'var(--surfaceAlt)', borderRadius: 14, padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="w-small" style={{ flex: 1 }}>{DOC_LABEL[doc.type]} {doc.ref} · {money(doc.total, doc.currency)}</span>
                  <Btn kind="secondary" size="xs" onClick={() => go(`/doc/${doc.id}`)}>Open</Btn>
                </div>
              ) : null}
            </div>
          </div>
        );
      })}
    </Card>
  );
}

function Compliance({ d }: { d: Deal }) {
  const s = useApp();
  const c = compliance(s, d);
  return (
    <Section title="Compliance" action="Checklist" onAction={() => go(`/compliance?deal=${d.id}`)}>
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <Pill tone={c.status === 'Compliant' ? 'good' : c.status === 'Action needed' ? 'bad' : 'warn'}>{c.status}</Pill>
          <span className="w-cap">{c.done} of {c.items.length}</span>
        </div>
        {c.items.map((it) => (
          <div key={it.key} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0' }}>
            <span style={{ width: 18, height: 18, borderRadius: 9, flexShrink: 0, background: it.state === 'done' ? 'var(--good)' : 'transparent', border: it.state === 'done' ? 0 : `1.5px solid ${it.state === 'missing' ? 'var(--bad)' : 'var(--warn)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{it.state === 'done' ? <Check size={11} color="#fff" strokeWidth={3} /> : null}</span>
            <span className="w-small" style={{ flex: 1, color: 'var(--text)' }}>{it.label}</span>
            <span className="w-cap w-ell" style={{ maxWidth: 120 }}>{it.hint}</span>
          </div>
        ))}
      </Card>
    </Section>
  );
}
