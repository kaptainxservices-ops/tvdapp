/**
 * The website frame: a glass sidebar on the left, a slim top bar, the page in the middle and the Assistant on the right.
 * Same colours, type and materials as the phone app. The Assistant docks on wide screens and slides in on smaller ones.
 */
import { usePathname } from 'expo-router';
import {
  ArrowLeftRight, ArrowUp, BarChart3, Bell, Boxes, ChevronsUpDown, FilePlus2, FileText, Handshake, Home, ListChecks, Lock, MessageCircle, Monitor, Moon, PanelRightClose,
  Plus, Repeat, Search, Settings, ShoppingCart, Sun, Trophy, UserPlus, Users, Wallet, X, type LucideIcon,
} from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActionCard, ResponseBlock } from '@/components/assistant';
import { Backdrop } from '@/components/backdrop';
import { AddParty } from '@/components/clients';
import { openPaymentChooser } from '@/components/collect';
import { Orb } from '@/components/orb';
import { openSheet } from '@/components/overlay';
import { openSearch } from '@/components/search';
import { NewTask } from '@/components/tasks';
import { NewTransfer } from '@/app/transfers';
import { ask, respond } from '@/ai/engine';
import { ago } from '@/lib/format';
import { canApprove, me } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { useTheme } from '@/theme';
import { KIND_LABEL, suggestionsFor, useAssistCtx, type Ctx, type Suggestion } from './assist';
import { cssVars, installCss } from './css';
import { Avatar, Btn, cx, go, Icon, IconBtn, Menu, Segmented, useOutside } from './ui';

const SIDE = 232;
const PANEL = 356;
const GAP = 12;
const TOP = 72;

function useViewport() {
  const [w, setW] = useState(typeof window === 'undefined' ? 1440 : window.innerWidth);
  useEffect(() => { const f = () => setW(window.innerWidth); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  return w;
}
function usePersist<T>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => { try { const x = localStorage.getItem(key); return x === null ? initial : JSON.parse(x); } catch { return initial; } });
  return [v, (n: T) => { setV(n); try { localStorage.setItem(key, JSON.stringify(n)); } catch { /* private mode */ } }];
}

/* ───────── navigation ───────── */
interface NavItem { label: string; href: string; icon: LucideIcon; match: string[]; badge?: number }
function useNav(): { main: NavItem[]; more: NavItem[] } {
  const s = useApp();
  const user = me(s);
  const approver = canApprove(s);
  const pendingDeals = approver ? s.deals.filter((d) => d.status === 'pending' && (s.scope === 'ALL' || d.company === s.scope)).length : 0;
  const pendingDocs = approver ? s.docs.filter((d) => d.status === 'pending' && (s.scope === 'ALL' || d.company === s.scope)).length : 0;
  const myTasks = s.tasks.filter((t) => !t.done && t.assigneeId === user.id).length;
  const employee = s.role === 'employee';
  const main: NavItem[] = [
    { label: 'Home', href: '/', icon: Home, match: [] },
    { label: 'Deals', href: '/deals', icon: Handshake, match: ['/deal'], badge: pendingDeals },
    { label: 'Mercer', href: '/mercer', icon: Repeat, match: [] },
    { label: 'Clients', href: '/clients', icon: Users, match: ['/client', '/map-clients'] },
    { label: 'Stock', href: '/inventory', icon: Boxes, match: ['/product'] },
    ...(employee ? [] : [{ label: 'UK ↔ NL', href: '/transfers', icon: ArrowLeftRight, match: [], badge: s.transfers.filter((t) => t.status === 'transit').length }]),
    { label: 'Documents', href: '/documents', icon: FileText, match: ['/doc', '/pi', '/po', '/note', '/compliance'], badge: pendingDocs },
    { label: employee ? 'Payments' : 'Money', href: '/finance', icon: Wallet, match: ['/payment', '/collections', '/banks'] },
    ...(employee ? [] : [{ label: 'Reports', href: '/reports', icon: BarChart3, match: ['/sales', '/purchases'] }]),
    employee ? { label: 'My results', href: `/team/${user.id}`, icon: Trophy, match: ['/team'] } : { label: 'Team', href: '/team', icon: Trophy, match: [] },
  ];
  const more: NavItem[] = [
    { label: 'Tasks', href: '/tasks', icon: ListChecks, match: [], badge: myTasks },
    { label: 'Messages', href: '/chat', icon: MessageCircle, match: [] },
  ];
  return { main, more };
}
const isOn = (path: string, n: NavItem) => (n.href === '/' ? path === '/' : path === n.href || path.startsWith(`${n.href}/`) || n.match.some((m) => path === m || path.startsWith(`${m}/`) || path.startsWith(m)));

function Logo() {
  return (
    <button type="button" onClick={() => go('/')} style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '4px 6px' }} aria-label="TVD home">
      <span style={{ width: 38, height: 38, borderRadius: 12, backgroundImage: 'var(--inkFill)', backgroundColor: 'var(--ink)', backgroundSize: '160px, auto', color: 'var(--onInk)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'Inter_600SemiBold', fontSize: 11.5, letterSpacing: 0.6, boxShadow: '0 8px 16px -8px rgba(16,21,27,.6)' }}>TVD</span>
      <span style={{ textAlign: 'left' }}>
        <span className="w-strong" style={{ display: 'block', fontSize: 15, lineHeight: '18px' }}>TVD Trading</span>
        <span className="w-cap">Phones wholesale</span>
      </span>
    </button>
  );
}

function Sidebar() {
  const path = usePathname();
  const s = useApp();
  const user = me(s);
  const { main, more } = useNav();
  const ROLE: Record<string, string> = { owner: 'Owner', admin: 'Admin', employee: 'Sales' };
  const link = (n: NavItem) => (
    <button key={n.href} type="button" className={cx('w-nav', isOn(path, n) && 'on')} onClick={() => go(n.href)} aria-current={isOn(path, n) ? 'page' : undefined}>
      <Icon icon={n.icon} size={18} stroke={isOn(path, n) ? 1.9 : 1.6} />{n.label}{n.badge ? <span className="n">{n.badge}</span> : null}
    </button>
  );
  return (
    <nav className="w-glass" aria-label="Main" style={{ position: 'absolute', top: GAP, left: GAP, bottom: GAP, width: SIDE, borderRadius: 28, padding: '16px 12px 12px', display: 'flex', flexDirection: 'column', gap: 4, zIndex: 20 }}>
      <Logo />
      <div style={{ height: 18 }} />
      {main.map(link)}
      <div style={{ height: 1, background: 'var(--line)', margin: '12px 14px' }} />
      {more.map(link)}
      <div style={{ flex: 1 }} />
      {link({ label: 'Settings', href: '/settings', icon: Settings, match: [] })}
      <Menu up align="left" width={SIDE - 24}
        header={<div style={{ padding: '10px 12px 8px' }}><div className="w-strong">{user.name}</div><div className="w-cap">{user.title}</div></div>}
        items={[
          { key: 'd0', label: '', divider: true, onSelect: () => {} },
          ...(['owner', 'admin', 'employee'] as const).filter((r) => r !== s.role).map((r) => ({ key: r, label: `View as ${ROLE[r]}`, icon: Users, onSelect: () => act.setRole(r) })),
          { key: 'd1', label: '', divider: true, onSelect: () => {} },
          { key: 'light', label: 'Light', icon: Sun, hint: s.settings.theme === 'light' ? '✓' : undefined, onSelect: () => act.setSettings({ theme: 'light' }) },
          { key: 'dark', label: 'Dark', icon: Moon, hint: s.settings.theme === 'dark' ? '✓' : undefined, onSelect: () => act.setSettings({ theme: 'dark' }) },
          { key: 'system', label: 'Match system', icon: Monitor, hint: s.settings.theme === 'system' ? '✓' : undefined, onSelect: () => act.setSettings({ theme: 'system' }) },
          { key: 'd2', label: '', divider: true, onSelect: () => {} },
          { key: 'lock', label: 'Lock', icon: Lock, onSelect: () => act.signOut() },
        ]}
        trigger={(open, toggle) => (
          <button type="button" onClick={toggle} aria-expanded={open} className="w-row click" style={{ marginTop: 6, padding: '10px', borderRadius: 18, width: '100%', background: open ? 'var(--hover)' : undefined }}>
            <Avatar name={user.name} size={36} />
            <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
              <span className="w-strong w-ell" style={{ display: 'block', fontSize: 13.5 }}>{user.name}</span>
              <span className="w-cap">{ROLE[s.role]}</span>
            </span>
            <span style={{ color: 'var(--text3)', display: 'flex' }}><ChevronsUpDown size={15} /></span>
          </button>
        )}
      />
    </nav>
  );
}

/* ───────── top bar ───────── */
function Notifications() {
  const s = useApp();
  const user = me(s);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false), open);
  const mine = s.notices.filter((n) => n.forRoles.includes(s.role) && (!n.forUserId || n.forUserId === user.id)).sort((a, b) => b.at.localeCompare(a.at));
  const unread = mine.filter((n) => !n.read).length;
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <IconBtn icon={Bell} label="Notifications" badge={unread} onClick={() => setOpen(!open)} />
      {open ? (
        <div className="w-pop w-glass" style={{ top: 'calc(100% + 10px)', right: 0, width: 380, padding: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px 6px' }}>
            <span className="w-heading">Notifications</span>
            {unread ? <Btn kind="ghost" size="xs" onClick={() => act.readAll()}>Mark all read</Btn> : null}
          </div>
          <div className="w-scroll" style={{ maxHeight: 420, overflowY: 'auto' }}>
            {mine.slice(0, 12).map((n) => (
              <button key={n.id} type="button" className="w-mi" style={{ alignItems: 'flex-start', gap: 12 }} onClick={() => { act.readNotice(n.id); setOpen(false); go(n.route); }}>
                <span style={{ width: 8, height: 8, borderRadius: 4, marginTop: 6, flexShrink: 0, background: n.read ? 'transparent' : 'var(--accent)' }} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span className="w-strong" style={{ display: 'block', fontSize: 13.5 }}>{n.title}</span>
                  <span className="w-small" style={{ display: 'block' }}>{n.body}</span>
                </span>
                <span className="w-cap" style={{ whiteSpace: 'nowrap' }}>{ago(n.at)}</span>
              </button>
            ))}
            {!mine.length ? <div className="w-small" style={{ padding: 20, textAlign: 'center' }}>You are all caught up</div> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function TopBar({ assistantHidden, onAssistant, count, peek, onPeek }: { assistantHidden: boolean; onAssistant: () => void; count: number; peek: Suggestion | null; onPeek: () => void }) {
  const s = useApp();
  const mac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);
  return (
    <header style={{ position: 'absolute', top: 0, left: 0, right: 0, height: TOP, display: 'flex', alignItems: 'center', gap: 12, padding: '0 32px' }}>
      <button type="button" className="w-search" onClick={() => openSearch()} style={{ width: 'clamp(170px, 24vw, 340px)', cursor: 'text' }} aria-label="Search">
        <Icon icon={Search} size={16} /><span className="w-ell" style={{ flex: 1, textAlign: 'left' }}>Search deals, clients, products</span>
        <span className="w-cap" style={{ border: '1px solid var(--outline)', borderRadius: 7, padding: '1px 6px', fontSize: 11 }}>{mac ? '⌘' : 'Ctrl'} K</span>
      </button>
      <div style={{ flex: 1 }} />
      {s.role !== 'employee' ? (
        <>
          <Segmented items={[{ key: 'ALL', label: 'Combined' }, { key: 'UK', label: 'TVD UK' }, { key: 'NL', label: 'TVD NL' }] as const} value={s.scope} onChange={(k) => act.setScope(k)} />
          {/* One company on its own can show or hide the paperwork of UK ↔ NL transfers; Combined always hides it, since it would count twice. */}
          {s.scope !== 'ALL' ? (
            <button type="button" className={cx('w-chip', s.settings.showIntercompany && 'on')} aria-pressed={!!s.settings.showIntercompany}
              title={s.settings.showIntercompany ? 'Showing UK ↔ NL transfer paperwork. Click to hide it.' : 'UK ↔ NL transfer paperwork is hidden. Click to show it.'}
              onClick={() => act.setSettings({ showIntercompany: !s.settings.showIntercompany })} style={{ height: 36 }}>
              <Icon icon={ArrowLeftRight} size={14} />{s.settings.showIntercompany ? 'Transfers shown' : 'Transfers hidden'}
            </button>
          ) : null}
        </>
      ) : <span className="w-pill">TVD {s.scope === 'ALL' ? 'UK' : s.scope}</span>}
      <Menu width={250}
        items={[
          { key: 'deal', label: 'Deal', icon: Handshake, hint: 'Buy or sell', onSelect: () => go('/deal/new') },
          { key: 'pi', label: 'Proforma invoice', icon: FilePlus2, onSelect: () => go('/pi/new') },
          { key: 'po', label: 'Purchase order', icon: ShoppingCart, onSelect: () => go('/po/new') },
          { key: 'pay', label: 'Payment', icon: Wallet, onSelect: () => openPaymentChooser() },
          { key: 'd', label: '', divider: true, onSelect: () => {} },
          { key: 'client', label: 'Client', icon: UserPlus, onSelect: () => openSheet('Add client', (close) => <AddParty kind="client" close={close} />) },
          { key: 'supplier', label: 'Supplier', icon: UserPlus, onSelect: () => openSheet('Add supplier', (close) => <AddParty kind="supplier" close={close} />) },
          ...(s.role !== 'employee' ? [{ key: 'transfer', label: 'Stock transfer UK ↔ NL', icon: ArrowLeftRight, onSelect: () => openSheet('New transfer', (close) => <NewTransfer close={close} initialFrom={s.scope === 'NL' ? 'NL' : 'UK'} />) }] : []),
          ...(s.role !== 'employee' ? [{ key: 'task', label: 'Task', icon: ListChecks, onSelect: () => openSheet('New task', (close) => <NewTask close={close} />) }] : []),
        ]}
        trigger={(open, toggle) => <Btn kind="primary" icon={Plus} onClick={toggle} style={{ paddingRight: 22 }}>New</Btn>}
      />
      <Notifications />
      {assistantHidden ? (
        <div style={{ position: 'relative' }}>
          <button type="button" onClick={onAssistant} aria-label={`Assistant, ${count} suggestions`} title="Assistant (Ctrl J)" style={{ position: 'relative', width: 46, height: 46, borderRadius: 23, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 42, height: 42 }} pointerEvents="none"><Orb size={42} /></View>
            {count ? <span style={{ position: 'absolute', top: -2, right: -2, minWidth: 19, height: 19, borderRadius: 10, background: 'var(--lime)', color: 'var(--onLime)', fontSize: 10.5, lineHeight: '19px', fontFamily: 'Inter_500Medium', padding: '0 5px' }}>{count}</span> : null}
          </button>
          {peek ? (
            <button type="button" onClick={onPeek} className="w-pop w-glass" style={{ top: 'calc(100% + 10px)', right: 0, width: 300, padding: '12px 14px', textAlign: 'left', display: 'block' }}>
              <span className="w-cap" style={{ color: `var(--${TONE[peek.kind]})` }}>{KIND_LABEL[peek.kind]}</span>
              <span className="w-strong" style={{ display: 'block', marginTop: 2 }}>{peek.title}</span>
              <span className="w-small" style={{ display: 'block', marginTop: 2 }}>Tap to see what I found</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </header>
  );
}

/* ───────── assistant ───────── */
const TONE: Record<Suggestion['kind'], string> = { save: 'good', risk: 'bad', grow: 'accent', todo: 'warn' };
const INTRO: Record<Ctx['page'], string> = {
  home: 'Here is what I would look at first today.', deals: 'Deals that need a push.', deal: 'What I see on this deal.', 'new-deal': 'I check prices, stock and credit while you build this deal.',
  mercer: 'The best matches right now.', clients: 'Clients worth a call.', client: 'What I know about this account.', stock: 'Stock worth acting on.', documents: 'Paperwork that needs you.',
  money: 'Money to chase and bills to pay.', reports: 'What the numbers are saying.', team: 'How the team is doing.', tasks: 'What is late, and who has it.',
  doc: 'Anything to know before this goes out.', product: 'Prices, offers and who wants it.', other: 'Here when you need me.',
};
const PROMPTS: Record<Ctx['page'], string[]> = {
  home: ['Give me my briefing', 'Which clients have overdue payments?', 'Which supplier offers the best historical pricing?'],
  deals: ['Which deals are pending approval?', 'What was our profit this month?'],
  deal: ['Are there any price mismatches?', 'Which clients are a credit risk?'],
  'new-deal': ['Which supplier offers the best historical pricing?', 'Which clients are a credit risk?'],
  mercer: ['What is the demand forecast?', 'Which supplier offers the best historical pricing?'],
  clients: ['Which clients have overdue payments?', 'Which clients have the highest dependency risk?'],
  client: ['Which clients have overdue payments?', 'Which clients are a credit risk?'],
  stock: ['Which products are selling slowly?', 'What is running low?'],
  documents: ['Are there any price mismatches?', 'Which deals are pending approval?'],
  money: ['Show all outstanding payments', 'Which clients have overdue payments?'],
  reports: ['Compare TVD UK and TVD NL', 'What were our total sales this month?'],
  team: ['Which employees performed best this month?', 'Which clients have the highest dependency risk?'],
  tasks: ['Give me my briefing', 'Which deals are pending approval?'],
  doc: ['Which clients have overdue payments?', 'Are there any price mismatches?'],
  product: ['Which supplier offers the best historical pricing?', 'What is the demand forecast?'],
  other: ['Give me my briefing', 'What were our total sales this month?'],
};

const dismissed = new Set<string>();

function SuggestionCard({ x, i, onAction, onDismiss }: { x: Suggestion; i: number; onAction: (a: Suggestion['actions'][number]) => void; onDismiss: () => void }) {
  const tone = TONE[x.kind];
  return (
    <div className="w-card w-rise" style={{ padding: 16, animationDelay: `${i * 70}ms`, borderRadius: 22 }} id={`tip-${x.id}`}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <span style={{ width: 7, height: 7, borderRadius: 4, background: `var(--${tone})` }} />
        <span className="w-cap" style={{ color: `var(--${tone})`, fontFamily: 'Inter_500Medium' }}>{KIND_LABEL[x.kind]}</span>
        <span style={{ flex: 1 }} />
        {x.figure ? <span className="w-strong" style={{ color: `var(--${tone})`, fontSize: 13 }}>{x.figure}</span> : null}
        <button type="button" aria-label="Dismiss" onClick={onDismiss} style={{ color: 'var(--text3)', display: 'flex', padding: 2, marginRight: -4 }}><X size={14} /></button>
      </div>
      <div className="w-strong" style={{ fontSize: 14.5, lineHeight: '19px' }}>{x.title}</div>
      <div className="w-small" style={{ marginTop: 4 }}>{x.body}</div>
      {x.actions.length ? (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
          {x.actions.map((a, k) => <Btn key={a.label} kind={k === 0 ? 'primary' : 'secondary'} size="xs" onClick={() => onAction(a)}>{a.label}</Btn>)}
        </div>
      ) : null}
    </div>
  );
}

function Thinking() {
  return (
    <div style={{ display: 'flex', gap: 5, padding: '6px 2px' }} aria-label="Thinking">
      {[0, 1, 2].map((i) => <span key={i} className="w-pulse" style={{ width: 7, height: 7, borderRadius: 4, background: 'var(--text3)', animationDelay: `${i * 180}ms`, animationDuration: '1.1s' }} />)}
    </div>
  );
}

function Assistant({ ctx, list, tab, setTab, onClose, drawer, thinking, send, focus }: {
  ctx: Ctx; list: Suggestion[]; tab: 'tips' | 'ask'; setTab: (t: 'tips' | 'ask') => void; onClose: () => void; drawer: boolean; thinking: boolean; send: (q: string) => void; focus: string | null;
}) {
  const s = useApp();
  const [text, setText] = useState('');
  const [, force] = useState(0);
  const body = useRef<HTMLDivElement>(null);
  const last = s.chat[s.chat.length - 1];
  useEffect(() => { if (tab === 'ask') setTimeout(() => body.current?.scrollTo({ top: 1e6, behavior: 'smooth' }), 60); }, [tab, last?.id, thinking]);
  useEffect(() => { if (focus) document.getElementById(`tip-${focus.split(':')[0]}`)?.animate?.([{ boxShadow: '0 0 0 0 var(--accent)' }, { boxShadow: '0 0 0 4px var(--accentSoft)' }, { boxShadow: '0 0 0 0 var(--accent)' }], { duration: 1200 }); }, [focus]);
  const act_ = (a: Suggestion['actions'][number]) => { if (a.prompt) send(a.prompt); else if (a.run) a.run(); else if (a.href) { go(a.href); if (drawer) onClose(); } };
  const shown = list.filter((x) => !dismissed.has(x.id));
  const submit = () => { const v = text.trim(); if (!v) return; setText(''); send(v); };
  return (
    <aside className={cx('w-glass', drawer && 'w-in')} aria-label="Assistant" style={{ position: 'absolute', top: GAP, right: GAP, bottom: GAP, width: PANEL, borderRadius: 28, display: 'flex', flexDirection: 'column', zIndex: 40, overflow: 'hidden', boxShadow: drawer ? '0 30px 80px rgba(20,32,46,.28)' : undefined }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '16px 16px 12px' }}>
        <View style={{ width: 40, height: 40 }} pointerEvents="none"><Orb size={40} state={thinking ? 'thinking' : 'idle'} /></View>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="w-heading">Assistant</div>
          <div className="w-cap w-ell">{thinking ? 'Thinking…' : INTRO[ctx.page]}</div>
        </div>
        <IconBtn icon={PanelRightClose} label="Hide assistant" small bare onClick={onClose} />
      </div>
      <div style={{ padding: '0 16px 12px' }}>
        <div className="w-seg" style={{ display: 'flex' }}>
          <button type="button" className={tab === 'tips' ? 'on' : undefined} style={{ flex: 1 }} onClick={() => setTab('tips')}>For you{shown.length ? ` · ${shown.length}` : ''}</button>
          <button type="button" className={tab === 'ask' ? 'on' : undefined} style={{ flex: 1 }} onClick={() => setTab('ask')}>Ask</button>
        </div>
      </div>
      <div ref={body} className="w-scroll" style={{ flex: 1, overflowY: 'auto', padding: '4px 16px 16px' }}>
        {tab === 'tips' ? (
          <div key={ctx.page + shown.map((x) => x.id).join()} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {shown.map((x, i) => <SuggestionCard key={x.id} x={x} i={i} onAction={act_} onDismiss={() => { dismissed.add(x.id); force((n) => n + 1); }} />)}
            {!shown.length ? (
              <div className="w-fade" style={{ textAlign: 'center', padding: '40px 12px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                <div className="w-heading">All clear here</div>
                <div className="w-small">Nothing needs you on this page. Ask me anything below.</div>
              </div>
            ) : null}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {!s.chat.length ? (
              <div className="w-fade" style={{ padding: '8px 2px' }}>
                <div className="w-heading" style={{ marginBottom: 4 }}>Ask about your business</div>
                <div className="w-small">Sales, stock, prices, clients. I can also draft proformas, orders and reminders for you to check.</div>
              </div>
            ) : null}
            {s.chat.slice(-30).map((m) => m.from === 'user' ? (
              <div key={m.id} className="w-rise" style={{ alignSelf: 'flex-end', maxWidth: '86%', backgroundImage: 'var(--inkFill)', backgroundColor: 'var(--ink)', backgroundSize: '160px, auto', color: 'var(--onInk)', borderRadius: 20, borderBottomRightRadius: 6, padding: '9px 14px', fontSize: 14 }}>{m.text}</div>
            ) : (
              <div key={m.id} className="w-rise" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontSize: 14.5, lineHeight: '21px' }}>{m.text}</div>
                {m.block ? <View><ResponseBlock block={m.block} onPrompt={send} /></View> : null}
                {m.draft ? <View><ActionCard msg={m} /></View> : null}
              </div>
            ))}
            {thinking ? <Thinking /> : null}
            {s.chat.length ? <Btn kind="ghost" size="xs" style={{ alignSelf: 'center' }} onClick={() => act.clearChat()}>Clear conversation</Btn> : null}
          </div>
        )}
      </div>
      <div style={{ padding: '10px 14px 14px', borderTop: '1px solid var(--line)' }}>
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 10 }} className="w-scroll">
          {PROMPTS[ctx.page].map((p) => <button key={p} type="button" className="w-chip" style={{ height: 30, fontSize: 12, padding: '0 12px', flexShrink: 0 }} onClick={() => send(p)}>{p}</button>)}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="w-search" style={{ paddingRight: 5, height: 48 }}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask or tell me to do something" aria-label="Ask the assistant" />
          <button type="submit" aria-label="Send" disabled={!text.trim()} style={{ width: 38, height: 38, borderRadius: 19, background: text.trim() ? 'var(--ink)' : 'var(--surfaceAlt)', color: text.trim() ? 'var(--onInk)' : 'var(--text3)', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background-color .2s', opacity: 1 }}>
            <ArrowUp size={17} color="currentColor" />
          </button>
        </form>
      </div>
    </aside>
  );
}

/** Lets a page open the assistant on a given suggestion (the deal builder's tip markers use it). */
let opener: ((id?: string) => void) | null = null;
export const openAssistant = (id?: string) => opener?.(id);

export function WebShell({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  const s = useApp();
  const vw = useViewport();
  const ctx = useAssistCtx();
  const [docked, setDocked] = usePersist('tvd.web.assistant', true);
  const [drawer, setDrawer] = useState(false);
  const [tab, setTab] = useState<'tips' | 'ask'>('tips');
  const [thinking, setThinking] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const [peek, setPeek] = useState<Suggestion | null>(null);
  const wide = vw >= 1480;
  const showDock = wide && docked;
  const visible = showDock || drawer;
  useEffect(() => { installCss(); }, []);
  const list = useMemo(() => suggestionsFor(s, ctx), [s, ctx]);
  const open = (id?: string) => { setTab('tips'); setPeek(null); if (wide) setDocked(true); else setDrawer(true); if (id) setFocus(id + ':' + Date.now()); };
  opener = open;
  const close = () => { if (showDock) setDocked(false); setDrawer(false); };

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const send = (q: string) => {
    if (!visible) open();
    setTab('ask'); ask(q); setThinking(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { respond(q); setThinking(false); }, 850);
  };

  // When something new and important appears while the assistant is hidden, it speaks up once.
  // General reminders (late payments, approvals) already sit on Home; only advice about this page speaks up.
  const GENERAL = ['overdue', 'overdue-mine', 'approve', 'topay', 'ic', 'slow'];
  const top = list.find((x) => (x.kind === 'save' || x.kind === 'risk') && !GENERAL.includes(x.id) && !dismissed.has(x.id));
  const seen = useRef(new Set<string>());
  useEffect(() => { setPeek(null); }, [ctx.page]);
  useEffect(() => {
    if (visible || !top || ctx.page === 'home' || ctx.page === 'other' || seen.current.has(top.id)) return;
    seen.current.add(top.id);
    setPeek(top);
  }, [top?.id, visible, ctx.page]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!peek) return; const k = setTimeout(() => setPeek(null), 6000); return () => clearTimeout(k); }, [peek]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') { e.preventDefault(); if (visible) close(); else open(); }
      if (e.key === 'Escape' && drawer) setDrawer(false);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const right = showDock ? PANEL + GAP * 2 : 0;
  return (
    <div className={cx('w', t.dark && 'dk')} style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: t.bg, ...(cssVars(t) as React.CSSProperties) }}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none"><Backdrop /></View>
      <Sidebar />
      <main style={{ position: 'absolute', top: 0, bottom: 0, left: SIDE + GAP * 2, right, transition: 'right .5s cubic-bezier(.2,.8,.2,1)' }}>
        <TopBar assistantHidden={!visible} onAssistant={() => open()} count={list.filter((x) => !dismissed.has(x.id)).length} peek={peek} onPeek={() => open(peek?.id)} />
        <div style={{ position: 'absolute', top: TOP, left: 0, right: 0, bottom: 0, display: 'flex', flexDirection: 'column' }}>
          <View style={{ flex: 1 }}>{children}</View>
        </div>
      </main>
      {drawer && !showDock ? <div className="w-fade" onClick={() => setDrawer(false)} style={{ position: 'absolute', inset: 0, background: 'rgba(20,32,46,.12)', zIndex: 35 }} /> : null}
      {visible ? <Assistant ctx={ctx} list={list} tab={tab} setTab={setTab} onClose={close} drawer={!showDock} thinking={thinking} send={send} focus={focus} /> : null}
    </div>
  );
}
