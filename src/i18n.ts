import zh from './strings-zh.json';
import en from './strings-en.json';
import type { CountryCount } from './types';

type StringKey = keyof typeof zh & keyof typeof en;

const tables = { zh, en } as const;

export function detectLocale(): 'zh' | 'en' {
  try {
    // Check expo-localization on native (safe lazy require for Bun tests).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const loc = require('expo-localization');
    const first = loc?.getLocales?.()?.[0]?.languageCode;
    if (typeof first === 'string' && first.length > 0) {
      return first.toLowerCase().startsWith('zh') ? 'zh' : 'en';
    }
  } catch {
    // fall through to browser/Intl
  }
  try {
    const nav = typeof navigator !== 'undefined' ? navigator.language : '';
    const resolved = nav || Intl.DateTimeFormat().resolvedOptions().locale || '';
    if (resolved.toLowerCase().startsWith('zh')) return 'zh';
  } catch {
    // fall through to default
  }
  return 'en';
}

export function createTranslator(isZh: boolean) {
  const dict = isZh ? tables.zh : tables.en;
  return function t(key: StringKey, vars?: Record<string, string | number>): string {
    const raw = (dict[key] ?? en[key] ?? key) as string;
    if (!vars) return raw;
    return raw.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
  };
}

export type TFunc = ReturnType<typeof createTranslator>;

export const REGION_KEYS = ['all', 'asia', 'europe', 'africa', 'americas', 'oceania', 'antarctica'] as const;
export const GENRE_KEYS = ['all', 'pop', 'jazz', 'classical', 'rock', 'electronic', 'news', 'folk'] as const;
export const THEME_KEYS = ['jewel', 'soyuz', 'field', 'pure', 'matrix'] as const;
export const MOOD_KEYS = ['night', 'sunset', 'focus'] as const;

export function moodName(t: TFunc, k: string): string {
  switch (k) {
    case 'night': return t('mood-night');
    case 'sunset': return t('mood-sunset');
    case 'focus': return t('mood-focus');
    default: return '';
  }
}

export function regionName(t: TFunc, k: string): string {
  switch (k) {
    case 'asia': return t('region-asia');
    case 'europe': return t('region-europe');
    case 'africa': return t('region-africa');
    case 'americas': return t('region-americas');
    case 'antarctica': return t('region-antarctica');
    default: return t('region-oceania');
  }
}

export function genreName(t: TFunc, k: string): string {
  switch (k) {
    case 'pop': return t('genre-pop');
    case 'jazz': return t('genre-jazz');
    case 'classical': return t('genre-classical');
    case 'rock': return t('genre-rock');
    case 'electronic': return t('genre-electronic');
    case 'news': return t('genre-news');
    case 'folk': return t('genre-folk');
    default: return t('genre-all');
  }
}

export function themeName(t: TFunc, k: string): string {
  switch (k) {
    case 'matrix': return t('theme-matrix-name');
    case 'soyuz': return t('theme-soyuz-name');
    case 'field': return t('theme-field-name');
    case 'pure': return t('theme-pure-name');
    default: return t('theme-jewel-name');
  }
}

export function themeSub(t: TFunc, k: string): string {
  switch (k) {
    case 'matrix': return t('theme-matrix-sub');
    case 'soyuz': return t('theme-soyuz-sub');
    case 'field': return t('theme-field-sub');
    case 'pure': return t('theme-pure-sub');
    default: return t('theme-jewel-sub');
  }
}

export function placeName(t: TFunc, country: string): string {
  return !country || country === '??' ? t('place-unknown') : country;
}

export function countrySummary(t: TFunc, c: CountryCount): string {
  const name = placeName(t, c.country);
  return c.count === 1 ? t('place-one', { country: name, n: '1' }) : t('place-many', { country: name, n: c.count.toFixed(0) });
}

function isoDate(at: number, offsetMinutes: number): string {
  const d = new Date(at + offsetMinutes * 60000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function dayHeading(t: TFunc, at: number, now: number, offsetMinutes: number, isZh: boolean): string {
  if (at <= 0) return t('book-earlier');
  const day = isoDate(at, offsetMinutes);
  if (day === isoDate(now, offsetMinutes)) return t('book-today');
  if (day === isoDate(now - 86400000, offsetMinutes)) return t('book-yesterday');
  try {
    return new Intl.DateTimeFormat(isZh ? 'zh-CN' : 'en-US', { month: 'short', day: 'numeric' }).format(new Date(at));
  } catch {
    return day;
  }
}

export function formatCoords(lat: number, lon: number): string {
  const ns = lat < 0 ? 'S' : 'N';
  const ew = lon < 0 ? 'W' : 'E';
  return `${Math.abs(lat).toFixed(2)}°${ns} · ${Math.abs(lon).toFixed(2)}°${ew}`;
}
