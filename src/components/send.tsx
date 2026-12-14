/** Choosing where a document goes, and the client finance contact that makes the next send one tap. */
import { Banknote, Mail, Send } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';

import { DOC_LABEL } from '@/data/seed';
import type { Doc } from '@/data/types';
import { act, useApp } from '@/store/store';
import { useTheme } from '@/theme';
import { Button, Card, Chips, Field, IconBadge, Row, T } from './core';
import { celebrate } from './delight';
import { openSheet, toast } from './overlay';

const valid = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

/** Pick a recipient (client contact, client finance team, TVD accounts, or any address), then send with the paper-plane moment. */
export function SendDoc({ doc, close, markSent }: { doc: Doc; close: () => void; markSent?: boolean }) {
  const s = useApp();
  const party = s.parties.find((p) => p.id === doc.partyId);
  const options = [
    party?.email ? { key: party.email, label: `${party.contact} · ${party.email}` } : null,
    party?.financeEmail ? { key: party.financeEmail, label: `Finance team · ${party.financeEmail}` } : null,
    { key: 'accounts@tvdservices.example', label: 'TVD accounts · accounts@tvdservices.example' },
  ].filter(Boolean) as { key: string; label: string }[];
  const [to, setTo] = useState(options.find((o) => o.label.startsWith('Finance'))?.key ?? options[0].key);
  const [custom, setCustom] = useState('');
  const target = custom.trim() ? custom.trim() : to;
  return (
    <View style={{ gap: 14 }}>
      <T muted>{DOC_LABEL[doc.type]} {doc.ref} is attached as a PDF.</T>
      <T v="caption" muted>Send to</T>
      <Chips bleed={false} value={to} onChange={(k) => { setTo(k); setCustom(''); }} options={options} />
      <Field label="Or another address" value={custom} onChangeText={setCustom} autoCapitalize="none" keyboardType="email-address" placeholder="name@company.com" />
      <Button icon={Send} title={`Send to ${target}`} disabled={!valid(target)} onPress={() => {
        if (markSent) act.docAction(doc.id, 'send');
        act.sendEmail({ kind: DOC_LABEL[doc.type], to: target, subject: `${DOC_LABEL[doc.type]} ${doc.ref}`, body: 'Please find the document attached.', dealId: doc.dealId, attachments: [doc.ref] });
        close();
        celebrate('plane');
        setTimeout(() => toast(`Sent to ${target} (simulated)`), 900);
      }} />
    </View>
  );
}

export function FinanceForm({ partyId, close }: { partyId: string; close: () => void }) {
  const s = useApp();
  const p = s.parties.find((x) => x.id === partyId)!;
  const [mail, setMail] = useState(p.financeEmail ?? '');
  return (
    <View style={{ gap: 14 }}>
      <T muted>Proformas, invoices and payment reminders for {p.name} can go straight to their accounts team.</T>
      <Field label="Finance department email" value={mail} onChangeText={setMail} autoCapitalize="none" keyboardType="email-address" placeholder="accounts@company.com" />
      <Button title="Save" disabled={!valid(mail)} onPress={() => { act.setFinanceEmail(partyId, mail.trim()); close(); toast('Finance email saved'); }} />
    </View>
  );
}

/** Shown after a proforma exists: add the client's finance mailbox, or send straight to it. */
export function FinanceContact({ partyId, doc }: { partyId: string; doc?: Doc }) {
  const t = useTheme();
  const s = useApp();
  const p = s.parties.find((x) => x.id === partyId);
  if (!p || p.kind !== 'client') return null;
  const edit = () => openSheet('Finance department', (close) => <FinanceForm partyId={partyId} close={close} />);
  return (
    <Card style={{ gap: 12 }}>
      <Row gap={12}>
        <IconBadge icon={Banknote} tone="accent" />
        <View style={{ flex: 1 }}>
          <T v="strong">{p.name} finance team</T>
          <T v="small" muted numberOfLines={1}>{p.financeEmail ?? 'No finance email yet'}</T>
        </View>
      </Row>
      {p.financeEmail && doc ? (
        <Row gap={8}>
          <Button flex small icon={Mail} title="Send to finance" onPress={() => openSheet('Send to finance', (close) => <SendDoc doc={doc} close={close} markSent={doc.status === 'approved'} />)} />
          <Button flex small kind="secondary" title="Change email" onPress={edit} />
        </Row>
      ) : (
        <Button small kind={p.financeEmail ? 'secondary' : 'primary'} title={p.financeEmail ? 'Change email' : 'Add finance email'} onPress={edit} />
      )}
      {!p.financeEmail ? <T v="caption" color={t.text3}>Saved once, used for every later proforma and reminder.</T> : null}
    </Card>
  );
}
