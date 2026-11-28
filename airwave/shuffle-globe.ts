import type { Ctx2D, Frame } from './app.contract.d.ts';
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

export function drawShuffleGlobe(_name: string,
  [searching, stationId, stationLat, stationLon, precise, cc, still]: [boolean, string, number, number, boolean, string, boolean],
  ctx: Ctx2D, frame: Frame): boolean {
  const { time, width, height } = frame;
  const mounted = frame.cause === 'mount';
  const marker = precise ? [stationLat, stationLon] : capitalCoordinates[cc];
  const destination = marker ?? countryViews[cc];
  let moving = false;
  if (searching) {
    if (!still && wasSearching && !mounted) longitude += Math.min(80, Math.max(0, time - previousTime)) * 0.021;
    moving = !still;
  } else if (stationId && destination) {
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

  const cx = width / 2, cy = height / 2, r = Math.min(cx, cy) - 9;
  if (r <= 0) return false;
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
  ctx.strokeStyle = '#718577';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#356364';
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
  ctx.strokeStyle = 'rgba(201,219,193,0.36)';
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
  ctx.fillStyle = '#e9d4a2';
  ctx.fill();
  const shade = ctx.createRadialGradient(cx - r * 0.22, cy - r * 0.28, r * 0.15, cx, cy, r);
  shade.addColorStop(0, 'rgba(255,239,199,0.18)');
  shade.addColorStop(0.7, 'rgba(104,47,24,0.02)');
  shade.addColorStop(1, 'rgba(14,39,40,0.5)');
  ctx.fillStyle = shade;
  disc(r);
  if (!searching && stationId && marker) {
    const [lat, lon] = marker;
    project(sphere(lon, lat), gridPoint);
    const x = gridPoint[0], y = gridPoint[1], depth = gridPoint[2];
    if (depth > 0) {
      const px = cx + x * r, py = cy + y * r;
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = precise ? '#ff5836' : '#243c37';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#fff4d9';
      ctx.stroke();
      if (cc) {
        const tagX = Math.min(width - 29, Math.max(2, px + 6));
        const tagY = Math.max(1, py - 21);
        ctx.fillStyle = '#243c37';
        ctx.fillRect(tagX, tagY, 27, 16);
        ctx.fillStyle = '#fff3cf';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cc, tagX + 13.5, tagY + 8);
      }
    }
  }
  return moving;
}
