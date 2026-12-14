/** Mercer: matched buyers and supplier offers. Only the matches, and a search over them. */
import { ArrowRight, Repeat } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { go } from '@/components/common';
import { Card, Empty, Pill, Press, Row, SearchBar, T } from '@/components/core';
import { Screen } from '@/components/screen';
import { MERCER_MATCHES, type MercerMatch } from '@/data/mercer';
import { money } from '@/lib/format';
import { productById, visibleClients } from '@/store/selectors';
import { useApp } from '@/store/store';
import { font, useTheme } from '@/theme';
import WebMercer from '@/web/pages/mercer';
import { withWeb } from '@/web/route';

/** NL matches trade in euros, UK ones in pounds. */
const cur = (m: MercerMatch) => (m.company === 'NL' ? 'EUR' : 'GBP');
const importHref = (m: MercerMatch) => `/deal/new?type=b2b&mercer=1&client=${m.client}&supplier=${m.supplier}&product=${m.product}&qty=${m.qty}&buy=${m.buy}&sell=${m.sell}&company=${m.company}`;

function MobileMercer() {
  const t = useTheme();
  const s = useApp();
  const [q, setQ] = useState('');
  const party = (id: string) => s.parties.find((p) => p.id === id);
  // A match leaves the list once it has been imported as a deal. Traders only see their own buyers.
  const used = new Set(s.deals.filter((d) => d.source === 'mercer').map((d) => `${d.clientId}-${d.lines[0].productId}-${d.lines[0].qty}`));
  const mine = new Set(visibleClients(s).map((c) => c.id));
  const all = MERCER_MATCHES.filter((m) => mine.has(m.client) && !used.has(`${m.client}-${m.product}-${m.qty}`) && (s.scope === 'ALL' || m.company === s.scope));
  const words = q.trim().toLowerCase();
  const list = all.filter((m) => !words || [m.id, m.offer, party(m.client)?.name, party(m.client)?.country, party(m.supplier)?.name, party(m.supplier)?.country, productById(s, m.product).model, productById(s, m.product).brand]
    .join(' ').toLowerCase().includes(words));

  return (
    <Screen back={false} title="Mercer" eyebrow="Matched buyers and offers" gap={14}>
      <SearchBar value={q} onChange={setQ} placeholder="Search buyer, supplier, product or offer" />
      <T v="caption" faint>{words ? `${list.length} of ${all.length} matches` : `${all.length} matches`}</T>

      {list.length === 0 ? (
        <Empty icon={Repeat} title={words ? 'Nothing matches that search' : 'No matches right now'} sub={words ? 'Try a buyer, supplier or product name.' : 'New matches appear here as Mercer finds them.'} />
      ) : list.map((m, i) => {
        const buyer = party(m.client); const seller = party(m.supplier); const p = productById(s, m.product);
        return (
          <Animated.View key={m.id} entering={FadeInDown.delay(Math.min(i, 6) * 45)}>
            <Press scale={0.985} onPress={() => go(importHref(m))} accessibilityLabel={`${m.id}: ${m.qty} ${p.model}, ${buyer?.name} buying from ${seller?.name}. Import as a deal`}>
              <Card style={{ gap: 12 }}>
                <Row between>
                  <T v="caption" faint style={{ fontFamily: font.medium, letterSpacing: 0.6 }}>{m.id} · TVD {m.company}</T>
                  <Pill label={`${m.score}% match`} tone={m.score >= 85 ? 'good' : 'warn'} />
                </Row>
                <T style={{ fontFamily: font.semibold, fontSize: 18, lineHeight: 22, letterSpacing: -0.3 }}>{m.qty} × {p.model}</T>

                <Row gap={10} style={{ alignItems: 'stretch' }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T v="caption" faint>Supplier offer</T>
                    <T v="strong" numberOfLines={1}>{seller?.name}</T>
                    <T v="caption" muted>{money(m.buy, cur(m))} each</T>
                  </View>
                  <View style={{ justifyContent: 'center' }}><ArrowRight size={16} color={t.text3} /></View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T v="caption" faint>Buyer</T>
                    <T v="strong" numberOfLines={1}>{buyer?.name}</T>
                    <T v="caption" muted>{money(m.sell, cur(m))} each</T>
                  </View>
                </Row>

                <Row between style={{ borderTopWidth: 1, borderColor: t.line, paddingTop: 10 }}>
                  <T v="caption" muted numberOfLines={1} style={{ flex: 1, marginRight: 10 }}>{m.offer}</T>
                  <T v="strong" color={t.good}>+{money((m.sell - m.buy) * m.qty, cur(m))}</T>
                </Row>
              </Card>
            </Press>
          </Animated.View>
        );
      })}
      <T v="caption" faint center>Tap a match to import it as a back-to-back deal. Mercer is simulated in this prototype.</T>
    </Screen>
  );
}

export default withWeb(MobileMercer, WebMercer);
