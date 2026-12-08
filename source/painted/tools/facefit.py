# facefit.py: place each painted head's brows, eyes, mouth and nose the way its reference face places them.
# The reference faces (pieces/<char>/<view>/*-face-ref-head-painted-face.png) are measured by hand below.
# For each head (reference and cel) the face's skin is flood-filled from a cheek seed: its box (hairline,
# chin, sides; or nose tip in profile) maps reference points onto the cel. Writes painted/rigs/face-fit.json.
import json, os, sys, numpy as np, cv2
from PIL import Image
ART = os.environ.get('ART_PIECES', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../../bhava/art/pieces'))
REF = {  # reference landmarks in the reference image's pixels
 'rama': {
  'front': dict(img='front/rama-front', seed=(345, 290), eyes=[(332.5, 255), (420, 255)], eyeW=[44, 44],
     brows=[[(355, 229), (302.5, 235)], [(400, 229), (452.5, 232)]], mouth=[(340, 331), (374, 330), (407.5, 331)], nose=(352, 272, 400, 318)),
  'q': dict(img='three-quarter/rama-3q', seed=(355, 290), eyes=[(357.5, 255), (425, 255)], eyeW=[44, 34],
     brows=[[(381, 225), (320, 235)], [(410, 230), (445, 225)]], mouth=[(362.5, 328), (392.5, 327.5), (417.5, 327)], nose=(376, 268, 424, 316)),
  'side': dict(img='side/rama-side', seed=(360, 290), eyes=[(372.5, 247.5)], eyeW=[30],
     brows=[[(397.5, 220), (342.5, 225)]], mouth=[(381, 324), (415, 325)], profile=True, tip=(435, 295), chin=(400, 377.5))},
 'sita': {
  'front': dict(img='front/sita-front', seed=(300, 240), eyes=[(287.5, 207.5), (382.5, 207.5)], eyeW=[50, 50],
     brows=[[(317.5, 167.5), (265, 172.5)], [(362.5, 167.5), (415, 172.5)]], mouth=[(302.5, 276), (339, 275), (377.5, 276)], nose=(313, 232, 365, 264)),
  'q': dict(img='three-quarter/sita-3q', seed=(330, 240), eyes=[(315, 207.5), (397.5, 207.5)], eyeW=[52, 40],
     brows=[[(347.5, 170), (292.5, 172.5)], [(390, 170), (422.5, 167.5)]], mouth=[(327.5, 278), (365, 277.5), (397.5, 277)], nose=(346, 227, 391, 264)),
  'side': dict(img='side/sita-side', seed=(400, 240), eyes=[(392.5, 210)], eyeW=[34],
     brows=[[(415, 167.5), (375, 170)]], mouth=[(397.5, 275), (430, 275)], profile=True, tip=(447.5, 245), chin=(400, 325))},
}
def face_box(rgb, seed, tol=16):
    h, w = rgb.shape[:2]; mask = np.zeros((h + 2, w + 2), np.uint8)
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB)
    cv2.floodFill(lab.copy(), mask, (int(seed[0]), int(seed[1])), 0, (tol, 6, 6), (tol, 6, 6), cv2.FLOODFILL_MASK_ONLY | 8)
    m = mask[1:-1, 1:-1] > 0
    m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8)) > 0
    ys, xs = np.where(m)
    return [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())], m
FEAT = {  # [x0, y0, x1, y1] in the reference image, around each painted feature
 ('rama', 'front'): {'eye0': [306, 236, 360, 272], 'eye1': [394, 236, 448, 272], 'brow0': [298, 218, 362, 244], 'brow1': [394, 218, 458, 244], 'mouth': [332, 314, 416, 346]},
 ('rama', 'q'): {'eye0': [332, 236, 386, 272], 'eye1': [404, 236, 446, 272], 'brow0': [312, 214, 390, 244], 'brow1': [402, 214, 452, 240], 'mouth': [354, 314, 426, 342]},
 ('rama', 'side'): {'eye0': [350, 230, 394, 264], 'brow0': [334, 208, 404, 234], 'mouth': [372, 312, 424, 338]},
 ('sita', 'front'): {'eye0': [256, 184, 320, 228], 'eye1': [350, 184, 414, 228], 'brow0': [256, 156, 328, 184], 'brow1': [352, 156, 424, 184], 'mouth': [296, 260, 384, 294]},
 ('sita', 'q'): {'eye0': [282, 184, 350, 230], 'eye1': [372, 186, 422, 228], 'brow0': [284, 156, 358, 184], 'brow1': [382, 156, 430, 182], 'mouth': [320, 260, 406, 296]},
 ('sita', 'side'): {'eye0': [368, 188, 414, 228], 'brow0': [368, 156, 424, 182], 'mouth': [388, 260, 438, 294]},
}
EYE_GROW = 1.12  # the eyes a touch bigger than the reference's
REF_BOX = {('sita', 'front'): [240, 135, 435, 327], ('sita', 'q'): [267, 145, 407, 327], ('sita', 'side'): [330, 140, 450, 325]}  # by hand: her skin runs into the neck
def ref_box(ch, v):
    if (ch, v) in REF_BOX: return REF_BOX[(ch, v)]
    R = REF[ch][v]; im = np.array(Image.open(f"{ART}/{ch}/{R['img']}-face-ref-head-painted-face.png").convert('RGB'))
    return face_box(im, R['seed'])[0]
def mapper(rb, cb, profile, d):
    if not profile:
        sx = (cb[2] - cb[0]) / (rb[2] - rb[0]); sy = (cb[3] - cb[1]) / (rb[3] - rb[1])
        return (lambda p: [round(cb[0] + (p[0] - rb[0]) * sx, 1), round(cb[1] + (p[1] - rb[1]) * sy, 1)]), sx
    s = (cb[3] - cb[1]) / (rb[3] - rb[1]); tip_r = rb[2]; tip_c = cb[2] if d > 0 else cb[0]
    return (lambda p: [round(tip_c - d * (tip_r - p[0]) * s, 1), round(cb[1] + (p[1] - rb[1]) * s, 1)]), s
if __name__ == '__main__':
    G = sys.argv[1]; rest = sys.argv[2]; out = {}
    for ch in ('rama', 'sita'):
        man = json.load(open(f'{G}/{ch}/manifest.json')); out[ch] = {}
        for k, c in man['cels'].items():
            F = c.get('face') or {}
            if not F.get('eyes') or F.get('none'): continue
            v = 'side' if F.get('profile') else ('front' if c.get('facing') == 'front' else 'q')
            R = REF[ch][v]; d = -1 if c.get('facing') == 'left' else 1
            rgba = np.array(Image.open(f'{rest}/{ch}-{k}.png').convert('RGBA')); rgb = rgba[..., :3].copy(); rgb[rgba[..., 3] < 128] = 255
            e = F['eyes']; u = F.get('u') or (abs(e[1][0] - e[0][0]) if len(e) > 1 else np.hypot(F['mouth'][0] - e[0][0], F['mouth'][1] - e[0][1]))
            ex = sum(p[0] for p in e) / len(e); ey = e[0][1]
            seed = (ex - d * 0.25 * u * (1 if v == 'side' else 0) - (0.3 * u if v != 'side' else 0), ey + 0.45 * u)
            cb, m = face_box(rgb, seed)
            if F.get('chin') and cb[3] > F['chin'][1] + 4: cb[3] = int(F['chin'][1] + 2)  # the skin ran on into the neck
            rb = ref_box(ch, v)
            M, s = mapper(rb, cb, v == 'side', d)
            if False and v == 'side' and F.get('noseTip') and F.get('chin'):  # (manifest nose tips are too rough)
                # profile: a similarity from the reference's nose tip and chin to the cel's (follows a tilted head)
                a0, b0 = np.array(R['tip'], float), np.array(R['chin'], float); a1, b1 = np.array(F['noseTip'], float), np.array(F['chin'], float)
                if d < 0: a0[0], b0[0] = -a0[0], -b0[0]
                r0, r1 = b0 - a0, b1 - a1; s = np.hypot(*r1) / np.hypot(*r0); th = np.arctan2(r1[1], r1[0]) - np.arctan2(r0[1], r0[0])
                c, sn = np.cos(th) * s, np.sin(th) * s
                def M(p, a0=a0, a1=a1, c=c, sn=sn, d=d):
                    q = np.array([p[0] * d, p[1]]) - a0; return [round(float(a1[0] + c * q[0] - sn * q[1]), 1), round(float(a1[1] + sn * q[0] + c * q[1]), 1)]
            o = {'view': v, 'box': cb, 'eyes': [M(p) for p in R['eyes']], 'eyeW': [round(w * s, 1) for w in R['eyeW']],
                 'brows': [[M(a), M(b)] for a, b in R['brows']], 'mouthPts': [M(p) for p in R['mouth']]}
            if v == 'side':  # a tilted head: slide the mouth (and eye) along their rows so the lips meet the profile's edge
                A = rgba[..., 3]
                def edge(x, y):
                    x, y = int(round(x)), int(round(y))
                    while 0 < x < A.shape[1] - 1 and A[y, x] < 128: x -= d
                    while 0 < x < A.shape[1] - 1 and A[y, x] >= 128: x += d
                    return x
                mp = o['mouthPts']; ex = edge(mp[1][0], mp[1][1]) - d * 2; sh = ex - mp[1][0]
                o['mouthPts'] = [[round(p[0] + sh, 1), p[1]] for p in mp]
                e0 = o['eyes'][0]; ee = edge(e0[0], e0[1]); want = ee - d * (R['tip'][0] - R['eyes'][0][0]) * s * 0.62
                if d * (e0[0] - want) > 0: dx = want - e0[0]; o['eyes'][0][0] = round(e0[0] + dx, 1); o['brows'][0] = [[round(a[0] + dx, 1), a[1]] for a in o['brows'][0]]
            if v == 'q':  # the far eye and brow sit a little in from the cheek's edge
                fi = 1 if d > 0 else 0; dx = (o['eyes'][1][0] - o['eyes'][0][0]) * 0.1 * (-d)
                o['eyes'][fi][0] = round(o['eyes'][fi][0] + dx, 1); o['brows'][fi] = [[round(a[0] + dx, 1), a[1]] for a in o['brows'][fi]]
            feats = {}
            for name, (x0, y0, x1, y1) in FEAT[(ch, v)].items():
                ps = [M((x0, y0)), M((x1, y0)), M((x0, y1)), M((x1, y1))]
                xs = [p[0] for p in ps]; ys = [p[1] for p in ps]; r = [min(xs), min(ys), max(xs), max(ys)]
                if v == 'side' and d < 0: pass
                if name.startswith('eye'):
                    cx, cy, hw, hh = (r[0] + r[2]) / 2, (r[1] + r[3]) / 2, (r[2] - r[0]) / 2 * EYE_GROW, (r[3] - r[1]) / 2 * EYE_GROW
                    r = [cx - hw, cy - hh, cx + hw, cy + hh]
                feats[name] = {'ref': [x0, y0, x1, y1], 'cel': [round(x, 1) for x in r]}
            o['feat'] = feats
            # the face's outline (skin with its holes filled), to keep the features off the hair
            mm = m.astype(np.uint8); cs, _ = cv2.findContours(mm, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
            if cs:
                cnt = max(cs, key=cv2.contourArea); hull = cv2.approxPolyDP(cnt, 1.2, True)[:, 0, :]
                o['clip'] = [[int(x), int(y)] for x, y in hull]
            if 'nose' in R: n = R['nose']; o['noseRef'] = list(n); o['nose'] = M((n[0], n[1])) + M((n[2], n[3]))
            out[ch][k] = o
    json.dump(out, open(sys.argv[3], 'w'), indent=1)
