/** Charts in the app's style: soft lines that draw in, rounded bars, thin rings. SVG only, no library. */
import React, { useId, useState } from 'react';

import { compact } from '@/lib/format';
import { useWidth } from './ui';

const smooth = (pts: [number, number][]) => {
  if (pts.length < 2) return '';
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const cx = (x0 + x1) / 2;
    d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`;
  }
  return d;
};

export interface Line { name: string; color: string; values: number[]; dashed?: boolean }

/** Smooth lines with a soft area under the first one; hover shows every value for that month. */
export function Trend({ labels, lines, height = 220, fmt = (n: number) => compact(n), fit }: { labels: string[]; lines: Line[]; height?: number; fmt?: (n: number) => string; fit?: boolean }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const id = useId().replace(/:/g, '');
  const W = Math.max(w, 280), H = height, padL = 44, padB = 26, padT = 12;
  // `fit` zooms the scale to the data (prices), instead of starting at zero (totals).
  const all = lines.flatMap((l) => l.values);
  const hi = Math.max(1, ...all), lo = fit ? Math.min(...all) : 0;
  const pad = fit ? Math.max(1, (hi - lo) * 0.35) : 0;
  const min = Math.max(0, lo - pad);
  const max = fit ? hi + pad : hi * 1.12;
  const n = labels.length;
  const x = (i: number) => padL + (i * (W - padL - 12)) / Math.max(1, n - 1);
  const y = (v: number) => padT + (1 - (v - min) / (max - min)) * (H - padT - padB);
  const ticks = fit ? [min, (min + max) / 2, max] : [0, 0.5, 1].map((k) => max * k / 1.12);
  return (
    <div ref={ref} style={{ position: 'relative', height: H }} onMouseLeave={() => setHover(null)}>
      {w ? (
        <svg width={W} height={H} style={{ display: 'block', overflow: 'visible' }}
          onMouseMove={(e) => { const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect(); const i = Math.round(((e.clientX - r.left - padL) / (W - padL - 12)) * (n - 1)); setHover(Math.max(0, Math.min(n - 1, i))); }}>
          <defs>
            {lines.map((l, k) => (
              <linearGradient key={k} id={`${id}g${k}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={l.color} stopOpacity={0.22} /><stop offset="1" stopColor={l.color} stopOpacity={0} /></linearGradient>
            ))}
          </defs>
          {ticks.map((t, i) => (
            <g key={i}>
              <line x1={padL} x2={W - 12} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeDasharray={i ? '2 5' : undefined} />
              <text x={padL - 10} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--text3)">{fmt(t)}</text>
            </g>
          ))}
          {labels.map((l, i) => <text key={l + i} x={x(i)} y={H - 6} textAnchor="middle" fontSize={11} fill={hover === i ? 'var(--text)' : 'var(--text3)'}>{l}</text>)}
          {lines.map((l, k) => {
            const pts = l.values.map((v, i) => [x(i), y(v)] as [number, number]);
            const d = smooth(pts);
            return (
              <g key={l.name}>
                {k === 0 ? <path className="w-areafill" d={`${d} L${x(n - 1)},${H - padB} L${x(0)},${H - padB} Z`} fill={`url(#${id}g${k})`} /> : null}
                <path className="w-draw" style={{ ['--len' as string]: 2000 } as React.CSSProperties} d={d} fill="none" stroke={l.color} strokeWidth={k === 0 ? 2.4 : 1.8} strokeLinecap="round" strokeDasharray={l.dashed ? '5 5' : undefined} />
              </g>
            );
          })}
          {hover !== null ? (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={padT} y2={H - padB} stroke="var(--outline)" />
              {lines.map((l) => <circle key={l.name} cx={x(hover)} cy={y(l.values[hover])} r={4.5} fill="var(--surface)" stroke={l.color} strokeWidth={2} />)}
            </g>
          ) : null}
        </svg>
      ) : null}
      {hover !== null && w ? (
        <div className="w-glass w-fade" style={{ position: 'absolute', top: 0, left: Math.min(x(hover) + 12, W - 170), borderRadius: 16, padding: '10px 12px', pointerEvents: 'none', minWidth: 150 }}>
          <div className="w-cap" style={{ marginBottom: 4 }}>{labels[hover]}</div>
          {lines.map((l) => (
            <div key={l.name} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
              <span style={{ width: 8, height: 8, borderRadius: 4, background: l.color }} /><span style={{ color: 'var(--text2)' }}>{l.name}</span>
              <span className="w-strong" style={{ marginLeft: 'auto' }}>{fmt(l.values[hover])}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
      {items.map((i) => <span key={i.label} className="w-cap" style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}><span style={{ width: 8, height: 8, borderRadius: 4, background: i.color }} />{i.label}</span>)}
    </div>
  );
}

/** Ranked horizontal bars. */
export function Bars({ rows, color = 'var(--accent)', onPick }: { rows: { label: string; sub?: string; value: number; display: string; color?: string }[]; color?: string; onPick?: (label: string) => void }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {rows.map((r, i) => (
        <div key={r.label} onClick={onPick ? () => onPick(r.label) : undefined} style={{ cursor: onPick ? 'pointer' : undefined }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 6 }}>
            <span className="w-ell" style={{ fontSize: 13.5 }}>{r.label}{r.sub ? <span className="w-cap"> · {r.sub}</span> : null}</span>
            <span className="w-strong" style={{ fontSize: 13.5 }}>{r.display}</span>
          </div>
          <div style={{ height: 8, borderRadius: 4, background: 'var(--surfaceAlt)' }}>
            <div className="w-bar" style={{ width: `${(r.value / max) * 100}%`, height: '100%', borderRadius: 4, background: r.color ?? color, animationDelay: `${i * 60}ms` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** A thin ring, like the app's progress ring on deal cards. */
export function Ring({ value, size = 96, stroke = 7, color = '#fff', track = 'rgba(255,255,255,.22)', children }: { value: number; size?: number; stroke?: number; color?: string; track?: string; children?: React.ReactNode }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle className="w-draw" style={{ ['--len' as string]: c } as React.CSSProperties} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${c * Math.max(0.001, Math.min(1, value))} ${c}`} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>{children}</div>
    </div>
  );
}

/** Donut with a centre figure. */
export function Donut({ parts, size = 150, stroke = 14, center, sub }: { parts: { label: string; value: number; color: string }[]; size?: number; stroke?: number; center?: React.ReactNode; sub?: string }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  let off = 0;
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surfaceAlt)" strokeWidth={stroke} />
        {parts.map((p) => {
          const len = (p.value / total) * c;
          const el = <circle key={p.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.color} strokeWidth={stroke} strokeDasharray={`${Math.max(0, len - 3)} ${c}`} strokeDashoffset={-off} strokeLinecap="round" style={{ transition: 'stroke-dasharray .8s' }} />;
          off += len;
          return el;
        })}
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
        <div className="w-figure" style={{ fontSize: 26 }}>{center}</div>
        {sub ? <div className="w-cap">{sub}</div> : null}
      </div>
    </div>
  );
}

export function Spark({ values, color = 'var(--accent)', w = 90, h = 30 }: { values: number[]; color?: string; w?: number; h?: number }) {
  if (values.length < 2) return null;
  const max = Math.max(...values), min = Math.min(...values);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 3 - ((v - min) / Math.max(1, max - min)) * (h - 6)] as [number, number]);
  return <svg width={w} height={h} style={{ display: 'block' }}><path className="w-draw" style={{ ['--len' as string]: 400 } as React.CSSProperties} d={smooth(pts)} fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" /></svg>;
}
