import '@fontsource/cascadia-mono/latin-400.css'; // bundled OFL monospace: the wallpaper must not depend on installed fonts
import { Engine, EngineHooks } from './engine/Engine';
import { DEFAULTS, SCHEMA, Settings, merge } from './config/Settings';
import { applyPreset } from './config/Presets';
import { installWallpaperEngine } from './integrations/WallpaperEngine';
import { installDevPanel, loadStored } from './ui/DevPanel';
import { installDiagnostics } from './debug/Diagnostics';
import { installDebugTools } from './debug/DebugTools';

/**
 * URL parameters (dev / testing). Any Settings key works directly (?fog=0.5&quality=low&preset=wuxia), plus short aliases
 * and debug hooks: rows, ss, fhz, msaa, raw, t, crop, only, key, rim, amb, reset.
 */
const ALIASES: Record<string, keyof Settings> = { b: 'brightness', c: 'contrast', g: 'gamma', mnt: 'mountains', arch: 'architecture', grass: 'vegetation', part: 'particles' };

async function boot() {
  const q = new URLSearchParams(location.search);
  const canvas = document.getElementById('stage') as HTMLCanvasElement;

  // wait for the bundled monospace (falls back to system fonts if it fails)
  try {
    await document.fonts.load('400 40px "Cascadia Mono"');
  } catch {
    /* fall back to whatever monospace is available */
  }

  let settings: Settings = merge(DEFAULTS, q.has('reset') ? {} : (loadStored() as Record<string, unknown>));
  if (q.has('preset')) settings = applyPreset(settings, q.get('preset')!);
  const patch: Record<string, unknown> = {};
  const keys = new Set(SCHEMA.map((f) => f.key as string));
  q.forEach((v, k) => {
    const key = ALIASES[k] ?? k;
    if (keys.has(key)) patch[key] = v;
  });
  settings = merge(settings, patch);

  const num = (k: string) => (q.has(k) ? Number(q.get(k)) : undefined);
  const hooks: EngineHooks = {
    rows: num('rows'),
    sceneScale: num('ss'),
    figureHz: num('fhz'),
    frozenTime: num('t'),
    raw: q.has('raw') ? (q.get('raw') || '1') : undefined,
    only: num('only'),
    layers: q.get('layers') ?? undefined,
    scarfMsaa: num('msaa'),
    key: num('key'),
    rim: num('rim'),
    ambient: num('amb'),
    fig: q.get('fig') ?? undefined,
    figGain: num('fg'),
    figBlack: num('fb'),
    figDim: num('fd'),
    heroK: num('hk'),
    proc: num('proc'),
    clear: num('clear'),
    sprite: q.get('sprite') ?? undefined,
  };

  // dev only: replacement sprite data for the alternative experiments (never reached in the packaged wallpaper)
  const spriteSrc = import.meta.env.DEV ? q.get('spriteSrc') : null;
  if (spriteSrc) {
    const m = await import(/* @vite-ignore */ spriteSrc);
    hooks.spriteSource = m.SOURCE;
    hooks.scarfPose = m.POSE;
  }
  const engine = new Engine(canvas, settings, hooks);
  if (engine.sprite && !engine.sprite.loaded) {
    await new Promise<void>((res) => {
      const prev = engine.sprite!.onReady;
      engine.sprite!.onReady = () => { prev?.(); res(); };
    });
  }
  console.log(engine.figure ? `[figure] ${engine.figure.regions.length} regions, SDF build ${engine.figure.buildMs.toFixed(0)} ms` : `[figure] layered sprite, ${engine.sprite!.layerNames.length} layers`);

  installWallpaperEngine(engine);
  installDevPanel(engine);
  installDebugTools(engine);
  installDiagnostics(engine, q.get('diag'));
  installCropOverlay(canvas, q.get('crop'), engine);
  engine.start();
  document.title = 'ready';
}

/** (?crop=x,y,w,h as 0..1 fractions) magnified 1:1 crop of the rendered canvas, for visual review. */
function installCropOverlay(canvas: HTMLCanvasElement, spec: string | null, engine: Engine) {
  if (!spec) return;
  const [fx, fy, fw, fh] = spec.split(',').map(Number);
  const c = document.createElement('canvas');
  c.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:10;image-rendering:pixelated;background:#000';
  document.body.appendChild(c);
  const g = c.getContext('2d')!;
  const draw = () => {
    const sx = fx * canvas.width, sy = fy * canvas.height, sw = fw * canvas.width, sh = fh * canvas.height;
    c.width = Math.round(sw);
    c.height = Math.round(sh);
    g.drawImage(canvas, sx, sy, sw, sh, 0, 0, c.width, c.height);
  };
  engine.afterRender = draw;
}

boot().catch((e) => {
  console.error(e);
  document.title = 'error: ' + (e?.message ?? e);
});
