import { expect, test } from 'bun:test';
import { draw } from '../app.ts';

function render(cc, location, { searching = false, stationId = 'station' } = {}) {
  const labels = [];
  const arcs = [];
  const outline = [];
  const ctx = {
    clearRect() {}, beginPath() {}, closePath() {}, lineTo() {}, stroke() {}, fill() {}, fillRect() {}, roundRect() {}, measureText: label => ({ width: label.length * 7 }),
    createRadialGradient: () => ({ addColorStop() {} }),
    moveTo: (x, y) => outline.push([x, y]),
    arc: (x, y, radius) => arcs.push([x, y, radius]),
    fillText: label => labels.push(label),
  };
  const [lat, lon] = location ?? [0, 0];
  draw('shuffleGlobe', [searching, stationId, lat, lon, !!location, cc, '', true, -1, 0, 0], ctx,
    { width: 200, height: 200, time: 0, cause: 'mount' });
  return { outline, labels, pin: arcs.find(([, , radius]) => radius === 4.5 || radius === 6) };
}

for (const [cc, capital, local] of [
  ['RU', [55.752, 37.618], [59.93, 30.34]],
  ['CN', [39.907, 116.397], [38.87, 115.48]],
  ['US', [38.895, -77.036], [27.97, -82.43]],
  ['MX', [19.428, -99.128], [28.40, -106.87]],
]) {
  test(cc + ' uses the capital only when the station lacks coordinates', () => {
    const fallback = render(cc);
    expect(fallback.labels).toEqual([cc]);
    expect(fallback.pin[0]).toBeCloseTo(100);
    expect(fallback.pin[1]).toBeCloseTo(100);
    expect(fallback.outline).toEqual(render(cc, capital).outline);

    const precise = render(cc, local);
    expect(precise.outline).toEqual(render('', local).outline);
    expect(precise.outline).not.toEqual(fallback.outline);
    expect(precise.labels).toEqual([cc]);
    expect(precise.pin[0]).toBeCloseTo(100);
    expect(precise.pin[1]).toBeCloseTo(100);
  });
}

test('only confirmed stations with a known location receive a pin, including real zero coordinates', () => {
  expect(render('CN', [0, 0]).outline).toEqual(render('', [0, 0]).outline);
  expect(render('CN', [0, 0]).pin).toBeDefined();
  for (const screen of [render('ZZ'), render('AQ'), render('RU', null, { searching: true }),
    render('CN', null, { stationId: '' })]) {
    expect(screen.pin).toBeUndefined();
    expect(screen.labels).toEqual([]);
  }
});
