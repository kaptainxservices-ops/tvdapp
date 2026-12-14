/** The phone's bottom bar. It sits over every page, not only the tab screens, so it never disappears. */
import { BlurView } from 'expo-blur';
import { router, usePathname, type Href } from 'expo-router';
import { ArrowLeftRight, BarChart3, Boxes, ClipboardList, Contact, FileText, Handshake, Home, Landmark, MessagesSquare, MoreHorizontal, Repeat, Settings, ShieldCheck, Users, Wallet, type LucideIcon } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Orb } from './orb';
import { me, visibleDeals } from '@/store/selectors';
import { useApp } from '@/store/store';
import { font, useTheme } from '@/theme';
import { Group, haptic, IconBadge, ListRow, T } from './core';
import { useIsDesktop } from './desktop/airport-types';
import { openSheet } from './overlay';

/** The on-screen keyboard covers the bar, so pages drop the space they keep for it while typing. */
function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return open;
}

/** Height of the bar, for pages to keep their last row and footer clear of it. 0 when there is no bar. */
export function useNavSpace() {
  const insets = useSafeAreaInsets();
  const desktop = useIsDesktop();
  const signedIn = useApp().signedIn;
  const typing = useKeyboardOpen();
  if (desktop || !signedIn || typing) return 0;
  return 63 + Math.max(insets.bottom, 10);
}

function Item({ icon: Icon, label, on, onPress, badge }: { icon: LucideIcon; label: string; on: boolean; onPress: () => void; badge?: number }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="tab" accessibilityLabel={badge ? `${label}, ${badge} waiting` : label} accessibilityState={{ selected: on }} aria-selected={on} onPress={onPress} hitSlop={4}
      style={{ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 4 }}>
      <View style={{ width: 44, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.accentSoft : 'transparent' }}>
        <Icon size={21} color={on ? t.ink : t.text3} strokeWidth={on ? 2 : 1.6} />
        {badge ? (
          <View style={{ position: 'absolute', top: -4, right: 0, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, backgroundColor: '#E0554B', alignItems: 'center', justifyContent: 'center' }}>
            <T v="caption" color="#FFFFFF" style={{ fontSize: 10, lineHeight: 12, fontFamily: font.semibold }}>{badge}</T>
          </View>
        ) : null}
      </View>
      <T v="caption" numberOfLines={1} color={on ? t.ink : t.text3} style={{ fontSize: 11, lineHeight: 13, fontFamily: on ? font.semibold : font.regular, letterSpacing: 0 }}>{label}</T>
    </Pressable>
  );
}

/** Go to a tab from anywhere: close the pages stacked on top, then switch tab. */
export function toTab(href: string) {
  if (router.canDismiss()) router.dismissAll();
  router.navigate(href as Href);
}

export function BottomNav() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const app = useApp();
  const path = usePathname();
  const desktop = useIsDesktop();
  const typing = useKeyboardOpen();
  if (desktop || !app.signedIn || typing) return null;

  const role = app.role;
  const pending = role === 'employee' ? 0 : visibleDeals(app).filter((d) => d.status === 'pending').length;
  const push = (href: string) => router.push(href as Href);
  const section = path === '/' ? 'home'
    : path === '/deals' || path.startsWith('/deal/') ? 'deals'
    : path === '/inventory' ? 'stock'
    : path === '/mercer' ? 'mercer'
    : path === '/finance' ? 'more' : '';

  const more = () => openSheet('More', (close) => {
    const row = (icon: LucideIcon, title: string, sub: string, run: () => void) => <ListRow key={title} left={<IconBadge icon={icon} />} title={title} sub={sub} chevron onPress={() => { close(); setTimeout(run, 80); }} />;
    const isO = role === 'owner', isE = role === 'employee';
    return (
      <View style={{ gap: 14 }}>
        {/* Daily work first, then money, then the people and rules behind it. Settings holds settings only. */}
        <Group>
          {row(FileText, 'Documents', 'Selling, buying and every file', () => push('/documents'))}
          {row(Contact, 'Clients', isE ? 'Your clients, ledgers and payments' : 'Ledgers, payments and credit', () => push('/clients'))}
          {row(ClipboardList, 'Tasks', 'Instructions and follow-ups', () => push('/tasks'))}
          {!isO ? row(Repeat, 'Mercer matches', 'Matched buyers and supplier offers', () => push('/mercer')) : null}
        </Group>
        {isE ? null : (
          <Group>
            {row(Wallet, 'Money', 'Banks, payments to collect and to make, expenses', () => toTab('/finance'))}
            {row(ArrowLeftRight, 'UK ↔ NL transfers', 'Stock and balances between companies', () => push('/transfers'))}
            {row(BarChart3, 'Reports', 'Sales, purchases, profit, exports', () => push('/reports'))}
          </Group>
        )}
        <Group>
          {isE ? row(Users, 'My performance', 'Sales and commission', () => push(`/team/${me(app).id}`)) : row(Users, 'Team', 'Performance and commission', () => push('/team'))}
          {row(MessagesSquare, 'Team chat', 'Direct messages', () => push('/chat'))}
          {row(ShieldCheck, 'Compliance', 'Checklists and audit', () => push('/compliance'))}
          {row(Settings, 'Settings', 'Company, people, rules and lists', () => push('/settings'))}
        </Group>
      </View>
    );
  });

  const tap = (href: string) => () => { haptic('select'); toTab(href); };
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: 520, borderTopLeftRadius: 26, borderTopRightRadius: 26, overflow: 'hidden', borderWidth: 1, borderBottomWidth: 0, borderColor: t.glassBorder, shadowColor: t.shadow, shadowOpacity: t.dark ? 0.5 : 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: -6 }, elevation: 14 }}>
        <BlurView intensity={t.dark ? 55 : 70} tint={t.dark ? 'dark' : 'light'} style={{ flexDirection: 'row', paddingHorizontal: 8, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 10), backgroundColor: t.dark ? 'rgba(14,14,14,0.88)' : 'rgba(255,255,255,0.88)' }}>
          <Item icon={Home} label="Home" on={section === 'home'} onPress={tap('/')} />
          <Item icon={Handshake} label="Deals" on={section === 'deals'} badge={pending || undefined} onPress={tap('/deals')} />
          <Item icon={Boxes} label="Stock" on={section === 'stock'} onPress={tap('/inventory')} />
          {role === 'owner' ? <Item icon={Repeat} label="Mercer" on={section === 'mercer'} onPress={() => { haptic('select'); if (router.canDismiss()) router.dismissAll(); router.navigate('/mercer' as Href); }} /> : null}
          <Item icon={MoreHorizontal} label="More" on={section === 'more'} onPress={() => { haptic('select'); more(); }} />
        </BlurView>
      </View>
    </View>
  );
}

/** Room a page header leaves on the right for the floating AI button. */
export function useAiSpace() {
  const desktop = useIsDesktop();
  const app = useApp();
  const path = usePathname();
  return !desktop && app.signedIn && app.role === 'owner' && path !== '/ai' ? 56 : 0;
}

/** The assistant, pinned top right on every page. Tap to open it. */
export function AiButton() {
  const insets = useSafeAreaInsets();
  const space = useAiSpace();
  if (!space) return null;
  return (
    // Pinned to the same centred column the pages use (max 520 wide), so it sits beside the header icons on any width.
    <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 10, left: 0, right: 0, alignItems: 'center', zIndex: 50 }}>
      <View pointerEvents="box-none" style={{ width: '100%', maxWidth: 520, paddingHorizontal: 16, alignItems: 'flex-end' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Ask the assistant" hitSlop={6} onPress={() => { haptic('select'); router.push('/ai' as Href); }}
          style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', shadowColor: '#9B5BFF', shadowOpacity: 0.5, shadowRadius: 12, shadowOffset: { width: 0, height: 2 } }}>
          <Orb size={42} />
        </Pressable>
      </View>
    </View>
  );
}
