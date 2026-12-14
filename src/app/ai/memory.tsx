import { Brain, Pencil, Plus, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';

import { Button, Card, Chips, Empty, Field, Press, Row, T } from '@/components/core';
import { confirm, openSheet, toast } from '@/components/overlay';
import { Restricted, Screen } from '@/components/screen';
import type { Memory } from '@/data/types';
import { ago } from '@/lib/format';
import { act, useApp } from '@/store/store';
import { useTheme } from '@/theme';

const CATS = ['Clients', 'Suppliers', 'Employees', 'Deals', 'Preferences', 'Notes'] as const;
type Cat = (typeof CATS)[number];

function Form({ memory, category, close }: { memory?: Memory; category: Cat; close: () => void }) {
  const [subject, setSubject] = useState(memory?.subject ?? '');
  const [text, setText] = useState(memory?.text ?? '');
  const [cat, setCat] = useState<Cat>(memory?.category ?? category);
  return (
    <View style={{ gap: 14 }}>
      {!memory ? <><Chips bleed={false} value={cat} onChange={setCat} options={CATS} /><Field label="Subject" value={subject} onChangeText={setSubject} placeholder="Who or what is this about?" /></> : null}
      <Field label={cat === 'Notes' ? 'Note' : 'What should I remember?'} value={text} onChangeText={setText} multiline />
      <Button title="Save" disabled={!text.trim() || (!memory && !subject.trim())} onPress={() => { if (memory) act.editMemory(memory.id, text.trim()); else act.addMemory({ category: cat, subject: subject.trim(), text: text.trim() }); close(); toast('Memory saved'); }} />
    </View>
  );
}

export default function MemoryScreen() {
  const t = useTheme();
  const s = useApp();
  const [cat, setCat] = useState<Cat | 'All'>('All');
  if (s.role !== 'owner') return <Restricted what="AI memory" />;
  const list = s.memories.filter((m) => cat === 'All' || m.category === cat);
  return (
    <Screen title="Memory" eyebrow="What the assistant knows">
      <T muted>You can read, correct or delete anything here.</T>
      <Chips value={cat} onChange={setCat} options={(['All', ...CATS] as const).map((c) => ({ key: c, label: c === 'Preferences' ? 'Business preferences' : c === 'Notes' ? "Owner's notes" : c, count: s.memories.filter((m) => c === 'All' || m.category === c).length }))} />
      <Button icon={Plus} kind="secondary" title="Add a note" onPress={() => openSheet('New memory', (close) => <Form category={cat === 'All' ? 'Notes' : cat} close={close} />)} />
      {list.length === 0 ? <Empty icon={Brain} title="Nothing remembered here" /> : null}
      {list.map((m) => (
        <Animated.View key={m.id} layout={LinearTransition.springify().damping(20)} exiting={FadeOut}>
          <Card style={{ gap: 8 }}>
            <Row between>
              <T v="overline" color={t.accent}>{m.category}</T>
              <Row gap={4}>
                <Press accessibilityLabel={`Edit ${m.subject}`} hitSlop={8} style={{ padding: 6 }} onPress={() => openSheet(m.subject, (close) => <Form memory={m} category={m.category} close={close} />)}><Pencil size={16} color={t.text2} /></Press>
                <Press accessibilityLabel={`Delete ${m.subject}`} hitSlop={8} style={{ padding: 6 }} onPress={() => confirm({ title: 'Forget this?', message: m.text, confirm: 'Delete', danger: true, onConfirm: () => { act.deleteMemory(m.id); toast('Memory deleted'); } })}><Trash2 size={16} color={t.bad} /></Press>
              </Row>
            </Row>
            <T v="heading">{m.subject}</T>
            <T muted>{m.text}</T>
            <T v="caption" faint>Updated {ago(m.updatedAt)}</T>
          </Card>
        </Animated.View>
      ))}
    </Screen>
  );
}
