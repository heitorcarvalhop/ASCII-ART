import { WindField, WindSample } from './WindField';

export interface ClothOptions {
  cols: number; // particles across (>=2)
  rows: number; // particles along (>=2)
  /** rest width at the root / tip */
  widthRoot: number;
  widthTip: number;
  length: number;
  /** root edge: left & right world positions (the strip is pinned here) */
  rootA: [number, number, number];
  rootB: [number, number, number];
  /** initial direction the strip extends in (unit-ish vector, world) */
  dir: [number, number, number];
  /** how many leading rows are pinned (>=1). Row 1 pinned gives a stiffer, directed root. */
  pinnedRows?: number;
  gravity?: number; // u/s^2 (y down)
  /** aerodynamic drag coefficient (surface normal force) */
  aero?: number;
  /** tangent (skin) drag coefficient */
  skin?: number;
  /** velocity damping per second (0..1 retained fraction of velocity per second) */
  damping?: number;
  stiffnessAlong?: number;
  stiffnessAcross?: number;
  stiffnessBend?: number;
  iterations?: number;
  /** how strongly the strip follows the wind speed (mass inverse) */
  responsiveness?: number;
  groundY?: number;
  seed?: number;
  /** 2D capsule colliders (figure units), extruded along z: the cloth is pushed out of them */
  /** leading rows exempt from collision so the strip can emerge from inside the body (e.g. from the nape) */
  colliderSkipRows?: number;
  colliders?: { a: [number, number]; b: [number, number]; r: number }[];
}

/**
 * Position-Based-Dynamics / Verlet ribbon in 3D.
 * Structural + shear + bend constraints, per-triangle aerodynamic forces (so the cloth flaps,
 * twists and folds on itself in the orthographic z axis), ground collision.
 */
export class Cloth {
  readonly cols: number;
  readonly rows: number;
  readonly count: number;
  readonly pos: Float32Array; // xyz
  private prev: Float32Array;
  private acc: Float32Array;
  private invMass: Float32Array;
  readonly normals: Float32Array;
  readonly indices: Uint16Array;
  readonly uvs: Float32Array;

  private cA: Uint16Array;
  private cB: Uint16Array;
  private cRest: Float32Array;
  private cK: Float32Array;
  private nC = 0;

  private root: Float32Array; // current anchor positions for pinned rows (cols*pinnedRows*3)
  readonly pinnedRows: number;
  private opts: Required<Omit<ClothOptions, 'rootA' | 'rootB' | 'dir'>> & Pick<ClothOptions, 'rootA' | 'rootB' | 'dir'>;
  private w: WindSample = { x: 0, y: 0, z: 0 };
  private restDir: [number, number, number];
  private rootOffsetA: [number, number, number] = [0, 0, 0];
  private rootOffsetB: [number, number, number] = [0, 0, 0];
  private accumulator = 0;
  private time = 0;

  constructor(o: ClothOptions) {
    this.opts = {
      pinnedRows: 1,
      gravity: 220,
      aero: 0.0005,
      skin: 0.0003,
      damping: 0.62,
      stiffnessAlong: 1,
      stiffnessAcross: 0.9,
      stiffnessBend: 0.05,
      iterations: 14,
      responsiveness: 1,
      groundY: 1e9,
      seed: 1,
      colliders: [],
      colliderSkipRows: 6,
      ...o,
    } as ClothOptions & Required<Omit<ClothOptions, 'rootA' | 'rootB' | 'dir'>> as never;
    this.cols = o.cols;
    this.rows = o.rows;
    this.count = this.cols * this.rows;
    this.pinnedRows = this.opts.pinnedRows;
    this.pos = new Float32Array(this.count * 3);
    this.prev = new Float32Array(this.count * 3);
    this.acc = new Float32Array(this.count * 3);
    this.invMass = new Float32Array(this.count).fill(1);
    this.normals = new Float32Array(this.count * 3);
    this.uvs = new Float32Array(this.count * 2);
    this.root = new Float32Array(this.cols * this.pinnedRows * 3);

    const dl = Math.hypot(o.dir[0], o.dir[1], o.dir[2]);
    this.restDir = [o.dir[0] / dl, o.dir[1] / dl, o.dir[2] / dl];

    const segLen = o.length / (this.rows - 1);
    for (let j = 0; j < this.rows; j++) {
      const tj = j / (this.rows - 1);
      const width = o.widthRoot + (o.widthTip - o.widthRoot) * tj;
      for (let i = 0; i < this.cols; i++) {
        const ti = i / (this.cols - 1);
        const idx = j * this.cols + i;
        // lerp across the root edge, scaled by local width
        const cx = (o.rootA[0] + o.rootB[0]) * 0.5;
        const cy = (o.rootA[1] + o.rootB[1]) * 0.5;
        const cz = (o.rootA[2] + o.rootB[2]) * 0.5;
        const ex = o.rootB[0] - o.rootA[0];
        const ey = o.rootB[1] - o.rootA[1];
        const ez = o.rootB[2] - o.rootA[2];
        const el = Math.hypot(ex, ey, ez) || 1;
        const s = (ti - 0.5) * width;
        const sag = Math.sin(tj * Math.PI) * 0;
        const p = [
          cx + (ex / el) * s + this.restDir[0] * segLen * j,
          cy + (ey / el) * s + this.restDir[1] * segLen * j + sag,
          cz + (ez / el) * s + this.restDir[2] * segLen * j,
        ];
        this.pos[idx * 3] = this.prev[idx * 3] = p[0];
        this.pos[idx * 3 + 1] = this.prev[idx * 3 + 1] = p[1];
        this.pos[idx * 3 + 2] = this.prev[idx * 3 + 2] = p[2];
        this.uvs[idx * 2] = ti;
        this.uvs[idx * 2 + 1] = tj;
        if (j < this.pinnedRows) {
          this.invMass[idx] = 0;
        } else {
          // tip is lighter => reacts faster
          this.invMass[idx] = (1 + 0.8 * tj) * this.opts.responsiveness;
        }
      }
    }
    for (let j = 0; j < this.pinnedRows; j++)
      for (let i = 0; i < this.cols; i++) {
        const idx = j * this.cols + i;
        const r = (j * this.cols + i) * 3;
        this.root[r] = this.pos[idx * 3];
        this.root[r + 1] = this.pos[idx * 3 + 1];
        this.root[r + 2] = this.pos[idx * 3 + 2];
      }

    // ---- constraints
    const maxC = this.count * 8;
    this.cA = new Uint16Array(maxC);
    this.cB = new Uint16Array(maxC);
    this.cRest = new Float32Array(maxC);
    this.cK = new Float32Array(maxC);
    const add = (a: number, b: number, k: number) => {
      const dx = this.pos[a * 3] - this.pos[b * 3];
      const dy = this.pos[a * 3 + 1] - this.pos[b * 3 + 1];
      const dz = this.pos[a * 3 + 2] - this.pos[b * 3 + 2];
      this.cA[this.nC] = a;
      this.cB[this.nC] = b;
      this.cRest[this.nC] = Math.hypot(dx, dy, dz);
      this.cK[this.nC] = k;
      this.nC++;
    };
    const { stiffnessAlong: kl, stiffnessAcross: kc, stiffnessBend: kb } = this.opts;
    for (let j = 0; j < this.rows; j++)
      for (let i = 0; i < this.cols; i++) {
        const a = j * this.cols + i;
        if (i + 1 < this.cols) add(a, a + 1, kc);
        if (j + 1 < this.rows) add(a, a + this.cols, kl);
        if (i + 1 < this.cols && j + 1 < this.rows) {
          add(a, a + this.cols + 1, kc * 0.7);
          add(a + 1, a + this.cols, kc * 0.7);
        }
        if (j + 2 < this.rows) add(a, a + 2 * this.cols, kb);
        if (i + 2 < this.cols) add(a, a + 2, kb * 0.8);
      }

    // ---- triangles
    const idx: number[] = [];
    for (let j = 0; j < this.rows - 1; j++)
      for (let i = 0; i < this.cols - 1; i++) {
        const a = j * this.cols + i;
        const b = a + 1;
        const c = a + this.cols;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    this.indices = new Uint16Array(idx);
    this.computeNormals();
  }

  /** Update where the root edge is pinned (e.g. breathing offset). Offsets are added to the initial root. */
  setRootOffset(a: [number, number, number], b: [number, number, number] = a) {
    this.rootOffsetA = a;
    this.rootOffsetB = b;
  }

  step(dtFrame: number, wind: WindField, timeScale = 1) {
    // fixed 1/120s substeps for stability; clamp to avoid spiral of death
    const h = 1 / 120;
    this.accumulator += Math.min(dtFrame, 0.05) * timeScale;
    while (this.accumulator >= h) {
      this.accumulator -= h;
      this.time += h;
      this.substep(h, wind);
    }
    this.computeNormals();
  }

  private substep(h: number, wind: WindField) {
    const { pos, prev, acc, invMass } = this;
    const { gravity, aero, skin, damping, iterations, groundY } = this.opts;
    acc.fill(0);

    // ---- aerodynamic forces per triangle
    const idx = this.indices;
    const w = this.w;
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const e1x = pos[b] - pos[a], e1y = pos[b + 1] - pos[a + 1], e1z = pos[b + 2] - pos[a + 2];
      const e2x = pos[c] - pos[a], e2y = pos[c + 1] - pos[a + 1], e2z = pos[c + 2] - pos[a + 2];
      let nx = e1y * e2z - e1z * e2y;
      let ny = e1z * e2x - e1x * e2z;
      let nz = e1x * e2y - e1y * e2x;
      const area2 = Math.hypot(nx, ny, nz);
      if (area2 < 1e-6) continue;
      nx /= area2; ny /= area2; nz /= area2;
      const cx = (pos[a] + pos[b] + pos[c]) / 3;
      const cy = (pos[a + 1] + pos[b + 1] + pos[c + 1]) / 3;
      wind.sample(cx, cy, w);
      const vx = ((pos[a] - prev[a]) + (pos[b] - prev[b]) + (pos[c] - prev[c])) / (3 * h);
      const vy = ((pos[a + 1] - prev[a + 1]) + (pos[b + 1] - prev[b + 1]) + (pos[c + 1] - prev[c + 1])) / (3 * h);
      const vz = ((pos[a + 2] - prev[a + 2]) + (pos[b + 2] - prev[b + 2]) + (pos[c + 2] - prev[c + 2])) / (3 * h);
      const rx = w.x - vx, ry = w.y - vy, rz = w.z - vz;
      const rn = rx * nx + ry * ny + rz * nz;
      // pressure along the normal (flapping) + skin friction along the flow (drag)
      const area = area2 * 0.5;
      const fn = aero * rn * Math.abs(rn) * 0.02 * area; // quadratic pressure
      const fs = skin * area;
      const fx = (nx * fn + (rx - nx * rn) * fs) / 3;
      const fy = (ny * fn + (ry - ny * rn) * fs) / 3;
      const fz = (nz * fn + (rz - nz * rn) * fs) / 3;
      for (const q of [a, b, c]) {
        acc[q] += fx;
        acc[q + 1] += fy;
        acc[q + 2] += fz;
      }
    }

    // ---- verlet integration
    const damp = Math.pow(damping, h);
    for (let i = 0; i < this.count; i++) {
      const k = i * 3;
      if (invMass[i] === 0) continue;
      const m = invMass[i];
      const vx = (pos[k] - prev[k]) * damp;
      const vy = (pos[k + 1] - prev[k + 1]) * damp;
      const vz = (pos[k + 2] - prev[k + 2]) * damp;
      prev[k] = pos[k];
      prev[k + 1] = pos[k + 1];
      prev[k + 2] = pos[k + 2];
      let dx = vx + acc[k] * m * h * h * 60;
      let dy = vy + (acc[k + 1] * m * 60 + gravity) * h * h;
      let dz = vz + acc[k + 2] * m * h * h * 60;
      // clamp the per-substep displacement (~800 u/s): keeps gust spikes from tearing the strip apart
      const dl = Math.hypot(dx, dy, dz);
      if (dl > 6.5) {
        const sc = 6.5 / dl;
        dx *= sc; dy *= sc; dz *= sc;
      }
      pos[k] += dx;
      pos[k + 1] += dy;
      pos[k + 2] += dz;
    }

    // ---- pin root rows
    this.applyRoot();

    // ---- constraint projection
    for (let it = 0; it < iterations; it++) {
      for (let c = 0; c < this.nC; c++) {
        const a = this.cA[c] * 3, b = this.cB[c] * 3;
        const wa = invMass[this.cA[c]], wb = invMass[this.cB[c]];
        const ws = wa + wb;
        if (ws === 0) continue;
        const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
        const len = Math.hypot(dx, dy, dz) || 1e-6;
        const diff = ((len - this.cRest[c]) / len) * this.cK[c] / ws;
        pos[a] += dx * diff * wa;
        pos[a + 1] += dy * diff * wa;
        pos[a + 2] += dz * diff * wa;
        pos[b] -= dx * diff * wb;
        pos[b + 1] -= dy * diff * wb;
        pos[b + 2] -= dz * diff * wb;
      }
      this.applyRoot();
    }

    // ---- body colliders (torso / head capsules): push particles out along the closest-point normal
    for (const col of this.opts.colliders) {
      const abx = col.b[0] - col.a[0], aby = col.b[1] - col.a[1];
      const ab2 = abx * abx + aby * aby || 1;
      for (let i = this.opts.colliderSkipRows * this.cols; i < this.count; i++) {
        const k = i * 3;
        let t = ((pos[k] - col.a[0]) * abx + (pos[k + 1] - col.a[1]) * aby) / ab2;
        t = Math.max(0, Math.min(1, t));
        const cx = col.a[0] + abx * t, cy = col.a[1] + aby * t;
        const dx = pos[k] - cx, dy = pos[k + 1] - cy;
        const d = Math.hypot(dx, dy);
        if (d < col.r && d > 1e-4) {
          const push = (col.r - d) / d;
          pos[k] += dx * push;
          pos[k + 1] += dy * push;
          // inelastic contact: remove the inward velocity component
          prev[k] += dx * push * 0.6;
          prev[k + 1] += dy * push * 0.6;
        }
      }
    }

    // ---- ground
    for (let i = 0; i < this.count; i++) {
      const k = i * 3 + 1;
      if (pos[k] > groundY) {
        pos[k] = groundY;
        prev[i * 3] = pos[i * 3] * 0.5 + prev[i * 3] * 0.5; // friction
        prev[i * 3 + 2] = pos[i * 3 + 2] * 0.5 + prev[i * 3 + 2] * 0.5;
      }
    }
  }

  private applyRoot() {
    const { cols, pinnedRows } = this;
    for (let j = 0; j < pinnedRows; j++)
      for (let i = 0; i < cols; i++) {
        const idx = j * cols + i;
        const r = idx * 3;
        const t = i / (cols - 1);
        this.pos[idx * 3] = this.root[r] + this.rootOffsetA[0] * (1 - t) + this.rootOffsetB[0] * t;
        this.pos[idx * 3 + 1] = this.root[r + 1] + this.rootOffsetA[1] * (1 - t) + this.rootOffsetB[1] * t;
        this.pos[idx * 3 + 2] = this.root[r + 2] + this.rootOffsetA[2] * (1 - t) + this.rootOffsetB[2] * t;
        this.prev[idx * 3] = this.pos[idx * 3];
        this.prev[idx * 3 + 1] = this.pos[idx * 3 + 1];
        this.prev[idx * 3 + 2] = this.pos[idx * 3 + 2];
      }
  }

  /** Diagnostics for validation: worst constraint stretch, max particle speed and finiteness. */
  stats(h = 1 / 120) {
    let maxStretch = 0, maxSpeed = 0, finite = true;
    for (let c = 0; c < this.nC; c++) {
      const a = this.cA[c] * 3, b = this.cB[c] * 3;
      const l = Math.hypot(this.pos[a] - this.pos[b], this.pos[a + 1] - this.pos[b + 1], this.pos[a + 2] - this.pos[b + 2]);
      maxStretch = Math.max(maxStretch, l / this.cRest[c]);
    }
    for (let i = 0; i < this.count; i++) {
      const k = i * 3;
      const v = Math.hypot(this.pos[k] - this.prev[k], this.pos[k + 1] - this.prev[k + 1], this.pos[k + 2] - this.prev[k + 2]) / h;
      maxSpeed = Math.max(maxSpeed, v);
      if (!Number.isFinite(this.pos[k]) || !Number.isFinite(this.pos[k + 1]) || !Number.isFinite(this.pos[k + 2])) finite = false;
    }
    return { maxStretch, maxSpeed, finite };
  }

  computeNormals() {
    const { cols, rows, pos, normals } = this;
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const i0 = Math.max(0, i - 1), i1 = Math.min(cols - 1, i + 1);
        const j0 = Math.max(0, j - 1), j1 = Math.min(rows - 1, j + 1);
        const L = (j * cols + i0) * 3, R = (j * cols + i1) * 3;
        const U = (j0 * cols + i) * 3, D = (j1 * cols + i) * 3;
        const ux = pos[R] - pos[L], uy = pos[R + 1] - pos[L + 1], uz = pos[R + 2] - pos[L + 2];
        const vx = pos[D] - pos[U], vy = pos[D + 1] - pos[U + 1], vz = pos[D + 2] - pos[U + 2];
        let nx = uy * vz - uz * vy;
        let ny = uz * vx - ux * vz;
        let nz = ux * vy - uy * vx;
        const l = Math.hypot(nx, ny, nz) || 1;
        const k = (j * cols + i) * 3;
        normals[k] = nx / l;
        normals[k + 1] = ny / l;
        normals[k + 2] = nz / l;
      }
  }
}
