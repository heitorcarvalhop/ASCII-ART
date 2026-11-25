import { describe, it, expect } from 'vitest';
import { generateTree } from '../src/environment/Tree';
import { generateBlades, groundY, inPond } from '../src/environment/Blades';
import { PALETTES, SCENE_IDS } from '../src/config/Palettes';

/** luminance of an sRGB hex colour (0..1, rec.709 weights on the encoded values: enough to compare darkness) */
const luma = (hex: number) => ((hex >> 16) & 255) * 0.2126 / 255 + ((hex >> 8) & 255) * 0.7152 / 255 + (hex & 255) * 0.0722 / 255;

describe('procedural tree (space colonization)', () => {
  const t = generateTree(7);

  it('is deterministic for a seed and differs between seeds', () => {
    const again = generateTree(7);
    expect(again.segCount).toBe(t.segCount);
    expect(Array.from(again.segs.slice(0, 64))).toEqual(Array.from(t.segs.slice(0, 64)));
    expect(generateTree(8).segCount).not.toBe(t.segCount);
  });

  it('grows a real branching skeleton with thousands of individual leaves', () => {
    expect(t.segCount).toBeGreaterThan(900);
    expect(t.leafCount).toBeGreaterThan(2000);
    expect(t.leafCount).toBeLessThan(20000);
  });

  it('stays inside the screen and keeps its crown in the left half', () => {
    for (let i = 0; i < t.leafCount; i++) {
      const x = t.leaves[i * 8], y = t.leaves[i * 8 + 1];
      expect(x).toBeGreaterThan(-0.2);
      expect(x).toBeLessThan(1.0);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(0.7);
    }
  });

  it('is thickest at the trunk and thin at the twigs (pipe model)', () => {
    let trunkW = 0, tipW = 1;
    for (let i = 0; i < t.segCount; i++) {
      const w = Math.max(t.segs[i * 8 + 4], t.segs[i * 8 + 5]);
      const y = t.segs[i * 8 + 1];
      if (y > 0.8) trunkW = Math.max(trunkW, w);
      tipW = Math.min(tipW, Math.min(t.segs[i * 8 + 4], t.segs[i * 8 + 5]));
    }
    expect(trunkW).toBeGreaterThan(0.025);
    expect(tipW).toBeLessThan(0.004);
  });

  it('is asymmetric: more crown mass on one side of the trunk than the other', () => {
    let left = 0, right = 0;
    for (let i = 0; i < t.leafCount; i++) (t.leaves[i * 8] < 0.215 ? left++ : right++);
    expect(Math.abs(left - right) / (left + right)).toBeGreaterThan(0.05);
  });

  it('leaves use the full tone range (deep shadow to lit tips) and a few hot highlights', () => {
    let min = 1, max = 0, hot = 0;
    for (let i = 0; i < t.leafCount; i++) {
      const tone = t.leaves[i * 8 + 4];
      min = Math.min(min, tone);
      max = Math.max(max, tone);
      hot += t.leaves[i * 8 + 7];
    }
    expect(min).toBeLessThan(0.15);
    expect(max).toBeGreaterThan(0.85);
    expect(hot / t.leafCount).toBeGreaterThan(0.01);
    expect(hot / t.leafCount).toBeLessThan(0.2);
  });
});

describe('blade grass', () => {
  const back = generateBlades('back', 11);
  const front = generateBlades('front', 11);

  it('builds thousands of individual blades per layer, deterministically', () => {
    expect(back.count).toBeGreaterThan(4000);
    expect(front.count).toBeGreaterThan(900);
    const again = generateBlades('back', 11);
    expect(again.count).toBe(back.count);
    expect(Array.from(again.a.slice(0, 40))).toEqual(Array.from(back.a.slice(0, 40)));
  });

  it('varies height, width, lean and tone (no repeated blade)', () => {
    const uniq = (arr: Float32Array, k: number) => new Set(Array.from({ length: Math.min(500, back.count) }, (_, i) => arr[i * 4 + k].toFixed(7))).size;
    expect(uniq(back.a, 2)).toBeGreaterThan(300);
    expect(uniq(back.a, 3)).toBeGreaterThan(300);
    expect(uniq(back.b, 0)).toBeGreaterThan(300);
    expect(uniq(back.b, 2)).toBeGreaterThan(300);
  });

  it('is sorted far -> near so nearer blades paint over farther ones', () => {
    for (const d of [back, front]) for (let i = 1; i < d.count; i++) expect(d.a[i * 4 + 1]).toBeGreaterThanOrEqual(d.a[(i - 1) * 4 + 1]);
  });

  it('keeps the water free of blades and the far field dense with breathing gaps', () => {
    let inWater = 0;
    for (let i = 0; i < back.count; i++) {
      const x = back.a[i * 4], y = back.a[i * 4 + 1];
      // tufts on the ground profile follow the terrain; the field bands (flat y) skip the pond
      if (inPond(x, y, 0)) inWater++;
    }
    expect(inWater / back.count).toBeLessThan(0.02);
    // gaps: dense and sparse 0.1-wide columns exist
    const cols = new Array(18).fill(0);
    for (let i = 0; i < back.count; i++) cols[Math.min(17, Math.floor(back.a[i * 4] / 0.1))]++;
    expect(Math.max(...cols) / Math.max(1, Math.min(...cols))).toBeGreaterThan(1.3);
  });

  it('ground profile: hillock on the left, cliff on the right, low in the middle', () => {
    expect(groundY(0.2)).toBeLessThan(0.9);
    expect(groundY(0.9 * 1.78)).toBeLessThan(0.82);
    expect(groundY(1.0)).toBeGreaterThan(0.9);
  });
});

describe('chromatic palettes', () => {
  it('provides the three directions with distinct moons', () => {
    expect(SCENE_IDS).toEqual(['crimsonNight', 'midnightWuxia', 'bloodMoon']);
    const moons = SCENE_IDS.map((id) => PALETTES[id].moonMid);
    expect(new Set(moons).size).toBe(3);
  });

  it('Crimson Night follows the brief (black sky, grey atmosphere, crimson reds, silver contours)', () => {
    const p = PALETTES.crimsonNight;
    expect(p.skyTop).toBe(0x030305);
    expect(p.skyLow).toBe(0x0c0d12);
    expect(p.mountain).toBe(0x191b23);
    expect(p.fog).toBe(0x414550);
    expect(p.silver).toBe(0xa6abb5);
    expect(p.red).toEqual([0x450509, 0x8e0d19, 0xc51f30, 0xe83a43]);
  });

  it('every palette keeps the sky and ground dark (no light washes)', () => {
    for (const id of SCENE_IDS) {
      const p = PALETTES[id];
      expect(luma(p.skyTop)).toBeLessThan(0.05);
      expect(luma(p.skyLow)).toBeLessThan(0.12);
      expect(luma(p.rock)).toBeLessThan(0.06);
      expect(luma(p.mountain)).toBeLessThan(0.14);
    }
  });

  it('glyph ramps brighten monotonically', () => {
    for (const id of SCENE_IDS) {
      const n = PALETTES[id].neutral.map(luma);
      for (let i = 1; i < n.length; i++) expect(n[i]).toBeGreaterThan(n[i - 1]);
      const r = PALETTES[id].red.map(luma);
      for (let i = 1; i < r.length; i++) expect(r[i]).toBeGreaterThan(r[i - 1]);
    }
  });
});
