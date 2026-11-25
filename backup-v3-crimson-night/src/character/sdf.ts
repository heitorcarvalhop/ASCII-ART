import * as THREE from 'three';
import { Region } from './anatomy';

/** Resolution of the signed distance fields (square, covers the 1000-unit figure box). */
export const SDF_SIZE = 1024;
/** Half range of the encoded distance, in figure units (values are clamped to +-SDF_RANGE). */
export const SDF_RANGE = 40;
const UNIT = 1000 / SDF_SIZE; // figure units per sdf texel

const INF = 1e20;

/** 1D squared-distance transform (Felzenszwalb & Huttenlocher). */
function edt1d(f: Float32Array, n: number, d: Float32Array, v: Int32Array, z: Float32Array) {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s: number;
    for (;;) {
      const p = v[k];
      s = (f[q] + q * q - (f[p] + p * p)) / (2 * q - 2 * p);
      if (s <= z[k]) k--;
      else break;
      if (k < 0) {
        k = 0;
        break;
      }
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const p = v[k];
    d[q] = (q - p) * (q - p) + f[p];
  }
}

/** Squared euclidean distance to the nearest pixel with grid[i] === 1 ("feature"). */
function edt2d(feature: Uint8Array, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = feature[i] ? 0 : INF;
  const m = Math.max(w, h);
  const f = new Float32Array(m);
  const d = new Float32Array(m);
  const v = new Int32Array(m);
  const z = new Float32Array(m + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = out[y * w + x];
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) out[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = out[y * w + x];
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) out[y * w + x] = d[x];
  }
  return out;
}

function rasteriseMask(region: Region, ctx: CanvasRenderingContext2D): Uint8Array {
  const S = SDF_SIZE;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, S, S);
  ctx.setTransform(S / 1000, 0, 0, S / 1000, 0, 0);
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.save();
  if (region.clip) ctx.clip(new Path2D(region.clip));
  for (const d of region.fill) ctx.fill(new Path2D(d));
  for (const s of region.stroke ?? []) {
    ctx.lineWidth = s.w;
    ctx.stroke(new Path2D(s.d));
  }
  ctx.restore();
  const img = ctx.getImageData(0, 0, S, S).data;
  const mask = new Uint8Array(S * S);
  for (let i = 0; i < mask.length; i++) mask[i] = img[i * 4 + 3] > 127 ? 1 : 0;
  return mask;
}

/** Builds one R8 signed-distance layer per region (inside positive, encoded around 0.5). */
export interface SdfResult {
  texture: THREE.DataArrayTexture;
  /** per region bounding box in figure units, expanded by the SDF range: x0,y0,x1,y1 */
  bounds: [number, number, number, number][];
}

export function buildSdfArray(regions: Region[]): SdfResult {
  const bounds: SdfResult['bounds'] = [];
  const S = SDF_SIZE;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const data = new Uint8Array(S * S * regions.length);

  regions.forEach((region, li) => {
    const mask = rasteriseMask(region, ctx);
    let x0 = S, y0 = S, x1 = -1, y1 = -1;
    for (let i = 0; i < mask.length; i++) {
      if (mask[i]) {
        const x = i % S, y = (i / S) | 0;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    bounds.push(x1 < 0 ? [1e6, 1e6, -1e6, -1e6] : [x0 * UNIT - SDF_RANGE, y0 * UNIT - SDF_RANGE, (x1 + 1) * UNIT + SDF_RANGE, (y1 + 1) * UNIT + SDF_RANGE]);
    const base = li * S * S;
    if (x1 < 0) {
      data.fill(0, base, base + S * S);
      return;
    }
    // distance transforms only over the (padded) bounding box; everything else stays at the clamped minimum
    const pad = Math.ceil(SDF_RANGE / UNIT) + 2;
    const cx0 = Math.max(0, x0 - pad), cy0 = Math.max(0, y0 - pad);
    const cx1 = Math.min(S - 1, x1 + pad), cy1 = Math.min(S - 1, y1 + pad);
    const cw = cx1 - cx0 + 1, ch = cy1 - cy0 + 1;
    const cm = new Uint8Array(cw * ch);
    const ci = new Uint8Array(cw * ch);
    for (let y = 0; y < ch; y++)
      for (let x = 0; x < cw; x++) {
        const v = mask[(cy0 + y) * S + cx0 + x];
        cm[y * cw + x] = v;
        ci[y * cw + x] = v ? 0 : 1;
      }
    const dToOutside = edt2d(ci, cw, ch);
    const dToInside = edt2d(cm, cw, ch);
    data.fill(0, base, base + S * S);
    for (let y = 0; y < ch; y++)
      for (let x = 0; x < cw; x++) {
        const i = y * cw + x;
        const sd = cm[i] ? (Math.sqrt(dToOutside[i]) - 0.5) * UNIT : -(Math.sqrt(dToInside[i]) - 0.5) * UNIT;
        const e = Math.max(-1, Math.min(1, sd / SDF_RANGE));
        data[base + (cy0 + y) * S + cx0 + x] = Math.round((e * 0.5 + 0.5) * 255);
      }
  });

  const tex = new THREE.DataArrayTexture(data, S, S, regions.length);
  tex.format = THREE.RedFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return { texture: tex, bounds };
}
