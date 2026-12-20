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

  // 联盟号 — Vintage Avionics Metal (ИМП-2 · SOYUZ GLOBUS)
  soyuz: {
    light: {
      id: 'soyuz',
      dark: false,
      paper: '#E9EDE7',
      ink: '#15211E',
      glassControl: '#DCE1DA',
      segment: '#F5F6F3',
      toastDark: '#1F2421',
      heartRed: '#C93B3B',
      iconCream: '#EFF1EC',
      amber: '#C47B2B',
      brand: '#E6994A',
      brandDeep: '#B86F24',
      brandInk: '#1F2421',
      navAccent: '#2F7D57',
      lampIdle: '#2F7D57',
      chipBg: '#DCE1DA',
      chipBorder: '#9CA69C',
      chipText: '#1F2421',
      panel: '#E2E6DF',
      dash: '#9CA69C',
      hairline: '#CFD5CE',
      tabInactive: '#5A635C',
      muted: '#47564F',
      scrim: 'rgba(22,28,24,0.42)',
      cardBorder: '#9CA69C',
      cardShadow: 'rgba(20,28,22,0.18)',
      toastBorder: '#7D877E',
      radiusButton: 6,
      radiusPlay: 18,
      radiusCard: 6,
      radiusSheet: 14,
      borderWidth: 1,
      borderColor: '#9CA69C',
      playOutline: false,
      fontMeta: MONO,
      metaTracking: 0.4,
    },
    dark: {
      id: 'soyuz',
      dark: true,
      paper: '#131715',
      ink: '#E6EAE4',
      glassControl: '#202724',
      segment: '#29322E',
      toastDark: '#0C100E',
      heartRed: '#FF7A7A',
      iconCream: '#E6EAE4',
      amber: '#E8A856',
      brand: '#E6994A',
      brandDeep: '#F0AD65',
      brandInk: '#1F2421',
      navAccent: '#66C296',
      lampIdle: '#66C296',
      chipBg: '#1E2522',
      chipBorder: '#3D4740',
      chipText: '#E6EAE4',
      panel: '#1B211E',
      dash: '#3D4740',
      hairline: '#2A322D',
      tabInactive: '#8E9991',
      muted: '#8E9991',
      scrim: 'rgba(6,10,8,0.68)',
      cardBorder: '#3D4740',
      cardShadow: 'rgba(0,0,0,0.45)',
      toastBorder: '#4E5A52',
      radiusButton: 6,
      radiusPlay: 18,
      radiusCard: 6,
      radiusSheet: 14,
      borderWidth: 1,
      borderColor: '#3D4740',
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
