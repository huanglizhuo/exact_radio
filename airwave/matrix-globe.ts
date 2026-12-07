import type { Ctx2D } from './app.contract.d.ts';
import atlas from './assets/country-atlas.json';

const rad = Math.PI / 180;
const landInk = ['#226044', '#2d8554', '#44b56a', '#76de91', '#bbffcb'];
const seaInk = ['#103528', '#174b38', '#216047'];
type Mark = { x: number; y: number; z: number; glyph: string; land: boolean; phase: number; grain: number };

// Intersect the atlas tiles with each latitude once. Equal arc spacing keeps
// the type from bunching up at the poles as the camera turns.
function makeMarks() {
  const marks: Mark[] = [];
  for (let row = 0; row < 64; row++) {
    const lat = -90 + (row + 0.5) * 180 / 64;
    const parallel = Math.cos(lat * rad);
    const spans: [number, number][] = [];
    for (const ring of atlas.land) {
      const hits: number[] = [];
      for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
        const a = ring[i + 1], b = ring[j + 1], y = lat * 100;
        if ((a > y) !== (b > y)) hits.push((ring[i] + (y - a) * (ring[j] - ring[i]) / (b - a)) / 100);
      }
      hits.sort((a, b) => a - b);
      for (let i = 1; i < hits.length; i += 2) spans.push([hits[i - 1], hits[i]]);
    }
    const columns = Math.round(180 * parallel);
    for (let col = 0; col < columns; col++) {
      const lon = (col + 0.5) * 360 / columns - 180;
      const land = spans.some(([west, east]) => west <= lon && lon <= east);
      const grain = ((row * 79 + col * 103 + row * col * 7) % 251) / 251;
      if (!land && grain > 0.42) continue;
      const symbols = land ? '01101:+7=1*0' : '.:';
      // Longitude-dependent phase gives the falling highlights uneven heads.
      const lane = Math.floor((lon + 180) / 8);
      marks.push({ x: parallel * Math.cos(lon * rad), y: parallel * Math.sin(lon * rad),
        z: Math.sin(lat * rad), land, glyph: symbols[Math.floor(grain * symbols.length)],
        grain, phase: (row + (lane * lane * 13 + lane * 7) % 47) / 32 });
    }
  }
  return marks;
}

let marks: Mark[] | undefined;

export function drawMatrixGlobe(ctx: Ctx2D, cx: number, cy: number, r: number,
  sl: number, cl: number, sp: number, cp: number, time: number) {
  const field = ctx.createRadialGradient(cx - r * 0.38, cy - r * 0.44, 0, cx, cy, r);
  field.addColorStop(0, '#0a281b');
  field.addColorStop(0.78, '#04160f');
  field.addColorStop(1, '#0d3324');
  ctx.fillStyle = field;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2); // The caller clips to the sphere.
  ctx.font = `600 ${Math.max(2, r * 0.048)}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const mark of marks ??= makeMarks()) {
    const forward = mark.x * cl + mark.y * sl;
    const depth = forward * cp + mark.z * sp;
    if (depth <= 0 || (depth < 0.42 && mark.grain > depth * 2 + 0.15)) continue;
    const x = mark.y * cl - mark.x * sl;
    const y = forward * sp - mark.z * cp;
    const light = 0.54 * depth - 0.27 * x - 0.34 * y;
    const trail = ((mark.phase + time / 3600) % 1 + 1) % 1;
    const glow = Math.max(0, 1 - trail * 5);
    const inks = mark.land ? landInk : seaInk;
    const tone = 0.12 + light * 0.62 + mark.grain * 0.25 + glow * 0.55;
    ctx.fillStyle = inks[Math.max(0, Math.min(inks.length - 1, Math.floor(tone * inks.length)))];
    ctx.fillText(mark.glyph, cx + x * r, cy + y * r);
  }
}
