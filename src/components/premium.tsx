/**
 * The signature pieces of the look: grain-textured colour cards, ring icons, dot meters, the score bar,
 * the lime-bubble history chart and the stat tiles. Everything else in the app is plain white squircles.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowUpRight, type LucideIcon } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeInDown, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, Path, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';

import { font, SWATCHES, useTheme, type Swatch } from '@/theme';
import { haptic, OnCard, Press, Row, T } from './core';

const GRAIN = require('../../assets/grain.png');
const ACircle = Animated.createAnimatedComponent(Circle);

/** Film grain over any surface. */
export function Grain({ opacity = 0.55 }: { opacity?: number }) {
  return <Image source={GRAIN} resizeMode="repeat" style={[StyleSheet.absoluteFill, { opacity, width: '100%', height: '100%' }]} pointerEvents="none" />;
}

/** A colour card: diagonal gradient, a soft glow in one corner, and grain. */
export function GrainCard({ swatch = 'olive', children, style, onPress, label, radius = 36, glowAt = 'br' }: { swatch?: Swatch; children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string; radius?: number; glowAt?: 'br' | 'tr' }) {
  const sw = SWATCHES[swatch];
  const body = (
    <>
      <LinearGradient colors={sw.colors as unknown as [string, string, string]} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={`g-${swatch}`} cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor={sw.glow} /><Stop offset="1" stopColor={sw.glow} stopOpacity={0} /></RadialGradient>
        </Defs>
        <Circle cx={glowAt === 'br' ? 92 : 88} cy={glowAt === 'br' ? 96 : 6} r="62" fill={`url(#g-${swatch})`} />
      </Svg>
      <Grain />
      <OnCard.Provider value>{children}</OnCard.Provider>
    </>
  );
  const base: StyleProp<ViewStyle> = [{ borderRadius: radius, overflow: 'hidden', shadowColor: sw.colors[0], shadowOpacity: 0.28, shadowRadius: 24, shadowOffset: { width: 0, height: 14 } }, style];
  return onPress ? <Press onPress={onPress} accessibilityLabel={label} scale={0.98} style={base}>{body}</Press> : <View style={base}>{body}</View>;
}

/** Black (or glass) circle with the ↗ arrow: "open this". */
export function ArrowCircle({ size = 44, onPress, label = 'Open', glass, light }: { size?: number; onPress?: () => void; label?: string; glass?: boolean; light?: boolean }) {
  const t = useTheme();
  const bg = glass ? 'rgba(255,255,255,0.22)' : light ? 'rgba(255,255,255,0.6)' : '#121211';
  const fg = light ? t.text : '#FFFFFF';
  const inner = <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, borderWidth: light ? 1 : 0, borderColor: t.outline, alignItems: 'center', justifyContent: 'center' }}><ArrowUpRight size={size * 0.42} color={fg} strokeWidth={1.5} /></View>;
  return onPress ? <Pressable onPress={() => { haptic(); onPress(); }} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}>{inner}</Pressable> : inner;
}

/** Thin outlined circle holding an icon, with an optional orange "!" badge. */
export function OutlineIcon({ icon: Icon, size = 44, warn, onCard, filled }: { icon: LucideIcon; size?: number; warn?: boolean; onCard?: boolean; filled?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: filled ? 0 : 1, borderColor: onCard ? 'rgba(255,255,255,0.55)' : t.outline, backgroundColor: filled ? t.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
      <Icon size={size * 0.42} color={filled ? t.onInk : onCard ? '#FFFFFF' : t.text} strokeWidth={1.5} />
      {warn ? (
        <View style={{ position: 'absolute', top: -3, right: -4, width: 17, height: 17, borderRadius: 9, backgroundColor: '#F2A23A', borderWidth: 2, borderColor: t.surface, alignItems: 'center', justifyContent: 'center' }}>
          <T v="caption" color="#FFFFFF" style={{ fontSize: 9.5, lineHeight: 11, fontFamily: font.bold }}>!</T>
        </View>
      ) : null}
    </View>
  );
}

/** Icon inside a progress ring (the ring is the share of the whole). */
export function RingIcon({ icon: Icon, progress, size = 56, color = '#FFFFFF' }: { icon: LucideIcon; progress: number; size?: number; color?: string }) {
  const r = size / 2 - 2;
  const c = 2 * Math.PI * r;
  const p = useSharedValue(0);
  useEffect(() => { p.value = withTiming(Math.max(0.04, Math.min(1, progress)), { duration: 1100 }); }, [progress, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - p.value) }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeOpacity={0.22} strokeWidth={1.6} fill="none" />
        <ACircle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" strokeDasharray={`${c} ${c}`} animatedProps={props} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      <Icon size={size * 0.36} color={color} strokeWidth={1.5} />
    </View>
  );
}

/** 2 × 6 dot meter: filled dots show how much of the whole is done. */
export function DotGrid({ value, total = 12, cols = 6, dot = 7, gap = 7 }: { value: number; total?: number; cols?: number; dot?: number; gap?: number }) {
  const t = useTheme();
  const filled = Math.round(Math.max(0, Math.min(1, value)) * total);
  return (
    <View style={{ width: cols * dot + (cols - 1) * gap, flexDirection: 'row', flexWrap: 'wrap', gap }}>
      {Array.from({ length: total }, (_, i) => {
        const on = i < filled;
        return <View key={i} style={{ width: dot, height: dot, borderRadius: dot / 2, backgroundColor: on ? t.ink : 'transparent', borderWidth: on ? 0 : 1, borderColor: t.outline }} />;
      })}
    </View>
  );
}

/** The dotted band printed across colour cards. Lit dots run left to right. */
export function DotField({ lit, rows = 3, cols = 26, color = '#FFFFFF' }: { lit: number; rows?: number; cols?: number; color?: string }) {
  const W = cols * 8;
  const H = rows * 8;
  return (
    <View style={{ height: H + 2 }}>
    <Svg width="100%" height={H + 2} viewBox={`0 0 ${W} ${H + 2}`} preserveAspectRatio="xMinYMid meet">
      {Array.from({ length: rows * cols }, (_, i) => {
        const x = i % cols;
        const y = Math.floor(i / cols);
        const on = x / cols < lit && (x + y * 3) % 4 !== 1;
        const scatter = (x * 7 + y * 13) % 5 === 0;
        return <Circle key={i} cx={x * 8 + 4} cy={y * 8 + 5} r={on ? 1.5 : 1.1} fill={color} opacity={on ? 0.9 : scatter ? 0.35 : 0.16} />;
      })}
    </Svg>
    </View>
  );
}

/** White squircle tile: icon, title, a big thin number over a dot meter. */
export function StatTile({ icon, title, value, of, meter, warn, note, onPress, delay = 0, width = 182 }: { icon: LucideIcon; title: string; value: string; of?: string; meter: number; warn?: boolean; note?: string; onPress: () => void; delay?: number; width?: number }) {
  const t = useTheme();
  return (
    <Animated.View entering={FadeInDown.delay(delay).duration(420)}>
      <Press onPress={onPress} accessibilityLabel={`${title} ${value}${of ?? ''}${note ? `. ${note}` : ''}`} scale={0.97}
        style={{ width, height: 206, borderRadius: 34, backgroundColor: t.surface, padding: 18, justifyContent: 'space-between', shadowColor: t.shadow, shadowOpacity: t.dark ? 0.3 : 0.06, shadowRadius: 26, shadowOffset: { width: 0, height: 12 }, borderWidth: 1, borderColor: t.glassBorder }}>
        <Row between top>
          <OutlineIcon icon={icon} warn={warn} />
          <ArrowCircle light size={38} />
        </Row>
        <View style={{ gap: 3 }}>
          <T v="body" numberOfLines={2} style={{ fontSize: 15.5, letterSpacing: -0.3 }}>{title}</T>
          {note ? <T v="caption" numberOfLines={1} color={warn ? '#B4620E' : t.text2} style={{ fontFamily: font.medium }}>{note}</T> : null}
        </View>
        <Row between style={{ alignItems: 'flex-end' }}>
          <Row gap={1} style={{ alignItems: 'flex-end' }}>
            <T v="display" numberOfLines={1} style={{ fontSize: 40, lineHeight: 44, letterSpacing: -2 }}>{value}</T>
            {of ? <T v="small" faint style={{ marginBottom: 6, fontFamily: font.lightItalic, fontSize: 14 }}>{of}</T> : null}
          </Row>
          <View style={{ marginBottom: 8 }}><DotGrid value={meter} total={12} cols={6} dot={6} gap={5} /></View>
        </Row>
      </Press>
    </Animated.View>
  );
}

/** Three pastel bands with dots for each member, a ring marker at each band's end and a pointer at the overall position. */
export function ScoreBar({ bands, pointer, onPress }: { bands: { label: string; count: number; bg: string; dot: string }[]; pointer: number; onPress?: () => void }) {
  const t = useTheme();
  const [w, setW] = useState(0);
  const raw = bands.reduce((a, b) => a + b.count, 0) || 1;
  const weight = (n: number) => Math.max(n / raw, 0.24);
  const total = bands.reduce((a, b) => a + weight(b.count), 0);
  const gap = 8;
  let x = 0;
  const geo = bands.map((b) => { const bw = ((w - gap * (bands.length - 1)) * weight(b.count)) / total; const g = { x, w: bw }; x += bw + gap; return g; });
  const px = Math.max(10, Math.min(w - 10, w * pointer));
  const body = (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ gap: 8 }}>
      {w ? (
        <Svg width={w} height={74}>
          <Polygon points={`${px - 6},2 ${px + 6},2 ${px},11`} fill={t.text} />
          <Line x1={px} y1={10} x2={px} y2={74} stroke={t.text} strokeWidth={1.3} />
          {bands.map((b, i) => {
            const g = geo[i];
            const n = Math.min(b.count, 7);
            return (
              <React.Fragment key={b.label}>
                <Rect x={g.x} y={18} width={g.w} height={50} rx={16} fill={b.bg} />
                {Array.from({ length: n }, (_, k) => {
                  const fx = g.x + 14 + (((k * 37) % 89) / 89) * Math.max(10, g.w - 46);
                  const fy = 30 + (((k * 53) % 61) / 61) * 28;
                  return <Circle key={k} cx={fx} cy={fy} r={3} fill={b.dot} opacity={0.75} />;
                })}
                <Circle cx={g.x + g.w - 16} cy={43} r={7.5} fill="none" stroke={b.dot} strokeWidth={1.6} />
                <Circle cx={g.x + g.w - 16} cy={43} r={3.2} fill={b.dot} />
              </React.Fragment>
            );
          })}
        </Svg>
      ) : <View style={{ height: 74 }} />}
      <View style={{ flexDirection: 'row', gap }}>
        {bands.map((b, i) => <T key={b.label} v="caption" muted style={{ width: geo[i]?.w ?? 0, fontFamily: font.medium, fontSize: 12.5 }} numberOfLines={1}>{b.count} {b.label}</T>)}
      </View>
    </View>
  );
  return onPress ? <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Client credit health">{body}</Pressable> : body;
}

const smooth = (pts: [number, number][]) => {
  if (pts.length < 2) return '';
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[Math.max(0, i - 1)];
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const [x3, y3] = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = x1 + (x2 - x0) / 6, c1y = y1 + (y2 - y0) / 6, c2x = x2 - (x3 - x1) / 6, c2y = y2 - (y3 - y1) / 6;
    d += ` C${c1x},${c1y} ${c2x},${c2y} ${x2},${y2}`;
  }
  return d;
};

/** Line chart in the reference style: thin black main line with dots, grey companions, a lime bubble on the chosen point. Tap a month to move it. */
export function HistoryChart({ labels, series, format, height = 190 }: { labels: string[]; series: { name: string; values: number[]; main?: boolean }[]; format: (n: number) => string; height?: number }) {
  const t = useTheme();
  const [w, setW] = useState(0);
  const main = series.find((x) => x.main) ?? series[0];
  const peak = useMemo(() => main.values.indexOf(Math.max(...main.values)), [main.values]);
  const [sel, setSel] = useState(peak);
  useEffect(() => setSel(peak), [peak]);
  const all = series.flatMap((x) => x.values);
  const max = Math.max(...all, 1);
  const min = Math.min(...all, 0);
  const left = 40, right = 14, top = 36, bottom = 30;
  const iw = Math.max(1, w - left - right);
  const ih = height - top - bottom;
  const X = (i: number) => left + (labels.length === 1 ? iw / 2 : (i * iw) / (labels.length - 1));
  const Y = (v: number) => top + ih - ((v - min) / (max - min || 1)) * ih;
  const ticks = [0, 1, 2, 3].map((k) => min + ((max - min) * k) / 3);
  const greys = [t.dark ? 'rgba(255,255,255,0.45)' : '#A9A8A3', t.dark ? 'rgba(255,255,255,0.25)' : '#D3D2CD'];
  const sx = X(sel), sy = Y(main.values[sel] ?? 0);
  const bubble = 25;
  const by = Math.max(bubble, sy - 34);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w ? (
        <Svg width={w} height={height}>
          {ticks.map((v, k) => (
            <React.Fragment key={k}>
              <Line x1={left} x2={w - right} y1={Y(v)} y2={Y(v)} stroke={t.line} strokeDasharray="3 5" />
            </React.Fragment>
          ))}
          {series.filter((x) => x !== main).map((x, k) => <Path key={x.name} d={smooth(x.values.map((v, i) => [X(i), Y(v)]))} stroke={greys[k % 2]} strokeWidth={1.4} fill="none" />)}
          <Path d={smooth(main.values.map((v, i) => [X(i), Y(v)]))} stroke={t.text} strokeWidth={1.6} fill="none" />
          {main.values.map((v, i) => (i === sel ? null : <Circle key={i} cx={X(i)} cy={Y(v)} r={3.2} fill={t.text} />))}
          <Line x1={sx} x2={sx} y1={by} y2={height - bottom + 2} stroke={t.text} strokeWidth={1.2} strokeDasharray="4 4" />
          <Polygon points={`${sx - 7},${height - bottom + 12} ${sx + 7},${height - bottom + 12} ${sx},${height - bottom + 1}`} fill={t.text} />
          <Circle cx={sx} cy={by} r={bubble} fill={t.lime} />
        </Svg>
      ) : <View style={{ height }} />}
      {w ? (
        <>
          {ticks.map((v, k) => <T key={k} v="caption" faint style={{ position: 'absolute', left: 0, top: Y(v) - 8, width: left - 6, fontSize: 10.5, fontFamily: font.light }} numberOfLines={1}>{format(v)}</T>)}
          <View pointerEvents="none" style={{ position: 'absolute', left: sx - bubble, top: by - bubble, width: bubble * 2, height: bubble * 2, alignItems: 'center', justifyContent: 'center' }}>
            <T v="caption" color={t.onLime} numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 11.5, fontFamily: font.regular, maxWidth: bubble * 2 - 6 }}>{format(main.values[sel] ?? 0)}</T>
          </View>
          <T v="caption" faint style={{ position: 'absolute', top: height - 15, left: Math.min(w - 60, Math.max(0, sx - 30)), width: 60, textAlign: 'center', fontFamily: font.lightItalic, fontSize: 12.5 }}>{labels[sel]}</T>
          <View style={{ position: 'absolute', left, right, top: 0, bottom: 0, flexDirection: 'row' }}>
            {labels.map((l, i) => <Pressable key={l + i} accessibilityLabel={`${l} ${format(main.values[i] ?? 0)}`} onPress={() => { haptic('select'); setSel(i); }} style={{ flex: 1 }} />)}
          </View>
        </>
      ) : null}
      <Row gap={16} style={{ justifyContent: 'center', marginTop: 8 }}>
        {series.map((x, k) => (
          <Row key={x.name} gap={6}><View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: x === main ? t.text : greys[(series.filter((y) => y !== main).indexOf(x)) % 2] ?? greys[k % 2] }} /><T v="caption" muted>{x.name}</T></Row>
        ))}
      </Row>
    </View>
  );
}

/** Translucent capsule: icon circle, label, lime count, black arrow. */
export function Capsule({ icon: Icon, label, count, onPress, open }: { icon: LucideIcon; label: string; count: number; onPress: () => void; open?: boolean }) {
  const t = useTheme();
  return (
    <Press onPress={onPress} accessibilityLabel={`${label}, ${count}`} scale={0.98}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 6, paddingLeft: 6, borderRadius: 999, backgroundColor: t.dark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.55)', borderWidth: 1, borderColor: t.dark ? t.line : 'rgba(255,255,255,0.9)' }}>
      <OutlineIcon icon={Icon} size={42} />
      <T v="body" muted style={{ flex: 1, fontFamily: font.light, fontSize: 16 }}>{label}</T>
      <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: t.lime, alignItems: 'center', justifyContent: 'center' }}><T v="body" color={t.onLime}>{count}</T></View>
      <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}><ArrowCircle size={42} /></View>
    </Press>
  );
}

/** Circle shortcut with a label under it. The first one is filled. */
export function CircleAction({ icon: Icon, label, onPress, filled }: { icon: LucideIcon; label: string; onPress: () => void; filled?: boolean }) {
  const t = useTheme();
  return (
    <Press onPress={onPress} accessibilityLabel={label} style={{ alignItems: 'center', gap: 8, flex: 1 }}>
      <View style={{ width: 62, height: 62, borderRadius: 31, backgroundColor: filled ? t.ink : t.dark ? 'transparent' : 'rgba(255,255,255,0.5)', borderWidth: filled ? 0 : 1, borderColor: t.outline, alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={22} color={filled ? t.onInk : t.text} strokeWidth={1.5} />
      </View>
      <T v="caption" muted numberOfLines={1} style={{ fontSize: 12.5 }}>{label}</T>
    </Press>
  );
}
