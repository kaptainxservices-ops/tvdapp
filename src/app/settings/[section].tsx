import { useLocalSearchParams } from 'expo-router';
import { BookOpen, DatabaseBackup, Plus, RefreshCw, Trash2, TriangleAlert } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';

import { openSop } from '../compliance';
import { go } from '@/components/common';
import { Avatar, Button, Card, Chips, Field, Group, KV, ListRow, Pill, Press, Progress, Row, Section, Segmented, T, Toggle } from '@/components/core';
import { priceInput, Select } from '@/components/form';
import { confirm, openSheet, toast, undoable } from '@/components/overlay';
import { rateLine } from '@/lib/display';
import { Restricted, Screen } from '@/components/screen';
import { SOPS } from '@/data/sops';
import type { CompanyId, Currency, Role, Settings } from '@/data/types';
import { ago, FX, money, time } from '@/lib/format';
import { userById, visibleDocs } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { useTheme } from '@/theme';
import WebSettings from '@/web/pages/settings';
import { withWeb } from '@/web/route';

const Switch = ({ label, sub, value, onChange }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void }) => (
  <Row between gap={12} style={{ padding: 14 }}>
    <View style={{ flex: 1 }}><T v="strong">{label}</T>{sub ? <T v="small" muted>{sub}</T> : null}</View>
    <Toggle label={label} value={value} onChange={onChange} />
  </Row>
);

function VatEditor({ name, rate, close }: { name?: string; rate?: number; close: () => void }) {
  const s = useApp();
  const [n, setN] = useState(name ?? '');
  const [r, setR] = useState(rate === undefined ? '' : String(+(rate * 100).toFixed(2)));
  const pct = Number(r.replace(/[^0-9.]/g, ''));
  const clash = !name && !!s.settings.vat[n.trim()];
  const used = name ? visibleDocs(s).filter((d) => d.vatCategory === name).length : 0;
  return (
    <View style={{ gap: 14 }}>
      {!name ? <Field label="Category name" value={n} onChangeText={setN} placeholder="e.g. Reduced rate" error={clash ? 'Already exists' : undefined} /> : null}
      <Field label="Rate (%)" keyboardType="decimal-pad" value={r} onChangeText={setR} placeholder="20" />
      <Button title="Save" disabled={!n.trim() || r === '' || !(pct >= 0 && pct <= 100) || clash} onPress={() => { act.setVat(n.trim(), pct / 100); close(); toast('Tax rate saved'); }} />
      {name && used ? <Button kind="secondary" title={`See ${used} document${used > 1 ? 's' : ''} with this category`} onPress={() => { close(); go(`/documents?vat=${encodeURIComponent(name)}`); }} /> : null}
      {name ? <Button kind="ghost" title="Remove category" onPress={() => { close(); confirm({ title: `Remove ${name}?`, message: 'Existing documents keep their rate. You can undo this.', danger: true, confirm: 'Remove', onConfirm: () => undoable(`${name} removed`, () => act.removeVat(name)) }); }} /> : null}
    </View>
  );
}

function OneField({ label, initial, cta, onSave, close, multiline }: { label: string; initial?: string; cta: string; onSave: (v: string) => void; close: () => void; multiline?: boolean }) {
  const [v, setV] = useState(initial ?? '');
  return (
    <View style={{ gap: 14 }}>
      <Field label={label} value={v} onChangeText={setV} multiline={multiline} />
      <Button title={cta} disabled={!v.trim()} onPress={() => { onSave(v.trim()); close(); toast('Saved'); }} />
    </View>
  );
}

function Master({ group }: { group: string }) {
  const t = useTheme();
  const s = useApp();
  const list = s.settings.masters[group] ?? [];
  const editable = s.role === 'owner' || s.settings.adminPerms['Edit masters'];
  return (
    <Screen title={group} eyebrow="Master list">
      {editable ? <Button icon={Plus} title="Add" onPress={() => openSheet(`Add to ${group}`, (close) => <OneField label="Name" cta="Add" close={close} onSave={(v) => { if (!list.includes(v)) act.addMaster(group, v); }} />)} /> : null}
      <Group empty="This list is empty">
        {list.map((v) => <ListRow key={v} title={v} right={editable ? <Press accessibilityLabel={`Remove ${v}`} hitSlop={10} onPress={() => confirm({ title: `Remove ${v}?`, message: 'Existing records keep their value.', danger: true, confirm: 'Remove', onConfirm: () => { act.removeMaster(group, v); toast('Removed'); } })}><Trash2 size={16} color={t.text3} /></Press> : null} />)}
      </Group>
    </Screen>
  );
}

function Users() {
  const s = useApp();
  const edit = (id: string) => openSheet('Manage user', () => <UserSheet id={id} />);
  return (
    <Screen title="Users" eyebrow={`${s.users.length} accounts`}>
      <Button icon={Plus} title="Invite user" onPress={() => openSheet('Invite user', (close) => <Invite close={close} />)} />
      <Group>{s.users.map((u) => <ListRow key={u.id} left={<Avatar name={u.name} />} title={u.name} sub={`${u.role} · ${u.twoStep ? '2-step on' : '2-step off'}${u.probation ? ' · probation' : ''}`} value={!u.active ? 'Off' : u.deviceApproved ? '' : 'New device'} tone="warn" chevron onPress={() => edit(u.id)} />)}</Group>
    </Screen>
  );
}
function UserSheet({ id }: { id: string }) {
  const s = useApp();
  const u = userById(s, id)!;
  const owner = u.role === 'owner';
  return (
    <View style={{ gap: 4 }}>
      <T muted>{u.name} · {u.title}</T>
      <Switch label="Active" value={u.active} onChange={(v) => (owner ? toast('The owner account cannot be disabled', true) : act.updateUser(id, { active: v }))} />
      <Switch label="Probation mode" sub="Hides client contacts and bulk actions" value={u.probation} onChange={(v) => act.updateUser(id, { probation: v })} />
      <Switch label="Two-step login" value={u.twoStep} onChange={(v) => act.updateUser(id, { twoStep: v })} />
      <Switch label="Device approved" sub="Only approved devices can sign in" value={u.deviceApproved} onChange={(v) => act.updateUser(id, { deviceApproved: v })} />
    </View>
  );
}
function Invite({ close }: { close: () => void }) {
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('employee');
  return (
    <View style={{ gap: 14 }}>
      <Field label="Full name" value={name} onChangeText={setName} />
      <Segmented value={role} onChange={setRole} options={[{ key: 'employee', label: 'Employee' }, { key: 'admin', label: 'Admin' }]} />
      <Button title="Send invite" disabled={name.trim().length < 3} onPress={() => { act.addUser(name.trim(), role); close(); toast('Invite sent (simulated). Starts in probation mode.'); }} />
    </View>
  );
}

function Company() {
  const s = useApp();
  const [id, setId] = useState<CompanyId>('UK');
  const c = s.companies[id];
  const edit = (label: string, key: 'vat' | 'address' | 'invPrefix' | 'terms') => openSheet(label, (close) => <OneField label={label} initial={c[key]} cta="Save" close={close} multiline={key === 'address'} onSave={(v) => act.updateCompany(id, { [key]: v })} />, c.name);
  return (
    <Screen title="Companies" eyebrow="Kept apart">
      <Segmented value={id} onChange={setId} options={[{ key: 'UK', label: 'TVD UK' }, { key: 'NL', label: 'TVD NL' }]} />
      <Group>
        <ListRow title="VAT number" sub={c.vat} chevron onPress={() => edit('VAT number', 'vat')} />
        <ListRow title="Invoice numbering" sub={`${c.invPrefix}-INV-${c.nextNo + 1} is next`} chevron onPress={() => edit('Number prefix', 'invPrefix')} />
        <ListRow title="Registered address" sub={c.address} chevron onPress={() => edit('Registered address', 'address')} />
        <ListRow title="Default payment terms" sub={c.terms} chevron onPress={() => edit('Default payment terms', 'terms')} />
      </Group>
      <Select label="Default bank" value={s.banks.find((b) => b.id === c.defaultBankId)?.name} selected={c.defaultBankId} onPick={(k) => { act.updateCompany(id, { defaultBankId: k }); toast('Default bank saved'); }} items={s.banks.filter((b) => b.company === id).map((b) => ({ key: b.id, title: b.name, value: b.currency }))} />
      <View style={{ gap: 6 }}><T v="caption" muted>Default currency</T><Chips bleed={false} value={c.currency} onChange={(v: Currency) => { act.updateCompany(id, { currency: v }); toast('Default currency saved'); }} options={['GBP', 'EUR', 'USD'] as const} /></View>
    </Screen>
  );
}

function NewBank({ close }: { close: () => void }) {
  const [company, setCompany] = useState<CompanyId>('UK');
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState<Currency>('GBP');
  const [opening, setOpening] = useState('');
  return (
    <View style={{ gap: 14 }}>
      <Segmented value={company} onChange={setCompany} options={[{ key: 'UK', label: 'TVD UK' }, { key: 'NL', label: 'TVD NL' }]} />
      <Field label="Account name" value={name} onChangeText={setName} />
      <Chips bleed={false} value={currency} onChange={setCurrency} options={['GBP', 'EUR', 'USD'] as const} />
      <Field label="Opening balance" keyboardType="decimal-pad" value={opening} onChangeText={setOpening} />
      <Button title="Add account" disabled={name.trim().length < 3} onPress={() => { act.addBank({ company, name: name.trim(), currency, opening: priceInput(opening) }); close(); toast('Bank account added'); }} />
    </View>
  );
}

function Templates() {
  const s = useApp();
  return (
    <Screen title="Email templates" eyebrow="Owner editable">
      <T muted>Placeholders: {'{contact} {deal} {products} {amount} {company}'}</T>
      <Group>{Object.entries(s.settings.templates).map(([name, tpl]) => <ListRow key={name} title={name} sub={tpl.subject} chevron onPress={() => openSheet(name, (close) => <TemplateForm name={name} close={close} />)} />)}</Group>
    </Screen>
  );
}
function TemplateForm({ name, close }: { name: string; close: () => void }) {
  const s = useApp();
  const [subject, setSubject] = useState(s.settings.templates[name].subject);
  const [body, setBody] = useState(s.settings.templates[name].body);
  return (
    <View style={{ gap: 14 }}>
      <Field label="Subject" value={subject} onChangeText={setSubject} />
      <Field label="Body" multiline value={body} onChangeText={setBody} style={{ minHeight: 180 }} />
      <Button title="Save template" onPress={() => { act.saveTemplate(name, { subject, body }); close(); toast('Template saved'); }} />
    </View>
  );
}

const CAMPAIGNS = [
  { name: 'November stock list', sent: 412, opened: 58, status: 'Sent' },
  { name: 'Black Friday A56 offer', sent: 188, opened: 64, status: 'Sent' },
  { name: 'December availability', sent: 0, opened: 0, status: 'Draft' },
];

export function SettingsSection() {
  const t = useTheme();
  const s = useApp();
  const { section, g } = useLocalSearchParams<{ section: string; g?: string }>();
  const [log, setLog] = useState<'All' | 'Unusual'>('All');
  const [campaigns, setCampaigns] = useState(CAMPAIGNS);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Settings>) => act.setSettings(patch);
  const ownerOnly = ['users', 'permissions', 'company', 'currency', 'banks', 'commission', 'templates', 'security', 'backup', 'mercer'];
  if (ownerOnly.includes(section) && s.role !== 'owner') return <Restricted what="This setting" />;
  if (s.role === 'employee' && !['notifications', 'sops'].includes(section)) return <Restricted what="This setting" />;

  if (section === 'master') return <Master group={g ?? 'Brands'} />;
  if (section === 'users') return <Users />;
  if (section === 'company') return <Company />;
  if (section === 'templates') return <Templates />;

  if (section === 'permissions') {
    return (
      <Screen title="Permissions" eyebrow="Role access">
        <Section title="Admin"><Card pad={0}>{Object.entries(s.settings.adminPerms).map(([k, v]) => <Switch key={k} label={k} value={v} onChange={(x) => set({ adminPerms: { ...s.settings.adminPerms, [k]: x } })} />)}</Card></Section>
        <Section title="Employee"><Card pad={0}>
          <Switch label="Hide cost prices" value={s.settings.hideCost} onChange={(v) => set({ hideCost: v })} />
          <Press onPress={() => go('/map-clients')} accessibilityLabel="Open client privacy rules" style={{ padding: 14 }}><T v="strong">Client privacy and access</T><T v="caption" faint>What is hidden by default, who has a window open, and the audit trail</T></Press>
          <Switch label="Block bulk export of client data" value={s.settings.blockExport} onChange={(v) => set({ blockExport: v })} />
        </Card></Section>
        <Card><T v="small" muted>Employees always see only their mapped clients, deals, tasks and performance. The AI assistant is owner-only and cannot be granted.</T></Card>
      </Screen>
    );
  }
  if (section === 'security') {
    return (
      <Screen title="Security" eyebrow="Protection">
        <Card pad={0}>
          <Switch label="Two-step login" sub="Required for every account" value={s.settings.twoStep} onChange={(v) => set({ twoStep: v })} />
          <Switch label="Approved devices only" value={s.settings.approvedDevicesOnly} onChange={(v) => set({ approvedDevicesOnly: v })} />
          <Switch label="Watermarked PDFs" sub="Staff name across every preview and download" value={s.settings.watermark} onChange={(v) => set({ watermark: v })} />
          <Switch label="No bulk export or copying" value={s.settings.blockExport} onChange={(v) => set({ blockExport: v })} />
          <Switch label="Unusual activity alerts" value={s.settings.unusualAlerts} onChange={(v) => set({ unusualAlerts: v })} />
        </Card>
        <Section title="Devices waiting for approval">
          <Group empty="No devices waiting">{s.users.filter((u) => !u.deviceApproved).map((u) => <ListRow key={u.id} title={`${u.name} · iPhone`} sub="First sign-in from Rotterdam" right={<Button small title="Approve" onPress={() => confirm({ title: 'Approve device?', message: `${u.name} will be able to sign in from it.`, confirm: 'Approve', onConfirm: () => { act.updateUser(u.id, { deviceApproved: true }); toast('Device approved'); } })} />} />)}</Group>
        </Section>
        <Button kind="secondary" title="Temporary access and reassignment" onPress={() => go('/clients')} />
        <Button kind="ghost" title="Open activity log" onPress={() => go('/settings/activity')} />
      </Screen>
    );
  }
  if (section === 'activity') {
    const list = s.activity.filter((a) => log === 'All' || a.unusual);
    return (
      <Screen title="Activity log" eyebrow="Full audit trail">
        {s.settings.unusualAlerts && s.activity.some((a) => a.unusual) ? (
          <Card style={{ borderColor: t.warn, gap: 6 }}><Row><TriangleAlert size={16} color={t.warn} /><T v="strong">Unusual activity</T></Row><T v="small" muted>Daan Bakker opened 31 client records in 4 minutes while on probation.</T></Card>
        ) : null}
        <Segmented value={log} onChange={setLog} options={[{ key: 'All', label: 'All' }, { key: 'Unusual', label: 'Unusual' }]} />
        <Group empty="Nothing recorded">{list.slice(0, 60).map((a) => <ListRow key={a.id} left={<Avatar name={userById(s, a.userId)?.name ?? '?'} size={34} />} title={a.action} sub={`${a.target}${a.before ? ` · ${a.before} → ${a.after}` : ''}\n${userById(s, a.userId)?.name} · ${ago(a.at)}`} right={a.unusual ? <Pill label="Unusual" tone="warn" /> : null} />)}</Group>
      </Screen>
    );
  }
  if (section === 'currency') {
    const fx = s.settings.fx;
    const prev = s.settings.fxPrev;
    return (
      <Screen title="Exchange rates" eyebrow="Reference rates">
        <Card style={{ gap: 6 }}>
          <Row between><T v="strong">Updated automatically</T><Pill label="Simulated feed" tone="warn" /></Row>
          <T v="small" muted>{rateLine(s)}</T>
          <Button small icon={RefreshCw} kind="secondary" title="Refresh rates now" onPress={() => { act.refreshRates(); toast('Rates refreshed'); }} />
        </Card>
        <Group>{(['EUR', 'USD'] as const).map((c) => {
          const now = 1 / fx[c]; const before = 1 / prev[c]; const ch = ((now - before) / before) * 100;
          return <ListRow key={c} title={`1 GBP in ${c}`} sub={`${s.banks.filter((b) => b.currency === c).length} bank accounts in ${c}`} value={now.toFixed(4)} valueSub={`${ch >= 0 ? '▲' : '▼'} ${Math.abs(ch).toFixed(2)}%`} tone={ch >= 0 ? 'good' : 'bad'} />;
        })}</Group>
        <View style={{ gap: 6 }}><T v="caption" muted>Show deal values in</T><Chips bleed={false} value={s.settings.displayCurrency} onChange={(c) => act.setDisplayCurrency(c)} options={[{ key: 'DEAL', label: "Each deal's own" }, { key: 'GBP', label: 'GBP' }, { key: 'EUR', label: 'EUR' }, { key: 'USD', label: 'USD' }]} /></View>
        <T v="caption" faint>Applies to Deals, deal pages and reports. The rate used on each posting is recorded with it.</T>
        <Button kind="secondary" title="Set company default currency" onPress={() => go('/settings/company')} />
      </Screen>
    );
  }
  if (section === 'banks') {
    return (
      <Screen title="Bank accounts" eyebrow="Separate ledgers">
        <Button icon={Plus} title="Add bank account" onPress={() => openSheet('New bank account', (close) => <NewBank close={close} />)} />
        {(['UK', 'NL'] as const).map((c) => <Section key={c} title={`TVD ${c}`}><Group>{s.banks.filter((b) => b.company === c).map((b) => <ListRow key={b.id} title={b.name} sub={`${b.currency} · ${b.account} · ${b.sortOrIban}`} chevron onPress={() => go(`/finance/bank/${b.id}`)} />)}</Group></Section>)}
      </Screen>
    );
  }
  if (section === 'vat') {
    return (
      <Screen title="VAT and taxes" eyebrow="Your rules">
        <T muted>Every proforma, invoice and note uses these rates. Changing a rate affects new documents only; issued ones keep the rate they were created with.</T>
        <Group empty="No tax categories">{Object.entries(s.settings.vat).map(([k, v]) => (
          <ListRow key={k} title={k} value={`${+(v * 100).toFixed(2)}%`} sub={`${s.docs.filter((d) => d.type === 'INV' && d.vatCategory === k).length} sales invoices`} chevron
            onPress={() => openSheet(k, (close) => <VatEditor name={k} rate={v} close={close} />)} />
        ))}</Group>
        <Button icon={Plus} title="Add a tax category" onPress={() => openSheet('New tax category', (close) => <VatEditor close={close} />)} />
        <Group><ListRow title="TVD UK VAT number" sub={s.companies.UK.vat} /><ListRow title="TVD NL VAT number" sub={s.companies.NL.vat} /></Group>
        <Button kind="secondary" title="VAT report" onPress={() => go(`/reports?r=${encodeURIComponent('VAT categories')}`)} />
      </Screen>
    );
  }
  if (section === 'rules') {
    const r = s.settings.rules;
    const num = (v: string) => Math.max(0, Number(v.replace(/[^0-9.]/g, '')) || 0);
    return (
      <Screen title="Business rules" eyebrow="Edit anytime">
        <T muted>These drive approvals, warnings and reminders across the app.</T>
        <Field label="Approval needed above" prefix="£" keyboardType="number-pad" value={String(r.approvalLimit)} onChangeText={(v) => act.setRules({ approvalLimit: num(v) })} />
        <Field label="Minimum margin (%)" keyboardType="decimal-pad" value={String(r.marginFloor)} onChangeText={(v) => act.setRules({ marginFloor: num(v) })} />
        <Field label="Warn when credit used reaches (%)" keyboardType="number-pad" value={String(r.creditWarnPct)} onChangeText={(v) => act.setRules({ creditWarnPct: num(v) })} />
        <Field label="Mark at risk when credit used reaches (%)" keyboardType="number-pad" value={String(r.creditRiskPct)} onChangeText={(v) => act.setRules({ creditRiskPct: num(v) })} />
        <Field label="Remind before a payment is due (days)" keyboardType="number-pad" value={String(r.reminderDays)} onChangeText={(v) => act.setRules({ reminderDays: num(v) })} />
        <Field label="Default payment terms (days)" keyboardType="number-pad" value={String(r.paymentTermsDays)} onChangeText={(v) => act.setRules({ paymentTermsDays: num(v) })} />
        <T v="caption" faint>Saved as you type.</T>
      </Screen>
    );
  }
  if (section === 'commission') {
    const c = s.settings.commission;
    const patch = (p: Partial<typeof c>) => set({ commission: { ...c, ...p } });
    return (
      <Screen title="Commission rules" eyebrow="Your rules">
        <View style={{ gap: 6 }}><T v="caption" muted>Calculate on</T><Segmented value={c.basis} onChange={(basis) => patch({ basis })} options={[{ key: 'profit', label: 'Gross profit' }, { key: 'sales', label: 'Sales value' }]} /></View>
        <Field label="Bonus threshold per month" prefix="£" keyboardType="number-pad" value={String(c.threshold)} onChangeText={(v) => patch({ threshold: priceInput(v) })} />
        <Field label="Bonus above threshold (%)" keyboardType="decimal-pad" value={String(c.bonusPct)} onChangeText={(v) => patch({ bonusPct: Math.min(100, priceInput(v)) })} />
        <Card pad={0}><Switch label="Pay on collected deals only" value={c.payOnCollectedOnly} onChange={(v) => patch({ payOnCollectedOnly: v })} /></Card>
        <Section title="Personal rate">
          <Group>{s.users.filter((u) => u.role === 'employee').map((u) => <ListRow key={u.id} title={u.name} value={`${u.commissionPct}%`} chevron onPress={() => openSheet(`${u.name} · rate %`, (close) => <OneField label="Commission %" initial={String(u.commissionPct)} cta="Save" close={close} onSave={(v) => act.updateUser(u.id, { commissionPct: Math.min(100, priceInput(v)) })} />)} />)}</Group>
        </Section>
        <Button title="View commission sheet" onPress={() => go('/team/commission')} />
        <T v="caption" faint center>Sample rules. Final commission rules are an open point to confirm.</T>
      </Screen>
    );
  }
  if (section === 'notifications') {
    return (
      <Screen title="Notifications" eyebrow="Preferences">
        <Card pad={0}>{Object.entries(s.settings.notify).filter(([k]) => s.role === 'owner' || k !== 'AI insights').map(([k, v]) => <Switch key={k} label={k} value={v} onChange={(x) => set({ notify: { ...s.settings.notify, [k]: x } })} />)}</Card>
        <T v="caption" faint center>Push notifications are simulated in this prototype.</T>
      </Screen>
    );
  }
  if (section === 'backup') {
    return (
      <Screen title="Backups" eyebrow="Your copy of everything">
        <Card style={{ gap: 10 }}>
          <Row><DatabaseBackup size={18} color={t.good} /><T v="heading">Healthy</T></Row>
          <KV k="Nightly copy to owner's laptop" v={`${ago(s.settings.lastBackup)} · ${time(s.settings.lastBackup)}`} />
          <KV k="Daily database backup" v="Completed" /><KV k="Point-in-time restore" v="Any second, last 7 days" /><KV k="Off-site copy" v="In sync" /><KV k="Documents included" v={String(s.docs.length)} />
          <Button small title={busy ? 'Backing up…' : 'Back up now'} disabled={busy} onPress={() => { setBusy(true); setTimeout(() => { setBusy(false); act.runBackup(); toast('Backup complete (simulated)'); }, 1400); }} />
          {busy ? <Progress value={1} tone="good" /> : null}
        </Card>
        <Card style={{ gap: 6 }}><T v="strong">History moved from the current system</T><T v="small" muted>Planned for Stage 1. This prototype shows sample records only.</T><Progress value={1} tone="good" /></Card>
        <Card style={{ gap: 6 }}><T v="strong">Web app for Mac and Windows</T><T v="small" muted>The same system installs from the browser on a laptop and stays up to date. This preview is the iPhone experience.</T></Card>
      </Screen>
    );
  }
  if (section === 'mercer') {
    return (
      <Screen title="Mercer" eyebrow="Integration preview">
        <Card style={{ gap: 8 }}>
          <Row between><T v="heading">Live link</T><Pill label="Simulated" tone="warn" /></Row>
          <KV k="Matched deals" v="Import into back-to-back" /><KV k="Inventory" v="Shared with Mercer" /><KV k="Last sync" v="Today 09:00" />
        </Card>
        <Button title="View matched deals" onPress={() => go('/mercer')} />
        <Button kind="secondary" title="Test connection" onPress={() => toast('Connection healthy (simulated)')} />
      </Screen>
    );
  }
  if (section === 'campaigns') {
    return (
      <Screen title="Email campaigns" eyebrow="Elastic Email">
        <Button icon={Plus} title="New campaign" onPress={() => openSheet('New campaign', (close) => <OneField label="Campaign name" cta="Save draft" close={close} onSave={(name) => setCampaigns((c) => [{ name, sent: 0, opened: 0, status: 'Draft' }, ...c])} />)} />
        {campaigns.map((c, i) => (
          <Card key={c.name} style={{ gap: 8 }}>
            <Row between><T v="strong" style={{ flex: 1 }}>{c.name}</T><Pill label={c.status} tone={c.status === 'Sent' ? 'good' : 'warn'} /></Row>
            {c.status === 'Sent' ? <><T v="small" muted>{c.sent} sent · {c.opened}% opened</T><Progress value={c.opened / 100} /></>
              : <Button small title="Send campaign" onPress={() => confirm({ title: 'Send campaign?', message: `${c.name} goes to all subscribed buyers.`, confirm: 'Send', onConfirm: () => { setCampaigns((all) => all.map((x, k) => (k === i ? { ...x, status: 'Sent', sent: 196 } : x))); act.logEvent('Sent campaign', c.name); toast('Campaign sent (simulated)'); } })} />}
          </Card>
        ))}
      </Screen>
    );
  }
  if (section === 'compliance') {
    return (
      <Screen title="Compliance settings" eyebrow="Checklist and retention">
        <Group>{['VAT number verification', 'VAT category', 'Signed PO', 'Signed PI', 'Invoice', 'Shipping bill', 'AWB'].map((c) => <ListRow key={c} title={c} value="Required" />)}</Group>
        <Card><KV k="Document retention" v="Required statutory period" /><KV k="Sample setting" v="6 years (UK) · 7 years (NL)" /><KV k="Audit trail" v="Always on" /></Card>
        <Button title="Open compliance" onPress={() => go('/compliance')} />
      </Screen>
    );
  }
  if (section === 'sops') {
    return (
      <Screen title="Process guides" eyebrow="SOPs">
        <Group>{SOPS.map((p, i) => <ListRow key={p.title} left={<BookOpen size={18} color={t.accent} />} title={p.title} sub={p.sub} chevron onPress={() => openSop(i)} />)}</Group>
      </Screen>
    );
  }
  return <Screen title="Not found"><T muted>That setting does not exist. {money(0)}</T></Screen>;
}

export default withWeb(SettingsSection, WebSettings);
