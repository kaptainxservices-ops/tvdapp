import { useLocalSearchParams, router } from 'expo-router';
import { AlertTriangle, ArrowUp, ChevronLeft, BarChart3, ChevronRight, Ellipsis, FilePlus2, History, Lightbulb, Mic, RotateCcw, Send, ShoppingCart, Sparkles, TrendingDown, Trophy, type LucideIcon } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { toTab, useNavSpace } from '@/components/bottom-nav';

import { ask, briefing, respond } from '@/ai/engine';
import { ActionCard, openVoice, ResponseBlock, Thinking } from '@/components/assistant';
import { go } from '@/components/common';
import { Button, haptic, Press, Row, T } from '@/components/core';
import { Orb } from '@/components/orb';
import { confirm, openSheet, pick, toast } from '@/components/overlay';
import { IconButton, Screen } from '@/components/screen';
import { TaskList } from '@/components/tasks';
import { ago, compact, TODAY } from '@/lib/format';
import { canApprove, dealTitle, me, overdueDocs, sumOutstanding, visibleDocs } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { AppThemeProvider, font, useTheme } from '@/theme';
import { Group, ListRow, Section } from '@/components/core';
import { DealRow, DocRow } from '@/components/common';

const SUGGESTIONS = [
  'What were our total sales this month?',
  'Which clients have overdue payments?',
  'Create a PI for ABC Trading for 100 units',
  'Which supplier offers the best historical pricing?',
  'Compare TVD UK and TVD NL',
  'Which clients have the highest dependency risk?',
  'Draft a purchase order for the latest supplier deal',
  'Which employees performed best this month?',
  'Which products are selling slowly?',
  'What is the total outstanding amount for TVD UK?',
  'Show me all outstanding payments from UK clients',
  "Generate this month's sales report",
  'Send an arrival notification to the buyer',
  'Tell Rahul to follow up with ABC Trading tomorrow',
  'Ask the purchase team to check the latest supplier prices',
  'Assign Sahara Connect to Dhruv',
  'Send a reminder to everyone with pending approvals',
  'Show me the performance of the sales team',
  'Prepare a credit note for ABC Trading',
  'Compare the last three purchases of the A56',
  'Find suppliers who offered the A56 at a lower price',
];

/* The assistant lives in a black room in both themes, like a voice assistant does. */
const NIGHT = '#000000';
const GLASS = 'rgba(255,255,255,0.055)';
const EDGE = 'rgba(255,255,255,0.09)';
const DIM = 'rgba(255,255,255,0.56)';

const ASK: { icon: LucideIcon; q: string; c: [string, string] }[] = [
  { icon: BarChart3, q: 'What were our total sales this month?', c: ['#2F7BFF', '#19E3FF'] },
  { icon: AlertTriangle, q: 'Which clients have overdue payments?', c: ['#FF2D9B', '#FF8A5B'] },
  { icon: Trophy, q: 'Which employees performed best this month?', c: ['#FFB13B', '#FFD98A'] },
  { icon: TrendingDown, q: 'Which products are selling slowly?', c: ['#9B5BFF', '#C89BFF'] },
];
const DO: { icon: LucideIcon; q: string }[] = [
  { icon: FilePlus2, q: 'Create a PI for ABC Trading for 100 units' },
  { icon: Send, q: 'Tell Rahul to follow up with ABC Trading tomorrow' },
  { icon: ShoppingCart, q: 'Draft a purchase order for the latest supplier deal' },
];

/** Soft colour cloud behind the orb. */
function Aura({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} style={{ position: 'absolute' }} pointerEvents="none">
      <Defs>
        <RadialGradient id="auraA" cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor="#9B5BFF" stopOpacity={0.45} /><Stop offset="1" stopColor="#9B5BFF" stopOpacity={0} /></RadialGradient>
        <RadialGradient id="auraB" cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor="#19E3FF" stopOpacity={0.3} /><Stop offset="1" stopColor="#19E3FF" stopOpacity={0} /></RadialGradient>
        <RadialGradient id="auraC" cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor="#FF2D9B" stopOpacity={0.22} /><Stop offset="1" stopColor="#FF2D9B" stopOpacity={0} /></RadialGradient>
      </Defs>
      <Circle cx={size * 0.44} cy={size * 0.47} r={size * 0.4} fill="url(#auraA)" />
      <Circle cx={size * 0.58} cy={size * 0.5} r={size * 0.36} fill="url(#auraB)" />
      <Circle cx={size * 0.5} cy={size * 0.6} r={size * 0.32} fill="url(#auraC)" />
    </Svg>
  );
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

function Assistant() {
  const t = useTheme();
  const s = useApp();
  const insets = useSafeAreaInsets();
  const nav = useNavSpace();
  const { q } = useLocalSearchParams<{ q?: string }>();
  const [text, setText] = useState('');
  const [thinking, setThinking] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const handled = useRef<string | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const empty = s.chat.length === 0;
  const brief = briefing(s);

  const send = useCallback((value: string, voice = false) => {
    const v = value.trim();
    if (!v) return;
    haptic();
    ask(v, voice);
    setText('');
    setThinking(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { respond(v); setThinking(false); haptic('select'); }, 850);
  }, []);

  useEffect(() => {
    if (q && handled.current !== q) { handled.current = q; send(q); router.setParams({ q: '' }); }
    if (!q) handled.current = undefined;
  }, [q, send]);

  const last = s.chat[s.chat.length - 1];
  useEffect(() => {
    if (!last) return;
    const x = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 250);
    return () => clearTimeout(x);
  }, [last?.id, thinking]);

  const history = () => openSheet('Chat history', (close) => {
    const asked = s.chat.filter((m) => m.from === 'user').slice(-12).reverse();
    return (
      <View style={{ gap: 10 }}>
        {asked.length ? <Group>{asked.map((m) => <ListRow key={m.id} title={m.text} sub={ago(m.at)} onPress={() => { close(); send(m.text); }} />)}</Group> : <T muted>No conversations yet.</T>}
        {asked.length ? <Button kind="danger" icon={RotateCcw} title="Clear history" onPress={() => { close(); confirm({ title: 'Clear chat history?', message: 'Saved records are not affected.', danger: true, confirm: 'Clear', onConfirm: () => { act.clearChat(); toast('History cleared'); } }); }} /> : null}
      </View>
    );
  }, 'Tap a question to ask it again');

  return (
    <View style={{ flex: 1, backgroundColor: NIGHT, alignItems: 'center' }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, width: '100%', maxWidth: 520 }}>
        <Row between style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 10, borderBottomWidth: empty ? 0 : 1, borderColor: EDGE, backgroundColor: NIGHT }}>
          <Row gap={10} style={{ flex: 1, minWidth: 0 }}>
            <IconButton onInk icon={ChevronLeft} label="Back" onPress={() => (router.canGoBack() ? router.back() : toTab('/'))} />
            <Orb size={30} state={thinking ? 'thinking' : 'idle'} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T numberOfLines={1} color="#FFFFFF" style={{ fontFamily: font.semibold, fontSize: 17, lineHeight: 21, letterSpacing: -0.3 }}>Assistant</T>
              <T v="caption" numberOfLines={1} color={DIM}>Private · you confirm every action</T>
            </View>
          </Row>
          <IconButton onInk icon={Ellipsis} label="Assistant menu: history, memory, insights" onPress={() => pick('Assistant', [
            { key: 'history', title: 'Chat history', sub: 'Earlier conversations' },
            { key: 'memory', title: 'What it remembers', sub: 'Facts and preferences it uses' },
            { key: 'insights', title: 'Insights', sub: 'Patterns found in your data' },
          ], (k) => (k === 'history' ? history() : go(k === 'memory' ? '/ai/memory' : '/ai/insights')))} />
        </Row>

        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: empty ? 0 : 16, paddingTop: empty ? 0 : 16, gap: 16, paddingBottom: 24 }}>
          {empty ? (
            <View style={{ paddingHorizontal: 16, gap: 22 }}>
              {/* orb in its aura, then the greeting */}
              <View style={{ alignItems: 'center', paddingTop: 4 }}>
                <View style={{ width: 300, height: 250, alignItems: 'center', justifyContent: 'center' }}>
                  <Aura size={300} />
                  <Animated.View entering={ZoomIn.duration(700)}><Orb size={168} /></Animated.View>
                </View>
                <Animated.View entering={FadeInUp.delay(150)} style={{ alignItems: 'center', gap: 4, marginTop: -6 }}>
                  <T v="caption" color={DIM} style={{ letterSpacing: 1.6, fontFamily: font.medium }}>{`${DAYS[TODAY.getUTCDay()]} ${TODAY.getUTCDate()} ${MONTHS[TODAY.getUTCMonth()]}`.toUpperCase()}</T>
                  <T center color="#FFFFFF" style={{ fontFamily: font.light, fontSize: 32, lineHeight: 38, letterSpacing: -1.2 }}>{greeting()}, <T color="#FFFFFF" style={{ fontFamily: font.semibold, fontSize: 32, lineHeight: 38, letterSpacing: -1.2 }}>{me(s).name.split(' ')[0]}</T></T>
                  <T v="small" color={DIM} center>{brief.overdue.length + brief.pending.length + brief.opportunities.length ? 'Here is what needs you today.' : 'All clear. Ask me anything.'}</T>
                </Animated.View>
              </View>

              {/* today at a glance: each tile asks the question for you */}
              <Row gap={9}>
                {[
                  { label: 'Overdue', value: compact(sumOutstanding(overdueDocs(s, 'ALL'))), sub: `${brief.overdue.length} clients`, dot: '#FF7A6E', prompt: 'Which clients have overdue payments?' },
                  { label: 'To approve', value: String(brief.pending.length), sub: brief.pending.length === 1 ? 'deal' : 'deals', dot: '#F2C46D', prompt: 'Show pending approvals' },
                  { label: 'Buy signals', value: String(brief.opportunities.length), sub: 'cheaper stock', dot: '#8EE3B4', prompt: 'Find suppliers who offered the A56 at a lower price' },
                ].map((c, i) => (
                  <Animated.View key={c.label} entering={FadeInDown.delay(220 + i * 70)} style={{ flex: 1 }}>
                    <Press onPress={() => send(c.prompt)} accessibilityLabel={`${c.label} ${c.value}. Ask about it`} style={{ backgroundColor: GLASS, borderRadius: 20, borderWidth: 1, borderColor: EDGE, paddingHorizontal: 12, paddingVertical: 12, gap: 6 }}>
                      <Row gap={6}><View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.dot }} /><T v="caption" color={DIM} numberOfLines={1}>{c.label}</T></Row>
                      <T color="#FFFFFF" numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: font.light, fontSize: 26, lineHeight: 30, letterSpacing: -0.8 }}>{c.value}</T>
                      <T v="caption" color="rgba(255,255,255,0.4)" numberOfLines={1} style={{ fontSize: 11 }}>{c.sub}</T>
                    </Press>
                  </Animated.View>
                ))}
              </Row>

              <Animated.View entering={FadeInDown.delay(420)}>
                <Press onPress={() => send('Give me my briefing')} accessibilityLabel="Give me the full briefing" style={{ height: 52, borderRadius: 26, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <Sparkles size={18} color="#000000" strokeWidth={1.8} />
                  <T color="#000000" style={{ fontFamily: font.semibold, fontSize: 15.5 }}>Give me the full briefing</T>
                </Press>
              </Animated.View>

              {/* questions */}
              <View style={{ gap: 10 }}>
                <T v="caption" color={DIM} style={{ letterSpacing: 1.4, fontFamily: font.medium }}>ASK</T>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                  {ASK.map((a, i) => (
                    <Animated.View key={a.q} entering={FadeInDown.delay(480 + i * 50)} style={{ width: '48.4%' }}>
                      <Press onPress={() => send(a.q)} accessibilityLabel={a.q} style={{ height: 124, backgroundColor: GLASS, borderRadius: 22, borderWidth: 1, borderColor: EDGE, padding: 14, justifyContent: 'space-between' }}>
                        <LinearGradient colors={a.c} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' }}>
                          <View><a.icon size={16} color="#FFFFFF" strokeWidth={2} /></View>
                        </LinearGradient>
                        <T color="#FFFFFF" numberOfLines={3} style={{ fontFamily: font.medium, fontSize: 14, lineHeight: 18.5, letterSpacing: -0.2 }}>{a.q}</T>
                      </Press>
                    </Animated.View>
                  ))}
                </View>
              </View>

              {/* instructions */}
              <View style={{ gap: 10 }}>
                <T v="caption" color={DIM} style={{ letterSpacing: 1.4, fontFamily: font.medium }}>INSTRUCT</T>
                <View style={{ backgroundColor: GLASS, borderRadius: 22, borderWidth: 1, borderColor: EDGE, overflow: 'hidden' }}>
                  {DO.map((d, i) => (
                    <Press key={d.q} scale={0.99} onPress={() => send(d.q)} accessibilityLabel={d.q} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderColor: EDGE }}>
                      <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' }}><d.icon size={16} color="#FFFFFF" strokeWidth={1.7} /></View>
                      <T color="#FFFFFF" numberOfLines={2} style={{ flex: 1, fontSize: 14.5, lineHeight: 19 }}>{d.q}</T>
                      <ChevronRight size={16} color="rgba(255,255,255,0.35)" />
                    </Press>
                  ))}
                </View>
                <Pressable accessibilityRole="button" onPress={() => openSheet('Example commands', (close) => <Group>{SUGGESTIONS.map((p) => <ListRow key={p} title={p} onPress={() => { close(); send(p); }} />)}</Group>)} style={{ alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 14 }}>
                  <T v="small" color={DIM} style={{ fontFamily: font.medium }}>See all {SUGGESTIONS.length} examples</T>
                </Pressable>
              </View>
            </View>
          ) : (
            s.chat.map((m) => m.from === 'user' ? (
              <Animated.View key={m.id} entering={FadeInDown.duration(220)} style={{ alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: '#232327', borderRadius: 20, borderBottomRightRadius: 6, paddingHorizontal: 15, paddingVertical: 10 }}>
                <Row gap={6}>{m.voice ? <Mic size={13} color="#BCD8F0" /> : null}<T color="#FFFFFF" style={{ flexShrink: 1 }}>{m.text}</T></Row>
              </Animated.View>
            ) : (
              <Animated.View key={m.id} entering={FadeInDown.duration(380)} style={{ gap: 10 }}>
                <T style={{ fontFamily: font.regular, fontSize: 16, lineHeight: 24 }}>{m.text}</T>
                {m.block ? <ResponseBlock block={m.block} onPrompt={send} /> : null}
                {m.draft ? <ActionCard msg={m} /> : null}
              </Animated.View>
            ))
          )}
          {thinking ? <View style={{ paddingHorizontal: empty ? 16 : 0 }}><Thinking /></View> : null}
        </ScrollView>

        <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: nav ? nav + 10 : Math.max(insets.bottom, 8), backgroundColor: NIGHT, gap: 8 }}>
          {!empty ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
              {SUGGESTIONS.slice(0, 9).map((p) => <Pressable key={p} accessibilityRole="button" onPress={() => send(p)} style={{ borderWidth: 1, borderColor: EDGE, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: GLASS }}><T v="caption" color="rgba(255,255,255,0.75)">{p}</T></Pressable>)}
            </ScrollView>
          ) : null}
          <LinearGradient colors={['rgba(155,91,255,0.6)', 'rgba(25,227,255,0.45)', 'rgba(255,45,155,0.45)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 29, padding: 1 }}>
            <Row style={{ backgroundColor: '#0E0E11', borderRadius: 28, paddingLeft: 16, padding: 5 }}>
              <TextInput value={text} onChangeText={setText} onSubmitEditing={() => send(text)} returnKeyType="send" placeholder="Ask or instruct…" placeholderTextColor="rgba(255,255,255,0.4)" accessibilityLabel="Message the assistant"
                style={[{ flex: 1, minWidth: 0, color: '#FFFFFF', fontFamily: font.regular, fontSize: 16, height: 42 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
              <Press onPress={() => openVoice((v) => send(v, true))} accessibilityLabel="Voice input" style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' }}><Mic size={20} color="#FFFFFF" /></Press>
              <Press onPress={() => send(text)} disabled={!text.trim()} accessibilityLabel="Send" style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: text.trim() ? '#FFFFFF' : 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' }}><ArrowUp size={20} color={text.trim() ? '#000000' : 'rgba(255,255,255,0.45)'} strokeWidth={2.2} /></Press>
            </Row>
          </LinearGradient>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

function Approvals() {
  const s = useApp();
  const deals = s.deals.filter((d) => d.status === 'pending');
  const docs = visibleDocs(s, 'ALL').filter((d) => d.status === 'pending' || d.status === 'changes');
  return (
    <Screen back={false} tabbed title="Approvals" eyebrow="Admin queue">
      {!canApprove(s) ? <T muted>The owner has not given your role authority to approve.</T> : null}
      <Section title={`Documents · ${docs.length}`}><Group empty="No documents waiting">{docs.map((d) => <DocRow key={d.id} s={s} d={d} />)}</Group></Section>
      <Section title={`Deals · ${deals.length}`}><Group empty="No deals waiting">{deals.map((d) => <DealRow key={d.id} s={s} d={d} />)}</Group></Section>
      <Button kind="secondary" title="Open tasks" onPress={() => go('/tasks')} />
    </Screen>
  );
}

export default function AiTab() {
  const role = useApp().role;
  if (role === 'owner') return <AppThemeProvider mode="dark"><Assistant /></AppThemeProvider>;
  if (role === 'admin') return <Approvals />;
  return <Screen back={false} tabbed title="Your tasks" eyebrow="Instructions and follow-ups"><TaskList /></Screen>;
}
export { dealTitle };
