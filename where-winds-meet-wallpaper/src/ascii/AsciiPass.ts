import * as THREE from 'three';
import { GlyphAtlas } from './GlyphAtlas';

export interface AsciiParams {
  /** number of character rows over the screen height (character density) */
  rows: number;
  /** glyph aspect (cell width / cell height) */
  aspect: number;
  brightness: number;
  contrast: number;
  gamma: number;
  /** hysteresis: switching a glyph requires this much improvement in match error */
  stability: number;
  /** boost applied to the final glyph colour (display) */
  boost: number;
  redShadow: THREE.Color;
  redMid: THREE.Color;
  redLight: THREE.Color;
  redHot: THREE.Color;
  redIntensity: number;
  /** neutral (grey / silver) glyph ramp, 5 sRGB stops dark -> light */
  neutral?: THREE.Color[];
  /** pale ramp for the moon glow when it is not crimson, 4 sRGB stops dark -> light */
  gold?: THREE.Color[];
  /** ordered-dither amplitude applied to flatness-tone cells */
  dither?: number;
  /** penalty for anisotropic glyphs (bars, slashes) in flatness-tone cells: removes the scanline look */
  aniso?: number;
}

/** raw sRGB triplets (ramps are written to the screen without conversion) */
const srgb = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
const DEFAULT_NEUTRAL = [srgb(0.09, 0.09, 0.09), srgb(0.333, 0.333, 0.333), srgb(0.627, 0.627, 0.627), srgb(0.847, 0.847, 0.816), srgb(0.941, 0.941, 0.91)];
const DEFAULT_GOLD = [srgb(0.227, 0.196, 0.125), srgb(0.541, 0.478, 0.314), srgb(0.847, 0.784, 0.565), srgb(0.941, 0.91, 0.784)];

const FULLSCREEN_VERT = /* glsl */ `
out vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/**
 * Cell pass: one texel == one character cell.
 * Each cell is described by a 2x3 vector of luminance samples; the glyph whose coverage vector is
 * closest (shape matching) wins. Output: rgb = glyph colour, a = glyphIndex + 0.9 * coverage.
 */
const CELL_FRAG = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;

uniform sampler2D uScene;   // premultiplied layer colour (rgb*a, a)
uniform sampler2D uPrev;
uniform sampler2D uVec;
uniform sampler2D uRamp;
uniform int uRampCount;
uniform float uRampTop, uRampStep;
uniform int uCount;
uniform vec2 uGrid;
uniform float uGain, uBlack, uDim;
uniform float uBrightness, uContrast, uGamma, uStability, uRedIntensity, uHasPrev, uOcclude, uMaxMean, uDither, uAniso;
uniform vec3 uRed0, uRed1, uRed2, uRed3;
uniform vec3 uN0, uN1, uN2, uN3, uN4, uG0, uG1, uG2, uG3;

float lumOf(vec3 c){ return max(max(c.r,c.g),c.b)*0.62 + dot(c, vec3(0.2126,0.7152,0.0722))*0.38; }
vec3 toS(vec3 c){ return pow(max(c, vec3(0.0)), vec3(1.0/2.2)); }

vec3 neutralRamp(float g){
  if (g < 0.25) return mix(uN0, uN1, g/0.25);
  if (g < 0.55) return mix(uN1, uN2, (g-0.25)/0.30);
  if (g < 0.85) return mix(uN2, uN3, (g-0.55)/0.30);
  return mix(uN3, uN4, (g-0.85)/0.15);
}
vec3 redRamp(float g){
  if (g < 0.35) return mix(uRed0*0.6, uRed0, g/0.35);
  if (g < 0.65) return mix(uRed0, uRed1, (g-0.35)/0.30);
  if (g < 0.88) return mix(uRed1, uRed2, (g-0.65)/0.23);
  return mix(uRed2, uRed3, (g-0.88)/0.12);
}

vec3 goldRamp(float g){
  if (g < 0.4) return mix(uG0*0.6, uG1, g/0.4);
  if (g < 0.8) return mix(uG1, uG2, (g-0.4)/0.4);
  return mix(uG2, uG3, (g-0.8)/0.2);
}
// 8x8 Bayer threshold from the integer cell coordinate (static -> temporally stable)
// static, structure-free threshold per cell (interleaved gradient noise): an ordered Bayer matrix correlates with
// the character rows and printed visible row bands on flat tones
float bayer8(ivec2 p){
  vec2 f = vec2(p);
  return fract(52.9829189 * fract(0.06711056 * f.x + 0.00583715 * f.y));
}

void main(){
  ivec2 cell = ivec2(gl_FragCoord.xy);
  vec2 base = vec2(cell);
  float t[12];
  vec3 avgPre = vec3(0.0);
  float avgA = 0.0;
  for (int ry = 0; ry < 4; ry++){
    for (int rx = 0; rx < 3; rx++){
      vec4 acc = vec4(0.0);
      vec2 c = vec2((float(rx) + 0.5) / 3.0, 1.0 - (float(ry) + 0.5) / 4.0);
      for (int k = 0; k < 4; k++){
        vec2 o = vec2((k & 1) == 0 ? -0.5 : 0.5, (k & 2) == 0 ? -0.5 : 0.5) * vec2(0.17, 0.125);
        acc += texture(uScene, (base + c + o) / uGrid);
      }
      acc *= 0.25;
      acc.rgb *= uGain;
      avgPre += acc.rgb;
      avgA += acc.a;
      t[ry*3+rx] = lumOf(toS(acc.rgb));
    }
  }
  avgPre /= 12.0;
  avgA /= 12.0;

  if (avgA < 0.02){ outColor = vec4(0.0); return; }

  vec3 avgS = toS(avgPre / max(avgA, 1e-3));   // colour of the covered part only

  float mean = 0.0;
  for (int i = 0; i < 12; i++){ t[i] = pow(clamp(t[i] * uBrightness, 0.0, 1.0), uGamma); mean += t[i]; }
  mean /= 12.0;
  float meanRaw = mean;
  // local contrast of the cell decides between shape matching (edges) and tone matching (flatness areas)
  float vr = 0.0;
  for (int i = 0; i < 12; i++){ float d = t[i] - mean; vr += d * d; }
  float flatness = 1.0 - smoothstep(0.035, 0.16, sqrt(vr / 12.0));
  float dth = (bayer8(cell) - 0.5) * uDither * flatness;
  for (int i = 0; i < 12; i++) t[i] = clamp((t[i] - mean) * uContrast + mean + dth, 0.0, 1.0);
  mean = clamp(mean + dth, 0.0, 1.0);

  float best = 1e9; int bi = 0;
  float prevD = 1e9; int pi = -1;
  if (uHasPrev > 0.5){ float pa = texelFetch(uPrev, cell, 0).a; if (pa > 0.0) pi = int(floor(pa)); }
  for (int i = 0; i < uCount; i++){
    vec4 a = texelFetch(uVec, ivec2(0, i), 0);
    vec4 b = texelFetch(uVec, ivec2(1, i), 0);
    vec4 c = texelFetch(uVec, ivec2(2, i), 0);
    vec4 m = texelFetch(uVec, ivec2(3, i), 0);
    vec4 d0 = vec4(t[0],t[1],t[2],t[3]) - a;
    vec4 d1 = vec4(t[4],t[5],t[6],t[7]) - b;
    vec4 d2 = vec4(t[8],t[9],t[10],t[11]) - c;
    float d = (dot(d0,d0) + dot(d1,d1) + dot(d2,d2)) * 0.5;
    float md = mean - m.x;
    d += md * md * mix(2.2, 5.0, flatness);
    d += flatness * m.z * uAniso;          // flatness tones prefer isotropic glyphs (dots, o, #, @) over bars and slashes
    if (d < best){ best = d; bi = i; }
    if (i == pi) prevD = d;
  }
  int idx = (pi >= 0 && prevD <= best + uStability) ? pi : bi;

  // flat tones: bucketed halftone with a 2D ordered dither; the glyph inside a bucket is picked by a cell hash
  // so the vertical position of the ink varies and no scan lines form
  float bz = bayer8(cell);
  if (flatness > 0.28 + 0.5 * bayer8(cell + ivec2(3, 5))){
    float tg = clamp(meanRaw / 0.9, 0.0, 1.0) * uRampTop + (bz - 0.5) * uRampStep * 2.0;
    int bin = clamp(int(floor(tg / uRampStep + 0.5)), 0, uRampCount - 1);
    vec4 e0 = texelFetch(uRamp, ivec2(0, bin), 0);
    float h = fract(sin(dot(vec2(cell), vec2(12.9898, 78.233))) * 43758.5453);
    int slot = int(floor(h * e0.b)) % 16;
    idx = int(texelFetch(uRamp, ivec2(slot, bin), 0).r + 0.5);
  }

  float lumMean = clamp(lumOf(toS(avgPre)) * uBrightness, 0.0, 1.0);
  // colour brightness follows the luminance of the covered part of the cell
  float lumCov = clamp(lumOf(avgS) * uBrightness, 0.0, 1.0);
  float gain = clamp(pow(lumCov, 0.62) * 1.28, 0.0, 1.0);
  gain *= mix(uDim, 1.0, smoothstep(0.25, 0.75, lumCov));   // dark material stays dark grey, only lit parts reach the bright ramp
  float mx = max(max(avgS.r, avgS.g), avgS.b);
  float mn = min(min(avgS.r, avgS.g), avgS.b);
  float sat = mx > 0.02 ? (mx - mn) / mx : 0.0;
  float redness = smoothstep(0.28, 0.62, sat) * uRedIntensity;
  vec3 col = mix(neutralRamp(gain), redRamp(gain), clamp(redness, 0.0, 1.0));
  // warm pale tones (sun / moon glow) use the gold ramp; crimson has a far lower green/red ratio
  float gr = avgS.g / max(avgS.r, 1e-3);
  float gold = smoothstep(0.42, 0.62, gr) * smoothstep(0.12, 0.26, sat) * step(avgS.b, avgS.g);
  col = mix(col, goldRamp(gain), gold);
  float cut = max(0.012, uBlack * (0.65 + 0.7 * bayer8(cell + ivec2(7, 1))));
  if (lumMean < cut || idx == 0) {
    // opaque-but-dark content (a silhouette) hides what is behind it: an empty glyph that still wins the cell
    outColor = uOcclude > 0.5 ? vec4(0.0, 0.0, 0.0, 0.9 * clamp(avgA, 0.0, 1.0)) : vec4(0.0);
    return;
  }
  outColor = vec4(col, float(idx) + 0.9 * clamp(avgA, 0.0, 1.0));
}
`;

const COMPOSITE_FRAG = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uL0, uL1, uL2, uL3, uL4, uL5, uL6, uL7;
uniform int uLayers;
uniform float uThresh[8];

vec4 fetchL(int i, ivec2 c){
  if (i == 0) return texelFetch(uL0, c, 0);
  if (i == 1) return texelFetch(uL1, c, 0);
  if (i == 2) return texelFetch(uL2, c, 0);
  if (i == 3) return texelFetch(uL3, c, 0);
  if (i == 4) return texelFetch(uL4, c, 0);
  if (i == 5) return texelFetch(uL5, c, 0);
  if (i == 6) return texelFetch(uL6, c, 0);
  return texelFetch(uL7, c, 0);
}

void main(){
  ivec2 cell = ivec2(gl_FragCoord.xy);
  // front-most layer with enough ink wins the cell (layers are ordered back -> front)
  for (int i = 7; i >= 0; i--){
    if (i >= uLayers) continue;
    vec4 v = fetchL(i, cell);
    float idx = floor(v.a);
    float cov = (v.a - idx) / 0.9;
    if ((idx > 0.5 || v.a > 0.0) && cov >= uThresh[i]) { outColor = v; return; }
  }
  outColor = vec4(0.0);
}
`;

const DISPLAY_FRAG = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uCells;
uniform sampler2D uAtlas;
uniform vec2 uCellPx;
uniform vec2 uGridSize;
uniform vec2 uAtlasGrid;
uniform float uBoost;
uniform float uOverlay;      // 1: only cells that hold ink are drawn (they replace what is underneath), the rest is left untouched
uniform vec2 uOrigin;        // overlay grid origin in screen pixels (bottom-left based)

void main(){
  vec2 p = gl_FragCoord.xy - uOrigin;
  vec2 cf = p / uCellPx;
  if (uOverlay > 0.5 && (cf.x < 0.0 || cf.y < 0.0 || cf.x >= uGridSize.x || cf.y >= uGridSize.y)) discard;
  ivec2 cell = ivec2(clamp(floor(cf), vec2(0.0), uGridSize - 1.0));
  vec2 local = cf - vec2(cell);
  vec4 info = texelFetch(uCells, cell, 0);
  if (uOverlay > 0.5 && info.a <= 0.0) discard;
  int idx = int(floor(info.a));
  float ax = float(idx % int(uAtlasGrid.x));
  float ay = float(idx / int(uAtlasGrid.x));
  vec2 auv = vec2((ax + local.x) / uAtlasGrid.x, 1.0 - (ay + (1.0 - local.y)) / uAtlasGrid.y);
  vec2 g = vec2(1.0 / (uCellPx.x * uAtlasGrid.x), 1.0 / (uCellPx.y * uAtlasGrid.y));
  float cov = textureGrad(uAtlas, auv, vec2(g.x, 0.0), vec2(0.0, g.y)).r;
  outColor = vec4(info.rgb * cov * uBoost, 1.0);
}
`;

export class AsciiLayer {
  readonly sceneRT: THREE.WebGLRenderTarget;
  readonly cellRT: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  cur = 0;
  hasHistory = false;
  enabled = true;
  /** when false the layer keeps its previous glyph cells (slow-moving layers are re-converted at a lower rate) */
  needsUpdate = true;
  /** dark opaque content hides lower layers (silhouettes) instead of being treated as empty */
  occludes = false;
  /** exposure applied to the layer's colours before glyph matching */
  gain = 1;
  /** sRGB luminance below which a cell stays empty (true black, with a stippled edge) */
  black = 0.012;
  /** glyph-colour brightness of the darker tones (1 = unchanged; < 1 keeps dark cloth dark instead of mid grey) */
  dim = 1;
  /** minimum cell coverage for this layer's glyph to win the cell */
  threshold: number;
  /** scene render-target resolution multiplier relative to the global scene scale (atmospheric layers can be cheaper) */
  scale: number;

  constructor(public name: string, threshold = 0.2, opts: { depth?: boolean; samples?: number; scale?: number } = {}) {
    this.threshold = threshold;
    this.scale = opts.scale ?? 1;
    this.sceneRT = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: !!opts.depth,
      samples: opts.samples ?? 0,
    });
    const o: THREE.RenderTargetOptions = {
      type: THREE.FloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
      generateMipmaps: false,
    };
    this.cellRT = [new THREE.WebGLRenderTarget(1, 1, o), new THREE.WebGLRenderTarget(1, 1, o)];
  }

  dispose() {
    this.sceneRT.dispose();
    this.cellRT.forEach((r) => r.dispose());
  }
}

export class AsciiPass {
  cols = 1;
  rows = 1;
  readonly layers: AsciiLayer[] = [];
  private finalRT: THREE.WebGLRenderTarget;
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private cellMat: THREE.ShaderMaterial;
  private compositeMat: THREE.ShaderMaterial;
  private displayMat: THREE.ShaderMaterial;
  private quad: THREE.Mesh;
  private width = 1;
  private height = 1;

  constructor(private renderer: THREE.WebGLRenderer, private atlas: GlyphAtlas, public params: AsciiParams, layers: AsciiLayer[]) {
    this.layers = layers;
    this.finalRT = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.FloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
      generateMipmaps: false,
    });

    this.cellMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: CELL_FRAG.replace('uniform float uBrightness', 'uniform float uBrightness'),
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uScene: { value: null },
        uPrev: { value: null },
        uVec: { value: atlas.vectorTexture },
        uRamp: { value: atlas.rampTexture },
        uRampCount: { value: atlas.rampCount },
        uRampTop: { value: atlas.rampTop },
        uRampStep: { value: atlas.rampStep },
        uCount: { value: atlas.count },
        uGrid: { value: new THREE.Vector2(1, 1) },
        uBrightness: { value: 1 },
        uContrast: { value: 1 },
        uGamma: { value: 1 },
        uStability: { value: 0.02 },
        uRedIntensity: { value: 1 },
        uHasPrev: { value: 0 },
        uOcclude: { value: 0 },
        uGain: { value: 1 },
        uBlack: { value: 0.012 },
        uDim: { value: 1 },
        uMaxMean: { value: atlas.maxMean },
        uDither: { value: 0.0 },
        uAniso: { value: 3.0 },
        uRed0: { value: new THREE.Vector3() },
        uRed1: { value: new THREE.Vector3() },
        uRed2: { value: new THREE.Vector3() },
        uRed3: { value: new THREE.Vector3() },
        uN0: { value: new THREE.Vector3() },
        uN1: { value: new THREE.Vector3() },
        uN2: { value: new THREE.Vector3() },
        uN3: { value: new THREE.Vector3() },
        uN4: { value: new THREE.Vector3() },
        uG0: { value: new THREE.Vector3() },
        uG1: { value: new THREE.Vector3() },
        uG2: { value: new THREE.Vector3() },
        uG3: { value: new THREE.Vector3() },
      },
    });
    const lu: Record<string, { value: unknown }> = {};
    for (let i = 0; i < 8; i++) lu['uL' + i] = { value: null };
    this.compositeMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COMPOSITE_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: { ...lu, uLayers: { value: 0 }, uThresh: { value: new Float32Array(8) } },
    });
    this.displayMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: DISPLAY_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uCells: { value: null },
        uAtlas: { value: atlas.atlasTexture },
        uCellPx: { value: new THREE.Vector2(8, 14) },
        uGridSize: { value: new THREE.Vector2(1, 1) },
        uAtlasGrid: { value: new THREE.Vector2(atlas.atlasCols, atlas.atlasRows) },
        uBoost: { value: 1 },
        uOverlay: { value: 0 },
        uOrigin: { value: new THREE.Vector2(0, 0) },
      },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.cellMat);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  /** Resize character grid + layer scene targets. `sceneScale` scales the layer render resolution. */
  resize(width: number, height: number, sceneScale = 1) {
    this.width = width;
    this.height = height;
    const rows = Math.max(20, Math.round(this.params.rows));
    const cellH = height / rows;
    const cols = Math.max(20, Math.round(width / (cellH * this.params.aspect)));
    this.cols = cols;
    this.rows = rows;
    this.finalRT.setSize(cols, rows);
    for (const l of this.layers) {
      const s = sceneScale * l.scale;
      l.sceneRT.setSize(Math.max(2, Math.round(width * s)), Math.max(2, Math.round(height * s)));
      l.cellRT[0].setSize(cols, rows);
      l.cellRT[1].setSize(cols, rows);
      l.hasHistory = false;
    }
    this.cellMat.uniforms.uGrid.value.set(cols, rows);
    this.displayMat.uniforms.uGridSize.value.set(cols, rows);
    this.displayMat.uniforms.uCellPx.value.set(width / cols, height / rows);
  }

  /**
   * Overlay passes (the hero window) use an explicit character grid: `cols` x `rows` cells whose scene targets are
   * `sceneW` x `sceneH` texels. `cellW/cellH` are the cell size on screen in pixels.
   */
  resizeGrid(cols: number, rows: number, sceneW: number, sceneH: number, cellW: number, cellH: number) {
    this.cols = cols;
    this.rows = rows;
    this.finalRT.setSize(cols, rows);
    for (const l of this.layers) {
      l.sceneRT.setSize(Math.max(2, Math.round(sceneW * l.scale)), Math.max(2, Math.round(sceneH * l.scale)));
      l.cellRT[0].setSize(cols, rows);
      l.cellRT[1].setSize(cols, rows);
      l.hasHistory = false;
    }
    this.cellMat.uniforms.uGrid.value.set(cols, rows);
    this.displayMat.uniforms.uGridSize.value.set(cols, rows);
    this.displayMat.uniforms.uCellPx.value.set(cellW, cellH);
  }

  /** forget the glyph history (the grid moved) */
  resetHistory() {
    for (const l of this.layers) l.hasHistory = false;
  }

  /** Swaps the glyph atlas (charset change). The caller owns disposal of the previous atlas. */
  setAtlas(atlas: GlyphAtlas) {
    this.atlas = atlas;
    this.cellMat.uniforms.uVec.value = atlas.vectorTexture;
    this.cellMat.uniforms.uCount.value = atlas.count;
    this.cellMat.uniforms.uMaxMean.value = atlas.maxMean;
    this.cellMat.uniforms.uRamp.value = atlas.rampTexture;
    this.cellMat.uniforms.uRampCount.value = atlas.rampCount;
    this.cellMat.uniforms.uRampTop.value = atlas.rampTop;
    this.cellMat.uniforms.uRampStep.value = atlas.rampStep;
    this.displayMat.uniforms.uAtlas.value = atlas.atlasTexture;
    (this.displayMat.uniforms.uAtlasGrid.value as THREE.Vector2).set(atlas.atlasCols, atlas.atlasRows);
    for (const l of this.layers) l.hasHistory = false; // glyph indices are not comparable across atlases
  }

  reconfigure(sceneScale = 1) {
    this.resize(this.width, this.height, sceneScale);
  }

  /** Converts every enabled layer to glyph cells, composites by depth and draws to the screen. */
  render(target: THREE.WebGLRenderTarget | null = null, overlay?: { x: number; y: number; w: number; h: number; ox: number; oy: number }) {
    const p = this.params;
    const u = this.cellMat.uniforms;
    u.uBrightness.value = p.brightness;
    u.uContrast.value = p.contrast;
    u.uGamma.value = p.gamma;
    u.uStability.value = p.stability;
    u.uRedIntensity.value = p.redIntensity;
    u.uDither.value = p.dither ?? 0.0;
    u.uAniso.value = p.aniso ?? 3.0;
    (u.uRed0.value as THREE.Vector3).set(p.redShadow.r, p.redShadow.g, p.redShadow.b);
    (u.uRed1.value as THREE.Vector3).set(p.redMid.r, p.redMid.g, p.redMid.b);
    (u.uRed2.value as THREE.Vector3).set(p.redLight.r, p.redLight.g, p.redLight.b);
    (u.uRed3.value as THREE.Vector3).set(p.redHot.r, p.redHot.g, p.redHot.b);

    const nr = p.neutral ?? DEFAULT_NEUTRAL;
    for (let i = 0; i < 5; i++) (u['uN' + i].value as THREE.Vector3).set(nr[i].r, nr[i].g, nr[i].b);
    const gd = p.gold ?? DEFAULT_GOLD;
    for (let i = 0; i < 4; i++) (u['uG' + i].value as THREE.Vector3).set(gd[i].r, gd[i].g, gd[i].b);

    const cu = this.compositeMat.uniforms;
    const th = cu.uThresh.value as Float32Array;
    let n = 0;
    this.quad.material = this.cellMat;
    for (const l of this.layers) {
      if (!l.enabled) continue;
      if (l.needsUpdate || !l.hasHistory) {
        const next = l.cellRT[l.cur];
        const prev = l.cellRT[1 - l.cur];
        u.uScene.value = l.sceneRT.texture;
        u.uPrev.value = prev.texture;
        u.uHasPrev.value = l.hasHistory ? 1 : 0;
        u.uOcclude.value = l.occludes ? 1 : 0;
        u.uGain.value = l.gain;
        u.uBlack.value = l.black;
        u.uDim.value = l.dim;
        this.renderer.setRenderTarget(next);
        this.renderer.render(this.quadScene, this.quadCam);
        l.cur = 1 - l.cur;
        l.hasHistory = true;
        l.needsUpdate = false;
      }
      cu['uL' + n].value = l.cellRT[1 - l.cur].texture; // most recently converted cells
      th[n] = l.threshold;
      n++;
    }
    cu.uLayers.value = n;
    this.quad.material = this.compositeMat;
    this.renderer.setRenderTarget(this.finalRT);
    this.renderer.render(this.quadScene, this.quadCam);

    this.displayMat.uniforms.uCells.value = this.finalRT.texture;
    this.displayMat.uniforms.uBoost.value = p.boost;
    this.quad.material = this.displayMat;
    this.renderer.setRenderTarget(target);
    const du = this.displayMat.uniforms;
    if (overlay) {
      // draw only inside the overlay window; (ox, oy) is the grid origin in pixels (bottom-left based, fractional)
      du.uOverlay.value = 1;
      (du.uOrigin.value as THREE.Vector2).set(overlay.ox, overlay.oy);
      this.renderer.setViewport(overlay.x, overlay.y, overlay.w, overlay.h);
      this.renderer.render(this.quadScene, this.quadCam);
      const sz = this.renderer.getSize(new THREE.Vector2());
      this.renderer.setViewport(0, 0, sz.x, sz.y);
    } else {
      du.uOverlay.value = 0;
      (du.uOrigin.value as THREE.Vector2).set(0, 0);
      this.renderer.render(this.quadScene, this.quadCam);
    }
  }

  dispose() {
    this.layers.forEach((l) => l.dispose());
    this.finalRT.dispose();
    this.cellMat.dispose();
    this.compositeMat.dispose();
    this.displayMat.dispose();
    this.quad.geometry.dispose();
  }
}
