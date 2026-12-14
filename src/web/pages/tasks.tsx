/** Website tasks: what needs doing, grouped by when it is due, with who is carrying what on the side. */
import { Check, Plus } from 'lucide-react-native';
import React, { useState } from 'react';

import { openSheet, toast } from '@/components/overlay';
import { NewTaskFor } from '@/components/tasks';
import type { Task } from '@/data/types';
import { date, daysAgo, plural } from '@/lib/format';
import { me, userById } from '@/store/selectors';
import { act, useApp } from '@/store/store';
import { useAssistContext } from '../assist';
import { Avatar, Btn, Card, Chips, Empty, go, Grid, IconBtn, Pill, Progress, Section } from '../ui';

type Tab = 'open' | 'done';
const GROUPS: { key: string; title: string; test: (late: number) => boolean }[] = [
  { key: 'late', title: 'Late', test: (d) => d > 0 },
  { key: 'today', title: 'Today', test: (d) => d === 0 },
  { key: 'week', title: 'This week', test: (d) => d < 0 && d >= -7 },
  { key: 'later', title: 'Later', test: (d) => d < -7 },
];

const dueLabel = (t: Task) => {
  const d = daysAgo(t.due);
  if (t.done) return `Due ${date(t.due)}`;
  if (d > 0) return `${plural(d, 'day')} late`;
  if (d === 0) return 'Due today';
  if (d === -1) return 'Due tomorrow';
  return `Due ${date(t.due)}`;
};

export default function WebTasks() {
  const s = useApp();
  useAssistContext({ page: 'tasks' });
  const user = me(s);
  const lead = s.role !== 'employee';
  const [tab, setTab] = useState<Tab>('open');
  const [who, setWho] = useState<string | undefined>();
  const mine = s.tasks.filter((t) => (lead ? true : t.assigneeId === user.id));
  const shown = mine.filter((t) => t.done === (tab === 'done') && (!who || t.assigneeId === who));
  const open = mine.filter((t) => !t.done);
  const late = open.filter((t) => daysAgo(t.due) > 0);
  const people = s.users.filter((u) => u.role !== 'owner' && u.active);

  const toggle = (t: Task) => { act.toggleTask(t.id); toast(t.done ? 'Task reopened' : 'Task done'); };
  const give = (id: string) => openSheet('New task', (close) => <NewTaskFor to={id} close={close} />);

  const list = (tasks: Task[]) => (
    <div className="w-card" style={{ padding: 6 }}>
      <div className="w-list">
        {tasks.map((t) => <TaskRow key={t.id} t={t} lead={lead} onToggle={() => toggle(t)} />)}
      </div>
    </div>
  );

  return (
    <div className="w-scroll" style={{ position: 'absolute', inset: 0, overflowY: 'auto' }}>
      <div style={{ maxWidth: 1180, margin: '0 auto', padding: '8px 32px 56px' }}>
        <header className="w-rise" style={{ marginBottom: 22 }}>
          <h1 className="w-title">Tasks</h1>
          <div className="w-eyebrow" style={{ marginTop: 2 }}>
            {open.length ? `${plural(open.length, 'open task')}${late.length ? `, ${late.length} late` : ''}` : 'Nothing open right now'}
          </div>
        </header>
        <Grid cols={lead ? 'minmax(0,1fr) 340px' : 'minmax(0,1fr) 300px'} gap={24}>
          <div className="w-stagger" style={{ display: 'flex', flexDirection: 'column', gap: 22, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <Chips value={tab} onChange={setTab} items={[{ key: 'open', label: 'Open', count: open.length }, { key: 'done', label: 'Done' }]} />
              {who ? <Btn size="xs" kind="ghost" onClick={() => setWho(undefined)}>{userById(s, who)?.name.split(' ')[0]}’s tasks · Show everyone</Btn> : null}
            </div>
            {shown.length === 0 ? (
              <Card><Empty title={tab === 'open' ? 'All clear' : 'Nothing finished yet'} sub={tab === 'open' ? (lead ? 'Give someone a task from the list on the right, or from New at the top.' : 'When someone gives you a task it shows up here.') : undefined} /></Card>
            ) : tab === 'done' ? list([...shown].sort((a, b) => b.due.localeCompare(a.due))) : GROUPS.map((g) => {
              const tasks = shown.filter((t) => g.test(daysAgo(t.due))).sort((a, b) => a.due.localeCompare(b.due) || (b.priority === 'High' ? 1 : 0) - (a.priority === 'High' ? 1 : 0));
              return tasks.length ? (
                <Section key={g.key} title={g.title} sub={plural(tasks.length, 'task')}>{list(tasks)}</Section>
              ) : null;
            })}
          </div>

          <aside style={{ position: 'sticky', top: 8, display: 'flex', flexDirection: 'column', gap: 20 }}>
            {lead ? (
              <Section title="Who is carrying what" sub="Click someone to see only their tasks">
                <div className="w-card" style={{ padding: 6 }}>
                  <div className="w-list">
                    {people.map((u) => {
                      const theirs = s.tasks.filter((t) => t.assigneeId === u.id);
                      const o = theirs.filter((t) => !t.done);
                      const l = o.filter((t) => daysAgo(t.due) > 0).length;
                      return (
                        <div key={u.id} className={`w-row click${who === u.id ? ' sel' : ''}`} role="button" tabIndex={0}
                          onClick={() => setWho(who === u.id ? undefined : u.id)} onKeyDown={(e) => { if (e.key === 'Enter') setWho(who === u.id ? undefined : u.id); }}>
                          <Avatar name={u.name} size={36} />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div className="w-strong w-ell">{u.name}</div>
                            <div className="w-small w-ell">{o.length ? `${o.length} open${l ? ` · ${l} late` : ''}` : 'Nothing open'}</div>
                          </div>
                          {l ? <Pill tone="bad">{l} late</Pill> : null}
                          <span onClick={(e) => e.stopPropagation()}><IconBtn icon={Plus} small label={`Give ${u.name.split(' ')[0]} a task`} onClick={() => give(u.id)} /></span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </Section>
            ) : (
              <Card style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="w-section">Your list</div>
                <div className="w-figure" style={{ fontSize: 34 }}>{mine.filter((t) => t.done).length}<span className="w-small" style={{ marginLeft: 6 }}>of {mine.length} done</span></div>
                <Progress value={mine.length ? mine.filter((t) => t.done).length / mine.length : 0} tone="good" />
                <div className="w-small">{late.length ? `${plural(late.length, 'task')} past the due date. Start with ${late[0].title.toLowerCase()}.` : 'Nothing is late. Nice work.'}</div>
              </Card>
            )}
          </aside>
        </Grid>
      </div>
    </div>
  );
}

function TaskRow({ t, lead, onToggle }: { t: Task; lead: boolean; onToggle: () => void }) {
  const s = useApp();
  const late = !t.done && daysAgo(t.due) > 0;
  const deal = t.related ? s.deals.find((d) => d.ref === t.related) : undefined;
  return (
    <div className="w-row w-fade" style={{ alignItems: 'flex-start' }}>
      <button type="button" onClick={onToggle} aria-label={t.done ? `Reopen: ${t.title}` : `Mark done: ${t.title}`} aria-pressed={t.done}
        className="w-check" data-on={t.done ? '1' : undefined}>
        {t.done ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
      </button>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="w-strong" style={{ textDecoration: t.done ? 'line-through' : undefined, color: t.done ? 'var(--text3)' : undefined }}>{t.title}</div>
        <div className="w-small" style={{ marginTop: 2 }}>
          {lead ? `${userById(s, t.assigneeId)?.name ?? 'Someone'} · ` : ''}from {userById(s, t.byId)?.name.split(' ')[0] ?? 'the team'}
          {deal ? <> · <a className="w-link" onClick={() => go(`/deal/${deal.id}`)} role="link" tabIndex={0}>{deal.ref}</a></> : t.related ? ` · ${t.related}` : ''}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
        {t.priority === 'High' && !t.done ? <Pill tone="bad">High</Pill> : null}
        <span className="w-cap" style={{ color: late ? 'var(--bad)' : undefined, fontWeight: late ? 600 : undefined }}>{dueLabel(t)}</span>
      </div>
    </div>
  );
}
