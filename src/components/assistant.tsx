import { ArrowRight, Check, ChevronRight, Eye, Mic, Pencil, Square, X } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { draftFields, execute } from '@/ai/engine';
import type { ActionDraft, Block, ChatMsg } from '@/data/types';
import { money } from '@/lib/format';
import { partyName, traders } from '@/store/selectors';
import { act, getState, useApp } from '@/store/store';
import { font, toneColors, useTheme } from '@/theme';
import { go } from './common';
import { Button, Chips, Field, haptic, KV, Pill, Press, Row, T, Toggle } from './core';
import { Bars } from './charts';
import { openSheet, pick, toast } from './overlay';
import { Orb } from './orb';

/* ───────── structured response ───────── */
export function ResponseBlock({ block, onPrompt }: { block: Block; onPrompt: (p: string) => void }) {
  const t = useTheme();
  return (
    <View style={{ gap: 10 }}>
      {block.stats ? (
        <Row gap={8}>
          {block.stats.map((x, i) => (
            <Animated.View key={x.label} entering={FadeInDown.delay(i * 80)} style={{ flex: 1, backgroundColor: t.surface, borderRadius: 14, borderWidth: 1, borderColor: t.line, padding: 10 }}>
              <T v="caption" faint numberOfLines={1}>{x.label}</T>
              <T v="figure" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 22 }} color={x.tone ? toneColors(t, x.tone).fg : undefined}>{x.value}</T>
            </Animated.View>
          ))}
        </Row>
      ) : null}
      {block.bars ? <View style={{ backgroundColor: t.surface, borderRadius: 14, borderWidth: 1, borderColor: t.line, padding: 13 }}><Bars data={block.bars} /></View> : null}
      {block.rows?.length ? (
        <View style={{ backgroundColor: t.surface, borderRadius: 14, borderWidth: 1, borderColor: t.line }}>
          {block.rows.map((r, i) => (
            <Animated.View key={r.title + i} entering={FadeInDown.delay(i * 60)}>
              <Pressable disabled={!r.route} accessibilityRole={r.route ? 'link' : undefined} onPress={() => r.route && go(r.route)} style={{ padding: 11, borderTopWidth: i ? 1 : 0, borderColor: t.line }}>
                <Row gap={10}>
                  {r.tone ? <View style={{ width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: toneColors(t, r.tone).fg }} /> : null}
                  <View style={{ flex: 1 }}><T v="strong" numberOfLines={1}>{r.title}</T>{r.sub ? <T v="small" muted>{r.sub}</T> : null}</View>
                  {r.value ? <T v="small" style={{ fontFamily: font.semibold }} color={r.tone ? toneColors(t, r.tone).fg : undefined}>{r.value}</T> : null}
                  {r.route ? <ChevronRight size={14} color={t.text3} /> : null}
                </Row>
              </Pressable>
            </Animated.View>
          ))}
        </View>
      ) : null}
      {block.chips?.length ? (
        <Row wrap gap={7}>
          {block.chips.map((c) => (
            <Press key={c.label} onPress={() => (c.prompt ? onPrompt(c.prompt) : go(c.route!))} accessibilityLabel={c.label} style={{ borderWidth: 1, borderColor: t.accent, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, flexDirection: 'row', gap: 5, alignItems: 'center', maxWidth: '100%' }}>
              <T v="caption" color={t.accent} style={{ flexShrink: 1 }}>{c.label}</T>
              {c.route ? <ArrowRight size={11} color={t.accent} /> : null}
            </Press>
          ))}
        </Row>
      ) : null}
    </View>
  );
}

/* ───────── editing a draft ───────── */
function EditDraft({ msgId, close }: { msgId: string; close: () => void }) {
  const s = useApp();
  const draft = s.chat.find((m) => m.id === msgId)!.draft!;
  const [p, setP] = useState<Record<string, any>>(draft.payload);
  const set = (k: string, v: any) => setP((x) => ({ ...x, [k]: v }));
  const save = () => {
    const num = (v: any) => Number(String(v).replace(/[^\d.]/g, ''));
    if ('qty' in p && !(num(p.qty) > 0)) return toast('Quantity must be above zero', true);
    if ('price' in p && !(num(p.price) > 0)) return toast('Price must be above zero', true);
    act.updateDraft(msgId, { payload: { ...p, ...('qty' in p ? { qty: Math.round(num(p.qty)) } : {}), ...('price' in p ? { price: num(p.price) } : {}) } });
    close();
    toast('Draft updated');
  };
  return (
    <View style={{ gap: 14 }}>
      {'qty' in p ? <Field label="Quantity" value={String(p.qty)} onChangeText={(v) => set('qty', v)} keyboardType="number-pad" /> : null}
      {'price' in p ? <Field label="Unit price" value={String(p.price)} onChangeText={(v) => set('price', v)} keyboardType="decimal-pad" /> : null}
      {'terms' in p ? <View style={{ gap: 6 }}><T v="caption" muted>Payment terms</T><Chips bleed={false} value={p.terms} onChange={(v) => set('terms', v)} options={s.settings.masters['Payment terms']} /></View> : null}
      {'subject' in p ? <><Field label="Subject" value={p.subject} onChangeText={(v) => set('subject', v)} /><Field label="Message" value={p.body} onChangeText={(v) => set('body', v)} multiline /></> : null}
      {draft.kind === 'task' ? (
        <>
          <Field label="Instruction" value={p.title} onChangeText={(v) => set('title', v)} multiline />
          <View style={{ gap: 6 }}><T v="caption" muted>Priority</T><Chips bleed={false} value={p.priority} onChange={(v) => set('priority', v)} options={['Low', 'Normal', 'High'] as const} /></View>
          <Field label="Related client or deal" value={p.related} onChangeText={(v) => set('related', v)} />
        </>
      ) : null}
      {draft.kind === 'assign' ? <Button kind="secondary" title={`New owner: ${s.users.find((u) => u.id === p.userId)?.name}`} onPress={() => { close(); pick('Assign to', traders(s).map((u) => ({ key: u.id, title: u.name, sub: u.title })), (id) => act.updateDraft(msgId, { payload: { ...draft.payload, userId: id } }), p.userId); }} /> : null}
      {draft.kind === 'credit' ? (
        <>
          <Field label="Reason" value={p.reason} onChangeText={(v) => set('reason', v)} />
          <Row between><T>Return units to stock</T><Toggle label="Return units to stock" value={p.stockEffect} onChange={(v) => set('stockEffect', v)} /></Row>
        </>
      ) : null}
      {draft.kind === 'reminder' ? <Field label="Message" value={p.message} onChangeText={(v) => set('message', v)} multiline /> : null}
      {draft.kind === 'report' ? <View style={{ gap: 6 }}><T v="caption" muted>Format</T><Chips bleed={false} value={p.format} onChange={(v) => set('format', v)} options={['PDF', 'Excel'] as const} /></View> : null}
      <Button title="Save changes" onPress={save} />
    </View>
  );
}

/* ───────── action preview card: nothing runs until Confirm ───────── */
export function ActionCard({ msg }: { msg: ChatMsg }) {
  const t = useTheme();
  const s = useApp();
  const d = msg.draft as ActionDraft;
  const f = draftFields(s, d);
  const pending = d.status === 'pending';
  const confirmIt = () => { haptic('success'); execute(msg.id, getState().chat.find((m) => m.id === msg.id)!.draft!); };
  const review = () => openSheet(`Review ${d.title.toLowerCase()}`, (close) => {
    const live = getState().chat.find((m) => m.id === msg.id)!.draft!;
    const x = draftFields(getState(), live);
    return (
      <View style={{ gap: 10 }}>
        {x.rows.map(([k, v]) => <KV key={k} k={k} v={v} />)}
        {x.total ? <KV k={x.total[0]} v={x.total[1]} strong /> : null}
        {x.preview ? <View style={{ backgroundColor: t.surface, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: t.line }}><T v="small">{x.preview}</T></View> : null}
        <Button title="Confirm" icon={Check} onPress={() => { close(); confirmIt(); }} />
      </View>
    );
  });
  return (
    <Animated.View entering={FadeInDown.springify().damping(18)}>
    <View style={{ borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: d.status === 'cancelled' ? t.line : t.accent, backgroundColor: t.surface, opacity: d.status === 'cancelled' ? 0.6 : 1 }}>
      <Row between style={{ backgroundColor: t.ink, paddingHorizontal: 15, paddingVertical: 12 }}>
        <View><T v="overline" color="#BCD8F0">Action preview</T><T v="heading" color={t.onInk}>{d.title}</T></View>
        <Pill label={pending ? 'Awaiting you' : d.status === 'confirmed' ? 'Confirmed' : 'Cancelled'} tone={pending ? 'warn' : d.status === 'confirmed' ? 'good' : 'neutral'} />
      </Row>
      <View style={{ padding: 15, gap: 2 }}>
        {f.rows.map(([k, v]) => <KV key={k} k={k} v={v} />)}
        {f.preview ? <View style={{ backgroundColor: t.surfaceAlt, borderRadius: 12, padding: 11, marginTop: 6 }}><T v="small" numberOfLines={5}>{f.preview}</T></View> : null}
        {f.total ? (
          <Row between style={{ borderTopWidth: 1, borderColor: t.line, marginTop: 8, paddingTop: 8 }}><T v="strong">{f.total[0]}</T><T v="figure">{f.total[1]}</T></Row>
        ) : null}
        {pending ? (
          <View style={{ gap: 8, marginTop: 12 }}>
            <Row gap={8}>
              <Button small flex kind="secondary" icon={Eye} title="Review" onPress={review} />
              <Button small flex kind="secondary" icon={Pencil} title="Edit" onPress={() => openSheet(`Edit ${d.title.toLowerCase()}`, (close) => <EditDraft msgId={msg.id} close={close} />)} />
            </Row>
            <Row gap={8}>
              <Button small flex kind="ghost" icon={X} title="Cancel" onPress={() => { act.updateDraft(msg.id, { status: 'cancelled' }); toast('Cancelled. Nothing was changed.'); }} />
              <Button small flex icon={Check} title="Confirm" onPress={confirmIt} style={{ flex: 2 }} />
            </Row>
          </View>
        ) : d.resultRoute ? <Button small kind="secondary" icon={ArrowRight} title="Open result" onPress={() => go(d.resultRoute!)} style={{ marginTop: 10 }} /> : null}
      </View>
    </View>
    </Animated.View>
  );
}

/* ───────── thinking indicator ───────── */
function Dot({ i }: { i: number }) {
  const t = useTheme();
  const v = useSharedValue(0.25);
  useEffect(() => { v.value = withDelay(i * 140, withRepeat(withSequence(withTiming(1, { duration: 320 }), withTiming(0.25, { duration: 320 })), -1)); }, [i, v]);
  const a = useAnimatedStyle(() => ({ opacity: v.value }));
  return <Animated.View style={[{ width: 6, height: 6, borderRadius: 3, backgroundColor: t.accent }, a]} />;
}
export const Thinking = () => (
  <Animated.View entering={FadeIn}><Row gap={10}><Orb size={34} state="thinking" /><Row gap={4}>{[0, 1, 2].map((i) => <Dot key={i} i={i} />)}</Row></Row></Animated.View>
);

/* ───────── voice ───────── */
const SAMPLES = [
  'Create a proforma invoice for ABC Trading for 100 units',
  'Which clients have overdue payments?',
  'Tell Rahul to follow up with ABC Trading tomorrow',
  'Send an arrival notification to the buyer',
];
let sample = 0;

function Wave({ i, active }: { i: number; active: boolean }) {
  const h = useSharedValue(5);
  useEffect(() => {
    h.value = active ? withDelay((i % 7) * 60, withRepeat(withSequence(withTiming(10 + ((i * 13) % 26), { duration: 240 }), withTiming(5, { duration: 260 })), -1, true)) : withTiming(5);
  }, [active, i, h]);
  const a = useAnimatedStyle(() => ({ height: h.value }));
  return <Animated.View style={[{ width: 3, borderRadius: 2, backgroundColor: '#BCD8F0' }, a]} />;
}

function Voice({ onSend, close }: { onSend: (text: string) => void; close: () => void }) {
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<'listening' | 'review'>('listening');
  const [real, setReal] = useState(false);
  const stopRef = useRef<() => void>(() => {});
  const [run, setRun] = useState(0);

  useEffect(() => {
    setText('');
    setPhase('listening');
    haptic('select');
    let timer: ReturnType<typeof setInterval> | undefined;
    let wait: ReturnType<typeof setTimeout> | undefined;
    let alive = true;
    const simulate = () => {
      setReal(false);
      const words = SAMPLES[sample++ % SAMPLES.length].split(' ');
      let i = 0;
      wait = setTimeout(() => {
        timer = setInterval(() => {
          i += 1;
          setText(words.slice(0, i).join(' '));
          if (i >= words.length) { clearInterval(timer); setPhase('review'); }
        }, 210);
      }, 600);
      stopRef.current = () => { clearTimeout(wait); clearInterval(timer); setText(words.join(' ')); setPhase('review'); };
    };
    // Real speech-to-text where the browser provides it; otherwise a labelled simulation.
    const Recognition = Platform.OS === 'web' ? ((globalThis as any).SpeechRecognition ?? (globalThis as any).webkitSpeechRecognition) : undefined;
    let rec: any;
    if (Recognition) {
      let heard = false;
      rec = new Recognition();
      rec.lang = 'en-GB';
      rec.interimResults = true;
      rec.onresult = (e: any) => { heard = true; setReal(true); setText(Array.from(e.results as ArrayLike<any>).map((r) => r[0].transcript).join(' ')); };
      rec.onend = () => { if (!alive) return; if (heard) setPhase('review'); else simulate(); };
      rec.onerror = () => {};
      stopRef.current = () => rec.stop();
      try { rec.start(); setReal(true); } catch { simulate(); }
    } else simulate();
    return () => { alive = false; clearTimeout(wait); clearInterval(timer); rec?.abort?.(); };
  }, [run]);

  return (
    <View style={{ gap: 16 }}>
      <View style={{ backgroundColor: '#0B111E', borderRadius: 22, padding: 20, alignItems: 'center', gap: 14 }}>
        <Orb size={150} state={phase === 'listening' ? 'listening' : 'idle'} />
        <Row gap={3} style={{ height: 40 }}>{Array.from({ length: 29 }, (_, i) => <Wave key={i} i={i} active={phase === 'listening'} />)}</Row>
        <T v="overline" color="#BCD8F0">{phase === 'listening' ? 'Listening · recording' : 'Transcription'}</T>
        <T v="title" color="#FFFFFF" center style={{ fontSize: 22, lineHeight: 28, minHeight: 56 }}>{text ? `“${text}”` : 'Speak now…'}</T>
        <T v="caption" color="#7E879C">{real ? 'Using this device’s speech recognition' : 'Simulated voice input with a sample command'}</T>
      </View>
      {phase === 'listening' ? (
        <Button icon={Square} title="Stop recording" onPress={() => stopRef.current()} />
      ) : (
        <Row gap={10}>
          <Button flex kind="secondary" icon={Mic} title="Try again" onPress={() => setRun((r) => r + 1)} />
          <Button flex icon={Check} title="Send" disabled={!text} onPress={() => { close(); onSend(text); }} />
        </Row>
      )}
    </View>
  );
}
export const openVoice = (onSend: (text: string) => void) => openSheet('Voice command', (close) => <Voice onSend={onSend} close={close} />);

export { money, partyName };
