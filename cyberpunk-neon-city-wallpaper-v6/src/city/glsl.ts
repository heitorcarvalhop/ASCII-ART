import { ARCH_GLSL } from './arch';
/**
 * GLSL for the procedural neon city. Every layer is one full-screen fragment shader that draws a band of buildings (or the
 * sky, or the atmosphere) into a half-float target: linear light, premultiplied by coverage. The ASCII pass then converts each
 * target to glyph cells. Coordinates: p.x in screen-heights (0..aspect), p.y in 0..1 with y up.
 */
export const COMMON = /* glsl */ `
float h11(float p){ p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p){
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++){ s += a * vn(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; }
  return s;
}
float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;

export const VERT = /* glsl */ `
out vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** wet-ground mirror: returns the sampling position and the reflection weight */
const MIRROR = /* glsl */ `
uniform vec4 uE;   // mirror line y (<0: none), strength, ripple, fade length
vec3 mirrorPos(vec2 p){
  if (uE.x < 0.0 || p.y >= uE.x) return vec3(p, 0.0);
  float d = uE.x - p.y;
  float rip = (vn(vec2(p.x * 34.0, d * 26.0 + uTime * 0.35)) - 0.5) * uE.z * (0.003 + d * 0.05);
  float fade = uE.y * exp(-d / uE.w);
  return vec3(p.x + rip, uE.x + d + rip * 0.4, fade);
}
`;

export const CITY_FRAG = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
${COMMON}
uniform float uAspect, uTime, uOff;
uniform vec4 uA;   // building width scale, min height, max height, baseline y
uniform vec4 uB;   // gap probability, seed, height shape, depth 0 (far) .. 1 (near)
uniform vec4 uC;   // window width, lit probability, sign probability, sign width
uniform vec4 uD;   // haze amount, rim width, rim gain, body lift
uniform vec4 uF;   // fog amount, fog scale, fog speed, fog top
uniform vec4 uG;   // neon gain, window gain, sign gain, vehicle gain
uniform vec3 uHaze, uBody, uRimL, uRimR, uWarm, uCool, uFog;
uniform vec3 uN[5];
uniform sampler2D uSigns;
uniform float uWordLen[32];
uniform vec2 uH;   // clear corridor: centre x, half width (buildings whose middle falls inside are removed)
float gPx;
${MIRROR}

vec3 neonPick(float r){
  if (r < 0.34) return uN[0];
  if (r < 0.64) return uN[1];
  if (r < 0.82) return uN[2];
  if (r < 0.93) return uN[3];
  return uN[4];
}
float bnd(float i){ return (i + 0.36 * (h11(i * 1.731 + uB.y * 7.0) * 2.0 - 1.0)) * uA.x; }
float bhgt(float j){
  float r1 = h11(j * 3.11 + uB.y), r2 = h11(j * 5.73 + uB.y * 2.0), r3 = h11(j * 1.37 + uB.y * 3.0);
  float h = mix(uA.y, uA.z, pow(r1, uB.z));
  h *= (r2 > 0.88) ? 1.4 : 1.0;
  // V6: distant lots come in clusters (a block of 2-4 neighbours shares a roofline level) so the skyline reads as massive blocks with stepped tops, not isolated needles
  if (uB.w < 0.5){
    float cid = floor(j / 3.0);
    float ch = mix(uA.y, uA.z, pow(h11(cid * 2.91 + uB.y * 4.0), 0.8));
    h = mix(h, ch * (0.9 + 0.2 * r3), 0.55);
  }
  float rrj = h11(j * 7.7 + uB.y * 1.3);
  if (rrj >= 0.52 && rrj < 0.66) h = uA.y + (h - uA.y) * 0.35;
  if (uH.y > 0.0 && abs((bnd(j) + bnd(j + 1.0)) * 0.5 - uH.x) < uH.y) return 0.0;
  return r3 <= 1.0 - uB.x ? h : 0.0;
}


// ---- wall materials: every building has one identity (concrete, corrugated metal, glass, brick, plaster + timber) so the walls between windows read
float fadeDet(float size){ return smoothstep(1.2, 3.0, size / max(gPx, 1e-4)); }   // a feature smaller than ~2 pixels averages out instead of aliasing
float seamL(float t, float w){ return 1.0 - smoothstep(0.0, w, min(fract(t), 1.0 - fract(t))); }
vec3 wallMat(float id, vec2 w, float j, out float spec){
  float S = max(uC.x, 0.007);
  vec3 tn = 0.55 + 0.45 * uBody / max(max(uBody.r, uBody.g), max(uBody.b, 1e-4));
  float stain = vn(vec2(w.x / (S * 1.3) + j * 3.1, w.y / (S * 9.0)));
  vec3 a;
  spec = 0.2;
  if (id < 1.0){          // board-marked dark concrete with form seams, pitting and rain stains
    a = vec3(0.115, 0.118, 0.13);
    float seam = clamp(seamL(w.x / (S * 6.0), 0.05) + seamL(w.y / (S * 4.0), 0.06), 0.0, 1.0);
    float pit = vn(w / (S * 0.8) + j);
    a *= (0.65 + 0.5 * pit) * (0.5 + 0.7 * stain) * (1.0 - 0.45 * seam * fadeDet(S * 0.3));
    spec = 0.15;
  } else if (id < 2.0){   // corrugated metal cladding with horizontal seams and rivets
    a = vec3(0.10, 0.12, 0.145);
    float rib = 0.62 + 0.38 * sin(w.x / (S * 0.55) * 6.2832);
    float seam = seamL(w.y / (S * 7.0), 0.05);
    float rivet = step(0.9, fract(w.y / (S * 7.0))) * step(0.5, fract(w.x / (S * 1.6)));
    a *= mix(1.0, rib, fadeDet(S * 0.55)) * (1.0 - 0.5 * seam) * (0.6 + 0.6 * stain);
    a += 0.08 * rivet * fadeDet(S * 0.5);
    spec = 0.7;
  } else if (id < 3.0){   // glass curtain wall: mullion grid, panes reflecting different amounts of sky
    vec2 pg = w / (S * vec2(2.4, 3.2));
    float mull = clamp(seamL(pg.x, 0.07) + seamL(pg.y, 0.07), 0.0, 1.0);
    float refl = vn(vec2(floor(pg.x) * 1.7 + j, floor(pg.y) * 0.9));
    a = vec3(0.035, 0.055, 0.085) * (0.7 + 1.6 * refl * refl) + vec3(0.07, 0.09, 0.12) * mull * 1.2 * fadeDet(S * 0.6);
    spec = 0.95;
  } else if (id < 4.0){   // aged brick: running bond, per-brick tone, dark mortar
    float row = floor(w.y / (S * 0.75));
    float bx = w.x / (S * 1.7) + 0.5 * mod(row, 2.0);
    float sh = h21(vec2(floor(bx), row) + j);
    vec2 bf = vec2(fract(bx), fract(w.y / (S * 0.75)));
    float mort = 1.0 - smoothstep(0.0, 0.14, min(min(bf.x, 1.0 - bf.x), min(bf.y, 1.0 - bf.y)));
    a = mix(vec3(0.20, 0.075, 0.055), vec3(0.12, 0.06, 0.06), sh) * (0.5 + 0.7 * stain);
    a = mix(a, vec3(0.07, 0.065, 0.07), mort * fadeDet(S * 0.5));
    spec = 0.1;
  } else {                // traditional: plaster panels framed by dark timber posts and beams
    a = vec3(0.17, 0.145, 0.12) * (0.6 + 0.6 * stain);
    float post = step(fract(w.x / (S * 4.5)), 0.12);
    float beam = step(fract(w.y / (S * 5.0)), 0.10);
    vec3 wood = vec3(0.11, 0.045, 0.035) * (0.7 + 0.5 * vn(vec2(w.x / (S * 8.0), w.y / (S * 0.5))));
    a = mix(a, wood, clamp(post + beam, 0.0, 1.0));
    spec = 0.2;
  }
  return a * tn;
}

// vertical hanging sign attached to the edge of building k (edges bl..br); accumulates its panel and its halo
void signOf(vec2 p, float k, float bl, float br, float s, inout vec4 sc, inout vec3 glow, inout vec3 spill, inout vec3 wide, inout float shade){
  float hk = bhgt(k);
  if (hk <= 0.0) return;
  float rs = h11(k * 13.37 + s * 7.1 + uB.y * 5.0);
  if (rs > uC.z) return;
  float r2 = h11(k * 3.3 + s * 1.9 + uB.y * 4.0), r3 = h11(k * 8.1 + s * 3.7 + uB.y * 6.0), r4 = h11(k * 2.2 + s * 9.1 + uB.y * 8.0);
  float ex = r2 < 0.5 ? bl : br;
  float wid = floor(h21(vec2(k * 1.9 + s * 0.7 + uB.y, 5.0)) * 32.0);
  // V6 sign hierarchy: a few landmark boards per near / mid layer are larger, carry a double frame and always show one of the signature words
  float big = step(0.84, h11(k * 5.9 + s * 4.3 + uB.y * 3.0)) * step(0.3, uB.w);
  if (big > 0.5){
    float pk = floor(h11(k * 7.9 + s + uB.y) * 6.0);
    wid = pk < 1.0 ? 0.0 : (pk < 2.0 ? 4.0 : (pk < 3.0 ? 3.0 : (pk < 4.0 ? 7.0 : (pk < 5.0 ? 16.0 : 18.0))));   // 夜市, 新世界, 龍, ラーメン, 電脳街, 大酒店
  }
  float wl = uWordLen[int(wid)];
  float sw = uC.w * (0.75 + 0.6 * r3) * (1.0 + 0.55 * big);
  float sl = sw * (wl * 1.08 + 0.32 + 0.4 * r4);
  float yt = min(uA.w + hk * (0.40 + 0.5 * h11(k * 4.4 + s * 2.7)), uA.w + hk);
  float yb = yt - sl;
  vec2 c = vec2(ex, (yt + yb) * 0.5);
  vec2 hs = vec2(sw * 0.5, sl * 0.5);
  vec2 d = abs(p - c) - hs;
  float dm = max(d.x, d.y);
  float outside = length(max(d, 0.0));
  vec3 col = neonPick(h11(k * 6.6 + s * 5.3 + uB.y));
  float ph = h11(k * 9.1 + s) * 40.0;
  float pulse = 0.82 + 0.18 * sin(uTime * (1.1 + 2.0 * r3) + ph);
  float flick = 1.0 - 0.9 * step(0.992, h21(vec2(k + s * 3.0, floor(uTime * 4.0 + ph))));
  float em = pulse * flick * uG.x * uG.z;
  if (dm >= 0.0){
    float r1 = min(sw * 0.9, 0.02);
    glow += col * 0.30 * exp(-outside / r1) * em;
    // the sign is a light source: it lights the wall around it (applied to the wall albedo later) and the air in front of it (mist)
    spill += col * exp(-outside / min(sw * 2.6, 0.07 + 0.05 * big)) * em * clamp(0.05 / sw, 0.4, 1.0) * (1.0 + 0.6 * big);   // V6: landmark boards light their neighbours more widely   // big boards spill proportionally less so they do not flood the facade
    wide += col * 0.5 * exp(-outside / min(sw * 5.0, 0.16)) * em;
    // physical mounting: drop shadow on the wall and two brackets back to the building
    vec2 ds = abs(p - c - vec2(0.005, -0.005)) - hs;
    if (max(ds.x, ds.y) < 0.0) shade = min(shade, 0.5);
    float dir = r2 < 0.5 ? 1.0 : -1.0;
    for (int ai = 0; ai < 2; ai++){
      float ay = ai == 0 ? yt - 0.12 * sl : yb + 0.12 * sl;
      float ax0 = ex + dir * hs.x, ax1 = ex + dir * (hs.x + 0.012);
      if (p.x > min(ax0, ax1) && p.x < max(ax0, ax1) && abs(p.y - ay) < 0.0017) sc = vec4(vec3(0.07, 0.075, 0.09) + col * 0.05, 1.0);
    }
    return;
  }
  vec2 q = p - (c - hs);
  float su = q.x / sw, sv = 1.0 - q.y / sl;
  float bw = sw * 0.075;
  float edge = min(min(q.x, sw - q.x), min(q.y, sl - q.y));
  float frame = 1.0 - smoothstep(bw * 0.6, bw, edge);
  float pad = 0.5 * (sl - sw * wl * 1.08);
  float gv = (sv * sl - pad) / (sw * 1.08);
  float gi = floor(gv);
  vec2 gu = vec2((su - 0.13) / 0.74, (fract(gv) - 0.08) / 0.84);
  float inG = step(0.0, gu.x) * step(gu.x, 1.0) * step(0.0, gu.y) * step(gu.y, 1.0) * step(0.0, gv) * step(gv, wl);
  vec2 cell = vec2(clamp(gi, 0.0, 15.0), wid);
  float cov = textureLod(uSigns, vec2((cell.x + clamp(gu.x, 0.0, 1.0)) / 16.0, 1.0 - (cell.y + clamp(gu.y, 0.0, 1.0)) / 32.0), log2(max(1.0, 64.0 * gPx / sw))).r * inG;
  vec3 plate = col * 0.07 + uBody * 0.3;
  float inner = big * (1.0 - smoothstep(bw * 0.35, bw * 0.8, abs(edge - bw * 2.4)));
  sc = vec4(plate + col * (frame * 1.1 + inner * 0.85 + cov * 1.9) * em, 1.0);
}


// ---- Chinese / Japanese roof tier: concave ridge, upturned eave tips, tile rows, eave lanterns (solid in .a, glow is added to the glow accumulator)
vec4 roofTier(vec2 p, float cx, float yb, float hw, float H, inout vec3 glow){
  float t = abs(p.x - cx) / hw;
  vec3 lan = vec3(1.0, 0.26, 0.10);
  for (int i = 0; i < 5; i++){
    float lx = (float(i) - 2.0) * 0.38;
    vec2 q = (p - vec2(cx + lx * hw, yb - 0.04 * H)) / vec2(1.0, 1.3);
    float d = length(q);
    glow += lan * 0.9 * smoothstep(0.17 * H, 0.0, d) * uG.x;
    glow += lan * 0.10 * exp(-d / (0.30 * H)) * uG.x;
  }
  if (t >= 1.0) return vec4(0.0);
  float ridge = H * pow(1.0 - t, 1.45) + 0.34 * H * pow(t, 4.0);
  float top = yb + ridge;
  if (p.y > top || p.y < yb) return vec4(0.0);
  float ty = (p.y - yb) / H;
  float rowI = floor((p.y - yb) / 0.0068);
  float row = fract((p.y - yb) / 0.0068);
  float tcol = (p.x - cx) / 0.0085 + step(0.5, mod(rowI, 2.0)) * 0.5;
  float tid = h21(vec2(floor(tcol), rowI) + cx * 7.0);
  float tile = (0.62 + 0.38 * smoothstep(0.0, 0.5, fract(tcol)) * (1.0 - 0.5 * smoothstep(0.85, 1.0, row))) * (0.7 + 0.5 * tid);
  vec3 base = (vec3(0.045, 0.06, 0.07) + uBody * 1.2) * (0.6 + 0.8 * uHaze / max(max(uHaze.r, uHaze.g), uHaze.b));
  vec3 c = base * tile * (1.0 + 4.0 * uHaze + 0.6 * uCool);
  float rim = 1.0 - smoothstep(0.0, 0.07 * H, top - p.y);
  c += mix(uRimL, uRimR, 0.5 + 0.5 * (p.x - cx) / hw) * rim * 1.4 * uG.x;
  float rafter = step(fract((p.x - cx) / (hw * 0.14)), 0.22) * (1.0 - smoothstep(0.0, 0.2 * H, p.y - yb)) * smoothstep(0.35, 0.6, t);
  c = mix(c, vec3(0.10, 0.04, 0.03), rafter * 0.9);
  float soffit = 1.0 - smoothstep(0.0, 0.16 * H, p.y - yb);
  c = mix(c, c * 0.25 + lan * 0.10, soffit * smoothstep(0.55, 0.8, t));
  return vec4(c, 1.0);
}

// stacked tiers on top of building k when it is a "pagoda / temple" lot; lots may be overhung by the eaves
void pagodaOver(vec2 p, float k, float ek0, float ek1, inout vec4 res, inout vec3 glow){
  float hk = bhgt(k);
  if (hk <= 0.0) return;
  float rrk = h11(k * 7.7 + uB.y * 1.3);
  if (rrk < 0.52 || rrk >= 0.66) return;
  float wB = ek1 - ek0, mid = 0.5 * (ek0 + ek1);
  float top = uA.w + hk;
  float TH = clamp(wB * 0.50, 0.018, 0.09);
  if (p.y < top - 0.06 || p.y > top + TH * 3.4 + 0.12) return;
  float nT = rrk < 0.59 ? 1.0 : 2.0;
  vec3 lan = vec3(1.0, 0.26, 0.10);
  for (int i = 0; i < 3; i++){
    if (float(i) >= nT) break;
    float fi = float(i);
    float yb = top + fi * TH * 0.95;
    float hw = wB * (0.68 - 0.16 * fi);
    float wh = TH * 0.34, ww = hw * 0.60;
    if (abs(p.x - mid) < ww && p.y >= yb && p.y < yb + wh){
      float ux = (p.x - mid) / ww;
      vec3 c = uBody * 0.8 + vec3(0.03, 0.01, 0.01);
      float pillar = step(0.86, abs(ux)) + step(abs(ux), 0.07);
      c = mix(c, vec3(0.55, 0.07, 0.07) * (0.5 + 0.6 * uG.x), pillar);
      float win = step(abs(fract(ux * 1.5 + 0.5) - 0.5), 0.28) * step(0.22 * wh, p.y - yb) * step(p.y - yb, 0.78 * wh) * (1.0 - pillar);
      c += uWarm * win * (0.8 + 0.4 * sin(uTime * 0.7 + k + fi)) * uG.y;
      res = vec4(c, 1.0);
    }
    vec4 rt = roofTier(p, mid, yb + wh * 0.85, hw, TH * 0.82, glow);
    if (rt.a > 0.5) res = rt;
  }
  // spire with a pulsing finial
  float ys = top + nT * TH * 0.95 + 0.06 * TH;
  if (abs(p.x - mid) < wB * 0.012 + 0.0007 && p.y > ys && p.y < ys + TH * 0.9) res = vec4(uBody * 1.6, 1.0);
  float fd = length(p - vec2(mid, ys + TH * 0.95));
  glow += lan * smoothstep(TH * 0.22, 0.0, fd) * (0.5 + 0.5 * sin(uTime * 1.3 + k * 3.0)) * 1.4 * uG.x;
}

// sky-bridge across an empty lot between two tall towers
void bridgeOver(vec2 p, float m, inout vec4 res, inout vec3 glow){
  if (bhgt(m) > 0.0) return;
  float hl = bhgt(m - 1.0), hr = bhgt(m + 1.0);
  if (hl < 0.2 || hr < 0.2) return;
  if (h11(m * 5.3 + uB.y * 9.0) > 0.5) return;
  float x0 = bnd(m) - uC.x * 1.2, x1 = bnd(m + 1.0) + uC.x * 1.2;
  float y = uA.w + min(hl, hr) * (0.22 + 0.5 * h11(m * 2.7 + uB.y));
  float th = uC.x * 2.4;
  if (p.x < x0 || p.x > x1) return;
  float dy = p.y - y;
  if (abs(dy) > th * 0.5) return;
  float u = (p.x - x0) / (x1 - x0);
  vec3 c = uBody * 1.1 + vec3(0.02);
  float band = step(abs(dy), th * 0.18);
  float nW = max(3.0, floor((x1 - x0) / (uC.x * 1.1)));
  float win = band * step(0.22, abs(fract(u * nW) - 0.5) * 2.0 * 0.0 + (1.0 - abs(fract(u * nW) - 0.5) * 2.0)) ;
  c += uWarm * win * 0.9 * uG.y;
  c += uRimL * (1.0 - smoothstep(0.0, th * 0.2, th * 0.5 - dy)) * 0.8 * uG.x;   // lit top edge
  float pul = 0.7 + 0.3 * sin(uTime * 0.9 + m);
  glow += uWarm * 0.12 * exp(-abs(dy) / (th * 1.5)) * pul * step(x0, p.x) * step(p.x, x1);
  res = vec4(c, 1.0);
}

${ARCH_GLSL}

vec4 cityAt(vec2 pIn){
  vec2 p = floor(pIn / PIX) * PIX + 0.5 * PIX;      // the art lives on a fixed pixel grid
  vec2 pg = floor(pIn / PIX);
  float W = uA.x;
  float i = floor(p.x / W);
  float e0 = bnd(i), e1 = bnd(i + 1.0);
  float j = i;
  if (p.x < e0){ j = i - 1.0; e1 = e0; e0 = bnd(j); }
  else if (p.x >= e1){ j = i + 1.0; e0 = e1; e1 = bnd(j + 1.0); }
  float wB = e1 - e0;
  float hgt = bhgt(j);
  float top = uA.w + hgt;
  float u = (p.x - e0) / wB;
  float cu = abs(u - 0.5);
  float rr = h11(j * 7.7 + uB.y * 1.3);
  float topY = top, rise = 0.0;
  float mid = (e0 + e1) * 0.5;
  bool antenna = false, pagoda = false;
  if (rr < 0.22){ rise = cu < 0.30 ? hgt * 0.09 : 0.0; if (cu < 0.13) rise = hgt * 0.17; }
  else if (rr < 0.36){ if (abs(p.x - mid) < uC.x * 0.45){ rise = hgt * 0.22; } antenna = true; }
  else if (rr < 0.52){ topY = top + (u - 0.5) * (h11(j * 5.5) - 0.5) * hgt * 0.35; }
  else if (rr < 0.66){ pagoda = true; }
  else if (rr < 0.82){ rise = sqrt(max(0.0, 1.0 - 4.0 * cu * cu)) * min(hgt, 0.5) * 0.12; }
  else if (rr < 0.90){ float bx = floor(u * 3.0); float fx = fract(u * 3.0); if (h11(j * 2.0 + bx) > 0.45 && fx > 0.12 && fx < 0.88) rise = hgt * 0.03 * (1.0 + h11(j + bx) * 1.6); }
  int ty = archType(j, hgt);
  bool useArch = uB.w > 0.25 && ty != 3 && hgt > 0.0;
  if (useArch && !antenna && !pagoda){
    topY = top; rise = 0.0;
    float hr = h11(j * 3.3 + uB.y * 2.0);
    if (hr > 0.62 && abs(p.x - mid) < uC.x * 1.25) rise = uC.x * 3.9;
    else if (hr > 0.30 && hr <= 0.55 && abs(p.x - (e0 + wB * 0.22)) < uC.x * 1.5) rise = uC.x * 2.3;
  }
  float roof = topY + rise;

  vec4 bld = vec4(0.0);
  vec3 glow = vec3(0.0);
  vec3 gAlb = vec3(0.0), spill = vec3(0.0), wide = vec3(0.0);
  float gSpec = 0.0, gWin = 0.0, shade = 1.0;
  float yr0 = p.y - uA.w;
  bool setb = h11(j * 6.6 + uB.y * 2.0) > 0.80 && hgt > 0.35 && yr0 > hgt * 0.58 && (u < 0.2 || u > 0.8);
  if (hgt > 0.0 && p.y <= roof && !setb){
    float yr = p.y - uA.w;
    float mid5 = floor(h11(j * 5.5 + uB.y * 3.0) * 5.0);
    if (useArch){ float mh = h11(j * 5.5 + uB.y * 3.0); mid5 = ty == 0 ? (mh < 0.5 ? 0.0 : 3.0) : (ty == 1 ? (mh < 0.5 ? 0.0 : 4.0) : (ty == 2 ? 1.0 : 4.0)); }
    float mspec;
    vec3 alb = wallMat(mid5, useArch ? floor(vec2(p.x - e0, yr) / (3.0 * PIX)) * 3.0 * PIX : vec2(p.x - e0, yr), j, mspec);
    if (useArch){ alb = mix(alb, vec3(0.11, 0.115, 0.13), 0.5); float th = h11(j * 8.3 + uB.y); alb *= th < 0.25 ? vec3(0.8, 1.0, 1.15) : (th < 0.5 ? vec3(1.15, 0.95, 0.8) : (th < 0.75 ? vec3(1.0, 0.9, 1.1) : vec3(0.95, 1.05, 1.0))); }
    // ambient: sky glow and fog from above, magenta street glow from below
    vec3 ambL = (uFog * 0.9 + uHaze * 0.5 + vec3(0.012, 0.016, 0.03)) * (0.7 + 1.0 * smoothstep(0.5, 0.0, p.y)) * (0.8 + 0.4 * h11(j * 4.1 + uB.y));
    ambL *= min(1.0, 0.09 / max(lum(ambL), 1e-4));      // bright palettes (alley, vertical) keep dark walls: the ambient is capped
    gAlb = alb; gSpec = mspec;
    vec3 body = alb * ambL * 11.0 * (0.75 + 0.5 * uB.w) * (useArch ? 1.35 * clamp(0.045 / max(lum(uFog), 1e-3), 0.4, 1.0) : 1.0);      // bright-fog palettes (alley) keep dark walls
    body *= 0.8 + 0.4 * smoothstep(0.0, 1.0, 1.0 - yr / max(hgt, 1e-3));
    body *= uD.w;
    if (useArch){
      float wmA;
      vec3 colA = archFacade(p, pg, j, e0, wB, hgt, ty, body, glow, wmA);
      gWin = wmA;
      float rwA = uD.y;
      float rlA = exp(-(p.x - e0) / rwA), rgA = exp(-(e1 - p.x) / rwA);
      colA += (uRimL * rlA + uRimR * rgA) * uD.z * uG.x;
      bld = vec4(colA, 1.0);
    } else {
    float wx = uC.x, wy = uC.x * 1.6;
    float nC = max(2.0, floor(wB / wx));
    float lx = u * nC, ly = yr / wy;
    float cx = floor(lx), fx = fract(lx), cy = floor(ly), fy = fract(ly);
    float aax = gPx * nC / wB * 0.8, aay = gPx / wy * 0.8;
    float wm = smoothstep(0.18 - aax, 0.18 + aax, fx) * (1.0 - smoothstep(0.80 - aax, 0.80 + aax, fx))
             * smoothstep(0.20 - aay, 0.20 + aay, fy) * (1.0 - smoothstep(0.78 - aay, 0.78 + aay, fy));
    wm = mix(wm, 0.45, clamp(max(aax, aay) - 0.45, 0.0, 1.0));       // sub-pixel windows average out instead of aliasing
    gWin = wm;
    float act = 0.25 + 1.5 * h11(j * 9.9 + uB.y);
    float rid = h21(vec2(cx + j * 17.3, cy + uB.y * 3.0));
    float rowLit = step(0.9, h21(vec2(cy * 1.3 + j, 4.0 + uB.y)));
    float lit = step(rid, uC.y * act * uG.y) * step(p.y, top);
    lit = max(lit, rowLit * step(rid, 0.8 * uG.y));
    float tw = step(0.993, h21(vec2(cx * 3.1 + cy, floor(uTime * 0.6 + rid * 40.0) + j)));
    lit *= 1.0 - 0.85 * tw;
    float rc = h21(vec2(cx * 1.7 + j, cy * 0.7 + 3.0));
    vec3 wc = rc < 0.52 ? uWarm : (rc < 0.78 ? uCool : (rc < 0.91 ? uN[0] : uN[1]));
    wc *= 0.45 + 0.75 * h21(vec2(cx, cy + j));
    float ft = h11(j * 11.3 + uB.y);
    float panel = 0.84 + 0.16 * step(0.5, fract(u * floor(wB / (uC.x * 2.6))));
    vec3 col = body * panel;

    if (ft < 0.10){
      // animated LED screen on the facade
      vec2 sp = vec2(u, yr / hgt);
      if (sp.x > 0.10 && sp.x < 0.90 && sp.y > 0.28 && sp.y < 0.86){
        vec2 q = (sp - vec2(0.10, 0.28)) / vec2(0.80, 0.58);
        float edge = min(min(q.x, 1.0 - q.x), min(q.y, 1.0 - q.y));
        float bands = 0.5 + 0.5 * sin(q.y * 14.0 + uTime * 1.3 + h11(j) * 20.0);
        float sweep = smoothstep(0.0, 0.25, abs(fract(q.x - uTime * 0.12 + h11(j * 2.0)) - 0.5));
        float adk = floor(uTime * 0.11 + h11(j * 1.3) * 9.0);       // the ad alternates slowly between campaigns
        float adf = smoothstep(0.0, 0.12, fract(uTime * 0.11 + h11(j * 1.3) * 9.0));
        vec3 c1 = neonPick(h11(j * 3.0 + adk * 1.7)), c2 = neonPick(h11(j * 3.0 + 1.0 + adk * 2.3));
        sp.y += 0.0;
        vec3 sc2 = mix(c1, c2, bands) * (0.55 + 0.7 * sweep);
        vec2 dq = (q - vec2(0.5, 0.5 + 0.22 * sin(uTime * 0.5 + j))) * vec2(0.8 * wB, 0.58 * hgt);
        sc2 += c2 * 1.1 * smoothstep(0.09 * wB * 4.0, 0.0, length(dq)) ;
        vec2 pg = vec2(q.x * 3.0, q.y * 5.0);
        float gridl = smoothstep(0.0, 0.05, min(fract(pg.x), 1.0 - fract(pg.x)) * 2.0) * smoothstep(0.0, 0.07, min(fract(pg.y), 1.0 - fract(pg.y)) * 2.0);
        float pnl = 0.35 + 0.65 * h21(floor(pg) + j);
        sc2 *= (0.25 + 0.75 * gridl) * (0.3 + 0.7 * pnl);
        col = mix(col, min(sc2 * 0.5 * uG.x * (0.35 + 0.65 * adf) * (1.0 - 0.4 * smoothstep(0.05, 0.18, wB)) * (1.0 - 0.35 * smoothstep(0.6, 0.9, uB.w)), vec3(0.7)), smoothstep(0.0, 0.04, edge));
        col += neonPick(h11(j * 5.0)) * (1.0 - smoothstep(0.0, 0.035, edge)) * 0.9 * uG.x;
      }
      col += wc * lit * wm * 0.9 * uG.y;
    } else if (ft < 0.19){
      // twin vertical neon strips running up the edges of the tower
      float sd = min(abs(u - 0.10), abs(u - 0.90)) * wB;
      float sw0 = 0.0035 * (0.6 + uB.w);
      float strip = smoothstep(sw0, sw0 * 0.25, sd);
      float pul = 0.65 + 0.35 * sin(yr * 22.0 - uTime * 2.4 + j);
      col += neonPick(h11(j * 2.6)) * strip * pul * 1.5 * uG.x;
      col += wc * lit * wm * 0.8 * uG.y;
    } else if (ft < 0.28){
      // glass curtain wall: floor lines and a cold reflection gradient, few lit panes
      col += uCool * (0.045 * smoothstep(0.84, 1.0, fy) + 0.02 * smoothstep(0.0, 1.0, u)) * (0.4 + 0.6 * uG.y) * (0.6 + 0.4 * step(0.5, fract(u * 5.0)));
      col += wc * lit * wm * 0.35 * uG.y;
    } else {
      col = mix(col, col * 0.35, wm * (1.0 - lit));
      col += wc * lit * wm * 0.95 * uG.y;
    }
    // facade stories: ledges, recess shading, air-conditioners, shopfront with awning (near and mid layers only)
    if (uB.w > 0.3){
      float f4 = fract(ly / 4.0);
      float ledge = step(f4, 0.06);
      col = mix(col, uBody * 2.0 + mix(uRimL, uRimR, u) * 0.10 * uG.x, ledge * 0.9);
      col *= 1.0 - 0.30 * smoothstep(0.82, 1.0, f4);
      col *= 0.62 + 0.38 * smoothstep(0.0, 0.07, min(u, 1.0 - u));
      col *= 0.9 + 0.1 * step(0.3, fract(u * nC * 0.5));
      float ac = step(0.92, h21(vec2(cx * 2.1 + j, cy * 1.3 + 7.0))) * (1.0 - lit);
      vec2 acq = vec2(fx, fy);
      float acb = step(0.15, acq.x) * step(acq.x, 0.88) * step(0.04, acq.y) * step(acq.y, 0.42);
      float fan = smoothstep(0.13, 0.10, length((acq - vec2(0.38, 0.23)) * vec2(1.0, 1.4)));
      col = mix(col, uBody * 2.4 + uCool * 0.06, ac * acb * 0.9);
      col = mix(col, uBody * 0.3, ac * acb * fan * 0.9);
      float shopH = min(0.085, hgt * 0.22);
      float shop = step(0.40, h11(j * 3.7 + uB.y)) * step(yr, shopH);
      float aw = step(abs(yr - shopH), uC.x * 0.12) * step(0.40, h11(j * 3.7 + uB.y));
      vec3 shopC = rc < 0.5 ? uWarm : uN[1];
      col += shopC * shop * (0.3 + 0.5 * step(0.5, fract(u * nC * 0.5 + h11(j)))) * 0.9 * uG.y;
      col += neonPick(h11(j * 7.2)) * aw * 1.2 * uG.x;
    }
    // balcony with red lanterns on some mid / near facades; pipes on others
    if (uB.w > 0.3 && h11(j * 3.9 + uB.y * 5.0) > 0.78){
      float yL = uA.w + (0.10 + 0.5 * h11(j * 2.2 + uB.y)) * hgt;
      float rail = step(abs(p.y - yL), uC.x * 0.13);
      col = mix(col, uBody * 1.6 + uCool * 0.12, rail);
      for (int li = 0; li < 3; li++){
        vec2 cc = vec2(e0 + wB * (0.2 + 0.3 * float(li)), yL - uC.x * 0.75);
        float d = length((p - cc) / vec2(0.75, 1.0));
        float rl2 = uC.x * 0.52;
        vec3 lanC = vec3(1.0, 0.24, 0.10);
        col = mix(col, lanC * (0.9 + 0.3 * sin(uTime + float(li) + j)) * uG.x, smoothstep(rl2, rl2 * 0.7, d));
        glow += lanC * 0.35 * exp(-d / (rl2 * 2.2)) * uG.x;
      }
    }
    if (h11(j * 4.4 + uB.y * 7.0) > 0.72){
      float pd = abs(u - 0.07) * wB;
      col = mix(col, uBody * 0.5 + uRimR * 0.10, smoothstep(uC.x * 0.25, uC.x * 0.12, pd));
    }
    // neon band across the facade
    float bandY = (0.12 + 0.7 * h11(j * 6.1)) * hgt;
    float band = step(0.74, h11(j * 1.9 + uB.y)) * (1.0 - smoothstep(0.0, uC.x * 0.5, abs(yr - bandY)));
    col += neonPick(h11(j * 8.8)) * band * (0.85 + 0.2 * sin(uTime * 1.7 + j)) * 1.4 * uG.x * step(uA.z * 0.45, hgt);
    // edge lights
    float rw = uD.y;
    float rl = exp(-(p.x - e0) / rw), rg = exp(-(e1 - p.x) / rw), rt = exp(-(roof - p.y) / (rw * 1.3)) * 0.6;
    col += (uRimL * rl + uRimR * rg + mix(uRimL, uRimR, u) * rt) * uD.z * uG.x;
    bld = vec4(col, 1.0);
    }
  }

  // signs of this building and of its two neighbours
  float em1 = bnd(j - 1.0), e2 = bnd(j + 2.0);
  vec4 sc = vec4(0.0);
  pagodaOver(p, j - 1.0, em1, e0, bld, glow);
  pagodaOver(p, j, e0, e1, bld, glow);
  pagodaOver(p, j + 1.0, e1, e2, bld, glow);
  bridgeOver(p, j - 1.0, bld, glow);
  bridgeOver(p, j, bld, glow);
  bridgeOver(p, j + 1.0, bld, glow);
  for (int s = 0; s < 2; s++){
    float fs = float(s);
    signOf(pIn, j - 1.0, em1, e0, fs, sc, glow, spill, wide, shade);
    signOf(pIn, j, e0, e1, fs, sc, glow, spill, wide, shade);
    signOf(pIn, j + 1.0, e1, e2, fs, sc, glow, spill, wide, shade);
  }
  // blinking aircraft beacon on the antennas
  if (antenna && hgt > 0.0){
    float bd = length(p - vec2(mid, top + hgt * 0.22));
    glow += vec3(1.0, 0.12, 0.18) * smoothstep(uC.x * 1.1, 0.0, bd) * (0.35 + 0.65 * step(0.5, fract(uTime * 0.6 + j * 0.37))) * 2.2 * uG.x;
  }
  if (bld.a > 0.5 && hgt > 0.0){
    float st = 1.0 + 1.8 * gSpec * (0.5 + 0.5 * vn(vec2(p.x * 90.0, p.y * 5.0)));      // wet / glossy materials catch more of it, in streaks
    bld.rgb *= shade;
    float spl = lum(spill);
    if (useArch && spl > 1e-4) spill *= max(dq(spl, pg, 26.0), 0.0) / spl;       // pixel-art light: dithered steps instead of a smooth ramp
    bld.rgb += gAlb * spill * 3.0 * (1.0 - 0.75 * gWin) * st;
  }
  vec4 res = bld;
  if (sc.a > 0.5) res = sc;
  res.rgb += glow;
  res.a = max(res.a, clamp(lum(glow) * 2.4, 0.0, 0.9));

  // depth haze + drifting fog banks
  float fogN = fbm(vec2(p.x * uF.y + uTime * uF.z, p.y * uF.y * 2.2));
  float fogA = 0.7 * uF.x * smoothstep(0.38, 0.8, fogN) * (1.0 - smoothstep(0.0, uF.w, p.y) * 0.8) * exp(-max(p.y - 0.0, 0.0) * 0.8);
  float mN2 = vn(vec2(p.x * uF.y * 3.1 - uTime * uF.z * 1.6, p.y * uF.y * 5.3));
  float mist = smoothstep(0.56, 0.86, fogN * 0.8 + mN2 * 0.3) * uF.x * (0.2 + 0.8 * exp(-p.y * 3.2)) * 1.0;      // V6: mist pools low between the blocks, patchy, never a lid over the whole screen
  res.rgb = res.rgb * (1.0 - 0.4 * mist * res.a) + (uFog * 0.35 + wide * 0.8 + glow * 0.3) * mist;
  res.a = clamp(res.a + mist * 0.65 * (1.0 - res.a), 0.0, 1.0);
  vec3 hz = uHaze * (0.2 + 0.5 * (1.0 - p.y));
  res.rgb = mix(res.rgb, hz, uD.x * res.a);
  res.rgb = mix(res.rgb, uFog * (0.5 + 0.6 * fogN), clamp(fogA, 0.0, 0.85) * res.a);
  return res;
}

void main(){
  gPx = fwidth(vUv.y);
  vec2 p = vec2(vUv.x * uAspect + uOff, vUv.y);
  vec3 m = mirrorPos(p);
  vec4 r = cityAt(m.xy);
  if (m.z > 0.0){ r.rgb *= m.z; r.a = clamp(r.a * m.z * 1.8, 0.0, 1.0); }
  else if (uE.x >= 0.0 && p.y < uE.x){ r = vec4(0.0); }
  outColor = r;
}
`;

export const SKY_FRAG = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
${COMMON}
uniform float uAspect, uTime, uOff;
uniform vec4 uS;   // horizon y, glow height, cloud amount, vehicle gain
uniform vec4 uG;   // neon gain ...
uniform vec3 uSkyTop, uSkyMid, uSkyHor, uGlow, uGround;
${MIRROR}

vec3 skyAt(vec2 p){
  float y = p.y;
  float g = clamp((y - uS.x) / (1.0 - uS.x), 0.0, 1.0);
  vec3 col = mix(uSkyHor, uSkyMid, smoothstep(0.0, 0.42, g));
  col = mix(col, uSkyTop, smoothstep(0.22, 1.0, g));
  float dome = 0.5 + 0.5 * vn(vec2(p.x * 1.5, 3.0));
  float hh = max(y - uS.x, 0.0);
  col += uGlow * exp(-pow(hh / uS.y, 1.3)) * dome * 0.5;
  float cl = fbm(vec2(p.x * 1.6 - uTime * 0.006, y * 5.0 + 3.0));
  float cm = smoothstep(0.44, 0.80, cl) * uS.z * exp(-pow(hh / (uS.y * 2.6), 1.2));
  col += mix(uGlow, uSkyMid * 3.0, 0.5) * cm * 0.35;
  // V6: the night sky is dark above the skyline; the light pollution and clouds live low, around the horizon glow (no uniform wash)
  col *= mix(1.0, 0.14, smoothstep(0.30, 0.92, y));
  // air traffic: lights with soft trails
  for (int k = 0; k < 5; k++){
    float fk = float(k);
    float dir = h11(fk * 9.3) < 0.5 ? 1.0 : -1.0;
    float ly = uS.x + 0.09 + 0.15 * fk + 0.03 * h11(fk * 3.7);
    float spd = 0.045 + 0.03 * h11(fk * 1.3);
    float span = uAspect + 0.8;
    float x = mod(uTime * spd * dir + fk * 1.37, span) - 0.4;
    if (dir < 0.0) x = span - 0.4 - mod(uTime * spd + fk * 1.37, span);
    float dx = (p.x - x) * dir, dy = p.y - ly;
    float trail = smoothstep(0.0, 0.02, dx + 0.0) * 0.0;
    float head = exp(-(dx * dx) / 0.00004 - dy * dy / 0.0000012);
    float tail = exp(-abs(dy) / 0.0012) * smoothstep(0.0, 0.05, -dx) * exp(dx / 0.06) * step(dx, 0.0);
    vec3 tc = (k % 2 == 0) ? vec3(1.0, 0.18, 0.22) : vec3(0.7, 0.9, 1.0);
    col += tc * (head * 2.6 + tail * 0.7) * uS.w;
  }
  return col;
}

void main(){
  vec2 p = vec2(vUv.x * uAspect + uOff * 0.3, vUv.y);
  vec3 m = mirrorPos(p);
  vec3 c;
  if (uE.x >= 0.0 && p.y < uE.x){
    vec3 refl = skyAt(m.xy);
    c = uGround + refl * (0.6 * m.z);
  } else c = skyAt(p);
  outColor = vec4(c, 1.0);
}
`;

/** front atmosphere: steam plumes, low drifting fog, rain, airborne sparks (these replace glyphs where they are dense) */
export const ATMOS_FRAG = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
${COMMON}
uniform float uAspect, uTime, uOff;
uniform vec4 uP;        // rain, steam, fog, particles
uniform vec4 uQ;        // fog base y, fog height, wind, neon gain
uniform vec4 uR;        // splash line y (<0: none)
uniform vec4 uV[4];     // steam vents: x, y, size, strength
uniform vec3 uFog, uRain, uTintA, uTintB;
uniform vec2 uWind;

void main(){
  vec2 p = vec2(vUv.x * uAspect + uOff, vUv.y);
  vec3 rgb = vec3(0.0);
  float a = 0.0;

  // low ground fog
  if (uP.z > 0.0){
    float fy = (p.y - uQ.x) / uQ.y;
    float prof = exp(-fy * fy * 1.4) * step(-1.5, fy);
    float n = fbm(vec2(p.x * 2.6 + uTime * 0.04 * (1.0 + uQ.z), p.y * 7.0 - uTime * 0.01));
    float d = smoothstep(0.34, 0.85, n) * prof * uP.z * 0.62;
    vec3 fc = mix(uTintA, uTintB, smoothstep(-1.0, 1.0, sin(p.x * 3.0 + n * 3.0)));
    rgb += uFog * fc * d * 1.7;
    a = max(a, d);
  }

  // steam plumes rising from vents
  if (uP.y > 0.0){
    for (int k = 0; k < 4; k++){
      vec4 v = uV[k];
      if (v.w <= 0.0) continue;
      float dy = p.y - v.y;
      if (dy < 0.0) continue;
      float rise = dy / v.z;
      float sway = (vn(vec2(rise * 2.2 - uTime * 0.7, float(k) * 7.0)) - 0.5) * 0.12 * v.z * rise * (1.0 + uQ.z) + uWind.x * rise * rise * v.z * 0.1;
      float width = v.z * (0.07 + 0.2 * rise);
      float dx = p.x - v.x - sway;
      float body = exp(-(dx * dx) / (width * width));
      float tex = fbm(vec2(p.x * 26.0, p.y * 16.0 - uTime * 1.3 + float(k) * 3.0));
      float d = body * smoothstep(0.0, 0.05, rise) * exp(-rise * 1.1) * smoothstep(0.3, 0.8, tex) * v.w * uP.y * 0.55;
      vec3 sc = mix(vec3(0.3, 0.34, 0.5), mix(uTintA, uTintB, 0.5 + 0.5 * sin(rise * 3.0 + float(k))), 0.75);
      rgb += sc * d * 1.3;
      a = max(a, d);
    }
  }

  // rain: four depth layers. Far = short, dim, dense, slow; near = long, bright, sparse, steeper with the wind.
  // Drops fall head-first (bright head, fading tail), each layer has its own slant, length and cadence.
  if (uP.x > 0.0){
    float wind = uQ.z;
    for (int l = 0; l < 4; l++){
      float fl = float(l), ft3 = fl / 3.0;
      float sc = mix(110.0, 24.0, ft3);                       // cells per screen height: far layers are finer
      float slant = (0.05 + 0.05 * fl) + 0.16 * wind * (0.5 + 0.25 * fl);
      vec2 q = vec2(p.x * sc * 0.55 + p.y * sc * slant * 0.55, 0.0);
      float col = floor(q.x);
      float rnd = h11(col * 1.77 + fl * 13.0);
      float per = mix(0.07, 0.26, ft3) * (0.8 + 0.4 * rnd);    // length of one drop cycle in screen heights
      float fall = mix(0.45, 1.5, ft3) * (0.8 + 0.4 * rnd);    // screen heights per second, downwards
      float cyc = (p.y + uTime * fall) / per + rnd * 7.0;
      float yy = fract(cyc);
      float xx = fract(q.x) - 0.5;
      float tail = mix(0.5, 0.42, ft3);                        // fraction of the cycle covered by the streak
      float w = mix(0.07, 0.05, ft3);
      float line = smoothstep(w, 0.0, abs(xx)) * smoothstep(0.0, 0.05, yy) * pow(clamp(1.0 - yy / tail, 0.0, 1.0), 1.5);
      float on = step(1.0 - mix(0.5, 0.07, ft3) * min(uP.x, 1.5), h11(col * 3.13 + fl * 7.0 + floor(cyc)));
      float lumL = mix(0.22, 0.85, ft3);
      float d = line * on * lumL;
      // drops pick up the colour of the nearest light: warm/magenta on the left of the scene, cyan on the right
      vec3 rc = mix(uRain, mix(uTintA, uTintB, smoothstep(0.4, 2.6, p.x)), 0.35 * step(1.5, fl));
      rgb += rc * d * 1.5;
      a = max(a, d * 0.9);
    }
    // splashes and ripples on the coping / puddles: expanding flat rings, only where drops land
    if (uR.x > 0.0 && p.x > uR.y * uAspect - 0.3){
      float cx = floor(p.x * 46.0);
      float r1 = h11(cx * 2.3 + 5.0);
      float ph = fract(uTime * (0.55 + 0.7 * r1) + r1 * 11.0);
      float on2 = step(1.0 - 0.28 * min(uP.x, 1.5), h11(cx * 4.7 + floor(uTime * (0.55 + 0.7 * r1) + r1 * 11.0)));
      vec2 c2 = vec2((cx + 0.2 + 0.6 * r1) / 46.0, uR.x + 0.002);
      vec2 dq = (p - c2) * vec2(1.0, 3.4);
      float ring = smoothstep(0.0035, 0.0, abs(length(dq) - ph * 0.016)) * (1.0 - ph) * on2;
      rgb += uRain * ring * 1.5;
      a = max(a, ring * 0.9);
      // fine droplets thrown up
      float jy = (p.y - uR.x) / 0.02;
      float spray = step(0.0, jy) * step(jy, 1.0) * step(0.5, on2) * exp(-pow((p.x - c2.x) * 70.0, 2.0)) * smoothstep(1.0, 0.0, abs(jy - 0.6 * (1.0 - ph) * 2.0 * ph * 2.0)) * (1.0 - ph) * 0.8;
      rgb += uRain * spray;
      a = max(a, spray * 0.8);
    }
  }

  // sparks / dust motes drifting upward
  if (uP.w > 0.0){
    vec2 q = vec2(p.x * 38.0, p.y * 38.0 - uTime * 1.6);
    vec2 id = floor(q);
    float rnd = h21(id);
    vec2 f = fract(q) - 0.5 + (vec2(h21(id + 3.1), h21(id + 7.7)) - 0.5) * 0.6;
    float tw = 0.5 + 0.5 * sin(uTime * (2.0 + rnd * 4.0) + rnd * 40.0);
    float spark = step(1.0 - 0.045 * uP.w, rnd) * smoothstep(0.16, 0.0, length(f)) * tw;
    vec3 sc = rnd > 0.5 ? uTintA : uTintB;
    rgb += sc * spark * 2.2 * uQ.w;
    a = max(a, spark);
  }
  outColor = vec4(rgb, clamp(a, 0.0, 1.0));
}
`;
