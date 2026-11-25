import * as THREE from 'three';

/**
 * Grass built from thousands of individual blades (instanced tapered strips), not painted: every blade has its own
 * height, width, lean, curvature, phase and tone; blades grow in clumps with breathing gaps between them; a travelling
 * gust field bends each one with regional lag, so the field undulates like the reference footage.
 *
 * Coordinates are "q units" (y 0..1 from the top, x in screen heights) authored for a 16:9 screen; the vertex shader
 * stretches x to the real aspect so the composition keeps its fractions of the width.
 */

export type BladeKind = 'back' | 'front';

const WMAX = 1.78;
const REF_ASPECT = 1.78;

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
const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Ground profile shared with the painter's shader (u = x / aspect, aspect fixed to the 16:9 reference for placement). */
export function groundY(x: number, aspect = REF_ASPECT): number {
  const u = x / aspect;
  const hill = 0.848 + 0.09 * sstep(0.2, 0.47, u);
  const rockStep = 0.935 - 0.15 * sstep(0.62, 0.745, u);
  const g = Math.min(0.93, Math.min(hill, rockStep));
  const rough = 0.006 * Math.sin(x * 23) + 0.004 * Math.sin(x * 57 + 1) + 0.003 * Math.sin(x * 131);
  return g + rough * (0.35 + 0.65 * sstep(0.55, 0.78, u));
}

/** pond ellipse of the painter (reference aspect) */
export function inPond(x: number, y: number, pad = 0): boolean {
  const px = (x - REF_ASPECT * 0.56) / (REF_ASPECT * 0.265 + pad);
  const py = (y - 0.945) / (0.062 + pad);
  return px * px + py * py < 1;
}

export interface BladeData {
  /** per blade: baseX, baseY, height, width */
  a: Float32Array;
  /** per blade: lean, phase, tone, hot */
  b: Float32Array;
  count: number;
}

interface Band {
  n: number;
  x0: number; x1: number;
  y0: number; y1: number;
  h0: number; h1: number;
  w0: number; w1: number;
  /** follow the ground profile instead of a flat y range (tufts on rock and hillock) */
  onGround?: boolean;
  /** skip the pond ellipse */
  dry?: boolean;
  /** relative density along x (0..1) */
  density?: (x: number) => number;
  tone: number;
  clump: number;
}

const BANDS: Record<BladeKind, Band[]> = {
  back: [
    { n: 4600, x0: 0, x1: WMAX, y0: 0.862, y1: 0.915, h0: 0.034, h1: 0.075, w0: 0.0024, w1: 0.0036, dry: true, tone: 0.22, clump: 0.012 },
    { n: 3000, x0: 0, x1: WMAX, y0: 0.905, y1: 0.975, h0: 0.065, h1: 0.14, w0: 0.0030, w1: 0.0048, dry: true, tone: 0.34, clump: 0.016 },
    { n: 1100, x0: 0.0, x1: 0.95, y0: 0, y1: 0, h0: 0.035, h1: 0.095, w0: 0.0028, w1: 0.0042, onGround: true, dry: true, tone: 0.40, clump: 0.012 },
    { n: 900, x0: 1.28, x1: WMAX, y0: 0, y1: 0, h0: 0.04, h1: 0.11, w0: 0.0030, w1: 0.0046, onGround: true, dry: true, tone: 0.40, clump: 0.012 },
  ],
  front: [
    { n: 1500, x0: 0, x1: WMAX, y0: 0.965, y1: 1.02, h0: 0.10, h1: 0.20, w0: 0.0038, w1: 0.0062, density: (x) => 0.12 + 0.88 * sstep(0.25, 0.75, Math.abs(x - 1.0)), tone: 0.42, clump: 0.02 },
    { n: 900, x0: 0, x1: WMAX, y0: 1.0, y1: 1.07, h0: 0.17, h1: 0.34, w0: 0.0048, w1: 0.0078, density: (x) => 0.08 + 0.92 * sstep(0.4, 1.0, Math.abs(x - 1.0)), tone: 0.52, clump: 0.026 },
  ],
};

export function generateBlades(kind: BladeKind, seed = 11): BladeData {
  const R = rng(seed + (kind === 'front' ? 101 : 0));
  const out: number[] = [];
  const out2: number[] = [];
  for (const band of BANDS[kind]) {
    const clumps = Math.max(8, Math.round(band.n / 9));
    const cx: number[] = [], cy: number[] = [], clean: number[] = [], ch: number[] = [], ct: number[] = [];
    for (let i = 0; i < clumps; i++) {
      cx.push(band.x0 + R() * (band.x1 - band.x0));
      cy.push(band.y0 + R() * (band.y1 - band.y0));
      clean.push((R() - 0.5) * 1.1);
      ch.push(0.7 + R() * 0.6);
      ct.push(R());
    }
    let made = 0, guard = 0;
    while (made < band.n && guard++ < band.n * 12) {
      const c = Math.floor(R() * clumps);
      const gx = (R() + R() + R() - 1.5) * band.clump * 2.2;
      const x = cx[c] + gx;
      if (x < band.x0 || x > band.x1) continue;
      let y: number;
      if (band.onGround) y = groundY(x) + (R() - 0.2) * 0.008;
      else y = cy[c] + (R() + R() - 1) * 0.012;
      if (!band.onGround && (y < band.y0 - 0.01)) continue;
      if (band.dry && inPond(x, y, 0.012)) continue;
      // breathing gaps: a slow density field removes whole stretches
      const gap = vnoise(x * 9 + (band.y0 * 40), y * 3 + 5);
      const dens = (band.density ? band.density(x) : 1) * (0.25 + 0.95 * gap);
      if (R() > dens) continue;
      const t = R();
      const h = (band.h0 + (band.h1 - band.h0) * Math.pow(R(), 1.3)) * ch[c];
      const w = band.w0 + (band.w1 - band.w0) * R();
      const lean = clean[c] * 0.9 + (R() - 0.5) * 0.7;
      out.push(x, y, h, w);
      out2.push(lean, R() * 6.2832, Math.min(1, band.tone * (0.55 + 0.9 * ct[c]) * (0.7 + 0.6 * t)), R() < 0.07 ? 1 : 0);
      made++;
    }
  }
  // far blades first: painter's algorithm (sorted by base y)
  const n = out.length / 4;
  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => out[i * 4 + 1] - out[j * 4 + 1]);
  const a = new Float32Array(n * 4), b = new Float32Array(n * 4);
  order.forEach((src, dst) => {
    for (let k = 0; k < 4; k++) { a[dst * 4 + k] = out[src * 4 + k]; b[dst * 4 + k] = out2[src * 4 + k]; }
  });
  return { a, b, count: n };
}

/* --------------------------------------------------------------------------------------------- rendering */

const SEGS = 9;

const VERT = /* glsl */ `
precision highp float;
in vec3 position;          // x: side -1/+1, y: along 0..1
in vec4 aA;                // baseX, baseY, height, width
in vec4 aB;                // lean, phase, tone, hot
uniform vec2 uView;        // x shift for aspect
uniform vec4 uWindT;       // time, wind, gust, -
uniform float uAspect;
uniform float uFront;
uniform vec2 uMoon;
out float vU; out float vSide; out float vTone; out float vHot; out float vDepth; out float vBend;

void main(){
  float u = position.y;
  float t = uWindT.x, wd = uWindT.y, gu = uWindT.z;
  vec2 base = aA.xy; float h = aA.z;
  // gust field: a wave that travels across the field (regional lag by x and y), a slower swell, per-blade flutter
  float g1 = sin(t*0.85 - base.x*2.3 + base.y*3.0);
  float g2 = sin(t*0.37 - base.x*0.9 + 1.3);
  float g3 = sin(t*1.9 + aB.y + base.x*5.0);
  float gust = g1*0.5 + g2*0.5;
  float amp = 0.10 + 0.34*wd + 0.18*gu;
  float bend = aB.x*0.30 + gust*amp + g3*0.05*(0.3 + wd);
  float curl = 0.35 * bend * u;                 // tips curl further than the stalk
  float ang = (bend + curl) * u * u * 1.15;     // bending angle accumulates toward the tip
  float dx = h * (sin(ang) * u * 0.9 + aB.x*0.06*u*u);
  float dy = h * u * (1.0 - 0.28*abs(sin(ang)));
  float w = aA.w * pow(max(1.0 - u, 0.0), 0.9) + 0.0004;
  vec2 p = base + vec2(dx, -dy);
  p.x = p.x * (uAspect / 1.78) + position.x * w * 0.5;
  p.x += uView.x;
  vU = u; vSide = position.x; vTone = aB.z; vHot = aB.w;
  vDepth = clamp((base.y - 0.86) / 0.2, 0.0, 1.0);
  vBend = bend;
  gl_Position = vec4(p.x / uAspect * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0);
}
`;

const FRAG = /* glsl */ `
precision highp float;
in float vU; in float vSide; in float vTone; in float vHot; in float vDepth; in float vBend;
uniform vec3 uB0, uB1, uB2, uB3, uFog;
uniform float uFront;
out vec4 outColor;
void main(){
  float tone = vTone;
  // a blade is dark at the root and catches light toward the tip; the side facing the moon (left) is rim lit
  float rim = smoothstep(0.1, 1.0, -vSide) * (0.35 + 0.65*smoothstep(0.1, 0.9, vU));
  float L = clamp(tone * (0.25 + 0.95*vU) + 0.35*rim*tone + (vHot > 0.5 ? 0.45*smoothstep(0.55, 1.0, vU) : 0.0), 0.0, 1.0);
  vec3 c = L < 0.34 ? mix(uB0, uB1, L/0.34) : L < 0.68 ? mix(uB1, uB2, (L-0.34)/0.34) : mix(uB2, uB3, (L-0.68)/0.32);
  // far blades dissolve into the cold mist
  c = mix(c, uFog * (0.4 + 0.6*vU), (1.0 - vDepth) * 0.55 * (1.0 - uFront));
  outColor = vec4(c, 1.0);
}
`;

export interface BladeStyle {
  blade: [THREE.Color, THREE.Color, THREE.Color, THREE.Color];
  fog: THREE.Color;
  moon: [number, number];
}

export class BladeField {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly data: BladeData;
  private mat: THREE.RawShaderMaterial;
  private mesh: THREE.Mesh;
  private moonFrac = 0.55;
  density = 1;

  constructor(readonly kind: BladeKind, seed = 11) {
    this.data = generateBlades(kind, seed);
    const d = this.data;
    // strip: SEGS+1 rows of 2 vertices
    const pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= SEGS; i++) {
      const u = i / SEGS;
      pos.push(-1, u, 0, 1, u, 0);
      if (i < SEGS) { const o = i * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(idx);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(d.a, 4));
    g.setAttribute('aB', new THREE.InstancedBufferAttribute(d.b, 4));
    g.instanceCount = d.count;
    this.mat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: false,
      uniforms: {
        uView: { value: new THREE.Vector2() },
        uWindT: { value: new THREE.Vector4() },
        uAspect: { value: 1.78 },
        uFront: { value: kind === 'front' ? 1 : 0 },
        uMoon: { value: new THREE.Vector2(1, 0.4) },
        uB0: { value: new THREE.Color() }, uB1: { value: new THREE.Color() }, uB2: { value: new THREE.Color() }, uB3: { value: new THREE.Color() },
        uFog: { value: new THREE.Color() },
      },
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  setStyle(s: BladeStyle) {
    ['uB0', 'uB1', 'uB2', 'uB3'].forEach((k, i) => this.mat.uniforms[k].value.copy(s.blade[i]));
    this.mat.uniforms.uFog.value.copy(s.fog);
    this.moonFrac = s.moon[0];
  }

  /** `amount` (0..1.5) scales how many blades are drawn */
  apply(amount: number) {
    this.density = amount;
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.floor(this.data.count * Math.min(1, amount));
  }

  render(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, time: number, wind: number, gust: number) {
    const aspect = target.width / target.height;
    const u = this.mat.uniforms;
    // keep the composition anchored like the painter (fractions of the width): scale x about the reference
    u.uView.value.set(0, 0);
    u.uWindT.value.set(time, wind, gust, 0);
    u.uAspect.value = aspect;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.mat.dispose();
    this.mesh.geometry.dispose();
  }
}
