import * as THREE from 'three';

/**
 * Glyph atlas for the neon signs: 16 x 8 cells of 64 px, white on black.
 *
 * Two kinds of glyphs, so that the signs always read as East-Asian signage without relying on installed fonts:
 *  - "pseudo-hanzi": 3-7 strokes (bars, verticals, falling strokes, boxes, crosses, dots) laid on a 3 x 3 grid with a seeded RNG.
 *    They are not real characters and are not meant to be read; at ASCII scale they carry the rhythm and density of real script.
 *  - real kana / kanji / digits / Latin, drawn with a system CJK font when one is present (checked against the "missing glyph" box).
 */
const COLS = 16;
const ROWS = 8;
const CELL = 64;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawPseudoHanzi(g: CanvasRenderingContext2D, ox: number, oy: number, r: () => number) {
  const m = 10; // margin
  const gx = (i: number) => ox + m + ((CELL - 2 * m) * i) / 2;
  const gy = (i: number) => oy + m + ((CELL - 2 * m) * i) / 2;
  g.lineWidth = 5.2;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const strokes = 3 + Math.floor(r() * 5);
  g.beginPath();
  // a frame-ish radical in many glyphs (like 口 / 日 / 国)
  if (r() < 0.42) {
    const x0 = Math.floor(r() * 1.4), y0 = Math.floor(r() * 1.4);
    const w = 1 + (r() < 0.6 ? 1 : 0), h = 1 + (r() < 0.6 ? 1 : 0);
    g.rect(gx(x0) + 2, gy(y0) + 2, gx(x0 + w) - gx(x0) - 4, gy(y0 + h) - gy(y0) - 4);
    if (r() < 0.5) {
      g.moveTo(gx(x0) + 2, (gy(y0) + gy(y0 + h)) / 2);
      g.lineTo(gx(x0 + w) - 2, (gy(y0) + gy(y0 + h)) / 2);
    }
  }
  for (let k = 0; k < strokes; k++) {
    const t = r();
    const a = Math.floor(r() * 3), b = Math.floor(r() * 3);
    if (t < 0.34) {
      const i0 = Math.min(a, 1), i1 = Math.min(2, i0 + 1 + (r() < 0.5 ? 1 : 0));
      const y = gy(b);
      g.moveTo(gx(i0), y);
      g.lineTo(gx(i1), y + (r() - 0.5) * 3);
    } else if (t < 0.62) {
      const j0 = Math.min(b, 1), j1 = Math.min(2, j0 + 1 + (r() < 0.5 ? 1 : 0));
      const x = gx(a);
      g.moveTo(x + (r() - 0.5) * 3, gy(j0));
      g.lineTo(x, gy(j1));
    } else if (t < 0.8) {
      g.moveTo(gx(a), gy(b));
      g.lineTo(gx(Math.max(0, a - 1)) , gy(Math.min(2, b + 1)));
    } else if (t < 0.9) {
      g.moveTo(gx(a), gy(b));
      g.lineTo(gx(Math.min(2, a + 1)), gy(Math.min(2, b + 1)));
    } else {
      const x = gx(a), y = gy(b);
      g.moveTo(x, y);
      g.lineTo(x + 3, y + 5);
    }
  }
  g.stroke();
}

/** the "missing glyph" check: the same code point drawn with the CJK stack must differ from an unassigned one */
function cjkAvailable(font: string): boolean {
  const c = document.createElement('canvas');
  c.width = c.height = 48;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const sig = (ch: string) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, 48, 48);
    g.fillStyle = '#fff';
    g.font = `40px ${font}`;
    g.textBaseline = 'middle';
    g.fillText(ch, 2, 24);
    const d = g.getImageData(0, 0, 48, 48).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s = (s * 31 + d[i]) >>> 0;
    return s;
  };
  const missing = sig('\u{10FFFD}');
  return sig('酒') !== missing && sig('麺') !== missing && sig('カ') !== missing;
}

const REAL = '酒麺夜電龍愛薬店銭鬼武刀花夢月星風雷火水森影魂街道市場宿飯茶酔楽力光界命運拳術都夏冬春秋新古大小上下中人口日本语東京ネオンサイバーカラオケバーラーメンスシナイトクラブ24OPEN時間営業';

export function buildSignAtlas(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = COLS * CELL;
  canvas.height = ROWS * CELL;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#fff';
  g.strokeStyle = '#fff';
  const r = rng(20250611);
  const font = '"Yu Gothic", "Microsoft YaHei", "Meiryo", "Noto Sans CJK JP", "Noto Sans CJK SC", "MS Gothic", sans-serif';
  const real = cjkAvailable(font);
  const total = COLS * ROWS;
  const chars = Array.from(REAL);
  let ci = 0;
  for (let i = 0; i < total; i++) {
    const ox = (i % COLS) * CELL, oy = Math.floor(i / COLS) * CELL;
    // every second glyph is a real character when a CJK font exists; the rest are pseudo-hanzi
    if (real && i % 2 === 0 && ci < chars.length) {
      g.font = `bold 50px ${font}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(chars[ci++], ox + CELL / 2, oy + CELL / 2 + 2);
    } else {
      drawPseudoHanzi(g, ox, oy, r);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  (tex.userData as { real?: boolean }).real = real;
  return tex;
}
