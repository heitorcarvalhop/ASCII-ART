import { Engine } from '../engine/Engine';
import { glyphStats } from './Diagnostics';

/** Development-only helpers (exposed as window.__ww): benchmarks, scarf physics review and soak tests. */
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

  /** Contact sheet of the scarf physics at the requested times (faces coloured by side), for frame-sequence review. */
  function scarfSheet(times: number[], cols = 4) {
    engine.stop();
    const { wind, scarf } = engine;
    const W = 560, Hh = 300;
    const rows = Math.ceil(times.length / cols);
    const c = document.createElement('canvas');
    c.width = W * cols;
    c.height = Hh * rows;
    c.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:20;background:#000';
    document.body.appendChild(c);
    const g = c.getContext('2d')!;
    g.fillStyle = '#000';
    g.fillRect(0, 0, c.width, c.height);
    let t = 0;
    const dt = 1 / 60;
    const sorted = [...times].sort((a, b) => a - b);
    let ti = 0;
    while (ti < sorted.length) {
      wind.update(dt);
      scarf.update(dt, wind, t, 1, 1);
      t += dt;
      if (t >= sorted[ti]) {
        const ox = (ti % cols) * W, oy = Math.floor(ti / cols) * Hh;
        g.save();
        g.beginPath();
        g.rect(ox, oy, W, Hh);
        g.clip();
        g.translate(ox + 20 - 446 * 0.78, oy + 150 - 374 * 0.78);
        g.scale(0.78, 0.78);
        for (const cl of scarf.cloths) {
          const idx = cl.indices;
          for (let i = 0; i < idx.length; i += 3) {
            const a = idx[i] * 3, b = idx[i + 1] * 3, d = idx[i + 2] * 3;
            const nz = cl.normals[a + 2];
            const lum = Math.abs(nz);
            g.fillStyle = nz < 0 ? `rgb(${Math.round(40 + 90 * lum)},8,10)` : `rgb(${Math.round(70 + 170 * lum)},${Math.round(10 + 20 * lum)},${Math.round(14 + 24 * lum)})`;
            g.beginPath();
            g.moveTo(cl.pos[a], cl.pos[a + 1]);
            g.lineTo(cl.pos[b], cl.pos[b + 1]);
            g.lineTo(cl.pos[d], cl.pos[d + 1]);
            g.closePath();
            g.fill();
          }
        }
        g.restore();
        g.fillStyle = '#9a9';
        g.font = '16px monospace';
        g.fillText(`t=${sorted[ti].toFixed(1)}s wind=${wind.envelope.toFixed(2)}`, ox + 8, oy + 20);
        ti++;
      }
    }
    return 'sheet ready';
  }

  /** Numerical-stability soak: advances the physics for `seconds` of simulated time and reports the worst cases. */
  function scarfSoak(seconds = 120) {
    const { wind, scarf } = engine;
    const dt = 1 / 60;
    let maxStretch = 0, maxSpeed = 0, finite = true, minTipY = 1e9, maxTipY = -1e9, tipX = 0;
    for (let t = 0; t < seconds; t += dt) {
      wind.update(dt);
      scarf.update(dt, wind, t, 1, 1);
      for (const c of scarf.cloths) {
        const s = c.stats();
        maxStretch = Math.max(maxStretch, s.maxStretch);
        maxSpeed = Math.max(maxSpeed, s.maxSpeed);
        finite = finite && s.finite;
      }
      const c0 = scarf.cloths[0];
      const tipIdx = (c0.rows - 1) * c0.cols * 3;
      tipX = c0.pos[tipIdx];
      minTipY = Math.min(minTipY, c0.pos[tipIdx + 1]);
      maxTipY = Math.max(maxTipY, c0.pos[tipIdx + 1]);
    }
    return { seconds, maxStretch: +maxStretch.toFixed(3), maxSpeed: +maxSpeed.toFixed(0), finite, tipX: +tipX.toFixed(0), tipYRange: [+minTipY.toFixed(0), +maxTipY.toFixed(0)] };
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

  const api = { engine, capture, glyphStats: () => glyphStats(engine), bench, benchStages, scarfSheet, scarfSoak, resources, isBenchPaused: () => paused };
  (window as unknown as Record<string, unknown>).__ww = api;
  return api;
}
