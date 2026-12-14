import { ArrowUpRight, Newspaper, TriangleAlert, TrendingUp } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { COUNTRIES, NEWS, type Impact } from '@/ai/news';
import { Card, Chips, Pill, Row, T } from '@/components/core';
import { Screen } from '@/components/screen';
import { ago } from '@/lib/format';
import { visibleClients } from '@/store/selectors';
import { useApp } from '@/store/store';
import { toneColors, useTheme } from '@/theme';

const IMPACT: Record<Impact, { label: string; tone: 'good' | 'warn' | 'bad'; icon: typeof TrendingUp }> = {
  positive: { label: 'Good for TVD', tone: 'good', icon: TrendingUp },
  watch: { label: 'Keep an eye', tone: 'warn', icon: ArrowUpRight },
  risk: { label: 'Risk', tone: 'bad', icon: TriangleAlert },
};

export default function News() {
  const t = useTheme();
  const s = useApp();
  const mine = new Set(visibleClients(s).map((c) => c.country));
  const countries = COUNTRIES.filter((c) => mine.has(c) || s.role === 'owner' || s.role === 'admin');
  const [country, setCountry] = useState('ALL');
  const list = NEWS.filter((n) => (country === 'ALL' || n.country === country) && countries.includes(n.country)).sort((a, b) => b.when.localeCompare(a.when));
  const counts = { risk: list.filter((n) => n.impact === 'risk').length, watch: list.filter((n) => n.impact === 'watch').length, positive: list.filter((n) => n.impact === 'positive').length };
  return (
    <Screen title="Market news" eyebrow="By country, with the impact on you">
      <Row gap={10} style={{ alignItems: 'stretch' }}>
        {(['risk', 'watch', 'positive'] as const).map((k) => { const c = toneColors(t, IMPACT[k].tone); return (
          <View key={k} style={{ flex: 1, backgroundColor: c.bg, borderRadius: 18, padding: 12, gap: 2 }}><T v="display" color={c.fg} style={{ fontSize: 28, lineHeight: 32 }}>{counts[k]}</T><T v="caption" color={c.fg}>{IMPACT[k].label}</T></View>
        ); })}
      </Row>
      <Chips value={country} onChange={setCountry} options={[{ key: 'ALL', label: 'All countries' }, ...countries.map((c) => ({ key: c, label: c }))]} />
      {list.map((n, i) => {
        const im = IMPACT[n.impact]; const c = toneColors(t, im.tone);
        return (
          <Animated.View key={n.id} entering={FadeInDown.delay(i * 50).duration(300)}>
            <Card style={{ gap: 10 }}>
              <Row gap={8} wrap><Pill label={n.country} tone="neutral" /><Pill label={n.topic} tone="accent" /><T v="caption" faint>{ago(n.when)}</T></Row>
              <T v="heading">{n.headline}</T>
              <View style={{ backgroundColor: c.bg, borderRadius: 14, padding: 12, gap: 4 }}>
                <Row gap={6}><im.icon size={15} color={c.fg} /><T v="strong" color={c.fg}>{im.label} · impact on your business</T></Row>
                <T v="small">{n.impactText}</T>
              </View>
              <T v="small" muted><T v="small" style={{ fontFamily: 'Inter_600SemiBold' }}>What to do: </T>{n.action}</T>
            </Card>
          </Animated.View>
        );
      })}
      <Row gap={6} style={{ justifyContent: 'center' }}><Newspaper size={13} color={t.text3} /><T v="caption" faint>Sample briefing. A live version reads real news and writes the impact for each country you trade with.</T></Row>
    </Screen>
  );
}
