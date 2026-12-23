import { expect, test } from 'bun:test';
import { GlobeCamera } from '../src/globe-camera';
import { computeGlobeLayout, resolveGlobeTheme } from '../src/globe-chrome';
import { flagEmoji, locateAt } from '../src/globe-geo';
import { drawShuffleGlobe } from '../src/shuffle-globe';
import { getTheme } from '../src/theme';
import type { Ctx2D } from '../src/types';

function render(
  cc: string,
  location?: [number, number] | null,
  { searching = false, aiming = false, stationId = 'station', dark = false, still = true, time = 0, cause = 'mount', theme = 'jewel', size = 200 } = {},
) {
  const glyphs: [string, number, number, unknown][] = [];
  const labels: string[] = [];
  const circles: [number, number, number][] = [];
  const fills = new Map<unknown, [number, number][]>();
  const strokes: unknown[] = [];
  let path: [number, number][] = [];

  const ctx: Ctx2D = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save() {},
    clip() {},
    restore() {},
    clearRect() {},
    fillRect() {},
    beginPath() {
      path = [];
    },
    closePath() {},
    translate() {},
    rotate() {},
    scale() {},
    moveTo(x, y) {
      path.push([x, y]);
    },
    lineTo(x, y) {
      path.push([x, y]);
    },
    stroke() {
      strokes.push(this.strokeStyle);
    },
    fill() {
      fills.set(this.fillStyle, path);
    },
    arc(x, y, radius) {
      circles.push([x, y, radius]);
    },
    roundRect() {},
    measureText: (s) => ({ width: s.length * 7 }),
    fillText(s, x, y) {
      if (theme === 'matrix' && s.length === 1) {
        glyphs.push([s, x, y, this.fillStyle]);
        return;
      }
      if (!/^(LON|LAT|180|0°|\d+[EWNS]?|\d+\.\d°[NS]\s*·\s*\d+\.\d°[EW])$/.test(s)) labels.push(s);
    },
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} }),
  };

  const [lat, lon] = location ?? [0, 0];
  const moving = drawShuffleGlobe(
    [searching, stationId, lat, lon, !!location, cc, still, dark, 0, 0, false, 0, 0, 0, aiming, theme],
    ctx,
    { width: size, height: size, time, cause },
  );
  return { moving, glyphs, labels, circles, fills, strokes, land: fills.get(dark ? '#5c785c' : '#8eb173') };
}

for (const [cc, capital, local] of [
  ['RU', [55.752, 37.618], [59.93, 30.34]],
  ['CN', [39.907, 116.397], [38.87, 115.48]],
  ['US', [38.895, -77.036], [27.97, -82.43]],
  ['MX', [19.428, -99.128], [28.4, -106.87]],
] as const) {
  test(`${cc} orients to the capital without inventing a station pin`, () => {
    const fallback = render(cc);
    expect(fallback.labels).toEqual([`${flagEmoji(cc)} ${cc}`]);
    expect(fallback.strokes.includes('#fff8ee')).toBe(false);
    expect(fallback.land).toEqual(render(cc, [...capital]).land);
    const precise = render(cc, [...local]);
    expect(precise.land).toEqual(render('', [...local]).land);
    expect(precise.land).not.toEqual(fallback.land);
    const pin = precise.circles.find(([, , r]) => r === 4 || r === 6);
    expect(pin).toBeDefined();
  });
}

test('all four globe themes resolve and render without throwing', () => {
  expect(resolveGlobeTheme('invalid')).toBe('soyuz');
  expect(resolveGlobeTheme('pure')).toBe('soyuz');
  for (const theme of ['jewel', 'soyuz', 'field', 'matrix'] as const) {
    expect(resolveGlobeTheme(theme)).toBe(theme);
    const out = render('JP', [35.68, 139.77], { theme });
    if (theme === 'matrix') {
      expect(out.glyphs.length).toBeGreaterThan(20);
    } else {
      expect(out.labels).toContain(`${flagEmoji('JP')} JP`);
    }
  }
});

test('Soyuz aligns the two drums with the sight across screen sizes', () => {
  for (const [width, height] of [[320, 344], [390, 540], [520, 360]]) {
    const layout = computeGlobeLayout(width, height, 'soyuz')!;
    expect(layout.lonX + layout.lonW / 2).toBeCloseTo(layout.cx);
    expect(layout.latY + layout.latH / 2).toBeCloseTo(layout.cy);
    expect(layout.lonY + layout.lonH).toBeLessThan(layout.cy - layout.r);
    expect(layout.latX + layout.latW).toBeLessThan(layout.cx - layout.r);
  }
});

test('Soyuz follows the station and distinguishes an exact pin from a country fallback', () => {
  const options = { theme: 'soyuz', size: 390 };
  const station = render('AE', [24.45, 54.4], options);
  expect(station.labels).toContain('ПРИЁМ');
  expect(station.labels).toContain('ДОЛГ.');
  expect(station.labels).toContain('ШИР.');
  expect(station.labels).toContain('ВИТКИ');
  expect(station.labels).toContain('ПЕРИОД');
  expect(station.labels).toContain('МИН');
  expect(station.labels).toContain('УГОЛ');
  expect(station.labels).not.toContain('LON IND.');
  expect(station.labels).not.toContain('REVOLUTIONS');
  expect(station.labels).not.toContain('PERIOD');
  expect(station.labels).not.toContain('ANGLE');
  expect(station.labels).not.toContain('MIN');
  expect(station.labels).toContain('40°E');
  expect(station.labels).toContain('60°E');
  expect(station.labels.join(' ')).toContain('UNITED ARAB EMIRATES');
  expect(station.strokes).toContain('#d76d36');
  const fallback = render('JP', null, options);
  expect(fallback.labels).toContain('JAPAN');
  expect(fallback.strokes).not.toContain('#d76d36');
  const scanning = render('JP', null, { ...options, searching: true });
  expect(scanning.labels).toContain('ПОИСК');
  expect(scanning.labels).not.toContain('ПРИЁМ');
  expect(scanning.labels).not.toContain('TUNING');
});

test('getTheme returns distinct palettes for all 4 themes and keeps matrix always dark', () => {
  const jewelLight = getTheme('jewel', 'light');
  const jewelDark = getTheme('jewel', 'dark');
  const soyuzLight = getTheme('soyuz', 'light');
  const fieldLight = getTheme('field', 'light');
  const matrixLight = getTheme('matrix', 'light');
  const matrixDark = getTheme('matrix', 'dark');

  expect(jewelLight.dark).toBe(false);
  expect(jewelDark.dark).toBe(true);
  expect(jewelLight.paper).toBe('#FAFBFD');
  expect(jewelLight.borderWidth).toBe(0);
  expect(jewelLight.playOutline).toBe(false);

  expect(soyuzLight.dark).toBe(false);
  expect(soyuzLight.paper).toBe('#E9EDE7');
  expect(soyuzLight.brand).toBe('#E6994A');
  expect(soyuzLight.brandInk).toBe('#1F2421');
  expect(soyuzLight.radiusPlay).toBe(18);
  expect(soyuzLight.radiusButton).toBe(6);
  expect(soyuzLight.borderWidth).toBe(1);
  expect(soyuzLight.paper).not.toBe(jewelLight.paper);

  expect(fieldLight.dark).toBe(false);
  expect(fieldLight.playOutline).toBe(true);
  expect(fieldLight.borderWidth).toBe(1);
  expect(fieldLight.paper).not.toBe(soyuzLight.paper);

  expect(matrixLight.dark).toBe(true);
  expect(matrixLight.paper).toBe('#020805');
  expect(matrixLight.ink).toBe('#5BFF8C');
  expect(matrixLight.brand).toBe('#1DF266');
  expect(matrixLight.playBorderless).toBe(true);
  expect(matrixLight.radiusButton).toBe(12);
  expect(matrixLight).toEqual(matrixDark);

  // Legacy 'pure' gracefully falls back to soyuz.
  expect(getTheme('pure', 'light').id).toBe('soyuz');
});

test('searching, zero coordinates, and locateAt work properly', () => {
  expect(render('CN', [0, 0]).strokes.includes('#fff8ee')).toBe(true);
  const sweeping = render('RU', null, { searching: true });
  expect(sweeping.strokes.includes('#fff8ee')).toBe(false);
  expect(sweeping.labels.length).toBe(1);
  expect(locateAt(35.68, 139.77).cc).toBe('JP');
  expect(locateAt(51.51, -0.13).cc).toBe('GB');

  const cam = new GlobeCamera();
  cam.update({
    time: 0, radius: 100, mounted: true, searching: false, aiming: false, still: true,
    stationId: 'a', destination: [35.68, 139.77], dragX: 0, dragY: 0, held: false, release: 0, vx: 0, vy: 0,
  });
  expect(cam.latitude).toBeCloseTo(35.68, 1);
  expect(cam.longitude).toBeCloseTo(139.77, 1);
});
