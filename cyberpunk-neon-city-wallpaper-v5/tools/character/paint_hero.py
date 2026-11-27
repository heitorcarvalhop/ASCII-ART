"""
The protagonist: a solitary figure in a heavy urban jacket and a technical gas mask, leaning on a rail and looking out over the
neon city (three-quarter back view, facing left). Original design: tall stand-up collar, shoulder yoke with striped sleeves, a
filter-and-visor respirator with a hose to a chest unit, a katana hilt over the shoulder, a pack on the back.
Drawn entirely by code (paintlib.py); no reference image is traced and no logo or emblem of any game or brand is used.

v2: wide shoulders, a sloped upper arm with the forearm resting on the rail, and a larger head group (scaled after painting)
so that the mask reads. The first version (paint_hero_v1_discarded.py) had a column-like body and a tiny head.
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

    # ------------------------------------------------------------------ pack (behind the body, right)
    pack = new('pack')
    pk = poly([(640, 500), (730, 482), (830, 530), (850, 660), (836, 820), (790, 900), (720, 910), (668, 760)], tension=0.35)
    pack.paint(pk, C('#262b3c'), hgt=14, hr=14, spec=0.3, tex=leather, tex_amt=0.25)
    pack.paint(poly([(736, 548), (820, 562), (828, 720), (744, 712)], smooth=False), C('#3a4260'), hgt=8, hr=4, spec=0.35)
    for k in range(5):
        y = 574 + k * 30
        pack.paint(stroke([(752, y), (816, y + 7)], 5), C('#0b0c11'), hgt=-5, hr=2)
    pack.paint(rect(748, 744, 822, 756), C('#2c3046'), spec=0.3)
    pack.paint(ellipse(760, 750, 5, 5), C('#ff4060'), ea=1.0)
    pack.paint(ellipse(781, 750, 5, 5), C('#40ffe0'), eb=1.0)
    pack.paint(stroke([(668, 540), (660, 780)], 12), C('#161924'), hgt=8, hr=4)
    pack.paint(stroke([(640, 505), (730, 487), (830, 532)], 4), C('#9aa6ff'), spec=1.0, eb=0.5)
    pack.bake()

    # ------------------------------------------------------------------ katana hilt + sheath (behind the right shoulder)
    kat = new('katana')
    kat.paint(stroke([(560, 900), (660, 600), (730, 400)], 34, 30), C('#181a24'), hgt=10, hr=6, spec=0.55)
    kat.paint(stroke([(560, 900), (660, 600), (730, 400)], 6, 6) * 0.8, C('#d03a8a'), spec=0.7, ea=0.35)
    kat.paint(stroke([(730, 400), (742, 360)], 32, 34), C('#3a3d4c'), hgt=8, hr=4, spec=0.9)
    kat.paint(stroke([(742, 360), (790, 250)], 32, 28), C('#8a1a1a'), hgt=10, hr=6, spec=0.3)
    for i in range(8):
        t = i / 7
        x, y = 742 + 48 * t, 360 - 110 * t
        kat.paint(stroke([(x - 15, y - 8), (x + 15, y + 8)], 3.4), C('#2a0808'), hgt=-4, hr=1.5)
        kat.paint(stroke([(x - 15, y + 8), (x + 15, y - 8)], 3.4), C('#2a0808'), hgt=-4, hr=1.5)
    kat.paint(ellipse(742, 366, 20, 32, 0.3), C('#b4b4c4'), hgt=10, hr=3, spec=1.0)
    kat.paint(ellipse(742, 366, 9, 17, 0.3), C('#16161c'), hgt=-4, hr=2)
    kat.paint(ellipse(794, 240, 15, 11, -0.4), C('#b4b4c4'), hgt=8, hr=3, spec=1.0)
    kat.bake()

    # ------------------------------------------------------------------ jacket torso (bell sway)
    jk = new('jacket', mode=3, p0=400.0, p1=1000.0, lean=6.0, amp=2.0, k=0.012, spd=1.1, phase=0.4, breath=1.0)
    torso = poly([(330, 440), (430, 405), (560, 418), (660, 462), (712, 560), (722, 760), (716, 1000), (292, 1000), (284, 820), (296, 640), (306, 520)], tension=0.4)
    jk.paint(torso, C('#2b3150'), hgt=14, hr=18, spec=0.25, tex=leather, tex_amt=0.30)
    yoke = poly([(330, 444), (430, 410), (560, 422), (650, 466), (640, 540), (520, 560), (400, 540), (322, 520)], tension=0.4)
    jk.paint(yoke, C('#3a4268'), hgt=6, hr=8, spec=0.38, tex=leather, tex_amt=0.3)
    jk.crease([(322, 524), (400, 546), (520, 566), (642, 544)], 4, -8)
    jk.crease([(560, 580), (590, 760), (610, 940)], 6, -7)
    for i, (a, b) in enumerate([((520, 640), (580, 700)), ((540, 820), (620, 880)), ((420, 900), (500, 960)), ((640, 660), (690, 720)), ((630, 840), (690, 900))]):
        jk.crease(wavy(a, b, 10, 6, 1.6, i), 5, -5)
    # neon piping along the yoke seam and the shoulder line (picks up the key colour)
    jk.paint(stroke([(326, 524), (400, 548), (520, 568), (644, 546)], 3.0), C('#ff5ac8'), ea=0.55)
    jk.paint(stroke([(334, 442), (430, 408), (560, 420), (656, 464)], 3.0), C('#7ad8ff'), eb=0.5)
    # back crest: an original ring-and-wave emblem (neon), no real-world logo
    ex, ey = 650, 700
    jk.paint(ellipse(ex, ey, 56, 56), C('#10121c'), hgt=2, hr=3)
    jk.paint(ellipse(ex, ey, 52, 52) - ellipse(ex, ey, 44, 44), C('#ff3fb0'), ea=1.0)
    for i, y in enumerate((682, 700, 718)):
        jk.paint(stroke(wavy((ex - 32, y), (ex + 32, y), 14, 6, 2.0, i), 5), C('#ff3fb0'), ea=0.95)
    jk.paint(rect(292, 972, 716, 984), C('#454e78'), hgt=4, hr=2, spec=0.4)
    jk.shade(rect(280, 930, 730, 1000), 0.2)
    jk.bake()

    # tall stand-up collar behind the head, orange lining visible inside
    cl = new('collar', mode=1, p0=330.0, p1=470.0, lean=3.0, amp=1.0, k=0.02, spd=1.4, phase=1.1, breath=1.0)
    col = poly([(420, 470), (440, 392), (500, 330), (580, 322), (650, 368), (676, 460), (650, 520), (560, 500), (480, 508)], tension=0.45)
    cl.paint(col, C('#2f3556'), hgt=14, hr=10, spec=0.32, tex=leather, tex_amt=0.3)
    inner = poly([(470, 440), (500, 380), (570, 370), (630, 396), (640, 450), (570, 474), (500, 482)], tension=0.45)
    cl.paint(inner, C('#b02a12'), hgt=-8, hr=6, spec=0.1, tex=fine, tex_amt=0.2)
    cl.paint(stroke([(478, 444), (510, 386), (574, 376), (634, 402)], 4), C('#ff7a30'), ea=0.5)
    cl.crease([(430, 400), (500, 338), (590, 330)], 5, 6)
    cl.bake()

    # ------------------------------------------------------------------ head (natural size; scaled up at the end)
    hair_b = new('hair_back', mode=2, p0=360.0, p1=520.0, lean=4.0, amp=3.0, k=0.03, spd=1.8, phase=0.3, breath=1.0)
    hb = poly([(330, 168), (390, 138), (452, 154), (494, 214), (506, 268), (470, 300), (430, 290)], tension=0.5)
    hair_b.paint(hb, C('#1a1d2c'), hgt=14, hr=10, spec=0.5)
    for i in range(6):
        x = 470 + i * 7
        hair_b.paint(stroke([(x, 200 + i * 16), (x + 40 + i * 4, 224 + i * 20), (x + 70 + i * 6, 268 + i * 24)], 12, 2), C('#1a1d2c'), hgt=8, hr=4, spec=0.5)
    hair_b.bake()

    head = new('head', mode=0, breath=1.0)
    skull = poly([(300, 215), (330, 168), (395, 146), (458, 172), (488, 232), (476, 300), (430, 345), (366, 356), (320, 320), (296, 262)], tension=0.45)
    head.paint(skull, C('#5a3c3a'), hgt=24, hr=22, spec=0.2)
    head.paint(poly([(392, 330), (470, 322), (484, 372), (404, 380)], smooth=False), C('#4a3030'), hgt=10, hr=8)
    head.paint(ellipse(432, 250, 28, 34), C('#242736'), hgt=16, hr=7, spec=0.5)
    head.paint(ellipse(432, 250, 21, 27) - ellipse(432, 250, 15, 21), C('#3affe8'), eb=1.0)
    head.paint(ellipse(432, 250, 10, 14), C('#0b0c12'), hgt=-4, hr=3)
    head.bake()

    hair = new('hair', mode=2, p0=140.0, p1=300.0, lean=3.0, amp=2.5, k=0.04, spd=2.0, phase=2.0, breath=1.0)
    cap = poly([(298, 218), (322, 166), (380, 136), (448, 150), (486, 212), (470, 236), (430, 214), (386, 198), (340, 214)], tension=0.45)
    hair.paint(cap, C('#1c2034'), hgt=18, hr=12, spec=0.55)
    spikes = [((322, 186), (318, 150), (338, 118), 22), ((352, 170), (356, 128), (392, 96), 26), ((388, 158), (404, 118), (448, 98), 24),
              ((424, 160), (452, 128), (498, 128), 22), ((452, 176), (488, 160), (524, 176), 20), ((340, 200), (326, 168), (324, 142), 14)]
    for a0, a1, a2, w in spikes:
        hair.paint(stroke([a0, a1, a2], w, 2), C('#1c2034'), hgt=14, hr=5, spec=0.6)
    hair.paint(stroke([(350, 170), (400, 146), (470, 170)], 3.2), C('#7a8cf0'), spec=1.0, eb=0.0)
    hair.paint(stroke([(300, 214), (360, 190), (440, 206)], 7), C('#0c0d16'), hgt=6, hr=3)
    hair.bake()

    # ------------------------------------------------------------------ gas mask
    mk = new('mask', mode=0, breath=1.0)
    resp = poly([(304, 244), (270, 262), (248, 296), (262, 334), (310, 356), (366, 346), (392, 306), (376, 264), (334, 246)], tension=0.45)
    mk.paint(resp, C('#2c3038'), hgt=34, hr=18, spec=0.45, tex=fine, tex_amt=0.15)
    mk.paint(poly([(290, 262), (270, 290), (286, 322), (326, 330), (336, 292), (322, 266)], tension=0.45), C('#6a707c'), hgt=10, hr=6, spec=0.85)
    for i in range(4):
        mk.paint(stroke([(278 + i * 4, 285 + i * 10), (322 - i * 2, 288 + i * 10)], 3.6), C('#0a0c10'), hgt=-8, hr=1.5)
    mk.paint(ellipse(300, 290, 4, 4), C('#ff4060'), ea=1.0)
    mk.paint(ellipse(356, 318, 44, 44), C('#3a3f48'), hgt=30, hr=10, spec=0.6)
    mk.paint(ellipse(356, 318, 34, 34), C('#7a808c'), hgt=12, hr=5, spec=0.95)
    mk.paint(ellipse(356, 318, 22, 22), C('#1a1d24'), hgt=-8, hr=3)
    for i in range(6):
        a = i / 6 * 2 * np.pi
        mk.paint(stroke([(356 + 24 * np.cos(a), 318 + 24 * np.sin(a)), (356 + 36 * np.cos(a), 318 + 36 * np.sin(a))], 3.6), C('#0a0c10'), hgt=-6, hr=1.2)
    mk.paint(ellipse(356, 318, 40, 40) - ellipse(356, 318, 35, 35), C('#ff3fb0'), ea=0.9)
    mk.paint(ellipse(356, 318, 7, 7), C('#ff4060'), ea=1.0)
    lens = poly([(296, 226), (322, 202), (376, 196), (418, 210), (424, 236), (388, 252), (336, 250), (304, 246)], tension=0.45)
    mk.paint(lens, C('#04060a'), hgt=20, hr=9, spec=1.0)
    mk.paint(lens - blur(shift(lens, 3, 5), 1.0), C('#38f0ff'), eb=1.0)
    mk.paint(stroke([(318, 218), (350, 208), (392, 214)], 4), C('#9affff'), eb=1.0, spec=1.0)
    mk.paint(stroke([(334, 234), (366, 238)], 3), C('#2b3a46'), eb=0.35)
    mk.paint(lens * 0.0 + (blur(lens, 3.0) > 0.06) * (1 - (blur(lens, 3.0) > 0.7)), C('#3a3f48'), hgt=6, hr=2, spec=0.7)
    mk.paint(ellipse(268, 332, 15, 12), C('#6a707c'), hgt=14, hr=4, spec=0.9)
    mk.paint(ellipse(268, 332, 8, 6), C('#0b0c10'), hgt=-6, hr=2)
    mk.paint(ellipse(392, 282, 4, 4), C('#40ffe0'), eb=1.0)
    mk.paint(ellipse(392, 296, 4, 4), C('#ff4060'), ea=1.0)
    mk.paint(stroke([(396, 262), (432, 258)], 9), C('#0a0b10'), hgt=6, hr=2)
    mk.bake()

    # hose from the chin port to the chest unit
    hose = new('hose', mode=1, p0=330.0, p1=560.0, lean=9.0, amp=3.0, k=0.025, spd=1.3, phase=0.9, breath=0.6)
    path = bez((266, 340), (214, 470), (322, 530), n=30) + bez((322, 530), (336, 548), (352, 552), n=8)[1:]
    hose.paint(stroke(path, 17, 15), C('#262a32'), hgt=18, hr=6, spec=0.5)
    for i in range(1, 36):
        t = i / 36
        j = min(len(path) - 2, int(t * (len(path) - 1)))
        p0, p1 = np.array(path[j]), np.array(path[j + 1])
        d = (p1 - p0) / max(np.linalg.norm(p1 - p0), 1e-6)
        nrm = np.array([-d[1], d[0]])
        hose.paint(stroke([p0 - nrm * 8, p0 + nrm * 8], 3.4), C('#07080b'), hgt=-5, hr=1.2)
    hose.bake()

    # chest unit (filter battery) the hose plugs into
    chest = new('chest_unit', mode=0, breath=1.0)
    chest.paint(poly([(336, 540), (410, 530), (432, 600), (350, 618)], smooth=False), C('#2c303c'), hgt=22, hr=8, spec=0.5)
    chest.paint(poly([(348, 552), (400, 546), (414, 592), (360, 602)], smooth=False), C('#4a4f60'), hgt=8, hr=4, spec=0.8)
    chest.paint(rect(358, 560, 400, 566), C('#40ffe0'), eb=1.0)
    chest.paint(rect(358, 574, 392, 580), C('#ff3fb0'), ea=1.0)
    chest.paint(ellipse(404, 600, 5, 5), C('#ff4060'), ea=1.0)
    chest.bake()

    # the head group is drawn at its natural size, then scaled up and set on the shoulders (a stylised, heroic head so the mask reads)
    SC, CX, CY, DX, DY = 1.32, 390.0, 340.0, 62.0, 52.0

    def fy(y):
        return CY + (y - CY) * SC + DY

    for l in (hair_b, head, hair, mk, hose):
        xform(l, SC, CX, CY, DX, DY)
        if l.mode:
            l.deform['p0'] = fy(l.deform['p0'])
            l.deform['p1'] = fy(l.deform['p1'])
            l.deform['lean'] = l.deform.get('lean', 0) * 1.2
    xform(chest, 1.0, 0, 0, -20, 90)

    # ------------------------------------------------------------------ the near arm: upper arm sloping forward, forearm resting on the rail
    arm = new('sleeve', mode=0, breath=1.0)
    ua = np.maximum(stroke([(520, 480), (490, 640), (440, 800)], 190, 140), ellipse(512, 500, 100, 92))
    arm.paint(ua, C('#323a5e'), hgt=16, hr=18, spec=0.28, tex=leather, tex_amt=0.30)
    arm.paint(stroke([(430, 470), (512, 430), (596, 480)], 6) * ua, C('#8a96d8'), spec=0.9, eb=0.5)
    band = poly([(380, 612), (610, 596), (612, 652), (384, 668)], smooth=False)
    arm.paint(band * ua, C('#dcdce6'), hgt=3, hr=3, spec=0.25, tex=fine, tex_amt=0.12)
    arm.paint(poly([(386, 676), (612, 660), (614, 676), (388, 692)], smooth=False) * ua, C('#e0302a'), hgt=3, hr=2, spec=0.25)
    arm.paint(poly([(388, 702), (614, 686), (615, 694), (389, 710)], smooth=False) * ua, C('#f0c040'), hgt=3, hr=2, spec=0.3)
    arm.paint(ellipse(500, 540, 36, 36), C('#10121c'), hgt=2, hr=2)
    arm.paint(ellipse(500, 540, 32, 32) - ellipse(500, 540, 24, 24), C('#3affe8'), eb=0.95)
    arm.paint(stroke([(484, 546), (500, 530), (518, 550)], 5), C('#ff3fb0'), ea=0.95)
    for i, (a, b) in enumerate([((410, 740), (500, 756)), ((404, 776), (490, 800)), ((420, 706), (506, 716))]):
        arm.crease(wavy(a, b, 12, 5, 1.4, i), 6, -7, within=ua)
    arm.bake()

    fore = new('forearm', mode=0, breath=0.4)
    fa = np.maximum(stroke([(440, 800), (330, 886), (220, 950)], 150, 112), ellipse(440, 806, 78, 78))
    fore.paint(fa, C('#2e3556'), hgt=16, hr=14, spec=0.3, tex=leather, tex_amt=0.3)
    def cross(cx, cy, along, width):
        d = np.array([-0.79, 0.62])
        n = np.array([0.62, 0.79])
        c = np.array([cx, cy], float)
        return poly([c - d * along - n * width, c + d * along - n * width, c + d * along + n * width, c - d * along + n * width], smooth=False)

    fore.paint(cross(372, 842, 22, 110) * fa, C('#dcdce6'), hgt=3, hr=2, spec=0.2)
    fore.paint(cross(342, 866, 8, 110) * fa, C('#e0302a'), hgt=3, hr=2, spec=0.2)
    fore.crease([(420, 790), (330, 850), (250, 900)], 4, -6, within=fa)
    glove = poly([(262, 906), (210, 900), (150, 924), (128, 962), (150, 996), (222, 1000), (270, 990)], tension=0.4)
    fore.paint(glove, C('#232738'), hgt=16, hr=10, spec=0.6)
    for i, y in enumerate((920, 944, 966, 986)):
        fore.paint(stroke([(206 - i * 2, y), (152 - i * 4, y + 6)], 15, 12), C('#303650'), hgt=8, hr=4, spec=0.65)
    fore.paint(poly([(238, 902), (212, 898), (204, 936), (240, 942)], smooth=False), C('#6a7090'), hgt=6, hr=3, spec=0.9)
    fore.paint(ellipse(222, 918, 4, 4), C('#40ffe0'), eb=1.0)
    fore.paint(rect(254, 930, 282, 958), C('#2a2f44'), hgt=5, hr=3, spec=0.7)
    fore.paint(rect(258, 940, 278, 946), C('#ff3fb0'), ea=0.9)
    fore.bake()
    return layers


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'preview.png'
    ls = build()
    save_preview(ls, out, scale=1.0)
    print('layers', [l.name for l in ls])
