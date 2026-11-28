// 漫游电台 Roam Radio — the data module. `app.contract` is the view.
//
// radio-browser is an open, non-commercial index of ~52k stations: no key, no account,
// CORS open. Its house rules ask for an identifiable User-Agent and one `/json/url/{uuid}`
// per play (which we send from `pushRecent`), and that clients never hard-code one server.
import { drawShuffleGlobe } from './shuffle-globe';
import { drawTunerNeedle } from './tuner-needle';
import type { Answer, Draw, Sources } from './app.contract.d.ts';

const PRIMARY = 'https://de1.api.radio-browser.info';
const ALIAS = 'https://all.api.radio-browser.info';
const FAVORITES = 'app:/data/favorites.json';
const RECENT = 'app:/data/recent.json';
const RECENT_LIMIT = 80;
const PREFS = 'app:/data/prefs.json';
const UA = 'RoamRadio/0.2 (Exact; radio-browser client)';

export const grants = [
  `net.fetch ${PRIMARY}`,
  `net.fetch ${ALIAS}`,
  'fs.read app:/data',
  'fs.write app:/data',
].join('\n');

type Station = {
  id: string;
  name: string;
  tagline: string;
  stream: string;
  /** The plain `url` from the index: tried once if `stream` fails. */
  fallback: string;
  favicon: string;
  country: string;
  /** English display name kept raw so reads can localize per locale. */
  countryEn: string;
  countryCode: string;
  tags: string[];
  flag: string;
  dialPosition: number;
  hasCoordinates: boolean;
  lat: number;
  lon: number;
};

/** The country's flag emoji from its ISO code, for the favorites tile. */
function flagOf(cc: string): string {
  return /^[A-Z]{2}$/.test(cc)
    ? String.fromCodePoint(0x1f1e6 + cc.charCodeAt(0) - 65, 0x1f1e6 + cc.charCodeAt(1) - 65)
    : '\u{1F310}';
}

/** A repeatable position for the decorative needle. */
function dialPositionOf(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 0xffffffff;
}

type Storage = {
  fs: {
    readFile(path: string): Promise<ArrayBuffer>;
    atomicWriteFile(path: string, bytes: Uint8Array): Promise<void>;
    mkdir(path: string): Promise<void>;
  };
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// Only HTTPS streams: iOS/macOS are not asked to relax App Transport Security
// (`appTransportSecurity`), and a page served over HTTPS cannot load an HTTP
// stream anyway. That is roughly two thirds of the index.

function qs(params: Record<string, string | number>): string {
  return Object.keys(params)
    .map((key) => `${key}=${encodeURIComponent(String(params[key]))}`)
    .join('&');
}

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
// The filter sheet names regions (multi-select) and one genre; the picker, like
// the prototype, jumps to a random country inside the choice and draws from a
// cached pool so repeated taps stay fast and rarely repeat.

const REGIONS: Record<string, string[]> = {
  asia: ['CN', 'JP', 'KR', 'IN', 'ID', 'TH', 'VN', 'PH', 'MY', 'SG', 'TW', 'HK', 'TR', 'IR'],
  europe: ['GB', 'FR', 'DE', 'IT', 'ES', 'PT', 'NL', 'SE', 'NO', 'FI', 'PL', 'GR', 'IE', 'CZ', 'UA', 'AT', 'IS'],
  africa: ['NG', 'KE', 'ZA', 'EG', 'MA', 'GH', 'SN', 'ET', 'TZ', 'UG'],
  americas: ['US', 'CA', 'MX', 'BR', 'AR', 'CO', 'CL', 'PE', 'CU', 'JM'],
  oceania: ['AU', 'NZ', 'FJ', 'PG'],
};

const GENRE_TAG: Record<string, string> = {
  pop: 'pop',
  jazz: 'jazz',
  classical: 'classical',
  rock: 'rock',
  electronic: 'electronic',
  news: 'news',
  folk: 'folk',
};

const CC_ZH: Record<string, string> = {
  CN: '中国', JP: '日本', KR: '韩国', IN: '印度', ID: '印度尼西亚', TH: '泰国', VN: '越南',
  PH: '菲律宾', MY: '马来西亚', SG: '新加坡', TW: '中国台湾', HK: '中国香港', TR: '土耳其', IR: '伊朗',
  GB: '英国', FR: '法国', DE: '德国', IT: '意大利', ES: '西班牙', PT: '葡萄牙', NL: '荷兰',
  SE: '瑞典', NO: '挪威', FI: '芬兰', PL: '波兰', GR: '希腊', IE: '爱尔兰', CZ: '捷克',
  UA: '乌克兰', AT: '奥地利', IS: '冰岛', CH: '瑞士', BE: '比利时', DK: '丹麦', RU: '俄罗斯',
  HU: '匈牙利', RO: '罗马尼亚', RS: '塞尔维亚', HR: '克罗地亚', NG: '尼日利亚', KE: '肯尼亚',
  ZA: '南非', EG: '埃及', MA: '摩洛哥', GH: '加纳', SN: '塞内加尔', ET: '埃塞俄比亚',
  TZ: '坦桑尼亚', UG: '乌干达', US: '美国', CA: '加拿大', MX: '墨西哥', BR: '巴西',
  AR: '阿根廷', CO: '哥伦比亚', CL: '智利', PE: '秘鲁', CU: '古巴', JM: '牙买加',
  AU: '澳大利亚', NZ: '新西兰', FJ: '斐济', PG: '巴布亚新几内亚',
  DZ: '阿尔及利亚', TN: '突尼斯', LY: '利比亚', CM: '喀麦隆', CI: '科特迪瓦',
  ZW: '津巴布韦', ZM: '赞比亚', MZ: '莫桑比克', RW: '卢旺达', BW: '博茨瓦纳',
  NA: '纳米比亚', MU: '毛里求斯', BF: '布基纳法索', ML: '马里', NE: '尼日尔',
  TD: '乍得', MG: '马达加斯加', SK: '斯洛伐克', SI: '斯洛文尼亚',
  BG: '保加利亚', LT: '立陶宛', LV: '拉脱维亚', EE: '爱沙尼亚', BY: '白俄罗斯',
  CY: '塞浦路斯', LU: '卢森堡', MT: '马耳他', MD: '摩尔多瓦', AL: '阿尔巴尼亚',
  BA: '波黑', MK: '北马其顿', ME: '黑山', GE: '格鲁吉亚', AM: '亚美尼亚',
  AZ: '阿塞拜疆', KZ: '哈萨克斯坦', SA: '沙特阿拉伯', AE: '阿联酋', IL: '以色列',
  JO: '约旦', LB: '黎巴嫩', IQ: '伊拉克', PK: '巴基斯坦', BD: '孟加拉国',
  LK: '斯里兰卡', NP: '尼泊尔', KH: '柬埔寨', LA: '老挝', MN: '蒙古',
  DO: '多米尼加', PA: '巴拿马', CR: '哥斯达黎加', GT: '危地马拉', HN: '洪都拉斯',
  NI: '尼加拉瓜', SV: '萨尔瓦多', VE: '委内瑞拉', EC: '厄瓜多尔', BO: '玻利维亚',
  PY: '巴拉圭', UY: '乌拉圭', PR: '波多黎各', TT: '特立尼达和多巴哥',
  BS: '巴哈马', HT: '海地', GY: '圭亚那', SR: '苏里南', BZ: '伯利兹',
};

const CC_EN: Record<string, string> = {
  CN: 'China', JP: 'Japan', KR: 'South Korea', IN: 'India', ID: 'Indonesia', TH: 'Thailand', VN: 'Vietnam',
  PH: 'Philippines', MY: 'Malaysia', SG: 'Singapore', TW: 'Taiwan', HK: 'Hong Kong', TR: 'Türkiye', IR: 'Iran',
  GB: 'United Kingdom', FR: 'France', DE: 'Germany', IT: 'Italy', ES: 'Spain', PT: 'Portugal', NL: 'Netherlands',
  SE: 'Sweden', NO: 'Norway', FI: 'Finland', PL: 'Poland', GR: 'Greece', IE: 'Ireland', CZ: 'Czechia',
  UA: 'Ukraine', AT: 'Austria', IS: 'Iceland', CH: 'Switzerland', BE: 'Belgium', DK: 'Denmark', RU: 'Russia',
  HU: 'Hungary', RO: 'Romania', RS: 'Serbia', HR: 'Croatia', NG: 'Nigeria', KE: 'Kenya',
  ZA: 'South Africa', EG: 'Egypt', MA: 'Morocco', GH: 'Ghana', SN: 'Senegal', ET: 'Ethiopia',
  TZ: 'Tanzania', UG: 'Uganda', US: 'United States', CA: 'Canada', MX: 'Mexico', BR: 'Brazil',
  AR: 'Argentina', CO: 'Colombia', CL: 'Chile', PE: 'Peru', CU: 'Cuba', JM: 'Jamaica',
  AU: 'Australia', NZ: 'New Zealand', FJ: 'Fiji', PG: 'Papua New Guinea',
  DZ: 'Algeria', TN: 'Tunisia', LY: 'Libya', CM: 'Cameroon', CI: "Côte d'Ivoire",
  ZW: 'Zimbabwe', ZM: 'Zambia', MZ: 'Mozambique', RW: 'Rwanda', BW: 'Botswana',
  NA: 'Namibia', MU: 'Mauritius', BF: 'Burkina Faso', ML: 'Mali', NE: 'Niger',
  TD: 'Chad', MG: 'Madagascar', SK: 'Slovakia', SI: 'Slovenia',
  BG: 'Bulgaria', LT: 'Lithuania', LV: 'Latvia', EE: 'Estonia', BY: 'Belarus',
  CY: 'Cyprus', LU: 'Luxembourg', MT: 'Malta', MD: 'Moldova', AL: 'Albania',
  BA: 'Bosnia and Herzegovina', MK: 'North Macedonia', ME: 'Montenegro', GE: 'Georgia', AM: 'Armenia',
  AZ: 'Azerbaijan', KZ: 'Kazakhstan', SA: 'Saudi Arabia', AE: 'United Arab Emirates', IL: 'Israel',
  JO: 'Jordan', LB: 'Lebanon', IQ: 'Iraq', PK: 'Pakistan', BD: 'Bangladesh',
  LK: 'Sri Lanka', NP: 'Nepal', KH: 'Cambodia', LA: 'Laos', MN: 'Mongolia',
  DO: 'Dominican Republic', PA: 'Panama', CR: 'Costa Rica', GT: 'Guatemala', HN: 'Honduras',
  NI: 'Nicaragua', SV: 'El Salvador', VE: 'Venezuela', EC: 'Ecuador', BO: 'Bolivia',
  PY: 'Paraguay', UY: 'Uruguay', PR: 'Puerto Rico', TT: 'Trinidad and Tobago',
  BS: 'Bahamas', HT: 'Haiti', GY: 'Guyana', SR: 'Suriname', BZ: 'Belize',
};

// (countrycode|genre) → stations not yet drawn this session.
type Candidate = Pick<Station, 'id' | 'stream' | 'name' | 'country' | 'countryCode' | 'fallback' | 'favicon'> & {
  tagText: string;
  lat: unknown;
  lon: unknown;
};
const pools = new Map<string, Candidate[]>();

function randomIndex(length: number): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] % length;
}

function hostOf(url: string): string {
  const match = /^https?:\/\/([^/?#]+)/i.exec(url);
  return match ? match[1].replace(/^www\./i, '') : '';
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
  'The Netherlands': 'Netherlands',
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
  'Türkiye': 'Türkiye',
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
  const displayCountry = zh ? CC_ZH[countryCode] ?? country : countryEn;
  return {
    id, stream, countryEn, countryCode, tags,
    country: displayCountry, tagline: taglineOf(displayCountry, tags),
    name: cleanName(candidate.name, hostOf(stream)),
    fallback: fallbackFor(candidate.fallback, stream),
    favicon: /^https:\/\//i.test(candidate.favicon) ? candidate.favicon : '',
    flag: flagOf(countryCode), dialPosition: dialPositionOf(id),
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
  return typeof row.id === 'string' && typeof row.name === 'string' && typeof row.stream === 'string';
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
  if (zh === true) displayCountry = CC_ZH[countryCode] ?? country;
  if (zh === false) displayCountry = countryEn || CC_EN[countryCode] || country;
  return {
    id: v.id, name: v.name, stream: v.stream, fallback: asString(v.fallback), favicon: asString(v.favicon),
    countryCode, countryEn, tags, country: displayCountry, tagline: taglineOf(displayCountry, tags),
    flag: flagOf(countryCode), dialPosition: dialPositionOf(v.id), hasCoordinates, lat, lon,
  };
}

function readFavorites(storage: Storage, zh?: boolean): Promise<Station[]> {
  return readJson(storage, FAVORITES, (value) => repairStation(value, zh));
}

type RecentEntry = { station: Station; at: number };

function readRecent(storage: Storage, zh?: boolean, limit?: number): Promise<RecentEntry[]> {
  return readJson(storage, RECENT, (value) => {
    if (!value || typeof value !== 'object') return null;
    const row = value as Record<string, unknown>;
    // Before history had timestamps, its entries were plain stations.
    const station = repairStation(row.station ?? row, zh);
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
  // Widths come from the native text layout at the current system font size.
  // Skip a chip wider than the receiver without spending a row on it.
  fitTags: ([tags, widths, available]: [string[], number[], number]) => {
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

  shuffleStation: async ([rev, regionKeys, genreKey, exclude, zh]: [
    number,
    string[],
    string,
    string[],
    boolean,
  ]): Promise<{ rev: number; station: Station | null; note: string }[]> => {
    const codes = regionKeys.flatMap((k) => REGIONS[k] ?? []);
    const excluded = new Set(exclude);
    const tag = GENRE_TAG[genreKey] ?? '';
    // Cap directory wait time at roughly 15s, split across both servers.
    const TIMEOUTS = [6000, 4000, 3000, 2000];
    let call = 0;
    const canFetch = () => call < TIMEOUTS.length;
    const fetchRows = async (cc: string, withTag: boolean): Promise<Candidate[]> => {
      const t = TIMEOUTS[Math.min(call, TIMEOUTS.length - 1)];
      call += 1;
      const filters: Record<string, string | number> = {
        hidebroken: 'true',
        is_https: 'true',
        order: 'random',
        limit: cc ? 30 : 80,
      };
      if (cc) filters.countrycode = cc;
      if (tag && withTag) filters.tag = tag;
      return toCandidates(await getRows(`/json/stations/search?${qs(filters)}`, t));
    };
    // Up to three draws from a random country in the region (any country when
    // none), preferring stations not yet played this session.
    const drawFromRegion = async (withTag: boolean, draws: number): Promise<Candidate | null> => {
      for (let attempt = 0; attempt < draws; attempt += 1) {
        const cc = codes.length ? codes[randomIndex(codes.length)] : '';
        const key = `${cc}|${withTag ? tag : ''}`;
        let pool = pools.get(key);
        const eligible = (station: Candidate) => !excluded.has(station.id);
        if (pool && excluded.size) pool = pool.filter(eligible);
        if (!pool?.length) {
          pools.delete(key);
          if (!canFetch()) return null;
          pool = (await fetchRows(cc, withTag)).filter(eligible);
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
      const pick = await drawFromRegion(true, tag ? 2 : 3);
      if (pick) return [{ rev, station: selectedStation(pick, zh), note: 'ok' }];
      if (tag && canFetch()) {
        // The chosen countries came up empty for the genre (common for sparse
        // region+genre pairs): one genre-wide sweep, clipped to the region.
        const codeSet = new Set(codes);
        const wide = (await fetchRows('', true)).filter((s) => {
          if (excluded.has(s.id)) return false;
          return codes.length === 0 || codeSet.has(s.countryCode);
        });
        const widePick = wide.length ? wide[randomIndex(wide.length)] : null;
        if (widePick) return [{ rev, station: selectedStation(widePick, zh), note: 'ok' }];
      }
      if (tag) {
        // Genre was the blocker: play the region without it, and say so.
        const loose = await drawFromRegion(false, 1);
        if (loose) return [{ rev, station: selectedStation(loose, zh), note: 'relaxed' }];
      }
      return [{ rev, station: null, note: 'empty' }];
    } catch {
      return [{ rev, station: null, note: 'offline' }];
    }
  },

  // Use the same confirmed plays for the date groups, country counts and last station.
  footprint: async ([zh, offsetMinutes]: [boolean, number], _store: unknown, storage: Storage): Promise<{
    countryCount: number;
    stationCount: number;
    countries: { cc: string; country: string; count: number; flag: string }[];
    recent: { station: Station; at: number; startsDay: boolean }[];
  }> => {
    const counts = new Map<string, { cc: string; country: string; count: number; flag: string }>();
    let previousDay: number | null | undefined;
    const recent = (await readRecent(storage, zh)).map(({ station, at }) => {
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
    return {
      countryCount: countries.length,
      stationCount: recent.length,
      countries,
      recent,
    };
  },

  lastStation: async ([zh]: [boolean], _store: unknown, storage: Storage): Promise<Station[]> =>
    (await readRecent(storage, zh, 1)).map(entry => entry.station),

  loadFavoriteIds: (_args: [], _store: unknown, storage: Storage): Promise<string[]> =>
    readJson(storage, FAVORITES, row => isStoredStation(row) ? row.id : null),

  loadFavorites: async ([zh]: [boolean], _store: unknown, storage: Storage): Promise<Station[]> =>
    readFavorites(storage, zh),

  setFavorite: async (
    [station, favorited, position]: [Station, boolean, number],
    _store: unknown,
    storage: Storage,
  ): Promise<{ ok: boolean; favorited: boolean }> => {
    const kept = await readFavorites(storage);
    const existing = kept.findIndex((item) => item.id === station.id);
    if (favorited && existing < 0) {
      kept.splice(Math.max(0, position), 0, station);
      await writeJson(storage, FAVORITES, kept);
    } else if (!favorited && existing >= 0) {
      kept.splice(existing, 1);
      await writeJson(storage, FAVORITES, kept);
    }
    return { ok: true, favorited };
  },

  pushRecent: async (
    [station, now]: [Station, number],
    _store: unknown,
    storage: Storage,
  ): Promise<{ ok: boolean; favorited: boolean }> => {
    const entries = await readRecent(storage);
    const next = [{ station, at: now }, ...entries.filter((e) => e.station.id !== station.id)].slice(0, RECENT_LIMIT);
    await writeJson(storage, RECENT, next);
    reportClick(station.id);
    return { ok: true, favorited: false };
  },

  loadPrefs: async (_args: [], _store: unknown, storage: Storage): Promise<{
    regions: string[];
    genre: string;
  }> => {
    try {
      const raw: unknown = JSON.parse(decoder.decode(await storage.fs.readFile(PREFS)));
      if (!raw || typeof raw !== 'object') return { regions: [], genre: '' };
      const p = raw as Record<string, unknown>;
      return {
        regions: Array.isArray(p.regions) ? p.regions.filter((r) => typeof r === 'string') : [],
        genre: asString(p.genre),
      };
    } catch {
      return { regions: [], genre: '' };
    }
  },

  savePrefs: async (
    [regions, genre]: [string[], string],
    _store: unknown,
    storage: Storage,
  ): Promise<{ ok: boolean; favorited: boolean }> => {
    await writeJson(storage, PREFS, { regions, genre });
    return { ok: true, favorited: false };
  },
};

export const answer: Answer = (source, args, store, storage, native) =>
  sources[source](args, store, storage, native);

export const surfaces = { shuffleGlobe: 11, tunerNeedle: 4 };
export const draw: Draw = (surface, args, ctx, frame) =>
  surface === 'tunerNeedle' ? drawTunerNeedle(args, ctx, frame) : drawShuffleGlobe(args, ctx, frame);
