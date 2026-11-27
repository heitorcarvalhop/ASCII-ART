import * as THREE from 'three';

/** 3 columns x 4 rows of sampling regions per character cell (shape-matching vector). */
export const REGIONS_X = 3;
export const REGIONS_Y = 4;
export const REGION_COUNT = REGIONS_X * REGIONS_Y;

export interface GlyphAtlasOptions {
  chars: string;
  font: string; // css font-family
  weight: string; // e.g. 'bold'
  /** glyph cell size in the atlas (px). Must keep the aspect of the on-screen cell (~0.55). */
  glyphW: number;
  glyphH: number;
  atlasCols: number;
}

export const DEFAULT_CHARSET = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');

/** Selectable glyph sets (index 0 is always the blank glyph). */
export const CHARSETS: Record<string, string> = {
  detailed: DEFAULT_CHARSET,
  classic: ' .\'`^",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$',
  minimal: ' .:-=+*#%@',
};

/**
 * Renders the charset into a texture atlas and measures the coverage of every glyph over the
 * 2x3 sampling regions (used by the GPU shape-matching pass) — "real" glyph selection by shape,
 * not by a 1-D brightness ramp.
 */
export class GlyphAtlas {
  readonly count: number;
  readonly chars: string[];
  readonly atlasTexture: THREE.CanvasTexture;
  /** RGBA float texture, 4 texels per glyph: [c0..c3] [c4..c7] [c8..c11] [mean, maxRegion, 0, 0] */
  readonly vectorTexture: THREE.DataTexture;
  readonly atlasCols: number;
  readonly atlasRows: number;
  readonly glyphW: number;
  readonly glyphH: number;
  readonly maxCoverage: number;
  /** largest glyph mean coverage (normalised), used to scale flat-tone targets */
  maxMean = 0;
  /** isotropic glyphs ordered by ink (index, mean) used for flat tones; sampled as an N x 1 float texture */
  rampTexture!: THREE.DataTexture;
  rampCount = 0;
  rampTop = 0;
  /** the ramp as text, for diagnostics */
  rampChars = '';
  rampStep = 0;
  /** vertical stretch applied to the font so glyph ink fills the row */
  vStretch = 1;
  readonly canvas: HTMLCanvasElement;

  constructor(opts: GlyphAtlasOptions) {
    const unique = Array.from(new Set(Array.from(opts.chars)));
    if (!unique.includes(' ')) unique.unshift(' ');
    this.chars = unique;
    this.count = unique.length;
    this.glyphW = opts.glyphW;
    this.glyphH = opts.glyphH;
    this.atlasCols = opts.atlasCols;
    this.atlasRows = Math.ceil(this.count / this.atlasCols);

    const W = this.atlasCols * this.glyphW;
    const H = this.atlasRows * this.glyphH;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'center';

    // fit font size so that the glyph box (advance x ascent+descent) fills the cell
    let fontPx = this.glyphH * 0.78;
    ctx.font = `${opts.weight} ${fontPx}px ${opts.font}`;
    const adv = ctx.measureText('M').width;
    if (adv > this.glyphW * 0.96) {
      fontPx *= (this.glyphW * 0.96) / adv;
      ctx.font = `${opts.weight} ${fontPx}px ${opts.font}`;
    }
    const m = ctx.measureText('Mg|');
    const asc = m.actualBoundingBoxAscent ?? fontPx * 0.8;
    const desc = m.actualBoundingBoxDescent ?? fontPx * 0.2;
    // stretch the glyphs vertically so their ink fills the cell row: with plain text metrics ~40% of every row is
    // empty, which on large tonal areas reads as horizontal scan lines
    const sy = Math.min(1.5, Math.max(1, (this.glyphH * 0.97) / (asc + desc)));
    this.vStretch = sy;
    const baseline = (this.glyphH - (asc + desc) * sy) / 2 + asc * sy;

    for (let i = 0; i < this.count; i++) {
      const cx = (i % this.atlasCols) * this.glyphW + this.glyphW / 2;
      const cy = Math.floor(i / this.atlasCols) * this.glyphH + baseline;
      if (unique[i] !== ' ') {
        ctx.save();
        ctx.beginPath();
        ctx.rect((i % this.atlasCols) * this.glyphW, Math.floor(i / this.atlasCols) * this.glyphH, this.glyphW, this.glyphH);
        ctx.clip();
        ctx.translate(cx, cy);
        ctx.scale(1, sy);
        ctx.fillText(unique[i], 0, 0);
        ctx.restore();
      }
    }

    // ---- measure coverage over regions
    const img = ctx.getImageData(0, 0, W, H).data;
    const vec = new Float32Array(this.count * 4 * 4);
    let maxMean = 0;
    const regionCov = new Float32Array(this.count * REGION_COUNT);
    for (let i = 0; i < this.count; i++) {
      const ox = (i % this.atlasCols) * this.glyphW;
      const oy = Math.floor(i / this.atlasCols) * this.glyphH;
      for (let ry = 0; ry < REGIONS_Y; ry++)
        for (let rx = 0; rx < REGIONS_X; rx++) {
          const x0 = Math.floor((rx * this.glyphW) / REGIONS_X);
          const x1 = Math.floor(((rx + 1) * this.glyphW) / REGIONS_X);
          const y0 = Math.floor((ry * this.glyphH) / REGIONS_Y);
          const y1 = Math.floor(((ry + 1) * this.glyphH) / REGIONS_Y);
          let sum = 0;
          let n = 0;
          for (let y = y0; y < y1; y++)
            for (let x = x0; x < x1; x++) {
              sum += img[((oy + y) * W + ox + x) * 4];
              n++;
            }
          regionCov[i * REGION_COUNT + ry * REGIONS_X + rx] = sum / (255 * n);
        }
    }
    let maxRegion = 0;
    for (let i = 0; i < this.count; i++) {
      let mean = 0;
      for (let r = 0; r < REGION_COUNT; r++) {
        const c = regionCov[i * REGION_COUNT + r];
        mean += c;
        if (c > maxRegion) maxRegion = c;
      }
      mean /= REGION_COUNT;
      if (mean > maxMean) maxMean = mean;
    }
    this.maxCoverage = maxRegion;
    this.maxMean = maxMean / maxRegion;
    // normalise so that the densest region of the densest glyph maps to 1
    for (let i = 0; i < this.count; i++) {
      let mean = 0;
      let mx = 0;
      for (let r = 0; r < REGION_COUNT; r++) {
        const c = regionCov[i * REGION_COUNT + r] / maxRegion;
        vec[i * 16 + r] = c;
        mean += c;
        mx = Math.max(mx, c);
      }
      mean /= REGION_COUNT;
      let v = 0;
      for (let r = 0; r < REGION_COUNT; r++) {
        const d = vec[i * 16 + r] - mean;
        v += d * d;
      }
      vec[i * 16 + 12] = mean;
      vec[i * 16 + 13] = mx;
      vec[i * 16 + 14] = v / REGION_COUNT; // anisotropy: low for dots/blobs, high for bars and slashes
    }

    // ---- halftone buckets: glyphs grouped by ink; flat tones pick a (position-hashed) member of the bucket, so
    // vertical positions vary cell to cell and no horizontal scan lines form. Bars/dashes/brackets are excluded
    // because repeating them on a flat tone draws lines.
    const BAD = new Set(Array.from("-_=~|!lI1/\\()[]{}<>"));
    const cand: { i: number; m: number }[] = [];
    // flat tones use a curated ramp (dots, colons, plus/star, o/O/0, # % & @): random letters read as noise
    const GOOD = new Set(Array.from(".,'`:;+*=xoO0#%&@$8W"));
    for (let i = 0; i < this.count; i++) if (GOOD.has(unique[i])) cand.push({ i, m: vec[i * 16 + 12] });
    if (cand.length < 8) for (let i = 0; i < this.count; i++) if (!BAD.has(unique[i]) && !GOOD.has(unique[i])) cand.push({ i, m: vec[i * 16 + 12] });
    const top = Math.max(...cand.map((c) => c.m));
    const NB = 18, SLOTS = 16;
    const step = top / (NB - 1);
    const buckets: { i: number; m: number }[][] = Array.from({ length: NB }, () => []);
    for (const c of cand) buckets[Math.min(NB - 1, Math.round(c.m / step))].push(c);
    const rd = new Float32Array(SLOTS * NB * 4);
    let used = 0;
    const names: string[] = [];
    for (let k = 0; k < NB; k++) {
      let list = buckets[k].sort((a, b) => Math.abs(a.m - k * step) - Math.abs(b.m - k * step)).slice(0, SLOTS);
      if (list.length === 0) list = [{ i: 0, m: 0 }];
      for (let sIdx = 0; sIdx < SLOTS; sIdx++) {
        const e = list[sIdx % list.length];
        rd[(k * SLOTS + sIdx) * 4] = e.i;
        rd[(k * SLOTS + sIdx) * 4 + 1] = e.m;
        rd[(k * SLOTS + sIdx) * 4 + 2] = list.length;
      }
      used += list.length;
      names.push(list.map((e) => unique[e.i]).join(''));
    }
    this.rampCount = NB;
    this.rampTop = top;
    this.rampStep = step;
    this.rampTexture = new THREE.DataTexture(rd, SLOTS, NB, THREE.RGBAFormat, THREE.FloatType);
    this.rampTexture.minFilter = this.rampTexture.magFilter = THREE.NearestFilter;
    this.rampTexture.needsUpdate = true;
    this.rampChars = names.join(' | ');
    void used;

    this.vectorTexture = new THREE.DataTexture(vec, 4, this.count, THREE.RGBAFormat, THREE.FloatType);
    this.vectorTexture.minFilter = this.vectorTexture.magFilter = THREE.NearestFilter;
    this.vectorTexture.needsUpdate = true;

    this.atlasTexture = new THREE.CanvasTexture(canvas);
    this.atlasTexture.minFilter = THREE.LinearMipmapLinearFilter;
    this.atlasTexture.magFilter = THREE.LinearFilter;
    this.atlasTexture.generateMipmaps = true;
    this.atlasTexture.anisotropy = 4;
    this.atlasTexture.needsUpdate = true;
  }

  dispose() {
    this.atlasTexture.dispose();
    this.vectorTexture.dispose();
    this.rampTexture.dispose();
  }
}
