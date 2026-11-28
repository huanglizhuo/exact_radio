// Speeds are degrees/second in the camera, pixels/second at the gesture boundary.
const degrees = 180 / Math.PI;
const decay = 0.285;
const scanSpeed = 45;
const scanResponse = 0.08; // 96% of cruise speed after 250 ms.
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const wrap = (value: number) => ((value + 180) % 360 + 360) % 360 - 180;

export interface GlobeInput {
  time: number; radius: number; mounted: boolean; searching: boolean; still: boolean;
  stationId: string; destination?: readonly number[];
  dragX: number; dragY: number; held: boolean; release: number; vx: number; vy: number;
}

export class GlobeCamera {
  longitude = 20;
  latitude = 18;
  pinOpacity = 1;
  private time = 0;
  private station = '';
  private searching = false;
  private dragX = 0;
  private dragY = 0;
  private release = 0;
  private speedX = 0;
  private speedY = 0;
  private landing?: {
    at: number; lon: number; lat: number; dx: number; dy: number;
    vx: number; vy: number; seconds: number;
  };

  private rotate(x: number, y: number) {
    this.longitude = wrap(this.longitude + x);
    // Ease movement toward either pole without flipping the map over.
    const towardPole = this.latitude * y > 0;
    const resistance = towardPole ? clamp((90 - Math.abs(this.latitude)) / 22, 0.15, 1) : 1;
    this.latitude = clamp(this.latitude + y * resistance, -89, 89);
  }

  update(input: GlobeInput): boolean {
    const { time, radius, mounted, searching, still, stationId, destination, held } = input;
    const startingSearch = searching && !this.searching;
    const changed = stationId !== this.station || searching !== this.searching;
    const dx = input.dragX - this.dragX, dy = input.dragY - this.dragY;
    const released = input.release !== this.release;
    const dt = mounted || released ? 0 : Math.max(0, (time - this.time) / 1000);
    if (changed || mounted) {
      // Replacing a stream can remount a surface. Keep its current velocity
      // throughout a search, including the wait before the next attempt.
      this.landing = undefined;
      this.pinOpacity = 1;
      if (stationId && destination && !searching) {
        const [lat, lon] = destination;
        const span = wrap(lon - this.longitude);
        if (still || (!this.searching && (mounted || !this.station))) {
          this.latitude = lat;
          this.longitude = lon;
          this.speedX = this.speedY = 0;
        } else {
          const lastFrame = time - (this.searching ? Math.min(dt, 0.09) * 1000 : 0);
          this.landing = { at: lastFrame, lon: this.longitude, lat: this.latitude,
            dx: span, dy: lat - this.latitude, vx: this.speedX, vy: this.speedY,
            seconds: 0.5 + 1.3 * Math.max(Math.abs(span), Math.abs(lat - this.latitude)) / 180 };
        }
      }
    }
    this.time = time;
    this.station = stationId;
    this.searching = searching;
    this.dragX = input.dragX;
    this.dragY = input.dragY;
    this.release = input.release;
    const perPixel = degrees / radius;
    if (held || dx || dy || still) this.speedX = this.speedY = 0;
    if (held || dx || dy) this.landing = undefined;
    if (dx || dy) {
      this.rotate(-dx * perPixel, dy * perPixel);
    }
    if (released && !held && !still && !searching && !changed && !mounted) {
      const speed = Math.hypot(input.vx, input.vy) * perPixel;
      const factor = speed < 12 ? 0 : perPixel * Math.min(1, 240 / speed);
      this.speedX = -input.vx * factor;
      this.speedY = input.vy * factor;
    }
    if (searching && !still && !held) {
      const step = startingSearch && !this.speedX && !this.speedY ? 0 : Math.min(dt, 0.12);
      const remaining = Math.exp(-step / scanResponse);
      const travel = scanResponse * (1 - remaining);
      this.longitude = wrap(this.longitude + scanSpeed * step + (this.speedX - scanSpeed) * travel);
      this.latitude = clamp(this.latitude + this.speedY * travel, -89, 89);
      this.speedX = scanSpeed + (this.speedX - scanSpeed) * remaining;
      this.speedY *= remaining;
      return true;
    }
    if (this.landing && destination) {
      const a = this.landing;
      const t = still ? 1 : clamp((time - a.at) / (a.seconds * 1000), 0, 1);
      const reveal = clamp((t - 0.72) / 0.28, 0, 1);
      this.pinOpacity = reveal * reveal * (3 - 2 * reveal);
      const elapsed = t * a.seconds;
      const eased = t * t * (3 - 2 * t);
      const rate = 6 * t * (1 - t) / a.seconds;
      // Carry incoming velocity briefly, even for a destination behind us.
      // Both the carry and its derivative reach zero at the destination.
      const fade = Math.exp(-elapsed / decay);
      const carry = elapsed * fade * (1 - t) ** 2;
      const carryRate = fade * ((1 - t) ** 2 * (1 - elapsed / decay) - 2 * t * (1 - t));
      this.longitude = wrap(a.lon + a.dx * eased + a.vx * carry);
      this.latitude = clamp(a.lat + a.dy * eased + a.vy * carry, -90, 90);
      this.speedX = a.dx * rate + a.vx * carryRate;
      this.speedY = a.dy * rate + a.vy * carryRate;
      if (t < 1) return true;
      this.landing = undefined;
    }
    if (Math.hypot(this.speedX, this.speedY) <= 2.5) {
      this.speedX = this.speedY = 0;
      return false;
    }
    const remaining = Math.exp(-dt / decay);
    const travel = decay * (1 - remaining);
    this.rotate(this.speedX * travel, this.speedY * travel);
    this.speedX *= remaining;
    this.speedY *= remaining;
    return true;
  }
}
