import * as THREE from 'three';
import { REGIONS, Region } from './anatomy';
import { buildSdfArray, SDF_RANGE } from './sdf';

const MAXR = 512;

const VERT = /* glsl */ `
out vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/**
 * Procedural figure shader. For every pixel it walks the anatomical regions back-to-front,
 * reads each region's signed distance field and derives:
 *   inflated height profile -> normal;  drapery folds / hair strands -> normal perturbation;
 *   key light + rim light + metal reflection + AO;  soft contact shadows cast by nearer regions.
 * Output is premultiplied (rgb * a, a) so that it can be composited as an ASCII layer.
 */
const FRAG = /* glsl */ `
precision highp float;
precision highp sampler2DArray;
in vec2 vUv;
out vec4 outColor;

#define MAXR ${MAXR}
#define SDR ${SDF_RANGE.toFixed(1)}

uniform sampler2DArray uSdf;
uniform int uCount;
uniform int uGroupMask;      // bit0 body, bit1 head, bit2 sword
uniform sampler2D uParams;   // 5 texels per region: A tone,puff,foldAmp,foldFreq | B foldAngle,foldWarp,radial,kind | C spec,rim,wind,ao | D foldOrg.xy,group,red | E bbox
uniform vec2 uRes;           // target resolution (px)
uniform vec4 uXf;            // origin.xy (px, top-left based), scale (px per unit), unused
uniform float uTime;
uniform vec3 uLight;
uniform float uKey, uRimK, uShadowK, uAmbient;
uniform vec2 uWindDir;
uniform float uWind;
uniform float uBreath;

// ---- noise
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<3;i++){ s+=a*vnoise(p); p*=2.03; a*=0.5; } return s; }

// Per-region deformation driven by the global wind (shared with cloth, vegetation and particles).
vec2 swayUv(vec2 uv0, vec2 pu, float w, int i){
  // breathing: the chest/shoulders/head rise and fall by ~1.5 units
  uv0.y -= uBreath * 0.0015 * smoothstep(660.0, 420.0, pu.y);
  if (w <= 0.0) return uv0;
  int mode = int(texelFetch(uParams, ivec2(5, i), 0).x + 0.5);
  float fi = float(i);
  if (mode == 1){
    // strand flowing downwind: travelling wave along x, amplitude grows away from the root
    float grow = clamp((pu.x - 440.0) / 220.0, 0.0, 1.0);
    float wave = sin(pu.x * 0.034 - uTime * (3.0 + 2.0 * uWind) + fi * 1.3) + 0.5 * sin(pu.x * 0.071 - uTime * 5.3 + fi * 2.1);
    uv0.y -= w * uWind * grow * wave * 0.0085;
    uv0.y += w * uWind * grow * grow * 0.012;   // lift in strong wind
  } else if (mode == 2){
    // hanging strand / sash: sways sideways, amplitude grows with the distance below the root
    float grow = clamp((pu.y - 300.0) / 300.0, 0.0, 1.0);
    float wave = sin(pu.y * 0.03 - uTime * (2.4 + 1.6 * uWind) + fi) + 0.4 * sin(pu.y * 0.07 - uTime * 4.6 + fi * 1.9);
    uv0.x -= w * uWind * grow * (0.006 * wave + 0.011);
  } else {
    float sway = w * uWind * (0.6*sin(uTime*1.3 + pu.y*0.012 + fi) + 0.4*sin(uTime*2.1 + pu.x*0.01));
    uv0.x -= sway * (pu.y - 380.0) * 0.00012 * uWindDir.x;
  }
  return uv0;
}
float sdAt(vec2 uv, int i){ return (texture(uSdf, vec3(uv, float(i))).r - 0.5) * (2.0*SDR); }

void main(){
  vec2 frag = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 pu = (frag - uXf.xy) / uXf.z;       // figure units
  float pxU = 1.0 / uXf.z;                 // units per output pixel
  vec2 uv0 = pu / 1000.0;

  vec3 acc = vec3(0.0);
  float alpha = 0.0;

  vec3 L = normalize(uLight);
  vec2 L2 = normalize(L.xy);
  const vec2 rimDir = vec2(0.86, -0.28);
  const vec2 keyEdgeDir = vec2(-0.72, -0.69);

  // pass A (front -> back): find the top-most fully opaque solid region; everything below it is hidden
  int startIdx = 0;
  for (int i = MAXR - 1; i >= 0; i--){
    if (i >= uCount) continue;
    vec4 E = texelFetch(uParams, ivec2(4, i), 0);
    if (pu.x < E.x || pu.x > E.z || pu.y < E.y || pu.y > E.w) continue;
    vec4 B = texelFetch(uParams, ivec2(1, i), 0);
    if (B.w > 4.5) continue;                       // decals never occlude
    vec4 Dd = texelFetch(uParams, ivec2(3, i), 0);
    if ((uGroupMask & (1 << int(Dd.z + 0.5))) == 0) continue;
    vec4 C = texelFetch(uParams, ivec2(2, i), 0);
    if (sdAt(swayUv(uv0, pu, C.z, i), i) > 2.5 * pxU + 30.0) { startIdx = i; break; }
  }

  for (int i = 0; i < MAXR; i++){
    if (i >= uCount) break;
    if (i < startIdx) continue;
    vec4 E = texelFetch(uParams, ivec2(4, i), 0);
    if (pu.x < E.x || pu.x > E.z || pu.y < E.y || pu.y > E.w) continue;
    vec4 A = texelFetch(uParams, ivec2(0, i), 0);
    vec4 B = texelFetch(uParams, ivec2(1, i), 0);
    vec4 C = texelFetch(uParams, ivec2(2, i), 0);
    vec4 Dd = texelFetch(uParams, ivec2(3, i), 0);
    int grp = int(Dd.z + 0.5);
    if ((uGroupMask & (1 << grp)) == 0) continue;
    int kind = int(B.w + 0.5);

    // wind sway: horizontal shear that grows towards the free parts of the region (weight C.z)
    vec2 uv = swayUv(uv0, pu, C.z, i);
    float sd = sdAt(uv, i);
    if (sd < -2.0 - pxU) {
      continue;
    }

    float cov = smoothstep(-0.5*pxU, 0.5*pxU, sd);

    // shadow cast by this region onto what is already composited below it
    if (kind < 5 && alpha > 0.0){
      float s1 = sdAt(uv0 + L2*(10.0/1000.0), i);
      float s2 = sdAt(uv0 + L2*(26.0/1000.0), i);
      float sh = 0.55*smoothstep(-3.0, 5.0, s1) + 0.45*smoothstep(-3.0, 5.0, s2);
      acc *= 1.0 - uShadowK * sh * (1.0 - cov) * 0.55;
    }
    if (cov <= 0.0) continue;

    vec2 p = uv * 1000.0;
    float e = 1.5;
    float gx = sdAt(uv + vec2(e/1000.0, 0.0), i) - sdAt(uv - vec2(e/1000.0, 0.0), i);
    float gy = sdAt(uv + vec2(0.0, e/1000.0), i) - sdAt(uv - vec2(0.0, e/1000.0), i);
    vec2 g = vec2(gx, gy) / (2.0*e);          // inward gradient
    float gl = length(g);
    vec2 gn = gl > 1e-4 ? g / gl : vec2(0.0);

    float puff = max(A.y, 1.0);
    float s = clamp(sd / puff, 0.0, 1.0);
    float q = 1.0 - s;
    float sq = sqrt(max(1.0 - q*q, 0.0));
    float hp = q / max(sq, 0.22);             // dh/dsd (capped)
    vec3 n = normalize(vec3(-gn * min(hp, 3.2) * 0.82, 1.0));

    // ---- drapery folds / strands
    float fold = 0.0;
    vec2 tdir = vec2(1.0, 0.0);
    if (A.z > 0.0 || kind == 2){
      float qf;
      float warp = fbm(p*0.012 + float(i)*3.7) - 0.5;
      if (B.z < 0.5){
        vec2 d = vec2(cos(B.x), sin(B.x));
        vec2 perp = vec2(-d.y, d.x);
        qf = dot(p, perp) * A.w + warp * B.y * 14.0;
        tdir = perp;
      } else {
        vec2 r = p - Dd.xy;
        float ang = atan(r.y, r.x);
        qf = ang * A.w + warp * B.y * 12.0 + length(r) * 0.01;
        tdir = normalize(vec2(-r.y, r.x) + 1e-4);
      }
      float inner = smoothstep(0.0, puff*0.5, sd);
      fold = cos(qf);
      n.xy += tdir * fold * A.z * (0.35 + 0.65*inner);
      n = normalize(n);
    }

    // ---- lighting
    float nl = dot(n, L);
    float wrapK = (kind == 1) ? 0.32 : 0.12;
    float diff = clamp((nl + wrapK) / (1.0 + wrapK), 0.0, 1.0);
    float key = pow(diff, 1.25);

    vec2 outw = -gn;
    float edgeW = 6.0 + puff*0.18;
    float edge = 1.0 - smoothstep(0.0, edgeW, sd);
    float rim = pow(clamp(dot(outw, rimDir), 0.0, 1.0), 1.4) * edge;
    float keyEdge = pow(clamp(dot(outw, keyEdgeDir), 0.0, 1.0), 1.6) * edge;

    float ao = mix(1.0 - C.w, 1.0, smoothstep(0.0, puff*0.9, sd));

    vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
    float ndh = max(dot(n, H), 0.0);

    float tone = A.x;
    float lit;
    vec3 col;
    if (kind == 0){            // cloth
      float weave = 0.93 + 0.07*vnoise(p*0.9);
      lit = (uAmbient + key * uKey) * ao;
      col = vec3(tone * lit * weave);
      col += vec3(rim * 0.55 * uRimK * C.y + keyEdge * 0.22 * C.y);
    } else if (kind == 1){     // skin
      lit = (uAmbient*1.2 + key * uKey) * ao;
      col = vec3(tone * lit);
      col += vec3(rim * 0.5 * uRimK * C.y + keyEdge * 0.38 * C.y);
      col += vec3(pow(ndh, 16.0) * 0.08);
    } else if (kind == 2){     // hair
      float strand = 0.5 + 0.5*sin(dot(p, tdir*vec2(1.0,1.0)) * 1.1 + fbm(p*0.05)*8.0);
      vec3 T3 = normalize(vec3(tdir, 0.0));
      float sinTH = sqrt(max(1.0 - pow(dot(T3, H), 2.0), 0.0));
      float hs = pow(sinTH, 24.0) * (0.35 + 0.65*strand);
      lit = (uAmbient*0.6 + key * uKey * 0.5) * ao;
      col = vec3(tone * lit * (0.6 + 0.8*strand));
      col += vec3(hs * 0.5 * C.x * key + rim * 0.85 * uRimK * C.y + keyEdge * 0.55 * C.y);
    } else if (kind == 3){     // polished metal / steel
      float env = 0.5 + 0.5*cos(n.x*3.6 + n.y*1.9 + 0.8);
      float bands = smoothstep(0.35, 0.8, env);
      lit = (0.12 + 0.55*bands + 0.35*key) * uKey;
      col = vec3(tone * lit);
      col += vec3(pow(ndh, 60.0) * C.x * 0.9 + rim * 0.7 * uRimK * C.y + keyEdge * 0.6 * C.y);
    } else if (kind == 4){     // leather
      lit = (uAmbient*0.8 + key * uKey * 0.8) * ao;
      col = vec3(tone * lit);
      col += vec3(pow(ndh, 28.0) * C.x * 0.55 + rim * 0.6 * uRimK * C.y + keyEdge * 0.45 * C.y);
    } else if (kind == 5){     // shadow decal
      acc *= mix(1.0, tone, cov);
      continue;
    } else {                   // glint decal
      acc += vec3(tone) * cov * 0.85 * alpha;
      continue;
    }
    col = max(col, vec3(0.0));
    col = mix(col, vec3(col.r, col.g*0.1, col.b*0.1)*1.5, Dd.w);
    acc = mix(acc, col, cov);
    alpha = max(alpha, cov);
  }
  outColor = vec4(acc * alpha, alpha);
}
`;

export interface FigureParams {
  light: THREE.Vector3;
  key: number;
  rim: number;
  shadow: number;
  ambient: number;
}

export class FigureRenderer {
  readonly material: THREE.ShaderMaterial;
  private mesh: THREE.Mesh;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly sdf: THREE.DataArrayTexture;
  private params: THREE.DataTexture;
  readonly regions: Region[];
  readonly buildMs: number;

  constructor(regions: Region[] = REGIONS) {
    this.regions = regions;
    if (regions.length > MAXR) throw new Error('too many regions');
    const t0 = performance.now();
    const built = buildSdfArray(regions);
    this.sdf = built.texture;
    this.buildMs = performance.now() - t0;

    const grp = { body: 0, head: 1, sword: 2 } as const;
    const data = new Float32Array(6 * 4 * Math.max(1, regions.length));
    regions.forEach((r, i) => {
      const m = r.mat;
      const o = i * 24;
      data.set([m.tone, m.puff, m.foldAmp, m.foldFreq], o);
      data.set([m.foldAngle, m.foldWarp, m.radial, m.kind], o + 4);
      data.set([m.spec, m.rim, m.wind, m.ao], o + 8);
      data.set([m.foldOrg[0], m.foldOrg[1], grp[r.group], m.red], o + 12);
      data.set(built.bounds[i], o + 16);
      data.set([m.windMode, 0, 0, 0], o + 20);
    });
    // layout: width 6 texels, height = regions  (texel (k, i) = k-th vec4 of region i)
    this.params = new THREE.DataTexture(data, 6, Math.max(1, regions.length), THREE.RGBAFormat, THREE.FloatType);
    this.params.minFilter = this.params.magFilter = THREE.NearestFilter;
    this.params.needsUpdate = true;

    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uSdf: { value: this.sdf },
        uCount: { value: regions.length },
        uGroupMask: { value: 7 },
        uParams: { value: this.params },
        uRes: { value: new THREE.Vector2(1, 1) },
        uXf: { value: new THREE.Vector4(0, 0, 1, 0) },
        uTime: { value: 0 },
        uLight: { value: new THREE.Vector3(-0.55, -0.6, 0.62) },
        uKey: { value: 1.0 },
        uRimK: { value: 1.0 },
        uShadowK: { value: 1.0 },
        uAmbient: { value: 0.16 },
        uWindDir: { value: new THREE.Vector2(1, 0) },
        uWind: { value: 0 },
        uBreath: { value: 0 },
      },
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  /**
   * @param xf origin (px, top-left based) of the 1000-unit figure box and px-per-unit scale
   * @param groupMask which anatomical groups to draw (bit0 body, bit1 head, bit2 sword)
   */
  render(
    renderer: THREE.WebGLRenderer,
    target: THREE.WebGLRenderTarget,
    xf: { x: number; y: number; scale: number },
    time: number,
    p: FigureParams,
    wind: number,
    groupMask = 7,
    breath = 0,
  ) {
    const u = this.material.uniforms;
    u.uRes.value.set(target.width, target.height);
    u.uXf.value.set(xf.x, xf.y, xf.scale, 0);
    u.uTime.value = time;
    u.uLight.value.copy(p.light);
    u.uKey.value = p.key;
    u.uRimK.value = p.rim;
    u.uShadowK.value = p.shadow;
    u.uAmbient.value = p.ambient;
    u.uWind.value = wind;
    u.uBreath.value = breath;
    u.uGroupMask.value = groupMask;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(this.scene, this.cam);
  }

  dispose() {
    this.sdf.dispose();
    this.material.dispose();
    this.mesh.geometry.dispose();
  }
}
