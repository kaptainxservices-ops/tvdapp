/** Instagram-style story rings and the per-person deal summary opened from Messages. */
import { LinearGradient } from 'expo-linear-gradient';
import { MessageCircle } from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';

import { STAGES } from '@/data/seed';
import type { AppState, Deal } from '@/data/types';
import { compact, daysAgo, toGBP } from '@/lib/format';
import { canSeeProfit, dealProfit, dealTitle, dealValue } from '@/store/selectors';
import { useApp } from '@/store/store';
import { font, useTheme } from '@/theme';
import { go } from './common';
import { Avatar, Button, Card, Group, ListRow, Row, Stat, Status, T } from './core';
import { openSheet } from './overlay';

export const IG = ['#FEDA75', '#FA7E1E', '#D62976', '#962FBF', '#4F5BD5'] as const;

type User = AppState['users'][number];

/** Which company someone works for, from their job title (owner and admin cover both). */
export function personCompany(u: User) {
  if (/·\s*NL/.test(u.title)) return 'NL';
  if (/·\s*UK/.test(u.title)) return 'UK';
  return 'UK · NL';
}

/** Avatar inside a ring: colourful when there is something new, quiet otherwise. */
export function StoryRing({ name, size = 58, fresh }: { name: string; size?: number; fresh?: boolean }) {
  const t = useTheme();
  const inner = (
    <View style={{ width: size + 4, height: size + 4, borderRadius: (size + 4) / 2, backgroundColor: t.dark ? '#050505' : '#F4F7FA', alignItems: 'center', justifyContent: 'center' }}>
      <Avatar name={name} size={size} />
    </View>
  );
  return fresh ? (
    <LinearGradient colors={[...IG]} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={{ width: size + 9, height: size + 9, borderRadius: (size + 9) / 2, alignItems: 'center', justifyContent: 'center' }}>{inner}</LinearGradient>
  ) : (
    <View style={{ width: size + 9, height: size + 9, borderRadius: (size + 9) / 2, borderWidth: 1.5, borderColor: t.outline, alignItems: 'center', justifyContent: 'center' }}>{inner}</View>
  );
}

/** Round gradient badge for the two broadcast channels. */
export function ChannelIcon({ icon: Icon, size = 52, colors = IG }: { icon: React.ComponentType<{ size: number; color: string; strokeWidth?: number }>; size?: number; colors?: readonly string[] }) {
  return (
    <LinearGradient colors={[...colors] as [string, string, ...string[]]} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
      <View><Icon size={size * 0.44} color="#FFFFFF" strokeWidth={2} /></View>
    </LinearGradient>
  );
}

export function personDeals(s: AppState, id: string) {
  const ds = s.deals.filter((d) => d.employeeId === id && d.status !== 'cancelled');
  const open = ds.filter((d) => d.status === 'active' || d.status === 'pending');
  const month = ds.filter((d) => d.status === 'completed' && daysAgo(d.done.complete?.at ?? d.createdAt) <= 30);
  const gbp = (list: Deal[], f: (d: Deal) => number) => list.reduce((a, d) => a + toGBP(f(d), d.currency), 0);
  return {
    ds, open, month,
    openValue: gbp(open, dealValue),
    monthValue: gbp(month, dealValue),
    monthProfit: gbp(month, dealProfit),
    pending: ds.filter((d) => d.status === 'pending').length,
    recent: [...ds].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4),
  };
}

function Summary({ id, close }: { id: string; close: () => void }) {
  const s = useApp();
  const t = useTheme();
  const u = s.users.find((x) => x.id === id);
  if (!u) return null;
  const p = personDeals(s, id);
  const open = (href: string) => { close(); setTimeout(() => go(href), 80); };
  return (
    <View style={{ gap: 16 }}>
      <Row gap={14}>
        <StoryRing name={u.name} size={62} fresh />
        <View style={{ flex: 1, gap: 2 }}>
          <T style={{ fontFamily: font.semibold, fontSize: 20, lineHeight: 25 }}>{u.name}</T>
          <T v="small" muted>{u.title}</T>
          <Row gap={6} style={{ marginTop: 4 }}>
            <View style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: t.surfaceAlt }}><T v="caption" style={{ fontFamily: font.medium }}>TVD {personCompany(u)}</T></View>
            {p.pending ? <View style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: t.surfaceAlt }}><T v="caption" color={t.warn} style={{ fontFamily: font.medium }}>{p.pending} awaiting approval</T></View> : null}
          </Row>
        </View>
      </Row>
      <Card swatch="slate" style={{ gap: 12 }}>
        <Row gap={12}>
          <Stat label="Open deals" value={String(p.open.length)} />
          <Stat label="Open value" value={compact(p.openValue)} />
          <Stat label="Awaiting" tone={p.pending ? 'warn' : undefined} value={String(p.pending)} />
        </Row>
        <T v="caption" color="rgba(255,255,255,0.7)">Last 30 days</T>
        <Row gap={12}>
          <Stat label="Closed" value={String(p.month.length)} />
          <Stat label="Sales" value={compact(p.monthValue)} />
          {canSeeProfit(s) ? <Stat label="Profit" tone="good" value={compact(p.monthProfit)} /> : <View style={{ flex: 1 }} />}
        </Row>
      </Card>
      <Group empty="No deals yet">
        {p.recent.map((d) => {
          const stages = STAGES[d.type]; const n = stages.filter((k) => d.done[k]).length;
          return <ListRow key={d.id} title={dealTitle(s, d)} sub={`${d.ref} · ${n}/${stages.length} steps · ${compact(toGBP(dealValue(d), d.currency))}`} right={<Status s={d.status} />} onPress={() => open(`/deal/${d.id}`)} />;
        })}
      </Group>
      <Button icon={MessageCircle} title={`Message ${u.name.split(' ')[0]}`} onPress={() => open(`/chat/${u.id}`)} />
    </View>
  );
}

export function openPerson(id: string, _name?: string) {
  openSheet('Deals summary', (close) => <Summary id={id} close={close} />);
}
