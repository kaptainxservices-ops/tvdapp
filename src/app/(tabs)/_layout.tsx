import { Tabs } from 'expo-router/js-tabs';
import React from 'react';

/** The tab screens. Their bar is drawn once for the whole app (components/bottom-nav), so it stays on every page. */
export default function TabsLayout() {
  return (
    <Tabs tabBar={() => null} backBehavior="history" screenOptions={{ headerShown: false, animation: 'fade', sceneStyle: { backgroundColor: 'transparent' } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="deals" />
      <Tabs.Screen name="ai" />
      <Tabs.Screen name="inventory" />
      <Tabs.Screen name="finance" />
    </Tabs>
  );
}
