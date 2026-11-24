/**
 * Parametric shape toolkit: everything the anatomy is built from.
 * Catmull-Rom splines are converted to cubic Béziers; `tube` sweeps a variable-width profile along a
 * spline (limbs, strands, folds); helpers return SVG path syntax used only as notation for Path2D.
 */

export type P = [number, number];

const f = (n: number) => (Math.round(n * 100) / 100).toString();

/** Closed or open smooth curve through points (Catmull-Rom -> cubic Bézier). `sharp` indices keep corners. */
export function smooth(pts: P[], o: { closed?: boolean; sharp?: number[]; k?: number } = {}): string {
  const closed = o.closed ?? true;
  const k = (o.k ?? 1) / 6;
  const n = pts.length;
  const sharp = new Set(o.sharp ?? []);
  const at = (i: number): P => (closed ? pts[((i % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const s1 = sharp.has(((i % n) + n) % n);
    const s2 = sharp.has((((i + 1) % n) + n) % n);
    const c1: P = s1 ? p1 : [p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k];
    const c2: P = s2 ? p2 : [p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k];
    d += `C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return closed ? d + 'Z' : d;
}

export function poly(pts: P[], closed = true): string {
  return 'M' + pts.map((p) => `${f(p[0])} ${f(p[1])}`).join('L') + (closed ? 'Z' : '');
}

function cr(p0: number, p1: number, p2: number, p3: number, t: number) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}
function crd(p0: number, p1: number, p2: number, p3: number, t: number) {
  const t2 = t * t;
  return 0.5 * ((-p0 + p2) + 2 * (2 * p0 - 5 * p1 + 4 * p2 - p3) * t + 3 * (-p0 + 3 * p1 - 3 * p2 + p3) * t2);
}

export interface Sample {
  x: number;
  y: number;
  tx: number;
  ty: number;
  w: number;
  u: number;
}

/** Dense samples along an open Catmull-Rom spline with a smoothly interpolated width profile. */
export function sampleSpline(pts: P[], widths: number[], step = 3): Sample[] {
  const n = pts.length;
  const at = (i: number) => pts[Math.max(0, Math.min(n - 1, i))];
  const wa = (i: number) => widths[Math.max(0, Math.min(n - 1, i))];
  const out: Sample[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const m = Math.max(2, Math.ceil(len / step));
    for (let j = 0; j < m; j++) {
      const t = j / m;
      const x = cr(p0[0], p1[0], p2[0], p3[0], t);
      const y = cr(p0[1], p1[1], p2[1], p3[1], t);
      let tx = crd(p0[0], p1[0], p2[0], p3[0], t);
      let ty = crd(p0[1], p1[1], p2[1], p3[1], t);
      const l = Math.hypot(tx, ty) || 1;
      tx /= l;
      ty /= l;
      const w = cr(wa(i - 1), wa(i), wa(i + 1), wa(i + 2), t);
      out.push({ x, y, tx, ty, w: Math.max(0.2, w), u: (i + t) / (n - 1) });
    }
  }
  const p = at(n - 1), q = at(n - 2);
  let tx = p[0] - q[0], ty = p[1] - q[1];
  const l = Math.hypot(tx, ty) || 1;
  tx /= l;
  ty /= l;
  out.push({ x: p[0], y: p[1], tx, ty, w: Math.max(0.2, wa(n - 1)), u: 1 });
  return out;
}

/**
 * Variable-width tube along a spline: limbs, folds, strands. `widths` are full widths.
 * Round caps by default (set false for flat cut ends).
 */
export function tube(pts: P[], widths: number[], o: { step?: number; capS?: boolean; capE?: boolean } = {}): string {
  const s = sampleSpline(pts, widths, o.step ?? 3);
  const left: P[] = [], right: P[] = [];
  for (const a of s) {
    const nx = -a.ty, ny = a.tx;
    left.push([a.x + (nx * a.w) / 2, a.y + (ny * a.w) / 2]);
    right.push([a.x - (nx * a.w) / 2, a.y - (ny * a.w) / 2]);
  }
  // round caps: sweep a half circle (decreasing angle) starting at the left (end) / right (start) edge
  const cap = (c: Sample, startAngle: number): P[] => {
    const r = c.w / 2;
    const out: P[] = [];
    const steps = 8;
    for (let i = 1; i < steps; i++) {
      const a = startAngle - (Math.PI * i) / steps;
      out.push([c.x + Math.cos(a) * r, c.y + Math.sin(a) * r]);
    }
    return out;
  };
  const poly2: P[] = [...left];
  const e = s[s.length - 1];
  const st = s[0];
  if (o.capE !== false) poly2.push(...cap(e, Math.atan2(e.ty, e.tx) + Math.PI / 2));
  poly2.push(...right.reverse());
  if (o.capS !== false) poly2.push(...cap(st, Math.atan2(st.ty, st.tx) - Math.PI / 2));
  return poly(poly2);
}

/** Centre line of a tube as an open smooth stroke path (for seams, folds, embroidery). */
export function line(pts: P[]): string {
  return smooth(pts, { closed: false });
}

/** Wavy cloth hem from a to b: `n` scallops of amplitude `amp`, bulging along +normal. Returns points. */
export function scallop(a: P, b: P, n: number, amp: number, phase = 0): P[] {
  const out: P[] = [];
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l, ny = dx / l;
  const steps = n * 4;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const w = Math.abs(Math.sin((t * n + phase) * Math.PI));
    out.push([a[0] + dx * t + nx * amp * (w - 0.5), a[1] + dy * t + ny * amp * (w - 0.5)]);
  }
  return out;
}

export function ellipse(c: P, rx: number, ry: number, rot = 0, n = 14): P[] {
  const out: P[] = [];
  const cs = Math.cos(rot), sn = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    out.push([c[0] + x * cs - y * sn, c[1] + x * sn + y * cs]);
  }
  return out;
}

export function xf(pts: P[], origin: P, angle: number, scale: number): P[] {
  const cs = Math.cos(angle), sn = Math.sin(angle);
  return pts.map(([x, y]) => [origin[0] + (x * cs - y * sn) * scale, origin[1] + (x * sn + y * cs) * scale]);
}

export const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
