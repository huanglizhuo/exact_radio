import type { Ctx2D, Frame, SurfaceMap } from './types';
import locations from '../assets/globe-locations.json';
import atlas from '../assets/country-atlas.json';
import terrain from '../assets/globe-terrain.json';
import { drawMatrixGlobe } from './matrix-globe';
import { GlobeCamera } from './globe-camera';
import { computeGlobeLayout, drawCoordPill, drawGlobeSurround } from './globe-chrome';
import { countryLabel, flagEmoji, locateQuick, warmGeo } from './globe-geo';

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

// Curated mid-latitude and tropical cloud wisps: [lon, lat, majorRadiusRatio, minorRadiusRatio, tiltRad, alpha].
const cloudWisps: readonly [number, number, number, number, number, number][] = [
  [-142, 34, 0.24, 0.085, -0.22, 0.20],
  [-92, 14, 0.22, 0.075, 0.12, 0.18],
  [-58, -18, 0.25, 0.085, 0.24, 0.19],
  [-36, 44, 0.26, 0.090, -0.28, 0.21],
  [8, -32, 0.24, 0.082, 0.20, 0.18],
  [28, 51, 0.21, 0.078, -0.20, 0.17],
  [54, 18, 0.20, 0.072, 0.10, 0.16],
  [86, -24, 0.26, 0.088, 0.26, 0.20],
  [118, 34, 0.23, 0.082, -0.22, 0.19],
  [162, -36, 0.25, 0.086, 0.18, 0.19],
];

function createGeometry() {
  const arcs = atlas.arcs.map(decode);
  const grid: Path[] = [];
  // Stop meridians at ±75° so they never pinch into a harsh polar spiderweb.
  for (let lon = -180; lon < 180; lon += 45) {
    grid.push(path(Array.from({ length: 26 }, (_, i) => sphere(lon, i * 6 - 75))));
  }
  for (const lat of [-60, -30, 0, 30, 60]) {
    grid.push(path(Array.from({ length: 61 }, (_, i) => sphere(i * 6 - 180, lat))));
  }
  const surface = terrain.layers.map(layer => ({ light: layer.light, dark: layer.dark, paths: layer.rings.map(decode) }));
  return { surface, land: atlas.land.map(decode), arcs, borders: atlas.borders.map(i => arcs[i]), grid };
}

let geometry: ReturnType<typeof createGeometry> | undefined;
let geoWarmed = false;
const countryFillCache = new Map<string, Path[]>();
let lastCameraMoving = false;
const camera = new GlobeCamera();

function getCountryFill(code: string): Path[] {
  if (!code) return [];
  let cached = countryFillCache.get(code);
  if (!cached) {
    const shape = countryShapes[code];
    cached = shape ? shape.fill.map(decode) : [];
    countryFillCache.set(code, cached);
  }
  return cached;
}

export function getGlobeAim() {
  return { lat: camera.latitude, lon: camera.longitude, moving: lastCameraMoving };
}

const light = {
  oceanHighlight: '#2b8ac0',
  oceanMid: '#1c6da2',
  oceanDeep: '#104a78',
  oceanLimb: '#0b3256',
  shelfOuter: 'rgba(84,206,232,.15)',
  shelfInner: 'rgba(134,228,244,.22)',
  land: '#8eb173',
  terrainAlpha: 0.64,
  border: 'rgba(42,66,54,.26)',
  grid: 'rgba(204,238,252,.09)',
  active: 'rgba(255,140,76,.19)',
  edgeGlow: 'rgba(255,136,70,.32)',
  edge: '#e3773f',
  accent: '#e85d33',
  reticle: '#22c55e',
  reticleRgb: '34,197,94',
  pulseRgb: '255,132,93',
  cloudRgb: '255,255,255',
  cloudScale: 1.0,
  pillBg: 'rgba(18,48,68,.86)',
  pillBorder: 'rgba(220,242,255,.36)',
  pillShadow: 'rgba(10,34,54,.24)',
  pillText: '#f7fbff',
  leader: 'rgba(24,54,74,.78)',
};

const night = {
  oceanHighlight: '#1f5e84',
  oceanMid: '#144464',
  oceanDeep: '#0b2c46',
  oceanLimb: '#061a2e',
  shelfOuter: 'rgba(64,166,198,.13)',
  shelfInner: 'rgba(98,192,216,.18)',
  land: '#5c785c',
  terrainAlpha: 0.56,
  border: 'rgba(28,48,46,.34)',
  grid: 'rgba(160,214,242,.08)',
  active: 'rgba(255,164,106,.21)',
  edgeGlow: 'rgba(255,164,106,.34)',
  edge: '#f2a46e',
  accent: '#ff8a5c',
  reticle: '#34d399',
  reticleRgb: '52,211,153',
  pulseRgb: '255,153,115',
  cloudRgb: '210,234,252',
  cloudScale: 0.72,
  pillBg: 'rgba(12,32,48,.90)',
  pillBorder: 'rgba(176,220,246,.30)',
  pillShadow: 'rgba(2,10,20,.42)',
  pillText: '#f4faff',
  leader: 'rgba(244,234,214,.82)',
};

export function drawShuffleGlobe(
  [searching, stationId, stationLat, stationLon, precise, cc, still, dark,
    dragX = 0, dragY = 0, held = false, release = 0, vx = 0, vy = 0, aiming = false, theme, texture]: SurfaceMap['shuffleGlobe'],
  ctx: Ctx2D, frame: Frame): boolean {
  const { width, height } = frame;
  const layout = computeGlobeLayout(width, height, theme);
  if (!layout) return false;
  const { mode, cx, cy, r } = layout;

  const marker = precise ? [stationLat, stationLon] : capitalCoordinates[cc];
  const cameraMoving = camera.update({ time: frame.time, radius: r,
    mounted: frame.cause === 'mount', searching, aiming, still, stationId, destination: marker ?? countryViews[cc],
    dragX, dragY, held, release, vx, vy });
  lastCameraMoving = cameraMoving || held;
  const navigating = aiming || searching;
  const code = !navigating && stationId ? cc : '';
  const shape = countryShapes[code];
  const selectedFill = shape && mode !== 'soyuz' ? getCountryFill(code) : [];
  if (!geoWarmed) {
    geoWarmed = true;
    warmGeo();
  }
  const aimHit = navigating ? locateQuick(camera.latitude, camera.longitude) : undefined;
  const previewCode = aimHit?.exact ? aimHit.cc : '';
  const previewShape = previewCode ? countryShapes[previewCode] : undefined;
  const hoverFill = previewShape ? getCountryFill(previewCode) : [];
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

  function disc(radius = r) {
    ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.fill();
  }
  function stroke(paths: Path[], color: string, weight: number) {
    ctx.beginPath();
    for (const p of paths) trace(p, false);
    ctx.strokeStyle = color; ctx.lineWidth = weight; ctx.stroke();
  }

  ctx.clearRect(0, 0, width, height);

  // 1 & 2. Theme-specific instrument surround, drums, and bezel.
  drawGlobeSurround(ctx, layout, {
    longitude: camera.longitude,
    latitude: camera.latitude,
    dark,
    accent: palette.accent,
    navigating,
    scale: frame.scale,
  });

  // Clip all globe interior layers to a crisp sphere silhouette.
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();

  if (mode === 'matrix') {
    drawMatrixGlobe(ctx, cx, cy, r, sl, cl, sp, cp, still ? 0 : frame.time);
  } else if (mode === 'soyuz' && texture && ctx.drawImage) {
    // Reuse a lower-resolution buffer during motion and sharpen once the globe settles.
    const size = Math.min(cameraMoving || held ? 288 : 768, Math.ceil(2 * r * (frame.scale ?? 1)));
    ctx.drawImage(texture(camera.longitude, camera.latitude, size), cx - r, cy - r, 2 * r, 2 * r);
    stroke(grid, 'rgba(218,245,250,.18)', 0.45);
    if (dark) {
      ctx.fillStyle = 'rgba(5,24,38,.38)';
      disc();
    }
  } else {
    // 3. Rich spherical ocean gradient + water-only specular sunlight glint.
    const oceanGrad = ctx.createRadialGradient(cx - r * 0.34, cy - r * 0.36, r * 0.04, cx, cy, r * 1.18);
    oceanGrad.addColorStop(0, palette.oceanHighlight);
    oceanGrad.addColorStop(0.45, palette.oceanMid);
    oceanGrad.addColorStop(0.82, palette.oceanDeep);
    oceanGrad.addColorStop(1, palette.oceanLimb);
    ctx.fillStyle = oceanGrad;
    disc();

    const specular = ctx.createRadialGradient(cx - r * 0.36, cy - r * 0.38, 0, cx - r * 0.36, cy - r * 0.38, r * 0.68);
    specular.addColorStop(0, dark ? 'rgba(134,210,244,.22)' : 'rgba(202,242,255,.36)');
    specular.addColorStop(0.45, dark ? 'rgba(98,178,222,.06)' : 'rgba(158,224,250,.11)');
    specular.addColorStop(1, 'rgba(158,224,250,0)');
    ctx.fillStyle = specular;
    disc();

    // 4. Restrained graticule lines.
    stroke(grid, palette.grid, 0.5);

    // 5. Land path: soft turquoise coastal shelf glow + land + softened biomes (single trace, bevel join).
    ctx.beginPath();
    for (const p of land) trace(p, true);
    ctx.lineJoin = 'bevel';
    ctx.strokeStyle = palette.shelfOuter; ctx.lineWidth = Math.max(4, r * 0.062); ctx.stroke();
    ctx.strokeStyle = palette.shelfInner; ctx.lineWidth = Math.max(2, r * 0.026); ctx.stroke();
    ctx.fillStyle = palette.land; ctx.fill();

    ctx.save();
    ctx.clip();
    ctx.globalAlpha = palette.terrainAlpha;
    for (const layer of surface) {
      ctx.beginPath();
      for (const p of layer.paths) trace(p, true);
      ctx.fillStyle = dark ? layer.dark : layer.light; ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // 6. Selected country fill + live aim preview highlight + subtle borders.
  if (shape && mode !== 'soyuz') {
    ctx.beginPath();
    for (const p of selectedFill) trace(p, true, true);
    ctx.fillStyle = mode === 'matrix' ? 'rgba(120,255,177,.10)' : palette.active; ctx.fill();
  }
  if (previewShape) {
    ctx.beginPath();
    for (const p of hoverFill) trace(p, true);
    ctx.fillStyle = mode === 'matrix' ? 'rgba(120,255,177,.10)' : dark ? 'rgba(255,180,126,.16)' : 'rgba(255,148,86,.15)'; ctx.fill();
  }
  if (mode !== 'matrix') stroke(borders, mode === 'soyuz' ? 'rgba(43,47,27,.48)' : palette.border, 0.55);
  if (shape && mode !== 'soyuz') {
    ctx.beginPath();
    for (const i of shape.outline) trace(arcs[i], false);
    ctx.strokeStyle = mode === 'matrix' ? 'rgba(85,212,134,.20)' : palette.edgeGlow; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.strokeStyle = mode === 'matrix' ? '#8febb0' : palette.edge; ctx.lineWidth = 1.15; ctx.stroke();
  }
  if (previewShape) {
    ctx.beginPath();
    for (const i of previewShape.outline) trace(arcs[i], false);
    ctx.strokeStyle = mode === 'matrix' ? '#8febb0' : dark ? 'rgba(255,214,174,.55)' : 'rgba(255,244,230,.75)'; ctx.lineWidth = 1.25; ctx.stroke();
  }

  if (mode === 'soyuz') {
    const lens = ctx.createRadialGradient(cx - r * 0.32, cy - r * 0.4, 0, cx, cy, r);
    lens.addColorStop(0, 'rgba(255,249,225,.2)');
    lens.addColorStop(0.44, 'rgba(245,253,255,0)');
    lens.addColorStop(0.88, 'rgba(6,34,47,.28)');
    lens.addColorStop(0.975, 'rgba(4,25,42,.52)');
    lens.addColorStop(1, 'rgba(130,195,235,.2)');
    ctx.fillStyle = lens;
    disc();
    const glint = ctx.createRadialGradient(cx - r * 0.56, cy - r * 0.64, 0, cx - r * 0.56, cy - r * 0.64, r * 0.74);
    glint.addColorStop(0, 'rgba(225,246,255,.52)');
    glint.addColorStop(1, 'rgba(232,250,255,0)');
    ctx.fillStyle = glint;
    disc();
  } else if (mode !== 'matrix') {
    // 7. Subtle high-altitude drifting cloud wisps with spherical foreshortening.
    const cloudDrift = still ? 0 : (frame.time / 1000) * 1.15;
    const cloudAltitude = r * 1.008;
    for (const [clon, clat, rxRatio, ryRatio, tilt, baseAlpha] of cloudWisps) {
      project(sphere(clon + cloudDrift, clat));
      if (depth <= 0.06) continue;
      const sx = cx + x * cloudAltitude;
      const sy = cy + y * cloudAltitude;
      const limbFade = Math.min(1, (depth - 0.06) / 0.42);
      const alpha = baseAlpha * palette.cloudScale * limbFade;
      const radAngle = Math.atan2(y, x);
      const rx = rxRatio * r;
      const ry = ryRatio * r;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(radAngle);
      ctx.scale(Math.max(0.28, depth), 1);
      ctx.rotate(tilt - radAngle);
      ctx.scale(1, ry / rx);
      const puff = ctx.createRadialGradient(0, 0, rx * 0.06, 0, 0, rx);
      puff.addColorStop(0, `rgba(${palette.cloudRgb},${alpha.toFixed(3)})`);
      puff.addColorStop(0.55, `rgba(${palette.cloudRgb},${(alpha * 0.42).toFixed(3)})`);
      puff.addColorStop(1, `rgba(${palette.cloudRgb},0)`);
      ctx.fillStyle = puff;
      ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // 8. Sculptural 3D spherical lighting + subtle domed glass reflection.
    const fresnel = ctx.createRadialGradient(cx + r * 0.05, cy + r * 0.05, r * 0.70, cx, cy, r);
    fresnel.addColorStop(0, 'rgba(140,218,252,0)');
    fresnel.addColorStop(0.55, dark ? 'rgba(84,174,228,.14)' : 'rgba(132,212,248,.16)');
    fresnel.addColorStop(0.86, dark ? 'rgba(116,204,248,.34)' : 'rgba(182,234,255,.42)');
    fresnel.addColorStop(1, dark ? 'rgba(156,226,255,.48)' : 'rgba(232,250,255,.62)');
    ctx.fillStyle = fresnel;
    disc();

    const shade = ctx.createRadialGradient(cx - r * 0.40, cy - r * 0.42, 0, cx - r * 0.40, cy - r * 0.42, r * 1.54);
    shade.addColorStop(0, dark ? 'rgba(148,212,244,.18)' : 'rgba(255,252,240,.22)');
    shade.addColorStop(0.42, 'rgba(36,83,114,0)');
    shade.addColorStop(0.78, dark ? 'rgba(6,24,44,.34)' : 'rgba(12,48,84,.24)');
    shade.addColorStop(1, dark ? 'rgba(3,14,28,.60)' : 'rgba(7,30,58,.50)');
    ctx.fillStyle = shade;
    disc();

    // Subtle upper-left domed glass specular highlight.
    const domeSheen = ctx.createRadialGradient(cx - r * 0.38, cy - r * 0.44, r * 0.02, cx - r * 0.34, cy - r * 0.40, r * 0.56);
    domeSheen.addColorStop(0, dark ? 'rgba(230,245,255,.22)' : 'rgba(255,255,255,.32)');
    domeSheen.addColorStop(0.48, dark ? 'rgba(210,236,255,.05)' : 'rgba(255,255,255,.08)');
    domeSheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = domeSheen;
    disc();
  }

  // Calm emerald-green radio signal reticle ring while dragging / locking (non-sniper).
  const activeLock = aiming && !cameraMoving && !held;
  if (mode === 'soyuz') {
    drawSoyuzSight(ctx, cx, cy, r, dark);
  } else if (navigating && aimHit) {
    const retR = activeLock ? r * 0.08 : r * 0.105;
    const retColor = activeLock ? palette.reticle : `rgba(${palette.reticleRgb},.92)`;
    const retLine = `rgba(${palette.reticleRgb},.28)`;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy); ctx.lineTo(cx - retR * 1.15, cy);
    ctx.moveTo(cx + retR * 1.15, cy); ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy - retR * 1.15);
    ctx.moveTo(cx, cy + retR * 1.15); ctx.lineTo(cx, cy + r);
    ctx.strokeStyle = retLine; ctx.lineWidth = 0.85; ctx.stroke();

    ctx.beginPath(); ctx.arc(cx, cy, retR, 0, Math.PI * 2);
    ctx.strokeStyle = retColor; ctx.lineWidth = activeLock ? 2.8 : 2.3; ctx.stroke();

    if (activeLock && !still) {
      const phase = ((frame.time / 1000) / 1.15) % 1;
      const eased = 1 - (1 - phase) * (1 - phase);
      ctx.beginPath();
      ctx.arc(cx, cy, retR + eased * 14, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${palette.reticleRgb},${((1 - phase) * 0.55).toFixed(3)})`;
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }
  } else {
    // Extremely faint ambient etched lens hairlines on the glass dome at rest.
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.10, 0, Math.PI * 2);
    ctx.strokeStyle = dark ? 'rgba(220,240,255,.12)' : 'rgba(255,255,255,.16)';
    ctx.lineWidth = 0.65;
    ctx.stroke();
  }

  ctx.restore(); // End sphere clip.

  // 8b. Transient coordinate pill for Pure (above globe) & Field (below globe) while dragging/aiming.
  if (navigating && width > 96) {
    if (mode === 'matrix') {
      drawCoordPill(ctx, cx, Math.max(4, cy - r - 25), camera.latitude, camera.longitude, dark);
    } else if (mode === 'field') {
      drawCoordPill(ctx, cx, Math.min(height - 24, cy + r + 8), camera.latitude, camera.longitude, dark);
    }
  }

  const showStation = Boolean(stationId && !navigating && front && camera.pinOpacity > 0);
  const bounds = localBounds as Bounds | undefined;
  const small = !bounds || Math.max(bounds.right - bounds.left, bounds.bottom - bounds.top) < 10;
  if (mode === 'soyuz') {
    const badge = navigating ? aimHit?.cc : showStation && !cameraMoving ? cc : '';
    if (badge && /^[A-Z]{2}$/.test(badge) && width > 96) {
      drawSoyuzBadge(ctx, cx, cy, r, badge);
    }
    if (navigating || (showStation && precise)) {
      ctx.beginPath();
      const x = navigating ? cx : px, y = navigating ? cy : py;
      for (const ratio of [0.039, 0.054]) {
        ctx.moveTo(x + r * ratio, y);
        ctx.arc(x, y, r * ratio, 0, 2 * Math.PI);
      }
      ctx.lineWidth = r * 0.009;
      ctx.strokeStyle = navigating ? '#ffb553' : '#d76d36';
      ctx.stroke();
    }
    return cameraMoving;
  }
  if (showStation) {
    ctx.globalAlpha = camera.pinOpacity;
    if (marker && (precise || small)) {
      // Leave only the locator ring on the final frame.
      if (cameraMoving && !still) {
        const cycle = 2.4;
        for (let k = 0; k < 2; k++) {
          const phase = ((frame.time / 1000) / cycle + k * 0.5) % 1;
          const eased = 1 - (1 - phase) * (1 - phase);
          const pulseR = (small ? 6 : 4.5) + eased * 15;
          const pulseAlpha = (1 - phase) * (1 - phase) * 0.48;
          ctx.beginPath();
          ctx.arc(px, py, pulseR, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${palette.pulseRgb},${pulseAlpha.toFixed(3)})`;
          ctx.lineWidth = 1.3 - eased * 0.7;
          ctx.stroke();
        }
      }
      // Refined hollow instrument ring (no loud red filled ball).
      ctx.beginPath();
      ctx.arc(px, py, small ? 6 : 4, 0, Math.PI * 2);
      ctx.strokeStyle = precise ? '#fff8ee' : palette.edge;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  const badgeCode = navigating ? aimHit?.cc : cc;
  const showBadge = navigating ? width > 96 : showStation && !cameraMoving && Boolean(marker) && width > 32;
  if (showBadge && badgeCode && /^[A-Z]{2}$/.test(badgeCode)) {
    const label = `${flagEmoji(badgeCode)} ${badgeCode}`;
    const h = 23;
    ctx.font = '600 12.5px sans-serif';
    const w = Math.min(navigating ? r * 1.7 : width - 8, ctx.measureText(label).width + 20);
    let tx: number, ty: number;
    if (navigating) {
      tx = Math.max(cx - r + 4, Math.min(cx + r - w - 4, cx - w / 2));
      ty = Math.max(cy - r + 8, cy - r * 0.13 - h - 10);
    } else {
      const limit = (v: number, max: number) => Math.max(3, Math.min(max, v));
      const right = !bounds || width - bounds.right >= bounds.left;
      const edge = right ? Math.max(px, bounds?.right ?? px) : Math.min(px, bounds?.left ?? px);
      const gap = small ? 20 : 10;
      tx = limit(right ? edge + gap : edge - gap - w, width - w - 3);
      ty = limit(py - (small ? 29 : 21), height - h - 3);
      if (small) {
        ctx.beginPath(); ctx.moveTo(px + (right ? 6 : -6), py - 3); ctx.lineTo(right ? tx : tx + w, ty + h / 2);
        ctx.strokeStyle = palette.leader; ctx.lineWidth = 1.1; ctx.stroke();
      }
    }
    ctx.beginPath(); ctx.roundRect(tx, ty + 2, w, h, h / 2);
    ctx.fillStyle = palette.pillShadow; ctx.fill();
    ctx.beginPath(); ctx.roundRect(tx, ty, w, h, h / 2);
    ctx.fillStyle = palette.pillBg; ctx.fill();
    ctx.strokeStyle = palette.pillBorder; ctx.lineWidth = 0.85; ctx.stroke();
    ctx.fillStyle = palette.pillText; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, tx + w / 2, ty + h / 2, w - 10);
  }

  // Gestures and changed inputs draw on demand. Only camera motion needs another frame.
  return cameraMoving;
}

function drawSoyuzSight(ctx: Ctx2D, cx: number, cy: number, r: number, dark: boolean) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = dark ? 'rgba(210,235,220,.54)' : 'rgba(10,23,20,.56)';
  ctx.lineWidth = r * 0.006;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.425, 0, Math.PI * 2);
  for (let side = 0; side < 4; side++) {
    ctx.rotate(Math.PI / 2);
    ctx.moveTo(0, r * 0.065);
    ctx.lineTo(0, r);
    ctx.moveTo(r * 0.28, r * 0.28);
    ctx.lineTo(r * 0.32, r * 0.32);
    for (let i = 3; i <= 14; i++) {
      if (i === 7 || i === 8 || (i > 3 && i < 6)) continue;
      const length = r * (i % 2 === 0 ? 0.044 : 0.031);
      ctx.moveTo(-length, r * i / 16);
      ctx.lineTo(length, r * i / 16);
    }
  }
  ctx.stroke();
  ctx.restore();
}

function drawSoyuzBadge(ctx: Ctx2D, cx: number, cy: number, r: number, code: string) {
  const x = cx - 0.43 * r;
  const y = cy - 0.14 * r;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(x + 0.21 * r, y);
  ctx.strokeStyle = 'rgba(28,40,35,.78)';
  ctx.lineWidth = r * 0.007;
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(x - 0.225 * r, y - 0.081 * r, 0.45 * r, 0.162 * r, 0.081 * r);
  ctx.fillStyle = 'rgba(31,42,38,.88)';
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${0.101 * r}px sans-serif`;
  ctx.fillText(`${flagEmoji(code)} ${code}`, x, y + 0.005 * r, r * 0.35);

  const name = countryLabel(code, false).toUpperCase();
  if (name !== code && r >= 90) {
    const lines = [''];
    ctx.font = `600 ${r * 0.057}px sans-serif`;
    for (const word of name.split(' ')) {
      const candidate = (lines[lines.length - 1] + ' ' + word).trim();
      if (lines.length === 1 && lines[0] && ctx.measureText(candidate).width > r * 0.43) lines.push(word);
      else lines[lines.length - 1] = candidate;
    }
    lines.forEach((line, i) => {
      const baseline = cy + (i * 0.068 - 0.006) * r;
      ctx.lineJoin = 'round';
      ctx.lineWidth = r * 0.012;
      ctx.strokeStyle = 'rgba(255,255,245,.82)';
      ctx.strokeText?.(line, x, baseline, r * 0.49);
      ctx.fillStyle = '#202820';
      ctx.fillText(line, x, baseline, r * 0.49);
    });
  }
  ctx.restore();
}
