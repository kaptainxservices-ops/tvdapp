import { AlertTriangle, ArrowLeftRight, BookOpen, Boxes, ChevronDown, ChevronUp, FolderOpen, Network, Repeat, Bell, Send, Tag, ClipboardList, FilePlus2, Handshake, Plus, Truck, Wallet, BarChart3, Contact, type LucideIcon } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { useAiSpace } from '@/components/bottom-nav';
import { openPaymentChooser } from '@/components/collect';
import { go, ScopePill } from '@/components/common';
import { useIsDesktop } from '@/components/desktop/airport-types';
import { AnimatedNumber, Avatar, Group, IconBadge, ListRow, Press, Row, Section, T } from '@/components/core';
import { STYLE as NOTICE_STYLE } from '@/app/alerts/notifications';
import { ArrowCircle, DotField, GrainCard, RingIcon } from '@/components/premium';
import { openProfile } from '@/components/profile';
import { IconButton, Screen } from '@/components/screen';
import { BankRail } from '@/components/wallet';
import { ago, compact, date, toGBP, TODAY } from '@/lib/format';
import { bankBalance, canSeeBanks, inScope, me, monthly, overdueDays, overdueDocs, partyName, performance, totalCash, traders, visibleDeals } from '@/store/selectors';
import { act, TEAM, useApp } from '@/store/store';
import { font, SWATCHES, useTheme, type Swatch } from '@/theme';
import { LinearGradient } from 'expo-linear-gradient';
import WebHome from '@/web/pages/home';

const SYMBOL = { GBP: '£', EUR: '€', USD: '$' } as const;

/** Shortcut: frosted tile holding a small bank-card colour disc. */
function QuickTile({ icon: Icon, label, onPress, delay, swatch }: { icon: LucideIcon; label: string; onPress: () => void; delay: number; swatch: Swatch }) {
  const t = useTheme();
  const sw = SWATCHES[swatch];
  return (
    <Animated.View entering={FadeInDown.delay(delay).duration(380)} style={{ flex: 1 }}>
      <Press onPress={onPress} accessibilityLabel={label} style={{ height: 96, borderRadius: 22, backgroundColor: t.dark ? t.surface : 'rgba(255,255,255,0.8)', borderWidth: 1, borderColor: t.glassBorder, alignItems: 'center', justifyContent: 'center', gap: 9, shadowColor: t.shadow, shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', shadowColor: sw.colors[0], shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } }}>
          <LinearGradient colors={sw.colors as unknown as [string, string, string]} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
          <View><Icon size={19} color="#FFFFFF" strokeWidth={1.7} /></View>
        </View>
        <T v="caption" numberOfLines={1} style={{ fontFamily: font.medium, fontSize: 11.5 }}>{label}</T>
      </Press>
    </Animated.View>
  );
}

/** Square report card: two sit side by side under the shortcuts. */
function SquareCard({ swatch, title, onPress, delay, children }: { swatch: Swatch; title: string; onPress: () => void; delay: number; children: React.ReactNode }) {
  return (
    <Animated.View entering={FadeInDown.delay(delay).duration(420)} style={{ flex: 1 }}>
      <GrainCard swatch={swatch} radius={28} onPress={onPress} label={title} style={{ aspectRatio: 1, padding: 14, justifyContent: 'space-between' }}>
        <Row between>
          <T v="small" color="rgba(255,255,255,0.86)" style={{ fontFamily: font.medium }}>{title}</T>
          <ArrowCircle size={30} />
        </Row>
        {children}
      </GrainCard>
    </Animated.View>
  );
}

function TeamCard({ delay }: { delay: number }) {
  const s = useApp();
  const scope = s.scope;
  const rows = traders(s).filter((u) => u.active).map((u) => performance(s, u.id, 30, scope)).filter((p) => p.sales > 0 || p.deals.length).sort((a, b) => b.sales - a.sales);
  const total = rows.reduce((a, p) => a + p.sales, 0);
  const top = rows.slice(0, 3);
  const max = Math.max(1, ...top.map((p) => p.sales));
  return (
    <SquareCard swatch="olive" title="Team report" delay={delay} onPress={() => go('/team')}>
      <View>
        <T color="#FFFFFF" numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: font.light, fontSize: 26, lineHeight: 30, letterSpacing: -0.8 }}>{compact(total)}</T>
        <T v="caption" color="rgba(255,255,255,0.75)">Sales · last 30 days</T>
      </View>
      <View style={{ gap: 6 }}>
        {top.map((p) => (
          <Row key={p.user.id} gap={7}>
            <Avatar name={p.user.name} size={20} />
            <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}>
              <View style={{ width: `${Math.max(6, (p.sales / max) * 100)}%`, height: 6, borderRadius: 3, backgroundColor: '#FFFFFF' }} />
            </View>
            <T v="caption" color="#FFFFFF" style={{ fontSize: 11, minWidth: 34, textAlign: 'right' }}>{compact(p.sales)}</T>
          </Row>
        ))}
      </View>
    </SquareCard>
  );
}

function MoneyCard({ delay, sales, purchases, deals }: { delay: number; sales: number; purchases: number; deals: number }) {
  const s = useApp();
  const key = TODAY.toISOString().slice(0, 7);
  const expenses = s.expenses.filter((e) => e.at.startsWith(key) && inScope(s.scope, e.company))
    .reduce((a, e) => a + toGBP(e.amount, s.banks.find((b) => b.id === e.bankId)?.currency ?? 'GBP'), 0);
  const line = (k: string, v: string) => (
    <Row between key={k}><T v="caption" color="rgba(255,255,255,0.78)">{k}</T><T v="caption" color="#FFFFFF" style={{ fontFamily: font.medium }}>{v}</T></Row>
  );
  return (
    <SquareCard swatch="slate" title="This month" delay={delay} onPress={() => go('/reports')}>
      <View>
        <T color="#FFFFFF" numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: font.light, fontSize: 26, lineHeight: 30, letterSpacing: -0.8 }}>{compact(sales)}</T>
        <T v="caption" color="rgba(255,255,255,0.75)">Revenue</T>
      </View>
      <View style={{ gap: 3 }}>
        {line('Sales', `${deals} deals`)}
        {line('Purchases', compact(purchases))}
        {line('Expenses', compact(expenses))}
      </View>
    </SquareCard>
  );
}

function MobileHome() {
  const t = useTheme();
  const s = useApp();
  const user = me(s);
  const scope = s.scope;
  const employee = s.role === 'employee';
  const banksOk = canSeeBanks(s);
  const deals = visibleDeals(s);
  const months = monthly(s, employee ? { scope: 'ALL', employee: user.id } : { scope });
  const cur = months[months.length - 1];
  const ai = useAiSpace();
  const chats = s.dms.filter((m) => !m.read && m.fromId !== user.id && (m.toId === user.id || m.toId === TEAM)).length;
  const notices = s.notices.filter((n) => n.forRoles.includes(s.role) && (!n.forUserId || n.forUserId === user.id)).sort((x, y) => y.at.localeCompare(x.at));
  const unread = s.notices.filter((n) => !n.read && n.forRoles.includes(s.role) && (!n.forUserId || n.forUserId === user.id)).length;
  const overdue = overdueDocs(s);
  const [all, setAll] = useState(false);
  const [more, setMore] = useState(false);

  const weekIn = s.payments.filter((p) => inScope(scope, p.company) && (TODAY.getTime() - Date.parse(p.at)) / 86_400_000 <= 7).reduce((a, p) => a + toGBP(p.amount, p.currency), 0);
  const byCur = (['GBP', 'EUR', 'USD'] as const).map((c) => ({ c, v: s.banks.filter((b) => b.currency === c && inScope(scope, b.company)).reduce((a, b) => a + bankBalance(s, b.id), 0) }));

  const waiting = [
    ...deals.filter((d) => d.status === 'pending').map((d) => ({ key: d.id, icon: Handshake, tone: 'warn' as const, title: `Approve ${d.ref}`, sub: partyName(s, d.clientId ?? d.supplierId), href: `/deal/${d.id}` })),
    ...overdue.slice(0, 3).map((d) => ({ key: d.id, icon: AlertTriangle, tone: 'bad' as const, title: `${partyName(s, d.partyId)} is late`, sub: `${overdueDays(d)} days · ${d.ref}`, href: `/doc/${d.id}` })),
    ...s.transfers.filter((x) => x.status === 'transit').map((x) => ({ key: x.id, icon: Truck, tone: 'info' as const, title: `${x.ref} on the way`, sub: `${x.from} → ${x.to} · ${date(x.sentAt)}`, href: '/transfers' })),
  ];
  const quick = employee
    ? [{ icon: Plus, label: 'New deal', href: '/deal/new' }, { icon: FilePlus2, label: 'New proforma', href: '/pi/new' }, { icon: ClipboardList, label: 'Tasks', href: '/tasks' }, { icon: Contact, label: 'Clients', href: '/clients' }]
    : [{ icon: Plus, label: 'New deal', href: '/deal/new' }, { icon: FilePlus2, label: 'New proforma', href: '/pi/new' }, { icon: Wallet, label: 'Payment', href: 'pay' }, { icon: ArrowLeftRight, label: 'UK ↔ NL', href: '/transfers' }];

  const extra = employee
    ? [{ icon: Tag, label: 'Selling', href: '/documents?lens=sales' }, { icon: FolderOpen, label: 'Documents', href: '/documents' }, { icon: Boxes, label: 'Stock', href: '/inventory' }, { icon: Send, label: 'Messages', href: '/chat' }]
    : [{ icon: BarChart3, label: 'Reports', href: '/reports' }, { icon: Contact, label: 'Clients', href: '/clients' }, { icon: FolderOpen, label: 'Documents', href: '/documents' }, s.role === 'owner' ? { icon: Network, label: 'Map clients', href: '/map-clients' } : { icon: Boxes, label: 'Stock', href: '/inventory' }];
  const header = (
    <View style={{ gap: 18 }}>
      <Row between>
        <View style={{ width: 50, height: 50, borderRadius: 15, backgroundColor: t.ink, alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ color: t.onInk, fontFamily: font.bold, fontSize: 17, letterSpacing: -0.5 }}>TVD</T>
        </View>
        <Row gap={10} style={{ marginRight: ai }}>
          <IconButton icon={Bell} label="Notifications" badge={unread} onPress={() => go('/alerts/notifications')} />
          <IconButton icon={Send} label="Messages" badge={chats} onPress={() => go('/chat')} />
        </Row>
      </Row>
      <Row between>
        <Press onPress={openProfile} accessibilityLabel={`Profile, viewing as ${s.role}. Tap to switch`} style={{ flexShrink: 1 }}>
          <T v="small" muted>{new Date().getHours() < 12 ? 'Good morning,' : new Date().getHours() < 18 ? 'Good afternoon,' : 'Good evening,'}</T>
          <T style={{ fontFamily: font.semibold, fontSize: 27, lineHeight: 33, letterSpacing: -0.8 }} numberOfLines={1}>{user.name}</T>
          <Row gap={4}><T v="caption" color={t.accent} style={{ fontFamily: font.medium }}>{s.role === 'owner' ? 'Owner' : s.role === 'admin' ? 'Admin' : 'Employee'} · switch</T><ChevronDown size={12} color={t.accent} /></Row>
        </Press>
        {!employee ? <ScopePill /> : null}
      </Row>
    </View>
  );

  return (
    <Screen back={false} tabbed header={header} gap={22}>
      {/* Quick actions */}
      <Row gap={10}>{quick.map((q, i) => <QuickTile key={q.label} icon={q.icon} label={q.label} swatch={(['olive', 'slate', 'rose', 'sand'] as const)[i]} delay={60 + i * 50} onPress={() => (q.href === 'pay' ? openPaymentChooser() : go(q.href))} />)}</Row>
      {more ? <Animated.View entering={FadeInDown.duration(300)}><Row gap={10}>{extra.map((q, i) => <QuickTile key={q.label} icon={q.icon} label={q.label} swatch={(['sage', 'dusk', 'olive', 'slate'] as const)[i]} delay={i * 40} onPress={() => go(q.href)} />)}</Row></Animated.View> : null}
      <Press onPress={() => setMore(!more)} accessibilityLabel={more ? 'See fewer shortcuts' : 'See more shortcuts'} style={{ alignSelf: 'center', marginTop: -10, flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 10 }}>
        <T v="small" color={t.accent} style={{ fontFamily: font.medium }}>{more ? 'See less' : 'See more'}</T>{more ? <ChevronUp size={15} color={t.accent} /> : <ChevronDown size={15} color={t.accent} />}
      </Press>

      {/* Two square reports: the team, and the month's money */}
      {!employee ? (
        <Row gap={12}>
          <TeamCard delay={120} />
          <MoneyCard delay={170} sales={cur.sales} purchases={cur.purchases} deals={deals.filter((d) => d.type !== 'buy' && d.status !== 'cancelled' && (d.done.invoice?.at ?? '').startsWith(TODAY.toISOString().slice(0, 7))).length} />
        </Row>
      ) : null}

      {/* Needs you */}
      {waiting.length ? (
        <Section title="Needs you" action={waiting.length > 3 ? (all ? 'Show less' : `See all ${waiting.length}`) : undefined} onAction={() => setAll(!all)}>
          <Group>{waiting.slice(0, all ? 8 : 3).map((w) => <ListRow key={w.key} left={<IconBadge icon={w.icon} tone={w.tone} />} title={w.title} sub={w.sub} chevron onPress={() => go(w.href)} />)}</Group>
        </Section>
      ) : null}

      {/* Accounts: bank cards unchanged */}
      {banksOk ? (
        <Section title="Accounts" action="Money" onAction={() => go('/finance')}>
          <BankRail />
        </Section>
      ) : null}

      {/* Latest notifications */}
      <Section title="Notifications" action="See all" onAction={() => go('/alerts/notifications')}>
        <Group empty="You're all caught up">
          {notices.slice(0, 4).map((n) => {
            const [icon, tone] = NOTICE_STYLE[n.kind] ?? [Bell, 'neutral'];
            return (
              <ListRow key={n.id} left={<IconBadge icon={icon} tone={tone} />} title={n.title} sub={`${n.body} · ${ago(n.at)}`}
                right={n.read ? null : <View accessibilityLabel="Unread" style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.accent }} />}
                onPress={() => { act.readNotice(n.id); go(n.route); }} />
            );
          })}
        </Group>
      </Section>
    </Screen>
  );
}

/** On a laptop the website's own dashboard (src/web/pages/home.tsx) takes over. */
export default function Home() {
  const desktop = useIsDesktop();
  return desktop ? <WebHome /> : <MobileHome />;
}


