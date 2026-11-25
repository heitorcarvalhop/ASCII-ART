import * as THREE from 'three';

/**
 * Procedural environment layers (all code, all rendered through the ASCII pipeline):
 *   - BackdropLayer : karst mountains, temple silhouette, bamboo, moon, ground haze, drifting ground fog
 *   - GrassLayer    : wind-bent grass blades (used twice: behind and in front of the figure)
 *   - Particles     : leaves, dust and rare red petals advected by the shared WindField
 *
 * World space is the figure space (1000 units == screen height, figure box starts at xf origin),
 * so everything stays registered with the protagonist at any resolution.
 *
 * The grass technique (a travelling gust field that bends each blade, drawn with the blade's local slope)
 * and the falling-leaf idea (analytic sway + wrap-around) are inspired by the MIT-licensed ASCII Magic pieces
 * "Wind Through Grass" and "Falling Leaves"; the code here is an original GPU implementation.
 */

const VERT = /* glsl */ `
out vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const COMMON = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform vec2 uRes;
uniform vec4 uXf;       // origin.xy (px), scale (px / unit)
uniform float uTime;
uniform float uWind;
vec2 worldPos(){ vec2 f = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y); return (f - uXf.xy) / uXf.z; }
float hash11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash21(i), hash21(i+vec2(1,0)), f.x), mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i=0;i<4;i++){ s += a*vnoise(p); p = p*2.03 + 7.1; a *= .5; } return s; }
`;

/* -------------------------------------------------------------------------------- backdrop */
const BACKDROP_FRAG = /* glsl */ `
${COMMON}
uniform float uMount, uArch, uMoon, uBamboo, uFog, uGround;

float ridge(float x, float seed, float freq, float amp, float sharp){
  // karst: steep-sided rounded towers placed on a jittered grid (Guilin / Zhangjiajie look), low saddles between them
  float cell = 1.0 / freq * 0.5;
  float c0 = floor(x / cell);
  float h = 0.0;
  for (int i = -2; i <= 2; i++){
    float ci = c0 + float(i);
    float r1 = hash21(vec2(ci, seed)), r2 = hash21(vec2(ci, seed + 5.3)), r3 = hash21(vec2(ci, seed + 9.1));
    float cx = (ci + 0.2 + 0.6 * r1) * cell;
    float w = cell * (0.28 + 0.42 * r2);
    float tall = (0.28 + 0.72 * r3 * r3) * step(0.3, r1 * 0.5 + r2 * 0.5 + 0.25 * r3);
    float d = abs(x - cx) / w;
    if (d < 1.0) h = max(h, tall * pow(1.0 - d * d, 0.42 + 0.1 * sharp));
  }
  return h * amp;
}

// pagoda: stacked tapering roofs with upturned eaves (distant silhouette)
float pagoda(vec2 p, vec2 base, float s){
  vec2 q = (p - base) / s;           // q.y negative = up
  float inside = 0.0;
  for (int i = 0; i < 4; i++){
    float fi = float(i);
    float y0 = -fi * 46.0;
    float w = 78.0 - fi * 14.0;
    // roof: trapezoid with curved eaves
    float ry = q.y - y0;
    if (ry < 0.0 && ry > -30.0){
      float t = -ry / 30.0;
      float hw = mix(w, w * 0.55, t) + 14.0 * (1.0 - t) * (1.0 - t);
      inside = max(inside, step(abs(q.x), hw));
    }
    // body under the roof
    if (ry < -30.0 && ry > -46.0) inside = max(inside, step(abs(q.x), w * 0.5));
  }
  // finial
  float fy = q.y + 4.0*46.0 + 24.0;
  inside = max(inside, step(abs(q.x), 3.0) * step(0.0, fy + 60.0) * step(fy, 0.0));
  return inside;
}

void main(){
  vec2 p = worldPos();
  float t = uTime;
  float lum = 0.0;

  // ---------- karst mountains: three atmospheric layers, strongest on the right, quiet behind the figure
  if (uMount > 0.0){
    // strongest at the far left and right of the frame, quiet behind the figure so the silhouette stays clean
    float side = max(smoothstep(760.0, 1050.0, p.x), smoothstep(250.0, -150.0, p.x));
    for (int k = 0; k < 3; k++){
      float fk = float(k);
      float base = 760.0 - fk * 40.0 + 40.0;               // ground-side baseline of this layer
      float amp = 520.0 - fk * 90.0;
      float top = base - ridge(p.x + fk * 130.0, 3.0 + fk * 5.0, 0.0034 + fk*0.0006, amp, 2.6 - fk*0.2);
      if (p.y > top && p.y < 940.0){
        float depthK = 1.0 - fk * 0.30;                    // farther = fainter
        float strata = 0.82 + 0.18 * vnoise(vec2(p.x * 0.35 + fk*9.0, p.y * 0.018));
        float edge = smoothstep(0.0, 26.0, p.y - top);      // lit crest fades into mist
        float v = (0.075 + 0.10 * (1.0 - edge) * 0.8) * depthK * strata * uMount * (0.3 + 0.7 * side);
        // mist between layers
        v *= 1.0 - 0.7 * smoothstep(620.0, 900.0, p.y);
        lum = max(lum, v);
      }
    }
  }

  // ---------- temple silhouette
  if (uArch > 0.0){
    float a = pagoda(p, vec2(-120.0, 800.0), 1.25);
    lum = max(lum, a * 0.085 * uArch * (1.0 - 0.6 * smoothstep(620.0, 800.0, p.y)));
  }

  // ---------- bamboo stalks (very dim, swaying a few units)
  if (uBamboo > 0.0){
    for (int i = 0; i < 5; i++){
      float fi = float(i);
      float x0 = 1210.0 + fi * 62.0 + hash11(fi * 7.3) * 30.0;
      float sway = sin(t * (0.7 + 0.3 * uWind) + fi * 1.7) * 3.0 * uWind * (940.0 - p.y) / 700.0;
      float w = 8.0 + hash11(fi * 3.1) * 5.0;
      float d = abs(p.x - (x0 + sway));
      if (p.y < 960.0 && p.y > -40.0 + hash11(fi) * 120.0){
        float node = smoothstep(2.0, 0.0, abs(mod(p.y + fi * 61.0, 118.0) - 59.0)) ;
        float stalk = smoothstep(w, w - 1.5, d);
        float shade = 0.5 + 0.5 * smoothstep(-w, w, (p.x - (x0 + sway)) * -1.0);   // lit from the left
        lum = max(lum, stalk * (0.07 + 0.04 * node) * shade * uBamboo);
        // leaves: a few diagonal blades near the top of the visible stalk
        float ly = mod(p.y + fi * 83.0, 190.0);
        float lx = (p.x - (x0 + sway)) * (mod(fi, 2.0) < 1.0 ? 1.0 : -1.0);
        float blade = smoothstep(2.4, 0.0, abs(ly - 40.0 - lx * 0.35)) * step(10.0, lx) * step(lx, 70.0) * step(p.y, 500.0);
        lum = max(lum, blade * 0.06 * uBamboo);
      }
    }
  }

  // ---------- moon, half hidden by haze
  if (uMoon > 0.0){
    vec2 mc = vec2(1090.0, 250.0);
    float d = length(p - mc);
    float disc = smoothstep(46.0, 43.0, d);
    float halo = exp(-d * d / (2.0 * 120.0 * 120.0)) * 0.05;
    float shade = 0.75 + 0.25 * vnoise(p * 0.08);
    float haze = 0.55 + 0.45 * fbm(p * 0.006 + vec2(t * 0.01, 0.0));
    lum = max(lum, (disc * 0.34 * shade + halo) * haze * uMoon);
  }

  // ---------- ground contact: sparse dots/stones fading away from the figure
  if (uGround > 0.0 && p.y > 934.0){
    float gdist = smoothstep(900.0, 160.0, abs(p.x - 560.0));
    float n = vnoise(vec2(p.x * 0.09, p.y * 0.5));
    lum = max(lum, (0.05 + 0.05 * n) * gdist * smoothstep(934.0, 946.0, p.y) * uGround);
  }

  // ---------- drifting ground fog: two bands moving at different speeds with the wind
  if (uFog > 0.0){
    float drift = t * (6.0 + 22.0 * uWind);
    float band = smoothstep(560.0, 930.0, p.y) * (1.0 - smoothstep(930.0, 1000.0, p.y));
    float f1 = fbm(vec2((p.x - drift) * 0.0042, p.y * 0.012 + 1.0));
    float f2 = fbm(vec2((p.x - drift * 1.7) * 0.0075, p.y * 0.02 + 9.0));
    float fog = band * smoothstep(0.38, 0.8, f1 * 0.65 + f2 * 0.45);
    lum = max(lum, fog * 0.11 * uFog);
  }

  outColor = vec4(vec3(lum), lum > 0.004 ? 1.0 : 0.0);
  outColor.rgb *= outColor.a;
}
`;

/* -------------------------------------------------------------------------------- grass */
const GRASS_FRAG = /* glsl */ `
${COMMON}
uniform float uDensity;   // 0..1 amount of vegetation
uniform float uHeight;    // blade height scale
uniform float uBright;
uniform float uSeed;
uniform float uFront;     // 1 = foreground layer (wider spread, fog veil)

void main(){
  vec2 p = worldPos();
  float ground = 944.0 + uFront * 8.0;
  float H = 190.0 * uHeight;
  float lum = 0.0;
  if (p.y > ground - H - 10.0 && p.y < ground + 14.0 && uDensity > 0.0){
    float spacing = mix(11.0, 6.0, uFront);
    float ci0 = floor(p.x / spacing);
    for (int j = -3; j <= 3; j++){
      float ci = ci0 + float(j);
      float h1 = hash21(vec2(ci, uSeed)), h2 = hash21(vec2(ci, uSeed + 3.1)), h3 = hash21(vec2(ci, uSeed + 7.7));
      float x0 = (ci + h1) * spacing;
      // clumps: grass concentrates in tufts, thin near the middle of the figure so the pose stays readable
      float clump = smoothstep(0.35, 0.8, vnoise(vec2(x0 * 0.012, uSeed)));
      float away = mix(0.25, 1.0, smoothstep(120.0, 420.0, abs(x0 - 500.0)));
      float present = step(h3, uDensity * clump * away * 1.15);
      float bh = H * (0.35 + 0.65 * h2) * (0.55 + 0.45 * clump);
      float u = clamp((ground - p.y) / bh, 0.0, 1.2);
      if (present > 0.5 && u > 0.0 && u < 1.0){
        // travelling gust: the same idea as a gust field bending every blade in a row
        float G = fbm(vec2(x0 * 0.0045 - uTime * (0.4 + 0.9 * uWind), uSeed * 0.3 + uTime * 0.05));
        float bend = (G - 0.38) * 2.8 * (0.35 + uWind) + sin(uTime * 2.3 + x0 * 0.04 + h1 * 6.0) * 0.12 * (0.4 + uWind);
        float off = bend * u * u * bh * 0.55;
        float cx = x0 + off;
        float w = (1.0 - u) * 1.9 + 0.35;
        float cov = smoothstep(w, w - 0.9, abs(p.x - cx));
        float tone = (0.10 + 0.22 * u) * (0.65 + 0.35 * h2);
        lum = max(lum, cov * tone * uBright);
      }
    }
  }
  // red grass: the glyph pass maps saturated cells to the crimson ramp
  outColor = vec4(vec3(1.0, 0.11, 0.13) * lum * 1.5, lum > 0.004 ? 1.0 : 0.0);
  outColor.rgb *= outColor.a;
}
`;

export interface EnvSettings {
  mountains: number;
  architecture: number;
  moon: number;
  bamboo: number;
  fog: number;
  ground: number;
  grass: number;
}

class FullscreenPass {
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly mat: THREE.ShaderMaterial;
  private mesh: THREE.Mesh;

  constructor(frag: string, uniforms: Record<string, { value: unknown }>) {
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: VERT,
      fragmentShader: frag,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uRes: { value: new THREE.Vector2(1, 1) },
        uXf: { value: new THREE.Vector4(0, 0, 1, 0) },
        uTime: { value: 0 },
        uWind: { value: 0 },
        ...uniforms,
      },
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  render(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, xf: { x: number; y: number; scale: number }, time: number, wind: number) {
    const u = this.mat.uniforms;
    u.uRes.value.set(target.width, target.height);
    u.uXf.value.set(xf.x, xf.y, xf.scale, 0);
    u.uTime.value = time;
    u.uWind.value = wind;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(this.scene, this.cam);
  }

  dispose() {
    this.mat.dispose();
    this.mesh.geometry.dispose();
  }
}

export class BackdropLayer extends FullscreenPass {
  constructor() {
    super(BACKDROP_FRAG, {
      uMount: { value: 0 },
      uArch: { value: 0 },
      uMoon: { value: 0 },
      uBamboo: { value: 0 },
      uFog: { value: 0 },
      uGround: { value: 1 },
    });
  }
  apply(s: EnvSettings) {
    const u = this.mat.uniforms;
    u.uMount.value = s.mountains;
    u.uArch.value = s.architecture;
    u.uMoon.value = s.moon;
    u.uBamboo.value = s.bamboo;
    u.uFog.value = s.fog;
    u.uGround.value = s.ground;
  }
}

export class GrassLayer extends FullscreenPass {
  constructor(private front: boolean, seed: number) {
    super(GRASS_FRAG, {
      uDensity: { value: 0 },
      uHeight: { value: 1 },
      uBright: { value: 1 },
      uSeed: { value: seed },
      uFront: { value: front ? 1 : 0 },
    });
  }
  apply(amount: number) {
    const u = this.mat.uniforms;
    u.uDensity.value = this.front ? amount * 0.8 : amount;
    u.uHeight.value = this.front ? 0.55 : 1.0;
    u.uBright.value = this.front ? 1.25 : 0.85;
  }
}
