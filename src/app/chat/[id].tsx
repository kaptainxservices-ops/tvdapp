import { useLocalSearchParams } from 'expo-router';
import { Send } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop } from '@/components/backdrop';
import { useNavSpace } from '@/components/bottom-nav';
import { Avatar, haptic, Row, T } from '@/components/core';
import { IconButton, Restricted } from '@/components/screen';
import { goBack } from '@/components/screen';
import { date, time } from '@/lib/format';
import { act, meId, TEAM, useApp } from '@/store/store';
import { ChannelIcon } from '@/components/people';
import { Radio } from 'lucide-react-native';
import { font, useTheme } from '@/theme';
import { ChevronLeft } from 'lucide-react-native';
import WebMessages from '@/web/pages/messages';
import { withWeb } from '@/web/route';

function MobileThread() {
  const t = useTheme();
  const s = useApp();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [text, setText] = useState('');
  const nav = useNavSpace();
  const scroller = useRef<{ scrollToEnd: (o?: { animated?: boolean }) => void } | null>(null);
  const mine = meId(s);
  const isTeam = id === TEAM;
  const everyone = s.users.filter((u) => u.active);
  const other = isTeam ? { id: TEAM, name: 'Team broadcast', title: `${everyone.length} people · everyone sees this` } : s.users.find((u) => u.id === id);
  const thread = isTeam ? s.dms.filter((m) => m.toId === TEAM) : s.dms.filter((m) => (m.fromId === id && m.toId === mine) || (m.fromId === mine && m.toId === id));
  const unread = thread.filter((m) => (isTeam ? m.fromId !== mine : m.fromId === id) && !m.read).length;
  useEffect(() => { if (unread) (isTeam ? act.readTeam() : act.readThread(id)); }, [unread, id, isTeam]);
  const sender = (fromId: string) => s.users.find((u) => u.id === fromId)?.name ?? 'Teammate';
  useEffect(() => { setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 60); }, [thread.length]);
  if (!other) return <Restricted what="This conversation" />;
  const send = () => { const v = text.trim(); if (!v) return; haptic('select'); if (isTeam) act.postTeam(v); else act.sendDM(other.id, v); setText(''); };
  let lastDay = '';
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, alignItems: 'center' }}>
      <Backdrop />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, width: '100%', maxWidth: 520 }}>
        <Row gap={12} style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 10 }}>
          <IconButton icon={ChevronLeft} onPress={goBack} label="Back" />
          {isTeam ? <ChannelIcon icon={Radio} size={40} /> : <Avatar name={other.name} size={40} />}
          <View style={{ flex: 1 }}><T v="heading" numberOfLines={1}>{other.name}</T><T v="caption" faint>{other.title}</T></View>
        </Row>
        <ScrollView ref={(r) => { scroller.current = r as any; }} contentContainerStyle={{ padding: 16, gap: 8, flexGrow: 1, justifyContent: 'flex-end' }} keyboardShouldPersistTaps="handled">
          {thread.length === 0 ? <T muted center>{isTeam ? 'Post something the whole team should see.' : `Say hello to ${other.name.split(' ')[0]}.`}</T> : null}
          {thread.map((m) => {
            const mineMsg = m.fromId === mine;
            const day = date(m.at);
            const header = day !== lastDay ? day : '';
            lastDay = day;
            return (
              <View key={m.id} style={{ gap: 8 }}>
                {header ? <T v="caption" faint center>{header}</T> : null}
                <Animated.View entering={FadeInDown.duration(220)} style={{ alignSelf: mineMsg ? 'flex-end' : 'flex-start', maxWidth: '80%' }}>
                  {isTeam && !mineMsg ? <T v="caption" faint style={{ marginLeft: 8, marginBottom: 3 }}>{sender(m.fromId)}</T> : null}
                  <View style={{ backgroundColor: mineMsg ? (t.dark ? '#2E4B66' : t.ink) : t.surface, borderWidth: mineMsg ? 0 : 1, borderColor: t.glassBorder, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, borderBottomRightRadius: mineMsg ? 6 : 20, borderBottomLeftRadius: mineMsg ? 20 : 6 }}>
                    <T color={mineMsg ? '#FFFFFF' : undefined}>{m.text}</T>
                  </View>
                  <T v="caption" faint style={{ alignSelf: mineMsg ? 'flex-end' : 'flex-start', marginTop: 2, marginHorizontal: 6 }}>{time(m.at)}</T>
                </Animated.View>
              </View>
            );
          })}
        </ScrollView>
        <Row gap={10} style={{ padding: 12, paddingBottom: nav ? nav + 10 : Math.max(insets.bottom, 12) }}>
          <View style={{ flex: 1, minHeight: 48, borderRadius: 26, backgroundColor: t.surface, borderWidth: 1, borderColor: t.glassBorder, paddingHorizontal: 16, justifyContent: 'center' }}>
            <TextInput value={text} onChangeText={setText} placeholder={isTeam ? 'Message the whole team' : 'Message'} placeholderTextColor={t.text3} onSubmitEditing={send} returnKeyType="send" accessibilityLabel="Message"
              style={[{ color: t.text, fontFamily: font.regular, fontSize: 16, paddingVertical: 10 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]} />
          </View>
          <Pressable onPress={send} accessibilityRole="button" accessibilityLabel="Send message" style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: text.trim() ? t.accent : t.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
            <Send size={20} color={text.trim() ? '#FFFFFF' : t.text3} />
          </Pressable>
        </Row>
      </KeyboardAvoidingView>
    </View>
  );
}

export default withWeb(MobileThread, WebMessages);
