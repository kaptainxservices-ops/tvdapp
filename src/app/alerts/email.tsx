import { useLocalSearchParams } from 'expo-router';
import { Send } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { CheckRow, go } from '@/components/common';
import { Button, Card, Chips, Field, Group, ListRow, Row, Section, T } from '@/components/core';
import { Select } from '@/components/form';
import { confirm, toast } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { ago, money } from '@/lib/format';
import { dealUnits, docOutstanding, partyName, productById, suppliers, userById, visibleClients, visibleDeals } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { celebrate } from '@/components/delight';

export default function Compose() {
  const s = useApp();
  const p = useLocalSearchParams<{ deal?: string; client?: string; type?: string }>();
  const startDeal = s.deals.find((d) => d.id === p.deal) ?? (p.client ? s.deals.find((d) => d.clientId === p.client || d.supplierId === p.client) : undefined);
  const [kind, setKind] = useState(p.type && s.settings.templates[p.type] ? p.type : 'Pre-alert');
  const [side, setSide] = useState<'client' | 'supplier'>(p.client?.startsWith('s_') || (startDeal && !startDeal.clientId) ? 'supplier' : 'client');
  const [partyId, setParty] = useState(p.client ?? startDeal?.clientId ?? startDeal?.supplierId);
  const [dealId, setDeal] = useState(startDeal?.id);
  const [docs, setDocs] = useState<string[]>([]);
  const [edited, setEdited] = useState<{ key: string; subject: string; body: string }>();

  const parties = side === 'client' ? visibleClients(s) : suppliers(s);
  const party = s.parties.find((x) => x.id === partyId);
  const deals = visibleDeals(s, 'ALL').filter((d) => !partyId || d.clientId === partyId || d.supplierId === partyId);
  const deal = s.deals.find((d) => d.id === dealId);
  const dealDocs = s.docs.filter((d) => d.dealId === dealId);
  const owed = s.docs.filter((d) => d.dealId === dealId && d.type === 'INV').reduce((a, d) => a + docOutstanding(d), 0);

  // The email writes itself from three dropdowns: type, counterparty and deal.
  const tpl = s.settings.templates[kind];
  const fill = (x: string) => x.replace(/{deal}/g, deal?.ref ?? '[deal]').replace(/{contact}/g, party?.contact.split(' ')[0] ?? '[contact]')
    .replace(/{products}/g, deal ? deal.lines.map((l) => `${l.qty} × ${productById(s, l.productId).model}`).join(', ') : '[products]')
    .replace(/{company}/g, s.companies[deal?.company ?? 'UK'].name).replace(/{amount}/g, deal ? money(owed, deal.currency) : '[amount]');
  const key = `${kind}|${partyId}|${dealId}`;
  const subject = edited?.key === key ? edited.subject : fill(tpl.subject);
  const body = edited?.key === key ? edited.body : fill(tpl.body);
  const ready = !!party && !!deal;

  const send = () => confirm({
    title: 'Send email?', message: 'The alert is saved on its deal page.', confirm: 'Send',
    details: [['To', party!.email], ['Type', kind], ['Attachments', docs.length ? String(docs.length) : 'None']],
    onConfirm: () => { act.sendEmail({ kind, to: party!.email, subject, body, dealId, attachments: docs }); celebrate('plane'); setTimeout(() => toast('Email sent (simulated)'), 900); setDocs([]); },
  });

  return (
    <Screen title="Compose" eyebrow="Alerts and emails" footer={<Button icon={Send} title={ready ? 'Review and send' : 'Choose a recipient and deal'} disabled={!ready} onPress={send} />}>
      <Chips value={kind} onChange={(k) => { setKind(k); setEdited(undefined); }} options={Object.keys(s.settings.templates)} />
      <Chips bleed={false} value={side} onChange={(v) => { setSide(v); setParty(undefined); setDeal(undefined); }} options={[{ key: 'client', label: 'To a client' }, { key: 'supplier', label: 'To a supplier' }]} />
      <Select label={side === 'client' ? 'Client' : 'Supplier'} value={party?.name} selected={partyId} onPick={(k) => { setParty(k); setDeal(undefined); setDocs([]); }} items={parties.map((x) => ({ key: x.id, title: x.name, sub: x.email }))} />
      <Select label="Deal" value={deal ? `${deal.ref} · ${dealUnits(deal)} units` : undefined} selected={dealId} onPick={(k) => { setDeal(k); setDocs([]); }} items={deals.slice(0, 30).map((d) => ({ key: d.id, title: d.ref, sub: partyName(s, d.clientId ?? d.supplierId), value: d.status }))} />
      {deal ? (
        <Section title="Relevant documents">
          <Group empty="No documents on this deal">{dealDocs.map((d) => <CheckRow key={d.id} label={d.ref} sub={d.type} on={docs.includes(d.ref)} onPress={() => setDocs(docs.includes(d.ref) ? docs.filter((x) => x !== d.ref) : [...docs, d.ref])} />)}</Group>
        </Section>
      ) : null}
      <Animated.View key={key} entering={FadeIn.duration(350)}>
        <Card style={{ gap: 12 }}>
          <Row between><T v="overline" muted>Drafted from template</T><T v="caption" faint>{party?.email ?? 'No recipient'}</T></Row>
          <Field label="Subject" value={subject} onChangeText={(v) => setEdited({ key, subject: v, body })} />
          <Field label="Message" multiline value={body} onChangeText={(v) => setEdited({ key, subject, body: v })} style={{ minHeight: 170 }} />
          {s.role === 'owner' ? <Button small kind="ghost" title="Edit templates in Settings" onPress={() => go('/settings/templates')} /> : null}
        </Card>
      </Animated.View>
      <Section title="Recently sent">
        <Group empty="Nothing sent yet">{s.emails.filter((e) => s.role !== 'employee' || visibleDeals(s, 'ALL').some((d) => d.id === e.dealId)).slice(0, 5).map((e) => <View key={e.id}><ListRow title={e.subject} sub={`${e.to} · ${userById(s, e.byId)?.name} · ${ago(e.at)}`} /></View>)}</Group>
      </Section>
    </Screen>
  );
}
