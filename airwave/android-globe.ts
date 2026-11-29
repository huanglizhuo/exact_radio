// Android's ordinary Exact canvas is software-rasterized. Keep drawing and pointer
// sampling together on the accelerated local canvas. Only gesture boundaries and
// the final geographic fix need to cross back into the app.
import { drawShuffleGlobe, getGlobeAim } from './shuffle-globe';
import type { Ctx2D } from './app.contract.d.ts';

const canvas = document.querySelector('canvas')!;
const ctx = canvas.getContext('2d')!;
const post = (message: string) => window.parent.postMessage(message, '*');
interface Dial {
  searching: boolean; station: string; lat: number; lon: number; precise: boolean; cc: string;
  still: boolean; dark: boolean; aiming: boolean; zh: boolean; theme: string; visible: boolean; locked: boolean;
}
let dial: Dial | undefined;
const pan = { x: 0, y: 0, vx: 0, vy: 0, release: 0 };
let handle = 0, mounted = true;
let gesture: { id: number; x: number; y: number; at: number; distance: number; axis: 'x' | 'y' | 'both' } | undefined;
let releaseToken = '';

function schedule() {
  if (!handle && dial?.visible && !document.hidden) handle = requestAnimationFrame(paint);
}

function paint(time: number) {
  handle = 0;
  if (!dial?.visible || document.hidden) return;
  const width = innerWidth, height = innerHeight;
  if (width <= 0 || height <= 0) return;
  const scale = Math.min(devicePixelRatio, 2);
  const pixelWidth = Math.round(width * scale), pixelHeight = Math.round(height * scale);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const aiming = dial.aiming || !!releaseToken || (gesture?.distance ?? 0) > 8;
  const cause = mounted ? 'mount' : 'frame';
  const animate = drawShuffleGlobe([
    dial.searching, dial.station, dial.lat, dial.lon, dial.precise, dial.cc, '', dial.still, dial.dark,
    pan.x, pan.y, !!gesture, pan.release, pan.vx, pan.vy, aiming, dial.zh, dial.theme,
  ], ctx as unknown as Ctx2D,
    { time, mounted: 0, cause, causes: [cause], width, height, pixelWidth, pixelHeight, scale });
  mounted = false;
  const aim = getGlobeAim();
  if (releaseToken && !aim.moving) {
    post(JSON.stringify([releaseToken, aim.lat, aim.lon]));
    releaseToken = '';
  }
  // Pointer events wake the next frame. A settled or hidden globe can sleep.
  if (animate && !gesture && (aim.moving || dial.searching)) schedule();
}

canvas.onpointerdown = e => {
  if (!dial?.visible || dial.locked || gesture || !e.isPrimary) return;
  canvas.setPointerCapture(e.pointerId);
  const x = e.clientX / innerWidth, y = e.clientY / innerHeight;
  const axis = dial.theme === 'pure' ? 'both'
    : y <= .15 && x >= .14 && x <= .86 ? 'x'
    : x <= .15 && y >= .15 && y <= .90 ? 'y' : 'both';
  gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, distance: 0, axis };
  pan.vx = pan.vy = 0;
  schedule();
};
canvas.onpointermove = e => {
  const g = gesture;
  if (!g || e.pointerId !== g.id) return;
  const dx = g.axis === 'y' ? 0 : e.clientX - g.x, dy = g.axis === 'x' ? 0 : e.clientY - g.y;
  const elapsed = Math.max(1, e.timeStamp - g.at);
  pan.x += dx; pan.y += dy;
  pan.vx = dx * 1000 / elapsed; pan.vy = dy * 1000 / elapsed;
  const distance = g.distance + Math.abs(dx) + Math.abs(dy);
  if (g.distance <= 8 && distance > 8) {
    releaseToken = '';
    post('drag');
  }
  g.distance = distance; g.x = e.clientX; g.y = e.clientY; g.at = e.timeStamp;
  schedule();
};
function finish(e: PointerEvent) {
  const g = gesture;
  if (!g || e.pointerId !== g.id) return;
  gesture = undefined;
  pan.release++;
  if (g.axis !== 'both' || e.timeStamp - g.at > 80 || e.type === 'pointercancel') pan.vx = pan.vy = 0;
  if (g.distance > 8 && e.type === 'pointercancel') {
    post('cancel');
  } else if (g.distance > 8) {
    releaseToken = performance.timeOrigin + '-' + pan.release;
    post('release:' + releaseToken);
  }
  schedule();
}
canvas.onpointerup = canvas.onpointercancel = finish;

addEventListener('message', ({ data }) => {
  if (typeof data !== 'string' || !data.startsWith('globe|')) return;
  const [, search, station, lat, lon, precise, cc, still, dark, aiming, zh, theme, shown, busy] = data.split('|');
  dial = {
    searching: search === 'true', station: decodeURIComponent(station), lat: +lat, lon: +lon,
    precise: precise === 'true', cc, still: still === 'true', dark: dark === 'true',
    aiming: aiming === 'true', zh: zh === 'true', theme, visible: shown === 'true', locked: busy === 'true',
  };
  document.documentElement.style.backgroundColor = dial.dark ? '#0d151d' : '#fafbfd';
  schedule();
});
addEventListener('resize', schedule);
document.addEventListener('visibilitychange', schedule);
post('ready');
