import { describe, expect, it } from 'vitest';
import { WARRIOR_ATLAS_A, WARRIOR_ATLAS_B, WARRIOR_ATLAS_SIZE, WARRIOR_LAYERS } from '../src/character/sprite/warriorData';
import { WARRIOR_SCARF } from '../src/character/sprite/warriorPose';

describe('layered warrior sprite data', () => {
  const [AW, AH] = WARRIOR_ATLAS_SIZE;

  it('has the expected anatomy layers, back to front, hat last', () => {
    const names = WARRIOR_LAYERS.map((l) => l.name);
    for (const n of ['hair_back', 'robe', 'flare', 'cape', 'sash_band', 'sash_knot', 'sleeve', 'sword', 'hand', 'hair_front', 'hat']) expect(names).toContain(n);
    expect(names.indexOf('hair_back')).toBeLessThan(names.indexOf('robe'));
    expect(names.indexOf('robe')).toBeLessThan(names.indexOf('flare'));
    expect(names.indexOf('flare')).toBeLessThan(names.indexOf('cape'));
    expect(names.indexOf('cape')).toBeLessThan(names.indexOf('hat'));
    expect(names[names.length - 1]).toBe('hat');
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
    for (const n of ['robe', 'flare', 'cape', 'sleeve', 'hair_back', 'hair_front', 'tassel']) expect(moving).toContain(n);
    // the sword is rigid: the blade stays straight
    expect(moving).not.toContain('sword');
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
      expect(t.rootA[0]).toBeGreaterThan(380);
      expect(t.rootA[0]).toBeLessThan(650);
      expect(t.rootA[1]).toBeGreaterThan(600);
      expect(t.rootA[1]).toBeLessThan(800);
      expect(t.length).toBeGreaterThan(100);
      expect(t.length).toBeLessThan(500);
    }
  });

  it('has body colliders for the torso, the robe and the head', () => {
    expect(WARRIOR_SCARF.colliders.length).toBeGreaterThanOrEqual(3);
    for (const c of WARRIOR_SCARF.colliders) expect(c.r).toBeGreaterThan(10);
  });
});

describe('V4.2 sketch-based silhouette (the selected sketch must stay recognisable)', () => {
  const by = (n: string) => WARRIOR_LAYERS.find((l) => l.name === n)!;

  it('keeps the sketch proportions: hat on top, wide torn flare on the left, diagonal blade on the right', () => {
    const minX = Math.min(...WARRIOR_LAYERS.map((l) => l.ox));
    const maxX = Math.max(...WARRIOR_LAYERS.map((l) => l.ox + l.w));
    const minY = Math.min(...WARRIOR_LAYERS.map((l) => l.oy));
    expect(by('hat').oy).toBe(minY);                       // the conical hat is the highest thing
    expect(by('hat').w).toBeGreaterThan(200);              // a broad douli, not a small cap
    expect(minX).toBeLessThan(300);                        // the flare spreads far to the left
    expect(maxX).toBeGreaterThan(780);                     // the Jian reaches far to the right
    expect(by('flare').ox).toBeLessThan(by('robe').ox + 40);
  });

  it('the sword is long, wider than tall (diagonal, not vertical) and rigid', () => {
    const sw = by('sword');
    expect(sw.w).toBeGreaterThan(230);
    expect(sw.h).toBeGreaterThan(90);
    expect(sw.w).toBeGreaterThan(sw.h * 1.6);
    expect(sw.mode).toBe(0);
  });

  it('the sash is a slim accent: its painted band is much smaller than the robe', () => {
    const band = by('sash_band'), robe = by('robe');
    expect(band.h).toBeLessThan(robe.h * 0.15);
    expect(band.w * band.h).toBeLessThan(robe.w * robe.h * 0.1);
  });
});
