import { test, expect } from 'bun:test';
import { answer } from '../app.ts';
import worker from '../../site/_worker.js';

const edge = 'https://radio.clothpath.com/ios-radio/';
const feeds = ['ltbr-live', 'ltbr-no-dj'];
const route = (id, country, headers = {}) => {
  const request = new Request(edge + id, { headers });
  Object.defineProperty(request, 'cf', {value: {country}});
  return worker.fetch(request, {});
};

test('only UK connections may open the two exact live feeds, including on retry', async () => {
  for (const [index, feed] of feeds.entries()) {
    const allowed = await route(feed, 'GB');
    expect(allowed.status).toBe(307);
    expect(allowed.headers.get('location')).toBe('https://stream.ltbr.fm/' + ['live', 'live-nodj'][index]);
    for (const outside of ['US', 'SG', 'GG', 'JE', 'IM', 'XX', undefined]) {
      const denied = await route(feed, outside, { 'CF-IPCountry': 'GB' });
      expect(denied.status).toBe(451);
      expect(denied.headers.get('location')).toBeNull();
      expect(denied.headers.get('cache-control')).toContain('no-store');
    }
  }
  expect((await route('unknown', 'GB')).status).toBe(404);
  expect((await route('https://unlisted.invalid/', 'GB')).status).toBe(404);
});

test('iOS tuning uses only the built-in catalog and fails closed on network errors', async () => {
  const original = globalThis.fetch;
  let country = 'GB';
  globalThis.fetch = (url) => {
    expect(url).toBe(edge + 'availability');
    return route('availability', country);
  };
  const shuffle = (exclude = []) => answer('shuffleStation', [1, [], 'all', exclude, false, true]);
  const aim = (cc) => answer('tuneAtLocation', [1, 0, 0, cc, true, [], false, true]);
  try {
    const first = (await shuffle())[0].station;
    expect(feeds).toContain(first.id);
    const next = (await shuffle([first.id]))[0].station;
    expect(next.id).not.toBe(first.id);
    expect(next.stream).toBe(edge + next.id);
    expect(next.fallback + next.favicon).toBe('');
    expect((await aim('US'))[0].station).toBeNull();
    expect((await aim('GB'))[0].station.countryCode).toBe('GB');
    country = 'US';
    expect((await shuffle())[0].note).toBe('territory');
    expect((await answer('listeningAccess', [2, 'visible']))[0].result).toBe('territory');
    globalThis.fetch = () => Promise.reject(Error('offline'));
    expect((await shuffle())[0].station).toBeNull();
    expect((await answer('listeningAccess', [3, 'hidden']))[0].result).toBe('offline');
  } finally { globalThis.fetch = original; }
});

test('iOS favorites, footprint and relaunch discard foreign IDs and replace forged URLs', async () => {
  const injected = { id: feeds[0], name: 'wrong', stream: 'https://unlisted.invalid/', fallback: 'https://other.invalid/', favicon: 'https://img.invalid/' };
  const other = { ...injected, id: 'retired' };
  const storage = { fs: { readFile: async (path) => {
    expect(path).toContain('/ios-');
    const rows = path.includes('recent') ? [other, injected].map(station => ({ station, at: 3 })) : [other, injected];
    return new TextEncoder().encode(JSON.stringify(rows)).buffer;
  } } };
  const run = (name, args) => answer(name, args, undefined, storage);
  for (const item of [
    ...(await run('loadFavorites', [false, true])), ...(await run('lastStation', [true, true])),
    ...(await run('footprint', [true, 0, true])).recent.map(row => row.station),
  ]) {
    expect(item.id).toBe(feeds[0]); expect(item.stream).toBe(edge + feeds[0]);
    expect(item.favicon + item.fallback).toBe('');
  }
  expect(await run('loadFavoriteIds', [true])).toEqual([feeds[0]]);
  expect((await run('setFavorite', [other, true, true])).ok).toBe(false);
  expect((await run('pushRecent', [other, 0, true])).ok).toBe(false);
});
