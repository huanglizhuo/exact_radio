import { expect, spyOn, test } from 'bun:test';
import { answer, clearAimCache, draw } from '../app.ts';
import { GlobeCamera } from '../globe-camera.ts';
import { flagEmoji, locateAt } from '../globe-geo.ts';

function render(cc, location, { searching = false, aiming = false, stationId = 'station', dark = false, still = true, time = 0, cause = 'mount', theme = 'jewel' } = {}) {
  const glyphs = [], labels = [], circles = [], fills = new Map(), strokes = [];
  let path = [];
  const ctx = {
    save() {}, clip() {}, restore() {}, clearRect() {}, fillRect() {}, beginPath() { path = []; }, closePath() {},
    translate() {}, rotate() {}, scale() {},
    moveTo(x, y) { path.push([x, y]); }, lineTo(x, y) { path.push([x, y]); },
    stroke() { strokes.push(this.strokeStyle); },
    fill() { fills.set(this.fillStyle, path); },
    arc(x, y, radius) { circles.push([x, y, radius]); }, roundRect() {},
    measureText: s => ({ width: s.length * 7 }),
    fillText(s, x, y) {
      if (theme === 'matrix' && s.length === 1) { glyphs.push([s, x, y, this.fillStyle]); return; }
      if (!/^(LON|LAT|180|0°|\d+[EWNS]?|\d+\.\d°[NS]\s*·\s*\d+\.\d°[EW])$/.test(s)) labels.push(s);
    },
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} }),
  };
  const [lat, lon] = location ?? [0, 0];
  const moving = draw('shuffleGlobe', [searching, stationId, lat, lon, !!location, cc, still, dark, 0, 0, false, 0, 0, 0, aiming, theme], ctx,
    { width: 200, height: 200, time, cause });
  return { moving, glyphs, labels, circles, fills, strokes, land: fills.get(dark ? '#5c785c' : '#8eb173') };
}

for (const [cc, capital, local] of [
  ['RU', [55.752, 37.618], [59.93, 30.34]],
  ['CN', [39.907, 116.397], [38.87, 115.48]],
  ['US', [38.895, -77.036], [27.97, -82.43]],
  ['MX', [19.428, -99.128], [28.40, -106.87]],
]) {
  test(cc + ' orients to the capital without inventing a station pin', () => {
    const fallback = render(cc);
    expect(fallback.labels).toEqual([`${flagEmoji(cc)} ${cc}`]);
    expect(fallback.strokes.includes('#fff8ee')).toBe(false);
    expect(fallback.land).toEqual(render(cc, capital).land);
    const precise = render(cc, local);
    expect(precise.land).toEqual(render('', local).land);
    expect(precise.land).not.toEqual(fallback.land);
    const pin = precise.circles.find(([, , r]) => r === 4 || r === 6);
    expect(pin[0]).toBeCloseTo(108.74, 1);
    expect(pin[1]).toBeCloseTo(109.5, 1);
  });
}

test('a station at zero coordinates gets a locator ring; searching shows the navigator readout without a station ring; unknown and unconfirmed stations get none', () => {
  expect(render('CN', [0, 0]).strokes.includes('#fff8ee')).toBe(true);
  const sweeping = render('RU', null, { searching: true });
  expect(sweeping.strokes.includes('#fff8ee')).toBe(false);
  expect(sweeping.labels.length).toBe(1);
  for (const screen of [render('ZZ'), render('AQ'), render('CN', null, { stationId: '' })]) {
    expect(screen.strokes.includes('#fff8ee')).toBe(false);
    expect(screen.labels).toEqual([]);
  }
});

test('live and settled country badges use the flag and two-letter code on land and over the ocean', () => {
  for (const [cc, coords, badge] of [['FR', [48.85, 2.35], '🇫🇷 FR'], ['PF', [0, -140], '🇵🇫 PF']]) {
    // Start from a known camera position, including an ocean point near French Polynesia.
    expect(render(cc, coords).labels).toEqual([badge]);
    expect(render(cc, coords, { aiming: true }).labels).toEqual([badge]);
    expect(render(cc, coords, { searching: true, cause: 'args' }).labels).toEqual([badge]);
  }
});

test('the North Atlantic view shows different ground cover and a locator ring in each appearance', () => {
  for (const dark of [false, true]) {
    const view = render('IS', [64.15, -21.94], { dark });
    for (const color of dark ? ['#58764f', '#c0ac80', '#d5e4df'] : ['#598253', '#cbb586', '#e2ebdf']) {
      expect(view.fills.get(color)?.length).toBeGreaterThan(0);
    }
    expect(view.strokes.includes('#fff8ee')).toBe(true);
  }
});

test('Brazil and France show country fills, Singapore gets a hollow locator in both schemes', () => {
  for (const dark of [false, true]) for (const cc of ['BR', 'FR', 'SG']) {
    const view = render(cc, null, { dark });
    expect(view.fills.get(dark ? 'rgba(255,164,106,.21)' : 'rgba(255,140,76,.19)').length).toBeGreaterThan(2);
    expect(view.labels).toEqual([`${flagEmoji(cc)} ${cc}`]);
    expect(view.circles.some(([, , r]) => r === 6)).toBe(cc === 'SG');
  }
});

test('the country label first appears on the settled frame, after the station locator ring', () => {
  for (const hz of [60, 120]) {
    render('FR', [49, 2]);
    expect(render('', null, { stationId: '', searching: true, still: false, time: 10, cause: 'args' }).moving).toBe(true);
    let sawMovingPin = false;
    let settled = false;
    for (let i = 0; i < 2 * hz; i++) {
      const view = render('JP', [35, 139], {
        stationId: 'tokyo', still: false, time: 26 + i * 1000 / hz, cause: i ? 'frame' : 'args',
      });
      if (view.labels.length > 0) {
        expect(view.labels).toEqual([`${flagEmoji('JP')} JP`]);
        expect(view.moving).toBe(false);
        settled = true;
        break;
      }
      expect(view.moving).toBe(true);
      expect(view.labels).toEqual([]);
      sawMovingPin ||= view.strokes.includes('#fff8ee');
    }
    expect(sawMovingPin && settled).toBe(true);
    // An input change redraws the settled frame without restarting the clock.
    expect(render('JP', [35, 139], { stationId: 'tokyo', aiming: true, still: false, time: 3000, cause: 'args' }).moving).toBe(false);
    expect(render('JP', [35, 139], { stationId: 'tokyo', still: true, time: 4000, cause: 'args' }).moving).toBe(false);
  }
});

function motion(overrides = {}) {
  return { mounted: false, searching: false, stationId: '', still: false, held: false,
    time: 0, radius: 120, dragX: 0, dragY: 0, release: 0, vx: 0, vy: 0, ...overrides };
}

test('a flick decelerates, a touch brakes immediately, and reduced motion stops at release', () => {
  const cam = new GlobeCamera();
  cam.update(motion({ mounted: true }));
  cam.update(motion({ time: 50, held: true, dragX: 30 }));
  const release = motion({ time: 60, dragX: 30, vx: 700, release: 1 });
  cam.update(release);
  const angles = [];
  for (let t = 100; t <= 300; t += 40) {
    cam.update({ ...release, time: t }); angles.push(cam.longitude);
  }
  expect(angles[0] - angles[1]).toBeGreaterThan(angles[4] - angles[5]);
  expect(angles[4]).toBeGreaterThan(angles[5]);
  const before = cam.longitude;
  expect(cam.update({ ...release, held: true, time: 330 })).toBe(false);
  expect(cam.longitude).toBe(before);
  expect(cam.update({ ...release, release: 2, still: true, time: 360 })).toBe(false);
  expect(cam.longitude).toBe(before);
});

test('a search starts at the explored angle, then lands on the next confirmed station', () => {
  const cam = new GlobeCamera();
  cam.update(motion({ mounted: true }));
  cam.update(motion({ held: true, dragX: 46 }));
  const start = cam.longitude;
  const search = motion({ dragX: 46, searching: true });
  cam.update({ ...search, time: 20 });
  expect(Math.abs(cam.longitude - start)).toBeLessThan(1);
  const landing = { ...search, searching: false, stationId: 'next', destination: [48.86, 2.35] };
  cam.update({ ...landing, time: 200 });
  expect(cam.update({ ...landing, time: 4500 })).toBe(false);
  expect(cam.latitude).toBeCloseTo(48.86);
  expect(cam.longitude).toBeCloseTo(2.35);
});

test('flick distance follows release speed and elapsed time across different frame rates', () => {
  function travel(speed, interval) {
    const cam = new GlobeCamera();
    cam.update(motion({ mounted: true }));
    const start = cam.longitude;
    const flick = motion({ time: 10, release: 1, vx: speed });
    cam.update(flick);
    for (let dt = interval; dt <= 600; dt += interval) {
      cam.update({ ...flick, time: 10 + dt });
    }
    return start - cam.longitude;
  }
  expect(travel(500, 20)).toBeCloseTo(travel(500, 150), 5);
  expect(travel(500, 20)).toBeGreaterThan(travel(180, 20) * 2);
  expect(travel(4, 20)).toBe(0);
});

test('dragging toward a pole gains resistance and backing away responds immediately', () => {
  const cam = new GlobeCamera();
  const state = motion({ stationId: 'polar', destination: [80, 10], held: true });
  cam.update({ ...state, mounted: true });
  cam.update({ ...state, dragY: 10 });
  const nearPole = cam.latitude;
  expect(nearPole - 80).toBeLessThan(3);
  cam.update(state);
  expect(nearPole - cam.latitude).toBeGreaterThan(4);
  cam.update({ ...state, dragY: -2000 });
  expect(cam.latitude).toBeGreaterThanOrEqual(-89);
});

test('tuning launches fast, coasts unidirectionally without reversing, and ignores manual touch during shuffle', () => {
  const cam = new GlobeCamera();
  const sweep = time => motion({ searching: true, time });
  cam.update(motion({ mounted: true }));
  cam.update(sweep(16));
  const initial = cam.longitude;
  cam.update(sweep(32));
  const firstStep = ((cam.longitude - initial) + 540) % 360 - 180;
  // Run through the impulse peak (~250ms).
  let peakStep = 0;
  let prevLon = cam.longitude;
  for (let time = 48; time <= 500; time += 16) {
    cam.update(sweep(time));
    const step = ((cam.longitude - prevLon) + 540) % 360 - 180;
    if (step > peakStep) peakStep = step;
    prevLon = cam.longitude;
  }
  expect(firstStep).toBeLessThan(peakStep);
  expect(peakStep * (1000 / 16)).toBeGreaterThan(150);

  // Manual touch/drag must NOT stop or interrupt an active shuffle spin.
  const beforeTouch = cam.longitude;
  cam.update(motion({ searching: true, held: true, dragX: 80, time: 516 }));
  const touchStep = ((cam.longitude - beforeTouch) + 540) % 360 - 180;
  expect(touchStep).toBeGreaterThan(0);

  // Landing on a destination "behind" the camera must NEVER reverse direction:
  // every frame advances strictly forward until settling cleanly on target.
  const behindLon = ((cam.longitude - 80 + 180) % 360 + 360) % 360 - 180;
  const landing = { ...motion({ searching: false, stationId: 'playable', destination: [-25, behindLon] }) };
  prevLon = cam.longitude;
  let frames = 0;
  for (let time = 532; time <= 3500; time += 16) {
    const moving = cam.update({ ...landing, time });
    const step = ((cam.longitude - prevLon) + 540) % 360 - 180;
    expect(step).toBeGreaterThanOrEqual(-1e-6);
    prevLon = cam.longitude;
    frames += 1;
    if (!moving) break;
  }
  expect(frames).toBeGreaterThan(20);
  expect(cam.longitude).toBeCloseTo(behindLon, 2);
  expect(cam.latitude).toBeCloseTo(-25, 2);
});

test('flywheel spin and unidirectional landing use elapsed time consistently on 60 and 120 Hz screens', () => {
  for (const hz of [60, 120]) {
    const cam = new GlobeCamera();
    const frame = 1000 / hz;
    const scanning = motion({ searching: true });
    cam.update(motion({ mounted: true }));
    cam.update({ ...scanning, time: 20_000 });
    expect(cam.longitude).toBe(20); // Idle time must not move the first frame.
    let prev = cam.longitude;
    let totalForward = 0;
    for (let i = 1; i <= hz; i++) {
      cam.update({ ...scanning, time: 20_000 + i * frame });
      const step = ((cam.longitude - prev) + 540) % 360 - 180;
      expect(step).toBeGreaterThan(0);
      totalForward += step;
      prev = cam.longitude;
    }
    // 1 second of flywheel impulse + cruise covers well over 120 degrees forward.
    expect(totalForward).toBeGreaterThan(120);

    const targetLon = ((cam.longitude + 140 + 180) % 360 + 360) % 360 - 180;
    const landing = motion({ stationId: 'confirmed', destination: [25, targetLon] });
    const opacity = [];
    for (let i = 1; i <= hz * 3; i++) {
      const moving = cam.update({ ...landing, time: 21_000 + i * frame });
      opacity.push(cam.pinOpacity);
      if (!moving) break;
    }
    expect(opacity[0]).toBe(0);
    expect(opacity.some(value => value > 0 && value < 1)).toBe(true);
    expect(opacity[opacity.length - 1]).toBe(1);
    expect(cam.longitude).toBeCloseTo(targetLon, 2);
    expect(cam.latitude).toBeCloseTo(25, 2);
  }
});

test('the mobile dial tunes only to the settled coordinates of the current gesture', async () => {
  const aim = report => answer('globeAimState', [1, false, true, 'this-release', report]);
  for (const report of ['', 'invalid', '["old-release",35,139]', '["this-release",100,139]']) {
    expect(await aim(report)).toMatchObject({ moving: true, cc: '' });
  }
  expect(await aim('["this-release",35.68,139.76]')).toMatchObject({
    moving: false, cc: 'JP', label: 'Japan', lat: 35.68, lon: 139.76,
  });
});

test('locateAt hits countries on land and snaps to nearest coastal/island country over ocean', () => {
  const tokyo = locateAt(35.68, 139.76);
  expect(tokyo.cc).toBe('JP');
  expect(tokyo.exact).toBe(true);

  const berlin = locateAt(52.52, 13.40);
  expect(berlin.cc).toBe('DE');
  expect(berlin.exact).toBe(true);

  const pacific = locateAt(0, -140);
  expect(pacific.exact).toBe(false);
  expect(pacific.cc.length).toBe(2);
  expect(pacific.fallbacks.length).toBeGreaterThan(0);
});

function fakeRow(id, cc, { tag = 'pop', lat = 15.5, lon = 32.5 } = {}) {
  return {
    stationuuid: id,
    name: `Station ${id}`,
    url_resolved: `https://stream.example.com/${id}.mp3`,
    url: `https://stream.example.com/${id}.mp3`,
    country: cc,
    countrycode: cc,
    tags: tag,
    geo_lat: lat,
    geo_long: lon,
    hls: 0,
    lastcheckok: 1,
  };
}

async function withMockRadio(byKey, fn) {
  const prevFetch = globalThis.fetch;
  const calls = [];
  clearAimCache();
  globalThis.fetch = async (url) => {
    const u = new URL(String(url));
    const cc = u.searchParams.get('countrycode') || '';
    const tag = u.searchParams.get('tag') || '';
    calls.push(`${cc}|${tag}`);
    const pool = byKey[`${cc}|${tag}`] ?? [];
    const offset = Number(u.searchParams.get('offset') ?? 0);
    const limit = Number(u.searchParams.get('limit') ?? pool.length);
    const rows = pool.slice(offset, offset + limit);
    return new Response(JSON.stringify(rows), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    await fn(calls);
  } finally {
    globalThis.fetch = prevFetch;
    clearAimCache();
  }
}

test('origin retries refresh exhausted results and nearby picks follow the original distance order', async () => {
  const { cc, fallbacks: [first, second] } = locateAt(15.5, 32.5);
  const pools = {
    [cc + '|']: [fakeRow('local', cc)],
    [first + '|']: [fakeRow('first', first)],
    [second + '|']: [fakeRow('second', second)],
  };
  await withMockRadio(pools, async calls => {
    const pick = async (rev, nearby, excluded) =>
      (await answer('tuneAtLocation', [rev, 15.5, 32.5, cc, nearby, excluded, true]))[0];
    expect((await pick(1, false, [])).station.id).toBe('local');
    for (let rev = 2; rev <= 4; rev++) {
      expect((await pick(rev, false, ['local'])).note).toBe('empty');
    }
    pools[cc + '|'].push(fakeRow('new-local', cc));
    expect((await pick(5, false, ['local'])).station.id).toBe('new-local');
    expect(calls).toEqual(Array(5).fill(cc + '|'));
    expect((await pick(6, true, [])).station.countryCode).toBe(first);
    const next = await pick(7, true, ['first']);
    expect(next.station.countryCode).toBe(second);
    expect(next.note).toBe('nearby');
    expect((await pick(8, true, ['first', 'second'])).note).toBe('empty');
  });
});

test('aiming at Japan draws from the whole country including stations without coordinates', async () => {
  const rows = Array.from({ length: 600 }, (_, i) =>
    fakeRow(String(i), 'JP', i < 5 ? { lat: 35, lon: 139 } : { lat: null, lon: null }));
  await withMockRadio({ 'JP|': rows }, async () => {
    // Select the final eligible row, past the old vote cutoff and on a later page.
    const random = spyOn(crypto, 'getRandomValues').mockImplementation(buf => { buf[0] = 599; return buf; });
    try {
      const [pick] = await answer('tuneAtLocation', [1, 35.68, 139.76, 'JP', false, [], false]);
      expect(pick.station?.id).toBe('599');
      expect(pick.station?.hasCoordinates).toBe(false);
    } finally {
      random.mockRestore();
    }
  });
});

test('a settled drag returns the camera to the selected station even if its ID is unchanged', () => {
  const cam = new GlobeCamera();
  const station = motion({ stationId: 'india', destination: [28.6, 77.2] });
  cam.update({ ...station, mounted: true });
  cam.update({ ...station, aiming: true, held: true, dragX: -130, time: 20 });
  const released = { ...station, dragX: -130, release: 1 };
  cam.update({ ...released, aiming: true, time: 40 });
  expect(cam.longitude).not.toBeCloseTo(77.2);
  expect(cam.update({ ...released, aiming: false, time: 200 })).toBe(true);
  expect(cam.update({ ...released, aiming: false, time: 2500 })).toBe(false);
  expect(cam.longitude).toBeCloseTo(77.2);
  expect(cam.latitude).toBeCloseTo(28.6);
});

test('an ocean landing can use a nearby coastal country', async () => {
  const ocean = locateAt(0, -140);
  expect(ocean.exact).toBe(false);
  const coastal = ocean.fallbacks[0];
  await withMockRadio({
    [`${coastal}|`]: [fakeRow('coast-1', coastal)],
  }, async () => {
    const [r] = await answer('tuneAtLocation', [2, 0, -140, ocean.cc, true, [], false]);
    expect(r.station?.id).toBe('coast-1');
    expect(r.note).toBe('nearby');
  });
});

test('all five globe themes render cleanly in light and dark mode with expected geometry', () => {
  for (const theme of ['jewel', 'soyuz', 'field', 'pure', 'matrix']) {
    for (const dark of [false, true]) {
      const view = render('FR', [48.86, 2.35], { theme, dark });
      expect(view.labels).toEqual([`${flagEmoji('FR')} FR`]);
      expect(view.strokes.includes('#fff8ee')).toBe(true);
      const pin = view.circles.find(([, , r]) => r === 4 || r === 6);
      if (theme === 'field' || theme === 'pure' || theme === 'matrix') {
        expect(pin[0]).toBeCloseTo(100, 1);
        expect(pin[1]).toBeCloseTo(100, 1);
      }
    }
  }
  // Navigating reticle uses calm signal green instead of red.
  const dragging = render('FR', [48.86, 2.35], { searching: true, dark: false });
  expect(dragging.strokes.some(s => String(s).includes('34,197,94'))).toBe(true);
});

test('Matrix projects printable land and ocean glyphs and freezes their highlights with reduced motion', () => {
  const options = { theme: 'matrix' };
  const view = render('FR', [48.86, 2.35], options);
  expect(view.glyphs.some(([s]) => s === '0')).toBe(true);
  expect(view.glyphs.some(([s]) => s === '.')).toBe(true);
  expect(view.glyphs).toEqual(render('FR', [48.86, 2.35], { ...options, time: 800 }).glyphs);
  expect(view.glyphs).not.toEqual(render('JP', [35.68, 139.76], options).glyphs);
});

test('markBroken persists tiered TTL blocklist, ignores not-allowed, skips broken stations, and pushRecent exonerates', async () => {
  const files = new Map();
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const storage = {
    fs: {
      async readFile(path) {
        if (!files.has(path)) throw new Error('ENOENT');
        return files.get(path);
      },
      async atomicWriteFile(path, data) {
        files.set(path, data instanceof Uint8Array ? data : enc.encode(String(data)));
      },
    },
  };
  const now = Date.now();
  // not-allowed must never be recorded
  await answer('markBroken', ['blocked-1', 'not-allowed', now], null, storage);
  expect(files.has('app:/data/broken.json')).toBe(false);

  // decode gets 7-day TTL, network gets 24-hour TTL
  await answer('markBroken', ['bad-decode', 'decode', now], null, storage);
  await answer('markBroken', ['bad-net', 'network', now], null, storage);
  const stored = JSON.parse(dec.decode(files.get('app:/data/broken.json')));
  const decEntry = stored.find(e => e.id === 'bad-decode');
  const netEntry = stored.find(e => e.id === 'bad-net');
  expect(decEntry.until - now).toBe(7 * 24 * 60 * 60 * 1000);
  expect(netEntry.until - now).toBe(24 * 60 * 60 * 1000);

  // tuneAtLocation skips bad-decode from persistent broken list and picks good-1
  await withMockRadio({
    'JP|': [fakeRow('bad-decode', 'JP', { lat: 35.68, lon: 139.76 }), fakeRow('good-1', 'JP', { lat: 35.68, lon: 139.76 })],
  }, async () => {
    const [r] = await answer('tuneAtLocation', [1, 35.68, 139.76, 'JP', false, [], true], null, storage);
    expect(r.station?.id).toBe('good-1');

    // pushRecent exonerates a station once playback succeeds
    await answer('pushRecent', [{
      id: 'bad-net', name: 'Recovered', tagline: 'JP', stream: 'https://example.org/a', fallback: '', favicon: '',
      country: '日本', countryEn: 'Japan', countryCode: 'JP', flag: '🇯🇵', tags: [], hasCoordinates: false, lat: 0, lon: 0,
    }, now + 1000], null, storage);
    const after = JSON.parse(dec.decode(files.get('app:/data/broken.json')));
    expect(after.some(e => e.id === 'bad-net')).toBe(false);
    expect(after.some(e => e.id === 'bad-decode')).toBe(true);
  });
});
