import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { drawShuffleGlobe, getGlobeAim } from './shuffle-globe';
import type { Ctx2D } from './types';
import type { GlobeViewProps } from './GlobeView';

export function GlobeView(props: GlobeViewProps) {
  const propsRef = useRef(props);
  propsRef.current = props;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const panRef = useRef({ x: 0, y: 0, vx: 0, vy: 0, release: 0 });
  const gestureRef = useRef<
    { id: number; x: number; y: number; at: number; distance: number; axis: 'x' | 'y' | 'both' } | undefined
  >(undefined);
  const settlingRef = useRef(false);
  const mountedRef = useRef(true);
  const rafRef = useRef(0);
  const scheduleRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const paint = (time: number) => {
      rafRef.current = 0;
      const p = propsRef.current;
      if (!p.visible || document.hidden) return;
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

      const pan = panRef.current;
      const g = gestureRef.current;
      const aiming = p.aiming || settlingRef.current || (g?.distance ?? 0) > 8;
      const cause = mountedRef.current ? 'mount' : 'frame';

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
        ],
        ctx as unknown as Ctx2D,
        { time, mounted: 0, cause, causes: [cause], width, height, pixelWidth, pixelHeight, scale },
      );
      mountedRef.current = false;

      const aim = getGlobeAim();
      if (settlingRef.current && !aim.moving) {
        settlingRef.current = false;
        p.onSettle(aim.lat, aim.lon);
      }

      if (animate && !g && (aim.moving || p.searching || settlingRef.current)) {
        schedule();
      }
    };

    const schedule = () => {
      if (!rafRef.current && propsRef.current.visible && !document.hidden) {
        rafRef.current = requestAnimationFrame(paint);
      }
    };
    scheduleRef.current = schedule;

    const onPointerDown = (e: PointerEvent) => {
      const p = propsRef.current;
      if (!p.visible || p.locked || gestureRef.current || !e.isPrimary) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      canvas.setPointerCapture(e.pointerId);
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;
      const axis =
        p.theme === 'pure' || p.theme === 'matrix'
          ? 'both'
          : y <= 0.15 && x >= 0.14 && x <= 0.86
          ? 'x'
          : x <= 0.15 && y >= 0.15 && y <= 0.9
          ? 'y'
          : 'both';
      gestureRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, distance: 0, axis };
      panRef.current.vx = 0;
      panRef.current.vy = 0;
      schedule();
    };

    const onPointerMove = (e: PointerEvent) => {
      const g = gestureRef.current;
      if (!g || e.pointerId !== g.id) return;
      const dx = g.axis === 'y' ? 0 : e.clientX - g.x;
      const dy = g.axis === 'x' ? 0 : e.clientY - g.y;
      const elapsed = Math.max(1, e.timeStamp - g.at);
      const pan = panRef.current;
      pan.x += dx;
      pan.y += dy;
      pan.vx = (dx * 1000) / elapsed;
      pan.vy = (dy * 1000) / elapsed;
      const distance = g.distance + Math.abs(dx) + Math.abs(dy);
      if (g.distance <= 8 && distance > 8) {
        settlingRef.current = false;
        propsRef.current.onDragStart();
      }
      g.distance = distance;
      g.x = e.clientX;
      g.y = e.clientY;
      g.at = e.timeStamp;
      schedule();
    };

    const finish = (e: PointerEvent) => {
      const g = gestureRef.current;
      if (!g || e.pointerId !== g.id) return;
      gestureRef.current = undefined;
      const pan = panRef.current;
      pan.release += 1;
      if (g.axis !== 'both' || e.timeStamp - g.at > 80 || e.type === 'pointercancel') {
        pan.vx = 0;
        pan.vy = 0;
      }
      if (g.distance > 8 && e.type === 'pointercancel') {
        settlingRef.current = false;
        propsRef.current.onDragCancel();
      } else if (g.distance > 8) {
        settlingRef.current = true;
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
    schedule();

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', finish);
      canvas.removeEventListener('pointercancel', finish);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      observer?.disconnect();
    };
  }, []);

  // Re-paint whenever visual props change.
  useEffect(() => {
    scheduleRef.current();
  }, [
    props.searching,
    props.stationId,
    props.lat,
    props.lon,
    props.hasCoordinates,
    props.cc,
    props.still,
    props.dark,
    props.aiming,
    props.theme,
    props.visible,
    props.locked,
  ]);

  return (
    <View style={styles.container} accessibilityLabel={props.ariaLabel}>
      <canvas
        ref={canvasRef}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          touchAction: 'none',
          userSelect: 'none',
          cursor: props.locked ? 'default' : 'grab',
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    height: '100%',
    overflow: 'hidden',
  },
});
