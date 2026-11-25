"""
V4.2: geometry of the selected sketch ("esboço A") in sprite-canvas units.

The sketch is the isolated ASCII warrior that came out of reference 5 (study reference, third-party art, see THIRD_PARTY_LICENSES.md).
Only its *shape* is used here: the silhouette mask (segmentation of the dark figure against the red fog) is resampled into the
sprite canvas (paintlib.W x H, origin OX,OY) and smoothed into a clean contour. Its pixels (luminance, texture, colour) are NOT
used: every tone, fold, material and light in the V4.2 character is painted by paint_sketch.py.

Coordinates: reference px -> figure units with  X = REF_OX + x * S,  Y = REF_OY + y * S  (same placement as the experiment A).
"""
import os
from collections import deque
import numpy as np
from PIL import Image, ImageDraw

from paintlib import W, H, OX, OY, blur

S = 1.65
HAT_APEX = (220, 162)           # reference px of the hat apex
REF_OX, REF_OY = 500 - HAT_APEX[0] * S, 205 - HAT_APEX[1] * S     # figure units of reference (0,0)


def to_fig(x, y):
    return REF_OX + x * S, REF_OY + y * S


def fig_to_ref(X, Y):
    return (X - REF_OX) / S, (Y - REF_OY) / S


def _ref_path():
    here = os.path.dirname(os.path.abspath(__file__))
    return os.path.join(here, '..', '..', 'references', 'ref5.png')


def _largest_blob(m):
    h, w = m.shape
    lab = np.zeros(m.shape, np.int32)
    cur = 0
    sizes = {}
    for y0 in range(h):
        for x0 in range(w):
            if m[y0, x0] and lab[y0, x0] == 0:
                cur += 1
                q = deque([(y0, x0)])
                lab[y0, x0] = cur
                n = 0
                while q:
                    y, x = q.popleft()
                    n += 1
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ny, nx = y + dy, x + dx
                        if 0 <= ny < h and 0 <= nx < w and m[ny, nx] and lab[ny, nx] == 0:
                            lab[ny, nx] = cur
                            q.append((ny, nx))
                sizes[cur] = n
    big = max(sizes, key=sizes.get)
    return lab == big


def silhouette_ref():
    """binary silhouette of the dark body (no hat, no blade) in reference pixels"""
    a = np.asarray(Image.open(_ref_path()).convert('RGB'), np.float32) / 255.0
    h0, w0 = a.shape[:2]
    mask = (a[..., 0] < 0.30)
    yy, xx = np.mgrid[0:h0, 0:w0]
    mask &= ~(yy > 612)
    mask &= ~(xx < 10)
    mask &= ~(yy < 222)            # the hat and its shadow are authored separately
    return _largest_blob(mask)


def to_canvas(arr_ref, smooth=2.2):
    """resample a reference-pixel float image into the sprite canvas (W x H) and clean its edge"""
    h0, w0 = arr_ref.shape
    img = Image.fromarray(np.clip(arr_ref * 255, 0, 255).astype(np.uint8))
    Wf, Hf = int(w0 * S), int(h0 * S)
    up = np.asarray(img.resize((Wf, Hf), Image.BICUBIC), np.float32) / 255.0
    out = np.zeros((H, W), np.float32)
    ox, oy = int(round(REF_OX - OX)), int(round(REF_OY - OY))
    x0, y0 = max(0, ox), max(0, oy)
    x1, y1 = min(W, ox + Wf), min(H, oy + Hf)
    out[y0:y1, x0:x1] = up[y0 - oy:y1 - oy, x0 - ox:x1 - ox]
    out = blur(out, smooth)
    return np.clip((out - 0.5) * 4.0 + 0.5, 0, 1)


def body_mask():
    return to_canvas(silhouette_ref().astype(np.float32))


if __name__ == '__main__':
    m = body_mask()
    img = Image.fromarray((m * 255).astype(np.uint8)).convert('RGB')
    d = ImageDraw.Draw(img)
    for X in range(OX, OX + W, 50):
        d.line([(X - OX, 0), (X - OX, H)], fill=(60, 60, 140) if X % 100 else (120, 120, 220))
        if X % 100 == 0:
            d.text((X - OX + 2, 2), str(X), fill=(255, 255, 0))
    for Y in range(OY, OY + H, 50):
        d.line([(0, Y - OY), (W, Y - OY)], fill=(60, 60, 140) if Y % 100 else (120, 120, 220))
        if Y % 100 == 0:
            d.text((2, Y - OY + 2), str(Y), fill=(255, 255, 0))
    os.makedirs('out', exist_ok=True)
    img.save('out/sketch_mask_grid.png')
    ys, xs = np.nonzero(m > 0.5)
    print('mask bbox X', xs.min() + OX, xs.max() + OX, 'Y', ys.min() + OY, ys.max() + OY)
