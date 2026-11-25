"""
V4.2 protagonist: the selected sketch (alternative A) rebuilt as a layered, painted character.

Geometry = the sketch's silhouette (sketch_geom.py: shape only). Everything else (folds, tone, materials, light, hat weave,
sword, sash, hair) is painted here from code. Layers are cut out of the sketch silhouette with authored regions, so the outline
stays the sketch's outline and every layer can move independently under the wind.

Run:  python paint_sketch.py [preview-dir]   -> out/sketch_preview.png (flat composite) and layer list
"""
import sys
import numpy as np
from PIL import Image, ImageDraw

import paintlib as pl
from paintlib import *  # noqa
import sketch_geom as sg

pl.USE_T = False

LAYERS = []
GX, GY = OX, OY          # grid pixel -> figure units (the debug grid image uses sprite-canvas pixels)


def g(*pts):
    """canvas-pixel coordinates (as read on out/sketch_mask_grid.png) -> figure units"""
    return [(x + GX, y + GY) for x, y in pts]


def L(name, mask, tone=0.18):
    lay = Layer(name, mask)
    lay.tone[:] = tone
    LAYERS.append(lay)
    return lay


def F(root, tip, bow, w, depth):
    return (sweep(root, tip, bow), w, depth)


def fill_holes(m):
    """fill enclosed holes: flood the empty space from the border by repeated dilation"""
    solid = m > 0.5
    out = np.zeros(solid.shape, bool)
    out[0, :] = ~solid[0, :]
    out[-1, :] = ~solid[-1, :]
    out[:, 0] = ~solid[:, 0]
    out[:, -1] = ~solid[:, -1]
    free = ~solid
    while True:
        n = out.copy()
        n[1:, :] |= out[:-1, :]
        n[:-1, :] |= out[1:, :]
        n[:, 1:] |= out[:, :-1]
        n[:, :-1] |= out[:, 1:]
        n &= free
        if (n == out).all():
            break
        out = n
    return (~out).astype(np.float32)


def region(pts, smooth=False, soft=1.2):
    m = poly_mask(pts, smooth=smooth)
    return blur(m, soft) if soft > 0 else m


def ragged(mask, seed, amp=7.0, scale=22, soft=1.2):
    """torn / irregular edge: sample the mask through a noise displacement field"""
    nx = (vnoise(seed, scale, 3) - 0.5) * 2 * amp
    ny = (vnoise(seed + 1, scale, 3) - 0.5) * 2 * amp
    ys, xs = np.mgrid[0:H, 0:W]
    sx = np.clip((xs + nx).round().astype(int), 0, W - 1)
    sy = np.clip((ys + ny).round().astype(int), 0, H - 1)
    return np.clip(blur(mask[sy, sx], soft) * 1.4 - 0.2, 0, 1).astype(np.float32)


def warp(a, seed, amp=10.0, scale=64):
    """domain-warp a height field with smooth noise (bilinear sampling) so folds are not straight columns"""
    nx = (vnoise(seed, scale, 2) - 0.5) * 2 * amp
    ny = (vnoise(seed + 1, scale, 2) - 0.5) * 2 * amp
    ys, xs = np.mgrid[0:H, 0:W].astype(np.float32)
    sx = np.clip(xs + nx, 0, W - 1.001)
    sy = np.clip(ys + ny, 0, H - 1.001)
    x0, y0 = sx.astype(int), sy.astype(int)
    fx, fy = sx - x0, sy - y0
    v = (a[y0, x0] * (1 - fx) + a[y0, x0 + 1] * fx) * (1 - fy) + (a[y0 + 1, x0] * (1 - fx) + a[y0 + 1, x0 + 1] * fx) * fy
    return v.astype(np.float32)


def yramp(y0, y1):
    ys = (np.arange(H, dtype=np.float32) + OY)[:, None] * np.ones((1, W), np.float32)
    return np.clip((ys - y0) / float(y1 - y0), 0, 1)


def xyg():
    ys, xs = np.mgrid[0:H, 0:W].astype(np.float32)
    return xs + OX, ys + OY


def weave(seed, k=0.9, amt=0.12):
    """woven-cloth micro texture (multiplier around 1)"""
    xs, ys = xyg()
    t = 0.5 + 0.5 * np.sin(xs * k + 0.6 * np.sin(ys * 0.21)) * np.sin(ys * k * 1.1 + 0.4 * np.sin(xs * 0.17))
    n = vnoise(seed, 5, 2)
    return (1.0 - amt + amt * (0.55 * t + 0.9 * n)).astype(np.float32)


def mottle(seed, scale=46, lo=0.78, hi=1.18):
    """large soft tone variation (dyed cloth, wear, light dust)"""
    n = vnoise(seed, scale, 3)
    return (lo + (hi - lo) * np.clip((n - 0.25) * 1.9, 0, 1)).astype(np.float32)


def fan(root, tips, bow=18, w=18, depth=1.5, alt=True, jitter=0.0, seed=0):
    """drapery: alternating ridge / crease folds spreading from a root to several tips"""
    rng = np.random.default_rng(seed)
    out = []
    for i, t in enumerate(tips):
        sgn = (1 if i % 2 == 0 else -1) if alt else 1
        tp = (t[0] + rng.normal(0, jitter), t[1] + rng.normal(0, jitter))
        out.append(F(root, tp, bow * (0.6 + 0.8 * rng.random()) * (1 if i % 3 else -1), w * (0.8 + 0.5 * rng.random()), depth * sgn * (0.8 + 0.4 * rng.random())))
    return out


def build():
    LAYERS.clear()
    body = fill_holes(sg.body_mask())
    # remove the sketch's blade (the Jian is redrawn: straighter, with a guard and a grip)
    blade_cut = region(g((488, 470), (748, 590), (750, 648), (488, 522)), soft=1.0)
    body = np.clip(body - blade_cut, 0, 1)
    body = fill_holes(body)
    body = np.clip(blur(body, 1.6) * 1.3 - 0.1, 0, 1)
    xs, ys = xyg()

    # ------------------------------------------------------------ hair streaming behind the neck (to the right, with the wind)
    hb = np.zeros((H, W), np.float32)
    rng = np.random.default_rng(7)
    for i in range(9):
        y0 = 296 + i * 4.5
        ln = 90 + rng.random() * 70
        pts = [(528 + i * 1.5, y0), (556 + i * 2, y0 + 8 + rng.random() * 8), (588 + ln * 0.35, y0 + 18 + rng.random() * 14),
               (620 + ln * 0.7, y0 + 34 + rng.random() * 18), (650 + ln, y0 + 56 + rng.random() * 26)]
        hb = np.maximum(hb, stroke_mask(pts, 7.5 - i * 0.45, 1.2))
    l = L('hair_back', hb, 0.13)
    l.rim_gain = 0.3
    l.wrap_gain = 0.05

    # ------------------------------------------------------------ robe: the whole sketch silhouette (long outer robe + hem)
    robe = body
    l = L('robe', robe, 0.115)
    X0, Y0 = 485, 640        # waist (fold root)
    tips = [(236, 836), (290, 850), (352, 858), (418, 862), (486, 864), (548, 852), (596, 836)]
    folds = fan((X0, Y0), tips, bow=26, w=22, depth=1.7, jitter=4, seed=3)
    folds += [F((470, 640), (440, 760), -8, 14, 1.0), F((540, 650), (572, 780), 10, 14, -1.1)]
    l.add_height(warp(ridge_lines(folds, robe), 61, 12, 70) * 2.5)
    l.add_height(blur(vnoise(21, 38, 3), 2.0) * 0.55 * robe)
    l.texture = weave(1, 0.9, 0.16) * mottle(2, 52, 0.70, 1.32)
    l.red = (yramp(820, 868) * 0.38 * (0.6 + 0.8 * vnoise(9, 24, 2))).astype(np.float32)      # crimson dust on the hem
    l.rim_gain = 0.5
    l.wrap_gain = 0.12
    l.key_gain = 1.0

    # ------------------------------------------------------------ the torn flare: the cloak's left panel (the sketch's most characteristic shape)
    fl_reg = region(g((118, 378), (200, 392), (236, 366), (300, 462), (352, 556), (356, 662), (250, 660), (160, 628), (98, 574), (64, 540), (96, 482), (150, 448), (120, 420)), soft=2.0)
    flare = np.clip(body * ragged(fl_reg, 80, 5, 20), 0, 1)
    l = L('flare', flare, 0.135)
    root = (400, 600)
    fol = fan(root, [(215, 560), (205, 620), (222, 690), (262, 760), (322, 826)], bow=-22, w=20, depth=1.9, jitter=3, seed=5)
    fol += [F((330, 560), (260, 590), 6, 10, -1.1), F((350, 600), (290, 700), -10, 12, 1.0)]
    l.add_height(warp(ridge_lines(fol, flare), 62, 8, 56) * 2.6)
    l.add_height(blur(vnoise(33, 30, 3), 2.0) * 0.6 * flare)
    l.texture = weave(3, 0.85, 0.16) * mottle(4, 40, 0.68, 1.34)
    l.rim_gain = 0.6
    l.wrap_gain = 0.14
    l.red = (yramp(760, 840) * 0.3).astype(np.float32)

    # ------------------------------------------------------------ shoulder cape (heavy, covers the shoulders and upper back)
    cape_reg = region(g((300, 118), (560, 118), (556, 250), (548, 300), (560, 380), (548, 396), (520, 430), (470, 420), (420, 440), (370, 424), (320, 428), (236, 398), (230, 372), (246, 320), (262, 262)), soft=2.0)
    cape = np.clip(body * ragged(cape_reg, 70, 9, 26), 0, 1)
    l = L('cape', cape, 0.155)
    cf = [F((556, 336), (338, 520), -34, 22, 1.7), F((560, 360), (372, 570), 28, 20, -1.8), F((556, 390), (420, 600), -22, 20, 1.5),
          F((548, 410), (470, 610), 16, 18, -1.6), F((520, 340), (350, 470), 22, 16, -1.4), F((500, 330), (300, 440), -14, 14, 1.3),
          F((470, 320), (270, 520), 10, 12, -1.1), F((580, 380), (590, 620), 12, 14, 1.3), F((470, 336), (452, 620), -12, 16, 1.2)]
    l.add_height(warp(ridge_lines(cf, cape), 63, 10, 60) * 2.6)
    l.add_height(blur(vnoise(41, 34, 3), 2.0) * 0.5 * cape)
    l.texture = weave(5, 0.85, 0.15) * mottle(6, 44, 0.70, 1.32)
    l.rim_gain = 0.55
    l.wrap_gain = 0.12

    # ------------------------------------------------------------ crimson sash: a slim band across the waist, knotted at the back-left
    band = poly_mask([(398, 640), (448, 634), (520, 637), (588, 650), (626, 664), (624, 676), (584, 664), (520, 652), (448, 650), (400, 655)], tension=0.4)
    band = np.clip(band * (blur(body, 3) > 0.5), 0, 1)
    l = L('sash_band', band, 0.30)
    l.red[:] = 1.0
    l.add_height(ridge_lines([(wavy((410, 646), (618, 668), 14, 2.5, 3.0, 0.4), 5, 1.6), (wavy((418, 640), (590, 654), 14, 1.5, 2.5, 2.0), 3, -1.2)], band))
    knot = np.maximum(ellipse_mask(432, 646, 12, 9, -0.2), np.maximum(ellipse_mask(414, 660, 9, 5.5, 0.7), stroke_mask([(428, 652), (418, 680), (412, 704)], 7, 3)))
    l = L('sash_knot', knot, 0.34)
    l.red[:] = 1.0
    l.add_height(blur(knot, 2.0) * 2.0)

    # ------------------------------------------------------------ right arm: wide sleeve hanging to the hand holding the blade
    slv_reg = region(g((476, 250), (520, 270), (560, 330), (570, 410), (548, 470), (522, 504), (486, 494), (474, 446), (486, 380), (470, 310)), smooth=True, soft=2.5)
    slv = np.clip(body * ragged(slv_reg, 90, 5, 18), 0, 1)
    l = L('sleeve', slv, 0.145)
    l.add_height(ridge_lines([F((520, 380), (590, 660), -14, 16, -1.7), F((540, 380), (630, 640), 12, 14, 1.3), F((500, 400), (560, 668), 10, 12, -1.3)], slv) * 2.4)
    l.add_height(blur(vnoise(51, 26, 3), 2.0) * 0.5 * slv)
    l.texture = weave(7, 0.85, 0.15) * mottle(8, 36, 0.7, 1.3)
    l.rim_gain = 0.4
    cuff = region(g((498, 468), (540, 480), (546, 498), (504, 504)), soft=1.2) * slv_reg
    cuffl = L('cuff', np.clip(cuff, 0, 1) * (body > 0.2), 0.27)
    cuffl.add_height(ridge_lines([(wavy((504, 482), (540, 490), 8, 2, 2, 0), 5, 1.2)], cuffl.mask))
    cuffl.red[:] = 0.0
    cuffl.rim_gain = 0.6

    # ------------------------------------------------------------ the Jian: grip in the hand, round guard, straight tapered blade, tip down-right
    P0 = np.array([592.0, 662.0])
    D = np.array([0.884, 0.467])                 # direction down-right, slope matches the sketch's blade
    def along(t):
        return P0 + D * t
    def line(t0, t1, n=40):
        return [tuple(along(t0 + (t1 - t0) * i / (n - 1))) for i in range(n)]
    grip = stroke_mask(line(-24, 32, 12), 9.0, 9.0, smooth=False)
    th = np.arctan2(D[1], D[0])
    guard = np.maximum(ellipse_mask(*along(36), 5.0, 19, th), ellipse_mask(*along(31), 7.0, 11, th))
    pom = ellipse_mask(*along(-26), 7.5, 7.5)
    blade = stroke_mask(line(40, 292), 12.0, 1.8, smooth=False)
    tipm = ellipse_mask(*along(292), 1.6, 1.6)
    sw = np.clip(grip + guard + pom + blade + tipm, 0, 1)
    l = L('sword', sw, 0.1)
    ridge = stroke_mask(line(44, 286), 3.4, 0.6, smooth=False)
    spine = np.clip(blade - ridge, 0, 1)
    height = blur(sw, 1.6) * 1.2 + blur(ridge, 1.0) * 0.9
    l.height = height
    steel = np.clip(blade * 0.9 + guard + pom * 0.9, 0, 1)
    tn = np.full((H, W), 0.10, np.float32)
    tn = np.where(blade > 0.3, 0.34, tn)
    tn = np.where((guard + pom) > 0.3, 0.42, tn)
    tn = np.where(grip > 0.3, 0.07, tn)
    l.tone = tn.astype(np.float32)
    along_t = np.clip(((xs - P0[0]) * D[0] + (ys - P0[1]) * D[1]) / 292.0, 0, 1)
    glint = 0.45 + 0.55 * np.clip(np.sin(along_t * 7.5 + 0.8) * 0.5 + 0.5, 0, 1) ** 2.0
    l.spec = np.clip(steel * 0.55 * glint + ridge * 0.35, 0, 1).astype(np.float32)
    l.rim_gain = 0.9
    l.key_gain = 1.2
    # hanging crimson tassel at the pommel
    tas = np.maximum(stroke_mask([tuple(along(-28)), (562, 696), (556, 716), (559, 736)], 3.6, 6.0), stroke_mask([tuple(along(-26)), (566, 702), (570, 724), (567, 744)], 3.0, 5.4))
    l = L('tassel', tas, 0.40)
    l.red[:] = 1.0

    # hand over the grip
    hand = np.maximum(ellipse_mask(*along(6), 13, 10.5, 0.45), ellipse_mask(*along(-8), 11, 9, 0.5))
    l = L('hand', hand, 0.23)
    l.add_height(blur(hand, 3.0) * 1.6)
    l.rim_gain = 0.8

    # ------------------------------------------------------------ nape / head mass under the brim, collar
    head = np.maximum(ellipse_mask(512, 310, 32, 24), poly_mask([(484, 304), (540, 304), (550, 330), (520, 342), (488, 334)], smooth=True))
    l = L('head_hair', head, 0.035)
    l.add_height(blur(head, 3.0) * 0.8)
    l.rim_gain = 0.0
    l.wrap_gain = 0.0
    l.key_gain = 0.5
    fh = np.zeros((H, W), np.float32)
    rng = np.random.default_rng(12)
    for i in range(7):
        y0 = 308 + i * 4.2
        x0 = 538 - max(0, y0 - 312) * 0.35 - rng.random() * 4
        ln = 60 + rng.random() * 60
        pts = [(x0, y0), (x0 + 28, y0 + 5 + rng.random() * 4), (x0 + 28 + ln * 0.5, y0 + 14 + rng.random() * 10), (x0 + 28 + ln, y0 + 30 + rng.random() * 18)]
        fh = np.maximum(fh, stroke_mask(pts, 5.2 - i * 0.3, 0.9))
    l = L('hair_front', fh, 0.13)
    l.rim_gain = 0.3
    l.wrap_gain = 0.05

    # ------------------------------------------------------------ the douli: concave cone, woven surface, radial ribs, a soft irregular brim, shade under it
    hat_pts = [(500, 205), (516, 218), (540, 240), (566, 262), (596, 280), (618, 292), (622, 297), (606, 303), (560, 308), (500, 311), (440, 308), (396, 303), (380, 298),
               (384, 291), (406, 278), (436, 258), (462, 236), (484, 216)]
    hat = poly_mask(hat_pts, tension=0.4)
    hat = np.maximum(hat * 0.0, ragged(hat, 95, 2.0, 15, soft=1.0))          # organic, slightly frayed edge of the straw brim
    l = L('hat', hat, 0.3)
    tcone = np.clip((ys - 205) / 106.0, 0, 1)
    l.height = blur(hat, 3.0) * 0.5 + (1 - tcone) ** 0.9 * 1.0 * hat
    ang = np.arctan2(xs - 500, np.maximum(ys - 200, 1))
    ribs = 0.5 + 0.5 * np.cos(ang * 58.0)
    rings = 0.5 + 0.5 * np.cos((ys - 205) * 0.46 + 2.2 * np.sin(ang * 9.0) + 0.4 * np.sin(xs * 0.08))
    fibre = 0.5 + 0.5 * np.sin(xs * 1.1 + ys * 0.35) * np.sin(ys * 1.3 - xs * 0.2)
    l.texture = (0.55 + 0.26 * ribs + 0.24 * rings + 0.12 * fibre).astype(np.float32) * mottle(9, 38, 0.8, 1.2)
    l.tone = np.full((H, W), 0.40, np.float32)
    # moon on the left half of the cone, the right half falls into shade; the brim edge is darkest
    l.extra_shadow = (np.clip((ys - 296) / 14.0, 0, 1) * hat * 0.8 + np.clip((xs - 520) / 110.0, 0, 1) * 0.35 * hat).astype(np.float32)
    l.rim_gain = 1.0
    l.wrap_gain = 0.28


def bake_all():
    for i, lay in enumerate(LAYERS):
        above = np.zeros((H, W), np.float32)
        for up in LAYERS[i + 1:]:
            above = np.maximum(above, up.mask)
        sh = blur(shift(above, 6, 8), 5.0)
        lay.extra_shadow = np.maximum(lay.extra_shadow, 0.65 * sh * (1.0 - above))
        lay.sheen_gain = 0.95 if lay.name in ('robe', 'flare', 'cape', 'sleeve') else lay.sheen_gain
        lay.bake(amb=0.035, key=0.72, fill=0.06, rim_r=5)
        lay.rim *= 1.0 - np.clip(above, 0, 1)
    return LAYERS


def composite(red_tint=True):
    out = np.zeros((H, W, 3), np.float32)
    for lay in LAYERS:
        lum = np.clip(lay.shade + lay.rim * 0.9 + lay.spec * 0.3, 0, 1)
        col = np.dstack([lum, lum, lum])
        if red_tint:
            r = lay.red[..., None]
            col = col * (1 - r) + np.dstack([lum * 1.5, lum * 0.15, lum * 0.15]) * r
        m = lay.mask[..., None]
        out = out * (1 - m) + col * m
    return np.clip(out, 0, 1)


if __name__ == '__main__':
    build()
    bake_all()
    img = composite()
    out = sys.argv[1] if len(sys.argv) > 1 else 'out'
    Image.fromarray((img ** 0.7 * 255).astype(np.uint8)).save(f'{out}/sketch_preview.png')
    print('layers', [l.name for l in LAYERS])
