import { Redirect } from 'expo-router';
import React from 'react';

/** Purchases lives in Documents now, as the Buying view. The price check keeps its own page. */
export default function Purchases() {
  return <Redirect href="/documents?lens=purchases" />;
}
