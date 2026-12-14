import { BlurView } from 'expo-blur';
import { router, usePathname, type Href } from 'expo-router';
import {
  ArrowUpRight, BarChart3, Bell, Boxes, ChevronDown, ChevronRight, Contact, FileText, Handshake, LayoutGrid, MessageCircle, MoreHorizontal, PlaneLanding, Repeat, Search, Settings, Sparkles, Users, Wallet, type LucideIcon,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, View, useWindowDimensions, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient as SvgGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { Backdrop } from '@/components/backdrop';
import { T } from '@/components/core';
import { pick } from '@/components/overlay';
import { openSearch } from '@/components/search';
import { STAGE_LABEL, STAGES } from '@/data/seed';
import type { Deal, StageKey } from '@/data/types';
import { compact, money } from '@/lib/format';
import { dealTitle, dealValue, me, monthly, visibleDeals } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { font } from '@/theme';
import { AirportScene } from './airport';
import { airportBus, TONE, type Flight, type Highlight } from './airport-types';

// ───────── look ─────────
const INK = '#EAF1F8';
const INK2 = '#A3B4C6';
const INK3 = '#71859A';
const CYAN = '#7FD3EA';
const SAND = '#D6B47C';
const B2B = '#9DB8F2';
const RAIL = 64;
const GAP = 20;
const BOTTOM_H = 206;
const SIDE_W = 316;
const sideW = (w: number) => (w < 1280 ? 276 : SIDE_W);
const TOP_H = 64;

const web = (s: Record<string, unknown>) => (Platform.OS === 'web' ? (s as ViewStyle) : {});

function Glass({ children, style, radius = 20 }: { children: React.ReactNode; style?: ViewStyle; radius?: number }) {
  return (
    <View style={[{ borderRadius: radius, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.11)', shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 30, shadowOffset: { width: 0, height: 14 } }, style]}>
      <BlurView intensity={40} tint="dark" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: 'rgba(13,21,31,0.58)' }} />
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.10)' }} />
      {children}
    </View>
  );
}

function Title({ children, right }: { children: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 24 }}>
      <T color={INK} numberOfLines={1} style={{ flexShrink: 1, fontFamily: font.medium, fontSize: 12.5, lineHeight: 16, letterSpacing: 1.1 }}>{children.toUpperCase()}</T>
      {right}
    </View>
  );
}

function HoverPress({ onPress, children, style, label, onHover }: { onPress: () => void; children: (hover: boolean) => React.ReactNode; style?: ViewStyle | ((h: boolean) => ViewStyle); label: string; onHover?: (h: boolean) => void }) {
  const [hover, setHover] = useState(false);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      onHoverIn={() => { setHover(true); onHover?.(true); }} onHoverOut={() => { setHover(false); onHover?.(false); }}
      style={({ pressed }) => [typeof style === 'function' ? style(hover) : style, { opacity: pressed ? 0.8 : 1 }, web({ cursor: 'pointer', transitionProperty: 'background-color, border-color, transform', transitionDuration: '180ms' })]}>
      {children(hover)}
    </Pressable>
  );
}

// ───────── data ─────────
function useFlights(app: ReturnType<typeof useApp>): Flight[] {
  return useMemo(() => {
    const ds = visibleDeals(app).filter((d) => d.status !== 'cancelled');
    const closedAt = (d: Deal) => d.done.complete?.at ?? d.createdAt;
    const landed = ds.filter((d) => d.status === 'completed').sort((a, b) => closedAt(b).localeCompare(closedAt(a))).slice(0, 16);
    return [...ds.filter((d) => d.status !== 'completed'), ...landed].map((d): Flight => {
      const stages = STAGES[d.type]; const n = stages.filter((k) => d.done[k]).length;
      const next = stages.find((k) => !d.done[k]);
      const side = d.type === 'sell' ? 'sales' : 'purchase';
      const base = { id: d.id, ref: d.ref, side, title: dealTitle(app, d), detail: money(dealValue(d), d.currency) } as const;
      if (d.status === 'completed') return { ...base, state: 'landed', label: 'COMPLETED', tone: 'grey' };
      if (d.status === 'active') {
        const late = n / stages.length >= 0.6;
        return { ...base, state: late ? 'depart' : 'taxi', label: `IN PROGRESS · ${n}/${stages.length}`, tone: late ? 'green' : 'cyan', next: next ? STAGE_LABEL[next].title : undefined };
      }
      return { ...base, state: 'gate', label: d.status === 'pending' ? 'AWAITING APPROVAL' : 'DRAFT', tone: d.status === 'pending' ? 'amber' : 'grey', next: d.status === 'pending' ? 'Approval' : undefined };
    });
  }, [app]);
}

// ───────── chrome ─────────
const NAV: { icon: LucideIcon; label: string; href: string; owner?: boolean }[] = [
  { icon: LayoutGrid, label: 'Dashboard', href: '/' },
  { icon: Handshake, label: 'Deals', href: '/deals' },
  { icon: Repeat, label: 'Mercer', href: '/mercer' },
  { icon: FileText, label: 'Documents', href: '/documents' },
  { icon: Boxes, label: 'Stock', href: '/inventory' },
  { icon: Wallet, label: 'Money', href: '/finance' },
  { icon: BarChart3, label: 'Reports', href: '/reports' },
  { icon: Contact, label: 'Clients', href: '/clients' },
  { icon: Users, label: 'Team', href: '/team' },
  { icon: Sparkles, label: 'Assistant', href: '/ai' },
];

function RailButton({ icon: Icon, label, on, onPress }: { icon: LucideIcon; label: string; on: boolean; onPress: () => void }) {
  return (
    <HoverPress label={label} onPress={onPress} style={(h) => ({ width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? 'rgba(127,211,234,0.16)' : h ? 'rgba(255,255,255,0.07)' : 'transparent', borderWidth: 1, borderColor: on ? 'rgba(127,211,234,0.32)' : 'transparent' })}>
      {(h) => (
        <>
          <Icon size={19} color={on ? CYAN : h ? INK : INK2} strokeWidth={1.6} />
          {h ? (
            <View pointerEvents="none" style={{ position: 'absolute', left: 54, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: 'rgba(12,19,28,0.92)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }}>
              <T color={INK} numberOfLines={1} style={{ fontFamily: font.medium, fontSize: 12, lineHeight: 15, ...web({ whiteSpace: 'nowrap' }) }}>{label}</T>
            </View>
          ) : null}
        </>
      )}
    </HoverPress>
  );
}

function Rail({ path }: { path: string }) {
  const app = useApp();
  const items = NAV.filter((n) => !(app.role === 'employee' && (n.href === '/reports' || n.href === '/clients' || n.href === '/team')));
  const on = (href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`));
  return (
    <>
      <Glass radius={20} style={{ position: 'absolute', left: GAP, top: TOP_H + GAP + 28, width: RAIL, paddingVertical: 10, alignItems: 'center', gap: 6, zIndex: 20 }}>
        {items.map((n) => <RailButton key={n.href} icon={n.icon} label={n.label} on={on(n.href)} onPress={() => router.navigate(n.href as Href)} />)}
      </Glass>
      <Glass radius={18} style={{ position: 'absolute', left: GAP + 4, bottom: GAP, width: RAIL - 8, height: RAIL - 8, alignItems: 'center', justifyContent: 'center', zIndex: 20 }}>
        <RailButton icon={Settings} label="Settings" on={path.startsWith('/settings')} onPress={() => router.navigate('/settings' as Href)} />
      </Glass>
    </>
  );
}

function TopIcon({ icon: Icon, label, badge, onPress }: { icon: LucideIcon; label: string; badge?: number; onPress: () => void }) {
  return (
    <HoverPress label={badge ? `${label}, ${badge} unread` : label} onPress={onPress} style={(h) => ({ width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: h ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)' })}>
      {() => (
        <>
          <Icon size={18} color={INK} strokeWidth={1.6} />
          {badge ? <View style={{ position: 'absolute', top: 7, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF5A4E', borderWidth: 1.5, borderColor: '#1A2430' }} /> : null}
        </>
      )}
    </HoverPress>
  );
}

function TopBar() {
  const app = useApp();
  const user = me(app);
  const unread = app.notices.filter((n) => !n.read && n.forRoles.includes(app.role) && (!n.forUserId || n.forUserId === user.id)).length;
  const initials = user.name.split(' ').map((w) => w[0]).join('').slice(0, 2);
  const menu = () => pick(user.name, [
    { key: 'settings', title: 'Settings' },
    ...(app.role === 'owner' ? [{ key: 'scope', title: 'Switch company', value: app.scope === 'ALL' ? 'All' : `TVD ${app.scope}` }] : []),
    { key: 'lock', title: 'Lock' },
  ], (k) => {
    if (k === 'settings') router.navigate('/settings' as Href);
    if (k === 'scope') setTimeout(() => pick('Company', [{ key: 'ALL', title: 'All companies' }, { key: 'UK', title: 'TVD UK' }, { key: 'NL', title: 'TVD NL' }], (s) => act.setScope(s as 'ALL' | 'UK' | 'NL'), app.scope), 250);
    if (k === 'lock') act.signOut();
  });
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: GAP, right: GAP, top: GAP - 4, height: TOP_H - 8, flexDirection: 'row', alignItems: 'center', zIndex: 20 }}>
      <Pressable accessibilityRole="link" accessibilityLabel="Dashboard" onPress={() => router.navigate('/' as Href)} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, ...web({ cursor: 'pointer' }) }}>
        <View style={{ width: RAIL, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }}>
          <T color={INK} style={{ fontFamily: font.bold, fontSize: 14, lineHeight: 17, letterSpacing: 0.5 }}>TVD</T>
        </View>
        <View style={{ width: 1, height: 26, backgroundColor: 'rgba(255,255,255,0.16)' }} />
        <T color={INK} style={{ fontFamily: font.regular, fontSize: 16, lineHeight: 20, letterSpacing: 1.6 }}>TVD OPERATIONS</T>
      </Pressable>
      <View pointerEvents="box-none" style={{ flex: 1, alignItems: 'center' }}>
        <HoverPress label="Search deals, clients, stock" onPress={() => openSearch()} style={(h) => ({ width: 420, height: 44, borderRadius: 13, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, backgroundColor: h ? 'rgba(255,255,255,0.11)' : 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' })}>
          {() => (
            <>
              <Search size={16} color={INK2} strokeWidth={1.7} />
              <T color={INK3} style={{ flex: 1, fontSize: 14, lineHeight: 18 }}>Search deals, clients, stock…</T>
              <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }}><T color={INK3} style={{ fontSize: 11, lineHeight: 14, fontFamily: font.medium }}>⌘K</T></View>
            </>
          )}
        </HoverPress>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <TopIcon icon={MessageCircle} label="Chat" onPress={() => router.navigate('/chat' as Href)} />
        <TopIcon icon={Bell} label="Notifications" badge={unread} onPress={() => router.navigate('/alerts/notifications' as Href)} />
        <HoverPress label={`${user.name}, account menu`} onPress={menu} style={(h) => ({ height: 46, borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 5, paddingRight: 12, backgroundColor: h ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' })}>
          {() => (
            <>
              <View style={{ width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2F5D8A' }}>
                <T color="#FFFFFF" style={{ fontFamily: font.semibold, fontSize: 13, lineHeight: 16 }}>{initials}</T>
              </View>
              <T color={INK} style={{ fontFamily: font.medium, fontSize: 14, lineHeight: 18 }}>{user.name.split(' ')[0]}</T>
              <ChevronDown size={15} color={INK2} />
            </>
          )}
        </HoverPress>
      </View>
    </View>
  );
}

// ───────── dashboard panels ─────────
function Kpi({ label, value, hl, onPress }: { label: string; value: string; hl: Highlight; onPress: () => void }) {
  return (
    <HoverPress label={`${label} ${value}`} onPress={onPress} onHover={(h) => airportBus.highlight?.(h ? hl : null)}
      style={(h) => ({ flex: 1, minHeight: 74, padding: 12, borderRadius: 13, justifyContent: 'space-between', backgroundColor: h ? 'rgba(127,211,234,0.10)' : 'rgba(255,255,255,0.045)', borderWidth: 1, borderColor: h ? 'rgba(127,211,234,0.35)' : 'rgba(255,255,255,0.08)' })}>
      {() => (
        <>
          <T color={INK2} numberOfLines={1} style={{ fontSize: 12, lineHeight: 15 }}>{label}</T>
          <T color={INK} style={{ fontFamily: font.light, fontSize: 28, lineHeight: 32, letterSpacing: -0.6 }}>{value}</T>
        </>
      )}
    </HoverPress>
  );
}

function Ring({ value, size = 132 }: { value: number; size?: number }) {
  const sw = 9, r = (size - sw) / 2, c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Defs>
          <SvgGradient id="ring" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#B9ECF7" /><Stop offset="1" stopColor="#4FB3D9" /></SvgGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.09)" strokeWidth={sw} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="url(#ring)" strokeWidth={sw} fill="none" strokeLinecap="round" strokeDasharray={`${c * value} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      <T color={INK} style={{ fontFamily: font.light, fontSize: 30, lineHeight: 34, letterSpacing: -0.8 }}>{Math.round(value * 100)}%</T>
      <T color={INK3} style={{ fontSize: 11, lineHeight: 14 }}>completed</T>
    </View>
  );
}

function OpsPanel({ ds, height, width }: { ds: Deal[]; height: number; width: number }) {
  const app = useApp();
  const n = (f: (d: Deal) => boolean) => ds.filter(f).length;
  const sales = n((d) => d.type === 'sell'), buys = n((d) => d.type !== 'sell');
  const gate = n((d) => d.status === 'pending' || d.status === 'draft'), moving = n((d) => d.status === 'active'), closed = n((d) => d.status === 'completed');
  const rate = ds.length ? closed / ds.length : 0;
  const scopeMenu = () => pick('Company', [{ key: 'ALL', title: 'All companies' }, { key: 'UK', title: 'TVD UK' }, { key: 'NL', title: 'TVD NL' }], (s) => act.setScope(s as 'ALL' | 'UK' | 'NL'), app.scope);
  const deals = () => router.navigate('/deals' as Href);
  return (
    <Glass style={{ position: 'absolute', right: GAP, top: TOP_H + GAP, width, height, padding: 16, gap: 12 }}>
      <Title right={app.role === 'owner' ? (
        <HoverPress label="Choose company" onPress={scopeMenu} style={(h) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, height: 26, borderRadius: 8, backgroundColor: h ? 'rgba(255,255,255,0.1)' : 'transparent' })}>
          {() => <><T color={INK2} style={{ fontSize: 12, lineHeight: 15 }}>{app.scope === 'ALL' ? 'All' : `TVD ${app.scope}`}</T><MoreHorizontal size={16} color={INK2} /></>}
        </HoverPress>
      ) : undefined}>TVD Operations</Title>
      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}><Kpi label="Sales deals" value={String(sales)} hl="sales" onPress={deals} /><Kpi label="Purchase deals" value={String(buys)} hl="purchase" onPress={deals} /></View>
        <View style={{ flexDirection: 'row', gap: 10 }}><Kpi label="Awaiting approval" value={String(gate)} hl="gate" onPress={deals} /><Kpi label="In progress" value={String(moving)} hl="active" onPress={deals} /></View>
        <View style={{ flexDirection: 'row', gap: 10 }}><Kpi label="Completed" value={String(closed)} hl="landed" onPress={deals} /><Kpi label="Completion rate" value={`${Math.round(rate * 100)}%`} hl="landed" onPress={() => router.navigate('/reports' as Href)} /></View>
      </View>
      {height > 470 ? <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Ring value={rate} size={Math.min(140, height - 380)} /></View> : null}
    </Glass>
  );
}

function MixPanel({ ds, width }: { ds: Deal[]; width: number }) {
  const sales = ds.filter((d) => d.type === 'sell').length, b2b = ds.filter((d) => d.type === 'b2b').length, buys = ds.filter((d) => d.type === 'buy').length;
  const moving = ds.filter((d) => d.status === 'active').length;
  const size = 118, sw = 13, r = (size - sw) / 2, c = 2 * Math.PI * r, tot = Math.max(1, sales + b2b + buys), gap = 7;
  const parts: [number, string][] = [[sales, CYAN], [b2b, B2B], [buys, SAND]];
  let at = 0;
  const stat = (label: string, value: number, dot?: string) => (
    <View style={{ gap: 1, minWidth: 80 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {dot ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: dot }} /> : null}
        <T color={INK2} numberOfLines={1} style={{ fontSize: 12, lineHeight: 15 }}>{label}</T>
      </View>
      <T color={INK} style={{ fontFamily: font.light, fontSize: 24, lineHeight: 28, letterSpacing: -0.5 }}>{value}</T>
    </View>
  );
  return (
    <Glass style={{ width, height: BOTTOM_H, padding: 16, gap: 10 }}>
      <Title>Business mix</Title>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 18 }}>
        <View><Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.07)" strokeWidth={sw} fill="none" />
          {parts.map(([v, col]) => {
            const len = (v / tot) * c - gap, rot = -90 + (at / tot) * 360; at += v;
            return v ? <Circle key={col} cx={size / 2} cy={size / 2} r={r} stroke={col} strokeWidth={sw} fill="none" strokeLinecap="round" strokeDasharray={`${Math.max(0.1, len)} ${c}`} transform={`rotate(${rot} ${size / 2} ${size / 2})`} /> : null;
          })}
        </Svg></View>
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', gap: 16 }}>{stat('Sales', sales, CYAN)}{stat('Back-to-back', b2b, B2B)}</View>
          <View style={{ flexDirection: 'row', gap: 16 }}>{stat('Purchases', buys, SAND)}{stat('In progress', moving)}</View>
        </View>
      </View>
    </Glass>
  );
}

function smooth(pts: [number, number][]) {
  if (pts.length < 2) return '';
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[Math.max(0, i - 1)], [x1, y1] = pts[i], [x2, y2] = pts[i + 1], [x3, y3] = pts[Math.min(pts.length - 1, i + 2)];
    d += ` C${x1 + (x2 - x0) / 6},${y1 + (y2 - y0) / 6} ${x2 - (x3 - x1) / 6},${y2 - (y3 - y1) / 6} ${x2},${y2}`;
  }
  return d;
}

function ActivityPanel({ width }: { width: number }) {
  const app = useApp();
  const months = useMemo(() => monthly(app, { scope: app.scope }, 12), [app]);
  const [hover, setHover] = useState<number | null>(null);
  const w = width - 32, h = BOTTOM_H - 62, padL = 34, padB = 18, padT = 6;
  const max = Math.max(1, ...months.map((m) => Math.max(m.sales, m.purchases)));
  const step = Math.pow(10, Math.floor(Math.log10(max))) * (max / Math.pow(10, Math.floor(Math.log10(max))) > 5 ? 2 : 1);
  const top = Math.ceil(max / step) * step;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((k) => k * top);
  const plotW = w - padL, plotH = h - padB - padT;
  const xAt = (i: number) => padL + (i + 0.5) * (plotW / months.length);
  const yAt = (v: number) => padT + plotH - (v / top) * plotH;
  const bw = Math.min(14, (plotW / months.length) * 0.34);
  const line = smooth(months.map((m, i) => [xAt(i), yAt(m.purchases)]));
  const cur = hover ?? months.length - 1;
  return (
    <Glass style={{ width, height: BOTTOM_H, padding: 16, gap: 8 }}>
      <Title right={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, display: width < 600 ? 'none' : 'flex' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: CYAN }} /><T color={INK2} style={{ fontSize: 12, lineHeight: 15 }}>Sales {compact(months[cur]?.sales ?? 0)}</T></View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 10, height: 2, borderRadius: 1, backgroundColor: '#E8F3F8' }} /><T color={INK2} style={{ fontSize: 12, lineHeight: 15 }}>Purchases {compact(months[cur]?.purchases ?? 0)}</T></View>
          <T color={INK3} style={{ fontSize: 12, lineHeight: 15 }}>{months[cur]?.label}</T>
        </View>
      }>{width < 600 ? `Activity · ${months[cur]?.label ?? ''}` : 'Monthly business activity'}</Title>
      <View><Svg width={w} height={h}>
        <Defs>
          <SvgGradient id="bar" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#C6F1FA" /><Stop offset="0.35" stopColor={CYAN} stopOpacity="0.85" /><Stop offset="1" stopColor={CYAN} stopOpacity="0.12" /></SvgGradient>
          <SvgGradient id="barHi" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#FFFFFF" /><Stop offset="1" stopColor={CYAN} stopOpacity="0.3" /></SvgGradient>
        </Defs>
        {ticks.map((v) => (
          <React.Fragment key={v}>
            <Line x1={padL} x2={w} y1={yAt(v)} y2={yAt(v)} stroke="rgba(255,255,255,0.07)" strokeWidth={1} />
            <SvgText x={padL - 8} y={yAt(v) + 3.5} fontSize={10} fill={INK3} textAnchor="end" fontFamily={font.regular}>{v ? compact(v).replace(/^[£€$]/, '') : '0'}</SvgText>
          </React.Fragment>
        ))}
        {months.map((m, i) => (
          <React.Fragment key={m.key}>
            <Rect x={xAt(i) - bw / 2} y={yAt(m.sales)} width={bw} height={Math.max(2, plotH + padT - yAt(m.sales))} rx={bw / 2} fill={cur === i ? 'url(#barHi)' : 'url(#bar)'} />
            <SvgText x={xAt(i)} y={h - 3} fontSize={10} fill={cur === i ? INK : INK3} textAnchor="middle" fontFamily={font.regular}>{m.label.slice(0, 3)}</SvgText>
            <Rect x={xAt(i) - plotW / months.length / 2} y={0} width={plotW / months.length} height={h} fill="transparent"
              {...(Platform.OS === 'web' ? ({ onMouseEnter: () => setHover(i), onMouseLeave: () => setHover(null) } as object) : {})} />
          </React.Fragment>
        ))}
        <Path d={line} stroke="#E8F3F8" strokeWidth={1.6} fill="none" opacity={0.9} />
        {months.map((m, i) => <Circle key={m.key} cx={xAt(i)} cy={yAt(m.purchases)} r={cur === i ? 3.6 : 2.2} fill={cur === i ? '#FFFFFF' : '#CFE6EF'} />)}
      </Svg></View>
    </Glass>
  );
}

function RecentPanel({ ds, width }: { ds: Deal[]; width: number }) {
  const events = useMemo(() => ds
    .flatMap((d) => (Object.entries(d.done) as [StageKey, { at: string } | undefined][]).filter(([, v]) => v).map(([k, v]) => ({ d, k, at: v!.at })))
    .sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10), [ds]);
  return (
    <Glass style={{ width, height: BOTTOM_H, paddingTop: 16, paddingHorizontal: 8, gap: 6 }}>
      <View style={{ paddingHorizontal: 8 }}>
        <Title right={<HoverPress label="All deals" onPress={() => router.navigate('/deals' as Href)} style={(h) => ({ paddingHorizontal: 6, height: 24, borderRadius: 7, justifyContent: 'center', backgroundColor: h ? 'rgba(255,255,255,0.1)' : 'transparent' })}>{() => <MoreHorizontal size={16} color={INK2} />}</HoverPress>}>Recent activity</Title>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 10 }}>
        {events.map(({ d, k, at }) => {
          const buy = d.type === 'buy';
          const Icon = buy ? PlaneLanding : ArrowUpRight;
          return (
            <HoverPress key={`${d.id}${k}`} label={`${d.ref} ${STAGE_LABEL[k].title}`} onPress={() => router.push(`/deal/${d.id}` as Href)}
              style={(h) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, paddingVertical: 7, borderRadius: 11, backgroundColor: h ? 'rgba(255,255,255,0.06)' : 'transparent' })}>
              {(h) => (
                <>
                  <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: buy ? 'rgba(214,180,124,0.14)' : 'rgba(127,211,234,0.13)', borderWidth: 1, borderColor: buy ? 'rgba(214,180,124,0.3)' : 'rgba(127,211,234,0.28)' }}>
                    <Icon size={15} color={buy ? SAND : CYAN} strokeWidth={1.8} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T color={INK} numberOfLines={1} style={{ fontFamily: font.medium, fontSize: 12, lineHeight: 15, letterSpacing: 0.8 }}>{buy ? 'PURCHASE' : 'SALES'}</T>
                    <T color={INK2} numberOfLines={1} style={{ fontSize: 12, lineHeight: 16 }}>{d.ref.replace('TVD-', '')} · {STAGE_LABEL[k].title}</T>
                  </View>
                  <T color={INK3} style={{ fontSize: 11, lineHeight: 14 }}>{ago(at)}</T>
                  <ChevronRight size={14} color={h ? INK : INK3} />
                </>
              )}
            </HoverPress>
          );
        })}
      </ScrollView>
    </Glass>
  );
}

function ago(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return days <= 0 ? 'Today' : days === 1 ? '1d' : days < 30 ? `${days}d` : `${Math.floor(days / 30)}mo`;
}

function Legend() {
  const row = (colour: string, text: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colour, shadowColor: colour, shadowOpacity: 0.9, shadowRadius: 5 }} />
      <T color={INK2} style={{ fontSize: 11.5, lineHeight: 14 }}>{text}</T>
    </View>
  );
  return (
    <Glass radius={13} style={{ position: 'absolute', left: GAP + RAIL + 16, top: TOP_H + GAP, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 14, height: 34 }}>
      <T color={INK3} style={{ fontSize: 11.5, lineHeight: 14 }}>Each aircraft is a deal</T>
      {row(TONE.amber, 'Awaiting approval')}
      {row(TONE.cyan, 'In progress')}
      {row(TONE.green, 'Final stages')}
      {row(TONE.grey, 'Completed')}
    </Glass>
  );
}

function Dashboard() {
  const app = useApp();
  const { width, height } = useWindowDimensions();
  const ds = useMemo(() => visibleDeals(app).filter((d) => d.status !== 'cancelled'), [app]);
  const left = GAP + RAIL + 16, side = sideW(width);
  const showMix = width >= 1200;
  const mixW = showMix ? Math.round(Math.min(360, Math.max(330, width * 0.235))) : 0;
  const actW = width - left - GAP - mixW - side - (showMix ? 32 : 16);
  const opsH = height - (TOP_H + GAP) - BOTTOM_H - GAP - 16;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: 10 }}>
      <Legend />
      <OpsPanel ds={ds} height={opsH} width={side} />
      <View pointerEvents="box-none" style={{ position: 'absolute', left, right: GAP, bottom: GAP, flexDirection: 'row', gap: 16 }}>
        {showMix ? <MixPanel ds={ds} width={mixW} /> : null}
        <ActivityPanel width={actW} />
        <RecentPanel ds={ds} width={side} />
      </View>
    </View>
  );
}

// ───────── shell ─────────
export function DesktopShell({ children }: { children: React.ReactNode }) {
  const app = useApp();
  const path = usePathname();
  const home = path === '/';
  const flights = useFlights(app);
  const { width, height } = useWindowDimensions();
  const open = useCallback((id: string) => router.push(`/deal/${id}` as Href), []);
  const insets = useMemo(() => ({ left: GAP + RAIL, right: sideW(width) + GAP, top: TOP_H, bottom: Math.min(BOTTOM_H + GAP, height * 0.3) }), [width, height]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: '#0E151D' }}>
      <AirportScene flights={flights} active={home && app.signedIn} insets={insets} onOpen={open} />
      {/* soft scrims keep the floating chrome readable over the scene */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 150, ...web({ backgroundImage: 'linear-gradient(rgba(8,13,19,0.55), rgba(8,13,19,0))' }) }} />
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 260, ...web({ backgroundImage: 'linear-gradient(rgba(8,13,19,0), rgba(8,13,19,0.5))' }) }} />
      {/* Every other page is the phone app's own screen, shown in a rounded window with the app's backdrop */}
      <View pointerEvents={home ? 'none' : 'auto'}
        style={[{ position: 'absolute', top: TOP_H + 10, bottom: GAP, right: GAP, left: GAP + RAIL + 16, borderRadius: 26, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 40, shadowOffset: { width: 0, height: 18 } }, home ? { opacity: 0, transform: [{ scale: 0.985 }] } : { opacity: 1, transform: [{ scale: 1 }] }, web({ transitionProperty: 'opacity, transform', transitionDuration: '320ms' })]}>
        <Backdrop />
        {children}
      </View>
      {home ? <Dashboard /> : null}
      <Rail path={path} />
      <TopBar />
    </View>
  );
}

