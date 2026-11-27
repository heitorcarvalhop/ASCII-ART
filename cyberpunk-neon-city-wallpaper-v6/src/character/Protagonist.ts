import * as THREE from 'three';
import type { SpriteLayerDef } from './sprite/types';
import { HERO_ATLAS_A, HERO_ATLAS_B, HERO_ATLAS_C, HERO_ATLAS_SIZE, HERO_LAYERS } from './sprite/heroData';

export interface ProtagonistLight {
  key: THREE.Color;
  rim: THREE.Color;
  fill: THREE.Color;
  keyGain: number;
  rimGain: number;
  ambient: number;
}

/**
 * The protagonist: a stack of painted layers (jacket, collar, hair, head, mask, hose, arms ...), each a quad drawn back to front.
 * The atlases hold albedo, normal + coverage and specular + two emissive masks, so the figure is *lit at runtime by the colours
 * of the city around it*: a key light in the palette's main sign colour from the left, a rim light in the opposite colour from
 * the right, a cool fill from below, and neon emissive parts (mask visor, filters, ring crest) that follow the palette.
 * Layers sway with the shared wind field (hair, collar, hose, jacket) and breathe; the output is linear HDR light that the
 * ASCII pass converts into glyphs.
 */
const VERT = /* glsl */ `
uniform vec2 uRes;
uniform vec4 uXf;          // origin.xy (px, top-left based), scale (px per unit)
out vec2 vPu;
void main(){
  vPu = position.xy;
  vec2 px = uXf.xy + vPu * uXf.z;
  gl_Position = vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0);
}
`;

const FRAG = /* glsl */ `
precision highp float;
in vec2 vPu;
out vec4 outColor;
uniform sampler2D uA, uB, uC;
uniform vec2 uAtlas;
uniform vec4 uRect;        // atlas rect in texels
uniform vec2 uOrg;         // figure-unit position of the rect's top-left
uniform vec4 uD0;          // mode, p0, p1, breath
uniform vec4 uD1;          // lean, amp, k, spd
uniform float uPhase;
uniform float uTime, uWind, uGust, uBreath;
uniform vec3 uKey, uRim, uFill;
uniform float uKeyG, uRimG, uAmb, uEmis;
uniform vec2 uKeyP, uRimP;
uniform vec3 uLens;   // light positions in figure units
float lum3(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
vec3 adCol(float i){ float r = h21(vec2(i, 3.7)); return r < 0.4 ? uKey : (r < 0.8 ? uRim : vec3(1.0, 0.62, 0.25)); }

vec2 deform(vec2 p){
  vec2 d = vec2(0.0);
  float mode = uD0.x;
  if (mode > 0.5){
    float t = clamp((p.y - uD0.y) / max(uD0.z - uD0.y, 1.0), 0.0, 1.0);
    float w = mode > 2.5 ? sin(t * 3.14159265) : t * t * (3.0 - 2.0 * t);
    float wave = sin(p.y * uD1.z - uTime * uD1.w * (0.7 + 0.6 * uWind) + uPhase)
               + 0.45 * sin(p.y * uD1.z * 2.3 - uTime * uD1.w * 1.7 + uPhase * 2.1);
    d.x = w * (uD1.x * (uWind + 0.5 * uGust) + uD1.y * wave * (0.35 + uWind));
    d.y = -w * w * 0.25 * uD1.x * uWind;
  }
  d.y -= uD0.w * uBreath * 2.2 * smoothstep(700.0, 380.0, p.y);
  return d;
}

void main(){
  vec2 q = vPu - deform(vPu);
  vec2 t = q - uOrg;
  if (t.x < 0.0 || t.y < 0.0 || t.x > uRect.z || t.y > uRect.w) discard;
  vec2 tc = clamp(t, vec2(0.5), uRect.zw - 0.5);
  vec2 uv = (uRect.xy + tc) / uAtlas;
  vec3 b = texture(uB, uv).rgb;
  float cov = b.b;
  if (cov < 0.01) discard;
  vec3 alb = pow(texture(uA, uv).rgb, vec3(2.2));
  vec3 c = texture(uC, uv).rgb;
  float spec = c.r, ea = c.g, eb = c.b;
  vec2 nxy = b.rg * 2.0 - 1.0;
  vec3 N = vec3(nxy, sqrt(max(1.0 - dot(nxy, nxy), 0.0)));
  // leather creases: warped anisotropic folds perturb the baked normal (elbows, shoulders, sleeve bunching) so the jacket has weight
  float hard = smoothstep(0.55, 0.9, spec) + step(0.05, ea + eb);
  float crM = (1.0 - hard) * smoothstep(0.0, 0.25, cov);
  vec2 cp = vPu * 0.011;
  float w1 = vn(cp * 1.7 + vec2(3.1, uPhase)) * 2.0 - 1.0;
  float g0 = sin((cp.x * 0.9 + cp.y * 2.4 + w1 * 1.6) * 6.2832) * 0.6 + sin((cp.x * 2.3 - cp.y * 1.1 + w1 * 2.2) * 6.2832) * 0.4;
  float ex = 0.012;
  float gx = sin(((cp.x + ex) * 0.9 + cp.y * 2.4 + w1 * 1.6) * 6.2832) * 0.6 + sin(((cp.x + ex) * 2.3 - cp.y * 1.1 + w1 * 2.2) * 6.2832) * 0.4;
  float gy = sin((cp.x * 0.9 + (cp.y + ex) * 2.4 + w1 * 1.6) * 6.2832) * 0.6 + sin((cp.x * 2.3 - (cp.y + ex) * 1.1 + w1 * 2.2) * 6.2832) * 0.4;
  float foldK = 0.55 * crM * (0.4 + 0.6 * vn(cp * 0.6 + 9.0));
  N = normalize(N + vec3((gx - g0) / ex, (gy - g0) / ex, 0.0) * 0.018 * foldK * 3.0);
  float crease = crM * smoothstep(0.35, 0.95, g0 * 0.5 + 0.5) * 0.3;   // darkened valleys between the folds
  alb *= 1.0 - crease;
  vec3 Lk = normalize(vec3(-0.62, -0.38, 0.69));
  float ndl = dot(N, Lk);
  float wrap = clamp((ndl + 0.2) / 1.2, 0.0, 1.0);
  float kd = clamp(ndl, 0.0, 1.0);
  float up = clamp(-N.y * 0.6 + 0.5, 0.0, 1.0);
  float edge = pow(clamp(1.0 - N.z, 0.0, 1.0), 2.2);
  float rdir = clamp((N.x * 0.9 - N.y * 0.15) * 1.2 + 0.25, 0.0, 1.0);
  // the colours come from lights at places: a magenta sign above-left of the figure (hot spot that falls off with distance and is
  // occluded by the hood/collar), a cyan sign on the right and a neutral cold bounce from the street below
  float dK = length((vPu - uKeyP) / 520.0);
  float dR = length((vPu - uRimP) / 520.0);
  float attK = 1.0 / (1.0 + dK * dK * 2.2);
  float attR = 1.0 / (1.0 + dR * dR * 2.6);
  float keyD = pow(wrap, 2.6) * (0.2 + 0.8 * kd) * attK;
  float coolD = pow(clamp(N.x * 0.8 + 0.25 - N.y * 0.2, 0.0, 1.0), 1.8) * (0.3 + 0.7 * (1.0 - N.z)) * attR;
  vec3 amb = mix(uFill, vec3(lum3(uFill)), 0.55) * vec3(0.8, 0.9, 1.1);
  float occ = 0.55 + 0.45 * smoothstep(0.0, 0.5, texture(uA, uv).a + 0.5);
  vec3 col = alb * (uAmb * 0.9 * amb * (0.45 + 0.8 * up) * occ + uKeyG * 0.62 * uKey * keyD + uRimG * 0.55 * uRim * coolD);
  col += uRim * uRimG * edge * rdir * (0.3 + 1.2 * spec) * 0.30 * attR;
  // leather sheen: a broad cool lobe from the right, and a violet bounce from the street below-left; form comes from these, not from the silhouette
  vec3 Hr = normalize(vec3(0.7, -0.2, 0.7));
  col += uRim * pow(clamp(dot(N, Hr), 0.0, 1.0), 5.0) * (0.03 + 0.16 * spec) * uRimG * attR * (1.0 - hard);
  col += alb * uKey * uKeyG * 0.10 * clamp(N.y * 0.5 + 0.5, 0.0, 1.0) * clamp(0.6 - N.x * 0.6, 0.0, 1.0) * attK;
  vec3 H = normalize(Lk + vec3(0.0, 0.0, 1.0));
  float hl = pow(clamp(dot(N, H), 0.0, 1.0), 38.0);
  col += uKey * (0.1 + spec * 1.3) * hl * 1.3 * uKeyG * attK;
  // street bounce: faint cold light on the undersides
  col += vec3(0.20, 0.30, 0.42) * alb * clamp(N.y, 0.0, 1.0) * 0.5 * uAmb;
  // V6: the colour of the billboards in the city bounces on the leather from the street side; narrow dark seams follow the deepest folds
  float adP0 = uTime * 0.11 + 1.7;
  vec3 adc0 = mix(adCol(floor(adP0)), adCol(floor(adP0) + 1.0), smoothstep(0.0, 0.12, fract(adP0)));
  col += adc0 * alb * clamp(N.y * 0.6 + 0.3, 0.0, 1.0) * clamp(0.55 - N.x * 0.5, 0.0, 1.0) * 0.22 * uAmb;
  col *= 1.0 - 0.18 * (1.0 - hard) * smoothstep(0.95, 1.0, g0 * 0.5 + 0.5);
  float pulse = 0.88 + 0.12 * sin(uTime * 2.1 + vPu.y * 0.01);
  col += (uKey * ea + uRim * eb) * uEmis * pulse * 1.6;
  // visor lenses (spec == 1): reflections of the neon city sliding across the glass
  if (spec > 0.97) {
    float sweep = 0.5 + 0.5 * sin(vPu.x * 0.045 + vPu.y * 0.02 - uTime * 0.35);
    float bar = smoothstep(0.55, 0.95, sweep) * (0.5 + 0.5 * sin(vPu.y * 0.12 + uTime * 0.2));
    float adP = uTime * 0.11 + 1.7;                                   // follows the slow ad cycle of the billboards around (approximate: same period, not the same hash)
    vec3 adc = mix(adCol(floor(adP)), adCol(floor(adP) + 1.0), smoothstep(0.0, 0.12, fract(adP)));
    vec3 refl = mix(uLens, adc * 0.9, 0.45);
    float fres = 0.35 + 0.65 * pow(clamp(1.0 - N.z, 0.0, 1.0), 0.6);
    float streak = pow(bar, 3.0) * smoothstep(0.35, 0.5, fract(vPu.y * 0.035 + 0.15 * sin(uTime * 0.2)));
    col += refl * (0.05 + 0.9 * streak + 0.25 * bar * bar) * fres * uEmis * 0.7;
    float bar2 = 0.5 + 0.5 * sin(vPu.x * 0.07 - vPu.y * 0.03 + uTime * 0.27 + 2.0);
    col += vec3(1.0, 0.62, 0.2) * pow(bar2, 7.0) * fres * uEmis * 0.35;      // V6: a second, thin amber reflection (a lit window across the street)
  }
  outColor = vec4(col * cov, cov);
}
`;

const loadTex = (uri: string, onLoad: () => void) => {
  const tex = new THREE.Texture();
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.flipY = false;
  tex.premultiplyAlpha = false;
  const img = new Image();
  img.onload = () => {
    tex.image = img;
    tex.needsUpdate = true;
    onLoad();
  };
  img.src = uri;
  return tex;
};

/** visor tints studied for the mask (V3): cyan won, red and magenta stay selectable with ?lens= */
const LENS: Record<string, [number, number, number]> = { cyan: [0.05, 0.85, 1.0], red: [1.0, 0.1, 0.14], magenta: [1.0, 0.12, 0.62] };

export class Protagonist {
  readonly scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private meshes: THREE.Mesh[] = [];
  private shared = {
    uRes: { value: new THREE.Vector2(1, 1) },
    uXf: { value: new THREE.Vector4(0, 0, 1, 0) },
    uTime: { value: 0 },
    uWind: { value: 0 },
    uGust: { value: 0 },
    uBreath: { value: 0 },
    uKey: { value: new THREE.Vector3(1, 0.2, 0.7) },
    uRim: { value: new THREE.Vector3(0.1, 0.8, 1) },
    uFill: { value: new THREE.Vector3(0.3, 0.2, 0.6) },
    uKeyG: { value: 1 },
    uRimG: { value: 1 },
    uAmb: { value: 0.18 },
    uEmis: { value: 1 },
    uLens: { value: new THREE.Vector3(...LENS[(typeof location !== 'undefined' && new URLSearchParams(location.search).get('lens')) || 'cyan'] ?? LENS.cyan) },
    uKeyP: { value: new THREE.Vector2(-260, 60) },
    uRimP: { value: new THREE.Vector2(760, 430) },
    uA: { value: null as THREE.Texture | null },
    uB: { value: null as THREE.Texture | null },
    uC: { value: null as THREE.Texture | null },
    uAtlas: { value: new THREE.Vector2(HERO_ATLAS_SIZE[0], HERO_ATLAS_SIZE[1]) },
  };
  loaded = false;
  onReady?: () => void;
  readonly layerNames: string[];

  constructor(layers: SpriteLayerDef[] = HERO_LAYERS) {
    this.layerNames = layers.map((l) => l.name);
    let pending = 3;
    const done = () => {
      if (--pending === 0) {
        this.loaded = true;
        this.onReady?.();
      }
    };
    this.shared.uA.value = loadTex(HERO_ATLAS_A, done);
    this.shared.uB.value = loadTex(HERO_ATLAS_B, done);
    this.shared.uC.value = loadTex(HERO_ATLAS_C, done);
    const pad = 90;
    for (const l of layers) {
      const x0 = l.ox - pad, y0 = l.oy - pad, x1 = l.ox + l.w + pad, y1 = l.oy + l.h + pad;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y0, 0, x1, y1, 0, x0, y1, 0]), 3));
      const m = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: VERT,
        fragmentShader: FRAG,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.OneFactor,
        blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
        uniforms: {
          ...this.shared,
          uRect: { value: new THREE.Vector4(l.rx, l.ry, l.w, l.h) },
          uOrg: { value: new THREE.Vector2(l.ox, l.oy) },
          uD0: { value: new THREE.Vector4(l.mode, l.p0, l.p1, l.breath) },
          uD1: { value: new THREE.Vector4(l.lean, l.amp, l.k, l.spd) },
          uPhase: { value: l.phase },
        },
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false;
      mesh.name = l.name;
      this.scene.add(mesh);
      this.meshes.push(mesh);
    }
  }

  /** debug: keep only some layers (comma-separated names) */
  only(names: string[] | null) {
    for (const m of this.meshes) m.visible = !names || names.includes(m.name);
  }

  setLight(l: ProtagonistLight) {
    const s = this.shared;
    s.uKey.value.set(l.key.r, l.key.g, l.key.b);
    s.uRim.value.set(l.rim.r, l.rim.g, l.rim.b);
    s.uFill.value.set(l.fill.r, l.fill.g, l.fill.b);
    s.uKeyG.value = l.keyGain * 5.6;
    s.uRimG.value = l.rimGain * 3.6;
    s.uAmb.value = 6.0 * l.ambient;
    s.uEmis.value = 1.0 * Math.max(l.keyGain, l.rimGain);
  }

  render(
    renderer: THREE.WebGLRenderer,
    target: THREE.WebGLRenderTarget,
    xf: { x: number; y: number; scale: number },
    time: number,
    wind: number,
    gust: number,
    breath: number,
  ) {
    const s = this.shared;
    s.uRes.value.set(target.width, target.height);
    s.uXf.value.set(xf.x, xf.y, xf.scale, 0);
    s.uTime.value = time;
    s.uWind.value = wind;
    s.uGust.value = gust;
    s.uBreath.value = breath;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(this.scene, this.cam);
  }

  dispose() {
    this.meshes.forEach((m) => {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    });
    this.shared.uA.value?.dispose();
    this.shared.uB.value?.dispose();
    this.shared.uC.value?.dispose();
  }
}
