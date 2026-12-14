import { useLocalSearchParams } from 'expo-router';
import { ArrowDown, Check, ChevronDown, FileText, Landmark, Mail, Paperclip, ShieldCheck, Upload } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition, ZoomIn } from 'react-native-reanimated';

import { DEAL_LABEL, DocRow, go, PaymentRow } from '@/components/common';
import { Avatar, Button, Card, Chips, Field, Group, haptic, IconBadge, KV, ListRow, Pill, Progress, Row, Section, Status, T } from '@/components/core';
import { Donut } from '@/components/charts';
import { celebrate } from '@/components/delight';
import { MoneyCard, openRecordPayment } from '@/components/collect';
import { priceInput } from '@/components/form';
import { confirm, openSheet, pick, toast } from '@/components/overlay';
import { FinanceContact } from '@/components/send';
import { rateLine, showMoney } from '@/lib/display';
import { Restricted, Screen } from '@/components/screen';
import { DOC_LABEL, STAGE_DOC, STAGE_LABEL, STAGES } from '@/data/seed';
import type { Deal, StageKey } from '@/data/types';
import { convert, date, dateFull, money, SYM, time } from '@/lib/format';
import {
  canApprove, dealBalance, canSeeBanks as canSeeBanksFor, canSeeCost, canSeeProfit, compliance, dealCost, dealMargin, dealProfit, dealUnits, dealValue, partyName, paymentStatus, productById,
  shippingStatus, userById, visibleDeals,
} from '@/store/selectors';
import { act, bankFor, getState, nextStage, useApp } from '@/store/store';
import { useTheme } from '@/theme';
import { GrainCard } from '@/components/premium';

export { runNextStage } from '@/components/stage';
import { runNextStage } from '@/components/stage';
import WebDeal from '@/web/pages/deal';
import { withWeb } from '@/web/route';

function Timeline({ d }: { d: Deal }) {
  const t = useTheme();
  const s = useApp();
  const next = nextStage(d);
  const [open, setOpen] = useState<StageKey | undefined>(undefined);
  const expanded = open ?? next;
  return (
    <Card pad={16}>
      {STAGES[d.type].map((key, i, all) => {
        const done = d.done[key];
        const current = key === next && d.status === 'active';
        const isOpen = expanded === key;
        const docType = STAGE_DOC[key];
        const docs = s.docs.filter((x) => x.dealId === d.id && docType && x.type === docType && (canSeeCost(s) || (docType !== 'PO' && docType !== 'SINV')));
        const mails = s.emails.filter((e) => e.dealId === d.id && ((key === 'prealert' && e.kind === 'Pre-alert') || (key === 'shipAlert' && e.kind === 'Shipping alert') || (key === 'arrival' && e.kind === 'Arrival alert')));
        const person = userById(s, done?.byId ?? d.employeeId)?.name;
        return (
          <Animated.View key={key} layout={LinearTransition.springify().damping(22)} style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ alignItems: 'center', width: 24 }}>
              {done ? (
                <Animated.View entering={ZoomIn} style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: t.good, alignItems: 'center', justifyContent: 'center' }}><Check size={13} color="#FFF" strokeWidth={3} /></Animated.View>
              ) : (
                <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: current ? t.accent : t.line, alignItems: 'center', justifyContent: 'center' }}>{current ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t.accent }} /> : null}</View>
              )}
              {i < all.length - 1 ? <View style={{ flex: 1, width: 2, backgroundColor: done ? t.good : t.line, marginVertical: 2 }} /> : null}
            </View>
            <View style={{ flex: 1, paddingBottom: i < all.length - 1 ? 18 : 0 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${STAGE_LABEL[key].title}, ${done ? 'done' : current ? 'next' : 'upcoming'}`} accessibilityState={{ expanded: isOpen }} aria-expanded={isOpen}
                onPress={() => { haptic('select'); setOpen(isOpen ? ('' as StageKey) : key); }}>
                <Row between>
                  <View style={{ flex: 1 }}>
                    <T v="strong" color={done || current ? t.text : t.text3}>{STAGE_LABEL[key].title}</T>
                    <T v="caption" faint>{done ? `${dateFull(done.at)} · ${person}` : current ? 'Next step' : 'Upcoming'}</T>
                  </View>
                  <ChevronDown size={15} color={t.text3} style={{ transform: [{ rotate: isOpen ? '180deg' : '0deg' }] }} />
                </Row>
              </Pressable>
              {isOpen ? (
                <Animated.View entering={FadeIn} style={{ marginTop: 8, backgroundColor: t.surfaceAlt, borderRadius: 14, padding: 11, gap: 8 }}>
                  <KV k="Status" v={done ? 'Complete' : current ? 'Waiting for action' : 'Not started'} />
                  <KV k="Date" v={done ? `${dateFull(done.at)}, ${time(done.at)}` : '—'} />
                  <KV k="Responsible" v={person ?? '—'} />
                  {docs.map((x) => (
                    <Pressable key={x.id} accessibilityRole="link" accessibilityLabel={`Open ${x.ref}`} onPress={() => go(`/doc/${x.id}`)}>
                      <Row style={{ backgroundColor: t.surface, borderRadius: 10, padding: 10 }}><FileText size={15} color={t.accent} /><T v="small" style={{ flex: 1 }}>{x.ref}</T><Status s={x.status} /></Row>
                    </Pressable>
                  ))}
                  {mails.map((m) => <Row key={m.id}><Mail size={14} color={t.text3} /><T v="small" muted style={{ flex: 1 }}>{m.kind} sent to {m.to}</T></Row>)}
                  {!docs.length && docType ? <T v="small" faint>No {DOC_LABEL[docType].toLowerCase()} on file yet.</T> : null}
                  {key === 'proforma' && done && d.clientId ? <FinanceContact partyId={d.clientId} doc={docs[0]} /> : null}
                  {current ? <Button small title={STAGE_LABEL[key].action} onPress={() => runNextStage(d)} /> : null}
                  {done && docType && docs[0] ? <Button small kind="ghost" title="Open document" onPress={() => go(`/doc/${docs[0].id}`)} /> : null}
                </Animated.View>
              ) : null}
            </View>
          </Animated.View>
        );
      })}
    </Card>
  );
}

/** Shows both sides of a back-to-back deal and how they connect. */
export function B2BLink({ d }: { d: Deal }) {
  const t = useTheme();
  const s = useApp();
  const side = (label: string, name: string, value: string, status: string, color: string) => (
    <View style={{ flexDirection: 'row', gap: 12, backgroundColor: t.surface, borderRadius: 16, borderWidth: 1, borderColor: t.line, padding: 13 }}>
      <View style={{ width: 4, borderRadius: 2, backgroundColor: color }} />
      <View style={{ flex: 1 }}><T v="overline" muted>{label}</T><T v="strong">{name}</T><T v="caption" faint>{status}</T></View>
      <T v="figure" style={{ fontSize: 20 }}>{value}</T>
    </View>
  );
  const po = s.docs.find((x) => x.dealId === d.id && x.type === 'PO');
  return (
    <View style={{ gap: 0 }}>
      {side('Buying side', partyName(s, d.supplierId), canSeeCost(s) ? money(dealCost(d), d.currency) : 'Hidden', po ? (canSeeCost(s) ? `${po.ref} · ${money(po.paid, d.currency)} paid` : 'PO raised') : 'PO not yet raised', t.info)}
      <View style={{ alignItems: 'center', paddingVertical: 2 }}>
        <View style={{ width: 1.5, height: 10, backgroundColor: t.accent }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderColor: t.accent, backgroundColor: t.accentSoft, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 6 }}>
          <ArrowDown size={13} color={t.accent} />
          <T v="caption" color={t.accent}>{dealUnits(d)} units{canSeeProfit(s) ? ` · margin ${money(dealProfit(d), d.currency)} (${dealMargin(d).toFixed(1)}%)` : ''}</T>
        </View>
        <View style={{ width: 1.5, height: 10, backgroundColor: t.accent }} />
      </View>
      {side('Selling side', partyName(s, d.clientId), money(dealValue(d), d.currency), paymentStatus(s, d), t.good)}
    </View>
  );
}

function MobileDealDetail() {
  const t = useTheme();
  const s = useApp();
  const { id } = useLocalSearchParams<{ id: string }>();
  const d = visibleDeals(s, 'ALL').find((x) => x.id === id);
  const [allDocs, setAllDocs] = useState(false);
  const [allAudit, setAllAudit] = useState(false);
  if (!d) return <Restricted what="This deal" />;
  const stages = STAGES[d.type];
  const progress = stages.filter((k) => d.done[k]).length / stages.length;
  const next = nextStage(d);
  const docs = s.docs.filter((x) => x.dealId === d.id && (canSeeCost(s) || (x.type !== 'PO' && x.type !== 'SINV')));
  const pays = s.payments.filter((p) => p.dealId === d.id && (canSeeCost(s) || (p.kind !== 'paid' && p.kind !== 'advance_paid')));
  const outgoing = pays.filter((p) => p.amount < 0);
  const mails = s.emails.filter((e) => e.dealId === d.id);
  const comp = compliance(s, d);
  const audit = s.activity.filter((a) => a.target.includes(d.ref));
  const employee = userById(s, d.employeeId)!;

  const footer = d.status === 'pending' ? (
    canApprove(s) ? (
      <Row gap={10}>
        <Button flex kind="danger" title="Reject" onPress={() => confirm({ title: `Reject ${d.ref}?`, message: 'The deal moves to Cancelled.', danger: true, confirm: 'Reject deal', onConfirm: () => { act.cancelDeal(d.id, 'Rejected at approval'); toast('Deal rejected'); } })} />
        <Button flex title="Approve deal" style={{ flex: 2 }} onPress={() => confirm({ title: `Approve ${d.ref}?`, message: d.type === 'sell' ? 'Stock will be reserved for this client.' : 'The deal becomes active.', confirm: 'Approve', details: [['Value', money(dealValue(d), d.currency)]], onConfirm: () => { act.approveDeal(d.id); celebrate('stamp', 'Approved'); } })} />
      </Row>
    ) : <T v="small" muted center>Waiting for an admin or the owner to approve.</T>
  ) : d.status === 'active' && next ? <Button title={STAGE_LABEL[next].action} onPress={() => runNextStage(d)} /> : undefined;

  return (
    <Screen eyebrow={`${d.ref} · ${DEAL_LABEL[d.type]}`} title={partyName(s, d.clientId ?? d.supplierId)} footer={footer}>
      <Animated.View entering={FadeInDown.duration(350)}><GrainCard swatch="olive" radius={34} style={{ padding: 18, gap: 14 }}>
        <Row between>
          <View style={{ flex: 1 }}>
            <T v="overline" color="rgba(255,255,255,0.8)">Deal value · {s.settings.displayCurrency === 'DEAL' ? d.currency : s.settings.displayCurrency}</T>
            <T v="display" color={'#FFFFFF'} numberOfLines={1} adjustsFontSizeToFit>{showMoney(s, dealValue(d), d.currency)}</T>
            <T v="small" color={'rgba(255,255,255,0.72)'}>{canSeeProfit(s) && d.type !== 'buy' ? `Profit ${money(dealProfit(d), d.currency)} · ${dealMargin(d).toFixed(1)}% margin` : `${dealUnits(d)} units`}</T>
          </View>
          <Donut size={78} width={7} parts={[{ value: progress, color: '#FFFFFF' }, { value: 1 - progress, color: 'rgba(255,255,255,0.22)' }]}>
            <T v="strong" color={'#FFFFFF'}>{Math.round(progress * 100)}%</T>
          </Donut>
        </Row>
        <Row wrap><Status s={d.status} /><Status s={paymentStatus(s, d)} /><Pill label={shippingStatus(d)} tone="info" />{d.source === 'mercer' ? <Pill label="Mercer match" tone="accent" /> : null}</Row>
      </GrainCard></Animated.View>

      <Card style={{ gap: 10 }}>
        <Row between><T v="strong">View this deal in</T><T v="caption" faint numberOfLines={1} style={{ flexShrink: 1 }}>{d.currency} is the deal currency</T></Row>
        <Chips bleed={false} value={s.settings.displayCurrency} onChange={(c) => act.setDisplayCurrency(c)} options={[{ key: 'DEAL', label: `Deal (${d.currency})` }, { key: 'GBP', label: 'GBP' }, { key: 'EUR', label: 'EUR' }, { key: 'USD', label: 'USD' }]} />
        {s.settings.displayCurrency !== 'DEAL' && s.settings.displayCurrency !== d.currency ? <T v="caption" faint>Live reference rates. {rateLine(s)}</T> : null}
      </Card>

      {d.type === 'b2b' ? <Section title="How the two sides connect"><B2BLink d={d} /></Section> : null}

      {d.type !== 'buy' ? <Section title="Buyer payments"><MoneyCard d={d} side="buyer" /></Section> : null}
      {d.type !== 'sell' && canSeeCost(s) ? <Section title="Supplier payments"><MoneyCard d={d} side="supplier" /></Section> : null}

      <Card>
        {d.clientId ? <ListRow title={partyName(s, d.clientId)} sub="Client" chevron onPress={() => go(`/client/${d.clientId}`)} /> : null}
        {d.supplierId ? <ListRow title={partyName(s, d.supplierId)} sub="Supplier" chevron onPress={() => go(`/client/${d.supplierId}`)} /> : null}
        <ListRow left={<Avatar name={employee.name} size={34} />} title={employee.name} sub="Assigned employee" />
        <View style={{ paddingHorizontal: 14 }}>
          <KV k="Company" v={s.companies[d.company].short} />
          <KV k="Currency" v={d.currency} />
          <KV k="Payment terms" v={d.terms} />
          <KV k="VAT category" v={d.vatCategory} />
          <KV k="Created" v={dateFull(d.createdAt)} />
          {d.delivery ? <KV k="Delivery" v={d.delivery} /> : null}
          {d.notes ? <KV k="Notes" v={d.notes} /> : null}
        </View>
      </Card>

      <Section title="Products">
        <Group>{d.lines.map((l) => <ListRow key={l.productId} title={productById(s, l.productId).model} sub={`${l.qty} units${canSeeCost(s) ? ` · buy ${showMoney(s, l.buy, d.currency)}` : ''}${d.type !== 'buy' ? ` · sell ${showMoney(s, l.sell, d.currency)}` : ''}`} value={showMoney(s, l.qty * (d.type === 'buy' ? l.buy : l.sell), d.currency)} chevron onPress={() => go(`/product/${l.productId}`)} />)}</Group>
      </Section>

      {d.type !== 'buy' ? (() => {
        const bank = s.banks.find((b) => b.id === bankFor(s, d.company, d.currency))!;
        return (
          <Section title="Bank on this deal" action={canSeeBanksFor(s) ? 'Open bank' : undefined} onAction={() => go(`/finance/bank/${bank.id}`)}>
            <Card style={{ gap: 4 }}>
              <Row gap={12}><IconBadge icon={Landmark} tone="accent" /><View style={{ flex: 1 }}><T v="strong">{bank.name}</T><T v="caption" faint>{bank.currency} account · printed on the proforma and invoice</T></View></Row>
              <KV k="Account" v={bank.account} /><KV k={bank.currency === 'GBP' ? 'Sort code / IBAN' : 'IBAN'} v={bank.sortOrIban} /><KV k="SWIFT / BIC" v={bank.swift} />
            </Card>
          </Section>
        );
      })() : null}

      <Section title="Deal timeline"><Timeline d={d} /></Section>

      <Section title={`Documents · ${docs.length}`} action="Attach" onAction={() => pick('Attach a document', (['SINV', 'BPO', 'SHIP', 'AWB', 'OTHER'] as const).map((k) => ({ key: k, title: DOC_LABEL[k], sub: 'Choose from Files (simulated)' })), (type) => { act.uploadDoc({ type: type as 'SINV', dealId: d.id }); toast(`${DOC_LABEL[type as 'SINV']} attached`); })}>
        <Group empty="No documents yet">{(allDocs ? docs : docs.slice(0, 3)).map((x) => <DocRow key={x.id} s={s} d={x} showParty={false} />)}</Group>
        {docs.length > 3 ? <Button small kind="ghost" title={allDocs ? 'Show fewer' : `See all ${docs.length} documents`} onPress={() => setAllDocs(!allDocs)} /> : null}
      </Section>


      <Section title="Compliance" action="Checklist" onAction={() => go(`/compliance?deal=${d.id}`)}>
        <Card onPress={() => go(`/compliance?deal=${d.id}`)} label="Compliance checklist" style={{ gap: 8 }}>
          <Row between><Row><ShieldCheck size={17} color={t.accent} /><T v="strong">{comp.done} of {comp.items.length} complete</T></Row><Status s={comp.status} /></Row>
          <Progress value={comp.done / comp.items.length} tone={comp.status === 'Compliant' ? 'good' : 'warn'} />
        </Card>
      </Section>

      <Section title="Alerts on this deal" action="Compose" onAction={() => go(`/alerts/email?deal=${d.id}`)}>
        <Group empty="No emails sent yet">{mails.map((m) => <ListRow key={m.id} left={<Paperclip size={15} color={t.text3} />} title={m.subject} sub={`${m.to} · ${date(m.at)}`} onPress={() => openSheet(m.subject, () => <T>{m.body}</T>, `${m.kind} to ${m.to}`)} />)}</Group>
      </Section>

      {audit.length ? <Section title="Audit trail"><Group>{audit.slice(0, allAudit ? 30 : 3).map((a) => <ListRow key={a.id} title={a.action} sub={`${userById(s, a.userId)?.name} · ${date(a.at)} ${time(a.at)}${a.before ? ` · ${a.before} → ${a.after}` : ''}`} />)}</Group>{audit.length > 3 ? <Button small kind="ghost" title={allAudit ? 'Show fewer' : `See all ${audit.length} entries`} onPress={() => setAllAudit(!allAudit)} /> : null}</Section> : null}

      <Row gap={10}>
        <Button flex small kind="secondary" icon={Upload} title="Email documents" onPress={() => go(`/alerts/email?deal=${d.id}&type=Send+documents`)} />
        {(d.status === 'active' || d.status === 'pending') && canApprove(s) ? <Button flex small kind="danger" title="Cancel deal" onPress={() => confirm({ title: `Cancel ${d.ref}?`, message: 'Reserved stock is released. Posted payments stay in the ledger.', danger: true, confirm: 'Cancel deal', onConfirm: () => { act.cancelDeal(d.id, 'Cancelled by user'); toast('Deal cancelled'); } })} /> : null}
      </Row>
    </Screen>
  );
}

export default withWeb(MobileDealDetail, WebDeal);
