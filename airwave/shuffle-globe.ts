import type { Ctx2D, Frame, SurfaceMap } from './app.contract.d.ts';
import { capitalCoordinates } from './data/capital-coordinates';
import { countryViews, landRings } from './data/shuffle-map';

const rad = Math.PI / 180;
type Vector = [number, number, number];

function sphere(lon: number, lat: number): Vector {
  const parallel = Math.cos(lat * rad);
  return [parallel * Math.cos(lon * rad), parallel * Math.sin(lon * rad), Math.sin(lat * rad)];
}

function createGeometry() {
  const coast = landRings.map(ring => {
    const vertices: Vector[] = [];
    for (let i = 0; i < ring.length; i += 2) vertices.push(sphere(ring[i], ring[i + 1]));
    // A Cartesian box conservatively bounds every projected depth of this island.
    const low = [1, 1, 1], high = [-1, -1, -1];
    for (const point of vertices) {
      for (let axis = 0; axis < 3; axis++) {
        low[axis] = Math.min(low[axis], point[axis]);
        high[axis] = Math.max(high[axis], point[axis]);
      }
    }
    return { vertices, low, high };
  });
  const grid: Vector[][] = [];
  for (let lon = -180; lon < 180; lon += 45) {
    grid.push(Array.from({ length: 31 }, (_, i) => sphere(lon, i * 6 - 90)));
  }
  for (const lat of [-45, 0, 45]) {
    grid.push(Array.from({ length: 61 }, (_, i) => sphere(i * 6 - 180, lat)));
  }
  const gridPoint = new Float64Array(3);
  const coastOutline = new Float64Array(landRings.reduce((size, ring) => Math.max(size, ring.length / 2 * 3), 0));
  return { coast, grid, gridPoint, coastOutline };
}

let geometry: ReturnType<typeof createGeometry> | undefined;

// There is one dial. Keep its visible orientation when a second press interrupts a landing.
let longitude = 20, latitude = 18;
let previousTime = 0, approachAt = 0;
let fromLon = longitude, fromLat = latitude;
let previousStation = '', wasSearching = false;
let previousDragX = 0, previousDragY = 0, exploring = false;

export function drawShuffleGlobe(
  [searching, stationId, stationLat, stationLon, precise, cc, country, still, surfaceTime, dragX, dragY]: SurfaceMap['shuffleGlobe'],
  ctx: Ctx2D, frame: Frame): boolean {
  const { width, height } = frame;
  const time = surfaceTime >= 0 ? surfaceTime : frame.time;
  const mounted = frame.cause === 'mount';
  const marker = precise ? [stationLat, stationLon] : capitalCoordinates[cc];
  const destination = marker ?? countryViews[cc];
  const cx = width / 2, cy = height / 2, r = Math.min(cx, cy) - 9;
  if (r <= 0) return false;
  if (previousStation !== stationId || wasSearching !== searching) exploring = false;
  if (dragX !== previousDragX || dragY !== previousDragY) {
    // The gesture reports screen-space travel. Move the land with the finger.
    longitude -= (dragX - previousDragX) / (r * rad);
    latitude = Math.max(-89, Math.min(89, latitude + (dragY - previousDragY) / (r * rad)));
    previousDragX = dragX;
    previousDragY = dragY;
    exploring = true;
  }
  let moving = false;
  if (searching) {
    if (!still && wasSearching && !mounted) longitude += Math.min(80, Math.max(0, time - previousTime)) * 0.021;
    moving = !still;
  } else if (stationId && destination && !exploring) {
    if (mounted || wasSearching || previousStation !== stationId) {
      fromLon = longitude;
      fromLat = latitude;
      approachAt = time;
    }
    const [lat, lon] = destination;
    const delta = ((lon - fromLon) % 360 + 540) % 360 - 180;
    const duration = 1100 + Math.max(Math.abs(delta), Math.abs(lat - fromLat)) * 15;
    const progress = still || mounted ? 1 : Math.min(1, Math.max(0, (time - approachAt) / duration));
    const eased = progress * progress * (3 - 2 * progress);
    longitude = fromLon + delta * eased;
    latitude = fromLat + (lat - fromLat) * eased;
    moving = progress < 1 && (Math.abs(lon - longitude) > 0.002 || Math.abs(lat - latitude) > 0.002);
    if (!moving) {
      longitude = fromLon = lon;
      latitude = fromLat = lat;
    }
  }
  previousStation = stationId;
  wasSearching = searching;
  previousTime = time;

  const { coast, grid, gridPoint, coastOutline } = geometry ??= createGeometry();
  const sl = Math.sin(longitude * rad), cl = Math.cos(longitude * rad);
  const sp = Math.sin(latitude * rad), cp = Math.cos(latitude * rad);
  function project(point: Vector, out: Float64Array, offset = 0): void {
    const x = point[0], y = point[1], z = point[2];
    const forward = x * cl + y * sl;
    out[offset] = y * cl - x * sl;
    out[offset + 1] = forward * sp - z * cp;
    out[offset + 2] = forward * cp + z * sp;
  }

  ctx.clearRect(0, 0, width, height);
  const disc = (radius: number) => {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  ctx.fillStyle = '#237cbb';
  disc(r);
  ctx.beginPath();
  for (const line of grid) {
    let pen = false;
    for (const vertex of line) {
      project(vertex, gridPoint);
      const x = gridPoint[0], y = gridPoint[1], depth = gridPoint[2];
      if (depth > 0) {
        if (pen) ctx.lineTo(cx + x * r, cy + y * r);
        else ctx.moveTo(cx + x * r, cy + y * r);
      }
      pen = depth > 0;
    }
  }
  ctx.strokeStyle = 'rgba(210,235,251,0.32)';
  ctx.lineWidth = 0.7;
  ctx.stroke();
  ctx.beginPath();
  const nx = cp * cl, ny = cp * sl, nz = sp;
  for (const { vertices, low, high } of coast) {
    const maxDepth = nx * (nx < 0 ? low[0] : high[0])
      + ny * (ny < 0 ? low[1] : high[1]) + nz * (nz < 0 ? low[2] : high[2]);
    if (maxDepth < -1e-9) continue;
    let offset = 0;
    let visible = false;
    for (const vertex of vertices) {
      project(vertex, coastOutline, offset);
      visible ||= coastOutline[offset + 2] > 0;
      offset += 3;
    }
    if (!visible) continue;
    for (let i = 0; i < offset; i += 3) {
      const x = coastOutline[i], y = coastOutline[i + 1], depth = coastOutline[i + 2];
      const scale = depth < 0 ? r / (Math.hypot(x, y) || 1) : r;
      if (i === 0) ctx.moveTo(cx + x * scale, cy + y * scale);
      else ctx.lineTo(cx + x * scale, cy + y * scale);
    }
    ctx.closePath();
  }
  ctx.fillStyle = '#f4d39a';
  ctx.fill();
  const shade = ctx.createRadialGradient(cx - r * 0.22, cy - r * 0.28, r * 0.15, cx, cy, r);
  shade.addColorStop(0, 'rgba(218,244,255,0.19)');
  shade.addColorStop(0.7, 'rgba(20,77,119,0.03)');
  shade.addColorStop(1, 'rgba(8,38,72,0.37)');
  ctx.fillStyle = shade;
  disc(r);
  if (!searching && stationId) {
    let px = cx, py = cy, visible = true;
    if (marker) {
      project(sphere(marker[1], marker[0]), gridPoint);
      visible = gridPoint[2] > 0;
      px += gridPoint[0] * r;
      py += gridPoint[1] * r;
      if (visible) {
        ctx.beginPath();
        ctx.arc(px, py, precise ? 4.5 : 6, 0, Math.PI * 2);
        ctx.fillStyle = precise ? '#ff633a' : '#20445d';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#fff4dc';
        ctx.stroke();
      }
    }
    // Only pin coordinates supplied by the station. A country-only listing
    // gets a region badge at its representative point, never fake coordinates.
    const label = country || (marker ? cc : '');
    if (visible && label) {
      ctx.font = 'bold 13px sans-serif';
      const badgeWidth = Math.min(width - 4, ctx.measureText(label).width + 18);
      const x = Math.max(2, Math.min(width - badgeWidth - 2, marker ? px + 8 : cx - badgeWidth / 2));
      const y = Math.max(2, Math.min(height - 24, marker ? py - 24 : cy + r - 22));
      ctx.beginPath();
      ctx.roundRect(x, y, badgeWidth, 22, 11);
      ctx.fillStyle = '#193e56';
      ctx.fill();
      ctx.fillStyle = '#fff6df';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + badgeWidth / 2, y + 11, badgeWidth - 8);
    }
  }
  return moving && surfaceTime < 0;
}
