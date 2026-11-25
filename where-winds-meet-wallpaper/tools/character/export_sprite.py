"""
Bakes the painted layers into two small RGB atlases (premultiplied) + a layer table, and writes
src/character/sprite/warriorData.ts. The atlases are *data* (baked light, rim, coverage, material), not a picture that is shown:
the runtime converts them to glyphs with the same shape-matching pass as every other layer.

Run: python tools/character/export_sprite.py            (after editing paint_warrior.py)
"""
import base64
import io
import json
import sys
import numpy as np
from PIL import Image

import importlib
from paintlib import H, W, OX, OY

# V4.2: the sprite is painted from the selected sketch (paint_sketch.py). `--v4` re-exports the previous V4 warrior (paint_warrior.py).
pw = importlib.import_module('paint_warrior' if '--v4' in sys.argv else 'paint_sketch')
DY = 0 if '--v4' in sys.argv else 35        # the sketch's hem is at y ~ 860; the scene's ground line is 940: the front grass hides about the last 45 units
ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]

# runtime deformation per layer: mode (0 rigid, 1 hanging cloth weighted by y, 2 streamer weighted by x),
# p0/p1 = weight range along the axis (figure units), breath (0..1), lean = shift in units per unit of wind at weight 1,
# ax/ay = wave amplitude (units), k = spatial frequency (rad per unit), spd = temporal frequency (rad/s), phase
DEFORM_V4 = {
    'hair_back':   dict(mode=2, p0=515, p1=680, breath=0.0, lean=0, ax=0, ay=16, k=0.040, spd=3.2, phase=0.0),
    'hair_front':  dict(mode=2, p0=520, p1=650, breath=0.0, lean=0, ax=0, ay=10, k=0.060, spd=4.0, phase=1.3),
    'hat_cords':   dict(mode=2, p0=612, p1=730, breath=1.0, lean=0, ax=0, ay=12, k=0.050, spd=3.6, phase=0.7),
    'cloak_wing':  dict(mode=2, p0=575, p1=770, breath=0.0, lean=18, ax=8, ay=16, k=0.022, spd=2.2, phase=0.4),
    'skirt':       dict(mode=1, p0=640, p1=920, breath=0.0, lean=6, ax=5, ay=0, k=0.018, spd=1.7, phase=0.9),
    'cloak':       dict(mode=1, p0=660, p1=915, breath=0.4, lean=7, ax=5, ay=0, k=0.016, spd=1.5, phase=0.0),
    'mantle':      dict(mode=1, p0=440, p1=540, breath=1.0, lean=3, ax=3, ay=0, k=0.030, spd=1.9, phase=1.6),
    'sleeve_l':    dict(mode=1, p0=430, p1=680, breath=1.0, lean=9, ax=6, ay=0, k=0.024, spd=1.8, phase=2.1),
    'tassel':      dict(mode=1, p0=596, p1=800, breath=0.2, lean=24, ax=9, ay=0, k=0.030, spd=2.6, phase=0.3),
}
# V4.2 (sketch-based). mode 1 weights by y (hanging cloth: hem / flare / sleeve sway), mode 2 by x (streamers: hair). Y values are the
# painted coordinates (before the DY shift, applied below).
DEFORM_V42 = {
    'hair_back':  dict(mode=2, p0=528, p1=690, breath=0.0, lean=0, ax=0, ay=10, k=0.034, spd=2.6, phase=0.0),
    'hair_front': dict(mode=2, p0=544, p1=680, breath=0.0, lean=0, ax=0, ay=6, k=0.048, spd=3.2, phase=1.3),
    'robe':       dict(mode=1, p0=690, p1=870, breath=0.0, lean=6, ax=4, ay=0, k=0.016, spd=1.5, phase=0.0),
    'flare':      dict(mode=1, p0=540, p1=860, breath=0.0, lean=13, ax=8, ay=0, k=0.020, spd=1.7, phase=0.8),
    'cape':       dict(mode=1, p0=380, p1=620, breath=1.0, lean=4, ax=3, ay=0, k=0.026, spd=1.6, phase=1.6),
    'sleeve':     dict(mode=1, p0=470, p1=960, breath=1.0, lean=7, ax=4, ay=0, k=0.024, spd=1.8, phase=2.1),
    'tassel':     dict(mode=1, p0=690, p1=790, breath=0.2, lean=20, ax=8, ay=0, k=0.030, spd=2.6, phase=0.3),
}
DEFORM = DEFORM_V4 if '--v4' in sys.argv else DEFORM_V42
BREATH_LAYERS = ({'shoulder_pad', 'collar', 'arm_r', 'hand', 'hilt', 'head_hair', 'hat', 'belt', 'sash_band', 'sash_knot', 'scabbard'} if '--v4' in sys.argv
                 else {'head_hair', 'hat', 'collar', 'hand', 'cuff', 'sash_band', 'sash_knot'})


def pack(layers):
    """shelf packing into a 1024-wide atlas; returns rects and the atlas size"""
    items = []
    for l in layers:
        ys, xs = np.nonzero(l.mask > 0.01)
        x0, x1, y0, y1 = max(0, xs.min() - 3), min(W, xs.max() + 4), max(0, ys.min() - 3), min(H, ys.max() + 4)
        items.append([l, x0, y0, x1 - x0, y1 - y0])
    items.sort(key=lambda it: -it[4])
    AW, x, y, rowh = 1024, 0, 0, 0
    rects = {}
    for l, x0, y0, w, h in items:
        if x + w + 2 > AW:
            x, y, rowh = 0, y + rowh + 2, 0
        rects[l.name] = dict(ax=int(x), ay=int(y), w=int(w), h=int(h), ox=int(x0 + OX), oy=int(y0 + OY), sx=int(x0), sy=int(y0))
        x += w + 2
        rowh = max(rowh, h)
    AH = y + rowh + 2
    AH = (AH + 3) // 4 * 4
    return rects, AW, AH


def main():
    pw.build()
    layers = pw.bake_all()
    rects, AW, AH = pack(layers)
    A = np.zeros((AH, AW, 3), np.uint8)
    B = np.zeros((AH, AW, 3), np.uint8)
    for l in layers:
        r = rects[l.name]
        sl = (slice(r['sy'], r['sy'] + r['h']), slice(r['sx'], r['sx'] + r['w']))
        m = l.mask[sl]
        dst = (slice(r['ay'], r['ay'] + r['h']), slice(r['ax'], r['ax'] + r['w']))
        A[dst + (0,)] = np.clip(l.shade[sl] * m * 255 + 0.5, 0, 255).astype(np.uint8)       # premultiplied baked light
        A[dst + (1,)] = np.clip(l.rim[sl] * m * 255 + 0.5, 0, 255).astype(np.uint8)         # premultiplied moon rim
        A[dst + (2,)] = np.clip(m * 255 + 0.5, 0, 255).astype(np.uint8)                     # coverage
        B[dst + (0,)] = np.clip(l.red[sl] * m * 255 + 0.5, 0, 255).astype(np.uint8)         # crimson amount (premultiplied)
        B[dst + (1,)] = np.clip(l.spec[sl] * m * 255 + 0.5, 0, 255).astype(np.uint8)        # metal / sheen
    out = {}
    for name, arr in (('A', A), ('B', B)):
        buf = io.BytesIO()
        Image.fromarray(arr, 'RGB').save(buf, 'PNG', optimize=True)
        out[name] = base64.b64encode(buf.getvalue()).decode()
        print(name, AW, AH, len(buf.getvalue()) // 1024, 'KB png')
    table = []
    for l in layers:
        r = rects[l.name]
        d = dict(mode=0, p0=0, p1=1, breath=1.0 if l.name in BREATH_LAYERS else 0.0, lean=0, ax=0, ay=0, k=0, spd=0, phase=0)
        d.update(DEFORM.get(l.name, {}))
        if d['mode'] == 1:
            d['p0'] += DY
            d['p1'] += DY
        table.append(dict(name=l.name, rx=r['ax'], ry=r['ay'], w=r['w'], h=r['h'], ox=r['ox'], oy=r['oy'] + DY, **d))
    ts = (
        '// GENERATED by tools/character/export_sprite.py from tools/character/paint_warrior.py -- do not edit by hand.\n'
        '// Baked data for the layered ASCII warrior: premultiplied light / moon rim / coverage (A) and crimson / metal (B).\n'
        '// It is converted to glyphs at run time by the shape-matching pass; it is never displayed as a picture.\n'
        f'export const WARRIOR_ATLAS_SIZE = [{AW}, {AH}] as const;\n'
        f'export const WARRIOR_ATLAS_A = "data:image/png;base64,{out["A"]}";\n'
        f'export const WARRIOR_ATLAS_B = "data:image/png;base64,{out["B"]}";\n'
        'export interface SpriteLayerDef { name: string; rx: number; ry: number; w: number; h: number; ox: number; oy: number; mode: number; p0: number; p1: number; breath: number; lean: number; ax: number; ay: number; k: number; spd: number; phase: number; }\n'
        f'export const WARRIOR_LAYERS: SpriteLayerDef[] = {json.dumps(table)};\n'
    )
    path = ARGS[0] if ARGS else '../../src/character/sprite/warriorData.ts'
    import os
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'w', encoding='utf-8').write(ts)
    Image.fromarray(A, 'RGB').save('out/atlasA.png')
    Image.fromarray(B, 'RGB').save('out/atlasB.png')
    print('wrote', path, len(ts) // 1024, 'KB')


if __name__ == '__main__':
    main()
