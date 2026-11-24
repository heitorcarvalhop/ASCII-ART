import { describe, it, expect } from 'vitest';
import { Simplex3 } from '../src/utils/noise';
import { WindField, WindSample } from '../src/physics/WindField';
import { Cloth } from '../src/physics/Cloth';
import { Scarf } from '../src/character/Scarf';
import * as THREE from 'three';

describe('Simplex3 noise', () => {
  it('is deterministic for a seed and differs between seeds', () => {
    const a = new Simplex3(7), b = new Simplex3(7), c = new Simplex3(8);
    let diff = 0;
    for (let i = 0; i < 50; i++) {
      const x = i * 0.37, y = i * 0.11, z = i * 0.23;
      expect(a.noise(x, y, z)).toBe(b.noise(x, y, z));
      diff += Math.abs(a.noise(x, y, z) - c.noise(x, y, z));
    }
    expect(diff).toBeGreaterThan(1);
  });

  it('stays within [-1, 1] and fbm is finite', () => {
    const n = new Simplex3(3);
    let min = 1, max = -1;
    for (let i = 0; i < 4000; i++) {
      const v = n.noise(i * 0.173, i * 0.071, i * 0.029);
      min = Math.min(min, v);
      max = Math.max(max, v);
      expect(Number.isFinite(n.fbm(i * 0.05, i * 0.02, 0.3, 4))).toBe(true);
    }
    expect(min).toBeGreaterThanOrEqual(-1);
    expect(max).toBeLessThanOrEqual(1);
    expect(max - min).toBeGreaterThan(1); // actually varies
  });
});

describe('WindField', () => {
  const run = (seed: number, strength = 1) => {
    void seed;
    const w = new WindField();
    w.strength = strength;
    const out: WindSample = { x: 0, y: 0, z: 0 };
    const trace: number[] = [];
    for (let i = 0; i < 600; i++) {
      w.update(1 / 60);
      w.sample(600, 400, out);
      trace.push(out.x, out.y, out.z, w.envelope);
    }
    return trace;
  };

  it('is deterministic (same update sequence -> identical samples)', () => {
    expect(run(1)).toEqual(run(1));
  });

  it('always returns finite values with a bounded envelope over a long run', () => {
    const w = new WindField();
    const out: WindSample = { x: 0, y: 0, z: 0 };
    let maxEnv = 0, minEnv = 9;
    for (let i = 0; i < 60 * 600; i++) {
      w.update(1 / 60);
      if (i % 30 === 0) {
        w.sample((i * 7) % 1400, (i * 13) % 1000, out);
        expect(Number.isFinite(out.x + out.y + out.z)).toBe(true);
      }
      maxEnv = Math.max(maxEnv, w.envelope);
      minEnv = Math.min(minEnv, w.envelope);
    }
    expect(minEnv).toBeGreaterThan(0.1);
    expect(maxEnv).toBeLessThan(1.8);
    expect(maxEnv - minEnv).toBeGreaterThan(0.3); // calm and gust phases both occur
  });

  it('strength scales the wind and zero strength is silent on the mean flow', () => {
    const calm = run(1, 0);
    const strong = run(1, 1);
    const meanAbs = (t: number[]) => {
      let s = 0;
      for (let i = 0; i < t.length; i += 4) s += Math.abs(t[i]);
      return s / (t.length / 4);
    };
    expect(meanAbs(calm)).toBeLessThan(meanAbs(strong) * 0.2);
  });

  it('impulse decays automatically', () => {
    const w = new WindField();
    w.impulse = 1;
    for (let i = 0; i < 600; i++) w.update(1 / 60);
    expect(w.impulse).toBeLessThan(0.01);
  });
});

describe('Cloth (PBD ribbon)', () => {
  const make = () =>
    new Cloth({
      cols: 5, rows: 30, widthRoot: 30, widthTip: 40, length: 400,
      rootA: [400, 300, 0], rootB: [400, 330, 0], dir: [1, 0.1, 0],
      pinnedRows: 2, gravity: 90, groundY: 936,
      colliders: [{ a: [450, 400], b: [520, 700], r: 80 }], colliderSkipRows: 8, seed: 3,
    });

  it('stays finite, bounded in stretch and above the ground during a long soak', () => {
    const cloth = make();
    const wind = new WindField();
    wind.strength = 1.6;
    wind.gust = 1.6;
    let maxStretch = 0, maxY = -1e9;
    for (let i = 0; i < 60 * 40; i++) {
      wind.update(1 / 60);
      cloth.step(1 / 60, wind, 1);
      const s = cloth.stats();
      expect(s.finite).toBe(true);
      maxStretch = Math.max(maxStretch, s.maxStretch);
      for (let p = 0; p < cloth.count; p++) maxY = Math.max(maxY, cloth.pos[p * 3 + 1]);
    }
    expect(maxStretch).toBeLessThan(1.5);
    expect(maxY).toBeLessThanOrEqual(936 + 1);
  });

  it('keeps the pinned root rows in place', () => {
    const cloth = make();
    const wind = new WindField();
    const before = Array.from(cloth.pos.slice(0, 2 * cloth.cols * 3));
    for (let i = 0; i < 600; i++) {
      wind.update(1 / 60);
      cloth.step(1 / 60, wind, 1);
    }
    const after = Array.from(cloth.pos.slice(0, 2 * cloth.cols * 3));
    after.forEach((v, i) => expect(v).toBeCloseTo(before[i], 3));
  });

  it('is reproducible for the same wind sequence', () => {
    const sim = () => {
      const c = make();
      const w = new WindField();
      for (let i = 0; i < 300; i++) {
        w.update(1 / 60);
        c.step(1 / 60, w, 1);
      }
      return Array.from(c.pos);
    };
    expect(sim()).toEqual(sim());
  });

  it('leaves the collider capsule free of free-hanging rows', () => {
    const cloth = make();
    const wind = new WindField();
    for (let i = 0; i < 900; i++) {
      wind.update(1 / 60);
      cloth.step(1 / 60, wind, 1);
    }
    // distance of every collidable particle to the capsule axis must be >= radius (small tolerance)
    const a = [450, 400], b = [520, 700], r = 80;
    let worst = 1e9;
    for (let p = 8 * cloth.cols; p < cloth.count; p++) {
      const px = cloth.pos[p * 3], py = cloth.pos[p * 3 + 1];
      const abx = b[0] - a[0], aby = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((px - a[0]) * abx + (py - a[1]) * aby) / (abx * abx + aby * aby)));
      worst = Math.min(worst, Math.hypot(px - (a[0] + abx * t), py - (a[1] + aby * t)));
    }
    expect(worst).toBeGreaterThan(r - 6);
  });
});

describe('Scarf (two tails)', () => {
  it('survives 60 s of strong wind without NaNs or runaway stretch', () => {
    const scarf = new Scarf({ base: new THREE.Color(0xc41e2c) });
    const wind = new WindField();
    wind.strength = 2;
    wind.gust = 2;
    let maxStretch = 0;
    for (let i = 0; i < 60 * 60; i++) {
      wind.update(1 / 60);
      scarf.update(1 / 60, wind, i / 60, 1, 1);
      for (const c of scarf.cloths) {
        const s = c.stats();
        expect(s.finite).toBe(true);
        maxStretch = Math.max(maxStretch, s.maxStretch);
      }
    }
    expect(maxStretch).toBeLessThan(1.6);
    scarf.dispose();
  }, 120_000);

  it('copes with irregular frame times (hitches)', () => {
    const scarf = new Scarf({ base: new THREE.Color(0xc41e2c) });
    const wind = new WindField();
    const dts = [1 / 144, 1 / 30, 0.05, 1 / 60, 0.0005, 1 / 240, 0.05, 1 / 20];
    for (let i = 0; i < 2000; i++) {
      const dt = dts[i % dts.length];
      wind.update(dt);
      scarf.update(dt, wind, i * 0.02, 1, 1);
    }
    for (const c of scarf.cloths) {
      const s = c.stats();
      expect(s.finite).toBe(true);
      expect(s.maxStretch).toBeLessThan(2);
    }
    scarf.dispose();
  }, 120_000);
});

import { STANDING_SCARF } from '../src/character/StandingFigure';

describe('standing-pose scarf', () => {
  it('stays finite, stretch-bounded and above the ground over 40 s of gusty wind', () => {
    const scarf = new Scarf({ base: new THREE.Color(0xc41e2c), pose: STANDING_SCARF });
    const wind = new WindField();
    const dt = 1 / 60;
    let maxStretch = 0, finite = true, maxY = -1e9;
    for (let i = 0; i < 40 * 60; i++) {
      wind.update(dt);
      scarf.update(dt, wind, i * dt, 1, 1);
      for (const c of scarf.cloths) {
        const s = c.stats();
        maxStretch = Math.max(maxStretch, s.maxStretch);
        finite = finite && s.finite;
        for (let k = 1; k < c.pos.length; k += 3) maxY = Math.max(maxY, c.pos[k]);
      }
    }
    expect(finite).toBe(true);
    expect(maxStretch).toBeLessThan(1.6); // same tolerance as the kneeling-pose soak (units of length)
    expect(maxY).toBeLessThan(950); // never below the ground line (940 + tolerance)
    // the long tail streams downwind (+x) away from the nape at x ~ 520
    const c0 = scarf.cloths[0];
    const tipX = c0.pos[(c0.rows - 1) * c0.cols * 3];
    expect(tipX).toBeGreaterThan(560);
  }, 60000);
});
