/** Shared pieces for list pages like Documents and Reports: gradient icon tiles, pill chips and a chip rail that keeps the chosen chip in view. */
import { LinearGradient } from 'expo-linear-gradient';
import { SlidersHorizontal, type LucideIcon } from 'lucide-react-native';
import React, { useEffect, useRef } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { font, SWATCHES, useTheme, type Swatch } from '@/theme';
import { haptic, T } from './core';

/** Every pill and chip on these pages shares one height, so rows line up. */
export const CONTROL = 40;

/** Rounded square filled with one of the card gradients, with a white icon on top. */
export function Tile({ icon: Icon, swatch, size = 40 }: { icon: LucideIcon; swatch: Swatch; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: Math.round(size * 0.3), overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      <LinearGradient colors={SWATCHES[swatch].colors as unknown as [string, string, string]} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      {/* wrapped so it paints above the absolutely placed gradient on web */}
      <View><Icon size={Math.round(size * 0.46)} color="#FFFFFF" strokeWidth={1.8} /></View>
    </View>
  );
}

/** Pill-shaped control used in toolbars and chip rails. */
export function Chip({ on, onPress, label, children, onLayout }: { on?: boolean; onPress: () => void; label: string; children: React.ReactNode; onLayout?: (x: number) => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!on }} onPress={() => { haptic('select'); onPress(); }}
      onLayout={onLayout ? (e) => onLayout(e.nativeEvent.layout.x) : undefined}
      style={{ height: CONTROL, minWidth: CONTROL, borderRadius: CONTROL / 2, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
        backgroundColor: on ? t.ink : t.dark ? t.surface : 'rgba(255,255,255,0.8)', borderWidth: 1, borderColor: on ? t.ink : t.glassBorder }}>
      {children}
    </Pressable>
  );
}

/** Chip text that flips colour with the chip's state. */
export function ChipText({ on, children, count }: { on?: boolean; children: React.ReactNode; count?: number }) {
  const t = useTheme();
  return (
    <>
      <T v="small" color={on ? t.onInk : t.text} style={{ fontFamily: font.medium }}>{children}</T>
      {count !== undefined ? <T v="caption" color={on ? t.onInk : t.text3} style={{ fontVariant: ['tabular-nums'], opacity: on ? 0.7 : 1 }}>{count}</T> : null}
    </>
  );
}

/** The Filters chip: filled once any filter is on. */
export function FilterChip({ count, onPress }: { count: number; onPress: () => void }) {
  const t = useTheme();
  return (
    <Chip on={!!count} label={count ? `Filters, ${count} on` : 'Filters'} onPress={onPress}>
      <SlidersHorizontal size={15} color={count ? t.onInk : t.text} />
      <ChipText on={!!count}>{count ? `Filters · ${count}` : 'Filters'}</ChipText>
    </Chip>
  );
}

/** Scroll a horizontal chip rail so the active chip stays in view, on first show and on every change. */
export function useRail(active: string, first: string, hidden: boolean) {
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const xs = useRef<Record<string, number>>({});
  const reveal = (x: number, animated: boolean) => ref.current?.scrollTo({ x: active === first ? 0 : Math.max(0, x - 16), animated });
  useEffect(() => {
    if (hidden) { xs.current = {}; return; }
    const x = xs.current[active];
    if (x !== undefined) reveal(x, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, hidden]);
  const measured = (k: string, x: number) => { xs.current[k] = x; if (k === active) reveal(x, false); };
  return { ref, measured };
}
