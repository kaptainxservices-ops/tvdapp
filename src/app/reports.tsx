/** Reports: one chart, the key totals, then every report grouped by subject. Opening a report ranks its rows and shows each one's share. */
import {
  AlertTriangle, BookOpen, Boxes, Building2, CalendarRange, ChevronRight, Download, Handshake, History, Landmark, LayoutGrid, Percent, Plane, Receipt, Ship, ShoppingCart, Smartphone,
  TrendingUp, Users, Wallet, type LucideIcon,
} from 'lucide-react-native';
import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { go, ScopePill } from '@/components/common';
import { Button, Card, Group, Press, Row, SearchBar, T } from '@/components/core';
import { commonFields, openFilters, type FilterValues } from '@/components/filters';
import { confirm, pick, toast } from '@/components/overlay';
import { ArrowCircle, GrainCard } from '@/components/premium';
import { Restricted, Screen } from '@/components/screen';
import { Chip, ChipText, FilterChip, Tile, useRail } from '@/components/toolbar';
import type { AppState, CompanyId } from '@/data/types';
import { rateLine } from '@/lib/display';
import { compact, convert, date, money, toGBP } from '@/lib/format';
import {
  bankBalance, canSeeBanks, canSeeProfit, dealProfit, docOutstanding, inScope, monthly, overdueDays, overdueDocs, partyName, productById, profitDeals, profitTotal,
  purchaseDocs, purchaseTotal, salesDocs, salesTotal, stockRows, traders, type Filters,
} from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { font, SWATCHES, useTheme, type Swatch } from '@/theme';
import WebReports from '@/web/pages/reports';
import { withWeb } from '@/web/route';

export const REPORTS = ['Sales by client', 'Sales by employee', 'Purchases by supplier', 'Shipping bills', 'VAT categories', 'Stock', 'Product history', 'Client ledger', 'Bank ledger', 'Bank summary', 'Overdue payments', 'Logistics', 'Expenses', 'Profit by deal', 'Profit by client', 'Profit by product', 'Monthly profit', 'Company comparison'] as const;
export type Report = (typeof REPORTS)[number];
export type Row_ = { label: string; sub?: string; value: number; display: string; note?: string; route?: string };

const group = (items: [string, number][]) => {
  const m = new Map<string, number>();
  items.forEach(([k, v]) => m.set(k, (m.get(k) ?? 0) + v));
  return [...m].map(([label, value]) => ({ label, value, display: money(value) })).sort((a, b) => b.value - a.value);
};

export function rows(s: AppState, report: Report, f: Filters): Row_[] {
  const sales = salesDocs(s, f);
  const signed = (d: (typeof sales)[number]) => toGBP(d.type === 'CN' ? -d.net : d.net, d.currency);
  switch (report) {
    case 'Sales by client': return group(sales.map((d) => [partyName(s, d.partyId), signed(d)]));
    case 'Sales by employee': return traders(s).map((u) => { const v = salesTotal(s, { ...f, employee: u.id }); return { label: u.name, sub: u.title, value: v, display: money(v), route: `/team/${u.id}` }; }).sort((a, b) => b.value - a.value);
    case 'Purchases by supplier': return group(purchaseDocs(s, f).map((d) => [partyName(s, d.partyId), toGBP(d.net, d.currency)]));
    case 'Shipping bills': return sales.filter((d) => d.type === 'INV').map((d) => { const filed = s.docs.some((x) => x.dealId === d.dealId && x.type === 'SHIP') || d.attachments.some((a) => /shipping bill/i.test(a)); return { label: partyName(s, d.partyId), sub: `${d.ref} · ${date(d.date)} · ${filed ? 'shipping bill filed' : 'shipping bill missing'}`, value: filed ? 0 : 1, display: filed ? 'Filed' : 'Missing', route: `/doc/${d.id}` }; }).sort((x, y) => y.value - x.value);
    case 'VAT categories': return [
      ...group(sales.map((d) => [`Sales · ${d.vatCategory}`, signed(d)])),
      ...group(purchaseDocs(s, f).map((d) => [`Purchases · ${d.vatCategory}`, toGBP(d.net, d.currency)])),
    ];
    case 'Stock': return stockRows(s, f.scope).filter((r) => r.qty > 0).map((r) => ({ label: r.product.model, sub: `${r.qty} units · ${r.age} days`, value: r.value, display: money(r.value), route: `/product/${r.product.id}` }));
    case 'Product history': return s.movements.filter((m) => inScope(f.scope, m.company) && (!f.days || Date.parse('2026-11-29') - Date.parse(m.at) <= f.days * 86_400_000)).map((m) => ({ label: productById(s, m.productId).model, sub: `${m.type} · ${m.ref} · ${date(m.at)}`, value: Math.abs(m.qty), display: `${m.qty > 0 ? '+' : ''}${m.qty}`, route: `/product/${m.productId}` }));
    case 'Client ledger': return s.docs.filter((d) => (d.type === 'INV' || d.type === 'CN' || d.type === 'DN') && !d.partyId.startsWith('ic_') && inScope(f.scope, d.company) && (!f.client || d.partyId === f.client) && (!f.currency || d.currency === f.currency))
      .map((d) => ({ label: partyName(s, d.partyId), sub: `${d.ref} · ${date(d.date)}`, value: toGBP(docOutstanding(d), d.currency),
        display: d.type === 'CN' ? money(-d.total, d.currency) : docOutstanding(d) > 0 ? `${money(docOutstanding(d), d.currency)} due` : 'Paid',
        note: d.type === 'CN' ? 'Credit note' : d.type === 'DN' ? `Debit note · ${money(d.total, d.currency)}` : `of ${money(d.total, d.currency)}`, route: `/doc/${d.id}` }));
    case 'Bank ledger': return s.payments.filter((p) => inScope(f.scope, p.company) && (!f.currency || p.currency === f.currency) && (!f.client || p.partyId === f.client))
      .map((p) => ({ label: p.partyId ? partyName(s, p.partyId) : p.ref, sub: `${s.banks.find((b) => b.id === p.bankId)!.name} · ${date(p.at)}`, value: Math.abs(toGBP(p.amount, p.currency)), display: money(p.amount, p.currency), route: canSeeBanks(s) ? `/finance/bank/${p.bankId}` : undefined }));
    case 'Bank summary': return s.banks.filter((b) => inScope(f.scope, b.company) && (!f.currency || b.currency === f.currency)).map((b) => ({ label: b.name, sub: `TVD ${b.company} · ≈ ${money(convert(bankBalance(s, b.id), b.currency, 'GBP'))}`, value: toGBP(bankBalance(s, b.id), b.currency), display: money(bankBalance(s, b.id), b.currency), route: `/finance/bank/${b.id}` }));
    case 'Overdue payments': return overdueDocs(s, f.scope).filter((d) => (!f.client || d.partyId === f.client) && (!f.currency || d.currency === f.currency)).map((d) => ({ label: partyName(s, d.partyId), sub: `${d.ref} · ${overdueDays(d)} days`, value: toGBP(docOutstanding(d), d.currency), display: money(docOutstanding(d), d.currency), route: `/doc/${d.id}` }));
    case 'Logistics': return s.docs.filter((d) => (d.type === 'AWB' || d.type === 'SHIP') && inScope(f.scope, d.company) && (!f.client || d.partyId === f.client)).map((d) => ({ label: partyName(s, d.partyId), sub: `${d.ref} · ${date(d.date)}`, value: d.lines.reduce((a, l) => a + l.qty, 0), display: `${d.lines.reduce((a, l) => a + l.qty, 0)} units`, route: `/doc/${d.id}` }));
    case 'Expenses': return group(s.expenses.filter((e) => inScope(f.scope, e.company)).map((e) => [e.category, toGBP(e.amount, s.banks.find((b) => b.id === e.bankId)!.currency)]));
    case 'Profit by deal': return profitDeals(s, f).map((d) => ({ label: d.ref, sub: partyName(s, d.clientId), value: toGBP(dealProfit(d), d.currency), display: money(dealProfit(d), d.currency), route: `/deal/${d.id}` })).sort((a, b) => b.value - a.value);
    case 'Profit by client': return group(profitDeals(s, f).map((d) => [partyName(s, d.clientId), toGBP(dealProfit(d), d.currency)]));
    case 'Profit by product': return group(profitDeals(s, f).flatMap((d) => d.lines.map((l) => [productById(s, l.productId).model, toGBP(l.qty * (l.sell - l.buy), d.currency)] as [string, number])));
    case 'Monthly profit': return monthly(s, f).map((m) => ({ label: m.label, value: m.profit, display: money(m.profit) })).reverse();
    case 'Company comparison': return (['UK', 'NL'] as CompanyId[]).flatMap((c) => [{ label: `TVD ${c} · sales`, value: salesTotal(s, { ...f, scope: c }), display: money(salesTotal(s, { ...f, scope: c })) }, { label: `TVD ${c} · profit`, value: profitTotal(s, { ...f, scope: c }), display: money(profitTotal(s, { ...f, scope: c })) }]);
  }
}

export type Kind = 'Trading' | 'Profit' | 'Money' | 'Stock' | 'Tax';
export const GROUPS: { k: Kind; title: string }[] = [
  { k: 'Trading', title: 'Sales and purchases' }, { k: 'Profit', title: 'Profit' }, { k: 'Money', title: 'Money' }, { k: 'Stock', title: 'Stock and logistics' }, { k: 'Tax', title: 'Tax' },
];
/** How each report looks and what its headline figure means. `share` reports rank their rows and show each row's slice of the total. */
export const META: Record<Report, { icon: LucideIcon; swatch: Swatch; kind: Kind; sub: string; noun: string; money?: boolean; share?: boolean; suffix?: string }> = {
  'Sales by client': { icon: TrendingUp, swatch: 'olive', kind: 'Trading', sub: 'Who buys the most', noun: 'clients', money: true, share: true },
  'Sales by employee': { icon: Users, swatch: 'sage', kind: 'Trading', sub: 'Who sells the most', noun: 'people', money: true, share: true },
  'Purchases by supplier': { icon: ShoppingCart, swatch: 'slate', kind: 'Trading', sub: 'Where the stock comes from', noun: 'suppliers', money: true, share: true },
  'Shipping bills': { icon: Ship, swatch: 'slate', kind: 'Trading', sub: 'Invoices with shipping bills', noun: 'invoices' },
  'Profit by deal': { icon: Handshake, swatch: 'olive', kind: 'Profit', sub: 'Best deals first', noun: 'deals', money: true, share: true },
  'Profit by client': { icon: Users, swatch: 'sage', kind: 'Profit', sub: 'Who earns you the most', noun: 'clients', money: true, share: true },
  'Profit by product': { icon: Smartphone, swatch: 'dusk', kind: 'Profit', sub: 'Which models make money', noun: 'products', money: true, share: true },
  'Monthly profit': { icon: CalendarRange, swatch: 'sage', kind: 'Profit', sub: 'Profit month by month', noun: 'months', money: true, share: true },
  'Company comparison': { icon: Building2, swatch: 'dusk', kind: 'Profit', sub: 'TVD UK against TVD NL', noun: 'companies' },
  'Client ledger': { icon: BookOpen, swatch: 'rose', kind: 'Money', sub: 'Billed, paid and still due', noun: 'entries', money: true, suffix: ' due' },
  'Bank ledger': { icon: Landmark, swatch: 'slate', kind: 'Money', sub: 'Money in and out by bank', noun: 'payments' },
  'Bank summary': { icon: Wallet, swatch: 'olive', kind: 'Money', sub: 'Balance in every account', noun: 'accounts', money: true, share: true },
  'Overdue payments': { icon: AlertTriangle, swatch: 'rose', kind: 'Money', sub: 'Late invoices and how late', noun: 'invoices', money: true, share: true },
  Expenses: { icon: Receipt, swatch: 'sand', kind: 'Money', sub: 'Spending by category', noun: 'categories', money: true, share: true },
  Stock: { icon: Boxes, swatch: 'sage', kind: 'Stock', sub: 'What is on the shelf and its value', noun: 'products', money: true, share: true },
  'Product history': { icon: History, swatch: 'sage', kind: 'Stock', sub: 'Every stock movement', noun: 'movements' },
  Logistics: { icon: Plane, swatch: 'slate', kind: 'Stock', sub: 'Air waybills and shipping bills', noun: 'shipments' },
  'VAT categories': { icon: Percent, swatch: 'sand', kind: 'Tax', sub: 'Sales and purchases by VAT type', noun: 'categories', money: true, share: true },
};
const PINNED: Report[] = ['Sales by client', 'Profit by deal', 'Stock', 'Bank summary', 'Client ledger', 'Purchases by supplier'];

const totalOf = (data: Row_[]) => data.reduce((a, r) => a + r.value, 0);
export const headline = (r: Report, data: Row_[]) => (META[r].money ? `${compact(totalOf(data))}${META[r].suffix ?? ''}` : r === 'Company comparison' ? 'UK · NL' : `${data.length} ${META[r].noun}`);

/** A report in the overview lists: tile, name and what it answers, then its headline figure. */
function ReportItem({ r, figure, onPress }: { r: Report; figure: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Press onPress={onPress} scale={0.99} accessibilityLabel={`${r}, ${figure}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, minHeight: 64 }}>
        <Tile icon={META[r].icon} swatch={META[r].swatch} size={38} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <T v="strong" numberOfLines={1}>{r}</T>
          <T v="small" muted numberOfLines={1}>{META[r].sub}</T>
        </View>
        <Row gap={4}>
          <T v="small" style={{ fontFamily: font.medium, fontVariant: ['tabular-nums'] }}>{figure}</T>
          <ChevronRight size={16} color={t.text3} />
        </Row>
      </View>
    </Press>
  );
}

/** One line of a report. Ranked reports add a position, the row's share and a thin bar. */
function DataRow({ r, i, row, total, max }: { r: Report; i: number; row: Row_; total: number; max: number }) {
  const t = useTheme();
  const share = META[r].share;
  const pct = share && total > 0 && row.value > 0 ? Math.round((row.value / total) * 100) : null;
  const fill = share && max > 0 ? Math.max(0, row.value) / max : 0;
  const sub = [row.sub, pct !== null ? `${pct < 1 ? '<1' : pct}% of total` : null].filter(Boolean).join(' · ');
  const inner = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, minHeight: 60 }}>
      {share ? (
        <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: i < 3 ? SWATCHES[META[r].swatch].colors[1] : t.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
          <T v="caption" color={i < 3 ? '#FFFFFF' : t.text2} style={{ fontFamily: font.semibold, fontVariant: ['tabular-nums'] }}>{i + 1}</T>
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <T v="strong" numberOfLines={1}>{row.label}</T>
        {sub ? <T v="small" muted numberOfLines={1}>{sub}</T> : null}
        {share ? (
          <View style={{ height: 4, borderRadius: 2, backgroundColor: t.surfaceAlt, marginTop: 3, overflow: 'hidden' }}>
            <View style={{ width: `${Math.round(fill * 100)}%`, height: 4, borderRadius: 2, backgroundColor: SWATCHES[META[r].swatch].colors[2] }} />
          </View>
        ) : null}
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2, maxWidth: '45%' }}>
        <T v="strong" numberOfLines={1} color={row.value < 0 ? t.bad : row.display === 'Paid' ? t.good : undefined} style={{ fontVariant: ['tabular-nums'] }}>{row.display}</T>
        {row.note ? <T v="caption" faint numberOfLines={1} style={{ fontVariant: ['tabular-nums'] }}>{row.note}</T> : null}
      </View>
    </View>
  );
  return row.route ? <Press onPress={() => go(row.route!)} scale={0.99} accessibilityLabel={`${row.label}, ${row.display}`}>{inner}</Press> : inner;
}

/** TVD UK and TVD NL side by side, with the sales split as one bar. */
function Comparison({ f }: { f: Filters }) {
  const s = useApp();
  const t = useTheme();
  const profit = canSeeProfit(s);
  const side = (c: CompanyId) => { const sales = salesTotal(s, { ...f, scope: c }); const p = profitTotal(s, { ...f, scope: c }); return { c, sales, purchases: purchaseTotal(s, { ...f, scope: c }), profit: p, margin: sales ? (p / sales) * 100 : 0 }; };
  const uk = side('UK'); const nl = side('NL');
  const all = Math.max(1, uk.sales + nl.sales);
  const line = (k: string, a: string, b: string) => (
    <View key={k} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 11, borderTopWidth: 1, borderColor: t.outline }}>
      <T v="small" muted style={{ flex: 1 }}>{k}</T>
      <T v="strong" style={{ width: 96, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{a}</T>
      <T v="strong" style={{ width: 96, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{b}</T>
    </View>
  );
  return (
    <Card style={{ gap: 14 }}>
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', gap: 3 }}>
          <View style={{ flex: uk.sales / all, backgroundColor: SWATCHES.olive.colors[2], borderRadius: 4 }} />
          <View style={{ flex: nl.sales / all, backgroundColor: SWATCHES.dusk.colors[2], borderRadius: 4 }} />
        </View>
        <Row between>
          <Row gap={6}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: SWATCHES.olive.colors[2] }} /><T v="caption" muted>TVD UK · {Math.round((uk.sales / all) * 100)}% of sales</T></Row>
          <Row gap={6}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: SWATCHES.dusk.colors[2] }} /><T v="caption" muted>TVD NL · {Math.round((nl.sales / all) * 100)}%</T></Row>
        </Row>
      </View>
      <View>
        <View style={{ flexDirection: 'row', paddingBottom: 8 }}>
          <View style={{ flex: 1 }} />
          <T v="overline" muted style={{ width: 96, textAlign: 'right' }}>TVD UK</T>
          <T v="overline" muted style={{ width: 96, textAlign: 'right' }}>TVD NL</T>
        </View>
        {line('Sales', compact(uk.sales), compact(nl.sales))}
        {line('Purchases', compact(uk.purchases), compact(nl.purchases))}
        {profit ? line('Profit', compact(uk.profit), compact(nl.profit)) : null}
        {profit ? line('Margin', `${uk.margin.toFixed(1)}%`, `${nl.margin.toFixed(1)}%`) : null}
      </View>
    </Card>
  );
}

function MobileReports() {
  const t = useTheme();
  const s = useApp();
  const { r: asked } = useLocalSearchParams<{ r?: string }>();
  const [open, setOpen] = useState<Report | null>(REPORTS.includes(asked as Report) ? (asked as Report) : null);
  const [fv, setFv] = useState<FilterValues>({});
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(25);
  const profitOk = canSeeProfit(s);
  const hidden: Report[] = [...(!profitOk ? ['Profit by deal', 'Profit by client', 'Profit by product', 'Monthly profit', 'Company comparison'] as Report[] : []), ...(!canSeeBanks(s) ? ['Bank ledger', 'Bank summary'] as Report[] : [])];
  const visible = GROUPS.flatMap((g) => REPORTS.filter((r) => META[r].kind === g.k && !hidden.includes(r)));
  const rail = useRail(open ?? '', visible[0], !open);
  if (s.role === 'employee') return <Restricted what="Business reports" />;
  const f: Filters = { scope: s.scope, client: fv.client, country: fv.country, currency: fv.currency, employee: fv.employee, days: fv.date ? Number(fv.date) : undefined };
  const fields = commonFields(s);
  const nFilters = Object.values(fv).filter(Boolean).length;
  const words = q.trim().toLowerCase();
  const go_ = (r: Report) => { setOpen(r); setQ(''); setLimit(25); };
  const overview = () => { setOpen(null); setQ(''); setLimit(25); };

  const exportAs = (r: Report, n: number, kind: string) => confirm({
    title: `Export to ${kind}?`, message: `${r} · ${n} rows with the current filters.`, confirm: 'Export',
    onConfirm: () => { act.logEvent(`Exported ${kind}`, `${r} report`); toast(`TVD-${r.replace(/ /g, '-')}.${kind === 'Excel' ? 'xlsx' : 'pdf'} created (simulated)`); },
  });
  const askExport = (r: Report, n: number) => pick('Export report', [
    { key: 'Excel', title: 'Excel', sub: 'Spreadsheet with every row' },
    { key: 'PDF', title: 'PDF', sub: 'Formatted report to share' },
  ], (k) => exportAs(r, n, k));

  const filesLine = <T v="caption" faint center>All totals are converted to GBP. {rateLine(s)}</T>;
  const toolbar = (
    <>
      <Row between>
        <ScopePill />
        <FilterChip count={nFilters} onPress={() => openFilters([fields.date, fields.client, fields.country, fields.currency, fields.employee], fv, (v) => { setFv(v); setLimit(25); })} />
      </Row>
      <SearchBar value={q} onChange={setQ} placeholder={open ? `Search in ${open.toLowerCase()}` : 'Search reports'} />
    </>
  );
  const eyebrow = s.scope === 'ALL' ? 'Combined · internal sales removed' : `TVD ${s.scope}`;

  // ---------- one report ----------
  if (open && visible.includes(open)) {
    const data = rows(s, open, f);
    const shown = words ? data.filter((r) => `${r.label} ${r.sub ?? ''}`.toLowerCase().includes(words)) : data;
    const total = totalOf(data.filter((r) => r.value > 0));
    const max = Math.max(0, ...data.map((r) => r.value));
    const m = META[open];
    const big = m.money ? money(totalOf(data)) : open === 'Company comparison' ? compact(salesTotal(s, { ...f, scope: 'UK' }) + salesTotal(s, { ...f, scope: 'NL' })) : String(data.length);
    const caption = m.money ? `${m.suffix ? 'Total due' : 'Total'} · ${data.length} ${m.noun}` : open === 'Company comparison' ? 'UK + NL sales, before removing internal' : m.noun.replace(/^./, (c) => c.toUpperCase());
    return (
      <Screen title="Reports" eyebrow={eyebrow} gap={16}>
        {toolbar}
        <ScrollView ref={rail.ref} horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
          <Chip label="Back to all reports" onPress={overview}><LayoutGrid size={17} color={t.text} /></Chip>
          {visible.map((r) => (
            <Chip key={r} on={r === open} label={r} onPress={() => go_(r)} onLayout={(x) => rail.measured(r, x)}>
              <View style={{ marginLeft: -4 }}><Tile icon={META[r].icon} swatch={META[r].swatch} size={26} /></View>
              <ChipText on={r === open}>{r}</ChipText>
            </Chip>
          ))}
        </ScrollView>

        <Animated.View key={open} entering={FadeInDown.duration(360)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T v="caption" muted numberOfLines={1}>{caption}</T>
            <T numberOfLines={1} style={{ fontFamily: font.light, fontSize: 32, lineHeight: 38, letterSpacing: -1, fontVariant: ['tabular-nums'] }}>{big}</T>
          </View>
          <Chip label="Export report" onPress={() => askExport(open, data.length)}>
            <Download size={15} color={t.text} />
            <ChipText>Export</ChipText>
          </Chip>
        </Animated.View>

        {open === 'Company comparison' ? (
          <Animated.View entering={FadeInDown.delay(80).duration(360)}><Comparison f={f} /></Animated.View>
        ) : (
          <Animated.View key={`${open}-${words}`} entering={FadeIn.duration(260)}>
            <Group empty={words ? 'Nothing matches that search' : 'No records match these filters'}>
              {shown.slice(0, limit).map((row, i) => <DataRow key={`${row.label}${row.sub ?? ''}${i}`} r={open} i={data.indexOf(row)} row={row} total={total} max={max} />)}
            </Group>
          </Animated.View>
        )}
        {open !== 'Company comparison' && shown.length > limit ? <Button small kind="secondary" title={`Show more · ${shown.length - limit}`} onPress={() => setLimit(limit + 40)} /> : null}
        {filesLine}
      </Screen>
    );
  }

  // ---------- overview ----------
  const figures = new Map(visible.map((r) => [r, headline(r, rows(s, r, f))]));
  const results = words ? visible.filter((r) => `${r} ${META[r].sub} ${META[r].kind}`.toLowerCase().includes(words)) : [];
  const months = monthly(s, f, 6);
  const key = profitOk ? 'profit' : 'sales';
  const series = months.map((x) => x[key]);
  const peak = Math.max(1, ...series);
  const now = series[series.length - 1]; const before = series[series.length - 2] ?? 0;
  const change = before ? Math.round(((now - before) / Math.abs(before)) * 100) : 0;
  const strip: { label: string; value: number; color: string; icon: LucideIcon; r: Report }[] = [
    { label: 'Sales', value: salesTotal(s, f), color: '#6FBF73', icon: TrendingUp, r: 'Sales by client' },
    { label: 'Purchases', value: purchaseTotal(s, f), color: '#5B8FD0', icon: ShoppingCart, r: 'Purchases by supplier' },
    { label: 'Expenses', value: totalOf(rows(s, 'Expenses', f)), color: '#E2A740', icon: Receipt, r: 'Expenses' },
    { label: 'Overdue', value: totalOf(rows(s, 'Overdue payments', f)), color: '#E0675B', icon: AlertTriangle, r: 'Overdue payments' },
  ];
  const pinned = PINNED.filter((r) => visible.includes(r)).slice(0, 4);
  const pairs = [pinned.slice(0, 2), pinned.slice(2, 4)].filter((p) => p.length);
  const card = { backgroundColor: t.dark ? t.surface : 'rgba(255,255,255,0.8)', borderWidth: 1, borderColor: t.glassBorder } as const;

  return (
    <Screen title="Reports" eyebrow={eyebrow} gap={16}>
      {toolbar}
      {words ? (
        <View style={{ gap: 10 }}>
          <T v="overline" muted>{results.length} report{results.length === 1 ? '' : 's'}</T>
          <Group empty="No report matches that search">{results.map((r) => <ReportItem key={r} r={r} figure={figures.get(r)!} onPress={() => go_(r)} />)}</Group>
        </View>
      ) : (
        <>
          {/* the one chart: six months of profit (or sales) as plain bars */}
          <Animated.View entering={FadeInDown.duration(380)}>
            <GrainCard swatch="slate" radius={28} onPress={() => go_(profitOk ? 'Monthly profit' : 'Sales by client')} label={profitOk ? 'Monthly profit' : 'Sales by client'} style={{ padding: 18, gap: 16 }}>
              <Row between top>
                <View style={{ gap: 2, flex: 1 }}>
                  <T v="small" color="rgba(255,255,255,0.8)">{profitOk ? 'Profit' : 'Sales'} · last 6 months</T>
                  <T color="#FFFFFF" style={{ fontFamily: font.light, fontSize: 38, lineHeight: 44, letterSpacing: -1.4 }}>{compact(series.reduce((a, v) => a + v, 0))}</T>
                  <T v="small" color="rgba(255,255,255,0.8)">{change >= 0 ? '+' : ''}{change}% this month vs last</T>
                </View>
                <ArrowCircle size={42} />
              </Row>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 92 }}>
                {months.map((x, i) => {
                  const v = Math.max(0, x[key]); const last = i === months.length - 1;
                  return (
                    <View key={x.key} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                      <View style={{ width: '100%', height: Math.max(4, (v / peak) * 66), borderRadius: 6, backgroundColor: last ? '#FFFFFF' : 'rgba(255,255,255,0.32)' }} />
                      <T v="caption" color={last ? '#FFFFFF' : 'rgba(255,255,255,0.7)'}>{x.label}</T>
                    </View>
                  );
                })}
              </View>
            </GrainCard>
          </Animated.View>

          {/* key totals, four equal cells */}
          <Animated.View entering={FadeInDown.delay(80).duration(380)} style={{ flexDirection: 'row', borderRadius: 22, overflow: 'hidden', ...card }}>
            {strip.map((x, i) => (
              <React.Fragment key={x.label}>
                {i ? <View style={{ width: 1, marginVertical: 14, backgroundColor: t.outline }} /> : null}
                <Press onPress={() => go_(x.r)} accessibilityLabel={`${x.label}, ${compact(x.value)}`} style={{ flex: 1, alignItems: 'center', paddingVertical: 14, gap: 6 }}>
                  <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: x.color + '26', alignItems: 'center', justifyContent: 'center' }}><x.icon size={14} color={x.color} strokeWidth={2} /></View>
                  <View style={{ alignItems: 'center' }}>
                    <T numberOfLines={1} style={{ fontFamily: font.light, fontSize: 20, lineHeight: 26, letterSpacing: -0.5, fontVariant: ['tabular-nums'] }}>{compact(x.value)}</T>
                    <T v="caption" muted numberOfLines={1}>{x.label}</T>
                  </View>
                </Press>
              </React.Fragment>
            ))}
          </Animated.View>

          {/* most used reports, two to a row */}
          <View style={{ gap: 10 }}>
            <T v="overline" muted>Most used</T>
            {pairs.map((p, r) => (
              <Animated.View key={r} entering={FadeInDown.delay(140 + r * 50).duration(380)} style={{ flexDirection: 'row', gap: 10 }}>
                {p.map((rep) => (
                  <Press key={rep} onPress={() => go_(rep)} accessibilityLabel={`${rep}, ${figures.get(rep)}`} style={{ flex: 1, padding: 14, gap: 14, borderRadius: 22, ...card }}>
                    <Row between>
                      <Tile icon={META[rep].icon} swatch={META[rep].swatch} size={40} />
                      <ChevronRight size={16} color={t.text3} />
                    </Row>
                    <View style={{ gap: 2 }}>
                      <T v="strong" numberOfLines={1}>{rep}</T>
                      <T v="caption" faint numberOfLines={1} style={{ fontVariant: ['tabular-nums'] }}>{figures.get(rep)}</T>
                    </View>
                  </Press>
                ))}
                {p.length === 1 ? <View style={{ flex: 1 }} /> : null}
              </Animated.View>
            ))}
          </View>

          {/* every report, by subject */}
          {GROUPS.map((g, gi) => {
            const list = visible.filter((r) => META[r].kind === g.k);
            if (!list.length) return null;
            return (
              <Animated.View key={g.k} entering={FadeInDown.delay(220 + gi * 60).duration(380)} style={{ gap: 10 }}>
                <Row between><T v="overline" muted>{g.title}</T><T v="caption" faint>{list.length}</T></Row>
                <Group>{list.map((r) => <ReportItem key={r} r={r} figure={figures.get(r)!} onPress={() => go_(r)} />)}</Group>
              </Animated.View>
            );
          })}
        </>
      )}
      {filesLine}
    </Screen>
  );
}

export default withWeb(MobileReports, WebReports);
