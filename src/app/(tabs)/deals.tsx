import { useLocalSearchParams } from 'expo-router';
import { Handshake, Plus } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';

import { DealRow, go, ScopeSwitch } from '@/components/common';
import { Card, Chips, Empty, Row, Stat } from '@/components/core';
import { pick } from '@/components/overlay';
import { commonFields, FilterButton, type FilterValues } from '@/components/filters';
import { IconButton, Screen } from '@/components/screen';
import { compact, daysAgo, toGBP } from '@/lib/format';
import { canSeeProfit, dealProfit, dealTitle, dealValue, visibleDeals } from '@/store/selectors';
import { useApp } from '@/store/store';
import WebDeals from '@/web/pages/deals';
import { withWeb } from '@/web/route';

type Tab = 'all' | 'active' | 'pending' | 'completed' | 'cancelled' | 'buy' | 'sell' | 'b2b';
const TABS: { key: Tab; label: string }[] = [
  { key: 'all', label: 'All deals' }, { key: 'active', label: 'Active' }, { key: 'pending', label: 'Pending approval' }, { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' }, { key: 'buy', label: 'Buying' }, { key: 'sell', label: 'Selling' }, { key: 'b2b', label: 'Back-to-back' },
];

function MobileDeals() {
  const s = useApp();
  const params = useLocalSearchParams<{ tab?: Tab }>();
  const [tab, setTab] = useState<Tab>('active');
  const [f, setF] = useState<FilterValues>({});
  const [limit, setLimit] = useState(12);
  useEffect(() => { if (params.tab) setTab(params.tab); }, [params.tab]);
  const fields = commonFields(s);
  const all = visibleDeals(s);
  const match = (d: (typeof all)[number], t: Tab) => t === 'all' || (t === 'buy' || t === 'sell' || t === 'b2b' ? d.type === t : d.status === t);
  const list = all.filter((d) => match(d, tab)
    && (!f.company || d.company === f.company) && (!f.employee || d.employeeId === f.employee) && (!f.client || d.clientId === f.client)
    && (!f.supplier || d.supplierId === f.supplier) && (!f.status || d.status === f.status) && (!f.currency || d.currency === f.currency)
    && (!f.date || daysAgo(d.createdAt) <= Number(f.date))
  );
  const open = all.filter((d) => d.status === 'active' || d.status === 'pending');
  const create = () => pick('New deal', [
    { key: 'deal', title: 'New deal', sub: 'Buy from a supplier or sell to a client' },
    { key: 'b2b', title: 'Back-to-back', sub: 'Buy for a buyer you already have' },
  ], (k) => go(k === 'b2b' ? '/deal/new?type=b2b' : '/deal/new'));

  return (
    <Screen back={false} tabbed title="Deals" eyebrow="Enter it once" gap={14} right={<IconButton primary icon={Plus} label="New deal" onPress={create} />}>
      <ScopeSwitch />
      <Card swatch="slate">
        <Row gap={14}>
          <Stat label="Open deals" value={String(open.length)} />
          <Stat label="Open value" value={compact(open.reduce((a, d) => a + toGBP(dealValue(d), d.currency), 0))} />
          {canSeeProfit(s) ? <Stat label="Expected profit" tone="good" value={compact(open.reduce((a, d) => a + toGBP(dealProfit(d), d.currency), 0))} /> : <Stat label="Pending" tone="warn" value={String(all.filter((d) => d.status === 'pending').length)} />}
        </Row>
      </Card>
      <Chips value={tab} onChange={(k) => { setTab(k); setLimit(12); }} options={TABS.map((t) => ({ ...t, count: all.filter((d) => match(d, t.key)).length }))} />
      <Row between>
        <FilterButton fields={[fields.company, fields.employee, fields.client, fields.supplier, fields.date, fields.status, fields.currency]} value={f} onApply={setF} />
      </Row>
      {list.length === 0 ? <Empty icon={Handshake} title="No deals match" sub="Try another tab or clear the filters." action="Create a deal" onAction={() => go('/deal/new')} /> : (
        <View style={{ gap: 10 }}>
          {list.slice(0, limit).map((d, i) => (
            <Animated.View key={d.id} entering={FadeInDown.delay(Math.min(i, 6) * 40)} layout={LinearTransition.springify().damping(22)}>
              <Card pad={0}><DealRow s={s} d={d} /></Card>
            </Animated.View>
          ))}
          {list.length > limit ? <Chips bleed={false} value="" onChange={() => setLimit(limit + 20)} options={[{ key: 'more', label: `Show more · ${list.length - limit} remaining` }]} /> : null}
        </View>
      )}
    </Screen>
  );
}

export default withWeb(MobileDeals, WebDeals);
