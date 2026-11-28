import type { Ctx2D, Frame, SurfaceMap } from './app.contract.d.ts';
import locations from './assets/globe-locations.json';
import atlas from './assets/country-atlas.json';
import terrain from './assets/globe-terrain.json';
import { GlobeCamera } from './globe-camera';

const rad = Math.PI / 180;
type Vector = [number, number, number];
type Bounds = { left: number; right: number; top: number; bottom: number };
// Both renderers use the same administrative seats and territory-only camera targets.
type Locations = Partial<Record<string, readonly number[]>>;
const capitalCoordinates: Locations = locations.capitals;
const countryViews: Locations = locations.views;
const countryShapes: Record<string, { fill: number[][]; outline: number[] }> = atlas.countries;

function sphere(lon: number, lat: number): Vector {
  const parallel = Math.cos(lat * rad);
  return [parallel * Math.cos(lon * rad), parallel * Math.sin(lon * rad), Math.sin(lat * rad)];
}

function path(points: Vector[]) {
  const low = [1, 1, 1], high = [-1, -1, -1];
  for (const p of points) {
    for (let axis = 0; axis < 3; axis++) {
      low[axis] = Math.min(low[axis], p[axis]);
      high[axis] = Math.max(high[axis], p[axis]);
    }
  }
  return { points, low, high };
}
type Path = ReturnType<typeof path>;

// Natural Earth 5.1.1, public domain, 1:50m Admin 0 countries. Shared borders
// were simplified together; fills are split into 45° tiles for horizon clipping.
// Atlas coordinates are integer hundredths of a degree.
function decode(numbers: number[]) {
  const points: Vector[] = [];
  for (let i = 0; i < numbers.length; i += 2) points.push(sphere(numbers[i] / 100, numbers[i + 1] / 100));
  return path(points);
}

function createGeometry() {
  const arcs = atlas.arcs.map(decode);
  const grid: Path[] = [];
  for (let lon = -180; lon < 180; lon += 45) {
    grid.push(path(Array.from({ length: 31 }, (_, i) => sphere(lon, i * 6 - 90))));
  }
  for (const lat of [-45, 0, 45]) {
    grid.push(path(Array.from({ length: 61 }, (_, i) => sphere(i * 6 - 180, lat))));
  }
  const surface = terrain.layers.map(layer => ({ light: layer.light, dark: layer.dark, paths: layer.rings.map(decode) }));
  return { surface, land: atlas.land.map(decode), arcs, borders: atlas.borders.map(i => arcs[i]), grid };
}

let geometry: ReturnType<typeof createGeometry> | undefined;
let selectedCode = '';
let selectedFill: Path[] = [];
const camera = new GlobeCamera();
const light = { ocean: '#195b85', land: '#87a06a', border: 'rgba(58,72,58,.42)', active: 'rgba(255,150,91,.12)', edge: '#bf8558', pin: '#ff845d', shadow: 'rgba(7,37,67,.43)' };
const night = { ocean: '#194661', land: '#819367', border: 'rgba(53,67,62,.47)', active: 'rgba(255,168,113,.13)', edge: '#d5a173', pin: '#ff9973', shadow: 'rgba(6,28,48,.43)' };

export function drawShuffleGlobe(
  [searching, stationId, stationLat, stationLon, precise, cc, country, still, dark]: SurfaceMap['shuffleGlobe'],
  ctx: Ctx2D, frame: Frame): boolean {
  const { width, height } = frame;
  const cx = width / 2, cy = height / 2, r = Math.min(cx, cy) - 9;
  if (r <= 0) return false;
  const marker = precise ? [stationLat, stationLon] : capitalCoordinates[cc];
  const moving = camera.update({ time: frame.time, radius: r,
    mounted: frame.cause === 'mount', searching, still, stationId, destination: marker ?? countryViews[cc],
    dragX: 0, dragY: 0, held: false, release: 0, vx: 0, vy: 0 });
  const code = !searching && stationId ? cc : '';
  const shape = countryShapes[code];
  if (code !== selectedCode) {
    selectedCode = code;
    selectedFill = shape ? shape.fill.map(decode) : [];
  }
  const { surface, land, arcs, borders, grid } = geometry ??= createGeometry();
  const palette = dark ? night : light;
  const sl = Math.sin(camera.longitude * rad), cl = Math.cos(camera.longitude * rad);
  const sp = Math.sin(camera.latitude * rad), cp = Math.cos(camera.latitude * rad);
  const nx = cp * cl, ny = cp * sl, nz = sp;
  let x = 0, y = 0, depth = 0;
  function project(p: Vector) {
    const forward = p[0] * cl + p[1] * sl;
    depth = forward * cp + p[2] * sp;
    x = p[1] * cl - p[0] * sl;
    y = forward * sp - p[2] * cp;
  }

  let px = cx, py = cy, front = true;
  if (marker) {
    project(sphere(marker[1], marker[0]));
    px += x * r; py += y * r; front = depth > 0;
  }
  let localBounds: Bounds | undefined;
  let nearest = Infinity;

  function trace({ points, low, high }: Path, fill: boolean, measure = false) {
    if (nx * (nx < 0 ? low[0] : high[0]) + ny * (ny < 0 ? low[1] : high[1]) + nz * (nz < 0 ? low[2] : high[2]) < 0) return;
    // A tile entirely behind the limb must never paint the circumference.
    if (fill && !points.some(p => p[0] * nx + p[1] * ny + p[2] * nz > 0)) return;
    let pen = false, left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const point of points) {
      project(point);
      if (!fill && depth <= 0) { pen = false; continue; }
      const k = depth < 0 ? r / (Math.hypot(x, y) || 1) : r;
      const sx = cx + x * k, sy = cy + y * k;
      if (pen) ctx.lineTo(sx, sy);
      else ctx.moveTo(sx, sy);
      pen = true;
      if (measure && depth > 0) {
        left = Math.min(left, sx); right = Math.max(right, sx);
        top = Math.min(top, sy); bottom = Math.max(bottom, sy);
      }
    }
    if (fill) ctx.closePath();
    if (measure && right > left && bottom > top) {
      const distance = Math.hypot(Math.max(left - px, 0, px - right), Math.max(top - py, 0, py - bottom));
      if (distance < nearest) {
        nearest = distance;
        localBounds = { left, right, top, bottom };
      }
    }
  }

  function disc() {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  }
  function stroke(paths: Path[], color: string, weight: number) {
    ctx.beginPath();
    for (const p of paths) trace(p, false);
    ctx.strokeStyle = color; ctx.lineWidth = weight; ctx.stroke();
  }

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.ocean;
  disc();
  stroke(grid, 'rgba(174,216,234,.10)', 0.55);
  ctx.beginPath();
  for (const p of land) trace(p, true);
  ctx.fillStyle = palette.land; ctx.fill();
  ctx.save(); ctx.clip();
  for (const layer of surface) {
    ctx.beginPath();
    for (const p of layer.paths) trace(p, true);
    ctx.fillStyle = dark ? layer.dark : layer.light; ctx.fill();
  }
  ctx.restore();
  if (shape) {
    ctx.beginPath();
    for (const p of selectedFill) trace(p, true, true);
    ctx.fillStyle = palette.active; ctx.fill();
  }
  stroke(borders, palette.border, 0.65);
  if (shape) {
    ctx.beginPath();
    for (const i of shape.outline) trace(arcs[i], false);
    ctx.strokeStyle = palette.edge; ctx.lineWidth = 1.15; ctx.stroke();
  }
  // A fixed, broad upper-left light. Only the map moves through this gradient.
  const shade = ctx.createRadialGradient(cx - r * .42, cy - r * .44, 0, cx - r * .42, cy - r * .44, r * 1.55);
  shade.addColorStop(0, dark ? 'rgba(116,191,217,.27)' : 'rgba(142,210,232,.25)');
  shade.addColorStop(.55, 'rgba(36,83,114,0)');
  shade.addColorStop(1, palette.shadow);
  ctx.fillStyle = shade; disc();

  if (stationId && !searching && front && camera.pinOpacity > 0) {
    ctx.globalAlpha = camera.pinOpacity;
    const bounds = localBounds as Bounds | undefined;
    const small = !bounds || Math.max(bounds.right - bounds.left, bounds.bottom - bounds.top) < 12;
    if (marker && (precise || small)) {
      ctx.beginPath();
      ctx.arc(px, py, small ? 6 : 3.6, 0, Math.PI * 2);
      if (precise) { ctx.fillStyle = palette.pin; ctx.fill(); }
      ctx.strokeStyle = precise ? '#fff1dd' : palette.edge; ctx.lineWidth = 1.6; ctx.stroke();
      if (precise && small) {
        ctx.beginPath(); ctx.arc(px, py, 2, 0, Math.PI * 2);
        ctx.fillStyle = '#fff3df'; ctx.fill();
      }
    }
    const label = country || (marker ? cc : '');
    if (!moving && label && width > 32) {
      ctx.font = 'bold 13px sans-serif';
      const w = Math.min(width - 8, ctx.measureText(label).width + 18);
      const limit = (v: number, max: number) => Math.max(3, Math.min(max, v));
      const right = !bounds || width - bounds.right >= bounds.left;
      const edge = marker ? (right ? Math.max(px, bounds?.right ?? px) : Math.min(px, bounds?.left ?? px)) : cx;
      const gap = small ? 21 : 10;
      const tx = limit(right ? edge + gap : edge - gap - w, width - w - 3);
      const ty = limit(marker ? py - (small ? 29 : 21) : cy + r - 23, height - 25);
      if (marker && small) {
        ctx.beginPath(); ctx.moveTo(px + (right ? 6 : -6), py - 3); ctx.lineTo(right ? tx : tx + w, ty + 11);
        ctx.strokeStyle = dark ? '#fff0d1' : '#3c505b'; ctx.lineWidth = 1.1; ctx.stroke();
      }
      ctx.beginPath(); ctx.roundRect(tx, ty, w, 22, 11); ctx.fillStyle = '#193e56'; ctx.fill();
      ctx.fillStyle = '#fff6df'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, tx + w / 2, ty + 11, w - 8);
    }
    ctx.globalAlpha = 1;
  }
  return moving;
}
