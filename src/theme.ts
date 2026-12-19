import { resolveGlobeTheme, type GlobeTheme } from './globe-chrome';

export interface Palette {
  id: GlobeTheme;
  dark: boolean;
  paper: string;
  ink: string;
  glassControl: string;
  segment: string;
  toastDark: string;
  heartRed: string;
  iconCream: string;
  amber: string;
  brand: string;
  brandDeep: string;
  brandInk: string;
  navAccent: string;
  lampIdle: string;
  chipBg: string;
  chipBorder: string;
  chipText: string;
  panel: string;
  dash: string;
  hairline: string;
  tabInactive: string;
  muted: string;
  scrim: string;
  cardBorder: string;
  cardShadow: string;
  toastBorder: string;
  // Structural & typographic tokens
  radiusButton: number;
  radiusPlay: number;
  radiusCard: number;
  radiusSheet: number;
  borderWidth: number;
  borderColor: string;
  playOutline: boolean;
  playBorderless?: boolean;
  fontTitle?: string;
  fontMeta?: string;
  metaTracking: number;
}

const MONO = (() => {
  try {
    // Safe lazy require so Bun unit tests can import getTheme() without RN runtime.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Platform } = require('react-native');
    return (Platform?.select?.({ ios: 'Menlo', android: 'monospace', default: 'monospace' }) as string) ?? 'monospace';
  } catch {
    return 'monospace';
  }
})();

const THEMES: Record<GlobeTheme, { light: Palette; dark: Palette }> = {
  // 晴空仪 — Sky Glass
  jewel: {
    light: {
      id: 'jewel',
      dark: false,
      paper: '#FAFBFD',
      ink: '#153447',
      glassControl: '#EDF2F6',
      segment: '#FFFFFF',
      toastDark: '#1C3544',
      heartRed: '#CA4147',
      iconCream: '#F4FAFD',
      amber: '#BD6336',
      brand: '#FF8047',
      brandDeep: '#A7441D',
      brandInk: '#FFFFFF',
      navAccent: '#1B6388',
      lampIdle: '#617C89',
      chipBg: '#E6EEF3',
      chipBorder: '#DCE6EC',
      chipText: '#345567',
      panel: '#F0F4F7',
      dash: '#CFDDE5',
      hairline: '#E6EEF3',
      tabInactive: '#617C89',
      muted: '#496878',
      scrim: 'rgba(19,48,67,0.36)',
      cardBorder: 'rgba(255,255,255,0.65)',
      cardShadow: 'rgba(18,64,98,0.12)',
      toastBorder: 'rgba(122,159,179,0.55)',
      radiusButton: 27,
      radiusPlay: 27,
      radiusCard: 16,
      radiusSheet: 28,
      borderWidth: 0,
      borderColor: 'transparent',
      playOutline: false,
      metaTracking: 0,
    },
    dark: {
      id: 'jewel',
      dark: true,
      paper: '#0D151D',
      ink: '#EDF6FC',
      glassControl: '#1A2836',
      segment: '#2B3F52',
      toastDark: '#0A1C2A',
      heartRed: '#FF858A',
      iconCream: '#F4FAFD',
      amber: '#FFBA85',
      brand: '#FF9767',
      brandDeep: '#FFA378',
      brandInk: '#261C18',
      navAccent: '#AADCF8',
      lampIdle: '#ABBECE',
      chipBg: '#1D2D3D',
      chipBorder: 'rgba(160,210,240,0.16)',
      chipText: '#CEE0EC',
      panel: '#15222F',
      dash: '#2F4559',
      hairline: 'rgba(160,210,240,0.12)',
      tabInactive: '#B5C7D5',
      muted: '#B4C8D6',
      scrim: 'rgba(3,13,25,0.60)',
      cardBorder: 'rgba(160,210,240,0.14)',
      cardShadow: 'rgba(2,12,24,0.45)',
      toastBorder: 'rgba(181,217,236,0.60)',
      radiusButton: 27,
      radiusPlay: 27,
      radiusCard: 16,
      radiusSheet: 28,
      borderWidth: 0,
      borderColor: 'transparent',
      playOutline: false,
      metaTracking: 0,
    },
  },

  // 联盟号 — Vintage Avionics Metal
  soyuz: {
    light: {
      id: 'soyuz',
      dark: false,
      paper: '#E8EBE6',
      ink: '#1E2824',
      glassControl: '#D4DBD2',
      segment: '#F2F4F0',
      toastDark: '#1C2622',
      heartRed: '#C93B3B',
      iconCream: '#F2F4F0',
      amber: '#C47B2B',
      brand: '#D94E2A',
      brandDeep: '#B2391B',
      brandInk: '#FFFFFF',
      navAccent: '#2F7D57',
      lampIdle: '#6D7B75',
      chipBg: '#D6DDD4',
      chipBorder: '#AEB8AE',
      chipText: '#283630',
      panel: '#DCE1DA',
      dash: '#AEB8AE',
      hairline: '#C0C9BF',
      tabInactive: '#50605A',
      muted: '#50605A',
      scrim: 'rgba(22,30,26,0.42)',
      cardBorder: '#AEB8AE',
      cardShadow: 'rgba(20,30,24,0.18)',
      toastBorder: '#7D8B81',
      radiusButton: 8,
      radiusPlay: 10,
      radiusCard: 8,
      radiusSheet: 14,
      borderWidth: 1.5,
      borderColor: '#AEB8AE',
      playOutline: false,
      fontMeta: MONO,
      metaTracking: 0.4,
    },
    dark: {
      id: 'soyuz',
      dark: true,
      paper: '#12181B',
      ink: '#E5ECE6',
      glassControl: '#222E35',
      segment: '#2A3840',
      toastDark: '#0C1215',
      heartRed: '#FF7A7A',
      iconCream: '#E5ECE6',
      amber: '#E8A856',
      brand: '#F06A3B',
      brandDeep: '#FF8A5E',
      brandInk: '#141210',
      navAccent: '#66C296',
      lampIdle: '#6E8088',
      chipBg: '#202C33',
      chipBorder: '#3A4B54',
      chipText: '#CFE0D8',
      panel: '#1B2429',
      dash: '#3A4B54',
      hairline: '#29373F',
      tabInactive: '#8DA0A8',
      muted: '#8DA0A8',
      scrim: 'rgba(6,10,12,0.68)',
      cardBorder: '#3A4B54',
      cardShadow: 'rgba(0,0,0,0.45)',
      toastBorder: '#4E636E',
      radiusButton: 8,
      radiusPlay: 10,
      radiusCard: 8,
      radiusSheet: 14,
      borderWidth: 1.5,
      borderColor: '#3A4B54',
      playOutline: false,
      fontMeta: MONO,
      metaTracking: 0.4,
    },
  },

  // 精密环 — Swiss Minimal Industrial
  field: {
    light: {
      id: 'field',
      dark: false,
      paper: '#F6F6F4',
      ink: '#161616',
      glassControl: '#EFEFEC',
      segment: '#FFFFFF',
      toastDark: '#161616',
      heartRed: '#E6482E',
      iconCream: '#F6F6F4',
      amber: '#C97A1A',
      brand: '#E6482E',
      brandDeep: '#C73820',
      brandInk: '#FFFFFF',
      navAccent: '#161616',
      lampIdle: '#8C8C86',
      chipBg: '#ECECE8',
      chipBorder: '#D0D0CA',
      chipText: '#1F1F1D',
      panel: '#ECECE8',
      dash: '#D0D0CA',
      hairline: '#DEDED8',
      tabInactive: '#666662',
      muted: '#666662',
      scrim: 'rgba(18,18,16,0.38)',
      cardBorder: '#D0D0CA',
      cardShadow: 'rgba(0,0,0,0.08)',
      toastBorder: '#4A4A46',
      radiusButton: 27,
      radiusPlay: 27,
      radiusCard: 10,
      radiusSheet: 18,
      borderWidth: 1,
      borderColor: '#D0D0CA',
      playOutline: true,
      fontMeta: MONO,
      metaTracking: 0.7,
    },
    dark: {
      id: 'field',
      dark: true,
      paper: '#0E0F10',
      ink: '#F2F2F0',
      glassControl: '#1C1E20',
      segment: '#25272A',
      toastDark: '#090A0B',
      heartRed: '#FF5A3C',
      iconCream: '#F2F2F0',
      amber: '#E8A040',
      brand: '#FF5A3C',
      brandDeep: '#FF7960',
      brandInk: '#141210',
      navAccent: '#F2F2F0',
      lampIdle: '#6B6D72',
      chipBg: '#1B1C1F',
      chipBorder: '#2E3034',
      chipText: '#E4E4E0',
      panel: '#17181A',
      dash: '#2E3034',
      hairline: '#242629',
      tabInactive: '#8E9094',
      muted: '#8E9094',
      scrim: 'rgba(0,0,0,0.68)',
      cardBorder: '#2E3034',
      cardShadow: 'rgba(0,0,0,0.45)',
      toastBorder: '#4A4C52',
      radiusButton: 27,
      radiusPlay: 27,
      radiusCard: 10,
      radiusSheet: 18,
      borderWidth: 1,
      borderColor: '#2E3034',
      playOutline: true,
      fontMeta: MONO,
      metaTracking: 0.7,
    },
  },

  // Matrix — CRT Phosphor Terminal (ALWAYS dark)
  matrix: (() => {
    const crt: Palette = {
      id: 'matrix',
      dark: true,
      paper: '#020805',
      ink: '#5BFF8C',
      glassControl: '#0B2014',
      segment: '#102E1C',
      toastDark: '#07150D',
      heartRed: '#5BFF8C',
      iconCream: '#5BFF8C',
      amber: '#35F574',
      brand: '#1DF266',
      brandDeep: '#35F574',
      brandInk: '#031409',
      navAccent: '#35F574',
      lampIdle: '#35F574',
      chipBg: '#0A1D12',
      chipBorder: '#19472E',
      chipText: '#5BFF8C',
      panel: '#07150D',
      dash: '#19472E',
      hairline: '#133623',
      tabInactive: '#489660',
      muted: '#489660',
      scrim: 'rgba(1,6,3,0.78)',
      cardBorder: '#19472E',
      cardShadow: 'rgba(29,242,102,0.35)',
      toastBorder: '#256B44',
      radiusButton: 12,
      radiusPlay: 0,
      radiusCard: 6,
      radiusSheet: 14,
      borderWidth: 1,
      borderColor: '#19472E',
      playOutline: false,
      playBorderless: true,
      fontTitle: MONO,
      fontMeta: MONO,
      metaTracking: 0.5,
    };
    return { light: crt, dark: crt };
  })(),
};

export function getTheme(globeTheme: string | undefined, scheme: 'light' | 'dark'): Palette {
  const key = resolveGlobeTheme(globeTheme);
  return THEMES[key][scheme];
}
