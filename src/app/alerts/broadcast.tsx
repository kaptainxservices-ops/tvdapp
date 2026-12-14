import { Megaphone, Plus, Users } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';

import { CheckRow, go } from '@/components/common';
import { Button, Field, Group, ListRow, Row, T } from '@/components/core';
import { openSheet, toast } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { ago } from '@/lib/format';
import { visibleClients } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { useTheme } from '@/theme';

export function GroupAvatar({ name, size = 48 }: { name: string; size?: number }) {
  const t = useTheme();
  const colors = ['#5C6E0E', '#B9837C', '#5C6E80', '#9C8758', '#5F8370', '#8A6E4B'];
  const c = colors[[...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % colors.length];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c, alignItems: 'center', justifyContent: 'center' }}>
      <Users size={size * 0.46} color="#FFFFFF" strokeWidth={2} />
    </View>
  );
}

/** Pick buyers for a group. Used when creating a group and when adding people to one. */
export function MemberPicker({ initial, cta, onDone, close, withName }: { initial: string[]; cta: string; onDone: (ids: string[], name: string) => void; close: () => void; withName?: boolean }) {
  const s = useApp();
  const clients = visibleClients(s);
  const [name, setName] = useState('');
  const [ids, setIds] = useState<string[]>(initial);
  return (
    <View style={{ gap: 12 }}>
      {withName ? <Field label="Group name" value={name} onChangeText={setName} placeholder="e.g. Gulf buyers" /> : null}
      <T v="caption" muted>{ids.length} selected</T>
      <Group>{clients.map((c) => <CheckRow key={c.id} label={c.name} sub={`${c.country} · ${c.contact}`} on={ids.includes(c.id)} onPress={() => setIds(ids.includes(c.id) ? ids.filter((x) => x !== c.id) : [...ids, c.id])} />)}</Group>
      <Button title={cta} disabled={(withName && !name.trim()) || !ids.length} onPress={() => { onDone(ids, name.trim()); close(); }} />
    </View>
  );
}

export default function Broadcast() {
  const s = useApp();
  const t = useTheme();
  const mine = new Set(visibleClients(s).map((c) => c.id));
  const groups = s.groups.map((g) => ({ g, members: g.memberIds.filter((m) => mine.has(m)), last: s.groupMsgs.filter((m) => m.groupId === g.id).sort((a, b) => a.at.localeCompare(b.at)).pop() }))
    .sort((a, b) => (b.last?.at ?? b.g.createdAt).localeCompare(a.last?.at ?? a.g.createdAt));
  const create = () => openSheet('New group', (close) => <MemberPicker withName initial={[]} cta="Create group" close={close} onDone={(ids, name) => { const id = act.createGroup(name, ids); toast(`${name} created`); go(`/alerts/group/${id}`); }} />, 'Choose the buyers who will receive your stock lists.');
  return (
    <Screen title="Broadcast" eyebrow="Buyer groups" footer={<Button icon={Plus} title="New group" onPress={create} />}>
      <Group empty="No groups yet. Create one to send stock lists to many buyers at once.">
        {groups.map(({ g, members, last }) => (
          <ListRow key={g.id} left={<GroupAvatar name={g.name} />} title={g.name}
            sub={last ? last.text : `${members.length} buyers · no messages yet`}
            right={<View style={{ alignItems: 'flex-end', gap: 4 }}>{last ? <T v="caption" faint>{ago(last.at)}</T> : null}<T v="caption" color={t.accent}>{members.length} buyers</T></View>}
            onPress={() => go(`/alerts/group/${g.id}`)} />
        ))}
      </Group>
      <Row gap={6} style={{ justifyContent: 'center' }}><Megaphone size={13} color={t.text3} /><T v="caption" faint>Each buyer gets their own email. Replies come to your inbox.</T></Row>
    </Screen>
  );
}
