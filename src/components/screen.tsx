import { router } from 'expo-router';
import { ChevronLeft, Search } from 'lucide-react-native';
import React, { createContext, useCallback, useContext, useState } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAiSpace, useNavSpace } from './bottom-nav';

import { useTheme } from '@/theme';
import { Backdrop } from './backdrop';
import { Card, haptic, Press, Row, Skeleton, T } from './core';
import { useIsDesktop } from './desktop/airport-types';
import { openSearch } from './search';

export const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

export function IconButton({ icon: Icon, onPress, label, badge, onInk, primary }: { icon: React.ComponentType<any>; onPress: () => void; label: string; badge?: number; onInk?: boolean; primary?: boolean }) {
  const t = useTheme();
  return (
    <Press onPress={onPress} accessibilityLabel={badge ? `${label}, ${badge} unread` : label} hitSlop={6}
      style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: primary ? t.ink : onInk ? 'rgba(255,255,255,0.14)' : t.dark ? 'transparent' : 'rgba(255,255,255,0.45)', borderWidth: primary ? 0 : 1, borderColor: onInk ? 'rgba(255,255,255,0.28)' : t.outline }}>
      <Icon size={primary ? 21 : 19} color={primary ? (t.dark ? '#0E151D' : '#FFFFFF') : onInk ? '#FFFFFF' : t.text} strokeWidth={primary ? 2 : 1.5} />
      {badge ? (
        <View style={{ position: 'absolute', top: -2, right: -2, minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 5, backgroundColor: t.lime, alignItems: 'center', justifyContent: 'center' }}>
          <T v="caption" color={t.onLime} style={{ fontSize: 10.5, lineHeight: 13 }}>{badge}</T>
        </View>
      ) : null}
    </Press>
  );
}

interface Props {
  title?: string;
  eyebrow?: string;
  children: React.ReactNode;
  right?: React.ReactNode;
  back?: boolean;
  footer?: React.ReactNode;
  /** Replaces the standard header (used by the dashboard). */
  header?: React.ReactNode;
  tabbed?: boolean;
  gap?: number;
}

/** Set by the website when it shows a phone screen inside one of its own panes (Settings): no back button, fills the pane. */
export const ScreenEmbed = createContext(false);

export function Screen({ title, eyebrow, children, right, back: backProp = true, footer, header, tabbed, gap = 18 }: Props) {
  const embedded = useContext(ScreenEmbed);
  const back = embedded ? false : backProp;
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const nav = useNavSpace();
  const ai = useAiSpace();
  const desktop = useIsDesktop();
  const [refreshing, setRefreshing] = useState(false);
  const [ready, setReady] = useState(true);
  // The large title scrolls away; once it has, a compact copy appears in the top bar so you always know where you are.
  const [compact, setCompact] = useState(false);
  const refresh = useCallback(() => {
    setRefreshing(true);
    setReady(false);
    setTimeout(() => { setRefreshing(false); setReady(true); haptic('success'); }, 800);
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: desktop ? 'transparent' : t.bg, alignItems: 'center' }}>
      {desktop ? null : <Backdrop />}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, width: '100%', maxWidth: embedded ? 760 : desktop ? 920 : 520 }}>
        {back ? (
          <Row between gap={10} style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 6 }}>
            <IconButton icon={ChevronLeft} onPress={goBack} label="Back" />
            <View style={{ flex: 1, alignItems: 'center' }}>
              {compact && title ? <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)}><T v="strong" numberOfLines={1}>{title}</T></Animated.View> : null}
            </View>
            <Row style={{ marginRight: ai }}>{right}{!right ? <View style={{ width: 46 }} /> : null}</Row>
          </Row>
        ) : null}
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={32}
          onScroll={(e) => { const c = e.nativeEvent.contentOffset.y > 56; if (c !== compact) setCompact(c); }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.text} />}
          contentContainerStyle={{ paddingHorizontal: embedded ? 28 : 16, paddingTop: embedded ? 24 : back ? 4 : insets.top + 10, paddingBottom: nav ? nav + 56 : insets.bottom + 40, gap }}>
          {header ?? (title ? (
            <Row between top>
              <View style={{ flex: 1, gap: 1 }}>
                <T v="title" accessibilityRole="header">{title}</T>
                {eyebrow ? <T v="overline" color={t.text3} style={{ fontSize: 17, lineHeight: 22, letterSpacing: -0.4 }}>{eyebrow}</T> : null}
              </View>
              {!back && (right || (tabbed && !desktop)) ? <Row gap={8} style={{ marginRight: ai }}>{tabbed && !desktop ? <IconButton icon={Search} label="Search everything" onPress={openSearch} /> : null}{right}</Row> : null}
            </Row>
          ) : null)}
          {ready ? children : (
            <View style={{ gap: 14 }}>
              <Card style={{ gap: 12 }}><Skeleton h={12} w="40%" /><Skeleton h={34} w="65%" /><Skeleton h={90} /></Card>
              <Card style={{ gap: 12 }}><Skeleton h={18} /><Skeleton h={18} w="80%" /><Skeleton h={18} w="90%" /></Card>
            </View>
          )}
        </ScrollView>
        {footer ? (
          <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: nav ? nav + 10 : Math.max(insets.bottom, 12), borderTopLeftRadius: 30, borderTopRightRadius: 30, backgroundColor: t.surface, shadowColor: t.shadow, shadowOpacity: 0.06, shadowRadius: 20, shadowOffset: { width: 0, height: -6 }, gap: 8 }}>{footer}</View>
        ) : null}
      </KeyboardAvoidingView>
    </View>
  );
}

export function Restricted({ what }: { what: string }) {
  return (
    <Screen title="Restricted" eyebrow="Privacy">
      <Card style={{ gap: 8 }}>
        <T v="heading">{what} is not available to your role</T>
        <T muted>Access is set by the owner. Switch the preview role from Profile to see this area.</T>
      </Card>
    </Screen>
  );
}
