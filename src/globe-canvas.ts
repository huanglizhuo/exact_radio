import { computeGlobeLayout } from './globe-chrome';
import { drawShuffleGlobe, getGlobeAim } from './shuffle-globe';
import type { Ctx2D } from './types';
import type { GlobeViewProps } from './GlobeView';
import { loadSoyuzTexture, type SoyuzTexture } from './soyuz-earth';

export function bindGlobeCanvas(canvas: HTMLCanvasElement, earthUrl: string, onRelease?: () => void) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const pan = { x: 0, y: 0, vx: 0, vy: 0, release: 0 };
  let gesture: { id: number; x: number; y: number; at: number; distance: number; axis: 'x' | 'y' | 'both' } | undefined;
  let settling = false;
  let mounted = true;
  let raf = 0;
  let props: GlobeViewProps | undefined;
  let texture: SoyuzTexture | undefined;
  let textureLoaded = false;
  let textureInFlight = false;
  let textureAttempts = 0;
  let textureRetryAt = 0;
  const MAX_TEXTURE_RETRIES = 2;

  const paint = (time: number) => {
    raf = 0;
    const p = props;
    if (!p?.visible || document.hidden) return;
    const rect = canvas.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    if (width <= 0 || height <= 0) return;

    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * scale);
    const pixelHeight = Math.round(height * scale);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    const g = gesture;
    const aiming = p.aiming || settling || (g?.distance ?? 0) > 8;
    const cause = mounted ? 'mount' : 'frame';

    const animate = drawShuffleGlobe(
      [
        p.searching,
        p.stationId,
        p.lat,
        p.lon,
        p.hasCoordinates,
        p.cc,
        p.still,
        p.dark,
        pan.x,
        pan.y,
        !!g,
        pan.release,
        pan.vx,
        pan.vy,
        aiming,
        p.theme,
        texture,
      ],
      ctx as unknown as Ctx2D,
      { time, mounted: 0, cause, causes: [cause], width, height, pixelWidth, pixelHeight, scale },
    );
    mounted = false;

    const aim = getGlobeAim();
    if (settling && !aim.moving) {
      settling = false;
      p.onSettle(aim.lat, aim.lon);
    }

    if (animate && !g) schedule();
  };

  const schedule = () => {
    if (!raf && props?.visible && !document.hidden) {
      raf = requestAnimationFrame(paint);
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    const p = props;
    if (!p?.visible || p.locked || gesture || !e.isPrimary) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    let axis: 'x' | 'y' | 'both' = 'both';
    if (p.theme === 'soyuz') {
      const panel = computeGlobeLayout(rect.width, rect.height, p.theme);
      if (!panel) return;
      const { boxX, boxY, boxS, lonX, lonY, lonW, lonH, latX, latY, latW, latH } = panel;
      if (x < boxX || x > boxX + boxS || y < boxY || y > boxY + boxS) return;
      if (Math.abs(y - lonY - lonH / 2) <= 22 && x >= lonX && x <= lonX + lonW) axis = 'x';
      if (Math.abs(x - latX - latW / 2) <= 22 && y >= latY && y <= latY + latH) axis = 'y';
    } else if (p.theme !== 'matrix') {
      if (y <= rect.height * 0.15 && x >= rect.width * 0.14 && x <= rect.width * 0.86) axis = 'x';
      else if (x <= rect.width * 0.15 && y >= rect.height * 0.15 && y <= rect.height * 0.9) axis = 'y';
    }
    canvas.setPointerCapture(e.pointerId);
    gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, distance: 0, axis };
    pan.vx = 0;
    pan.vy = 0;
    schedule();
  };

  const onPointerMove = (e: PointerEvent) => {
    const g = gesture;
    if (!g || e.pointerId !== g.id) return;
    const dx = g.axis === 'y' ? 0 : e.clientX - g.x;
    const dy = g.axis === 'x' ? 0 : e.clientY - g.y;
    const elapsed = Math.max(1, e.timeStamp - g.at);
    pan.x += dx;
    pan.y += dy;
    pan.vx = (dx * 1000) / elapsed;
    pan.vy = (dy * 1000) / elapsed;
    const distance = g.distance + Math.abs(dx) + Math.abs(dy);
    if (g.distance <= 8 && distance > 8) {
      settling = false;
      props?.onDragStart();
    }
    g.distance = distance;
    g.x = e.clientX;
    g.y = e.clientY;
    g.at = e.timeStamp;
    schedule();
  };

  const finish = (e: PointerEvent) => {
    const g = gesture;
    if (!g || e.pointerId !== g.id) return;
    gesture = undefined;
    pan.release += 1;
    if (g.axis !== 'both' || e.timeStamp - g.at > 80 || e.type === 'pointercancel') {
      pan.vx = 0;
      pan.vy = 0;
    }
    if (g.distance > 8 && e.type === 'pointercancel') {
      settling = false;
      props?.onDragCancel();
    } else if (g.distance > 8) {
      settling = true;
      onRelease?.();
    }
    schedule();
  };

  const onResize = () => schedule();
  const onVisibility = () => schedule();

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', finish);
  canvas.addEventListener('pointercancel', finish);
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVisibility);

  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : undefined;
  observer?.observe(canvas);

  function dispose() {
    props = undefined;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', finish);
    canvas.removeEventListener('pointercancel', finish);
    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVisibility);
    observer?.disconnect();
  }

  function update(next: GlobeViewProps) {
    props = next;
    if (
      next.theme === 'soyuz' &&
      !textureLoaded &&
      !textureInFlight &&
      textureAttempts < MAX_TEXTURE_RETRIES + 1 &&
      Date.now() >= textureRetryAt
    ) {
      textureInFlight = true;
      textureAttempts += 1;
      loadSoyuzTexture(earthUrl)
        .then((result) => {
          textureInFlight = false;
          if (!props) return;
          texture = result;
          textureLoaded = true;
          schedule();
        })
        .catch(() => {
          // The vector map remains available when the raster asset cannot be decoded.
          textureInFlight = false;
          textureRetryAt = Date.now() + 2000 * textureAttempts;
        });
    }
    schedule();
  }

  return { update, dispose };
}
