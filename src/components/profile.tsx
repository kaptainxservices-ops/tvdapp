import { router } from 'expo-router';
import { Bell, LogOut, RotateCcw, Settings as SettingsIcon, ShieldCheck } from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';

import type { Role } from '@/data/types';
import { me } from '@/store/selectors';
import { act, getState, useApp } from '@/store/store';
import { Avatar, Group, IconBadge, ListRow, Row, Segmented, T } from './core';
import { closeSheet, confirm, openSheet, toast } from './overlay';

const PUSHES = [
  { kind: 'approval', title: 'New deal awaiting approval', body: 'Rahul submitted TVD-D-2501 for Northline Mobile.', route: '/deal/d_501' },
  { kind: 'payment', title: 'Payment received', body: 'Meridian Retail Group has paid.', route: '/deal/d_507' },
  { kind: 'overdue', title: 'Client payment overdue', body: 'ABC Trading Ltd is past its due date.', route: '/clients' },
  { kind: 'arrival', title: 'Goods arrived', body: 'iPhone 16 shipment is at London Heathrow.', route: '/deal/d_506' },
  { kind: 'stock', title: 'Stock running low', body: 'MacBook Air 13" M4 is below reorder level.', route: '/product/p_mba' },
  { kind: 'pi', title: 'Employee submitted a PI', body: 'A proforma is ready for review.', route: '/documents?lens=sales' },
  { kind: 'ai', title: 'New AI business opportunity', body: 'Galaxy A56 offered at £198.', route: '/purchases/check?product=p_a56' },
  { kind: 'price', title: 'Supplier price discrepancy detected', body: 'TVD-D-2505 supplier invoice differs from the PO.', route: '/ai/insights' },
];
let pushIndex = 0;
export function simulatePush() {
  const role = getState().role;
  const list = role === 'employee' ? PUSHES.filter((p) => ['arrival', 'stock'].includes(p.kind)) : role === 'admin' ? PUSHES.filter((p) => !['ai', 'price'].includes(p.kind)) : PUSHES;
  const p = list[pushIndex++ % list.length];
  act.simulatePush({ ...p, forRoles: [role] });
}

function Profile() {
  const s = useApp();
  const user = me(s);
  const leave = (path: '/settings') => { closeSheet(); router.push(path); };
  return (
    <View style={{ gap: 16 }}>
      <Row gap={14}>
        <Avatar name={user.name} size={54} ring />
        <View><T v="heading">{user.name}</T><T v="small" muted>{user.title}</T></View>
      </Row>
      <View style={{ gap: 8 }}>
        <T v="overline" muted>Preview the app as</T>
        <Segmented<Role> value={s.role} onChange={(r) => { act.setRole(r); if (router.canDismiss()) router.dismissAll(); router.replace('/'); closeSheet(); toast(`Now viewing as ${r}`); }}
          options={[{ key: 'owner', label: 'Owner' }, { key: 'admin', label: 'Admin' }, { key: 'employee', label: 'Employee' }]} />
        <T v="caption" faint>{s.role === 'owner' ? 'Full access, including the AI assistant.' : s.role === 'admin' ? 'Operational access set by permissions. No AI assistant.' : 'Own clients, deals, tasks and performance only. No AI assistant.'}</T>
      </View>
      <View style={{ gap: 8 }}>
        <T v="overline" muted>Appearance</T>
        <Segmented value={s.settings.theme} onChange={(theme) => act.setSettings({ theme })} options={[{ key: 'system', label: 'System' }, { key: 'light', label: 'Light' }, { key: 'dark', label: 'Dark' }]} />
      </View>
      <Group>
        <ListRow left={<IconBadge icon={SettingsIcon} size={34} />} title="Settings" chevron onPress={() => leave('/settings')} />
        <ListRow left={<IconBadge icon={Bell} size={34} />} title="Simulate a push notification" sub="Tap the banner to open it" onPress={() => { closeSheet(); simulatePush(); }} />
        <ListRow left={<IconBadge icon={RotateCcw} size={34} />} title="Reset demo data" sub="Restores the original sample records"
          onPress={() => confirm({ title: 'Reset demo data?', message: 'Everything created during this demo will be removed.', confirm: 'Reset', danger: true, onConfirm: () => { act.reset(); toast('Demo data restored'); } })} />
        <ListRow left={<IconBadge icon={LogOut} size={34} tone="bad" />} title="Sign out" onPress={() => { closeSheet(); act.signOut(); }} />
      </Group>
      <Row gap={6} style={{ justifyContent: 'center' }}><IconBadge icon={ShieldCheck} size={22} /><T v="caption" faint>Two-step login on · approved device</T></Row>
    </View>
  );
}
export const openProfile = () => openSheet('Profile', () => <Profile />);
