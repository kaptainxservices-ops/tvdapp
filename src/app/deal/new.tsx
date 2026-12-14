import { router, useLocalSearchParams } from 'expo-router';
import { ArrowDownLeft, ArrowUpRight, Check, Repeat, Send } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';

import { OFFERS } from '@/data/seed';
import { Button, Card, Chips, Group, IconBadge, KV, ListRow, Progress, SearchBar, T } from '@/components/core';
import { defaultLine, LineEditor, Select } from '@/components/form';
import { toast } from '@/components/overlay';
import { goBack, Screen } from '@/components/screen';
import type { CompanyId, Currency, Deal, Line } from '@/data/types';
import { FX, money } from '@/lib/format';
import { canSeeProfit, dealMargin, dealProfit, dealValue, partyName, productById, suppliers, visibleClients } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { useTheme } from '@/theme';
import WebNewDeal from '@/web/pages/new-deal';
import { withWeb } from '@/web/route';

type Step = 'type' | 'company' | 'client' | 'supplier' | 'products' | 'qty' | 'price' | 'terms' | 'review' | 'submit';
const TITLES: Record<Step, string> = {
  type: 'What kind of deal?', company: 'Which company?', client: 'Who is buying?', supplier: 'Who is supplying?', products: 'Which products?',
  qty: 'How many?', price: 'At what price?', terms: 'Payment terms', review: 'Review the deal', submit: 'Submit for approval',
};

function MobileNewDeal() {
  const t = useTheme();
  const s = useApp();
  const p = useLocalSearchParams<{ type?: Deal['type']; client?: string; supplier?: string; product?: string; qty?: string; buy?: string; sell?: string; mercer?: string; company?: CompanyId }>();
  const initialCompany: CompanyId = p.company ?? s.parties.find((x) => x.id === (p.client ?? p.supplier))?.company ?? (s.scope === 'NL' ? 'NL' : 'UK');
  const [type, setType] = useState<Deal['type']>(p.type ?? 'sell');
  const [company, setCompany] = useState<CompanyId>(initialCompany);
  const [currency, setCurrency] = useState<Currency>(s.companies[initialCompany].currency);
  const [clientId, setClient] = useState(p.client);
  // long buyer and supplier lists: type a few letters instead of scrolling
  const [find, setFind] = useState('');
  const hit = (c: { name: string; country: string }) => !find || `${c.name} ${c.country}`.toLowerCase().includes(find.trim().toLowerCase());
  const [supplierId, setSupplier] = useState(p.supplier);
  const [lines, setLines] = useState<Line[]>(() => {
    if (!p.product) return [];
    const base = defaultLine(s, p.product, s.companies[initialCompany].currency, Number(p.qty) || 20);
    return [{ ...base, buy: Number(p.buy) || base.buy, sell: Number(p.sell) || base.sell }];
  });
  const [terms, setTerms] = useState(s.companies[initialCompany].terms);
  const [vat, setVat] = useState(initialCompany === 'NL' ? 'EU supply — reverse charge' : 'Reverse charge (domestic)');
  const [i, setI] = useState(p.mercer ? 8 : 0);

  const steps = (['type', 'company', 'client', 'supplier', 'products', 'qty', 'price', 'terms', 'review', 'submit'] as Step[])
    .filter((x) => !(x === 'client' && type === 'buy') && !(x === 'supplier' && type === 'sell'));
  const index = Math.min(i, steps.length - 1);
  const step = steps[index];
  useEffect(() => { setFind(''); }, [step]);

  const draft = { id: '', ref: '', type, company, clientId, supplierId, employeeId: '', currency, lines, vatCategory: vat, terms, status: 'draft', createdAt: '', done: {}, source: 'manual' } as Deal;
  const valid: Record<Step, boolean> = {
    type: true, company: true, client: !!clientId, supplier: !!supplierId, products: lines.length > 0, qty: lines.every((l) => l.qty > 0),
    price: lines.every((l) => l.sell > 0 && l.buy > 0), terms: !!terms, review: true, submit: true,
  };

  const changeCompany = (c: CompanyId) => {
    setCompany(c);
    const next = s.companies[c].currency;
    setLines(lines.map((l) => ({ ...l, buy: Math.round((l.buy * FX[currency]) / FX[next]), sell: Math.round((l.sell * FX[currency]) / FX[next]) })));
    setCurrency(next);
    setVat(c === 'NL' ? 'EU supply — reverse charge' : 'Reverse charge (domestic)');
    setTerms(s.companies[c].terms);
  };
  const changeCurrency = (c: Currency) => {
    setLines(lines.map((l) => ({ ...l, buy: Math.round((l.buy * FX[currency]) / FX[c]), sell: Math.round((l.sell * FX[currency]) / FX[c]) })));
    setCurrency(c);
  };
  const submit = () => {
    const id = act.createDeal({ type, company, clientId: type === 'buy' ? undefined : clientId, supplierId: type === 'sell' ? undefined : supplierId, currency, lines, terms, vatCategory: vat, source: p.mercer ? 'mercer' : 'manual' });
    toast('Deal submitted for approval');
    router.replace(`/deal/${id}`);
  };

  const typeOptions = [
    { key: 'buy' as const, icon: ArrowDownLeft, title: 'Buying deal', sub: 'Buy stock from a supplier' },
    { key: 'sell' as const, icon: ArrowUpRight, title: 'Selling deal', sub: 'Sell from stock to a client' },
    { key: 'b2b' as const, icon: Repeat, title: 'Back-to-back deal', sub: 'Buy and sell at the same time' },
  ];

  return (
    <Screen title={TITLES[step]} eyebrow={`New deal · step ${index + 1} of ${steps.length}`}
      footer={
        <>
          <Progress value={(index + 1) / steps.length} height={3} />
          {lines.length && step !== 'review' && step !== 'submit' ? <KV k="Deal value" v={money(dealValue(draft), currency)} strong /> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button flex kind="secondary" title={index === 0 ? 'Cancel' : 'Back'} onPress={() => (index === 0 ? goBack() : setI(index - 1))} />
            {step === 'submit'
              ? <Button flex icon={Send} title="Submit deal" onPress={submit} style={{ flex: 2 }} />
              : <Button flex title="Continue" disabled={!valid[step]} onPress={() => setI(index + 1)} style={{ flex: 2 }} />}
          </View>
        </>
      }>
      <Animated.View key={step} entering={FadeInRight.duration(260)} style={{ gap: 14 }}>
        {step === 'type' ? (
          <Group>{typeOptions.map((o) => <ListRow key={o.key} left={<IconBadge icon={o.icon} tone={type === o.key ? 'accent' : 'neutral'} />} title={o.title} sub={o.sub} right={type === o.key ? <Check size={20} color={t.accent} /> : null} onPress={() => setType(o.key)} />)}</Group>
        ) : null}
        {step === 'company' ? (
          <>
            <Group>{(['UK', 'NL'] as const).map((c) => <ListRow key={c} title={s.companies[c].name} sub={`VAT ${s.companies[c].vat}`} right={company === c ? <Check size={20} color={t.accent} /> : null} onPress={() => changeCompany(c)} />)}</Group>
            <T v="overline" muted>Deal currency</T>
            <Chips bleed={false} value={currency} onChange={changeCurrency} options={['GBP', 'EUR', 'USD'] as const} />
          </>
        ) : null}
        {step === 'client' || step === 'supplier' ? <SearchBar key={step} value={find} onChange={setFind} placeholder={step === 'client' ? 'Search buyers by name or country' : 'Search suppliers by name or country'} /> : null}
        {step === 'client' ? (
          <Group empty={find ? 'No buyer matches that search' : 'No clients are mapped to you'}>{visibleClients(s).filter(hit).map((c) => <ListRow key={c.id} title={c.name} sub={`${c.country} · limit ${money(c.creditLimit)}`} right={clientId === c.id ? <Check size={20} color={t.accent} /> : null} onPress={() => setClient(c.id)} />)}</Group>
        ) : null}
        {step === 'supplier' ? (
          <Group empty="No supplier matches that search">{suppliers(s).filter(hit).map((c) => <ListRow key={c.id} title={c.name} sub={`${c.country} · reliability ${c.reliability}/100`} right={supplierId === c.id ? <Check size={20} color={t.accent} /> : null} onPress={() => setSupplier(c.id)} />)}</Group>
        ) : null}
        {step === 'products' || step === 'qty' || step === 'price' ? (
          <>
            <LineEditor s={s} company={company} lines={lines} currency={currency} onChange={setLines} mode={step === 'products' ? 'products' : step} />
            {step === 'price' && type !== 'sell' && supplierId ? OFFERS.filter((o) => o.supplierId === supplierId && lines.some((l) => l.productId === o.productId)).map((o) => <T key={o.productId} v="small" muted>Current offer for {productById(s, o.productId).model}: £{o.price}</T>) : null}
            {step === 'price' && canSeeProfit(s) && type !== 'buy' ? <Card><KV k="Gross profit" v={money(dealProfit(draft), currency)} tone="good" strong /><KV k="Margin" v={`${dealMargin(draft).toFixed(1)}%`} tone={dealMargin(draft) < 5 ? 'bad' : 'good'} />{dealMargin(draft) < 5 ? <T v="small" color={t.bad}>Below your 5% margin floor.</T> : null}</Card> : null}
          </>
        ) : null}
        {step === 'terms' ? (
          <>
            <Chips bleed={false} value={terms} onChange={setTerms} options={s.settings.masters['Payment terms']} />
            <Select label="VAT category" value={vat} selected={vat} onPick={setVat} items={Object.keys(s.settings.vat).map((k) => ({ key: k, title: k, value: `${+(s.settings.vat[k] * 100).toFixed(2)}%` }))} />
          </>
        ) : null}
        {step === 'review' || step === 'submit' ? (
          <>
            <Card>
              <KV k="Type" v={typeOptions.find((o) => o.key === type)!.title} />
              <KV k="Company" v={s.companies[company].short} />
              {type !== 'sell' ? <KV k="Supplier" v={partyName(s, supplierId)} /> : null}
              {type !== 'buy' ? <KV k="Client" v={partyName(s, clientId)} /> : null}
              {lines.map((l) => <KV key={l.productId} k={productById(s, l.productId).model} v={`${l.qty} × ${money(type === 'buy' ? l.buy : l.sell, currency)}`} />)}
              <KV k="Terms" v={terms} />
              <KV k="VAT category" v={vat} />
              <KV k="Deal value" v={money(dealValue(draft), currency)} strong />
              {canSeeProfit(s) && type !== 'buy' ? <KV k="Margin" v={`${money(dealProfit(draft), currency)} · ${dealMargin(draft).toFixed(1)}%`} tone="good" /> : null}
            </Card>
            {step === 'submit' ? <T muted>Submitting sends this to an admin or the owner. Documents, stock and ledger entries follow from the deal once it is approved.</T> : null}
          </>
        ) : null}
      </Animated.View>
    </Screen>
  );
}

export default withWeb(MobileNewDeal, WebNewDeal);
