import { ArrowLeftRight, BadgeCheck, BarChart3, Bell, BookOpen, Boxes, Building2, ClipboardList, Contact, DatabaseBackup, FolderOpen, History, KeyRound, Landmark, Mail, Megaphone, Percent, Receipt, Repeat, ShieldCheck, ShoppingCart, SlidersHorizontal, Tag, Truck, Users, Zap, Coins, FileCheck, type LucideIcon } from 'lucide-react-native';
import React, { useState } from 'react';

import { go } from '@/components/common';
import { Group, IconBadge, ListRow, SearchBar, Section } from '@/components/core';
import { Screen } from '@/components/screen';
import { useApp } from '@/store/store';
import WebSettings from '@/web/pages/settings';
import { withWeb } from '@/web/route';

export type Item = [string, string, LucideIcon, string, string];
// title, subtitle, icon, route, roles (o = owner, a = admin, e = employee)
export const SECTIONS: [string, Item[]][] = [
  ['People', [
    ['User management', 'Accounts, probation, devices', Users, '/settings/users', 'o'], ['Role permissions', 'What admins and employees can do', KeyRound, '/settings/permissions', 'o'],
    ['Client mapping and access', 'Who looks after which client, and who can see what', Contact, '/map-clients', 'oa'],
  ]],
  ['Business', [
    ['Company settings', 'VAT, numbering, terms', Building2, '/settings/company', 'o'], ['Exchange rates', 'Live rates and display currency', Coins, '/settings/currency', 'o'], ['Bank accounts', 'Per company', Landmark, '/settings/banks', 'o'], ['VAT and taxes', 'Edit categories and rates', Percent, '/settings/vat', 'oa'], ['Business rules', 'Approvals, margin, credit, reminders', SlidersHorizontal, '/settings/rules', 'o'],
    ['Commission rules', 'Basis, threshold, bonus', SlidersHorizontal, '/settings/commission', 'o'],
  ]],
  ['Catalogue', [
    ['Product categories', 'Master list', Boxes, '/settings/master?g=Product+categories', 'oa'], ['Brands', 'Master list', Boxes, '/settings/master?g=Brands', 'oa'], ['Colours', 'Master list', Boxes, '/settings/master?g=Colours', 'oa'],
    ['Storage', 'Master list', Boxes, '/settings/master?g=Storage', 'oa'], ['Specifications', 'Master list', Boxes, '/settings/master?g=Specifications', 'oa'],
    ['Warehouses', 'UK and NL', Boxes, '/settings/master?g=Warehouses', 'oa'], ['Shipping agents', 'Carriers', Truck, '/settings/master?g=Shipping+agents', 'oa'], ['Countries', 'Master list', Boxes, '/settings/master?g=Countries', 'oa'],
    ['Currencies', 'Master list', Coins, '/settings/master?g=Currencies', 'oa'], ['Payment terms', 'Master list', FileCheck, '/settings/master?g=Payment+terms', 'oa'], ['Expense categories', 'Master list', Receipt, '/settings/master?g=Expense+categories', 'oa'],
  ]],
  ['Communication', [
    ['Email templates', 'Pre-alert, arrival, shipping', Mail, '/settings/templates', 'o'], ['Email campaigns', 'Elastic Email', Megaphone, '/settings/campaigns', 'oa'], ['Notification preferences', 'What reaches you', Bell, '/settings/notifications', 'oae'],
  ]],
  ['Platform', [
    ['Security settings', 'Two-step, devices, privacy', ShieldCheck, '/settings/security', 'o'], ['Activity log', 'Every change, who and when', History, '/settings/activity', 'oa'], ['Backup status', 'Nightly copy and history', DatabaseBackup, '/settings/backup', 'o'],
    ['Compliance settings', 'Checklist and retention', BadgeCheck, '/settings/compliance', 'oa'], ['SOP and process guides', 'How we work', BookOpen, '/settings/sops', 'oae'],
  ]],
];

function MobileSettings() {
  const role = useApp().role;
  const [q, setQ] = useState('');
  const [lists, setLists] = useState(false);
  return (
    <Screen title="Settings" eyebrow="Company, people and rules">
      <SearchBar value={q} onChange={setQ} placeholder="Search settings" />
      {SECTIONS.map(([name, items]) => {
        const shown = items.filter((i) => i[4].includes(role[0]) && `${i[0]} ${i[1]}`.toLowerCase().includes(q.toLowerCase()));
        // The eleven master lists fold behind one row unless you are searching.
        const folded = name === 'Catalogue' && !q && !lists;
        const masters = shown.filter((i) => i[3].startsWith('/settings/master'));
        const rest = folded ? shown.filter((i) => !i[3].startsWith('/settings/master')) : shown;
        return shown.length ? (
          <Section key={name} title={name}>
            <Group>
              {rest.map(([title, sub, icon, href]) => <ListRow key={title} left={<IconBadge icon={icon} size={34} />} title={title} sub={sub} chevron onPress={() => go(href)} />)}
              {name === 'Catalogue' && !q && masters.length ? <ListRow left={<IconBadge icon={Boxes} size={34} />} title={lists ? 'Hide master lists' : 'Master lists'} sub={lists ? undefined : `${masters.length} lists · brands, colours, warehouses and more`} chevron={!lists} onPress={() => setLists(!lists)} /> : null}
            </Group>
          </Section>
        ) : null;
      })}
    </Screen>
  );
}

export default withWeb(MobileSettings, WebSettings);
