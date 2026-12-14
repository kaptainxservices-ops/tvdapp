import { Network, Plus, UserPlus } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';

import type { Party } from '@/data/types';
import { ago, compact } from '@/lib/format';
import { creditRows, me, suppliers, traders, userById, visibleClients } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { go } from './common';
import { Avatar, Button, Card, Chips, Field, Group, ListRow, Row, SearchBar, Section, Segmented, Stat, Status, T } from './core';
import { Select } from './form';
import { confirm, openSheet, pick, toast } from './overlay';
import { useTheme } from '@/theme';

/** Outstanding (all unpaid) and overdue (past due) shown as two separate figures, never blended into one number. */
function Owing({ r }: { r?: { owed: number; overdue: number; days: number; status: string } }) {
  const t = useTheme();
  const owed = r?.owed ?? 0;
  const overdue = r?.overdue ?? 0;
  return (
    <View style={{ alignItems: 'flex-end', gap: 1 }}>
      <T v="strong" style={{ fontVariant: ['tabular-nums'] }}>{compact(owed)}</T>
      <T v="caption" faint>outstanding</T>
      {overdue > 0
        ? <T v="caption" color={t.bad} style={{ fontFamily: 'Inter_600SemiBold' }}>{compact(overdue)} overdue · {r?.days}d</T>
        : <T v="caption" color={t.good}>{owed > 0 ? 'None overdue' : 'Settled'}</T>}
    </View>
  );
}

const canMap = (s: ReturnType<typeof useApp>) => s.role === 'owner' || (s.role === 'admin' && s.settings.adminPerms['Manage client mapping']);

export function Lead({ close }: { close: () => void }) {
  const s = useApp();
  const [name, setName] = useState('');
  const [country, setCountry] = useState('United Kingdom');
  return (
    <View style={{ gap: 14 }}>
      <Field label="Company name" value={name} onChangeText={setName} placeholder="e.g. Orbit Wireless Ltd" />
      <Select label="Country" value={country} selected={country} onPick={setCountry} items={s.settings.masters.Countries.map((c) => ({ key: c, title: c }))} />
      <T v="small" muted>The first person to register holds the claim. It is time-stamped.</T>
      <Button title="Register lead" disabled={name.trim().length < 3} onPress={() => { const first = act.registerLead(name.trim(), country); close(); toast(first ? 'Lead registered. You hold the claim.' : 'Already registered. A conflict has been raised.', !first); }} />
    </View>
  );
}

export function ClientDirectory({ initial = 'clients' }: { initial?: 'clients' | 'suppliers' }) {
  const s = useApp();
  const [tab, setTab] = useState<'clients' | 'suppliers' | 'leads'>(initial);
  const [q, setQ] = useState('');
  const [band, setBand] = useState<'All' | 'Risk' | 'Warning' | 'Healthy'>('All');
  const employee = s.role === 'employee';
  const manage = canMap(s);
  const credit = new Map(creditRows(s, 'ALL').map((r) => [r.client.id, r]));
  const match = (p: Party) => `${p.name} ${p.country}`.toLowerCase().includes(q.toLowerCase());
  const tabs = [{ key: 'clients' as const, label: 'Clients' }, ...(!employee ? [{ key: 'suppliers' as const, label: 'Suppliers' }] : []), { key: 'leads' as const, label: 'Leads' }];
  const leads = s.leads.filter((l) => !employee || l.byId === me(s).id || l.conflictById === me(s).id);

  const addParty = (kind: 'client' | 'supplier') => openSheet(`Add ${kind}`, (close) => <AddParty kind={kind} close={close} />);

  return (
    <>
      {manage ? <Button kind="secondary" icon={Network} title="Map clients and manage access" onPress={() => go('/map-clients')} /> : null}
      <Segmented value={tab} onChange={setTab} options={tabs} />
      {tab === 'clients' || tab === 'suppliers' ? <SearchBar value={q} onChange={setQ} placeholder={`Search ${tab}`} /> : null}
      {tab === 'clients' ? (
        <>
          <Card swatch="slate" style={{ gap: 6 }}>
            <Row gap={14}><Stat label="Owed" value={compact([...credit.values()].reduce((a, r) => a + r.owed, 0))} /><Stat label="Overdue" tone="bad" value={compact([...credit.values()].reduce((a, r) => a + r.overdue, 0))} /><Stat label="At risk" value={String([...credit.values()].filter((r) => r.status === 'Risk').length)} /></Row>
          </Card>
          <Chips bleed={false} value={band} onChange={setBand} options={(['All', 'Risk', 'Warning', 'Healthy'] as const).map((k) => ({ key: k, label: k === 'All' ? 'All clients' : k, count: k === 'All' ? credit.size : [...credit.values()].filter((r) => r.status === k).length }))} />
          <Group empty="No clients in this view">
            {visibleClients(s).filter(match).filter((c) => band === 'All' || credit.get(c.id)?.status === band).sort((a, b) => (credit.get(b.id)?.overdue ?? 0) - (credit.get(a.id)?.overdue ?? 0)).map((c) => <ListRow key={c.id} left={<Avatar name={c.name} size={36} />} title={c.name} sub={`${c.country} · ${userById(s, c.ownerId)?.name ?? 'Unassigned'}`} right={<Owing r={credit.get(c.id)} />} onPress={() => go(`/client/${c.id}`)} />)}
          </Group>
          {employee ? <T v="caption" faint center>You see only clients mapped to you. Lists cannot be exported or copied.</T> : <Button kind="secondary" icon={Plus} title="Add client" onPress={() => addParty('client')} />}
        </>
      ) : null}
      {tab === 'suppliers' ? (
        <>
          <Group>{suppliers(s).filter(match).map((c) => <ListRow key={c.id} left={<Avatar name={c.name} size={36} />} title={c.name} sub={c.country} value={`${c.reliability}/100`} valueSub="reliability" tone={c.reliability >= 88 ? 'good' : c.reliability >= 80 ? 'warn' : 'bad'} onPress={() => go(`/client/${c.id}`)} />)}</Group>
          <Button kind="secondary" icon={Plus} title="Add supplier" onPress={() => addParty('supplier')} />
        </>
      ) : null}
      {tab === 'leads' ? (
        <>
          <Button icon={UserPlus} title="Register a lead" onPress={() => openSheet('Register a lead', (close) => <Lead close={close} />)} />
          {leads.map((l) => (
            <Card key={l.id} style={{ gap: 8 }}>
              <Row between><T v="heading">{l.name}</T><Status s={l.status} /></Row>
              <T v="small" muted>{l.country} · held by {userById(s, l.byId)?.name} since {ago(l.at)}{l.conflictById ? ` · also claimed by ${userById(s, l.conflictById)?.name}` : ''}</T>
              {manage && l.status !== 'mapped' ? <Button small kind="secondary" title={l.status === 'conflict' ? 'Settle conflict' : 'Map to employee'} onPress={() => pick('Map this client to', traders(s).map((u) => ({ key: u.id, title: u.name, sub: u.id === l.byId ? 'Registered first' : u.title })), (u) => { act.mapLead(l.id, u); toast('Client mapped'); }, l.byId)} /> : null}
            </Card>
          ))}
          {!leads.length ? <T muted center>No leads registered.</T> : null}
        </>
      ) : null}
    </>
  );
}

export function AddParty({ kind, close }: { kind: 'client' | 'supplier'; close: () => void }) {
  const s = useApp();
  const [name, setName] = useState('');
  const [country, setCountry] = useState('United Kingdom');
  const [company, setCompany] = useState<'UK' | 'NL'>('UK');
  return (
    <View style={{ gap: 14 }}>
      <Field label="Name" value={name} onChangeText={setName} />
      <Select label="Country" value={country} selected={country} onPick={setCountry} items={s.settings.masters.Countries.map((c) => ({ key: c, title: c }))} />
      <Segmented value={company} onChange={setCompany} options={[{ key: 'UK', label: 'TVD UK' }, { key: 'NL', label: 'TVD NL' }]} />
      <Button title={`Add ${kind}`} disabled={name.trim().length < 3} onPress={() => { act.addParty({ name: name.trim(), kind, country, company }); close(); toast(`${name.trim()} added`); }} />
    </View>
  );
}
