/** Website building blocks, drawn in the phone app's style (see src/components/core.tsx for the originals). */
import { router, type Href } from 'expo-router';
import { ChevronDown, ChevronLeft, ChevronRight, Search, X, type LucideIcon } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';

import { statusTone, TONE_SWATCH } from '@/components/core';
import { initials } from '@/lib/format';
import type { Swatch, Tone } from '@/theme';

export type CSS = React.CSSProperties;
export const go = (href: string) => router.push(href as Href);
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/** Lucide icons take a colour prop, not CSS; wrap them so they inherit `currentColor`. */
export function Icon({ icon: I, size = 18, stroke = 1.7, color }: { icon: LucideIcon; size?: number; stroke?: number; color?: string }) {
  return <span style={{ display: 'inline-flex', flexShrink: 0, color }}><I size={size} strokeWidth={stroke} color={color ?? 'currentColor'} /></span>;
}

/* ───────── page ───────── */
/** The scrolling page: big title like the app, quiet sub-line, actions on the right. */
export function Page({ title, sub, actions, children, width = 1320, back }: { title?: React.ReactNode; sub?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; width?: number; back?: { label: string; href: string } }) {
  return (
    <div className="w-scroll" style={{ position: 'absolute', inset: 0, overflowY: 'auto', overflowX: 'hidden' }}>
      <div style={{ maxWidth: width, margin: '0 auto', padding: '8px 32px 56px' }}>
        {back ? (
          <button type="button" onClick={() => (router.canGoBack() ? router.back() : go(back.href))} className="w-btn ghost xs w-fade" style={{ marginLeft: -10, marginBottom: 4 }}>
            <Icon icon={ChevronLeft} size={14} />{back.label}
          </button>
        ) : null}
        {title ? (
          <header className="w-rise" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24, marginBottom: 22, position: 'relative', zIndex: 20 }}>
            <div style={{ minWidth: 0 }}>
              <h1 className="w-title">{title}</h1>
              {sub ? <div className="w-eyebrow" style={{ marginTop: 2 }}>{sub}</div> : null}
            </div>
            {actions ? <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>{actions}</div> : null}
          </header>
        ) : null}
        <div className="w-stagger" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>{children}</div>
      </div>
    </div>
  );
}

export function Grid({ cols, gap = 20, children, style, className }: { cols: string; gap?: number; children: React.ReactNode; style?: CSS; className?: string }) {
  return <div className={className} style={{ display: 'grid', gridTemplateColumns: cols, gap, alignItems: 'start', ...style }}>{children}</div>;
}

export function Card({ children, pad = 20, lift, onClick, style, className }: { children: React.ReactNode; pad?: number; lift?: boolean; onClick?: () => void; style?: CSS; className?: string }) {
  return (
    <div className={cx('w-card', (lift || onClick) && 'lift', className)} onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter') onClick(); } : undefined} style={{ padding: pad, ...style }}>
      {children}
    </div>
  );
}

/** A gradient "swatch" card with grain and a glow, like the app's GrainCard. */
export function Hero({ swatch = 'slate', children, style, onClick, className }: { swatch?: Swatch; children: React.ReactNode; style?: CSS; onClick?: () => void; className?: string }) {
  return <div className={cx('w-hero', swatch, onClick && 'lift', className)} onClick={onClick} role={onClick ? 'button' : undefined} style={{ padding: 24, ...style }}>{children}</div>;
}

/** Section heading with an optional "See all" pill, like the app. */
export function Section({ title, sub, action, onAction, right, children }: { title: string; sub?: string; action?: string; onAction?: () => void; right?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 36 }}>
        <div style={{ minWidth: 0 }}>
          <h2 className="w-section">{title}</h2>
          {sub ? <div className="w-cap" style={{ marginTop: 1 }}>{sub}</div> : null}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {right}
          {action && onAction ? <Btn kind="secondary" size="xs" onClick={onAction}>{action}</Btn> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

/* ───────── controls ───────── */
export function Btn({ children, kind = 'secondary', size, icon, onClick, disabled, style, title, type = 'button' }: {
  children?: React.ReactNode; kind?: 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger' | 'glass' | 'light'; size?: 'sm' | 'xs'; icon?: LucideIcon; onClick?: (e: React.MouseEvent) => void; disabled?: boolean; style?: CSS; title?: string; type?: 'button' | 'submit';
}) {
  return (
    <button type={type} className={cx('w-btn', kind, size)} onClick={onClick} disabled={disabled} style={style} title={title}>
      {icon ? <Icon icon={icon} size={size === 'xs' ? 14 : size === 'sm' ? 15 : 17} /> : null}{children}
    </button>
  );
}

export function IconBtn({ icon, label, onClick, badge, small, bare, style }: { icon: LucideIcon; label: string; onClick?: (e: React.MouseEvent) => void; badge?: number; small?: boolean; bare?: boolean; style?: CSS }) {
  return (
    <button type="button" className={cx('w-ibtn', small && 'sm', bare && 'bare')} aria-label={badge ? `${label}, ${badge} new` : label} title={label} onClick={onClick} style={style}>
      <Icon icon={icon} size={small ? 15 : 18} />
      {badge ? <span className="dot">{badge > 99 ? '99+' : badge}</span> : null}
    </button>
  );
}

export function Chips<K extends string>({ items, value, onChange }: { items: readonly { key: K; label: string; count?: number }[]; value: K; onChange: (k: K) => void }) {
  return (
    <div role="tablist" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      {items.map((i) => (
        <button key={i.key} type="button" role="tab" aria-selected={i.key === value} className={cx('w-chip', i.key === value && 'on')} onClick={() => onChange(i.key)}>
          {i.label}{i.count !== undefined ? <span className="n">{i.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Segmented<K extends string>({ items, value, onChange }: { items: readonly { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  return (
    <div className="w-seg" role="tablist">
      {items.map((i) => <button key={i.key} type="button" role="tab" aria-selected={i.key === value} className={i.key === value ? 'on' : undefined} onClick={() => onChange(i.key)}>{i.label}</button>)}
    </div>
  );
}

export function SearchField({ value, onChange, placeholder = 'Search', width = 300, autoFocus }: { value: string; onChange: (v: string) => void; placeholder?: string; width?: number | string; autoFocus?: boolean }) {
  return (
    <label className="w-search" style={{ width }}>
      <Icon icon={Search} size={16} />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} autoFocus={autoFocus} />
      {value ? <button type="button" aria-label="Clear search" onClick={() => onChange('')} style={{ display: 'flex' }}><Icon icon={X} size={14} /></button> : null}
    </label>
  );
}

export function Field({ label, hint, children, style }: { label: string; hint?: React.ReactNode; children: React.ReactNode; style?: CSS }) {
  return (
    <div style={{ minWidth: 0, ...style }}>
      <span className="w-label">{label}</span>
      {children}
      {hint ? <div className="w-cap" style={{ marginTop: 5 }}>{hint}</div> : null}
    </div>
  );
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  return <input ref={ref} {...p} className={cx('w-input', className)} />;
});

export function Select<V extends string>({ value, onChange, options, label, style }: { value: V; onChange: (v: V) => void; options: { value: V; label: string }[]; label: string; style?: CSS }) {
  return (
    <div style={{ position: 'relative', ...style }}>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as V)} className="w-input" style={{ appearance: 'none', paddingRight: 36, cursor: 'pointer' }}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <span style={{ position: 'absolute', right: 14, top: 14, pointerEvents: 'none', color: 'var(--text3)', display: 'flex' }}><ChevronDown size={16} /></span>
    </div>
  );
}

/* ───────── display ───────── */
export function Pill({ tone = 'neutral', children, onHero, style }: { tone?: Tone; children: React.ReactNode; onHero?: boolean; style?: CSS }) {
  return <span className={cx('w-pill', onHero ? 'onhero' : tone !== 'neutral' && tone)} style={style}>{children}</span>;
}
const NICE: Record<string, string> = { pending: 'Pending approval', part: 'Part paid', changes: 'Changes requested', transit: 'In transit', active: 'In progress' };
export const nice = (s: string) => NICE[s] ?? s.charAt(0).toUpperCase() + s.slice(1);
export const Status = ({ s }: { s: string }) => <Pill tone={statusTone(s)}>{nice(s)}</Pill>;

const AV = ['#5C6E0E', '#B9837C', '#5C6E80', '#9C8758', '#5F8370', '#8A6E4B', '#3E4710'];
export function Avatar({ name, size = 38 }: { name: string; size?: number }) {
  const bg = AV[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AV.length];
  return <span aria-hidden style={{ width: size, height: size, borderRadius: '50%', background: bg, color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.38, letterSpacing: -0.3, flexShrink: 0 }}>{initials(name)}</span>;
}

/** Round gradient icon, like the app's IconBadge. */
export function Badge({ icon, tone = 'neutral', swatch, size = 40 }: { icon: LucideIcon; tone?: Tone; swatch?: Swatch; size?: number }) {
  return <span className={cx('w-badge-ic', swatch ?? TONE_SWATCH[tone])} style={{ width: size, height: size }}><Icon icon={icon} size={size * 0.44} stroke={1.6} /></span>;
}

export function Stat({ label, value, sub, tone, big }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: Tone; big?: boolean }) {
  const color = tone === 'good' ? 'var(--good)' : tone === 'bad' ? 'var(--bad)' : tone === 'warn' ? 'var(--warn)' : undefined;
  return (
    <div style={{ minWidth: 0 }}>
      <div className="w-cap w-ell">{label}</div>
      <div className={big ? 'w-display' : 'w-figure'} style={{ color, whiteSpace: 'nowrap' }}>{value}</div>
      {sub ? <div className="w-cap w-ell" style={{ marginTop: 2 }}>{sub}</div> : null}
    </div>
  );
}

export function Progress({ value, tone = 'accent', height = 6, onHero }: { value: number; tone?: Tone; height?: number; onHero?: boolean }) {
  const c = onHero ? '#fff' : tone === 'good' ? 'var(--good)' : tone === 'bad' ? 'var(--bad)' : tone === 'warn' ? 'var(--warn)' : 'var(--accent)';
  return (
    <div style={{ height, borderRadius: height, background: onHero ? 'rgba(255,255,255,.2)' : 'var(--surfaceAlt)', overflow: 'hidden' }}>
      <div className="w-bar" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, height: '100%', borderRadius: height, background: c }} />
    </div>
  );
}

/** The app's segmented step bar for deals: one dash per stage. */
export function Steps({ done, total, tone = 'accent' }: { done: number; total: number; tone?: 'accent' | 'good' }) {
  return (
    <div style={{ display: 'flex', gap: 3 }} aria-label={`${done} of ${total} steps`}>
      {Array.from({ length: total }, (_, i) => <span key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: i < done ? `var(--${tone})` : 'var(--surfaceAlt)', transition: 'background-color .4s', transitionDelay: `${i * 40}ms` }} />)}
    </div>
  );
}

export function Row({ left, title, sub, value, valueSub, valueTone, right, onClick, selected, chevron, style }: {
  left?: React.ReactNode; title: React.ReactNode; sub?: React.ReactNode; value?: React.ReactNode; valueSub?: React.ReactNode; valueTone?: Tone; right?: React.ReactNode; onClick?: () => void; selected?: boolean; chevron?: boolean; style?: CSS;
}) {
  const color = valueTone === 'good' ? 'var(--good)' : valueTone === 'bad' ? 'var(--bad)' : valueTone === 'warn' ? 'var(--warn)' : undefined;
  return (
    <div className={cx('w-row', onClick && 'click', selected && 'sel')} onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined} onKeyDown={onClick ? (e) => { if (e.key === 'Enter') onClick(); } : undefined} style={style}>
      {left}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="w-strong w-ell">{title}</div>
        {sub ? <div className="w-small w-ell">{sub}</div> : null}
      </div>
      {value !== undefined || valueSub ? (
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          {value !== undefined ? <div className="w-strong" style={{ color, whiteSpace: 'nowrap' }}>{value}</div> : null}
          {valueSub ? <div className="w-cap" style={{ whiteSpace: 'nowrap' }}>{valueSub}</div> : null}
        </div>
      ) : null}
      {right}
      {chevron ? <span style={{ color: 'var(--text3)', display: 'flex' }}><ChevronRight size={16} /></span> : null}
    </div>
  );
}

/** A white card holding rows separated by hairlines. */
export function List({ children, empty, pad = 6, style }: { children: React.ReactNode; empty?: string; pad?: number; style?: CSS }) {
  const has = React.Children.toArray(children).length > 0;
  return (
    <div className="w-card" style={{ padding: pad, ...style }}>
      {has ? <div className="w-list">{children}</div> : <div className="w-small" style={{ padding: 22, textAlign: 'center', color: 'var(--text3)' }}>{empty ?? 'Nothing here'}</div>}
    </div>
  );
}

export function Empty({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div style={{ padding: '48px 24px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <div className="w-heading">{title}</div>
      {sub ? <div className="w-small" style={{ maxWidth: 380 }}>{sub}</div> : null}
      {action ? <div style={{ marginTop: 10 }}>{action}</div> : null}
    </div>
  );
}

export function KV({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {rows.map(([k, v], i) => (
        <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 16, padding: '10px 0', borderTop: i ? '1px solid var(--line)' : 0 }}>
          <span className="w-small">{k}</span><span style={{ textAlign: 'right', minWidth: 0 }}>{v}</span>
        </div>
      ))}
    </div>
  );
}

/* ───────── table ───────── */
export interface Col<T> { key: string; header: string; w?: number | string; align?: 'left' | 'right'; render: (r: T) => React.ReactNode; sort?: (r: T) => string | number }
/** A light table in the app's language: no grid lines, soft hover, rounded rows, sortable headers, "Show more". */
export function Table<T>({ cols, rows, rowKey, onRow, selected, initialSort, page = 14, empty }: {
  cols: Col<T>[]; rows: T[]; rowKey: (r: T) => string; onRow?: (r: T) => void; selected?: string | null; initialSort?: { key: string; dir: 'asc' | 'desc' }; page?: number; empty?: string;
}) {
  const [sort, setSort] = useState(initialSort ?? null);
  const [limit, setLimit] = useState(page);
  useEffect(() => { setLimit(page); }, [rows.length, page]);
  const sorted = useMemo(() => {
    const col = sort && cols.find((c) => c.key === sort.key);
    if (!col?.sort || !sort) return rows;
    const f = col.sort;
    return [...rows].sort((a, b) => { const x = f(a), y = f(b); const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y)); return sort.dir === 'asc' ? r : -r; });
  }, [rows, sort, cols]);
  const template = cols.map((c) => (typeof c.w === 'number' ? `${c.w}px` : c.w ?? 'minmax(0,1fr)')).join(' ');
  return (
    <div className="w-card" style={{ padding: 6 }}>
      <div style={{ display: 'grid', gridTemplateColumns: template, gap: 14, padding: '10px 16px 8px' }}>
        {cols.map((c) => (
          <div key={c.key} className={cx('w-th', c.sort && 'sort')} style={{ textAlign: c.align ?? 'left' }}
            onClick={c.sort ? () => setSort(sort?.key === c.key ? { key: c.key, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key: c.key, dir: 'desc' }) : undefined}>
            {c.header}{sort?.key === c.key ? (sort.dir === 'asc' ? ' ↑' : ' ↓') : ''}
          </div>
        ))}
      </div>
      {sorted.length ? (
        <div className="w-list">
          {sorted.slice(0, limit).map((r) => {
            const k = rowKey(r);
            return (
              <div key={k} className={cx('w-row', onRow && 'click', selected === k && 'sel')} onClick={onRow ? () => onRow(r) : undefined} style={{ display: 'grid', gridTemplateColumns: template, gap: 14 }}>
                {cols.map((c) => <div key={c.key} style={{ minWidth: 0, textAlign: c.align ?? 'left', justifySelf: c.align === 'right' ? 'end' : undefined }}>{c.render(r)}</div>)}
              </div>
            );
          })}
        </div>
      ) : <div className="w-small" style={{ padding: 28, textAlign: 'center', color: 'var(--text3)' }}>{empty ?? 'Nothing matches'}</div>}
      {sorted.length > limit ? <div style={{ display: 'flex', justifyContent: 'center', padding: 10 }}><Btn size="sm" onClick={() => setLimit(limit + page)}>Show {Math.min(page, sorted.length - limit)} more</Btn></div> : null}
    </div>
  );
}

/** Main line plus a quiet second line, for table cells. */
export const Cell = ({ main, sub, left }: { main: React.ReactNode; sub?: React.ReactNode; left?: React.ReactNode }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
    {left}
    <div style={{ minWidth: 0 }}>
      <div className="w-strong w-ell">{main}</div>
      {sub ? <div className="w-cap w-ell">{sub}</div> : null}
    </div>
  </div>
);

/* ───────── menus ───────── */
export function useOutside(ref: React.RefObject<HTMLElement | null>, on: () => void, active: boolean) {
  useEffect(() => {
    if (!active) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) on(); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') on(); };
    document.addEventListener('mousedown', h);
    document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, [ref, on, active]);
}

export interface MenuItem { key: string; label: string; icon?: LucideIcon; hint?: string; onSelect: () => void; danger?: boolean; divider?: boolean }
export function Menu({ trigger, items, align = 'right', width = 240, header, up }: { trigger: (open: boolean, toggle: () => void) => React.ReactNode; items: MenuItem[]; align?: 'left' | 'right'; width?: number; header?: React.ReactNode; up?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => setOpen(false), open);
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      {trigger(open, () => setOpen(!open))}
      {open ? (
        <div className="w-pop w-glass" role="menu" style={{ ...(up ? { bottom: 'calc(100% + 8px)' } : { top: 'calc(100% + 8px)' }), [align]: 0, width, transformOrigin: `${up ? 'bottom' : 'top'} ${align}` }}>
          {header}
          {items.map((i) => i.divider ? <div key={i.key} style={{ height: 1, background: 'var(--line)', margin: '6px 8px' }} /> : (
            <button key={i.key} type="button" role="menuitem" aria-label={i.label} className="w-mi" style={{ color: i.danger ? 'var(--bad)' : undefined }} onClick={() => { setOpen(false); i.onSelect(); }}>
              {i.icon ? <Icon icon={i.icon} size={16} /> : null}<span className="w-ell">{i.label}</span>{i.hint ? <span className="hint">{i.hint}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Counts up to a figure when it first appears. */
export function useCount(target: number, ms = 1000) {
  const [v, setV] = useState(target);
  const first = useRef(true);
  useEffect(() => {
    const from = first.current ? 0 : v;
    first.current = false;
    let raf = 0; const start = performance.now();
    const tick = (now: number) => { const k = Math.min(1, (now - start) / ms); setV(from + (target - from) * (1 - Math.pow(1 - k, 3))); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]); // eslint-disable-line react-hooks/exhaustive-deps
  return v;
}
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  return <>{format(useCount(value))}</>;
}

export function useWidth<E extends HTMLElement>(): [React.RefObject<E | null>, number] {
  const ref = useRef<E>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((e) => setW(e[0].contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}
