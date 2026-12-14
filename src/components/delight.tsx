/** Short, skippable moments of delight: a paper plane, coins, confetti and a rubber stamp. Never blocks the next tap. */
import { Check, Send } from 'lucide-react-native';
import React, { useEffect, useMemo, useSyncExternalStore } from 'react';
import { Platform, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useTheme } from '@/theme';
import { T } from './core';
import * as Haptics from 'expo-haptics';

export type Celebration = { id: number; kind: 'plane' | 'coins' | 'confetti' | 'stamp'; label?: string };

let current: Celebration | undefined;
let n = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const buzz = (style: 'light' | 'success') => {
  if (Platform.OS === 'web') return;
  (style === 'success' ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success) : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)).catch(() => {});
};

/** Fire and forget. `plane` for anything sent, `coins` for money, `confetti` for finished deals, `stamp` for approvals. */
export function celebrate(kind: Celebration['kind'], label?: string) {
  current = { id: ++n, kind, label };
  buzz('success');
  emit();
}
const clear = (id: number) => { if (current?.id === id) { current = undefined; emit(); } };

function Plane({ id }: { id: number }) {
  const t = useTheme();
  const { width, height } = useWindowDimensions();
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(1, { duration: 1900, easing: Easing.linear }, (done) => { if (done) scheduleOnRN(clear, id); });
    const x = setTimeout(() => buzz('light'), 880);
    return () => clearTimeout(x);
  }, [id, p]);
  const paper = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.1, 0.34, 0.46], [0, 1, 1, 0]),
    transform: [
      { scale: interpolate(p.value, [0, 0.14], [0.6, 1], 'clamp') },
      { scaleX: interpolate(p.value, [0.22, 0.44], [1, 0.22], 'clamp') },
      { scaleY: interpolate(p.value, [0.22, 0.44], [1, 0.5], 'clamp') },
      { rotate: `${interpolate(p.value, [0.22, 0.44], [0, -16], 'clamp')}deg` },
    ],
  }));
  const plane = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0.4, 0.5], [0, 1], 'clamp'),
    transform: [
      { translateX: interpolate(p.value, [0.5, 1], [0, width * 0.8], 'clamp') },
      { translateY: interpolate(p.value, [0.5, 0.62, 1], [0, 18, -height * 0.75], 'clamp') },
      { scale: interpolate(p.value, [0.4, 0.5, 1], [0.6, 1.1, 0.5], 'clamp') },
      { rotate: '-8deg' },
    ],
  }));
  const veil = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0, 0.12, 0.8, 1], [0, 1, 1, 0]) }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: t.dark ? 'rgba(0,0,0,0.35)' : 'rgba(80,70,160,0.14)' }, veil]}>
      <Animated.View style={[{ position: 'absolute', width: 150, height: 196, borderRadius: 18, backgroundColor: '#FFFFFF', padding: 18, gap: 10, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 24, shadowOffset: { width: 0, height: 14 } }, paper]}>
        <View style={{ width: 52, height: 8, borderRadius: 4, backgroundColor: t.accent }} />
        {[1, 0.8, 0.9, 0.6, 0.85].map((w, i) => <View key={i} style={{ width: `${w * 100}%`, height: 6, borderRadius: 3, backgroundColor: '#E4E5F0' }} />)}
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', width: 84, height: 84, borderRadius: 42, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center', shadowColor: t.accent, shadowOpacity: 0.55, shadowRadius: 20, shadowOffset: { width: 0, height: 10 } }, plane]}>
        <Send size={38} color="#FFFFFF" strokeWidth={2} />
      </Animated.View>
    </Animated.View>
  );
}

const COLORS = ['#BCD8F0', '#B9D03C', '#E5BBAE', '#F2B25C', '#121211', '#A9C9B3'];
function Piece({ i, kind, p, width, height }: { i: number; kind: 'coins' | 'confetti'; p: SharedValue<number>; width: number; height: number }) {
  const seed = useMemo(() => {
    const r = (k: number) => { const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
    return { x: r(1), drift: r(2) - 0.5, delay: r(3) * 0.25, spin: (r(4) - 0.5) * 720, size: 8 + r(5) * 8, color: COLORS[Math.floor(r(6) * COLORS.length)] };
  }, [i]);
  const style = useAnimatedStyle(() => {
    const q = Math.max(0, Math.min(1, (p.value - seed.delay) / (1 - seed.delay)));
    const coins = kind === 'coins';
    const startY = coins ? -40 : height * 0.35;
    const endY = coins ? height * 0.62 : height * 1.05;
    const peak = coins ? startY : height * 0.12;
    return {
      opacity: interpolate(q, [0, 0.05, 0.85, 1], [0, 1, 1, 0]),
      transform: [
        { translateX: seed.x * width + seed.drift * 90 * q - 0 },
        { translateY: coins ? interpolate(q, [0, 1], [startY, endY]) : interpolate(q, [0, 0.35, 1], [startY, peak, endY]) },
        { rotate: `${seed.spin * q}deg` },
        ...(coins ? [{ rotateY: `${q * 1080}deg` }] : []),
      ],
    };
  });
  return kind === 'coins'
    ? <Animated.View style={[{ position: 'absolute', width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFC857', borderWidth: 2, borderColor: '#E8A21A', alignItems: 'center', justifyContent: 'center' }, style]}><T v="caption" color="#B7791F" style={{ fontSize: 11, lineHeight: 13 }}>£</T></Animated.View>
    : <Animated.View style={[{ position: 'absolute', width: seed.size, height: seed.size * 0.5, borderRadius: 2, backgroundColor: seed.color }, style]} />;
}

function Burst({ id, kind }: { id: number; kind: 'coins' | 'confetti' }) {
  const { width, height } = useWindowDimensions();
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(1, { duration: kind === 'coins' ? 1700 : 2100, easing: Easing.linear }, (done) => { if (done) scheduleOnRN(clear, id); });
  }, [id, kind, p]);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, overflow: 'hidden' }}>
      {Array.from({ length: kind === 'coins' ? 18 : 40 }, (_, i) => <Piece key={i} i={i} kind={kind} p={p} width={width} height={height} />)}
    </View>
  );
}

function Stamp({ id, label }: { id: number; label: string }) {
  const t = useTheme();
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(1, { duration: 1500, easing: Easing.linear }, (done) => { if (done) scheduleOnRN(clear, id); });
    const x = setTimeout(() => buzz('light'), 260);
    return () => clearTimeout(x);
  }, [id, p]);
  const a = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.12, 0.75, 1], [0, 1, 1, 0]),
    transform: [{ rotate: '-10deg' }, { scale: interpolate(p.value, [0, 0.2, 0.3, 0.4], [2.6, 0.92, 1.04, 1], 'clamp') }],
  }));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 24, paddingVertical: 14, borderRadius: 18, borderWidth: 4, borderColor: t.good, backgroundColor: t.dark ? 'rgba(10,30,22,0.8)' : 'rgba(255,255,255,0.88)' }, a]}>
        <Check size={34} color={t.good} strokeWidth={3.4} />
        <T v="display" color={t.good} style={{ fontSize: 34, lineHeight: 38, letterSpacing: 2 }}>{label.toUpperCase()}</T>
      </Animated.View>
    </View>
  );
}

export function CelebrationHost() {
  const c = useSyncExternalStore(subscribe, () => current, () => current);
  if (!c) return null;
  if (c.kind === 'plane') return <Plane key={c.id} id={c.id} />;
  if (c.kind === 'stamp') return <Stamp key={c.id} id={c.id} label={c.label ?? 'Approved'} />;
  return <Burst key={c.id} id={c.id} kind={c.kind} />;
}
