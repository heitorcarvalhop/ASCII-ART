"""
V2 protagonist: a young mercenary in a heavy black leather jacket (Samurai-style language: tall structured collar with an integrated
light strip, bulky shoulders, weighted sleeves, seams, zips, panels, an original oni-mask patch) and a technological gas mask
(rubber shell, two cheek filters with ribs, central respirator, wrap-around visor, straps, bolts, LEDs). Leaning on a rail, seen in
three quarters. Built as solids (sdf3d.py) and baked into independent layers for the runtime.

python hero3d.py preview.png [hair|hood]      lit preview of all layers
"""
import sys
import numpy as np
from PIL import Image
import sdf3d as S
from sdf3d import (ellipsoid, capsule, rbox, cyl, torus, onion, sub, inter, Mat, Part, Scene, Frame, hexc, F32, W, H)
import paintlib as P

PHI = 38.0          # yaw: 0 = pure profile facing left, 90 = facing the viewer
OX = 540.0          # canvas x of the waist centre
PITCH = 20.0        # forward lean of the spine

HAIR_MODE = 'hood'


def rot_b(x, y, cx, cy, deg):
    a = np.radians(deg)
    return S._rot(x, y, cx, cy, a)


# ------------------------------------------------------------------ materials
def leather(c='#22252e', spec=0.42, grain=0.10):
    return Mat(hexc(c), spec=spec, grain=grain)


def torso_mat():
    def fn(x, y, z, alb, spec, ea, eb):
        xb, yb = rot_b(x, y, 0, 0, PITCH)
        # yoke (upper chest / shoulders) in a slightly lighter charcoal panel
        yoke = np.clip((yb - 330) / 6.0 + 0.5, 0, 1)
        alb = alb * (1 - yoke[:, None]) + np.array(hexc('#444a5c'), F32)[None, :] * yoke[:, None]
        # seams: thin dark grooves
        seam = np.zeros_like(x)
        seam = np.maximum(seam, (np.abs(yb - 330) < 2.2).astype(F32))
        seam = np.maximum(seam, (np.abs(yb - 170) < 2.2).astype(F32))
        seam = np.maximum(seam, ((np.abs(np.abs(z) - 118) < 2.2) & (xb > 20)).astype(F32))
        alb = alb * (1 - 0.65 * seam[:, None])
        pipe = (np.abs(yb - 330) < 2.4).astype(F32) * (xb > -10)
        alb = alb * (1 - pipe[:, None]) + np.array(hexc('#a6202c'), F32)[None, :] * pipe[:, None]
        # stitch dots beside the seams
        st = ((np.abs(yb - 322) < 1.4) & (np.sin(z * 0.55) > 0.2)).astype(F32)
        alb = alb + st[:, None] * 0.08
        # quilted padding on the yoke (diamond grooves) and an asymmetric diagonal zip across the chest
        dia = np.maximum(np.abs(np.sin((z + yb * 0.8) * 0.085)), np.abs(np.sin((z - yb * 0.8) * 0.085)))
        quilt = ((dia > 0.965) & (yb > 330)).astype(F32)
        alb = alb * (1 - 0.35 * quilt[:, None])
        dz = (np.abs(z - 0.5 * (yb - 200) - 30) < 3.6) & (xb > 30) & (yb > 150) & (yb < 320)
        alb[dz] = np.array(hexc('#8a909c'), F32)
        spec = np.where(dz, 0.9, spec)
        # front zip
        zp = (np.abs(z) < 4.5) & (xb > 30)
        alb[zp] = np.array(hexc('#9aa0ac'), F32)
        spec = np.where(zp, 0.95, spec)
        teeth = zp & (np.sin(yb * 0.9) > 0.3)
        alb[teeth] = np.array(hexc('#3a3e48'), F32)
        # chest pocket with a zip
        pk = (np.abs(z - 72) < 48) & (np.abs(yb - 255) < 1.6) & (xb > 30)
        alb[pk] = np.array(hexc('#7c8290'), F32)
        spec = np.where(pk, 0.8, spec)
        return alb, spec, ea, eb
    return Mat(hexc('#2a2e39'), spec=0.42, fn=fn, grain=0.12)


def collar_mat(top):
    def fn(x, y, z, alb, spec, ea, eb):
        xb, yb = rot_b(x, y, 180, 540, PITCH)
        rim = (yb > top - 13)
        alb[rim] = np.array(hexc('#e62a8a'), F32)
        ea = np.where(rim, 1.0, ea)
        low = (yb < 8)
        alb[low] *= 0.7
        # padded seams
        seam = (np.abs(((yb) % 46) - 23) < 1.6).astype(F32)
        alb = alb * (1 - 0.5 * seam[:, None])
        return alb, spec, ea, eb
    return Mat(hexc('#2e323d'), spec=0.44, fn=fn, grain=0.12)


def sleeve_mat(a, b, bands=True):
    a, b = np.array(a, F32), np.array(b, F32)
    d = b - a
    L = float(np.linalg.norm(d))
    d /= L

    def fn(x, y, z, alb, spec, ea, eb):
        t = ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / L
        if bands:
            w = ((t > 0.60) & (t < 0.69))
            alb[w] = np.array(hexc('#c9ccd8'), F32) * 0.85
            r = ((t > 0.715) & (t < 0.735))
            alb[r] = np.array(hexc('#b8222c'), F32)
            ye = ((t > 0.75) & (t < 0.762))
            alb[ye] = np.array(hexc('#d9a23a'), F32)
        seam = (np.abs(t - 0.2) < 0.008).astype(F32)
        alb = alb * (1 - 0.6 * seam[:, None])
        return alb, spec, ea, eb
    return Mat(hexc('#323643'), spec=0.44, fn=fn, grain=0.12)


# ------------------------------------------------------------------ model
def strands(x, y, z):
    return 2.4 * np.sin((z + 0.5 * y) * 0.34 + np.sin(x * 0.05) * 2.0) + 1.1 * np.sin(z * 0.8 + x * 0.12)


def build_scene(hair_mode=None):
    hair_mode = hair_mode or HAIR_MODE
    sc = Scene(Frame(PHI, OX))
    rng = np.random.default_rng(7)
    sk = hexc('#7a5848')
    rub = Mat(hexc('#17191f'), spec=0.22, grain=0.05)
    gun = Mat(hexc('#4a505c'), spec=0.72, grain=0.04)
    chrome = Mat(hexc('#a6acb8'), spec=0.92)
    lens = Mat(hexc('#06080d'), spec=1.0, eb=0.22)
    glove = Mat(hexc('#1d2029'), spec=0.45, grain=0.08)

    def led(color, key=True):
        return Mat(hexc(color), spec=0.5, ea=1.0 if key else 0.0, eb=0.0 if key else 1.0)

    # ---- torso and the far shoulder (layer "jacket")
    jk = sc.add('jacket', Part(k=46))
    jk.add(ellipsoid((95, 290, 0), (138, 240, 186), PITCH), torso_mat(), cloth=3.2)
    jk.add(ellipsoid((25, 80, 0), (120, 170, 140), PITCH), torso_mat(), cloth=3.2)
    jk.add(ellipsoid((140, 520, 0), (102, 78, 148), PITCH), torso_mat(), cloth=2.5)
    jk.add(ellipsoid((170, 500, -200), (84, 80, 90), PITCH), Mat(hexc('#2a2d38'), spec=0.4, grain=0.1), cloth=3.0, k=30)
    # belt of pouches on the waist
    for zz in (-90, 0, 92):
        jk.add(rbox((70, 70, zz), (30, 40, 36), 10, PITCH), Mat(hexc('#2a2e39'), spec=0.35, grain=0.08), k=8)

    # ---- collar (tall, structured, with an integrated light strip along the rim)
    top = 150
    def collar_fn(x, y, z):
        xb, yb = S._rot(x, y, 180, 540, np.radians(PITCH))
        rx = 100 + 0.14 * yb
        rz = 128 + 0.12 * yb
        rad = np.sqrt((xb / rx) ** 2 + (z / rz) ** 2)
        shell = (np.abs(rad - 1.0) * np.minimum(rx, rz) - 16.0)
        cut_h = np.maximum(-yb - 0.0, yb - top)
        d = np.maximum(shell, cut_h)
        # opening at the front (the throat)
        front = np.maximum(np.abs(z) - (46 + 0.35 * np.maximum(yb, 0)), -(xb - 40))
        return np.maximum(d, -front)
    co = sc.add('collar', Part(k=8))
    co.add(collar_fn, collar_mat(top), cloth=2.2)

    # ---- head
    hd = sc.add('head', Part(k=22))
    hd.add(ellipsoid((240, 740, 0), (105, 115, 92), 10), Mat(sk, spec=0.2), k=24)
    hd.add(ellipsoid((282, 672, 0), (70, 72, 66), 14), Mat(sk, spec=0.2), k=24)
    hd.add(capsule((178, 560, 0), (232, 692, 0), 60, 54), Mat(hexc('#1c1e27'), spec=0.2, grain=0.08), cloth=2.5, k=26)
    for zs in (-1, 1):
        hd.add(ellipsoid((226, 736, zs * 92), (17, 30, 11), 0), Mat(sk, spec=0.2), k=10)

    # ---- hair (natural, medium, swept back) or hood
    hr = sc.add('hair', Part(k=10))
    if hair_mode == 'hood':
        outer = ellipsoid((236, 744, 0), (132, 140, 118), 12)
        inner = ellipsoid((300, 718, 0), (112, 122, 100), 12)
        hr.add(sub(outer, inner), Mat(hexc('#20232c'), spec=0.3, grain=0.1), cloth=5.0, k=0)
        hr.add(capsule((150, 640, -92), (200, 580, -88), 34, 40), Mat(hexc('#20232c'), spec=0.3, grain=0.1), cloth=4.0, k=18)
    else:
        hairm = Mat(hexc('#1d2030'), spec=0.55, grain=0.05)
        cap = ellipsoid((228, 768, 0), (106, 100, 98), 8)
        face_cut = ellipsoid((376, 704, 0), (118, 124, 124), 0)
        hr.add(sub(cap, face_cut), hairm, cloth=strands, k=0)
        hr.add(ellipsoid((150, 742, 0), (88, 104, 92), 8), hairm, cloth=strands, k=18)           # volume at the back of the head
        hr.add(capsule((150, 700, -60), (60, 600, -40), 46, 30), hairm, cloth=strands, k=20)     # nape locks
        hr.add(capsule((150, 700, 60), (70, 610, 50), 46, 30), hairm, cloth=strands, k=20)
        for i in range(34):                                        # individual locks sweeping back and down
            th = rng.uniform(-1.55, 1.55)
            ph = rng.uniform(0.0, 1.35)
            ex_, ey_ = np.cos(ph) * -0.55, np.sin(ph)
            sx = 228 + 100 * ex_ * 0.4 + rng.uniform(-16, 44)
            sy = 790 + 52 * ey_ - 8
            sz = 96 * np.sin(th) * (0.55 + 0.45 * np.cos(ph))
            ln = rng.uniform(80, 170)
            a = (sx, sy, sz)
            b = (sx - ln * rng.uniform(0.75, 1.0), sy - ln * rng.uniform(0.12, 0.55) - 14, sz * 1.18 + rng.uniform(-22, 22))
            c = ((a[0] + b[0]) / 2 + rng.uniform(-8, 8), (a[1] + b[1]) / 2 + rng.uniform(6, 22), (a[2] + b[2]) / 2)
            hr.add(capsule(a, c, rng.uniform(14, 22), rng.uniform(9, 13)), hairm, cloth=strands, k=12)
            hr.add(capsule(c, b, rng.uniform(9, 13), rng.uniform(1.5, 4)), hairm, cloth=strands, k=12)
        for i in range(7):                                         # fringe over the brow
            zz = -72 + i * 24 + rng.uniform(-6, 6)
            a = (306 + rng.uniform(-8, 10), 806 + rng.uniform(-4, 10), zz)
            b = (340 + rng.uniform(0, 24), 770 - rng.uniform(0, 12), zz * 1.12)
            hr.add(capsule(a, b, rng.uniform(8, 12), 2.5), hairm, k=6)

    # ---- gas mask
    mk = sc.add('mask', Part(k=9))
    mk.add(ellipsoid((316, 684, 0), (72, 84, 98), 14), rub, k=14)                                    # rubber shell
    mk.add(cyl((384, 666, 0), (1, -0.16, 0), 32, 20, 8), gun, k=10)                                   # central respirator
    mk.add(torus((372, 667, 0), (1, -0.16, 0), 36, 9), rub, k=3)                                     # rubber gasket
    mk.add(cyl((392, 664, 0), (1, -0.16, 0), 40, 7, 4), rub, k=4)                                     # raised collar
    for a_ in range(8):                                                                               # bayonet lugs
        ang = a_ / 8 * 2 * np.pi
        mk.add(ellipsoid((384, 667 + 34 * np.sin(ang), 34 * np.cos(ang)), (6, 6, 6)), chrome, k=1)
    def grille(x, y, z, alb, spec, ea, eb):
        s = np.sin(z * 0.38) > 0.15
        alb[s] *= 0.35
        return alb, spec, ea, eb
    mk.add(cyl((406, 662, 0), (1, -0.16, 0), 26, 4, 2), Mat(hexc('#30343e'), spec=0.7, fn=grille), k=0)
    mk.add(ellipsoid((410, 636, 0), (6, 6, 6)), led('#ff3050'), k=2)
    for sgn in (-1, 1):
        ax = (0.42, -0.12, sgn * 0.9)
        c0 = (322, 650, sgn * 104)
        mk.add(cyl((c0[0] + ax[0] * 12, c0[1] + ax[1] * 12, c0[2] + ax[2] * 12), ax, 24, 14, 6), rub, k=8)          # neck
        cc = (c0[0] + ax[0] * 40, c0[1] + ax[1] * 40, c0[2] + ax[2] * 40)
        mk.add(cyl(cc, ax, 34, 26, 10), gun, k=4)                                                             # filter body
        for off in (-18, 4, 22):
            cr = (cc[0] + ax[0] * off, cc[1] + ax[1] * off, cc[2] + ax[2] * off)
            mk.add(torus(cr, ax, 35, 4.2), chrome, k=2)                                                       # ribs
        ce = (cc[0] + ax[0] * 33, cc[1] + ax[1] * 33, cc[2] + ax[2] * 33)
        mk.add(cyl(ce, ax, 26, 4, 2), Mat(hexc('#262a33'), spec=0.7, fn=grille), k=0)                         # cap grille
        mk.add(cyl((cc[0] - ax[0] * 6, cc[1] - ax[1] * 6, cc[2] - ax[2] * 6), ax, 41, 10, 6), rub, k=5)           # outer rubber boot
        mk.add(cyl((ce[0] + ax[0] * 3, ce[1] + ax[1] * 3, ce[2] + ax[2] * 3), ax, 19, 4, 2), Mat(hexc('#1b1d24'), spec=0.5), k=1)
        uu = np.cross(ax, (0, 1, 0)); uu = uu / np.linalg.norm(uu); vv = np.cross(ax, uu)
        for a_ in (0.4, 0.4 + 2.1, 0.4 + 4.2):
            pl = np.array(ce) + np.array(ax) * 5 + (uu * np.cos(a_) + vv * np.sin(a_)) * 30
            mk.add(ellipsoid(tuple(pl), (3.4, 3.4, 3.4)), led('#08b8c8', key=False), k=1)
        for i in range(6):                                                                                    # bolts
            a = i / 6 * 2 * np.pi + 0.4
            u = np.cross(ax, (0, 1, 0))
            u = u / np.linalg.norm(u)
            v = np.cross(ax, u)
            pb = np.array(cc) + np.array(ax) * -22 + (u * np.cos(a) + v * np.sin(a)) * 33
            mk.add(ellipsoid(tuple(pb), (4.2, 4.2, 4.2)), chrome, k=1)
    # wrap-around visor: dark curved glass in a rubber-and-metal frame with a bridge
    mk.add(ellipsoid((339, 752, 0), (28, 44, 112), 10), gun, k=3)
    mk.add(ellipsoid((358, 752, 0), (18, 34, 104), 10), lens, k=0)
    mk.add(rbox((350, 752, 0), (10, 52, 5), 3, 0), gun, k=2)                 # centre bridge
    for sgn in (-1, 1):
        mk.add(ellipsoid((350, 790, sgn * 70), (14, 6, 26), 6), chrome, k=2)  # brow screws plate
        mk.add(ellipsoid((356, 715, sgn * 98), (7, 7, 7)), chrome, k=1)
    # straps around the head
    ring = inter(onion(ellipsoid((238, 742, 0), (112, 122, 100), 10), 4.5), rbox((238, 722, 0), (220, 13, 220), 3))
    mk.add(ring, Mat(hexc('#101216'), spec=0.2, grain=0.05), k=0)
    ring2 = inter(onion(ellipsoid((238, 742, 0), (112, 122, 100), 10), 4.5), rbox((200, 722, 0), (14, 220, 24), 3))
    # status LEDs
    for sgn in (-1, 1):
        mk.add(ellipsoid((360, 724, sgn * 90), (5, 5, 5)), led('#ff3050'), k=1)
        mk.add(ellipsoid((350, 708, sgn * 96), (4.2, 4.2, 4.2)), led('#08b8c8', key=False), k=1)

    # ---- hose from the respirator to the pack
    def tube(points, r, rib=2.6, period=0.5):
        pts = [np.array(p, F32) for p in points]
        n = len(pts) - 1

        def f(x, y, z):
            best = None
            for i in range(n):
                a, b = pts[i], pts[i + 1]
                ba = b - a
                pa = (x - a[0], y - a[1], z - a[2])
                h = np.clip((pa[0] * ba[0] + pa[1] * ba[1] + pa[2] * ba[2]) / float(ba @ ba), 0, 1)
                dx, dy, dz = pa[0] - ba[0] * h, pa[1] - ba[1] * h, pa[2] - ba[2] * h
                d = np.sqrt(dx * dx + dy * dy + dz * dz) - r - rib * np.sin((i + h) * 6.2832 / period)
                best = d if best is None else np.minimum(best, d)
            return best
        return f
    hs = sc.add('hose', Part(k=0))
    def bz(p0, p1, p2, p3, n=14):
        out = []
        for t in np.linspace(0, 1, n + 1):
            out.append(tuple((1 - t) ** 3 * np.array(p0) + 3 * (1 - t) ** 2 * t * np.array(p1) + 3 * (1 - t) * t * t * np.array(p2) + t ** 3 * np.array(p3)))
        return out
    hs.add(tube(bz((396, 640, 12), (350, 560, 60), (250, 470, 125), (160, 420, 150)), 14, rib=2.4, period=0.34), Mat(hexc('#262a33'), spec=0.45, grain=0.04), k=0)

    # ---- pack and katana (behind the torso)
    pk = sc.add('pack', Part(k=12))
    pk.add(rbox((-140, 300, 0), (62, 175, 118), 22, PITCH), Mat(hexc('#2b2f3c'), spec=0.35, grain=0.1), cloth=2.0)
    pk.add(rbox((-170, 330, 0), (22, 110, 72), 10, PITCH), Mat(hexc('#3a4050'), spec=0.4, grain=0.08), k=3)
    pk.add(ellipsoid((-150, 150, 60), (10, 10, 10), 0), led('#08b8c8', key=False), k=1)
    pk.add(ellipsoid((-150, 150, 30), (10, 10, 10), 0), led('#ff3050'), k=1)
    sheath = capsule((-50, 40, -90), (-205, 690, 70), 19, 17)
    def wrap_fn(x, y, z, alb, spec, ea, eb):
        t = np.clip((y - 690) / 120.0, 0, 1)
        return alb, spec, ea, eb
    pk.add(sheath, Mat(hexc('#14161c'), spec=0.6), k=0)
    hilt = capsule((-205, 690, 70), (-232, 800, 90), 16, 14)
    def hilt_fn(x, y, z, alb, spec, ea, eb):
        w = (np.sin((x + y) * 0.38) > 0.0)
        alb[w] = np.array(hexc('#5a1218'), F32)
        return alb, spec, ea, eb
    pk.add(hilt, Mat(hexc('#2c0a0e'), spec=0.25, fn=hilt_fn), k=0)
    pk.add(cyl((-203, 686, 69), (-0.25, 1, 0.18), 30, 5, 3), chrome, k=0)
    pk.add(ellipsoid((-236, 806, 92), (15, 13, 15)), chrome, k=0)

    # ---- the two arms: upper arm + forearm + glove, resting on the rail
    def arm(side, layer):
        zs = side
        Sh = (170, 500, zs * 200)
        El = (285, 250, zs * 238)
        Ha = (415, 40, zs * 150)
        a = sc.add(layer, Part(k=22))
        a.add(capsule(Sh, El, 80, 64), sleeve_mat(Sh, El), cloth=3.4)
        a.add(ellipsoid(El, (68, 68, 68)), Mat(hexc('#262933'), spec=0.4, grain=0.1), cloth=3.0)
        a.add(capsule(El, Ha, 62, 46), sleeve_mat(El, Ha, bands=False), cloth=3.0)
        a.add(cyl((Ha[0] - 40, Ha[1] + 14, Ha[2] - zs * 10), (0.9, -0.3, -zs * 0.25), 50, 12, 5), Mat(hexc('#2e323e'), spec=0.5), k=4)   # cuff
        a.add(rbox((Ha[0] + 36, Ha[1] - 4, Ha[2] - zs * 10), (52, 26, 42), 14, 0), glove, k=10)                                    # hand
        a.add(rbox((Ha[0] + 36, Ha[1] + 16, Ha[2] - zs * 10), (30, 6, 30), 3, 0), Mat(hexc('#8a909c'), spec=0.85), k=2)           # knuckle plate
        for j in range(4):                                                                                                         # fingers over the rail
            zz = Ha[2] - zs * 10 + (j - 1.5) * 21
            a.add(capsule((Ha[0] + 70, Ha[1] - 6, zz), (Ha[0] + 112, Ha[1] - 4, zz + (j - 1.5) * 3), 13, 10), glove, k=6)
        a.add(capsule((Ha[0] + 20, Ha[1] + 8, Ha[2] - zs * 44), (Ha[0] + 80, Ha[1] + 2, Ha[2] - zs * 60), 12, 9), glove, k=6)     # thumb
        return a
    arm(1, 'sleeve')
    arm(-1, 'arm_far')
    return sc


ORDER = ['arm_far', 'pack', 'jacket', 'collar', 'head', 'hair', 'mask', 'hose', 'sleeve']
DEFORM = {
    'jacket': dict(mode=3, p0=400.0, p1=1000.0, lean=6.0, amp=2.0, k=0.012, spd=1.1, phase=0.4, breath=1.0),
    'collar': dict(mode=1, p0=330.0, p1=470.0, lean=3.0, amp=1.0, k=0.02, spd=1.4, phase=1.1, breath=1.0),
    'hair': dict(mode=2, p0=120.0, p1=330.0, lean=5.0, amp=3.0, k=0.03, spd=1.9, phase=2.0, breath=1.0),
    'hose': dict(mode=1, p0=380.0, p1=640.0, lean=8.0, amp=3.0, k=0.025, spd=1.3, phase=0.9, breath=0.6),
    'head': dict(mode=0, breath=1.0), 'mask': dict(mode=0, breath=1.0), 'sleeve': dict(mode=0, breath=0.8),
    'arm_far': dict(mode=0, breath=0.5), 'pack': dict(mode=0, breath=0.6),
}


class Layer3D:
    def __init__(self, name, o):
        self.name = name
        self.rgb, self.a, self.spec, self.ea, self.eb, self.n = o['rgb'], o['a'], o['spec'], o['ea'], o['eb'], o['n']
        d = DEFORM.get(name, dict(mode=0, breath=0.0))
        self.mode = d['mode']
        self.deform = {k: v for k, v in d.items() if k != 'mode'}
        self.h = np.zeros_like(self.a)

    def normals(self):
        return self.n

    def tint(self, mask, color, amount):
        mm = (np.clip(mask, 0, 1) * amount * (self.a > 0.5))[..., None]
        self.rgb = self.rgb * (1 - mm) + np.asarray(color, F32) * mm


def auto_bbox(sc, name, pad=24):
    o = S.render_part(sc, name, (0, 0, W, H), rs=0.12, steps=40)
    ys, xs = np.nonzero(o['a'] > 0.02)
    return (max(0, xs.min() - pad), max(0, ys.min() - pad), min(W, xs.max() + pad), min(H, ys.max() + pad))


def decal_oni(layer, cx, cy, r=46):
    """an original stylised oni-mask patch (gang crest): round dark patch, pale face, horns, brow, fangs, glowing slit eyes"""
    from paintlib import poly, ellipse, stroke
    patch = ellipse(cx, cy, r, r)
    ring = patch - ellipse(cx, cy, r - 5, r - 5)
    face = poly([(cx - 24, cy - 14), (cx - 12, cy - 22), (cx + 12, cy - 22), (cx + 24, cy - 14), (cx + 20, cy + 10), (cx + 10, cy + 24), (cx - 10, cy + 24), (cx - 20, cy + 10)], smooth=False)
    horns = poly([(cx - 20, cy - 18), (cx - 30, cy - 40), (cx - 8, cy - 22)], smooth=False) + poly([(cx + 20, cy - 18), (cx + 30, cy - 40), (cx + 8, cy - 22)], smooth=False)
    brow = stroke([(cx - 22, cy - 8), (cx - 6, cy - 2)], 5) + stroke([(cx + 22, cy - 8), (cx + 6, cy - 2)], 5)
    eyes = stroke([(cx - 17, cy - 1), (cx - 7, cy + 2)], 3.4) + stroke([(cx + 17, cy - 1), (cx + 7, cy + 2)], 3.4)
    mouth = poly([(cx - 14, cy + 11), (cx + 14, cy + 11), (cx + 9, cy + 19), (cx - 9, cy + 19)], smooth=False)
    fangs = poly([(cx - 10, cy + 11), (cx - 6, cy + 11), (cx - 8, cy + 18)], smooth=False) + poly([(cx + 10, cy + 11), (cx + 6, cy + 11), (cx + 8, cy + 18)], smooth=False)
    m = layer.a > 0.5
    def put(mask, col, glow=0.0):
        mk = np.clip(mask, 0, 1) * m
        layer.rgb = layer.rgb * (1 - mk[..., None]) + np.asarray(col, F32) * mk[..., None]
        if glow:
            layer.ea = np.maximum(layer.ea, mk * glow)
    put(patch, hexc('#0d0f14'))
    put(ring, hexc('#b01c4e'), 0.0)
    put(horns, hexc('#b01c4e'))
    put(face, hexc('#c9ccd6'))
    put(brow, hexc('#1a1d26'))
    put(mouth, hexc('#14161c'))
    put(fangs, hexc('#e8eaf0'))
    put(eyes, hexc('#ff3a8a'), 1.0)


def build(hair_mode=None, rs=0.7, verbose=True):
    sc = build_scene(hair_mode)
    layers = []
    for name in ORDER:
        bb = auto_bbox(sc, name)
        if verbose:
            print('render', name, bb, flush=True)
        o = S.render_part(sc, name, bb, rs=rs)
        lay = Layer3D(name, o)
        if name == 'sleeve':
            # oni patch on the upper arm, placed from the projected joint positions
            fr = sc.frame
            mid = ((170 + 300) / 2, (500 + 245) / 2 + 20, (215 + 258) / 2)
            wx = fr.ox + fr.ex[0] * mid[0] + fr.ez[0] * mid[2]
            wy = 1000 - mid[1]
            decal_oni(lay, wx + 18, wy, 40)
        layers.append(lay)
    return layers


def preview(layers, path, bg=(0.10, 0.04, 0.16), **kw):
    img = P.shade_layers(layers, bg=bg, **kw)
    Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(path)


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'hero3d_preview.png'
    mode = sys.argv[2] if len(sys.argv) > 2 else 'hair'
    rs = float(sys.argv[3]) if len(sys.argv) > 3 else 0.5
    ls = build(mode, rs=rs)
    preview(ls, out, ag=0.6, kg=1.2)
    print('done', [l.name for l in ls])
