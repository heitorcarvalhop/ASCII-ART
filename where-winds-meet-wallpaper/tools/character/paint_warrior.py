"""
Authors the layered warrior sprite (original artwork drawn by code; no reference image is read or traced).
Run:  python tools/character/paint_warrior.py [preview-dir]
Produces a list of Layer objects (see paintlib.Layer) in painter's order, back to front.

Design notes (pose, proportions and light were studied from the reference images supplied by the user, as *ideas*; every
shape below is authored here):
  - seen from behind, turned slightly to the moon (left); wind blows to the right
  - conical douli with a woven surface, tilted a little by the wind; hair and chin cords stream downwind
  - sloped shoulders, a short shoulder cape over a long outer robe; the robe's right panel billows into a torn "wing"
  - a crimson sash knotted at the right-back of the waist, a sheathed jian at the left hip with a crimson tassel
  - light: the moon is behind-left, so the figure is a dark mass with a soft wrap of cold light on its moonward side,
    sheen on the fold ridges, a faint crimson bounce from the red field on the hem; rim light is sparse and broken up
"""
import sys
import numpy as np
from paintlib import *  # noqa

LAYERS = []


def L(name, mask, tone=0.2):
    lay = Layer(name, mask)
    lay.tone[:] = tone
    LAYERS.append(lay)
    return lay


def F(root, tip, bow, w, depth, w1=None):
    return (sweep(root, tip, bow), w, depth)


def build():
    LAYERS.clear()

    # ---------------------------------------------------------------- hair behind the body (long, wind-streamed)
    hair_back = np.zeros((H, W), np.float32)
    rng = np.random.default_rng(5)
    for i in range(7):
        y0 = 350 + i * 5
        ln = 150 + rng.random() * 130
        pts = [(522 + i, y0), (550 + i * 2, y0 + 24 + rng.random() * 18), (594 + ln * 0.35, y0 + 56 + rng.random() * 22),
               (620 + ln * 0.7, y0 + 96 + rng.random() * 26), (650 + ln, y0 + 140 + rng.random() * 36)]
        hair_back = np.maximum(hair_back, stroke_mask(pts, 10.5 - i * 0.6, 1.8))
    l = L('hair_back', hair_back, 0.12)
    l.rim_gain = 0.35

    # ---------------------------------------------------------------- billowing, torn right panel of the cloak (behind the robe)
    wing_pts = [(604, 420), (640, 468), (690, 524), (752, 584), (804, 648), (846, 730), (822, 724), (810, 762), (788, 748), (774, 796), (750, 784),
                (732, 834), (708, 822), (692, 868), (666, 860), (650, 902), (620, 884), (600, 700), (596, 520)]
    wing = poly_mask(wing_pts, tension=0.4)
    l = L('cloak_wing', wing, 0.20)
    l.add_height(ridge_lines([
        F((610, 440), (830, 722), -34, 18, 1.5), F((612, 500), (800, 790), 30, 20, -1.7),
        F((606, 560), (770, 850), -26, 18, 1.5), F((606, 620), (730, 880), 22, 16, -1.6),
        F((604, 400), (700, 640), 14, 14, -1.2), F((604, 660), (680, 896), -10, 14, 1.3),
    ], wing))
    l.rim_gain = 0.6

    # ---------------------------------------------------------------- boots (grass hides them) and the under-robe showing between the hem teeth
    boots = np.maximum(poly_mask([(436, 884), (496, 880), (502, 944), (424, 948), (418, 914)]),
                       poly_mask([(554, 888), (618, 884), (630, 944), (548, 946), (544, 914)]))
    l = L('boots', boots, 0.10)
    l.spec[:] = 0.5
    skirt = poly_mask([(412, 700), (630, 690), (650, 905), (632, 936), (604, 916), (576, 940), (548, 918), (520, 942), (490, 920), (462, 940),
                       (432, 918), (404, 938), (372, 918), (366, 880)])
    l = L('skirt', skirt, 0.20)
    l.add_height(ridge_lines([F((470, 700), (410, 930), -8, 15, -1.7), F((520, 700), (516, 940), 6, 14, 1.4), F((570, 700), (600, 936), 8, 15, -1.6)], skirt))
    l.red = np.clip(((np.linspace(0, 1, H)[:, None] * H + OY) - 840) / 100, 0, 1).astype(np.float32) * np.ones((1, W), np.float32) * 0.5

    # ---------------------------------------------------------------- sheathed jian
    sc_pts = [(452, 632), (524, 674), (604, 724), (686, 776), (730, 806)]
    scab = stroke_mask(sc_pts, 19, 12)
    l = L('scabbard', scab, 0.09)
    l.add_height(blur(scab, 3.0) * 1.6)
    metal = np.maximum(stroke_mask([(696, 784), (732, 807)], 15, 11),
                       np.maximum(stroke_mask([(544, 686), (556, 692)], 23, 23), stroke_mask([(646, 750), (656, 756)], 20, 20)))
    l.spec = np.clip(scab * 0.25 + metal * 0.9, 0, 1).astype(np.float32)
    l.tone = np.where(metal > 0.3, 0.42, 0.09).astype(np.float32)

    # ---------------------------------------------------------------- main cloak / long outer robe: sloped shoulders, narrow waist, flaring hem
    cloak_pts = [(486, 366), (444, 380), (408, 410), (394, 470), (390, 560), (384, 660), (372, 760), (354, 860), (356, 904), (382, 890), (398, 916), (426, 896),
                 (450, 920), (478, 898), (502, 924), (530, 900), (554, 922), (582, 898), (608, 920), (636, 896), (656, 904), (650, 800), (632, 680),
                 (616, 560), (610, 460), (606, 410), (572, 380), (528, 366)]
    cloak = poly_mask(cloak_pts, tension=0.45)
    l = L('cloak', cloak, 0.14)
    l.add_height(ridge_lines([
        F((432, 440), (396, 870), -30, 16, 1.5), F((466, 450), (448, 904), 22, 14, -1.8), F((500, 456), (500, 908), -16, 16, 1.4),
        F((536, 452), (566, 910), 22, 14, -1.8), F((574, 444), (632, 890), 34, 16, 1.5),
        F((420, 600), (380, 700), -10, 12, -1.3), F((560, 610), (628, 760), 16, 12, -1.2),
    ], cloak))
    ymap = (np.linspace(0, 1, H)[:, None] * H + OY) * np.ones((1, W), np.float32)
    l.red = np.clip((ymap - 790) / 130, 0, 1).astype(np.float32) * 0.45      # crimson bounce from the red field
    l.rim_gain = 0.4

    # ---------------------------------------------------------------- belts + crimson sash band + knot
    belt = poly_mask([(404, 574), (610, 566), (612, 592), (406, 602)])
    l = L('belt', belt, 0.11)
    l.add_height(ridge_lines([(wavy((414, 588), (602, 580), 10, 2, 3, 0), 6, 1.4)], belt))
    sash = poly_mask([(402, 598), (612, 590), (618, 628), (408, 638)])
    l = L('sash_band', sash, 0.46)
    l.red[:] = 1.0
    l.add_height(ridge_lines([(wavy((412, 616), (606, 608), 12, 3, 3.5, 1), 7, 1.2), (wavy((424, 604), (598, 598), 12, 2, 3, 2), 5, -1.0)], sash))
    knot = np.maximum(ellipse_mask(578, 614, 25, 19, 0.3), np.maximum(ellipse_mask(552, 628, 20, 13, 0.9), stroke_mask([(582, 622), (594, 662), (590, 704)], 13, 6)))
    l = L('sash_knot', knot, 0.52)
    l.red[:] = 1.0
    l.add_height(blur(knot, 2.5) * 1.4)

    # ---------------------------------------------------------------- hanging wide sleeve (screen right)
    slv = poly_mask([(598, 412), (626, 426), (648, 500), (672, 580), (696, 648), (668, 680), (632, 672), (600, 654), (594, 560), (590, 470)])
    l = L('sleeve_l', slv, 0.15)
    l.add_height(ridge_lines([F((610, 440), (680, 664), -14, 14, -1.7), F((628, 440), (656, 684), 12, 12, 1.4), F((598, 470), (634, 676), -10, 11, -1.4)], slv))

    # ---------------------------------------------------------------- front arm bent to the hilt (screen left) + hilt group
    arm = poly_mask([(408, 414), (386, 442), (372, 510), (378, 568), (408, 616), (452, 642), (468, 620), (446, 598), (430, 554), (428, 498), (434, 442)])
    l = L('arm_r', arm, 0.16)
    l.add_height(ridge_lines([F((392, 452), (426, 624), -12, 12, -1.6), F((410, 442), (444, 612), 10, 10, 1.3)], arm))
    hilt = stroke_mask([(452, 634), (424, 614), (398, 596)], 11, 10)
    guard = ellipse_mask(452, 636, 7, 19, 0.95)
    pommel = ellipse_mask(392, 592, 8, 8)
    hl = np.clip(hilt + guard + pommel, 0, 1)
    l = L('hilt', hl, 0.10)
    l.spec = np.clip(guard * 0.9 + pommel * 0.9, 0, 1).astype(np.float32)
    l.tone = np.where((guard + pommel) > 0.3, 0.38, 0.10).astype(np.float32)
    l.add_height(blur(hl, 2.0) * 1.5)
    hand = ellipse_mask(430, 620, 16, 13, 0.5)
    l = L('hand', hand, 0.22)
    l.add_height(blur(hand, 3.0) * 1.5)
    tas = np.maximum(stroke_mask([(394, 598), (390, 646), (398, 706), (388, 766)], 4.0, 8.0),
                     stroke_mask([(396, 606), (404, 656), (414, 716), (406, 796)], 3.5, 7.0))
    l = L('tassel', tas, 0.55)
    l.red[:] = 1.0

    # ---------------------------------------------------------------- short shoulder cape (asymmetric lower edge) + collar + pauldron
    cape_pts = [(480, 368), (438, 382), (406, 408), (388, 452), (392, 502), (414, 534), (440, 522), (466, 560), (500, 542), (530, 590), (566, 562), (600, 608), (634, 570), (646, 506), (644, 450), (626, 410), (588, 382), (546, 368)]
    cape = poly_mask(cape_pts, tension=0.45)
    l = L('mantle', cape, 0.13)
    l.rim_gain = 0.4
    l.add_height(ridge_lines([
        F((446, 392), (420, 530), -10, 16, -1.8), F((492, 384), (494, 552), 8, 15, 1.4), F((540, 384), (562, 590), -8, 15, -1.8),
        F((590, 392), (626, 600), 12, 15, 1.4), F((408, 410), (396, 500), -6, 10, 1.4),
    ], cape))
    pad = poly_mask([(386, 418), (410, 400), (440, 390), (438, 414), (412, 428), (392, 446)])
    l = L('shoulder_pad', pad, 0.20)
    l.rim_gain = 0.5
    l.add_height(blur(pad, 3.0) * 1.5)
    collar = poly_mask([(476, 354), (502, 350), (530, 354), (536, 378), (502, 388), (472, 378)])
    l = L('collar', collar, 0.24)
    l.add_height(ridge_lines([(wavy((478, 364), (528, 374), 8, 2, 2, 0), 6, -1.4)], collar))

    # ---------------------------------------------------------------- head hair mass under the hat + loose strands over the collar
    head = np.maximum(ellipse_mask(505, 346, 24, 28), poly_mask([(484, 346), (505, 360), (528, 346), (534, 372), (514, 386), (488, 382)]))
    l = L('head_hair', head, 0.04)
    l.add_height(blur(head, 3.0) * 1.0)
    l.rim_gain = 0.15
    l.wrap_gain = 0.0
    front_hair = np.zeros((H, W), np.float32)
    rng = np.random.default_rng(11)
    for i in range(5):
        y0 = 364 + i * 7
        pts = [(528 + i, y0), (566 + i * 3, y0 + 16), (614 + i * 8, y0 + 30 + rng.random() * 12), (676 + i * 10, y0 + 60 + rng.random() * 18)]
        front_hair = np.maximum(front_hair, stroke_mask(pts, 8.0, 1.6))
    l = L('hair_front', front_hair, 0.12)
    l.rim_gain = 0.35

    # ---------------------------------------------------------------- conical hat (douli), tilted by the wind, woven surface + chin cords
    hat = poly_mask([(503, 222), (530, 246), (576, 278), (628, 298), (660, 306), (654, 322), (592, 334), (502, 342), (412, 336), (356, 330), (350, 320),
                     (380, 306), (426, 284), (474, 248)], tension=0.35)
    l = L('hat', hat, 0.2)
    ys, xs = np.mgrid[0:H, 0:W].astype(np.float32)
    X, Y = xs + OX, ys + OY
    tcone = np.clip((Y - 222) / 104.0, 0, 1)
    l.height = blur(hat, 3.0) * 0.5 + (1 - tcone) * 1.1 * hat
    ang = np.arctan2(X - 503, np.maximum(Y - 222, 1))
    ribs = 0.5 + 0.5 * np.cos(ang * 46.0)
    bands = 0.5 + 0.5 * np.cos((Y - 222) * 0.58 + 0.5 * np.sin(X * 0.07))
    l.texture = (0.62 + 0.26 * ribs + 0.26 * bands).astype(np.float32)
    l.tone = np.full((H, W), 0.36, np.float32)
    l.extra_shadow = (np.clip((Y - 314) / 18.0, 0, 1) * hat * 0.75).astype(np.float32)
    l.rim_gain = 0.9
    cords = np.maximum(stroke_mask([(650, 314), (692, 340), (734, 352), (786, 382)], 3.6, 1.4), stroke_mask([(642, 320), (686, 356), (724, 384), (764, 428)], 3.2, 1.2))
    l = L('hat_cords', cords, 0.08)
    l.rim_gain = 0.7


def bake_all():
    # contact shadows: every layer is darkened by the layers in front of it (offset along the light direction)
    for i, lay in enumerate(LAYERS):
        above = np.zeros((H, W), np.float32)
        for up in LAYERS[i + 1:]:
            above = np.maximum(above, up.mask)
        sh = blur(shift(above, 6, 8), 5.0)
        lay.extra_shadow = np.maximum(lay.extra_shadow, 0.65 * sh * (1.0 - above))
        lay.bake(amb=0.045, key=1.05, fill=0.07, rim_r=5)
        lay.rim *= 1.0 - np.clip(above, 0, 1)           # the rim only exists where the edge is not covered by a nearer layer
    return LAYERS


def composite(red_tint=True):
    """flat preview: shade + rim (+ red) back to front over black"""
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
    out = sys.argv[1] if len(sys.argv) > 1 else '.'
    from PIL import Image as I
    I.fromarray((img ** 0.8 * 255).astype(np.uint8)).save(f'{out}/preview_flat.png')
    print('layers', [l.name for l in LAYERS])
