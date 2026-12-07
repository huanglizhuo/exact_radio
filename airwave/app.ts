// 漫游电台 Roam Radio — the data module. `app.contract` is the view.
//
// radio-browser is an open, non-commercial index of ~52k stations: no key, no account,
// CORS open. Its house rules ask for an identifiable User-Agent and one `/json/url/{uuid}`
// per play (which we send from `pushRecent`), and that clients never hard-code one server.
import { drawShuffleGlobe, getGlobeAim } from './shuffle-globe';
import { countryLabel, locateAt, nearestCountries } from './globe-geo';
import type { Answer, Draw, Result, Sources, Storage } from './app.contract.d.ts';

const PRIMARY = 'https://de1.api.radio-browser.info';
const ALIAS = 'https://all.api.radio-browser.info';
const FAVORITES = 'app:/data/favorites.json';
const RECENT = 'app:/data/recent.json';
const RECENT_LIMIT = 80;
const PREFS = 'app:/data/prefs.json';
const BROKEN = 'app:/data/broken.json';
const BROKEN_LIMIT = 300;
const BROKEN_HARD_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const BROKEN_SOFT_TTL_MS = 24 * 60 * 60 * 1000;
const UA = 'RoamRadio/0.2 (Exact; radio-browser client)';

export const grants = [
  'net.fetch https://radio.clothpath.com',
  `net.fetch ${PRIMARY}`,
  `net.fetch ${ALIAS}`,
  'fs.read app:/data',
  'fs.write app:/data',
].join('\n');

type Station = Result<'lastStation'>[number];
type CountryCount = Result<'footprint'>['countries'][number];

/** The country's flag emoji from its ISO code, for the favorites tile. */
function flagOf(cc: string): string {
  return /^[A-Z]{2}$/.test(cc)
    ? String.fromCodePoint(0x1f1e6 + cc.charCodeAt(0) - 65, 0x1f1e6 + cc.charCodeAt(1) - 65)
    : '\u{1F310}';
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

let base = PRIMARY;

async function getRows(path: string, timeoutMs: number): Promise<unknown[]> {
  // timeoutMs is the whole call's budget: each server attempt gets half.
  const first = base;
  const attempt = async (b: string): Promise<unknown[]> => {
    const response = await fetch(`${b}${path}`, { headers: { 'user-agent': UA }, exactTimeout: Math.ceil(timeoutMs / 2) });
    if (!response.ok) throw new Error(`The station index answered ${response.status}.`);
    const rows: unknown = await response.json();
    if (!Array.isArray(rows)) throw new Error('The station index did not return a list.');
    return rows;
  };
  try {
    return await attempt(first);
  } catch (e) {
    if ((e as { code?: string }).code === 'bake') throw e; // no network while the view bakes
    base = first === PRIMARY ? ALIAS : PRIMARY;
    return attempt(base);
  }
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

// ── the shuffle pool ─────────────────────────────────────────────────────────
// The settings sheet names regions (multi-select) and one genre; the picker, like
// the prototype, jumps to a random country inside the choice and draws from a
// cached pool so repeated taps stay fast and rarely repeat.

const REGIONS: Record<string, string[]> = {
  asia: ['CN', 'JP', 'KR', 'IN', 'ID', 'TH', 'VN', 'PH', 'MY', 'SG', 'TW', 'HK', 'TR', 'IR'],
  europe: ['GB', 'FR', 'DE', 'IT', 'ES', 'PT', 'NL', 'SE', 'NO', 'FI', 'PL', 'GR', 'IE', 'CZ', 'UA', 'AT', 'IS'],
  africa: ['NG', 'KE', 'ZA', 'EG', 'MA', 'GH', 'SN', 'ET', 'TZ', 'UG'],
  americas: ['US', 'CA', 'MX', 'BR', 'AR', 'CO', 'CL', 'PE', 'CU', 'JM'],
  oceania: ['AU', 'NZ', 'FJ', 'PG'],
};

const GENRES = new Set(['pop', 'jazz', 'classical', 'rock', 'electronic', 'news', 'folk']);

const COUNTRY_NAMES: Record<string, readonly [zh: string, en: string]> = {
  CN: ['中国', 'China'], JP: ['日本', 'Japan'], KR: ['韩国', 'South Korea'], IN: ['印度', 'India'], ID: ['印度尼西亚', 'Indonesia'], TH: ['泰国', 'Thailand'], VN: ['越南', 'Vietnam'],
  PH: ['菲律宾', 'Philippines'], MY: ['马来西亚', 'Malaysia'], SG: ['新加坡', 'Singapore'], TW: ['中国台湾', 'Taiwan'], HK: ['中国香港', 'Hong Kong'], TR: ['土耳其', 'Türkiye'], IR: ['伊朗', 'Iran'],
  GB: ['英国', 'United Kingdom'], FR: ['法国', 'France'], DE: ['德国', 'Germany'], IT: ['意大利', 'Italy'], ES: ['西班牙', 'Spain'], PT: ['葡萄牙', 'Portugal'], NL: ['荷兰', 'Netherlands'],
  SE: ['瑞典', 'Sweden'], NO: ['挪威', 'Norway'], FI: ['芬兰', 'Finland'], PL: ['波兰', 'Poland'], GR: ['希腊', 'Greece'], IE: ['爱尔兰', 'Ireland'], CZ: ['捷克', 'Czechia'],
  UA: ['乌克兰', 'Ukraine'], AT: ['奥地利', 'Austria'], IS: ['冰岛', 'Iceland'], CH: ['瑞士', 'Switzerland'], BE: ['比利时', 'Belgium'], DK: ['丹麦', 'Denmark'], RU: ['俄罗斯', 'Russia'],
  HU: ['匈牙利', 'Hungary'], RO: ['罗马尼亚', 'Romania'], RS: ['塞尔维亚', 'Serbia'], HR: ['克罗地亚', 'Croatia'], NG: ['尼日利亚', 'Nigeria'], KE: ['肯尼亚', 'Kenya'],
  ZA: ['南非', 'South Africa'], EG: ['埃及', 'Egypt'], MA: ['摩洛哥', 'Morocco'], GH: ['加纳', 'Ghana'], SN: ['塞内加尔', 'Senegal'], ET: ['埃塞俄比亚', 'Ethiopia'],
  TZ: ['坦桑尼亚', 'Tanzania'], UG: ['乌干达', 'Uganda'], US: ['美国', 'United States'], CA: ['加拿大', 'Canada'], MX: ['墨西哥', 'Mexico'], BR: ['巴西', 'Brazil'],
  AR: ['阿根廷', 'Argentina'], CO: ['哥伦比亚', 'Colombia'], CL: ['智利', 'Chile'], PE: ['秘鲁', 'Peru'], CU: ['古巴', 'Cuba'], JM: ['牙买加', 'Jamaica'],
  AU: ['澳大利亚', 'Australia'], NZ: ['新西兰', 'New Zealand'], FJ: ['斐济', 'Fiji'], PG: ['巴布亚新几内亚', 'Papua New Guinea'],
  DZ: ['阿尔及利亚', 'Algeria'], TN: ['突尼斯', 'Tunisia'], LY: ['利比亚', 'Libya'], CM: ['喀麦隆', 'Cameroon'], CI: ['科特迪瓦', "Côte d'Ivoire"],
  ZW: ['津巴布韦', 'Zimbabwe'], ZM: ['赞比亚', 'Zambia'], MZ: ['莫桑比克', 'Mozambique'], RW: ['卢旺达', 'Rwanda'], BW: ['博茨瓦纳', 'Botswana'],
  NA: ['纳米比亚', 'Namibia'], MU: ['毛里求斯', 'Mauritius'], BF: ['布基纳法索', 'Burkina Faso'], ML: ['马里', 'Mali'], NE: ['尼日尔', 'Niger'],
  TD: ['乍得', 'Chad'], MG: ['马达加斯加', 'Madagascar'], SK: ['斯洛伐克', 'Slovakia'], SI: ['斯洛文尼亚', 'Slovenia'],
  BG: ['保加利亚', 'Bulgaria'], LT: ['立陶宛', 'Lithuania'], LV: ['拉脱维亚', 'Latvia'], EE: ['爱沙尼亚', 'Estonia'], BY: ['白俄罗斯', 'Belarus'],
  CY: ['塞浦路斯', 'Cyprus'], LU: ['卢森堡', 'Luxembourg'], MT: ['马耳他', 'Malta'], MD: ['摩尔多瓦', 'Moldova'], AL: ['阿尔巴尼亚', 'Albania'],
  BA: ['波黑', 'Bosnia and Herzegovina'], MK: ['北马其顿', 'North Macedonia'], ME: ['黑山', 'Montenegro'], GE: ['格鲁吉亚', 'Georgia'], AM: ['亚美尼亚', 'Armenia'],
  AZ: ['阿塞拜疆', 'Azerbaijan'], KZ: ['哈萨克斯坦', 'Kazakhstan'], SA: ['沙特阿拉伯', 'Saudi Arabia'], AE: ['阿联酋', 'United Arab Emirates'], IL: ['以色列', 'Israel'],
  JO: ['约旦', 'Jordan'], LB: ['黎巴嫩', 'Lebanon'], IQ: ['伊拉克', 'Iraq'], PK: ['巴基斯坦', 'Pakistan'], BD: ['孟加拉国', 'Bangladesh'],
  LK: ['斯里兰卡', 'Sri Lanka'], NP: ['尼泊尔', 'Nepal'], KH: ['柬埔寨', 'Cambodia'], LA: ['老挝', 'Laos'], MN: ['蒙古', 'Mongolia'],
  DO: ['多米尼加', 'Dominican Republic'], PA: ['巴拿马', 'Panama'], CR: ['哥斯达黎加', 'Costa Rica'], GT: ['危地马拉', 'Guatemala'], HN: ['洪都拉斯', 'Honduras'],
  NI: ['尼加拉瓜', 'Nicaragua'], SV: ['萨尔瓦多', 'El Salvador'], VE: ['委内瑞拉', 'Venezuela'], EC: ['厄瓜多尔', 'Ecuador'], BO: ['玻利维亚', 'Bolivia'],
  PY: ['巴拉圭', 'Paraguay'], UY: ['乌拉圭', 'Uruguay'], PR: ['波多黎各', 'Puerto Rico'], TT: ['特立尼达和多巴哥', 'Trinidad and Tobago'],
  BS: ['巴哈马', 'Bahamas'], HT: ['海地', 'Haiti'], GY: ['圭亚那', 'Guyana'], SR: ['苏里南', 'Suriname'], BZ: ['伯利兹', 'Belize'],
};

// (countrycode|genre) → stations not yet drawn this session.
type Candidate = Pick<Station, 'id' | 'stream' | 'name' | 'country' | 'countryCode' | 'fallback' | 'favicon'> & {
  tagText: string;
  lat: unknown;
  lon: unknown;
};
const pools = new Map<string, Candidate[]>();
const AIM_CACHE_TTL_MS = 60_000;
const aimCountryCache = new Map<string, { at: number; rows: Candidate[] }>();

interface BrokenEntry {
  id: string;
  until: number;
}

const brokenCache = new WeakMap<object, BrokenEntry[]>();

async function readBrokenEntries(storage: Storage | undefined, now: number): Promise<BrokenEntry[]> {
  const fs = storage?.fs;
  if (!fs) return [];
  const cached = brokenCache.get(fs);
  if (cached) {
    const active = cached.filter((e) => e.until > now);
    if (active.length !== cached.length) brokenCache.set(fs, active);
    return active;
  }
  try {
    const raw: unknown = JSON.parse(decoder.decode(await fs.readFile(BROKEN)));
    if (!Array.isArray(raw)) {
      brokenCache.set(fs, []);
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
    brokenCache.set(fs, active);
    return active;
  } catch {
    brokenCache.set(fs, []);
    return [];
  }
}

async function writeBrokenEntries(storage: Storage | undefined, entries: BrokenEntry[]): Promise<void> {
  if (!storage?.fs) return;
  brokenCache.set(storage.fs, entries);
  await writeJson(storage, BROKEN, entries);
}

async function readBrokenIds(storage: Storage | undefined, now = Date.now()): Promise<Set<string>> {
  const entries = await readBrokenEntries(storage, now);
  return new Set(entries.map((e) => e.id));
}

export function clearAimCache() {
  aimCountryCache.clear();
}

function randomIndex(length: number): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] % length;
}

// Keep each response small enough for the native host. Only cache complete country lists.
async function countryStations(cc: string, excluded: Set<string>): Promise<Candidate[]> {
  const cached = aimCountryCache.get(cc);
  if (cached && Date.now() - cached.at < AIM_CACHE_TTL_MS) {
    const eligible = cached.rows.filter(s => !excluded.has(s.id));
    if (eligible.length) return eligible;
  }

  const stations = new Map<string, Candidate>();
  const pageSize = 250;
  for (let offset = 0; ; offset += pageSize) {
    const query = `countrycode=${encodeURIComponent(cc)}&hidebroken=true&is_https=true&order=name&limit=${pageSize}&offset=${offset}`;
    const page = await getRows(`/json/stations/search?${query}`, 20_000);
    for (const station of toCandidates(page)) {
      if (station.countryCode === cc) stations.set(station.id, station);
    }
    if (page.length < pageSize) break;
  }
  const rows = [...stations.values()];
  for (const [key, entry] of aimCountryCache) {
    if (Date.now() - entry.at >= AIM_CACHE_TTL_MS) aimCountryCache.delete(key);
  }
  aimCountryCache.set(cc, { at: Date.now(), rows });
  return rows.filter(s => !excluded.has(s.id));
}

function hostOf(url: string): string {
  const match = /^https?:\/\/([^/?#]+)/i.exec(url);
  return match ? match[1].replace(/^www\./i, '') : '';
}

function isSomaStation(name: string, ...addresses: string[]): boolean {
  if (/\bsoma[\s._-]*fm\b/i.test(name)) return true;
  return addresses.some(address => /(?:^|\.)somafm\.com\.?(:\d+)?$/i.test(hostOf(address.trim()).split('@').pop() ?? ''));
}

// Names arrive with padding, with the genre glued on (`0R - Piano Lounge || Jazz,Piano`),
// and sometimes empty — the index is crowd-sourced.
function cleanName(raw: string, fallback: string): string {
  let name = raw.trim();
  const bar = name.indexOf('||');
  if (bar > 0) name = name.slice(0, bar);
  name = name.replace(/\s+/g, ' ').trim();
  return name || fallback || 'Radio station';
}

// The index spells countries out ("The United Kingdom Of Great Britain And Northern Ireland");
// a row has one line for the place, so the common long ones get short names.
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

function shortCountry(country: string): string {
  return SHORT_COUNTRY[country] ?? country.replace(/^The\s+/i, '');
}

// A playlist document is not an audio stream: no <audio> outside Safari plays it.
const PLAYLIST = /\.(?:m3u8|m3u|pls)(?:[?#]|$)/i;

// When the index's preferred address fails, the plain `url` sometimes still works.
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

// Keep only the directory fields needed later. Format names, flags and tags on selection.
function toCandidates(rows: unknown[]): Candidate[] {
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
    seen.add(id);
    pool.push({
      id, stream, fallback, name: asString(row.name), favicon: asString(row.favicon),
      countryCode: asString(row.countrycode).trim().toUpperCase().slice(0, 2), country: asString(row.country),
      tagText: asString(row.tags), lat: row.geo_lat, lon: row.geo_long,
    });
  }
  return pool;
}

function selectedStation(candidate: Candidate, zh: boolean): Station {
  const { id, stream, countryCode, lat, lon } = candidate;
  const country = shortCountry(candidate.country);
  const tags = cleanTags(candidate.tagText.split(','));
  const validGeo = typeof lat === 'number' && Math.abs(lat) <= 90
    && typeof lon === 'number' && Math.abs(lon) <= 180;
  const countryEn = country || countryCode;
  const displayCountry = zh ? COUNTRY_NAMES[countryCode]?.[0] ?? country : countryEn;
  return {
    id, stream, countryEn, countryCode, tags,
    country: displayCountry, tagline: taglineOf(displayCountry, tags),
    name: cleanName(candidate.name, hostOf(stream)),
    fallback: fallbackFor(candidate.fallback, stream),
    favicon: /^https:\/\//i.test(candidate.favicon) ? candidate.favicon : '',
    flag: flagOf(countryCode),
    hasCoordinates: validGeo, lat: validGeo ? lat : 0, lon: validGeo ? lon : 0,
  };
}

async function readJson<T>(storage: Storage, path: string, keep: (value: unknown) => T | null, limit = Infinity): Promise<T[]> {
  try {
    const parsed: unknown = JSON.parse(decoder.decode(await storage.fs.readFile(path)));
    if (!Array.isArray(parsed)) return [];
    const out: T[] = [];
    for (const item of parsed) {
      const kept = keep(item);
      if (kept === null) continue;
      out.push(kept);
      if (out.length >= limit) break;
    }
    return out;
  } catch {
    // `ENOENT` the first time, `bake` while the view builds: both are "nothing kept yet".
    return [];
  }
}

function isStoredStation(value: unknown): value is Record<string, unknown> & Pick<Station, 'id' | 'name' | 'stream'> {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === 'string' && typeof row.name === 'string' && typeof row.stream === 'string'
    && !isSomaStation(row.name, row.stream, asString(row.fallback), asString(row.favicon));
}

// Old saves may predate a field; everything is repaired on read.
function repairStation(v: unknown, zh?: boolean): Station | null {
  if (!isStoredStation(v)) return null;
  const countryCode = asString(v.countryCode).trim().toUpperCase().slice(0, 2);
  const country = asString(v.country);
  const countryEn = asString(v.countryEn);
  const tags = Array.isArray(v.tags) ? cleanTags(v.tags) : [];
  const lat = asNumber(v.lat), lon = asNumber(v.lon);
  // Old records used (0, 0) for missing coordinates. New records carry an explicit flag.
  const recordedPosition = v.hasCoordinates ?? (lat !== 0 || lon !== 0);
  const hasCoordinates = recordedPosition === true && Number.isFinite(v.lat) && Number.isFinite(v.lon)
    && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  let displayCountry = country;
  if (zh === true) displayCountry = COUNTRY_NAMES[countryCode]?.[0] ?? country;
  if (zh === false) displayCountry = countryEn || COUNTRY_NAMES[countryCode]?.[1] || country;
  return {
    id: v.id, name: v.name, stream: v.stream, fallback: asString(v.fallback), favicon: asString(v.favicon),
    countryCode, countryEn, tags, country: displayCountry, tagline: taglineOf(displayCountry, tags),
    flag: flagOf(countryCode), hasCoordinates, lat, lon,
  };
}

// An iOS upgrade may encounter favorites from the unrestricted directory.
const IOS_STATIONS = [
  { id: 'ltbr-live', name: 'LTBR FM' },
  { id: 'ltbr-no-dj', name: 'LTBR FM · No DJ' },
];
const IOS_RADIO = 'https://radio.clothpath.com/ios-radio/';

function licensedStation(id: unknown, zh = false): Station | null {
  const feed = IOS_STATIONS.find(station => station.id === id);
  if (!feed) return null;
  const country = zh ? '英国' : 'United Kingdom';
  return {
    ...feed, country, countryEn: 'United Kingdom', countryCode: 'GB', flag: flagOf('GB'),
    stream: IOS_RADIO + feed.id, fallback: '', favicon: '', tags: ['London Tower Block Radio'],
    tagline: country + ' · London Tower Block Radio', hasCoordinates: true, lat: 51.51, lon: -0.13,
  };
}

async function ukAccess() {
  try {
    const response = await fetch(IOS_RADIO + 'availability', { exactTimeout: 3000 });
    if (!response.ok) return 'offline';
    const result = await response.json() as { allowed?: boolean };
    return result.allowed === true ? 'allowed' : 'territory';
  } catch {
    return 'offline';
  }
}

async function pickLicensed(rev: number, exclude: string[], zh: boolean, origin?: string) {
  if (origin !== undefined && origin !== 'GB') return [{ rev, station: null, note: 'no-listing' }];
  const access = await ukAccess();
  if (access !== 'allowed') return [{ rev, station: null, note: access }];
  const available = IOS_STATIONS.filter(station => !exclude.includes(station.id));
  const feed = available.length ? available[randomIndex(available.length)] : undefined;
  return [{ rev, station: licensedStation(feed?.id, zh), note: feed ? 'ok' : 'empty' }];
}

function readFavorites(storage: Storage, zh?: boolean, ios = false): Promise<Station[]> {
  return readJson<Station>(storage, ios ? 'app:/data/ios-favorites.json' : FAVORITES,
    (value) => ios ? licensedStation((value as Station | null)?.id, zh) : repairStation(value, zh));
}

type RecentEntry = { station: Station; at: number };

function readRecent(storage: Storage, zh?: boolean, limit?: number, ios = false): Promise<RecentEntry[]> {
  return readJson(storage, ios ? 'app:/data/ios-recent.json' : RECENT, (value) => {
    if (!value || typeof value !== 'object') return null;
    const row = value as Record<string, unknown>;
    // Before history had timestamps, its entries were plain stations.
    const station = ios ? licensedStation((row.station as Station | undefined)?.id, zh) : repairStation(row.station ?? row, zh);
    return station ? { station, at: row.station ? asNumber(row.at) : 0 } : null;
  }, limit);
}

async function writeJson(storage: Storage, path: string, value: unknown): Promise<void> {
  try {
    await storage.fs.atomicWriteFile(path, encoder.encode(JSON.stringify(value)));
  } catch (e) {
    if ((e as { code?: string }).code === 'bake') return;
    throw e;
  }
}

// The index counts a play per station per IP per day; it is the only feedback it asks for.
function reportClick(id: string): void {
  fetch(`${base}/json/url/${encodeURIComponent(id)}`, {
    headers: { 'user-agent': UA },
    exactTimeout: 5000,
  }).catch(() => undefined);
}

function taglineOf(country: string, tags: string[]): string {
  const genres = tags.slice(0, 2).join(' · ');
  return country && genres ? country + ' · ' + genres : country || genres;
}

function localDay(at: number, offsetMinutes: number): number | null {
  return at > 0 ? Math.floor((at + offsetMinutes * 60000) / 86400000) : null;
}

const sources: Sources = {
  listeningAccess: async ([revision]) => [{ revision, result: await ukAccess() }],
  // Widths come from the native text layout at the current system font size.
  // Skip a chip wider than the receiver without spending a row on it.
  fitTags: ([tags, widths, available]) => {
    const visible: string[] = [];
    let remaining = available;
    let row = 1;
    for (const [i, tag] of tags.entries()) {
      const width = widths[i];
      if (!(width > 0 && width <= available)) continue;
      if (width > remaining) {
        if (row === 2) continue;
        row = 2;
        remaining = available;
      }
      visible.push(tag);
      remaining -= width + 6;
    }
    return visible;
  },

  shuffleStation: async ([rev, regionKeys, genreKey, exclude, zh, ios], _store, storage) => {
    if (ios) return pickLicensed(rev, exclude, zh);
    const codes = regionKeys.flatMap((k) => REGIONS[k] ?? []);
    const excluded = new Set(exclude.filter(Boolean));
    for (const id of await readBrokenIds(storage)) excluded.add(id);
    const tag = GENRES.has(genreKey) ? genreKey : '';
    // At most four requests: two regional genre draws, one wide, then one relaxed.
    // Without a genre, there are only three regional draws. Each budget covers both servers.
    const budgets = [6000, 4000, 3000, 2000];
    let call = 0;
    const fetchRows = async (cc: string, searchTag: string): Promise<Candidate[]> => {
      let query = `hidebroken=true&is_https=true&order=random&limit=${cc ? 30 : 80}`;
      if (cc) query += `&countrycode=${encodeURIComponent(cc)}`;
      if (searchTag) query += `&tag=${encodeURIComponent(searchTag)}`;
      return toCandidates(await getRows(`/json/stations/search?${query}`, budgets[call++]));
    };
    // Up to three draws from a random country in the region (any country when
    // none), preferring stations not yet played this session.
    const drawFromRegion = async (searchTag: string, draws: number): Promise<Candidate | null> => {
      for (let attempt = 0; attempt < draws; attempt += 1) {
        const cc = codes.length ? codes[randomIndex(codes.length)] : '';
        const key = `${cc}|${searchTag}`;
        let pool = pools.get(key);
        const eligible = (station: Candidate) => !excluded.has(station.id);
        if (pool && excluded.size) pool = pool.filter(eligible);
        if (!pool?.length) {
          pools.delete(key);
          pool = (await fetchRows(cc, searchTag)).filter(eligible);
        }
        if (!pool.length) continue;
        const [pick] = pool.splice(randomIndex(pool.length), 1);
        pools.set(key, pool);
        return pick;
      }
      return null;
    };
    try {
      // Leave room for the wide search and the relaxed draw when a genre is set.
      let pick = await drawFromRegion(tag, tag ? 2 : 3);
      let note = 'ok';
      if (!pick && tag) {
        const region = new Set(codes);
        const wide = (await fetchRows('', tag)).filter(s =>
          !excluded.has(s.id) && (!region.size || region.has(s.countryCode)));
        if (wide.length) pick = wide[randomIndex(wide.length)];
        else {
          pick = await drawFromRegion('', 1);
          note = 'relaxed';
        }
      }
      if (pick) return [{ rev, station: selectedStation(pick, zh), note }];
      return [{ rev, station: null, note: 'empty' }];
    } catch {
      return [{ rev, station: null, note: 'offline' }];
    }
  },

  globeAimState: ([_tick, zh, mobile, release, reported]) => {
    let { lat, lon, moving } = getGlobeAim();
    if (mobile) {
      // Only the camera that painted this release can resolve its station.
      const point = readDialRelease(reported, release);
      if (!point) return { lat: 0, lon: 0, moving: true, cc: '', exact: false, label: '' };
      [lat, lon] = point;
      moving = false;
    }
    const hit = locateAt(lat, lon);
    const label = COUNTRY_NAMES[hit.cc]?.[zh ? 0 : 1] ?? countryLabel(hit.cc, zh);
    return { lat, lon, moving, cc: hit.cc, exact: hit.exact, label };
  },

  tuneAtLocation: async ([rev, lat, lon, origin, nearby, exclude, zh, ios], _store, storage) => {
    if (ios) return pickLicensed(rev, exclude, zh, origin);
    const excluded = await readBrokenIds(storage);
    for (const id of exclude) excluded.add(id);
    const countries = nearby ? nearestCountries(lat, lon, origin, 10) : [origin];
    try {
      for (const cc of countries) {
        const eligible = await countryStations(cc, excluded);
        if (eligible.length) {
          const station = selectedStation(eligible[randomIndex(eligible.length)], zh);
          return [{ rev, station, note: nearby ? 'nearby' : 'ok' }];
        }
      }
      return [{ rev, station: null, note: 'empty' }];
    } catch {
      return [{ rev, station: null, note: 'offline' }];
    }
  },

  // Use the same confirmed plays for the date groups, country counts and last station.
  footprint: async ([zh, offsetMinutes, ios], _store, storage) => {
    const counts = new Map<string, CountryCount>();
    let previousDay: number | null | undefined;
    const recent = (await readRecent(storage, zh, undefined, ios)).map(({ station, at }) => {
      const cc = station.countryCode || '??';
      const entry = counts.get(cc);
      if (entry) entry.count += 1;
      else counts.set(cc, { cc, country: station.country || cc, count: 1, flag: station.flag });
      const day = localDay(at, offsetMinutes);
      const startsDay = day !== previousDay;
      previousDay = day;
      return { station, at, startsDay };
    });
    const countries = [...counts.values()].sort((a, b) => b.count - a.count);
    return { countryCount: countries.length, stationCount: recent.length, countries, recent };
  },

  lastStation: async ([zh, ios], _store, storage) =>
    (await readRecent(storage, zh, 1, ios)).map(entry => entry.station),

  loadFavoriteIds: async ([ios], _store, storage) => ios ? (await readFavorites(storage, false, true)).map(s => s.id) :
    readJson(storage, FAVORITES, row => isStoredStation(row) ? row.id : null),

  loadFavorites: ([zh, ios], _store, storage) =>
    readFavorites(storage, zh, ios),

  setFavorite: async ([station, favorited, ios], _store, storage) => {
    if (ios && !licensedStation(station.id)) return { ok: false };
    const kept = await readFavorites(storage, undefined, ios);
    const existing = kept.findIndex((item) => item.id === station.id);
    if (favorited !== (existing >= 0)) {
      if (favorited) kept.unshift(station);
      else kept.splice(existing, 1);
      await writeJson(storage, ios ? 'app:/data/ios-favorites.json' : FAVORITES, kept);
    }
    return { ok: true };
  },

  pushRecent: async ([station, now, ios], _store, storage) => {
    if (ios && !licensedStation(station.id)) return { ok: false };
    const entries = await readRecent(storage, undefined, undefined, ios);
    const next = [{ station, at: now }, ...entries.filter((e) => e.station.id !== station.id)].slice(0, RECENT_LIMIT);
    await writeJson(storage, ios ? 'app:/data/ios-recent.json' : RECENT, next);
    // Exonerate a station from the local broken cache once playback succeeds.
    const broken = await readBrokenEntries(storage, now > 0 ? now : Date.now());
    if (broken.some((b) => b.id === station.id)) {
      await writeBrokenEntries(storage, broken.filter((b) => b.id !== station.id));
    }
    if (!ios) reportClick(station.id);
    return { ok: true };
  },

  markBroken: async ([id, code, now], _store, storage) => {
    if (!id || code === 'not-allowed') return { ok: true };
    const ts = now > 0 ? now : Date.now();
    const ttl = code === 'decode' || code === 'src-not-supported' ? BROKEN_HARD_TTL_MS : BROKEN_SOFT_TTL_MS;
    const existing = await readBrokenEntries(storage, ts);
    const next = [{ id, until: ts + ttl }, ...existing.filter((e) => e.id !== id)].slice(0, BROKEN_LIMIT);
    await writeBrokenEntries(storage, next);
    return { ok: true };
  },

  loadPrefs: async (_args, _store, storage) => {
    try {
      const raw: unknown = JSON.parse(decoder.decode(await storage.fs.readFile(PREFS)));
      if (!raw || typeof raw !== 'object') return { regions: [], genre: '', tuningStatic: true, globeTheme: 'jewel' };
      const p = raw as Record<string, unknown>;
      const theme = asString(p.globeTheme);
      return {
        regions: Array.isArray(p.regions) ? p.regions.filter((r) => typeof r === 'string') : [],
        genre: asString(p.genre),
        tuningStatic: typeof p.tuningStatic === 'boolean' ? p.tuningStatic : true,
        globeTheme: theme === 'soyuz' || theme === 'field' || theme === 'pure' || theme === 'matrix' ? theme : 'jewel',
      };
    } catch {
      return { regions: [], genre: '', tuningStatic: true, globeTheme: 'jewel' };
    }
  },

  savePrefs: async ([regions, genre, tuningStatic, globeTheme], _store, storage) => {
    await writeJson(storage, PREFS, { regions, genre, tuningStatic, globeTheme });
    return { ok: true };
  },
};

export const answer: Answer = (source, args, store, storage, native) =>
  sources[source](args, store, storage, native);

function readDialRelease(message: string, release: string): [number, number] | undefined {
  if (!release || !message.startsWith('[')) return undefined;
  try {
    const [ticket, lat, lon] = JSON.parse(message);
    if (ticket === release && Number.isFinite(lat) && Math.abs(lat) <= 90 &&
        Number.isFinite(lon) && Math.abs(lon) <= 180) return [lat, lon];
  } catch { /* Ignore malformed frame messages. */ }
}

export const surfaces = { shuffleGlobe: 16 };
export const draw: Draw = (_surface, args, ctx, frame) => drawShuffleGlobe(args, ctx, frame);
