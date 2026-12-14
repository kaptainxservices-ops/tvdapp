/**
 * The client (or supplier) page.
 * First what they owe and the two things you do about it (remind, record a payment),
 * then everyday actions as a row of circles, then four tabs: Overview, Ledger, Deals, Files.
 * Each action lives in exactly one place.
 */
import { useLocalSearchParams } from 'expo-router';
import { Archive, BadgeCheck, ChevronDown, FileCheck2, FilePlus2, FileText, Handshake, Mail, MoreHorizontal, Network, Phone, Plus, Receipt, Send, Trash2, Wallet, type LucideIcon } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';

import { CheckRow, DealRow, DocRow, go } from '@/components/common';
import { canRecord, openRecordPayment } from '@/components/collect';
import { Avatar, Button, Card, Chips, Empty, Field, Group, IconBadge, KV, ListRow, Press, Row, Section, Segmented, T } from '@/components/core';
import { celebrate } from '@/components/delight';
import { priceInput } from '@/components/form';
import { confirm, openSheet, pick, toast, undoable } from '@/components/overlay';
import { CircleAction, GrainCard } from '@/components/premium';
import { Protected } from '@/components/protected';
import { lastReminderText, openReminder } from '@/components/remind';
import { Restricted, Screen } from '@/components/screen';
import { FinanceContact } from '@/components/send';
import { compact, date, dateFull, money, TODAY, toGBP } from '@/lib/format';
import {
  canSeeCost, canSeeProfit, creditRows, dealBalance, dealProfit, dealValue, docOutstanding, isMasked, me, myClientIds, overdueDays, partyLedger, supplierBalance, traders, userById, visibleDeals,
} from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { font, useTheme } from '@/theme';
import WebClient from '@/web/pages/client';
import { withWeb } from '@/web/route';

type Tab = 'overview' | 'ledger' | 'deals' | 'files';
const LEGACY: Record<string, Tab> = { documents: 'files', activity: 'overview' };
const PERIODS = [{ key: 'all', title: 'All time' }, { key: '30', title: 'Last 30 days' }, { key: '90', title: 'Last 90 days' }, { key: '365', title: 'Last 12 months' }];
const KIND_NAME: Record<string, string> = { PI: 'Proformas', INV: 'Invoices', PO: 'Orders', SINV: 'Supplier invoices', CN: 'Credit notes', DN: 'Debit notes', SHIP: 'Shipping', AWB: 'Waybills', BPO: 'Buyer POs', OTHER: 'Other' };
export const LEGAL_KINDS = ['Certificate of incorporation', 'VAT registration', 'EORI registration', 'Trade licence', 'Bank reference', 'Director ID', 'Other'];
const STATUS_DOT: Record<string, string> = { Risk: '#FF8A80', Warning: '#F2C46D', Healthy: '#9BD39B' };

/* ───────── sheets ───────── */
function Bills({ clientId, close }: { clientId: string; close: () => void }) {
  const s = useApp();
  const bills = s.docs.filter((d) => d.partyId === clientId && d.type === 'INV').slice(0, 12);
  const [chosen, setChosen] = useState<string[]>(bills.slice(0, 3).map((b) => b.id));
  return (
    <View style={{ gap: 10 }}>
      <Group empty="No invoices yet">{bills.map((b) => <CheckRow key={b.id} label={`${b.ref} · ${money(b.total, b.currency)}`} sub={date(b.date)} on={chosen.includes(b.id)} onPress={() => setChosen(chosen.includes(b.id) ? chosen.filter((x) => x !== b.id) : [...chosen, b.id])} />)}</Group>
      <Button title={`Send ${chosen.length} as zip`} disabled={!chosen.length} onPress={() => { close(); confirm({ title: 'Send invoices?', message: 'For example to your accountant or the tax officer.', confirm: 'Send zip', details: [['Invoices', String(chosen.length)], ['To', 'tax.officer@hmrc.example']], onConfirm: () => { act.sendEmail({ kind: 'Bill bundle', to: 'tax.officer@hmrc.example', subject: 'Requested bills', body: 'Bills attached as a zip.', attachments: bills.filter((b) => chosen.includes(b.id)).map((b) => b.ref) }); toast('Zip sent (simulated)'); } }); }} />
    </View>
  );
}

function SendLegal({ clientId, close }: { clientId: string; close: () => void }) {
  const s = useApp();
  const docs = s.legalDocs.filter((d) => d.partyId === clientId);
  const [chosen, setChosen] = useState<string[]>(docs.map((d) => d.id));
  const [to, setTo] = useState('tax.officer@hmrc.example');
  const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim());
  return (
    <View style={{ gap: 12 }}>
      <Group empty="No legal documents">{docs.map((d) => <CheckRow key={d.id} label={d.name} sub={d.kind} on={chosen.includes(d.id)} onPress={() => setChosen(chosen.includes(d.id) ? chosen.filter((x) => x !== d.id) : [...chosen, d.id])} />)}</Group>
      <Field label="Send to (tax officer or accountant)" value={to} onChangeText={setTo} autoCapitalize="none" keyboardType="email-address" />
      <Button icon={Send} title={`Send ${chosen.length} as one zip`} disabled={!chosen.length || !ok} onPress={() => { act.sendLegalDocs(chosen, to.trim()); close(); celebrate('plane'); setTimeout(() => toast(`Sent to ${to.trim()} (simulated)`), 900); }} />
    </View>
  );
}

export function Limit({ clientId, current, close }: { clientId: string; current: number; close: () => void }) {
  const [v, setV] = useState(String(current));
  return (
    <View style={{ gap: 14 }}>
      <Field label="Credit limit (GBP)" prefix="£" keyboardType="number-pad" value={v} onChangeText={setV} />
      <Button title="Save limit" onPress={() => { act.setCreditLimit(clientId, priceInput(v)); close(); toast('Credit limit updated'); }} />
    </View>
  );
}

/** A button that sits on the dark balance card. */
function HeroButton({ icon: Icon, title, onPress, primary }: { icon: LucideIcon; title: string; onPress: () => void; primary?: boolean }) {
  const fg = primary ? '#16181B' : '#FFFFFF';
  return (
    <Press onPress={onPress} accessibilityLabel={title} style={{ flex: 1, height: 44, borderRadius: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 12, backgroundColor: primary ? '#FFFFFF' : 'rgba(255,255,255,0.16)' }}>
      <Icon size={16} color={fg} strokeWidth={2} />
      <T v="small" numberOfLines={1} color={fg} style={{ fontFamily: font.medium }}>{title}</T>
    </Press>
  );
}

function MobilePartyPage() {
  const s = useApp();
  const t = useTheme();
  const { id, tab: start } = useLocalSearchParams<{ id: string; tab?: string }>();
  const [tab, setTab] = useState<Tab>((start && (LEGACY[start] ?? start)) as Tab || 'overview');
  const [filter, setFilter] = useState('all');
  const [period, setPeriod] = useState('all');
  const [showAll, setShowAll] = useState(false);
  const p = s.parties.find((x) => x.id === id);
  const mine = myClientIds(s);
  if (!p || (mine && (p.kind !== 'client' || !mine.has(p.id)))) return <Restricted what="This client" />;

  const isClient = p.kind === 'client';
  const side = isClient ? 'buyer' : 'supplier';
  const manage = s.role === 'owner' || (s.role === 'admin' && s.settings.adminPerms['Manage client mapping']);
  const probation = s.role === 'employee' && me(s).probation;
  const credit = creditRows(s, 'ALL').find((r) => r.client.id === p.id);
  const deals = visibleDeals(s, 'ALL').filter((d) => (isClient ? d.clientId : d.supplierId) === p.id);
  const docs = s.docs.filter((d) => d.partyId === p.id && !(!canSeeCost(s) && (d.type === 'PO' || d.type === 'SINV')) && (!mine || deals.some((x) => x.id === d.dealId) || d.byId === me(s).id));
  const open = docs.filter((d) => d.type === (isClient ? 'INV' : 'PO') && docOutstanding(d) > 0 && !['draft', 'pending', 'rejected', 'changes'].includes(d.status)).sort((a, b) => a.due.localeCompare(b.due));
  const openGBP = open.reduce((a, d) => a + toGBP(docOutstanding(d), d.currency), 0);
  const late = open.filter((d) => overdueDays(d) > 0);
  const ledger = partyLedger(s, p.id);
  // Money taken in advance on deals not yet invoiced lowers the ledger balance but not the unpaid-invoice total.
  const advances = Math.max(0, openGBP - ledger.balance);
  const payHidden = isMasked(s, p.id, 'payments');
  const memory = s.role === 'owner' ? s.memories.find((m) => m.subject === p.name) : undefined;
  const owing = deals.filter((d) => ['active', 'completed'].includes(d.status) && (isClient ? d.type !== 'buy' && dealBalance(s, d) > 0 : d.type !== 'sell' && supplierBalance(s, d) > 0));
  const emails = s.emails.filter((e) => e.partyId === p.id || [p.email, p.financeEmail].includes(e.to) || deals.some((d) => d.id === e.dealId)).sort((a, b) => b.at.localeCompare(a.at));
  const legal = s.legalDocs.filter((d) => d.partyId === p.id);
  const done = deals.filter((d) => d.status === 'completed');
  const billed = deals.filter((d) => d.status !== 'cancelled').reduce((a, d) => a + toGBP(dealValue(d), d.currency), 0);
  const record = canRecord(s) && owing.length > 0;

  const statement = () => confirm({
    title: 'Send statement?', message: `A statement of account for ${p.name}, up to today.`, confirm: 'Send statement',
    details: [['To', isMasked(s, p.id, 'contacts') ? 'Their accounts team' : p.financeEmail ?? p.email], ['Balance', money(ledger.balance)], ['Entries', String(ledger.entries.length)]],
    onConfirm: () => { act.sendEmail({ kind: 'Statement', to: p.financeEmail ?? p.email, subject: `Statement of account · ${p.name}`, body: `Balance to ${dateFull(TODAY.toISOString())}: ${money(ledger.balance)}.`, attachments: [`Statement ${p.name}.pdf`] }); celebrate('plane'); setTimeout(() => toast('Statement sent (simulated)'), 900); },
  });

  // Rare, manager-only things. The sheet only exists when it has something in it.
  const moreRows: { title: string; sub: string; icon: LucideIcon; run: () => void }[] = [
    ...(isClient && manage ? [
      { title: 'Credit limit', sub: payHidden ? 'Change the limit' : `Now ${money(p.creditLimit)}`, icon: Receipt, run: () => openSheet('Credit limit', (c) => <Limit clientId={p.id} current={p.creditLimit} close={c} />) },
      { title: 'Reassign client', sub: `Mapped to ${userById(s, p.ownerId)?.name ?? 'nobody'}`, icon: BadgeCheck, run: () => pick('Assign to', traders(s).map((u) => ({ key: u.id, title: u.name })), (u) => confirm({ title: 'Reassign client?', message: `${p.name} moves to ${userById(s, u)!.name}.`, confirm: 'Reassign', onConfirm: () => { act.assignClient(p.id, u); toast('Client reassigned'); } }), p.ownerId) },
      { title: 'Who can see this client', sub: 'Mapping and time-limited access', icon: Network, run: () => go('/map-clients') },
    ] : []),
    ...(!p.vatVerified && s.role !== 'employee' ? [{ title: 'Verify VAT number', sub: p.vat, icon: BadgeCheck, run: () => { act.verifyVat(p.id); toast('VAT number verified (simulated check)'); } }] : []),
    ...(!isClient ? [{ title: 'Payments to this supplier', sub: 'Every payment, with filters', icon: Wallet, run: () => go(`/collections?side=supplier&client=${p.id}`) }] : []),
  ];
  const openMore = () => openSheet(p.name, (close) => (
    <Group>{moreRows.map((r) => <ListRow key={r.title} left={<IconBadge icon={r.icon} size={34} />} title={r.title} sub={r.sub} chevron onPress={() => { close(); setTimeout(r.run, 80); }} />)}</Group>
  ));

  /* ───────── the balance, and what to do about it ───────── */
  const next = open.find((d) => !overdueDays(d));
  const hero = isClient ? (
    <GrainCard swatch="slate" radius={28} style={{ padding: 18, gap: 14 }}>
      <Row between top>
        <View style={{ flex: 1, gap: 2 }}>
          <T v="small" color="rgba(255,255,255,0.8)">{openGBP > 0 ? 'Owes you' : 'Balance'}</T>
          <T color="#FFFFFF" numberOfLines={1} style={{ fontFamily: font.light, fontSize: 38, lineHeight: 44, letterSpacing: -1.4, fontVariant: ['tabular-nums'] }}>{money(openGBP)}</T>
          <T v="small" color="rgba(255,255,255,0.8)">
            {late.length ? `${late.length === open.length ? 'All overdue' : `${compact(late.reduce((a, d) => a + toGBP(docOutstanding(d), d.currency), 0))} overdue`} · oldest ${Math.max(...late.map(overdueDays))} days late` : next ? `Nothing overdue · next due ${date(next.due)}` : 'All paid up'}
          </T>
        </View>
        {credit ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 26, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.14)' }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: STATUS_DOT[credit.status] ?? '#FFFFFF' }} />
            <T v="caption" color="#FFFFFF">{credit.status}</T>
          </View>
        ) : null}
      </Row>
      {credit && !payHidden ? (
        <View style={{ gap: 6 }}>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}>
            <View style={{ width: `${Math.min(100, Math.round(credit.used * 100))}%`, height: 6, borderRadius: 3, backgroundColor: STATUS_DOT[credit.status] ?? '#FFFFFF' }} />
          </View>
          <Row between>
            <T v="caption" color="rgba(255,255,255,0.72)">{Math.round(credit.used * 100)}% of {compact(p.creditLimit)} limit</T>
            <T v="caption" color="rgba(255,255,255,0.72)">{lastReminderText(s, p)}</T>
          </Row>
        </View>
      ) : <T v="caption" color="rgba(255,255,255,0.72)">{lastReminderText(s, p)}</T>}
      {openGBP > 0 || record ? (
        <Row gap={8}>
          {openGBP > 0 ? <HeroButton primary={late.length > 0 || !record} icon={Send} title="Send reminder" onPress={() => openReminder(p.id)} /> : null}
          {record ? <HeroButton primary={!late.length} icon={Plus} title="Record payment" onPress={() => openRecordPayment({ clientId: p.id, side })} /> : null}
        </Row>
      ) : null}
    </GrainCard>
  ) : (
    <GrainCard swatch="sand" radius={28} style={{ padding: 18, gap: 14 }}>
      <View style={{ gap: 2 }}>
        <T v="small" color="rgba(255,255,255,0.8)">{openGBP > 0 ? 'You owe them' : 'Balance'}</T>
        <T color="#FFFFFF" numberOfLines={1} style={{ fontFamily: font.light, fontSize: 38, lineHeight: 44, letterSpacing: -1.4, fontVariant: ['tabular-nums'] }}>{money(openGBP)}</T>
        <T v="small" color="rgba(255,255,255,0.8)">{open.length ? `${open.length} unpaid order${open.length === 1 ? '' : 's'}` : 'Nothing owed'} · reliability {p.reliability}/100 · {p.onTimePct}% on time</T>
      </View>
      {record ? <Row><HeroButton primary icon={Wallet} title="Pay supplier" onPress={() => openRecordPayment({ clientId: p.id, side })} /></Row> : null}
    </GrainCard>
  );

  /* ───────── everyday actions ───────── */
  const actions = isClient ? (
    <Row gap={4} style={{ alignItems: 'flex-start' }}>
      <CircleAction filled icon={Handshake} label="New deal" onPress={() => go(`/deal/new?client=${p.id}`)} />
      <CircleAction icon={FilePlus2} label="Proforma" onPress={() => go(`/pi/new?client=${p.id}`)} />
      <CircleAction icon={Mail} label="Email" onPress={() => go(`/alerts/email?client=${p.id}`)} />
      <CircleAction icon={FileText} label="Statement" onPress={statement} />
      {moreRows.length ? <CircleAction icon={MoreHorizontal} label="More" onPress={openMore} /> : null}
    </Row>
  ) : (
    <Row gap={4} style={{ alignItems: 'flex-start' }}>
      <CircleAction filled icon={Plus} label="New order" onPress={() => go(`/po/new?supplier=${p.id}`)} />
      <CircleAction icon={Mail} label="Email" onPress={() => go(`/alerts/email?client=${p.id}`)} />
      {moreRows.length ? <CircleAction icon={MoreHorizontal} label="More" onPress={openMore} /> : null}
    </Row>
  );

  /* ───────── overview ───────── */
  const mailSheet = () => openSheet(`Emails · ${emails.length}`, () => (
    <Group>{emails.map((e) => <ListRow key={e.id} left={<IconBadge icon={Mail} size={34} />} title={e.subject} sub={`${e.kind} · ${dateFull(e.at)}`} />)}</Group>
  ));
  const overview = (
    <>
      {open.length ? (
        <Section title={isClient ? 'Unpaid invoices' : 'Unpaid orders'} action={open.length > 4 ? `See all ${open.length}` : undefined} onAction={() => { setTab('ledger'); setFilter('invoices'); }}>
          <Group>
            {open.slice(0, 4).map((d) => (
              <ListRow key={d.id} title={d.ref} sub={overdueDays(d) ? `${overdueDays(d)} days late · was due ${date(d.due)}` : `Due ${date(d.due)}`}
                value={money(docOutstanding(d), d.currency)} tone={overdueDays(d) ? 'bad' : undefined} chevron onPress={() => go(`/doc/${d.id}`)} />
            ))}
          </Group>
        </Section>
      ) : null}

      <Section title="Contact">
        <Protected clientId={p.id} field="contacts">
          <Card style={{ gap: 4 }}>
            <Row gap={12}><Avatar name={p.contact} size={44} /><View style={{ flex: 1 }}><T v="strong">{p.contact}</T><T v="caption" faint>{isClient ? 'Client' : 'Supplier'} since {dateFull(p.since)}</T></View></Row>
            <Row style={{ marginTop: 10 }}><Mail size={14} color={t.text3} /><T v="small">{probation ? 'Hidden by the owner' : p.email}</T></Row>
            <Row style={{ marginTop: 6 }}><Phone size={14} color={t.text3} /><T v="small">{probation ? 'Hidden by the owner' : p.phone}</T></Row>
          </Card>
        </Protected>
        {isClient && !isMasked(s, p.id, 'contacts') ? <FinanceContact partyId={p.id} /> : null}
      </Section>

      <Section title="Emails" action={emails.length > 3 ? `See all ${emails.length}` : undefined} onAction={mailSheet}>
        <Group empty="Nothing sent to them yet">
          {emails.slice(0, 3).map((e) => (
            <ListRow key={e.id} left={<IconBadge icon={Mail} size={34} />} title={e.subject} sub={`${e.kind} · ${dateFull(e.at)}`} chevron
              onPress={() => openSheet(e.subject, () => <View style={{ gap: 8 }}><T>{e.body}</T>{e.attachments.length ? <T v="caption" faint>Attached: {e.attachments.join(', ')}</T> : null}</View>, `${e.kind} to ${isMasked(s, p.id, 'contacts') ? 'their team' : e.to}`)} />
          ))}
        </Group>
      </Section>

      <Section title="Details">
        <Card style={{ gap: 10 }}>
          <KV k="Country" v={`${p.country} · TVD ${p.company}`} />
          {isClient ? <KV k="Looked after by" v={userById(s, p.ownerId)?.name ?? 'Nobody yet'} /> : null}
          <KV k="Deals" v={`${deals.length} · ${done.length} completed`} />
          <KV k={isClient ? 'Billed' : 'Ordered'} v={compact(billed)} />
          {canSeeProfit(s) && isClient ? <KV k="Profit made" v={money(deals.filter((d) => d.status !== 'cancelled').reduce((a, d) => a + toGBP(dealProfit(d), d.currency), 0))} tone="good" /> : null}
        </Card>
        <Protected clientId={p.id} field="legal" compact>
          <Card><KV k="VAT number" v={`${p.vat}${p.vatVerified ? ' · verified' : ' · not verified'}`} tone={p.vatVerified ? undefined : 'warn'} /></Card>
        </Protected>
      </Section>
      {memory ? <Card style={{ gap: 4 }}><T v="overline" muted>Assistant memory</T><T>{memory.text}</T></Card> : null}
    </>
  );

  /* ───────── ledger ───────── */
  const cutoff = period === 'all' ? '' : new Date(TODAY.getTime() - Number(period) * 86_400_000).toISOString().slice(0, 10);
  const rows = [...ledger.entries].reverse().filter((e) => (!cutoff || e.at.slice(0, 10) >= cutoff) && (filter === 'all' || (filter === 'invoices' ? ['invoice', 'debit'].includes(e.kind) : filter === 'payments' ? e.kind === 'payment' || e.kind === 'refund' : e.kind === 'credit')));
  const ledgerTab = (
    <>
      <Row between>
        <T v="small" muted>{isClient ? 'Billed' : 'Ordered'} {compact(ledger.billed)} · {isClient ? 'received' : 'paid'} {compact(ledger.settled)}</T>
        <Pressable accessibilityRole="button" accessibilityLabel="Change period" hitSlop={8} onPress={() => pick('Period', PERIODS, (k) => { setPeriod(k); setShowAll(false); }, period)} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
          <T v="small" color={t.accent} style={{ fontFamily: font.medium }}>{PERIODS.find((x) => x.key === period)!.title}</T><ChevronDown size={14} color={t.accent} />
        </Pressable>
      </Row>
      <Chips bleed={false} value={filter} onChange={(k) => { setFilter(k); setShowAll(false); }} options={[{ key: 'all', label: 'All' }, { key: 'invoices', label: isClient ? 'Invoices' : 'Orders' }, { key: 'payments', label: 'Payments' }, ...(isClient ? [{ key: 'credit', label: 'Credit notes' }] : [])]} />
      <Group empty="Nothing in this view">
        {(showAll ? rows : rows.slice(0, 10)).map((e) => {
          const pay = e.kind === 'payment' || e.kind === 'refund';
          return <ListRow key={e.id} left={<IconBadge icon={pay ? Receipt : FileText} tone={pay ? 'good' : e.kind === 'credit' ? 'info' : 'neutral'} size={34} />} title={e.title}
            sub={`${date(e.at)} · ${pay && payHidden ? 'Details hidden' : e.sub}`} value={`${e.delta < 0 ? '−' : ''}${money(e.amount, e.currency)}`} valueSub={Math.abs(e.balance) < 1 ? 'Settled' : e.balance < 0 ? `In credit ${compact(-e.balance)}` : `${isClient ? 'Owes' : 'You owe'} ${compact(e.balance)}`} tone={e.delta < 0 ? 'good' : undefined} chevron={!!e.route} onPress={e.route ? () => go(e.route!) : undefined} />;
        })}
      </Group>
      {rows.length > 10 ? <Button small kind="ghost" title={showAll ? 'Show fewer' : `See all ${rows.length} entries`} onPress={() => setShowAll(!showAll)} /> : null}
      <T v="caption" faint center>
        Each line shows its own currency; the running balance is in pounds{advances > 1 ? `. The balance is ${compact(advances)} lower than the unpaid invoices because that much was paid in advance on deals not invoiced yet` : ''}.
      </T>
    </>
  );

  /* ───────── deals ───────── */
  const dealList = deals.filter((d) => filter === 'all' || (filter === 'completed' ? d.status === 'completed' : ['active', 'pending'].includes(d.status)));
  const dealsTab = (
    <>
      <Chips bleed={false} value={filter} onChange={setFilter} options={[{ key: 'all', label: 'All', count: deals.length }, { key: 'active', label: 'Active', count: deals.filter((d) => d.status === 'active' || d.status === 'pending').length }, { key: 'completed', label: 'Completed', count: done.length }]} />
      {dealList.length ? <Group>{dealList.map((d) => <DealRow key={d.id} s={s} d={d} />)}</Group>
        : <Empty icon={Handshake} title="No deals here" sub={isClient ? 'Deals with this client appear here.' : 'Orders from this supplier appear here.'} action={isClient ? 'Start a deal' : 'Raise an order'} onAction={() => go(isClient ? `/deal/new?client=${p.id}` : `/po/new?supplier=${p.id}`)} />}
    </>
  );

  /* ───────── files ───────── */
  const kinds = [...new Set(docs.map((d) => d.type))];
  const shown = docs.filter((d) => filter === 'all' || d.type === filter).sort((a, b) => b.date.localeCompare(a.date));
  const filesTab = (
    <>
      <Chips bleed={false} value={filter} onChange={(k) => { setFilter(k); setShowAll(false); }} options={[{ key: 'all', label: 'All', count: docs.length }, ...kinds.map((k) => ({ key: k, label: KIND_NAME[k] ?? k, count: docs.filter((d) => d.type === k).length }))]} />
      <Section title={`${filter === 'all' ? 'Documents' : KIND_NAME[filter] ?? filter} · ${shown.length}`} action={isClient && !probation && docs.some((d) => d.type === 'INV') ? 'Send as zip' : undefined} onAction={() => openSheet('Send invoices as zip', (c) => <Bills clientId={p.id} close={c} />)}>
        <Group empty="No documents yet">{(showAll ? shown : shown.slice(0, 8)).map((d) => <DocRow key={d.id} s={s} d={d} showParty={false} />)}</Group>
      </Section>
      {shown.length > 8 ? <Button small kind="ghost" title={showAll ? 'Show fewer' : `See all ${shown.length}`} onPress={() => setShowAll(!showAll)} /> : null}

      {isClient && !probation ? (
        <Protected clientId={p.id} field="legal">
          <Section title="Legal documents" action="Add" onAction={() => pick('Kind of document', LEGAL_KINDS.map((k) => ({ key: k, title: k })), (kind) => pick('Choose a file (simulated)', [`${p.name} ${kind}.pdf`, `${kind} (certified copy).pdf`].map((n) => ({ key: n, title: n })), (name) => { act.addLegalDoc({ partyId: p.id, name, kind }); toast('Legal document filed'); }))}>
            <Group empty="No legal documents on file">
              {legal.map((d) => (
                <ListRow key={d.id} left={<FileCheck2 size={18} color="#5C6E0E" />} title={d.name} sub={`${d.kind} · ${dateFull(d.at)}${d.sentTo ? ` · sent to ${d.sentTo}` : ''}`}
                  right={<Pressable hitSlop={10} accessibilityLabel={`Delete ${d.name}`} onPress={() => undoable('Document removed', () => act.deleteLegalDoc(d.id))}><Trash2 size={16} color="#E0483E" /></Pressable>} />
              ))}
            </Group>
            {legal.length ? <Button small kind="secondary" icon={Archive} title="Send to tax officer or accountant" onPress={() => openSheet('Send legal documents', (close) => <SendLegal clientId={p.id} close={close} />)} /> : null}
          </Section>
        </Protected>
      ) : null}
    </>
  );

  return (
    <Screen eyebrow={`${isClient ? 'Client' : 'Supplier'} · ${p.country} · TVD ${p.company}`} title={p.name} gap={16}>
      {hero}
      {actions}
      <Segmented value={tab} onChange={(k) => { setTab(k); setFilter('all'); setPeriod('all'); setShowAll(false); }}
        options={[{ key: 'overview', label: 'Overview' }, { key: 'ledger', label: 'Ledger' }, { key: 'deals', label: `Deals${deals.length ? ` ${deals.length}` : ''}` }, { key: 'files', label: 'Files' }]} />
      {tab === 'overview' ? overview : tab === 'ledger' ? ledgerTab : tab === 'deals' ? dealsTab : filesTab}
    </Screen>
  );
}

export default withWeb(MobilePartyPage, WebClient);
