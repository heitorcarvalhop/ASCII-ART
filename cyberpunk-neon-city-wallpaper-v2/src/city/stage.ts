import { COMMON } from './glsl';

/**
 * Foreground "stage" shader: the hard structure around the protagonist, in two parts. Part 0 is drawn behind the protagonist,
 * part 1 in front of it (the rail / counter the protagonist leans on, lanterns, cables, signs). One shader, three stages:
 *   0  rooftop balcony   : balustrade with vertical balusters over the city (reference 2), slab and neon strip below
 *   1  neon alley        : a night-market counter with lanterns on a wet street, a lamp post, cars on the far road
 *   2  vertical city     : a catwalk railing above an elevated train line (reference 1)
 * The protagonist is a bust leaning on `railY`; everything below that line belongs to the stage.
 */
export const STAGE_FRAG = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
${COMMON}
uniform float uAspect, uTime, uOff, uPart, uStage;
uniform vec4 uSet;     // ground mirror y, hero x (fraction), rail line y (fraction from top), hero height
uniform vec4 uG;       // neon gain, window gain, sign gain, reflection gain
uniform vec3 uBody, uRimL, uRimR, uTintA, uTintB, uGround, uWarm;

float box(vec2 p, vec2 c, vec2 h){ vec2 d = abs(p - c) - h; return 1.0 - smoothstep(-0.0015, 0.0015, max(d.x, d.y)); }
float distBox(vec2 p, vec2 c, vec2 h){ vec2 d = abs(p - c) - h; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
vec3 rimAt(float x){ return mix(uRimL, uRimR, smoothstep(0.2, 1.6, x)); }

struct Acc { vec3 c; float a; };
void put(inout Acc s, vec3 c, float a){ s.c = s.c * (1.0 - a) + c * a; s.a = s.a + a * (1.0 - s.a); }
void glowAdd(inout Acc s, vec3 c, float k){ s.c += c * k; s.a = max(s.a, clamp(lum(c) * k * 2.2, 0.0, 0.85)); }

// sagging cable between two points, with small bulbs
void cable(vec2 p, vec2 a, vec2 b, float sag, float seed, inout Acc s){
  if (p.x < a.x - 0.02 || p.x > b.x + 0.02) return;
  float t = clamp((p.x - a.x) / (b.x - a.x), 0.0, 1.0);
  float sway = sin(uTime * 0.6 + seed * 5.0 + t * 3.0) * 0.003 * sin(t * 3.14159);
  float y = mix(a.y, b.y, t) - sag * 4.0 * t * (1.0 - t) + sway;
  float d = abs(p.y - y);
  put(s, uBody * 0.5 + uRimL * 0.14, (1.0 - smoothstep(0.0014, 0.0032, d)) * 0.95);
  float k = floor(t * 7.0 + 0.5);
  float bt = k / 7.0;
  vec2 bp = vec2(mix(a.x, b.x, bt), mix(a.y, b.y, bt) - sag * 4.0 * bt * (1.0 - bt));
  float bd = length(p - bp - vec2(0.0, -0.006));
  vec3 bc = h11(k * 3.7 + seed) < 0.5 ? uTintA : uTintB;
  float bl = 0.7 + 0.3 * sin(uTime * 2.0 + k * 2.0 + seed);
  glowAdd(s, bc, smoothstep(0.011, 0.0, bd) * 1.2 * bl * uG.x * step(0.18, h11(k * 5.1 + seed)));
}

// a paper lantern at c
void lantern(vec2 p, vec2 c, float r, vec3 lc, inout Acc s){
  vec2 q = (p - c) / vec2(r * 0.82, r);
  float d = length(q);
  float body = 1.0 - smoothstep(0.92, 1.0, d);
  float ribs = 0.82 + 0.18 * sin(q.x * 9.0);
  float cap = step(abs(q.y), 0.96) * step(0.86, abs(q.y)) * step(d, 1.02);
  vec3 col = lc * (0.8 + 0.3 * (1.0 - d * d)) * ribs * uG.x * (0.9 + 0.1 * sin(uTime * 1.7 + c.x * 9.0));
  put(s, col, body);
  put(s, uBody * 0.4, cap);
  glowAdd(s, lc, exp(-max(d - 1.0, 0.0) * r * 55.0) * 0.24 * step(1.0, d) * uG.x);
}

// balustrade: top rail, mid rail and vertical balusters between y0 and y1
void balustrade(vec2 p, float y0, float y1, float pitch, float w, inout Acc s){
  if (p.y > y1 + 0.02 || p.y < y0) return;
  float bx = (floor(p.x / pitch) + 0.5) * pitch;
  float bal = box(p, vec2(bx, (y0 + y1) * 0.5), vec2(w, (y1 - y0) * 0.5)) * step(p.y, y1);
  float side = p.x - bx;
  vec3 bc = uBody * 1.6 + (side < 0.0 ? uRimL : uRimR) * 0.55 * smoothstep(w * 0.2, w, abs(side)) * uG.x;
  put(s, bc, bal);
  float top = box(p, vec2(p.x, y1 + 0.004), vec2(9.0, 0.0075));
  put(s, uBody * 1.8 + rimAt(p.x) * 0.35, top);
  glowAdd(s, rimAt(p.x), exp(-abs(p.y - (y1 + 0.011)) / 0.0035) * 0.55 * step(y1 + 0.004, p.y) * uG.x);
  float mid = box(p, vec2(p.x, y0 + (y1 - y0) * 0.45), vec2(9.0, 0.0028));
  put(s, uBody * 1.5, mid);
}

void main(){
  vec2 p = vec2(vUv.x * uAspect + uOff, vUv.y);
  float railY = 1.0 - uSet.z;
  float heroX = uSet.y * uAspect;
  Acc s; s.c = vec3(0.0); s.a = 0.0;
  int st = int(uStage + 0.5);

  if (uPart < 0.5){
    // ---------------------------------------------------------------- behind the protagonist
    if (st == 0){
      float slabY = 0.07;
      if (p.y < slabY){
        float seam = step(0.985, fract(p.x / 0.21 + 0.1));
        vec3 face = uBody * (0.9 + 0.6 * vn(vec2(p.x * 9.0, p.y * 14.0))) * (0.5 + 0.8 * (p.y / slabY));
        put(s, face * (1.0 - 0.5 * seam), 1.0);
        put(s, rimAt(p.x) * 1.1 * uG.x, exp(-(slabY - p.y) / 0.004) * 0.95);
        vec3 sc = mix(uTintA, uTintB, 0.5 + 0.5 * sin(p.x * 2.1 + 1.0));
        glowAdd(s, sc, box(p, vec2(p.x, 0.03), vec2(9.0, 0.0026)) * (0.7 + 0.3 * sin(uTime * 0.9 + p.x * 3.0)) * 1.1 * uG.x);
        glowAdd(s, sc, exp(-abs(p.y - 0.03) / 0.016) * 0.1 * uG.x);
      }
    } else if (st == 1){
      // cars gliding on the far road and light caught by puddles
      float gy = uSet.x;
      if (p.y < gy){
        float d = gy - p.y;
        float pud = smoothstep(0.62, 0.92, vn(vec2(p.x * 5.0, d * 38.0)));
        vec3 pc2 = mix(uTintA, uTintB, 0.5 + 0.5 * sin(p.x * 2.3 + d * 6.0));
        glowAdd(s, pc2, pud * exp(-d / 0.12) * 0.65 * uG.w * uG.x);
        for (int k = 0; k < 4; k++){
          float fk = float(k);
          float ly = gy - 0.012 - 0.022 * fk;
          float dir = (k % 2 == 0) ? 1.0 : -1.0;
          float sp = 0.07 + 0.03 * h11(fk * 4.0);
          float x = dir > 0.0 ? mod(uTime * sp + fk * 0.9, uAspect + 0.7) - 0.35 : uAspect + 0.35 - mod(uTime * sp + fk * 0.9, uAspect + 0.7);
          float dx = (p.x - x) * dir;
          float tr = exp(-abs(p.y - ly) / (0.0016 + 0.0009 * fk)) * smoothstep(0.0, 0.01, -dx) * exp(dx / 0.1) * step(dx, 0.0);
          float hd = exp(-(dx * dx) / 0.00003 - (p.y - ly) * (p.y - ly) / 0.000004);
          vec3 tc = dir > 0.0 ? vec3(1.0, 0.16, 0.2) : vec3(0.85, 0.95, 1.0);
          glowAdd(s, tc, (tr * 0.8 + hd * 2.4) * uG.x);
        }
      }
    } else {
      // elevated train line under the catwalk: viaduct beams and a train that passes every half minute (reference 1)
      float deckY = 0.062;
      float beam = box(p, vec2(p.x, deckY - 0.014), vec2(9.0, 0.014));
      float truss = step(0.5, fract((p.x + p.y * 1.0) * 9.0)) * box(p, vec2(p.x, 0.018), vec2(9.0, 0.014));
      put(s, uBody * 1.5 + rimAt(p.x) * 0.15, beam);
      put(s, uBody * 1.1 + uRimR * 0.1, truss * 0.8);
      glowAdd(s, rimAt(p.x), exp(-abs(p.y - (deckY + 0.001)) / 0.0025) * 0.5 * step(deckY, p.y + 0.003) * uG.x);
      float tt = mod(uTime, 36.0) / 13.0;           // 0..1 while the train crosses, then it is gone
      float carLen = 0.4, gap = 0.014;
      float trainLen = 4.0 * carLen + 3.0 * gap;
      float tx = tt * (uAspect + trainLen + 0.2) - trainLen;       // head position moving right
      if (tt < 1.0 && p.y > deckY && p.y < deckY + 0.075){
        float rel = p.x - tx;                                       // 0..trainLen
        if (rel > 0.0 && rel < trainLen){
          float car = floor(rel / (carLen + gap));
          float lc = rel - car * (carLen + gap);
          if (lc < carLen){
            float yy = (p.y - deckY) / 0.075;
            vec3 body = vec3(0.30, 0.09, 0.07) * (0.7 + 0.5 * yy) + uRimL * 0.08;
            float win = step(0.30, yy) * step(yy, 0.80) * step(0.06, lc) * step(lc, carLen - 0.06) * step(0.5, fract(lc / 0.095 + 0.1) + 0.0) ;
            vec3 wc = vec3(0.25, 0.9, 1.0) * (0.75 + 0.25 * sin(uTime * 3.0 + car));
            vec3 tc = mix(body, wc * 0.85 * uG.x, win);
            tc += uTintB * 0.5 * smoothstep(0.1, 0.0, yy);
            put(s, tc, 1.0);
            glowAdd(s, wc, win * 0.25 * uG.x);
          }
        }
        // red tail light, warm headlight wash ahead
        float hdx = (p.x - (tx + trainLen)) ;
        glowAdd(s, vec3(1.0, 0.75, 0.35), exp(-abs(hdx) / 0.05) * step(0.0, hdx) * exp(-abs(p.y - deckY - 0.02) / 0.02) * 0.7 * uG.x);
        glowAdd(s, vec3(1.0, 0.1, 0.12), smoothstep(0.012, 0.0, length(p - vec2(tx - 0.004, deckY + 0.014))) * 2.2 * uG.x);
      }
    }
  } else {
    // ---------------------------------------------------------------- in front of the protagonist
    if (st == 0){
      // solid parapet wall the protagonist leans on: dark panels, a lit coping and a neon strip
      if (p.y < railY && p.y > 0.07){
        float panel = step(0.985, fract(p.x / 0.3 + 0.2));
        vec3 face = uBody * (1.5 + 0.7 * vn(vec2(p.x * 8.0, p.y * 12.0))) * (0.65 + 0.5 * (p.y - 0.07) / (railY - 0.07));
        put(s, face * (1.0 - 0.5 * panel), 1.0);
        put(s, rimAt(p.x) * 1.15 * uG.x, exp(-(railY - p.y) / 0.0035) * 0.95);
        vec3 sc = mix(uTintB, uTintA, 0.5 + 0.5 * sin(p.x * 1.3));
        glowAdd(s, sc, box(p, vec2(p.x, railY - 0.028), vec2(9.0, 0.0022)) * 0.9 * uG.x * (0.8 + 0.2 * sin(uTime + p.x * 2.0)));
        glowAdd(s, sc * 0.5, exp(-abs(p.y - (railY - 0.028)) / 0.015) * 0.08 * uG.x);
        // glossy wet-concrete face: vertical smears of the signs above (same colours, same x), broken by drips and fading downwards
        float dn = (railY - p.y) / (railY - 0.07);                      // 0 at the coping .. 1 at the slab
        float colw = 0.11;
        float ci = floor(p.x / colw);
        float cx = (p.x / colw - ci - 0.5) * colw;
        float rc = h11(ci * 2.37 + 4.0);
        float src = step(0.62, rc);                                      // only some columns carry a reflection
        float jx = (vn(vec2(p.y * 40.0 + ci * 5.0, uTime * 0.25 + ci)) - 0.5) * 0.012 * dn;
        float streak = exp(-(cx + jx) * (cx + jx) / (0.0009 * (0.5 + rc)));
        float broken = smoothstep(0.32, 0.7, vn(vec2(ci * 7.0 + p.x * 3.0, p.y * 38.0 - uTime * 0.12)));
        vec3 rcol = rc > 0.86 ? uWarm : (h11(ci * 9.1) > 0.5 ? uTintA : uTintB);
        float fl = 0.78 + 0.22 * sin(uTime * (0.8 + rc) + ci * 3.0);
        glowAdd(s, rcol, src * streak * broken * exp(-dn * 1.6) * 1.2 * fl * uG.x * uG.w);
        // a thin puddle line where the wall meets the slab
        glowAdd(s, mix(uTintA, uTintB, 0.5 + 0.5 * sin(p.x * 1.7)), exp(-(p.y - 0.07) / 0.006) * 0.28 * (0.5 + 0.5 * vn(vec2(p.x * 12.0, uTime * 0.2))) * uG.x);
      }
      put(s, uBody * 1.8 + rimAt(p.x) * 0.4, box(p, vec2(p.x, railY + 0.004), vec2(9.0, 0.0065)));
      // vertical neon pole at the far right, hanging cable lights
      float pole = box(p, vec2(uAspect - 0.07, 0.5), vec2(0.0034, 0.5));
      put(s, uBody * 1.1 + uRimL * 0.2, pole);
      for (int k = 0; k < 6; k++){
        float fk = float(k);
        float yy = 0.22 + fk * 0.07;
        vec2 c = vec2(uAspect - 0.07, yy);
        float tube = box(p, c, vec2(0.03 + 0.01 * mod(fk, 2.0), 0.0042));
        vec3 tc = (k % 2 == 0) ? uTintA : uTintB;
        float fl = 1.0 - 0.8 * step(0.97, h21(vec2(fk, floor(uTime * 4.0))));
        glowAdd(s, tc, tube * 1.6 * fl * uG.x);
        glowAdd(s, tc, exp(-max(distBox(p, c, vec2(0.036, 0.004)), 0.0) / 0.013) * 0.2 * fl * uG.x);
      }
      cable(p, vec2(0.0, 0.84), vec2(uAspect, 0.78), 0.1, 7.0, s);
    } else if (st == 1){
      // night-market counter the protagonist leans on
      float cw = 0.78;
      if (abs(p.x - heroX) < cw && p.y < railY){
        float seam = step(0.97, fract((p.x - heroX) / 0.16 + 0.5));
        vec3 face = uBody * (1.5 + 0.6 * vn(vec2(p.x * 10.0, p.y * 20.0))) * (0.7 + 0.5 * p.y / max(railY, 1e-3));
        put(s, face * (1.0 - 0.45 * seam), 1.0);
        float lipy = exp(-(railY - p.y) / 0.0035);
        put(s, rimAt(p.x) * 1.2 * uG.x, lipy * 0.95);
        // lit menu boards and a neon strip
        float mb = box(p, vec2(heroX - 0.42, railY * 0.55), vec2(0.17, 0.045));
        float rows = step(0.5, fract(p.y * 70.0));
        glowAdd(s, uWarm * (0.35 + 0.35 * rows) * step(0.35, fract(p.x * 23.0 + 0.2)), mb * 0.9 * uG.x);
        glowAdd(s, uTintB, box(p, vec2(heroX, 0.02), vec2(cw, 0.0026)) * 1.2 * uG.x);
        glowAdd(s, uTintA, box(p, vec2(heroX, railY - 0.02), vec2(cw, 0.0022)) * 1.0 * uG.x);
      }
      // lamp post at the right edge with a hanging sign, lantern string across the top left, power lines
      float post = box(p, vec2(uAspect - 0.07, 0.5), vec2(0.0075, 0.5));
      float arm = box(p, vec2(uAspect - 0.13, 0.86), vec2(0.07, 0.0045));
      put(s, uBody * 1.3 + uRimL * 0.25, max(post, arm));
      vec2 hc = vec2(uAspect - 0.2, 0.72);
      float hang = box(p, hc, vec2(0.026, 0.1));
      float frame = 1.0 - smoothstep(0.0, 0.0045, -distBox(p, hc, vec2(0.026, 0.1)));
      glowAdd(s, uTintA * 0.3, hang * uG.x);
      glowAdd(s, uTintB, hang * frame * 1.1 * uG.x);
      glowAdd(s, uTintA, exp(-max(distBox(p, hc, vec2(0.026, 0.1)), 0.0) / 0.02) * 0.2 * uG.x);
      for (int k = 0; k < 6; k++){
        float fk = float(k);
        float x = 0.1 + fk * 0.15;
        float t = x / 0.95;
        float y = 0.8 - 0.08 * t * (1.0 - t) * 1.6;
        lantern(p, vec2(x, y - 0.03), 0.026, (k % 3 == 1) ? uWarm : uTintA, s);
      }
      cable(p, vec2(0.0, 0.8), vec2(0.95, 0.8), 0.06, 1.0, s);
      cable(p, vec2(0.3, 0.93), vec2(uAspect, 0.9), 0.08, 2.0, s);
    } else {
      // catwalk: grated floor, railing and hanging lanterns
      float floorY = railY - 0.085;
      if (p.y < floorY && p.y > floorY - 0.028){
        float grate = 0.55 + 0.45 * step(0.5, fract(p.x * 48.0));
        put(s, uBody * (1.3 + 0.7 * vn(vec2(p.x * 20.0, 3.0))) * grate + rimAt(p.x) * 0.1, 1.0);
        put(s, rimAt(p.x) * 1.2 * uG.x, exp(-(floorY - p.y) / 0.0035) * 0.95);
      }
      if (p.y < floorY - 0.028 && p.y > floorY - 0.034) glowAdd(s, mix(uTintA, uTintB, 0.5 + 0.5 * sin(p.x * 1.6)), 1.2 * uG.x * (0.75 + 0.25 * sin(uTime * 1.1 + p.x * 4.0)));
      balustrade(p, floorY, railY, 0.034, 0.0022, s);
      for (int k = 0; k < 5; k++){
        float fk = float(k);
        lantern(p, vec2(0.1 + fk * 0.12, 0.9 - 0.03 * sin(fk * 2.0)), 0.022, (k % 2 == 0) ? uTintA : uWarm, s);
      }
      cable(p, vec2(0.0, 0.93), vec2(0.8, 0.93), 0.05, 3.0, s);
      cable(p, vec2(0.0, 0.72), vec2(uAspect, 0.66), 0.09, 7.0, s);
    }
  }
  outColor = vec4(s.c, s.a);
}
`;
