/**
 * Website deal builder: everything on one page, with a live summary on the right.
 * As you pick a supplier, buyer, product and price, the assistant checks them against past purchases, supplier offers,
 * stock, credit and Mercer demand. Each section shows its tip in one line; the full tip and its buttons live in the assistant.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowDownLeft, ArrowUpRight, Plus, Repeat, Send, Trash2 } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { ProductArt } from '@/components/common';
import { defaultLine } from '@/components/form';
import { Orb } from '@/components/orb';
import { toast } from '@/components/overlay';
import type { CompanyId, Currency, Deal, Line, Party } from '@/data/types';
import { compact, FX, money } from '@/lib/format';
import { canSeeCost, canSeeProfit, creditRows, dealMargin, dealProfit, dealUnits, dealValue, me, productById, stockRows } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { draftBus, suggestionsFor, useAssistContext, type DraftDeal, type Suggestion } from '../assist';
import { Ring } from '../charts';
import { openAssistant } from '../shell';
import { Avatar, Btn, Card, cx, Field, Grid, Hero, Icon, Page, Pill, Segmented, Select, useOutside } from '../ui';

type Field_ = NonNullable<Suggestion['field']>;

export default function NewDeal() {
  const s = useApp();
  const p = useLocalSearchParams<{ type?: Deal['type']; client?: string; supplier?: string; product?: string; qty?: string; buy?: string; sell?: string; mercer?: string; company?: CompanyId }>();
  const initialCompany: CompanyId = p.company ?? s.parties.find((x) => x.id === (p.client ?? p.supplier))?.company ?? (s.scope === 'NL' ? 'NL' : 'UK');
  const [type, setType] = useState<Deal['type']>(p.type ?? 'sell');
  const [company, setCompany] = useState<CompanyId>(initialCompany);
  const [currency, setCurrency] = useState<Currency>(s.companies[initialCompany].currency);
  const [clientId, setClient] = useState<string | undefined>(s.parties.some((x) => x.id === p.client) ? p.client : undefined);
  const [supplierId, setSupplier] = useState<string | undefined>(s.parties.some((x) => x.id === p.supplier) ? p.supplier : undefined);
  const [lines, setLines] = useState<Line[]>(() => {
    if (!p.product || !s.products.some((x) => x.id === p.product)) return [];
    const base = defaultLine(s, p.product, s.companies[initialCompany].currency, Number(p.qty) || 20);
    return [{ ...base, buy: Number(p.buy) || base.buy, sell: Number(p.sell) || base.sell }];
  });
  const [terms, setTerms] = useState(s.companies[initialCompany].terms);
  const [vat, setVat] = useState(initialCompany === 'NL' ? 'EU supply — reverse charge' : 'Reverse charge (domestic)');
  const costOk = canSeeCost(s);
  const profitOk = canSeeProfit(s);

  const draft: DraftDeal = { type, company, currency, clientId: type === 'buy' ? undefined : clientId, supplierId: type === 'sell' ? undefined : supplierId, lines, terms };
  useAssistContext({ page: 'new-deal', draft });
  const tips = useMemo(() => suggestionsFor(s, { page: 'new-deal', draft }), [s, JSON.stringify(draft)]); // eslint-disable-line react-hooks/exhaustive-deps
  const tipFor = (f: Field_) => tips.find((t) => t.field === f);

  // A suggestion in the assistant can change the deal ("Switch supplier", "Quote £560").
  const latest = useRef({ lines, currency });
  latest.current = { lines, currency };
  useEffect(() => draftBus.on((patch) => {
    if (patch.type) setType(patch.type);
    if (patch.supplierId) setSupplier(patch.supplierId);
    if (patch.clientId) setClient(patch.clientId);
    if (patch.productId) setLines(latest.current.lines.map((l) => l.productId === patch.productId ? { ...l, buy: patch.buy ?? l.buy, sell: patch.sell ?? l.sell } : l));
    toast('Deal updated');
  }), []);

  const fake = { ...draft, id: '', ref: '', employeeId: '', vatCategory: vat, status: 'draft', createdAt: '', done: {}, source: 'manual' } as Deal;
  const value = dealValue(fake);
  const profit = dealProfit(fake);
  const margin = dealMargin(fake);
  const cost = lines.reduce((a, l) => a + l.qty * l.buy, 0);
  const floor = s.settings.rules.marginFloor;
  const missing = [
    type !== 'buy' && !clientId ? 'Choose a buyer' : null,
    type !== 'sell' && !supplierId ? 'Choose a supplier' : null,
    !lines.length ? 'Add a product' : null,
    lines.some((l) => !l.qty) ? 'Every product needs a quantity' : null,
    lines.some((l) => (type !== 'buy' && !l.sell) || (type !== 'sell' && !l.buy)) ? 'Every product needs a price' : null,
  ].filter(Boolean) as string[];

  const changeCompany = (c: CompanyId) => {
    setCompany(c);
    const next = s.companies[c].currency;
    setLines(lines.map((l) => ({ ...l, buy: Math.round((l.buy * FX[currency]) / FX[next]), sell: Math.round((l.sell * FX[currency]) / FX[next]) })));
    setCurrency(next);
    setVat(c === 'NL' ? 'EU supply — reverse charge' : 'Reverse charge (domestic)');
    setTerms(s.companies[c].terms);
  };
  const changeCurrency = (c: Currency) => { setLines(lines.map((l) => ({ ...l, buy: Math.round((l.buy * FX[currency]) / FX[c]), sell: Math.round((l.sell * FX[currency]) / FX[c]) }))); setCurrency(c); };
  const submit = () => {
    const id = act.createDeal({ type, company, clientId: type === 'buy' ? undefined : clientId, supplierId: type === 'sell' ? undefined : supplierId, currency, lines, terms, vatCategory: vat, source: p.mercer ? 'mercer' : 'manual' });
    toast('Deal submitted for approval');
    router.replace(`/deal/${id}`);
  };

  const TYPES = [
    { key: 'sell' as const, icon: ArrowUpRight, title: 'Selling', sub: 'Sell from your stock' },
    { key: 'buy' as const, icon: ArrowDownLeft, title: 'Buying', sub: 'Buy stock from a supplier' },
    { key: 'b2b' as const, icon: Repeat, title: 'Back-to-back', sub: 'Buy and sell together' },
  ];
  const approver = s.role === 'owner' ? 'you' : 'the owner';

  return (
    <Page back={{ label: 'Deals', href: '/deals' }} title="New deal" sub={p.mercer ? 'From a Mercer match. Check the details and submit.' : 'Fill it in top to bottom. I check each part as you go.'} width={1180}>
      <Grid cols="minmax(0,1fr) 340px" gap={24}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18, minWidth: 0 }}>
          <Step n={1} title="What kind of deal">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 10 }}>
              {TYPES.map((o) => (
                <button key={o.key} type="button" onClick={() => setType(o.key)} className="w-card" aria-pressed={type === o.key}
                  style={{ padding: 16, textAlign: 'left', borderRadius: 20, boxShadow: 'none', border: `1.5px solid ${type === o.key ? 'var(--ink)' : 'var(--line)'}`, background: type === o.key ? 'var(--selected)' : 'var(--surface)', transition: 'border-color .2s, background-color .2s' }}>
                  <span style={{ width: 34, height: 34, borderRadius: 17, display: 'flex', alignItems: 'center', justifyContent: 'center', background: type === o.key ? 'var(--ink)' : 'var(--surfaceAlt)', color: type === o.key ? 'var(--onInk)' : 'var(--text2)', transition: 'all .2s' }}><Icon icon={o.icon} size={17} /></span>
                  <div className="w-strong" style={{ marginTop: 10 }}>{o.title}</div>
                  <div className="w-cap">{o.sub}</div>
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 24, marginTop: 16, flexWrap: 'wrap' }}>
              <Field label="Company"><Segmented items={[{ key: 'UK', label: 'TVD UK' }, { key: 'NL', label: 'TVD NL' }] as const} value={company} onChange={changeCompany} /></Field>
              <Field label="Currency"><Segmented items={[{ key: 'GBP', label: 'GBP' }, { key: 'EUR', label: 'EUR' }, { key: 'USD', label: 'USD' }] as const} value={currency} onChange={changeCurrency} /></Field>
            </div>
          </Step>

          <Step n={2} title={type === 'b2b' ? 'Supplier and buyer' : type === 'buy' ? 'Supplier' : 'Buyer'} tips={[tipFor('supplier'), tipFor('client')]}>
            <div style={{ display: 'grid', gridTemplateColumns: type === 'b2b' ? '1fr 1fr' : '1fr', gap: 14 }}>
              {type !== 'sell' ? <Field label="Supplier"><PartyPicker kind="supplier" value={supplierId} onChange={setSupplier} /></Field> : null}
              {type !== 'buy' ? <Field label="Buyer"><PartyPicker kind="client" value={clientId} onChange={setClient} /></Field> : null}
            </div>
          </Step>

          <Step n={3} title="Products and prices" tips={[tipFor('price'), tipFor('qty')]}>
            {lines.length ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 12 }}>
                <div style={{ display: 'grid', gridTemplateColumns: `minmax(0,1fr) 90px ${type !== 'sell' || costOk ? '110px ' : ''}${type !== 'buy' ? '110px ' : ''}100px 34px`, gap: 10, padding: '0 4px' }}>
                  <span className="w-th">Product</span><span className="w-th" style={{ textAlign: 'right' }}>Qty</span>
                  {type !== 'sell' || costOk ? <span className="w-th" style={{ textAlign: 'right' }}>{type === 'sell' ? 'Cost each' : 'Buy each'}</span> : null}
                  {type !== 'buy' ? <span className="w-th" style={{ textAlign: 'right' }}>Sell each</span> : null}
                  <span className="w-th" style={{ textAlign: 'right' }}>Total</span><span />
                </div>
                {lines.map((l, i) => {
                  const pr = productById(s, l.productId);
                  const free = stockRows(s, company).find((r) => r.product.id === pr.id)?.available ?? 0;
                  const set = (patch: Partial<Line>) => setLines(lines.map((x, k) => (k === i ? { ...x, ...patch } : x)));
                  return (
                    <div key={l.productId} className="w-rise" style={{ display: 'grid', gridTemplateColumns: `minmax(0,1fr) 90px ${type !== 'sell' || costOk ? '110px ' : ''}${type !== 'buy' ? '110px ' : ''}100px 34px`, gap: 10, alignItems: 'center', padding: '8px 4px', borderTop: i ? '1px solid var(--line)' : 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <ProductArt product={pr} size={38} />
                        <div style={{ minWidth: 0 }}><div className="w-strong w-ell">{pr.brand} {pr.model}</div><div className="w-cap w-ell">{pr.storage} · {free} free in {company}</div></div>
                      </div>
                      <Num value={l.qty} onChange={(v) => set({ qty: v })} label={`${pr.model} quantity`} />
                      {type !== 'sell' || costOk ? <Num value={l.buy} onChange={(v) => set({ buy: v })} label={`${pr.model} buy price`} prefix={currency} disabled={type === 'sell'} /> : null}
                      {type !== 'buy' ? <Num value={l.sell} onChange={(v) => set({ sell: v })} label={`${pr.model} sell price`} prefix={currency} /> : null}
                      <span className="w-strong" style={{ textAlign: 'right' }}>{compact(l.qty * (type === 'buy' ? l.buy : l.sell))}</span>
                      <button type="button" aria-label={`Remove ${pr.model}`} onClick={() => setLines(lines.filter((_, k) => k !== i))} style={{ color: 'var(--text3)', display: 'flex', justifyContent: 'center' }}><Trash2 size={15} /></button>
                    </div>
                  );
                })}
              </div>
            ) : null}
            <ProductPicker company={company} exclude={lines.map((l) => l.productId)} onPick={(id) => setLines([...lines, defaultLine(s, id, currency, 20)])} first={!lines.length} />
          </Step>

          <Step n={4} title="Terms" tips={[tipFor('terms')]}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <Field label="Payment terms"><Select label="Payment terms" value={terms} onChange={setTerms} options={s.settings.masters['Payment terms'].map((t) => ({ value: t, label: t }))} /></Field>
              <Field label="VAT"><Select label="VAT category" value={vat} onChange={setVat} options={Object.keys(s.settings.vat).map((k) => ({ value: k, label: `${k} · ${+(s.settings.vat[k] * 100).toFixed(2)}%` }))} /></Field>
            </div>
          </Step>
        </div>

        <div style={{ position: 'sticky', top: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Hero swatch={type === 'buy' ? 'slate' : type === 'b2b' ? 'dusk' : 'olive'} style={{ padding: 22 }}>
            <div className="w-cap" style={{ fontFamily: 'Inter_500Medium', letterSpacing: 0.4 }}>{type === 'buy' ? 'YOU PAY' : 'DEAL VALUE'}</div>
            <div className="w-display" style={{ fontSize: 44, lineHeight: '50px', marginTop: 4 }}>{money(type === 'buy' ? cost : value, currency)}</div>
            <div className="w-small" style={{ marginTop: 2 }}>{dealUnits(fake).toLocaleString()} units</div>
            {profitOk && type !== 'buy' && lines.length ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 18 }}>
                <Ring value={Math.max(0, margin) / 30} size={78} stroke={6}><span style={{ fontSize: 16 }}>{margin.toFixed(1)}%</span></Ring>
                <div>
                  <div className="w-cap">Profit</div>
                  <div style={{ fontSize: 22, letterSpacing: -0.5 }}>{money(profit, currency)}</div>
                  <div className="w-cap" style={{ marginTop: 2 }}>{margin < floor ? `Below your ${floor}% floor` : `Above your ${floor}% floor`}</div>
                </div>
              </div>
            ) : null}
          </Hero>
          <Card pad={18}>
            {missing.length ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
                {missing.map((m) => <div key={m} className="w-small" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span style={{ width: 6, height: 6, borderRadius: 3, background: 'var(--warn)' }} />{m}</div>)}
              </div>
            ) : <div className="w-small" style={{ marginBottom: 14 }}>Ready. It goes to {approver === 'you' ? 'your' : "the owner's"} approval list, then documents follow step by step.</div>}
            <Btn kind="primary" icon={Send} disabled={!!missing.length} onClick={submit} style={{ width: '100%' }}>Submit deal</Btn>
            <Btn kind="ghost" size="sm" style={{ width: '100%', marginTop: 6 }} onClick={() => (router.canGoBack() ? router.back() : router.replace('/deals'))}>Cancel</Btn>
          </Card>
          {tips.length ? (
            <button type="button" onClick={() => openAssistant(tips[0].id)} className="w-card lift" style={{ padding: 14, display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', borderRadius: 20 }}>
              <View style={{ width: 30, height: 30 }} pointerEvents="none"><Orb size={30} /></View>
              <span style={{ flex: 1 }}><span className="w-strong" style={{ display: 'block', fontSize: 13.5 }}>{tips.length} {tips.length === 1 ? 'tip' : 'tips'} on this deal</span><span className="w-cap">{tips.filter((t) => t.kind === 'save').length ? 'Including a way to save money' : 'Worth a look before you submit'}</span></span>
            </button>
          ) : null}
          <div className="w-cap" style={{ textAlign: 'center' }}>Created by {me(s).name}</div>
        </div>
      </Grid>
    </Page>
  );
}

/** A numbered section; its assistant tips show as one quiet line under the title. */
function Step({ n, title, tips = [], children }: { n: number; title: string; tips?: (Suggestion | undefined)[]; children: React.ReactNode }) {
  const list = tips.filter(Boolean) as Suggestion[];
  return (
    <Card pad={22}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: list.length ? 8 : 16 }}>
        <span style={{ width: 26, height: 26, borderRadius: 13, background: 'var(--surfaceAlt)', color: 'var(--text2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12.5, fontFamily: 'Inter_500Medium' }}>{n}</span>
        <span className="w-heading">{title}</span>
      </div>
      {list.map((t) => {
        const c = t.kind === 'save' ? 'good' : t.kind === 'risk' ? 'bad' : 'accent';
        return (
          <button key={t.id} type="button" onClick={() => openAssistant(t.id)} className="w-fade" style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', padding: '9px 12px', marginBottom: 12, borderRadius: 14, background: `var(--${c}Soft, var(--accentSoft))` }}>
            <View style={{ width: 20, height: 20 }} pointerEvents="none"><Orb size={20} /></View>
            <span style={{ flex: 1, fontSize: 13.5, color: `var(--${c})`, fontFamily: 'Inter_500Medium' }} className="w-ell">{t.title}</span>
            {t.figure ? <span style={{ fontSize: 13, color: `var(--${c})` }}>{t.figure}</span> : null}
            <span className="w-cap" style={{ color: `var(--${c})` }}>See why ›</span>
          </button>
        );
      })}
      {children}
    </Card>
  );
}

function Num({ value, onChange, label, prefix, disabled }: { value: number; onChange: (v: number) => void; label: string; prefix?: string; disabled?: boolean }) {
  return (
    <label style={{ position: 'relative', display: 'block' }}>
      {prefix ? <span className="w-cap" style={{ position: 'absolute', left: 10, top: 12, pointerEvents: 'none' }}>{prefix === 'GBP' ? '£' : prefix === 'EUR' ? '€' : '$'}</span> : null}
      <input className="w-input num" aria-label={label} inputMode="numeric" disabled={disabled} value={value ? String(value) : ''} placeholder="0"
        onChange={(e) => onChange(Number(e.target.value.replace(/[^\d.]/g, '')) || 0)} style={{ height: 40, paddingLeft: prefix ? 22 : 10, paddingRight: 10, opacity: disabled ? 0.6 : 1 }} />
    </label>
  );
}

function PartyPicker({ kind, value, onChange }: { kind: 'client' | 'supplier'; value?: string; onChange: (id: string) => void }) {
  const s = useApp();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false), open);
  const credit = useMemo(() => creditRows({ ...s, role: 'owner' }, 'ALL'), [s]);
  const list = s.parties.filter((x) => x.kind === kind && (s.role !== 'employee' || kind === 'supplier' || x.ownerId === me(s).id) && (!q || `${x.name} ${x.country}`.toLowerCase().includes(q.toLowerCase()))).slice(0, 40);
  const sel = s.parties.find((x) => x.id === value);
  const meta = (x: Party) => {
    if (kind === 'supplier') return <Pill tone={x.reliability >= 85 ? 'good' : x.reliability >= 75 ? 'warn' : 'bad'}>{x.onTimePct}% on time</Pill>;
    const c = credit.find((r) => r.client.id === x.id);
    return c?.overdue ? <Pill tone="bad">{compact(c.overdue)} late</Pill> : c?.owed ? <span className="w-cap">{compact(c.owed)} owed</span> : null;
  };
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      {sel && !open ? (
        <button type="button" onClick={() => { setOpen(true); setQ(''); }} className="w-row click" style={{ width: '100%', border: '1px solid var(--outline)', borderRadius: 16, padding: '8px 12px', background: 'var(--field)' }}>
          <Avatar name={sel.name} size={32} />
          <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}><span className="w-strong w-ell" style={{ display: 'block' }}>{sel.name}</span><span className="w-cap">{sel.country}</span></span>
          {meta(sel)}<span className="w-cap" style={{ marginLeft: 6 }}>Change</span>
        </button>
      ) : (
        <input className="w-input" autoFocus={open} placeholder={`Search ${kind === 'client' ? 'buyers' : 'suppliers'}`} value={q} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }} aria-label={`Choose a ${kind === 'client' ? 'buyer' : 'supplier'}`} />
      )}
      {open ? (
        <div className="w-pop w-glass w-scroll" style={{ top: 'calc(100% + 6px)', left: 0, right: 0, maxHeight: 300, overflowY: 'auto', transformOrigin: 'top center' }}>
          {list.map((x) => (
            <button key={x.id} type="button" className={cx('w-mi')} onClick={() => { onChange(x.id); setOpen(false); setQ(''); }}>
              <Avatar name={x.name} size={28} />
              <span style={{ flex: 1, minWidth: 0 }}><span className="w-ell" style={{ display: 'block' }}>{x.name}</span><span className="w-cap">{x.country}</span></span>
              {meta(x)}
            </button>
          ))}
          {!list.length ? <div className="w-small" style={{ padding: 14 }}>No {kind === 'client' ? 'buyers' : 'suppliers'} match</div> : null}
        </div>
      ) : null}
    </div>
  );
}

function ProductPicker({ company, exclude, onPick, first }: { company: CompanyId; exclude: string[]; onPick: (id: string) => void; first: boolean }) {
  const s = useApp();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false), open);
  const stock = stockRows(s, company);
  const list = s.products.filter((p) => !exclude.includes(p.id) && (!q || `${p.brand} ${p.model} ${p.storage}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      {open ? <input className="w-input" autoFocus placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search products" />
        : <Btn kind={first ? 'primary' : 'secondary'} size="sm" icon={Plus} onClick={() => setOpen(true)}>{first ? 'Add a product' : 'Add another product'}</Btn>}
      {open ? (
        <div className="w-pop w-glass w-scroll" style={{ top: 'calc(100% + 6px)', left: 0, right: 0, maxHeight: 320, overflowY: 'auto', transformOrigin: 'top center' }}>
          {list.map((p) => {
            const r = stock.find((x) => x.product.id === p.id);
            return (
              <button key={p.id} type="button" className="w-mi" onClick={() => { onPick(p.id); setOpen(false); setQ(''); }}>
                <ProductArt product={p} size={30} />
                <span style={{ flex: 1, minWidth: 0 }}><span className="w-ell" style={{ display: 'block' }}>{p.brand} {p.model}</span><span className="w-cap">{p.storage} · {p.colour}</span></span>
                <span className="w-cap">{r?.available ?? 0} free</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
