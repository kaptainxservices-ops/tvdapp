/** Website document: the paper large on the left, and everything you do with it in one column on the right. */
import { useLocalSearchParams } from 'expo-router';
import {
  ArrowLeftRight, BellRing, Check, Download, FileMinus2, FilePlus2, Handshake, Link2, Mail, MoreHorizontal, Paperclip, PenLine, Send, Ship, Trash2, UserRound, Wallet, X,
} from 'lucide-react-native';
import React from 'react';

import { Reason, SplitInvoices } from '@/app/doc/[id]';
import { openRecordPayment } from '@/components/collect';
import { celebrate } from '@/components/delight';
import { DocumentPaper, downloadDocument } from '@/components/document';
import { confirm, openSheet, pick, toast, undoable } from '@/components/overlay';
import { openReminder } from '@/components/remind';
import { FinanceForm, SendDoc } from '@/components/send';
import { DOC_LABEL } from '@/data/seed';
import { date, dateFull, daysAgo, money, time } from '@/lib/format';
import { canApprove, docOutstanding, partyName, userById, visibleDocs } from '@/store/selectors';
import { act, getState, useApp } from '@/store/store';
import { useAssistContext } from '../assist';
import { Badge, Btn, Card, Empty, go, Grid, IconBtn, KV, Menu, Page, Pill, Progress, Row, Section, Select, Status, useWidth } from '../ui';

const WAITING = ['pending', 'draft', 'changes', 'rejected'];

export default function WebDoc() {
  const s = useApp();
  const { id } = useLocalSearchParams<{ id: string }>();
  useAssistContext({ page: 'doc', id });
  const [paperRef, paperW] = useWidth<HTMLDivElement>();
  const doc = visibleDocs(s, 'ALL').find((d) => d.id === id);
  if (!doc) return <Page title="Not found" back={{ label: 'Documents', href: '/documents' }}><Card><Empty title="This document is not available" sub="It may have been discarded, or it belongs to a client you don't look after." /></Card></Page>;

  const deal = s.deals.find((d) => d.id === doc.dealId);
  const approver = canApprove(s);
  const supplierSide = doc.type === 'PO' || doc.type === 'SINV';
  const internal = doc.partyId.startsWith('ic_');
  const transfer = internal ? s.transfers.find((t) => doc.notes === `Intercompany transfer ${t.ref}`) : undefined;
  const owed = docOutstanding(doc);
  const open = owed > 0 && ['PO', 'INV', 'PI'].includes(doc.type) && !WAITING.includes(doc.status) && !internal;
  const canPay = s.role === 'owner' || (s.role === 'admin' && s.settings.adminPerms['Record payments']);
  const hasInvoice = !!doc.dealId && s.docs.some((x) => x.type === 'INV' && x.dealId === doc.dealId);
  const convertible = doc.type === 'PI' && !hasInvoice && ['approved', 'sent', 'paid', 'part'].includes(doc.status);
  const remindable = doc.type === 'INV' && open && !supplierSide;
  const shipFiled = s.docs.some((x) => x.type === 'SHIP' && x.dealId === doc.dealId);
  const late = open && daysAgo(doc.due) > 0 ? daysAgo(doc.due) : 0;
  const party = s.parties.find((p) => p.id === doc.partyId);
  const money_ = ['INV', 'PO', 'PI', 'SINV', 'CN', 'DN'].includes(doc.type);

  const pay = () => (deal && deal.type !== (supplierSide ? 'sell' : 'buy')
    ? openRecordPayment({ dealId: deal.id, side: supplierSide ? 'supplier' : 'buyer' })
    : go(`/payment/new?kind=${supplierSide ? 'paid' : 'received'}&doc=${doc.id}`));
  const email = () => openSheet('Send document', (close) => <SendDoc doc={doc} close={close} />);
  const share = () => { act.logEvent('Shared document', doc.ref); toast('Share link copied (simulated)'); };
  const approve = () => confirm({ title: `Approve ${doc.ref}?`, message: 'Approved documents can be sent to the counterparty.', confirm: 'Approve', onConfirm: () => { act.docAction(doc.id, 'approve'); celebrate('stamp', 'Approved'); } });
  const convert = () => confirm({ title: 'Convert to invoice?', message: 'Creates the sales invoice from this proforma.', confirm: 'Create invoice', onConfirm: () => { const inv = act.invoiceFromProforma(doc.id); toast('Invoice created'); go(`/doc/${inv}`); } });
  const attach = () => pick('Attach from Files (simulated)', ['Supplier invoice.pdf', 'AWB scan.pdf', 'Shipping bill.pdf', 'IMEI list.xlsx', 'Packing photos.zip'].map((n) => ({ key: n, title: n })), (n) => { act.attach(doc.id, n); toast(`${n} attached`); });

  const more = [
    { key: 'share', label: 'Copy share link', icon: Link2, onSelect: share },
    ...(convertible ? [{ key: 'split', label: 'Separate invoices per currency', icon: FilePlus2, onSelect: () => openSheet('Separate invoices per currency', (c) => <SplitInvoices doc={doc} close={c} />) }] : []),
    ...(doc.type === 'INV' && approver ? [
      { key: 'cn', label: 'Credit note', hint: 'Reduce what the client owes', icon: FileMinus2, onSelect: () => go(`/note/new?type=CN&invoice=${doc.id}`) },
      { key: 'dn', label: 'Debit note', hint: 'Add a charge', icon: FilePlus2, onSelect: () => go(`/note/new?type=DN&invoice=${doc.id}`) },
    ] : []),
    ...(doc.type === 'INV' && doc.dealId ? [{
      key: 'ship', label: shipFiled ? 'Replace shipping bill' : 'Upload shipping bill', icon: Ship,
      onSelect: () => pick('Upload shipping bill (simulated)', ['Shipping bill.pdf', 'Shipping bill (signed).pdf', 'Customs export entry.pdf'].map((n) => ({ key: n, title: n })), (n) => { act.uploadDoc({ type: 'SHIP', dealId: doc.dealId! }); act.attach(doc.id, n); toast('Shipping bill linked to this invoice and the sales report'); }),
    }] : []),
    ...(!doc.signed && ['PO', 'PI', 'BPO'].includes(doc.type) ? [{ key: 'sign', label: 'Upload signed copy', icon: PenLine, onSelect: () => { act.signDoc(doc.id); toast('Signed copy filed (simulated)'); } }] : []),
    ...(doc.status === 'draft' ? [{
      key: 'discard', label: 'Discard draft', icon: Trash2, danger: true, divider: true,
      onSelect: () => confirm({ title: 'Discard this draft?', message: 'Only drafts can be discarded. Sent and approved documents are kept for the record.', confirm: 'Discard', danger: true, onConfirm: () => { undoable(`${doc.ref} discarded`, () => act.discardDoc(doc.id)); go('/documents'); } }),
    }] : []),
  ];

  // The one thing this document is waiting for, if anything.
  const next = (() => {
    if (doc.status === 'pending') return approver ? {
      title: 'Waiting for your approval', body: 'Check the lines and prices, then approve so it can be sent.',
      buttons: <>
        <Btn kind="primary" icon={Check} onClick={approve}>Approve</Btn>
        <Btn onClick={() => openSheet('Request changes', (close) => <Reason docId={doc.id} action="changes" close={close} />)}>Request changes</Btn>
        <IconBtn icon={X} label="Reject" onClick={() => openSheet('Reject document', (close) => <Reason docId={doc.id} action="reject" close={close} />)} />
      </>,
    } : { title: 'Waiting for approval', body: 'An admin will review this. You will be notified.' };
    if (doc.status === 'approved' && approver) return { title: 'Approved and ready to send', body: `Send it to ${partyName(s, doc.partyId)}.`, buttons: <Btn kind="primary" icon={Send} onClick={() => openSheet('Send document', (close) => <SendDoc doc={doc} close={close} markSent />)}>Send</Btn> };
    if (['draft', 'changes', 'rejected'].includes(doc.status)) {
      const why = [...doc.history].reverse().find((h) => /change|reject/i.test(h.action));
      return { title: doc.status === 'draft' ? 'Draft' : doc.status === 'changes' ? 'Changes requested' : 'Rejected', body: why ? why.action : 'Submit it when it is ready.', buttons: <Btn kind="primary" onClick={() => { act.docAction(doc.id, 'submit'); toast('Submitted for approval'); }}>Submit for approval</Btn> };
    }
    if (convertible) return { title: 'Ready to invoice', body: 'The proforma is agreed. Create the sales invoice from it.', buttons: <Btn kind="primary" icon={FilePlus2} onClick={convert}>Convert to invoice</Btn> };
    return null;
  })();

  return (
    <Page back={{ label: deal ? `Deal ${deal.ref}` : 'Documents', href: deal ? `/deal/${deal.id}` : '/documents' }} width={1280}
      title={doc.ref}
      sub={`${DOC_LABEL[doc.type]} · ${internal ? 'Between TVD companies' : partyName(s, doc.partyId)} · ${dateFull(doc.date)}`}
      actions={<>
        {open && canPay ? <Btn kind="primary" icon={Wallet} onClick={pay}>{supplierSide ? 'Pay supplier' : 'Record payment'}</Btn> : null}
        {remindable ? <Btn icon={BellRing} onClick={() => openReminder(doc.partyId, [doc.id])}>Remind</Btn> : null}
        <Btn icon={Mail} onClick={email}>Email</Btn>
        <IconBtn icon={Download} label="Download PDF" onClick={() => downloadDocument(getState(), doc)} />
        <Menu items={more} width={270} trigger={(_, toggle) => <IconBtn icon={MoreHorizontal} label="More actions" onClick={toggle} />} />
      </>}>
      <Grid cols="minmax(0,1fr) 380px" gap={28}>
        <div ref={paperRef} className="w-rise" style={{ display: 'flex', justifyContent: 'center', minWidth: 0 }}>
          {paperW ? <DocumentPaper state={s} doc={doc} width={Math.min(paperW, 720)} /> : <div style={{ height: 600 }} />}
        </div>

        <aside style={{ position: 'sticky', top: 8, display: 'flex', flexDirection: 'column', gap: 18 }}>
          <Card style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <Status s={doc.status} />
              {internal ? <Pill tone="accent">Intercompany</Pill> : null}
              {doc.signed ? <Pill tone="good">Signed</Pill> : null}
              {late ? <Pill tone="bad">{late} days late</Pill> : null}
              {doc.stockEffect !== undefined ? <Pill tone="accent">{doc.stockEffect ? 'Moves stock' : 'No stock effect'}</Pill> : null}
            </div>
            {money_ ? (
              <>
                <div>
                  <div className="w-cap">Total</div>
                  <div className="w-figure">{money(doc.total, doc.currency)}</div>
                </div>
                {['INV', 'PO', 'PI'].includes(doc.type) && !WAITING.includes(doc.status) ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <Progress value={doc.total ? doc.paid / doc.total : 0} tone={owed > 0 ? (late ? 'bad' : 'accent') : 'good'} />
                    <div className="w-small">{owed > 0 ? `${money(doc.paid, doc.currency)} paid · ${money(owed, doc.currency)} to go · due ${date(doc.due)}` : 'Paid in full'}</div>
                  </div>
                ) : null}
              </>
            ) : null}
            {next ? (
              <div style={{ borderTop: '1px solid var(--line)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="w-strong">{next.title}</div>
                <div className="w-small">{next.body}</div>
                {next.buttons ? <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>{next.buttons}</div> : null}
              </div>
            ) : null}
          </Card>

          {!internal || deal || transfer ? (
            <div className="w-card" style={{ padding: 6 }}>
              <div className="w-list">
                {!internal ? <Row left={<Badge icon={UserRound} size={36} />} title={partyName(s, doc.partyId)} sub={supplierSide ? 'Supplier account' : 'Client account'} chevron onClick={() => go(`/client/${doc.partyId}`)} /> : null}
                {transfer ? <Row left={<Badge icon={ArrowLeftRight} size={36} />} title={`Transfer ${transfer.ref}`} sub={`TVD ${transfer.from} → TVD ${transfer.to} · two documents in each company`} chevron onClick={() => go('/transfers')} /> : null}
                {deal ? <Row left={<Badge icon={Handshake} size={36} />} title={`Deal ${deal.ref}`} sub="Steps, payments and every document" chevron onClick={() => go(`/deal/${deal.id}`)} /> : null}
              </div>
            </div>
          ) : null}

          <Card pad={18}>
            <KV rows={[
              ['Company', `TVD ${doc.company}`],
              ['Due', dateFull(doc.due)],
              ['Terms', doc.terms || '—'],
              ...(money_ ? [['VAT', `${doc.vatCategory} · ${doc.vatRate}%`] as [string, React.ReactNode]] : []),
              ...(party?.kind === 'client' && ['PI', 'INV'].includes(doc.type) ? [['Finance email', (
                <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                  <span className="w-ell" style={{ maxWidth: 170 }}>{party.financeEmail ?? 'Not set'}</span>
                  <a className="w-link w-small" role="button" tabIndex={0} onClick={() => openSheet('Finance department', (close) => <FinanceForm partyId={party.id} close={close} />)}>{party.financeEmail ? 'Change' : 'Add'}</a>
                </span>
              )] as [string, React.ReactNode]] : []),
            ]} />
            {money_ ? (
              <div style={{ marginTop: 10 }}>
                <div className="w-cap" style={{ marginBottom: 6 }}>Bank shown on the document</div>
                <Select label="Bank shown on the document" value={doc.bankId} onChange={(b) => { act.setDocBank(doc.id, b); toast('Bank details updated on the document'); }}
                  options={s.banks.filter((b) => b.company === doc.company).map((b) => ({ value: b.id, label: `${b.name} · ${b.currency}` }))} />
              </div>
            ) : null}
          </Card>

          <Section title="Attachments" action="Add" onAction={attach}>
            <div className="w-card" style={{ padding: 6 }}>
              {doc.attachments.length ? (
                <div className="w-list">
                  {doc.attachments.map((a) => (
                    <Row key={a} left={<Paperclip size={15} />} title={a} onClick={() => toast(`Opening ${a} (simulated)`)}
                      right={<span onClick={(e) => e.stopPropagation()}><IconBtn icon={Trash2} small bare label={`Remove ${a}`} onClick={() => undoable(`${a} removed`, () => act.removeAttachment(doc.id, a))} /></span>} />
                  ))}
                </div>
              ) : <div className="w-small" style={{ padding: 16, textAlign: 'center' }}>Nothing attached</div>}
            </div>
          </Section>

          <Section title="History">
            <Card pad={18} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {[...doc.history].reverse().slice(0, 6).map((h, i) => (
                <div key={i} style={{ display: 'flex', gap: 12 }}>
                  <span style={{ width: 8, height: 8, borderRadius: 4, marginTop: 6, background: i === 0 ? 'var(--accent)' : 'var(--outline)', flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div className="w-small" style={{ color: 'var(--text)' }}>{h.action}</div>
                    <div className="w-cap">{userById(s, h.byId)?.name ?? 'System'} · {date(h.at)} {time(h.at)}</div>
                  </div>
                </div>
              ))}
            </Card>
          </Section>
        </aside>
      </Grid>
    </Page>
  );
}
