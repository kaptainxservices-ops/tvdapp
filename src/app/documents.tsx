/** Documents: what is left to collect, what needs you, then every file sorted into colour-coded folders. */
import { useLocalSearchParams } from 'expo-router';
import {
  AlertTriangle, Archive, ChevronRight, CircleCheck, ClipboardList, Clock, FileInput, FileMinus, FilePen, FilePlus2, FileText, LayoutGrid, Mail, Paperclip, Plane, Plus, Receipt, Ship, ShoppingCart,
  Wallet, X, type LucideIcon,
} from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeInUp } from 'react-native-reanimated';

import { CheckRow, go, ScopePill } from '@/components/common';
import { Button, Card, Group, Pill, Press, Row, SearchBar, Segmented, statusTone, T } from '@/components/core';
import { PurchasesLens, SalesLens } from '@/components/trade';
import { commonFields, openFilters, vatField, type FilterValues } from '@/components/filters';
import { confirm, pick, toast } from '@/components/overlay';
import { ArrowCircle, GrainCard } from '@/components/premium';
import { IconButton, Screen } from '@/components/screen';
import { Chip, FilterChip, Tile, useRail } from '@/components/toolbar';
import { DOC_LABEL } from '@/data/seed';
import type { Deal, Doc, DocStatus, DocType } from '@/data/types';
import { compact, date, daysAgo, money, toGBP } from '@/lib/format';
import { canSeeCost, docOutstanding, overdueDays, partyName, visibleDocs } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { font, useTheme, type Swatch } from '@/theme';
import WebDocuments from '@/web/pages/documents';
import { withWeb } from '@/web/route';

/** Each kind of document gets its own icon and colour, used on folders, chips and rows alike. */
const META: Record<DocType, { icon: LucideIcon; swatch: Swatch; plural: string }> = {
  PI: { icon: FileText, swatch: 'olive', plural: 'Proformas' },
  INV: { icon: Receipt, swatch: 'sage', plural: 'Sales invoices' },
  PO: { icon: ShoppingCart, swatch: 'slate', plural: 'Purchase orders' },
  SINV: { icon: FileInput, swatch: 'sand', plural: 'Supplier invoices' },
  BPO: { icon: ClipboardList, swatch: 'rose', plural: "Buyers' POs" },
  CN: { icon: FileMinus, swatch: 'dusk', plural: 'Credit notes' },
  DN: { icon: FilePlus2, swatch: 'dusk', plural: 'Debit notes' },
  SHIP: { icon: Ship, swatch: 'slate', plural: 'Shipping bills' },
  AWB: { icon: Plane, swatch: 'sage', plural: 'Air waybills' },
  OTHER: { icon: Paperclip, swatch: 'sand', plural: 'Supporting' },
};
const ORDER: DocType[] = ['PI', 'INV', 'PO', 'SINV', 'BPO', 'CN', 'DN', 'SHIP', 'AWB', 'OTHER'];
const SALES_TYPES: DocType[] = ['PI', 'INV', 'CN', 'DN'];
const BUY_TYPES: DocType[] = ['PO', 'SINV'];

type Smart = 'overdue' | 'approval' | 'unpaid' | 'draft';
const unpaid = (d: Doc) => d.type === 'INV' && docOutstanding(d) > 0;
const late = (d: Doc) => unpaid(d) && overdueDays(d) > 0;
const SMART: Record<Smart, { label: string; short: string; color: string; icon: LucideIcon; test: (d: Doc) => boolean }> = {
  overdue: { label: 'Overdue', short: 'Overdue', color: '#E0675B', icon: AlertTriangle, test: late },
  approval: { label: 'Awaiting approval', short: 'To approve', color: '#E2A740', icon: Clock, test: (d) => d.status === 'pending' || d.status === 'changes' },
  unpaid: { label: 'Unpaid', short: 'Unpaid', color: '#5B8FD0', icon: Wallet, test: unpaid },
  draft: { label: 'Drafts', short: 'Drafts', color: '#8E96A3', icon: FilePen, test: (d) => d.status === 'draft' },
};

/** Short status words, so the badge never squeezes the reference beside it. */
const SHORT: Record<DocStatus, string> = { draft: 'Draft', pending: 'Pending', changes: 'Changes', rejected: 'Rejected', approved: 'Approved', sent: 'Sent', part: 'Part paid', paid: 'Paid', filed: 'Filed' };

/** The document kind's tile: its icon on its colour. */
function Disc({ type, size = 40 }: { type: DocType; size?: number }) {
  return <Tile icon={META[type].icon} swatch={META[type].swatch} size={size} />;
}

/** One document: tile, who and which, then amount over status, both flush right. */
function DocItem({ d }: { d: Doc }) {
  const s = useApp();
  const t = useTheme();
  const isLate = late(d);
  return (
    <Press onPress={() => go(`/doc/${d.id}`)} scale={0.99} accessibilityLabel={`${partyName(s, d.partyId)}, ${d.ref}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, minHeight: 68 }}>
        <Disc type={d.type} size={40} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <T v="strong" numberOfLines={1}>{partyName(s, d.partyId)}</T>
          <T v="small" muted numberOfLines={1}>{d.ref} · {isLate ? `${overdueDays(d)} days late` : date(d.date)}</T>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 5 }}>
          <T v="strong" numberOfLines={1} color={isLate ? t.bad : undefined} style={{ fontVariant: ['tabular-nums'] }}>{money(d.total, d.currency)}</T>
          <View style={{ alignSelf: 'flex-end' }}><Pill label={isLate ? 'Overdue' : SHORT[d.status] ?? d.status} tone={statusTone(isLate ? 'overdue' : d.status)} /></View>
        </View>
      </View>
    </Press>
  );
}

/** Group recent files under Today / This week / Earlier, the way Files and Mail do. */
const bucket = (d: Doc) => { const n = daysAgo(d.date); return n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : n <= 7 ? 'This week' : n <= 31 ? 'This month' : 'Earlier'; };

function MobileDocuments() {
  const s = useApp();
  const t = useTheme();
  const params = useLocalSearchParams<{ client?: string; vat?: string; type?: string; lens?: 'all' | 'sales' | 'purchases' }>();
  const [lens, setLens] = useState<'all' | 'sales' | 'purchases'>(params.lens === 'purchases' && canSeeCost(s) ? 'purchases' : params.lens === 'sales' ? 'sales' : 'all');
  const [browse, setBrowse] = useState(!!(params.client || params.vat || params.type));
  const [type, setType] = useState<DocType | 'ALL'>(params.type && params.type in META ? (params.type as DocType) : 'ALL');
  const [smart, setSmart] = useState<Smart | null>(null);
  const [q, setQ] = useState('');
  const [f, setF] = useState<FilterValues>({ ...(params.client ? { client: params.client } : {}), ...(params.vat ? { vat: params.vat } : {}) });
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [limit, setLimit] = useState(25);

  const all = [...visibleDocs(s)].sort((a, b) => b.date.localeCompare(a.date));
  const fields = commonFields(s);
  // Each view offers only the filters that mean something there; VAT counts come from that view's documents.
  const lensDocs = lens === 'sales' ? all.filter((d) => SALES_TYPES.includes(d.type)) : lens === 'purchases' ? all.filter((d) => BUY_TYPES.includes(d.type)) : all;
  const filterFields = [fields.date, vatField(lensDocs), ...(lens === 'purchases' ? [] : [fields.client]), ...(lens === 'sales' ? [] : [fields.supplier]), fields.currency, fields.company];
  const nFilters = Object.values(f).filter(Boolean).length;
  const words = q.trim().toLowerCase();
  const keep = (d: Doc) => (!f.client || d.partyId === f.client) && (!f.supplier || d.partyId === f.supplier) && (!f.currency || d.currency === f.currency)
    && (!f.date || daysAgo(d.date) <= Number(f.date)) && (!f.company || d.company === f.company) && (!f.vat || d.vatCategory === f.vat);
  const keepDeal = (d: Deal) => (!f.supplier || d.supplierId === f.supplier) && (!f.currency || d.currency === f.currency)
    && (!f.date || daysAgo(d.createdAt) <= Number(f.date)) && (!f.company || d.company === f.company) && (!f.vat || d.vatCategory === f.vat);
  const base = all.filter(keep);
  const list = base.filter((d) => (type === 'ALL' || d.type === type) && (!smart || SMART[smart].test(d))
    && (!words || `${d.ref} ${partyName(s, d.partyId)} ${DOC_LABEL[d.type]}`.toLowerCase().includes(words)));
  const home = !browse && !words && !nFilters;
  const chosen = list.filter((d) => selected.has(d.id));
  const bundle = chosen.length ? chosen : list;
  const blocked = s.role === 'employee' && s.settings.blockExport;
  const toggle = (d: Doc) => setSelected((prev) => { const n = new Set(prev); if (n.has(d.id)) n.delete(d.id); else n.add(d.id); return n; });

  const overview = () => { setBrowse(false); setType('ALL'); setSmart(null); setF({}); setQ(''); setLimit(25); };
  const openType = (k: DocType | 'ALL') => { setBrowse(true); setType(k); setSmart(null); setLimit(25); };
  const openSmart = (k: Smart) => { setBrowse(true); setType('ALL'); setSmart(k); setLimit(25); };

  // keep the chosen folder chip in view
  const rail = useRail(type, 'ALL', home);

  const run = (kind: 'zip' | 'email') => {
    if (blocked) return toast('Bulk export is switched off for employees', true);
    if (!bundle.length) return toast('No documents to bundle', true);
    confirm({
      title: kind === 'zip' ? 'Download as zip?' : 'Email documents?', confirm: kind === 'zip' ? 'Create zip' : 'Send',
      message: `${bundle.length} document${bundle.length > 1 ? 's' : ''}${f.date ? ` from the last ${f.date} days` : ''}${type !== 'ALL' ? ` · ${META[type].plural} only` : ''}${f.vat ? ` · VAT ${f.vat}` : ''}.`,
      details: [['Currencies', [...new Set(bundle.map((d) => d.currency))].join(', ')], ...(kind === 'email' ? [['Recipient', f.client ? s.parties.find((p) => p.id === f.client)!.email : 'accounts@tvdservices.example'] as [string, string]] : [])],
      onConfirm: () => {
        act.logEvent(kind === 'zip' ? 'Downloaded document bundle' : 'Emailed document bundle', `${bundle.length} files`);
        toast(kind === 'zip' ? `TVD-documents-${bundle.length}.zip ready (simulated)` : `${bundle.length} documents emailed (simulated)`);
        setSelecting(false); setSelected(new Set());
      },
    });
  };
  const zipShown = () => {
    if (blocked) return toast('Bulk export is switched off for employees', true);
    if (!list.length) return toast('No documents to zip', true);
    act.logEvent('Downloaded document bundle', `${list.length} files`);
    toast(`${list.length} file${list.length === 1 ? '' : 's'} zipped (simulated)`);
  };
  const create = () => pick('New document', [
    { key: '/pi/new', title: 'Proforma invoice', sub: 'Quote a buyer before they pay' },
    { key: '/po/new', title: 'Purchase order', sub: 'Order stock from a supplier' },
  ], (k) => go(k));

  // money still to come in, from sales invoices
  const open = all.filter(unpaid);
  const toCollect = open.reduce((a, d) => a + toGBP(docOutstanding(d), d.currency), 0);
  const lateN = open.filter(late).length;
  // where every file stands, for the bar under the total
  const stage = [
    { k: 'Paid', n: all.filter((d) => d.status === 'paid' || d.status === 'filed').length, c: 'rgba(255,255,255,0.95)' },
    { k: 'Sent', n: all.filter((d) => d.status === 'sent' || d.status === 'part' || d.status === 'approved').length, c: 'rgba(255,255,255,0.6)' },
    { k: 'Waiting', n: all.filter((d) => d.status === 'pending' || d.status === 'changes').length, c: '#F2C46D' },
    { k: 'Draft', n: all.filter((d) => d.status === 'draft' || d.status === 'rejected').length, c: 'rgba(255,255,255,0.28)' },
  ];
  const stageTotal = Math.max(1, stage.reduce((a, x) => a + x.n, 0));
  const folders = ORDER.map((k) => {
    const docs = base.filter((d) => d.type === k);
    return { k, n: docs.length, value: docs.reduce((a, d) => a + toGBP(d.total, d.currency), 0), last: docs[0]?.date };
  }).filter((x) => x.n > 0);
  const pairs: (typeof folders)[] = [];
  for (let i = 0; i < folders.length; i += 2) pairs.push(folders.slice(i, i + 2));

  const recent = all.slice(0, 10);
  const groups: { title: string; docs: Doc[] }[] = [];
  recent.forEach((d) => { const b = bucket(d); const g = groups.find((x) => x.title === b); if (g) g.docs.push(d); else groups.push({ title: b, docs: [d] }); });
  const shownValue = list.reduce((a, d) => a + toGBP(d.total, d.currency), 0);
  const card = { backgroundColor: t.dark ? t.surface : 'rgba(255,255,255,0.8)', borderWidth: 1, borderColor: t.glassBorder } as const;

  return (
    <Screen title="Documents" eyebrow={`${all.length} on file`} gap={16}
      right={<Row gap={10}>
        <IconButton icon={selecting ? X : CircleCheck} label={selecting ? 'Stop selecting' : 'Select documents'} onPress={() => { setSelecting(!selecting); setSelected(new Set()); }} />
        <IconButton primary icon={Plus} label="New document" onPress={create} />
      </Row>}
      footer={selecting ? (
        <Animated.View entering={FadeInUp} style={{ gap: 8 }}>
          <T v="caption" faint center>{chosen.length ? `${chosen.length} selected` : `Nothing ticked · applies to all ${list.length} shown`}</T>
          <Row gap={10}>
            <Button flex small kind="secondary" icon={Mail} title="Email" onPress={() => run('email')} />
            <Button flex small icon={Archive} title="Download zip" onPress={() => run('zip')} />
          </Row>
        </Animated.View>
      ) : undefined}>

      {/* toolbar: company on the left, filters on the right, same height */}
      <Row between>
        {s.role === 'employee' ? <View /> : <ScopePill />}
        <FilterChip count={nFilters} onPress={() => openFilters(filterFields, f, (v) => { setF(v); setLimit(25); })} />
      </Row>
      <Segmented value={lens} onChange={(k) => { setLens(k); overview(); }} options={[{ key: 'all', label: 'All files' }, { key: 'sales', label: 'Selling' }, ...(canSeeCost(s) ? [{ key: 'purchases' as const, label: 'Buying' }] : [])]} />
      <SearchBar value={q} onChange={setQ} placeholder={lens === 'all' ? 'Search reference, client or type' : 'Search reference or name'} />

      {/* the filters in force, each one tap to remove */}
      {nFilters ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          {Object.entries(f).filter(([, v]) => v).map(([k, v]) => {
            const field = filterFields.find((x) => x.key === k);
            const label = `${field?.label ?? k}: ${field?.options.find((o) => o.key === v)?.label ?? v}`;
            return (
              <Pressable key={k} accessibilityRole="button" accessibilityLabel={`Remove filter ${label}`} onPress={() => { setF({ ...f, [k]: '' }); setLimit(25); }}
                style={{ height: 30, paddingLeft: 12, paddingRight: 9, borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: t.surfaceAlt }}>
                <T v="caption" numberOfLines={1} style={{ fontFamily: font.medium }}>{label}</T>
                <X size={12} color={t.text2} strokeWidth={2.4} />
              </Pressable>
            );
          })}
          {nFilters > 1 ? <Pressable accessibilityRole="button" hitSlop={8} onPress={() => { setF({}); setLimit(25); }}><T v="caption" color={t.accent} style={{ fontFamily: font.medium }}>Clear all</T></Pressable> : null}
        </View>
      ) : null}

      {lens === 'sales' ? <SalesLens words={words} keep={keep} filtered={nFilters > 0} renderDoc={(d) => <DocItem key={d.id} d={d} />} />
      : lens === 'purchases' ? <PurchasesLens words={words} keep={keep} keepDeal={keepDeal} filtered={nFilters > 0} renderDoc={(d) => <DocItem key={d.id} d={d} />} />
      : home ? (
        <>
          {/* what is still owed to us */}
          <Animated.View entering={FadeInDown.duration(380)}>
            <GrainCard swatch="slate" radius={28} onPress={() => openSmart('unpaid')} label="Unpaid invoices" style={{ padding: 18, gap: 16 }}>
              <Row between top>
                <View style={{ gap: 2, flex: 1 }}>
                  <T v="small" color="rgba(255,255,255,0.8)">To collect</T>
                  <T color="#FFFFFF" style={{ fontFamily: font.light, fontSize: 38, lineHeight: 44, letterSpacing: -1.4 }}>{compact(toCollect)}</T>
                  <T v="small" color="rgba(255,255,255,0.8)">{open.length} unpaid invoice{open.length === 1 ? '' : 's'}{lateN ? ` · ${lateN} overdue` : ''}</T>
                </View>
                <ArrowCircle size={42} />
              </Row>
              <View style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', gap: 3 }}>
                  {stage.filter((x) => x.n).map((x) => <View key={x.k} style={{ flex: x.n / stageTotal, backgroundColor: x.c, borderRadius: 3 }} />)}
                </View>
                <View style={{ flexDirection: 'row' }}>
                  {stage.map((x) => (
                    <View key={x.k} style={{ flex: 1, gap: 2 }}>
                      <Row gap={5}><View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: x.c }} /><T v="caption" color="rgba(255,255,255,0.75)">{x.k}</T></Row>
                      <T v="strong" color="#FFFFFF" style={{ fontVariant: ['tabular-nums'] }}>{x.n}</T>
                    </View>
                  ))}
                </View>
              </View>
            </GrainCard>
          </Animated.View>

          {/* what needs doing, four equal cells */}
          <Animated.View entering={FadeInDown.delay(80).duration(380)} style={{ flexDirection: 'row', borderRadius: 22, overflow: 'hidden', ...card }}>
            {(Object.keys(SMART) as Smart[]).map((k, i) => {
              const m = SMART[k]; const n = all.filter(m.test).length;
              return (
                <React.Fragment key={k}>
                  {i ? <View style={{ width: 1, marginVertical: 14, backgroundColor: t.outline }} /> : null}
                  <Press onPress={() => openSmart(k)} accessibilityLabel={`${m.label}, ${n}`} style={{ flex: 1, alignItems: 'center', paddingVertical: 14, gap: 6 }}>
                    <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: m.color + '26', alignItems: 'center', justifyContent: 'center' }}><m.icon size={14} color={m.color} strokeWidth={2} /></View>
                    <View style={{ alignItems: 'center' }}>
                      <T style={{ fontFamily: font.light, fontSize: 24, lineHeight: 28, letterSpacing: -0.6, fontVariant: ['tabular-nums'] }}>{n}</T>
                      <T v="caption" muted numberOfLines={1}>{m.short}</T>
                    </View>
                  </Press>
                </React.Fragment>
              );
            })}
          </Animated.View>

          {/* folders, two to a row */}
          <View style={{ gap: 10 }}>
            <Row between><T v="overline" muted>Folders</T><T v="caption" faint>{folders.length} kinds</T></Row>
            {pairs.map((p, r) => (
              <Animated.View key={r} entering={FadeInDown.delay(140 + r * 50).duration(380)} style={{ flexDirection: 'row', gap: 10 }}>
                {p.map(({ k, n, value, last }) => (
                  <Press key={k} onPress={() => openType(k)} accessibilityLabel={`${META[k].plural}, ${n} files`} style={{ flex: 1, padding: 14, gap: 14, borderRadius: 22, ...card }}>
                    <Row between>
                      <Disc type={k} size={40} />
                      <View style={{ minWidth: 28, height: 24, paddingHorizontal: 8, borderRadius: 12, backgroundColor: t.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
                        <T v="caption" style={{ fontFamily: font.medium, fontVariant: ['tabular-nums'] }}>{n}</T>
                      </View>
                    </Row>
                    <View style={{ gap: 2 }}>
                      <T v="strong" numberOfLines={1}>{META[k].plural}</T>
                      <T v="caption" faint numberOfLines={1}>{compact(value)}{last ? ` · ${date(last)}` : ''}</T>
                    </View>
                  </Press>
                ))}
                {p.length === 1 ? <View style={{ flex: 1 }} /> : null}
              </Animated.View>
            ))}
          </View>

          {/* latest files */}
          <View style={{ gap: 10 }}>
            <Row between>
              <T v="overline" muted>Recent</T>
              <Pressable accessibilityRole="button" onPress={() => openType('ALL')} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                <T v="small" color={t.accent} style={{ fontFamily: font.medium }}>See all</T><ChevronRight size={15} color={t.accent} />
              </Pressable>
            </Row>
            {selecting ? (
              <Group empty="No documents yet">{recent.map((d) => <CheckRow key={d.id} label={`${d.ref} · ${money(d.total, d.currency)}`} sub={`${partyName(s, d.partyId)} · ${date(d.date)}`} on={selected.has(d.id)} onPress={() => toggle(d)} />)}</Group>
            ) : groups.map((g) => (
              <View key={g.title} style={{ gap: 8 }}>
                <T v="caption" faint>{g.title}</T>
                <Group>{g.docs.map((d) => <DocItem key={d.id} d={d} />)}</Group>
              </View>
            ))}
          </View>
        </>
      ) : (
        <>
          {/* folder rail: back to overview, everything, then each kind */}
          <ScrollView ref={rail.ref} horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
            <Chip label="Back to overview" onPress={overview}><LayoutGrid size={17} color={t.text} /></Chip>
            <Chip on={type === 'ALL'} label={`All, ${base.length}`} onPress={() => openType('ALL')} onLayout={(x) => rail.measured('ALL', x)}>
              <T v="small" color={type === 'ALL' ? t.onInk : t.text} style={{ fontFamily: font.medium }}>All</T>
              <T v="caption" color={type === 'ALL' ? t.onInk : t.text3} style={{ fontVariant: ['tabular-nums'], opacity: type === 'ALL' ? 0.7 : 1 }}>{base.length}</T>
            </Chip>
            {folders.map(({ k, n }) => {
              const on = type === k;
              return (
                <Chip key={k} on={on} label={`${META[k].plural}, ${n}`} onPress={() => openType(k)} onLayout={(x) => rail.measured(k, x)}>
                  <View style={{ marginLeft: -4 }}><Disc type={k} size={26} /></View>
                  <T v="small" color={on ? t.onInk : t.text} style={{ fontFamily: font.medium }}>{META[k].plural}</T>
                  <T v="caption" color={on ? t.onInk : t.text3} style={{ fontVariant: ['tabular-nums'], opacity: on ? 0.7 : 1 }}>{n}</T>
                </Chip>
              );
            })}
          </ScrollView>

          {/* what is shown, and what you can do with it */}
          <Animated.View entering={FadeIn} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32, gap: 10 }}>
            <Row gap={8} style={{ flex: 1, minWidth: 0 }}>
              {smart ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${SMART[smart].label} filter`} onPress={() => setSmart(null)}
                  style={{ height: 28, paddingLeft: 10, paddingRight: 8, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: SMART[smart].color + '26' }}>
                  <T v="caption" color={SMART[smart].color} style={{ fontFamily: font.medium }}>{SMART[smart].label}</T>
                  <X size={12} color={SMART[smart].color} strokeWidth={2.4} />
                </Pressable>
              ) : null}
              <T v="small" muted numberOfLines={1} style={{ flexShrink: 1 }}>{list.length} file{list.length === 1 ? '' : 's'} · {compact(shownValue)}</T>
            </Row>
            {list.length ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Zip these files" onPress={zipShown} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Archive size={15} color={t.accent} />
                <T v="small" color={t.accent} style={{ fontFamily: font.medium }}>Zip all</T>
              </Pressable>
            ) : null}
          </Animated.View>

          {selecting ? (
            <Group empty="No documents match">{list.slice(0, limit).map((d) => <CheckRow key={d.id} label={`${d.ref} · ${money(d.total, d.currency)}`} sub={`${partyName(s, d.partyId)} · ${date(d.date)}`} on={selected.has(d.id)} onPress={() => toggle(d)} />)}</Group>
          ) : (
            <Group empty="No documents match">{list.slice(0, limit).map((d) => <DocItem key={d.id} d={d} />)}</Group>
          )}
          {list.length > limit ? <Button small kind="secondary" title={`Show more · ${list.length - limit}`} onPress={() => setLimit(limit + 40)} /> : null}
        </>
      )}

      {blocked ? <Card><T v="small" muted>Bulk export and copying of client lists is switched off for your role.</T></Card> : null}
      <T v="caption" faint center>Documents are filed and kept for the required retention period.</T>
    </Screen>
  );
}

export default withWeb(MobileDocuments, WebDocuments);
