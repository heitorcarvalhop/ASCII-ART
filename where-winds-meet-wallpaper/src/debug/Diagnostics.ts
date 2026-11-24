import * as THREE from 'three';
import { Engine } from '../engine/Engine';

/**
 * ASCII-renderer diagnostics (dev only, `?diag=atlas` or `?diag=hist`, plus window.__ww.glyphStats()).
 *  - atlas: the whole glyph atlas, enlarged, with the glyphs that carry ink in the horizontal-bar class marked
 *  - hist:  per-layer glyph usage: shape classes (bars / verticals / diagonals / dots / brackets / heavy / letters),
 *           the 24 most used glyphs and the share of non-empty cells -- the numbers behind the "scanline" question
 *
 * The thing to watch is the share of horizontal bars (`- _ = ~`) in the used glyphs: when it is high the picture reads
 * as scan lines no matter how good the artwork is.
 */
const CLASSES: [string, RegExp][] = [
  ['bars  - _ = ~', /^[-_=~]$/],
  ['verticals | ! I l 1 i', /^[|!Il1i]$/],
  ['diagonals / \\', /^[/\\]$/],
  ['dots . , \' ` : ; "', /^[.,'`:;"]$/],
  ['brackets ( ) [ ] { } < >', /^[()[\]{}<>]$/],
  ['heavy @ # % & $ M W B 8', /^[@#%&$MWB8]$/],
];

export interface LayerGlyphStats {
  layer: string;
  cells: number;
  used: number;
  usedPct: number;
  classes: Record<string, number>;
  top: { ch: string; n: number }[];
}

export function glyphStats(engine: Engine): LayerGlyphStats[] {
  const chars = engine.glyphChars();
  const r = engine.renderer;
  const res: LayerGlyphStats[] = [];
  const layers = engine.ascii.layers;
  for (const l of layers) {
    if (!l.enabled) continue;
    const rt = l.cellRT[1 - l.cur];
    const w = rt.width, h = rt.height;
    const buf = new Float32Array(w * h * 4);
    r.readRenderTargetPixels(rt, 0, 0, w, h, buf);
    const counts = new Map<number, number>();
    let used = 0;
    for (let i = 0; i < w * h; i++) {
      const a = buf[i * 4 + 3];
      const idx = Math.floor(a);
      if (idx > 0) {
        used++;
        counts.set(idx, (counts.get(idx) ?? 0) + 1);
      }
    }
    const classes: Record<string, number> = {};
    for (const [name] of CLASSES) classes[name] = 0;
    classes.letters = 0;
    counts.forEach((n, idx) => {
      const ch = chars[idx] ?? '?';
      const hit = CLASSES.find(([, re]) => re.test(ch));
      classes[hit ? hit[0] : 'letters'] += n;
    });
    for (const k of Object.keys(classes)) classes[k] = used ? +((100 * classes[k]) / used).toFixed(1) : 0;
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24).map(([idx, n]) => ({ ch: chars[idx] ?? '?', n }));
    res.push({ layer: l.name, cells: w * h, used, usedPct: +((100 * used) / (w * h)).toFixed(1), classes, top });
  }
  return res;
}

function overlay(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:50;background:#08080a';
  document.body.appendChild(c);
  return c;
}

export function showAtlas(engine: Engine) {
  engine.stop();
  const atlas = engine.glyphAtlas();
  const c = overlay();
  c.width = window.innerWidth;
  c.height = window.innerHeight;
  const g = c.getContext('2d')!;
  g.fillStyle = '#08080a';
  g.fillRect(0, 0, c.width, c.height);
  const src = atlas.canvas;
  const s = Math.min((c.width - 24) / src.width, (c.height - 60) / src.height);
  g.imageSmoothingEnabled = false;
  g.drawImage(src, 12, 44, src.width * s, src.height * s);
  // grid
  g.strokeStyle = 'rgba(120,130,160,0.35)';
  g.lineWidth = 1;
  const cw = (src.width / atlas.atlasCols) * s, ch = (src.height / atlas.atlasRows) * s;
  for (let i = 0; i <= atlas.atlasCols; i++) { g.beginPath(); g.moveTo(12 + i * cw, 44); g.lineTo(12 + i * cw, 44 + atlas.atlasRows * ch); g.stroke(); }
  for (let j = 0; j <= atlas.atlasRows; j++) { g.beginPath(); g.moveTo(12, 44 + j * ch); g.lineTo(12 + atlas.atlasCols * cw, 44 + j * ch); g.stroke(); }
  g.fillStyle = '#9aa';
  g.font = '15px monospace';
  g.fillText(`glyph atlas: ${atlas.count} glyphs, ${atlas.atlasCols}x${atlas.atlasRows} cells of ${atlas.glyphW}x${atlas.glyphH} px (font stretched vertically to fill the row)`, 14, 26);
}

export function showHist(engine: Engine) {
  const stats = glyphStats(engine);
  engine.stop();
  const c = overlay();
  c.width = window.innerWidth;
  c.height = window.innerHeight;
  const g = c.getContext('2d')!;
  g.fillStyle = '#08080a';
  g.fillRect(0, 0, c.width, c.height);
  g.font = '15px monospace';
  g.fillStyle = '#9aa';
  g.fillText('glyph usage per layer (share of non-empty cells)', 14, 24);
  const colW = Math.floor((c.width - 24) / Math.max(1, stats.length));
  stats.forEach((s, i) => {
    const x = 14 + i * colW;
    let y = 56;
    g.fillStyle = '#e8e8ee';
    g.fillText(`${s.layer}`, x, y);
    y += 18;
    g.fillStyle = '#778';
    g.fillText(`${s.used} / ${s.cells} cells (${s.usedPct}%)`, x, y);
    y += 24;
    for (const [k, v] of Object.entries(s.classes)) {
      g.fillStyle = k.startsWith('bars') && v > 10 ? '#e05560' : '#9aa';
      g.fillText(`${k.split(' ')[0].padEnd(9)} ${String(v).padStart(5)}%`, x, y);
      g.fillStyle = k.startsWith('bars') ? '#c0303c' : '#4b5a78';
      g.fillRect(x + 150, y - 11, Math.min(colW - 170, (v / 100) * (colW - 170)), 9);
      y += 19;
    }
    y += 12;
    g.fillStyle = '#778';
    g.fillText('most used glyphs', x, y);
    y += 20;
    g.fillStyle = '#e8e8ee';
    g.font = '20px monospace';
    const line = s.top.map((t) => t.ch).join(' ');
    g.fillText(line.slice(0, Math.floor((colW - 10) / 12)), x, y);
    g.font = '15px monospace';
  });
}

export function installDiagnostics(engine: Engine, mode: string | null) {
  if (mode === 'atlas') showAtlas(engine);
  else if (mode === 'hist') {
    // let the engine produce a few converged frames first
    for (let i = 0; i < 6; i++) engine.tick(performance.now(), 1 / 60);
    showHist(engine);
  }
}

void THREE;
