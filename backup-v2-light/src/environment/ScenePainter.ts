import * as THREE from 'three';

/**
 * ScenePainter: the whole painted backdrop of the wallpaper as ONE procedural shader (sky, sun/moon, god rays,
 * layered forest silhouettes, the red maple, rock formations, water with reflection, the red grass field and drifting
 * fog). It outputs a painting-like luminance/colour image that the ASCII pass then converts to glyphs.
 *
 * Coordinates: q.y in 0..1 from the top of the screen, q.x in 0..aspect (units of screen height), so a composition is
 * anchored to the screen rather than to the figure and survives 16:9, 21:9 and 32:9.
 *
 * Compositions (uVariant):
 *   0  "sunTree"   a huge pale sun behind a red maple, layered misty forest, red field, small figure on the right
 *   1  "moonCliff" a giant moon, a maple on a cliff, still water with a moon road, the figure on a rock
 *   2  "redField"  a low red-gold sun over an endless red field, no tree: silhouette, leaves, wind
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
uniform int uVariant;
uniform float uFog, uSun, uForest, uTree, uField, uBright;

float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash21(i), hash21(i+vec2(1,0)), f.x), mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i=0;i<5;i++){ s += a*vnoise(p); p = p*2.03 + 7.1; a *= .5; } return s; }
float fbm3(vec2 p){ float a = .5, s = 0.; for (int i=0;i<3;i++){ s += a*vnoise(p); p = p*2.03 + 7.1; a *= .5; } return s; }

// ------------------------------------------------------------------ per composition constants
struct Comp {
  vec2 sun; float sunR; float sunLift;
  float horizon;         // y of the ground / water line
  vec2 tree; vec2 treeR; // canopy centre and radii
  float field; float water; float rock;
};
Comp comp(){
  Comp c;
  c.field = 0.0; c.water = 0.0; c.rock = 0.0; c.tree = vec2(-9.0); c.treeR = vec2(0.1);
  if (uVariant == 0){
    c.sun = vec2(uAspect*0.50, 0.31); c.sunR = 0.18; c.sunLift = 1.0;
    c.horizon = 0.78; c.field = 1.0;
    c.tree = vec2(uAspect*0.19, 0.28); c.treeR = vec2(0.33, 0.19);
  } else if (uVariant == 1){
    c.sun = vec2(uAspect*0.60, 0.43); c.sunR = 0.285; c.sunLift = 0.8;
    c.horizon = 0.83; c.water = 1.0; c.rock = 1.0;
    c.tree = vec2(uAspect*0.30, 0.32); c.treeR = vec2(0.20, 0.145);
  } else {
    c.sun = vec2(uAspect*0.50, 0.66); c.sunR = 0.20; c.sunLift = 1.2;
    c.horizon = 0.72; c.field = 1.0;
  }
  return c;
}

// atmosphere: sky + sun glow, returns grey/gold light (the "haze" every silhouette is veiled with)
vec3 skyLight(vec2 q, Comp c){
  float t = uTime;
  float v = clamp(q.y, 0.0, 1.0);
  float base = mix(0.004, 0.13, pow(smoothstep(0.02, c.horizon, v), 1.5));
  float cloud = fbm(vec2(q.x*1.3 - t*0.008*(0.5+uWind), q.y*3.0 + 3.0));
  base *= 0.82 + 0.40 * cloud;
  vec2 d = q - c.sun;
  float dist = length(d);
  float glow = exp(-dist*dist/(2.0*c.sunR*c.sunR*4.0)) * 0.22 + exp(-dist/(c.sunR*2.6)) * 0.08;
  // very soft, wide god rays (not a sunburst): low-frequency angular noise
  float ang = atan(d.y, d.x);
  float rays = 0.88 + 0.12 * vnoise(vec2(ang*3.0 + t*0.012, 2.0)) * 2.0;
  float haze = base + glow * rays * c.sunLift * uSun;
  vec3 tint = mix(vec3(1.0), vec3(1.0, 0.90, 0.68), clamp(glow*1.5, 0.0, 0.85));
  return vec3(haze) * tint;
}

float sunDisk(vec2 q, Comp c){
  float dist = length(q - c.sun);
  float disk = smoothstep(c.sunR, c.sunR*0.975, dist);
  // surface mottling, as in the moon of the reference painting
  float m = 0.86 + 0.14 * fbm3((q - c.sun) * 7.0 + 3.0);
  return disk * m;
}

// ------------------------------------------------------------------ misty ridge layers (ink-wash style)
// returns x: coverage, y: 0 at the ridge .. 1 deep inside (used to melt the layer into mist toward its base)
vec2 ridgeLayer(vec2 q, float baseY, float amp, float seed, float freq, float horizon){
  float x = q.x;
  float r = 0.60*fbm(vec2(x*freq + seed, seed)) + 0.40*fbm3(vec2(x*freq*2.7 + seed*2.0, 4.0 + seed));
  float detail = (fbm3(vec2(x*70.0 + seed, 1.0)) - 0.5) * 0.012;
  float line = baseY - amp * (r - 0.35) * 2.2 + detail;
  float cov = smoothstep(0.0, -0.0035, line - q.y) * step(q.y, horizon + 0.03);
  return vec2(cov, clamp((q.y - line) / 0.16, 0.0, 1.0));
}

// ------------------------------------------------------------------ the red maple
float segDist(vec2 p, vec2 a, vec2 b){ vec2 pa = p-a, ba = b-a; float h = clamp(dot(pa,ba)/dot(ba,ba), 0.0, 1.0); return length(pa - ba*h); }

// returns x: coverage, y: leaf light (0..1), z: trunk coverage
vec3 maple(vec2 q, Comp c, vec2 sunDir){
  // canopy built from many overlapping leaf clumps with ragged, leaf-scale edges; each clump is lit like a small
  // dome (bright toward the sun, dark underneath) so the crown reads as layered foliage with shadowed gaps
  vec2 rel = (q - c.tree) / c.treeR;
  float cov = 0.0, light = 0.0;
  // the clump loop is the most expensive part of the shader: only run it near the crown
  if (dot(rel, rel) < 2.2)
  for (int i = 0; i < 30; i++){
    float fi = float(i);
    float a1 = fi*2.399 + 0.5;                                   // golden-angle spread
    float rr = sqrt((fi + 0.5) / 30.0);
    vec2 ctr = vec2(cos(a1) * rr * 1.0, sin(a1) * rr * 0.62 - 0.04);
    float r = 0.21 + 0.07 * sin(fi*4.7);
    vec2 d = rel - ctr;
    float leaf = (fbm3(q*vec2(58.0, 64.0) + fi*3.7 + vec2(0.0, uTime*0.02)) - 0.5) * 0.55;
    float dd = length(d) / r + leaf;
    float m = smoothstep(1.0, 0.78, dd);
    vec2 nrm = d / r;
    float lum = 0.14 + 0.86 * clamp(0.45 + 0.75*dot(nrm, sunDir) - 0.30*dd, 0.0, 1.0);
    light = mix(light, lum, m);
    cov = max(cov, m);
  }

  // trunk: leaning, tapered, with a slight S curve and three limbs reaching into the canopy
  float baseX = c.tree.x - c.treeR.x*0.10;
  float y0 = c.tree.y + c.treeR.y*0.45, y1 = c.horizon + 0.005;
  float u = clamp((q.y - y0) / (y1 - y0), 0.0, 1.0);
  float tx = baseX + 0.03*sin(u*3.2) - 0.045*(1.0-u);
  float tw = mix(0.010, 0.034, pow(u, 0.7)) + 0.004*vnoise(vec2(q.y*55.0, 2.0));
  float trunk = smoothstep(tw, tw*0.55, abs(q.x - tx)) * step(y0, q.y) * step(q.y, y1);
  vec2 top = vec2(baseX - 0.045, y0);
  float limbs = min(segDist(q, top, c.tree + c.treeR*vec2(-0.45, 0.05)),
                min(segDist(q, top + vec2(0.0, 0.01), c.tree + c.treeR*vec2( 0.40, -0.02)),
                    segDist(q, top + vec2(0.0, 0.02), c.tree + c.treeR*vec2( 0.05, -0.50))));
  float limb = smoothstep(0.011, 0.005, limbs);
  return vec3(cov, light, clamp(max(trunk, limb), 0.0, 1.0));
}

void main(){
  vec2 frag = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 q = vec2(frag.x / uRes.y, frag.y / uRes.y);
  float t = uTime;
  Comp c = comp();
  vec2 sunDir = normalize(c.sun - c.tree + vec2(0.0001));

  vec3 col = skyLight(q, c);
  float disk = sunDisk(q, c);
  vec3 diskCol = (uVariant == 2 ? vec3(1.0, 0.45, 0.30) : vec3(1.0, 0.93, 0.70));
  col = mix(col, diskCol * 1.6 * mix(0.88, 1.0, disk), disk * uSun);

  // ---- distant ridges / forest: three misty layers, each melting into mist toward its base
  if (uForest > 0.0){
    float sideMask = uVariant == 0 ? 1.0 : (uVariant == 1 ? 0.8 : 0.55);
    vec2 far  = ridgeLayer(q, c.horizon - 0.15,  0.16, 3.0, 1.5, c.horizon);
    vec2 mid  = ridgeLayer(q, c.horizon - 0.085, 0.11, 11.0, 2.1, c.horizon);
    vec2 near = ridgeLayer(q, c.horizon - 0.035, 0.07, 23.0, 2.9, c.horizon);
    vec3 haze = skyLight(vec2(q.x, c.horizon - 0.12), c);
    vec3 farC  = mix(haze*0.40, haze*0.95, far.y);
    vec3 midC  = mix(haze*0.20, haze*0.70, mid.y);
    vec3 nearC = mix(vec3(0.008), haze*0.32, near.y);
    col = mix(col, farC,  far.x  * uForest * sideMask);
    col = mix(col, midC,  mid.x  * uForest * sideMask);
    col = mix(col, nearC, near.x * uForest * sideMask);
  }

  // ---- rock formations + cliff (composition 1)
  if (c.rock > 0.0){
    float jag = (fbm(vec2(q.x*9.0, 2.0)) - 0.5) * 0.06 + (fbm3(vec2(q.x*40.0, 4.0)) - 0.5) * 0.02;
    float slabTop = 0.46 + 0.5*smoothstep(uAspect*0.12, uAspect*0.46, q.x) - 0.38*smoothstep(0.0, uAspect*0.14, q.x);
    float slab = step(slabTop + jag, q.y) * step(q.x, uAspect*0.56) * step(q.y, c.horizon + 0.06);
    float ped = step(0.68 + jag*0.6, q.y) * smoothstep(uAspect*0.70, uAspect*0.715, q.x) * step(q.x, uAspect*0.89) * step(q.y, c.horizon + 0.06);
    float rockAll = clamp(max(slab, ped), 0.0, 1.0);
    float grain = 0.6 + 0.8 * fbm(q * vec2(24.0, 14.0));
    vec3 haze = skyLight(q, c);
    col = mix(col, vec3(0.006) + haze * 0.10 * grain, rockAll * 0.97);
  }

  // ---- red maple
  if (uTree > 0.0 && c.tree.x > -5.0){
    vec3 m = maple(q, c, sunDir);
    vec3 red = vec3(1.0, 0.10, 0.12);
    float lum = mix(0.05, 0.70, m.y) * uBright;
    vec3 leafCol = red * lum + vec3(0.30, 0.14, 0.03) * pow(m.y, 4.0) * 0.45;
    col = mix(col, vec3(0.010, 0.005, 0.005), m.z * uTree);
    col = mix(col, leafCol, m.x * uTree * (1.0 - 0.55 * m.z));
  }

  // ---- ground: water or red field
  if (c.water > 0.0 && q.y > c.horizon){
    float dy = q.y - c.horizon;
    vec3 haze = skyLight(vec2(q.x, c.horizon - dy*1.1), c);
    float rip = vnoise(vec2(q.x*26.0 + t*0.15, dy*180.0 - t*0.35));
    float rip2 = vnoise(vec2(q.x*70.0 - t*0.2, dy*420.0));
    float road = exp(-pow((q.x - c.sun.x) / (0.03 + dy*0.55), 2.0));
    vec3 w = haze * (0.25 + 0.5*rip);
    w += vec3(1.0, 0.9, 0.65) * road * (0.12 + 0.7*smoothstep(0.35, 0.8, rip*0.6 + rip2*0.5)) * 0.8 * uSun;
    col = mix(col, w * (1.0 - 0.8*smoothstep(0.0, 0.25, dy)), 0.96);
  }
  if (c.field > 0.0 && q.y > c.horizon - 0.004 && uField > 0.0){
    float dy = q.y - c.horizon;
    float depth = smoothstep(0.0, 0.22, dy);                          // 0 far .. 1 near
    // wind-combed grass: long streaks (stretched along x, more so far away) that a gust wave travels through
    float sx = mix(14.0, 5.0, depth);
    float wave = fbm3(vec2(q.x*1.6 - t*(0.18 + 0.4*uWind), dy*6.0));
    float streak = fbm3(vec2(q.x*sx - t*0.05*(0.4+uWind) + wave*1.5, dy*mix(90.0, 26.0, depth)));
    float blades = vnoise(vec2(q.x*mix(120.0, 300.0, depth), dy*mix(60.0, 14.0, depth) + wave*2.5));
    float shade = 0.10 + 0.60*pow(streak, 1.3) + 0.30*blades*depth + 0.30*wave*wave;
    float glowSun = exp(-pow((q.x - c.sun.x)/0.55, 2.0));
    float light = mix(0.65, 0.20, depth) * (0.65 + 0.9*glowSun);
    vec3 field = vec3(1.0, 0.07, 0.09) * shade * (0.30 + light*1.4) * uField * uBright;
    field += vec3(0.50, 0.20, 0.08) * pow(streak, 3.0) * glowSun * (1.0 - depth) * 0.35 * uField;   // sunlit gold tips far away
    float edge = smoothstep(0.0, 0.010, dy + (fbm3(vec2(q.x*60.0, 3.0)) - 0.5) * 0.02);
    col = mix(col, field, edge);
  }

  // ---- drifting fog: broad layers moving at different speeds (they veil the lower scene)
  if (uFog > 0.0){
    float drift = t * (0.006 + 0.016*uWind);
    float band = smoothstep(c.horizon - 0.22, c.horizon + 0.01, q.y) * (1.0 - smoothstep(c.horizon + 0.03, 1.0, q.y)*0.75);
    float f1 = fbm(vec2(q.x*1.2 - drift*2.0, q.y*4.0 + 1.0));
    float f2 = fbm(vec2(q.x*2.8 - drift*3.4, q.y*7.5 + 9.0));
    float fog = smoothstep(0.38, 0.85, f1*0.62 + f2*0.5) * band;
    vec3 fogLight = skyLight(vec2(q.x, c.horizon - 0.2), c) * 0.55 + 0.02;
    col = mix(col, fogLight, clamp(fog * 0.50 * uFog, 0.0, 0.7));
  }

  col = pow(max(col, vec3(0.0)), vec3(0.66));   // pre-compensates the glyph pass gamma (1.8) so mid-greys keep their tonal separation
  // cinematic edge falloff
  float vig = smoothstep(1.25, 0.35, length((vec2(q.x/uAspect, q.y) - vec2(0.5, 0.48)) * vec2(1.15, 1.25)));
  col *= mix(0.45, 1.0, vig);

  outColor = vec4(col, 1.0);
}
`;

export type SceneId = 'sunTree' | 'moonCliff' | 'redField';
export const SCENE_INDEX: Record<SceneId, number> = { sunTree: 0, moonCliff: 1, redField: 2 };

export interface PaintSettings {
  scene: SceneId;
  fog: number;
  sun: number;
  forest: number;
  tree: number;
  field: number;
  bright: number;
}

export class ScenePainter {
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly mat: THREE.ShaderMaterial;
  private mesh: THREE.Mesh;

  constructor() {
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
        uVariant: { value: 0 },
        uFog: { value: 1 },
        uSun: { value: 1 },
        uForest: { value: 1 },
        uTree: { value: 1 },
        uField: { value: 1 },
        uBright: { value: 1 },
      },
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  apply(s: PaintSettings) {
    const u = this.mat.uniforms;
    u.uVariant.value = SCENE_INDEX[s.scene];
    u.uFog.value = s.fog;
    u.uSun.value = s.sun;
    u.uForest.value = s.forest;
    u.uTree.value = s.tree;
    u.uField.value = s.field;
    u.uBright.value = s.bright;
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
