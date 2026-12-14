/** Website messages: a two-pane messenger. Conversations on the left, the open conversation on the right. */
import { router, useLocalSearchParams } from 'expo-router';
import { Megaphone, Radio, Send, SquarePen } from 'lucide-react-native';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { pick } from '@/components/overlay';
import { ChannelIcon, openPerson, personCompany, personDeals } from '@/components/people';
import { ago, compact, date, time } from '@/lib/format';
import { me, visibleClients } from '@/store/selectors';
import { act, meId, TEAM, useApp } from '@/store/store';
import { Avatar, Btn, Empty, go, Icon, IconBtn, SearchField } from '../ui';

// Each conversation is its own route, so the page remounts on every click: keep the list where it was.
const kept = { scroll: 0, q: '', shown: false };

export default function WebMessages() {
  const s = useApp();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const mine = meId(s);
  const lead = s.role !== 'employee';
  const [q, setQState] = useState(kept.q);
  const setQ = (v: string) => { kept.q = v; setQState(v); };
  const listRef = useRef<HTMLDivElement>(null);
  const animate = !kept.shown;
  useLayoutEffect(() => { if (listRef.current) listRef.current.scrollTop = kept.scroll; });
  useEffect(() => { kept.shown = true; }, []);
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
  const who = (uid: string) => (uid === mine ? 'You' : s.users.find((u) => u.id === uid)?.name.split(' ')[0] ?? 'Someone');
  const buyers = new Set(visibleClients(s).map((c) => c.id));
  const groups = s.groups.map((g) => ({ g, n: g.memberIds.filter((m) => buyers.has(m)).length, last: s.groupMsgs.filter((m) => m.groupId === g.id).sort((a, b) => a.at.localeCompare(b.at)).pop() }));
  const buyerLast = groups.map((x) => x.last).filter(Boolean).sort((a, b) => b!.at.localeCompare(a!.at))[0];

  // With no conversation in the link, open the most recent one.
  const selected = id ?? (teamLast && (!dms[0]?.last || teamLast.at > dms[0].last.at) ? TEAM : dms[0]?.u.id ?? TEAM);
  const open = (to: string) => router.replace(`/chat/${to}` as never);
  const compose = () => pick('New message', [
    { key: 'email', title: 'Email a client or supplier', sub: 'From a template, with documents attached' },
    ...people.map((u) => ({ key: u.id, title: u.name, sub: u.title })),
  ], (k) => (k === 'email' ? go('/alerts/email') : open(k)));

  return (
    <div className="w-pane" style={{ gridTemplateColumns: '360px minmax(0,1fr)' }}>
      <div className={`w-card${animate ? ' w-rise' : ''}`} style={{ padding: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ padding: '18px 18px 12px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <h1 className="w-heading" style={{ fontSize: 22 }}>Messages</h1>
              <div className="w-cap">{me(s).name}</div>
            </div>
            <IconBtn icon={SquarePen} label="New message" onClick={compose} />
          </div>
          <SearchField value={q} onChange={setQ} placeholder="Search people and chats" width="100%" />
        </div>
        <div ref={listRef} onScroll={(e) => { kept.scroll = e.currentTarget.scrollTop; }} className="w-scroll" style={{ flex: 1, overflowY: 'auto', padding: '0 8px 10px' }}>
          <div className="w-list">
            {has('team broadcast everyone') ? (
              <Convo sel={selected === TEAM} onClick={() => open(TEAM)} left={<ChannelIcon icon={Radio} size={44} />}
                title="Team broadcast" sub={teamLast ? `${who(teamLast.fromId)}: ${teamLast.text}` : `Message all ${people.length + 1} of the team`} when={teamLast?.at} unread={teamUnread} />
            ) : null}
            {has('buyer broadcast groups stock') ? (
              <Convo onClick={() => go('/alerts/broadcast')} left={<ChannelIcon icon={Megaphone} size={44} colors={['#7FD3EA', '#4F5BD5', '#962FBF']} />}
                title="Buyer broadcast" sub={buyerLast ? buyerLast.text : `${groups.length} buyer groups · send stock lists`} when={buyerLast?.at} />
            ) : null}
            {dms.filter(({ u, last }) => has(u.name, u.title, last?.text ?? '')).map(({ u, last, unread }) => (
              <Convo key={u.id} sel={selected === u.id} onClick={() => open(u.id)} left={<Avatar name={u.name} size={44} />}
                title={u.name} sub={last ? `${last.fromId === mine ? 'You: ' : ''}${last.text}` : u.title} when={last?.at} unread={unread} />
            ))}
          </div>
        </div>
      </div>
      <Thread key={selected} id={selected} lead={lead} />
    </div>
  );
}

function Convo({ left, title, sub, when, unread, sel, onClick }: { left: React.ReactNode; title: string; sub: string; when?: string; unread?: number; sel?: boolean; onClick: () => void }) {
  return (
    <div className={`w-row click${sel ? ' sel' : ''}`} role="button" tabIndex={0} onClick={onClick} onKeyDown={(e) => { if (e.key === 'Enter') onClick(); }} style={{ padding: '11px 12px' }}>
      {left}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
          <span className="w-strong w-ell">{title}</span>
          {when ? <span className="w-cap" style={{ flexShrink: 0 }}>{ago(when)}</span> : null}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="w-small w-ell" style={{ flex: 1, fontWeight: unread ? 600 : undefined, color: unread ? 'var(--text)' : undefined }}>{sub}</span>
          {unread ? <span className="w-unread" aria-label={`${unread} unread`} /> : null}
        </div>
      </div>
    </div>
  );
}

function Thread({ id, lead }: { id: string; lead: boolean }) {
  const s = useApp();
  const mine = meId(s);
  const [text, setText] = useState('');
  const scroller = useRef<HTMLDivElement>(null);
  const isTeam = id === TEAM;
  const everyone = s.users.filter((u) => u.active);
  const other = isTeam ? { id: TEAM, name: 'Team broadcast', title: `${everyone.length} people · everyone sees this` } : s.users.find((u) => u.id === id);
  const thread = isTeam ? s.dms.filter((m) => m.toId === TEAM) : s.dms.filter((m) => (m.fromId === id && m.toId === mine) || (m.fromId === mine && m.toId === id));
  const unread = thread.filter((m) => (isTeam ? m.fromId !== mine : m.fromId === id) && !m.read).length;
  useEffect(() => { if (unread) (isTeam ? act.readTeam() : act.readThread(id)); }, [unread, id, isTeam]);
  useEffect(() => { const el = scroller.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }); }, [thread.length]);

  if (!other) return <div className="w-card"><Empty title="This conversation is not available" /></div>;
  const user = !isTeam ? s.users.find((u) => u.id === id) : undefined;
  const deals = user ? personDeals(s, user.id) : undefined;
  const send = () => { const v = text.trim(); if (!v) return; if (isTeam) act.postTeam(v); else act.sendDM(other.id, v); setText(''); };
  const sender = (uid: string) => s.users.find((u) => u.id === uid)?.name ?? 'Teammate';
  let lastDay = '';

  return (
    <div className="w-card w-fade" style={{ padding: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px 20px', borderBottom: '1px solid var(--line)' }}>
        {isTeam ? <ChannelIcon icon={Radio} size={44} /> : <Avatar name={other.name} size={44} />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="w-heading w-ell">{other.name}</div>
          <div className="w-small w-ell">{user ? `${user.title} · TVD ${personCompany(user)}` : other.title}</div>
        </div>
        {lead && user && deals ? (
          <>
            <div className="w-small" style={{ textAlign: 'right' }}>
              <div className="w-strong" style={{ color: 'var(--text)' }}>{deals.open.length} open deals · {compact(deals.openValue)}</div>
              {deals.pending ? <div className="w-cap">{deals.pending} waiting for approval</div> : null}
            </div>
            <Btn size="sm" onClick={() => openPerson(user.id, user.name)}>Their deals</Btn>
          </>
        ) : null}
      </div>
      <div ref={scroller} className="w-scroll" style={{ flex: 1, overflowY: 'auto', padding: '22px 28px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ flex: 1 }} />
        {thread.length === 0 ? <div className="w-small" style={{ textAlign: 'center', padding: 24 }}>{isTeam ? 'Post something the whole team should see.' : `Say hello to ${other.name.split(' ')[0]}.`}</div> : null}
        {thread.map((m) => {
          const me_ = m.fromId === mine;
          const day = date(m.at);
          const header = day !== lastDay ? day : '';
          lastDay = day;
          return (
            <React.Fragment key={m.id}>
              {header ? <div className="w-cap" style={{ textAlign: 'center', margin: '12px 0 6px' }}>{header}</div> : null}
              <div className="w-rise" style={{ alignSelf: me_ ? 'flex-end' : 'flex-start', maxWidth: '62%', display: 'flex', flexDirection: 'column', alignItems: me_ ? 'flex-end' : 'flex-start', gap: 3 }}>
                {isTeam && !me_ ? <span className="w-cap" style={{ marginLeft: 10 }}>{sender(m.fromId)}</span> : null}
                <div className={`w-bubble ${me_ ? 'me' : 'them'}`}>{m.text}</div>
                <span className="w-cap" style={{ margin: '0 8px', fontSize: 11 }}>{time(m.at)}</span>
              </div>
            </React.Fragment>
          );
        })}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(); }} style={{ display: 'flex', gap: 10, padding: '14px 20px 18px', borderTop: '1px solid var(--line)' }}>
        <input className="w-input" value={text} onChange={(e) => setText(e.target.value)} placeholder={isTeam ? 'Message the whole team' : `Message ${other.name.split(' ')[0]}`} aria-label="Message" style={{ borderRadius: 24, height: 48 }} />
        <button type="submit" className={`w-btn ${text.trim() ? 'primary' : 'secondary'}`} disabled={!text.trim()} aria-label="Send message" style={{ width: 48, height: 48, padding: 0, borderRadius: 24, flexShrink: 0 }}>
          <Icon icon={Send} size={18} />
        </button>
      </form>
      <div className="w-cap" style={{ textAlign: 'center', paddingBottom: 10, marginTop: -8 }}>Messages stay inside TVD. Replies in this prototype are simulated.</div>
    </div>
  );
}
