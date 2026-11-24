import { describe, it, expect } from 'vitest';
import { REGIONS, Kind } from '../src/character/anatomy';
import { tube, smooth, poly, sampleSpline, ellipse, scallop } from '../src/character/shapes';

const NUM = /-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi;

describe('figure anatomy (procedural regions)', () => {
  it('fits the shader region budget (MAXR = 512) and has unique ids', () => {
    expect(REGIONS.length).toBeGreaterThan(80);
    expect(REGIONS.length).toBeLessThanOrEqual(512);
    const ids = REGIONS.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every region has drawable, finite geometry inside a sane box', () => {
    for (const r of REGIONS) {
      expect(r.fill.length + (r.stroke?.length ?? 0), r.id).toBeGreaterThan(0);
      const all = [...r.fill, ...(r.stroke ?? []).map((s) => s.d), ...(r.clip ? [r.clip] : [])];
      for (const d of all) {
        expect(d.startsWith('M'), `${r.id}: path must start with M`).toBe(true);
        const nums = (d.match(NUM) ?? []).map(Number);
        expect(nums.length, r.id).toBeGreaterThan(3);
        for (const v of nums) {
          expect(Number.isFinite(v), r.id).toBe(true);
          expect(Math.abs(v), `${r.id} coordinate out of range`).toBeLessThan(2500);
        }
      }
      for (const s of r.stroke ?? []) expect(s.w, r.id).toBeGreaterThan(0);
    }
  });

  it('material parameters are valid', () => {
    for (const r of REGIONS) {
      expect(Object.values(Kind)).toContain(r.mat.kind);
      expect([0, 1, 2]).toContain(r.mat.windMode);
      expect(r.mat.tone, r.id).toBeGreaterThanOrEqual(0);
      expect(r.mat.tone, r.id).toBeLessThanOrEqual(1.5);
    }
  });

  it('contains the anatomy the design requires (head, hair, hands, sword, scarf wrap)', () => {
    const has = (re: RegExp) => REGIONS.some((r) => re.test(r.id));
    for (const re of [/face/, /hair/, /hand|finger/, /blade/, /grip|pommel/, /sleeve/, /bracer/, /boot/, /belt/, /scarf/]) expect(has(re), String(re)).toBe(true);
    expect(REGIONS.some((r) => r.group === 'sword')).toBe(true);
    expect(REGIONS.some((r) => r.group === 'head')).toBe(true);
    expect(REGIONS.some((r) => r.mat.windMode === 1)).toBe(true); // wind-driven hair strands
  });
});

describe('shape toolkit', () => {
  it('smooth() builds a closed Catmull-Rom path through the points', () => {
    const d = smooth([[0, 0], [10, 0], [10, 10], [0, 10]], { closed: true });
    expect(d.startsWith('M')).toBe(true);
    expect(d.trim().endsWith('Z')).toBe(true);
  });

  it('poly() output has one command per point', () => {
    const d = poly([[0, 0], [1, 1], [2, 0]]);
    expect((d.match(/[ML]/g) ?? []).length).toBe(3);
  });

  it('sampleSpline() walks the curve with the requested widths', () => {
    const s = sampleSpline([[0, 0], [50, 0], [100, 40]], [4, 8, 2], 5);
    expect(s.length).toBeGreaterThan(10);
    const first = s[0], last = s[s.length - 1];
    expect(first.x).toBeCloseTo(0, 5);
    expect(first.y).toBeCloseTo(0, 5);
    expect(last.x).toBeCloseTo(100, 0);
    expect(first.w).toBeCloseTo(4, 3);
    expect(last.w).toBeCloseTo(2, 3);
    for (const p of s) expect(Math.hypot(p.tx, p.ty)).toBeCloseTo(1, 3); // unit tangents
  });

  it('tube() produces a closed outline with round caps and finite numbers', () => {
    const d = tube([[0, 0], [60, 10], [120, 0]], [10, 14, 6], { capS: true, capE: true });
    expect(d.startsWith('M')).toBe(true);
    for (const v of (d.match(NUM) ?? []).map(Number)) expect(Number.isFinite(v)).toBe(true);
  });

  it('ellipse() and scallop() return the requested point counts', () => {
    expect(ellipse([0, 0], 10, 5, 0, 20).length).toBeGreaterThanOrEqual(20);
    expect(scallop([0, 0], [100, 0], 6, 4).length).toBeGreaterThan(6);
  });
});

import { STANDING_REGIONS, STANDING_SCARF } from '../src/character/StandingFigure';

describe('standing swordsman (v3 figure)', () => {
  it('fits the region budget, unique ids, finite geometry', () => {
    expect(STANDING_REGIONS.length).toBeGreaterThan(30);
    expect(STANDING_REGIONS.length).toBeLessThanOrEqual(512);
    const ids = STANDING_REGIONS.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of STANDING_REGIONS) {
      expect(r.fill.length + (r.stroke?.length ?? 0), r.id).toBeGreaterThan(0);
      const all = [...r.fill, ...(r.stroke ?? []).map((s) => s.d), ...(r.clip ? [r.clip] : [])];
      for (const d of all) {
        expect(d.startsWith('M'), `${r.id}: path must start with M`).toBe(true);
        for (const v of (d.match(NUM) ?? []).map(Number)) {
          expect(Number.isFinite(v), r.id).toBe(true);
          expect(Math.abs(v), `${r.id} coordinate out of range`).toBeLessThan(1400);
        }
      }
    }
  });

  it('has the Wuxia identity: conical hat, hair, robe, sash, hand and a legible Jian', () => {
    const has = (re: RegExp) => STANDING_REGIONS.some((r) => re.test(r.id));
    for (const re of [/^hat$/, /hair/, /robe/, /sash/, /hand/, /scabbard/, /grip/, /pommel/, /guard/, /tassel/, /boot/]) expect(has(re), String(re)).toBe(true);
    expect(STANDING_REGIONS.some((r) => r.group === 'sword')).toBe(true);
    expect(STANDING_REGIONS.some((r) => r.mat.windMode === 1)).toBe(true); // hair and sash tails stream downwind
    expect(STANDING_REGIONS.filter((r) => r.mat.red > 0).length).toBeGreaterThan(2); // crimson accents
  });

  it('keeps every figure point inside the 1000-unit figure space and above the ground line', () => {
    for (const r of STANDING_REGIONS) {
      for (const d of r.fill) {
        const nums = (d.match(NUM) ?? []).map(Number);
        for (let i = 0; i + 1 < nums.length; i += 2) expect(nums[i + 1], r.id).toBeLessThanOrEqual(960);
      }
    }
  });

  it('scarf pose is well-formed', () => {
    expect(STANDING_SCARF.tails.length).toBeGreaterThanOrEqual(2);
    for (const t of STANDING_SCARF.tails) {
      expect(t.rows).toBeGreaterThan(8);
      expect(t.length).toBeGreaterThan(100);
    }
    for (const c of STANDING_SCARF.colliders) expect(c.r).toBeGreaterThan(0);
  });
});
