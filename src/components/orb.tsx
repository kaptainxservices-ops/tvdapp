/**
 * The assistant's identity, in the spirit of Siri: a dark glass sphere with soft, glowing colour
 * blobs drifting through it and a bright core. Listening and thinking change the tempo and breath.
 */
import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

export type OrbState = 'idle' | 'listening' | 'thinking';

function Spin({ size, duration, reverse, children }: { size: number; duration: number; reverse?: boolean; children: React.ReactNode }) {
  const r = useSharedValue(0);
  useEffect(() => {
    r.value = 0;
    r.value = withRepeat(withTiming(reverse ? -360 : 360, { duration, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(r);
  }, [duration, reverse, r]);
  const a = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return <Animated.View style={[{ position: 'absolute', width: size, height: size }, a]}>{children}</Animated.View>;
}

/** One soft blob: a radial gradient disc placed off-centre so spinning the layer sweeps it round. */
function Blob({ size, id, color, dx, dy, r, opacity = 1 }: { size: number; id: string; color: string; dx: number; dy: number; r: number; opacity?: number }) {
  const c = size / 2;
  return (
    <Svg width={size} height={size} style={{ position: 'absolute' }}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={color} stopOpacity={opacity} />
          <Stop offset="0.55" stopColor={color} stopOpacity={opacity * 0.55} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={c + dx * size} cy={c + dy * size} r={r * size} fill={`url(#${id})`} />
    </Svg>
  );
}

export function Orb({ size = 200, state = 'idle' }: { size?: number; state?: OrbState }) {
  const speed = state === 'thinking' ? 0.3 : state === 'listening' ? 0.55 : 1;
  const breath = useSharedValue(1);
  useEffect(() => {
    const d = state === 'listening' ? 480 : state === 'thinking' ? 700 : 2200;
    const amp = state === 'listening' ? 1.14 : state === 'thinking' ? 1.08 : 1.04;
    breath.value = withRepeat(withSequence(withTiming(amp, { duration: d, easing: Easing.inOut(Easing.quad) }), withTiming(0.96, { duration: d, easing: Easing.inOut(Easing.quad) })), -1, true);
    return () => cancelAnimation(breath);
  }, [state, breath]);
  const pulse = useAnimatedStyle(() => ({ transform: [{ scale: breath.value }] }));
  const id = `o${Math.round(size)}${state}`;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={`Assistant is ${state}`}>
      <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: '#07070D', borderWidth: Math.max(1, size * 0.012), borderColor: 'rgba(255,255,255,0.28)' }}>
        <Animated.View style={[{ width: size, height: size }, pulse]}>
          <Spin size={size} duration={9000 * speed}>
            <Blob size={size} id={`${id}a`} color="#FF2D9B" dx={-0.17} dy={-0.08} r={0.42} />
            <Blob size={size} id={`${id}b`} color="#2F7BFF" dx={0.18} dy={0.1} r={0.44} />
          </Spin>
          <Spin size={size} duration={13000 * speed} reverse>
            <Blob size={size} id={`${id}c`} color="#19E3FF" dx={0.06} dy={-0.2} r={0.36} opacity={0.95} />
            <Blob size={size} id={`${id}d`} color="#9B5BFF" dx={-0.08} dy={0.2} r={0.38} />
          </Spin>
          <Spin size={size} duration={7000 * speed}>
            <Blob size={size} id={`${id}e`} color="#FFB13B" dx={0.14} dy={-0.14} r={0.24} opacity={0.8} />
          </Spin>
          <Blob size={size} id={`${id}f`} color="#FFFFFF" dx={0} dy={0} r={0.3} opacity={0.95} />
        </Animated.View>
        <Svg width={size} height={size} style={{ position: 'absolute' }} pointerEvents="none">
          <Defs>
            <RadialGradient id={`${id}g`} cx="35%" cy="22%" r="55%">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.38} />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id}g)`} />
        </Svg>
      </View>
    </View>
  );
}
