import { useColorScheme } from 'react-native';

export interface Palette {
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
}

// 1:1 light/dark palette from app.forma (system automatic, no manual in-app toggle).
export const LIGHT: Palette = {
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
  brandInk: '#261C18',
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
};

export const DARK: Palette = {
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
};

export function useTheme(): Palette {
  return useColorScheme() === 'dark' ? DARK : LIGHT;
}
