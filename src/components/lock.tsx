/** Simulated sign-in with two-step verification and device approval. */
import { ScanFace, ShieldCheck } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { act } from '@/store/store';
import { font } from '@/theme';
import { haptic, Press, Row, T } from './core';
import { Orb } from './orb';

export function LockScreen() {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<'welcome' | 'code'>('welcome');
  const [code, setCode] = useState('');
  const press = (k: string) => {
    haptic('select');
    const next = k === '⌫' ? code.slice(0, -1) : (code + k).slice(0, 6);
    setCode(next);
    if (next.length === 6) setTimeout(() => act.signIn(), 350);
  };
  return (
    <Animated.View exiting={FadeOut.duration(350)} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: '#0B111E', alignItems: 'center', paddingTop: insets.top + 36, paddingBottom: insets.bottom + 24, paddingHorizontal: 28 }}>
      <View style={{ width: '100%', maxWidth: 420, flex: 1, alignItems: 'center' }}>
        <T v="overline" color="#BCD8F0">TVD Business System</T>
        {step === 'welcome' ? (
          <>
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 28 }}>
              <Orb size={220} />
              <Animated.View entering={FadeInDown.delay(150).duration(500)} style={{ alignItems: 'center', gap: 8 }}>
                <T v="display" color="#FFFFFF" center>Your business,{'\n'}in one place.</T>
                <T color="#9BA4B8" center>TVD Services (UK) Ltd · TVD NL</T>
              </Animated.View>
            </View>
            <Press onPress={() => setStep('code')} accessibilityLabel="Sign in"
              style={{ alignSelf: 'stretch', height: 54, borderRadius: 16, backgroundColor: '#EDE6D6', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <ScanFace size={20} color="#14151F" />
              <T v="strong" color="#14151F">Sign in with Face ID</T>
            </Press>
            <T v="caption" color="#6F7891" style={{ marginTop: 12 }}>Prototype with sample data · no real accounts</T>
          </>
        ) : (
          <Animated.View entering={FadeIn} style={{ flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'space-between', paddingTop: 36 }}>
            <View style={{ alignItems: 'center', gap: 14 }}>
              <ShieldCheck size={30} color="#BCD8F0" />
              <T v="title" color="#FFFFFF">Two-step verification</T>
              <T v="small" color="#9BA4B8" center>Approved device · enter any 6 digits to continue</T>
              <Row gap={12} style={{ marginTop: 12 }}>
                {Array.from({ length: 6 }, (_, i) => <View key={i} style={{ width: 13, height: 13, borderRadius: 7, backgroundColor: i < code.length ? '#BCD8F0' : 'transparent', borderWidth: 1.5, borderColor: '#BCD8F0' }} />)}
              </Row>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: 282, rowGap: 14, columnGap: 18 }}>
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k, i) => (
                <Pressable key={i} disabled={!k} accessibilityRole="button" accessibilityLabel={k === '⌫' ? 'Delete' : k} onPress={() => press(k)}
                  style={({ pressed }) => ({ width: 82, height: 66, borderRadius: 33, alignItems: 'center', justifyContent: 'center', backgroundColor: k ? (pressed ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.06)') : 'transparent' })}>
                  <T color="#FFFFFF" style={{ fontFamily: font.serif, fontSize: 30, lineHeight: 36 }}>{k}</T>
                </Pressable>
              ))}
            </View>
            <Pressable onPress={() => act.signIn()} accessibilityRole="button" hitSlop={12}><T v="small" color="#BCD8F0">Use demo code</T></Pressable>
          </Animated.View>
        )}
      </View>
    </Animated.View>
  );
}
