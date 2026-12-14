import { useLocalSearchParams } from 'expo-router';
import React from 'react';

import { ClientDirectory } from '@/components/clients';
import { Screen } from '@/components/screen';
import WebClients from '@/web/pages/clients';
import { withWeb } from '@/web/route';

function MobileClients() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  return <Screen title="Clients & suppliers" eyebrow="Privacy by default"><ClientDirectory initial={kind === 'supplier' ? 'suppliers' : 'clients'} /></Screen>;
}

export default withWeb(MobileClients, WebClients);
