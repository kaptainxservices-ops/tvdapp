import { router, type Href } from 'expo-router';
import { AlertTriangle, BadgeCheck, Banknote, Bell, ClipboardList, FileText, PackageOpen, PackageSearch, Sparkles, Tag, type LucideIcon } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { go } from '@/components/common';
import { Button, Chips, Empty, Group, IconBadge, ListRow, Row } from '@/components/core';
import { simulatePush } from '@/components/profile';
import { Screen } from '@/components/screen';
import { ago } from '@/lib/format';
import { me } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { useTheme, type Tone } from '@/theme';

export const STYLE: Record<string, [LucideIcon, Tone, string]> = {
  approval: [BadgeCheck, 'accent', 'Approvals'], payment: [Banknote, 'good', 'Payments'], overdue: [AlertTriangle, 'bad', 'Payments'], arrival: [PackageOpen, 'info', 'Logistics'],
  stock: [PackageSearch, 'warn', 'Stock'], pi: [FileText, 'accent', 'Approvals'], ai: [Sparkles, 'accent', 'Intelligence'], price: [Tag, 'warn', 'Intelligence'], task: [ClipboardList, 'info', 'Team'],
};

export default function Notifications() {
  const t = useTheme();
  const s = useApp();
  const [cat, setCat] = useState('All');
  const mine = s.notices.filter((n) => n.forRoles.includes(s.role) && (!n.forUserId || n.forUserId === me(s).id));
  const list = mine.filter((n) => cat === 'All' || STYLE[n.kind]?.[2] === cat);
  return (
    <Screen title="Notifications" eyebrow={`${mine.filter((n) => !n.read).length} unread`}>
      <Row gap={8}>
        <Button flex small kind="secondary" title="Mark all read" onPress={act.readAll} />
        <Button flex small kind="secondary" icon={Bell} title="Simulate push" onPress={simulatePush} />
      </Row>
      <Chips value={cat} onChange={setCat} options={['All', 'Approvals', 'Payments', 'Logistics', 'Stock', 'Team', 'Intelligence'].filter((c) => s.role === 'owner' || c !== 'Intelligence')} />
      {list.length === 0 ? <Empty icon={Bell} title="You’re all caught up" sub="Nothing in this category." /> : (
        <Group>
          {list.map((n, i) => {
            const [icon, tone] = STYLE[n.kind] ?? [Bell, 'neutral'];
            return (
              <Animated.View key={n.id} entering={FadeInDown.delay(Math.min(i, 8) * 35)}>
                <ListRow left={<IconBadge icon={icon} tone={tone} />} title={n.title} sub={`${n.body} · ${ago(n.at)}`}
                  right={n.read ? null : <View accessibilityLabel="Unread" style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.accent }} />}
                  onPress={() => { act.readNotice(n.id); router.push(n.route as Href); }} />
              </Animated.View>
            );
          })}
        </Group>
      )}
    </Screen>
  );
}
