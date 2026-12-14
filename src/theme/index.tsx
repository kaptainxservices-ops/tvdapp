import React, { createContext, useContext } from 'react';
import { useColorScheme } from 'react-native';

/** Design tokens. A warm off-white canvas, white squircle cards, near-black controls, one lime highlight and olive as the readable accent. */
const light = {
  dark: false,
  bg: '#E9EEF3',
  gradient: ['#F2F6FA', '#E6ECF2', '#E9EFF5', '#DFE8F0'] as readonly string[],
  /** Soft colour blobs drawn behind every screen (peach, lime, mint). */
  blobs: ['rgba(150,190,225,0.55)', 'rgba(255,255,255,0.9)', 'rgba(120,165,205,0.35)'] as readonly string[],
  surface: '#FFFFFF',
  surfaceAlt: 'rgba(30,58,95,0.06)',
  solid: '#FFFFFF',
  sheet: '#F1F5F9',
  line: 'rgba(30,58,95,0.10)',
  outline: 'rgba(30,58,95,0.16)',
  glassBorder: 'rgba(255,255,255,0.9)',
  text: '#14202E',
  text2: '#41505F',
  text3: '#6A7886',
  ink: '#18202A',
  onInk: '#FFFFFF',
  onInk2: 'rgba(255,255,255,0.68)',
  accent: '#2F5D8A',
  accentSoft: 'rgba(120,170,215,0.28)',
  lime: '#BCD8F0',
  onLime: '#12304D',
  good: '#2F8A55',
  goodSoft: '#E2F0E3',
  warn: '#D2841A',
  warnSoft: '#FBEBD8',
  bad: '#D0493F',
  badSoft: '#F8E2DE',
  info: '#4F7699',
  infoSoft: '#E3ECF3',
  scrim: 'rgba(12,12,10,0.38)',
  shadow: '#2A4766',
};

const dark: typeof light = {
  dark: true,
  bg: '#050505',
  gradient: ['#121211', '#0D0D0C', '#15120F', '#0E120E'] as readonly string[],
  blobs: ['rgba(255,150,110,0.16)', 'rgba(214,240,90,0.10)', 'rgba(120,190,160,0.12)'] as readonly string[],
  surface: '#121212',
  surfaceAlt: 'rgba(255,255,255,0.07)',
  solid: '#121212',
  sheet: '#0E0E0E',
  line: 'rgba(255,255,255,0.09)',
  outline: 'rgba(255,255,255,0.18)',
  glassBorder: 'rgba(255,255,255,0.08)',
  text: '#F4F4F0',
  text2: '#B8B8B1',
  text3: '#7D7D77',
  ink: '#F4F4F0',
  onInk: '#121211',
  onInk2: 'rgba(18,18,17,0.65)',
  accent: '#8FB6DA',
  accentSoft: 'rgba(143,182,218,0.18)',
  lime: '#BCD8F0',
  onLime: '#12304D',
  good: '#5FD08F',
  goodSoft: 'rgba(95,208,143,0.14)',
  warn: '#F2B25C',
  warnSoft: 'rgba(242,178,92,0.14)',
  bad: '#FF8076',
  badSoft: 'rgba(255,128,118,0.14)',
  info: '#8FB6DA',
  infoSoft: 'rgba(143,182,218,0.14)',
  scrim: 'rgba(0,0,0,0.62)',
  shadow: '#000000',
};

export type Theme = typeof light;
export type Tone = 'neutral' | 'good' | 'warn' | 'bad' | 'info' | 'accent';

/** Inter in light, regular and italic: thin oversized numbers, quiet labels, an italic second voice. */
export const font = {
  light: 'Inter_300Light',
  lightItalic: 'Inter_400Regular',
  regular: 'Inter_400Regular',
  italic: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  serif: 'Inter_400Regular',
  serifItalic: 'Inter_300Light_Italic',
};

/** Card colourways: the olive, rose and friends used for bank cards and hero panels. */
export const SWATCHES = {
  olive: { colors: ['#3E4710', '#6E8019', '#B9D03C'], glow: 'rgba(222,246,96,0.85)' },
  rose: { colors: ['#87544F', '#B9837C', '#E5BBAE'], glow: 'rgba(255,214,196,0.85)' },
  slate: { colors: ['#2F3943', '#5C6E80', '#A7B8C8'], glow: 'rgba(214,232,250,0.75)' },
  sand: { colors: ['#66552F', '#9C8758', '#D9C690'], glow: 'rgba(255,238,190,0.8)' },
  sage: { colors: ['#2F4A3D', '#5F8370', '#A9C9B3'], glow: 'rgba(214,246,222,0.8)' },
  dusk: { colors: ['#4A3F2C', '#8A6E4B', '#D9A27C'], glow: 'rgba(255,200,160,0.8)' },
} as const;
export type Swatch = keyof typeof SWATCHES;
export const SWATCH_ORDER: Swatch[] = ['olive', 'rose', 'slate', 'sand', 'sage', 'dusk'];

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 };
export const radius = { sm: 12, md: 16, lg: 24, xl: 30, pill: 999 };

export function toneColors(t: Theme, tone: Tone): { fg: string; bg: string } {
  switch (tone) {
    case 'good': return { fg: t.good, bg: t.goodSoft };
    case 'warn': return { fg: t.warn, bg: t.warnSoft };
    case 'bad': return { fg: t.bad, bg: t.badSoft };
    case 'info': return { fg: t.info, bg: t.infoSoft };
    case 'accent': return { fg: t.accent, bg: t.accentSoft };
    default: return { fg: t.text2, bg: t.surfaceAlt };
  }
}

const ThemeContext = createContext<Theme>(light);

export function AppThemeProvider({ mode, children }: { mode: 'system' | 'light' | 'dark'; children: React.ReactNode }) {
  const system = useColorScheme();
  const isDark = mode === 'dark' || (mode === 'system' && system === 'dark');
  return <ThemeContext.Provider value={isDark ? dark : light}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
