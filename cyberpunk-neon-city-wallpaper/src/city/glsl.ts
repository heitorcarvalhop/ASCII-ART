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
  if (uH.y > 0.0 && abs((bnd(j) + bnd(j + 1.0)) * 0.5 - uH.x) < uH.y) return 0.0;
  return r3 <= 1.0 - uB.x ? h : 0.0;
}

// vertical hanging sign attached to the edge of building k (edges bl..br); accumulates its panel and its halo
void signOf(vec2 p, float k, float bl, float br, float s, inout vec4 sc, inout vec3 glow){
  float hk = bhgt(k);
  if (hk <= 0.0) return;
  float rs = h11(k * 13.37 + s * 7.1 + uB.y * 5.0);
  if (rs > uC.z) return;
  float r2 = h11(k * 3.3 + s * 1.9 + uB.y * 4.0), r3 = h11(k * 8.1 + s * 3.7 + uB.y * 6.0), r4 = h11(k * 2.2 + s * 9.1 + uB.y * 8.0);
  float ex = r2 < 0.5 ? bl : br;
  float sw = uC.w * (0.75 + 0.6 * r3);
  float sl = sw * (2.6 + 5.5 * r4);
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
  float flick = 1.0 - 0.9 * step(0.985, h21(vec2(k + s * 3.0, floor(uTime * 5.0 + ph))));
  float em = pulse * flick * uG.x * uG.z;
  if (dm >= 0.0){
    glow += col * 0.5 * exp(-outside / (sw * 0.9)) * em;
    return;
  }
  vec2 q = p - (c - hs);
  float su = q.x / sw, sv = 1.0 - q.y / sl;
  float bw = sw * 0.075;
  float edge = min(min(q.x, sw - q.x), min(q.y, sl - q.y));
  float frame = 1.0 - smoothstep(bw * 0.6, bw, edge);
  float n = clamp(floor(sl / sw), 2.0, 9.0);
  float gv = sv * n;
  float gi = floor(gv);
  vec2 gu = vec2((su - 0.13) / 0.74, (fract(gv) - 0.08) / 0.84);
  float inG = step(0.0, gu.x) * step(gu.x, 1.0) * step(0.0, gu.y) * step(gu.y, 1.0);
  float id = floor(h21(vec2(k * 1.9 + s * 0.7 + uB.y, gi * 3.1)) * 128.0);
  vec2 cell = vec2(mod(id, 16.0), floor(id / 16.0));
  float cov = textureLod(uSigns, vec2((cell.x + clamp(gu.x, 0.0, 1.0)) / 16.0, 1.0 - (cell.y + clamp(gu.y, 0.0, 1.0)) / 8.0), log2(max(1.0, 64.0 * gPx / sw))).r * inG;
  vec3 plate = col * 0.07 + uBody * 0.3;
  sc = vec4(plate + col * (frame * 1.1 + cov * 1.9) * em, 1.0);
}

vec4 cityAt(vec2 p){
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
  else if (rr < 0.80){
    float hs = min(hgt, 0.4);
    rise = hs * 0.04;
    if (cu < 0.36) rise = hs * 0.09;
    if (cu < 0.20) rise = hs * 0.14;
    if (cu < 0.07) rise = hs * 0.20;
    rise += hs * 0.015 * smoothstep(0.42, 0.5, cu);     // upturned eaves
    pagoda = true;
  }
  else if (rr < 0.88){ float bx = floor(u * 3.0); float fx = fract(u * 3.0); if (h11(j * 2.0 + bx) > 0.45 && fx > 0.12 && fx < 0.88) rise = hgt * 0.03 * (1.0 + h11(j + bx) * 1.6); }
  float roof = topY + rise;

  vec4 bld = vec4(0.0);
  if (hgt > 0.0 && p.y <= roof){
    float yr = p.y - uA.w;
    vec3 body = uBody * (0.42 + 0.8 * h11(j * 4.1 + uB.y));
    body *= 0.7 + 0.6 * smoothstep(0.0, 1.0, 1.0 - yr / max(hgt, 1e-3));
    body *= uD.w;
    float wx = uC.x, wy = uC.x * 1.6;
    float nC = max(2.0, floor(wB / wx));
    float lx = u * nC, ly = yr / wy;
    float cx = floor(lx), fx = fract(lx), cy = floor(ly), fy = fract(ly);
    float aax = gPx * nC / wB * 0.8, aay = gPx / wy * 0.8;
    float wm = smoothstep(0.18 - aax, 0.18 + aax, fx) * (1.0 - smoothstep(0.80 - aax, 0.80 + aax, fx))
             * smoothstep(0.20 - aay, 0.20 + aay, fy) * (1.0 - smoothstep(0.78 - aay, 0.78 + aay, fy));
    wm = mix(wm, 0.45, clamp(max(aax, aay) - 0.45, 0.0, 1.0));       // sub-pixel windows average out instead of aliasing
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
        vec3 c1 = neonPick(h11(j * 3.0)), c2 = neonPick(h11(j * 3.0 + 1.0));
        vec3 sc2 = mix(c1, c2, bands) * (0.55 + 0.7 * sweep);
        vec2 dq = (q - vec2(0.5, 0.5 + 0.22 * sin(uTime * 0.5 + j))) * vec2(0.8 * wB, 0.58 * hgt);
        sc2 += c2 * 1.1 * smoothstep(0.09 * wB * 4.0, 0.0, length(dq)) ;
        col = mix(col, min(sc2 * 0.72 * uG.x, vec3(0.9)), smoothstep(0.0, 0.04, edge));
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
      col += uCool * (0.10 * smoothstep(0.84, 1.0, fy) + 0.05 * smoothstep(0.0, 1.0, u)) * (0.4 + 0.6 * uG.y);
      col += wc * lit * wm * 0.35 * uG.y;
    } else {
      col = mix(col, col * 0.35, wm * (1.0 - lit));
      col += wc * lit * wm * 0.95 * uG.y;
    }
    if (pagoda && p.y > topY){
      float ty = p.y - topY;
      float rowT = step(0.5, fract(ty / (uC.x * 0.8)));
      float colT = step(0.5, fract((p.x - e0) / (uC.x * 1.1) + rowT * 0.5));
      col = (uBody * 1.1 + uRimL * 0.10) * (0.7 + 0.5 * colT) + uRimR * 0.12 * rowT;
      col += mix(uRimL, uRimR, u) * smoothstep(uC.x * 0.55, 0.0, abs(roof - p.y)) * 0.9 * uG.x;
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

  // signs of this building and of its two neighbours
  float em1 = bnd(j - 1.0), e2 = bnd(j + 2.0);
  vec4 sc = vec4(0.0);
  vec3 glow = vec3(0.0);
  for (int s = 0; s < 2; s++){
    float fs = float(s);
    signOf(p, j - 1.0, em1, e0, fs, sc, glow);
    signOf(p, j, e0, e1, fs, sc, glow);
    signOf(p, j + 1.0, e1, e2, fs, sc, glow);
  }
  // blinking aircraft beacon on the antennas
  if (antenna && hgt > 0.0){
    float bd = length(p - vec2(mid, top + hgt * 0.22));
    glow += vec3(1.0, 0.12, 0.18) * smoothstep(uC.x * 1.1, 0.0, bd) * (0.35 + 0.65 * step(0.5, fract(uTime * 0.6 + j * 0.37))) * 2.2 * uG.x;
  }
  vec4 res = bld;
  if (sc.a > 0.5) res = sc;
  res.rgb += glow;
  res.a = max(res.a, clamp(lum(glow) * 2.4, 0.0, 0.9));

  // depth haze + drifting fog banks
  float fogN = fbm(vec2(p.x * uF.y + uTime * uF.z, p.y * uF.y * 2.2));
  float fogA = 0.7 * uF.x * smoothstep(0.38, 0.8, fogN) * (1.0 - smoothstep(0.0, uF.w, p.y) * 0.8) * exp(-max(p.y - 0.0, 0.0) * 0.8);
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

  // rain: three depth bands of streaks
  if (uP.x > 0.0){
    for (int l = 0; l < 3; l++){
      float fl = float(l);
      float sc = 46.0 + fl * 38.0;
      vec2 q = vec2(p.x * sc * 0.55 + p.y * sc * 0.09 * 0.55, p.y * sc * 0.55);
      float col = floor(q.x);
      float rnd = h11(col * 1.77 + fl * 13.0);
      float speed = 1.15 + 0.5 * fl + rnd * 0.5;
      float yy = fract(q.y * 0.18 - uTime * speed * 0.55 + rnd * 7.0);
      float xx = fract(q.x) - 0.5;
      float line = smoothstep(0.07, 0.0, abs(xx)) * smoothstep(0.0, 0.12, yy) * smoothstep(0.55, 0.12, yy);
      float on = step(1.0 - 0.34 * min(uP.x, 1.5), h11(col * 3.13 + fl * 7.0 + floor(q.y * 0.18 - uTime * speed * 0.55 + rnd * 7.0)));
      float d = line * on * (0.55 - 0.12 * fl) ;
      rgb += uRain * d * 1.4;
      a = max(a, d * 0.9);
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
