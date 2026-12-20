export interface Station {
  id: string;
  name: string;
  tagline: string;
  stream: string;
  fallback: string;
  favicon: string;
  country: string;
  countryEn: string;
  countryCode: string;
  flag: string;
  tags: string[];
  hasCoordinates: boolean;
  lat: number;
  lon: number;
}

export interface DialPick {
  rev: number;
  station: Station | null;
  note: string;
}

export interface CountryCount {
  cc: string;
  country: string;
  count: number;
  flag: string;
}

export interface FootRow {
  station: Station;
  at: number;
  startsDay: boolean;
}

export interface Footprint {
  latest: Station | null;
  countryCount: number;
  stationCount: number;
  countries: CountryCount[];
  recent: FootRow[];
}

export type MoodPreset = '' | 'night' | 'sunset' | 'focus';

export interface Prefs {
  regions: string[];
  genre: string;
  tuningStatic: boolean;
  globeTheme: string;
  curatedMode: boolean;
  mood: MoodPreset;
}

export interface GlobeAim {
  lat: number;
  lon: number;
  moving: boolean;
  cc: string;
  exact: boolean;
  label: string;
}

export interface GradientLike {
  addColorStop(offset: number, color: string): void;
}

/** Minimal Canvas2D interface shared by Web <canvas>, mobile-globe.html, and unit tests. */
export interface Ctx2D {
  fillStyle: string | GradientLike;
  strokeStyle: string | GradientLike;
  lineWidth: number;
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetY?: number;
  lineCap?: string;
  lineJoin?: string;
  globalAlpha: number;
  font: string;
  textAlign: string;
  textBaseline: string;
  save(): void;
  restore(): void;
  clip(): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  drawImage?(image: HTMLCanvasElement, x: number, y: number, w: number, h: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  beginPath(): void;
  closePath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arc(x: number, y: number, radius: number, startAngle: number, endAngle: number, counterclockwise?: boolean): void;
  roundRect(x: number, y: number, w: number, h: number, radii?: number | number[]): void;
  ellipse?(x: number, y: number, rx: number, ry: number, rot: number, start: number, end: number): void;
  quadraticCurveTo?(cpx: number, cpy: number, x: number, y: number): void;
  setLineDash?(segments: number[]): void;
  translate(x: number, y: number): void;
  rotate(angle: number): void;
  scale(x: number, y: number): void;
  stroke(): void;
  fill(fillRule?: 'nonzero' | 'evenodd'): void;
  measureText(text: string): { width: number };
  strokeText?(text: string, x: number, y: number, maxWidth?: number): void;
  fillText(text: string, x: number, y: number, maxWidth?: number): void;
  createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): GradientLike;
  createLinearGradient(x0: number, y0: number, x1: number, y1: number): GradientLike;
}

export interface Frame {
  time: number;
  width: number;
  height: number;
  cause: string;
  mounted?: number;
  causes?: string[];
  pixelWidth?: number;
  pixelHeight?: number;
  scale?: number;
}

export interface SurfaceMap {
  shuffleGlobe: [
    searching: boolean,
    stationId: string,
    stationLat: number,
    stationLon: number,
    precise: boolean,
    cc: string,
    still: boolean,
    dark: boolean,
    dragX?: number,
    dragY?: number,
    held?: boolean,
    release?: number,
    vx?: number,
    vy?: number,
    aiming?: boolean,
    theme?: string,
    texture?: import('./soyuz-earth').SoyuzTexture,
  ];
}
