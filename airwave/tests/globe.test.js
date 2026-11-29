import { expect, test } from 'bun:test';
import { draw } from '../app.ts';
import { GlobeCamera } from '../globe-camera.ts';

function render(cc, location, { searching = false, stationId = 'station', dark = false, still = true, time = 0, cause = 'mount' } = {}) {
  const labels = [], circles = [], fills = new Map(), strokes = [];
  let path = [];
  const ctx = {
    save() {}, clip() {}, restore() {}, clearRect() {}, beginPath() { path = []; }, closePath() {},
    translate() {}, rotate() {}, scale() {},
    moveTo(x, y) { path.push([x, y]); }, lineTo(x, y) { path.push([x, y]); },
    stroke() { strokes.push(this.strokeStyle); },
    fill() { fills.set(this.fillStyle, path); },
    arc(x, y, radius) { circles.push([x, y, radius]); }, roundRect() {},
    measureText: s => ({ width: s.length * 7 }), fillText: s => labels.push(s),
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  const [lat, lon] = location ?? [0, 0];
  const moving = draw('shuffleGlobe', [searching, stationId, lat, lon, !!location, cc, '', still, dark], ctx,
    { width: 200, height: 200, time, cause });
  return { moving, labels, circles, fills, strokes, land: fills.get(dark ? '#5c785c' : '#8eb173') };
}

for (const [cc, capital, local] of [
  ['RU', [55.752, 37.618], [59.93, 30.34]],
  ['CN', [39.907, 116.397], [38.87, 115.48]],
  ['US', [38.895, -77.036], [27.97, -82.43]],
  ['MX', [19.428, -99.128], [28.40, -106.87]],
]) {
  test(cc + ' orients to the capital without inventing a station pin', () => {
    const fallback = render(cc);
    expect(fallback.labels).toEqual([cc]);
    expect(fallback.fills.has('#ff845d')).toBe(false);
    expect(fallback.land).toEqual(render(cc, capital).land);
    const precise = render(cc, local);
    expect(precise.land).toEqual(render('', local).land);
    expect(precise.land).not.toEqual(fallback.land);
    const pin = precise.circles.find(([, , r]) => r === 3.6 || r === 6);
    expect(pin[0]).toBeCloseTo(100);
    expect(pin[1]).toBeCloseTo(100);
  });
}

test('a station at zero coordinates gets a pin; searching, unknown and unconfirmed stations get none', () => {
  expect(render('CN', [0, 0]).fills.has('#ff845d')).toBe(true);
  for (const screen of [render('ZZ'), render('AQ'), render('RU', null, { searching: true }), render('CN', null, { stationId: '' })]) {
    expect(screen.fills.has('#ff845d')).toBe(false);
    expect(screen.labels).toEqual([]);
  }
});

test('the North Atlantic view shows different ground cover and a coral station pin in each appearance', () => {
  for (const dark of [false, true]) {
    const view = render('IS', [64.15, -21.94], { dark });
    for (const color of dark ? ['#58764f', '#c0ac80', '#d5e4df'] : ['#598253', '#cbb586', '#e2ebdf']) {
      expect(view.fills.get(color)?.length).toBeGreaterThan(0);
    }
    expect(view.fills.has(dark ? '#ff9973' : '#ff845d')).toBe(true);
  }
});

test('Brazil and France show country fills, Singapore gets a hollow locator in both schemes', () => {
  for (const dark of [false, true]) for (const cc of ['BR', 'FR', 'SG']) {
    const view = render(cc, null, { dark });
    expect(view.fills.get(dark ? 'rgba(255,164,106,.21)' : 'rgba(255,140,76,.19)').length).toBeGreaterThan(2);
    expect(view.labels).toEqual([cc]);
    expect(view.circles.some(([, , r]) => r === 6)).toBe(cc === 'SG');
  }
});

test('the country label first appears on the settled frame, after the station pin', () => {
  for (const hz of [60, 120]) {
    render('FR', [49, 2]);
    render('', null, { stationId: '', searching: true, still: false, time: 10, cause: 'args' });
    let sawMovingPin = false;
    let settled = false;
    for (let i = 0; i < 2 * hz; i++) {
      const view = render('JP', [35, 139], {
        stationId: 'tokyo', still: false, time: 26 + i * 1000 / hz, cause: i ? 'frame' : 'args',
      });
      if (view.labels.length > 0) {
        expect(view.labels).toEqual(['JP']);
        // Ambient cloud drift and radio pulse continue when live and not still.
        expect(view.moving).toBe(true);
        settled = true;
        break;
      }
      expect(view.labels).toEqual([]);
      sawMovingPin ||= view.fills.has('#ff845d');
    }
    expect(sawMovingPin && settled).toBe(true);
    // Reduced motion / hidden tab stops requesting ambient frames.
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

test('tuning eases up to cruise and carries its velocity through replacement and final failure', () => {
  const cam = new GlobeCamera();
  const sweep = time => motion({ searching: true, time });
  cam.update(motion({ mounted: true }));
  cam.update(sweep(16));
  const initial = cam.longitude;
  cam.update(sweep(32));
  const firstStep = cam.longitude - initial;
  for (let time = 48; time <= 1600; time += 16) cam.update(sweep(time));
  const before = cam.longitude;
  cam.update(sweep(1616));
  const cruise = cam.longitude - before;
  expect(firstStep).toBeLessThan(cruise / 5);
  // A different candidate has no influence on a sweep before playback confirmation.
  cam.update({ ...sweep(1632), stationId: 'unplayable', destination: [-30, 160] });
  expect(cam.longitude - before).toBeCloseTo(cruise * 2, 2);
  const atFailure = cam.longitude;
  cam.update(motion({ time: 1648 }));
  expect(cam.longitude - atFailure).toBeCloseTo(cruise * (1 - Math.exp(-0.016 / 0.285)) * 0.285 / 0.016, 5);
  const atRetry = cam.longitude;
  cam.update(sweep(1664));
  expect(cam.longitude - atRetry).toBeGreaterThan(cruise * 0.85);
  for (let time = 1680; time <= 3008; time += 16) cam.update(motion({ time }));
  const stop = cam.longitude;
  expect(cam.update(motion({ time: 3024 }))).toBe(false);
  expect(cam.longitude).toBe(stop);
});

test('landing behind the camera brakes before reversing and can be interrupted mid-flight', () => {
  const cam = new GlobeCamera();
  cam.update(motion({ mounted: true }));
  for (let time = 16; time <= 1600; time += 16) cam.update(motion({ time, searching: true }));
  const origin = cam.longitude;
  const target = motion({ stationId: 'playable', destination: [30, -80] });
  cam.update({ ...target, time: 1616 });
  cam.update({ ...target, time: 1632 });
  expect(cam.longitude).toBeGreaterThan(origin);
  cam.update({ ...target, time: 2600 });
  const before = cam.longitude;
  cam.update({ ...target, time: 2616 });
  const incoming = cam.longitude - before;
  expect(incoming).toBeLessThan(0);
  const atRetry = cam.longitude;
  cam.update(motion({ searching: true, time: 2632 }));
  // The direction carries over while accelerating toward the new sweep.
  expect((cam.longitude - atRetry) / incoming).toBeWithin(0.8, 1.05);
});

test('scan speed and the landing reveal use elapsed time on 60 and 120 Hz screens', () => {
  for (const hz of [60, 120]) {
    const cam = new GlobeCamera();
    const frame = 1000 / hz;
    const scanning = motion({ searching: true });
    cam.update(motion({ mounted: true }));
    cam.update({ ...scanning, time: 20_000 });
    expect(cam.longitude).toBe(20); // Idle time must not move the first frame.
    const position = [];
    for (let i = 1; i <= hz * 2; i++) {
      cam.update({ ...scanning, time: 20_000 + i * frame });
      position.push(cam.longitude);
    }
    const atQuarter = hz / 4 - 1;
    expect((position[atQuarter] - position[atQuarter - 1]) * hz).toBeWithin(42, 45);
    expect(position[hz * 2 - 1] - position[hz - 1]).toBeCloseTo(45, 3);

    const lon = cam.longitude - 170;
    const landing = motion({ stationId: 'confirmed', destination: [25, lon] });
    const opacity = [];
    for (let i = 1; i <= hz * 2; i++) {
      cam.update({ ...landing, time: 22_000 + i * frame });
      opacity.push(cam.pinOpacity);
    }
    expect(opacity[hz - 1]).toBe(0);
    expect(opacity.some(value => value > 0 && value < 1)).toBe(true);
    expect(opacity[Math.ceil(1.8 * hz) - 1]).toBe(1);
    expect(cam.longitude).toBeCloseTo(lon);
    expect(cam.latitude).toBeCloseTo(25);
  }
});
