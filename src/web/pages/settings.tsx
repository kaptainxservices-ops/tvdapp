/**
 * Website settings: every setting listed on the left, the chosen one open on the right.
 * The right pane is the same settings panel the phone uses (shown without its back button), so nothing is duplicated.
 */
import { Redirect, router, useGlobalSearchParams, useLocalSearchParams } from 'expo-router';
import { Boxes, ChevronDown } from 'lucide-react-native';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { SettingsSection } from '@/app/settings/[section]';
import { SECTIONS, type Item } from '@/app/settings/index';
import { ScreenEmbed } from '@/components/screen';
import { useApp } from '@/store/store';
import { Badge, go, SearchField } from '../ui';

const isMaster = (i: Item) => i[3].startsWith('/settings/master');
// Each setting is its own route, so the page remounts on every click: keep the list where it was.
const kept = { scroll: 0, lists: false, shown: false };

export default function WebSettings() {
  const s = useApp();
  const { section } = useLocalSearchParams<{ section?: string }>();
  const { g } = useGlobalSearchParams<{ g?: string }>();
  const [q, setQ] = useState('');
  const [lists, setListsState] = useState(kept.lists);
  const setLists = (v: boolean) => { kept.lists = v; setListsState(v); };
  const listRef = useRef<HTMLDivElement>(null);
  const animate = !kept.shown;
  useLayoutEffect(() => { if (listRef.current) listRef.current.scrollTop = kept.scroll; });
  useEffect(() => { kept.shown = true; }, []);
  const mine = SECTIONS.map(([name, items]) => [name, items.filter((i) => i[4].includes(s.role[0]))] as const);

  // Settings on its own opens the first setting this person can use.
  if (!section) {
    const all = mine.flatMap(([, items]) => items).filter((i) => i[3].startsWith('/settings/'));
    const first = all.find((i) => i[3] === '/settings/company') ?? all.find((i) => i[3] === '/settings/notifications') ?? all[0];
    return <Redirect href={(first?.[3] ?? '/settings/notifications') as never} />;
  }

  const current = `/settings/${section}${section === 'master' ? `?g=${(g ?? 'Brands').replace(/ /g, '+')}` : ''}`;
  const on = (i: Item) => i[3] === current;
  const pick = (i: Item) => (i[3].startsWith('/settings/') ? router.replace(i[3] as never) : go(i[3]));
  const showLists = lists || !!q || (section === 'master');

  return (
    <div className="w-pane" style={{ gridTemplateColumns: '330px minmax(0,1fr)' }}>
      <div className={`w-card${animate ? ' w-rise' : ''}`} style={{ padding: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ padding: '18px 18px 12px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <h1 className="w-heading" style={{ fontSize: 22 }}>Settings</h1>
            <div className="w-cap">Company, people and rules</div>
          </div>
          <SearchField value={q} onChange={setQ} placeholder="Search settings" width="100%" />
        </div>
        <div ref={listRef} onScroll={(e) => { kept.scroll = e.currentTarget.scrollTop; }} className="w-scroll" style={{ flex: 1, overflowY: 'auto', padding: '0 8px 14px' }}>
          {mine.map(([name, items]) => {
            const shown = items.filter((i) => `${i[0]} ${i[1]}`.toLowerCase().includes(q.trim().toLowerCase()));
            if (!shown.length) return null;
            const masters = shown.filter(isMaster);
            const rest = shown.filter((i) => !isMaster(i));
            return (
              <div key={name} style={{ marginTop: 10 }}>
                <div className="w-label" style={{ padding: '6px 12px' }}>{name}</div>
                {rest.map((i) => <SetRow key={i[0]} i={i} on={on(i)} onClick={() => pick(i)} />)}
                {masters.length && !q ? (
                  <div className="w-row click" role="button" tabIndex={0} aria-expanded={showLists} onClick={() => setLists(!showLists)} onKeyDown={(e) => { if (e.key === 'Enter') setLists(!showLists); }} style={{ padding: '9px 12px' }}>
                    <Badge icon={Boxes} size={32} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="w-strong">Master lists</div>
                      <div className="w-cap w-ell">{masters.length} lists · brands, colours, warehouses</div>
                    </div>
                    <span style={{ display: 'flex', transform: showLists ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }}><ChevronDown size={16} /></span>
                  </div>
                ) : null}
                {masters.length && showLists ? (
                  <div className="w-fade" style={{ marginLeft: q ? 0 : 22, borderLeft: q ? 0 : '1px solid var(--line)' }}>
                    {masters.map((i) => <SetRow key={i[0]} i={i} on={on(i)} onClick={() => pick(i)} small={!q} />)}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
      <div key={current} className="w-card w-fade" style={{ padding: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', alignItems: 'stretch' }}>
        <ScreenEmbed.Provider value={true}>
          <SettingsSection />
        </ScreenEmbed.Provider>
      </div>
    </div>
  );
}

function SetRow({ i, on, onClick, small }: { i: Item; on: boolean; onClick: () => void; small?: boolean }) {
  const [title, sub, icon] = i;
  return (
    <div className={`w-row click${on ? ' sel' : ''}`} role="button" tabIndex={0} aria-current={on ? 'page' : undefined} onClick={onClick} onKeyDown={(e) => { if (e.key === 'Enter') onClick(); }} style={{ padding: small ? '7px 12px' : '9px 12px' }}>
      {small ? null : <Badge icon={icon} size={32} />}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className={small ? 'w-small' : 'w-strong'} style={small ? { color: 'var(--text)' } : undefined}>{title}</div>
        {small ? null : <div className="w-cap w-ell">{sub}</div>}
      </div>
    </div>
  );
}
