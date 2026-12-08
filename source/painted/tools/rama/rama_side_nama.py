# Take the nama off Rama's side-view cels without painting over the forehead. On Rama's side cels the nama
# runs up the forehead right at its profile edge, so on each forehead row only the stretch from where the nama
# starts to the profile edge is touched: refilled with the skin of that same row (so the painting's shading
# carries on), and the profile line is drawn back along the edge in the painting's own outline ink.
# Hair, brows' area, the rest of the face and the cel's outline elsewhere are left exactly as painted.
import numpy as np, cv2
from PIL import Image
def unnama(im, fit, off=(0, 0), d=1):
    a = np.array(im.convert('RGBA')).astype(np.float32); H, W = a.shape[:2]; out = a.copy()
    bx0, by0, bx1, by1 = fit['box']; browY = max(max(p[1] for p in b) for b in fit['brows'])
    ox, oy = off
    A = a[..., 3]; R, G, B = a[..., 0], a[..., 1], a[..., 2]; lum = (R + G + B) / 3
    skin = (A > 200) & (B > R + 6) & (lum > 140)
    nama = (A > 30) & (((R > 110) & (R - B > 35)) | ((lum > 200) & (R >= B - 4)) | ((R - B > 15) & (lum > 150)))
    # the outline ink: the profile line under the brows
    xsI = []
    for y in range(int(browY + oy + 4), int(browY + oy + 30)):
        row = np.where(A[y] > 128)[0]
        if len(row):
            e = row.max() if d > 0 else row.min()
            for x in range(e - d * 3, e + d, d):
                if lum[y, x] < 110: xsI.append(a[y, x, :3])
    ink = np.median(np.array(xsI), 0) if len(xsI) > 4 else np.array([45, 32, 38], np.float32)
    y0, y1 = int(by0 - 20 + oy), int(browY + 14 + oy)
    xlo, xhi = int(bx0 + ox), int(bx1 + 12 + ox)
    touched = np.zeros((H, W), bool)
    for y in range(max(0, y0), min(H, y1)):
        seg = range(xlo, min(W, xhi))
        sil = [x for x in seg if A[y, x] > 100]
        if not sil: continue
        e = max(sil) if d > 0 else min(sil)
        nx = [x for x in seg if nama[y, x] and (e - x) * d >= 0 and abs(e - x) < (bx1 - bx0) * 0.35]
        if not nx: continue
        s = min(nx) if d > 0 else max(nx)
        # skin must lead into it from the face side (not hair)
        lead = [x for x in range(s - d * 8, s - d * 2, d) if 0 <= x < W and skin[y, x]]
        if len(lead) < 3: continue
        ref = a[y, [x for x in range(s - d * 14, s - d * 1, d) if 0 <= x < W and skin[y, x]], :3]
        col = np.median(ref, 0)
        xa, xb = sorted((s - d, e))
        for x in range(xa, xb + 1):
            out[y, x, :3] = col; out[y, x, 3] = 255; touched[y, x] = True
        # the profile line back along the edge: ~2 px of ink, a soft inner pixel
        for i, k in ((0, 1.0), (1, 1.0), (2, 0.45)):
            x = e - d * i
            out[y, x, :3] = ink * k + out[y, x, :3] * (1 - k)
    if not touched.any(): return im
    # leftover specks of the nama next to the refilled stretch (its tips into the hairline): skin from around them
    near = cv2.dilate(touched.astype(np.uint8), np.ones((11, 11), np.uint8)) > 0
    silc = cv2.morphologyEx((A > 100).astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))) > 0
    pinkish = (A > 10) & (R - B > 0) & (lum > 120)
    rest = near & ~touched & (nama | pinkish | (lum > 228) | (silc & (A < 250))) & silc
    rest[:max(0, y0 - 6)] = False
    if rest.any():
        ys, xs = np.where(rest)
        for y, x in zip(ys, xs):
            m = skin[max(0, y - 3):y + 4, max(0, x - 6):x + 7]
            if m.sum() >= 3: out[y, x, :3] = np.median(a[max(0, y - 3):y + 4, max(0, x - 6):x + 7, :3][m], 0); out[y, x, 3] = 255; touched[y, x] = True
    # a light blend on the refilled stretch only, so it carries the row shading without a seam
    sm = cv2.GaussianBlur(out[..., :3], (0, 0), 1.2)
    inner = touched & ~(cv2.dilate((~touched).astype(np.uint8) & (A < 100).astype(np.uint8), np.ones((7, 7), np.uint8)) > 0)
    out[..., :3] = np.where(inner[..., None], sm * 0.6 + out[..., :3] * 0.4, out[..., :3])
    # where the redrawn profile line meets the painted one below, the painting's white margin can peek out past
    # the ink: anything pale outside the outermost ink pixel of those rows goes
    tys = np.where(touched.any(1))[0]
    lumO = out[..., :3].mean(-1); prev = None
    for y in range(int(tys.max()) - 3, min(H, int(tys.max()) + 12)):
        inkx = [x for x in range(xlo, min(W, xhi)) if out[y, x, 3] > 128 and lumO[y, x] < 110]
        if not inkx: continue
        e = max(inkx) if d > 0 else min(inkx)
        if prev is not None and abs(prev - e) > 1:   # join the two lines where they step
            for x in range(min(prev, e), max(prev, e) + 1): out[y, x, :3] = ink; out[y, x, 3] = 255
            e = max(prev, e) if d > 0 else min(prev, e)
        prev = e
        for x in (range(e + 1, min(W, xhi + 4)) if d > 0 else range(max(0, xlo - 4), e)):
            if out[y, x, 3] > 0 and lumO[y, x] > 140: out[y, x, 3] = 0
    return Image.fromarray(out.round().clip(0, 255).astype(np.uint8), 'RGBA')
