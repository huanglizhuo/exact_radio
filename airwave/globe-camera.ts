// Speeds are degrees/second in the camera, pixels/second at the gesture boundary.
const degrees = 180 / Math.PI;
const decay = 0.285;
const cruiseSpeed = 110;
const launchResponse = 0.085;
const cruiseRelax = 0.9;
const minBrakeAngle = 115;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const wrap = (value: number) => ((value + 180) % 360 + 360) % 360 - 180;

export interface GlobeInput {
  time: number; radius: number; mounted: boolean; searching: boolean; aiming: boolean; still: boolean;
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
  private aiming = false;
  private searchPeak = 190;
  private searchElapsed = 0;
  private dragX = 0;
  private dragY = 0;
  private release = 0;
  private speedX = 0;
  private speedY = 0;
  private landing?: {
    at: number; lon: number; lat: number; dx: number; dy: number;
    vx: number; seconds: number; locked: boolean;
  };

  private rotate(x: number, y: number) {
    this.longitude = wrap(this.longitude + x);
    // Ease movement toward either pole without flipping the map over.
    const towardPole = this.latitude * y > 0;
    const resistance = towardPole ? clamp((90 - Math.abs(this.latitude)) / 22, 0.15, 1) : 1;
    this.latitude = clamp(this.latitude + y * resistance, -89, 89);
  }

  update(input: GlobeInput): boolean {
    const { time, radius, mounted, searching, aiming, still, stationId, destination, held } = input;
    const startingSearch = searching && !this.searching;
    const changed = stationId !== this.station || searching !== this.searching || (this.aiming && !aiming);
    const dx = input.dragX - this.dragX, dy = input.dragY - this.dragY;
    const released = input.release !== this.release;
    const dt = mounted || released ? 0 : Math.max(0, (time - this.time) / 1000);

    if (startingSearch) {
      // Subtle natural impulse variation (175..214 deg/s) like flicking a physical globe.
      this.searchPeak = 175 + ((Math.abs(Math.round(time)) * 37) % 40);
      this.searchElapsed = 0;
    }

    if (changed || mounted) {
      this.landing = undefined;
      this.pinOpacity = 1;
      if (stationId && destination && !searching && !aiming) {
        const [lat, lon] = destination;
        if (still || (!this.searching && (mounted || !this.station))) {
          this.latitude = lat;
          this.longitude = lon;
          this.speedX = this.speedY = 0;
        } else {
          const lastFrame = time - (this.searching ? Math.min(dt, 0.09) * 1000 : 0);
          if (this.searching || this.speedX > 20) {
            // Strictly forward unidirectional coast-to-land (NEVER reverses direction).
            const v0 = Math.max(45, this.speedX);
            let forward = ((lon - this.longitude) % 360 + 360) % 360;
            // Ensure enough braking arc so high speed never slams to a halt.
            const minArc = Math.max(minBrakeAngle, v0 * 0.62);
            if (forward < minArc) forward += 360;
            // For C1-continuous cubic Hermite p'(t) = (1-t)[v0*T + t(6D - 3*v0*T)],
            // choosing T = 1.75*D/v0 guarantees strictly positive monotonic deceleration
            // with zero overshoot and exact velocity handoff at t=0.
            let seconds = clamp((1.75 * forward) / v0, 0.85, 1.75);
            if (v0 * seconds > 1.92 * forward) {
              forward += 360;
              seconds = clamp((1.75 * forward) / v0, 0.95, 1.85);
            }
            this.landing = {
              at: lastFrame, lon: this.longitude, lat: this.latitude,
              dx: forward, dy: lat - this.latitude, vx: v0, seconds, locked: true,
            };
          } else {
            // Direct smooth settle when not coming from a shuffle spin (e.g., history/favorite tap).
            const span = wrap(lon - this.longitude);
            const seconds = 0.55 + 0.95 * Math.max(Math.abs(span), Math.abs(lat - this.latitude)) / 180;
            this.landing = {
              at: lastFrame, lon: this.longitude, lat: this.latitude,
              dx: span, dy: lat - this.latitude, vx: 0, seconds, locked: false,
            };
          }
        }
      }
    }

    this.time = time;
    this.station = stationId;
    this.searching = searching;
    this.aiming = aiming;
    this.dragX = input.dragX;
    this.dragY = input.dragY;
    this.release = input.release;

    const perPixel = degrees / radius;
    const shuffleBusy = searching || Boolean(this.landing?.locked);

    if (!shuffleBusy) {
      if (held || dx || dy || still) this.speedX = this.speedY = 0;
      if (held || dx || dy) this.landing = undefined;
      if (dx || dy) {
        this.rotate(-dx * perPixel, dy * perPixel);
      }
      if (released && !held && !still && !changed && !mounted) {
        const speed = Math.hypot(input.vx, input.vy) * perPixel;
        // Only fast deliberate flicks coast with inertia; slow drags and careful stops halt cleanly on target.
        const factor = speed < 65 ? 0 : perPixel * Math.min(1, 240 / speed);
        this.speedX = -input.vx * factor;
        this.speedY = input.vy * factor;
      }
    }

    if (searching && !still) {
      const step = startingSearch && !this.speedX && !this.speedY ? 0 : Math.min(dt, 0.12);
      this.searchElapsed += step;
      // High-speed flywheel impulse that relaxes gently toward comfortable cruise if network is slow.
      const relax = Math.exp(-Math.max(0, this.searchElapsed - 0.35) / cruiseRelax);
      const targetSpeed = cruiseSpeed + (this.searchPeak - cruiseSpeed) * relax;
      const remaining = Math.exp(-step / launchResponse);
      const travel = launchResponse * (1 - remaining);
      this.longitude = wrap(this.longitude + targetSpeed * step + (this.speedX - targetSpeed) * travel);
      this.speedX = targetSpeed + (this.speedX - targetSpeed) * remaining;
      // Graceful latitude relaxation toward a calm mid-band while continents sweep by.
      const latTarget = clamp(this.latitude * 0.4, -18, 18);
      this.latitude = clamp(this.latitude + (latTarget - this.latitude) * (1 - Math.exp(-step / 0.85)), -89, 89);
      this.speedY = 0;
      return true;
    }

    if (this.landing && destination) {
      const a = this.landing;
      const t = still ? 1 : clamp((time - a.at) / (a.seconds * 1000), 0, 1);
      const reveal = clamp((t - 0.76) / 0.24, 0, 1);
      this.pinOpacity = reveal * reveal * (3 - 2 * reveal);
      if (a.vx > 0) {
        // C1-continuous cubic Hermite: exact velocity handoff v0 at t=0, zero velocity at t=1, zero reversal.
        const t2 = t * t;
        const t3 = t2 * t;
        const h1 = 3 * t2 - 2 * t3;
        const h2 = t - 2 * t2 + t3;
        const dh1 = 6 * t * (1 - t);
        const dh2 = 1 - 4 * t + 3 * t2;
        const vT = a.vx * a.seconds;
        this.longitude = wrap(a.lon + a.dx * h1 + vT * h2);
        this.speedX = (a.dx * dh1 + vT * dh2) / a.seconds;
        const latEase = 1 - (1 - t) * (1 - t) * (1 - t);
        this.latitude = clamp(a.lat + a.dy * latEase, -89, 89);
        this.speedY = 0;
      } else {
        const eased = t * t * (3 - 2 * t);
        const rate = 6 * t * (1 - t) / a.seconds;
        this.longitude = wrap(a.lon + a.dx * eased);
        this.latitude = clamp(a.lat + a.dy * eased, -89, 89);
        this.speedX = a.dx * rate;
        this.speedY = a.dy * rate;
      }
      if (t < 1) return true;
      this.speedX = this.speedY = 0;
      this.landing = undefined;
      return false;
    }

    if (Math.hypot(this.speedX, this.speedY) <= 4.0) {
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
