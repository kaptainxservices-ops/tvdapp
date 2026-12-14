/** Wraps sensitive client details. Employees see a lock until the owner opens a window, then tap to reveal (logged). */
import { Eye, Lock, Send } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';

import type { PrivacyField } from '@/data/types';
import { ago } from '@/lib/format';
import { isMasked, PRIVACY_FIELDS, revealGrant } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { useTheme } from '@/theme';
import { Button, Card, Chips, Field, IconBadge, Pill, Row, T } from './core';
import { CheckRow } from './common';
import { openSheet, toast } from './overlay';

export function Countdown({ until }: { until: number }) {
  const t = useTheme();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);
  const left = Math.max(0, Math.floor((until - now) / 1000));
  const d = Math.floor(left / 86400);
  const clock = `${String(Math.floor((left % 86400) / 3600)).padStart(2, '0')}:${String(Math.floor(left / 60) % 60).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
  return <T v="strong" color={left < 900 ? t.warn : t.text} style={{ fontVariant: ['tabular-nums'] }}>{left ? `${d ? `${d}d ` : ''}${clock}` : 'Closed'}</T>;
}

function RequestSheet({ clientId, first, close }: { clientId: string; first: PrivacyField; close: () => void }) {
  const s = useApp();
  const [fields, setFields] = useState<PrivacyField[]>([first]);
  const [hours, setHours] = useState('4');
  const [reason, setReason] = useState('');
  const max = s.settings.privacy.maxHours;
  const ok = fields.length > 0 && (!s.settings.privacy.requireReason || reason.trim().length >= 3);
  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 6 }}>
        <T v="overline" muted>What you need to see</T>
        {PRIVACY_FIELDS.map((f) => <CheckRow key={f.key} label={f.label} sub={f.sub} on={fields.includes(f.key)} onPress={() => setFields(fields.includes(f.key) ? fields.filter((x) => x !== f.key) : [...fields, f.key])} />)}
      </View>
      <View style={{ gap: 6 }}>
        <T v="overline" muted>For how long</T>
        <Chips bleed={false} value={hours} onChange={setHours} options={[{ key: '1', label: '1 hour' }, { key: '4', label: '4 hours' }, { key: '24', label: '1 day' }].filter((o) => Number(o.key) <= max)} />
      </View>
      <Field label={s.settings.privacy.requireReason ? 'Why do you need it? (required)' : 'Why do you need it?'} value={reason} onChangeText={setReason} placeholder="e.g. calling them about the open invoice" />
      <Button icon={Send} title="Send request" disabled={!ok} onPress={() => { act.requestAccess(clientId, fields, reason.trim(), Number(hours)); close(); toast('Request sent to the owner'); }} />
    </View>
  );
}

export function Protected({ clientId, field, children, compact }: { clientId: string; field: PrivacyField; children: React.ReactNode; compact?: boolean }) {
  const s = useApp();
  const t = useTheme();
  const [shown, setShown] = useState(false);
  if (s.role !== 'employee' || !s.settings.privacy.mask[field]) return <>{children}</>;
  const meta = PRIVACY_FIELDS.find((f) => f.key === field)!;

  if (isMasked(s, clientId, field)) {
    const asked = s.accessRequests.some((r) => r.clientId === clientId && r.status === 'pending' && r.fields.includes(field));
    return (
      <Card style={{ gap: 10 }}>
        <Row gap={12}>
          <IconBadge icon={Lock} tone="neutral" />
          <View style={{ flex: 1 }}><T v="strong">{meta.label} are private</T>{compact ? null : <T v="caption" faint>{meta.sub}. Shown only when the owner allows it, for a limited time.</T>}</View>
        </Row>
        {asked ? <Pill label="Request sent. Waiting for the owner." tone="info" /> : <Button small kind="secondary" title="Ask for access" onPress={() => openSheet('Ask for access', (close) => <RequestSheet clientId={clientId} first={field} close={close} />, 'The owner decides and sets the time limit')} />}
      </Card>
    );
  }

  const g = revealGrant(s, clientId, field)!;
  if (!shown) {
    return (
      <Card onPress={() => { act.logReveal(clientId, field); setShown(true); }} label={`Reveal ${meta.label}`} style={{ gap: 6 }}>
        <Row gap={12}>
          <IconBadge icon={Eye} tone="accent" />
          <View style={{ flex: 1 }}><T v="strong">Tap to reveal {meta.label.toLowerCase()}</T><T v="caption" faint>Access closes {ago(new Date(g.until).toISOString())}. Viewing is recorded.</T></View>
        </Row>
      </Card>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      {children}
      <Row gap={6}><Eye size={12} color={t.text3} /><T v="caption" faint style={{ flex: 1 }}>Visible for</T><Countdown until={g.until} /></Row>
    </View>
  );
}
