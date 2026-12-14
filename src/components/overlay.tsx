/** Global bottom sheets, confirmations, toasts and push-notification banners. */
import { router, type Href } from 'expo-router';
import { Bell, Check, CircleAlert } from 'lucide-react-native';
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeInDown, FadeInUp, FadeOutUp, SlideInDown, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { useIsDesktop } from '@/components/desktop/airport-types';
import { act, onPush } from '@/store/store';
import type { Notice } from '@/data/types';
import { radius, useTheme } from '@/theme';
import { Button, Empty, haptic, ListRow, Press, Row, SearchBar, T } from './core';
import { CelebrationHost } from './delight';

interface SheetSpec { id: number; title: string; sub?: string; render: (close: () => void) => React.ReactNode }
let sheets: SheetSpec[] = [];
let toastMsg: { id: number; text: string; bad?: boolean; action?: { label: string; onPress: () => void } } | undefined;
let n = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

/** Sheets stack: opening a picker from inside a form keeps the form mounted underneath, so nothing typed is lost. */
export function openSheet(title: string, render: (close: () => void) => React.ReactNode, sub?: string) {
  sheets = [...sheets, { id: ++n, title, sub, render }];
  emit();
}
export function closeSheet(id?: number) {
  sheets = id === undefined ? sheets.slice(0, -1) : sheets.filter((x) => x.id !== id);
  emit();
}

export function toast(text: string, bad = false, action?: { label: string; onPress: () => void }) {
  haptic(bad ? 'warn' : 'success');
  const id = ++n;
  toastMsg = { id, text, bad, action };
  emit();
  setTimeout(() => { if (toastMsg?.id === id) { toastMsg = undefined; emit(); } }, action ? 6500 : 2600);
}

/** Runs a destructive change and offers a few seconds to take it back. Use for deletes only. */
export function undoable(label: string, run: () => void) {
  const snap = act.snapshot();
  run();
  toast(label, false, { label: 'Undo', onPress: () => { act.restoreSnapshot(snap); toastMsg = undefined; toast('Restored'); } });
}

export function confirm(o: { title: string; message: string; confirm?: string; danger?: boolean; onConfirm: () => void; details?: [string, string][] }) {
  openSheet(o.title, (close) => (
    <View style={{ gap: 14 }}>
      <T muted>{o.message}</T>
      {o.details?.map(([k, v]) => (
        <Row key={k} between gap={12}><T v="small" muted>{k}</T><T v="strong" style={{ flexShrink: 1, textAlign: 'right' }}>{v}</T></Row>
      ))}
      <Row gap={10} style={{ marginTop: 6 }}>
        <Button flex kind="secondary" title="Cancel" onPress={close} />
        <Button flex kind={o.danger ? 'danger' : 'primary'} title={o.confirm ?? 'Confirm'} onPress={() => { close(); o.onConfirm(); }} />
      </Row>
    </View>
  ));
}

function PickList({ items, selected, onPick, search }: { items: { key: string; title: string; sub?: string; value?: string }[]; selected?: string; onPick: (k: string) => void; search: boolean }) {
  const t = useTheme();
  const [q, setQ] = useState('');
  const shown = items.filter((i) => `${i.title} ${i.sub ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <View style={{ gap: 6 }}>
      {search ? <SearchBar value={q} onChange={setQ} placeholder="Search" /> : null}
      {shown.length === 0 ? <Empty title="No matches" /> : shown.map((i) => (
        <ListRow key={i.key} title={i.title} sub={i.sub} value={i.value} onPress={() => onPick(i.key)} right={i.key === selected ? <Check size={18} color={t.accent} /> : null} />
      ))}
    </View>
  );
}
export function pick(title: string, items: { key: string; title: string; sub?: string; value?: string }[], onPick: (k: string) => void, selected?: string) {
  openSheet(title, (close) => <PickList items={items} selected={selected} search={items.length > 7} onPick={(k) => { close(); onPick(k); }} />);
}

function Sheet({ spec, first }: { spec: SheetSpec; first: boolean }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const wide = useIsDesktop();
  const y = useSharedValue(0);
  const close = () => closeSheet(spec.id);
  const drag = Gesture.Pan()
    .onUpdate((e) => { y.value = Math.max(0, e.translationY); })
    .onEnd((e) => { if (e.translationY > 110 || e.velocityY > 900) scheduleOnRN(closeSheet, spec.id); else y.value = withSpring(0, { damping: 22 }); });
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: wide ? 'center' : 'flex-end', alignItems: 'center' }}>
          <Animated.View entering={FadeIn.duration(180)} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: first ? t.scrim : 'rgba(0,0,0,0.18)' }}>
            <Pressable style={{ flex: 1 }} onPress={close} accessibilityRole="button" accessibilityLabel="Dismiss" />
          </Animated.View>
          <Animated.View entering={wide ? FadeInDown.duration(200) : SlideInDown.springify().damping(24).stiffness(220)} style={{ width: '100%', maxWidth: wide ? 540 : 480, maxHeight: height * 0.88 }}>
            <Animated.View style={[{ backgroundColor: t.sheet, borderTopLeftRadius: wide ? 16 : radius.xl, borderTopRightRadius: wide ? 16 : radius.xl, borderBottomLeftRadius: wide ? 16 : 0, borderBottomRightRadius: wide ? 16 : 0, borderWidth: 1, borderBottomWidth: wide ? 1 : 0, borderColor: t.glassBorder, maxHeight: height * 0.88, paddingBottom: Math.max(insets.bottom, 16) }, a]}>
              <GestureDetector gesture={drag}>
                <View style={{ paddingTop: 10, paddingHorizontal: 20, paddingBottom: 12 }}>
                  <View style={{ width: 38, height: 5, borderRadius: 3, backgroundColor: t.line, alignSelf: 'center', marginBottom: 14 }} />
                  <T v="title" style={{ fontSize: 26, lineHeight: 30 }} accessibilityRole="header">{spec.title}</T>
                  {spec.sub ? <T v="small" muted>{spec.sub}</T> : null}
                </View>
              </GestureDetector>
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 8 }} style={{ flexGrow: 0 }}>
                {spec.render(close)}
              </ScrollView>
            </Animated.View>
          </Animated.View>
        </KeyboardAvoidingView>
    </View>
  );
}

export function OverlayHost() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const stack = useSyncExternalStore(subscribe, () => sheets, () => sheets);
  const msg = useSyncExternalStore(subscribe, () => toastMsg, () => toastMsg);
  const [push, setPush] = useState<Notice>();

  useEffect(() => onPush((notice) => { haptic('success'); setPush(notice); }), []);
  useEffect(() => {
    if (!push) return;
    const timer = setTimeout(() => setPush(undefined), 4200);
    return () => clearTimeout(timer);
  }, [push]);

  return (
    <>
      {stack.length ? (
        <Modal transparent visible animationType="none" onRequestClose={() => closeSheet()} statusBarTranslucent>
          <GestureHandlerRootView style={{ flex: 1 }}>
            {stack.map((spec, i) => <Sheet key={spec.id} spec={spec} first={i === 0} />)}
          </GestureHandlerRootView>
        </Modal>
      ) : null}
      <CelebrationHost />
      {push ? (
        <Animated.View key={push.id} entering={FadeInUp.springify().damping(20)} exiting={FadeOutUp} style={{ position: 'absolute', top: Math.max(insets.top, 8) + 4, left: 10, right: 10, alignItems: 'center' }}>
          <Press onPress={() => { act.readNotice(push.id); setPush(undefined); router.push(push.route as Href); }} accessibilityLabel={`Notification: ${push.title}`}
            style={{ width: '100%', maxWidth: 460, backgroundColor: t.dark ? '#262838' : '#14151F', borderRadius: 22, padding: 14, flexDirection: 'row', gap: 12, shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 10 }}>
            <View style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: '#BCD8F0', alignItems: 'center', justifyContent: 'center' }}><Bell size={18} color="#14151F" /></View>
            <View style={{ flex: 1 }}>
              <T v="caption" color="#8F98AD">TVD · now</T>
              <T v="strong" color="#FFFFFF" numberOfLines={1}>{push.title}</T>
              <T v="small" color="#B9C0CF" numberOfLines={2}>{push.body}</T>
            </View>
          </Press>
        </Animated.View>
      ) : null}
      {msg ? (
        <Animated.View key={msg.id} pointerEvents={msg.action ? 'box-none' : 'none'} entering={FadeInDown.duration(220)} style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 104, alignItems: 'center' }}>
          <Row style={{ backgroundColor: t.dark ? '#FFFFFF' : '#14151F', paddingHorizontal: 16, paddingVertical: 11, borderRadius: radius.pill, maxWidth: 420 }}>
            {msg.bad ? <CircleAlert size={16} color="#E5766A" /> : <Check size={16} color={t.dark ? '#1F7A5C' : '#6FD3AE'} />}
            <T v="small" color={t.dark ? '#14151F' : '#FFFFFF'} style={{ flexShrink: 1 }}>{msg.text}</T>
            {msg.action ? <Pressable hitSlop={10} onPress={msg.action.onPress} accessibilityRole="button" accessibilityLabel={msg.action.label} style={{ marginLeft: 6 }}><T v="small" color={t.dark ? '#5B4DE0' : '#BCD8F0'} style={{ fontFamily: 'Inter_700Bold' }}>{msg.action.label}</T></Pressable> : null}
          </Row>
        </Animated.View>
      ) : null}
    </>
  );
}
