import * as THREE from 'three';

/**
 * The big crimson tree, grown (not drawn): a 2D space-colonization skeleton (Runions et al. 2007, "Modeling Trees with
 * a Space Colonization Algorithm") inside an irregular, holed crown envelope, thickened with the pipe model, then
 * dressed with thousands of individual leaves placed on the thin twigs. Everything is deterministic from a seed.
 *
 * Coordinates are "q units": y runs 0..1 from the top of the screen, x is in units of screen height and is authored for a
 * 16:9 screen (1.78 wide); the renderer shifts it for other aspect ratios.
 */

export interface TreeData {
  /** per segment: ax, ay, bx, by, widthA, widthB, swayA, swayB */
  segs: Float32Array;
  segCount: number;
  /** per leaf: x, y, size, rotation, tone (0 deep .. 1 lit), phase, sway, hot */
  leaves: Float32Array;
  leafCount: number;
  /** a pool of positions on the outer crown where wind can pull leaves loose: x, y pairs */
  crownEdge: Float32Array;
  /** crown centre (q units) */
  crown: [number, number];
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** the crown is a union of lobes: [cx, cy, rx, ry, density] */
const LOBES: number[][] = [
  [0.22, 0.27, 0.20, 0.13, 1.0],
  [0.42, 0.23, 0.19, 0.105, 0.95],
  [0.095, 0.37, 0.11, 0.085, 0.9],
  [0.33, 0.42, 0.13, 0.055, 0.8],
  [0.29, 0.125, 0.105, 0.07, 0.9],
  [0.62, 0.30, 0.13, 0.045, 0.45],
  [0.05, 0.22, 0.07, 0.10, 0.7],
];

export function generateTree(seed = 7): TreeData {
  const R = rng(seed);
  const CROWN: [number, number] = [0.27, 0.28];

  // ---- attractors scattered in the holed crown envelope
  const att: number[] = [];
  const target = 3400;
  let guard = 0;
  while (att.length < target * 2 && guard++ < 400000) {
    const L = LOBES[Math.floor(R() * LOBES.length)];
    const a = R() * Math.PI * 2, r = Math.sqrt(R());
    const x = L[0] + Math.cos(a) * r * L[2], y = L[1] + Math.sin(a) * r * L[3];
    // ragged edge + holes: the sky must show through the crown
    const n = vnoise(x * 11 + 3, y * 11 + 1) * 0.65 + vnoise(x * 29, y * 29 + 5) * 0.35;
    if (R() > L[4] * (0.30 + 0.9 * n) || n < 0.30) continue;
    att.push(x, y);
  }
  const na = att.length / 2;
  const alive = new Uint8Array(na).fill(1);

  // ---- skeleton nodes: x, y, parent, depth-from-root
  const nx: number[] = [], ny: number[] = [], np: number[] = [], nl: number[] = [];
  const D = 0.0088, dI = 0.075, dK = 0.0165;
  const GS = dI;
  const grid = new Map<number, number[]>();
  const key = (cx: number, cy: number) => cx * 4096 + cy;
  const addNode = (x: number, y: number, p: number) => {
    const i = nx.length;
    nx.push(x); ny.push(y); np.push(p);
    nl.push(p < 0 ? 0 : nl[p] + D);
    const k = key(Math.floor(x / GS) + 8, Math.floor(y / GS) + 8);
    const g = grid.get(k);
    if (g) g.push(i); else grid.set(k, [i]);
    return i;
  };

  // trunk: leaning S-curve with noise, from the root up into the crown
  const path: number[][] = [[0.215, 0.875], [0.224, 0.78], [0.205, 0.66], [0.232, 0.54], [0.262, 0.455], [0.275, 0.40]];
  const pt = (t: number): [number, number] => {
    const f = t * (path.length - 1), i = Math.min(path.length - 2, Math.floor(f)), u = f - i;
    const p0 = path[Math.max(0, i - 1)], p1 = path[i], p2 = path[i + 1], p3 = path[Math.min(path.length - 1, i + 2)];
    const c = (a: number, b: number, c2: number, d: number) => 0.5 * (2 * b + (-a + c2) * u + (2 * a - 5 * b + 4 * c2 - d) * u * u + (-a + 3 * b - 3 * c2 + d) * u * u * u);
    return [c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])];
  };
  let prev = -1;
  const trunkN = 46;
  for (let i = 0; i <= trunkN; i++) {
    const t = i / trunkN;
    const [x, y] = pt(t);
    prev = addNode(x + (vnoise(t * 9, 1) - 0.5) * 0.012, y, prev);
  }
  const trunkTop = prev;

  // ---- colonization
  for (let it = 0; it < 220; it++) {
    const sx = new Float32Array(nx.length), sy = new Float32Array(nx.length), cnt = new Uint16Array(nx.length);
    let any = false;
    for (let a = 0; a < na; a++) {
      if (!alive[a]) continue;
      const ax = att[a * 2], ay = att[a * 2 + 1];
      const cx = Math.floor(ax / GS) + 8, cy = Math.floor(ay / GS) + 8;
      let best = -1, bd = dI * dI;
      for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++) {
        const g = grid.get(key(cx + gx, cy + gy));
        if (!g) continue;
        for (const j of g) {
          const dx = ax - nx[j], dy = ay - ny[j];
          const d2 = dx * dx + dy * dy;
          if (d2 < bd) { bd = d2; best = j; }
        }
      }
      if (best < 0) continue;
      if (bd < dK * dK) { alive[a] = 0; continue; }
      const d = Math.sqrt(bd);
      sx[best] += (ax - nx[best]) / d;
      sy[best] += (ay - ny[best]) / d;
      cnt[best]++;
      any = true;
    }
    if (!any) break;
    const n0 = nx.length;
    for (let j = 0; j < n0; j++) {
      if (!cnt[j]) continue;
      let dx = sx[j] / cnt[j], dy = sy[j] / cnt[j] - 0.06;   // faint upward tropism
      const l = Math.hypot(dx, dy) || 1;
      dx = dx / l + (R() - 0.5) * 0.45;
      dy = dy / l + (R() - 0.5) * 0.45;
      const l2 = Math.hypot(dx, dy) || 1;
      addNode(nx[j] + (dx / l2) * D, ny[j] + (dy / l2) * D, j);
    }
    if (nx.length > 7000) break;
  }
  void trunkTop;

  // ---- pipe-model thickness
  const n = nx.length;
  const kids = new Uint16Array(n);
  for (let i = 1; i < n; i++) if (np[i] >= 0) kids[np[i]]++;
  const w = new Float32Array(n);
  const tip = 0.0017;
  for (let i = n - 1; i >= 0; i--) {
    if (kids[i] === 0 && w[i] === 0) w[i] = tip;
    const p = np[i];
    if (p >= 0) w[p] = Math.sqrt(w[p] * w[p] + w[i] * w[i]);
  }
  for (let i = 0; i < n; i++) w[i] = tip + (w[i] - tip) * 2.1;   // heavier limbs: a mature tree, not a bonsai
  let maxL = 0;
  for (let i = 0; i < n; i++) maxL = Math.max(maxL, nl[i]);

  const segs: number[] = [];
  const sway = (i: number) => Math.pow(Math.min(1, Math.max(0, (nl[i] - 0.25) / (maxL - 0.25))), 1.25);
  for (let i = 1; i < n; i++) {
    const p = np[i];
    if (p < 0) continue;
    // trunk irregularity: bulges, a flared root collar
    const gy = 0.875;
    const flare = (y: number) => 1 + 1.6 * Math.exp(-(gy - y) / 0.028);
    const bulge = (x: number, y: number) => 1 + 0.16 * (vnoise(x * 80, y * 60) - 0.5);
    const wa = w[p] * flare(ny[p]) * bulge(nx[p], ny[p]);
    const wb = w[i] * flare(ny[i]) * bulge(nx[i], ny[i]);
    segs.push(nx[p], ny[p], nx[i], ny[i], wa, wb, sway(p), sway(i));
  }
  // roots: five curved roots splaying from the collar
  for (let r = 0; r < 5; r++) {
    const dir = -1 + (r / 4) * 2 + (R() - 0.5) * 0.25;
    let x = 0.215, y = 0.872, wr = 0.016 - Math.abs(dir) * 0.004;
    const len = 0.075 + R() * 0.05;
    const steps = 7;
    for (let s = 0; s < steps; s++) {
      const nxp = x + (dir * len) / steps + (R() - 0.5) * 0.006, nyp = y + 0.004 + (R() - 0.3) * 0.005 + (s / steps) * 0.01;
      segs.push(x, y, nxp, nyp, wr, wr * 0.78, 0, 0);
      x = nxp; y = nyp; wr *= 0.78;
    }
  }

  // ---- leaves on the thin twigs
  const leaves: number[] = [];
  // coarse density grid of the twig skeleton to shade the inside of the crown
  const dens = new Map<number, number>();
  const dk2 = (x: number, y: number) => Math.floor(x / 0.03) * 512 + Math.floor(y / 0.03);
  for (let i = 0; i < n; i++) if (w[i] < 0.0042) dens.set(dk2(nx[i], ny[i]), (dens.get(dk2(nx[i], ny[i])) ?? 0) + 1);
  let maxD = 1;
  dens.forEach((v) => (maxD = Math.max(maxD, v)));
  const edge: number[] = [];
  for (let i = 0; i < n; i++) {
    if (w[i] > 0.0052 || ny[i] > 0.55) continue;
    const isTip = kids[i] === 0;
    const c = isTip ? 8 : w[i] < 0.0028 ? 3 : 1;
    const dd = (dens.get(dk2(nx[i], ny[i])) ?? 0) / maxD;
    for (let k = 0; k < c; k++) {
      const a = R() * Math.PI * 2, r = Math.pow(R(), 0.7) * (isTip ? 0.026 : 0.017);
      const lx = nx[i] + Math.cos(a) * r * 1.15;
      const ly = ny[i] + Math.sin(a) * r * 0.9 + r * 0.25;       // leaves droop a little
      const rx = (lx - CROWN[0]) / 0.36, ry = (ly - CROWN[1]) / 0.20;
      const rho = Math.min(1.3, Math.hypot(rx, ry));
      // backlit by the moon: the rim and the moon-side are lit, the inside is wine-dark
      const facing = Math.max(0, (rx * 0.9 - ry * 0.15) / Math.max(0.2, rho));
      let tone = 0.10 + 0.34 * Math.pow(rho, 1.6) + 0.30 * facing * rho + 0.30 * (1 - dd) * rho + (R() - 0.5) * 0.28;
      tone = Math.min(1, Math.max(0.02, tone));
      const hot = R() < 0.035 + 0.05 * rho * facing ? 1 : 0;
      const size = 0.0068 + R() * 0.0055 + (isTip ? 0.0018 : 0);
      leaves.push(lx, ly, size, R() * Math.PI * 2, tone, R() * 6.283, sway(i), hot);
      if (rho > 0.82 && R() < 0.05) edge.push(lx, ly);
    }
  }

  return {
    segs: new Float32Array(segs),
    segCount: segs.length / 8,
    leaves: new Float32Array(leaves),
    leafCount: leaves.length / 8,
    crownEdge: new Float32Array(edge),
    crown: CROWN,
  };
}

/* ------------------------------------------------------------------------------------------- rendering */

const SEG_VERT = /* glsl */ `
precision highp float;
in vec3 position;                 // x: along 0..1, y: across -1..1
in vec4 aAB; in vec4 aWK;         // start, end / widthA, widthB, swayA, swayB
uniform vec2 uView; uniform vec4 uWindT;  // (aspect shift, -), (time, wind, gust, -)
uniform float uAspect;
uniform vec2 uMoon;
out float vAcross; out float vAlong; out float vRim; out float vW;

vec2 swayOf(vec2 p, float k){
  float t = uWindT.x, wd = uWindT.y;
  float a = sin(t*0.9 + p.x*4.0 + p.y*2.5) * 0.55 + sin(t*0.37 + p.x*1.7 - p.y) * 0.45;
  float lean = 0.004 + 0.014 * wd;
  return vec2(a * lean * (0.5 + wd) + wd * 0.010, a * lean * 0.25) * k * k;
}
void main(){
  vec2 A = aAB.xy + swayOf(aAB.xy, aWK.z);
  vec2 B = aAB.zw + swayOf(aAB.zw, aWK.w);
  vec2 d = B - A; float len = max(length(d), 1e-5); d /= len;
  vec2 n = vec2(-d.y, d.x);
  float w = mix(aWK.x, aWK.y, position.x);
  float t = position.x;
  vec2 p = mix(A, B, t) + d * (t*2.0 - 1.0) * 0.5 * w + n * position.y * 0.5 * w;
  p.x += uView.x;
  vAcross = position.y; vAlong = t; vW = w;
  vec2 toMoon = normalize(uMoon - p);
  vRim = position.y * sign(dot(n, toMoon)) * smoothstep(0.0, 0.2, abs(dot(n, toMoon)));
  gl_Position = vec4(p.x / uAspect * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0);
}
`;
const SEG_FRAG = /* glsl */ `
precision highp float;
in float vAcross; in float vAlong; in float vRim; in float vW;
uniform vec3 uBark; uniform vec3 uRimCol;
out vec4 outColor;
void main(){
  float rim = smoothstep(0.35, 1.0, vRim) * smoothstep(0.004, 0.02, vW);
  vec3 c = uBark + uRimCol * rim;
  outColor = vec4(c, 1.0);
}
`;
const LEAF_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec4 aPS;        // x, y, size, rot
in vec4 aTP;        // tone, phase, sway, hot
uniform vec2 uView; uniform vec4 uWindT;
uniform float uAspect;
out vec2 vUv; out float vTone; out float vHot;
void main(){
  float t = uWindT.x, wd = uWindT.y;
  vec2 p0 = aPS.xy;
  float k = aTP.z;
  float a = sin(t*0.9 + p0.x*4.0 + p0.y*2.5) * 0.55 + sin(t*0.37 + p0.x*1.7 - p0.y) * 0.45;
  float lean = 0.004 + 0.014 * wd;
  vec2 sw = vec2(a * lean * (0.5 + wd) + wd * 0.010, a * lean * 0.25) * k * k;
  float flutter = sin(t*(2.4 + 3.0*wd) + aTP.y) * (0.004 + 0.012*wd) * (0.3 + k);
  float rot = aPS.w + sin(t*(1.6 + 2.0*wd) + aTP.y*1.7) * (0.25 + 0.5*wd);
  vec2 q = position.xy * aPS.z;
  q = vec2(q.x*cos(rot) - q.y*sin(rot), q.x*sin(rot) + q.y*cos(rot));
  vec2 p = p0 + sw + vec2(flutter, flutter*0.4) + q;
  p.x += uView.x;
  vUv = position.xy; vTone = aTP.x; vHot = aTP.w;
  gl_Position = vec4(p.x / uAspect * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0);
}
`;
const LEAF_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv; in float vTone; in float vHot;
uniform vec3 uC0, uC1, uC2, uC3;
out vec4 outColor;
void main(){
  float u = vUv.x, v = vUv.y;
  float width = 0.62 * pow(max(0.0, 1.0 - u*u), 0.85);
  float a = 1.0 - smoothstep(width - 0.12, width, abs(v));
  if (a < 0.02 || abs(u) > 1.0) discard;
  float tone = clamp(vTone + 0.18 * u + (vHot > 0.5 ? 0.35 : 0.0), 0.0, 1.0);
  vec3 c = tone < 0.34 ? mix(uC0 * 0.55, uC0, tone / 0.34)
         : tone < 0.62 ? mix(uC0, uC1, (tone - 0.34) / 0.28)
         : tone < 0.86 ? mix(uC1, uC2, (tone - 0.62) / 0.24)
         : mix(uC2, uC3, (tone - 0.86) / 0.14);
  outColor = vec4(c, 1.0);
}
`;

export interface TreeStyle {
  bark: THREE.Color;
  rim: THREE.Color;
  leaf: [THREE.Color, THREE.Color, THREE.Color, THREE.Color];
  moon: [number, number];
}

export class TreeLayer {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly data: TreeData;
  private segMat: THREE.RawShaderMaterial;
  private leafMat: THREE.RawShaderMaterial;
  private meshes: THREE.Mesh[] = [];
  private moonFrac = 0.55;

  constructor(seed = 7) {
    this.data = generateTree(seed);
    const d = this.data;
    const quad = new THREE.BufferGeometry();
    quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    const leafQuad = new THREE.BufferGeometry();
    leafQuad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    leafQuad.setIndex([0, 1, 2, 0, 2, 3]);

    const sg = new THREE.InstancedBufferGeometry();
    sg.index = quad.index;
    sg.setAttribute('position', quad.getAttribute('position'));
    const ab = new Float32Array(d.segCount * 4), wk = new Float32Array(d.segCount * 4);
    for (let i = 0; i < d.segCount; i++) {
      for (let k = 0; k < 4; k++) { ab[i * 4 + k] = d.segs[i * 8 + k]; wk[i * 4 + k] = d.segs[i * 8 + 4 + k]; }
    }
    sg.setAttribute('aAB', new THREE.InstancedBufferAttribute(ab, 4));
    sg.setAttribute('aWK', new THREE.InstancedBufferAttribute(wk, 4));
    sg.instanceCount = d.segCount;

    const lg = new THREE.InstancedBufferGeometry();
    lg.index = leafQuad.index;
    lg.setAttribute('position', leafQuad.getAttribute('position'));
    const ps = new Float32Array(d.leafCount * 4), tp = new Float32Array(d.leafCount * 4);
    for (let i = 0; i < d.leafCount; i++) {
      for (let k = 0; k < 4; k++) { ps[i * 4 + k] = d.leaves[i * 8 + k]; tp[i * 4 + k] = d.leaves[i * 8 + 4 + k]; }
    }
    lg.setAttribute('aPS', new THREE.InstancedBufferAttribute(ps, 4));
    lg.setAttribute('aTP', new THREE.InstancedBufferAttribute(tp, 4));
    lg.instanceCount = d.leafCount;

    const common = {
      uView: { value: new THREE.Vector2(0, 0) },
      uWindT: { value: new THREE.Vector4(0, 0, 0, 0) },
      uAspect: { value: 1.78 },
    };
    this.segMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: SEG_VERT,
      fragmentShader: SEG_FRAG,
      depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: false,
      uniforms: { ...common, uMoon: { value: new THREE.Vector2(0.9, 0.36) }, uBark: { value: new THREE.Color(0x030305) }, uRimCol: { value: new THREE.Color(0x414550) } },
    });
    this.leafMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: LEAF_VERT,
      fragmentShader: LEAF_FRAG,
      depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: false,
      uniforms: { ...common, uC0: { value: new THREE.Color() }, uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() }, uC3: { value: new THREE.Color() } },
    });
    // a leaf quad spans -1..1 so its half-size is `size`; stored size is the half length
    const segMesh = new THREE.Mesh(sg, this.segMat);
    const leafMesh = new THREE.Mesh(lg, this.leafMat);
    for (const m of [segMesh, leafMesh]) { m.frustumCulled = false; this.scene.add(m); this.meshes.push(m); }
    this.setStyle({
      bark: new THREE.Color(0x030305),
      rim: new THREE.Color(0x414550),
      leaf: [new THREE.Color(0x450509), new THREE.Color(0x8e0d19), new THREE.Color(0xc51f30), new THREE.Color(0xe83a43)],
      moon: [0.9, 0.36],
    });
  }

  setStyle(s: TreeStyle) {
    this.segMat.uniforms.uBark.value.copy(s.bark);
    this.segMat.uniforms.uRimCol.value.copy(s.rim);
    this.moonFrac = s.moon[0];
    (this.segMat.uniforms.uMoon.value as THREE.Vector2).set(s.moon[0] * 1.78, s.moon[1]);
    ['uC0', 'uC1', 'uC2', 'uC3'].forEach((k, i) => this.leafMat.uniforms[k].value.copy(s.leaf[i]));
  }

  render(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, time: number, wind: number, gust: number) {
    const aspect = target.width / target.height;
    const shift = 0.20 * (aspect - 1.78);   // keep the tree in the left third on any aspect ratio
    for (const m of [this.segMat, this.leafMat]) {
      m.uniforms.uView.value.set(shift, 0);
      m.uniforms.uWindT.value.set(time, wind, gust, 0);
      m.uniforms.uAspect.value = aspect;
    }
    (this.segMat.uniforms.uMoon.value as THREE.Vector2).x = this.moonFrac * aspect;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.segMat.dispose();
    this.leafMat.dispose();
    for (const m of this.meshes) m.geometry.dispose();
  }
}
