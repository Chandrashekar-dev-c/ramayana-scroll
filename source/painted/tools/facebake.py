# facebake.py: paint into a cel's own image what the painted reference face has and the blank head lacks.
#  - nose (front, 3/4): cut from the reference face, its skin shifted to the cel's skin, feathered in
#  - nama on side views: the tilak painted on the side of Rama's head is taken out (inpainted with skin);
#    in profile the reference shows only a sliver of it at the brow's edge
import os, numpy as np, cv2
from PIL import Image
ART = os.environ.get('ART_PIECES', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../../bhava/art/pieces'))
REFIMG = {('rama', 'front'): 'front/rama-front', ('rama', 'q'): 'three-quarter/rama-3q', ('sita', 'front'): 'front/sita-front', ('sita', 'q'): 'three-quarter/sita-3q'}
def to_atlas(c, p):
    Ls = c.get('layers') or []
    L = next((L for L in Ls if L.get('bone') == 'head' and not L.get('mesh')), None)
    if L is None:
        L = next((L for L in Ls if not L.get('mesh') and L['at'][0] <= p[0] <= L['at'][0] + L['rect'][2] and L['at'][1] <= p[1] <= L['at'][1] + L['rect'][3]), None)
    if L is None: return p, None
    return (p[0] - L['at'][0] + L['rect'][0], p[1] - L['at'][1] + L['rect'][1]), L
def bake(im, ch, key, c, fit):
    a = np.array(im.convert('RGBA')).astype(np.float32)
    if fit.get('nose') and (ch, fit['view']) in REFIMG:
        ref = np.array(Image.open(f"{ART}/{ch}/{REFIMG[(ch, fit['view'])]}-face-ref-head-painted-face.png").convert('RGB')).astype(np.float32)
        rx0, ry0, rx1, ry1 = [int(round(v)) for v in fit['noseRef']]
        crop = ref[ry0:ry1, rx0:rx1]
        x0, y0, x1, y1 = fit['nose']; (ax, ay), L = to_atlas(c, (x0, y0)); w, h = int(round(x1 - x0)), int(round(y1 - y0))
        if w > 4 and h > 4:
            ax, ay = int(round(ax)), int(round(ay))
            crop = cv2.resize(crop, (w, h), interpolation=cv2.INTER_AREA)
            border = np.concatenate([crop[:2].reshape(-1, 3), crop[-2:].reshape(-1, 3), crop[:, :2].reshape(-1, 3), crop[:, -2:].reshape(-1, 3)])
            refSkin = np.median(border, 0)
            tgt = a[ay:ay + h, ax:ax + w, :3]; celSkin = np.median(tgt.reshape(-1, 3), 0)
            # keep the reference's shading, on the cel's skin: scale by the skin ratio (multiplicative), so dark lines stay dark
            col = np.clip(crop * (celSkin / np.maximum(refSkin, 1)), 0, 255)
            yy, xx = np.mgrid[0:h, 0:w]; e = ((xx - (w - 1) / 2) / (w / 2)) ** 2 + ((yy - (h - 1) / 2) / (h / 2)) ** 2
            m = np.clip((1 - e) / 0.45, 0, 1)[..., None] * (a[ay:ay + h, ax:ax + w, 3:4] / 255)
            a[ay:ay + h, ax:ax + w, :3] = tgt * (1 - m) + col * m
    # holes in the face's skin (the cutout keyed out the tilak's white, so the background shows through)
    # are closed; on Rama's side views whatever sits in the forehead (the nama) becomes skin
    bx0, by0, bx1, by1 = fit['box']; browY = max(max(p[1] for p in b) for b in fit['brows'])
    (sx, sy), L = to_atlas(c, ((bx0 + bx1) / 2, by0 + (browY - by0) * 0.75 + (by1 - by0) * 0.1))
    rgb = a[..., :3].copy(); rgb[a[..., 3] < 128] = 255; rgb = rgb.clip(0, 255).astype(np.uint8)
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB); H, W = lab.shape[:2]; mk = np.zeros((H + 2, W + 2), np.uint8)
    if 0 <= int(sx) < W and 0 <= int(sy) < H:
        cv2.floodFill(lab, mk, (int(sx), int(sy)), 0, (16, 6, 6), (16, 6, 6), cv2.FLOODFILL_MASK_ONLY | 8)
        face = mk[1:-1, 1:-1] > 0
        if face.sum() < (bx1 - bx0) * (by1 - by0) * 2:
            cs, _ = cv2.findContours(face.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
            filled = np.zeros_like(face, np.uint8); cv2.drawContours(filled, cs, -1, 1, -1); filled = filled > 0
            inner = cv2.erode(filled.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=2) > 0
            holes = inner & ~face
            (_, top), _ = to_atlas(c, (bx0, by0)); (_, bot), _ = to_atlas(c, (bx0, browY + 2))
            ys = np.arange(H)[:, None]
            nama = np.zeros_like(holes); a0 = a[..., 3].copy(); d = -1 if c.get('facing') == 'left' else 1
            if ch == 'rama' and fit['view'] == 'side':
                # the nama: red or white paint between the hairline and the brows, inside the face's own span on each row
                R, G, B = a[..., 0], a[..., 1], a[..., 2]; lum = (R + G + B) / 3
                paint = (a[..., 3] > 100) & (((R > 120) & (R - B > 35)) | ((lum > 205) & (np.abs(R - B) < 22)) | ((R - B > 15) & (lum > 150)))
                span = np.zeros_like(face)
                for y in range(max(0, int(top)), min(H, int(bot) + 1)):
                    xs = np.where(filled[y])[0]
                    if not len(xs): continue
                    # walk out from the face's edge to the silhouette's (through small see-through gaps)
                    x = int(xs.max() if d > 0 else xs.min()); miss = 0; last = x
                    while 0 < x < W - 1 and miss <= 4:
                        x += d
                        if a0[y, x] > 128: last = x; miss = 0
                        else: miss += 1
                    if d > 0: span[y, xs.min():last + 1] = True
                    else: span[y, last:xs.max() + 1] = True
                nama = (paint & span) | (span & (a[..., 3] < 250))
                a[..., 3][nama] = 255
            gap = inner & (a[..., 3] < 250)
            a[..., 3][gap] = 255
            fix = nama | (gap & ~face)
            if fix.any():
                sk = np.median(a[..., :3][face & inner], 0)
                fm = cv2.dilate(fix.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
                if not nama.any(): fm = fix  # only fill the see-through pixels with their surrounding paint
                soft = cv2.GaussianBlur(fm.astype(np.float32), (0, 0), 1.0)[..., None]
                if nama.any(): a[..., :3] = a[..., :3] * (1 - soft) + sk * soft
                else:
                    rgbf = np.ascontiguousarray(a[..., :3].clip(0, 255).astype(np.uint8))
                    a[..., :3] = cv2.inpaint(rgbf, fm.astype(np.uint8), 3, cv2.INPAINT_TELEA).astype(np.float32) * soft + a[..., :3] * (1 - soft)
    return Image.fromarray(a.round().clip(0, 255).astype(np.uint8), 'RGBA')
