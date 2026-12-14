import { Redirect } from 'expo-router';
import React from 'react';

/** Sales lives in Documents now, as the Selling view: same lists, same actions, one place. */
export default function Sales() {
  return <Redirect href="/documents?lens=sales" />;
}
