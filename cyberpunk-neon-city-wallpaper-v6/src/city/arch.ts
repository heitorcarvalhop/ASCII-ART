/**
 * V5 architecture kit (GLSL). The city layers are first painted as procedural PIXEL ART on a fixed world grid (PIX) and only then turned
 * into glyphs by the ASCII engine. Every building has a type (residential, commercial, industrial, tower, traditional shophouse), is cut
 * into storeys and bays, and each bay is assembled from components: slab, recessed window (frame, lintel shadow, sill, room interior with
 * lamp / furniture / curtain), balcony with railing and laundry, air-conditioner, pipe with brackets, shopfront with striped scalloped
 * awning and sign band, roll shutter, louvre, pent roof with lanterns, parapet, rooftop tank / stair box / chimney.
 * Lights on the surfaces are quantised with an ordered (Bayer) dither so gradients become pixel-art dither instead of smooth ramps.
 */
export const ARCH_GLSL = /* glsl */ `
const float PIX = 1.0 / 300.0;
float bayer4(vec2 g){
  vec2 a = mod(g, 2.0), b = mod(floor(g * 0.5), 2.0);
  return (mod(a.x * 2.0 + a.y * 3.0, 4.0) * 4.0 + mod(b.x * 2.0 + b.y * 3.0, 4.0)) / 16.0 + 1.0 / 32.0;
}
float dq(float v, vec2 g, float lv){ return floor(v * lv + bayer4(g)) / lv; }
float rect(vec2 q, vec2 a, vec2 b){ return step(a.x, q.x) * step(q.x, b.x) * step(a.y, q.y) * step(q.y, b.y); }

// 0 residential, 1 commercial, 2 industrial, 3 tower (kept on the V4 facade code), 4 traditional shophouse
int archType(float j, float hgt){
  float tr = h11(j * 2.9 + uB.y * 5.1), rr = h11(j * 7.7 + uB.y * 1.3);
  float hn = hgt / max(uA.z, 1e-3);
  if (rr >= 0.52 && rr < 0.66) return 4;
  if (hn > 0.62) return tr < 0.55 ? 3 : 1;
  if (tr < 0.42) return 0;
  if (tr < 0.72) return 1;
  return 2;
}

// rooftop furniture above the parapet: water tank on legs, stair box, chimney
vec3 roofThing(vec2 p, float j, float e0, float wB, float ry, int ty, vec2 pg, vec3 body, inout vec3 glow){
  float S = uC.x;
  float hr = h11(j * 3.3 + uB.y * 2.0);
  float mid = e0 + wB * 0.5;
  vec3 col = body * 1.6;
  if (hr > 0.62){                                         // water tank
    float tx = (p.x - mid) / (S * 1.25);
    float legH = S * 1.0;
    if (ry < legH){
      float post = step(abs(abs(tx) - 0.78), PIX / (S * 1.25) * 1.1);
      float brace = step(abs(ry - legH * 0.5 - tx * legH * 0.3), PIX * 0.9) * step(abs(tx), 0.8);
      return body * 1.2 * max(post, brace);
    }
    float cyl = sqrt(max(0.0, 1.0 - tx * tx));
    float band = step(0.5, fract((ry - legH) / (S * 0.9)));
    col = body * (0.6 + 1.9 * pow(cyl, 1.5)) * (0.75 + 0.25 * band);
    col += uRimL * 0.08 * step(tx, -0.8) * uG.x;
    float cap = (ry - legH) / (S * 2.6);
    if (cap > 0.9) col *= 1.3;
    return col;
  } else if (hr > 0.30 && hr <= 0.55){                    // stair box with a lit door
    float bx = (p.x - (e0 + wB * 0.22)) / (S * 1.5);
    col = body * 1.35;
    float door = step(abs(bx - 0.25), 0.28) * step(ry, S * 1.5);
    col = mix(col, uWarm * 0.45 * uG.y, door * step(0.5, h11(j * 6.6)));
    col = mix(col, body * 0.3, door * step(h11(j * 6.6), 0.5));
    col *= 1.0 - 0.4 * step(S * 2.3 - 2.0 * PIX, ry) * 0.0;
    return col;
  }
  return body * 1.5;
}

// the whole facade of one lot (p is already snapped to the pixel grid; pg is the pixel index)
vec3 archFacade(vec2 p, vec2 pg, float j, float e0, float wB, float hgt, int ty, vec3 body, inout vec3 glow, out float winM){
  float S = uC.x, yr = p.y - uA.w, u = (p.x - e0) / wB;
  winM = 0.0;
  if (yr > hgt) return roofThing(p, j, e0, wB, yr - hgt, ty, pg, body, glow);

  float dk = smoothstep(0.5, 0.9, uB.w);                  // distant layers pack more, smaller storeys per screen height; near layers get big readable bays
  float bayT = S * (ty == 2 ? 4.4 : (ty == 1 ? 3.7 : (ty == 4 ? 3.3 : 3.0))) * mix(0.66, 1.0, dk);
  float nB = max(1.0, floor(wB / bayT + 0.5));
  float bw = wB / nB;
  float fh = S * (ty == 2 ? 4.8 : (ty == 1 ? 4.0 : (ty == 4 ? 3.7 : 3.5))) * mix(0.68, 1.0, dk);
  float lx = (p.x - e0) / bw, ly = yr / fh;
  float cx = floor(lx), cy = floor(ly);
  vec2 c = vec2(lx - cx, ly - cy);
  vec2 q1 = vec2(PIX / bw, PIX / fh);                      // one pixel in cell fractions
  float g = bayer4(pg);
  float fine = step(14.0, bw / PIX);                        // level of detail: small bays keep only the readable blocks (the glyph grid cannot carry 1-pixel detail)
  float ground = 1.0 - step(0.5, cy);
  float hb = h11(j * 6.1 + uB.y * 2.3);
  float rid = h21(vec2(cx + j * 17.3, cy + uB.y * 3.0));
  float act = 0.25 + 1.5 * h11(j * 9.9 + uB.y);
  float lit = step(rid, min(0.92, uC.y * act * 1.4) * uG.y) * step(yr, hgt);
  lit = max(lit, step(0.9, h21(vec2(cy * 1.3 + j, 4.0 + uB.y))) * step(rid, 0.8 * uG.y));
  lit *= 1.0 - 0.85 * step(0.993, h21(vec2(cx * 3.1 + cy, floor(uTime * 0.6 + rid * 40.0) + j)));
  float rc = h21(vec2(cx * 1.7 + j, cy * 0.7 + 3.0));
  vec3 wc = rc < 0.52 ? uWarm : (rc < 0.78 ? uCool : (rc < 0.91 ? uN[0] : uN[1]));
  wc *= 0.45 + 0.75 * h21(vec2(cx, cy + j));
  vec3 lan = vec3(1.0, 0.26, 0.10);
  float pil = step(c.x, 0.09) + step(0.91, c.x);
  vec3 col = body * (0.78 + 0.5 * pil);

  // wall: rain streaks, pilasters with a lit left edge and a shaded right edge
  float stCol = h21(vec2(floor(p.x / (2.0 * PIX)), j));
  col *= 1.0 - (0.12 + 0.22 * fine) * step(0.84, stCol) * (0.45 + 0.55 * vn(vec2(stCol * 40.0, p.y * 14.0)));
  col += body * 0.45 * step(c.x, q1.x) + 0.0;
  col *= 1.0 - 0.25 * step(1.0 - q1.x, c.x);

  // floor slab with a lit edge, and the contact shadow it throws on the storey below
  float slabT = ground > 0.5 ? 0.0 : 0.09;
  float inSlab = step(c.y, slabT);
  // V6: the slab is not a ruler. Its brightness varies per bay and it breaks in short stretches (wear, stains, pipes), so no full-width
  // bright bar reaches the glyph grid (V5 diagnosis: those bars became rows of identical dense glyphs)
  float slabW = 0.45 + 0.95 * h21(vec2(cx * 1.3 + j, cy * 2.1 + 1.0));
  float slabBreak = step(0.80, h21(vec2(floor(p.x / (3.0 * PIX)) + j * 0.7, cy + 4.0)));
  inSlab *= 1.0 - slabBreak;
  col = mix(col, body * (1.0 + 0.55 * slabW), inSlab);
  col += mix(uRimL, uRimR, 0.5) * 0.06 * step(slabT - q1.y, c.y) * inSlab * uG.x;
  float shd = step(1.0 - 2.0 * q1.y, c.y) * 0.45 + step(1.0 - 5.0 * q1.y, c.y) * 0.18;
  col *= 1.0 - shd * (0.35 + 0.65 * h21(vec2(floor(p.x / (5.0 * PIX)) + j, cy + 9.0)));

  // ---- window
  vec2 wa = vec2(0.20, 0.18), wb = vec2(0.80, 0.78);
  if (ty == 1){ wa = vec2(0.07, 0.20); wb = vec2(0.93, 0.74); }
  else if (ty == 2){ wa = vec2(0.28, 0.52); wb = vec2(0.72, 0.84); }
  else if (ty == 4){ wa = vec2(0.15, 0.14); wb = vec2(0.85, 0.74); }
  float inW = rect(c, wa, wb) * (1.0 - ground);
  vec2 dd = max(max(wa - c, c - wb), 0.0) / q1;
  if (inW > 0.5){
    vec2 dpx = min(c - wa, wb - c) / q1;
    float edgePx = min(dpx.x, dpx.y);
    vec2 wq = (c - wa) / (wb - wa);
    vec3 fr = body * 1.7 + vec3(0.008);
    vec3 room;
    if (lit > 0.5){
      float lampX = 0.3 + 0.4 * h21(vec2(cx, cy + 2.0) + j);
      float lamp = exp(-length((wq - vec2(lampX, 0.8)) * vec2(1.6, 1.0)) * 2.4);
      room = wc * (0.5 + 0.3 * wq.y + 0.55 * lamp);
      room *= 1.0 - 0.55 * smoothstep(0.22, 0.0, wq.y);
      float fw = 0.25 + 0.4 * h21(vec2(cy, cx) + j), fhh = 0.14 + 0.24 * h21(vec2(cx, cy) * 1.7 + j);
      room = mix(room, wc * 0.1, rect(wq, vec2(0.38, 0.12), vec2(0.38 + fw, 0.12 + fhh)) * step(0.45, rid) * fine);
      float cur = step(wq.x, 0.1 + 0.18 * h21(vec2(cx + 3.0, cy) + j)) * step(0.55, h21(vec2(cx, cy + 9.0) + j));
      room = mix(room, wc * (0.32 + 0.22 * step(0.5, fract(wq.x * (wb.x - wa.x) * bw / (2.0 * PIX)))), cur * fine);
      room *= 0.95 * uG.y;
      winM = 1.0;
    } else {
      room = body * 0.3 + uCool * 0.03 * (0.5 + 0.5 * vn(wq * 5.0 + cx + cy * 3.1));
      room += uCool * 0.05 * step(fract((wq.x + wq.y) * 1.6 + rid), 0.09);          // diagonal glint on the dark pane
    }
    col = room;
    if (ty == 2){                                                                     // grated industrial window
      col = mix(col, fr * 0.8, step(0.55, fract(wq.x * 5.0 + 0.1)) * 0.6);
    } else if (ty == 4){                                                              // lattice (shoji) window
      float lat = clamp(step(fract(wq.x * 5.0), 0.16) + step(fract(wq.y * 4.0), 0.2), 0.0, 1.0);
      col = mix(col, vec3(0.10, 0.045, 0.035) * (0.6 + 0.8 * lum(body) * 6.0), lat);
    } else {
      float mull = step(abs(wq.x - 0.5), 0.5 * q1.x / (wb.x - wa.x)) * step(0.4, h21(vec2(cx, 5.0) + j));
      float tran = step(abs(wq.y - 0.74), 0.5 * q1.y / (wb.y - wa.y)) * step(0.5, h11(j * 1.9));
      col = mix(col, fr * 0.8, clamp(mull + tran, 0.0, 1.0) * fine);
    }
    col = mix(col, fr, step(edgePx, 1.0));
    col *= 1.0 - 0.5 * step(wb.y - c.y, (1.0 + 2.0 * fine) * q1.y) * step(1.0, edgePx);                // lintel shadow
    col += body * 1.2 * step(c.y - wa.y, q1.y) * step(edgePx, 1.5) * 0.0;
  } else if (ground < 0.5 && ty != 2){
    // light of the lit window falls on the wall around it (dithered)
    float halo = lit * exp(-length(dd) / 7.0);
    col += wc * dq(halo, pg, 3.0) * 0.065 * uG.y;
  }
  // sill
  col += body * 1.0 * step(abs(c.y - (wa.y - q1.y)), 0.5 * q1.y) * step(wa.x - q1.x, c.x) * step(c.x, wb.x + q1.x) * (1.0 - ground) * step(float(ty), 1.5);

  // ---- balcony with railing (residential / commercial), some with laundry
  float bal = step(hb, 0.55) * step(0.3, h21(vec2(cy * 3.7 + j, 5.0))) * (1.0 - ground) * step(float(ty), 1.5);
  if (bal > 0.5){
    float bars = max(step(0.4, fract(c.x * bw / (3.0 * PIX))), 1.0 - fine);
    float inR = step(0.09, c.y) * step(c.y, 0.40) * step(0.03, c.x) * step(c.x, 0.97);
    col = mix(col, col * 0.55, inR * (1.0 - bars));
    col = mix(col, body * 2.5 + uCool * 0.01, inR * bars * (0.9 - 0.45 * (1.0 - fine)));
    col = mix(col, body * 3.0 + uRimL * 0.02, step(abs(c.y - 0.40), 0.5 * q1.y) * step(0.03, c.x) * step(c.x, 0.97));
    col = mix(col, body * 1.8, step(c.y, 0.09) * step(0.02, c.x) * step(c.x, 0.98));
    float lau = step(0.8, h21(vec2(cx * 1.9 + j, cy + 11.0))) * fine;
    float pole = step(abs(c.y - 0.80), 0.5 * q1.y) * step(0.08, c.x) * step(c.x, 0.92);
    float cloth = step(0.48, c.y) * step(c.y, 0.80) * step(0.5, fract(c.x * 3.0)) * step(0.1, c.x) * step(c.x, 0.9);
    vec3 cl = h21(vec2(floor(c.x * 3.0), cx + j)) < 0.5 ? uWarm * 0.12 : uCool * 0.14;
    col = mix(col, cl * 0.8, lau * cloth * step(0.45, c.y - 0.0));
    col = mix(col, body * 2.0, lau * pole);
  }
  // ---- air-conditioner with a fan grille and a drip stain
  float ac = fine * step(0.93, h21(vec2(cx * 2.1 + j, cy * 1.3 + 7.0))) * (1.0 - bal) * (1.0 - ground) * step(float(ty), 2.5);
  if (ac > 0.5){
    vec2 acc = vec2(0.77, 0.17);
    float box = rect(c, vec2(0.58, 0.05), vec2(0.96, 0.27));
    col = mix(col, body * 2.6 + uCool * 0.02, box);
    col += body * 1.0 * box * step(0.27 - q1.y, c.y);
    col = mix(col, body * 0.3, box * step(length((c - acc) / q1), 3.2));
    col *= 1.0 - 0.35 * step(abs(c.x - 0.8), q1.x * 0.6) * step(c.y, 0.05) * (1.0 - box);
  }
  // ---- vertical pipe with brackets
  if (hb > 0.5 && hb < 0.8 && fine > 0.5){
    float pipeC = floor(h11(j * 6.3) * nB);
    float pipe = step(cx, pipeC + 0.1) * step(pipeC - 0.1, cx) * step(0.06, c.x) * step(c.x, 0.06 + 1.7 * q1.x);
    float brk = step(abs(c.y - 0.5), 1.2 * q1.y) * step(0.03, c.x) * step(c.x, 0.06 + 3.4 * q1.x) * step(cx, pipeC + 0.1) * step(pipeC - 0.1, cx);
    col = mix(col, body * 2.6, clamp(pipe + brk, 0.0, 1.0));
  }
  // ---- industrial: louvre vents and a horizontal pipe run
  if (ty == 2 && ground < 0.5){
    float lv = rect(c, vec2(0.15, 0.12), vec2(0.85, 0.40)) * step(0.55, rid);
    col = mix(col, body * (0.35 + 1.2 * step(0.5, fract(c.y * 14.0))), lv);
    float run = step(abs(c.y - 0.46), 1.1 * q1.y) * step(0.3, hb);
    col = mix(col, body * 2.4 + uWarm * 0.01, run);
    col += lan * 0.9 * uG.x * step(length((c - vec2(0.06, 0.9)) / q1), 1.6) * step(0.5, fract(uTime * 0.7 + cx * 0.37)) * step(0.7, rid);
  }
  // ---- commercial: LED strip on the slab of some storeys
  if (ty == 1 && ground < 0.5){
    float led = step(0.74, h21(vec2(cy * 1.3 + j, 8.0))) * step(0.88, c.y) * step(c.y, 0.97);
    col += neonPick(h11(j * 5.0 + cy)) * led * 0.5 * uG.x * (0.7 + 0.3 * sin(uTime * 1.5 + j + cx));
  }

  // ---- ground floor: shopfront, awning (or pent roof with lanterns for traditional lots), sign band, doors, shutters
  if (ground > 0.5){
    float shopOn = step(0.12, h11(j * 3.7 + uB.y));
    vec3 shopC = (rc < 0.5 ? uWarm : (rc < 0.8 ? uN[1] : uCool)) * (0.55 + 0.6 * h21(vec2(cx, 3.0) + j));
    vec2 sa = vec2(0.06, 0.03), sb = vec2(0.94, 0.58);
    float inS = rect(c, sa, sb);
    vec2 sq = (c - sa) / (sb - sa);
    vec3 sh;
    if (ty == 2 || shopOn < 0.5){
      float open = step(0.35, h21(vec2(cx + j, 2.0))) * 0.0 + 0.5 * step(0.75, h21(vec2(cx, j + 6.0)));
      sh = body * (1.2 + 0.7 * step(0.5, fract(c.y * fh / (2.0 * PIX)))) * 1.2;
      sh = mix(sh, shopC * 0.4 * uG.y, step(1.0 - open, sq.y) * 0.9);
    } else {
      sh = shopC * (0.5 + 0.5 * sq.y);
      float shelf = step(fract(sq.y * 4.0), 0.12);
      float item = step(0.76, h21(floor(pg * 0.5) + j)) * (1.0 - shelf) * step(0.25, sq.y);
      sh *= 1.0 - 0.55 * shelf;
      sh += neonPick(h21(floor(pg * 0.5) + j + 3.0)) * item * 0.35;
      sh = mix(sh, body * 1.5, step(sq.y, 0.2));
      sh = mix(sh, shopC * 0.15, step(0.2, sq.y) * step(sq.y, 0.2 + 2.0 * q1.y / (sb.y - sa.y)) * 0.0);
      // a customer / clerk silhouette
      float pers = step(0.8, h21(vec2(cx * 2.3, j + 9.0)));
      float pxm = 0.5 + 0.2 * sin(uTime * 0.1 + cx);
      sh = mix(sh, shopC * 0.06, pers * (step(length((sq - vec2(pxm, 0.62)) * vec2(1.0, 0.7) / vec2(0.07, 0.1)), 1.0) + rect(sq, vec2(pxm - 0.1, 0.2), vec2(pxm + 0.1, 0.52))));
      sh *= uG.y * 0.9;
      winM = 1.0;
    }
    col = mix(col, sh, inS);
    col = mix(col, body * 2.2, inS * step(min(min(c.x - sa.x, sb.x - c.x), min(c.y - sa.y, sb.y - c.y)) / min(q1.x, q1.y), 1.0));
    // doorway
    float door = step(0.8, h21(vec2(cx * 1.3 + j, 7.0)));
    col = mix(col, vec3(0.004) + shopC * 0.05, door * rect(c, vec2(0.30, 0.0), vec2(0.70, 0.52)));
    col += shopC * 0.35 * door * step(0.70 - 2.0 * q1.x, c.x) * step(c.x, 0.70) * step(c.y, 0.52) * uG.y;
    col = mix(col, body * 1.9, door * rect(c, vec2(0.26, 0.0), vec2(0.74, 0.03)));
    vec3 awC = neonPick(h11(j * 5.7 + uB.y));
    if (ty == 4){
      // pent roof (tile band with a dark underside) and hanging red lanterns
      float pent = step(0.64, c.y) * step(c.y, 0.82 - 0.03 * c.x * 0.0);
      float tileRow = step(0.5, fract(c.y * fh / (2.0 * PIX) + 0.5 * step(0.5, fract(c.x * bw / (4.0 * PIX)))));
      vec3 tc = (vec3(0.05, 0.06, 0.07) + body * 1.2) * (0.7 + 0.45 * tileRow);
      col = mix(col, tc, pent);
      col += mix(uRimL, uRimR, 0.5) * 0.08 * step(0.82 - q1.y, c.y) * step(c.y, 0.82) * uG.x;
      col *= 1.0 - 0.5 * step(0.58, c.y) * step(c.y, 0.64);
      for (int li = 0; li < 2; li++){
        vec2 lc = vec2(0.25 + 0.5 * float(li), 0.57);
        float ld = length((c - lc) / q1 / vec2(2.2, 3.0));
        col = mix(col, lan * (0.85 + 0.25 * sin(uTime + cx + float(li))) * uG.x, step(ld, 1.0));
        glow += lan * 0.18 * exp(-length((c - lc) / q1) / 7.0) * uG.x * step(cy, 0.5);
      }
    } else {
      float aw0 = 0.60;
      float scal = 0.05 * abs(fract(lx * 3.0) - 0.5) * 2.0;
      float inAw = step(aw0 + scal, c.y) * step(c.y, 0.80) * step(0.03, c.x) * step(c.x, 0.97) * (ty == 2 ? 0.0 : 1.0);
      float stripe = step(0.5, fract(p.x / (S * 0.9)));
      vec3 ac2 = mix(body * 0.7, awC * 0.2 * uG.x + body * 0.5, stripe);
      col = mix(col, ac2, inAw);
      col += awC * 0.07 * inAw * step(c.y, 0.66) * uG.x;
      col *= 1.0 - 0.5 * step(aw0 - 0.07, c.y) * step(c.y, aw0 + scal * 0.0) * inS * (ty == 2 ? 0.0 : 1.0);
    }
    // sign band above the shop: dark plate with neon pixel lettering
    vec2 bq = (c - vec2(0.04, 0.84)) / vec2(0.92, 0.13);
    float band = rect(bq, vec2(0.0), vec2(1.0)) * step(float(ty), 3.5) * shopOn;
    vec3 sgc = neonPick(h11(j * 4.1 + uB.y * 2.0));
    col = mix(col, body * 0.5 + sgc * 0.012, band);
    vec2 gq = floor(vec2(bq.x * bw, bq.y * fh * 0.13) / ((3.0 - 1.5 * fine) * PIX));
    float stroke = step(0.5, h21(gq + j * 3.0)) * step(0.1, bq.y) * step(bq.y, 0.9) * step(0.06, bq.x) * step(bq.x, 0.94) * step(2.0, fract(gq.x * 0.5) * 3.0 + 1.5);
    col += sgc * stroke * band * 1.1 * uG.x * (0.8 + 0.2 * sin(uTime * 1.3 + j));
    glow += sgc * 0.12 * band * uG.x;
  }

  // ---- parapet and cornice
  float dtop = (hgt - yr) / PIX;
  if (dtop < 1.0) col = body * 2.4 + mix(uRimL, uRimR, u) * 0.08 * uG.x;
  else if (dtop < 4.0) col = mix(col, body * 1.35, 0.9);
  else if (dtop < 6.0) col *= 0.62;

  // distance from the lit window: wall near neon spill is handled in the caller, with the same dither
  return col;
}
`;
