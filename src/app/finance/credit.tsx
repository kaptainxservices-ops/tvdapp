import { Redirect } from 'expo-router';
import React from 'react';

/** Client credit now lives with the clients themselves: same list, with the risk bands built in. */
export default function Credit() {
  return <Redirect href="/clients" />;
}
