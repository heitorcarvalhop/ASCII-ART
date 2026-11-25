"""
Alternative A (EXPERIMENT, LOCAL ONLY, NOT SHIPPABLE): ASCII derived directly from reference 5.
The image is segmented (dark silhouette on red fog + a hand-placed hat polygon), its luminance becomes the baked light of a
single sprite layer, and the same glyph pass converts it. Used only to compare against B/C; the output is written to
tools/character/experiments/altA.js (dev-only module loaded through ?spriteSrc=) and must never be packaged.
"""
import base64, io, json, sys
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, '..')
img = Image.open('../../references/ref5.png').convert('RGB')
a = np.asarray(img, np.float32) / 255.0
H0, W0 = a.shape[:2]
R, G, B = a[..., 0], a[..., 1], a[..., 2]
lum = 0.2126 * R + 0.7152 * G + 0.0722 * B
mask = (R < 0.30).astype(np.float32)
yy, xx = np.mgrid[0:H0, 0:W0]
mask[yy > 612] = 0
mask[(xx < 10)] = 0
# hat polygon (lighter, ribbed)
hat = Image.new('L', (W0, H0), 0)
ImageDraw.Draw(hat).polygon([(148, 214), (220, 162), (290, 214), (270, 218), (160, 218)], fill=255)
hat = np.asarray(hat, np.float32) / 255
mask = np.maximum(mask, hat)
# blade polygon
bl = Image.new('L', (W0, H0), 0)
ImageDraw.Draw(bl).polygon([(300, 440), (415, 515), (415, 525), (296, 448)], fill=255)
mask = np.maximum(mask, np.asarray(bl, np.float32) / 255)
# keep the biggest blob only (drop sparks / ground clutter)
from collections import deque
lab = np.zeros(mask.shape, np.int32); cur = 0; sizes = {}
m = mask > 0.5
for y0 in range(H0):
    for x0 in range(W0):
        if m[y0, x0] and lab[y0, x0] == 0:
            cur += 1; q = deque([(y0, x0)]); lab[y0, x0] = cur; n = 0
            while q:
                y, x = q.popleft(); n += 1
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = y + dy, x + dx
                    if 0 <= ny < H0 and 0 <= nx < W0 and m[ny, nx] and lab[ny, nx] == 0:
                        lab[ny, nx] = cur; q.append((ny, nx))
            sizes[cur] = n
big = max(sizes, key=sizes.get)
mask = ((lab == big) | (hat > 0.5) | (np.asarray(bl) > 0)).astype(np.float32)

s = 1.65                                   # image px -> figure units
ox, oy = int(500 - 220 * s), int(205 + 35 - 162 * s)    # +35: same ground offset as the V4.2 export
Wf, Hf = int(W0 * s), int(612 * s)
def up(arr, resample=Image.BICUBIC):
    return np.asarray(Image.fromarray(np.clip(arr * 255, 0, 255).astype(np.uint8)).resize((Wf, int(H0 * s)), resample), np.float32)[:Hf] / 255
m_up = up(mask)
m_up = np.clip((m_up - 0.5) * 3 + 0.5, 0, 1)
# luminance with local contrast; stretch to a dark-but-detailed range
l = lum.copy()
mm = mask > 0.5
lo, hi = np.percentile(l[mm], [2, 99.5])
l = np.clip((l - lo) / (hi - lo), 0, 1) ** 0.8
l_up = up(l)
shade = l_up * 0.62 * m_up
cov = m_up
ys, xs = np.nonzero(cov > 0.01)
x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
def pack(ch):
    out = np.zeros((y1 - y0, x1 - x0, 3), np.uint8)
    for i, c in enumerate(ch):
        out[..., i] = np.clip(c[y0:y1, x0:x1] * 255 + .5, 0, 255).astype(np.uint8)
    return out
A = pack([shade, np.zeros_like(shade), cov])
Bm = pack([np.zeros_like(shade), np.zeros_like(shade), np.zeros_like(shade)])
def b64(arr):
    buf = io.BytesIO(); Image.fromarray(arr, 'RGB').save(buf, 'PNG'); return 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()
w, h = x1 - x0, y1 - y0
layer = dict(name='altA', rx=0, ry=0, w=int(w), h=int(h), ox=int(ox + x0), oy=int(oy + y0), mode=1, p0=640, p1=940, breath=1.0, lean=8, ax=5, ay=0, k=0.02, spd=1.8, phase=0.0)
Image.fromarray(A, 'RGB').save('out/altA_atlas.png')
js = ('export const SOURCE = ' + json.dumps(dict(atlasA=b64(A), atlasB=b64(Bm), size=[int(w), int(h)], layers=[layer])) + ';\n'
      'export const POSE = ' + json.dumps(dict(colliders=[dict(a=[500, 400], b=[504, 610], r=82)], tails=[])) + ';\n')
open('experiments/altA.js', 'w').write(js)
print('altA', w, h, len(js) // 1024, 'KB')
