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
const ROWS = 32;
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

/**
 * Sign vocabulary: every atlas row is one WORD (one glyph per 64 px cell, read top to bottom on vertical signs), all real and
 * meaningful, with original fictional shops. CJK renderer extension: this atlas is drawn with the system CJK font, only for
 * signs (the ASCII renderer's own glyph atlas stays Cascadia Mono).
 */
export const WORDS: string[] = [
  '夜市', '電脳', '未来', '龍', '新世界', '深夜', 'ホテル', 'ラーメン',
  '酒場', '薬局', '龍門', '夜行', '麻雀', '火鍋', '茶房', '旅館',
  '電脳街', '夜光', '大酒店', '食堂', 'カラオケ', 'ネオン', 'HOTEL', 'BAR',
  '24H', '営業中', '満月', '夢', '拉麺', '酒', 'NEON', '星屑',
];
// meanings: night market, cyberbrain, future, dragon, new world, late night, hotel, ramen, tavern, pharmacy, Dragon Gate (fictional),
// night walk, mahjong, hotpot, tea room, inn, cyber district, night glow, grand hotel, canteen, karaoke, neon, hotel, bar, 24 hours,
// open, full moon, dream, ramen (zh), sake, neon, stardust
export const WORD_LENS: number[] = WORDS.map((w) => Array.from(w).length);
const LATIN = /^[A-Z0-9]+$/;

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
  WORDS.forEach((w, row) => {
    const latin = LATIN.test(w);
    Array.from(w).forEach((ch, col) => {
      const ox = col * CELL, oy = row * CELL;
      if (latin || real) {
        g.save();
        g.translate(ox + CELL / 2, oy + CELL / 2 + 2);
        if (ch === 'ー') g.rotate(Math.PI / 2);              // the long-vowel mark runs vertically on vertical signs
        g.font = `bold ${latin ? 54 : 52}px ${latin ? '"Cascadia Mono", "Consolas", monospace' : font}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(ch, 0, 0);
        g.restore();
      } else {
        drawPseudoHanzi(g, ox, oy, r);      // no CJK font on this machine: stand-in shapes (documented limitation)
      }
    });
  });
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
