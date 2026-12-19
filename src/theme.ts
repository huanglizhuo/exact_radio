export interface Palette {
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

// Single fixed light palette (1:1 from app.forma light tokens).
export const THEME: Palette = {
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

export function useTheme(): Palette {
  return THEME;
}
