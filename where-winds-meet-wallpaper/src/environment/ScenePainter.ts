import * as THREE from 'three';
import { Palette, SceneId, SCENE_IDS, paletteColors } from '../config/Palettes';

export type { SceneId };

/**
 * ScenePainter v3 "Crimson Night": the night backdrop as ONE procedural shader: blue-black sky with dark cloud bands,
 * a monumental textured moon (irregular limb, maria, cloud strips across it), jagged ridged mountain ranges, the rock
 * the swordsman stands on, a left hillock for the tree, a near-black pond with the moon's fragmented reflection, the dark
 * wine ground under the vegetation, and three cold fog bands drifting at different speeds.
 *
 * The tree, the grass, the figure and the leaves are separate layers drawn in front of this image.
 *
 * Coordinates: q.y in 0..1 from the top, q.x in 0..aspect (units of screen height).
 */
const VERT = /* glsl */ `
out vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform vec2 uRes;
uniform float uTime, uWind, uAspect;
uniform float uFog, uMoonOn, uMount, uField, uBright;
uniform vec3 uSkyTop, uSkyLow, uMountain, uRock, uFogCol, uSilver, uHalo, uMoonDeep, uMoonMid, uMoonHi, uWater, uFieldBase, uFieldHi;
uniform vec3 uMoon;      // x (fraction of aspect), y, radius
uniform float uHaloGain;
uniform vec4 uFig;       // protagonist ellipse in q units: centre.xy, radius.xy
uniform float uClear;    // 0..1 negative space: fewer glyphs in the haze right around the silhouette

float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash21(i), hash21(i+vec2(1,0)), f.x), mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i=0;i<5;i++){ s += a*vnoise(p); p = p*2.03 + 7.1; a *= .5; } return s; }
float fbm3(vec2 p){ float a = .5, s = 0.; for (int i=0;i<3;i++){ s += a*vnoise(p); p = p*2.03 + 7.1; a *= .5; } return s; }
float ridged(vec2 p){ float a = .5, s = 0.; for (int i=0;i<4;i++){ float n = 1.0 - abs(2.0*vnoise(p) - 1.0); s += a*n*n; p = p*2.1 + 3.7; a *= .5; } return s; }

float lumaOf(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

// ------------------------------------------------------------------ sky
vec3 sky(vec2 q){
  vec3 c = mix(uSkyTop, uSkyLow, smoothstep(0.0, 0.9, q.y));
  float cl = fbm(vec2(q.x*0.8 - uTime*0.004*(0.5+uWind), q.y*5.0 + 2.0));
  return c * (0.55 + 0.9*cl);
}

// ------------------------------------------------------------------ mountains: jagged ridged ranges
// returns x: coverage, y: 0 at the crest .. 1 deep inside
vec2 range(vec2 q, float base, float amp, float seed, float freq, float spires){
  float x = q.x;
  float r = 0.60*ridged(vec2(x*freq + seed, seed*0.7)) + 0.40*fbm3(vec2(x*freq*1.9 + seed*2.0, 4.0 + seed));
  float line = base - amp * (r - 0.22) * 2.6;
  // karst spires: tall, narrow, ragged
  if (spires > 0.0){
    for (int i = 0; i < 3; i++){
      float fi = float(i);
      float sx = uAspect * (0.70 + 0.15*fi + 0.03*sin(fi*5.0));
      float sh = 0.10 + 0.05*hash21(vec2(fi, 3.0));
      float sw = 0.040 + 0.025*hash21(vec2(fi, 9.0));
      float dx = abs(x - sx) + (vnoise(vec2(q.y*45.0, fi*7.0)) - 0.5) * 0.007;
      float prof = pow(max(0.0, 1.0 - dx/sw), 0.8);
      line = min(line, base - 0.02 - sh*prof*spires);
    }
  }
  line += (fbm3(vec2(x*70.0 + seed, 1.0)) - 0.5) * 0.007;
  float cov = smoothstep(0.0, -0.0025, line - q.y);
  return vec2(cov, clamp((q.y - line) / 0.20, 0.0, 1.0));
}

// ------------------------------------------------------------------ terrain profile (y of the ground surface)
float ground(float x){
  float u = x / uAspect;
  float hill = 0.848 + 0.09*smoothstep(0.20, 0.47, u);           // the tree's hillock, falling toward the pond
  float rockStep = 0.935 - 0.15*smoothstep(0.62, 0.745, u);        // the cliff the swordsman stands on
  float g = min(0.93, min(hill, rockStep));
  float xr = x * 1.78 / uAspect;                                   // same profile as the blade placement (Blades.ts)
  float rough = 0.006*sin(xr*23.0) + 0.004*sin(xr*57.0 + 1.0) + 0.003*sin(xr*131.0);
  g += rough * (0.35 + 0.65*smoothstep(0.55, 0.78, u));
  return g;
}

void main(){
  vec2 frag = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 q = vec2(frag.x / uRes.y, frag.y / uRes.y);
  float t = uTime;
  vec3 col = sky(q);

  // ---- moon
  vec2 mc = vec2(uAspect * uMoon.x, uMoon.y);
  float R = uMoon.z;
  vec2 d = q - mc;
  float ang = atan(d.y, d.x);
  float dist = length(d);
  // irregular limb: low-frequency wobble + fine breakup
  float limb = (fbm3(vec2(ang*2.2, 1.7)) - 0.5) * 0.028 + (vnoise(vec2(ang*14.0, 3.0)) - 0.5) * 0.006;
  float rr = dist / (R * (1.0 + limb));
  float disk = smoothstep(1.0, 0.985, rr) * uMoonOn;
  // halo (sky only)
  float halo = (exp(-max(dist - R*0.9, 0.0) / (R*0.55)) * 0.045 + exp(-dist / (R*3.2)) * 0.016) * uHaloGain * uMoonOn;
  col += uHalo * halo * (1.0 - disk);
  if (disk > 0.0){
    vec2 m = d / R;
    float maria = fbm(m*2.1 + vec2(3.0, 1.0));
    float crat  = ridged(m*5.5 + 1.7);
    float fine  = fbm(m*17.0 + 9.0);
    float L = 0.30 + 0.62*maria + 0.30*(crat - 0.35) + 0.16*(fine - 0.5);
    L *= 1.0 - 0.38*rr*rr;                                // limb darkening
    L += 0.16 * clamp(-m.x*0.5 + m.y*0.45, -0.4, 0.5);      // the lit lower-left quarter
    L = clamp(L, 0.0, 1.0);
    vec3 mcol = L < 0.45 ? mix(uMoonDeep*0.55, uMoonMid, L/0.45) : mix(uMoonMid, uMoonHi, smoothstep(0.45, 0.95, L));
    col = mix(col, mcol * 1.15, disk);
  }
  // cloud strips crossing the moon and the sky near it
  {
    float band1 = exp(-pow((q.y - (mc.y - R*0.30 + 0.022*sin(q.x*2.3 + t*0.03) + 0.05*(q.x - mc.x)))/0.034, 2.0));
    float band2 = exp(-pow((q.y - (mc.y + R*0.46 - 0.04*(q.x - mc.x)))/0.052, 2.0));
    float cn = fbm(vec2(q.x*3.6 - t*0.012*(0.6+uWind) + q.y*2.2, q.y*5.2 + q.x*0.9 + 4.0));
    float cl = smoothstep(0.40, 0.72, cn) * clamp(band1*1.1 + band2*0.95, 0.0, 1.0);
    vec3 cloudCol = uSkyLow * 0.9 + uHalo * 0.025;
    col = mix(col, cloudCol, cl * 0.82);
  }

  // ---- back-light haze behind the swordsman: the cold mist that makes the dark silhouette readable
  {
    vec2 hq = (q - vec2(uAspect*0.80, 0.56)) / vec2(0.20, 0.30);
    float hz = exp(-dot(hq, hq)) * (0.7 + 0.6*fbm3(vec2(q.x*3.0 - t*0.01, q.y*5.0)));
    col += (uFogCol * 0.20 + uHalo * 0.05) * hz * uFog * (1.0 - disk);
  }

  // ---- mountains (far -> near): black crests that melt into lit mist toward their bases (ink-wash layering)
  {
    // a band of cold light low in the sky: the backdrop that makes the black crests readable
    float gx = fbm(vec2(q.x*1.4 - t*0.003, 3.0));
    float glowBand = exp(-pow((q.y - 0.585)/0.105, 2.0)) * (0.55 + 0.8*gx);
    float nm = exp(-pow((q.x - mc.x)/(R*2.6), 2.0));
    col += (uFogCol * 0.26 + uHalo * 0.02 * nm) * glowBand * uMount * (1.0 - disk);
  }
  if (uMount > 0.0){
    vec2 m1 = range(q, 0.63, 0.20, 3.0, 1.35, 1.0);
    vec2 m2 = range(q, 0.72, 0.15, 11.0, 2.0, 0.0);
    vec2 m3 = range(q, 0.80, 0.11, 23.0, 2.7, 0.0);
    float nearMoon = exp(-pow((q.x - mc.x)/(R*2.2), 2.0));
    float w1 = smoothstep(0.05, 0.85, m1.y), w2 = smoothstep(0.05, 0.85, m2.y), w3 = smoothstep(0.05, 0.9, m3.y);
    float mw = 0.7 + 0.6*fbm3(vec2(q.x*2.0 - t*0.006, q.y*8.0));
    col = mix(col, mix(uMountain*0.55, uFogCol*0.24*mw, w1), m1.x * uMount);
    col += uHalo * 0.10 * nearMoon * m1.x * (1.0 - smoothstep(0.0, 0.06, m1.y)) * uMount;   // backlit crest
    col += (uSilver*0.20 + uHalo*0.05*nearMoon) * m1.x * (1.0 - smoothstep(0.0, 0.05, m1.y)) * uMount;   // lit crest line
    col = mix(col, mix(uMountain*0.35, uFogCol*0.15*mw, w2), m2.x * uMount);
    col += (uSilver*0.13 + uHalo*0.04*nearMoon) * m2.x * (1.0 - smoothstep(0.0, 0.05, m2.y)) * uMount;
    col = mix(col, mix(uRock, uFogCol*0.09*mw, w3), m3.x * uMount);
    col += (uSilver*0.09) * m3.x * (1.0 - smoothstep(0.0, 0.045, m3.y)) * uMount;
  }

  // ---- terrain: left hillock, the cliff on the right, the land under the vegetation, the pond
  {
    float g = ground(q.x);
    float u = q.x / uAspect;
    float below = step(g, q.y);
    // pond: an ellipse under the moon with a ragged shore
    vec2 pc = vec2(uAspect*0.56, 0.945);
    vec2 pe = (q - pc) / vec2(uAspect*0.265, 0.062);
    float shore = (fbm3(vec2(q.x*11.0, q.y*28.0)) - 0.5) * 0.30;
    float pond = smoothstep(1.0, 0.88, length(pe) + shore) * step(0.86, q.y);

    // land / rock: near-black with moon-facing rim light on the crest
    float depth = clamp((q.y - g) / 0.10, 0.0, 1.0);
    float grain = 0.6 + 0.8 * fbm(q * vec2(26.0, 16.0));
    float toMoon = exp(-pow((q.x - mc.x) / (uAspect*0.45), 2.0));
    vec3 land = uRock * (0.55 + 0.9*grain);
    // wine-dark field floor, lit faintly by the moon
    float sheen = fbm3(vec2(q.x*5.0 - t*0.02*(0.5+uWind), q.y*60.0)) * (0.35 + 0.65*toMoon);
    vec3 floorC = uFieldBase * (0.6 + 1.2*sheen) + uFieldHi * 0.55 * sheen * smoothstep(0.88, 1.0, q.y) * uField;
    float cliff = smoothstep(0.60, 0.72, u) * (1.0 - smoothstep(0.93, 1.0, q.y));
    land = mix(floorC, land, clamp(cliff + (1.0 - smoothstep(0.0, 0.05, q.y - g))*0.7, 0.0, 1.0) * (1.0 - 0.6*smoothstep(0.95, 1.0, q.y)));
    // crest rim light (cold silver where the surface faces the moon, faint crimson elsewhere)
    float crest = exp(-pow((q.y - g) / 0.0075, 2.0));
    float facing = smoothstep(0.0, 0.5, mc.x - q.x) * 0.9 + 0.1;
    land += (uSilver * 0.34 * facing + uHalo * 0.08) * crest * (0.5 + 0.7*toMoon);
    land = mix(land, land * 0.7, depth * 0.4);
    col = mix(col, land, below * (1.0 - pond));

    // water: almost black, the moon broken into horizontal slivers, a faint sheen of the ground vegetation
    float dy = max(q.y - 0.86, 0.0);
    float rip  = vnoise(vec2(q.x*30.0 + t*0.10, dy*240.0 - t*0.30));
    float rip2 = vnoise(vec2(q.x*85.0 - t*0.15, dy*600.0));
    float road = exp(-pow((q.x - mc.x) / (0.045 + dy*0.9), 2.0));
    float frag2 = smoothstep(0.50, 0.80, rip*0.6 + rip2*0.55);
    vec3 refl = mix(uMoonMid, uMoonHi, 0.4) * 1.0;
    vec3 w = uWater * (0.7 + 0.6*rip) + refl * road * (0.08 + 0.9*frag2) * 1.5 * uMoonOn;
    w += uHalo * 0.02 * rip2;
    w *= 1.0 - 0.8 * smoothstep(0.0, 0.5, abs(pe.x) - 0.5) ;
    col = mix(col, w, pond);
  }

  // ---- fog: three cold bands, each at its own height and speed; they separate the planes
  if (uFog > 0.0){
    vec3 fcol = uFogCol * 0.17;
    float acc = 0.0;
    for (int i = 0; i < 3; i++){
      float fi = float(i);
      float yc = 0.58 + fi*0.17;
      float hh = 0.060 + fi*0.020;
      float band = exp(-pow((q.y - yc - 0.012*sin(q.x*2.0 + fi*2.0 + t*0.02))/hh, 2.0));
      float drift = t * (0.004 + 0.003*fi + 0.014*uWind*(0.5+fi*0.5));
      float f = fbm(vec2(q.x*(1.1 + fi*0.7) - drift*(1.0 + fi*1.6), q.y*(5.0 + fi*3.0) + 1.0 + fi*7.0));
      float f2 = fbm3(vec2(q.x*(3.0 + fi) - drift*2.0, q.y*14.0 + 9.0));
      float dens = smoothstep(0.34, 0.80, f*0.75 + f2*0.35) * band;
      acc = 1.0 - (1.0 - acc) * (1.0 - dens * (0.55 - 0.08*fi));
    }
    float glowNear = exp(-pow((q.x - mc.x)/(uAspect*0.35), 2.0));
    vec3 fc = fcol + uHalo * 0.04 * glowNear;
    col = mix(col, fc, clamp(acc * uFog, 0.0, 0.55));
  }

  // negative space around the protagonist: the mist thins out so the silhouette breathes (the moon disk is left alone)
  {
    vec2 fq = (q - uFig.xy) / uFig.zw;
    col *= 1.0 - uClear * exp(-dot(fq, fq) * 1.5) * (1.0 - disk);
  }

  col *= uBright;
  col = pow(max(col, vec3(0.0)), vec3(0.72));   // pre-compensates the glyph pass gamma so the darks keep their separation
  float vig = smoothstep(1.30, 0.30, length((vec2(q.x/uAspect, q.y) - vec2(0.5, 0.48)) * vec2(1.20, 1.30)));
  col *= mix(0.35, 1.0, vig);
  outColor = vec4(col, 1.0);
}
`;

export interface PaintSettings {
  palette: Palette;
  fog: number;
  moon: number;
  mountains: number;
  field: number;
  bright: number;
}

export const SCENE_INDEX: Record<SceneId, number> = Object.fromEntries(SCENE_IDS.map((s, i) => [s, i])) as Record<SceneId, number>;

export class ScenePainter {
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly mat: THREE.ShaderMaterial;
  private mesh: THREE.Mesh;

  constructor() {
    const v3 = () => ({ value: new THREE.Color() });
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uRes: { value: new THREE.Vector2(1, 1) },
        uTime: { value: 0 },
        uWind: { value: 0 },
        uAspect: { value: 1.78 },
        uFog: { value: 1 },
        uMoonOn: { value: 1 },
        uMount: { value: 1 },
        uField: { value: 1 },
        uBright: { value: 1 },
        uMoon: { value: new THREE.Vector3(0.55, 0.385, 0.3) },
        uHaloGain: { value: 1 },
        uFig: { value: new THREE.Vector4(10, 10, 1, 1) },
        uClear: { value: 0.35 },
        uSkyTop: v3(), uSkyLow: v3(), uMountain: v3(), uRock: v3(), uFogCol: v3(), uSilver: v3(), uHalo: v3(),
        uMoonDeep: v3(), uMoonMid: v3(), uMoonHi: v3(), uWater: v3(), uFieldBase: v3(), uFieldHi: v3(),
      },
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  apply(s: PaintSettings) {
    const u = this.mat.uniforms;
    const c = paletteColors(s.palette);
    u.uSkyTop.value.copy(c.skyTop); u.uSkyLow.value.copy(c.skyLow); u.uMountain.value.copy(c.mountain); u.uRock.value.copy(c.rock);
    u.uFogCol.value.copy(c.fog); u.uSilver.value.copy(c.silver); u.uHalo.value.copy(c.halo);
    u.uMoonDeep.value.copy(c.moonDeep); u.uMoonMid.value.copy(c.moonMid); u.uMoonHi.value.copy(c.moonHi);
    u.uWater.value.copy(c.water); u.uFieldBase.value.copy(c.fieldBase); u.uFieldHi.value.copy(c.fieldHi);
    u.uMoon.value.set(s.palette.moon.x, s.palette.moon.y, s.palette.moon.r);
    u.uHaloGain.value = s.palette.haloGain;
    u.uFog.value = s.fog;
    u.uMoonOn.value = s.moon;
    u.uMount.value = s.mountains;
    u.uField.value = s.field;
    u.uBright.value = s.bright;
  }

  /** protagonist ellipse (q units = px / height) for the negative-space falloff; `strength` 0 disables it */
  setFigure(cx: number, cy: number, rx: number, ry: number, strength: number) {
    this.mat.uniforms.uFig.value.set(cx, cy, rx, ry);
    this.mat.uniforms.uClear.value = strength;
  }

  render(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, time: number, wind: number) {
    const u = this.mat.uniforms;
    u.uRes.value.set(target.width, target.height);
    u.uAspect.value = target.width / target.height;
    u.uTime.value = time;
    u.uWind.value = wind;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(this.scene, this.cam);
  }

  dispose() {
    this.mat.dispose();
    this.mesh.geometry.dispose();
  }
}
