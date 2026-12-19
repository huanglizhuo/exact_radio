import { beforeEach, expect, test } from 'bun:test';
import {
  clearCaches,
  isSomaStation,
  lastStation,
  loadFavorites,
  loadFootprint,
  loadPrefs,
  markBroken,
  pushRecent,
  readBrokenIds,
  savePrefs,
  setFavorite,
  shuffleStation,
  toCandidates,
  tuneAtLocation,
  type KVStore,
} from '../src/radio';
import type { Station } from '../src/types';

function memoryStore(initial: Record<string, string> = {}): KVStore {
  const data = new Map(Object.entries(initial));
  return {
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => {
      data.set(k, v);
    },
  };
}

beforeEach(() => {
  clearCaches();
});

test('toCandidates keeps only valid HTTPS non-HLS non-playlist non-SomaFM stations', () => {
  const rows = [
    { stationuuid: 'ok', url: 'https://radio.example/stream', hls: 0, name: 'Jazz FM' },
    { stationuuid: 'http-only', url: 'http://radio.example/stream', hls: 0, name: 'HTTP FM' },
    { stationuuid: 'hls', url: 'https://radio.example/stream', hls: 1, name: 'HLS FM' },
    { stationuuid: 'm3u', url: 'https://radio.example/list.m3u8', hls: 0, name: 'Playlist' },
    { stationuuid: 'soma-name', url: 'https://ice.example/groove', hls: 0, name: 'SomaFM Groove Salad' },
    { stationuuid: 'soma-host', url: 'https://ice1.somafm.com/dronezone', hls: 0, name: 'Drone Zone' },
    { stationuuid: 'ok', url: 'https://radio.example/dup', hls: 0, name: 'Duplicate' },
  ];
  expect(toCandidates(rows).map((c) => c.id)).toEqual(['ok']);
  expect(isSomaStation('Normal Radio', 'https://ice1.somafm.com/a')).toBe(true);
  expect(isSomaStation('Normal Radio', 'https://radio.example/a')).toBe(false);
});

test('shuffle refills a cached pool whose remaining stations are all excluded', async () => {
  const originalFetch = globalThis.fetch;
  let searches = 0;
  globalThis.fetch = (async () => {
    const ids = ++searches === 1 ? ['first', 'second'] : ['first', 'third'];
    return Response.json(
      ids.map((id) => ({ stationuuid: id, url: `https://radio.example/${id}`, hls: 0, countrycode: 'JP', country: 'Japan' })),
    );
  }) as unknown as typeof fetch;
  const store = memoryStore();
  try {
    const first = await shuffleStation(1, [], 'jazz', [], true, store);
    expect(['first', 'second']).toContain(first.station?.id ?? '');
    const second = await shuffleStation(2, [], 'jazz', ['first', 'second'], true, store);
    expect(second.station?.id).toBe('third');
    expect(searches).toBe(2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('shuffle fails over from primary host to alias host', async () => {
  const originalFetch = globalThis.fetch;
  const hosts: string[] = [];
  globalThis.fetch = (async (url: string | URL) => {
    const u = String(url);
    hosts.push(new URL(u).hostname);
    if (hosts.length === 1) return new Response('down', { status: 503 });
    return Response.json([
      { stationuuid: 'alt', url: 'https://radio.example/alt', hls: 0, countrycode: 'GB', country: 'United Kingdom' },
    ]);
  }) as unknown as typeof fetch;
  const store = memoryStore();
  try {
    const pick = await shuffleStation(1, [], 'all', [], false, store);
    expect(pick.station?.id).toBe('alt');
    expect(pick.station?.country).toBe('UK');
    expect(hosts).toEqual(['de1.api.radio-browser.info', 'all.api.radio-browser.info']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('broken TTL cache respects hard (7d), soft (24h), and clears on pushRecent', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response('ok')) as unknown as typeof fetch;
  const store = memoryStore();
  const baseTime = 1_700_000_000_000;
  try {
    await markBroken('soft', 'network', baseTime, store);
    await markBroken('hard', 'decode', baseTime, store);
    await markBroken('blocked', 'not-allowed', baseTime, store);

    expect([...(await readBrokenIds(store, baseTime + 1000))].sort()).toEqual(['hard', 'soft']);
    expect([...(await readBrokenIds(store, baseTime + 25 * 60 * 60 * 1000))]).toEqual(['hard']);
    expect([...(await readBrokenIds(store, baseTime + 8 * 24 * 60 * 60 * 1000))]).toEqual([]);

    const station: Station = {
      id: 'hard',
      name: 'Recovered',
      tagline: 'Japan',
      stream: 'https://radio.example/hard',
      fallback: '',
      favicon: '',
      country: '日本',
      countryEn: 'Japan',
      countryCode: 'JP',
      flag: '🇯🇵',
      tags: [],
      hasCoordinates: false,
      lat: 0,
      lon: 0,
    };
    await markBroken('hard', 'decode', baseTime, store);
    await pushRecent(station, baseTime + 2000, store);
    expect((await readBrokenIds(store, baseTime + 3000)).has('hard')).toBe(false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('history reads legacy and snapshot formats, preserves date groups and locales', async () => {
  const legacy = {
    id: 'old',
    name: 'Community Radio',
    stream: 'https://radio.example/old',
    countryCode: 'JP',
    country: '日本',
    tags: [' jazz ', 'jazz'],
    lat: 0,
    lon: 0,
  };
  const exactPosition = { ...legacy, id: 'zero', hasCoordinates: true };
  const rows = [
    { station: exactPosition, at: 86400001 },
    { station: { ...legacy, id: 'later' }, at: 86400000 },
    null,
    legacy,
  ];
  const store = memoryStore({ 'roam-radio:recent': JSON.stringify(rows) });

  for (const [zh, name] of [
    [false, 'Japan'],
    [true, '日本'],
  ] as const) {
    const fp = await loadFootprint(zh, 480, '', store);
    expect(fp.countries).toEqual([{ cc: 'JP', country: name, count: 3, flag: '🇯🇵' }]);
    expect(fp.recent.map((row) => row.startsDay)).toEqual([true, false, true]);
    expect(fp.recent[0].station.hasCoordinates).toBe(true);
    expect(fp.recent[2].at).toBe(0);
    expect(fp.recent[2].station.hasCoordinates).toBe(false);
    expect(fp.recent[2].station.tagline).toBe(`${name} · jazz`);
  }

  const head = await lastStation(false, store);
  expect(head?.id).toBe('zero');
});

test('favorites and prefs round-trip cleanly via KVStore', async () => {
  const store = memoryStore();
  const s: Station = {
    id: 'fav1',
    name: 'Tokyo FM',
    tagline: 'Japan · pop',
    stream: 'https://radio.example/tokyo',
    fallback: '',
    favicon: '',
    country: '日本',
    countryEn: 'Japan',
    countryCode: 'JP',
    flag: '🇯🇵',
    tags: ['pop'],
    hasCoordinates: true,
    lat: 35.68,
    lon: 139.77,
  };
  await setFavorite(s, true, store);
  expect((await loadFavorites(false, store)).map((x) => x.id)).toEqual(['fav1']);
  await setFavorite(s, false, store);
  expect(await loadFavorites(false, store)).toEqual([]);

  await savePrefs({ regions: ['asia', 'europe'], genre: 'jazz', tuningStatic: false, globeTheme: 'matrix' }, store);
  expect(await loadPrefs(store)).toEqual({
    regions: ['asia', 'europe'],
    genre: 'jazz',
    tuningStatic: false,
    globeTheme: 'matrix',
  });
});

test('tuneAtLocation picks from origin country and falls back to nearest countries', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL) => {
    const u = String(url);
    if (u.includes('countrycode=FR')) {
      return Response.json([
        { stationuuid: 'fr-1', url: 'https://radio.example/fr', hls: 0, countrycode: 'FR', country: 'France' },
      ]);
    }
    return Response.json([]);
  }) as unknown as typeof fetch;
  const store = memoryStore();
  try {
    const empty = await tuneAtLocation(1, 50.85, 4.35, 'BE', false, [], false, store);
    expect(empty.station).toBeNull();
    expect(empty.note).toBe('empty');

    const nearby = await tuneAtLocation(2, 50.85, 4.35, 'BE', true, [], false, store);
    expect(nearby.station?.id).toBe('fr-1');
    expect(nearby.note).toBe('nearby');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
