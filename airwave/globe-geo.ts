import atlas from './assets/country-atlas.json';
import locations from './assets/globe-locations.json';

const rad = Math.PI / 180;
const countryShapes = atlas.countries as Record<string, { fill: number[][]; outline: number[] }>;
const capitals = locations.capitals as Record<string, readonly number[]>;
const views = locations.views as Record<string, readonly number[]>;

interface RingBox {
  ring: number[];
  minLon: number;
  maxLon: number;
  minLat: number;
  maxLat: number;
}

interface CountryAnchor {
  cc: string;
  lat: number;
  lon: number;
  x: number;
  y: number;
  z: number;
}

let boxesByCountry: { cc: string; rings: RingBox[] }[] | undefined;
let anchors: CountryAnchor[] | undefined;
const displayNames: { zh?: Intl.DisplayNames; en?: Intl.DisplayNames } = {};
const labelCache = new Map<string, string>();
let lastQuickKey = '';
let lastQuickHit: { cc: string; exact: boolean } = { cc: 'US', exact: false };

function toUnit(lat: number, lon: number): [number, number, number] {
  const c = Math.cos(lat * rad);
  return [c * Math.cos(lon * rad), c * Math.sin(lon * rad), Math.sin(lat * rad)];
}

function getBoxes() {
  if (boxesByCountry) return boxesByCountry;
  const list: { cc: string; rings: RingBox[] }[] = [];
  for (const [cc, shape] of Object.entries(countryShapes)) {
    if (cc === 'AQ' || !shape.fill?.length) continue;
    const rings: RingBox[] = [];
    for (const ring of shape.fill) {
      if (ring.length < 6) continue;
      let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
      for (let i = 0; i < ring.length; i += 2) {
        const x = ring[i], y = ring[i + 1];
        if (x < minLon) minLon = x;
        if (x > maxLon) maxLon = x;
        if (y < minLat) minLat = y;
        if (y > maxLat) maxLat = y;
      }
      rings.push({ ring, minLon, maxLon, minLat, maxLat });
    }
    if (rings.length) list.push({ cc, rings });
  }
  boxesByCountry = list;
  return list;
}

function getAnchors() {
  if (anchors) return anchors;
  const seen = new Set<string>();
  const list: CountryAnchor[] = [];
  for (const table of [capitals, views]) {
    for (const [cc, coords] of Object.entries(table)) {
      if (cc === 'AQ' || seen.has(cc) || !coords || coords.length < 2) continue;
      seen.add(cc);
      const [lat, lon] = coords;
      const [x, y, z] = toUnit(lat, lon);
      list.push({ cc, lat, lon, x, y, z });
    }
  }
  anchors = list;
  return list;
}

/** Pre-warm geometry boxes, anchors, and locale formatter at mount so the first drag never stalls. */
export function warmGeo(zh: boolean) {
  getBoxes();
  getAnchors();
  countryLabel('US', zh);
}

function pointInRing(lon100: number, lat100: number, ring: number[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const xi = ring[i], yi = ring[i + 1];
    const xj = ring[j], yj = ring[j + 1];
    if ((yi > lat100) !== (yj > lat100)) {
      const intersectX = ((xj - xi) * (lat100 - yi)) / (yj - yi) + xi;
      if (lon100 < intersectX) inside = !inside;
    }
  }
  return inside;
}

export function flagEmoji(cc: string): string {
  return /^[A-Z]{2}$/.test(cc)
    ? String.fromCodePoint(...[...cc].map(c => 0x1F1A5 + c.charCodeAt(0)))
    : '📻';
}

export function countryLabel(cc: string, zh: boolean): string {
  if (!/^[A-Z]{2}$/.test(cc)) return cc;
  const cacheKey = `${zh ? 'z' : 'e'}:${cc}`;
  const cached = labelCache.get(cacheKey);
  if (cached !== undefined) return cached;
  let result = cc;
  try {
    const key = zh ? 'zh' : 'en';
    const formatter = displayNames[key] ??= new Intl.DisplayNames([zh ? 'zh-Hans' : 'en'], { type: 'region' });
    result = formatter.of(cc) || cc;
  } catch {
    result = cc;
  }
  labelCache.set(cacheKey, result);
  return result;
}

export function sphericalCos(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const [x1, y1, z1] = toUnit(lat1, lon1);
  const [x2, y2, z2] = toUnit(lat2, lon2);
  return x1 * x2 + y1 * y2 + z1 * z2;
}

export function nearestCountries(lat: number, lon: number, exclude?: string, limit = 5): string[] {
  const [px, py, pz] = toUnit(lat, lon);
  return getAnchors()
    .filter(a => a.cc !== exclude)
    .map(a => ({ cc: a.cc, dot: px * a.x + py * a.y + pz * a.z }))
    .sort((a, b) => b.dot - a.dot)
    .slice(0, limit)
    .map(a => a.cc);
}

/** Zero-allocation fast lookup for 60-120fps reticle rendering during globe drag. */
export function locateQuick(lat: number, lon: number): { cc: string; exact: boolean } {
  const qLat = Math.round(lat * 4);
  const qLon = Math.round((((lon + 180) % 360 + 360) % 360 - 180) * 4);
  const key = `${qLat},${qLon}`;
  if (key === lastQuickKey) return lastQuickHit;
  lastQuickKey = key;

  const lon100 = Math.round(qLon * 25);
  const lat100 = Math.round(Math.max(-90, Math.min(90, qLat * 0.25)) * 100);
  for (const { cc, rings } of getBoxes()) {
    for (const box of rings) {
      if (lon100 < box.minLon || lon100 > box.maxLon || lat100 < box.minLat || lat100 > box.maxLat) continue;
      if (pointInRing(lon100, lat100, box.ring)) {
        lastQuickHit = { cc, exact: true };
        return lastQuickHit;
      }
    }
  }
  const [px, py, pz] = toUnit(lat, lon);
  let bestCc = 'US';
  let bestDot = -2;
  for (const a of getAnchors()) {
    const dot = px * a.x + py * a.y + pz * a.z;
    if (dot > bestDot) { bestDot = dot; bestCc = a.cc; }
  }
  lastQuickHit = { cc: bestCc, exact: false };
  return lastQuickHit;
}

export interface GeoHit {
  cc: string;
  exact: boolean;
  fallbacks: string[];
}

export function locateAt(lat: number, lon: number): GeoHit {
  const quick = locateQuick(lat, lon);
  if (quick.exact) {
    return { cc: quick.cc, exact: true, fallbacks: nearestCountries(lat, lon, quick.cc, 10) };
  }
  const nearby = nearestCountries(lat, lon, undefined, 10);
  return { cc: nearby[0] || 'US', exact: false, fallbacks: nearby.slice(1) };
}
