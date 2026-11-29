// bun test tests/stations.test.js
import { expect, test } from 'bun:test';
import { answer } from '../app.ts';

test('shuffle refills a cached pool whose remaining stations are all excluded', async () => {
  const originalFetch = globalThis.fetch;
  let searches = 0;
  globalThis.fetch = async () => {
    const ids = ++searches === 1 ? ['first', 'second'] : ['first', 'third'];
    return Response.json(ids.map(id => ({ stationuuid: id, url: 'https://radio.example/' + id })));
  };
  try {
    const pick = async (rev, exclude) => {
      const [result] = await answer('shuffleStation', [rev, [], 'jazz', exclude, true]);
      return result.station?.id;
    };
    expect(['first', 'second']).toContain(await pick(1, []));
    expect(await pick(2, ['first', 'second'])).toBe('third');
    expect(searches).toBe(2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('history reads both save formats and preserves date groups, locales and zero coordinates', async () => {
  const legacy = {
    id: 'old', name: 'Community Radio', stream: 'https://radio.example/old',
    countryCode: 'JP', country: '日本', tags: [' jazz ', 'jazz'], lat: 0, lon: 0,
    frequency: '98.1', distanceKm: 100,
  };
  const exactPosition = { ...legacy, id: 'zero', hasCoordinates: true };
  const rows = [
    { station: exactPosition, at: 86400001 },
    { station: { ...legacy, id: 'later' }, at: 86400000 },
    null,
    legacy,
  ];
  const bytes = new TextEncoder().encode(JSON.stringify(rows));
  const storage = { fs: { readFile: async () => bytes } };
  for (const [zh, name] of [[false, 'Japan'], [true, '日本']]) {
    const { recent, countries } = await answer('footprint', [zh, 480], {}, storage);
    expect(countries).toEqual([{ cc: 'JP', country: name, count: 3, flag: '🇯🇵' }]);
    expect(recent.map(row => row.startsDay)).toEqual([true, false, true]);
    expect(recent[0].station.hasCoordinates).toBe(true);
    expect(recent[2]).toMatchObject({
      at: 0, station: { id: 'old', hasCoordinates: false, tagline: name + ' · jazz' },
    });
    expect(recent[2].station).not.toHaveProperty('frequency');
    expect(recent[2].station).not.toHaveProperty('distanceKm');
  }
});

test('cold start restores only the newest valid station and the ordered saved IDs', async () => {
  const first = { id: 'first', name: 'First', stream: 'https://radio.example/1', country: '日本', countryCode: 'JP' };
  const second = { ...first, id: 'second' };
  const read = rows => ({ fs: { readFile: async () => new TextEncoder().encode(JSON.stringify(rows)) } });
  for (const newest of [first, { station: first, at: 5000 }]) {
    const head = await answer('lastStation', [false], {}, read([null, { station: {} }, newest, second]));
    expect(head.map(s => [s.id, s.country])).toEqual([['first', 'Japan']]);
  }
  expect(await answer('lastStation', [true], {}, read([]))).toEqual([]);
  const rows = [second, { id: 'invalid' }, first];
  const ids = await answer('loadFavoriteIds', [], {}, read(rows));
  const full = await answer('loadFavorites', [true], {}, read(rows));
  expect(ids).toEqual(['second', 'first']);
  expect(ids).toEqual(full.map(s => s.id));
});

test('SomaFM aliases and backup streams cannot enter a shuffle, favorites, history or restore', async () => {
  const stations = [
    { id: 'name', name: 'Soma FM - Groove Salad', stream: 'https://relay.example/one' },
    { id: 'resolved', name: 'Groove Salad', stream: 'https://ice6.somafm.com:443/two' },
    { id: 'backup', name: 'A relay', stream: 'https://relay.example/three', fallback: 'https://somafm.com/three.pls' },
    { id: 'ok', name: 'Local Radio', stream: 'https://somafm.com.example/four' },
  ];
  const read = values => ({ fs: { readFile: async () => new TextEncoder().encode(JSON.stringify(values)) } });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json(stations.map(s => ({
    stationuuid: s.id, name: s.name, url: s.fallback || s.stream, url_resolved: s.stream,
  })));
  try {
    const [pick] = await answer('shuffleStation', [3, [], 'classical', [], false]);
    expect(pick.station?.id).toBe('ok');
    const [remaining] = await answer('shuffleStation', [4, [], 'classical', ['ok'], false]);
    expect(remaining.station).toBeNull();
  } finally {
    globalThis.fetch = originalFetch;
  }
  const history = [stations[0], ...stations.slice(1).map(station => ({ station, at: 1000 }))];
  expect(await answer('loadFavoriteIds', [], {}, read(stations))).toEqual(['ok']);
  expect((await answer('loadFavorites', [false], {}, read(stations))).map(s => s.id)).toEqual(['ok']);
  expect((await answer('footprint', [false, 0], {}, read(history))).stationCount).toBe(1);
  expect((await answer('lastStation', [false], {}, read(history))).map(s => s.id)).toEqual(['ok']);
});
