import { useLocalSearchParams } from 'expo-router';
import { BellRing, Check, Download, FileMinus2, FilePlus2, Handshake, Mail, MoreHorizontal, Paperclip, PenLine, Send, Share2, Ship, Trash2, UserRound, Wallet, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { Platform, Pressable, Share, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';

import { go } from '@/components/common';
import { Button, Card, Chips, Field, Group, IconBadge, ListRow, Pill, Row, Section, Status, T } from '@/components/core';
import { CircleAction } from '@/components/premium';
import { openReminder } from '@/components/remind';
import { Select } from '@/components/form';
import { DocumentPaper, downloadDocument } from '@/components/document';
import { celebrate } from '@/components/delight';
import { confirm, openSheet, pick, toast, undoable } from '@/components/overlay';
import { FinanceContact, SendDoc } from '@/components/send';
import { openRecordPayment } from '@/components/collect';
import { goBack, Restricted, Screen } from '@/components/screen';
import { DOC_LABEL } from '@/data/seed';
import type { Currency, Doc } from '@/data/types';
import { date, money, time } from '@/lib/format';
import { canApprove, docOutstanding, partyName, productById, userById, visibleDocs } from '@/store/selectors';
import { act, getState, useApp } from '@/store/store';
import WebDoc from '@/web/pages/doc';
import { withWeb } from '@/web/route';

export function Reason({ docId, action, close }: { docId: string; action: 'reject' | 'changes'; close: () => void }) {
  const [text, setText] = useState('');
  return (
    <View style={{ gap: 14 }}>
      <Field label="Reason for the author" multiline value={text} onChangeText={setText} />
      <Button kind={action === 'reject' ? 'danger' : 'primary'} title={action === 'reject' ? 'Reject' : 'Request changes'} disabled={!text.trim()}
        onPress={() => { act.docAction(docId, action, text.trim()); close(); toast(action === 'reject' ? 'Rejected' : 'Changes requested'); }} />
    </View>
  );
}

export function SplitInvoices({ doc, close }: { doc: Doc; close: () => void }) {
  const s = useApp();
  const [cur, setCur] = useState<Currency[]>(doc.lines.map(() => doc.currency));
  const count = new Set(cur).size;
  return (
    <View style={{ gap: 14 }}>
      {doc.lines.map((l, i) => (
        <View key={l.productId} style={{ gap: 6 }}>
          <T v="small">{l.qty} × {productById(s, l.productId).model}</T>
          <Chips bleed={false} value={cur[i]} onChange={(c) => setCur(cur.map((x, k) => (k === i ? c : x)))} options={['GBP', 'EUR', 'USD'] as const} />
        </View>
      ))}
      <Button title={count > 1 ? `Issue ${count} invoices` : `Issue one ${cur[0]} invoice`} onPress={() => { const id = act.splitInvoices(doc.id, cur); close(); toast('Invoicing done'); go(`/doc/${id}`); }} />
    </View>
  );
}

function MobileDocument() {
  const s = useApp();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const doc = visibleDocs(s, 'ALL').find((d) => d.id === id);
  if (!doc) return <Restricted what="This document" />;
  const paper = Math.min(width, 520) - 32;
  const deal = s.deals.find((d) => d.id === doc.dealId);
  const approver = canApprove(s);
  const supplierSide = doc.type === 'PO' || doc.type === 'SINV';
  const open = docOutstanding(doc) > 0 && (doc.type === 'PO' || doc.type === 'INV' || doc.type === 'PI') && !['pending', 'draft', 'rejected', 'changes'].includes(doc.status) && !doc.partyId.startsWith('ic_');
  const canPay = s.role === 'owner' || (s.role === 'admin' && s.settings.adminPerms['Record payments']);
  const hasInvoice = s.docs.some((x) => x.type === 'INV' && x.dealId === doc.dealId && !!doc.dealId);

  const remindable = doc.type === 'INV' && open && !supplierSide;
  const pay = () => (deal && deal.type !== (supplierSide ? 'sell' : 'buy')
    ? openRecordPayment({ dealId: deal.id, side: supplierSide ? 'supplier' : 'buyer' })
    : go(`/payment/new?kind=${supplierSide ? 'paid' : 'received'}&doc=${doc.id}`));
  const shipFiled = s.docs.some((x) => x.type === 'SHIP' && x.dealId === doc.dealId);
  // Everything else you can do with this document, in one sheet.
  const more = () => openSheet(doc.ref, (close) => {
    const row = (icon: typeof Download, title: string, sub: string, run: () => void) => <ListRow key={title} left={<IconBadge icon={icon} size={34} />} title={title} sub={sub} chevron onPress={() => { close(); setTimeout(run, 80); }} />;
    return (
      <Group>
        {row(Download, 'Download PDF', 'Save a copy to this device', () => downloadDocument(getState(), doc))}
        {doc.type === 'PI' && !hasInvoice && ['approved', 'sent', 'paid', 'part'].includes(doc.status) ? row(FilePlus2, 'Separate invoices per currency', 'Split the lines into one invoice per currency', () => openSheet('Separate invoices per currency', (c) => <SplitInvoices doc={doc} close={c} />)) : null}
        {doc.type === 'INV' && approver ? row(FileMinus2, 'Credit note', 'Reduce what the client owes', () => go(`/note/new?type=CN&invoice=${doc.id}`)) : null}
        {doc.type === 'INV' && approver ? row(FilePlus2, 'Debit note', 'Add a charge to this invoice', () => go(`/note/new?type=DN&invoice=${doc.id}`)) : null}
        {doc.type === 'INV' && doc.dealId ? row(Ship, shipFiled ? 'Replace shipping bill' : 'Upload shipping bill', 'Links it to this invoice and the sales report', () => pick('Upload shipping bill (simulated)', ['Shipping bill.pdf', 'Shipping bill (signed).pdf', 'Customs export entry.pdf'].map((n) => ({ key: n, title: n })), (n) => { act.uploadDoc({ type: 'SHIP', dealId: doc.dealId! }); act.attach(doc.id, n); toast('Shipping bill linked to this invoice and the sales report'); })) : null}
        {!doc.signed && (doc.type === 'PO' || doc.type === 'PI' || doc.type === 'BPO') ? row(PenLine, 'Upload signed copy', 'File the counter-signed version', () => { act.signDoc(doc.id); toast('Signed copy filed (simulated)'); }) : null}
      </Group>
    );
  });

  const share = async () => {
    const message = `${DOC_LABEL[doc.type]} ${doc.ref} · ${partyName(s, doc.partyId)} · ${money(doc.total, doc.currency)}`;
    act.logEvent('Shared document', doc.ref);
    if (Platform.OS === 'web') return toast('Share link copied (simulated)');
    try { await Share.share({ message }); } catch { toast('Sharing is not available', true); }
  };

  return (
    <Screen eyebrow={DOC_LABEL[doc.type]} title={doc.ref}>
      <Row wrap><Status s={doc.status} />{doc.signed ? <Pill label="Signed" tone="good" /> : null}{doc.stockEffect !== undefined ? <Pill label={doc.stockEffect ? 'Stock effect' : 'No stock effect'} tone="accent" /> : null}{docOutstanding(doc) > 0 && (doc.type === 'INV' || doc.type === 'PO') ? <Pill label={`${money(docOutstanding(doc), doc.currency)} outstanding`} tone="warn" /> : null}</Row>

      {/* The few things you do with a document, before the paper so they never need a scroll */}
      <Row gap={4} style={{ alignItems: 'flex-start' }}>
        {open && canPay ? <CircleAction filled icon={Wallet} label={supplierSide ? 'Pay' : 'Payment'} onPress={pay} /> : null}
        {remindable ? <CircleAction filled={!(open && canPay)} icon={BellRing} label="Remind" onPress={() => openReminder(doc.partyId, [doc.id])} /> : null}
        <CircleAction filled={!(open && canPay) && !remindable} icon={Mail} label="Email" onPress={() => openSheet('Send document', (close) => <SendDoc doc={doc} close={close} />)} />
        <CircleAction icon={Share2} label="Share" onPress={share} />
        <CircleAction icon={MoreHorizontal} label="More" onPress={more} />
      </Row>

      <Animated.View entering={ZoomIn.duration(300)} style={{ alignItems: 'center' }}><DocumentPaper state={s} doc={doc} width={paper} /></Animated.View>

      {(doc.status === 'pending' || doc.status === 'approved' || doc.status === 'draft' || doc.status === 'changes' || doc.status === 'rejected') ? (
        <Animated.View entering={FadeInDown}>
          <Card style={{ gap: 10 }}>
            <T v="heading">{doc.status === 'pending' ? 'Awaiting approval' : doc.status === 'approved' ? 'Approved' : doc.status === 'draft' ? 'Draft' : doc.status === 'changes' ? 'Changes requested' : 'Rejected'}</T>
            {doc.status === 'pending' && approver ? (
              <>
                <Button icon={Check} title="Approve" onPress={() => confirm({ title: `Approve ${doc.ref}?`, message: 'Approved documents can be sent to the counterparty.', confirm: 'Approve', onConfirm: () => { act.docAction(doc.id, 'approve'); celebrate('stamp', 'Approved'); } })} />
                <Row gap={8}>
                  <Button flex small kind="secondary" title="Request changes" onPress={() => openSheet('Request changes', (close) => <Reason docId={doc.id} action="changes" close={close} />)} />
                  <Button flex small kind="danger" icon={X} title="Reject" onPress={() => openSheet('Reject document', (close) => <Reason docId={doc.id} action="reject" close={close} />)} />
                </Row>
              </>
            ) : null}
            {doc.status === 'pending' && !approver ? <T muted>An admin will review this. You will be notified.</T> : null}
            {doc.status === 'approved' && approver ? <Button icon={Send} title="Send" onPress={() => openSheet('Send document', (close) => <SendDoc doc={doc} close={close} markSent />)} /> : null}
            {(doc.status === 'draft' || doc.status === 'changes' || doc.status === 'rejected') ? <Button title="Submit for approval" onPress={() => { act.docAction(doc.id, 'submit'); toast('Submitted for approval'); }} /> : null}
            {doc.status === 'draft' ? <Button small kind="ghost" icon={Trash2} title="Discard draft" onPress={() => confirm({ title: 'Discard this draft?', message: 'Only drafts can be discarded. Sent and approved documents are kept for the record.', confirm: 'Discard', danger: true, onConfirm: () => { undoable(`${doc.ref} discarded`, () => act.discardDoc(doc.id)); goBack(); } })} /> : null}
          </Card>
        </Animated.View>
      ) : null}

      {/* Where this document belongs */}
      {!doc.partyId.startsWith('ic_') || deal ? (
        <Group>
          {!doc.partyId.startsWith('ic_') ? <ListRow left={<IconBadge icon={UserRound} size={34} />} title={partyName(s, doc.partyId)} sub={supplierSide ? 'Supplier · orders and payments' : 'Client · balance, ledger and contacts'} chevron onPress={() => go(`/client/${doc.partyId}${open ? '?tab=ledger' : ''}`)} /> : null}
          {deal ? <ListRow left={<IconBadge icon={Handshake} size={34} />} title={`Deal ${deal.ref}`} sub="Timeline, payments and every document" chevron onPress={() => go(`/deal/${deal.id}`)} /> : null}
        </Group>
      ) : null}

      {doc.type === 'PI' && !hasInvoice && ['approved', 'sent', 'paid', 'part'].includes(doc.status) ? (
        <Row gap={8}>
          <Button flex icon={FilePlus2} title="Convert to invoice" onPress={() => confirm({ title: 'Convert to invoice?', message: 'Creates the sales invoice from this proforma.', confirm: 'Create invoice', onConfirm: () => { const inv = act.invoiceFromProforma(doc.id); toast('Invoice created'); go(`/doc/${inv}`); } })} />
        </Row>
      ) : null}

      {(doc.type === 'PI' || doc.type === 'INV') && !doc.partyId.startsWith('ic_') ? <FinanceContact partyId={doc.partyId} doc={doc} /> : null}

      <Card style={{ gap: 12 }}>
        <Select label="Bank shown on document" value={s.banks.find((b) => b.id === doc.bankId)?.name} selected={doc.bankId}
          onPick={(b) => { act.setDocBank(doc.id, b); toast('Bank details updated on the document'); }}
          items={s.banks.filter((b) => b.company === doc.company).map((b) => ({ key: b.id, title: b.name, sub: `${b.currency} · ${b.account}` }))} />
      </Card>

      <Section title="Attachments" action="Add" onAction={() => pick('Attach from Files (simulated)', ['Supplier invoice.pdf', 'AWB scan.pdf', 'Shipping bill.pdf', 'IMEI list.xlsx', 'Packing photos.zip'].map((n) => ({ key: n, title: n })), (n) => { act.attach(doc.id, n); toast(`${n} attached`); })}>
        <Group empty="No attachments">{doc.attachments.map((a) => <ListRow key={a} left={<Paperclip size={15} />} title={a} onPress={() => toast(`Opening ${a} (simulated)`)} right={<Pressable hitSlop={10} accessibilityLabel={`Remove ${a}`} onPress={() => undoable(`${a} removed`, () => act.removeAttachment(doc.id, a))}><Trash2 size={16} color="#E0483E" /></Pressable>} />)}</Group>
      </Section>

      <Section title="Document history">
        <Group>{[...doc.history].reverse().map((h, i) => <ListRow key={i} title={h.action} sub={`${userById(s, h.byId)?.name ?? 'System'} · ${date(h.at)} ${time(h.at)}`} />)}</Group>
      </Section>
    </Screen>
  );
}

export default withWeb(MobileDocument, WebDoc);
