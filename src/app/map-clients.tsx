/**
 * Map clients: who owns which client, and who may see the sensitive details, for how long.
 *
 * Built on least-privilege rules: employees see only their own book, sensitive groups of detail
 * (contacts, payment details, legal papers) stay hidden until the owner opens a time-boxed window,
 * every window ends by itself, can be closed early, and every reveal lands in an audit trail.
 */
import { Clock, Eye, KeyRound, Lock, ShieldCheck, UserCheck, UserPlus, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';

import { CheckRow, go } from '@/components/common';
import { Avatar, Button, Card, Chips, Empty, Field, Group, IconBadge, ListRow, Pill, Press, Row, SearchBar, Section, Segmented, Stat, T, Toggle } from '@/components/core';
import { Select } from '@/components/form';
import { confirm, openSheet, pick, toast } from '@/components/overlay';
import { Countdown } from '@/components/protected';
import { Restricted, Screen } from '@/components/screen';
import type { AccessLog, Grant, Party, PrivacyField } from '@/data/types';
import { ago, compact, dateFull, time } from '@/lib/format';
import { creditRows, grantActive, grantCovers, grantPending, PRIVACY_FIELDS, traders, userById } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { useTheme } from '@/theme';

type Tab = 'mapping' | 'access' | 'requests' | 'audit' | 'rules';
const FIELD_LABEL: Record<PrivacyField, string> = { contacts: 'Contacts', payments: 'Payments', legal: 'Legal' };
const DURATIONS = [{ key: '1', label: '1 hour' }, { key: '4', label: '4 hours' }, { key: '24', label: '1 day' }, { key: '72', label: '3 days' }, { key: '168', label: '1 week' }];
const hoursLabel = (h: number) => (h < 24 ? `${h}h` : h % 24 === 0 ? `${h / 24}d` : `${h}h`);

export const canManageMapping = (s: ReturnType<typeof useApp>) => s.role === 'owner' || (s.role === 'admin' && s.settings.adminPerms['Manage client mapping']);

const scopeText = (s: ReturnType<typeof useApp>, g: Grant) =>
  g.clientIds === 'all' ? 'Every client' : g.clientIds === 'mine' ? 'Their own clients' : g.clientIds.map((c) => s.parties.find((p) => p.id === c)?.name).filter(Boolean).join(', ');

/* ───────── give access ───────── */
function GrantSheet({ close, userId: u0, clientId }: { close: () => void; userId?: string; clientId?: string }) {
  const s = useApp();
  const staff = traders(s);
  const clients = s.parties.filter((p) => p.kind === 'client');
  const [userId, setUser] = useState(u0 ?? staff[0]?.id);
  const [scope, setScope] = useState<'ids' | 'mine' | 'all'>(clientId ? 'ids' : 'mine');
  const [ids, setIds] = useState<string[]>(clientId ? [clientId] : []);
  const [fields, setFields] = useState<PrivacyField[]>(['contacts']);
  const [hours, setHours] = useState('4');
  const [custom, setCustom] = useState('');
  const [startIn, setStartIn] = useState('0');
  const [reason, setReason] = useState('');

  const max = s.settings.privacy.maxHours;
  const h = Math.min(custom ? Number(custom.replace(/\D/g, '')) || 0 : Number(hours), max);
  const startMs = Date.now() + Number(startIn) * 3_600_000;
  const endsAt = new Date(startMs + h * 3_600_000).toISOString();
  const who = userById(s, userId)?.name ?? '';
  const ok = !!userId && h > 0 && (scope !== 'ids' || ids.length > 0) && (!s.settings.privacy.requireReason || reason.trim().length >= 3);
  const toggle = <K,>(list: K[], v: K) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const what = fields.length ? fields.map((f) => FIELD_LABEL[f].toLowerCase()).join(', ') : 'deals only (no sensitive details)';
  const clientsText = scope === 'all' ? 'every client' : scope === 'mine' ? 'their own clients' : `${ids.length} client${ids.length === 1 ? '' : 's'}`;

  return (
    <View style={{ gap: 16 }}>
      <Select label="Employee" value={who} selected={userId} onPick={setUser} items={staff.map((u) => ({ key: u.id, title: u.name, sub: u.title }))} />

      <View style={{ gap: 7 }}>
        <T v="overline" muted>Which clients</T>
        <Segmented value={scope} onChange={setScope} options={[{ key: 'mine', label: 'Their own' }, { key: 'ids', label: 'Chosen' }, { key: 'all', label: 'Whole book' }]} />
        {scope === 'ids' ? (
          <Group empty="No clients">{clients.map((c) => <CheckRow key={c.id} label={c.name} sub={`${c.country} · ${userById(s, c.ownerId)?.name ?? 'Unassigned'}`} on={ids.includes(c.id)} onPress={() => setIds(toggle(ids, c.id))} />)}</Group>
        ) : <T v="caption" faint>{scope === 'all' ? 'Opens every client in the book, including ones mapped to colleagues.' : 'Unlocks hidden details on the clients already mapped to them. They see no one else.'}</T>}
      </View>

      <View style={{ gap: 7 }}>
        <T v="overline" muted>What they can see</T>
        <Group>{PRIVACY_FIELDS.map((f) => <CheckRow key={f.key} label={f.label} sub={f.sub} on={fields.includes(f.key)} onPress={() => setFields(toggle(fields, f.key))} />)}</Group>
        {!fields.length ? <T v="caption" faint>With nothing ticked they can open the client and its deals, but all sensitive details stay hidden.</T> : null}
      </View>

      <View style={{ gap: 7 }}>
        <T v="overline" muted>For how long</T>
        <Chips bleed={false} value={custom ? '' : hours} onChange={(k) => { setHours(k); setCustom(''); }} options={DURATIONS.filter((d) => Number(d.key) <= max)} />
        <Field label={`Or a number of hours (up to ${max})`} keyboardType="number-pad" value={custom} onChangeText={setCustom} placeholder="e.g. 36" />
      </View>

      <View style={{ gap: 7 }}>
        <T v="overline" muted>Starts</T>
        <Chips bleed={false} value={startIn} onChange={setStartIn} options={[{ key: '0', label: 'Now' }, { key: '1', label: 'In 1 hour' }, { key: '4', label: 'In 4 hours' }, { key: '12', label: 'In 12 hours' }]} />
      </View>

      <Field label={s.settings.privacy.requireReason ? 'Reason (required)' : 'Reason (optional)'} value={reason} onChangeText={setReason} placeholder="e.g. covering Rahul's accounts while he is on leave" />

      <Card swatch="slate" style={{ gap: 4 }}>
        <T v="strong">{who} will see {what} for {clientsText}.</T>
        <T v="caption" muted>{Number(startIn) ? `From ${ago(new Date(startMs).toISOString())} until ${ago(endsAt)}.` : `Until ${ago(endsAt)}.`} It closes by itself and you can end it any time.</T>
      </Card>
      <Button icon={KeyRound} title="Give access" disabled={!ok} onPress={() => { act.grantAccess({ userId: userId!, clientIds: scope === 'all' ? 'all' : scope === 'mine' ? 'mine' : ids, hours: h, fields, reason: reason.trim() || undefined, startsInHours: Number(startIn) }); close(); toast(`Access for ${who} is set. It ends in ${hoursLabel(h)}.`); }} />
    </View>
  );
}
export const openGrant = (o: { userId?: string; clientId?: string } = {}) => openSheet('Give access', (close) => <GrantSheet close={close} {...o} />, 'Time-limited. Closes by itself.');

/* ───────── one client ───────── */
function ClientSheet({ client, close }: { client: Party; close: () => void }) {
  const s = useApp();
  const owner = userById(s, client.ownerId);
  const windows = s.grants.filter((g) => (grantActive(g) || grantPending(g)) && g.userId !== client.ownerId && grantCovers(s, g, client.id));
  return (
    <View style={{ gap: 14 }}>
      <Card><ListRow left={<Avatar name={owner?.name ?? '?'} size={38} />} title={owner?.name ?? 'Unassigned'} sub="Owns this client" right={<Button small kind="secondary" title="Reassign" onPress={() => { close(); pick('Assign to', traders(s).map((u) => ({ key: u.id, title: u.name })), (u) => confirm({ title: 'Reassign client?', message: `${client.name} moves to ${userById(s, u)!.name}. ${owner?.name ?? 'The previous owner'} loses access.`, confirm: 'Reassign', onConfirm: () => { act.assignClient(client.id, u); toast('Client reassigned'); } }), client.ownerId); }} />} /></Card>
      <Section title="Who else can see this client">
        <Group empty="Nobody else. Only the owner of the client.">
          {windows.map((g) => <ListRow key={g.id} title={userById(s, g.userId)?.name ?? ''} sub={`${g.fields?.length ? g.fields.map((f) => FIELD_LABEL[f]).join(' · ') : g.fields ? 'Deals only' : 'Everything'}${grantPending(g) ? ' · starts later' : ''}`} right={<Countdown until={g.until} />} />)}
        </Group>
      </Section>
      <Button icon={KeyRound} title="Give someone access" onPress={() => { close(); openGrant({ clientId: client.id }); }} />
      <Button kind="secondary" title="Open client profile" onPress={() => { close(); go(`/client/${client.id}`); }} />
    </View>
  );
}

/* ───────── tabs ───────── */
function Mapping() {
  const s = useApp();
  const t = useTheme();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const credit = new Map(creditRows(s, 'ALL').map((r) => [r.client.id, r]));
  const now = Date.now();
  const leads = s.leads.filter((l) => l.status !== 'mapped');
  const w = q.trim().toLowerCase();
  const staff = traders(s);
  const reach = (c: Party) => new Set(s.grants.filter((g) => grantActive(g) && g.userId !== c.ownerId && (g.clientIds === 'all' || (Array.isArray(g.clientIds) && g.clientIds.includes(c.id)))).map((g) => g.userId)).size;

  return (
    <>
      <SearchBar value={q} onChange={setQ} placeholder="Search a client or an employee" />

      {leads.length ? (
        <Section title={`Waiting to be mapped · ${leads.length}`}>
          {leads.map((l) => (
            <Card key={l.id} style={{ gap: 8 }}>
              <Row between><T v="heading" style={{ flex: 1 }}>{l.name}</T><Pill label={l.status === 'conflict' ? 'Conflict' : 'New lead'} tone={l.status === 'conflict' ? 'bad' : 'warn'} /></Row>
              <T v="small" muted>{l.country} · registered by {userById(s, l.byId)?.name} {ago(l.at)}{l.conflictById ? ` · also claimed by ${userById(s, l.conflictById)?.name}` : ''}</T>
              <Button small title={l.status === 'conflict' ? 'Settle and map' : 'Map to an employee'} onPress={() => pick('Map this client to', staff.map((u) => ({ key: u.id, title: u.name, sub: u.id === l.byId ? 'Registered first' : u.title })), (u) => { act.mapLead(l.id, u); toast('Client mapped'); }, l.byId)} />
            </Card>
          ))}
        </Section>
      ) : null}

      <Section title="Each employee's book">
        {staff.map((u) => {
          const mine = s.parties.filter((p) => p.kind === 'client' && p.ownerId === u.id);
          const list = mine.filter((c) => !w || c.name.toLowerCase().includes(w) || u.name.toLowerCase().includes(w));
          if (w && !list.length) return null;
          const isOpen = open[u.id] ?? (!!w || staff[0]?.id === u.id);
          const owed = mine.reduce((a, c) => a + (credit.get(c.id)?.owed ?? 0), 0);
          const win = s.grants.filter((g) => g.userId === u.id && grantActive(g, now)).length;
          return (
            <Card key={u.id} pad={0}>
              <Press onPress={() => setOpen({ ...open, [u.id]: !isOpen })} accessibilityLabel={`${u.name}, ${mine.length} clients`} style={{ padding: 14 }}>
                <Row gap={12}>
                  <Avatar name={u.name} size={40} />
                  <View style={{ flex: 1 }}><T v="strong">{u.name}</T><T v="caption" faint>{u.title}{u.probation ? ' · probation' : ''} · {compact(owed)} owed</T></View>
                  <View style={{ alignItems: 'flex-end', gap: 3 }}><T v="strong">{mine.length}</T><T v="caption" faint>client{mine.length === 1 ? '' : 's'}</T></View>
                </Row>
                {win ? <Row style={{ marginTop: 8 }}><Pill label={`${win} open access window${win === 1 ? '' : 's'}`} tone="accent" icon={Clock} /></Row> : null}
              </Press>
              {isOpen ? (
                <View style={{ borderTopWidth: 1, borderColor: t.line }}>
                  {list.map((c) => {
                    const extra = reach(c);
                    return <ListRow key={c.id} left={<Avatar name={c.name} size={32} />} title={c.name} sub={`${c.country}${extra ? ` · ${extra} other${extra === 1 ? '' : 's'} can see` : ''}`} value={credit.get(c.id)?.owed ? compact(credit.get(c.id)!.owed) : undefined} chevron onPress={() => openSheet(c.name, (close) => <ClientSheet client={c} close={close} />, `${c.country} · TVD ${c.company}`)} />;
                  })}
                  {!list.length ? <View style={{ padding: 14 }}><T v="small" muted>No clients mapped yet.</T></View> : null}
                  <View style={{ padding: 12, flexDirection: 'row', gap: 8 }}>
                    <Button flex small kind="secondary" icon={KeyRound} title="Give access" onPress={() => openGrant({ userId: u.id })} />
                  </View>
                </View>
              ) : null}
            </Card>
          );
        })}
      </Section>

      <Button kind="secondary" icon={UserPlus} title="Someone leaving? Move all their clients" onPress={() => pick('Who is leaving?', staff.map((u) => ({ key: u.id, title: u.name, value: `${s.parties.filter((p) => p.kind === 'client' && p.ownerId === u.id).length} clients` })), (from) =>
        pick('Move everything to', staff.filter((u) => u.id !== from).map((u) => ({ key: u.id, title: u.name })), (to) =>
          confirm({ title: 'Move all clients?', message: `Every client of ${userById(s, from)!.name} moves to ${userById(s, to)!.name}. Their open access windows are closed too.`, confirm: 'Move clients', onConfirm: () => { s.grants.filter((g) => g.userId === from && grantActive(g)).forEach((g) => act.revokeGrant(g.id)); toast(`${act.reassignAll(from, to)} clients moved`); } })))} />
    </>
  );
}

function GrantCard({ g }: { g: Grant }) {
  const s = useApp();
  const u = userById(s, g.userId);
  const pending = grantPending(g);
  return (
    <Card style={{ gap: 10 }}>
      <Row gap={12}>
        <Avatar name={u?.name ?? '?'} size={38} />
        <View style={{ flex: 1 }}><T v="strong">{u?.name}</T><T v="caption" faint numberOfLines={2}>{scopeText(s, g)}</T></View>
        <View style={{ alignItems: 'flex-end' }}><Countdown until={g.until} /><T v="caption" faint>{pending ? `starts ${ago(new Date(g.from!).toISOString())}` : 'left'}</T></View>
      </Row>
      <Row wrap gap={6}>
        {g.fields && !g.fields.length ? <Pill label="Deals only" /> : (g.fields ?? ['contacts', 'payments', 'legal'] as PrivacyField[]).map((f) => <Pill key={f} label={FIELD_LABEL[f]} tone="accent" />)}
        {pending ? <Pill label="Scheduled" tone="info" /> : null}
      </Row>
      {g.reason ? <T v="small" muted>“{g.reason}”</T> : null}
      <T v="caption" faint>Given by {userById(s, g.byId)?.name ?? 'the owner'}{g.at ? ` · ${ago(g.at)}` : ''}</T>
      <Row gap={8}>
        <Button flex small kind="secondary" title="Add 4 hours" onPress={() => { act.extendGrant(g.id, 4); toast('Extended by 4 hours'); }} />
        <Button flex small kind="danger" icon={X} title="Close now" onPress={() => confirm({ title: 'Close access now?', message: `${u?.name} loses access straight away.`, danger: true, confirm: 'Close access', onConfirm: () => { act.revokeGrant(g.id); toast('Access closed'); } })} />
      </Row>
    </Card>
  );
}

function Access() {
  const s = useApp();
  const now = Date.now();
  const live = s.grants.filter((g) => grantActive(g, now));
  const later = s.grants.filter((g) => grantPending(g, now));
  const ended = s.grants.filter((g) => !grantActive(g, now) && !grantPending(g, now)).sort((a, b) => (b.revokedAt ?? b.until) - (a.revokedAt ?? a.until)).slice(0, 6);
  return (
    <>
      <Button icon={KeyRound} title="Give access" onPress={() => openGrant()} />
      <Section title={`Open now · ${live.length}`}>{live.length ? live.map((g) => <GrantCard key={g.id} g={g} />) : <Empty icon={Lock} title="Everything is locked" sub="No employee has extra access right now. That is the safe default." />}</Section>
      {later.length ? <Section title="Scheduled">{later.map((g) => <GrantCard key={g.id} g={g} />)}</Section> : null}
      {ended.length ? (
        <Section title="Recently ended">
          <Group>{ended.map((g) => <ListRow key={g.id} title={userById(s, g.userId)?.name ?? ''} sub={`${scopeText(s, g)} · ${g.revokedAt ? 'closed early' : 'ran out'} ${ago(new Date(g.revokedAt ?? g.until).toISOString())}`} right={<Button small kind="ghost" title="Reopen" onPress={() => openGrant({ userId: g.userId })} />} />)}</Group>
        </Section>
      ) : null}
    </>
  );
}

function Requests() {
  const s = useApp();
  const pending = s.accessRequests.filter((r) => r.status === 'pending');
  const done = s.accessRequests.filter((r) => r.status !== 'pending').slice(0, 8);
  const row = (r: (typeof s.accessRequests)[number], actions: boolean) => (
    <Card key={r.id} style={{ gap: 8 }}>
      <Row gap={12}><Avatar name={userById(s, r.userId)?.name ?? '?'} size={36} /><View style={{ flex: 1 }}><T v="strong">{userById(s, r.userId)?.name}</T><T v="caption" faint>{ago(r.at)}</T></View>{!actions ? <Pill label={r.status === 'approved' ? 'Approved' : 'Declined'} tone={r.status === 'approved' ? 'good' : 'bad'} /> : null}</Row>
      <T v="small">Wants to see <T v="small" style={{ fontWeight: '600' }}>{r.fields.map((f) => FIELD_LABEL[f].toLowerCase()).join(', ')}</T> for {s.parties.find((p) => p.id === r.clientId)?.name} for {hoursLabel(r.hours)}.</T>
      <T v="small" muted>“{r.reason}”</T>
      {actions ? (
        <Row gap={8}>
          <Button flex small kind="secondary" title="Decline" onPress={() => { act.decideRequest(r.id, false); toast('Request declined'); }} />
          <Button flex small title="Approve" onPress={() => pick('Open access for', [r.hours, ...[1, 4, 24, 72].filter((h) => h !== r.hours)].filter((h) => h <= s.settings.privacy.maxHours).map((h) => ({ key: String(h), title: hoursLabel(h), sub: h === r.hours ? 'As asked' : undefined })), (h) => { act.decideRequest(r.id, true, Number(h)); toast(`Approved for ${hoursLabel(Number(h))}`); })} />
        </Row>
      ) : null}
    </Card>
  );
  return (
    <>
      <Section title={`Waiting for you · ${pending.length}`}>{pending.length ? pending.map((r) => row(r, true)) : <Empty icon={UserCheck} title="No requests" sub="When an employee needs a hidden detail they ask here, with a reason." />}</Section>
      {done.length ? <Section title="Decided">{done.map((r) => row(r, false))}</Section> : null}
    </>
  );
}

const KIND_FILTER = [{ key: 'all', label: 'Everything' }, { key: 'reveal', label: 'Reveals' }, { key: 'grant', label: 'Access given' }, { key: 'request', label: 'Requests' }, { key: 'revoke', label: 'Closed' }, { key: 'policy', label: 'Rules' }];
function Audit() {
  const s = useApp();
  const [kind, setKind] = useState('all');
  const [who, setWho] = useState('');
  const rows = s.accessLog.filter((e: AccessLog) => (kind === 'all' || (kind === 'request' ? e.kind === 'request' || e.kind === 'deny' : kind === 'grant' ? e.kind === 'grant' : e.kind === kind)) && (!who || e.userId === who)).slice(0, 80);
  return (
    <>
      <Chips value={kind} onChange={setKind} options={KIND_FILTER} />
      <Chips value={who} onChange={setWho} options={[{ key: '', label: 'Anyone' }, ...traders(s).map((u) => ({ key: u.id, label: u.name }))]} />
      <Group empty="Nothing logged yet. Reveals, requests and access changes show up here.">
        {rows.map((e) => (
          <ListRow key={e.id} left={<IconBadge icon={e.kind === 'reveal' ? Eye : e.kind === 'policy' ? ShieldCheck : e.kind === 'revoke' || e.kind === 'deny' ? X : e.kind === 'request' ? UserCheck : KeyRound} tone={e.kind === 'reveal' ? 'warn' : e.kind === 'revoke' || e.kind === 'deny' ? 'bad' : 'good'} size={32} />}
            title={e.action} sub={`${userById(s, e.userId)?.name ?? '—'}${e.clientId ? ` · ${s.parties.find((p) => p.id === e.clientId)?.name}` : ''}${e.detail && !e.clientId ? ` · ${e.detail}` : ''} · ${dateFull(e.at)} ${time(e.at)}`} />
        ))}
      </Group>
      <T v="caption" faint center>Kept for the life of the account. Employees cannot see or change this log.</T>
    </>
  );
}

function Switch({ label, sub, value, onChange }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Row gap={12} style={{ padding: 14, alignItems: 'center' }}>
      <View style={{ flex: 1 }}><T v="strong">{label}</T>{sub ? <T v="caption" faint>{sub}</T> : null}</View>
      <Toggle label={label} value={value} onChange={onChange} />
    </Row>
  );
}

function Rules() {
  const s = useApp();
  const pv = s.settings.privacy;
  return (
    <>
      <Section title="Hidden from employees by default">
        <Card pad={0}>{PRIVACY_FIELDS.map((f) => <Switch key={f.key} label={f.label} sub={f.sub} value={pv.mask[f.key]} onChange={(on) => { act.setPrivacy({ field: f.key, on }); toast(on ? `${f.label} now hidden by default` : `${f.label} now open to employees`); }} />)}</Card>
        <T v="caption" faint>Employees still see their own clients, deals and prices. Switched-on groups stay masked until you open a window.</T>
      </Section>
      <Section title="Longest window you can give">
        <Chips bleed={false} value={String(pv.maxHours)} onChange={(k) => act.setPrivacy({ maxHours: Number(k) })} options={[{ key: '24', label: '1 day' }, { key: '72', label: '3 days' }, { key: '168', label: '1 week' }, { key: '720', label: '30 days' }]} />
        <T v="caption" faint>No access can be open-ended. Anything longer than this is cut down automatically.</T>
      </Section>
      <Card pad={0}><Switch label="Ask for a reason every time" value={pv.requireReason} onChange={(v) => act.setPrivacy({ requireReason: v })} /></Card>
      <Section title="Good practice built in">
        <Card style={{ gap: 8 }}>
          {['Least privilege: an employee sees only the clients mapped to them.', 'Time-boxed: every window ends by itself, and you can close it early.', 'Tap to reveal: even with access, details stay masked until the employee taps, and each tap is logged.', 'Reasons and approvals: requests carry a reason and wait for your decision.', 'Full audit trail: who saw what, when, and who allowed it.'].map((x) => <Row key={x} top gap={8}><ShieldCheck size={15} color="#5C6E0E" style={{ marginTop: 2 }} /><T v="small" style={{ flex: 1 }}>{x}</T></Row>)}
        </Card>
      </Section>
    </>
  );
}

export default function MapClients() {
  const s = useApp();
  const [tab, setTab] = useState<Tab>('mapping');
  if (!canManageMapping(s)) return <Restricted what="Client mapping and access" />;
  const now = Date.now();
  const clients = s.parties.filter((p) => p.kind === 'client');
  const mapped = clients.filter((c) => traders(s).some((u) => u.id === c.ownerId)).length;
  const live = s.grants.filter((g) => grantActive(g, now)).length;
  const waiting = s.accessRequests.filter((r) => r.status === 'pending').length;
  const weekAgo = new Date(now - 7 * 86_400_000).toISOString();
  const reveals = s.accessLog.filter((e) => e.kind === 'reveal' && e.at >= weekAgo.slice(0, 10)).length;

  return (
    <Screen title="Map clients" eyebrow="Privacy and access" gap={14}>
      <Card swatch="slate" style={{ gap: 12 }}>
        <Row gap={14}><Stat label="Clients mapped" value={`${mapped}/${clients.length}`} /><Stat label="Windows open" value={String(live)} tone={live ? 'warn' : 'good'} /></Row>
        <Row gap={14}><Stat label="Requests waiting" value={String(waiting)} tone={waiting ? 'warn' : 'good'} /><Stat label="Reveals this week" value={String(reveals)} /></Row>
      </Card>
      <Chips value={tab} onChange={setTab} options={[{ key: 'mapping', label: 'Mapping' }, { key: 'access', label: `Access${live ? ` · ${live}` : ''}` }, { key: 'requests', label: `Requests${waiting ? ` · ${waiting}` : ''}` }, { key: 'audit', label: 'Audit trail' }, { key: 'rules', label: 'Rules' }]} />
      {tab === 'mapping' ? <Mapping /> : tab === 'access' ? <Access /> : tab === 'requests' ? <Requests /> : tab === 'audit' ? <Audit /> : <Rules />}
    </Screen>
  );
}
