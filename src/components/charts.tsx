import React, { useContext, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Stop, Line as SvgLine } from 'react-native-svg';

import { font, useTheme } from '@/theme';
import { haptic, OnCard, Row, T } from './core';

const APath = Animated.createAnimatedComponent(Path);
const ACircle = Animated.createAnimatedComponent(Circle);

function smooth(pts: [number, number][]) {
  return pts.reduce((d, [x, y], i) => {
    if (!i) return `M${x},${y}`;
    const [px, py] = pts[i - 1];
    const mx = (px + x) / 2;
    return `${d} C${mx},${py} ${mx},${y} ${x},${y}`;
  }, '');
}

/** Interactive trend: tap a month to read every series. */
export function Trend({ labels, series, height = 140, format, onInk }: { labels: string[]; series: { name: string; values: number[]; color: string }[]; height?: number; format: (n: number) => string; onInk?: boolean }) {
  const t = useTheme();
  const [w, setW] = useState(0);
  const [sel, setSel] = useState(labels.length - 1);
  const reveal = useSharedValue(0);
  const signature = series.map((s) => s.values.join()).join('|');
  useEffect(() => { reveal.value = 0; reveal.value = withTiming(1, { duration: 1000 }); }, [signature, w, reveal]);
  const dash = useAnimatedProps(() => ({ strokeDashoffset: 3000 * (1 - reveal.value) }));
  const fade = useAnimatedStyle(() => ({ opacity: reveal.value }));
  const max = Math.max(1, ...series.flatMap((s) => s.values)) * 1.12;
  const x = (i: number) => 6 + (i * (w - 12)) / Math.max(1, labels.length - 1);
  const y = (v: number) => height - 6 - (Math.max(0, v) / max) * (height - 12);
  const dim = onInk ? 'rgba(255,255,255,0.7)' : t.text3;
  const grid = onInk ? 'rgba(255,255,255,0.18)' : t.line;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ gap: 8 }}>
      <Row gap={14} wrap>
        {series.map((s) => (
          <Row key={s.name} gap={6}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: s.color }} />
            <T v="caption" color={dim}>{s.name}</T>
            <T v="caption" color={onInk ? '#FFFFFF' : t.text} style={{ fontFamily: font.semibold }}>{format(s.values[sel] ?? 0)}</T>
          </Row>
        ))}
      </Row>
      <View style={{ height }}>
        {w > 0 ? (
          <>
            <Animated.View style={[{ position: 'absolute' }, fade]}>
              <Svg width={w} height={height}>
                <Defs>
                  <LinearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={series[0].color} stopOpacity="0.22" />
                    <Stop offset="1" stopColor={series[0].color} stopOpacity="0" />
                  </LinearGradient>
                </Defs>
                {[0.25, 0.55, 0.85].map((g) => <SvgLine key={g} x1={0} x2={w} y1={height * g} y2={height * g} stroke={grid} strokeDasharray="2 5" />)}
                <Path d={`${smooth(series[0].values.map((v, i) => [x(i), y(v)]))} L${x(labels.length - 1)},${height} L${x(0)},${height} Z`} fill="url(#area)" />
              </Svg>
            </Animated.View>
            <Svg width={w} height={height}>
              <SvgLine x1={x(sel)} x2={x(sel)} y1={0} y2={height} stroke={dim} strokeOpacity={0.4} />
              {series.map((s, k) => (
                <APath key={s.name} d={smooth(s.values.map((v, i) => [x(i), y(v)]))} stroke={s.color} strokeWidth={k ? 1.6 : 2.4} fill="none" strokeLinecap="round" strokeDasharray="3000" animatedProps={dash} />
              ))}
              {series.map((s) => <Circle key={s.name} cx={x(sel)} cy={y(s.values[sel] ?? 0)} r={4} fill={s.color} stroke={onInk ? 'rgba(0,0,0,0.35)' : t.surface} strokeWidth={2} />)}
            </Svg>
            <Row gap={0} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}>
              {labels.map((l, i) => <Pressable key={l + i} accessibilityLabel={`${l}: ${series.map((s) => `${s.name} ${format(s.values[i])}`).join(', ')}`} onPress={() => { haptic('select'); setSel(i); }} style={{ flex: 1, height }} />)}
            </Row>
          </>
        ) : null}
      </View>
      <Row between gap={0}>
        {labels.map((l, i) => <T key={l + i} v="caption" color={i === sel ? (onInk ? '#FFFFFF' : t.text) : dim}>{l}</T>)}
      </Row>
    </View>
  );
}

function Bar({ h, color, delay }: { h: number; color: string; delay: number }) {
  const v = useSharedValue(0);
  useEffect(() => { v.value = withDelay(delay, withTiming(h, { duration: 600 })); }, [h, delay, v]);
  const a = useAnimatedStyle(() => ({ height: v.value }));
  return <Animated.View style={[{ flex: 1, backgroundColor: color, borderTopLeftRadius: 4, borderTopRightRadius: 4, minWidth: 5, maxWidth: 14 }, a]} />;
}

export function Columns({ data, colors, height = 110 }: { data: { label: string; values: number[] }[]; colors: string[]; height?: number }) {
  const max = Math.max(1, ...data.flatMap((d) => d.values));
  return (
    <Row gap={6} style={{ alignItems: 'flex-end' }}>
      {data.map((d, i) => (
        <View key={d.label + i} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
          <Row gap={2} style={{ height, alignItems: 'flex-end', alignSelf: 'stretch', justifyContent: 'center' }}>
            {d.values.map((v, k) => <Bar key={k} h={Math.max(2, (v / max) * height)} color={colors[k]} delay={i * 45} />)}
          </Row>
          <T v="caption" faint numberOfLines={1}>{d.label}</T>
        </View>
      ))}
    </Row>
  );
}

function HBar({ pct, color, delay }: { pct: number; color: string; delay: number }) {
  const t = useTheme();
  const v = useSharedValue(0);
  useEffect(() => { v.value = withDelay(delay, withTiming(pct, { duration: 700 })); }, [pct, delay, v]);
  const a = useAnimatedStyle(() => ({ width: `${v.value}%` }));
  return <View style={{ height: 6, borderRadius: 3, backgroundColor: t.surfaceAlt }}><Animated.View style={[{ height: 6, borderRadius: 3, backgroundColor: color }, a]} /></View>;
}

export function Bars({ data, format, color }: { data: { label: string; value: number; display?: string }[]; format?: (n: number) => string; color?: string }) {
  const t = useTheme();
  const max = Math.max(1, ...data.map((d) => Math.abs(d.value)));
  return (
    <View style={{ gap: 11 }}>
      {data.map((d, i) => (
        <View key={d.label + i} style={{ gap: 5 }}>
          <Row between>
            <T v="small" numberOfLines={1} style={{ flex: 1 }}>{d.label}</T>
            <T v="small" style={{ fontFamily: font.semibold, fontVariant: ['tabular-nums'] }}>{d.display ?? format?.(d.value) ?? d.value}</T>
          </Row>
          <HBar pct={(Math.abs(d.value) / max) * 100} color={color ?? (i === 0 ? t.accent : t.dark ? '#4A5877' : '#33415F')} delay={i * 60} />
        </View>
      ))}
    </View>
  );
}

function Arc({ r, c, color, length, offset, width }: { r: number; c: number; color: string; length: number; offset: number; width: number }) {
  const p = useSharedValue(0);
  useEffect(() => { p.value = withTiming(1, { duration: 900 }); }, [p]);
  const total = 2 * Math.PI * r;
  const props = useAnimatedProps(() => ({ strokeDasharray: [Math.max(0.001, length * p.value), total] as number[] }));
  return <ACircle cx={c} cy={c} r={r} stroke={color} strokeWidth={width} fill="none" strokeDashoffset={-offset} animatedProps={props} />;
}

export function Donut({ parts, size = 120, width = 12, children }: { parts: { value: number; color: string }[]; size?: number; width?: number; children?: React.ReactNode }) {
  const t = useTheme();
  const onCard = useContext(OnCard);
  const r = (size - width) / 2;
  const c = size / 2;
  const circ = 2 * Math.PI * r;
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  let acc = 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={c} cy={c} r={r} stroke={t.surfaceAlt} strokeWidth={width} fill="none" />
        {parts.map((p, i) => {
          const len = (p.value / total) * circ;
          const off = acc;
          acc += len;
          return p.value > 0 ? <Arc key={i} r={r} c={c} color={p.color} width={width} length={Math.max(1, len - 2)} offset={off} /> : null;
        })}
      </Svg>
      {children}
    </View>
  );
}

export function Spark({ values, color, width = 76, height = 28 }: { values: number[]; color: string; width?: number; height?: number }) {
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const pts: [number, number][] = values.map((v, i) => [2 + (i * (width - 4)) / Math.max(1, values.length - 1), height - 3 - ((v - min) / (max - min || 1)) * (height - 6)]);
  return <Svg width={width} height={height}><Path d={smooth(pts)} stroke={color} strokeWidth={1.8} fill="none" strokeLinecap="round" /></Svg>;
}
