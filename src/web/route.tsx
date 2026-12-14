/** Picks the website page on a laptop and the phone screen everywhere else, for one route. */
import React, { type ComponentType } from 'react';

import { useIsDesktop } from '@/components/desktop/airport-types';

export function withWeb<P extends object>(Mobile: ComponentType<P>, Web: ComponentType<P>) {
  return function Route(props: P) {
    return useIsDesktop() ? <Web {...props} /> : <Mobile {...props} />;
  };
}
