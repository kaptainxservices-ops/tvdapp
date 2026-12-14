/** Messages — Instagram-style inbox: people on top, broadcast channels pinned, deal summaries one tap away. */
import { ChevronRight, Megaphone, Radio, SquarePen } from 'lucide-react-native';
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { go } from '@/components/common';
import { Avatar, Chips, Group, ListRow, Press, Row, SearchBar, T } from '@/components/core';
import { pick } from '@/components/overlay';
import { ChannelIcon, openPerson, personCompany, personDeals, StoryRing } from '@/components/people';
import { IconButton, Screen } from '@/components/screen';
import { ago, compact } from '@/lib/format';
import { me, visibleClients } from '@/store/selectors';
import { meId, TEAM, useApp } from '@/store/store';
import { font, useTheme } from '@/theme';
import WebMessages from '@/web/pages/messages';
import { withWeb } from '@/web/route';

type View_ = 'chats' | 'broadcast' | 'deals';
const BLUE = '#3797F0';

function Dot() { return <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: BLUE }} />; }

function MobileMessages() {
  const t = useTheme();
  const s = useApp();
  const mine = meId(s);
  const lead = s.role !== 'employee';
  const [tab, setTab] = useState<View_>('chats');
  const [q, setQ] = useState('');
  const has = (...xs: string[]) => !q || xs.join(' ').toLowerCase().includes(q.trim().toLowerCase());

  const people = s.users.filter((u) => u.id !== mine && u.active);
  const dms = people.map((u) => {
    const thread = s.dms.filter((m) => (m.fromId === u.id && m.toId === mine) || (m.fromId === mine && m.toId === u.id));
    const last = thread[thread.length - 1];
    return { u, last, unread: thread.filter((m) => m.fromId === u.id && !m.read).length };
  }).sort((a, b) => (b.last?.at ?? '').localeCompare(a.last?.at ?? ''));

  const team = s.dms.filter((m) => m.toId === TEAM);
  const teamLast = team[team.length - 1];
  const teamUnread = team.filter((m) => m.fromId !== mine && !m.read).length;
  const who = (id: string) => (id === mine ? 'You' : s.users.find((u) => u.id === id)?.name.split(' ')[0] ?? 'Someone');

  const buyers = new Set(visibleClients(s).map((c) => c.id));
  const groups = s.groups.map((g) => ({ g, n: g.memberIds.filter((m) => buyers.has(m)).length, last: s.groupMsgs.filter((m) => m.groupId === g.id).sort((a, b) => a.at.localeCompare(b.at)).pop() }))
    .sort((a, b) => (b.last?.at ?? b.g.createdAt).localeCompare(a.last?.at ?? a.g.createdAt));
  const buyerLast = groups[0]?.last;

  const tapPerson = (id: string, name: string) => (lead || id === mine ? openPerson(id, name) : go(`/chat/${id}`));
  const compose = () => pick('New message', [{ key: 'email', title: 'Email a client or supplier', sub: 'From a template, with documents attached' }, ...people.map((u) => ({ key: u.id, title: u.name, sub: u.title }))], (k) => go(k === 'email' ? '/alerts/email' : `/chat/${k}`));

  const teamRow = has('team broadcast everyone') ? (
    <ListRow left={<ChannelIcon icon={Radio} />} title="Team broadcast"
      sub={teamLast ? `${who(teamLast.fromId)}: ${teamLast.text}` : `Message all ${people.length + 1} of the team at once`}
      right={<Row gap={8}>{teamLast ? <T v="caption" faint>{ago(teamLast.at)}</T> : null}{teamUnread ? <Dot /> : null}</Row>}
      onPress={() => go(`/chat/${TEAM}`)} />
  ) : null;
  const buyerRow = has('buyer broadcast groups stock') ? (
    <ListRow left={<ChannelIcon icon={Megaphone} colors={['#7FD3EA', '#4F5BD5', '#962FBF']} />} title="Buyer broadcast"
      sub={buyerLast ? buyerLast.text : `${groups.length} buyer groups · send stock lists`}
      right={<Row gap={8}>{buyerLast ? <T v="caption" faint>{ago(buyerLast.at)}</T> : null}<ChevronRight size={16} color={t.text3} /></Row>}
      onPress={() => go('/alerts/broadcast')} />
  ) : null;

  return (
    <Screen title="Messages" eyebrow={me(s).name} gap={16} right={<IconButton icon={SquarePen} label="New message" onPress={compose} />}>
      <SearchBar value={q} onChange={setQ} placeholder="Search people and chats" />

      {/* people rail: tap someone for their deal summary */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 14 }}>
        {[s.users.find((u) => u.id === mine)!, ...people].filter((u) => u && has(u.name, u.title)).map((u) => {
          const p = personDeals(s, u.id);
          const unread = dms.find((d) => d.u.id === u.id)?.unread ?? 0;
          return (
            <Press key={u.id} onPress={() => tapPerson(u.id, u.name)} accessibilityLabel={`${u.name}, ${p.open.length} open deals`} style={{ alignItems: 'center', width: 72, gap: 5 }}>
              <StoryRing name={u.name} size={58} fresh={!!unread || p.pending > 0} />
              <T v="caption" numberOfLines={1} style={{ fontFamily: font.medium, color: t.text }}>{u.id === mine ? 'You' : u.name.split(' ')[0]}</T>
              <T v="caption" faint numberOfLines={1} style={{ marginTop: -5, fontSize: 11 }}>{u.id === mine ? `${p.open.length} open` : `TVD ${personCompany(u)}`}</T>
            </Press>
          );
        })}
      </ScrollView>

      <Chips bleed={false} value={tab} onChange={setTab} options={[
        { key: 'chats', label: 'Chats', count: dms.reduce((a, d) => a + d.unread, 0) + teamUnread || undefined },
        { key: 'broadcast', label: 'Broadcast' },
        ...(lead ? [{ key: 'deals' as const, label: 'Deals' }] : []),
      ]} />

      {tab === 'chats' ? (
        <Group empty="No chats match">
          {teamRow}
          {buyerRow}
          {dms.filter(({ u, last }) => has(u.name, u.title, last?.text ?? '')).map(({ u, last, unread }) => (
            <ListRow key={u.id} left={<Avatar name={u.name} size={50} />} title={u.name}
              sub={last ? `${last.fromId === mine ? 'You: ' : ''}${last.text}` : u.title}
              right={<Row gap={8}>{last ? <T v="caption" faint>{ago(last.at)}</T> : null}{unread ? <Dot /> : null}</Row>}
              onPress={() => go(`/chat/${u.id}`)} />
          ))}
        </Group>
      ) : null}

      {tab === 'broadcast' ? (
        <>
          <Group>{teamRow}{buyerRow}</Group>
          <T v="overline" faint style={{ marginTop: 4 }}>Buyer groups</T>
          <Group empty="No buyer groups yet">
            {groups.filter(({ g }) => has(g.name)).map(({ g, n, last }) => (
              <ListRow key={g.id} left={<ChannelIcon icon={Megaphone} size={44} colors={['#B9C6D6', '#7E92A8']} />} title={g.name}
                sub={last ? last.text : `${n} buyers · no messages yet`} right={<T v="caption" color={t.accent}>{n} buyers</T>}
                onPress={() => go(`/alerts/group/${g.id}`)} />
            ))}
          </Group>
        </>
      ) : null}

      {tab === 'deals' ? (
        <Group empty="Nobody matches">
          {[s.users.find((u) => u.id === mine)!, ...people].filter((u) => has(u.name, u.title)).map((u) => {
            const p = personDeals(s, u.id);
            return (
              <ListRow key={u.id} left={<StoryRing name={u.name} size={44} fresh={p.pending > 0} />} title={u.id === mine ? `${u.name} (you)` : u.name}
                sub={`TVD ${personCompany(u)} · ${p.open.length} open · ${compact(p.openValue)}${p.pending ? ` · ${p.pending} awaiting` : ''}`}
                right={<ChevronRight size={17} color={t.text3} />} onPress={() => openPerson(u.id, u.name)} />
            );
          })}
        </Group>
      ) : null}

      <T v="caption" faint center>Messages stay inside TVD. Replies in this prototype are simulated.</T>
    </Screen>
  );
}

export default withWeb(MobileMessages, WebMessages);
