"""
Tiny offline sculpting kit for the protagonist (numpy only): signed-distance primitives are combined into parts, sphere-traced
orthographically from the camera, and baked into the sprite channels (albedo + baked occlusion, normal, specular, two emissive masks).
This replaces the first version's "inflated 2D shapes" with real volume: the head, filters, shoulders, sleeves and collar are
solids with believable normals, contact shadows and materials. Everything is original geometry; no reference is traced.

World = canvas pixels (x right, y down, z toward the viewer). Local = the body frame (x forward, y up, z toward the near side),
yawed by PHI so the figure is seen in three quarters.
"""
import numpy as np
from PIL import Image

W, H = 900, 1000
F32 = np.float32


# ------------------------------------------------------------------ primitives (all take local x, y, z arrays)
def _rot(x, y, cx, cy, a):
    """rotate (x-cx, y-cy) so that the axis (sin a, cos a) becomes 'up' (pitch about the lateral axis)"""
    c, s = np.cos(a), np.sin(a)
    dx, dy = x - cx, y - cy
    return dx * c - dy * s, dx * s + dy * c


def ellipsoid(c, r, pitch=0.0):
    a = np.radians(pitch)

    def f(x, y, z):
        xb, yb = _rot(x, y, c[0], c[1], a)
        zb = z - c[2]
        k0 = np.sqrt((xb / r[0]) ** 2 + (yb / r[1]) ** 2 + (zb / r[2]) ** 2)
        k1 = np.sqrt((xb / r[0] ** 2) ** 2 + (yb / r[1] ** 2) ** 2 + (zb / r[2] ** 2) ** 2)
        return k0 * (k0 - 1.0) / np.maximum(k1, 1e-5)
    return f


def capsule(a, b, ra, rb=None):
    a, b = np.array(a, F32), np.array(b, F32)
    rb = ra if rb is None else rb
    ba = b - a
    bb = float(ba @ ba)

    def f(x, y, z):
        px, py, pz = x - a[0], y - a[1], z - a[2]
        h = np.clip((px * ba[0] + py * ba[1] + pz * ba[2]) / bb, 0, 1)
        dx, dy, dz = px - ba[0] * h, py - ba[1] * h, pz - ba[2] * h
        return np.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h)
    return f


def rbox(c, half, r=0.0, pitch=0.0):
    a = np.radians(pitch)

    def f(x, y, z):
        xb, yb = _rot(x, y, c[0], c[1], a)
        qx, qy, qz = np.abs(xb) - half[0] + r, np.abs(yb) - half[1] + r, np.abs(z - c[2]) - half[2] + r
        out = np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2 + np.maximum(qz, 0) ** 2)
        return out + np.minimum(np.maximum(np.maximum(qx, qy), qz), 0) - r
    return f


def cyl(c, axis, radius, half, r=0.0):
    ax = np.array(axis, F32)
    ax /= np.linalg.norm(ax)

    def f(x, y, z):
        px, py, pz = x - c[0], y - c[1], z - c[2]
        t = px * ax[0] + py * ax[1] + pz * ax[2]
        rx, ry, rz = px - t * ax[0], py - t * ax[1], pz - t * ax[2]
        rad = np.sqrt(rx * rx + ry * ry + rz * rz)
        d1, d2 = rad - radius + r, np.abs(t) - half + r
        return np.minimum(np.maximum(d1, d2), 0) + np.sqrt(np.maximum(d1, 0) ** 2 + np.maximum(d2, 0) ** 2) - r
    return f


def torus(c, axis, R, r):
    ax = np.array(axis, F32)
    ax /= np.linalg.norm(ax)

    def f(x, y, z):
        px, py, pz = x - c[0], y - c[1], z - c[2]
        t = px * ax[0] + py * ax[1] + pz * ax[2]
        rx, ry, rz = px - t * ax[0], py - t * ax[1], pz - t * ax[2]
        rad = np.sqrt(rx * rx + ry * ry + rz * rz)
        return np.sqrt((rad - R) ** 2 + t * t) - r
    return f


def onion(f, t):
    return lambda x, y, z: np.abs(f(x, y, z)) - t


def sub(a, b):
    return lambda x, y, z: np.maximum(a(x, y, z), -b(x, y, z))


def inter(a, b):
    return lambda x, y, z: np.maximum(a(x, y, z), b(x, y, z))


def shift_fn(f, dx, dy, dz):
    return lambda x, y, z: f(x - dx, y - dy, z - dz)


def scale_fn(f, s):
    return lambda x, y, z: f(x / s, y / s, z / s) * s


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


# ------------------------------------------------------------------ materials
class Mat:
    """albedo (sRGB), specular, emissive A (key neon colour) and B (rim neon colour); `fn` may modulate them per point"""

    def __init__(self, albedo, spec=0.3, ea=0.0, eb=0.0, fn=None, grain=0.0):
        self.albedo = np.array(albedo, F32)
        self.spec, self.ea, self.eb, self.fn, self.grain = spec, ea, eb, fn, grain

    def shade(self, x, y, z):
        n = x.shape[0]
        alb = np.tile(self.albedo, (n, 1))
        spec = np.full(n, self.spec, F32)
        ea = np.full(n, self.ea, F32)
        eb = np.full(n, self.eb, F32)
        if self.grain:
            g = np.sin(x * 0.83 + np.sin(y * 0.31) * 2.0) * np.sin(y * 0.97 + z * 0.71) + 0.5 * np.sin(z * 1.31 - x * 0.57)
            alb *= (1.0 + self.grain * g)[:, None]
        if self.fn is not None:
            alb, spec, ea, eb = self.fn(x, y, z, alb, spec, ea, eb)
        return alb, spec, ea, eb


def hexc(h):
    h = h.lstrip('#')
    return [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]


class Part:
    def __init__(self, k=14.0):
        self.items = []
        self.k = k

    def add(self, fn, mat, cloth=0.0, k=None):
        self.items.append((fn, mat, cloth, self.k if k is None else k))
        return self

    def dists(self, x, y, z):
        return [fn(x, y, z) for fn, _, _, _ in self.items]

    def d(self, x, y, z):
        out = None
        for fn, _, cloth, k in self.items:
            di = fn(x, y, z)
            if cloth:
                di = di + (cloth(x, y, z) if callable(cloth) else cloth * fold(x, y, z))
            out = di if out is None else smin(out, di, k)
        return out


def fold(x, y, z):
    """cloth / leather folds: a few crossing sine ridges (cheap, smooth, deterministic)"""
    a = np.sin(x * 0.043 + 1.7 * np.sin(y * 0.021 + 0.7)) * np.sin(y * 0.052 + z * 0.031 + 2.1)
    b = np.sin(z * 0.058 - x * 0.034 + 1.4 * np.sin(y * 0.083))
    c = np.sin((x + z) * 0.11 + y * 0.07)
    return 0.55 * a + 0.3 * b + 0.15 * c


# ------------------------------------------------------------------ the camera / body frame
class Frame:
    def __init__(self, phi_deg, ox):
        p = np.radians(phi_deg)
        self.ex = (-np.cos(p), np.sin(p))      # forward: (world x, world z)
        self.ez = (np.sin(p), np.cos(p))       # near side
        self.ox = ox

    def to_local(self, X, Yup, Z):
        dx = X - self.ox
        lx = dx * self.ex[0] + Z * self.ex[1]
        lz = dx * self.ez[0] + Z * self.ez[1]
        return lx, Yup, lz


class Scene:
    def __init__(self, frame):
        self.frame = frame
        self.parts = {}

    def add(self, name, part):
        self.parts[name] = part
        return part

    def sdf_world(self, names=None):
        fr = self.frame
        parts = [self.parts[n] for n in (names or self.parts)]

        def f(X, Yup, Z):
            lx, ly, lz = fr.to_local(X, Yup, Z)
            out = None
            for p in parts:
                d = p.d(lx, ly, lz)
                out = d if out is None else np.minimum(out, d)
            return out
        return f


def _normals(f, X, Y, Z, e=1.6):
    k = np.array([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], F32)
    g = 0
    for s in k:
        g = g + s[None, :] * f(X + s[0] * e, Y + s[1] * e, Z + s[2] * e)[:, None]
    g = g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-8)
    return g          # world, y up


def render_part(scene, name, bbox, rs=0.6, ao_names=None, ao_strength=1.0, steps=70):
    """returns dict of float32 arrays at canvas resolution (H, W[, 3]): rgb, a, spec, ea, eb, n"""
    fr = scene.frame
    part = scene.parts[name]
    sdf = scene.sdf_world([name])
    full = scene.sdf_world(ao_names)
    x0, y0, x1, y1 = bbox
    gw, gh = int((x1 - x0) * rs), int((y1 - y0) * rs)
    xs = x0 + (np.arange(gw) + 0.5) / rs
    ys = y0 + (np.arange(gh) + 0.5) / rs
    XX, YY = np.meshgrid(xs, ys)
    X = XX.ravel().astype(F32)
    Yup = (1000.0 - YY.ravel()).astype(F32)
    n = X.size
    Z = np.full(n, 800.0, F32)
    hit = np.zeros(n, bool)
    dmin = np.full(n, 1e9, F32)
    idx = np.arange(n)
    for _ in range(steps):
        d = sdf(X[idx], Yup[idx], Z[idx])
        dmin[idx] = np.minimum(dmin[idx], d)
        h = d < 0.5
        hit[idx[h]] = True
        go = (~h) & (Z[idx] - d * 0.85 > -800)
        Z[idx[go]] -= d[go] * 0.85
        idx = idx[go]
        if idx.size == 0:
            break
    px = 1.0 / rs
    alpha = np.where(hit, 1.0, np.clip(0.5 - dmin / px, 0, 1)).astype(F32)
    rgb = np.zeros((n, 3), F32)
    spec = np.zeros(n, F32)
    ea = np.zeros(n, F32)
    eb = np.zeros(n, F32)
    nrm = np.zeros((n, 3), F32)
    nrm[:, 2] = 1.0
    hi = np.nonzero(hit)[0]
    if hi.size:
        Xh, Yh, Zh = X[hi], Yup[hi], Z[hi]
        g = _normals(sdf, Xh, Yh, Zh)
        # AO from the whole figure
        occ = np.zeros(hi.size, F32)
        wgt = 1.0
        for i in range(1, 6):
            hh = 7.0 * i
            dd = full(Xh + g[:, 0] * hh, Yh + g[:, 1] * hh, Zh + g[:, 2] * hh)
            occ += (hh - np.maximum(dd, 0)) * wgt / hh
            wgt *= 0.75
        ao = np.clip(1.0 - ao_strength * 0.32 * occ, 0.15, 1.0)
        lx, ly, lz = fr.to_local(Xh, Yh, Zh)
        dl = part.dists(lx, ly, lz)
        dl = [d + ((c(lx, ly, lz) if callable(c) else c * fold(lx, ly, lz)) if c else 0) for d, (_, _, c, _) in zip(dl, part.items)]
        which = np.argmin(np.stack(dl, 0), axis=0)
        ca = np.zeros((hi.size, 3), F32)
        cs = np.zeros(hi.size, F32)
        cea = np.zeros(hi.size, F32)
        ceb = np.zeros(hi.size, F32)
        for mi, (_, mat, _, _) in enumerate(part.items):
            m = which == mi
            if not m.any():
                continue
            a_, s_, e1, e2 = mat.shade(lx[m], ly[m], lz[m])
            ca[m], cs[m], cea[m], ceb[m] = a_, s_, e1, e2
        rgb[hi] = np.clip(ca * (0.3 + 0.7 * ao)[:, None], 0, 1)
        spec[hi], ea[hi], eb[hi] = cs, cea, ceb
        nrm[hi] = np.stack([g[:, 0], -g[:, 1], g[:, 2]], 1)

    def up(a):
        """grid -> canvas (bilinear)"""
        out = np.zeros((H, W) + a.shape[2:], F32) if a.ndim > 2 else np.zeros((H, W), F32)
        return out

    def to_canvas(a2d):
        full_im = np.zeros((H, W), F32)
        im = Image.fromarray(a2d.astype(F32), 'F').resize((int(x1 - x0), int(y1 - y0)), Image.BILINEAR)
        full_im[int(y0):int(y1), int(x0):int(x1)] = np.asarray(im)
        return full_im

    outs = {}
    outs['a'] = to_canvas(alpha.reshape(gh, gw))
    for key, arr in (('spec', spec), ('ea', ea), ('eb', eb)):
        outs[key] = to_canvas((arr * alpha).reshape(gh, gw))
    outs['rgb'] = np.dstack([to_canvas((rgb[:, i] * alpha).reshape(gh, gw)) for i in range(3)])
    outs['n'] = np.dstack([to_canvas((nrm[:, i] * alpha).reshape(gh, gw)) for i in range(3)])
    # un-premultiply (colour channels were premultiplied for clean edges)
    a = np.maximum(outs['a'], 1e-3)
    outs['rgb'] = outs['rgb'] / a[..., None]
    for key in ('spec', 'ea', 'eb'):
        outs[key] = outs[key] / a
    nn = outs['n'] / a[..., None]
    nn[..., 2] = np.where(outs['a'] > 0.01, np.maximum(nn[..., 2], 0.05), 1.0)
    nn /= np.linalg.norm(nn, axis=2, keepdims=True) + 1e-6
    outs['n'] = nn
    return outs
