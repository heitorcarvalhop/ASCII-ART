"""
The protagonist: a solitary figure in a heavy urban jacket and a technical gas mask, leaning on a rail and looking out over the
neon city (three-quarter back view, facing left). Original design: tall stand-up collar, shoulder yoke with striped sleeves, a
filter-and-visor respirator with a hose to a chest unit, a katana hilt over the shoulder, a pack on the back.
Drawn entirely by code (paintlib.py); no reference image is traced and no logo or emblem of any game or brand is used.
"""
import sys
import numpy as np
from paintlib import *  # noqa

C = hex3


def build():
    layers = []

    def new(name, **kw):
        l = Layer(name, **kw)
        layers.append(l)
        return l

    leather = vnoise(11, 46, 3)
    fine = vnoise(12, 10, 2)

    # ------------------------------------------------------------------ pack (behind the body)
    pack = new('pack')
    pk = poly([(600, 470), (690, 455), (790, 500), (815, 640), (800, 820), (760, 890), (690, 905), (640, 700)], tension=0.35)
    pack.paint(pk, C('#15171f'), hgt=26, hr=16, spec=0.25, tex=leather, tex_amt=0.25)
    pack.paint(poly([(700, 520), (780, 535), (790, 700), (710, 690)], smooth=False), C('#222633'), hgt=10, hr=5, spec=0.3)
    for k in range(5):
        y = 545 + k * 32
        pack.paint(stroke([(716, y), (782, y + 8)], 5), C('#0b0c11'), hgt=-6, hr=2)
    # status strip + two small lamps
    pack.paint(rect(712, 722, 788, 734), C('#1a1c26'), spec=0.3)
    pack.paint(ellipse(724, 728, 5, 5), C('#ff4060'), ea=1.0)
    pack.paint(ellipse(745, 728, 5, 5), C('#40ffe0'), eb=1.0)
    pack.paint(stroke([(660, 520), (650, 760)], 12), C('#0e1016'), hgt=12, hr=4)      # strap
    pack.bake()

    # ------------------------------------------------------------------ katana hilt + sheath (rigid)
    kat = new('katana')
    sheath = stroke([(470, 830), (560, 560), (690, 330)], 32, 28)
    kat.paint(sheath, C('#0d0e14'), hgt=16, hr=6, spec=0.55)
    kat.paint(stroke([(470, 830), (560, 560), (690, 330)], 6, 6) * 0.8, C('#7a2050'), spec=0.7, ea=0.25)
    kat.paint(stroke([(690, 330), (710, 292)], 30, 32), C('#2a2c36'), hgt=10, hr=4, spec=0.9)       # fittings
    hilt = stroke([(710, 292), (770, 190)], 30, 27)
    kat.paint(hilt, C('#6a1010'), hgt=18, hr=6, spec=0.2)
    for i in range(9):                                                                              # diamond wrap
        t = i / 8
        x, y = 710 + 60 * t, 292 - 102 * t
        kat.paint(stroke([(x - 14, y - 9), (x + 14, y + 9)], 3.2), C('#190606'), hgt=-5, hr=1.5)
        kat.paint(stroke([(x - 14, y + 9), (x + 14, y - 9)], 3.2), C('#190606'), hgt=-5, hr=1.5)
    kat.paint(ellipse(712, 288, 17, 30, 0.45), C('#9a9aa6'), hgt=12, hr=3, spec=1.0)                # tsuba
    kat.paint(ellipse(712, 288, 8, 16, 0.45), C('#16161c'), hgt=-4, hr=2)
    kat.paint(ellipse(774, 184, 14, 10, -0.5), C('#9a9aa6'), hgt=10, hr=3, spec=1.0)                # kashira
    kat.bake()

    # ------------------------------------------------------------------ jacket torso + collar (bell sway)
    jk = new('jacket', mode=3, p0=330.0, p1=1000.0, lean=7.0, amp=2.0, k=0.012, spd=1.1, phase=0.4, breath=1.0)
    torso = poly([(385, 345), (470, 318), (562, 362), (604, 470), (642, 640), (680, 820), (704, 1000), (330, 1000), (332, 820), (326, 650), (344, 500), (366, 410)], tension=0.4)
    jk.paint(torso, C('#101119'), hgt=34, hr=26, spec=0.22, tex=leather, tex_amt=0.35)
    yoke = poly([(380, 350), (470, 322), (560, 366), (590, 450), (520, 470), (440, 456), (372, 420)], tension=0.4)
    jk.paint(yoke, C('#1b1d29'), hgt=10, hr=8, spec=0.32, tex=leather, tex_amt=0.3)
    # seams and folds
    jk.crease([(372, 424), (440, 462), (520, 474), (592, 452)], 4, -9)
    jk.crease([(470, 478), (480, 640), (500, 820)], 5, -7)
    jk.crease([(560, 520), (590, 700), (620, 900)], 6, -8)
    for i, (a, b) in enumerate([((420, 560), (470, 610)), ((420, 700), (480, 760)), ((470, 880), (540, 940)), ((560, 600), (600, 650)), ((580, 800), (640, 850))]):
        jk.crease(wavy(a, b, 10, 6, 1.6, i), 5, -6)
    # back emblem: an original ring-and-wave crest (neon), no real-world logo
    ex, ey = 600, 770
    jk.paint(ellipse(ex, ey, 66, 66), C('#0b0c12'), hgt=4, hr=3)
    jk.paint(ellipse(ex, ey, 60, 60) - ellipse(ex, ey, 50, 50) * 1.0, C('#ff3fb0'), ea=1.0)
    for i, y in enumerate((748, 770, 792)):
        jk.paint(stroke(wavy((ex - 40, y), (ex + 40, y), 14, 7, 2.0, i), 6), C('#ff3fb0'), ea=0.95)
    jk.paint(rect(ex - 5, ey - 52, ex + 5, ey + 52) * 0.0, C('#000000'))
    jk.paint(stroke([(ex - 30, 726), (ex + 10, 716)], 5), C('#ff3fb0'), ea=0.9)
    # hem band glowing at the rail
    jk.paint(rect(332, 968, 704, 978), C('#1c1d28'), hgt=6, hr=2, spec=0.4)
    jk.shade(rect(320, 940, 720, 1000), 0.25)
    jk.bake()

    # tall stand-up collar (behind the head), orange lining visible inside
    cl = new('collar', mode=1, p0=260.0, p1=400.0, lean=3.0, amp=1.0, k=0.02, spd=1.4, phase=1.1, breath=1.0)
    col = poly([(395, 345), (410, 292), (452, 258), (520, 250), (580, 282), (604, 346), (580, 400), (520, 382), (450, 392)], tension=0.45)
    cl.paint(col, C('#14151d'), hgt=26, hr=12, spec=0.3, tex=leather, tex_amt=0.3)
    inner = poly([(420, 330), (450, 290), (510, 284), (560, 304), (570, 340), (520, 352), (455, 360)], tension=0.45)
    cl.paint(inner, C('#7a1c0e'), hgt=-10, hr=6, spec=0.1, tex=fine, tex_amt=0.2)
    cl.paint(inner * 0.0 + stroke([(425, 338), (470, 306), (540, 296), (566, 318)], 4), C('#ff6a2a'), ea=0.35)
    cl.crease([(440, 270), (500, 262), (566, 290)], 5, 7)
    cl.bake()

    # ------------------------------------------------------------------ head
    hair_b = new('hair_back', mode=2, p0=360.0, p1=520.0, lean=4.0, amp=3.0, k=0.03, spd=1.8, phase=0.3, breath=1.0)
    hb = poly([(330, 168), (390, 138), (452, 154), (494, 214), (506, 268), (470, 300), (430, 290)], tension=0.5)
    hair_b.paint(hb, C('#0c0d15'), hgt=18, hr=10, spec=0.5)
    for i in range(6):
        x = 470 + i * 7
        hair_b.paint(stroke([(x, 200 + i * 16), (x + 40 + i * 4, 224 + i * 20), (x + 70 + i * 6, 268 + i * 24)], 12, 2), C('#0c0d15'), hgt=10, hr=4, spec=0.5)
    hair_b.bake()

    head = new('head', mode=0, breath=1.0)
    skull = poly([(300, 215), (330, 168), (395, 146), (458, 172), (488, 232), (476, 300), (430, 345), (366, 356), (320, 320), (296, 262)], tension=0.45)
    head.paint(skull, C('#2a1c1c'), hgt=34, hr=22, spec=0.2)
    # neck
    head.paint(poly([(392, 330), (470, 322), (484, 372), (404, 380)], smooth=False), C('#241818'), hgt=14, hr=8)
    # ear piece with a ring of light
    head.paint(ellipse(432, 250, 28, 34), C('#15161e'), hgt=22, hr=7, spec=0.5)
    head.paint(ellipse(432, 250, 21, 27) - ellipse(432, 250, 15, 21), C('#3affe8'), eb=1.0)
    head.paint(ellipse(432, 250, 10, 14), C('#0b0c12'), hgt=-4, hr=3)
    head.bake()

    hair = new('hair', mode=2, p0=140.0, p1=300.0, lean=3.0, amp=2.5, k=0.04, spd=2.0, phase=2.0, breath=1.0)
    cap = poly([(298, 218), (322, 166), (380, 136), (448, 150), (486, 212), (470, 236), (430, 214), (386, 198), (340, 214)], tension=0.45)
    hair.paint(cap, C('#0d0e17'), hgt=24, hr=12, spec=0.55)
    rng = np.random.default_rng(5)
    spikes = [((322, 186), (318, 150), (338, 118), 22), ((352, 170), (356, 128), (392, 96), 26), ((388, 158), (404, 118), (448, 98), 24),
              ((424, 160), (452, 128), (498, 128), 22), ((452, 176), (488, 160), (524, 176), 20), ((340, 200), (326, 168), (324, 142), 14)]
    for a0, a1, a2, w in spikes:
        hair.paint(stroke([a0, a1, a2], w, 2), C('#0d0e17'), hgt=18, hr=5, spec=0.6)
    hair.paint(stroke([(350, 170), (400, 146), (470, 170)], 3.2), C('#4b5fb0'), spec=1.0, eb=0.0)
    hair.paint(stroke([(300, 214), (360, 190), (440, 206)], 7), C('#08090f'), hgt=8, hr=3)   # headband / mask strap
    hair.bake()

    # ------------------------------------------------------------------ gas mask
    mk = new('mask', mode=0, breath=1.0)
    resp = poly([(304, 244), (270, 262), (248, 296), (262, 334), (310, 356), (366, 346), (392, 306), (376, 264), (334, 246)], tension=0.45)
    mk.paint(resp, C('#15181d'), hgt=44, hr=18, spec=0.45, tex=fine, tex_amt=0.15)
    # nose / central respirator plate + side seams
    mk.paint(poly([(290, 262), (270, 290), (286, 322), (326, 330), (336, 292), (322, 266)], tension=0.45), C('#4a4f58'), hgt=14, hr=6, spec=0.85)
    for i in range(4):
        mk.paint(stroke([(278 + i * 4, 285 + i * 10), (322 - i * 2, 288 + i * 10)], 3.6), C('#0a0c10'), hgt=-8, hr=1.5)    # grille slots
    mk.paint(ellipse(300, 290, 4, 4), C('#ff4060'), ea=1.0)
    # cheek filter canister with rim light ring and ribs
    mk.paint(ellipse(356, 318, 44, 44), C('#262a31'), hgt=40, hr=10, spec=0.6)
    mk.paint(ellipse(356, 318, 34, 34), C('#555b66'), hgt=16, hr=5, spec=0.95)
    mk.paint(ellipse(356, 318, 22, 22), C('#14171d'), hgt=-8, hr=3)
    for i in range(6):
        a = i / 6 * 2 * np.pi
        mk.paint(stroke([(356 + 24 * np.cos(a), 318 + 24 * np.sin(a)), (356 + 36 * np.cos(a), 318 + 36 * np.sin(a))], 3.6), C('#0a0c10'), hgt=-6, hr=1.2)
    mk.paint(ellipse(356, 318, 40, 40) - ellipse(356, 318, 35, 35), C('#ff3fb0'), ea=0.9)
    mk.paint(ellipse(356, 318, 7, 7), C('#ff4060'), ea=1.0)
    # visor: a wrap-around lens with a glint and an edge of light
    lens = poly([(296, 226), (322, 202), (376, 196), (418, 210), (424, 236), (388, 252), (336, 250), (304, 246)], tension=0.45)
    mk.paint(lens, C('#04060a'), hgt=24, hr=9, spec=1.0)
    mk.paint(lens - blur(shift(lens, 3, 5), 1.0), C('#38f0ff'), eb=1.0)
    mk.paint(stroke([(318, 218), (350, 208), (392, 214)], 4), C('#9affff'), eb=1.0, spec=1.0)
    mk.paint(stroke([(334, 234), (366, 238)], 3), C('#2b3a46'), eb=0.35)
    # frame around the lens
    mk.paint(lens * 0.0 + (blur(lens, 3.0) > 0.06) * (1 - (blur(lens, 3.0) > 0.7)), C('#262a31'), hgt=8, hr=2, spec=0.7)
    # chin port + small status lights
    mk.paint(ellipse(268, 332, 15, 12), C('#4a4f58'), hgt=18, hr=4, spec=0.9)
    mk.paint(ellipse(268, 332, 8, 6), C('#0b0c10'), hgt=-6, hr=2)
    mk.paint(ellipse(392, 282, 4, 4), C('#40ffe0'), eb=1.0)
    mk.paint(ellipse(392, 296, 4, 4), C('#ff4060'), ea=1.0)
    # strap pulling around the head
    mk.paint(stroke([(396, 262), (432, 258)], 9), C('#0a0b10'), hgt=6, hr=2)
    mk.bake()

    # hose from the chin port to the chest unit
    hose = new('hose', mode=1, p0=330.0, p1=560.0, lean=9.0, amp=3.0, k=0.025, spd=1.3, phase=0.9, breath=0.6)
    path = bez((266, 340), (214, 470), (322, 530), n=30) + bez((322, 530), (336, 548), (352, 552), n=8)[1:]
    hose.paint(stroke(path, 17, 15), C('#14161b'), hgt=22, hr=6, spec=0.5)
    for i in range(1, 36):
        t = i / 36
        j = min(len(path) - 2, int(t * (len(path) - 1)))
        p0, p1 = np.array(path[j]), np.array(path[j + 1])
        d = (p1 - p0) / max(np.linalg.norm(p1 - p0), 1e-6)
        nrm = np.array([-d[1], d[0]])
        c = p0
        hose.paint(stroke([c - nrm * 8, c + nrm * 8], 3.4), C('#07080b'), hgt=-5, hr=1.2)      # ribs
    hose.bake()
    # chest unit (filter battery) the hose plugs into
    chest = new('chest_unit', mode=0, breath=1.0)
    chest.paint(poly([(336, 540), (410, 530), (432, 600), (350, 618)], smooth=False), C('#1a1d26'), hgt=30, hr=8, spec=0.5)
    chest.paint(poly([(348, 552), (400, 546), (414, 592), (360, 602)], smooth=False), C('#2d313c'), hgt=10, hr=4, spec=0.8)
    chest.paint(rect(358, 560, 400, 566), C('#40ffe0'), eb=1.0)
    chest.paint(rect(358, 574, 392, 580), C('#ff3fb0'), ea=1.0)
    chest.paint(ellipse(404, 600, 5, 5), C('#ff4060'), ea=1.0)
    chest.bake()

    # ------------------------------------------------------------------ the far arm (behind), then the near arm resting on the rail
    farm = new('arm_far', mode=0, breath=0.5)
    farm.paint(poly([(300, 905), (410, 880), (440, 960), (300, 990)], tension=0.3), C('#0e0f16'), hgt=26, hr=10, spec=0.25, tex=leather, tex_amt=0.3)
    farm.paint(poly([(150, 930), (250, 905), (300, 930), (296, 985), (170, 990)], tension=0.4), C('#08090d'), hgt=22, hr=7, spec=0.4)
    farm.bake()

    arm = new('sleeve', mode=0, breath=1.0)
    sl = poly([(378, 436), (458, 408), (528, 462), (550, 640), (520, 820), (476, 914), (366, 914), (352, 790), (350, 600), (350, 490)], tension=0.4)
    arm.paint(sl, C('#12131b'), hgt=42, hr=22, spec=0.25, tex=leather, tex_amt=0.35)
    # shoulder cap and the striped band (off white + signal red + a thin yellow)
    arm.paint(poly([(380, 436), (460, 410), (526, 462), (530, 520), (360, 520), (350, 480)], tension=0.4), C('#1c1e2b'), hgt=14, hr=8, spec=0.35)
    band = poly([(340, 585), (560, 590), (562, 640), (340, 640)], smooth=False)
    arm.paint(band * sl, C('#cfcfd6'), hgt=6, hr=3, spec=0.2, tex=fine, tex_amt=0.12)
    arm.paint(poly([(340, 646), (562, 648), (562, 662), (340, 660)], smooth=False) * sl, C('#d1241f'), hgt=4, hr=2, spec=0.2)
    arm.paint(poly([(340, 668), (562, 670), (562, 676), (340, 674)], smooth=False) * sl, C('#e6b33a'), hgt=3, hr=2, spec=0.3)
    # sleeve patch (original ring crest)
    arm.paint(ellipse(448, 530, 34, 34), C('#0c0d13'), hgt=3, hr=2)
    arm.paint(ellipse(448, 530, 30, 30) - ellipse(448, 530, 22, 22), C('#3affe8'), eb=0.9)
    arm.paint(stroke([(432, 536), (448, 520), (466, 540)], 5), C('#ff3fb0'), ea=0.9)
    # folds around the elbow
    for i, (a, b) in enumerate([((420, 760), (520, 790)), ((412, 800), (530, 836)), ((424, 840), (524, 880)), ((420, 700), (500, 720))]):
        arm.crease(wavy(a, b, 12, 5, 1.4, i), 6, -8, within=sl)
    arm.crease([(400, 560), (480, 540), (560, 560)], 4, -6, within=sl)
    arm.bake()

    fore = new('forearm', mode=0, breath=0.4)
    fa = poly([(520, 884), (470, 872), (360, 892), (262, 904), (248, 940), (262, 984), (380, 992), (480, 996), (540, 970)], tension=0.4)
    fore.paint(fa, C('#13141c'), hgt=36, hr=14, spec=0.3, tex=leather, tex_amt=0.3)
    fore.paint(poly([(470, 874), (500, 882), (506, 992), (468, 994)], smooth=False) * fa, C('#cfcfd6'), hgt=5, hr=2, spec=0.2)
    fore.paint(poly([(440, 874), (462, 876), (464, 994), (440, 994)], smooth=False) * fa, C('#d1241f'), hgt=4, hr=2, spec=0.2)
    fore.crease([(440, 900), (350, 912), (270, 922)], 4, -6, within=fa)
    fore.crease([(440, 960), (350, 968), (270, 962)], 4, -6, within=fa)
    # glove with knuckle plates and fingers curled over the rail edge
    glove = poly([(268, 898), (214, 890), (160, 912), (140, 950), (160, 986), (230, 996), (276, 990)], tension=0.4)
    fore.paint(glove, C('#0a0b10'), hgt=34, hr=10, spec=0.55)
    for i, y in enumerate((914, 936, 958, 978)):
        fore.paint(stroke([(210 - i * 2, y), (166 - i * 4, y + 6)], 14, 11), C('#101119'), hgt=16, hr=4, spec=0.6)
    fore.paint(poly([(238, 896), (214, 892), (206, 930), (240, 934)], smooth=False), C('#3a3e4a'), hgt=10, hr=3, spec=0.9)
    fore.paint(ellipse(224, 912, 4, 4), C('#40ffe0'), eb=1.0)
    fore.paint(rect(258, 924, 284, 950), C('#1c1e28'), hgt=10, hr=3, spec=0.7)         # wrist band
    fore.paint(rect(262, 934, 280, 940), C('#ff3fb0'), ea=0.9)
    fore.bake()
    return layers


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'preview.png'
    ls = build()
    save_preview(ls, out, scale=1.0)
    print('layers', [l.name for l in ls])
