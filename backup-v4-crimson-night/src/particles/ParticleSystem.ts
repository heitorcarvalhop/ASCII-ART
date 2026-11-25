import * as THREE from 'three';
import { WindField, WindSample } from '../physics/WindField';

/**
 * Pooled atmospheric particles (crimson maple leaves, dust motes, rare petals) advected by the shared WindField.
 * Each particle has position, velocity, rotation, depth (parallax / size / brightness), life and its own flutter.
 * One InstancedMesh draws all of them; nothing is allocated per frame.
 */

const VERT = /* glsl */ `
in vec4 iData;      // x, y (figure units), size, rotation
in vec4 iAttr;      // kind, brightness, alpha, seed
out vec2 vUv;
out vec4 vAttr;
void main(){
  vUv = position.xy;
  vAttr = iAttr;
  float c = cos(iData.w), s = sin(iData.w);
  vec2 q = position.xy * iData.z;
  q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  gl_Position = projectionMatrix * viewMatrix * vec4(iData.xy + q, 0.0, 1.0);
}
`;

const FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
in vec4 vAttr;
out vec4 outColor;
void main(){
  vec2 p = vUv;                       // -1..1 quad
  float kind = vAttr.x;
  float cov;
  vec3 col = vec3(vAttr.y);
  if (kind < 0.5){
    // dry leaf: pointed ellipse with a midrib
    float w = (1.0 - abs(p.x)) * 0.55;
    cov = smoothstep(w, w - 0.12, abs(p.y)) * step(abs(p.x), 1.0);
    float rib = smoothstep(0.07, 0.0, abs(p.y));
    col *= 0.7 + 0.5 * rib;
    // most leaves are crimson (maple), a few are ash-grey
    if (fract(vAttr.w * 0.37) < 0.8) col = vec3(0.95, 0.10, 0.12) * vAttr.y * (0.85 + 0.35 * rib);
  } else if (kind < 1.5){
    // dust mote
    cov = smoothstep(1.0, 0.4, length(p));
  } else {
    // crimson petal
    vec2 q = p * vec2(1.0, 1.5);
    cov = smoothstep(1.0, 0.7, length(q));
    col = vec3(0.95, 0.12, 0.14) * vAttr.y;
  }
  cov *= vAttr.z;
  if (cov < 0.02) discard;
  outColor = vec4(col, cov);   // straight alpha: NormalBlending stores premultiplied colour in the target
}
`;

export interface ParticleSettings {
  amount: number; // 0..1
  leaves: boolean;
  petals: boolean;
}

interface Slot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  rotV: number;
  depth: number; // 0 far .. 1 near
  kind: number;
  life: number;
  age: number;
  size: number;
  seed: number;
  active: boolean;
}

const MAX = 220;

export class ParticleSystem {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  private mesh: THREE.InstancedMesh;
  private data = new Float32Array(MAX * 4);
  private attr = new Float32Array(MAX * 4);
  private slots: Slot[] = [];
  private w: WindSample = { x: 0, y: 0, z: 0 };
  private seedCounter = 1;
  private spawnAcc = 0;
  settings: ParticleSettings = { amount: 0.3, leaves: true, petals: false };
  /** visible world rectangle in figure units, updated with the camera */
  private view = { x0: -400, x1: 1400, y0: 0, y1: 1000 };
  /** leaf sources on the tree crown (screen units q) and the mapping from q to figure units: leaves detach from the tree */
  emitter: { pts: Float32Array; toFig: (qx: number, qy: number) => [number, number] } | null = null;

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(2, 2);
    g.index = quad.index;
    g.setAttribute('position', quad.getAttribute('position'));
    g.instanceCount = 0;
    g.setAttribute('iData', new THREE.InstancedBufferAttribute(this.data, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('iAttr', new THREE.InstancedBufferAttribute(this.attr, 4).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.InstancedMesh(g, mat, MAX);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    for (let i = 0; i < MAX; i++)
      this.slots.push({ x: 0, y: 0, vx: 0, vy: 0, rot: 0, rotV: 0, depth: 0, kind: 0, life: 1, age: 0, size: 1, seed: 0, active: false });
    this.camera.position.z = 10;
  }

  fitCamera(width: number, height: number, xf: { x: number; y: number; scale: number }) {
    const c = this.camera;
    c.left = (0 - xf.x) / xf.scale;
    c.right = (width - xf.x) / xf.scale;
    c.top = (0 - xf.y) / xf.scale;
    c.bottom = (height - xf.y) / xf.scale;
    c.updateProjectionMatrix();
    this.view = { x0: c.left, x1: c.right, y0: c.top, y1: c.bottom };
  }

  private spawn(s: Slot, initial: boolean) {
    const v = this.view;
    const r = () => Math.random();
    s.active = true;
    s.seed = this.seedCounter++;
    const roll = r();
    s.kind = roll < 0.6 ? 0 : roll < 0.92 ? 1 : 2;
    if (!this.settings.leaves && s.kind === 0) s.kind = 1;
    if (!this.settings.petals && s.kind === 2) s.kind = 1;
    s.depth = Math.pow(r(), 1.6);
    s.size = s.kind === 1 ? 3 + r() * 4 : s.kind === 2 ? 7 + r() * 5 : 14 + r() * 14;
    s.size *= 0.55 + s.depth * 0.9;
    const em = this.emitter;
    if (em && em.pts.length > 1 && s.kind === 0 && r() < 0.7) {
      // a leaf tears loose from the crown and is carried downwind across the moon
      const k = Math.floor(r() * (em.pts.length / 2)) * 2;
      const [fx, fy] = em.toFig(em.pts[k], em.pts[k + 1]);
      s.x = fx;
      s.y = fy;
      s.size *= 1.15;
    } else if (initial) {
      s.x = v.x0 + r() * (v.x1 - v.x0);
      s.y = v.y0 + r() * (v.y1 - v.y0) * 0.95;
    } else if (r() < 0.65) {
      s.x = v.x0 - 30;
      s.y = v.y0 + r() * (v.y1 - v.y0) * 0.9;
    } else {
      s.x = v.x0 + r() * (v.x1 - v.x0);
      s.y = v.y0 - 30;
    }
    s.vx = 40 + r() * 60;
    s.vy = 10 + r() * 20;
    s.rot = r() * Math.PI * 2;
    s.rotV = (r() - 0.5) * (s.kind === 0 ? 3.2 : 1.2);
    s.life = 14 + r() * 16;
    s.age = initial ? r() * s.life * 0.5 : 0;
  }

  update(dt: number, wind: WindField, time: number) {
    const n = Math.round(MAX * this.settings.amount);
    const v = this.view;
    let count = 0;
    for (let i = 0; i < MAX; i++) {
      const s = this.slots[i];
      if (i >= n) {
        s.active = false;
        continue;
      }
      if (!s.active) {
        // staggered (re)spawn so the scene never fills with a burst of particles
        this.spawnAcc += dt;
        if (this.spawnAcc > 0.35 / Math.max(0.1, this.settings.amount * 4) || time < 0.1) {
          this.spawnAcc = 0;
          this.spawn(s, time < 0.2);
        } else continue;
      }
      wind.sample(s.x, s.y, this.w, 0.7 + s.depth * 0.7);
      // light particles follow the wind quickly, leaves lag behind and flutter
      const follow = s.kind === 1 ? 2.8 : 1.6;
      s.vx += (this.w.x - s.vx) * Math.min(1, follow * dt);
      s.vy += (this.w.y + 22 - s.vy) * Math.min(1, follow * dt);
      if (s.kind === 0) {
        const f = Math.sin(time * 2.1 + s.seed * 1.7);
        s.vy += f * 28 * dt * 6;
        s.rotV += (Math.sin(time * 1.3 + s.seed) * 2.5 - s.rotV) * dt * 2;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.rotV * dt;
      s.age += dt;
      if (s.x > v.x1 + 60 || s.y > v.y1 + 40 || s.age > s.life) {
        s.active = false;
        continue;
      }
      const fade = Math.min(1, s.age / 1.2) * Math.min(1, (s.life - s.age) / 1.5);
      const k = count * 4;
      this.data[k] = s.x;
      this.data[k + 1] = s.y;
      this.data[k + 2] = s.size;
      this.data[k + 3] = s.rot;
      const lum = (s.kind === 1 ? 0.25 : 0.38) + s.depth * 0.5;
      this.attr[k] = s.kind;
      this.attr[k + 1] = lum;
      this.attr[k + 2] = fade * (0.5 + 0.5 * s.depth);
      this.attr[k + 3] = s.seed;
      count++;
    }
    const g = this.mesh.geometry as THREE.InstancedBufferGeometry;
    g.instanceCount = count;
    this.mesh.count = count;
    (g.getAttribute('iData') as THREE.InstancedBufferAttribute).needsUpdate = true;
    (g.getAttribute('iAttr') as THREE.InstancedBufferAttribute).needsUpdate = true;
  }

  get activeCount() {
    return (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
