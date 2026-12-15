import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { useTheme } from '@/theme';
import { GrainLayer } from './core';

/** Warm off-white canvas with three soft colour blooms, like light falling on paper. */
export function Backdrop() {
  const t = useTheme();
  const [peach, lime, mint] = t.blobs;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={t.gradient as unknown as [string, string, ...string[]]} locations={[0, 0.4, 0.75, 1]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
      <Svg width="100%" height="100%" viewBox="0 0 400 900" preserveAspectRatio="xMidYMid slice" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="bPeach" cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor={peach} /><Stop offset="1" stopColor={peach} stopOpacity={0} /></RadialGradient>
          <RadialGradient id="bLime" cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor={lime} /><Stop offset="1" stopColor={lime} stopOpacity={0} /></RadialGradient>
          <RadialGradient id="bMint" cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor={mint} /><Stop offset="1" stopColor={mint} stopOpacity={0} /></RadialGradient>
        </Defs>
        <Circle cx="360" cy="40" r="230" fill="url(#bPeach)" />
        <Circle cx="30" cy="430" r="210" fill="url(#bLime)" />
        <Circle cx="380" cy="800" r="250" fill="url(#bMint)" />
      </Svg>
      {t.dark ? null : <GrainLayer opacity={0.22} />}
    </View>
  );
}
