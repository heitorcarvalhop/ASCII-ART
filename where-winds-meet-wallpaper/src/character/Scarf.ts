import * as THREE from 'three';
import { Cloth, ClothOptions } from '../physics/Cloth';
import { WindField } from '../physics/WindField';

const VERT = /* glsl */ `
out vec3 vN;
out vec2 vUv;
out vec3 vP;
attribute vec3 normalDyn;
void main(){
  vN = normalDyn;
  vUv = uv;
  vP = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
precision highp float;
in vec3 vN;
in vec2 vUv;
in vec3 vP;
out vec4 outColor;
uniform vec3 uBase;     // linear crimson
uniform vec3 uLight;
uniform float uKey, uRimK, uTime, uNotch;

float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}

void main(){
  // swallow-tail cut at the free end
  float edgeC = abs(vUv.x*2.0 - 1.0);
  if (vUv.y > 1.0 - uNotch*(1.0 - edgeC)) discard;

  vec3 N = normalize(vN);
  bool back = N.z < 0.0;
  if (back) N = -N;

  // fabric micro-relief: fine weave + low frequency wrinkles that travel along the strip
  float w1 = vnoise(vec2(vUv.x*9.0, vUv.y*60.0 + uTime*0.0));
  float w2 = vnoise(vec2(vUv.x*3.0 + 7.0, vUv.y*16.0));
  N = normalize(N + vec3((w1-0.5)*0.22, (w2-0.5)*0.30, 0.0));

  vec3 L = normalize(uLight);
  float nl = dot(N, L);
  float diff = clamp((nl + 0.28) / 1.28, 0.0, 1.0);
  float key = pow(diff, 1.2) * uKey;
  float trans = clamp(-nl, 0.0, 1.0) * 0.18;           // light bleeding through thin silk
  float rim = pow(1.0 - clamp(abs(N.z), 0.0, 1.0), 2.4);
  // sheen along the direction of the fold
  float sheen = pow(clamp(dot(N, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0, 1.0), 14.0);

  float l = 0.08 + key + trans;
  vec3 col = uBase * l * 2.1;
  col += vec3(0.75, 0.08, 0.09) * rim * 0.9 * uRimK;
  col += vec3(0.9, 0.35, 0.33) * sheen * 0.35;
  // woven hems: slightly brighter edge thread, a darker inner border line
  float hem = smoothstep(0.10, 0.04, vUv.x) + smoothstep(0.90, 0.96, vUv.x);
  col *= 1.0 + 0.30*hem;
  float inner = smoothstep(0.015, 0.0, abs(vUv.x - 0.18)) + smoothstep(0.015, 0.0, abs(vUv.x - 0.82));
  col *= 1.0 - 0.28*inner;
  if (back) col *= 0.78;
  outColor = vec4(col, 1.0);
}
`;

export interface ScarfTail {
  cols: number;
  rows: number;
  widthRoot: number;
  widthTip: number;
  length: number;
  rootA: [number, number, number];
  rootB: [number, number, number];
  dir: [number, number, number];
  colliderSkipRows: number;
  gravity: number;
  damping?: number;
  responsiveness?: number;
  pinnedRows?: number;
  seed: number;
}
export interface ScarfPose {
  /** torso / head / robe capsules the scarf must not pass through (figure units) */
  colliders: { a: [number, number]; b: [number, number]; r: number }[];
  tails: ScarfTail[];
}

/** the original kneeling pose (kept for the legacy figure) */
export const KNEELING_POSE: ScarfPose = {
  colliders: [
    { a: [470, 420], b: [548, 690], r: 84 },
    { a: [406, 322], b: [420, 332], r: 64 },
    { a: [560, 740], b: [820, 930], r: 30 },
  ],
  tails: [
    { cols: 5, rows: 46, widthRoot: 34, widthTip: 50, length: 640, rootA: [446, 374, 0], rootB: [450, 408, 0], dir: [1, 0.12, 0], colliderSkipRows: 11, gravity: 90, seed: 1 },
    { cols: 4, rows: 30, widthRoot: 28, widthTip: 40, length: 390, rootA: [440, 390, -8], rootB: [444, 420, -8], dir: [0.96, 0.28, 0], colliderSkipRows: 13, gravity: 120, damping: 0.58, seed: 2 },
  ],
};

export interface ScarfOptions {
  base: THREE.Color;
  pose?: ScarfPose;
}

/** Crimson tails hanging from the nape. Physical state lives in Cloth (PBD/Verlet, 3D). */
export class Scarf {
  readonly cloths: Cloth[] = [];
  readonly meshes: THREE.Mesh[] = [];
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 4000);
  readonly material: THREE.ShaderMaterial;
  private colliders: ScarfPose['colliders'];

  constructor(opts: ScarfOptions) {
    const pose = opts.pose ?? KNEELING_POSE;
    this.colliders = pose.colliders;
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: VERT.replace('attribute vec3 normalDyn;', 'in vec3 normalDyn;'),
      fragmentShader: FRAG,
      side: THREE.DoubleSide,
      depthTest: true,
      depthWrite: true,
      uniforms: {
        uBase: { value: new THREE.Vector3(opts.base.r, opts.base.g, opts.base.b) },
        uLight: { value: new THREE.Vector3(-0.55, -0.6, 0.62) },
        uKey: { value: 2.1 },
        uRimK: { value: 1.0 },
        uTime: { value: 0 },
        uNotch: { value: 0.1 },
      },
    });
    for (const t of pose.tails) this.add({ pinnedRows: 2, ...t });
    this.camera.position.set(0, 0, 1500);
  }

  private add(o: ClothOptions) {
    const cloth = new Cloth({ groundY: 936, colliders: this.colliders, ...o });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(cloth.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normalDyn', new THREE.BufferAttribute(cloth.normals, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(cloth.uvs, 2));
    g.setIndex(new THREE.BufferAttribute(cloth.indices, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(500, 500, 0), 5000);
    const mesh = new THREE.Mesh(g, this.material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    this.cloths.push(cloth);
    this.meshes.push(mesh);
  }

  /** Match the camera to the figure transform used by the figure layer (units -> pixels). */
  fitCamera(width: number, height: number, xf: { x: number; y: number; scale: number }) {
    const c = this.camera;
    c.left = (0 - xf.x) / xf.scale;
    c.right = (width - xf.x) / xf.scale;
    c.top = (0 - xf.y) / xf.scale;
    c.bottom = (height - xf.y) / xf.scale;
    c.updateProjectionMatrix();
  }

  update(dt: number, wind: WindField, time: number, timeScale: number, breath: number) {
    const b = Math.sin(time * 1.15) * breath;
    for (let i = 0; i < this.cloths.length; i++) {
      const c = this.cloths[i];
      c.setRootOffset([0, b * 1.4, 0]);
      c.step(dt, wind, timeScale);
      const g = this.meshes[i].geometry;
      (g.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (g.getAttribute('normalDyn') as THREE.BufferAttribute).needsUpdate = true;
    }
    this.material.uniforms.uTime.value = time;
  }

  setColor(c: THREE.Color) {
    (this.material.uniforms.uBase.value as THREE.Vector3).set(c.r, c.g, c.b);
  }

  dispose() {
    this.meshes.forEach((m) => m.geometry.dispose());
    this.material.dispose();
  }
}
