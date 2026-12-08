# celbake.py: run a bake written for a whole rest cel (composed from its atlas layers) and write the changed
# pixels back into the atlas pieces they came from (the topmost layer showing there, else the head layer).
import numpy as np
from PIL import Image
def via_cel(atlas, c, fn):
    A = np.array(atlas.convert('RGBA')); Ls = c.get('layers') or []
    if not Ls: return Image.fromarray(np.array(fn(Image.fromarray(A)).convert('RGBA')))
    W, H = c['size']; cel = Image.new('RGBA', (W, H)); owner = np.full((H, W), -1, np.int32)
    for i, L in enumerate(Ls):
        x, y, w, h = [int(v) for v in L['rect']]; ax, ay = [int(round(v)) for v in L['at']]
        piece = atlas.crop((x, y, x + w, y + h)).convert('RGBA'); cel.alpha_composite(piece, (ax, ay))
        al = np.array(piece)[..., 3] > 0
        y0, x0 = max(0, ay), max(0, ax); y1, x1 = min(H, ay + h), min(W, ax + w)
        if y1 > y0 and x1 > x0: owner[y0:y1, x0:x1][al[y0 - ay:y1 - ay, x0 - ax:x1 - ax]] = i
    before = np.array(cel); after = np.array(fn(cel).convert('RGBA'))
    head = next((i for i, L in enumerate(Ls) if L.get('bone') == 'head' and not L.get('mesh')), None)
    ys, xs = np.where((before != after).any(-1)); out = A.copy(); miss = 0
    for y, x in zip(ys, xs):
        i = owner[y, x] if owner[y, x] >= 0 else head
        if i is None: miss += 1; continue
        L = Ls[i]; rx, ry, rw, rh = [int(v) for v in L['rect']]; ax, ay = [int(round(v)) for v in L['at']]
        u, v = x - ax, y - ay
        if 0 <= u < rw and 0 <= v < rh: out[ry + v, rx + u] = after[y, x]
        else: miss += 1
    if miss: print('  celbake: %d changed pixels had no layer' % miss)
    return Image.fromarray(out)
