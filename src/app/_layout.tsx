import { Inter_300Light, Inter_300Light_Italic, Inter_400Regular, Inter_400Regular_Italic, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { useFonts } from 'expo-font';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useIsDesktop } from '@/components/desktop/airport-types';
import { AiButton, BottomNav } from '@/components/bottom-nav';
import { LockScreen } from '@/components/lock';
import { OverlayHost } from '@/components/overlay';
import { hydrate, useApp, useHydrated } from '@/store/store';
import { WebShell } from '@/web/shell';
import { AppThemeProvider, useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

// On the website the web shell (src/web/shell.tsx) paints the background, so navigation containers paint nothing themselves.
// The older airport-style desktop frame is kept in src/components/desktop/ in case it is wanted again.
const SEE_THROUGH = { ...DarkTheme, colors: { ...DarkTheme.colors, background: 'transparent', card: 'transparent' } };

function Root() {
  const t = useTheme();
  const signedIn = useApp().signedIn;
  const desktop = useIsDesktop();
  const stack = (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: desktop ? 'transparent' : t.bg }, animation: desktop ? 'fade' : 'slide_from_right' }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="deal/new" options={{ presentation: 'modal', animation: desktop ? 'fade' : 'slide_from_bottom' }} />
      <Stack.Screen name="po/new" options={{ presentation: 'modal', animation: desktop ? 'fade' : 'slide_from_bottom' }} />
      <Stack.Screen name="pi/new" options={{ presentation: 'modal', animation: desktop ? 'fade' : 'slide_from_bottom' }} />
      <Stack.Screen name="doc/[id]" options={{ animation: desktop ? 'fade' : 'fade_from_bottom' }} />
    </Stack>
  );
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <StatusBar style={t.dark || !signedIn ? 'light' : 'dark'} />
      {desktop ? <ThemeProvider value={SEE_THROUGH}><WebShell>{stack}</WebShell></ThemeProvider> : stack}
      {desktop ? null : <BottomNav />}
      {desktop ? null : <AiButton />}
      {signedIn ? null : <LockScreen />}
      <OverlayHost />
    </View>
  );
}

function Themed() {
  const mode = useApp().settings.theme;
  return <AppThemeProvider mode={mode}><Root /></AppThemeProvider>;
}

export default function Layout() {
  const [fontsLoaded, fontError] = useFonts({ Inter_300Light, Inter_300Light_Italic, Inter_400Regular, Inter_400Regular_Italic, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  const hydrated = useHydrated();
  useEffect(() => { hydrate(); }, []);
  const ready = (fontsLoaded || !!fontError) && hydrated;
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}); }, [ready]);
  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Themed />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
