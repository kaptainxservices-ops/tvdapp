import { router, useLocalSearchParams } from 'expo-router';
import { Eye, Send } from 'lucide-react-native';
import React, { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { Button, Chips, Field, KV, Row, T } from '@/components/core';
import { DocumentPaper } from '@/components/document';
import { defaultLine, LineEditor, Select } from '@/components/form';
import { openSheet, toast } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { lineNet } from '@/data/seed';
import type { Currency, Doc, Line } from '@/data/types';
import { addDays, FX, money, TODAY } from '@/lib/format';
import { visibleClients } from '@/store/selectors';
import { act, bankFor, useApp } from '@/store/store';
import { celebrate } from '@/components/delight';

export default function NewProforma() {
  const s = useApp();
  const { width } = useWindowDimensions();
  const p = useLocalSearchParams<{ client?: string; product?: string }>();
  const clients = visibleClients(s);
  const first = s.parties.find((x) => x.id === p.client);
  const [clientId, setClient] = useState(p.client);
  const company = s.parties.find((x) => x.id === clientId)?.company ?? (s.scope === 'NL' ? 'NL' : 'UK');
  const [currency, setCurrency] = useState<Currency>(first?.company === 'NL' ? 'EUR' : 'GBP');
  const [lines, setLines] = useState<Line[]>(() => (p.product ? [defaultLine(s, p.product, first?.company === 'NL' ? 'EUR' : 'GBP')] : []));
  const [vat, setVat] = useState(first?.company === 'NL' ? 'EU supply — reverse charge' : 'Reverse charge (domestic)');
  const [terms, setTerms] = useState(s.companies[company].terms);
  const [notes, setNotes] = useState('');
  const [tried, setTried] = useState(false);

  const net = lineNet(lines.map((l) => ({ qty: l.qty, price: l.sell })));
  const tax = Math.round(net * (s.settings.vat[vat] ?? 0));
  const ok = !!clientId && lines.length > 0 && lines.every((l) => l.qty > 0 && l.sell > 0);
  const changeCurrency = (c: Currency) => {
    setLines(lines.map((l) => ({ ...l, buy: Math.round((l.buy * FX[currency]) / FX[c]), sell: Math.round((l.sell * FX[currency]) / FX[c]) })));
    setCurrency(c);
  };
  const preview = (): Doc => ({
    id: 'preview', ref: `${s.companies[company].invPrefix}-PI-DRAFT`, type: 'PI', company, partyId: clientId!, currency, lines: lines.map((l) => ({ productId: l.productId, qty: l.qty, price: l.sell })),
    vatCategory: vat, vatRate: s.settings.vat[vat] ?? 0, net, total: net + tax, paid: 0, bankId: bankFor(s, company, currency), date: TODAY.toISOString(), due: addDays(TODAY, 14), status: 'draft', byId: '', terms, notes, attachments: [], history: [],
  });
  const need = () => { setTried(true); toast('Choose a client and add a product with a price', true); };
  const save = (submit: boolean) => {
    if (!ok) return need();
    const r = act.createPI({ company, clientId: clientId!, currency, lines, vatCategory: vat, terms, notes, submit });
    if (submit) celebrate('plane'); setTimeout(() => toast(submit ? 'Submitted for approval' : 'Draft saved'), submit ? 900 : 0);
    router.replace(`/doc/${r.docId}`);
  };
  const showPreview = () => (ok ? openSheet('Proforma preview', (close) => (
    <View style={{ alignItems: 'center', gap: 14 }}>
      <DocumentPaper state={s} doc={preview()} width={Math.min(width, 520) - 56} />
      <Button icon={Send} title="Submit for approval" onPress={() => { close(); save(true); }} style={{ alignSelf: 'stretch' }} />
    </View>
  )) : need());

  return (
    <Screen title="Proforma invoice" eyebrow={`New · ${s.companies[company].short}`}
      footer={
        <>
          <KV k="Net" v={money(net, currency)} />
          <KV k="Total with VAT" v={money(net + tax, currency)} strong />
          <Row gap={8}>
            <Button flex small kind="ghost" title="Save draft" onPress={() => save(false)} />
            <Button flex small kind="secondary" icon={Eye} title="Preview" onPress={showPreview} />
            <Button flex small title="Submit" onPress={() => save(true)} />
          </Row>
        </>
      }>
      <Select label="Client" value={clients.find((c) => c.id === clientId)?.name} selected={clientId} error={tried && !clientId ? 'Choose a client' : undefined}
        onPick={(k) => { const c = s.parties.find((x) => x.id === k)!; setClient(k); setVat(c.company === 'NL' ? 'EU supply — reverse charge' : c.country === 'United Kingdom' ? 'Reverse charge (domestic)' : 'Zero-rated export'); setTerms(s.companies[c.company].terms); changeCurrency(c.company === 'NL' ? 'EUR' : 'GBP'); }}
        items={clients.map((c) => ({ key: c.id, title: c.name, sub: `${c.country} · TVD ${c.company}` }))} />
      <View style={{ gap: 6 }}><T v="caption" muted>Currency</T><Chips bleed={false} value={currency} onChange={changeCurrency} options={['GBP', 'EUR', 'USD'] as const} /></View>
      <T v="overline" muted>Products, quantities and pricing</T>
      <LineEditor s={s} company={company} lines={lines} currency={currency} onChange={setLines} mode="all" />
      <Select label="VAT category" value={vat} selected={vat} onPick={setVat} items={Object.keys(s.settings.vat).map((k) => ({ key: k, title: k, value: `${+(s.settings.vat[k] * 100).toFixed(2)}%` }))} />
      <View style={{ gap: 6 }}><T v="caption" muted>Payment terms</T><Chips bleed={false} value={terms} onChange={setTerms} options={s.settings.masters['Payment terms']} /></View>
      <Field label="Notes" multiline value={notes} onChangeText={setNotes} placeholder="Shown on the proforma" />
    </Screen>
  );
}
