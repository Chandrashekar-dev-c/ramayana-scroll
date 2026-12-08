# facesprites.py: the painted eyes, brows and mouth, cut from the reference faces for one cel.
# Each feature's skin is made see-through (alpha from how far each pixel is from the reference's skin colour),
# so the cel's own painted skin shows round it; the page's white outside the face is dropped.
import numpy as np, cv2
from PIL import Image
import facefit
ART = facefit.ART
_ref = {}
def ref_data(ch, v):
    if (ch, v) in _ref: return _ref[(ch, v)]
    R = facefit.REF[ch][v]
    rgb = np.array(Image.open(f"{ART}/{ch}/{R['img']}-face-ref-head-painted-face.png").convert('RGB'))
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    h, w = rgb.shape[:2]; mk = np.zeros((h + 2, w + 2), np.uint8)
    cv2.floodFill(rgb.copy(), mk, (2, 2), 0, (6, 6, 6), (6, 6, 6), cv2.FLOODFILL_MASK_ONLY | 8)
    bg = cv2.dilate(mk[1:-1, 1:-1], np.ones((3, 3), np.uint8), iterations=2) > 0
    sx, sy = R['seed']; skin = np.median(lab[sy - 4:sy + 5, sx - 4:sx + 5].reshape(-1, 3), 0)
    _ref[(ch, v)] = (rgb, lab, bg, skin)
    return _ref[(ch, v)]
def sprite(ch, v, rect, out_w, out_h, name='eye'):
    rgb, lab, bg, skin = ref_data(ch, v)
    x0, y0, x1, y1 = rect
    c = rgb[y0:y1, x0:x1].astype(np.float32); L = lab[y0:y1, x0:x1]
    kind = 'eye' if 'eye' in name else 'brow' if 'brow' in name else 'mouth'
    nb = ~bg[y0:y1, x0:x1]; bord = np.zeros_like(nb); bord[:2] = bord[-2:] = True; bord[:, :2] = bord[:, -2:] = True
    loc = np.median(L[bord & nb], 0) if (bord & nb).any() else skin  # the skin round this feature (shadowed near the eyes)
    dL = loc[0] - L[..., 0]; da = L[..., 1] - loc[1]
    cand = dL > ({'eye': 45, 'brow': 38, 'mouth': 18}[kind] if ch == 'rama' else (22 if kind != 'mouth' else 16))
    if kind == 'mouth': cand |= (da > 7) & (dL > 4)
    if kind == 'eye':  # the white of the eye: lighter than the skin and colourless
        chroma = np.hypot(L[..., 1] - 128, L[..., 2] - 128); sk_ch = np.hypot(skin[1] - 128, skin[2] - 128)
        cand |= (L[..., 0] > loc[0] + 18) & (chroma < 7)
    cand &= ~bg[y0:y1, x0:x1]
    n, lab_, st, _ = cv2.connectedComponentsWithStats(cand.astype(np.uint8), 8)
    h, w = cand.shape; keep = np.zeros_like(cand)
    cx0, cx1, cy0, cy1 = w * 0.25, w * 0.75, h * 0.2, h * 0.8
    for i in range(1, n):
        x, y, ww, hh, ar = st[i]
        if ar < 4: continue
        comp = lab_ == i; ys, xs = np.where(comp)
        if ((xs > cx0) & (xs < cx1) & (ys > cy0) & (ys < cy1)).any(): keep |= comp
    # fill what the outlines enclose (the eye's white and iris, the lips)
    keep = cv2.morphologyEx(keep.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    if kind == 'mouth':
        cs, _ = cv2.findContours(keep, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        m = np.zeros((h, w), np.uint8); cv2.drawContours(m, cs, -1, 1, -1)
    else:  # fill only small holes (a catch-light, a gap in the lash line), never a patch of skin
        m = keep.copy(); inv = (1 - keep).astype(np.uint8); n2, l2, st2, _ = cv2.connectedComponentsWithStats(inv, 4)
        for i in range(1, n2):
            x, y, ww, hh, ar = st2[i]
            if ar < 0.02 * h * w and x > 0 and y > 0 and x + ww < w and y + hh < h: m[l2 == i] = 1
    a = cv2.GaussianBlur(cv2.dilate(m.astype(np.float32), np.ones((3, 3), np.uint8)), (0, 0), 0.6)
    a *= ~bg[y0:y1, x0:x1]
    h, w = a.shape; yy, xx = np.mgrid[0:h, 0:w]; edge = np.minimum.reduce([xx + 1, yy + 1, w - xx, h - yy]).astype(np.float32)
    a *= np.clip(edge / 3, 0, 1)
    img = np.dstack([c, a[..., None] * 255]).clip(0, 255).astype(np.uint8)
    return Image.fromarray(img, 'RGBA').resize((max(2, out_w), max(2, out_h)), Image.LANCZOS)
def sheet(ch, fit, k=2.0):
    """all of a cel's feature sprites side by side; returns (image, {name: [sx, sy, sw, sh]})"""
    v = fit['view']; parts = []
    for name, f in fit['feat'].items():
        r = f['cel']; w, h = int(round((r[2] - r[0]) * k)), int(round((r[3] - r[1]) * k))
        parts.append((name, sprite(ch, v, f['ref'], w, h, name)))
    W = sum(p.width for _, p in parts) + 2 * len(parts) + 2; H = max(p.height for _, p in parts) + 4
    out = Image.new('RGBA', (W, H), (0, 0, 0, 0)); x = 2; where = {}
    for name, p in parts: out.paste(p, (x, 2)); where[name] = [x, 2, p.width, p.height]; x += p.width + 2
    return out, where
