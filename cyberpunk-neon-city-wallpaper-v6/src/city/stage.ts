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

// elevated rail line (reference 1): girder with a lattice underside, concrete piers, overhead-wire poles with a catenary, a signal, and a
// five-car train (rounded cars, doors, lit windows with passengers, pantograph, bogies, headlight). Painted on the pixel grid.
void viaduct(vec2 p, float deckY, float period, inout Acc s){
  const float PX = 1.0 / 300.0;
  vec2 q = floor(p / PX) * PX + 0.5 * PX;
  float rail = deckY + 3.0 * PX;
  // deck slab, top face lit by the neon, lattice girder under it
  float slabB = deckY - 5.0 * PX;
  if (q.y <= rail && q.y > slabB){
    vec3 gc = uBody * 1.9 + rimAt(q.x) * 0.10;
    float top = step(rail - 2.0 * PX, q.y);
    put(s, gc * (0.75 + 0.8 * top), 1.0);
    put(s, rimAt(q.x) * 0.5 * uG.x, step(rail - PX, q.y));
  }
  float tz = step(deckY - 0.052, q.y) * step(q.y, slabB);
  float lat = clamp(step(abs(fract((q.x + q.y) * 11.0) - 0.5), 0.07) + step(abs(fract((q.x - q.y) * 11.0) - 0.5), 0.07), 0.0, 1.0);
  put(s, uBody * 1.2 + uRimR * 0.08, tz * lat);
  put(s, uBody * 1.0, step(deckY - 0.054, q.y) * step(q.y, deckY - 0.052));
  // concrete piers with a lit left edge, rain stains and a flared head
  float pw = 0.42;
  float pc = (floor(q.x / pw) + 0.5) * pw;
  float dx = abs(q.x - pc);
  float pier = step(dx, 0.014) * step(q.y, deckY - 0.054) + step(dx, 0.030) * step(deckY - 0.074, q.y) * step(q.y, deckY - 0.054);
  float stain = 0.55 + 0.45 * vn(vec2(q.x * 120.0, q.y * 9.0));
  put(s, uBody * 1.1 * stain + rimAt(q.x) * 0.06 * step(q.x, pc), clamp(pier, 0.0, 1.0));
  // catenary: poles with an arm every second pier, a drooping contact wire, a signal lamp
  float pp = 0.84;
  float pcx = (floor((q.x + 0.1) / pp) + 0.5) * pp - 0.1;
  float pole = step(abs(q.x - pcx), 1.2 * PX) * step(rail, q.y) * step(q.y, rail + 0.12);
  float arm = step(abs(q.y - (rail + 0.112)), 1.0 * PX) * step(abs(q.x - pcx), 0.02);
  put(s, uBody * 1.8 + rimAt(q.x) * 0.2, clamp(pole + arm, 0.0, 1.0));
  float tw = (q.x - (pcx - pp * 0.5 + 0.0)) / pp;
  float wy = rail + 0.095 - 0.008 * 4.0 * fract(tw + 0.5) * (1.0 - fract(tw + 0.5));
  put(s, uBody * 1.2 + rimAt(q.x) * 0.15, step(abs(q.y - wy), 0.6 * PX) * 0.9);
  float sig = step(length((q.xy - vec2(pcx + 0.012, rail + 0.07)) / PX), 2.0);
  vec3 sc = step(0.5, fract(uTime * 0.12 + pcx)) > 0.5 ? vec3(1.0, 0.12, 0.1) : vec3(0.15, 1.0, 0.45);
  put(s, sc * uG.x, sig);
  glowAdd(s, sc, exp(-length(q.xy - vec2(pcx + 0.012, rail + 0.07)) / 0.012) * 0.25 * uG.x);
  // rails and sleepers
  put(s, vec3(0.5, 0.55, 0.62) * 0.5 * uG.x, step(abs(q.y - (rail + PX)), 0.6 * PX) * 0.9);
  put(s, uBody * 2.2, step(abs(q.y - (rail + 0.5 * PX)), 0.5 * PX) * step(0.5, fract(q.x * 60.0)) * 0.7);

  // the train
  float tt = mod(uTime + 9.0, period) / 13.0;
  float carLen = 0.44, gap = 0.012, H = 0.062;
  const int N = 5;
  float trainLen = float(N) * carLen + float(N - 1) * gap;
  float tx = tt * (uAspect + trainLen + 0.3) - trainLen;
  float y0 = rail + 3.0 * PX;
  if (tt < 1.0 && q.y > y0 - 6.0 * PX && q.y < y0 + H + 0.03){
    float rel = q.x - tx;
    if (rel > 0.0 && rel < trainLen){
      float car = floor(rel / (carLen + gap));
      float lc = rel - car * (carLen + gap);
      float yy = (q.y - y0) / H;
      bool head = car > float(N) - 1.5;
      bool tail = car < 0.5;
      if (lc < carLen && yy > -0.05 && yy < 1.0){
        // rounded roof corners and a slanted nose on the leading car
        float cutR = min(3.0 * PX, carLen) ;
        float edgeD = min(lc, carLen - lc);
        float corner = step(edgeD, 3.0 * PX) * step(1.0 - yy, (3.0 * PX - edgeD) / H + 0.0 * cutR);
        float nose = head ? step(carLen - lc, 0.05 * (yy)) : 0.0;
        if (corner < 0.5 && nose < 0.5){
          vec3 body = vec3(0.16, 0.20, 0.24) * (0.8 + 0.5 * yy) + uRimL * 0.05;
          // stripe along the flank in the sign colour, light bleeding on the roof
          body = mix(body, uTintA * 0.55 * uG.x, step(abs(yy - 0.24), 0.045));
          body += uTintB * 0.30 * smoothstep(0.80, 1.0, yy) * uG.x;
          // windows (lit, with passenger silhouettes) and doors
          float wcell = lc / 0.072;
          float wf = fract(wcell);
          float doorZone = step(abs(lc - carLen * 0.25), 0.032) + step(abs(lc - carLen * 0.75), 0.032);
          float inWin = step(0.42, yy) * step(yy, 0.84) * step(0.12, wf) * step(wf, 0.88) * step(0.03, lc) * step(lc, carLen - 0.03);
          float cr = h21(vec2(floor(wcell) + car * 7.0, 3.0));
          vec3 lampC = cr < 0.55 ? uWarm : (cr < 0.85 ? vec3(0.7, 0.95, 1.0) : uTintB);
          vec3 inside = lampC * (0.55 + 0.3 * yy) * uG.y;
          float pass = step(0.55, h21(vec2(floor(wcell) * 1.3, car + 5.0)));
          float head2 = step(length((vec2(wf, yy) - vec2(0.5, 0.64)) / vec2(0.18, 0.12)), 1.0) + step(abs(wf - 0.5), 0.26) * step(yy, 0.56) * step(0.42, yy);
          inside = mix(inside, inside * 0.12, pass * clamp(head2, 0.0, 1.0));
          body = mix(body, inside, inWin * (1.0 - doorZone));
          body = mix(body, vec3(0.06, 0.07, 0.09), doorZone * step(0.1, yy) * step(yy, 0.9) * 0.9);
          body = mix(body, lampC * 0.35 * uG.y, doorZone * step(0.45, yy) * step(yy, 0.84) * step(abs(fract(lc / 0.032) - 0.5), 0.46) * 0.8);
          // undercarriage: skirt, bogies with wheels
          float under = step(yy, 0.10);
          body = mix(body, vec3(0.03, 0.035, 0.04), under);
          float bog = step(abs(lc - carLen * 0.14), 0.04) + step(abs(lc - carLen * 0.86), 0.04);
          body = mix(body, vec3(0.10, 0.11, 0.13), clamp(bog, 0.0, 1.0) * step(yy, 0.0 + 0.5 * 0.0 + 0.0) );
          // roof gear: pantograph on every second car, small AC boxes
          put(s, body, 1.0);
          glowAdd(s, lampC, inWin * (1.0 - doorZone) * 0.18 * uG.x);
        }
        // roof equipment above the body
      }
      // V6: dark coupler / bellows between cars, so the five cars read as separate carriages
      if (lc >= carLen && yy > 0.06 && yy < 0.42) put(s, vec3(0.025, 0.03, 0.035), 1.0);
      if (yy >= 1.0 && yy < 1.0 + 3.0 * PX / H){
        float pant = step(abs(car - 2.0), 0.5) * step(abs(lc - carLen * 0.5), 0.02 + (yy - 1.0) * 0.8);
        put(s, uBody * 2.0, pant * step(0.5, fract((lc + yy * 3.0) * 38.0)));
        float acb = step(abs(lc - carLen * 0.2), 0.03) + step(abs(lc - carLen * 0.8), 0.03);
        put(s, uBody * 1.6, clamp(acb, 0.0, 1.0) * step(yy, 1.0 + 2.0 * PX / H));
      }
    }
    // pantograph arm up to the wire
    float pcar = tx + 2.0 * (carLen + gap) + carLen * 0.5;
    float ay = (q.y - (y0 + H)) / (wy - (y0 + H));
    put(s, uBody * 2.2, step(abs(q.x - (pcar + (ay - 0.5) * 0.0)), 1.0 * PX) * step(0.0, ay) * step(ay, 1.0) * 0.0);
    // headlight wash on the rail ahead, red tail lamps
    float hdx = q.x - (tx + trainLen);
    glowAdd(s, vec3(1.0, 0.85, 0.5), exp(-abs(hdx) / 0.07) * step(0.0, hdx) * exp(-abs(q.y - y0 - 0.02) / 0.016) * 0.8 * uG.x);
    glowAdd(s, vec3(1.0, 0.1, 0.12), exp(-length(q.xy - vec2(tx - 0.002, y0 + 0.016)) / 0.008) * 0.9 * uG.x);
  }
  // light of the train on the girder / rail below it
  if (tt < 1.0){
    float inT = step(tx, q.x) * step(q.x, tx + trainLen);
    glowAdd(s, vec3(0.75, 0.88, 1.0), inT * exp(-abs(q.y - (y0 - 0.012)) / 0.010) * 0.4 * uG.y);      // V6: the lit windows glint on the rails and deck under the train
  }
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
      // elevated viaduct on the lower level (the lower city is seen from above); a train crosses it now and then
      viaduct(p, 0.205, 52.0, s);
      // street canyon glow: light of the shops caught on the wet road far below
      float gy2 = 0.035;
      if (p.y < gy2){
        float dd = gy2 - p.y;
        float pu = smoothstep(0.5, 0.9, vn(vec2(p.x * 7.0, dd * 60.0 + uTime * 0.05)));
        vec3 pc3 = mix(uTintA, uTintB, 0.5 + 0.5 * sin(p.x * 1.7 + dd * 9.0));
        glowAdd(s, pc3, pu * exp(-dd / 0.03) * 0.5 * uG.w * uG.x);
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
      viaduct(p, 0.062, 36.0, s);
    }
  } else {
    // ---------------------------------------------------------------- in front of the protagonist
    if (st == 0){
      // a balcony wall seen in perspective: flat under the figure, then falling away to the left (no horizontal divider across the scene)
      float slope = 0.40;
      float xe = heroX - 0.30;
      float wallTop = railY - max(xe - p.x, 0.0) * slope;
      if (p.y < wallTop && wallTop > 0.0){
        float h0 = max(wallTop, 0.02);
        float dn = clamp((wallTop - p.y) / max(h0, 0.05), 0.0, 1.0);
        float depthFade = smoothstep(xe - 0.9, xe, p.x);                     // far end of the wall sinks into the dark
        // material: brushed steel panels over concrete: horizontal brushing, vertical panel seams with bolts, rain stains, wear
        vec3 tn = 0.55 + 0.45 * uBody / max(max(uBody.r, uBody.g), max(uBody.b, 1e-4));
        float brush = vn(vec2(p.x * 7.0, p.y * 110.0));
        float stainW = vn(vec2(p.x * 4.0, p.y * 6.0 + 3.0)) * 0.7 + 0.3 * vn(vec2(p.x * 22.0, p.y * 3.0));
        float pxn = p.x / 0.32 + 0.2;
        float seamX = 1.0 - smoothstep(0.0, 0.03, min(fract(pxn), 1.0 - fract(pxn)));
        float bolts = step(0.92, fract(p.y / 0.05)) * (1.0 - smoothstep(0.0, 0.05, min(fract(pxn), 1.0 - fract(pxn)) - 0.03)) * 0.0;
        float bx = abs(fract(pxn) - 0.5);
        float bolt = smoothstep(0.012, 0.004, length(vec2(min(fract(pxn), 1.0 - fract(pxn)) * 0.32 - 0.016, (fract(p.y / 0.055) - 0.5) * 0.055)));
        vec3 alb = vec3(0.12, 0.13, 0.155) * tn * (0.55 + 0.75 * brush) * (0.45 + 0.9 * stainW);
        alb *= 1.0 - 0.5 * seamX;
        alb += vec3(0.16, 0.17, 0.2) * bolt * 0.8;
        // light on the wall: neon strip and coping reflect on the upper part, pools of the sign colours, cold ambient
        vec3 sCol = mix(uTintB, uTintA, 0.5 + 0.5 * sin(p.x * 1.3));
        vec3 lit = vec3(0.018, 0.022, 0.04) + uRimL * 0.01
                 + sCol * exp(-(wallTop - p.y) / 0.07) * 0.85
                 + uTintA * exp(-pow((p.x - (heroX - 0.55)) / 0.28, 2.0)) * 0.12 * (1.0 - 0.6 * dn)
                 + uTintB * exp(-pow((p.x - (heroX + 0.45)) / 0.3, 2.0)) * 0.14 * (1.0 - 0.6 * dn)
                 + uWarm * exp(-pow((p.x - (uAspect - 0.15)) / 0.2, 2.0)) * 0.18 * (1.0 - 0.6 * dn);
        vec3 face = alb * lit * 3.6 * (0.3 + 0.7 * depthFade);
        // brushed-metal sheen: wet streaks catch the colours as thin vertical highlights
        float wetc = floor(p.x / 0.037);
        face += sCol * step(0.8, h11(wetc * 2.9)) * smoothstep(0.0012, 0.0, abs(fract(p.x / 0.037) - 0.5) * 0.037 - 0.0008) * (1.0 - dn) * 0.35 * (0.3 + 0.7 * depthFade);
        put(s, face, 1.0);
        // a top face with thickness (lit by the strip) above the front face
        float topf = smoothstep(wallTop - 0.012, wallTop - 0.010, p.y);
        put(s, (uBody * 3.0 + rimAt(p.x) * 0.55) * (0.5 + 0.5 * depthFade), topf * 0.95);
        // electrical box with an indicator LED, a conduit run, wear marks
        vec2 eb = vec2(heroX + 0.38, wallTop * 0.5);
        float ebox = box(p, eb, vec2(0.045, 0.034));
        put(s, uBody * 2.2 + vec3(0.02), ebox);
        put(s, vec3(0.0), box(p, eb + vec2(0.0, 0.0), vec2(0.036, 0.026)) * 0.5);
        glowAdd(s, vec3(1.0, 0.18, 0.15), smoothstep(0.006, 0.0, length(p - (eb + vec2(0.03, 0.022)))) * (0.6 + 0.4 * step(0.5, fract(uTime * 0.5))) * uG.x);
        float conduit = box(p, vec2(heroX + 0.38, wallTop * 0.5 + 0.1), vec2(0.0035, wallTop * 0.5 - 0.1));
        put(s, uBody * 2.0 + vec3(0.02), conduit * step(p.x, heroX + 0.5));
        put(s, rimAt(p.x) * 1.15 * uG.x * (0.4 + 0.6 * depthFade), exp(-(wallTop - p.y) / 0.0035) * 0.95);
        // wet-concrete smears of the signs above (same colours, same x), broken by drips, fading with depth
        float colw = 0.11;
        float ci = floor(p.x / colw);
        float cx = (p.x / colw - ci - 0.5) * colw;
        float rc = h11(ci * 2.37 + 4.0);
        float src = step(0.58, rc);
        float jx = (vn(vec2(p.y * 40.0 + ci * 5.0, uTime * 0.25 + ci)) - 0.5) * 0.012 * dn;
        float streak = exp(-(cx + jx) * (cx + jx) / (0.0009 * (0.5 + rc)));
        float broken = smoothstep(0.32, 0.7, vn(vec2(ci * 7.0 + p.x * 3.0, p.y * 38.0 - uTime * 0.12)));
        vec3 rcol = rc > 0.86 ? uWarm : (h11(ci * 9.1) > 0.5 ? uTintA : uTintB);
        float fl = 0.78 + 0.22 * sin(uTime * (0.8 + rc) + ci * 3.0);
        glowAdd(s, rcol, src * streak * broken * exp(-dn * 1.4) * 1.1 * fl * uG.x * uG.w * (0.3 + 0.7 * depthFade));
        // conduit and cables running along the wall face, with small lights
        float duct = box(p, vec2(p.x, wallTop - 0.05 - max(xe - p.x, 0.0) * 0.0), vec2(9.0, 0.0));
        float dy = p.y - (wallTop - 0.045);
        put(s, uBody * 2.0 + rimAt(p.x) * 0.25, (1.0 - smoothstep(0.0022, 0.0034, abs(dy))) * 0.9);
        float lk = floor(p.x / 0.09);
        glowAdd(s, h11(lk * 3.3) > 0.5 ? uTintA : uTintB, (1.0 - smoothstep(0.0, 0.006, length(vec2(fract(p.x / 0.09) - 0.5, dy / 0.09 * 1.0) * vec2(0.09, 1.0)))) * step(0.72, h11(lk * 1.9)) * 0.9 * uG.x * (0.5 + 0.5 * depthFade));
      }
      // perspective railing on the sloped part: posts, a handrail parallel to the wall top, a neon line
      if (p.x < xe + 0.02 && wallTop > 0.035){
        float rh = 0.055;
        float pitch = 0.065;
        float bx = (floor(p.x / pitch) + 0.5) * pitch;
        float topAt = railY - max(xe - bx, 0.0) * slope;
        float post = box(p, vec2(bx, topAt + rh * 0.5), vec2(0.0024, rh * 0.5));
        float hand = 1.0 - smoothstep(0.0025, 0.0042, abs(p.y - (wallTop + rh)));
        float railFade = smoothstep(xe - 1.0, xe - 0.3, p.x);
        put(s, uBody * 1.8 + rimAt(p.x) * 0.5, max(post, hand * 0.95) * railFade);
        glowAdd(s, rimAt(p.x), exp(-abs(p.y - (wallTop + rh + 0.003)) / 0.0035) * 0.4 * railFade * uG.x);
      }
      // coping lip on the flat part
      put(s, uBody * 1.8 + rimAt(p.x) * 0.4, box(p, vec2(p.x, wallTop + 0.004), vec2(0.0, 0.0)) );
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
