/**
 * The website's stylesheet. Same tokens as the phone app (src/theme): soft blue-grey canvas, white squircle
 * cards with a faint grain, near-black pill controls, gradient "swatch" hero cards and Inter throughout.
 * Injected once at runtime; every value that changes with light/dark comes from CSS variables on `.w`.
 */
import { SWATCHES, type Theme } from '@/theme';

const grain = (alpha: number) => `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.95' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 ${alpha} 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`)}")`;
const GRAIN = grain(0.55);
/** On dark surfaces the same grain reads as noise, so cards get a much fainter one. */
const GRAIN_DARK = grain(0.1);

const swatchCss = Object.entries(SWATCHES).map(([k, v]) => `
.w-hero.${k} { background-image: ${GRAIN}, radial-gradient(120% 90% at 96% 100%, ${v.glow} 0%, transparent 58%), linear-gradient(135deg, ${v.colors[0]} 0%, ${v.colors[1]} 55%, ${v.colors[2]} 100%); box-shadow: 0 18px 40px -12px ${v.colors[0]}88; }
.w-badge-ic.${k} { background-image: ${GRAIN}, linear-gradient(135deg, ${v.colors[0]} 0%, ${v.colors[1]} 55%, ${v.colors[2]} 100%); }
.w.dk .w-hero.${k} { background-image: ${GRAIN_DARK}, radial-gradient(110% 85% at 100% 100%, ${v.colors[2]}55 0%, transparent 60%), linear-gradient(135deg, ${v.colors[0]}F2 0%, ${v.colors[0]} 45%, ${v.colors[1]} 100%); box-shadow: inset 0 1px 0 rgba(255,255,255,.08), 0 20px 44px -14px rgba(0,0,0,.6); }`).join('\n');

const CSS = `
.w { font-family: Inter_400Regular, Inter, system-ui, sans-serif; color: var(--text); font-size: 14px; line-height: 20px; letter-spacing: -0.15px; -webkit-font-smoothing: antialiased; font-feature-settings: 'tnum' 1, 'cv11' 1; }
.w *, .w *::before, .w *::after { box-sizing: border-box; }
:where(.w) button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; letter-spacing: inherit; }
:where(.w) button:disabled { cursor: default; opacity: .45; }
:where(.w) input, :where(.w) select, :where(.w) textarea { font: inherit; color: var(--text); letter-spacing: inherit; }
.w :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.w ::selection { background: var(--lime); color: var(--onLime); }
.w-scroll { scrollbar-width: thin; scrollbar-color: var(--outline) transparent; }
.w-scroll::-webkit-scrollbar { width: 10px; height: 10px; }
.w-scroll::-webkit-scrollbar-thumb { background: var(--outline); border-radius: 10px; border: 3px solid transparent; background-clip: padding-box; }

/* type */
.w-title { font-family: Inter_400Regular; font-size: 34px; line-height: 40px; letter-spacing: -1.3px; margin: 0; font-weight: 400; }
.w-eyebrow { font-family: Inter_300Light; font-size: 17px; line-height: 22px; letter-spacing: -0.4px; color: var(--text3); }
.w-section { font-family: Inter_400Regular; font-size: 20px; line-height: 26px; letter-spacing: -0.6px; margin: 0; font-weight: 400; }
.w-heading { font-family: Inter_400Regular; font-size: 17px; line-height: 22px; letter-spacing: -0.4px; }
.w-strong { font-family: Inter_500Medium; }
.w-small { font-size: 13px; line-height: 18px; color: var(--text2); }
.w-cap { font-size: 12px; line-height: 16px; color: var(--text3); }
.w-figure { font-family: Inter_300Light; font-size: 30px; line-height: 36px; letter-spacing: -1.1px; }
.w-display { font-family: Inter_300Light; font-size: clamp(34px, 3.4vw, 52px); line-height: 1.12; letter-spacing: -0.045em; white-space: nowrap; }
@media (max-width: 1320px) { .w-wide-only { display: none !important; } }
.w-check { width: 24px; height: 24px; border-radius: 50%; border: 1.5px solid var(--outline); background: transparent; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; cursor: pointer; margin-top: 1px; transition: background-color .2s, border-color .2s, transform .15s; }
.w-check:hover { border-color: var(--good); }
.w-check:active { transform: scale(.88); }
.w-check[data-on] { background: var(--good); border-color: var(--good); animation: wPop .3s both; }
.w-link { color: var(--accent); cursor: pointer; text-decoration: none; }
.w-link:hover { text-decoration: underline; }
.w-bubble { padding: 10px 14px; border-radius: 20px; font-size: 14.5px; line-height: 20px; overflow-wrap: anywhere; white-space: pre-wrap; }
.w-bubble.me { background: var(--bubble); color: #fff; border-bottom-right-radius: 6px; }
.w-bubble.them { background: var(--surface); border: 1px solid var(--glassBorder); border-bottom-left-radius: 6px; box-shadow: var(--cardShadow); }
.w-pane { position: absolute; inset: 0; padding: 8px 32px 28px; display: grid; gap: 20px; min-height: 0; }
.w-pane > * { min-height: 0; }
.w-unread { width: 9px; height: 9px; border-radius: 50%; background: var(--accent); flex-shrink: 0; }
.w-ell { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }

/* surfaces */
.w-card { position: relative; background-color: var(--surface); background-image: var(--grain), var(--sheen); background-size: 160px, 100% 100%; border: 1px solid var(--glassBorder); border-radius: 24px; box-shadow: var(--cardShadow); min-width: 0; }
.w-card.pad { padding: 20px; }
.w-card.lift { transition: transform .28s cubic-bezier(.2,.8,.2,1), box-shadow .28s; cursor: pointer; }
.w-card.lift:hover { transform: translateY(-3px); box-shadow: var(--cardShadowHi); }
.w-glass { background: var(--glass); -webkit-backdrop-filter: blur(26px) saturate(1.5); backdrop-filter: blur(26px) saturate(1.5); border: 1px solid var(--glassBorder); box-shadow: var(--cardShadow); }
.w-hero { position: relative; overflow: hidden; border-radius: 30px; color: #fff; background-size: 160px, auto, auto; }
.w-hero.lift { transition: transform .3s cubic-bezier(.2,.8,.2,1), box-shadow .3s; cursor: pointer; }
.w-hero.lift:hover { transform: translateY(-3px) scale(1.005); }
.w-hero .w-cap, .w-hero .w-small { color: rgba(255,255,255,.78); }
.w-hero-tile { background: rgba(255,255,255,.14); border: 1px solid rgba(255,255,255,.16); border-radius: 18px; padding: 12px 14px; -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); }
${swatchCss}
.w-badge-ic { display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; color: #fff; flex-shrink: 0; position: relative; background-size: 160px, auto; }
.w-badge-ic::after { content: ''; position: absolute; inset: 2px; border-radius: 50%; border: 1px solid rgba(255,255,255,.32); }
/* In the dark the pastel badges glare: dim them and thin the ring. */
.w.dk .w-badge-ic { filter: brightness(.74) saturate(.9); }
.w.dk .w-badge-ic::after { border-color: rgba(255,255,255,.16); }

/* controls */
.w-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 44px; padding: 0 20px; border-radius: 999px; font-family: Inter_500Medium !important; font-size: 14px; white-space: nowrap; transition: transform .16s, filter .2s, background-color .2s, box-shadow .2s; border: 1px solid transparent !important; user-select: none; }
.w-btn.sm { height: 36px; padding: 0 15px; font-size: 13px; gap: 6px; }
.w-btn.xs { height: 30px; padding: 0 12px; font-size: 12.5px; gap: 5px; }
.w-btn:active:not(:disabled) { transform: scale(.96); }
.w-btn.primary { background-image: var(--inkFill); background-color: var(--ink); color: var(--onInk); background-size: 160px, auto; box-shadow: 0 8px 18px -8px rgba(16,21,27,.55); }
.w-btn.primary:hover:not(:disabled) { filter: brightness(1.18); transform: translateY(-1px); }
.w-btn.secondary { background: var(--btn2); border-color: var(--outline) !important; color: var(--text); }
.w-btn.secondary:hover:not(:disabled) { background: var(--btn2Hi); }
.w-btn.accent { background: var(--lime); color: var(--onLime); }
.w-btn.accent:hover:not(:disabled) { filter: brightness(1.04); transform: translateY(-1px); }
.w-btn.ghost { color: var(--text2); }
.w-btn.ghost:hover:not(:disabled) { background: var(--surfaceAlt); color: var(--text); }
.w-btn.danger { background: var(--badSoft); color: var(--bad); }
.w-btn.glass { background: rgba(255,255,255,.16); color: #fff; border-color: rgba(255,255,255,.22) !important; }
.w-btn.glass:hover { background: rgba(255,255,255,.26); }
.w-btn.light { background: #fff; color: #14202E; }
.w-btn.light:hover { filter: brightness(.96); }
.w-ibtn { width: 42px; height: 42px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; position: relative; border: 1px solid var(--outline) !important; background: var(--btn2) !important; color: var(--text); transition: background-color .2s, transform .16s; flex-shrink: 0; }
.w-ibtn:hover { background: var(--btn2Hi) !important; }
.w-ibtn:active { transform: scale(.94); }
.w-ibtn.sm { width: 34px; height: 34px; }
.w-ibtn.bare { border-color: transparent !important; background: transparent !important; }
.w-ibtn.bare:hover { background: var(--surfaceAlt) !important; }
.w-ibtn .dot { position: absolute; top: -3px; right: -3px; min-width: 19px; height: 19px; padding: 0 5px; border-radius: 10px; background: var(--lime); color: var(--onLime); font-size: 10.5px; line-height: 19px; text-align: center; font-family: Inter_500Medium; }
.w-chip { display: inline-flex; align-items: center; gap: 8px; height: 38px; padding: 0 16px; border-radius: 999px; border: 1px solid var(--outline) !important; color: var(--text); font-size: 13.5px; transition: background-color .2s, color .2s, border-color .2s; white-space: nowrap; }
.w-chip:hover { background: var(--surfaceAlt); }
.w-chip.on { background: var(--ink); border-color: var(--ink) !important; color: var(--onInk); }
.w-chip .n { min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; background: var(--surfaceAlt); color: var(--text2); font-size: 11px; line-height: 20px; text-align: center; }
.w-chip.on .n { background: var(--lime); color: var(--onLime); }
.w-seg { display: inline-flex; padding: 3px; border-radius: 999px; border: 1px solid var(--outline); gap: 2px; }
.w-seg button { height: 34px; padding: 0 16px; border-radius: 999px; font-size: 13.5px; color: var(--text); transition: background-color .22s, color .22s; white-space: nowrap; }
.w-seg button:hover { background: var(--surfaceAlt); }
.w-seg button.on { background: var(--ink); color: var(--onInk); }
.w-input { height: 44px; width: 100%; border-radius: 16px; border: 1px solid var(--outline); background: var(--field); padding: 0 14px; outline: none; transition: border-color .2s, box-shadow .2s, background-color .2s; }
.w-input:focus { border-color: var(--accent); box-shadow: 0 0 0 4px var(--accentSoft); }
.w-input.num { text-align: right; font-variant-numeric: tabular-nums; }
.w-search { display: flex; align-items: center; gap: 10px; height: 44px; padding: 0 16px; border-radius: 999px; border: 1px solid var(--outline); background: var(--field); color: var(--text3); transition: border-color .2s, box-shadow .2s; }
.w-search:focus-within { border-color: var(--accent); box-shadow: 0 0 0 4px var(--accentSoft); }
.w-search input { flex: 1; min-width: 0; border: 0; outline: none; background: transparent; height: 100%; }
.w-label { font-size: 12.5px; color: var(--text2); margin-bottom: 6px; display: block; }
.w-pill { display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 10px; border-radius: 999px; font-size: 12px; white-space: nowrap; background: var(--surfaceAlt); color: var(--text2); }
.w-pill.good { background: var(--goodSoft); color: var(--good); }
.w-pill.warn { background: var(--warnSoft); color: var(--warn); }
.w-pill.bad { background: var(--badSoft); color: var(--bad); }
.w-pill.info { background: var(--infoSoft); color: var(--info); }
.w-pill.accent { background: var(--accentSoft); color: var(--accent); }
.w-pill.onhero { background: rgba(255,255,255,.18); color: #fff; }

/* lists & tables */
.w-row { display: flex; align-items: center; gap: 14px; padding: 13px 16px; border-radius: 18px; transition: background-color .18s; position: relative; }
.w-row.click { cursor: pointer; }
.w-row.click:hover { background: var(--hover); }
.w-row.sel { background: var(--selected); }
.w-list > .w-row + .w-row::before { content: ''; position: absolute; top: 0; left: 16px; right: 16px; height: 1px; background: var(--line); }
.w-list > .w-row:hover::before, .w-list > .w-row:hover + .w-row::before, .w-list > .w-row.sel::before, .w-list > .w-row.sel + .w-row::before { opacity: 0; }
.w-th { font-size: 12px; color: var(--text3); white-space: nowrap; user-select: none; }
.w-th.sort { cursor: pointer; }
.w-th.sort:hover { color: var(--text); }

/* nav */
.w-nav { display: flex; align-items: center; gap: 12px; height: 42px; padding: 0 14px; border-radius: 999px; color: var(--text2); font-size: 14px; width: 100%; transition: background-color .22s, color .22s; position: relative; }
.w-nav:hover { background: var(--hover); color: var(--text); }
.w-nav.on { background-image: var(--inkFill); background-color: var(--ink); background-size: 160px, auto; color: var(--onInk); box-shadow: 0 10px 22px -12px rgba(16,21,27,.6); }
.w-nav .n { margin-left: auto; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; background: var(--lime); color: var(--onLime); font-size: 11px; line-height: 20px; text-align: center; font-family: Inter_500Medium; }

/* overlays */
.w-pop { position: absolute; z-index: 70; border-radius: 22px; padding: 6px; min-width: 220px; animation: wPop .2s cubic-bezier(.2,.9,.3,1.2) both; transform-origin: top right; }
.w-mi { display: flex; align-items: center; gap: 11px; width: 100%; padding: 10px 12px; border-radius: 14px; text-align: left; font-size: 14px; transition: background-color .15s; }
.w-mi:hover { background: var(--hover); }
.w-mi .hint { margin-left: auto; color: var(--text3); font-size: 12px; }

/* motion */
.w-rise { animation: wRise .6s cubic-bezier(.16,.84,.24,1) both; }
.w-fade { animation: wFade .35s ease both; }
.w-in { animation: wIn .45s cubic-bezier(.2,.8,.2,1) both; }
.w-stagger > * { animation: wRise .6s cubic-bezier(.16,.84,.24,1) both; }
${Array.from({ length: 12 }, (_, i) => `.w-stagger > *:nth-child(${i + 1}) { animation-delay: ${i * 55}ms; }`).join('\n')}
.w-bar { transform-origin: left; animation: wGrow .9s cubic-bezier(.2,.8,.2,1) both; }
.w-shimmer { background: linear-gradient(90deg, var(--surfaceAlt) 0%, var(--hover) 50%, var(--surfaceAlt) 100%); background-size: 200% 100%; animation: wShim 1.3s linear infinite; border-radius: 10px; }
.w-draw { stroke-dasharray: var(--len); stroke-dashoffset: var(--len); animation: wDraw 1.4s cubic-bezier(.45,.05,.2,1) .15s forwards; }
.w-areafill { animation: wFade 1s ease .5s both; }
.w-pulse { animation: wPulse 2.4s ease-in-out infinite; }
@keyframes wRise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
@keyframes wFade { from { opacity: 0; } to { opacity: 1; } }
@keyframes wIn { from { opacity: 0; transform: translateX(16px); } to { opacity: 1; transform: none; } }
@keyframes wPop { from { opacity: 0; transform: scale(.94) translateY(-4px); } to { opacity: 1; transform: none; } }
@keyframes wGrow { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes wShim { to { background-position: -200% 0; } }
@keyframes wDraw { to { stroke-dashoffset: 0; } }
@keyframes wPulse { 0%,100% { opacity: 1; } 50% { opacity: .45; } }
@media (prefers-reduced-motion: reduce) { .w *, .w *::before, .w *::after { animation-duration: .01ms !important; animation-delay: 0ms !important; transition-duration: .01ms !important; } .w-draw { stroke-dashoffset: 0; } }
`;

export function installCss() {
  if (typeof document === 'undefined') return;
  const el = document.getElementById('tvd-web-css') ?? document.head.appendChild(Object.assign(document.createElement('style'), { id: 'tvd-web-css' }));
  if (el.textContent !== CSS) el.textContent = CSS;
}

/** Theme tokens as CSS variables for the `.w` root. */
export function cssVars(t: Theme): Record<string, string> {
  const d = t.dark;
  return {
    '--bg': t.bg, '--surface': t.surface, '--surfaceAlt': t.surfaceAlt, '--line': t.line, '--outline': t.outline, '--glassBorder': t.glassBorder,
    '--text': t.text, '--text2': t.text2, '--text3': t.text3, '--ink': t.ink, '--onInk': t.onInk, '--accent': t.accent, '--accentSoft': t.accentSoft,
    '--lime': t.lime, '--onLime': t.onLime, '--good': t.good, '--goodSoft': t.goodSoft, '--warn': t.warn, '--warnSoft': t.warnSoft,
    '--bad': t.bad, '--badSoft': t.badSoft, '--info': t.info, '--infoSoft': t.infoSoft,
    '--glass': d ? 'rgba(14,19,27,0.68)' : 'rgba(255,255,255,0.58)',
    '--field': d ? 'rgba(160,192,235,0.05)' : 'rgba(255,255,255,0.75)',
    '--btn2': d ? 'rgba(160,192,235,0.08)' : 'rgba(255,255,255,0.7)',
    '--btn2Hi': d ? 'rgba(160,192,235,0.14)' : '#FFFFFF',
    '--hover': d ? 'rgba(150,190,240,0.06)' : 'rgba(30,58,95,0.045)',
    '--selected': d ? 'rgba(130,178,233,0.14)' : 'rgba(120,170,215,0.16)',
    '--cardShadow': d ? 'inset 0 1px 0 rgba(200,222,255,0.06), 0 18px 40px rgba(0,0,0,0.42)' : '0 14px 30px rgba(42,71,102,0.07)',
    '--cardShadowHi': d ? 'inset 0 1px 0 rgba(200,222,255,0.08), 0 26px 50px rgba(0,0,0,0.55)' : '0 22px 44px rgba(42,71,102,0.13)',
    '--inkFill': d ? 'none' : `${GRAIN}, linear-gradient(135deg, #3B4756 0%, #1B232C 55%, #10151B 100%)`,
    '--grain': d ? GRAIN_DARK : GRAIN,
    /** In the dark, a faint light from above on every card, like Apple's dark materials. */
    '--sheen': d ? 'linear-gradient(180deg, rgba(190,215,250,0.045) 0%, rgba(190,215,250,0) 46%)' : 'linear-gradient(transparent, transparent)',
    '--bubble': d ? '#2A4C74' : t.ink,
  };
}
