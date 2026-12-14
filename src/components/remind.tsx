/**
 * Payment reminders. One sheet for one client, one for every overdue client at once.
 * The email writes itself from the invoices picked and the tone, and the tone is suggested
 * from how late the money is and how many reminders already went out.
 */
import { Send } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';

import type { AppState, Currency, Doc, Party, ReminderTone } from '@/data/types';
import { addDays, compact, date, daysAgo, money, TODAY, toGBP } from '@/lib/format';
import { docOutstanding, inScope, isMasked, overdueDays, remindersFor, unpaidInvoices, visibleClients } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { CheckRow } from './common';
import { Button, Card, Field, Group, Row, Segmented, T } from './core';
import { celebrate } from './delight';
import { openSheet, toast } from './overlay';

export const TONE_LABEL: Record<ReminderTone, string> = { friendly: 'Friendly', firm: 'Firm', final: 'Final notice' };
const TONES = (['friendly', 'firm', 'final'] as const).map((k) => ({ key: k, label: TONE_LABEL[k] }));

/** "€20,472 and £3,000": what is owed on these invoices, per currency. */
export function owedText(docs: Doc[]) {
  const by = new Map<Currency, number>();
  docs.forEach((d) => by.set(d.currency, (by.get(d.currency) ?? 0) + docOutstanding(d)));
  return [...by].map(([c, v]) => money(v, c)).join(' and ');
}

/** Friendly first, firm once they are a fortnight late or were reminded, final after six weeks or two reminders in a month. */
export function suggestTone(s: AppState, p: Party, docs: Doc[]): ReminderTone {
  const late = Math.max(0, ...docs.map(overdueDays));
  const recent = remindersFor(s, p).filter((e) => daysAgo(e.at) <= 30).length;
  return late > 45 || recent >= 2 ? 'final' : late > 14 || recent >= 1 ? 'firm' : 'friendly';
}

export function draftReminder(s: AppState, p: Party, docs: Doc[], tone: ReminderTone) {
  const first = p.contact.split(' ')[0];
  const company = s.companies[p.company].name;
  const what = docs.length === 1 ? docs[0].ref : `${docs.length} invoices`;
  const lines = docs.map((d) => `• ${d.ref} · ${money(docOutstanding(d), d.currency)} · ${overdueDays(d) ? `${overdueDays(d)} days overdue` : `due ${date(d.due)}`}`).join('\n');
  const total = owedText(docs);
  const by = (n: number) => date(addDays(TODAY, n));
  if (tone === 'friendly') return { subject: `Friendly reminder · ${what}`, body: `Dear ${first},\n\nA quick reminder that the following ${docs.length === 1 ? 'invoice is' : 'invoices are'} now due:\n\n${lines}\n\nTotal ${total}. If you have already paid, please send us the remittance and ignore this note.\n\nKind regards,\n${company}` };
  if (tone === 'firm') return { subject: `Payment overdue · ${what}`, body: `Dear ${first},\n\nWe have not yet received payment for:\n\n${lines}\n\nPlease arrange payment of ${total} by ${by(7)}, or tell us if anything on the invoice needs correcting.\n\nKind regards,\n${company}` };
  return { subject: `Final notice · ${what}`, body: `Dear ${first},\n\nDespite earlier reminders, ${total} is still unpaid:\n\n${lines}\n\nIf payment does not reach us by ${by(5)}, we will pause new orders on your account until it is settled.\n\nRegards,\n${company}` };
}

/** One line for a client card: when they were last chased. */
export function lastReminderText(s: AppState, p: Party) {
  const last = remindersFor(s, p)[0];
  if (!last) return 'Not reminded yet';
  const n = daysAgo(last.at);
  return `Reminded ${n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`}${last.tone ? ` · ${TONE_LABEL[last.tone].toLowerCase()}` : ''}`;
}

function ReminderSheet({ partyId, preset, close }: { partyId: string; preset?: string[]; close: () => void }) {
  const s = useApp();
  const p = s.parties.find((x) => x.id === partyId)!;
  const all = unpaidInvoices(s, partyId);
  const late = all.filter((d) => overdueDays(d) > 0);
  const [chosen, setChosen] = useState<string[]>(preset?.length ? preset : (late.length ? late : all).map((d) => d.id));
  const docs = all.filter((d) => chosen.includes(d.id));
  const suggested = suggestTone(s, p, docs.length ? docs : all);
  const [tone, setTone] = useState<ReminderTone>(suggested);
  const [statement, setStatement] = useState(suggested !== 'friendly');
  const [editing, setEditing] = useState(false);
  const [edit, setEdit] = useState<{ key: string; subject: string; body: string }>();
  const key = `${tone}|${chosen.join(',')}`;
  const draft = draftReminder(s, p, docs, tone);
  const subject = edit?.key === key ? edit.subject : draft.subject;
  const body = edit?.key === key ? edit.body : draft.body;
  const to = p.financeEmail ?? p.email;
  const hidden = isMasked(s, p.id, 'contacts');

  if (!all.length) return <T muted>{p.name} has no unpaid invoices, so there is nothing to remind them about.</T>;
  const toggle = (id: string) => setChosen(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
  const send = () => {
    act.sendReminder({ partyId: p.id, docIds: chosen, tone, to, subject, body, statement });
    close();
    celebrate('plane');
    setTimeout(() => toast(`${TONE_LABEL[tone]} reminder sent to ${hidden ? 'their accounts team' : to} (simulated)`), 900);
  };

  return (
    <View style={{ gap: 14 }}>
      <Card style={{ gap: 2 }}>
        <T v="overline" muted>Asking for</T>
        <T v="heading">{docs.length ? owedText(docs) : 'Nothing picked'}</T>
        <T v="caption" faint>{lastReminderText(s, p)}</T>
      </Card>
      <Group>
        {all.map((d) => <CheckRow key={d.id} label={`${d.ref} · ${money(docOutstanding(d), d.currency)}`} sub={overdueDays(d) ? `${overdueDays(d)} days overdue` : `Due ${date(d.due)}`} on={chosen.includes(d.id)} onPress={() => toggle(d.id)} />)}
      </Group>
      <View style={{ gap: 6 }}>
        <Segmented value={tone} onChange={(k) => { setTone(k); if (k !== 'friendly') setStatement(true); }} options={TONES} />
        <T v="caption" faint>{tone === suggested ? 'Suggested from how late they are and earlier reminders.' : `Suggested: ${TONE_LABEL[suggested]}.`}</T>
      </View>
      <Group><CheckRow label="Attach statement of account" sub="Every invoice and payment to date" on={statement} onPress={() => setStatement(!statement)} /></Group>
      <Card style={{ gap: 8 }}>
        <Row between><T v="overline" muted>Email</T><T v="caption" faint numberOfLines={1} style={{ flexShrink: 1 }}>{hidden ? 'To their accounts team' : `To ${to}`}</T></Row>
        {editing ? (
          <>
            <Field label="Subject" value={subject} onChangeText={(v) => setEdit({ key, subject: v, body })} />
            <Field label="Message" multiline value={body} onChangeText={(v) => setEdit({ key, subject, body: v })} style={{ minHeight: 180 }} />
          </>
        ) : (
          <>
            <T v="strong">{subject}</T>
            <T v="small" muted numberOfLines={8}>{body}</T>
          </>
        )}
        <Button small kind="ghost" title={editing ? 'Done editing' : 'Edit message'} onPress={() => setEditing(!editing)} />
      </Card>
      <Button icon={Send} title={chosen.length ? `Send ${TONE_LABEL[tone].toLowerCase()} reminder` : 'Pick at least one invoice'} disabled={!chosen.length} onPress={send} />
    </View>
  );
}

export const openReminder = (partyId: string, docIds?: string[]) => openSheet('Payment reminder', (close) => <ReminderSheet partyId={partyId} preset={docIds} close={close} />);

/** Every client with overdue invoices in the current company view, most overdue first. */
export function overdueClients(s: AppState) {
  return visibleClients(s).map((p) => {
    const docs = unpaidInvoices(s, p.id).filter((d) => overdueDays(d) > 0 && inScope(s.scope, d.company));
    return { p, docs, owed: docs.reduce((a, d) => a + toGBP(docOutstanding(d), d.currency), 0), late: Math.max(0, ...docs.map(overdueDays)) };
  }).filter((r) => r.docs.length).sort((a, b) => b.late - a.late);
}

function BulkSheet({ close }: { close: () => void }) {
  const s = useApp();
  const rows = overdueClients(s);
  const [chosen, setChosen] = useState<string[]>(rows.map((r) => r.p.id));
  if (!rows.length) return <T muted>No client is overdue right now.</T>;
  const send = () => {
    rows.filter((r) => chosen.includes(r.p.id)).forEach((r) => {
      const tone = suggestTone(s, r.p, r.docs);
      act.sendReminder({ partyId: r.p.id, docIds: r.docs.map((d) => d.id), tone, to: r.p.financeEmail ?? r.p.email, ...draftReminder(s, r.p, r.docs, tone), statement: tone !== 'friendly' });
    });
    close();
    celebrate('plane');
    setTimeout(() => toast(`${chosen.length} reminder${chosen.length === 1 ? '' : 's'} sent (simulated)`), 900);
  };
  return (
    <View style={{ gap: 14 }}>
      <T v="small" muted>Each client gets their own email listing only their overdue invoices. The tone follows how late they are; open a client to change it or edit the words.</T>
      <Group>
        {rows.map((r) => (
          <CheckRow key={r.p.id} label={`${r.p.name} · ${compact(r.owed)}`} sub={`${r.late} days late · ${TONE_LABEL[suggestTone(s, r.p, r.docs)]} · ${lastReminderText(s, r.p).toLowerCase()}`}
            on={chosen.includes(r.p.id)} onPress={() => setChosen(chosen.includes(r.p.id) ? chosen.filter((x) => x !== r.p.id) : [...chosen, r.p.id])} />
        ))}
      </Group>
      <Button icon={Send} title={chosen.length ? `Send ${chosen.length} reminder${chosen.length === 1 ? '' : 's'}` : 'Pick at least one client'} disabled={!chosen.length} onPress={send} />
    </View>
  );
}

export const openBulkReminder = () => openSheet('Remind overdue clients', (close) => <BulkSheet close={close} />);
