import * as Haptics from 'expo-haptics';
import { ChevronRight, Search, X, type LucideIcon } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type PressableProps, type StyleProp, type TextProps, type TextStyle, type ViewStyle, type TextInputProps } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';

import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { initials } from '@/lib/format';
import { font, radius, SWATCHES, toneColors, useTheme, type Swatch, type Tone } from '@/theme';

const GRAIN = require('../../assets/grain.png');
/** True inside a grain colour card: text turns white and tones turn pastel so everything stays readable. */
export const OnCard = createContext(false);
const ON_CARD_TONE: Record<Tone, string> = { neutral: '#FFFFFF', good: '#C9F2D6', warn: '#FFE2B8', bad: '#FFCFC8', info: '#D6E8FA', accent: '#FFFFFF' };
export const useToneFg = () => {
  const t = useTheme();
  const on = useContext(OnCard);
  return (tone: Tone) => (on ? ON_CARD_TONE[tone] : toneColors(t, tone).fg);
};
/** The same tone always maps to the same bank-card colour. */
export const TONE_SWATCH: Record<Tone, Swatch> = { neutral: 'slate', good: 'sage', warn: 'sand', bad: 'rose', info: 'slate', accent: 'olive' };

/** Film grain, clipped to its parent's corners. */
export function GrainLayer({ opacity = 0.5, radius: r = 0 }: { opacity?: number; radius?: number }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: r, overflow: 'hidden' }]}>
      <Image source={GRAIN} resizeMode="repeat" style={{ width: '100%', height: '100%', opacity }} />
    </View>
  );
}

export const haptic = (kind: 'tap' | 'select' | 'success' | 'warn' = 'tap') => {
  if (Platform.OS === 'web') return;
  const run = kind === 'select' ? Haptics.selectionAsync()
    : kind === 'success' ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    : kind === 'warn' ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
    : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  run.catch(() => {});
};

type Variant = 'display' | 'title' | 'section' | 'heading' | 'body' | 'strong' | 'small' | 'caption' | 'overline' | 'figure';
const variants: Record<Variant, TextStyle> = {
  display: { fontFamily: font.medium, fontSize: 48, lineHeight: 54, letterSpacing: -2.2, fontVariant: ['tabular-nums'] },
  title: { fontFamily: font.regular, fontSize: 31, lineHeight: 36, letterSpacing: -1.1 },
  section: { fontFamily: font.regular, fontSize: 20, lineHeight: 26, letterSpacing: -0.6 },
  figure: { fontFamily: font.light, fontSize: 30, lineHeight: 35, letterSpacing: -1.1, fontVariant: ['tabular-nums'] },
  heading: { fontFamily: font.regular, fontSize: 17, lineHeight: 22, letterSpacing: -0.4 },
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, letterSpacing: -0.2 },
  strong: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, letterSpacing: -0.25 },
  small: { fontFamily: font.regular, fontSize: 13, lineHeight: 18, letterSpacing: -0.1 },
  caption: { fontFamily: font.regular, fontSize: 12, lineHeight: 16 },
  overline: { fontFamily: font.lightItalic, fontSize: 13, lineHeight: 17, letterSpacing: -0.1 },
};

export function T({ v = 'body', color, muted, faint, center, style, ...rest }: TextProps & { v?: Variant; color?: string; muted?: boolean; faint?: boolean; center?: boolean }) {
  const t = useTheme();
  const on = useContext(OnCard);
  const base = on ? (faint ? 'rgba(255,255,255,0.64)' : muted ? 'rgba(255,255,255,0.8)' : '#FFFFFF') : faint ? t.text3 : muted ? t.text2 : t.text;
  return <Text maxFontSizeMultiplier={1.25} {...rest} style={[variants[v], { color: color ?? base }, center && { textAlign: 'center' }, style]} />;
}

const APressable = Animated.createAnimatedComponent(Pressable);
/** Every tappable surface shares the same spring + haptic response. */
export function Press({ children, style, onPress, scale = 0.975, disabled, ...rest }: Omit<PressableProps, 'style' | 'children'> & { children: React.ReactNode; style?: StyleProp<ViewStyle>; scale?: number }) {
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <APressable
      accessibilityRole="button"
      {...rest}
      disabled={disabled}
      onPressIn={() => { s.value = withSpring(scale, { damping: 20, stiffness: 400 }); }}
      onPressOut={() => { s.value = withSpring(1, { damping: 18, stiffness: 300 }); }}
      onPress={(e) => { haptic(); onPress?.(e); }}
      style={[style, anim, disabled && { opacity: 0.45 }]}>
      {children}
    </APressable>
  );
}

export function Card({ children, style, onPress, delay, pad = 16, label, swatch }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; delay?: number; pad?: number; label?: string; swatch?: Swatch }) {
  const t = useTheme();
  const r = radius.lg;
  const sw = swatch ? SWATCHES[swatch] : undefined;
  const base: StyleProp<ViewStyle> = sw
    ? [{ borderRadius: r + 6, padding: pad + 2, overflow: 'hidden' }, { shadowColor: sw.colors[0], shadowOpacity: 0.3, shadowRadius: 24, shadowOffset: { width: 0, height: 14 }, elevation: 4 }, style]
    : [{ backgroundColor: t.surface, borderRadius: r, padding: pad, borderWidth: 1, borderColor: t.glassBorder }, { shadowColor: t.shadow, shadowOpacity: t.dark ? 0.35 : 0.07, shadowRadius: 30, shadowOffset: { width: 0, height: 14 }, elevation: 2 }, style];
  const inner = sw ? (
    <OnCard.Provider value>
      <LinearGradient colors={sw.colors as unknown as [string, string, string]} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Svg pointerEvents="none" width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
        <Defs><RadialGradient id={`cg-${swatch}`} cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor={sw.glow} /><Stop offset="1" stopColor={sw.glow} stopOpacity={0} /></RadialGradient></Defs>
        <Circle cx="92" cy="96" r="62" fill={`url(#cg-${swatch})`} />
      </Svg>
      <GrainLayer opacity={0.55} />
      {children}
    </OnCard.Provider>
  ) : (
    <>
      <GrainLayer opacity={t.dark ? 0.08 : 0.14} radius={r} />
      {children}
    </>
  );
  const body = onPress ? <Press onPress={onPress} style={base} accessibilityLabel={label}>{inner}</Press> : <View style={base}>{inner}</View>;
  return delay === undefined ? body : <Animated.View entering={FadeInDown.delay(delay).duration(420)}>{body}</Animated.View>;
}

export const Row = ({ children, style, gap = 8, between, wrap, top }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; gap?: number; between?: boolean; wrap?: boolean; top?: boolean }) => (
  <View style={[{ flexDirection: 'row', alignItems: top ? 'flex-start' : 'center', gap }, between && { justifyContent: 'space-between' }, wrap && { flexWrap: 'wrap' }, style]}>{children}</View>
);

export function Button({ title, onPress, kind = 'primary', icon: Icon, disabled, small, style, flex }: { title: string; onPress?: () => void; kind?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent'; icon?: LucideIcon; disabled?: boolean; small?: boolean; style?: StyleProp<ViewStyle>; flex?: boolean }) {
  const t = useTheme();
  const bg = kind === 'primary' ? t.ink : kind === 'accent' ? t.lime : kind === 'secondary' ? (t.dark ? t.surfaceAlt : 'rgba(255,255,255,0.7)') : kind === 'danger' ? t.badSoft : 'transparent';
  const fg = kind === 'primary' ? t.onInk : kind === 'accent' ? t.onLime : kind === 'danger' ? t.bad : t.text;
  const border = kind === 'secondary' ? t.outline : 'transparent';
  return (
    <Press onPress={onPress} disabled={disabled} accessibilityLabel={title}
      style={[{ minHeight: small ? 40 : 54, borderRadius: radius.pill, backgroundColor: bg, borderWidth: 1, borderColor: border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: small ? 14 : 20 }, kind === 'primary' && { overflow: 'hidden', borderColor: 'transparent' }, flex && { flex: 1 }, style]}>
      {kind === 'primary' && !t.dark ? (
        <>
          <LinearGradient colors={['#3B4756', '#1B232C', '#10151B']} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <GrainLayer opacity={0.4} />
        </>
      ) : null}
      {Icon ? <View><Icon size={small ? 15 : 18} color={fg} strokeWidth={1.7} /></View> : null}
      <T v={small ? 'small' : 'body'} color={fg} numberOfLines={1} style={{ fontFamily: font.medium }}>{title}</T>
    </Press>
  );
}

export function Pill({ label, tone = 'neutral', icon: Icon }: { label: string; tone?: Tone; icon?: LucideIcon }) {
  const t = useTheme();
  const c = toneColors(t, tone);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: c.bg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, alignSelf: 'flex-start' }}>
      {Icon ? <Icon size={11} color={c.fg} strokeWidth={2} /> : null}
      <T v="caption" color={c.fg} numberOfLines={1}>{label}</T>
    </View>
  );
}

export const statusTone = (s: string): Tone => {
  const x = s.toLowerCase();
  if (/(complete|paid|approved|healthy|compliant|received|mapped|verified|arrived|filed)/.test(x) && !/(unpaid|part)/.test(x)) return 'good';
  if (/(risk|reject|cancel|overdue|conflict|action needed|unpaid|missing)/.test(x)) return 'bad';
  if (/(pending|watch|warning|part|changes|awaiting|progress|transit|held|draft)/.test(x)) return 'warn';
  if (/(active|sent|shipped|packing|inbound|deposit)/.test(x)) return 'info';
  return 'neutral';
};
const nice = (s: string) => ({ pending: 'Pending approval', part: 'Part paid', changes: 'Changes requested', transit: 'In transit' } as Record<string, string>)[s] ?? s.charAt(0).toUpperCase() + s.slice(1);
export const Status = ({ s }: { s: string }) => <Pill label={nice(s)} tone={statusTone(s)} />;

export function Avatar({ name, size = 38, ring }: { name: string; size?: number; ring?: boolean }) {
  const t = useTheme();
  const palette = ['#5C6E0E', '#B9837C', '#5C6E80', '#9C8758', '#5F8370', '#8A6E4B', '#3E4710'];
  const bg = palette[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % palette.length];
  return (
    <View accessibilityLabel={name} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', borderWidth: ring ? 1.5 : 0, borderColor: t.lime }}>
      <Text style={{ fontFamily: font.regular, fontSize: size * 0.4, color: '#FFFFFF', marginTop: -1, letterSpacing: -0.3 }}>{initials(name)}</Text>
    </View>
  );
}

export function IconBadge({ icon: Icon, tone = 'neutral', size = 38 }: { icon: LucideIcon; tone?: Tone; size?: number }) {
  const sw = SWATCHES[TONE_SWATCH[tone]];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      <LinearGradient colors={sw.colors as unknown as [string, string, string]} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <GrainLayer opacity={0.45} />
      <View style={{ position: 'absolute', top: 2, left: 2, right: 2, bottom: 2, borderRadius: size / 2, borderWidth: 1, borderColor: 'rgba(255,255,255,0.32)' }} />
      <View><Icon size={size * 0.44} color="#FFFFFF" strokeWidth={1.6} /></View>
    </View>
  );
}

export function Section({ title, action, onAction, children, style }: { title: string; action?: string; onAction?: () => void; children?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <View style={[{ gap: 10 }, style]}>
      <Row between style={{ paddingHorizontal: 2 }}>
        <T v="section" accessibilityRole="header">{title}</T>
        {action ? <Pressable onPress={onAction} hitSlop={12} accessibilityRole="button" style={{ borderWidth: 1, borderColor: t.outline, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 }}><T v="small" color={t.text} style={{ fontFamily: font.regular }}>{action}</T></Pressable> : null}
      </Row>
      {children}
    </View>
  );
}

export const Divider = ({ inset = 0 }: { inset?: number }) => { const t = useTheme(); return <View style={{ height: 1, backgroundColor: t.line, marginLeft: inset }} />; };

export function ListRow({ title, sub, value, valueSub, left, right, onPress, chevron, tone }: { title: string; sub?: string; value?: string; valueSub?: string; left?: React.ReactNode; right?: React.ReactNode; onPress?: () => void; chevron?: boolean; tone?: Tone }) {
  const t = useTheme();
  const inner = (
    <Row gap={12} style={{ paddingVertical: 12, paddingHorizontal: 14 }}>
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T v="strong" numberOfLines={1}>{title}</T>
        {sub ? <T v="small" muted numberOfLines={2}>{sub}</T> : null}
      </View>
      {value || valueSub ? (
        <View style={{ alignItems: 'flex-end', maxWidth: '42%' }}>
          {value ? <T v="strong" numberOfLines={1} color={tone ? toneColors(t, tone).fg : undefined} style={{ fontVariant: ['tabular-nums'] }}>{value}</T> : null}
          {valueSub ? <T v="caption" faint numberOfLines={1}>{valueSub}</T> : null}
        </View>
      ) : null}
      {right}
      {chevron ? <ChevronRight size={16} color={t.text3} /> : null}
    </Row>
  );
  return onPress ? <Press onPress={onPress} scale={0.99} accessibilityLabel={title}>{inner}</Press> : inner;
}

/** A card whose children are separated by hairlines — the default list container. */
export function Group({ children, delay, empty }: { children: React.ReactNode; delay?: number; empty?: string }) {
  const items = React.Children.toArray(children).filter(Boolean);
  if (!items.length) return <Empty title={empty ?? 'Nothing here yet'} />;
  return (
    <Card pad={0} delay={delay} style={{ overflow: 'hidden' }}>
      {items.map((c, i) => <View key={i}>{i > 0 ? <Divider inset={14} /> : null}{c}</View>)}
    </Card>
  );
}

export function Empty({ title, sub, icon: Icon = Search, action, onAction }: { title: string; sub?: string; icon?: LucideIcon; action?: string; onAction?: () => void }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 36, paddingHorizontal: 24, gap: 8 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, borderWidth: 1, borderColor: t.line, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: t.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}><Icon size={20} color={t.text3} /></View>
      </View>
      <T v="heading" center>{title}</T>
      {sub ? <T v="small" muted center>{sub}</T> : null}
      {action ? <Button small kind="secondary" title={action} onPress={onAction} /> : null}
    </View>
  );
}

export function Skeleton({ h = 16, w = '100%', r = 8 }: { h?: number; w?: number | `${number}%`; r?: number }) {
  const t = useTheme();
  const o = useSharedValue(0.45);
  useEffect(() => { o.value = withRepeat(withTiming(1, { duration: 700 }), -1, true); }, [o]);
  const a = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ height: h, width: w, borderRadius: r, backgroundColor: t.surfaceAlt }, a]} />;
}

/** Counts up to `value` on mount and whenever it changes. */
export function AnimatedNumber({ value, format, ...text }: { value: number; format: (n: number) => string } & Omit<React.ComponentProps<typeof T>, 'children'>) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = from.current;
    const t0 = Date.now();
    let frame: number;
    const tick = () => {
      const p = Math.min(1, (Date.now() - t0) / 800);
      const next = start + (value - start) * (1 - Math.pow(1 - p, 3));
      from.current = next;
      setShown(next);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <T {...text}>{format(shown)}</T>;
}

export function Progress({ value, tone = 'accent', height = 6 }: { value: number; tone?: Tone; height?: number }) {
  const t = useTheme();
  const w = useSharedValue(0);
  useEffect(() => { w.value = withTiming(Math.max(0, Math.min(1, value)), { duration: 800 }); }, [value, w]);
  const a = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View style={{ height, borderRadius: height, backgroundColor: t.surfaceAlt, overflow: 'hidden' }}>
      <Animated.View style={[{ height, borderRadius: height, backgroundColor: toneColors(t, tone).fg }, a]} />
    </View>
  );
}

export function Chips<K extends string>({ options, value, onChange, bleed = true }: { options: readonly (K | { key: K; label: string; count?: number })[]; value: K; onChange: (k: K) => void; bleed?: boolean }) {
  const t = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={bleed ? { marginHorizontal: -16, flexGrow: 0 } : { flexGrow: 0 }} contentContainerStyle={{ gap: 7, paddingHorizontal: bleed ? 16 : 0 }}>
      {options.map((o) => {
        const key = typeof o === 'string' ? o : o.key;
        const label = typeof o === 'string' ? o : o.label;
        const count = typeof o === 'string' ? undefined : o.count;
        const on = key === value;
        return (
          <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { haptic('select'); onChange(key); }}
            style={{ paddingHorizontal: 18, height: 42, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: on ? t.ink : 'transparent', borderWidth: 1, borderColor: on ? t.ink : t.outline }}>
            <T v="small" color={on ? t.onInk : t.text} style={{ fontFamily: on ? font.regular : font.italic, fontSize: 13.5 }}>{label}</T>
            {count !== undefined ? <View style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.lime : t.surfaceAlt }}><T v="caption" color={on ? t.onLime : t.text2} style={{ fontSize: 11 }}>{count}</T></View> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function Segmented<K extends string>({ options, value, onChange }: { options: readonly { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  const t = useTheme();
  // The selected option simply fills; nothing slides between options.
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderWidth: 1, borderColor: t.outline, borderRadius: radius.pill, padding: 3, minHeight: 44 }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on} onPress={() => { if (!on) { haptic('select'); onChange(o.key); } }}
            style={{ flex: 1, height: 36, borderRadius: radius.pill, backgroundColor: on ? t.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
            <T v="small" numberOfLines={1} style={{ fontFamily: on ? font.regular : font.italic, fontSize: 13.5 }} color={on ? t.onInk : t.text}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Field({ label, error, prefix, style, multiline, ...rest }: TextInputProps & { label?: string; error?: string; prefix?: string }) {
  const t = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      {label ? <T v="caption" muted>{label}</T> : null}
      <Row gap={6} style={{ minHeight: multiline ? 92 : 52, alignItems: multiline ? 'flex-start' : 'center', backgroundColor: t.surface, borderWidth: 1, borderColor: error ? t.bad : focus ? t.ink : t.outline, borderRadius: multiline ? radius.md : radius.pill, paddingHorizontal: 18 }}>
        {prefix ? <T muted style={{ marginTop: multiline ? 13 : 0 }}>{prefix}</T> : null}
        <TextInput
          accessibilityLabel={label ?? rest.placeholder}
          placeholderTextColor={t.text3}
          selectionColor={t.accent}
          multiline={multiline}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          {...rest}
          style={[{ flex: 1, color: t.text, fontFamily: font.regular, fontSize: 16, paddingVertical: multiline ? 12 : 10, minHeight: multiline ? 90 : undefined, textAlignVertical: multiline ? 'top' : 'center' }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any), style]}
        />
      </Row>
      {error ? <T v="caption" color={t.bad}>{error}</T> : null}
    </View>
  );
}

export function SearchBar({ value, onChange, placeholder, autoFocus, onSubmit }: { value: string; onChange: (s: string) => void; placeholder: string; autoFocus?: boolean; onSubmit?: () => void }) {
  const t = useTheme();
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  // Sheets slide in first; focusing after the slide keeps the keyboard from fighting the animation.
  useEffect(() => { if (!autoFocus) return; const x = setTimeout(() => input.current?.focus(), 380); return () => clearTimeout(x); }, [autoFocus]);
  return (
    <Row gap={10} style={{ height: 50, borderWidth: 1, borderColor: t.outline, borderRadius: radius.pill, paddingLeft: 6, paddingRight: 14, backgroundColor: t.dark ? 'transparent' : 'rgba(255,255,255,0.45)' }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: t.outline, alignItems: 'center', justifyContent: 'center' }}><Search size={15} color={t.text} strokeWidth={1.6} /></View>
      <TextInput ref={input} value={value} onChangeText={onChange} placeholder={placeholder} accessibilityLabel={placeholder} placeholderTextColor={t.text3} autoCorrect={false} returnKeyType="search" onSubmitEditing={onSubmit}
        style={[{ flex: 1, color: t.text, fontFamily: font.regular, fontSize: 15, height: 46 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
      {value ? <Pressable hitSlop={10} onPress={() => onChange('')} accessibilityLabel="Clear search"><X size={16} color={t.text3} /></Pressable> : null}
    </Row>
  );
}

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const t = useTheme();
  const x = useSharedValue(value ? 20 : 0);
  useEffect(() => { x.value = withSpring(value ? 20 : 0, { damping: 20, stiffness: 260 }); }, [value, x]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} aria-checked={value} hitSlop={8} onPress={() => { haptic('select'); onChange(!value); }}
      style={{ width: 50, height: 30, borderRadius: 15, padding: 3, backgroundColor: value ? t.ink : t.line }}>
      <Animated.View style={[{ width: 24, height: 24, borderRadius: 12, backgroundColor: value ? t.lime : '#FFF' }, a]} />
    </Pressable>
  );
}

export function KV({ k, v, strong, tone }: { k: string; v: string; strong?: boolean; tone?: Tone }) {
  const fg = useToneFg();
  return (
    <Row between gap={16} style={{ paddingVertical: 6 }}>
      <T v="small" muted>{k}</T>
      <T v={strong ? 'strong' : 'small'} color={tone ? fg(tone) : undefined} style={{ flexShrink: 1, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{v}</T>
    </Row>
  );
}

/** Labelled figure used in compact stat strips. */
export function Stat({ label, value, tone, sub }: { label: string; value: string; tone?: Tone; sub?: string }) {
  const fg = useToneFg();
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <T v="caption" faint numberOfLines={1}>{label}</T>
      <T v="figure" numberOfLines={1} adjustsFontSizeToFit color={tone ? fg(tone) : undefined} style={{ fontSize: 26, lineHeight: 32 }}>{value}</T>
      {sub ? <T v="caption" faint numberOfLines={1}>{sub}</T> : null}
    </View>
  );
}
