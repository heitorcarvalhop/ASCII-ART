import * as THREE from 'three';
import type { FigureParams } from './FigureRenderer';
import { SpriteLayerDef } from './sprite/warriorData';

/**
 * Layered sprite character ("Layered ASCII Character").
 *
 * The warrior is a stack of independent layers (hat, hair, mantle, sleeves, robe, belt, sash, scabbard, ...) whose baked light /
 * moon rim / coverage / crimson / metal live in two small atlases (data, not a picture on screen). Every layer is its own quad,
 * drawn back to front, and is deformed on the GPU by the *shared wind field* with its own behaviour:
 *   mode 0  rigid
 *   mode 1  hanging cloth: sway grows with the distance below an anchor line (hems, sleeves, tassel)
 *   mode 2  streamer: flows downwind, amplitude grows with the distance from its root (hair, hat cords, torn cloak)
 * Layers never share a displacement, so a moving layer cannot tear through a neighbour: depth order does the occlusion.
 * The output is a premultiplied luminance/crimson picture in figure units that the ASCII pass converts to real glyphs.
 */
const VERT = /* glsl */ `
uniform vec2 uRes;
uniform vec4 uXf;          // origin.xy (px, top-left based), scale (px per unit)
out vec2 vPu;
void main(){
  vPu = position.xy;                                   // figure units
  vec2 px = uXf.xy + vPu * uXf.z;
  gl_Position = vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0);
}
`;

const FRAG = /* glsl */ `
precision highp float;
in vec2 vPu;
out vec4 outColor;
uniform sampler2D uA;      // premult: R baked light, G moon rim, B coverage
uniform sampler2D uB;      // premult: R crimson amount, G metal / sheen
uniform vec2 uAtlas;
uniform vec4 uRect;        // atlas rect in texels: x, y, w, h
uniform vec2 uOrg;         // figure-unit position of the rect's top-left corner
uniform vec4 uD0;          // mode, p0, p1, breath
uniform vec4 uD1;          // lean, ax, ay, k
uniform vec2 uD2;          // spd, phase
uniform float uTime, uWind, uGust, uBreath;
uniform float uKeyMul, uRimMul, uAmb, uRedMul;
uniform float uSeed;
uniform float uProc;       // 0..1: procedural travelling folds layered over the baked light (hybrid C)

vec2 deform(vec2 p){
  float mode = uD0.x;
  float w = 0.0, axisV = 0.0;
  vec2 d = vec2(0.0);
  if (mode > 0.5){
    float axis = mode < 1.5 ? p.y : p.x;
    w = clamp((axis - uD0.y) / max(uD0.z - uD0.y, 1.0), 0.0, 1.0);
    w = w * w * (3.0 - 2.0 * w);
    float wind = uWind;
    float ph = uD2.y;
    float wave = sin(axis * uD1.w - uTime * uD2.x * (0.7 + 0.6 * wind) + ph)
               + 0.45 * sin(axis * uD1.w * 2.3 - uTime * uD2.x * 1.7 + ph * 2.1);
    if (mode < 1.5){
      d.x = w * (uD1.x * (wind + 0.5 * uGust) + uD1.y * wave * (0.35 + wind));
      d.y = -w * w * 0.9 * uD1.x * wind * 0.5;
    } else {
      d.y = w * uD1.z * wave * (0.35 + wind) + w * w * uD1.x * wind * 0.6;
      d.x = w * (uD1.x * (0.6 * wind + 0.4 * uGust) + uD1.y * wave * 0.4 * wind);
    }
  }
  // breathing: shoulders / chest / head rise and fall by about a unit and a half
  d.y -= uD0.w * uBreath * 1.5 * smoothstep(620.0, 400.0, p.y);
  return d;
}

void main(){
  vec2 q = vPu - deform(vPu);                         // inverse mapping: where in the rest pose does this pixel come from
  vec2 t = q - uOrg;
  if (t.x < 0.0 || t.y < 0.0 || t.x > uRect.z || t.y > uRect.w) discard;
  vec2 tc = clamp(t, vec2(0.5), uRect.zw - 0.5);
  vec2 uv = (uRect.xy + tc) / uAtlas;
  vec3 a = texture(uA, uv).rgb;
  float cov = a.b;
  if (cov < 0.004) discard;
  vec3 b = texture(uB, uv).rgb;
  float shade = a.r, rim = a.g, red = b.r, metal = b.g;
  // all of these are premultiplied by coverage
  float lum = shade * uKeyMul + uAmb * cov + rim * uRimMul + metal * 0.35 * uRimMul;
  if (uProc > 0.0 && uD0.x > 0.5){
    // hybrid: the baked drapery is static, so folds are also travelled over the cloth by the wind (two crossing waves, strongest where the cloth hangs free)
    float axis = uD0.x < 1.5 ? q.y : q.x;
    float w = smoothstep(0.0, 1.0, clamp((axis - uD0.y) / max(uD0.z - uD0.y, 1.0), 0.0, 1.0));
    float spd = uD2.x * (0.7 + 0.8 * uWind);
    float f1 = sin(q.x * 0.052 + q.y * 0.011 - uTime * spd + uD2.y);
    float f2 = sin(q.x * 0.113 - q.y * 0.017 - uTime * spd * 1.6 + uD2.y * 2.3);
    lum *= 1.0 + uProc * w * (0.30 * f1 + 0.14 * f2) * (0.45 + uWind);
  }
  vec3 neutral = vec3(lum);
  float r = clamp(red / max(cov, 1e-3), 0.0, 1.0);
  vec3 crimson = vec3(lum * 1.55, lum * 0.14, lum * 0.14) * uRedMul;
  vec3 col = mix(neutral, crimson, r);
  outColor = vec4(col, cov);
}
`;

export interface SpriteSource {
  atlasA: string;
  atlasB: string;
  size: readonly [number, number];
  layers: SpriteLayerDef[];
}

export class SpriteFigure {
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
    uKeyMul: { value: 1 },
    uRimMul: { value: 1 },
    uAmb: { value: 0.01 },
    uRedMul: { value: 1 },
    uProc: { value: 0 },
    uA: { value: null as THREE.Texture | null },
    uB: { value: null as THREE.Texture | null },
    uAtlas: { value: new THREE.Vector2(1, 1) },
  };
  loaded = false;
  /** hybrid strength (0 = pure baked layers) */
  proc = 0;
  readonly layerNames: string[];
  private enabled = new Set<string>();

  constructor(src: SpriteSource) {
    this.layerNames = src.layers.map((l) => l.name);
    this.shared.uAtlas.value.set(src.size[0], src.size[1]);
    const load = (uri: string) => {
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
        this.onLoad?.();
      };
      img.src = uri;
      return tex;
    };
    this.shared.uA.value = load(src.atlasA);
    this.shared.uB.value = load(src.atlasB);
    let pending = 2;
    this.onLoad = () => {
      if (--pending === 0) {
        this.loaded = true;
        this.onReady?.();
      }
    };
    const pad = 80;
    for (const l of src.layers) {
      this.enabled.add(l.name);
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
          uD1: { value: new THREE.Vector4(l.lean, l.ax, l.ay, l.k) },
          uD2: { value: new THREE.Vector2(l.spd, l.phase) },
          uSeed: { value: 0 },
        },
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false;
      mesh.name = l.name;
      this.scene.add(mesh);
      this.meshes.push(mesh);
    }
  }

  onReady?: () => void;
  private onLoad?: () => void;

  /** debug: keep only some layers (comma-separated names) */
  only(names: string[] | null) {
    for (const m of this.meshes) m.visible = !names || names.includes(m.name);
  }

  render(
    renderer: THREE.WebGLRenderer,
    target: THREE.WebGLRenderTarget,
    xf: { x: number; y: number; scale: number },
    time: number,
    p: FigureParams,
    wind: number,
    _groupMask = 7,
    breath = 0,
    gust = 0,
  ) {
    const s = this.shared;
    s.uRes.value.set(target.width, target.height);
    s.uXf.value.set(xf.x, xf.y, xf.scale, 0);
    s.uTime.value = time;
    s.uWind.value = wind;
    s.uGust.value = gust;
    s.uBreath.value = breath;
    s.uProc.value = this.proc;
    s.uKeyMul.value = p.key / 0.5;
    s.uRimMul.value = p.rim / 2.4;
    s.uAmb.value = p.ambient;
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
  }
}
