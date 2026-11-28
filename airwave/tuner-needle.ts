import type { Ctx2D, Frame } from './app.contract.d.ts';

// Only one tuner is visible. On interruptions, start from the position on the glass.
let position = 0.5;
let start = position;
let previousTarget = position;
let startedAt = 0;
let wasSearching = false;

export function drawTunerNeedle([searching, target, still, surfaceTime]: [boolean, number, boolean, number], ctx: Ctx2D, frame: Frame): boolean {
  const { width, height } = frame;
  const time = surfaceTime >= 0 ? surfaceTime : frame.time;
  const mounted = frame.cause === 'mount';
  if (mounted) position = target;
  if (mounted || searching !== wasSearching || target !== previousTarget) {
    start = position;
    startedAt = time;
  }
  const elapsed = Math.max(0, time - startedAt);
  let moving = false;
  if (still) {
    position = start = target;
  } else if (searching) {
    // Start where the last station left off and reflect at each end of the scale.
    const travel = start + elapsed * (start > 0.5 ? -0.00042 : 0.00042);
    position = 1 - Math.abs(((travel % 2 + 2) % 2) - 1);
    moving = true;
  } else {
    const progress = Math.min(1, elapsed / (600 + 450 * Math.abs(target - start)));
    position = target + (start - target) * (1 - progress) ** 3;
    moving = progress < 1 && start !== target;
  }
  wasSearching = searching;
  previousTarget = target;
  const x = 1.5 + position * (width - 3);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(255,90,54,0.18)';
  ctx.fillRect(x - 3, 4, 6, height - 8);
  ctx.fillStyle = '#ff5a36';
  ctx.fillRect(x - 1.5, 4, 3, height - 8);
  return moving && surfaceTime < 0;
}
