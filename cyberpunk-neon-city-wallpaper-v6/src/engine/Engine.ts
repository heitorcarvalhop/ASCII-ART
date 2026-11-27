import * as THREE from 'three';
import { GlyphAtlas, CHARSETS } from '../ascii/GlyphAtlas';
import { AsciiLayer, AsciiPass, AsciiParams } from '../ascii/AsciiPass';
import { CityRenderer } from '../city/CityRenderer';
import { COMPOSITIONS } from '../city/Compositions';
import { Protagonist } from '../character/Protagonist';
import { HERO_ORIGIN_X } from '../character/sprite/heroData';
import { WindField } from '../physics/WindField';
import { PALETTES, col } from '../config/Palettes';
import { DEFAULTS, Settings, merge, Quality } from '../config/Settings';
import { applyPreset } from '../config/Presets';

const FONT_STACK = '"Cascadia Mono", Consolas, "Courier New", monospace';

/** Quality tiers: they trade resolution and update rates, never the artwork itself. */
export const QUALITY: Record<Quality, { sceneMin: number; sceneMax: number; cellMul: number; heroHz: number; envScale: number; hzMul: number; heroK: number }> = {
  low: { sceneMin: 0.6, sceneMax: 0.6, cellMul: 1.35, heroHz: 15, envScale: 0.7, hzMul: 0.6, heroK: 1.3 },
  medium: { sceneMin: 0.75, sceneMax: 0.75, cellMul: 1.12, heroHz: 20, envScale: 0.85, hzMul: 0.8, heroK: 1.45 },
  high: { sceneMin: 0.75, sceneMax: 1.0, cellMul: 1.0, heroHz: 30, envScale: 1.0, hzMul: 1.0, heroK: 1.6 },
  ultra: { sceneMin: 1.0, sceneMax: 1.0, cellMul: 0.9, heroHz: 40, envScale: 1.0, hzMul: 1.3, heroK: 1.7 },
};

export interface EngineHooks {
  /** extra debug overrides coming from the URL (not part of user Settings) */
  rows?: number;
  sceneScale?: number;
  frozenTime?: number;
  /** debug: show the pre-ASCII render ('all' = every layer composited, or a layer name) */
  raw?: string;
  /** debug: comma-separated layer names to keep */
  layers?: string;
  /** hero window: character-cell shrink factor for the protagonist (1 = same density as the scene) */
  heroK?: number;
  /** protagonist light overrides */
  key?: number;
  rim?: number;
  ambient?: number;
  /** debug: hide the city and show only the protagonist (on black) */
  isolate?: boolean;
  /** debug: comma-separated sprite layer names to keep */
  sprite?: string;
}

/**
 * Owns the whole runtime: renderer, ASCII pipeline, layers, simulation and the frame loop.
 * `update()` applies a settings patch at runtime (Wallpaper Engine properties, dev panel, presets).
 */
export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly wind = new WindField();
  readonly city: CityRenderer;
  readonly protagonist: Protagonist;
  /** back pass: sky, city bands and the stage behind the protagonist (also defines the scene's character grid) */
  readonly ascii: AsciiPass;
  /** hero pass: the protagonist on a finer character grid inside a window around the figure */
  readonly hero: AsciiPass;
  /** front pass: railings, lanterns, steam, fog, rain, sparks drawn over the hero */
  readonly front: AsciiPass;
  readonly params: AsciiParams;
  readonly sky: AsciiLayer;
  readonly bands: AsciiLayer[];
  readonly stageBack: AsciiLayer;
  readonly figure: AsciiLayer;
  readonly stageFront: AsciiLayer;
  readonly atmos: AsciiLayer;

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
  private acc: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  private figureAccum = 0;
  private figureDirty = true;
  private W = 2;
  private H = 2;
  private heroKey = '';
  private heroRect = { x: 0, y: 0, w: 1, h: 1, ox: 0, oy: 0, X0: 0, Y0: 0, sc: 1 };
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
    this.city = new CityRenderer(this.renderer);
    this.protagonist = new Protagonist();
    this.protagonist.onReady = () => { this.figureDirty = true; };
    if (hooks.sprite) this.protagonist.only(hooks.sprite.split(','));

    this.atlas = this.buildAtlas(this.settings.charset);
    this.sky = new AsciiLayer('sky', 0.05, { scale: 0.7 });
    this.bands = [0, 1, 2, 3, 4, 5].map((i) => new AsciiLayer('city-' + i, 0.14));
    this.stageBack = new AsciiLayer('stage-back', 0.16);
    this.figure = new AsciiLayer('protagonist', 0.16);
    this.stageFront = new AsciiLayer('stage-front', 0.16);
    this.atmos = new AsciiLayer('atmosphere', 0.2, { scale: 0.7 });
    this.figure.occludes = true;
    this.figure.gain = 1.5;
    this.figure.black = 0.03;
    this.figure.dim = 0.5;
    this.stageFront.occludes = true;
    this.stageBack.occludes = true;
    this.sky.black = 0.21;
    this.sky.gain = 1.8;
    this.sky.dim = 0.7;
    this.atmos.black = 0.04;
    this.atmos.gain = 1.8;
    this.atmos.dim = 0.7;

    this.params = {
      rows: 160,
      aspect: 0.52,
      brightness: 1.1,
      contrast: 1.7,
      gamma: 1.3,
      stability: 0.02,
      boost: 1.25,
      chroma: 1.25,
      whiten: 0.5,
      dither: 0,
    };
    this.ascii = new AsciiPass(this.renderer, this.atlas, this.params, [this.sky, ...this.bands.slice(0, 5), this.stageBack, this.bands[5]]);
    this.hero = new AsciiPass(this.renderer, this.atlas, this.params, [this.figure], false);
    this.front = new AsciiPass(this.renderer, this.atlas, this.params, [this.stageFront, this.atmos]);

    window.addEventListener('resize', () => this.resize());
    window.addEventListener('pointermove', (e) => this.onPointer(e));
    document.addEventListener('visibilitychange', () => {
      this.hiddenPause = document.hidden;
      this.lastNow = performance.now();
    });
    this.applySettings();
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
    this.applySettings();
  }

  private buildAtlas(charset: string) {
    const chars = CHARSETS[charset] ?? CHARSETS.detailed;
    this.atlasKey = charset;
    return new GlyphAtlas({ chars, font: FONT_STACK, weight: '400', glyphW: 32, glyphH: 62, atlasCols: 16 });
  }

  private applySettings() {
    const s = this.settings;
    const q = QUALITY[s.quality];
    const p = this.params;
    const h = this.hooks;

    if (s.charset !== this.atlasKey) {
      const old = this.atlas;
      this.atlas = this.buildAtlas(s.charset);
      this.ascii.setAtlas(this.atlas);
      this.hero.setAtlas(this.atlas);
      this.front.setAtlas(this.atlas);
      old.atlasTexture.dispose();
      old.vectorTexture.dispose();
    }
    p.brightness = s.brightness;
    p.contrast = s.contrast;
    p.gamma = s.gamma;
    p.chroma = 1.25 * s.saturation;
    p.whiten = 0.35 + 0.25 * s.neon;
    this.wind.strength = s.windStrength;
    this.wind.gust = 0.8;

    const comp = COMPOSITIONS[s.composition] ?? COMPOSITIONS.balcony;
    const pal = PALETTES[s.palette] ?? PALETTES.neonDusk;
    this.city.apply(comp, pal, s);
    comp.layers.forEach((c, i) => {
      const l = this.bands[i];
      l.threshold = c.thr;
      l.gain = c.gain;
      l.black = c.black;
      l.dim = c.dim;
      l.occludes = c.occ;
      l.scale = c.res * q.envScale;
    });
    this.bands.forEach((l, i) => { l.enabled = i < comp.layers.length; });
    this.sky.scale = 0.7 * q.envScale;
    this.atmos.scale = 0.7 * q.envScale;
    this.protagonist.setLight({
      key: col(pal.keyL),
      rim: col(pal.rimLight),
      fill: col(pal.fill),
      keyGain: (h.key ?? 1) * s.lightIntensity,
      rimGain: (h.rim ?? 1) * s.lightIntensity,
      ambient: h.ambient ?? 1,
    });
    this.atmos.enabled = s.rain > 0 || s.steam > 0 || s.fog > 0 || s.particles > 0;
    this.figure.enabled = s.character && !!this.protagonist;
    if (h.layers) {
      const keep = new Set(h.layers.split(','));
      this.sky.enabled = keep.has('sky');
      this.bands.forEach((l, i) => (l.enabled = keep.has('city') || keep.has('city-' + i)));
      this.stageBack.enabled = keep.has('stage');
      this.stageFront.enabled = keep.has('stage');
      this.figure.enabled = this.figure.enabled && keep.has('figure');
      this.atmos.enabled = this.atmos.enabled && keep.has('atmos');
    }
    if (h.isolate) {
      this.sky.enabled = false;
      this.bands.forEach((l) => (l.enabled = false));
      this.stageBack.enabled = false;
      this.stageFront.enabled = false;
      this.atmos.enabled = false;
    }
    this.figureDirty = true;
    this.forceAll = true;
    this.relayout();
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
    this.W = w;
    this.H = h;
    this.ascii.resize(w, h, this.sceneScale);
    this.front.resize(w, h, this.sceneScale);
    this.heroKey = '';
    this.figureDirty = true;
    this.forceAll = true;
  }

  glyphAtlas() {
    return this.atlas;
  }

  glyphChars() {
    return this.atlas.chars;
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
    const rawDt = fixedDt ?? Math.min(0.05, Math.max(0, (now - this.lastNow) / 1000));
    this.lastNow = now;
    const dt = rawDt * s.animSpeed;
    this.simTime += dt;
    const time = this.hooks.frozenTime ?? this.simTime;
    const q = QUALITY[s.quality];
    const slow = (s.powerSaving ? 0.5 : 1) * q.hzMul;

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
    const wEnv = this.wind.envelope;
    const comp = COMPOSITIONS[s.composition] ?? COMPOSITIONS.balcony;
    const force = this.forceAll;
    this.forceAll = false;
    const off = (par: number) => (s.parallax > 0 ? s.parallax * 0.04 * par * m.x : 0);

    // --- procedural layers: each re-rendered (and re-converted to glyphs) at its own rate
    const A = this.acc;
    for (let i = 0; i < A.length; i++) A[i] += rawDt;
    if (this.sky.enabled && (force || A[0] >= 1 / (5 * slow))) {
      A[0] = 0;
      this.city.renderSky(this.sky.sceneRT, time, off(0.05));
      this.sky.needsUpdate = true;
    }
    comp.layers.forEach((c, i) => {
      const l = this.bands[i];
      if (l.enabled && (force || A[1 + i] >= 1 / (c.hz * slow))) {
        A[1 + i] = 0;
        this.city.renderCity(i, l.sceneRT, time, off(c.parallax));
        l.needsUpdate = true;
      }
    });
    if (this.stageBack.enabled && (force || A[7] >= 1 / (24 * slow))) {
      A[7] = 0;
      this.city.renderStage(0, this.stageBack.sceneRT, time, off(1));
      this.stageBack.needsUpdate = true;
    }
    if (this.stageFront.enabled && (force || A[8] >= 1 / (15 * slow))) {
      A[8] = 0;
      this.city.renderStage(1, this.stageFront.sceneRT, time, off(1.2));
      this.stageFront.needsUpdate = true;
    }
    if (this.atmos.enabled && (force || A[9] >= 1 / (24 * slow))) {
      A[9] = 0;
      this.city.renderAtmos(this.atmos.sceneRT, time, off(1.1), wEnv);
      this.atmos.needsUpdate = true;
    }
    probe?.('city');

    // --- the protagonist: hero window around the figure, re-rendered at the hero rate
    if (this.figure.enabled && this.protagonist.loaded) {
      const sc = (this.H * comp.hero.h * s.scale) / 1000;
      const fx = this.W * (comp.hero.x + s.posX) + off(0.9) * this.H;
      const fy = this.H * (comp.hero.y - s.posY);
      const screenXf = { x: fx - HERO_ORIGIN_X * sc, y: fy - 1000 * sc, scale: sc };
      this.layoutHero(screenXf);
      const hr = this.heroRect;
      const heroXf = { x: (screenXf.x - hr.X0) * hr.sc, y: (screenXf.y - hr.Y0) * hr.sc, scale: screenXf.scale * hr.sc };
      this.figureAccum += rawDt;
      if (this.figureDirty || this.figureAccum >= 1 / Math.min(q.heroHz, s.powerSaving ? 15 : 99)) {
        this.figureAccum = 0;
        this.figureDirty = false;
        this.protagonist.render(this.renderer, this.figure.sceneRT, heroXf, time, wEnv, this.wind.gust, Math.sin(time * 1.15));
        this.figure.needsUpdate = true;
      }
    }
    probe?.('figure');

    if (this.hooks.raw) this.rawView(this.hooks.raw);
    else {
      this.ascii.render(null);
      if (this.figure.enabled && this.protagonist.loaded) this.hero.render(null, this.heroRect);
      this.front.render(null, { x: 0, y: 0, w: this.W, h: this.H, ox: 0, oy: 0 });
    }
    probe?.('ascii');
    this.afterRender?.();
  }

  /** (re)allocates the hero grid when the window changed; the grid is anchored to a fixed cell lattice so glyphs never slide */
  private layoutHero(sx: { x: number; y: number; scale: number }) {
    const W = this.W, H = this.H;
    const K = Math.max(1, this.hooks.heroK ?? QUALITY[this.settings.quality].heroK);
    const cw = W / this.ascii.cols / K;
    const ch = H / this.ascii.rows / K;
    const scr = sx.scale;
    const U0 = -150, U1 = 1050, V0 = -90, V1 = 1030;     // figure-unit window: body, hair, jacket tails and the tube in the wind
    const gx0 = Math.floor((sx.x + U0 * scr) / cw);
    const gy0 = Math.floor((sx.y + V0 * scr) / ch);
    const cols = Math.max(4, Math.ceil((sx.x + U1 * scr) / cw) - gx0);
    const rows = Math.max(4, Math.ceil((sx.y + V1 * scr) / ch) - gy0);
    const key = `${gx0},${gy0},${cols},${rows},${cw.toFixed(3)},${ch.toFixed(3)}`;
    const r = this.heroRect;
    if (key !== this.heroKey) {
      const sc = Math.min(2.5, Math.max(0.5, 6 / ch));   // about six scene texels per character row
      const X0 = gx0 * cw, Y0 = gy0 * ch;
      this.hero.resizeGrid(cols, rows, cols * cw * sc, rows * ch * sc, cw, ch);
      const bottom = H - Y0 - rows * ch;
      Object.assign(r, { X0, Y0, sc, ox: X0, oy: bottom, x: Math.floor(X0), y: Math.floor(bottom), w: Math.ceil(cols * cw) + 2, h: Math.ceil(rows * ch) + 2 });
      this.heroKey = key;
      this.figureDirty = true;
    }
  }

  /** every layer of every pass (diagnostics) */
  get allLayers(): AsciiLayer[] {
    return [...this.ascii.layers, ...this.hero.layers, ...this.front.layers];
  }

  /* -------------------------------------------------------------------------------- debug helpers */

  private blitMat?: THREE.ShaderMaterial;
  private blitScene?: THREE.Scene;
  private blitCam?: THREE.OrthographicCamera;

  /** (?raw=all | <layer name>) the pre-ASCII renders, to judge the artwork before glyph conversion */
  private rawView(which: string) {
    if (!this.blitMat) {
      this.blitMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }',
        fragmentShader: 'precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D t; void main(){ vec4 c = texture(t, vUv); vec3 m = c.rgb / (1.0 + c.rgb * 0.18); o = vec4(pow(max(m, 0.0), vec3(1.0/2.2)), c.a); }',
        uniforms: { t: { value: null } },
        depthTest: false,
        transparent: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.OneFactor,
        blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      });
      this.blitScene = new THREE.Scene();
      this.blitScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blitMat));
      this.blitCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    }
    const all = [this.sky, ...this.bands, this.stageBack, this.stageFront, this.atmos];
    const list = which === 'all' || which === '1' ? all : all.filter((l) => l.name === which);
    this.renderer.setRenderTarget(null);
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.clear();
    const order = which === 'all' || which === '1' ? [this.sky, ...this.bands, this.stageBack, this.stageFront, this.atmos] : list;
    for (const l of order) {
      if (!l.enabled || !list.includes(l)) continue;
      this.blitMat.uniforms.t.value = l.sceneRT.texture;
      this.renderer.render(this.blitScene!, this.blitCam!);
    }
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
    this.hero.dispose();
    this.front.dispose();
    this.protagonist.dispose();
    this.city.dispose();
    this.renderer.dispose();
  }
}
