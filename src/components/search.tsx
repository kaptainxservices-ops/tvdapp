/**
 * Find anything from anywhere: screens, clients, suppliers, products, documents and deals.
 * Typing narrows every group at once; an empty query shows the places people go most.
 */
import { ArrowLeftRight, BarChart3, Boxes, ClipboardList, Contact, FileText, FolderOpen, Handshake, Landmark, MessageCircle, Package, Receipt, Repeat, Settings, ShoppingCart, Sparkles, Tag, Truck, Users, Wallet, type LucideIcon } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import type { AppState } from '@/data/types';
import { date, money } from '@/lib/format';
import { docOutstanding, partyName, suppliers, visibleClients, visibleDeals, visibleDocs, listedDocs } from '@/store/selectors';
import { useApp } from '@/store/store';
import { useTheme } from '@/theme';
import { go } from './common';
import { Empty, Group, IconBadge, ListRow, Press, Row, SearchBar, T } from './core';
import { openSheet } from './overlay';

type Hit = { key: string; title: string; sub?: string; value?: string; icon: LucideIcon; href: string };

// title, keywords, icon, route, roles (o owner, a admin, e employee)
const SCREENS: [string, string, LucideIcon, string, string][] = [
  ['Deals', 'pipeline orders approvals', Handshake, '/deals', 'oae'],
  ['New proforma', 'pi quote create sell', FileText, '/pi/new', 'oae'],
  ['New purchase order', 'po buy create', ShoppingCart, '/po/new', 'oae'],
  ['Record payment', 'money received paid bank', Wallet, '/payment/new', 'oa'],
  ['Selling', 'sales invoices proformas approve', Tag, '/documents?lens=sales', 'oae'],
  ['Buying', 'purchases supplier po orders arrival', ShoppingCart, '/documents?lens=purchases', 'oa'],
  ['Purchase price check', 'offer compare ai', Sparkles, '/purchases/check', 'oa'],
  ['Stock', 'inventory products warehouse', Boxes, '/inventory', 'oae'],
  ['Clients', 'customers buyers', Contact, '/clients', 'oae'],
  ['Suppliers', 'vendors', Truck, '/clients?kind=supplier', 'oa'],
  ['Money', 'finance cash', Wallet, '/finance', 'oa'],
  ['Banks', 'accounts balances money cash', Landmark, '/finance', 'oa'],
  ['Client ledgers', 'credit overdue limits risk statement balance', Receipt, '/clients', 'oae'],
  ['Expenses', 'costs spending', Receipt, '/finance/expenses', 'oa'],
  ['Reports', 'analytics export excel pdf', BarChart3, '/reports', 'oa'],
  ['Documents', 'files invoices bundles', FolderOpen, '/documents', 'oae'],
  ['UK ↔ NL transfers', 'intercompany', ArrowLeftRight, '/transfers', 'oa'],
  ['Mercer', 'matches back-to-back b2b buyer supplier offer', Repeat, '/mercer', 'oae'],
  ['Client payments', 'collections receipts owed overdue balance advance', Receipt, '/collections', 'oae'],
  ['Map clients', 'privacy access mapping employees reveal permissions', Users, '/map-clients', 'oa'],
  ['Tasks', 'todo instructions', ClipboardList, '/tasks', 'oae'],
  ['Team', 'commission performance staff', Users, '/team', 'oa'],
  ['Team chat', 'messages', MessageCircle, '/chat', 'oae'],
  ['Assistant', 'ai ask briefing', Sparkles, '/ai', 'o'],
  ['Settings', 'all modules preferences', Settings, '/settings', 'oae'],
];
const QUICK = ['Deals', 'New proforma', 'Record payment', 'Stock', 'Clients', 'Reports'];

const has = (q: string, ...parts: (string | undefined)[]) => parts.join(' ').toLowerCase().includes(q);

function results(s: AppState, raw: string): [string, Hit[]][] {
  const q = raw.trim().toLowerCase();
  const role = s.role[0];
  const screens = SCREENS.filter(([, , , , r]) => r.includes(role));
  if (!q) return [];
  const parties = s.role === 'employee' ? visibleClients(s) : [...visibleClients(s), ...suppliers(s)];
  return ([
    ['Go to', screens.filter(([t, k]) => has(q, t, k)).map(([t, , icon, href]) => ({ key: href, title: t, icon, href }))],
    ['Clients and suppliers', parties.filter((p) => has(q, p.name, p.country)).map((p) => ({ key: p.id, title: p.name, sub: `${p.kind === 'supplier' ? 'Supplier' : 'Client'} · ${p.country}`, icon: p.kind === 'supplier' ? Truck : Contact, href: `/client/${p.id}` }))],
    ['Products', s.products.filter((p) => has(q, p.brand, p.model, p.storage, p.colour)).map((p) => ({ key: p.id, title: `${p.brand} ${p.model}`, sub: `${p.storage} · ${p.colour}`, icon: Package, href: `/product/${p.id}` }))],
    ['Documents', visibleDocs(s).filter((d) => has(q, d.ref, partyName(s, d.partyId))).map((d) => ({ key: d.id, title: d.ref, sub: `${partyName(s, d.partyId)} · ${date(d.date)}`, value: docOutstanding(d) > 0 ? `${money(docOutstanding(d), d.currency)} due` : money(d.total, d.currency), icon: FileText, href: `/doc/${d.id}` }))],
    ['Deals', visibleDeals(s).filter((d) => has(q, d.ref, partyName(s, d.clientId ?? d.supplierId))).map((d) => ({ key: d.id, title: d.ref, sub: `${partyName(s, d.clientId ?? d.supplierId)} · ${d.status}`, icon: Handshake, href: `/deal/${d.id}` }))],
  ] as [string, Hit[]][]).filter(([, h]) => h.length).map(([g, h]) => [g, h.slice(0, 5)]);
}

function SearchPanel({ close }: { close: () => void }) {
  const t = useTheme();
  const s = useApp();
  const [q, setQ] = useState('');
  const found = results(s, q);
  const open = (href: string) => { close(); setTimeout(() => go(href), 60); };
  const role = s.role[0];
  const quick = SCREENS.filter(([title, , , , r]) => QUICK.includes(title) && r.includes(role));
  const recent = listedDocs(s).slice(0, 4);
  return (
    <View style={{ gap: 16, minHeight: 420 }}>
      <SearchBar autoFocus value={q} onChange={setQ} placeholder="Clients, products, INV-…, screens" onSubmit={() => { const first = found[0]?.[1][0]; if (first) open(first.href); }} />
      {!q.trim() ? (
        <Animated.View entering={FadeIn.duration(200)} style={{ gap: 16 }}>
          <View style={{ gap: 8 }}>
            <T v="overline" muted>Jump to</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {quick.map(([title, , Icon, href]) => (
                <Press key={href} onPress={() => open(href)} accessibilityLabel={title}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 7, height: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: t.outline }}>
                  <Icon size={15} color={t.text} strokeWidth={1.6} /><T v="small">{title}</T>
                </Press>
              ))}
            </View>
          </View>
          <View style={{ gap: 8 }}>
            <T v="overline" muted>Recent documents</T>
            <Group>{recent.map((d) => <ListRow key={d.id} left={<IconBadge icon={FileText} />} title={d.ref} sub={`${partyName(s, d.partyId)} · ${date(d.date)}`} chevron onPress={() => open(`/doc/${d.id}`)} />)}</Group>
          </View>
        </Animated.View>
      ) : found.length === 0 ? (
        <Empty title={`Nothing matches “${q.trim()}”`} sub="Try a client name, a model such as “A56”, or a reference such as “INV”." />
      ) : (
        found.map(([group, hits]) => (
          <Animated.View key={group} entering={FadeIn.duration(160)} style={{ gap: 8 }}>
            <Row between><T v="overline" muted>{group}</T><T v="caption" faint>{hits.length}</T></Row>
            <Group>{hits.map((h) => <ListRow key={h.key} left={<IconBadge icon={h.icon} />} title={h.title} sub={h.sub} value={h.value} chevron onPress={() => open(h.href)} />)}</Group>
          </Animated.View>
        ))
      )}
    </View>
  );
}

export function openSearch() {
  openSheet('Search', (close) => <SearchPanel close={close} />);
}
