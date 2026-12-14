import { ClipboardList, Plus } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { addDays, date, TODAY } from '@/lib/format';
import { me, userById } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { Button, Card, Chips, Empty, Field, Pill, Row, Segmented, T } from './core';
import { CheckRow } from './common';
import { openSheet, pick, toast } from './overlay';

export function NewTask({ close }: { close: () => void }) {
  const s = useApp();
  const [title, setTitle] = useState('');
  const [to, setTo] = useState('u_rahul');
  const [priority, setPriority] = useState<'Low' | 'Normal' | 'High'>('Normal');
  const [due, setDue] = useState<'Today' | 'Tomorrow' | 'This week'>('Tomorrow');
  return (
    <View style={{ gap: 14 }}>
      <Button kind="secondary" title={`Assign to: ${userById(s, to)?.name}`} onPress={() => { close(); pick('Assign to', s.users.filter((u) => u.role !== 'owner').map((u) => ({ key: u.id, title: u.name, sub: u.title })), (id) => openSheet('New task', (c) => <NewTaskFor to={id} close={c} />), to); }} />
      <Field label="Instruction" value={title} onChangeText={setTitle} multiline placeholder="What needs doing?" />
      <Chips bleed={false} value={priority} onChange={setPriority} options={['Low', 'Normal', 'High'] as const} />
      <Chips bleed={false} value={due} onChange={setDue} options={['Today', 'Tomorrow', 'This week'] as const} />
      <Button title="Send task" disabled={!title.trim()} onPress={() => { act.addTask({ assigneeId: to, title: title.trim(), priority, due: addDays(TODAY, due === 'Today' ? 0 : due === 'Tomorrow' ? 1 : 4), related: '' }); close(); toast('Task sent'); }} />
    </View>
  );
}
export function NewTaskFor({ to, close }: { to: string; close: () => void }) {
  const s = useApp();
  const [title, setTitle] = useState('');
  return (
    <View style={{ gap: 14 }}>
      <T muted>To {userById(s, to)?.name}</T>
      <Field label="Instruction" value={title} onChangeText={setTitle} multiline placeholder="What needs doing?" />
      <Button title="Send task" disabled={!title.trim()} onPress={() => { act.addTask({ assigneeId: to, title: title.trim(), priority: 'Normal', due: addDays(TODAY, 1), related: '' }); close(); toast('Task sent'); }} />
    </View>
  );
}

export function TaskList() {
  const s = useApp();
  const [tab, setTab] = useState<'open' | 'done'>('open');
  const user = me(s);
  const list = s.tasks.filter((t) => (s.role === 'employee' ? t.assigneeId === user.id : true) && t.done === (tab === 'done'));
  return (
    <>
      <Segmented value={tab} onChange={setTab} options={[{ key: 'open', label: 'Open' }, { key: 'done', label: 'Done' }]} />
      {s.role !== 'employee' ? <Button kind="secondary" icon={Plus} title="New task" onPress={() => openSheet('New task', (close) => <NewTask close={close} />)} /> : null}
      {list.length === 0 ? <Empty icon={ClipboardList} title={tab === 'open' ? 'All clear' : 'Nothing completed yet'} sub={tab === 'open' ? 'No open tasks right now.' : undefined} /> : null}
      {list.map((t) => (
        <Animated.View key={t.id} layout={LinearTransition.springify().damping(20)}>
          <Card pad={4}>
            <CheckRow label={t.title} sub={`${userById(s, t.assigneeId)?.name} · due ${date(t.due)}${t.related ? ` · ${t.related}` : ''}`} on={t.done} onPress={() => { act.toggleTask(t.id); toast(t.done ? 'Task reopened' : 'Task completed'); }} />
            <Row style={{ paddingLeft: 46, paddingBottom: 8 }}><Pill label={`${t.priority} priority`} tone={t.priority === 'High' ? 'bad' : t.priority === 'Normal' ? 'info' : 'neutral'} /><T v="caption" faint>from {userById(s, t.byId)?.name.split(' ')[0]}</T></Row>
          </Card>
        </Animated.View>
      ))}
    </>
  );
}
