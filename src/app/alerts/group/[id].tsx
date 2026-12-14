import { useLocalSearchParams } from 'expo-router';
import { CheckCheck, ChevronLeft, Info, Package, Send, Trash2, UserPlus, X } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CheckRow, go, ProductArt } from '@/components/common';
import { Avatar, Button, Field, Group, haptic, ListRow, Row, T } from '@/components/core';
import { celebrate } from '@/components/delight';
import { Backdrop } from '@/components/backdrop';
import { useNavSpace } from '@/components/bottom-nav';
import { confirm, openSheet, toast, undoable } from '@/components/overlay';
import { goBack, IconButton, Restricted } from '@/components/screen';
import { date, money, time } from '@/lib/format';
import { productById, stockRows } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { font, useTheme } from '@/theme';
import { GroupAvatar, MemberPicker } from '../broadcast';

function ProductPicker({ chosen, onDone, close }: { chosen: string[]; onDone: (ids: string[]) => void; close: () => void }) {
  const s = useApp();
  const stock = stockRows(s, 'ALL').filter((r) => r.available > 0).sort((a, b) => b.age - a.age);
  const [ids, setIds] = useState(chosen);
  return (
    <View style={{ gap: 12 }}>
      <T v="small" muted>Oldest stock is listed first, so slow movers are easy to offer.</T>
      <Group>{stock.map((r) => (
        <Row key={r.product.id} gap={0} style={{ paddingRight: 12 }}>
          <View style={{ flex: 1 }}><CheckRow label={r.product.model} sub={`${r.available} available · ${r.age} days in stock · ${money(r.product.price)}`} on={ids.includes(r.product.id)} onPress={() => setIds(ids.includes(r.product.id) ? ids.filter((x) => x !== r.product.id) : [...ids, r.product.id])} /></View>
          <ProductArt product={r.product} size={36} />
        </Row>
      ))}</Group>
      <Button title={ids.length ? `Add ${ids.length} product${ids.length > 1 ? 's' : ''}` : 'Done'} onPress={() => { onDone(ids); close(); }} />
    </View>
  );
}

function GroupInfo({ id, close }: { id: string; close: () => void }) {
  const s = useApp();
  const g = s.groups.find((x) => x.id === id);
  const [name, setName] = useState(g?.name ?? '');
  if (!g) return null;
  const msgs = s.groupMsgs.filter((m) => m.groupId === id);
  const members = g.memberIds.map((m) => s.parties.find((p) => p.id === m)).filter(Boolean) as typeof s.parties;
  return (
    <View style={{ gap: 14 }}>
      <Field label="Group name" value={name} onChangeText={setName} onEndEditing={() => { if (name.trim() && name.trim() !== g.name) { act.updateGroup(id, { name: name.trim() }); toast('Group renamed'); } }} />
      <Row between><T v="strong">{members.length} buyers</T><Button small kind="secondary" icon={UserPlus} title="Add" onPress={() => openSheet('Add buyers', (c2) => <MemberPicker initial={g.memberIds} cta="Save members" close={c2} onDone={(ids) => { act.updateGroup(id, { memberIds: ids }); toast('Members updated'); }} />)} /></Row>
      <Group empty="No buyers in this group">{members.map((m) => (
        <ListRow key={m.id} left={<Avatar name={m.name} size={38} />} title={m.name} sub={`${m.contact} · ${m.email}`}
          right={<Pressable hitSlop={10} accessibilityLabel={`Remove ${m.name}`} onPress={() => undoable(`${m.name} removed`, () => act.updateGroup(id, { memberIds: g.memberIds.filter((x) => x !== m.id) }))}><X size={17} color="#E0483E" /></Pressable>} />
      ))}</Group>
      <T v="small" muted>{msgs.length} messages sent · created {date(g.createdAt)}</T>
      <Button kind="danger" icon={Trash2} title="Delete group" onPress={() => { close(); confirm({ title: `Delete ${g.name}?`, message: 'The group and its message history are removed. You can undo this for a few seconds.', danger: true, confirm: 'Delete group', onConfirm: () => { undoable(`${g.name} deleted`, () => act.deleteGroup(id)); goBack(); } }); }} />
    </View>
  );
}

export default function GroupThread() {
  const t = useTheme();
  const s = useApp();
  const insets = useSafeAreaInsets();
  const nav = useNavSpace();
  const { id } = useLocalSearchParams<{ id: string }>();
  const g = s.groups.find((x) => x.id === id);
  const [products, setProducts] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [auto, setAuto] = useState('');
  const scroller = useRef<{ scrollToEnd: (o?: { animated?: boolean }) => void } | null>(null);
  const msgs = s.groupMsgs.filter((m) => m.groupId === id).sort((a, b) => a.at.localeCompare(b.at));
  useEffect(() => { setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 60); }, [msgs.length]);
  if (!g) return <Restricted what="This group" />;
  const members = g.memberIds.map((m) => s.parties.find((p) => p.id === m)).filter(Boolean) as typeof s.parties;

  const draftFor = (ids: string[]) => {
    const stock = stockRows(s, 'ALL');
    const lines = ids.map((pid) => { const r = stock.find((x) => x.product.id === pid)!; const p = productById(s, pid); return `• ${p.model} ${p.storage} ${p.colour}: ${r.available} units at ${money(p.price)}`; });
    return `Available stock from TVD\n\n${lines.join('\n')}\n\nPrices exclude VAT and are subject to availability. Reply to reserve.`;
  };
  const setChosen = (ids: string[]) => { setProducts(ids); const next = ids.length ? draftFor(ids) : ''; if (!text || text === auto) setText(next); setAuto(next); };
  const send = () => {
    if (!text.trim() || !members.length) return;
    confirm({
      title: 'Send to group?', message: 'Each buyer receives their own email through Elastic Email (simulated).', confirm: 'Send',
      details: [['Group', g.name], ['Buyers', String(members.length)], ['Products', String(products.length)]],
      onConfirm: () => { haptic('success'); act.sendGroupMessage({ groupId: g.id, text: text.trim(), productIds: products }); setText(''); setAuto(''); setProducts([]); celebrate('plane'); },
    });
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, alignItems: 'center' }}>
      <Backdrop />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, width: '100%', maxWidth: 520 }}>
        <Row gap={12} style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 10 }}>
          <IconButton icon={ChevronLeft} onPress={goBack} label="Back" />
          <Pressable style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel="Group info" onPress={() => openSheet(g.name, (close) => <GroupInfo id={g.id} close={close} />, `${members.length} buyers`)}>
            <Row gap={12}><GroupAvatar name={g.name} size={42} /><View style={{ flex: 1 }}><T v="heading" numberOfLines={1}>{g.name}</T><T v="caption" faint numberOfLines={1}>{members.map((m) => m.name.split(' ')[0]).join(', ') || 'No buyers yet'}</T></View></Row>
          </Pressable>
          <IconButton icon={Info} onPress={() => openSheet(g.name, (close) => <GroupInfo id={g.id} close={close} />, `${members.length} buyers`)} label="Group info" />
        </Row>

        <ScrollView ref={(r) => { scroller.current = r as any; }} contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1, justifyContent: 'flex-end' }} keyboardShouldPersistTaps="handled">
          {msgs.length === 0 ? <T muted center>No messages yet. Add products below and send your first list.</T> : null}
          {msgs.map((m) => (
            <Animated.View key={m.id} entering={FadeInDown.duration(240)} style={{ alignSelf: 'flex-end', maxWidth: '88%' }}>
              <Pressable onPress={() => openSheet('Delivered to', () => <Group>{members.map((p) => <ListRow key={p.id} left={<Avatar name={p.name} size={34} />} title={p.name} sub={p.email} />)}</Group>, `${m.reach} buyers · ${date(m.at)} ${time(m.at)}`)}
                style={{ backgroundColor: t.dark ? '#2E4B66' : t.ink, borderRadius: 20, borderBottomRightRadius: 6, padding: 12, gap: 10 }}>
                {m.productIds.length ? (
                  <View style={{ gap: 6 }}>{m.productIds.map((pid) => { const p = productById(s, pid); return (
                    <Row key={pid} gap={10} style={{ backgroundColor: 'rgba(255,255,255,0.10)', borderRadius: 14, padding: 8 }}>
                      <ProductArt product={p} size={34} />
                      <View style={{ flex: 1 }}><T v="strong" color="#FFFFFF" numberOfLines={1}>{p.model}</T><T v="caption" color="rgba(255,255,255,0.65)">{p.storage} · {p.colour}</T></View>
                      <T v="strong" color="#FFFFFF">{money(p.price)}</T>
                    </Row>); })}</View>
                ) : null}
                <T color="#FFFFFF" style={{ fontSize: 14, lineHeight: 20 }}>{m.text}</T>
                <Row gap={5} style={{ alignSelf: 'flex-end' }}><T v="caption" color="rgba(255,255,255,0.6)">Delivered to {m.reach} · {date(m.at)} {time(m.at)}</T><CheckCheck size={14} color="#6FD3AE" /></Row>
              </Pressable>
            </Animated.View>
          ))}
        </ScrollView>

        <View style={{ padding: 12, paddingBottom: nav ? nav + 10 : Math.max(insets.bottom, 12), gap: 8, backgroundColor: t.surface, borderTopWidth: 1, borderColor: t.glassBorder }}>
          {products.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {products.map((pid) => (
                <Pressable key={pid} onPress={() => setChosen(products.filter((x) => x !== pid))} accessibilityLabel={`Remove ${productById(s, pid).model}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: t.accentSoft, borderRadius: 999, paddingVertical: 6, paddingLeft: 12, paddingRight: 8 }}>
                  <T v="caption" color={t.accent} style={{ fontFamily: font.semibold }}>{productById(s, pid).model}</T><X size={13} color={t.accent} />
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
          <Row gap={8}>
            <Pressable onPress={() => openSheet('Add products', (close) => <ProductPicker chosen={products} onDone={setChosen} close={close} />)} accessibilityRole="button" accessibilityLabel="Add products" style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: t.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}><Package size={20} color={t.text} /></Pressable>
            <View style={{ flex: 1, minHeight: 46, maxHeight: 120, borderRadius: 24, backgroundColor: t.surfaceAlt, paddingHorizontal: 14, justifyContent: 'center' }}>
              <TextInput value={text} onChangeText={setText} multiline placeholder="Write to the group" placeholderTextColor={t.text3} accessibilityLabel="Message"
                style={[{ color: t.text, fontFamily: font.regular, fontSize: 15, paddingVertical: 10 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
            </View>
            <Pressable onPress={send} disabled={!text.trim()} accessibilityRole="button" accessibilityLabel="Send to group" style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: text.trim() ? t.accent : t.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
              <Send size={19} color={text.trim() ? '#FFFFFF' : t.text3} />
            </Pressable>
          </Row>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
