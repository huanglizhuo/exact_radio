import type { Ctx2D } from './types';

const rad = Math.PI / 180;

export const GLOBE_THEMES = ['jewel', 'soyuz', 'field', 'matrix'] as const;
export type GlobeTheme = (typeof GLOBE_THEMES)[number];

export function resolveGlobeTheme(value?: unknown): GlobeTheme {
  return value === 'soyuz' || value === 'field' || value === 'matrix' ? value : 'jewel';
}

export interface GlobeLayout {
  mode: GlobeTheme;
  boxS: number;
  boxX: number;
  boxY: number;
  cornerR: number;
  cx: number;
  cy: number;
  r: number;
  lonX: number;
  lonY: number;
  lonW: number;
  lonH: number;
  latX: number;
  latY: number;
  latW: number;
  latH: number;
}

export function computeGlobeLayout(width: number, height: number, theme?: string): GlobeLayout | null {
  const size = Math.min(width, height);
  if (size <= 24) return null;
  const mode = resolveGlobeTheme(theme);
  const boxS = size - 10;
  const boxX = (width - boxS) / 2;
  const boxY = (height - boxS) / 2;
  const cornerR = mode === 'jewel' ? boxS * 0.145 : boxS * 0.094;

  let cx = width / 2;
  let cy = height / 2;
  let r = size * 0.446;
  let lonX = 0, lonY = 0, lonW = 0, lonH = 0;
  let latX = 0, latY = 0, latW = 0, latH = 0;

  if (mode === 'soyuz') {
    lonH = Math.max(15, boxS * 0.078);
    lonW = boxS * 0.54;
    lonX = boxX + boxS * 0.548 - lonW / 2;
    lonY = boxY + boxS * 0.044;
    latW = Math.max(15, boxS * 0.076);
    latH = boxS * 0.54;
    latX = boxX + boxS * 0.046;
    latY = boxY + boxS * 0.556 - latH / 2;
    cx = boxX + boxS * 0.548;
    cy = boxY + boxS * 0.556;
    r = boxS * 0.368;
  } else if (mode === 'jewel') {
    cx = boxX + boxS * 0.546;
    cy = boxY + boxS * 0.550;
    r = boxS * 0.376;
    lonH = Math.max(15, boxS * 0.078);
    lonW = boxS * 0.56;
    lonX = cx - lonW / 2;
    lonY = boxY + boxS * 0.046;
    latW = Math.max(15, boxS * 0.076);
    latH = boxS * 0.54;
    latX = boxX + boxS * 0.046;
    latY = cy - latH / 2;
  } else if (mode === 'field') {
    r = size * 0.398;
  }

  if (r <= 0) return null;
  return { mode, boxS, boxX, boxY, cornerR, cx, cy, r, lonX, lonY, lonW, lonH, latX, latY, latW, latH };
}

function drawScrew(ctx: Ctx2D, sx: number, sy: number, sr: number, angle: number, dark: boolean) {
  ctx.beginPath();
  ctx.arc(sx, sy, sr + 0.85, 0, Math.PI * 2);
  ctx.fillStyle = dark ? 'rgba(0,6,12,.58)' : 'rgba(22,42,46,.28)';
  ctx.fill();

  const grad = ctx.createLinearGradient(sx - sr, sy - sr, sx + sr, sy + sr);
  if (dark) {
    grad.addColorStop(0, '#5a6b77');
    grad.addColorStop(1, '#1c262e');
  } else {
    grad.addColorStop(0, '#dbe2e0');
    grad.addColorStop(1, '#7e8f8e');
  }
  ctx.beginPath();
  ctx.arc(sx, sy, sr, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  const dx = Math.cos(angle) * sr * 0.72;
  const dy = Math.sin(angle) * sr * 0.72;
  ctx.beginPath();
  ctx.moveTo(sx - dx, sy - dy);
  ctx.lineTo(sx + dx, sy + dy);
  ctx.strokeStyle = dark ? 'rgba(8,14,20,.78)' : 'rgba(28,44,48,.62)';
  ctx.lineWidth = Math.max(1.0, sr * 0.34);
  ctx.lineCap = 'round';
  ctx.stroke();
}

function drawOrbitalHud(
  ctx: Ctx2D, cx: number, cy: number, r: number,
  lonDeg: number, latDeg: number, dark: boolean, accent: string, active: boolean,
) {
  const ringR = r + Math.max(7, r * 0.068);
  const alpha = active ? 0.94 : 0.56;
  const baseInk = dark ? '204,228,246' : '22,58,82';
  const fontSize = Math.max(8, Math.min(10.5, Math.round(r * 0.082)));

  ctx.beginPath();
  ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(${baseInk},${(alpha * 0.22).toFixed(3)})`;
  ctx.lineWidth = 0.75;
  ctx.stroke();

  const lonArcSpan = 40 * rad;
  const lonPxPerDeg = lonArcSpan / 36;
  const startLon = Math.floor((lonDeg - 38) / 2) * 2;
  const endLon = Math.ceil((lonDeg + 38) / 2) * 2;
  ctx.font = `600 ${fontSize}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  for (let d = startLon; d <= endLon; d += 2) {
    const relAngle = (d - lonDeg) * lonPxPerDeg;
    if (Math.abs(relAngle) > lonArcSpan) continue;
    const fade = 1 - Math.pow(Math.abs(relAngle) / lonArcSpan, 2.2);
    const theta = -Math.PI / 2 + relAngle;
    const norm = ((d + 180) % 360 + 360) % 360 - 180;
    const isMajor = norm % 20 === 0;
    const isMid = !isMajor && norm % 10 === 0;
    const tickLen = isMajor ? 7.5 : isMid ? 5.0 : 3.0;
    const cos = Math.cos(theta), sin = Math.sin(theta);
    ctx.beginPath();
    ctx.moveTo(cx + cos * ringR, cy + sin * ringR);
    ctx.lineTo(cx + cos * (ringR + tickLen), cy + sin * (ringR + tickLen));
    ctx.strokeStyle = `rgba(${baseInk},${(alpha * fade * (isMajor ? 0.88 : isMid ? 0.52 : 0.28)).toFixed(3)})`;
    ctx.lineWidth = isMajor ? 1.05 : 0.7;
    ctx.stroke();
    if (isMajor && fade > 0.25) {
      const label = norm === 0 ? '0°' : norm === 180 || norm === -180 ? '180' : `${Math.abs(norm)}${norm > 0 ? 'E' : 'W'}`;
      ctx.save();
      ctx.translate(cx + cos * (ringR + tickLen + 2.5), cy + sin * (ringR + tickLen + 2.5));
      ctx.rotate(relAngle);
      ctx.fillStyle = `rgba(${baseInk},${(alpha * fade * 0.88).toFixed(3)})`;
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }
  }

  const latArcSpan = 36 * rad;
  const latRadPerDeg = latArcSpan / 36;
  const startLat = Math.max(-90, Math.floor((latDeg - 38) / 2) * 2);
  const endLat = Math.min(90, Math.ceil((latDeg + 38) / 2) * 2);
  for (let d = startLat; d <= endLat; d += 2) {
    const relAngle = -(d - latDeg) * latRadPerDeg;
    if (Math.abs(relAngle) > latArcSpan) continue;
    const fade = 1 - Math.pow(Math.abs(relAngle) / latArcSpan, 2.2);
    const theta = Math.PI - relAngle;
    const isMajor = d % 20 === 0;
    const isMid = !isMajor && d % 10 === 0;
    const tickLen = isMajor ? 7.5 : isMid ? 5.0 : 3.0;
    const cos = Math.cos(theta), sin = Math.sin(theta);
    ctx.beginPath();
    ctx.moveTo(cx + cos * ringR, cy + sin * ringR);
    ctx.lineTo(cx + cos * (ringR + tickLen), cy + sin * (ringR + tickLen));
    ctx.strokeStyle = `rgba(${baseInk},${(alpha * fade * (isMajor ? 0.88 : isMid ? 0.52 : 0.28)).toFixed(3)})`;
    ctx.lineWidth = isMajor ? 1.05 : 0.7;
    ctx.stroke();
    if (isMajor && fade > 0.25) {
      const label = d === 0 ? '0°' : `${Math.abs(d)}${d > 0 ? 'N' : 'S'}`;
      ctx.save();
      ctx.translate(cx + cos * (ringR + tickLen + 2.5), cy + sin * (ringR + tickLen + 2.5));
      ctx.rotate(-Math.PI / 2 - relAngle);
      ctx.fillStyle = `rgba(${baseInk},${(alpha * fade * 0.88).toFixed(3)})`;
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }
  }

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(cx, cy - ringR + 4.8);
  ctx.lineTo(cx - 3.6, cy - ringR - 0.6);
  ctx.lineTo(cx + 3.6, cy - ringR - 0.6);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx - ringR + 4.8, cy);
  ctx.lineTo(cx - ringR - 0.6, cy - 3.6);
  ctx.lineTo(cx - ringR - 0.6, cy + 3.6);
  ctx.closePath();
  ctx.fill();
}

export function drawCoordPill(ctx: Ctx2D, cx: number, y: number, lat: number, lon: number, dark: boolean) {
  const normLon = ((lon + 180) % 360 + 360) % 360 - 180;
  const text = `${Math.abs(lat).toFixed(1)}°${lat < 0 ? 'S' : 'N'} · ${Math.abs(normLon).toFixed(1)}°${normLon < 0 ? 'W' : 'E'}`;
  ctx.font = '600 10.5px monospace';
  const w = ctx.measureText(text).width + 18;
  const h = 21;
  const x = cx - w / 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10.5);
  ctx.fillStyle = dark ? 'rgba(14,30,44,.72)' : 'rgba(255,255,255,.72)'; ctx.fill();
  ctx.strokeStyle = dark ? 'rgba(176,216,244,.20)' : 'rgba(22,62,88,.12)';
  ctx.lineWidth = 0.8; ctx.stroke();
  ctx.fillStyle = dark ? 'rgba(226,242,254,.90)' : 'rgba(20,54,76,.86)';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, y + h / 2);
}

function drawLonDrum(
  ctx: Ctx2D, x: number, y: number, w: number, h: number,
  lonDeg: number, dark: boolean, accent: string, enamel = false,
) {
  const radCorner = enamel ? Math.min(6, h * 0.24) : h * 0.48;
  ctx.beginPath(); ctx.roundRect(x - 1.4, y - 1.4, w + 2.8, h + 2.8, radCorner + 1.4);
  ctx.fillStyle = dark
    ? (enamel ? 'rgba(2,6,12,.76)' : 'rgba(2,8,16,.48)')
    : (enamel ? 'rgba(18,32,34,.42)' : 'rgba(20,62,88,.11)');
  ctx.fill();
  ctx.beginPath(); ctx.roundRect(x - 0.5, y + 0.8, w + 1, h + 0.9, radCorner + 0.5);
  ctx.strokeStyle = dark
    ? (enamel ? 'rgba(182,214,238,.20)' : 'rgba(176,216,244,.14)')
    : (enamel ? 'rgba(242,248,246,.62)' : 'rgba(255,255,255,.52)');
  ctx.lineWidth = enamel ? 0.9 : 0.75; ctx.stroke();

  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, radCorner); ctx.clip();

  const cyl = ctx.createLinearGradient(x, y, x, y + h);
  if (enamel) {
    if (dark) {
      cyl.addColorStop(0, '#18242e');
      cyl.addColorStop(0.26, '#283846');
      cyl.addColorStop(0.70, '#23323f');
      cyl.addColorStop(1, '#121c24');
    } else {
      cyl.addColorStop(0, '#c8cec7');
      cyl.addColorStop(0.24, '#e9ece6');
      cyl.addColorStop(0.70, '#e3e7e0');
      cyl.addColorStop(1, '#b8c0b9');
    }
  } else if (dark) {
    cyl.addColorStop(0, '#162532');
    cyl.addColorStop(0.28, '#223647');
    cyl.addColorStop(0.70, '#1f3242');
    cyl.addColorStop(1, '#13202b');
  } else {
    cyl.addColorStop(0, 'rgba(212,230,242,.66)');
    cyl.addColorStop(0.28, 'rgba(238,247,252,.78)');
    cyl.addColorStop(0.70, 'rgba(232,243,250,.74)');
    cyl.addColorStop(1, 'rgba(202,222,236,.68)');
  }
  ctx.fillStyle = cyl;
  ctx.fillRect(x, y, w, h);

  const pxPerDeg = w / 64;
  const centerX = x + w / 2;
  const startDeg = Math.floor((lonDeg - 36) / 2) * 2;
  const endDeg = Math.ceil((lonDeg + 36) / 2) * 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const fontSize = Math.max(8, Math.min(10.5, Math.round(h * 0.39)));
  ctx.font = `600 ${fontSize}px monospace`;
  const inkRgb = dark ? '226,240,252' : (enamel ? '22,34,38' : '22,56,78');
  const majorAlpha = dark ? 0.86 : (enamel ? 0.88 : 0.78);
  const midAlphaInk = dark ? 0.48 : (enamel ? 0.54 : 0.46);
  const minorAlpha = dark ? 0.24 : (enamel ? 0.28 : 0.22);
  const fadeZone = Math.max(16, w * 0.14);

  for (let d = startDeg; d <= endDeg; d += 2) {
    const tx = centerX + (d - lonDeg) * pxPerDeg;
    if (tx < x + 2 || tx > x + w - 2) continue;
    const distEdge = Math.min(tx - x, x + w - tx);
    const norm = ((d + 180) % 360 + 360) % 360 - 180;
    const isMajor = norm % 20 === 0;
    const isMid = !isMajor && norm % 10 === 0;
    const tickH = isMajor ? h * 0.34 : isMid ? h * 0.23 : h * 0.15;
    const tickAlpha = isMajor ? majorAlpha : isMid ? midAlphaInk : minorAlpha;
    ctx.beginPath();
    ctx.moveTo(tx, y + h);
    ctx.lineTo(tx, y + h - tickH);
    ctx.strokeStyle = `rgba(${inkRgb},${tickAlpha})`;
    ctx.lineWidth = isMajor ? 1.05 : 0.7;
    ctx.stroke();
    // Fade degree labels smoothly near rounded cylinder edges so digits never hard-clip.
    if (isMajor && distEdge > 11) {
      const labelFade = Math.min(1, (distEdge - 11) / fadeZone);
      const label = norm === 0 ? '0°' : norm === 180 || norm === -180 ? '180' : `${Math.abs(norm)}${norm > 0 ? 'E' : 'W'}`;
      ctx.fillStyle = `rgba(${inkRgb},${(majorAlpha * labelFade).toFixed(3)})`;
      ctx.fillText(label, tx, y + h * 0.13);
    }
  }

  if (enamel) {
    const sheen = ctx.createLinearGradient(x, y, x, y + h * 0.42);
    sheen.addColorStop(0, dark ? 'rgba(210,236,255,.10)' : 'rgba(255,255,255,.32)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(x, y, w, h * 0.42);
  }

  const edgeShade = ctx.createLinearGradient(x, y, x + w, y);
  const endAlpha = dark ? 0.56 : (enamel ? 0.36 : 0.20);
  const midAlpha = dark ? 0.14 : (enamel ? 0.08 : 0.04);
  edgeShade.addColorStop(0, `rgba(10,24,34,${endAlpha})`);
  edgeShade.addColorStop(0.16, `rgba(10,24,34,${midAlpha})`);
  edgeShade.addColorStop(0.5, 'rgba(10,24,34,0)');
  edgeShade.addColorStop(0.84, `rgba(10,24,34,${midAlpha})`);
  edgeShade.addColorStop(1, `rgba(10,24,34,${endAlpha})`);
  ctx.fillStyle = edgeShade;
  ctx.fillRect(x, y, w, h);

  ctx.beginPath();
  ctx.moveTo(centerX, y);
  ctx.lineTo(centerX, y + h);
  ctx.strokeStyle = enamel && !dark ? '#d6452e' : accent;
  ctx.lineWidth = enamel ? 1.35 : 1.25;
  ctx.stroke();

  ctx.restore();
}

function drawLatDrum(
  ctx: Ctx2D, x: number, y: number, w: number, h: number,
  latDeg: number, dark: boolean, accent: string, enamel = false,
) {
  const radCorner = enamel ? Math.min(6, w * 0.24) : w * 0.48;
  ctx.beginPath(); ctx.roundRect(x - 1.4, y - 1.4, w + 2.8, h + 2.8, radCorner + 1.4);
  ctx.fillStyle = dark
    ? (enamel ? 'rgba(2,6,12,.76)' : 'rgba(2,8,16,.48)')
    : (enamel ? 'rgba(18,32,34,.42)' : 'rgba(20,62,88,.11)');
  ctx.fill();
  ctx.beginPath(); ctx.roundRect(x + 0.8, y - 0.5, w + 0.9, h + 1, radCorner + 0.5);
  ctx.strokeStyle = dark
    ? (enamel ? 'rgba(182,214,238,.20)' : 'rgba(176,216,244,.14)')
    : (enamel ? 'rgba(242,248,246,.62)' : 'rgba(255,255,255,.52)');
  ctx.lineWidth = enamel ? 0.9 : 0.75; ctx.stroke();

  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, radCorner); ctx.clip();

  const pxPerDeg = h / 72;
  const centerY = y + h / 2;
  const equatorY = centerY + latDeg * pxPerDeg;

  const northGrad = ctx.createLinearGradient(x, y, x + w, y);
  if (dark) {
    northGrad.addColorStop(0, '#244b68');
    northGrad.addColorStop(0.4, '#36698c');
    northGrad.addColorStop(0.8, '#2d5c7c');
    northGrad.addColorStop(1, '#1e405a');
  } else if (enamel) {
    northGrad.addColorStop(0, '#4487b8');
    northGrad.addColorStop(0.38, '#7ab8df');
    northGrad.addColorStop(0.78, '#62a4cf');
    northGrad.addColorStop(1, '#3976a3');
  } else {
    northGrad.addColorStop(0, 'rgba(96,154,194,.76)');
    northGrad.addColorStop(0.4, 'rgba(146,196,226,.82)');
    northGrad.addColorStop(0.8, 'rgba(126,182,216,.78)');
    northGrad.addColorStop(1, 'rgba(84,142,182,.76)');
  }
  ctx.fillStyle = northGrad;
  ctx.fillRect(x, y, w, Math.max(0, Math.min(h, equatorY - y)));

  const southGrad = ctx.createLinearGradient(x, y, x + w, y);
  if (dark) {
    southGrad.addColorStop(0, '#6e5633');
    southGrad.addColorStop(0.4, '#8f7245');
    southGrad.addColorStop(0.8, '#80653c');
    southGrad.addColorStop(1, '#5e492a');
  } else if (enamel) {
    southGrad.addColorStop(0, '#b5843c');
    southGrad.addColorStop(0.38, '#dfb468');
    southGrad.addColorStop(0.78, '#cfa052');
    southGrad.addColorStop(1, '#9e7030');
  } else {
    southGrad.addColorStop(0, 'rgba(186,148,92,.74)');
    southGrad.addColorStop(0.4, 'rgba(220,188,132,.80)');
    southGrad.addColorStop(0.8, 'rgba(208,174,116,.76)');
    southGrad.addColorStop(1, 'rgba(170,132,78,.74)');
  }
  ctx.fillStyle = southGrad;
  const southTop = Math.max(y, equatorY);
  if (southTop < y + h) ctx.fillRect(x, southTop, w, y + h - southTop);

  const startDeg = Math.max(-90, Math.floor((latDeg - 40) / 2) * 2);
  const endDeg = Math.min(90, Math.ceil((latDeg + 40) / 2) * 2);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  const fontSize = Math.max(7.5, Math.min(9.5, Math.round(w * 0.37)));
  ctx.font = `600 ${fontSize}px monospace`;
  const inkRgb = dark ? '232,244,254' : (enamel ? '18,34,42' : '20,48,66');
  const majorAlpha = dark ? 0.86 : (enamel ? 0.88 : 0.78);
  const midAlphaInk = dark ? 0.48 : (enamel ? 0.54 : 0.46);
  const minorAlpha = dark ? 0.24 : (enamel ? 0.28 : 0.22);
  const fadeZone = Math.max(14, h * 0.14);

  for (let d = startDeg; d <= endDeg; d += 2) {
    const ty = centerY - (d - latDeg) * pxPerDeg;
    if (ty < y + 2 || ty > y + h - 2) continue;
    const distEdge = Math.min(ty - y, y + h - ty);
    const isMajor = d % 20 === 0;
    const isMid = !isMajor && d % 10 === 0;
    const tickW = isMajor ? w * 0.34 : isMid ? w * 0.23 : w * 0.15;
    const tickAlpha = isMajor ? majorAlpha : isMid ? midAlphaInk : minorAlpha;
    ctx.beginPath();
    ctx.moveTo(x, ty);
    ctx.lineTo(x + tickW, ty);
    ctx.strokeStyle = `rgba(${inkRgb},${tickAlpha})`;
    ctx.lineWidth = isMajor ? 1.05 : 0.7;
    ctx.stroke();
    if (isMajor && distEdge > 9) {
      const labelFade = Math.min(1, (distEdge - 9) / fadeZone);
      const label = d === 0 ? '0°' : `${Math.abs(d)}`;
      ctx.fillStyle = `rgba(${inkRgb},${(majorAlpha * labelFade).toFixed(3)})`;
      ctx.fillText(label, x + w - 2.5, ty);
    }
  }

  if (enamel) {
    const sheen = ctx.createLinearGradient(x, y, x + w * 0.42, y);
    sheen.addColorStop(0, dark ? 'rgba(210,236,255,.10)' : 'rgba(255,255,255,.26)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(x, y, w * 0.42, h);
  }

  const edgeShade = ctx.createLinearGradient(x, y, x, y + h);
  const endAlpha = dark ? 0.56 : (enamel ? 0.38 : 0.22);
  const midAlpha = dark ? 0.14 : (enamel ? 0.08 : 0.04);
  edgeShade.addColorStop(0, `rgba(10,24,36,${endAlpha})`);
  edgeShade.addColorStop(0.16, `rgba(10,24,36,${midAlpha})`);
  edgeShade.addColorStop(0.5, 'rgba(10,24,36,0)');
  edgeShade.addColorStop(0.84, `rgba(10,24,36,${midAlpha})`);
  edgeShade.addColorStop(1, `rgba(10,24,36,${endAlpha})`);
  ctx.fillStyle = edgeShade;
  ctx.fillRect(x, y, w, h);

  ctx.beginPath();
  ctx.moveTo(x, centerY);
  ctx.lineTo(x + w, centerY);
  ctx.strokeStyle = enamel && !dark ? '#d6452e' : accent;
  ctx.lineWidth = enamel ? 1.35 : 1.25;
  ctx.stroke();

  ctx.restore();
}

export interface SurroundState {
  longitude: number;
  latitude: number;
  dark: boolean;
  accent: string;
  navigating: boolean;
  stationId: string;
}

export function drawGlobeSurround(ctx: Ctx2D, layout: GlobeLayout, state: SurroundState) {
  const { mode, boxS, boxX, boxY, cornerR, cx, cy, r, lonX, lonY, lonW, lonH, latX, latY, latW, latH } = layout;
  const { longitude, latitude, dark, accent, navigating, stationId } = state;

  if (mode === 'soyuz') {
    // Soft multi-layer diffused elevation shadow beneath the olive-gray metal housing
    for (const [dy, spread, alpha] of [
      [10, 4, dark ? 0.28 : 0.06],
      [6, 2, dark ? 0.34 : 0.09],
      [3, 0.5, dark ? 0.40 : 0.12],
    ] as const) {
      ctx.beginPath();
      ctx.roundRect(boxX - spread, boxY + dy, boxS + spread * 2, boxS + spread * 0.4, cornerR + spread);
      ctx.fillStyle = `rgba(18,26,22,${alpha})`;
      ctx.fill();
    }

    // Outer recessed bevel rim
    const bodyGrad = ctx.createLinearGradient(boxX, boxY, boxX + boxS, boxY + boxS);
    if (dark) {
      bodyGrad.addColorStop(0, '#3e4a43');
      bodyGrad.addColorStop(0.5, '#252e29');
      bodyGrad.addColorStop(1, '#121815');
    } else {
      bodyGrad.addColorStop(0, '#c4ccc4');
      bodyGrad.addColorStop(0.5, '#9ca69c');
      bodyGrad.addColorStop(1, '#788378');
    }
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxS, boxS, cornerR);
    ctx.fillStyle = bodyGrad; ctx.fill();

    // Main matte frosted olive-gray instrument faceplate (#9CA69C in light mode)
    const faceInset = 2.4;
    const faceX = boxX + faceInset;
    const faceY = boxY + faceInset;
    const faceS = boxS - faceInset * 2;
    const faceR = cornerR - 1.8;

    const shellGrad = ctx.createLinearGradient(faceX, faceY, faceX + faceS, faceY + faceS);
    if (dark) {
      shellGrad.addColorStop(0, '#303b34');
      shellGrad.addColorStop(0.45, '#242e28');
      shellGrad.addColorStop(1, '#1b231e');
    } else {
      shellGrad.addColorStop(0, '#aeb7ae');
      shellGrad.addColorStop(0.42, '#9da79d');
      shellGrad.addColorStop(1, '#8d978d');
    }
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(faceX, faceY, faceS, faceS, faceR);
    ctx.fillStyle = shellGrad; ctx.fill();
    ctx.clip();

    // Subtle matte frosted metal micro-grain (deterministic, zero-asset)
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.028)' : 'rgba(255,255,255,0.065)';
    for (let i = 0; i < 140; i++) {
      const gx = faceX + (((i * 97 + 13) % 199) / 199) * faceS;
      const gy = faceY + (((i * 53 + 29) % 193) / 193) * faceS;
      ctx.fillRect(gx, gy, 1.2, 1.2);
    }
    ctx.fillStyle = dark ? 'rgba(0,0,0,0.06)' : 'rgba(22,30,24,0.045)';
    for (let i = 0; i < 140; i++) {
      const gx = faceX + (((i * 71 + 41) % 197) / 197) * faceS;
      const gy = faceY + (((i * 113 + 7) % 191) / 191) * faceS;
      ctx.fillRect(gx, gy, 1.2, 1.2);
    }
    // Fine horizontal brushed-metal sheen lines
    ctx.fillStyle = dark ? 'rgba(220,235,224,0.018)' : 'rgba(255,255,255,0.035)';
    for (let y = faceY + 4; y < faceY + faceS; y += 6) {
      ctx.fillRect(faceX, y, faceS, 0.7);
    }

    const faceSheen = ctx.createRadialGradient(
      boxX + boxS * 0.24, boxY + boxS * 0.16, 4,
      boxX + boxS * 0.36, boxY + boxS * 0.30, boxS * 0.78,
    );
    faceSheen.addColorStop(0, dark ? 'rgba(200,220,206,.06)' : 'rgba(248,252,246,.18)');
    faceSheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = faceSheen;
    ctx.fillRect(faceX, faceY, faceS, faceS);
    ctx.restore();

    const rimGrad = ctx.createLinearGradient(boxX, boxY, boxX + boxS, boxY + boxS);
    rimGrad.addColorStop(0, dark ? 'rgba(206,226,212,.24)' : 'rgba(248,252,246,.65)');
    rimGrad.addColorStop(0.5, dark ? 'rgba(120,140,126,.08)' : 'rgba(120,132,120,.16)');
    rimGrad.addColorStop(1, dark ? 'rgba(4,8,6,.56)' : 'rgba(31,36,33,.32)');
    ctx.beginPath();
    ctx.roundRect(faceX + 0.5, faceY + 0.5, faceS - 1, faceS - 1, faceR - 0.4);
    ctx.strokeStyle = rimGrad; ctx.lineWidth = 1.0; ctx.stroke();

    // Top-left recessed matte amber-orange STATUS lamp (#E6994A) — cleanly separated from LON / Д
    const indX = latX;
    const indY = lonY + 0.5;
    const maxIndW = Math.max(26, lonX - latX - 34);
    const indW = Math.min(boxS * 0.145, maxIndW);
    const indH = Math.max(17, lonH * 0.94);
    if (indW >= 22) {
      // Outer recessed metal collar
      ctx.beginPath(); ctx.roundRect(indX - 2.2, indY - 2.2, indW + 4.4, indH + 4.4, 5.5);
      ctx.fillStyle = dark ? 'rgba(6,10,8,.68)' : 'rgba(42,50,44,.28)'; ctx.fill();
      ctx.beginPath(); ctx.roundRect(indX - 1.2, indY - 1.2, indW + 2.4, indH + 2.4, 4.6);
      ctx.strokeStyle = dark ? 'rgba(180,200,186,.20)' : 'rgba(246,250,244,.58)';
      ctx.lineWidth = 0.85; ctx.stroke();

      // Matte amber-orange lamp face
      const indGrad = ctx.createLinearGradient(indX, indY, indX, indY + indH);
      if (navigating) {
        indGrad.addColorStop(0, '#f4ba6c');
        indGrad.addColorStop(1, '#d8822e');
      } else {
        indGrad.addColorStop(0, '#f0aa5c');
        indGrad.addColorStop(0.55, '#e6994a');
        indGrad.addColorStop(1, '#d48234');
      }
      ctx.beginPath(); ctx.roundRect(indX, indY, indW, indH, 3.8);
      ctx.fillStyle = indGrad; ctx.fill();
      ctx.strokeStyle = dark ? 'rgba(26,16,8,.65)' : 'rgba(130,78,24,.50)';
      ctx.lineWidth = 0.8; ctx.stroke();

      ctx.beginPath(); ctx.roundRect(indX + 1.4, indY + 1, indW - 2.8, indH * 0.28, 1.5);
      ctx.fillStyle = 'rgba(255,250,240,.30)'; ctx.fill();

      const badgeFont = Math.max(5.2, Math.min(6.6, Math.round(indH * 0.29)));
      ctx.font = `700 ${badgeFont}px monospace`;
      ctx.fillStyle = '#1f2421';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('STATUS //', indX + indW / 2, indY + indH * 0.36, indW - 4);
      ctx.fillText(navigating ? 'TUNING' : stationId ? 'ON AIR' : 'LON IND.', indX + indW / 2, indY + indH * 0.70, indW - 4);
    }

    // Two-line stacked LON / Д label (zero collision with STATUS badge) & LAT / Ш label
    const microSize = Math.max(7, Math.round(boxS * 0.024));
    ctx.font = `700 ${microSize}px monospace`;
    const etchLight = dark ? 'rgba(210,224,214,.14)' : 'rgba(246,250,244,.48)';
    const etchDark = dark ? 'rgba(198,214,202,.80)' : 'rgba(31,36,33,.82)';
    const lonLabelX = lonX - 6;
    const lonMidY = lonY + lonH / 2;
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillStyle = etchLight;
    ctx.fillText('LON', lonLabelX, lonMidY - microSize * 0.52 + 0.7);
    ctx.fillText('/ Д', lonLabelX, lonMidY + microSize * 0.56 + 0.7);
    ctx.fillStyle = etchDark;
    ctx.fillText('LON', lonLabelX, lonMidY - microSize * 0.52);
    ctx.fillText('/ Д', lonLabelX, lonMidY + microSize * 0.56);

    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillStyle = etchLight; ctx.fillText('LAT / Ш', latX + latW / 2, latY - 3.8);
    ctx.fillStyle = etchDark; ctx.fillText('LAT / Ш', latX + latW / 2, latY - 4.6);

    // Right-side Russian/English bilingual etched telemetry readouts (matching spec panel 03)
    const rightX = boxX + boxS - Math.max(12, boxS * 0.042);
    const teleTiny = Math.max(5.5, Math.round(boxS * 0.0175));
    const teleNum = Math.max(8, Math.round(boxS * 0.030));
    const az = String(Math.round(((longitude % 360) + 360) % 360)).padStart(3, '0');
    const period = (87.2 + (Math.abs(latitude) % 12.4)).toFixed(1);
    const teleInk = dark ? 'rgba(182,198,188,.68)' : 'rgba(54,64,57,.76)';
    const teleSub = dark ? 'rgba(154,170,160,.52)' : 'rgba(66,76,69,.62)';

    ctx.textAlign = 'right'; ctx.textBaseline = 'top';
    let ty = lonY + 1;
    ctx.fillStyle = teleInk; ctx.font = `600 ${teleTiny}px monospace`;
    ctx.fillText('ВИТКИ', rightX, ty); ty += teleTiny + 1.5;
    ctx.fillStyle = teleSub; ctx.font = `500 ${teleTiny * 0.92}px monospace`;
    ctx.fillText('REVOLUTIONS', rightX, ty); ty += teleTiny + 2;
    ctx.fillStyle = teleInk; ctx.font = `600 ${teleNum}px monospace`;
    ctx.fillText('092', rightX, ty); ty += teleNum + 8;

    ctx.fillStyle = teleInk; ctx.font = `600 ${teleTiny}px monospace`;
    ctx.fillText('ПЕРИОД', rightX, ty); ty += teleTiny + 1.5;
    ctx.fillStyle = teleSub; ctx.font = `500 ${teleTiny * 0.92}px monospace`;
    ctx.fillText('PERIOD', rightX, ty); ty += teleTiny + 2;
    ctx.fillStyle = teleInk; ctx.font = `600 ${teleNum}px monospace`;
    ctx.fillText(period, rightX, ty); ty += teleNum + 1.5;
    ctx.fillStyle = teleSub; ctx.font = `500 ${teleTiny * 0.9}px monospace`;
    ctx.fillText('MIN', rightX, ty);

    const botY = boxY + boxS - Math.max(12, boxS * 0.042);
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = teleInk; ctx.font = `600 ${teleNum}px monospace`;
    ctx.fillText(`${az}°`, rightX, botY);
    ctx.fillStyle = teleSub; ctx.font = `500 ${teleTiny * 0.92}px monospace`;
    ctx.fillText('ANGLE', rightX, botY - teleNum - 2);
    ctx.fillStyle = teleInk; ctx.font = `600 ${teleTiny}px monospace`;
    ctx.fillText('УГОЛ', rightX, botY - teleNum - teleTiny - 3.5);

    // Restored previous-edition LON and LAT drums
    drawLonDrum(ctx, lonX, lonY, lonW, lonH, longitude, dark, accent, true);
    drawLatDrum(ctx, latX, latY, latW, latH, latitude, dark, accent, true);

    const flangeR = r + Math.max(9.5, boxS * 0.032);
    ctx.beginPath(); ctx.arc(cx + 1.5, cy + 2.5, flangeR, 0, Math.PI * 2);
    ctx.fillStyle = dark ? 'rgba(0,6,10,.48)' : 'rgba(24,34,28,.22)'; ctx.fill();

    const flangeGrad = ctx.createLinearGradient(cx - flangeR, cy - flangeR, cx + flangeR, cy + flangeR);
    if (dark) {
      flangeGrad.addColorStop(0, '#445049');
      flangeGrad.addColorStop(0.45, '#29322d');
      flangeGrad.addColorStop(1, '#141a17');
    } else {
      flangeGrad.addColorStop(0, '#c8d0c8');
      flangeGrad.addColorStop(0.48, '#9aa49a');
      flangeGrad.addColorStop(1, '#717c71');
    }
    ctx.beginPath(); ctx.arc(cx, cy, flangeR, 0, Math.PI * 2);
    ctx.fillStyle = flangeGrad; ctx.fill();

    const stepR = r + Math.max(4.4, boxS * 0.015);
    const bezelGrad = ctx.createLinearGradient(cx - stepR, cy - stepR, cx + stepR, cy + stepR);
    if (dark) {
      bezelGrad.addColorStop(0, '#0f1512');
      bezelGrad.addColorStop(0.55, '#242e29');
      bezelGrad.addColorStop(1, '#48564e');
    } else {
      bezelGrad.addColorStop(0, '#646f64');
      bezelGrad.addColorStop(0.52, '#99a399');
      bezelGrad.addColorStop(1, '#d2dad2');
    }
    ctx.beginPath(); ctx.arc(cx, cy, stepR, 0, Math.PI * 2);
    ctx.fillStyle = bezelGrad; ctx.fill();

    // Only keep the 4 micro-screws on the circular bezel flange (no outer corner screws)
    const screwRing = (flangeR + stepR) * 0.5;
    const microScrewR = Math.max(2.2, boxS * 0.0105);
    for (const [theta, slot] of [
      [Math.PI * 0.25, 0.45],
      [Math.PI * 0.75, -0.58],
      [Math.PI * 1.25, 0.82],
      [Math.PI * 1.75, -0.36],
    ]) {
      drawScrew(ctx, cx + Math.cos(theta) * screwRing, cy + Math.sin(theta) * screwRing, microScrewR, slot, dark);
    }

    ctx.beginPath(); ctx.arc(cx, cy, r + 1.8, 0, Math.PI * 2);
    ctx.fillStyle = dark ? '#040a08' : '#1b2824'; ctx.fill();
  } else if (mode === 'jewel') {
    ctx.beginPath(); ctx.roundRect(boxX, boxY + 4.5, boxS, boxS, cornerR);
    ctx.fillStyle = dark ? 'rgba(0,6,14,.42)' : 'rgba(84,162,226,.18)'; ctx.fill();

    const jewelGrad = ctx.createLinearGradient(boxX, boxY, boxX + boxS, boxY + boxS);
    if (dark) {
      jewelGrad.addColorStop(0, '#193a59');
      jewelGrad.addColorStop(0.52, '#112a43');
      jewelGrad.addColorStop(1, '#0c1f33');
    } else {
      jewelGrad.addColorStop(0, '#a6dffe');
      jewelGrad.addColorStop(0.52, '#8bcdfb');
      jewelGrad.addColorStop(1, '#79bff8');
    }
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxS, boxS, cornerR);
    ctx.fillStyle = jewelGrad; ctx.fill();

    const jewelRim = ctx.createLinearGradient(boxX, boxY, boxX + boxS, boxY + boxS);
    jewelRim.addColorStop(0, dark ? 'rgba(176,220,250,.26)' : 'rgba(255,255,255,.72)');
    jewelRim.addColorStop(0.5, dark ? 'rgba(120,176,216,.10)' : 'rgba(255,255,255,.26)');
    jewelRim.addColorStop(1, dark ? 'rgba(6,16,28,.40)' : 'rgba(48,128,196,.20)');
    ctx.beginPath(); ctx.roundRect(boxX + 0.6, boxY + 0.6, boxS - 1.2, boxS - 1.2, cornerR - 0.6);
    ctx.strokeStyle = jewelRim; ctx.lineWidth = 1.1; ctx.stroke();

    drawLonDrum(ctx, lonX, lonY, lonW, lonH, longitude, dark, accent);
    drawLatDrum(ctx, latX, latY, latW, latH, latitude, dark, accent);
  } else if (mode === 'field') {
    drawOrbitalHud(ctx, cx, cy, r, longitude, latitude, dark, accent, navigating);
  }
}
