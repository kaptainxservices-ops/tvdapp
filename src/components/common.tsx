/** Shared domain pieces: deal rows, document rows, company switcher, product art. */
import { router, type Href } from 'expo-router';
import { ArrowDownLeft, ArrowUpRight, Check, ChevronDown, FileText, Repeat } from 'lucide-react-native';
import React from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';

import { DOC_LABEL, STAGES } from '@/data/seed';
import type { AppState, Deal, Doc, Payment, Product } from '@/data/types';
import { ago, date, dateFull, money } from '@/lib/format';
import { dealTitle, dealUnits, dealValue, docOutstanding, overdueDays, partyName, productById } from '@/store/selectors';
import { act, PAY_LABEL, useApp } from '@/store/store';
import { font, useTheme } from '@/theme';
import { haptic, IconBadge, ListRow, Press, Row, Status, T } from './core';
import { pick } from './overlay';

export const go = (href: string) => router.push(href as Href);

const SCOPE_LABEL = { ALL: 'Combined', UK: 'TVD UK', NL: 'TVD NL' } as const;

/** Company dropdown pill — the same control on Home, Deals, Reports and every other list. */
export function ScopePill() {
  const t = useTheme();
  const s = useApp();
  if (s.role === 'employee') return null;
  return (
    <Press onPress={() => pick('Show figures for', [
      { key: 'ALL', title: 'Combined', sub: 'TVD UK and TVD NL · transfers between them left out' },
      { key: 'UK', title: 'TVD UK', sub: 'Trade with clients and suppliers only' }, { key: 'UK+', title: 'TVD UK with transfers', sub: 'Also UK ↔ NL transfer paperwork and settlements' },
      { key: 'NL', title: 'TVD NL', sub: 'Trade with clients and suppliers only' }, { key: 'NL+', title: 'TVD NL with transfers', sub: 'Also UK ↔ NL transfer paperwork and settlements' },
    ], (k) => { act.setScope(k.replace('+', '') as 'ALL' | 'UK' | 'NL'); act.setSettings({ showIntercompany: k.endsWith('+') }); }, `${s.scope}${s.scope !== 'ALL' && s.settings.showIntercompany ? '+' : ''}`)}
      accessibilityLabel={`Company: ${SCOPE_LABEL[s.scope]}. Change`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 16, borderRadius: 999, backgroundColor: t.dark ? t.surface : 'rgba(255,255,255,0.8)', borderWidth: 1, borderColor: t.glassBorder }}>
      <T v="small" style={{ fontFamily: font.medium }}>{SCOPE_LABEL[s.scope]}{s.scope !== 'ALL' && s.settings.showIntercompany ? ' + transfers' : ''}</T>
      <ChevronDown size={15} color={t.text} />
    </Press>
  );
}

export function ScopeSwitch() {
  const s = useApp();
  if (s.role === 'employee') return null;
  return <Row><ScopePill /></Row>;
}

export const DEAL_ICON = { buy: ArrowDownLeft, sell: ArrowUpRight, b2b: Repeat } as const;
export const DEAL_LABEL = { buy: 'Buying', sell: 'Selling', b2b: 'Back-to-back' } as const;

export function DealRow({ s, d }: { s: AppState; d: Deal }) {
  const t = useTheme();
  const stages = STAGES[d.type];
  const done = stages.filter((k) => d.done[k]).length;
  return (
    <Press onPress={() => go(`/deal/${d.id}`)} scale={0.985} accessibilityLabel={`${dealTitle(s, d)} ${d.ref}`} style={{ padding: 14, gap: 10 }}>
      <Row gap={12}>
        <IconBadge icon={DEAL_ICON[d.type]} tone={d.type === 'buy' ? 'info' : d.type === 'sell' ? 'good' : 'accent'} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v="strong" numberOfLines={1}>{dealTitle(s, d)}</T>
          <T v="small" muted numberOfLines={1}>{d.ref} · {dealUnits(d)} × {productById(s, d.lines[0].productId).model}</T>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 3 }}>
          <T v="figure" style={{ fontSize: 20, lineHeight: 23 }}>{money(dealValue(d), d.currency)}</T>
          <T v="caption" faint>TVD {d.company} · {date(d.createdAt)}</T>
        </View>
      </Row>
      <Row gap={8}>
        <Row gap={3} style={{ flex: 1 }}>
          {stages.map((k) => <View key={k} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: d.done[k] ? (d.status === 'completed' ? t.good : t.accent) : t.surfaceAlt }} />)}
        </Row>
        <T v="caption" faint>{done}/{stages.length}</T>
        <Status s={d.status} />
      </Row>
    </Press>
  );
}

export function DocRow({ s, d, showParty = true }: { s: AppState; d: Doc; showParty?: boolean }) {
  const late = d.type === 'INV' && docOutstanding(d) > 0 && overdueDays(d) > 0;
  return (
    <ListRow
      left={<IconBadge icon={FileText} tone={late ? 'bad' : d.type === 'PO' || d.type === 'SINV' ? 'info' : 'neutral'} />}
      title={showParty ? partyName(s, d.partyId) : DOC_LABEL[d.type]}
      sub={`${d.ref} · ${date(d.date)}`}
      right={<View style={{ alignItems: 'flex-end', gap: 3 }}><T v="strong">{money(d.total, d.currency)}</T><Status s={late ? 'overdue' : d.status} /></View>}
      onPress={() => go(`/doc/${d.id}`)}
    />
  );
}

export function PaymentRow({ s, p }: { s: AppState; p: Payment }) {
  const incoming = p.amount > 0;
  return (
    <ListRow
      left={<IconBadge icon={incoming ? ArrowDownLeft : ArrowUpRight} tone={incoming ? 'good' : 'neutral'} size={34} />}
      title={p.partyId ? partyName(s, p.partyId) : p.ref}
      sub={`${PAY_LABEL[p.kind]} · ${dateFull(p.at)}${p.method ? ` · ${p.method}` : ''}${p.matched ? '' : ' · unmatched'}`}
      value={`${incoming ? '+' : ''}${money(p.amount, p.currency)}`}
      valueSub={s.banks.find((b) => b.id === p.bankId)?.name}
      tone={incoming ? 'good' : undefined}
    />
  );
}

/** Drawn product renders — consistent art direction without photography. */
export function ProductArt({ product, size = 46 }: { product: Product; size?: number }) {
  const t = useTheme();
  const c = product.swatch;
  const cat = product.category;
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.24, backgroundColor: t.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size * 0.74} height={size * 0.74} viewBox="0 0 100 100">
        {cat === 'Smartphones' ? (<><Rect x="26" y="4" width="48" height="92" rx="12" fill={c} /><Rect x="31" y="10" width="22" height="24" rx="7" fill="#000" opacity="0.28" /><Circle cx="38" cy="17" r="5" fill="#0B0D12" /><Circle cx="46" cy="27" r="5" fill="#0B0D12" /><Rect x="68" y="4" width="2" height="92" fill="#FFF" opacity="0.18" /></>)
          : cat === 'Tablets' ? (<><Rect x="15" y="5" width="70" height="90" rx="9" fill={c} /><Circle cx="26" cy="16" r="5" fill="#0B0D12" opacity="0.8" /></>)
          : cat === 'Laptops' ? (<><Rect x="17" y="22" width="66" height="46" rx="5" fill={c} /><Rect x="21" y="26" width="58" height="38" rx="2" fill="#151B29" /><Rect x="6" y="68" width="88" height="7" rx="3" fill={c} /></>)
          : cat === 'Audio' ? (<><Rect x="22" y="24" width="56" height="54" rx="22" fill={c} /><Rect x="22" y="43" width="56" height="2" fill="#000" opacity="0.15" /><Circle cx="50" cy="58" r="3" fill="#97713A" /></>)
          : (<><Rect x="38" y="4" width="24" height="92" rx="8" fill={c} opacity="0.65" /><Rect x="26" y="24" width="48" height="52" rx="16" fill={c} /><Rect x="31" y="29" width="38" height="42" rx="11" fill="#06080C" /></>)}
      </Svg>
    </View>
  );
}

export function CheckRow({ label, sub, on, onPress }: { label: string; sub?: string; on: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => { haptic('select'); onPress(); }}>
      <Row gap={12} style={{ padding: 12 }}>
        <View style={{ width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: on ? t.accent : t.line, backgroundColor: on ? t.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {on ? <Check size={14} color="#FFF" strokeWidth={3} /> : null}
        </View>
        <View style={{ flex: 1 }}>
          <T v="strong" style={{ fontFamily: font.medium }}>{label}</T>
          {sub ? <T v="small" muted>{sub}</T> : null}
        </View>
      </Row>
    </Pressable>
  );
}
