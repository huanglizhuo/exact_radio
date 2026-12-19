import { beforeEach, expect, test } from 'bun:test';
import {
  clearCaches,
  countriesInLocalHours,
  estimateLocalTime,
  fetchStationById,
  isSomaStation,
  lastStation,
  loadFavorites,
  loadFootprint,
  loadPrefs,
  markBroken,
  pickCandidate,
  pushRecent,
  readBrokenIds,
  savePrefs,
  scoreCandidate,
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

  await savePrefs(
    { regions: ['asia', 'europe'], genre: 'jazz', tuningStatic: false, globeTheme: 'matrix', curatedMode: false, mood: 'focus' },
    store,
  );
  expect(await loadPrefs(store)).toEqual({
    regions: ['asia', 'europe'],
    genre: 'jazz',
    tuningStatic: false,
    globeTheme: 'matrix',
    curatedMode: false,
    mood: 'focus',
  });
});

test('scoreCandidate rewards bitrate, stability, votes, codec and penalizes zeno/empty', () => {
  const great = scoreCandidate({
    stream: 'https://good.example/stream',
    tagText: 'jazz, chill',
    bitrate: 192,
    votes: 120,
    clickcount: 500,
    codec: 'MP3',
    lastcheckok: 1,
  });
  const poor = scoreCandidate({
    stream: 'https://stream.zeno.fm/abc',
    tagText: '',
    bitrate: 32,
    votes: 0,
    clickcount: 0,
    codec: 'OGG',
    lastcheckok: 0,
  });
  expect(great).toBeGreaterThan(8);
  expect(poor).toBe(-4);
});

test('pickCandidate uses weighted top-half sampling in curatedMode and uniform when off', () => {
  const pool = [
    { id: 'low1', score: 1 },
    { id: 'low2', score: 2 },
    { id: 'high1', score: 9 },
    { id: 'high2', score: 10 },
  ];
  // First rng call < 0.75 selects top half; second rng call picks index 0 in bucket.
  let step = 0;
  const topSeq = [0.2, 0.0];
  expect(pickCandidate(pool, true, () => topSeq[step++ % topSeq.length]).item.id).toBe('high2');

  // First rng call >= 0.75 selects bottom half.
  step = 0;
  const bottomSeq = [0.9, 0.0];
  expect(pickCandidate(pool, true, () => bottomSeq[step++ % bottomSeq.length]).item.id).toBe('low2');

  // Uniform mode ignores score ordering and indexes directly.
  expect(pickCandidate(pool, false, () => 0.0).item.id).toBe('low1');
  expect(pickCandidate(pool, false, () => 0.99).item.id).toBe('high2');
});

test('estimateLocalTime and countriesInLocalHours handle offsets and midnight wrap-around', () => {
  // 2026-01-01 20:00 UTC
  const now = new Date(Date.UTC(2026, 0, 1, 20, 0));
  expect(estimateLocalTime(0, now)).toBe('20:00'); // London (UTC+0)
  expect(estimateLocalTime(139.69, now)).toBe('05:00'); // Tokyo (~UTC+9)
  expect(estimateLocalTime(-77.04, now)).toBe('15:00'); // Washington DC (~UTC-5)

  // Night [22, 3.5) at 20:00 UTC -> UTC+2..UTC+7 (wrap-around tested via 02:00 UTC too)
  const night = countriesInLocalHours(22, 3.5, new Date(Date.UTC(2026, 0, 1, 0, 0)));
  expect(night).toContain('GB'); // 00:00
  expect(night).toContain('FR'); // 01:00
  expect(night).not.toContain('JP'); // 09:00

  // Sunset [17.5, 20) at 20:00 UTC -> UTC-2..UTC-0.5 -> check 09:00 UTC -> Tokyo is 18:00
  const sunset = countriesInLocalHours(17.5, 20, new Date(Date.UTC(2026, 0, 1, 9, 0)));
  expect(sunset).toContain('JP');
  expect(sunset).not.toContain('GB');
});

test('focus mood excludes news/talk stations and favors ambient/chill', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    Response.json([
      { stationuuid: 'news-1', url: 'https://radio.example/news', hls: 0, tags: 'news, talk', countrycode: 'US', country: 'USA' },
      { stationuuid: 'talk-1', url: 'https://radio.example/talk', hls: 0, tags: 'sports, speech', countrycode: 'GB', country: 'UK' },
      { stationuuid: 'lofi-1', url: 'https://radio.example/lofi', hls: 0, tags: 'lofi, ambient', countrycode: 'JP', country: 'Japan', bitrate: 128, lastcheckok: 1, votes: 20 },
    ])) as unknown as typeof fetch;
  const store = memoryStore();
  try {
    const pick = await shuffleStation(1, [], 'all', [], false, store, { mood: 'focus', curatedMode: true });
    expect(pick.station?.id).toBe('lofi-1');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchStationById retrieves and formats station with dual-host failover', async () => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (url: string | URL) => {
    const u = String(url);
    calls.push(u);
    if (calls.length === 1) return new Response('err', { status: 502 });
    return Response.json([
      {
        stationuuid: 'abc-123',
        url: 'https://radio.example/abc',
        hls: 0,
        name: 'Midnight FM',
        countrycode: 'JP',
        country: 'Japan',
        tags: 'jazz, night',
        geo_lat: 35.68,
        geo_long: 139.77,
      },
    ]);
  }) as unknown as typeof fetch;
  try {
    const station = await fetchStationById('abc-123', true);
    expect(station?.id).toBe('abc-123');
    expect(station?.country).toBe('日本');
    expect(station?.hasCoordinates).toBe(true);
    expect(calls[0]).toContain('/json/stations/byuuid/abc-123');
    expect(calls[1]).toContain('all.api.radio-browser.info/json/stations/byuuid/abc-123');
  } finally {
    globalThis.fetch = originalFetch;
  }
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
