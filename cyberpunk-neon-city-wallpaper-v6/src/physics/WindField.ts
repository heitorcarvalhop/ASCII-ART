import { Simplex3 } from '../utils/noise';

export interface WindSample {
  x: number;
  y: number;
  z: number;
}

/**
 * Global procedural wind shared by cloth, hair, vegetation, fog and particles.
 *
 * wind(p, t) = mean flow * envelope(t) + curl-noise turbulence
 *  - envelope: slow fBm remapped into calm / breeze / gust phases
 *  - gust:     a travelling front so that the gust arrives at different places at different times
 *  - turbulence: divergence-free (curl) 2D field advected by the mean flow, plus z flutter
 *
 * World units: 1000 units == screen height. +x is "downwind" (to the right).
 */
export class WindField {
  private n = new Simplex3(90210);
  private n2 = new Simplex3(4242);
  /** direction of the mean wind in the xy-plane (radians, 0 == +x) */
  direction = -0.13;
  /** 0..2 global strength multiplier (user setting) */
  strength = 1;
  /** 0..2 gust multiplier (user setting) */
  gust = 1;
  /** extra impulse (mouse interaction etc.), decays automatically */
  impulse = 0;

  private time = 0;
  private envelopeValue = 0.5;

  update(dt: number) {
    this.time += dt;
    this.impulse *= Math.exp(-dt * 1.6);
    // calm 0.15 .. gust 1.0 with long dwell times (period ~ 20-35 s)
    const slow = this.n.fbm(this.time * 0.045, 11.3, 0.7, 2) * 0.5 + 0.5; // 0..1
    const fast = this.n2.noise(this.time * 0.35, 3.1, 1.9) * 0.5 + 0.5;
    const phase = smooth(0.35, 0.8, slow);
    this.envelopeValue = 0.2 + 0.55 * slow + this.gust * 0.5 * phase * (0.55 + 0.45 * fast);
  }

  /** Scalar 0..~1.5 describing how strong the wind currently is (for UI / audio-style feedback). */
  get envelope() {
    return this.envelopeValue * this.strength;
  }

  /** Sample the wind velocity (units/s) at world position. */
  sample(px: number, py: number, out: WindSample, scale = 1) {
    const t = this.time;
    const env = (this.envelopeValue + this.impulse) * this.strength;
    // travelling gust front: moves downwind at ~420 u/s
    const front = Math.sin((px - t * 420) * 0.0042 + this.n.noise(py * 0.002, t * 0.2, 0) * 2.0) * 0.5 + 0.5;
    const gustBoost = 1 + this.gust * 0.55 * front * smooth(0.5, 0.95, this.envelopeValue);

    const cd = Math.cos(this.direction);
    const sd = Math.sin(this.direction);
    const base = 260 * env * gustBoost;

    // curl noise (2D): v = (dN/dy, -dN/dx), sampled by central differences
    const k = 0.0035;
    const e = 6;
    const ax = px - t * 150;
    const nx1 = this.n.fbm((ax + e) * k, py * k, t * 0.25, 3);
    const nx0 = this.n.fbm((ax - e) * k, py * k, t * 0.25, 3);
    const ny1 = this.n.fbm(ax * k, (py + e) * k, t * 0.25, 3);
    const ny0 = this.n.fbm(ax * k, (py - e) * k, t * 0.25, 3);
    const cx = (ny1 - ny0) / (2 * e * k);
    const cy = -(nx1 - nx0) / (2 * e * k);
    const turb = 62 * (0.35 + env);

    const flutter = this.n2.noise(ax * 0.006, py * 0.006, t * 1.3);

    // downstream-travelling flutter waves (the source of the ripples that run along streamers and silk):
    // they travel at roughly the mean wind speed and have a wavelength of ~150-300 units
    const ph = this.n.noise(py * 0.008, t * 0.25, 5.0) * 2.2;
    const w1 = Math.sin(px * 0.021 - t * 5.4 + ph);
    const w2 = Math.sin(px * 0.037 - t * 8.6 + ph * 1.7 + 1.3);
    const w3 = Math.cos(px * 0.016 - t * 4.1 + ph * 0.6);
    const amp = (0.35 + env) * (0.65 + 0.35 * gustBoost);

    out.x = (base * cd + cx * turb * 0.011) * scale;
    out.y = (base * sd + cy * turb * 0.011 - env * 18 * (0.5 + 0.5 * flutter) + (w3 * 85 + w2 * 30) * amp) * scale;
    out.z = (flutter * (60 + 150 * env) + (w1 * 190 + w2 * 90) * amp) * scale;
    return out;
  }
}

function smooth(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
