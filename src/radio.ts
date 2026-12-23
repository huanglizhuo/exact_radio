// 漫游电台 Roam Radio — Radio Browser client & AsyncStorage persistence.
// Open global catalog on all platforms (iOS, Android, Web).
import countryCatalog from './country-catalog.json';
import globeLocations from '../assets/globe-locations.json';
import { countryLabel, locateAt, nearestCountries } from './globe-geo';
import { resolveGlobeTheme } from './globe-chrome';
import type { CountryCount, DialPick, Footprint, GlobeAim, MoodPreset, Prefs, Station } from './types';

const PRIMARY = 'https://de1.api.radio-browser.info';
const ALIAS = 'https://all.api.radio-browser.info';
const FAVORITES_KEY = 'roam-radio:favorites';
const RECENT_KEY = 'roam-radio:recent';
const PREFS_KEY = 'roam-radio:prefs';
const BROKEN_KEY = 'roam-radio:broken';
const RECENT_LIMIT = 80;
const BROKEN_LIMIT = 300;
const BROKEN_HARD_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const BROKEN_SOFT_TTL_MS = 24 * 60 * 60 * 1000;
const AIM_CACHE_TTL_MS = 60_000;
const UA = 'RoamRadio/1.0 (Expo; radio-browser client)';

export interface KVStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

let cachedDefaultStore: KVStore | undefined;
export function getDefaultStore(): KVStore {
  if (cachedDefaultStore) return cachedDefaultStore;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@react-native-async-storage/async-storage');
    const store = mod?.default ?? mod;
    if (store && typeof store.getItem === 'function' && typeof store.setItem === 'function') {
      cachedDefaultStore = store as KVStore;
      return cachedDefaultStore;
    }
  } catch {
    // Fallback for non-RN test environments if no store is passed
  }
  const mem = new Map<string, string>();
  cachedDefaultStore = {
    getItem: async (k) => mem.get(k) ?? null,
    setItem: async (k, v) => { mem.set(k, v); },
  };
  return cachedDefaultStore;
}

const catalog: Record<string, readonly string[]> = countryCatalog;
const GENRES = new Set(['pop', 'jazz', 'classical', 'rock', 'electronic', 'news', 'folk']);

const SHORT_COUNTRY: Record<string, string> = {
  'The United States Of America': 'USA',
  'The United Kingdom Of Great Britain And Northern Ireland': 'UK',
  'United States': 'USA',
  'United Kingdom': 'UK',
  'The Russian Federation': 'Russia',
  'Russian Federation': 'Russia',
  'Czech Republic': 'Czechia',
  'The Republic Of North Macedonia': 'North Macedonia',
  'Korea, Republic of': 'South Korea',
  'Republic of Korea': 'South Korea',
  'The Republic Of Korea': 'South Korea',
  'Iran, Islamic Republic of': 'Iran',
  'The Islamic Republic Of Iran': 'Iran',
  'Bolivarian Republic of Venezuela': 'Venezuela',
  'The Bolivarian Republic Of Venezuela': 'Venezuela',
  'United Republic of Tanzania': 'Tanzania',
  'Syrian Arab Republic': 'Syria',
  'Viet Nam': 'Vietnam',
};

const PLAYLIST = /\.(?:m3u8|m3u|pls)(?:[?#]|$)/i;

let base = PRIMARY;
let availableRegions: { expires: number; codes: Set<string> } | undefined;

type Candidate = Pick<Station, 'id' | 'stream' | 'name' | 'country' | 'countryCode' | 'fallback' | 'favicon'> & {
  tagText: string;
  lat: unknown;
  lon: unknown;
  bitrate: number;
  votes: number;
  clickcount: number;
  codec: string;
  lastcheckok: number;
  score: number;
};

const AD_DOMAINS = /(?:^|\.)(?:stream\.zeno\.fm|zeno\.fm)(?:\.|:|$)/i;
const SPEECH_TAG_RE = /\b(news|talk|sports|speech|politics|podcast|weather)\b/i;
const NIGHT_TAG_RE = /\b(jazz|classical|folk|chill|ambient)\b/i;
const FOCUS_TAG_RE = /\b(ambient|chill|lofi|lo-fi|classical|jazz|instrumental)\b/i;
const COMMON_CODEC_RE = /^(?:mp3|aac|aac\+|mp4)$/i;
const capitalCoords = globeLocations.capitals as Record<string, readonly number[]>;
const viewCoords = globeLocations.views as Record<string, readonly number[]>;

export function scoreCandidate(input: {
  stream: string;
  fallback?: string;
  tagText: string;
  bitrate: number;
  votes: number;
  clickcount: number;
  codec: string;
  lastcheckok: number;
}): number {
  let score = 0;
  if (input.bitrate >= 128) score += 3;
  else if (input.bitrate >= 64) score += 1;
  if (input.lastcheckok === 1) score += 2;
  score += Math.min(4, Math.log10(1 + Math.max(0, input.votes) + Math.max(0, input.clickcount) / 10));
  if (COMMON_CODEC_RE.test(input.codec.trim())) score += 1;
  const host = hostOf(input.stream);
  const fbHost = input.fallback ? hostOf(input.fallback) : '';
  if (AD_DOMAINS.test(host) || (fbHost && AD_DOMAINS.test(fbHost))) score -= 3;
  if (input.votes <= 0 && !input.tagText.trim()) score -= 1;
  return score;
}

export function pickCandidate<T extends { score: number }>(
  pool: T[],
  curatedMode: boolean,
  rng: () => number = () => randomIndex(1_000_000) / 1_000_000,
): { item: T; index: number } {
  if (pool.length <= 1 || !curatedMode) {
    const index = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
    return { item: pool[index], index };
  }
  const ranked = pool.map((item, index) => ({ item, index })).sort((a, b) => b.item.score - a.item.score);
  const split = Math.max(1, Math.ceil(ranked.length / 2));
  const useTop = split === ranked.length || rng() < 0.75;
  const bucket = useTop ? ranked.slice(0, split) : ranked.slice(split);
  const chosen = bucket[Math.min(bucket.length - 1, Math.floor(rng() * bucket.length))];
  return chosen;
}

export function stationLongitude(station: Pick<Station, 'hasCoordinates' | 'lon' | 'countryCode'>): number | null {
  if (station.hasCoordinates) return station.lon;
  const cc = station.countryCode.toUpperCase();
  const coord = capitalCoords[cc] ?? viewCoords[cc];
  return coord ? coord[1] : null;
}

export function estimateLocalTime(lon: number, now: Date = new Date()): string {
  const utcMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  const offsetHours = Math.round(lon / 15);
  const total = ((utcMinutes + offsetHours * 60) % 1440 + 1440) % 1440;
  const hh = String(Math.floor(total / 60)).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function countriesInLocalHours(startHour: number, endHour: number, now: Date = new Date()): string[] {
  const utcHour = now.getUTCHours() + now.getUTCMinutes() / 60;
  const result: string[] = [];
  const seen = new Set<string>();
  const check = (cc: string, lon: number) => {
    if (seen.has(cc)) return;
    const localHour = ((utcHour + Math.round(lon / 15)) % 24 + 24) % 24;
    const inRange =
      startHour <= endHour
        ? localHour >= startHour && localHour < endHour
        : localHour >= startHour || localHour < endHour;
    if (inRange) {
      seen.add(cc);
      result.push(cc);
    }
  };
  for (const [cc, coord] of Object.entries(capitalCoords)) check(cc, coord[1]);
  for (const [cc, coord] of Object.entries(viewCoords)) check(cc, coord[1]);
  return result;
}

const pools = new Map<string, Candidate[]>();
type CountryPage = { at: number; rows: Candidate[]; offset: number; done: boolean; sampled: boolean };
const aimCountryCache = new Map<string, CountryPage>();

interface BrokenEntry {
  id: string;
  until: number;
}
const brokenCache = new WeakMap<KVStore, BrokenEntry[]>();

export function clearCaches() {
  pools.clear();
  aimCountryCache.clear();
  availableRegions = undefined;
  base = PRIMARY;
}

export function flagOf(cc: string): string {
  return /^[A-Z]{2}$/.test(cc)
    ? String.fromCodePoint(0x1f1e6 + cc.charCodeAt(0) - 65, 0x1f1e6 + cc.charCodeAt(1) - 65)
    : '\u{1F310}';
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function hostOf(url: string): string {
  const match = /^https?:\/\/([^/?#]+)/i.exec(url);
  return match ? match[1].replace(/^www\./i, '') : '';
}

export function isSomaStation(name: string, ...addresses: string[]): boolean {
  if (/\bsoma[\s._-]*fm\b/i.test(name)) return true;
  return addresses.some((address) =>
    /(?:^|\.)somafm\.com\.?(:\d+)?$/i.test(hostOf(address.trim()).split('@').pop() ?? ''),
  );
}

function cleanName(raw: string, fallback: string): string {
  let name = raw.trim();
  const bar = name.indexOf('||');
  if (bar > 0) name = name.slice(0, bar);
  name = name.replace(/\s+/g, ' ').trim();
  return name || fallback || 'Radio station';
}

function shortCountry(country: string): string {
  return SHORT_COUNTRY[country] ?? country.replace(/^The\s+/i, '');
}

function fallbackFor(url: string, stream: string): string {
  if (!/^https:\/\//i.test(url) || url === stream || PLAYLIST.test(url)) return '';
  return url;
}

function cleanTags(values: unknown[]): string[] {
  const tags = new Set<string>();
  for (const value of values) {
    const tag = asString(value).trim();
    if (tag) tags.add(tag);
  }
  return [...tags];
}

export function taglineOf(country: string, tags: string[]): string {
  const genres = tags.slice(0, 2).join(' · ');
  return country && genres ? `${country} · ${genres}` : country || genres;
}

function localDay(at: number, offsetMinutes: number): number | null {
  return at > 0 ? Math.floor((at + offsetMinutes * 60000) / 86400000) : null;
}

function randomIndex(length: number): number {
  if (length <= 1) return 0;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] % length;
  }
  return Math.floor(Math.random() * length);
}

const MAX_COUNTRY_PAGES = 4;
const writeQueues = new WeakMap<KVStore, Map<string, Promise<unknown>>>();

function serializeByKey<T>(store: KVStore, key: string, fn: () => Promise<T>): Promise<T> {
  let map = writeQueues.get(store);
  if (!map) {
    map = new Map();
    writeQueues.set(store, map);
  }
  const prev = map.get(key) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  const tail = next.then(
    () => undefined,
    () => undefined,
  );
  map.set(key, tail);
  return next.finally(() => {
    if (map!.get(key) === tail) map!.delete(key);
  });
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    const err = new Error('The operation was aborted.');
    err.name = 'AbortError';
    throw err;
  }
}

function isAbortError(err: unknown, signal?: AbortSignal): boolean {
  return Boolean(signal?.aborted) || (err as { name?: string } | null)?.name === 'AbortError';
}

async function fetchWithTimeout(url: string, timeoutMs: number, signal?: AbortSignal): Promise<Response> {
  throwIfAborted(signal);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    return await fetch(url, {
      headers: { 'User-Agent': UA },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

async function getRows(path: string, timeoutMs: number, signal?: AbortSignal): Promise<unknown[]> {
  throwIfAborted(signal);
  const first = base;
  const half = Math.max(500, Math.ceil(timeoutMs / 2));
  const attempt = async (b: string): Promise<unknown[]> => {
    const response = await fetchWithTimeout(`${b}${path}`, half, signal);
    if (!response.ok) throw new Error(`The station index answered ${response.status}.`);
    const rows: unknown = await response.json();
    if (!Array.isArray(rows)) throw new Error('The station index did not return a list.');
    return rows;
  };
  try {
    return await attempt(first);
  } catch (err) {
    if (isAbortError(err, signal)) throw err;
    throwIfAborted(signal);
    base = first === PRIMARY ? ALIAS : PRIMARY;
    return attempt(base);
  }
}

export async function loadAvailableCountryCodes(signal?: AbortSignal): Promise<Set<string> | null> {
  if (availableRegions && Date.now() < availableRegions.expires) {
    return availableRegions.codes;
  }
  try {
    const rows = await getRows('/json/countries?hidebroken=true', 3000, signal);
    const available = new Set<string>();
    for (const row of rows) {
      const entry = row as { iso_3166_1?: string; stationcount?: number } | null;
      if (entry?.iso_3166_1 && Number(entry.stationcount) > 0) {
        available.add(entry.iso_3166_1.toUpperCase());
      }
    }
    availableRegions = { codes: available, expires: Date.now() + 15 * 60_000 };
    return available;
  } catch (err) {
    if (isAbortError(err, signal)) throw err;
    return null;
  }
}

export interface CountryChoice {
  cc: string;
  label: string;
  flag: string;
  lat: number;
  lon: number;
}

/** Countries matching a Chinese name, English name or ISO code; `available` drops those without stations. */
export function searchCountries(query: string, zh: boolean, available: Set<string> | null): CountryChoice[] {
  const q = query.trim().toLowerCase();
  const list: CountryChoice[] = [];
  for (const [cc, [, zhName, enName]] of Object.entries(catalog)) {
    const coord = capitalCoords[cc] ?? viewCoords[cc];
    if (!coord || (available && !available.has(cc))) continue;
    if (q && cc.toLowerCase() !== q && !zhName.includes(q) && !enName.toLowerCase().includes(q)) continue;
    list.push({ cc, label: zh ? zhName : enName, flag: flagOf(cc), lat: coord[0], lon: coord[1] });
  }
  return list.sort((a, b) => a.label.localeCompare(b.label, zh ? 'zh' : 'en'));
}

async function regionalCodes(regions: readonly string[], signal?: AbortSignal): Promise<string[]> {
  const codes = Object.keys(catalog).filter((cc) => regions.includes(catalog[cc][0]));
  const available = await loadAvailableCountryCodes(signal);
  if (!available) return codes;
  return codes.filter((cc) => available.has(cc));
}

export function toCandidates(rows: unknown[]): Candidate[] {
  const pool: Candidate[] = [];
  const seen = new Set<string>();
  for (const item of rows) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const id = asString(row.stationuuid);
    const fallback = asString(row.url);
    const stream = asString(row.url_resolved) || fallback;
    if (!id || seen.has(id) || !/^https:\/\//i.test(stream) || asNumber(row.hls) !== 0 || PLAYLIST.test(stream)) continue;
    if (isSomaStation(asString(row.name), stream, fallback, asString(row.homepage), asString(row.favicon))) continue;
    const bitrate = Math.max(0, asNumber(row.bitrate));
    const votes = Math.max(0, asNumber(row.votes));
    const clickcount = Math.max(0, asNumber(row.clickcount));
    const codec = asString(row.codec);
    const lastcheckok = asNumber(row.lastcheckok);
    const tagText = asString(row.tags);
    const score = scoreCandidate({ stream, fallback, tagText, bitrate, votes, clickcount, codec, lastcheckok });
    seen.add(id);
    pool.push({
      id,
      stream,
      fallback,
      name: asString(row.name),
      favicon: asString(row.favicon),
      countryCode: asString(row.countrycode).trim().toUpperCase().slice(0, 2),
      country: asString(row.country),
      tagText,
      lat: row.geo_lat,
      lon: row.geo_long,
      bitrate,
      votes,
      clickcount,
      codec,
      lastcheckok,
      score,
    });
  }
  return pool;
}

function selectedStation(candidate: Candidate, zh: boolean): Station {
  const { id, stream, countryCode, lat, lon } = candidate;
  const country = shortCountry(candidate.country);
  const tags = cleanTags(candidate.tagText.split(','));
  const validGeo =
    typeof lat === 'number' && Math.abs(lat) <= 90 && typeof lon === 'number' && Math.abs(lon) <= 180;
  const countryEn = country || countryCode;
  const displayCountry = zh ? catalog[countryCode]?.[1] ?? country : countryEn;
  return {
    id,
    stream,
    countryEn,
    countryCode,
    tags,
    country: displayCountry,
    tagline: taglineOf(displayCountry, tags),
    name: cleanName(candidate.name, hostOf(stream)),
    fallback: fallbackFor(candidate.fallback, stream),
    favicon: /^https:\/\//i.test(candidate.favicon) ? candidate.favicon : '',
    flag: flagOf(countryCode),
    hasCoordinates: validGeo,
    lat: validGeo ? (lat as number) : 0,
    lon: validGeo ? (lon as number) : 0,
  };
}

function isStoredStation(value: unknown): value is Record<string, unknown> & Pick<Station, 'id' | 'name' | 'stream'> {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === 'string' &&
    typeof row.name === 'string' &&
    typeof row.stream === 'string' &&
    !isSomaStation(row.name, row.stream, asString(row.fallback), asString(row.favicon))
  );
}

export function repairStation(v: unknown, zh?: boolean): Station | null {
  if (!isStoredStation(v)) return null;
  const countryCode = asString(v.countryCode).trim().toUpperCase().slice(0, 2);
  const country = asString(v.country);
  const countryEn = asString(v.countryEn);
  const tags = Array.isArray(v.tags) ? cleanTags(v.tags) : [];
  const lat = asNumber(v.lat);
  const lon = asNumber(v.lon);
  const recordedPosition = v.hasCoordinates ?? (lat !== 0 || lon !== 0);
  const hasCoordinates =
    recordedPosition === true &&
    Number.isFinite(v.lat ?? 0) &&
    Number.isFinite(v.lon ?? 0) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180;
  let displayCountry = country;
  if (zh === true) displayCountry = catalog[countryCode]?.[1] ?? country;
  if (zh === false) displayCountry = countryEn || catalog[countryCode]?.[2] || country;
  return {
    id: v.id,
    name: v.name,
    stream: v.stream,
    fallback: asString(v.fallback),
    favicon: asString(v.favicon),
    countryCode,
    countryEn,
    tags,
    country: displayCountry,
    tagline: taglineOf(displayCountry, tags),
    flag: flagOf(countryCode),
    hasCoordinates,
    lat: hasCoordinates ? lat : 0,
    lon: hasCoordinates ? lon : 0,
  };
}

async function readJson<T>(store: KVStore, key: string): Promise<T | null> {
  const raw = await store.getItem(key);
  if (raw === null) return null;
  return JSON.parse(raw) as T;
}

async function readBrokenEntries(store: KVStore, now: number): Promise<BrokenEntry[]> {
  const cached = brokenCache.get(store);
  if (cached) {
    const active = cached.filter((e) => e.until > now);
    if (active.length !== cached.length) brokenCache.set(store, active);
    return active;
  }
  try {
    const raw = await readJson<unknown>(store, BROKEN_KEY);
    if (!Array.isArray(raw)) {
      brokenCache.set(store, []);
      return [];
    }
    const active: BrokenEntry[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      if (typeof r.id === 'string' && r.id && typeof r.until === 'number' && r.until > now) {
        active.push({ id: r.id, until: r.until });
      }
    }
    brokenCache.set(store, active);
    return active;
  } catch {
    brokenCache.set(store, []);
    return [];
  }
}

async function writeBrokenEntries(store: KVStore, entries: BrokenEntry[]): Promise<void> {
  brokenCache.set(store, entries);
  await store.setItem(BROKEN_KEY, JSON.stringify(entries));
}

export async function readBrokenIds(store: KVStore = getDefaultStore(), now = Date.now()): Promise<Set<string>> {
  const entries = await readBrokenEntries(store, now);
  return new Set(entries.map((e) => e.id));
}

export async function markBroken(
  id: string,
  code: string,
  now = Date.now(),
  store: KVStore = getDefaultStore(),
): Promise<void> {
  if (!id || code === 'not-allowed') return;
  const ts = now > 0 ? now : Date.now();
  const ttl = code === 'decode' || code === 'src-not-supported' ? BROKEN_HARD_TTL_MS : BROKEN_SOFT_TTL_MS;
  await serializeByKey(store, BROKEN_KEY, async () => {
    const existing = await readBrokenEntries(store, ts);
    const next = [{ id, until: ts + ttl }, ...existing.filter((e) => e.id !== id)].slice(0, BROKEN_LIMIT);
    await writeBrokenEntries(store, next);
  });
}

export function reportClick(id: string): void {
  fetchWithTimeout(`${base}/json/url/${encodeURIComponent(id)}`, 5000).catch(() => undefined);
}

async function countryStations(cc: string, excluded: Set<string>, signal?: AbortSignal): Promise<Candidate[]> {
  const pageSize = 50;
  for (const [key, entry] of aimCountryCache) {
    if (Date.now() - entry.at >= AIM_CACHE_TTL_MS) aimCountryCache.delete(key);
  }
  let page = aimCountryCache.get(cc);
  if (!page) {
    page = { at: Date.now(), rows: [], offset: 0, done: false, sampled: false };
    aimCountryCache.set(cc, page);
  }
  let pagesFetched = 0;
  for (;;) {
    throwIfAborted(signal);
    const eligible = page.rows.filter((station) => !excluded.has(station.id));
    if (eligible.length || page.done || pagesFetched >= MAX_COUNTRY_PAGES) return eligible;
    const offset = page.offset;
    const sampled = page.sampled;
    const order = sampled ? 'name' : 'random';
    const query = `countrycode=${encodeURIComponent(cc)}&hidebroken=true&is_https=true&order=${order}&limit=${pageSize}&offset=${offset}`;
    const rows = await getRows(`/json/stations/search?${query}`, 20_000, signal);
    pagesFetched += 1;
    if (sampled !== page.sampled || offset !== page.offset) continue;
    const seen = new Set(page.rows.map((station) => station.id));
    for (const station of toCandidates(rows)) {
      if (station.countryCode === cc && !seen.has(station.id)) {
        page.rows.push(station);
        seen.add(station.id);
      }
    }
    page.sampled = true;
    if (sampled) page.offset += rows.length;
    page.done = rows.length < pageSize;
  }
}

export interface ShuffleOptions {
  curatedMode?: boolean;
  mood?: MoodPreset;
  now?: Date;
  signal?: AbortSignal;
}

export async function shuffleStation(
  rev: number,
  regionKeys: readonly string[],
  genreKey: string,
  exclude: readonly string[],
  zh: boolean,
  store: KVStore = getDefaultStore(),
  options: ShuffleOptions = {},
): Promise<DialPick> {
  const curatedMode = options.curatedMode ?? true;
  const mood: MoodPreset = options.mood ?? '';
  const now = options.now ?? new Date();
  const signal = options.signal;

  if (signal?.aborted) return { rev, station: null, note: 'offline' };

  let codes: string[] = [];
  try {
    if (mood === 'night' || mood === 'sunset') {
      const moodCodes =
        mood === 'night' ? countriesInLocalHours(22, 3.5, now) : countriesInLocalHours(17.5, 20, now);
      const available = await loadAvailableCountryCodes(signal);
      if (available) {
        const filtered = moodCodes.filter((cc) => available.has(cc));
        codes = filtered.length ? filtered : moodCodes;
      } else {
        codes = moodCodes;
      }
    } else if (regionKeys.length) {
      codes = await regionalCodes(regionKeys, signal);
      if (!codes.length) return { rev, station: null, note: 'empty' };
    }
  } catch (err) {
    if (isAbortError(err, signal)) return { rev, station: null, note: 'offline' };
    return { rev, station: null, note: 'offline' };
  }

  const excluded = new Set(exclude.filter(Boolean));
  for (const id of await readBrokenIds(store)) excluded.add(id);
  const tag = mood ? '' : GENRES.has(genreKey) ? genreKey : '';
  const budgets = [6000, 4000, 3000, 2000];
  let call = 0;

  const filterForMood = (list: Candidate[]): Candidate[] => {
    if (mood === 'focus') {
      const noSpeech = list.filter((s) => !SPEECH_TAG_RE.test(s.tagText));
      const focused = noSpeech.filter((s) => FOCUS_TAG_RE.test(s.tagText));
      return focused.length ? focused : noSpeech;
    }
    if (mood === 'night') {
      const relaxing = list.filter((s) => NIGHT_TAG_RE.test(s.tagText));
      return relaxing.length ? relaxing : list;
    }
    return list;
  };

  const fetchRows = async (cc: string, searchTag: string): Promise<Candidate[]> => {
    let query = `hidebroken=true&is_https=true&order=random&limit=${cc ? 30 : 80}`;
    if (cc) query += `&countrycode=${encodeURIComponent(cc)}`;
    if (searchTag) query += `&tag=${encodeURIComponent(searchTag)}`;
    return toCandidates(await getRows(`/json/stations/search?${query}`, budgets[call++] ?? 2000, signal));
  };

  const drawFromRegion = async (searchTag: string, draws: number): Promise<Candidate | null> => {
    const remaining = [...codes];
    for (let attempt = 0; attempt < draws && (!codes.length || remaining.length); attempt += 1) {
      const cc = remaining.length ? remaining.splice(randomIndex(remaining.length), 1)[0] : '';
      const key = `${cc}|${searchTag}`;
      let pool = pools.get(key);
      const eligible = (station: Candidate) => !excluded.has(station.id);
      if (pool && excluded.size) pool = pool.filter(eligible);
      if (!pool?.length) {
        pools.delete(key);
        pool = (await fetchRows(cc, searchTag)).filter(eligible);
      }
      if (!pool.length) continue;
      // Apply mood tag filtering without mutating the underlying cached pool.
      let candidates = filterForMood(pool);
      if (mood === 'focus') {
        candidates = candidates.filter((s) => !SPEECH_TAG_RE.test(s.tagText));
      }
      if (!candidates.length) continue;
      const { item } = pickCandidate(candidates, curatedMode);
      const poolIndex = pool.indexOf(item);
      if (poolIndex >= 0) pool.splice(poolIndex, 1);
      pools.set(key, pool);
      return item;
    }
    return null;
  };

  try {
    let pick = await drawFromRegion(tag, mood === 'night' || mood === 'sunset' ? 4 : tag ? 2 : 3);
    let note = 'ok';
    if (!pick && mood === 'focus') {
      const wide = filterForMood((await fetchRows('', 'ambient')).filter((s) => !excluded.has(s.id)));
      if (wide.length) pick = pickCandidate(wide, curatedMode).item;
    }
    if (!pick && tag) {
      const region = new Set(codes);
      const wide = (await fetchRows('', tag)).filter(
        (s) => !excluded.has(s.id) && (!region.size || region.has(s.countryCode)),
      );
      if (wide.length) pick = pickCandidate(wide, curatedMode).item;
      else {
        pick = await drawFromRegion('', 1);
        note = 'relaxed';
      }
    }
    if (pick) return { rev, station: selectedStation(pick, zh), note };
    return { rev, station: null, note: 'empty' };
  } catch {
    return { rev, station: null, note: 'offline' };
  }
}

export async function fetchStationById(
  id: string,
  zh: boolean,
  signal?: AbortSignal,
): Promise<Station | null> {
  const clean = id.trim();
  if (!clean) return null;
  try {
    const rows = await getRows(`/json/stations/byuuid/${encodeURIComponent(clean)}`, 6000, signal);
    const candidates = toCandidates(rows);
    if (!candidates.length) return null;
    return selectedStation(candidates[0], zh);
  } catch {
    return null;
  }
}

export function resolveAim(lat: number, lon: number, zh: boolean): GlobeAim {
  const hit = locateAt(lat, lon);
  const label = catalog[hit.cc]?.[zh ? 1 : 2] ?? countryLabel(hit.cc, zh);
  return { lat, lon, moving: false, cc: hit.cc, exact: hit.exact, label };
}

export async function tuneAtLocation(
  rev: number,
  lat: number,
  lon: number,
  origin: string,
  nearby: boolean,
  exclude: readonly string[],
  zh: boolean,
  store: KVStore = getDefaultStore(),
  signal?: AbortSignal,
): Promise<DialPick> {
  if (signal?.aborted) return { rev, station: null, note: 'offline' };
  const excluded = await readBrokenIds(store);
  for (const id of exclude) excluded.add(id);
  const countries = nearby ? nearestCountries(lat, lon, origin, 10) : [origin];
  try {
    for (const cc of countries) {
      throwIfAborted(signal);
      const eligible = await countryStations(cc, excluded, signal);
      if (eligible.length) {
        const station = selectedStation(eligible[randomIndex(eligible.length)], zh);
        return { rev, station, note: nearby ? 'nearby' : 'ok' };
      }
    }
    return { rev, station: null, note: 'empty' };
  } catch {
    return { rev, station: null, note: 'offline' };
  }
}

async function readFavoriteRows(store: KVStore): Promise<unknown[]> {
  const raw = await readJson<unknown>(store, FAVORITES_KEY);
  if (raw === null) return [];
  if (!Array.isArray(raw)) throw new Error('Unrecognized favorites');
  return raw;
}

export async function loadFavorites(zh?: boolean, store: KVStore = getDefaultStore()): Promise<Station[]> {
  return (await readFavoriteRows(store))
    .map((row) => repairStation(row, zh))
    .filter((station): station is Station => station !== null);
}

export async function setFavorite(
  station: Station,
  favorited: boolean,
  store: KVStore = getDefaultStore(),
  zh?: boolean,
): Promise<Station[]> {
  return serializeByKey(store, FAVORITES_KEY, async () => {
    const kept = await loadFavorites(zh, store);
    const existing = kept.findIndex((item) => item.id === station.id);
    if (favorited !== (existing >= 0)) {
      if (favorited) kept.unshift(zh === undefined ? station : repairStation(station, zh) ?? station);
      else kept.splice(existing, 1);
      await store.setItem(FAVORITES_KEY, JSON.stringify(kept));
    }
    return kept;
  });
}

type RecentEntry = { station: Station; at: number };

async function readHistorySnapshot(store: KVStore) {
  try {
    const raw = await readJson<unknown>(store, RECENT_KEY);
    if (raw === null) return { rows: [] as unknown[], stationIds: undefined, countryCodes: undefined };
    const snapshot = raw as { recent?: unknown; stationIds?: unknown; countryCodes?: unknown } | null;
    const rows = Array.isArray(raw) ? raw : snapshot?.recent;
    if (!Array.isArray(rows)) return { rows: [] as unknown[], stationIds: undefined, countryCodes: undefined };
    return { rows, stationIds: snapshot?.stationIds, countryCodes: snapshot?.countryCodes };
  } catch {
    return { rows: [] as unknown[], stationIds: undefined, countryCodes: undefined };
  }
}

async function readHistory(store: KVStore, zh?: boolean) {
  const snapshot = await readHistorySnapshot(store);
  const stationIds = new Set<string>(
    Array.isArray(snapshot.stationIds)
      ? snapshot.stationIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : [],
  );
  const countryCodes = new Set<string>(
    Array.isArray(snapshot.countryCodes)
      ? snapshot.countryCodes.filter((cc): cc is string => typeof cc === 'string' && /^[A-Z]{2}$/.test(cc))
      : [],
  );
  const recent: RecentEntry[] = [];
  const kept = new Set<string>();
  for (const row of snapshot.rows) {
    if (!row || typeof row !== 'object') continue;
    const r = row as { station?: unknown; at?: unknown };
    const station = repairStation(r.station ?? row, zh);
    if (!station || kept.has(station.id)) continue;
    kept.add(station.id);
    stationIds.add(station.id);
    if (/^[A-Z]{2}$/.test(station.countryCode)) countryCodes.add(station.countryCode);
    if (recent.length < RECENT_LIMIT) recent.push({ station, at: r.station ? asNumber(r.at) : 0 });
  }
  return { recent, stationIds, countryCodes };
}

export async function loadFootprint(
  zh: boolean,
  offsetMinutes: number,
  filter: string,
  store: KVStore = getDefaultStore(),
): Promise<Footprint> {
  const { recent: entries, stationIds, countryCodes } = await readHistory(store, zh);
  const counts = new Map<string, CountryCount>();
  for (const { station } of entries) {
    const cc = station.countryCode || '??';
    const entry = counts.get(cc);
    if (entry) entry.count += 1;
    else counts.set(cc, { cc, country: station.country || cc, count: 1, flag: station.flag });
  }
  let previousDay: number | null | undefined;
  const recent = entries
    .filter(({ station }) => !filter || (station.countryCode || '??') === filter)
    .map(({ station, at }) => {
      const day = localDay(at, offsetMinutes);
      const startsDay = day !== previousDay;
      previousDay = day;
      return { station, at, startsDay };
    });
  const countries = [...counts.values()].sort((a, b) => b.count - a.count);
  return {
    countryCount: countryCodes.size,
    stationCount: stationIds.size,
    countries,
    recent,
    latest: entries[0]?.station ?? null,
  };
}

export async function lastStation(zh: boolean, store: KVStore = getDefaultStore()): Promise<Station | null> {
  const { rows } = await readHistorySnapshot(store);
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const r = row as { station?: unknown };
    const station = repairStation(r.station ?? row, zh);
    if (station) return station;
  }
  return null;
}

export async function pushRecent(
  station: Station,
  now = Date.now(),
  store: KVStore = getDefaultStore(),
): Promise<void> {
  await serializeByKey(store, RECENT_KEY, async () => {
    const { recent: entries, stationIds, countryCodes } = await readHistory(store);
    const next = [{ station, at: now }, ...entries.filter((e) => e.station.id !== station.id)].slice(0, RECENT_LIMIT);
    stationIds.add(station.id);
    if (/^[A-Z]{2}$/.test(station.countryCode)) countryCodes.add(station.countryCode);
    await store.setItem(
      RECENT_KEY,
      JSON.stringify({ recent: next, stationIds: [...stationIds], countryCodes: [...countryCodes] }),
    );
  });
  // Exonerate station from broken cache once playback succeeds.
  await serializeByKey(store, BROKEN_KEY, async () => {
    const broken = await readBrokenEntries(store, now > 0 ? now : Date.now());
    if (broken.some((b) => b.id === station.id)) {
      await writeBrokenEntries(
        store,
        broken.filter((b) => b.id !== station.id),
      );
    }
  });
  reportClick(station.id);
}

function resolveMood(value: unknown): MoodPreset {
  return value === 'night' || value === 'sunset' || value === 'focus' ? value : '';
}

export async function loadPrefs(store: KVStore = getDefaultStore()): Promise<Prefs> {
  const defaults: Prefs = {
    regions: [],
    genre: 'all',
    tuningStatic: true,
    globeTheme: resolveGlobeTheme(),
    curatedMode: true,
    mood: '',
  };
  try {
    const raw = await readJson<unknown>(store, PREFS_KEY);
    if (!raw || typeof raw !== 'object') return defaults;
    const p = raw as Record<string, unknown>;
    return {
      regions: Array.isArray(p.regions) ? p.regions.filter((r): r is string => typeof r === 'string') : [],
      genre: asString(p.genre) || 'all',
      tuningStatic: typeof p.tuningStatic === 'boolean' ? p.tuningStatic : true,
      globeTheme: resolveGlobeTheme(p.globeTheme),
      curatedMode: typeof p.curatedMode === 'boolean' ? p.curatedMode : true,
      mood: resolveMood(p.mood),
    };
  } catch {
    return defaults;
  }
}

export function stationLink(id: string): string {
  return `https://radio.clothpath.com/app?station=${encodeURIComponent(id)}`;
}

export function extractStationIdFromUrl(url: string | null | undefined): string {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    return (parsed.searchParams.get('station') || parsed.searchParams.get('s') || '').trim();
  } catch {
    const qIndex = url.indexOf('?');
    if (qIndex === -1) return '';
    const hashIndex = url.indexOf('#', qIndex);
    const query = hashIndex === -1 ? url.slice(qIndex + 1) : url.slice(qIndex + 1, hashIndex);
    const params = new URLSearchParams(query);
    return (params.get('station') || params.get('s') || '').trim();
  }
}

export async function savePrefs(prefs: Prefs, store: KVStore = getDefaultStore()): Promise<void> {
  await store.setItem(PREFS_KEY, JSON.stringify(prefs));
}
