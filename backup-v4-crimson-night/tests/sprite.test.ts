import { describe, expect, it } from 'vitest';
import { WARRIOR_ATLAS_A, WARRIOR_ATLAS_B, WARRIOR_ATLAS_SIZE, WARRIOR_LAYERS } from '../src/character/sprite/warriorData';
import { WARRIOR_SCARF } from '../src/character/sprite/warriorPose';

describe('layered warrior sprite data', () => {
  const [AW, AH] = WARRIOR_ATLAS_SIZE;

  it('has the expected anatomy layers, back to front, hat last', () => {
    const names = WARRIOR_LAYERS.map((l) => l.name);
    for (const n of ['hair_back', 'cloak', 'skirt', 'scabbard', 'sash_band', 'sash_knot', 'sleeve_l', 'mantle', 'collar', 'hat']) expect(names).toContain(n);
    expect(names.indexOf('hair_back')).toBeLessThan(names.indexOf('cloak'));
    expect(names.indexOf('cloak')).toBeLessThan(names.indexOf('mantle'));
    expect(names.indexOf('mantle')).toBeLessThan(names.indexOf('hat'));
    expect(new Set(names).size).toBe(names.length);
  });

  it('every layer rect fits the atlas and sits inside the 1000-unit figure box', () => {
    for (const l of WARRIOR_LAYERS) {
      expect(l.rx).toBeGreaterThanOrEqual(0);
      expect(l.ry).toBeGreaterThanOrEqual(0);
      expect(l.rx + l.w).toBeLessThanOrEqual(AW);
      expect(l.ry + l.h).toBeLessThanOrEqual(AH);
      expect(l.ox).toBeGreaterThan(-50);
      expect(l.ox + l.w).toBeLessThan(1050);
      expect(l.oy + l.h).toBeLessThan(1050);
    }
  });

  it('atlas rects never overlap', () => {
    const L = WARRIOR_LAYERS;
    for (let i = 0; i < L.length; i++)
      for (let j = i + 1; j < L.length; j++) {
        const a = L[i], b = L[j];
        const sep = a.rx + a.w <= b.rx || b.rx + b.w <= a.rx || a.ry + a.h <= b.ry || b.ry + b.h <= a.ry;
        expect(sep, `${a.name} vs ${b.name}`).toBe(true);
      }
  });

  it('deformation parameters are finite and cloth layers move with the wind', () => {
    for (const l of WARRIOR_LAYERS) {
      for (const v of [l.mode, l.p0, l.p1, l.breath, l.lean, l.ax, l.ay, l.k, l.spd, l.phase]) expect(Number.isFinite(v)).toBe(true);
      if (l.mode > 0) expect(l.p1).toBeGreaterThan(l.p0);
    }
    const moving = WARRIOR_LAYERS.filter((l) => l.mode > 0).map((l) => l.name);
    for (const n of ['skirt', 'cloak', 'cloak_wing', 'hair_back', 'tassel']) expect(moving).toContain(n);
  });

  it('atlases are embedded PNG data (not external images)', () => {
    expect(WARRIOR_ATLAS_A.startsWith('data:image/png;base64,')).toBe(true);
    expect(WARRIOR_ATLAS_B.startsWith('data:image/png;base64,')).toBe(true);
  });
});

describe('warrior sash pose', () => {
  it('has two tails rooted at the waist knot, inside the figure box', () => {
    expect(WARRIOR_SCARF.tails.length).toBe(2);
    for (const t of WARRIOR_SCARF.tails) {
      expect(t.rootA[0]).toBeGreaterThan(450);
      expect(t.rootA[0]).toBeLessThan(650);
      expect(t.rootA[1]).toBeGreaterThan(540);
      expect(t.rootA[1]).toBeLessThan(680);
      expect(t.length).toBeGreaterThan(100);
      expect(t.length).toBeLessThan(500);
    }
  });

  it('has body colliders for the torso, the robe and the head', () => {
    expect(WARRIOR_SCARF.colliders.length).toBeGreaterThanOrEqual(3);
    for (const c of WARRIOR_SCARF.colliders) expect(c.r).toBeGreaterThan(10);
  });
});
