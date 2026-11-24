import * as THREE from 'three';
import { GlyphAtlas, CHARSETS } from '../ascii/GlyphAtlas';
import { AsciiLayer, AsciiPass, AsciiParams } from '../ascii/AsciiPass';
import { FigureRenderer, FigureParams } from '../character/FigureRenderer';
import { Scarf } from '../character/Scarf';
import { STANDING_REGIONS, STANDING_SCARF } from '../character/StandingFigure';
import { WindField } from '../physics/WindField';
import { GrassLayer } from '../environment/Environment';
import { ScenePainter } from '../environment/ScenePainter';
import { ParticleSystem } from '../particles/ParticleSystem';
import { DEFAULTS, Settings, merge, Quality } from '../config/Settings';
import { applyPreset } from '../config/Presets';

const FONT_STACK = '"Cascadia Mono", Consolas, "Courier New", monospace';

/** Quality tiers: they trade resolution and update rates, never the artwork itself. */
export const QUALITY: Record<Quality, { sceneMin: number; sceneMax: number; cellMul: number; figureHz: number; envScale: number; particles: number; scarfMsaa: number; bgHz: number; grassHz: number; particleHz: number }> = {
  low: { sceneMin: 0.6, sceneMax: 0.6, cellMul: 1.35, figureHz: 15, envScale: 0.7, particles: 0.5, scarfMsaa: 0, bgHz: 8, grassHz: 15, particleHz: 20 },
  medium: { sceneMin: 0.75, sceneMax: 0.75, cellMul: 1.12, figureHz: 20, envScale: 0.85, particles: 0.8, scarfMsaa: 0, bgHz: 10, grassHz: 20, particleHz: 30 },
  high: { sceneMin: 0.75, sceneMax: 1.0, cellMul: 1.0, figureHz: 24, envScale: 1.0, particles: 1.0, scarfMsaa: 0, bgHz: 12, grassHz: 30, particleHz: 40 },
  ultra: { sceneMin: 1.0, sceneMax: 1.0, cellMul: 0.9, figureHz: 30, envScale: 1.0, particles: 1.0, scarfMsaa: 4, bgHz: 15, grassHz: 30, particleHz: 60 },
};

/**
 * Where the swordsman stands in each composition (fractions of the screen, added to the user's position offset).
 * The figure's centre is figure-unit x = 500; the ground line is at figure-unit y = 940.
 */
const SCENE_ANCHOR: Record<string, { x: number; y: number }> = {
  sunTree: { x: 0.16, y: 0.045 },
  moonCliff: { x: 0.29, y: -0.075 },
  redField: { x: 0.18, y: 0.085 },
};

/** Parallax depth of every layer (0 = anchored to the figure; negative = far, positive = near). */
const PARALLAX: Record<string, number> = { backdrop: -0.6, 'grass-back': -0.3, figure: 0, scarf: 0, 'grass-front': 0.6, particles: 0.3 };

export interface EngineHooks {
  /** extra debug overrides coming from the URL (not part of user Settings) */
  rows?: number;
  sceneScale?: number;
  figureHz?: number;
  frozenTime?: number;
  raw?: boolean;
  only?: number;
  scarfMsaa?: number;
  key?: number;
  rim?: number;
  ambient?: number;
}

/**
 * Owns the whole runtime: renderer, ASCII pipeline, layers, simulation and the frame loop.
 * `update()` applies a settings patch at runtime (Wallpaper Engine properties, dev panel, presets).
 */
export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly wind = new WindField();
  readonly figure = new FigureRenderer(STANDING_REGIONS);
  readonly scarf: Scarf;
  readonly painter = new ScenePainter();
  readonly grassFront = new GrassLayer(true, 11.2);
  readonly particles = new ParticleSystem();
  readonly ascii: AsciiPass;
  readonly params: AsciiParams;
  readonly fp: FigureParams;
  readonly layers: Record<'bg' | 'figure' | 'scarf' | 'frontGrass' | 'particles', AsciiLayer>;

  settings: Settings;
  hooks: EngineHooks;
  /** measured frame statistics (CPU frame-to-frame, only filled while the loop runs) */
  stats = { fps: 0, frameMs: 0, frames: 0 };

  private atlasKey = '';
  private atlas: GlyphAtlas;
  private running = false;
  private paused = false;
  private hiddenPause = false;
  private lastNow = 0;
  private lastRender = 0;
  private simTime = 0;
  private figureAccum = 0;
  private layerAccum = { bg: 0, grass: 0, particles: 0 };
  private figureDirty = true;
  private rowsOverride: number | null = null;
  private forceAll = true;
  private sceneScale = 0.75;
  private mouse = { x: 0, y: 0, tx: 0, ty: 0, px: 0, py: 0, seen: false };
  private fpsAcc = 0;
  private fpsN = 0;
  private raf = 0;
  /** WE general property: engine-wide FPS ceiling imposed by the host (0 = none) */
  hostFpsCap = 0;
  /** called right after each frame is drawn (the WebGL drawing buffer is only readable in this window) */
  afterRender?: () => void;

  constructor(readonly canvas: HTMLCanvasElement, settings: Settings = DEFAULTS, hooks: EngineHooks = {}) {
    this.hooks = hooks;
    this.settings = merge(DEFAULTS, settings as unknown as Record<string, unknown>);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    this.renderer.autoClear = false;

    this.atlas = this.buildAtlas(this.settings.charset);
    this.layers = {
      bg: new AsciiLayer('backdrop', 0.12, { scale: 0.6 }),
      figure: new AsciiLayer('figure', 0.18),
      scarf: new AsciiLayer('scarf', 0.2, { depth: true, samples: 0 }),
      frontGrass: new AsciiLayer('grass-front', 0.14, { scale: 0.7 }),
      particles: new AsciiLayer('particles', 0.1, { scale: 0.6 }),
    };
    const L = this.layers;
    // the figure is a dark silhouette: where it wins a cell it must erase the backdrop glyph, not let it show through
    L.figure.occludes = true;
    L.scarf.occludes = true;
    this.params = {
      rows: 160,
      aspect: 0.52,
      brightness: 1.1,
      contrast: 2,
      gamma: 1.4,
      stability: 0.02,
      boost: 1.1,
      redShadow: new THREE.Color(0x650b0b),
      redMid: new THREE.Color(0xa51019),
      redLight: new THREE.Color(0xc41e2c),
      redHot: new THREE.Color(0xe03440),
      redIntensity: 1,
    };
    // colours are authored in sRGB; the ramps are written to the screen without conversion
    for (const c of [this.params.redShadow, this.params.redMid, this.params.redLight, this.params.redHot]) c.convertLinearToSRGB();

    this.ascii = new AsciiPass(this.renderer, this.atlas, this.params, [L.bg, L.figure, L.scarf, L.frontGrass, L.particles]);
    this.scarf = new Scarf({ base: new THREE.Color(this.settings.scarfColor).convertSRGBToLinear(), pose: STANDING_SCARF });
    this.fp = {
      light: new THREE.Vector3(-0.55, -0.6, 0.62),
      key: 1.2,
      rim: 1.6,
      shadow: 1,
      ambient: 0.025,
    };

    window.addEventListener('resize', () => this.resize());
    window.addEventListener('pointermove', (e) => this.onPointer(e));
    document.addEventListener('visibilitychange', () => {
      this.hiddenPause = document.hidden;
      this.lastNow = performance.now();
    });
    this.applySettings(true);
  }

  /* -------------------------------------------------------------------------------- settings */

  /** Applies a partial settings patch. A `preset` key switches the look first, explicit keys then override it. */
  update(patch: Partial<Record<keyof Settings, unknown>>) {
    let next = this.settings;
    if (typeof patch.preset === 'string' && patch.preset !== next.preset) next = applyPreset(next, patch.preset);
    const rest = { ...patch };
    delete rest.preset;
    next = merge(next, rest);
    this.settings = next;
    this.applySettings(false);
  }

  private buildAtlas(charset: string) {
    const chars = CHARSETS[charset] ?? CHARSETS.detailed;
    this.atlasKey = charset;
    return new GlyphAtlas({ chars, font: FONT_STACK, weight: '400', glyphW: 32, glyphH: 62, atlasCols: 16 });
  }

  private applySettings(initial: boolean) {
    const s = this.settings;
    const q = QUALITY[s.quality];
    const p = this.params;
    const h = this.hooks;

    if (s.charset !== this.atlasKey) {
      const old = this.atlas;
      this.atlas = this.buildAtlas(s.charset);
      this.ascii.setAtlas(this.atlas);
      old.atlasTexture.dispose();
      old.vectorTexture.dispose();
    }
    p.brightness = s.brightness;
    p.contrast = s.contrast;
    p.gamma = s.gamma;
    p.redIntensity = s.redIntensity;

    this.wind.strength = s.windStrength;
    this.wind.gust = s.gustStrength;

    this.fp.key = (h.key ?? 1.8) * s.lightIntensity;
    this.fp.rim = (h.rim ?? 1.25) * (0.6 + 0.4 * s.lightIntensity);
    this.fp.shadow = s.shadowIntensity;
    this.fp.ambient = h.ambient ?? 0.025;
    this.scarf.material.uniforms.uKey.value = 2.1 * s.lightIntensity;
    this.scarf.setColor(new THREE.Color(s.scarfColor).convertSRGBToLinear());

    this.painter.apply({ scene: s.scene, fog: s.fog, sun: s.moon, forest: s.mountains, tree: s.architecture, field: s.vegetation, bright: 1 });
    this.grassFront.apply(s.vegetation);
    const L = this.layers;
    L.bg.enabled = true;
    L.frontGrass.enabled = s.vegetation > 0;
    const saving = s.powerSaving ? 0.5 : 1;
    this.particles.settings.amount = s.particles * q.particles * saving;
    L.particles.enabled = this.particles.settings.amount > 0;

    // the painted backdrop and the atmospheric layers render at a reduced resolution that follows the quality tier
    L.bg.scale = 0.8 * q.envScale;
    L.frontGrass.scale = 0.7 * q.envScale;
    L.particles.scale = 0.6 * q.envScale;

    const msaa = h.scarfMsaa ?? q.scarfMsaa;
    if (L.scarf.sceneRT.samples !== msaa) {
      L.scarf.sceneRT.samples = msaa;
      L.scarf.sceneRT.dispose();
    }
    this.figureDirty = true;
    this.forceAll = true;
    this.relayout();
    void initial;
  }

  /** char grid + scene scale from charSize / quality, then resize every target */
  private relayout() {
    const s = this.settings;
    const q = QUALITY[s.quality];
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const h = Math.max(2, Math.floor(window.innerHeight * dpr));
    const rows = this.rowsOverride ?? this.hooks.rows ?? Math.round(h / (s.charSize * q.cellMul));
    this.params.rows = Math.max(20, rows);
    this.sceneScale = this.hooks.sceneScale ?? Math.min(q.sceneMax, Math.max(q.sceneMin, (this.params.rows / 112) * 0.6));
    this.resize();
  }

  /** Debug / benchmark: force a character-row count (null restores the charSize policy). */
  setRows(rows: number | null) {
    this.rowsOverride = rows;
    this.relayout();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.floor(window.innerWidth * dpr));
    const h = Math.max(2, Math.floor(window.innerHeight * dpr));
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.ascii.resize(w, h, this.sceneScale);
    this.figureDirty = true;
    this.forceAll = true;
  }

  get sceneScaleValue() {
    return this.sceneScale;
  }

  /* -------------------------------------------------------------------------------- input */

  private onPointer(e: PointerEvent) {
    const m = this.mouse;
    m.tx = (e.clientX / window.innerWidth) * 2 - 1;
    m.ty = (e.clientY / window.innerHeight) * 2 - 1;
    if (!m.seen) {
      m.x = m.tx;
      m.y = m.ty;
      m.px = m.tx;
      m.py = m.ty;
      m.seen = true;
    }
  }

  /* -------------------------------------------------------------------------------- loop */

  start() {
    if (this.running) return;
    this.running = true;
    this.lastNow = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      if (this.paused || this.hiddenPause) {
        this.lastNow = now;
        return;
      }
      let cap = this.settings.fpsLimit;
      if (this.hostFpsCap > 0) cap = cap > 0 ? Math.min(cap, this.hostFpsCap) : this.hostFpsCap;
      if (this.settings.powerSaving) cap = cap > 0 ? Math.min(cap, 30) : 30;
      if (cap > 0 && now - this.lastRender < 1000 / cap - 1.5) return;
      const frameDelta = now - this.lastRender;
      this.lastRender = now;
      this.tick(now);
      this.fpsAcc += frameDelta;
      if (++this.fpsN >= 30) {
        this.stats.frameMs = this.fpsAcc / this.fpsN;
        this.stats.fps = 1000 / this.stats.frameMs;
        this.fpsAcc = 0;
        this.fpsN = 0;
      }
      this.stats.frames++;
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  setPaused(p: boolean) {
    this.paused = p;
    this.lastNow = performance.now();
  }

  /** One simulation + render step. `fixedDt` is used by benchmarks / tests; `probe` marks stage boundaries. */
  tick(now: number, fixedDt?: number, probe?: (stage: string) => void) {
    const s = this.settings;
    const L = this.layers;
    const rawDt = fixedDt ?? Math.min(0.05, Math.max(0, (now - this.lastNow) / 1000));
    this.lastNow = now;
    const dt = rawDt * s.animSpeed;
    this.simTime += dt;
    const time = this.hooks.frozenTime ?? this.simTime;
    const renderer = this.renderer;

    // mouse: smoothed position for parallax, speed -> wind impulse
    const m = this.mouse;
    if (m.seen) {
      const k = 1 - Math.exp(-rawDt * 4);
      m.x += (m.tx - m.x) * k;
      m.y += (m.ty - m.y) * k;
      if (s.mouseInteraction) {
        const speed = Math.hypot(m.tx - m.px, m.ty - m.py) / Math.max(rawDt, 1e-3);
        this.wind.impulse = Math.min(0.9, this.wind.impulse + Math.min(speed, 6) * 0.02);
      }
      m.px = m.tx;
      m.py = m.ty;
    }
    this.wind.update(dt);

    const layoutScale = s.scale;
    const xfOf = (t: THREE.WebGLRenderTarget, layer: string) => {
      const sc = (t.height / 1000) * layoutScale;
      const par = s.parallax > 0 ? s.parallax * 0.025 * (PARALLAX[layer] ?? 0) * -m.x * t.width : 0;
      const A = SCENE_ANCHOR[s.scene] ?? SCENE_ANCHOR.sunTree;
      return { x: t.width * (0.5 + A.x + s.posX) - 500 * sc + par, y: (t.height - 1000 * sc) / 2 + (A.y + s.posY) * t.height, scale: sc };
    };

    const rt = L.figure.sceneRT;
    const xf = xfOf(rt, 'figure');
    // the figure only sways/breathes slowly: re-render it at a reduced rate and reuse the cached target otherwise
    const figureHz = this.hooks.figureHz ?? Math.min(QUALITY[s.quality].figureHz, s.powerSaving ? 15 : 99);
    this.figureAccum += rawDt;
    if (this.figureDirty || this.figureAccum >= 1 / figureHz) {
      this.figureAccum = 0;
      this.figureDirty = false;
      this.figure.render(renderer, rt, xf, time, this.fp, this.wind.envelope, this.hooks.only ?? 7, Math.sin(time * 1.15));
      L.figure.needsUpdate = true;
    }
    probe?.('figure');

    // scarf (physics in figure units, same world transform as the figure)
    this.scarf.update(dt, this.wind, time, 1, 1);
    this.scarf.fitCamera(L.scarf.sceneRT.width, L.scarf.sceneRT.height, xfOf(L.scarf.sceneRT, 'scarf'));
    renderer.setRenderTarget(L.scarf.sceneRT);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(this.scarf.scene, this.scarf.camera);
    L.scarf.needsUpdate = true;
    probe?.('scarf');

    // slow-moving layers are re-rendered and re-converted to glyphs at their own rate (fog drift, grass sway, leaves)
    const wEnv = this.wind.envelope;
    const q = QUALITY[s.quality];
    const slow = s.powerSaving ? 0.5 : 1;
    const A = this.layerAccum;
    A.bg += rawDt;
    A.grass += rawDt;
    A.particles += rawDt;
    const force = this.forceAll;
    this.forceAll = false;
    if (L.bg.enabled && (force || A.bg >= 1 / (q.bgHz * slow))) {
      A.bg = 0;
      this.painter.render(renderer, L.bg.sceneRT, time, wEnv);
      L.bg.needsUpdate = true;
    }
    if (L.frontGrass.enabled && (force || A.grass >= 1 / (q.grassHz * slow))) {
      A.grass = 0;
      this.grassFront.render(renderer, L.frontGrass.sceneRT, xfOf(L.frontGrass.sceneRT, 'grass-front'), time, wEnv);
      L.frontGrass.needsUpdate = true;
    }
    if (L.particles.enabled) {
      // particle physics runs every frame; the glyph layer is refreshed at particleHz
      const pr = L.particles.sceneRT;
      this.particles.fitCamera(pr.width, pr.height, xfOf(pr, 'particles'));
      this.particles.update(dt, this.wind, this.simTime);
      if (force || A.particles >= 1 / (q.particleHz * slow)) {
        A.particles = 0;
        renderer.setRenderTarget(pr);
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        renderer.render(this.particles.scene, this.particles.camera);
        L.particles.needsUpdate = true;
      }
    }
    probe?.('env');

    if (this.hooks.raw) this.blit(L.bg.sceneRT.texture);
    else this.ascii.render(null);
    probe?.('ascii');
    this.afterRender?.();
  }

  /* -------------------------------------------------------------------------------- debug helpers */

  private blitMat?: THREE.ShaderMaterial;
  private blitScene?: THREE.Scene;
  private blitCam?: THREE.OrthographicCamera;
  /** (?raw=1) shows the pre-ASCII field render to judge the artwork before glyph conversion */
  private blit(tex: THREE.Texture) {
    if (!this.blitMat) {
      this.blitMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }',
        fragmentShader: 'precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D t; void main(){ vec4 c = texture(t, vUv); o = vec4(pow(c.rgb, vec3(1.0/2.2)), 1.0); }',
        uniforms: { t: { value: null } },
        depthTest: false,
      });
      this.blitScene = new THREE.Scene();
      this.blitScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blitMat));
      this.blitCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    }
    this.blitMat.uniforms.t.value = tex;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.blitScene!, this.blitCam!);
  }

  /** Forces the GPU to finish the queued work (1-pixel readback; gl.finish is a no-op under ANGLE). */
  syncGpu() {
    const gl = this.renderer.getContext();
    const px = new Uint8Array(4);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  }

  dispose() {
    this.stop();
    this.ascii.dispose();
    this.figure.dispose?.();
    this.scarf.dispose();
    this.particles.dispose();
    this.painter.dispose();
    this.grassFront.dispose();
    this.renderer.dispose();
  }
}
