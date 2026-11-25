"""
Small raster-painting toolkit used to author the warrior's layered sprite (offline, run by paint_warrior.py).

Everything is drawn from code: smooth closed paths -> anti-aliased masks, tapered strokes, a height field per layer
(inflation + drapery folds + weave texture) -> normals -> baked lighting (key from the moon, cold fill, crimson bounce,
rim). The output of a layer is a set of float images (shade, rim, coverage, red, spec) in figure units.
No reference image is read or traced here.
"""
import zlib
import numpy as np
from PIL import Image, ImageDraw

W, H = 800, 780          # sprite canvas in figure units (1 texel = 1 unit)
OX, OY = 100, 180        # canvas origin (figure units)
SS = 2                   # supersampling for masks


# ------------------------------------------------------------------ geometry
def catmull(points, closed=True, samples=14, tension=0.5):
    """Catmull-Rom spline through points (figure units) -> dense polyline."""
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


_KY = [200, 440, 620, 760, 920]
_KV = [0.80, 0.78, 0.74, 0.82, 0.92]


USE_T = True            # V4.2 (sketch-based character) switches the global shaping off


def T(x, y):
    """global horizontal shaping of the figure: slimmer shoulders and waist, a flaring hem (x about the centre line 500)"""
    if not USE_T:
        return x, y
    return 500 + (x - 500) * float(np.interp(y, _KY, _KV)), y


def _to_px(pts):
    out = []
    for x, y in pts:
        x, y = T(x, y)
        out.append(((x - OX) * SS, (y - OY) * SS))
    return out


def _down(img):
    a = np.asarray(img, np.float32) / 255.0
    return a.reshape(H, SS, W, SS).mean(axis=(1, 3))


def poly_mask(points, smooth=True, tension=0.5):
    img = Image.new('L', (W * SS, H * SS), 0)
    pts = catmull(points, True, 12, tension) if smooth else np.asarray(points, float)
    ImageDraw.Draw(img).polygon(_to_px(pts), fill=255)
    return _down(img)


def stroke_mask(points, w0, w1=None, smooth=True, samples=10):
    """Tapered stroke along a path (w0 at the start, w1 at the end)."""
    if w1 is None:
        w1 = w0
    pts = catmull(points, False, samples) if smooth else np.asarray(points, float)
    n = len(pts)
    img = Image.new('L', (W * SS, H * SS), 0)
    d = ImageDraw.Draw(img)
    for i in range(n - 1):
        t = i / max(1, n - 2)
        w = (w0 + (w1 - w0) * t) * SS
        a = pts[i]
        b = pts[i + 1]
        ta, tb = T(a[0], a[1]), T(b[0], b[1])
        ax, ay = (ta[0] - OX) * SS, (ta[1] - OY) * SS
        bx, by = (tb[0] - OX) * SS, (tb[1] - OY) * SS
        d.line([(ax, ay), (bx, by)], fill=255, width=max(1, int(round(w))))
        r = w / 2
        d.ellipse([ax - r, ay - r, ax + r, ay + r], fill=255)
    return _down(img)


def ellipse_mask(cx, cy, rx, ry, rot=0.0):
    t = np.linspace(0, 2 * np.pi, 72, endpoint=False)
    c, s = np.cos(rot), np.sin(rot)
    pts = [(cx + rx * np.cos(a) * c - ry * np.sin(a) * s, cy + rx * np.cos(a) * s + ry * np.sin(a) * c) for a in t]
    return poly_mask(pts, smooth=False)


# ------------------------------------------------------------------ image ops
def _gauss_kernel(sigma):
    r = max(1, int(3 * sigma))
    x = np.arange(-r, r + 1)
    k = np.exp(-(x * x) / (2 * sigma * sigma))
    return k / k.sum()


def blur(a, sigma):
    if sigma <= 0.01:
        return a
    k = _gauss_kernel(sigma)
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
    h, w = a.shape
    xs0, xs1 = max(0, -dx), min(w, w - dx)
    ys0, ys1 = max(0, -dy), min(h, h - dy)
    if xs1 > xs0 and ys1 > ys0:
        o[ys0 + dy:ys1 + dy, xs0 + dx:xs1 + dx] = a[ys0:ys1, xs0:xs1]
    return o


def vnoise(seed, scale, octaves=3):
    """Deterministic value noise in [0,1] on the sprite canvas (scale = feature size in units)."""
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


def ridge_lines(lines, mask):
    """lines: list of (points, width, depth). Returns a height contribution (depth>0 ridge, <0 crease), clipped to mask."""
    h = np.zeros((H, W), np.float32)
    for pts, w, depth in lines:
        m = stroke_mask(pts, w, w * 0.6 if depth > 0 else w * 0.5)
        h += depth * blur(m, max(1.0, w * 0.55))
    return h * np.clip(blur(mask, 2.0) * 1.2, 0, 1)


def sweep(root, tip, bow=0.0, w0=6.0, w1=1.0, n=24):
    """quadratic Bezier fold from root to tip, bowed sideways by `bow` units; returns (points, w0, w1)"""
    a, b = np.asarray(root, float), np.asarray(tip, float)
    d = b - a
    nrm = np.array([-d[1], d[0]]) / max(np.linalg.norm(d), 1e-6)
    c = (a + b) / 2 + nrm * bow
    return [((1 - t) ** 2 * a + 2 * (1 - t) * t * c + t * t * b) for t in np.linspace(0, 1, n + 1)]


def wavy(a, b, n=16, amp=6.0, k=1.5, phase=0.0, grow=True):
    """A wavy fold path from a to b (figure units): sinusoidal offset normal to the path, growing towards b."""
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


# ------------------------------------------------------------------ lighting
LIGHT_KEY = np.array([-0.78, -0.30, 0.55], np.float32)      # from the moon: left, a little above, behind the figure
LIGHT_KEY /= np.linalg.norm(LIGHT_KEY)


class Layer:
    def __init__(self, name, mask):
        self.name = name
        self.mask = np.clip(mask, 0, 1).astype(np.float32)
        self.height = blur(self.mask, 7.0) * 0.55 + blur(self.mask, 2.5) * 0.35
        self.tone = np.full((H, W), 0.2, np.float32)        # albedo
        self.red = np.zeros((H, W), np.float32)
        self.spec = np.zeros((H, W), np.float32)
        self.texture = None
        self.rim_gain = 1.0
        self.key_gain = 1.0
        self.shade = None
        self.rim = None
        self.extra_shadow = np.zeros((H, W), np.float32)
        self.fold = np.zeros((H, W), np.float32)
        self.wrap_gain = 0.22
        self.sheen_gain = 0.45

    def add_height(self, h):
        self.height = self.height + h
        self.fold = self.fold + h

    def bake(self, amb=0.16, key=0.55, fill=0.10, bounce=0.0, rim_r=7, rim_gain=1.0):
        h = self.height
        gy, gx = np.gradient(h)
        k = 3.1
        n = np.dstack([-gx * k, -gy * k, np.ones_like(h)])
        n /= np.linalg.norm(n, axis=2, keepdims=True)
        ndl = np.clip(n[..., 0] * LIGHT_KEY[0] + n[..., 1] * LIGHT_KEY[1] + n[..., 2] * LIGHT_KEY[2], 0, 1)
        ndl = ndl ** 1.2
        up = np.clip(-n[..., 1], 0, 1)                      # surfaces facing up catch cold sky fill
        facing = np.clip(-n[..., 0] * 1.6 + 0.4, 0, 1)
        wrap = np.clip(self.mask * (1.0 - blur(shift(self.mask, 34, 0), 16)), 0, 1)
        lit = amb + key * self.key_gain * ndl + fill * up + self.wrap_gain * wrap * facing
        # cavity darkening from the height field (creases read as dark)
        cav = np.clip(blur(h, 4.0) - h, -0.3, 0.6)
        lit *= 1.0 - 0.9 * np.clip(cav, 0, 1)
        lit *= 1.0 - 0.75 * np.clip(self.extra_shadow, 0, 1)
        tone = self.tone
        if self.texture is not None:
            tone = tone * self.texture
        shade = tone * lit
        # moon rim: coverage on the moonward edge (left) minus coverage shifted towards the light
        m = self.mask
        toward = shift(m, rim_r, 0)                          # value of the pixel rim_r to the left: empty there -> moonward edge
        edge_l = np.clip(m - toward, 0, 1)
        up_edge = np.clip(m - shift(m, 0, int(rim_r * 0.6)), 0, 1) * 0.55
        patch = 0.25 + 0.95 * np.clip(vnoise(zlib.crc32(self.name.encode()) % 9973, 70, 2) * 1.7 - 0.35, 0, 1)
        rim = np.clip(blur(edge_l + up_edge, 1.2) * 1.5, 0, 1) * m * patch * rim_gain * self.rim_gain
        self.spec = np.clip(self.spec + np.clip(self.fold, 0, 2) * 0.5 * self.sheen_gain * ndl * self.mask, 0, 1).astype(np.float32)
        self.shade = np.clip(shade, 0, 1).astype(np.float32)
        self.rim = rim.astype(np.float32)
        return self
