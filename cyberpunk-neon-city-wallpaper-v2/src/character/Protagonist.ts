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
  vec3 Lk = normalize(vec3(-0.62, -0.38, 0.69));
  float ndl = dot(N, Lk);
  float wrap = clamp((ndl + 0.35) / 1.35, 0.0, 1.0);
  float kd = clamp(ndl, 0.0, 1.0);
  float up = clamp(-N.y * 0.6 + 0.5, 0.0, 1.0);
  float edge = pow(clamp(1.0 - N.z, 0.0, 1.0), 2.2);
  float rdir = clamp((N.x * 0.9 - N.y * 0.15) * 1.2 + 0.25, 0.0, 1.0);
  // black-leather response: tight diffuse falloff, real shadow side, cool light from the right, glossy key highlight
  float keyD = pow(wrap, 2.2) * (0.25 + 0.75 * kd);
  float coolD = pow(clamp(N.x * 0.8 + 0.25 - N.y * 0.2, 0.0, 1.0), 1.6) * (0.35 + 0.65 * (1.0 - N.z));
  vec3 col = alb * (uAmb * 0.95 * uFill * (0.5 + 0.8 * up) + uKeyG * 0.8 * uKey * keyD + uRimG * 0.7 * uRim * coolD);
  col += uRim * uRimG * edge * rdir * (0.4 + 1.2 * spec) * 0.55;
  vec3 H = normalize(Lk + vec3(0.0, 0.0, 1.0));
  col += uKey * (0.2 + spec) * pow(clamp(dot(N, H), 0.0, 1.0), 26.0) * 1.1 * uKeyG;
  float pulse = 0.88 + 0.12 * sin(uTime * 2.1 + vPu.y * 0.01);
  col += (uKey * ea + uRim * eb) * uEmis * pulse * 1.6;
  // visor lenses (spec == 1): reflections of the neon city sliding across the glass
  if (spec > 0.97) {
    float sweep = 0.5 + 0.5 * sin(vPu.x * 0.045 + vPu.y * 0.02 - uTime * 0.35);
    float bar = smoothstep(0.55, 0.95, sweep) * (0.5 + 0.5 * sin(vPu.y * 0.12 + uTime * 0.2));
    vec3 refl = mix(uRim, uKey, 0.5 + 0.5 * sin(vPu.x * 0.02 + uTime * 0.17));
    float fres = 0.35 + 0.65 * pow(clamp(1.0 - N.z, 0.0, 1.0), 0.6);
    col += refl * (0.25 + 1.6 * bar) * fres * uEmis;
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
    s.uKeyG.value = l.keyGain * 3.0;
    s.uRimG.value = l.rimGain * 1.6;
    s.uAmb.value = 3.2 * l.ambient;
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
