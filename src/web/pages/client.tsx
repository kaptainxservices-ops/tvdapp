/** Website client or supplier account: what they are worth, what they owe, their deals and paperwork, and how to reach them. */
import { useLocalSearchParams } from 'expo-router';
import { BadgeCheck, FileText, Handshake, Mail, MoreHorizontal, Network, Phone, Plus, Receipt, Send, Trash2, Users, Wallet } from 'lucide-react-native';
import React, { useMemo } from 'react';

import { Limit, LEGAL_KINDS } from '@/app/client/[id]';
import { canRecord, openRecordPayment } from '@/components/collect';
import { celebrate } from '@/components/delight';
import { confirm, openSheet, pick, toast, undoable } from '@/components/overlay';
import { openReminder } from '@/components/remind';
import { DOC_LABEL } from '@/data/seed';
import type { Party } from '@/data/types';
import { compact, date, dateFull, daysAgo, money, toGBP, TODAY } from '@/lib/format';
import {
  creditRows, dealBalance, dealValue, docOutstanding, isMasked, overdueDays, partyLedger, supplierBalance, traders, userById,
} from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { useAssistContext } from '../assist';
import { Ring, Trend } from '../charts';
import { Avatar, Btn, Card, Empty, go, Grid, KV, List, Menu, Page, Pill, Row, Section, Stat, Status } from '../ui';
import { dealWhat } from './deals';

export default function ClientPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useApp();
  useAssistContext({ page: 'client', id });
  const p = s.parties.find((x) => x.id === id);
  if (!p) return <Page title="Not found" back={{ label: 'Clients', href: '/clients' }}><Empty title="This account no longer exists" /></Page>;
  return <Account p={p} />;
}

function Account({ p }: { p: Party }) {
  const s = useApp();
  const isClient = p.kind === 'client';
  const manage = s.role === 'owner' || (s.role === 'admin' && s.settings.adminPerms['Manage client mapping']);
  const deals = s.deals.filter((d) => (isClient ? d.clientId : d.supplierId) === p.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const live = deals.filter((d) => d.status !== 'cancelled');
  const credit = creditRows({ ...s, role: 'owner' }, 'ALL').find((r) => r.client.id === p.id);
  const docs = s.docs.filter((d) => d.partyId === p.id).sort((a, b) => b.date.localeCompare(a.date));
  const unpaid = docs.filter((d) => docOutstanding(d) > 0 && (isClient ? ['INV', 'DN'].includes(d.type) : d.type === 'PO') && !['draft', 'pending', 'changes', 'rejected'].includes(d.status));
  const year = live.filter((d) => daysAgo(d.createdAt) <= 365).reduce((a, d) => a + toGBP(dealValue(d), d.currency), 0);
  const owing = live.filter((d) => ['active', 'completed'].includes(d.status) && (isClient ? d.type !== 'buy' && dealBalance(s, d) > 0 : d.type !== 'sell' && supplierBalance(s, d) > 0));
  const record = canRecord(s) && owing.length > 0;
  const legal = s.legalDocs.filter((d) => d.partyId === p.id);
  const emails = s.emails.filter((e) => e.partyId === p.id || [p.email, p.financeEmail].includes(e.to)).sort((a, b) => b.at.localeCompare(a.at));
  const hideContacts = isMasked(s, p.id, 'contacts');
  const ledger = partyLedger(s, p.id);

  // Six months of buying (or selling to us), month by month.
  const months = useMemo(() => {
    const out: { label: string; v: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(TODAY); d.setMonth(d.getMonth() - i);
      const key = d.toISOString().slice(0, 7);
      out.push({ label: d.toLocaleString('en-GB', { month: 'short' }), v: live.filter((x) => x.createdAt.startsWith(key)).reduce((a, x) => a + toGBP(dealValue(x), x.currency), 0) });
    }
    return out;
  }, [live]);

  const statement = () => confirm({
    title: 'Send statement?', message: `A statement of account for ${p.name}, up to today.`, confirm: 'Send statement',
    details: [['To', hideContacts ? 'Their accounts team' : p.financeEmail ?? p.email], ['Balance', money(ledger.balance)], ['Entries', String(ledger.entries.length)]],
    onConfirm: () => { act.sendEmail({ kind: 'Statement', to: p.financeEmail ?? p.email, subject: `Statement of account · ${p.name}`, body: `Balance to ${dateFull(TODAY.toISOString())}: ${money(ledger.balance)}.`, attachments: [`Statement ${p.name}.pdf`] }); celebrate('plane'); setTimeout(() => toast('Statement sent (simulated)'), 900); },
  });
  const addLegal = () => pick('Kind of document', LEGAL_KINDS.map((k) => ({ key: k, title: k })), (kind) => pick('Choose a file (simulated)', [`${p.name} ${kind}.pdf`, `${kind} (certified copy).pdf`].map((f) => ({ key: f, title: f })), (file) => { act.addLegalDoc({ partyId: p.id, name: file, kind }); toast('Document added'); }));

  const more = [
    ...(isClient ? [{ key: 'st', label: 'Send statement', icon: FileText, onSelect: statement }] : []),
    ...(isClient && manage ? [
      { key: 'lim', label: 'Change credit limit', icon: Receipt, onSelect: () => openSheet('Credit limit', (c) => <Limit clientId={p.id} current={p.creditLimit} close={c} />) },
      { key: 're', label: 'Reassign client', icon: Users, onSelect: () => pick('Assign to', traders(s).map((u) => ({ key: u.id, title: u.name })), (u) => confirm({ title: 'Reassign client?', message: `${p.name} moves to ${userById(s, u)!.name}.`, confirm: 'Reassign', onConfirm: () => { act.assignClient(p.id, u); toast('Client reassigned'); } }), p.ownerId) },
      { key: 'map', label: 'Who can see this client', icon: Network, onSelect: () => go('/map-clients') },
    ] : []),
    ...(!p.vatVerified && s.role !== 'employee' ? [{ key: 'vat', label: 'Verify VAT number', icon: BadgeCheck, onSelect: () => { act.verifyVat(p.id); toast('VAT number verified (simulated check)'); } }] : []),
    ...(!isClient ? [{ key: 'pays', label: 'Payments to this supplier', icon: Wallet, onSelect: () => go(`/collections?side=supplier&client=${p.id}`) }] : []),
  ];

  return (
    <Page back={{ label: isClient ? 'Clients' : 'Suppliers', href: '/clients' }}
      title={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 16 }}><Avatar name={p.name} size={52} />{p.name}</span>}
      sub={<span style={{ display: 'inline-flex', gap: 10, alignItems: 'center' }}>{isClient ? 'Client' : 'Supplier'} · {p.country}{isClient ? ` · ${userById(s, p.ownerId)?.name ?? '—'}` : ''} {p.vatVerified ? <Pill tone="good">VAT verified</Pill> : <Pill tone="warn">VAT not verified</Pill>}</span>}
      actions={
        <>
          {isClient && credit?.owed ? <Btn kind={credit.overdue ? 'primary' : 'secondary'} icon={Send} onClick={() => openReminder(p.id)}>Send reminder</Btn> : null}
          {record ? <Btn kind={isClient && credit?.overdue ? 'secondary' : 'primary'} icon={Plus} onClick={() => openRecordPayment({ clientId: p.id, side: isClient ? 'buyer' : 'supplier' })}>{isClient ? 'Record payment' : 'Pay supplier'}</Btn> : null}
          <Btn kind="secondary" icon={Handshake} onClick={() => go(isClient ? `/deal/new?client=${p.id}` : `/deal/new?type=buy&supplier=${p.id}`)}>New deal</Btn>
          {more.length ? <Menu width={250} items={more} trigger={(_, t) => <Btn kind="secondary" icon={MoreHorizontal} onClick={t} title="More" style={{ paddingLeft: 14, paddingRight: 14 }} />} /> : null}
        </>
      }>
      <Grid cols="repeat(auto-fit, minmax(190px, 1fr))">
        <Card><Stat label={isClient ? 'Bought, 12 months' : 'Bought from them, 12 months'} value={compact(year)} sub={`${live.length} deals in total`} /></Card>
        {isClient ? <Card><Stat label="Owes you" value={compact(credit?.owed ?? 0)} sub={credit?.owed ? `${unpaid.length} open invoices` : 'All paid'} /></Card> : <Card><Stat label="You owe them" value={compact(owing.reduce((a, d) => a + toGBP(supplierBalance(s, d), d.currency), 0))} sub={`${owing.length} orders`} /></Card>}
        {isClient ? <Card><Stat label="Overdue" value={compact(credit?.overdue ?? 0)} tone={credit?.overdue ? 'bad' : undefined} sub={credit?.overdue ? `Oldest ${credit.days} days late` : 'Nothing late'} /></Card> : <Card><Stat label="On time" value={`${p.onTimePct}%`} sub="Of deliveries" /></Card>}
        {isClient ? <Card><Stat label="Last order" value={live[0] ? (daysAgo(live[0].createdAt) <= 0 ? 'Today' : `${daysAgo(live[0].createdAt)}d ago`) : '—'} sub={live[0] ? date(live[0].createdAt) : 'No orders yet'} /></Card> : <Card><Stat label="Reliability" value={`${p.reliability}`} sub="Out of 100" /></Card>}
      </Grid>

      <Grid cols="minmax(0,1.6fr) minmax(0,1fr)">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
          <Card pad={22}>
            <div className="w-section">{isClient ? 'What they buy' : 'What you buy from them'}</div>
            <div className="w-cap" style={{ marginBottom: 12 }}>Last 6 months, in GBP</div>
            <Trend labels={months.map((m) => m.label)} lines={[{ name: isClient ? 'Bought' : 'Bought from them', color: 'var(--accent)', values: months.map((m) => m.v) }]} height={190} />
          </Card>
          {unpaid.length ? (
            <Section title={isClient ? 'Unpaid invoices' : 'Unpaid orders'} sub={`${compact(unpaid.reduce((a, d) => a + toGBP(docOutstanding(d), d.currency), 0))} in total`}>
              <List>
                {unpaid.map((d) => (
                  <Row key={d.id} onClick={() => go(`/doc/${d.id}`)} title={`${DOC_LABEL[d.type]} ${d.ref}`} sub={overdueDays(d) ? `${overdueDays(d)} days late · due ${date(d.due)}` : `Due ${date(d.due)}`}
                    value={money(docOutstanding(d), d.currency)} valueTone={overdueDays(d) ? 'bad' : undefined} valueSub={d.paid ? `of ${money(d.total, d.currency)}` : undefined} chevron />
                ))}
              </List>
            </Section>
          ) : null}
          <Section title={`Deals · ${live.length}`}>
            <List empty="No deals yet">
              {deals.slice(0, 8).map((d) => <Row key={d.id} onClick={() => go(`/deal/${d.id}`)} title={dealWhat(s, d)} sub={`${d.ref} · ${date(d.createdAt)}`} value={money(dealValue(d), d.currency)} right={<Status s={d.status} />} chevron />)}
            </List>
          </Section>
          <Section title={`Documents · ${docs.length}`}>
            <List empty="No documents yet">
              {docs.slice(0, 8).map((d) => <Row key={d.id} onClick={() => go(`/doc/${d.id}`)} title={`${DOC_LABEL[d.type]} ${d.ref}`} sub={date(d.date)} value={money(d.total, d.currency)} right={<Status s={d.status} />} chevron />)}
            </List>
          </Section>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
          {isClient && p.creditLimit ? (
            <Card pad={20}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
                <Ring value={credit?.used ?? 0} size={92} stroke={7} color={(credit?.used ?? 0) > 0.9 ? 'var(--bad)' : (credit?.used ?? 0) > 0.65 ? 'var(--warn)' : 'var(--good)'} track="var(--surfaceAlt)">
                  <span style={{ fontSize: 18 }}>{Math.round((credit?.used ?? 0) * 100)}%</span>
                </Ring>
                <div>
                  <div className="w-strong">Credit used</div>
                  <div className="w-small">{compact(credit?.owed ?? 0)} of {compact(p.creditLimit)}</div>
                  <div style={{ marginTop: 8 }}><Pill tone={credit?.status === 'Risk' ? 'bad' : credit?.status === 'Warning' ? 'warn' : 'good'}>{credit?.status ?? 'Healthy'}</Pill></div>
                </div>
              </div>
            </Card>
          ) : null}
          <Section title="Contact">
            <Card pad={18}>
              <KV rows={[
                ['Person', p.contact],
                ['Email', hideContacts ? 'Hidden' : <a key="e" href={`mailto:${p.email}`} style={{ color: 'var(--accent)', textDecoration: 'none', display: 'inline-flex', gap: 6, alignItems: 'center' }}><Mail size={13} color="currentColor" />{p.email}</a>],
                ...(p.financeEmail && !hideContacts ? [['Accounts', p.financeEmail] as [string, string]] : []),
                ['Phone', hideContacts ? 'Hidden' : <span key="p" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><Phone size={13} color="var(--text3)" />{p.phone}</span>],
                ['VAT', p.vat],
                ['Since', date(p.since)],
              ]} />
            </Card>
          </Section>
          <Section title="Legal documents" action="Add" onAction={addLegal}>
            <List empty="No legal documents on file">
              {legal.map((d) => <Row key={d.id} title={d.kind} sub={`${d.name} · ${date(d.at)}`} right={<button type="button" aria-label={`Delete ${d.name}`} onClick={() => undoable('Document removed', () => act.deleteLegalDoc(d.id))} style={{ color: 'var(--text3)', display: 'flex' }}><Trash2 size={15} /></button>} />)}
            </List>
          </Section>
          {emails.length ? (
            <Section title="Recent emails">
              <List>
                {emails.slice(0, 4).map((e) => <Row key={e.id} onClick={() => openSheet(e.subject, () => <div style={{ fontSize: 15, lineHeight: '22px' }}>{e.body}</div>)} title={e.subject} sub={`${e.kind} · ${date(e.at)}`} />)}
              </List>
            </Section>
          ) : null}
        </div>
      </Grid>
    </Page>
  );
}
