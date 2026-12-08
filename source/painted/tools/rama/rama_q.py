# Rama's 3/4 cels: each painting's own nama says where its face's centre line and brow line are. The face marks
# (face-fit.json) were laid out from the standing 3/4 reference; on a cel whose nama sits elsewhere (the kneel-reach
# head is tilted down and turned a little more) every feature is shifted by how far the cel's nama tip is from the
# reference's nama tip mapped onto the cel. Brows are the reference's own brow strokes mapped the same way.
import copy
REF_NAMA_TIP = (400, 227)
# the nama's bottom tip in each cel's painting (cel px, read off the rest images)
NAMA_TIP = {'q': (205, 144), 'q.kneel': (256, 129), 'q.reach': (339.5, 158.5)}
# the head's roll in each cel, from its nama's axis against the reference's upright one (degrees, clockwise):
# the reach-down head leans toward the reaching hand
TILT = {'q': 0.0, 'q.kneel': 0.0, 'q.reach': 10.0}
# and its pitch: a head bowed down is shorter from the nama to the chin than the reference (tip to chin 158 ref px),
# so everything below the nama comes up by that ratio (the reach-down head: 0.84)
VSCALE = {'q.reach': 0.84}
# the reference's brows: centre line (ref px) and thickness at the inner end; near brow then far brow
REF_BROWS = [
    {'pts': [(382, 229), (376, 228), (364, 225.5), (352, 225), (340, 227), (328, 231.5), (316, 240)], 'w': 9.5},
    {'pts': [(415, 230.5), (421, 228.5), (427, 227), (433, 226), (439, 226.5), (446, 228.5)], 'w': 8.0},
]
def ref_map(fit):
    n0, n1, n2, n3 = fit['nose']; r0, r1, r2, r3 = fit['noseRef']
    sx, sy = (n2 - n0) / (r2 - r0), (n3 - n1) / (r3 - r1)
    return lambda x, y: (n0 + (x - r0) * sx, n1 + (y - r1) * sy), sx
def offset(k, fit):
    if k not in NAMA_TIP: return (0.0, 0.0)
    m, _ = ref_map(fit); mx, my = m(*REF_NAMA_TIP); tx, ty = NAMA_TIP[k]
    return (tx - mx, ty - my)
def adjusted(k, fit):
    """face marks for cel k, moved onto the cel's own nama, with the reference's brows"""
    if fit.get('view') != 'q' or k not in NAMA_TIP: return fit
    f = copy.deepcopy(fit); dx, dy = offset(k, fit)
    f['nose'] = [f['nose'][0] + dx, f['nose'][1] + dy, f['nose'][2] + dx, f['nose'][3] + dy]
    f['eyes'] = [[x + dx, y + dy] for x, y in f['eyes']]
    f['mouthPts'] = [[x + dx, y + dy] for x, y in f['mouthPts']]
    m, sx = ref_map(f)
    f['browStrokes'] = [{'pts': [[round(v, 2) for v in m(x, y)] for x, y in b['pts']], 'w': round(b['w'] * sx, 2)} for b in REF_BROWS]
    f['shift'] = [round(dx, 2), round(dy, 2)]
    vk = VSCALE.get(k, 1.0)
    if vk != 1.0:
        ty = NAMA_TIP[k][1]; V = lambda x, y: (x, ty + (y - ty) * vk)
        f['eyes'] = [list(V(*p)) for p in f['eyes']]
        f['mouthPts'] = [list(V(*p)) for p in f['mouthPts']]
        cy = (f['nose'][1] + f['nose'][3]) / 2; dyn = (ty + (cy - ty) * vk) - cy
        f['nose'] = [f['nose'][0], f['nose'][1] + dyn, f['nose'][2], f['nose'][3] + dyn]
        f['vk'] = vk
    th = TILT.get(k, 0.0)
    if th:
        R = rotator(NAMA_TIP[k], th)
        f['eyes'] = [list(R(*p)) for p in f['eyes']]
        f['mouthPts'] = [list(R(*p)) for p in f['mouthPts']]
        for b in f['browStrokes']: b['pts'] = [[round(v, 2) for v in R(*p)] for p in b['pts']]
        cx, cy = (f['nose'][0] + f['nose'][2]) / 2, (f['nose'][1] + f['nose'][3]) / 2; nx, ny = R(cx, cy)
        f['nose'] = [f['nose'][0] + nx - cx, f['nose'][1] + ny - cy, f['nose'][2] + nx - cx, f['nose'][3] + ny - cy]
        # the bridge line turns about the nose's centre with the head
        f['tilt'] = th; f['tiltAbout'] = [nx, ny]
    f['namaTip'] = list(NAMA_TIP[k])
    return f
def rotator(c, deg):
    import math
    t = math.radians(deg); co, si = math.cos(t), math.sin(t)
    return lambda x, y: (c[0] + (x - c[0]) * co - (y - c[1]) * si, c[1] + (x - c[0]) * si + (y - c[1]) * co)
