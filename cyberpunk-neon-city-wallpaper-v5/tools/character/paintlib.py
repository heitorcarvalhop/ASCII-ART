"""
Raster-painting toolkit for the protagonist's layered sprite (offline). Everything is drawn from code: smooth closed paths ->
anti-aliased masks, tapered strokes, a height field per layer (inflation + folds + ribs) -> normals, plus albedo, specular and
two emissive channels (key-colour neon / rim-colour neon). No reference image is read or traced.

Canvas: 900 x 1000 "figure units" (1 texel = 1 unit). The protagonist leans on a rail whose top is the bottom edge (y = 1000).
"""
import zlib
import numpy as np
from PIL import Image, ImageDraw

W, H = 900, 1000
SS = 2


# ------------------------------------------------------------------ geometry
def catmull(points, closed=True, samples=14, tension=0.5):
    p = [np.asarray(q, float) for q in points]
    n = len(p)
    out = []
    rng = range(n) if closed else range(n - 1)
    for i in rng:
        p0 = p[(i - 1) % n] if (closed or i > 0) else p[0]
        p1 = p[i]
        p2 = p[(i + 1) % n]
        p3 = p[(i + 2) % n] if (closed or i + 2 < n) else p[-1]
        m1 = tension * (p2 - p0)
        m2 = tension * (p3 - p1)
        for s in range(samples):
            t = s / samples
            t2, t3 = t * t, t * t * t
            out.append((2 * t3 - 3 * t2 + 1) * p1 + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2 + (t3 - t2) * m2)
    if not closed:
        out.append(p[-1])
    return np.array(out)


def _px(pts):
    return [(float(x) * SS, float(y) * SS) for x, y in pts]


def _down(img):
    a = np.asarray(img, np.float32) / 255.0
    return a.reshape(H, SS, W, SS).mean(axis=(1, 3))


def poly(points, smooth=True, tension=0.5):
    img = Image.new('L', (W * SS, H * SS), 0)
    pts = catmull(points, True, 12, tension) if smooth else np.asarray(points, float)
    ImageDraw.Draw(img).polygon(_px(pts), fill=255)
    return _down(img)


def stroke(points, w0, w1=None, smooth=True, samples=10):
    """tapered stroke (w0 at the start, w1 at the end)"""
    if w1 is None:
        w1 = w0
    pts = catmull(points, False, samples) if smooth else np.asarray(points, float)
    n = len(pts)
    img = Image.new('L', (W * SS, H * SS), 0)
    d = ImageDraw.Draw(img)
    for i in range(n - 1):
        t = i / max(1, n - 2)
        w = (w0 + (w1 - w0) * t) * SS
        ax, ay = pts[i][0] * SS, pts[i][1] * SS
        bx, by = pts[i + 1][0] * SS, pts[i + 1][1] * SS
        d.line([(ax, ay), (bx, by)], fill=255, width=max(1, int(round(w))))
        r = w / 2
        d.ellipse([ax - r, ay - r, ax + r, ay + r], fill=255)
    return _down(img)


def ellipse(cx, cy, rx, ry, rot=0.0):
    t = np.linspace(0, 2 * np.pi, 96, endpoint=False)
    c, s = np.cos(rot), np.sin(rot)
    pts = [(cx + rx * np.cos(a) * c - ry * np.sin(a) * s, cy + rx * np.cos(a) * s + ry * np.sin(a) * c) for a in t]
    return poly(pts, smooth=False)


def rect(x0, y0, x1, y1):
    return poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], smooth=False)


# ------------------------------------------------------------------ image ops
def _gk(sigma):
    r = max(1, int(3 * sigma))
    x = np.arange(-r, r + 1)
    k = np.exp(-(x * x) / (2 * sigma * sigma))
    return k / k.sum()


def blur(a, sigma):
    if sigma <= 0.01:
        return a
    k = _gk(sigma)
    r = len(k) // 2
    p = np.pad(a, ((0, 0), (r, r)), mode='edge')
    o = np.zeros_like(a)
    for i, kv in enumerate(k):
        o += kv * p[:, i:i + a.shape[1]]
    p = np.pad(o, ((r, r), (0, 0)), mode='edge')
    o2 = np.zeros_like(a)
    for i, kv in enumerate(k):
        o2 += kv * p[i:i + a.shape[0], :]
    return o2


def shift(a, dx, dy):
    o = np.zeros_like(a)
    h, w = a.shape[:2]
    xs0, xs1 = max(0, -dx), min(w, w - dx)
    ys0, ys1 = max(0, -dy), min(h, h - dy)
    if xs1 > xs0 and ys1 > ys0:
        o[ys0 + dy:ys1 + dy, xs0 + dx:xs1 + dx] = a[ys0:ys1, xs0:xs1]
    return o


def vnoise(seed, scale, octaves=3):
    rng = np.random.default_rng(seed)
    out = np.zeros((H, W), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        s = max(2.0, scale / (2 ** o))
        gh, gw = int(H / s) + 3, int(W / s) + 3
        g = rng.random((gh, gw)).astype(np.float32)
        ys = np.arange(H) / s
        xs = np.arange(W) / s
        y0, x0 = ys.astype(int), xs.astype(int)
        fy, fx = (ys - y0)[:, None], (xs - x0)[None, :]
        fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
        a = g[y0][:, x0]
        b = g[y0][:, x0 + 1]
        c = g[y0 + 1][:, x0]
        d = g[y0 + 1][:, x0 + 1]
        out += amp * ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy)
        tot += amp
        amp *= 0.5
    return out / tot


def wavy(a, b, n=16, amp=6.0, k=1.5, phase=0.0, grow=True):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a
    ln = np.linalg.norm(d)
    nrm = np.array([-d[1], d[0]]) / max(ln, 1e-6)
    pts = []
    for i in range(n + 1):
        t = i / n
        off = np.sin(t * np.pi * k + phase) * amp * (t if grow else 1.0)
        pts.append(a + d * t + nrm * off)
    return pts


def bez(a, b, c, n=20):
    a, b, c = (np.asarray(v, float) for v in (a, b, c))
    return [((1 - t) ** 2 * a + 2 * (1 - t) * t * b + t * t * c) for t in np.linspace(0, 1, n + 1)]


# ------------------------------------------------------------------ a paintable layer
class Layer:
    """albedo (srgb 0..1), alpha, height, specular, emissive A (key neon colour) and B (rim neon colour)"""

    def __init__(self, name, mode=0, **deform):
        self.name = name
        self.rgb = np.zeros((H, W, 3), np.float32)
        self.a = np.zeros((H, W), np.float32)
        self.h = np.zeros((H, W), np.float32)
        self.spec = np.zeros((H, W), np.float32)
        self.ea = np.zeros((H, W), np.float32)
        self.eb = np.zeros((H, W), np.float32)
        self.ao = np.zeros((H, W), np.float32)
        self.mode = mode
        self.deform = deform

    def paint(self, mask, color, hgt=0.0, hr=5.0, spec=0.0, ea=0.0, eb=0.0, tex=None, tex_amt=0.0):
        m = np.clip(mask, 0, 1).astype(np.float32)
        col = np.asarray(color, np.float32)
        if col.ndim == 1:
            col = np.broadcast_to(col, (H, W, 3))
        if tex is not None:
            col = col * (1.0 + tex_amt * (tex[..., None] - 0.5) * 2.0)
        mm = m[..., None]
        self.rgb = self.rgb * (1 - mm) + col * mm
        self.a = self.a + m * (1 - self.a)
        if hgt != 0.0:
            infl = blur(m, hr)
            self.h = self.h * (1 - m) + (self.h + hgt * infl) * m + hgt * infl * (1 - m) * 0.0
        self.spec = self.spec * (1 - m) + spec * m
        self.ea = self.ea * (1 - m) + ea * m
        self.eb = self.eb * (1 - m) + eb * m
        return self

    def crease(self, pts, w, depth, within=None):
        """carve (depth < 0) or raise a line in the height field"""
        m = stroke(pts, w, w * 0.6)
        if within is not None:
            m = m * within
        self.h += depth * blur(m, max(1.0, w * 0.5))
        return self

    def shade(self, mask, amount):
        """multiplicative darkening of albedo under mask (contact shadow / dirt)"""
        self.rgb *= (1.0 - np.clip(mask, 0, 1)[..., None] * amount)
        return self

    def tint(self, mask, color, amount):
        mm = (np.clip(mask, 0, 1) * amount)[..., None]
        self.rgb = self.rgb * (1 - mm) + np.asarray(color, np.float32) * mm
        return self

    def bake(self, ao_gain=0.9):
        """cavity ambient occlusion from the height field, baked into the albedo"""
        cav = np.clip(blur(self.h, 7.0) - self.h, 0, 0.8)
        self.rgb *= (1.0 - ao_gain * np.clip(cav * 2.0, 0, 1))[..., None]
        return self

    def normals(self, k=3.0):
        gy, gx = np.gradient(blur(self.h, 0.8))
        n = np.dstack([-gx * k, -gy * k, np.ones_like(self.h)])
        n /= np.linalg.norm(n, axis=2, keepdims=True)
        return n


def hex3(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)], np.float32)


# ------------------------------------------------------------------ preview lighting (mirrors the runtime shader)
def shade_layers(layers, key=(1.0, 0.25, 0.7), rim=(0.15, 0.9, 1.0), fill=(0.3, 0.2, 0.6), kg=1.0, rg=1.0, ag=0.18, bg=(0.10, 0.04, 0.16)):
    out = np.zeros((H, W, 3), np.float32) + np.asarray(bg, np.float32)
    Lk = np.array([-0.62, -0.38, 0.69], np.float32)
    Lk /= np.linalg.norm(Lk)
    Rd = np.array([0.9, -0.15], np.float32)
    key, rim, fill = (np.asarray(c, np.float32) for c in (key, rim, fill))
    for l in layers:
        n = l.normals()
        a = l.a
        kd = np.clip((n * Lk).sum(axis=2), 0, 1)
        wrap = np.clip(((n * Lk).sum(axis=2) + 0.35) / 1.35, 0, 1)
        up = np.clip(-n[..., 1] * 0.6 + 0.5, 0, 1)
        edge = np.clip(1.0 - n[..., 2], 0, 1) ** 1.5
        rdir = np.clip((n[..., 0] * Rd[0] + n[..., 1] * Rd[1]) * 1.2 + 0.25, 0, 1)
        lit = l.rgb * (ag * fill[None, None, :] * (0.6 + 0.8 * up[..., None]) + kg * key[None, None, :] * (0.15 + 0.85 * wrap[..., None] * kd[..., None] ** 0.8))
        lit += rim[None, None, :] * rg * (edge * rdir)[..., None] * (0.5 + 1.5 * l.spec[..., None]) * 0.9
        hv = np.array([-0.62, -0.38, 0.69 + 1.0], np.float32)
        hv /= np.linalg.norm(hv)
        sp = np.clip((n * hv).sum(axis=2), 0, 1) ** 22
        lit += key[None, None, :] * (l.spec * sp)[..., None] * 0.9
        lit += (key[None, None, :] * l.ea[..., None] + rim[None, None, :] * l.eb[..., None]) * 1.4
        out = out * (1 - a[..., None]) + lit * a[..., None]
    return np.clip(out, 0, 1)


def save_preview(layers, path, scale=1.0, bg=(0.10, 0.04, 0.16), **kw):
    img = shade_layers(layers, bg=bg, **kw)
    img = (np.clip(img, 0, 1) ** (1 / 1.0) * 255).astype(np.uint8)
    im = Image.fromarray(img)
    if scale != 1.0:
        im = im.resize((int(W * scale), int(H * scale)), Image.LANCZOS)
    im.save(path)


def xform(layer, s=1.0, cx=0.0, cy=0.0, dx=0.0, dy=0.0):
    """scale a painted layer about (cx, cy) and move it by (dx, dy) (all channels resampled bilinearly)"""
    ax = 1.0 / s
    data = (ax, 0, cx - (cx + dx) * ax, 0, ax, cy - (cy + dy) * ax)

    def tf(a):
        im = Image.fromarray(np.ascontiguousarray(a, dtype=np.float32), 'F')
        return np.array(im.transform((W, H), Image.AFFINE, data, resample=Image.BILINEAR), np.float32)
    layer.rgb = np.dstack([tf(layer.rgb[..., i]) for i in range(3)])
    for n in ('a', 'h', 'spec', 'ea', 'eb'):
        setattr(layer, n, tf(getattr(layer, n)))
    layer.h *= s
    return layer
