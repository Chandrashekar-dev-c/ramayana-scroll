# 3/4 cels: the reference's nose-bridge line, from under the far brow down to the painted nose (which facebake.py
# bakes from y 268 of the reference), drawn as ink only (no skin taken from the reference, so no smear over the tilak).
# The far eye tucks in behind it, as in the reference. Points are the line's centre per row in reference pixels.
import numpy as np, cv2
from PIL import Image
REF = [(234, 414.5), (236, 413.1), (238, 411.8), (240, 410.4), (242, 409.5), (244, 408.9), (246, 408.4), (248, 408.6),
       (250, 408.9), (252, 408.5), (254, 409.2), (256, 409.8), (258, 409.3), (260, 409.1), (262, 409.6), (264, 410.3),
       (266, 410.7), (268, 411.3), (270, 412.0), (272, 412.7), (274, 413.2)]
def ref_to_cel(fit, x, y):
    n0, n1, n2, n3 = fit['nose']; r0, r1, r2, r3 = fit['noseRef']
    return n0 + (x - r0) * (n2 - n0) / (r2 - r0), n1 + (y - r1) * (n3 - n1) / (r3 - r1)
def bridge_pts(fit):
    pts = [ref_to_cel(fit, x, y) for y, x in REF]
    if fit.get('tilt'):
        from rama_q import rotator
        R = rotator(ref_to_cel(fit, 412, 270), fit['tilt'])  # about its foot, where it meets the painted nose; pts = [R(*p) for p in pts]
    return pts
def bridge_x(fit, y):
    """the bridge line's x in cel pixels at cel row y"""
    pts = bridge_pts(fit)
    return float(np.interp(y, [p[1] for p in pts], [p[0] for p in pts]))
def bridge(im, fit):
    a = np.array(im.convert('RGBA')).astype(np.float32); H, W = a.shape[:2]
    n0, n1, n2, n3 = fit['nose']
    # ink colour: the painted nose line's darkest pixels
    reg = a[int(n1):int(n3), int(n0):int(n2)]; L = reg[..., :3].mean(-1)
    ink = np.median(reg[..., :3][(L < np.percentile(L[reg[..., 3] > 200], 4)) & (reg[..., 3] > 200)], 0)
    # the cel outline ink (the far cheek line), which the reference's bridge line matches
    bx0, by0, bx1, by1 = fit['box']; ys = range(int(by0 + 0.3 * (by1 - by0)), int(by0 + 0.6 * (by1 - by0)))
    samp = []
    for y in ys:
        row = np.where((a[y, :, 3] > 200) & (a[y, :, :3].mean(-1) < 90))[0]; row = row[row > (n0 + n2) / 2]
        if len(row): samp.append(a[y, row.min(), :3])
    if len(samp) > 4: ink = np.median(np.array(samp), 0)
    # the white margin (defringe residue) between the far cheek's skin and its outline: skin from beside it
    for y in range(int(by0), int(by1)):
        row = np.where((a[y, :, 3] > 200) & (a[y, :, :3].mean(-1) < 120))[0]; row = row[row > n2 + 2]
        if not len(row): continue
        e = row.min()
        for x in range(e - 4, e):
            if a[y, x, :3].mean() > 226 or a[y, x, 3] < 250:
                ref = a[y, e - 9:e - 4]; ref = ref[ref[:, 3] > 250]
                if len(ref): a[y, x, :3] = np.median(ref[:, :3], 0) * (1 if a[y, x, :3].mean() > 150 else 0) + a[y, x, :3] * (0 if a[y, x, :3].mean() > 150 else 1); a[y, x, 3] = 255
    if fit.get('namaTip'):
        tx, ty = fit['namaTip']; L3 = a[..., :3].mean(-1); R_, G_, B_ = a[..., 0], a[..., 1], a[..., 2]
        y0, y1, x0, x1 = int(ty - 40), int(ty + 8), int(tx - 14), int(tx + 16)
        sub = a[y0:y1, x0:x1]; Ls = L3[y0:y1, x0:x1]
        pink = (sub[..., 0] - sub[..., 1] > 10) & (sub[..., 2] - sub[..., 1] > 4) & (Ls > 150)
        skin = (sub[..., 2] > sub[..., 0] + 6) & (Ls > 180) & (sub[..., 3] > 250)
        ys, xs = np.where(pink)
        for y, x in zip(ys, xs):
            w = skin[max(0, y - 3):y + 4, max(0, x - 5):x + 6]
            if w.sum() >= 3: sub[y, x, :3] = np.median(sub[max(0, y - 3):y + 4, max(0, x - 5):x + 6, :3][w], 0)
    S = 8; M = np.zeros((H * S, W * S), np.float32)
    pts = bridge_pts(fit)
    sx = (n2 - n0) / (fit['noseRef'][2] - fit['noseRef'][0])
    for i in range(len(pts) - 1):
        (xa, ya), (xb, yb) = pts[i], pts[i + 1]
        t = i / (len(pts) - 2)
        th = max(1, int(round(3.2 * sx * S * (0.35 + 0.65 * min(1, t * 3, (1 - t) * 6 + 0.5)))))
        cv2.line(M, (int(xa * S), int(ya * S)), (int(xb * S), int(yb * S)), 0.55 + 0.45 * min(1, t * 3), th, cv2.LINE_AA)
    M = cv2.resize(M, (W, H), interpolation=cv2.INTER_AREA)
    M = np.clip(M * 1.2, 0, 1.0) * (a[..., 3] > 200)
    a[..., :3] = a[..., :3] * (1 - M[..., None]) + ink * M[..., None]
    return Image.fromarray(a.round().clip(0, 255).astype(np.uint8), 'RGBA')
