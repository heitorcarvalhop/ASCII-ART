import { Engine } from '../engine/Engine';
import { glyphStats } from './Diagnostics';

/** Development-only helpers (exposed as window.__ww): benchmarks, per-stage timing, captures. */
export function installDebugTools(engine: Engine) {
  let paused = false;
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  /** Measures CPU submit time and GPU-inclusive frame time per character density (rows). */
  async function bench(rowsList = [112, 160, 220, 280, 360], frames = 120) {
    engine.stop();
    await wait(50);
    paused = true;
    const res: Record<string, unknown>[] = [];
    for (const rows of rowsList) {
      engine.setRows(rows);
      for (let i = 0; i < 20; i++) engine.tick(performance.now(), 1 / 60);
      engine.syncGpu();
      let cpu = 0;
      const t0 = performance.now();
      for (let i = 0; i < frames; i++) {
        const c0 = performance.now();
        engine.tick(performance.now(), 1 / 60);
        cpu += performance.now() - c0;
        engine.syncGpu();
      }
      const total = performance.now() - t0;
      res.push({
        rows,
        cols: engine.ascii.cols,
        cells: engine.ascii.cols * engine.ascii.rows,
        sceneScale: +engine.sceneScaleValue.toFixed(2),
        canvas: `${engine.canvas.width}x${engine.canvas.height}`,
        cpuMsPerFrame: +(cpu / frames).toFixed(2),
        frameMs: +(total / frames).toFixed(2),
        fpsCap: +(1000 / (total / frames)).toFixed(0),
      });
    }
    engine.setRows(null);
    paused = false;
    engine.start();
    return res;
  }

  /** Per-stage GPU-inclusive timing (ms) at one density. */
  async function benchStages(rows = 160, frames = 40) {
    engine.stop();
    await wait(50);
    engine.setRows(rows);
    for (let i = 0; i < 10; i++) engine.tick(performance.now(), 1 / 60);
    const acc: Record<string, number> = {};
    for (let i = 0; i < frames; i++) {
      let t = performance.now();
      engine.tick(performance.now(), 1 / 60, (stage) => {
        engine.syncGpu();
        const n = performance.now();
        acc[stage] = (acc[stage] ?? 0) + (n - t);
        t = n;
      });
    }
    engine.setRows(null);
    engine.start();
    for (const k of Object.keys(acc)) acc[k] = +(acc[k] / frames).toFixed(2);
    return acc;
  }

  /** Memory / long-run probe: JS heap (when the browser exposes it) and GL resource counts. */
  function resources() {
    const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    const info = engine.renderer.info;
    return { jsHeapMB: mem ? +(mem.usedJSHeapSize / 1048576).toFixed(1) : null, textures: info.memory.textures, geometries: info.memory.geometries, programs: info.programs?.length ?? 0, frames: engine.stats.frames };
  }

  /**
   * Dev server only: advances `warm` frames, then POSTs the rendered canvas (optionally a crop given as 0..1
   * fractions [x,y,w,h]) to captures/<name> through the /__capture endpoint. Resolves with the saved size.
   */
  async function capture(name: string, opts: { warm?: number; crop?: number[]; zoom?: number } = {}) {
    const warm = opts.warm ?? 150;
    engine.stop();
    // back-to-back ticks queue GPU work without presenting; on an iGPU 100+ queued passes trip the Windows TDR
    // watchdog and the browser then blocks WebGL for the page, so drain the queue regularly
    for (let i = 0; i < warm; i++) {
      engine.tick(performance.now(), 1 / 60);
      if (i % 8 === 7) engine.syncGpu();
    }
    return new Promise<string>((resolve) => {
      engine.afterRender = () => {
        engine.afterRender = undefined;
        let src: HTMLCanvasElement = engine.canvas;
        if (opts.crop) {
          const [fx, fy, fw, fh] = opts.crop;
          const c = document.createElement('canvas');
          const z = opts.zoom ?? 1;
          const sw = Math.round(fw * engine.canvas.width), sh = Math.round(fh * engine.canvas.height);
          c.width = sw * z;
          c.height = sh * z;
          const g = c.getContext('2d')!;
          g.imageSmoothingEnabled = false;
          g.drawImage(engine.canvas, fx * engine.canvas.width, fy * engine.canvas.height, sw, sh, 0, 0, c.width, c.height);
          src = c;
        }
        const url = src.toDataURL('image/jpeg', 0.92);
        fetch('/__capture?name=' + encodeURIComponent(name), { method: 'POST', body: url })
          .then((r) => r.text())
          .then((t) => resolve(`${t} ${src.width}x${src.height}`));
      };
      engine.tick(performance.now(), 1 / 60);
      engine.start();
    });
  }

  const api = { engine, capture, glyphStats: () => glyphStats(engine), bench, benchStages, resources, isBenchPaused: () => paused };
  (window as unknown as Record<string, unknown>).__ww = api;
  return api;
}
