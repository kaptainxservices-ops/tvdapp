/** Bank accounts as grain-textured colour cards in a horizontal rail, filtered by currency. */
import { Landmark } from 'lucide-react-native';
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';

import type { Bank, Currency } from '@/data/types';
import { convert, money, SYM } from '@/lib/format';
import { bankBalance, inScope, totalCash } from '@/store/selectors';
import { useApp } from '@/store/store';
import { font, SWATCH_ORDER } from '@/theme';
import { go } from './common';
import { Chips, Row, T } from './core';
import { ArrowCircle, GrainCard, RingIcon } from './premium';

const W = 'rgba(255,255,255,0.74)';
const stamp = (iso?: string) => { if (!iso) return '—'; const d = new Date(iso); return `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.${d.getUTCFullYear()}`; };

/** Landscape bank card, shaped like a real debit card (about 1.6 : 1). */
export function BankCard({ bank, width = 256, index = 0 }: { bank: Bank; width?: number; index?: number }) {
  const s = useApp();
  const bal = bankBalance(s, bank.id);
  const share = convert(bal, bank.currency, 'GBP') / (totalCash(s, 'ALL') || 1);
  const last = s.payments.filter((p) => p.bankId === bank.id).sort((a, b) => b.at.localeCompare(a.at))[0];
  const amount = money(Math.abs(bal), bank.currency).replace(SYM[bank.currency], '');
  const swatch = SWATCH_ORDER[s.banks.indexOf(bank) % SWATCH_ORDER.length];
  return (
    <Animated.View entering={FadeInRight.delay(index * 70).duration(420)}>
      <GrainCard swatch={swatch} radius={22} onPress={() => go(`/finance/bank/${bank.id}`)} label={`${bank.name} ${money(bal, bank.currency)}`} style={{ width, height: Math.round(width / 1.6), paddingHorizontal: 16, paddingVertical: 14, justifyContent: 'space-between' }}>
        <Row between>
          <Row gap={9} style={{ flex: 1 }}>
            <RingIcon icon={Landmark} progress={share} size={34} />
            <View style={{ flex: 1 }}>
              <T color="#FFFFFF" numberOfLines={1} style={{ fontSize: 14.5, lineHeight: 18, letterSpacing: -0.3, fontFamily: font.medium }}>{bank.name}</T>
              <T v="caption" color={W} numberOfLines={1} style={{ fontFamily: font.light, fontSize: 11 }}>TVD {bank.company} · {bank.currency}</T>
            </View>
          </Row>
          <ArrowCircle size={30} />
        </Row>
        <View>
          <T v="caption" color={W} style={{ fontFamily: font.light, fontSize: 11 }}>Balance</T>
          <Row gap={2} style={{ alignItems: 'flex-start' }}>
            <T color="#FFFFFF" style={{ fontFamily: font.light, fontSize: 15, lineHeight: 21 }}>{bal < 0 ? '−' : ''}{SYM[bank.currency]}</T>
            <T color="#FFFFFF" numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: font.light, fontSize: 27, lineHeight: 31, letterSpacing: -1, flexShrink: 1 }}>{amount}</T>
          </Row>
        </View>
        <Row between>
          <T v="caption" color={W} style={{ fontFamily: font.light, fontSize: 11 }}>{Math.round(share * 100)}% of cash</T>
          <T v="caption" color={W} style={{ fontFamily: font.light, fontSize: 11 }}>Last move {stamp(last?.at)}</T>
        </Row>
      </GrainCard>
    </Animated.View>
  );
}

/** Currency chips over a sideways rail of bank cards. */
export function BankRail() {
  const s = useApp();
  const [cur, setCur] = useState<'ALL' | Currency>('ALL');
  const scoped = s.banks.filter((b) => inScope(s.scope, b.company));
  const banks = scoped.filter((b) => cur === 'ALL' || b.currency === cur).sort((a, b) => convert(bankBalance(s, b.id), b.currency, 'GBP') - convert(bankBalance(s, a.id), a.currency, 'GBP'));
  const currencies = (['GBP', 'EUR', 'USD'] as const).filter((c) => scoped.some((b) => b.currency === c));
  return (
    <View style={{ gap: 14 }}>
      <Chips value={cur} onChange={setCur} options={[{ key: 'ALL' as const, label: 'All accounts', count: scoped.length }, ...currencies.map((c) => ({ key: c, label: c }))]} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={268} decelerationRate="fast" style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ gap: 12, paddingHorizontal: 16, paddingBottom: 18, paddingTop: 2 }}>
        {banks.map((b, i) => <BankCard key={b.id} bank={b} index={i} />)}
      </ScrollView>
    </View>
  );
}
