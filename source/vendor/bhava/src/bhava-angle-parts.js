/*!
 * Drawings for the turned angles (3/4 = 'q', side, back), part by part.
 * Each part is drawn for its angle: a crown seen from the side shows its front gem on the
 * edge, a parted fringe becomes a cap with a hairline, a necklace from behind is just a
 * clasp. Head-space parts face +x; torso-space parts have the chest toward +x.
 */
import { el, clamp, lerp, approach } from './bhava.js';
import { PARTS, _geom } from './bhava-figure.js';
import { ANGLE_PARTS, defineAnglePart, torsoPath, torsoEdges, centreX, frontHalf, profFront, profBack, faceCX } from './bhava-angles.js';

const { capsule, smooth, ribbon, add, sub, mul, mix2, tp, norm, deg, f1, ln, hatch, chainPts } = _geom;
const NONE = { build() { return {}; } };
const P2 = (pts, w, h) => pts.map(([x, y]) => [x * w, y * h]);
const pathOf = (pts, w, h) => smooth(P2(pts, w, h), true);

/* ===================== hair (back) ===================== */
defineAnglePart('hairBack', 'shoulder', {
  build(fig, L, V) {
    const { w, h } = fig.H;
    let pts;
    if (V.name === 'side') pts = [[0.3, -0.98], [-0.45, -1.12], [-1.12, -0.6], [-1.18, 0.3], [-1.14, 1.0], [-1.02, 1.62], [-0.82, 1.84], [-0.62, 1.66], [-0.42, 1.86], [-0.2, 1.7], [-0.12, 1.1], [-0.28, 0.55], [-0.2, 0.15]];
    else if (V.name === 'q') pts = [[0.2, -1.0], [-0.6, -1.12], [-1.2, -0.5], [-1.24, 0.4], [-1.16, 1.1], [-1.04, 1.66], [-0.82, 1.86], [-0.56, 1.66], [-0.32, 1.88], [-0.06, 1.7], [0.2, 1.84], [0.3, 1.2], [0.36, 0.5], [0.3, 0]];
    else pts = [[-1.04, -0.3], [-1.16, 0.5], [-1.08, 1.3], [-1.0, 1.8], [-0.62, 1.64], [-0.32, 1.92], [0, 1.66], [0.32, 1.92], [0.62, 1.64], [1.0, 1.8], [1.08, 1.3], [1.16, 0.5], [1.04, -0.3], [0.7, -1.02], [0, -1.12], [-0.7, -1.02]];
    el('path', { d: pathOf(pts, w, h), fill: fig.pal.hair, ...ln(fig) }, L.headBack);
    if (V.name === 'back') {
      // strands seen from behind: a few long lines and a soft sheen
      el('path', { d: `M${f1(-0.5 * w)},${f1(-0.6 * h)} Q${f1(-0.6 * w)},${f1(0.6 * h)} ${f1(-0.55 * w)},${f1(1.6 * h)} M${f1(0.1 * w)},${f1(-0.7 * h)} Q${f1(0.15 * w)},${f1(0.6 * h)} ${f1(0.05 * w)},${f1(1.6 * h)} M${f1(0.6 * w)},${f1(-0.5 * h)} Q${f1(0.75 * w)},${f1(0.6 * h)} ${f1(0.66 * w)},${f1(1.55 * h)}`, fill: 'none', stroke: '#fff', 'stroke-opacity': 0.12, 'stroke-width': 1.4, 'stroke-linecap': 'round' }, L.headBack);
    }
    return {};
  },
});

/* ===================== hair (front / cap) ===================== */
defineAnglePart('hairFront', 'parted', {
  build(fig, L, V) {
    const { w, h } = fig.H, P = fig.pal;
    if (V.name === 'side') {
      // a cap from the forehead over the crown to the nape; the hairline sweeps behind the ear
      const d = pathOf([[0.66, -0.66], [0.6, -0.96], [0.05, -1.12], [-0.7, -0.96], [-1.06, -0.35], [-1.06, 0.18], [-0.9, 0.46], [-0.6, 0.42], [-0.42, -0.02], [-0.18, -0.32], [0.2, -0.5], [0.5, -0.56]], w, h);
      el('path', { d, fill: P.hair, ...ln(fig) }, L.headTop);
      el('path', { d: `M${f1(0.35 * w)},${f1(-0.86 * h)} Q${f1(-0.1 * w)},${f1(-1.0 * h)} ${f1(-0.55 * w)},${f1(-0.82 * h)}`, fill: 'none', stroke: '#fff', 'stroke-opacity': 0.2, 'stroke-width': 1.4, 'stroke-linecap': 'round' }, L.headTop);
    } else if (V.name === 'q') {
      const cx = faceCX(fig, V) / w;
      // the parting sits on the face's centre line; the far side wraps out of sight
      const d = pathOf([[0.9, -0.3], [0.84, -0.78], [0.3, -1.1], [-0.4, -1.08], [-0.98, -0.62], [-1.08, 0.0], [-1.02, 0.42], [-0.9, 0.46], [-0.86, 0.02], [-0.66, -0.36], [-0.42, -0.5], [cx - 0.42, -0.6], [cx - 0.08, -0.6], [cx, -0.5], [cx + 0.1, -0.6], [cx + 0.38, -0.58], [0.76, -0.4]], w, h);
      el('path', { d, fill: P.hair, ...ln(fig) }, L.headTop);
      el('path', { d: `M${f1(-0.6 * w)},${f1(-0.86 * h)} Q${f1(-0.2 * w)},${f1(-1.0 * h)} ${f1((cx - 0.1) * w)},${f1(-0.96 * h)}`, fill: 'none', stroke: '#fff', 'stroke-opacity': 0.2, 'stroke-width': 1.4, 'stroke-linecap': 'round' }, L.headTop);
    } else {
      // from behind the whole head is hair, down to the nape
      el('path', { d: `M${-w * 1.05},${h * 0.1} C${-w * 1.12},${-h * 1.12} ${w * 1.12},${-h * 1.12} ${w * 1.05},${h * 0.1} C${w * 1.0},${h * 0.5} ${w * 0.6},${h * 0.66} 0,${h * 0.68} C${-w * 0.6},${h * 0.66} ${-w * 1.0},${h * 0.5} ${-w * 1.05},${h * 0.1} Z`, fill: P.hair, ...ln(fig) }, L.headBack);
      el('path', { d: `M${f1(-0.55 * w)},${f1(-0.8 * h)} Q0,${f1(-1.0 * h)} ${f1(0.55 * w)},${f1(-0.8 * h)}`, fill: 'none', stroke: '#fff', 'stroke-opacity': 0.18, 'stroke-width': 1.4, 'stroke-linecap': 'round' }, L.headBack);
    }
    return {};
  },
});

/* ===================== crown ===================== */
defineAnglePart('headwear', 'mukuta', {
  build(fig, L, V) {
    const { w, h } = fig.H, P = fig.pal;
    const g = el('g', {}, L.headTop);
    // a round crown has the same tiers from every side; what changes is where the jewels are,
    // and in profile it leans back a touch with the head
    const ox = V.name === 'side' ? -0.06 * w : V.name === 'q' ? -0.04 * w : 0, wk = V.name === 'side' ? 0.96 : 1;
    if (V.name === 'side') g.setAttribute('transform', `rotate(-5 0 ${f1(-h * 0.6)})`);
    const X = (x) => f1(ox + x * w * wk), Y = (y) => f1(y * h);
    const d = `M${X(-0.98)},${Y(-0.6)} Q${X(0)},${Y(-0.8)} ${X(0.98)},${Y(-0.6)} L${X(0.86)},${Y(-1.0)} L${X(0.6)},${Y(-1.1)} L${X(0.5)},${Y(-1.5)} L${X(0.26)},${Y(-1.62)} L${X(0)},${Y(-2.25)} L${X(-0.26)},${Y(-1.62)} L${X(-0.5)},${Y(-1.5)} L${X(-0.6)},${Y(-1.1)} L${X(-0.86)},${Y(-1.0)} Z`;
    el('path', { d, fill: P.metal, ...ln(fig) }, g);
    el('path', { d, fill: hatch(fig), opacity: 0.6 }, g);
    el('path', { d: `M${X(-0.92)},${Y(-0.74)} Q${X(0)},${Y(-0.94)} ${X(0.92)},${Y(-0.74)} M${X(-0.56)},${Y(-1.2)} Q${X(0)},${Y(-1.34)} ${X(0.56)},${Y(-1.2)}`, fill: 'none', ...ln(fig, { 'stroke-width': 1.3 }) }, g);
    const gems = V.name === 'back' ? [] : V.name === 'q' ? [[faceCX(fig, V) / w + 0.1, -0.95, 0.16], [-0.35, -0.88, 0.09], [0.22, -1.45, 0.1]] : [[0.8, -0.86, 0.13], [0.1, -0.88, 0.1], [0.3, -1.45, 0.09]];
    gems.forEach(([x, y, r]) => el('circle', { cx: X(x), cy: Y(y), r: r * w, fill: P.gem, ...ln(fig, { 'stroke-width': 1 }) }, g));
    el('circle', { cx: X(0), cy: Y(-2.28), r: w * 0.1, fill: P.metal, ...ln(fig, { 'stroke-width': 1 }) }, g);
    // the hooks over the ears: both from the back, the near one in profile and 3/4
    const hooks = V.name === 'back' ? [-1, 1] : V.name === 'q' ? [-1] : [0];
    hooks.forEach((s) => { const x = V.name === 'side' ? -0.05 : s * 0.98; el('path', { d: `M${X(x)},${Y(-0.62)} q${f1(-w * 0.12)},${f1(h * 0.05)} ${f1(-w * 0.08)},${f1(h * 0.34)}`, fill: 'none', ...ln(fig, { stroke: P.metal, 'stroke-width': 2.4 }) }, g); });
    return {};
  },
});

/* ===================== ears ===================== */
defineAnglePart('ears', 'human', {
  build(fig, L, V) {
    const { w, h } = fig.H, P = fig.pal;
    if (V.name === 'back') {
      fig._earPts = [-1, 1].map((s) => { el('ellipse', { cx: s * w * 0.98, cy: h * 0.08, rx: w * 0.17, ry: h * 0.26, fill: P.skin, ...ln(fig) }, L.neck); return [s * w * 1.0, h * 0.28]; });
      return {};
    }
    const x = V.name === 'side' ? -0.1 * w : -0.7 * w;
    el('ellipse', { cx: x, cy: h * 0.1, rx: w * 0.19, ry: h * 0.26, fill: P.skin, ...ln(fig) }, L.head);
    el('path', { d: `M${f1(x + w * 0.06)},${f1(h * -0.04)} q${f1(-w * 0.12)},${f1(h * 0.12)} ${f1(-w * 0.02)},${f1(h * 0.26)}`, fill: 'none', stroke: P.skinShade, 'stroke-width': 1.2, 'stroke-linecap': 'round' }, L.head);
    fig._earPts = [[x, h * 0.33]];
    return {};
  },
});
defineAnglePart('face', 'human', NONE);
['almond', 'round', 'fierce'].forEach((e) => defineAnglePart('eyes', e, NONE));

/* ===================== face marks ===================== */
defineAnglePart('faceMark', 'vaishnava', {
  build(fig, L, V) {
    if (V.name === 'back') return {};
    const { w, h } = fig.H;
    if (V.name === 'side') {
      // seen edge-on: one white stroke along the brow, the red line just inside it
      el('path', { d: `M${f1(0.66 * w)},${f1(-0.64 * h)} Q${f1(0.84 * w)},${f1(-0.45 * h)} ${f1(0.86 * w)},${f1(-0.26 * h)}`, fill: 'none', stroke: '#fbf3e4', 'stroke-width': 2, 'stroke-linecap': 'round' }, L.faceOver);
      el('path', { d: `M${f1(0.7 * w)},${f1(-0.56 * h)} Q${f1(0.8 * w)},${f1(-0.44 * h)} ${f1(0.8 * w)},${f1(-0.3 * h)}`, fill: 'none', stroke: '#d62828', 'stroke-width': 1.8, 'stroke-linecap': 'round' }, L.faceOver);
      return {};
    }
    const cx = faceCX(fig, V);
    el('path', { d: `M${f1(cx - w * 0.12)},${f1(-h * 0.62)} L${f1(cx - w * 0.07)},${f1(-h * 0.24)} Q${f1(cx)},${f1(-h * 0.16)} ${f1(cx + w * 0.06)},${f1(-h * 0.24)} L${f1(cx + w * 0.1)},${f1(-h * 0.62)}`, fill: 'none', stroke: '#fbf3e4', 'stroke-width': 2, 'stroke-linecap': 'round' }, L.faceOver);
    el('path', { d: `M${f1(cx - w * 0.01)},${f1(-h * 0.58)} L${f1(cx - w * 0.01)},${f1(-h * 0.26)}`, stroke: '#d62828', 'stroke-width': 2, 'stroke-linecap': 'round' }, L.faceOver);
    return {};
  },
});

/* ===================== upper body ===================== */
defineAnglePart('upper', 'bare', {
  build(fig, L, V) {
    const B = fig.B, T = B.torso, P = fig.pal;
    if (V.name === 'back' || B.bust) return {};
    const c = centreX(B, V, 0.66), f = torsoEdges(B, V, 0.66)[0];
    // chest: in 3/4 the near pec is a full curve and the far one turns into the edge
    const d = V.name === 'side'
      ? `M${f1(f * 0.2)},${f1(-T * 0.69)} Q${f1(f * 0.7)},${f1(-T * 0.58)} ${f1(f - 1)},${f1(-T * 0.63)}`
      : `M${f1(c - B.chestW * 0.42)},${f1(-T * 0.67)} Q${f1(c - B.chestW * 0.2)},${f1(-T * 0.56)} ${f1(c - 2)},${f1(-T * 0.64)} M${f1(c + 2)},${f1(-T * 0.64)} Q${f1(c + (f - c) * 0.5)},${f1(-T * 0.57)} ${f1(f - 1)},${f1(-T * 0.63)} M${f1(c)},${f1(-T * 0.5)} L${f1(c)},${f1(-T * 0.37)}`;
    el('path', { d, fill: 'none', stroke: P.skinShade, 'stroke-width': 1.4, 'stroke-linecap': 'round', opacity: 0.8 }, L.torso);
    el('circle', { cx: centreX(B, V, 0.2) - (V.name === 'side' ? 3 : 0), cy: -T * 0.2, r: 1.2, fill: P.skinShade }, L.torso);
    return {};
  },
});

/* ===================== dhoti ===================== */
defineAnglePart('lower', 'dhoti', {
  build(fig, L, V) {
    const legs = [0, 1].map((i) => {
      const C = V.name === 'back' ? fig.pal : (i === V.near ? fig.pal : fig.palFar), g = L.lowerI[i];
      return { p: el('path', { fill: C.lower, ...ln(fig) }, g), h: el('path', { fill: hatch(fig) }, g), cuff: el('path', { fill: 'none', stroke: C.lowerTrim, 'stroke-width': 3, 'stroke-linecap': 'round' }, g), fold: el('path', { fill: 'none', stroke: fig.pal.line, 'stroke-opacity': 0.35, 'stroke-width': 1.1 }, g) };
    });
    const band = el('path', { fill: fig.pal.lower, ...ln(fig) }, L.lower), bandTrim = el('path', { fill: 'none', stroke: fig.pal.lowerTrim, 'stroke-width': 2.4 }, L.lower);
    const st = { legs, band, bandTrim };
    if (V.name !== 'back') { st.pleat = fig.chain(5, fig.B.thigh * 0.17, 0.35); st.pleat.stiff = 0.3; st.pleatP = el('path', { fill: fig.pal.lower, ...ln(fig, { stroke: fig.pal.lowerTrim, 'stroke-width': 2.2 }) }, L.lower); }
    return st;
  },
  update(fig, st, J, V) {
    const B = fig.B, T = B.torso, M = J.torsoM;
    const [eR, eL] = torsoEdges(B, V, 0.12, 1.08);
    st.legs.forEach((g, i) => {
      const K = J.K[i], A = J.A[i], Hp = J.Hp[i], C = mix2(K, A, 0.6);
      // the puffed leg of the dhoti: wide over the thigh, gathered at the calf
      const d = norm(sub(K, Hp)); let n = [d[1], -d[0]];
      const dk = norm(sub(A, K)); let nc = [dk[1], -dk[0]];
      const wA = tp(M, eR + 2, -T * 0.14), wB = tp(M, eL - 2, -T * 0.14);
      const pts = [wA, add(Hp, mul(n, B.legW * 1.05)), add(K, mul(n, B.legW * 1.1)), add(C, mul(nc, B.legW * 0.78)), add(C, mul(nc, -B.legW * 0.66)), add(K, mul(n, -B.legW * 0.95)), add(Hp, mul(n, -B.legW * 1.1)), wB];
      const dd = smooth(pts, true);
      g.p.setAttribute('d', dd); g.h.setAttribute('d', dd);
      const c0 = add(C, mul(nc, B.legW * 0.78)), c1 = add(C, mul(nc, -B.legW * 0.66));
      g.cuff.setAttribute('d', `M${f1(c0[0])},${f1(c0[1])} L${f1(c1[0])},${f1(c1[1])}`);
      const kk = add(K, mul(n, B.legW * 0.2));
      g.fold.setAttribute('d', `M${f1(lerp(wA[0], wB[0], 0.4))},${f1(wA[1] + 8)} Q${f1(kk[0])},${f1(kk[1] - 18)} ${f1(kk[0])},${f1(kk[1] + 6)}`);
    });
    const a = tp(M, eL - 2, -T * 0.18), b = tp(M, eR + 2, -T * 0.18), c = tp(M, eR + 2, -T * 0.07), d = tp(M, eL - 2, -T * 0.07);
    st.band.setAttribute('d', `M${f1(a[0])},${f1(a[1])} L${f1(b[0])},${f1(b[1])} L${f1(c[0])},${f1(c[1])} L${f1(d[0])},${f1(d[1])} Z`);
    st.bandTrim.setAttribute('d', `M${f1(d[0])},${f1(d[1])} L${f1(c[0])},${f1(c[1])}`);
    if (st.pleat) {
      // the front pleat hangs from the navel: on the edge in profile, on the centre line in 3/4
      const [ax, ay] = tp(M, centreX(B, V, 0.1) - (V.name === 'side' ? 2 : 0), -T * 0.1);
      fig.stepChain(st.pleat, ax, ay, { gravity: 1600, wind: 0.5 });
      st.pleatP.setAttribute('d', ribbon(chainPts(st.pleat), B.legW * 0.55, B.legW * 0.95, 0.8, J.t * 2));
    }
  },
});

/* ===================== drapes ===================== */
defineAnglePart('drape', 'angavastram', {
  build(fig, L, V) {
    const B = fig.B, T = B.torso, sw = B.shoulderW / 2, P = fig.pal;
    // the cloth lies over both shoulders; which end shows in front depends on the angle
    const band = el('path', { fill: 'none', stroke: P.drape, 'stroke-width': 8, 'stroke-linecap': 'round' }, V.name === 'back' ? L.torsoOver : L.backTorso);
    const layer = (i) => (V.name === 'back' ? L.frontDrape : i === V.near ? L.frontDrape : L.back);
    const ends = [0, 1].map((i) => ({ c: fig.chain(9, T * 0.115, 0.6), p: el('path', { fill: i === V.near || V.name === 'back' ? P.drape : fig.palFar.drape, ...ln(fig, { stroke: P.drapeTrim, 'stroke-width': 2 }) }, layer(i)), h: el('path', { fill: hatch(fig) }, layer(i)) }));
    return { band, ends };
  },
  update(fig, st, J, V) {
    const B = fig.B, T = B.torso, M = J.torsoM, [eR, eL] = torsoEdges(B, V, 0.97);
    const bd = V.name === 'back' ? [[-B.shoulderW * 0.28, -T + 3], [0, -T - 6], [B.shoulderW * 0.28, -T + 3]] : V.name === 'side' ? [[eL * 0.9, -T + 6], [eL * 0.2, -T - 5], [eR * 0.7, -T + 4]] : [[eL * 0.7, -T + 4], [eL * 0.1, -T - 6], [eR * 0.7, -T + 4]];
    st.band.setAttribute('d', `M${f1(bd[0][0])},${f1(bd[0][1])} Q${f1(bd[1][0])},${f1(bd[1][1])} ${f1(bd[2][0])},${f1(bd[2][1])}`);
    st.ends.forEach((e, i) => {
      // anchors: on each shoulder (q, back) or front and back of the near shoulder (side)
      let anc, push;
      if (V.name === 'side') { anc = i === V.near ? [eR * 0.6, -T + 4] : [eL * 0.8, -T + 6]; push = i === V.near ? 20 : -70; }
      else if (V.name === 'q') { const s = i === V.near ? -1 : 1; anc = [s < 0 ? eL * 0.55 : eR * 0.75, -T + 3]; push = s * 50; }
      else { const s = i === V.near ? 1 : -1; anc = [s * B.shoulderW * 0.3, -T + 3]; push = s * 70; }
      const [ax, ay] = tp(M, anc[0], anc[1]);
      fig.stepChain(e.c, ax, ay, { gravity: 850, push, wind: 1 });
      const d = ribbon(chainPts(e.c), B.armW * 0.75, B.armW * 1.15, 0.6, J.t * 2.4 + i);
      e.p.setAttribute('d', d); e.h.setAttribute('d', d);
    });
  },
});

/* ===================== quiver ===================== */
defineAnglePart('back', 'quiver', {
  build(fig, L, V) {
    const B = fig.B, T = B.torso, P = fig.pal, [eR, eL] = torsoEdges(B, V, 0.5);
    // on the back: fully seen from behind, half hidden in 3/4, along the back in profile
    const at = V.name === 'back' ? [B.shoulderW * 0.12, -T * 0.52, 24] : V.name === 'side' ? [eL - 2, -T * 0.5, -26] : [eL * 0.75, -T * 0.48, -22];
    const g = el('g', { transform: `translate(${f1(at[0])},${f1(at[1])}) rotate(${at[2]})` }, L.backTorso);
    const qh = T * 0.95;
    for (let i = 0; i < 4; i++) {
      const x = -6 + i * 4;
      el('line', { x1: x, y1: -qh * 0.3, x2: x + (i - 1.5) * 2, y2: -qh * 0.82, stroke: P.wood, 'stroke-width': 1.4 }, g);
      el('path', { d: `M${x + (i - 1.5) * 2},${-qh * 0.82} l-3,-8 l3,3 l3,-3 Z`, fill: '#f3ead8', ...ln(fig, { 'stroke-width': 0.8 }) }, g);
    }
    el('rect', { x: -9, y: -qh * 0.62, width: 18, height: qh, rx: 6, fill: P.wood, ...ln(fig) }, g);
    el('path', { d: `M-9,${-qh * 0.5} h18 M-9,${qh * 0.25} h18`, stroke: P.metal, 'stroke-width': 2.4 }, g);
    // the strap that holds it: across the chest (front-ish views) or the back
    const strap = V.name === 'back' ? `M${f1(-B.shoulderW * 0.3)},${f1(-T + 3)} L${f1(B.hipW * 0.4)},${f1(-T * 0.18)}` : V.name === 'side' ? `M${f1(eL * 0.5)},${f1(-T + 3)} Q${f1(eR * 0.4)},${f1(-T * 0.55)} ${f1(eR - 1)},${f1(-T * 0.3)}` : `M${f1(eR * 0.75)},${f1(-T + 3)} L${f1(eL * 0.6)},${f1(-T * 0.2)}`;
    el('path', { d: strap, fill: 'none', stroke: '#6b4220', 'stroke-width': 2.6, 'stroke-linecap': 'round' }, V.name === 'q' ? L.torsoOver : L.torsoOver);
    return {};
  },
});

/* ===================== props: the v1 drawings, held in the near or far hand ===================== */
['propR', 'propL'].forEach((slot) => {
  const i = slot === 'propR' ? 1 : 0;
  Object.keys(PARTS[slot] || {}).forEach((name) => {
    if (name === 'none') return;
    const impl = PARTS[slot][name];
    defineAnglePart(slot, name, {
      build(fig, L) { return impl.build(fig, { ...L, props: L.propI[i] }); },
      update(fig, st, J) { impl.update(fig, st, J); },
    });
  });
});

/* ===================== jewellery ===================== */
defineAnglePart('jewellery', 'necklace', {
  build(fig, L, V) {
    const B = fig.B, T = B.torso, P = fig.pal;
    if (V.name === 'back') { el('path', { d: `M${f1(-B.neckW * 0.6)},${f1(-T + 1)} Q0,${f1(-T + 4)} ${f1(B.neckW * 0.6)},${f1(-T + 1)}`, fill: 'none', stroke: P.metal, 'stroke-width': 2.4 }, L.torsoOver); return {}; }
    const c = centreX(B, V, 0.86), [eR, eL] = torsoEdges(B, V, 0.95);
    const a = V.name === 'side' ? [eL * 0.3, -T + 1] : [eL * 0.45, -T + 1], b = V.name === 'side' ? [eR * 0.55, -T + 1] : [eR * 0.6, -T + 1];
    const tip = [V.name === 'side' ? c - 2 : c, -T + 17];
    el('path', { d: `M${f1(a[0])},${f1(a[1])} Q${f1(tip[0] - (V.name === 'side' ? 6 : 0))},${f1(tip[1] + 2)} ${f1(b[0])},${f1(b[1])}`, fill: 'none', stroke: P.metal, 'stroke-width': 3 }, L.torsoOver);
    el('path', { d: `M${f1(a[0])},${f1(a[1] + 1)} Q${f1(tip[0] - (V.name === 'side' ? 8 : 0))},${f1(tip[1] + 15)} ${f1(b[0])},${f1(b[1] + 1)}`, fill: 'none', stroke: P.metal, 'stroke-width': 1.8, 'stroke-dasharray': '0.1 4', 'stroke-linecap': 'round' }, L.torsoOver);
    el('circle', { cx: tip[0], cy: tip[1], r: 3.4, fill: P.gem, ...ln(fig, { 'stroke-width': 1 }) }, L.torsoOver);
    return {};
  },
});
defineAnglePart('jewellery', 'sacredThread', {
  build(fig, L, V) {
    const B = fig.B, T = B.torso, [eR, eL] = torsoEdges(B, V, 0.95), [hR, hL] = torsoEdges(B, V, 0.1);
    const d = V.name === 'back' ? `M${f1(B.shoulderW * 0.36)},${f1(-T + 3)} Q${f1(-B.chestW * 0.1)},${f1(-T * 0.5)} ${f1(-B.hipW * 0.42)},${f1(-T * 0.1)}`
      : V.name === 'side' ? `M${f1(eL * 0.3)},${f1(-T + 2)} Q${f1(eR * 0.3)},${f1(-T * 0.5)} ${f1(hR - 2)},${f1(-T * 0.12)}`
        : `M${f1(eL * 0.55)},${f1(-T + 3)} Q${f1(centreX(B, V, 0.5))},${f1(-T * 0.5)} ${f1(hR - 2)},${f1(-T * 0.1)}`;
    el('path', { d, fill: 'none', stroke: '#f7efd8', 'stroke-width': 1.6 }, L.torsoOver);
    return {};
  },
});
function perLimb(kind) {
  return {
    build(fig, L, V) { return { b: [0, 1].map((i) => el('path', { fill: 'none', stroke: fig.pal.metal, 'stroke-width': kind === 'armlets' ? 3.4 : 2.2, 'stroke-linecap': 'round', 'stroke-dasharray': kind === 'anklets' ? '0.1 3' : null }, kind === 'anklets' ? L.legI[i] : L.armOverI[i])) }; },
    update(fig, st, J) {
      st.b.forEach((p, i) => {
        if (kind === 'anklets') { const a = add(J.A[i], [0, -4]), w = fig.B.legW * 0.4; p.setAttribute('d', `M${f1(a[0] - w)},${f1(a[1])} L${f1(a[0] + w)},${f1(a[1])}`); return; }
        const [P0, P1, ts, w] = kind === 'armlets' ? [J.S[i], J.E[i], [0.42], fig.B.armW * 0.55] : [J.E[i], J.W[i], [0.8, 0.9], fig.B.armW * 0.42];
        const d = norm(sub(P1, P0)), n = [-d[1], d[0]]; let s = '';
        ts.forEach((t) => { const c = mix2(P0, P1, t); s += `M${f1(c[0] + n[0] * w)},${f1(c[1] + n[1] * w)} L${f1(c[0] - n[0] * w)},${f1(c[1] - n[1] * w)} `; });
        p.setAttribute('d', s);
      });
    },
  };
}
['armlets', 'bangles', 'anklets'].forEach((k) => defineAnglePart('jewellery', k, perLimb(k)));
defineAnglePart('jewellery', 'earrings', {
  build(fig, L, V) {
    const pts = fig._earPts || [];
    return { e: pts.map((p) => ({ p, a: 0, v: 0, g: (() => { const g = el('g', {}, V.name === 'back' ? L.neck : L.head); el('circle', { cx: 0, cy: fig.H.w * 0.22, r: fig.H.w * 0.2, fill: 'none', stroke: fig.pal.metal, 'stroke-width': 2.2 }, g); return g; })() })) };
  },
  update(fig, st, J) {
    st.e.forEach((e) => {
      const acc = -e.a * 120 - e.v * 7 - fig.headVel * 2.2 - J.vx * 0.4;
      e.v += acc * J.dt; e.a = clamp(e.a + e.v * J.dt, -45, 45);
      e.g.setAttribute('transform', `translate(${f1(e.p[0])},${f1(e.p[1])}) rotate(${f1(e.a - J.headAng)})`);
    });
  },
});

/* ======================================================================
 * The rest of the v1 cast: Sita, Hanuman, Vishwamitra, Tataka, the fox
 * ==================================================================== */
const sideOf = (fig, V) => sideDepthA(fig.B);
function sideDepthA(B) { return { cd: B.chestW * 0.5 + B.bust * 3, wd: B.waistW * 0.55 + B.belly * 9, hd: B.hipW * 0.56 }; }
const clipTo = (fig, L, V, d, tag) => { const id = `${fig.uid}-${V.name}-${tag}`; const cp = el('clipPath', { id }, fig.stage.defs); el('path', { d }, cp); return `url(#${id})`; };
const viewHead = (fig, V) => fig.views[V.name].headD;

/* ----- hair: braid, long strands, wild strands ----- */
defineAnglePart('hairBack', 'braid', {
  build(fig, L, V) {
    const c = fig.chain(9, fig.B.headR * 0.5, 0.55);
    return { c, p: el('path', { fill: fig.pal.hair, ...ln(fig, { 'stroke-width': 1.4 }) }, L.back), tie: el('circle', { r: fig.B.headR * 0.18, fill: fig.pal.drape, ...ln(fig, { 'stroke-width': 1.2 }) }, L.back), marks: el('path', { fill: 'none', stroke: '#000', 'stroke-opacity': 0.3, 'stroke-width': 1.2 }, L.back) };
  },
  update(fig, st, J, V) {
    const { w, h } = fig.H, R_ = fig.B.headR;
    const at = V.name === 'side' ? [-0.85 * w, 0.25 * h] : V.name === 'q' ? [-0.8 * w, 0.3 * h] : [0, 0.45 * h];
    const [ax, ay] = tp(J.headM, at[0], at[1]);
    fig.stepChain(st.c, ax, ay, { gravity: 1100, push: V.name === 'back' ? 0 : -60 });
    const pts = chainPts(st.c);
    st.p.setAttribute('d', ribbon(pts, R_ * 0.62, R_ * 0.3));
    let m = '';
    for (let i = 1; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], n = norm([-(b[1] - a[1]), b[0] - a[0]]); m += `M${f1(a[0] - n[0] * R_ * 0.2)},${f1(a[1] - n[1] * R_ * 0.2)} L${f1(a[0] + n[0] * R_ * 0.22)},${f1(a[1] + n[1] * R_ * 0.22 + 3)} `; }
    st.marks.setAttribute('d', m);
    const e = pts[pts.length - 1]; st.tie.setAttribute('cx', e[0]); st.tie.setAttribute('cy', e[1]);
  },
});
function strandHairA(count, { spread = 0.9, lenK = 1, wK = 1, gravity = 900, push = 0, wave = 0, volume = 0 }) {
  // anchors sit on the part of the skull this angle shows from behind: the back arc in profile,
  // the back-left arc in 3/4, all the way round from the back
  const arcs = { side: [250, 140], q: [265, 120], back: [200, -20] };
  return {
    build(fig, L, V) {
      const { w, h } = fig.H;
      if (volume) {
        const cx = V.name === 'side' ? -0.35 : V.name === 'q' ? -0.25 : 0;
        el('ellipse', { cx: cx * w, cy: -h * 0.12, rx: w * (1.12 + volume * (V.name === 'side' ? 0.6 : 1)), ry: h * (1.0 + volume * 0.6), fill: fig.pal.hair, ...ln(fig) }, L.headBack);
      }
      const [a0, a1] = arcs[V.name];
      const strands = [];
      for (let i = 0; i < count; i++) {
        const a = ((a0 + ((a1 - a0) * i) / Math.max(1, count - 1)) * Math.PI) / 180;
        const seg = fig.B.headR * 0.45 * lenK * (0.85 + ((i * 37) % 10) / 28);
        const c = fig.chain(8, seg, 0.55);
        const side = V.name === 'back' ? (Math.sign(Math.cos(a)) || (i % 2 ? 1 : -1)) : -1;
        strands.push({ c, ax: Math.cos(a) * w * spread, ay: Math.sin(a) * h * spread * 0.9 + h * 0.15, side, path: el('path', { fill: fig.pal.hair, ...ln(fig, { 'stroke-width': 1.3 }) }, L.back), ph: i * 1.7 });
      }
      return { strands };
    },
    update(fig, st, J, V) {
      const wR = fig.B.headR * 0.62 * wK;
      st.strands.forEach((s) => {
        const [ax, ay] = tp(J.headM, s.ax, s.ay);
        // in the turned views the hair streams backward; from behind it fans out to both sides
        fig.stepChain(s.c, ax, ay, { gravity, push: (V.name === 'back' ? push * s.side : -Math.abs(push) * 1.1 - 30), wind: push ? 0.7 : 0.25 });
        s.path.setAttribute('d', ribbon(chainPts(s.c), wR, wR * 0.18, wave, J.t * 3 + s.ph));
      });
    },
  };
}
defineAnglePart('hairBack', 'long', strandHairA(5, { spread: 0.75, lenK: 1.05, gravity: 950, wave: 0.6 }));
defineAnglePart('hairBack', 'wild', strandHairA(11, { spread: 0.95, lenK: 1.25, wK: 1.15, gravity: 320, push: 380, wave: 2.5, volume: 0.35 }));

/* ----- hair caps: fur, receding ----- */
defineAnglePart('hairFront', 'fur', {
  build(fig, L, V) {
    const { w, h } = fig.H;
    let d;
    if (V.name === 'back') {
      // the whole back of the head is fur, with a ragged edge at the nape
      d = `M${f1(-w * 1.14)},${f1(h * 0.1)}`;
      for (let i = 0; i <= 14; i++) { const a = Math.PI * (1.0 + i / 14), r = i % 2 ? 1.12 : 1.22; d += ` L${f1(Math.cos(a) * w * r)},${f1(Math.sin(a) * h * r * 0.95)}`; }
      for (let i = 0; i <= 8; i++) { const x = w * 1.1 - (i * w * 2.2) / 8; d += ` L${f1(x)},${f1(h * (i % 2 ? 0.72 : 0.6))}`; }
      el('path', { d: d + ' Z', fill: fig.pal.hair, ...ln(fig) }, L.headBack);
      return {};
    }
    // a ragged cap from the brow over the crown to the back of the skull
    const [a0, a1] = V.name === 'side' ? [-62, -200] : [-48, -215];
    const N = 14, outer = [], inner = [];
    for (let i = 0; i <= N; i++) { const a = ((a0 + ((a1 - a0) * i) / N) * Math.PI) / 180, r = i % 2 ? 1.1 : 1.22; outer.push([Math.cos(a) * w * r, Math.sin(a) * h * r * 0.95]); }
    const innerPts = V.name === 'side' ? [[-0.9, 0.45], [-0.55, 0.15], [-0.2, -0.3], [0.2, -0.5], [0.5, -0.62]] : [[-0.95, 0.5], [-0.75, 0.1], [-0.4, -0.38], [0.1, -0.52], [0.55, -0.58]];
    d = 'M' + outer.map((p) => `${f1(p[0])},${f1(p[1])}`).join(' L') + ' ' + innerPts.map(([x, y]) => `L${f1(x * w)},${f1(y * h)}`).join(' ') + ' Z';
    el('path', { d, fill: fig.pal.hair, ...ln(fig) }, L.headTop);
    return {};
  },
});
defineAnglePart('hairFront', 'receding', {
  build(fig, L, V) {
    const { w, h } = fig.H;
    // bald on top: hair only round the back of the head, from above the ear to the nape
    const pts = V.name === 'side' ? [[-0.25, -0.55], [-0.75, -0.72], [-1.1, -0.3], [-1.08, 0.2], [-0.92, 0.55], [-0.6, 0.58], [-0.48, 0.25], [-0.5, -0.1], [-0.3, -0.38]]
      : V.name === 'q' ? [[-0.5, -0.66], [-0.92, -0.62], [-1.1, -0.1], [-1.04, 0.4], [-0.86, 0.6], [-0.82, 0.2], [-0.66, -0.25]]
        : [[-1.06, -0.45], [-1.12, 0.2], [-0.8, 0.62], [0, 0.72], [0.8, 0.62], [1.12, 0.2], [1.06, -0.45], [0.6, -0.62], [0, -0.66], [-0.6, -0.62]];
    el('path', { d: pathOf(pts, w, h), fill: fig.pal.hair, ...ln(fig) }, V.name === 'back' ? L.headBack : L.headTop);
    return {};
  },
});

/* ----- headwear: tiara, jata ----- */
defineAnglePart('headwear', 'tiara', {
  build(fig, L, V) {
    const { w, h } = fig.H, P = fig.pal;
    if (V.name === 'back') { el('path', { d: `M${f1(-w * 1.0)},${f1(-h * 0.45)} Q0,${f1(-h * 0.7)} ${f1(w * 1.0)},${f1(-h * 0.45)}`, fill: 'none', ...ln(fig, { stroke: P.metal, 'stroke-width': 3 }) }, L.headTop); return {}; }
    const front = V.name === 'side' ? 0.8 * w : faceCX(fig, V);
    const d = V.name === 'side' ? `M${f1(front)},${f1(-h * 0.66)} Q${f1(-0.1 * w)},${f1(-h * 0.98)} ${f1(-0.95 * w)},${f1(-h * 0.42)}` : `M${f1(0.88 * w)},${f1(-h * 0.5)} Q${f1(front)},${f1(-h * 0.92)} ${f1(-0.98 * w)},${f1(-h * 0.5)}`;
    el('path', { d, fill: 'none', ...ln(fig, { stroke: P.metal, 'stroke-width': 3 }) }, L.headTop);
    const py = V.name === 'side' ? -h * 0.7 : -h * 0.8;
    el('path', { d: `M${f1(front - w * 0.1)},${f1(py)} L${f1(front)},${f1(py - h * 0.24)} L${f1(front + w * 0.08)},${f1(py)} Z`, fill: P.metal, ...ln(fig, { 'stroke-width': 1 }) }, L.headTop);
    el('circle', { cx: front, cy: py + h * 0.13, r: w * 0.08, fill: P.gem }, L.headTop);
    return {};
  },
});
defineAnglePart('headwear', 'jata', {
  build(fig, L, V) {
    const { w, h } = fig.H, ox = V.name === 'side' ? -0.18 : V.name === 'q' ? -0.08 : 0;
    const g = el('g', {}, L.headTop);
    el('ellipse', { cx: ox * w, cy: -h * 1.15, rx: w * 0.5, ry: h * 0.42, fill: fig.pal.hair, ...ln(fig) }, g);
    el('ellipse', { cx: (ox - 0.05) * w, cy: -h * 1.5, rx: w * 0.32, ry: h * 0.26, fill: fig.pal.hair, ...ln(fig) }, g);
    el('path', { d: `M${f1((ox - 0.45) * w)},${f1(-h * 1.05)} q${f1(w * 0.45)},${f1(-h * 0.2)} ${f1(w * 0.9)},0 M${f1((ox - 0.33) * w)},${f1(-h * 1.4)} q${f1(w * 0.3)},${f1(-h * 0.12)} ${f1(w * 0.6)},0`, fill: 'none', stroke: fig.pal.line, 'stroke-opacity': 0.4, 'stroke-width': 1.2 }, g);
    el('path', { d: `M${f1((ox - 0.42) * w)},${f1(-h * 0.95)} Q${f1(ox * w)},${f1(-h * 0.88)} ${f1((ox + 0.42) * w)},${f1(-h * 0.95)}`, fill: 'none', ...ln(fig, { stroke: '#8a5a2b', 'stroke-width': 2.6 }) }, g);
    return {};
  },
});

/* ----- face marks: bindi, tripundra ----- */
defineAnglePart('faceMark', 'bindi', {
  build(fig, L, V) {
    if (V.name === 'back') return {};
    const { w, h } = fig.H, x = V.name === 'side' ? 0.84 * w : faceCX(fig, V);
    el('circle', { cx: x, cy: -h * 0.36, r: w * (V.name === 'side' ? 0.06 : 0.08), fill: fig.pal.gem }, L.faceOver);
    return {};
  },
});
defineAnglePart('faceMark', 'tripundra', {
  build(fig, L, V) {
    if (V.name === 'back') return {};
    const { w, h } = fig.H;
    if (V.name === 'side') {
      [-0.5, -0.42, -0.34].forEach((y) => el('path', { d: `M${f1(0.42 * w)},${f1(h * y)} Q${f1(0.65 * w)},${f1(h * (y - 0.03))} ${f1(0.87 * w)},${f1(h * y)}`, fill: 'none', stroke: '#f3eee4', 'stroke-width': 1.6, 'stroke-linecap': 'round' }, L.faceOver));
      el('circle', { cx: 0.84 * w, cy: -h * 0.42, r: w * 0.05, fill: '#d62828' }, L.faceOver);
      return {};
    }
    const cx = faceCX(fig, V);
    [-0.5, -0.42, -0.34].forEach((y) => el('path', { d: `M${f1(cx - w * 0.62)},${f1(h * y)} Q${f1(cx)},${f1(h * (y - 0.04))} ${f1(cx + w * 0.4)},${f1(h * y)}`, fill: 'none', stroke: '#f3eee4', 'stroke-width': 1.6, 'stroke-linecap': 'round' }, L.faceOver));
    el('circle', { cx, cy: -h * 0.42, r: w * 0.06, fill: '#d62828' }, L.faceOver);
    return {};
  },
});

/* ----- beard ----- */
function moustacheA(fig, L, V) {
  const { w, h } = fig.H, y = fig.F.mouthY - h * 0.1;
  if (V.name === 'side') {
    el('path', { d: `M${f1(0.92 * w)},${f1(y - h * 0.05)} C${f1(0.8 * w)},${f1(y - h * 0.1)} ${f1(0.55 * w)},${f1(y - h * 0.02)} ${f1(0.45 * w)},${f1(y + h * 0.16)} C${f1(0.6 * w)},${f1(y + h * 0.06)} ${f1(0.78 * w)},${f1(y + h * 0.05)} ${f1(0.92 * w)},${f1(y + h * 0.04)} Z`, fill: fig.pal.hair, ...ln(fig, { 'stroke-width': 1.2 }) }, L.faceOver);
    return;
  }
  const cx = faceCX(fig, V) + w * 0.04, k = 0.85;
  el('path', { d: `M${f1(cx)},${f1(y - h * 0.06)} C${f1(cx - w * 0.2 * k)},${f1(y - h * 0.12)} ${f1(cx - w * 0.42 * k)},${f1(y - h * 0.02)} ${f1(cx - w * 0.5 * k)},${f1(y + h * 0.14)} C${f1(cx - w * 0.32 * k)},${f1(y + h * 0.04)} ${f1(cx - w * 0.15 * k)},${f1(y + h * 0.04)} ${f1(cx)},${f1(y + h * 0.02)} C${f1(cx + w * 0.12)},${f1(y + h * 0.04)} ${f1(cx + w * 0.26)},${f1(y + h * 0.04)} ${f1(cx + w * 0.36)},${f1(y + h * 0.12)} C${f1(cx + w * 0.3)},${f1(y - h * 0.02)} ${f1(cx + w * 0.15)},${f1(y - h * 0.12)} ${f1(cx)},${f1(y - h * 0.06)} Z`, fill: fig.pal.hair, ...ln(fig, { 'stroke-width': 1.2 }) }, L.faceOver);
}
defineAnglePart('facialHair', 'moustache', { build(fig, L, V) { if (V.name !== 'back') moustacheA(fig, L, V); return {}; } });
defineAnglePart('facialHair', 'longbeard', {
  build(fig, L, V) {
    const { w, h } = fig.H;
    const g = el('g', {}, V.name === 'back' ? L.neck : L.faceUnder);
    let pts, strands;
    if (V.name === 'side') {
      // hangs from the jaw and chin, its front edge under the lips, tip pointing down and a little forward
      pts = [[-0.2, 0.2], [0.15, 0.5], [0.55, 0.58], [0.92, 0.66], [0.95, 1.0], [0.8, 1.55], [0.55, 2.1], [0.32, 2.55], [0.2, 2.15], [0.02, 1.55], [-0.18, 0.95]];
      strands = `M${f1(0.5 * w)},${f1(0.9 * h)} Q${f1(0.45 * w)},${f1(1.6 * h)} ${f1(0.35 * w)},${f1(2.15 * h)} M${f1(0.15 * w)},${f1(0.85 * h)} Q${f1(0.15 * w)},${f1(1.4 * h)} ${f1(0.22 * w)},${f1(1.9 * h)}`;
    } else if (V.name === 'q') {
      const c = faceCX(fig, V) / w;
      pts = [[-0.7, 0.0], [-0.72, 0.9], [c - 0.55, 1.75], [c - 0.05, 2.5], [c + 0.08, 2.2], [c + 0.2, 2.45], [c + 0.55, 1.75], [0.88, 0.9], [0.9, 0.1], [c + 0.35, 0.5], [c, 0.47], [c - 0.45, 0.5]];
      strands = `M${f1((c - 0.4) * w)},${f1(0.9 * h)} Q${f1((c - 0.3) * w)},${f1(1.6 * h)} ${f1((c - 0.05) * w)},${f1(2.1 * h)} M${f1((c + 0.35) * w)},${f1(0.9 * h)} Q${f1((c + 0.25) * w)},${f1(1.5 * h)} ${f1((c + 0.08) * w)},${f1(2.0 * h)}`;
    } else {
      // from behind only the beard's edges show past the jaw
      pts = [[-0.75, 0.4], [-0.82, 1.0], [-0.55, 1.6], [-0.2, 2.1], [0, 2.3], [0.2, 2.1], [0.55, 1.6], [0.82, 1.0], [0.75, 0.4], [0, 0.5]];
      strands = '';
    }
    el('path', { d: pathOf(pts, w, h), fill: fig.pal.hair, ...ln(fig) }, g);
    if (strands) el('path', { d: strands, fill: 'none', stroke: fig.pal.line, 'stroke-opacity': 0.35, 'stroke-width': 1.1 }, g);
    if (V.name !== 'back') moustacheA(fig, L, V);
    return { g };
  },
  update(fig, st, J, V) { st.g.setAttribute('transform', `rotate(${f1(clamp(-fig.headVel * 0.04, -8, 8))} ${f1(V.name === 'side' ? 0.3 * fig.H.w : 0)} ${f1(fig.H.h * 0.5)})`); },
});

/* ----- ears & muzzles for monkey and animal faces ----- */
defineAnglePart('ears', 'monkey', {
  build(fig, L, V) {
    const { w, h } = fig.H, P = fig.pal;
    const ears = V.name === 'side' ? [[-0.22, -0.02, L.head, P]] : V.name === 'q' ? [[-0.98, -0.02, L.neck, P], [0.88, -0.1, L.neck, fig.palFar]] : [[-1.05, -0.02, L.neck, P], [1.05, -0.02, L.neck, P]];
    fig._earPts = [];
    ears.forEach(([x, y, layer, C]) => { el('circle', { cx: x * w, cy: y * h, r: w * 0.34, fill: C.hair, ...ln(fig) }, layer); el('circle', { cx: x * w, cy: y * h, r: w * 0.19, fill: C.muzzle }, layer); fig._earPts.push([x * w, h * 0.3]); });
    if (V.name === 'q') fig._earPts = fig._earPts.slice(0, 1);
    return {};
  },
});
defineAnglePart('ears', 'animal', {
  build(fig, L, V) {
    const { w, h } = fig.H, P = fig.pal;
    const ear = (x, k, C, inner) => {
      el('path', { d: `M${f1((x - 0.22 * k) * w)},${f1(-h * 0.8)} L${f1((x + 0.08 * k) * w)},${f1(-h * 1.6)} L${f1((x + 0.32 * k) * w)},${f1(-h * 0.5)} Z`, fill: C.hair, ...ln(fig) }, L.neck);
      if (inner) el('path', { d: `M${f1((x - 0.08 * k) * w)},${f1(-h * 0.82)} L${f1((x + 0.07 * k) * w)},${f1(-h * 1.36)} L${f1((x + 0.2 * k) * w)},${f1(-h * 0.62)} Z`, fill: C.muzzle }, L.neck);
    };
    if (V.name === 'side') { ear(-0.42, 1, fig.palFar, false); ear(-0.12, 1, P, true); }
    else if (V.name === 'q') { ear(0.42, 0.8, fig.palFar, true); ear(-0.52, 1, P, true); }
    else { ear(-0.55, -1, P, false); ear(0.55, 1, P, false); }
    fig._earPts = [];
    return {};
  },
});
defineAnglePart('face', 'monkey', {
  build(fig, L, V) {
    if (V.name === 'back') return {};
    const { w, h } = fig.H;
    // the pale face: round the eyes and over the whole muzzle, cut to this angle's head outline
    const pts = V.name === 'side' ? [[0.15, -0.5], [1.0, -0.62], [1.45, 0.3], [1.35, 1.15], [0.35, 1.15], [0.12, 0.55], [0.2, -0.05]]
      : (() => { const c = faceCX(fig, V) / w; return [[c - 0.72, -0.05], [c - 0.62, -0.5], [c - 0.12, -0.55], [c + 0.05, -0.32], [c + 0.25, -0.55], [1.2, -0.5], [1.3, 0.5], [1.1, 1.1], [c - 0.2, 1.1], [c - 0.7, 0.4]]; })();
    el('path', { d: pathOf(pts, w, h), fill: fig.pal.muzzle, ...ln(fig, { 'stroke-width': 1.4 }), 'clip-path': clipTo(fig, L, V, viewHead(fig, V), 'muzzle') }, L.faceUnder);
    return {};
  },
});
defineAnglePart('face', 'animal', {
  build(fig, L, V) {
    if (V.name === 'back') return {};
    const { w, h } = fig.H;
    const pts = V.name === 'side' ? [[0.1, 0.4], [0.9, 0.3], [1.75, 0.42], [1.75, 1.2], [0.05, 1.2], [-0.05, 0.7]] : [[-0.1, 0.45], [0.6, 0.18], [1.4, 0.3], [1.4, 1.2], [-0.2, 1.2], [-0.35, 0.75]];
    el('path', { d: pathOf(pts, w, h), fill: fig.pal.muzzle, ...ln(fig, { 'stroke-width': 1.4 }), 'clip-path': clipTo(fig, L, V, viewHead(fig, V), 'muzzle') }, L.faceUnder);
    return {};
  },
});
['fangs', 'tusks'].forEach((k) => defineAnglePart('mouthExtra', k, NONE));

/* ----- clothes: blouse, shirt ----- */
function sleevesA(fig, L, V, kind) {
  return { kind, s: [0, 1].map((i) => el('path', { fill: (V.name === 'back' || i === V.near ? fig.pal : fig.palFar).upper, ...ln(fig) }, L.armOverI[i])) };
}
function updSleevesA(fig, st, J) {
  const B = fig.B;
  st.s.forEach((p, i) => {
    if (st.kind === 'short') p.setAttribute('d', capsule(J.S[i], mix2(J.S[i], J.E[i], 0.34), B.armW * 1.18, B.armW * 1.12, 1));
    else if (st.kind === 'long') p.setAttribute('d', capsule(J.S[i], J.E[i], B.armW * 1.3, B.armW * 1.15) + capsule(J.E[i], mix2(J.E[i], J.W[i], 0.92), B.armW * 1.15, B.armW * 1.0));
  });
}
defineAnglePart('upper', 'blouse', {
  build(fig, L, V) {
    const B = fig.B, T = B.torso, P = fig.pal, d = torsoPath(B, V, { bottom: 0.55, widen: 1.04 });
    el('path', { d, fill: P.upper, ...ln(fig) }, L.torso);
    el('path', { d, fill: hatch(fig) }, L.torso);
    const [r, l] = torsoEdges(B, V, 0.55, 1.04);
    el('path', { d: `M${f1(l + 1)},${f1(-T * 0.55)} L${f1(r - 1)},${f1(-T * 0.55)}`, stroke: P.upperTrim, 'stroke-width': 3 }, L.torso);
    return sleevesA(fig, L, V, 'short');
  },
  update: updSleevesA,
});
defineAnglePart('upper', 'shirt', {
  build(fig, L, V) {
    const B = fig.B, T = B.torso, P = fig.pal, d = torsoPath(B, V, { bottom: 0.02, widen: 1.05 });
    el('path', { d, fill: P.upper, ...ln(fig) }, L.torso);
    el('path', { d, fill: hatch(fig) }, L.torso);
    if (V.name !== 'back') { const c = centreX(B, V, 0.95); el('path', { d: `M${f1(c - B.shoulderW * 0.16)},${f1(-T + 1)} L${f1(c)},${f1(-T + 9)} L${f1(c + B.shoulderW * 0.12)},${f1(-T + 1)}`, fill: 'none', stroke: P.upperTrim, 'stroke-width': 2 }, L.torso); }
    return sleevesA(fig, L, V, 'long');
  },
  update: updSleevesA,
});

/* ----- clothes: saree, robe, skirt, shorts ----- */
/* ----- long skirts: soft cloth ----- */
// The hem is a row of cloth points with weight. They hang a fixed length below the waist, are
// pulled gently back to their rest shape, lag when the body moves, float at the top of a jump,
// pool on the floor when the body drops, and are pushed out by the legs, so a knee or a foot
// can never come through the cloth. The outline is wrapped round the waist, the hem and any
// part of a leg that is still inside the skirt.
function hull(pts) {
  const P = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  up.pop(); lo.pop();
  return lo.concat(up);
}
function pushOut(q, a, b, r) {
  const abx = b[0] - a[0], aby = b[1] - a[1], t = clamp(((q.x - a[0]) * abx + (q.y - a[1]) * aby) / (abx * abx + aby * aby || 1), 0, 1);
  const cx = a[0] + abx * t, cy = a[1] + aby * t, dx = q.x - cx, dy = q.y - cy, d = Math.hypot(dx, dy);
  if (d >= r) return false;
  if (d < 1e-3) { q.y = cy + r; return true; }
  q.x = cx + (dx / d) * r; q.y = cy + (dy / d) * r;
  return true;
}
const ring = (c, r, n = 8) => Array.from({ length: n }, (_, i) => [c[0] + Math.cos((i / n) * 6.283) * r, c[1] + Math.sin((i / n) * 6.283) * r]);
export const CLOTH = { gravity: 1400, damping: 0.9, stiffX: 9, stiffY: 3, slack: 1.03 };

function skirtA({ flare = 10, pleats = 3, trim = true, length = 1, stride = 1, N = 7 }) {
  return {
    build(fig, L) {
      const P = fig.pal;
      fig.strideK = Math.min(fig.strideK || 1, stride); // a long skirt takes shorter steps
      return { p: el('path', { fill: P.lower, ...ln(fig) }, L.lower), h: el('path', { fill: hatch(fig) }, L.lower), hem: el('path', { fill: 'none', stroke: P.lowerTrim, 'stroke-width': 6, 'stroke-linecap': 'round', opacity: trim ? 1 : 0 }, L.lower), pl: el('path', { fill: 'none', stroke: P.line, 'stroke-opacity': 0.4, 'stroke-width': 1.2 }, L.lower), plTrim: el('path', { fill: 'none', stroke: P.lowerTrim, 'stroke-width': 3 }, L.lower), pts: null, lastT: -1 };
    },
    update(fig, st, J, V) {
      const B = fig.B, T = B.torso, M = J.torsoM, C = CLOTH;
      const [r0, l0] = torsoEdges(B, V, 0.16), [r1, l1] = torsoEdges(B, V, 0.0);
      const wl = tp(M, l0 - 2, -T * 0.16), wr = tp(M, r0 + 2, -T * 0.16), hl = tp(M, l1 - 5, 8), hr = tp(M, r1 + 5, 8);
      const side = V.name === 'side', q = V.name === 'q';
      // rest shape: hangs from the pelvis to just above the floor, wider than the hips by the flare;
      // in profile it reaches past the toes in front and trails a little behind
      const legLen = B.thigh + B.shin + B.footL * 0.28;
      const hang = lerp(B.thigh * 0.95, legLen - 3, length);
      const cx = (hl[0] + hr[0]) / 2, half = (hr[0] - hl[0]) / 2 + B.legW * 0.4;
      const fwd = side ? B.footL * 0.7 : q ? B.footL * 0.4 : 0, back = side ? B.footL * 0.3 : 0;
      const x0 = cx - half - flare - back, x1 = cx + half + flare * (side ? 0.5 : 1) + fwd;
      const tgt = (j) => { const u = j / (N - 1); return [lerp(x0, x1, u), J.P[1] + hang + Math.sin(u * Math.PI) * 3]; };
      const anc = (j) => mix2(hl, hr, j / (N - 1));
      if (!st.pts || J.reset || J.t - st.lastT > 0.25) st.pts = Array.from({ length: N }, (_, j) => { const [x, y] = tgt(j); return { x, y, px: x, py: y }; });
      st.lastT = J.t;
      const dt = Math.min(J.dt || 0.016, 1 / 30), [sx] = J.shift || [0, 0];
      const kx = 1 - Math.exp(-C.stiffX * (J.air > 0.5 ? 0.35 : 1) * dt), ky = 1 - Math.exp(-C.stiffY * dt), g = J.groundY - 1;
      const legs = [0, 1].map((i) => ({ H: J.Hp[i], K: J.K[i], A: J.A[i] }));
      const rT = B.legW * 1.15 + 2, rS = B.legW * 0.95 + 2;
      st.pts.forEach((p, j) => {
        // the cloth stays where it was in the world while the body moves
        p.x += sx; p.px += sx; p.y += J.kickY || 0;
        const vx = (p.x - p.px) * C.damping, vy = (p.y - p.py) * C.damping;
        p.px = p.x; p.py = p.y;
        p.x += vx; p.y += vy + C.gravity * dt * dt;
        const [tx, ty] = tgt(j);
        p.x += (tx - p.x) * kx;
        if (p.y < ty) p.y += (ty - p.y) * ky; // weight brings it down; it only hangs, it isn't pushed up
        // it can't hang further than the cloth is long
        const a = anc(j), maxL = Math.hypot(tx - a[0], ty - a[1]) * C.slack;
        let dx = p.x - a[0], dy = p.y - a[1], d = Math.hypot(dx, dy);
        if (d > maxL) { p.x = a[0] + (dx / d) * maxL; p.y = a[1] + (dy / d) * maxL; d = maxL; }
        // a raised knee lifts the cloth: it goes over the knee and only what is left hangs below
        for (const l of legs) {
          const ak = Math.hypot(l.K[0] - a[0], l.K[1] - a[1]);
          if (ak > maxL * 0.9 || l.K[1] > p.y) continue;
          const vx2 = p.x - a[0], vy2 = p.y - a[1], u = clamp(((l.K[0] - a[0]) * vx2 + (l.K[1] - a[1]) * vy2) / (vx2 * vx2 + vy2 * vy2 || 1), 0, 1);
          if (Math.hypot(a[0] + vx2 * u - l.K[0], a[1] + vy2 * u - l.K[1]) > rT) continue;
          const rem = maxL - ak + rT * 0.5, kd = Math.hypot(p.x - l.K[0], p.y - l.K[1]);
          if (kd > rem) { p.x = l.K[0] + ((p.x - l.K[0]) / kd) * rem; p.y = l.K[1] + ((p.y - l.K[1]) / kd) * rem; }
        }
        // the legs push it out from inside
        for (const l of legs) { pushOut(p, l.H, l.K, rT); pushOut(p, l.K, l.A, rS); }
        // the floor: it rests there and the spare length spreads out sideways
        if (p.y > g) {
          p.y = g; p.py = g;
          const slack = maxL - Math.hypot(p.x - a[0], p.y - a[1]);
          if (slack > 0) p.x += Math.sign(p.x - cx || (j - N / 2)) * slack * 0.35;
          p.px = lerp(p.px, p.x, 0.3);
        }
      });
      // keep the hem in order from back to front
      for (let j = 1; j < N; j++) if (st.pts[j].x < st.pts[j - 1].x + 2) { const m = (st.pts[j].x + st.pts[j - 1].x) / 2; st.pts[j - 1].x = m - 1; st.pts[j].x = m + 1; }
      const hem = st.pts.map((p) => [p.x, p.y]);
      const hemY = hem.reduce((s2, p) => s2 + p[1], 0) / N;
      // any part of a leg that is still inside the skirt stays inside the outline
      const inner = [];
      for (const l of legs) {
        if (l.K[1] < hemY - 2) inner.push(...ring(l.K, rT));
        const m = mix2(l.K, l.A, 0.5); if (m[1] < hemY - 2) inner.push(...ring(m, rS));
        if (l.A[1] < hemY - 6) inner.push(...ring(l.A, rS));
      }
      const out = hull([wl, wr, hl, hr, ...hem, ...inner]);
      // long straight edges get extra points so the rounding doesn't bulge past them
      const dense = [];
      out.forEach((p, i) => { const nx = out[(i + 1) % out.length], n = Math.floor(Math.hypot(nx[0] - p[0], nx[1] - p[1]) / 22); dense.push(p); for (let k = 1; k <= n; k++) dense.push(mix2(p, nx, k / (n + 1))); });
      const d = smooth(dense, true);
      st.p.setAttribute('d', d); st.h.setAttribute('d', d);
      // the border runs along the bottom of the outline, from its back corner to its front corner
      let iL = 0, iR = 0;
      dense.forEach((p, i) => { if (p[0] < dense[iL][0]) iL = i; if (p[0] > dense[iR][0]) iR = i; });
      const walk = (a, b, step) => { const r = []; for (let i = a; ; i = (i + step + dense.length) % dense.length) { r.push(dense[i]); if (i === b) break; } return r; };
      const c1 = walk(iL, iR, 1), c2 = walk(iL, iR, -1), avgY = (c) => c.reduce((s2, p) => s2 + p[1], 0) / c.length;
      const bottom = (avgY(c1) > avgY(c2) ? c1 : c2).filter((p) => p[1] > hemY - B.thigh * 0.6);
      // ...but not up the steep sides
      const steep = (a, b) => Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]) * 0.9;
      while (bottom.length > 2 && steep(bottom[0], bottom[1])) bottom.shift();
      while (bottom.length > 2 && steep(bottom[bottom.length - 2], bottom[bottom.length - 1])) bottom.pop();
      st.hem.setAttribute('d', bottom.length > 1 ? smooth(bottom.map(([x, y], j) => [x + (j === 0 ? 4 : j === bottom.length - 1 ? -4 : 0), y - 3.5]), false) : '');
      // the pleats fall from the navel to the front of the hem, hidden from behind
      if (V.name === 'back' || !pleats) { st.pl.setAttribute('d', ''); st.plTrim.setAttribute('d', ''); return; }
      const ncx = centreX(B, V, 0.16) - (side ? 4 : 0);
      const at = (u) => { const f = u * (N - 1), i = Math.min(N - 2, Math.floor(f)); return mix2(hem[i], hem[i + 1], f - i); };
      let pl = '';
      for (let j = 0; j < pleats; j++) {
        const s0 = tp(M, ncx - 4 + j * 4, -T * 0.12), e = at(0.55 + j * 0.1);
        pl += `M${f1(s0[0])},${f1(s0[1])} Q${f1(s0[0] + (e[0] - s0[0]) * 0.4)},${f1(lerp(s0[1], e[1], 0.5))} ${f1(e[0])},${f1(e[1] - 2)} `;
      }
      st.pl.setAttribute('d', pl);
      const s0 = tp(M, ncx + pleats * 4, -T * 0.12), e = at(0.55 + pleats * 0.1);
      st.plTrim.setAttribute('d', `M${f1(s0[0])},${f1(s0[1])} Q${f1(e[0] - 4)},${f1(lerp(s0[1], e[1], 0.5))} ${f1(e[0])},${f1(e[1] - 2)}`);
    },
  };
}
defineAnglePart('lower', 'saree', skirtA({ flare: 12, pleats: 3, stride: 0.6 }));
defineAnglePart('lower', 'robe', skirtA({ flare: 4, pleats: 0, stride: 0.7 }));
defineAnglePart('lower', 'skirt', skirtA({ flare: 10, pleats: 0, length: 0.55, stride: 0.85 }));
defineAnglePart('lower', 'shorts', {
  build(fig, L, V) { return { l: [0, 1].map((i) => el('path', { fill: (V.name === 'back' || i === V.near ? fig.pal : fig.palFar).lower, ...ln(fig) }, L.lowerI[i])), band: el('path', { fill: fig.pal.lower, ...ln(fig) }, L.lower) }; },
  update(fig, st, J, V) {
    const B = fig.B, T = B.torso, M = J.torsoM, [r, l] = torsoEdges(B, V, 0.12);
    st.l.forEach((p, i) => p.setAttribute('d', capsule(J.Hp[i], mix2(J.Hp[i], J.K[i], 0.75), B.legW * 1.35, B.legW * 1.3, 1)));
    const a = tp(M, l - 2, -T * 0.14), b = tp(M, r + 2, -T * 0.14), c = tp(M, r + 1, 6), d = tp(M, l - 1, 6);
    st.band.setAttribute('d', smooth([a, b, c, add(J.P, [0, B.legW * 0.7]), d], true));
  },
});

/* ----- drapes: pallu, shawl, cape ----- */
function crossDrape({ tailLen = 11, seg = 0.13, gravity = 650, push = -120, wind = 1.4, w0 = 1.3, w1 = 2.6, wave = 1.5, toHip = 0.38, hatchIt = true }) {
  return {
    build(fig, L, V) {
      const B = fig.B, T = B.torso, P = fig.pal, [eR, eL] = torsoEdges(B, V, 0.96), [mR, mL] = torsoEdges(B, V, toHip);
      // the cloth crosses the body from the near shoulder to the far hip, then its long end falls behind
      let d;
      if (V.name === 'back') {
        // from behind: it comes over the shoulder and the whole end hangs down the back
        d = `M${f1(B.shoulderW * 0.5)},${f1(-T + 4)} L${f1(B.shoulderW * 0.1)},${f1(-T + 1)} C${f1(B.shoulderW * 0.25)},${f1(-T * 0.8)} ${f1(B.shoulderW * 0.45)},${f1(-T * 0.7)} ${f1(B.shoulderW * 0.5)},${f1(-T * 0.62)} Z`;
      } else {
        const top0 = [eL * 0.95, -T + 4], top1 = [eL * 0.2, -T + 1], low1 = [mR * 1.04, -T * toHip], low0 = [mR, -T * (toHip - 0.24)];
        d = `M${f1(top0[0])},${f1(top0[1])} L${f1(top1[0])},${f1(top1[1])} C${f1(lerp(top1[0], low1[0], 0.4))},${f1(-T * 0.72)} ${f1(lerp(top1[0], low1[0], 0.8))},${f1(-T * (toHip + 0.12))} ${f1(low1[0])},${f1(low1[1])} L${f1(low0[0])},${f1(low0[1])} C${f1(lerp(low0[0], top0[0], 0.3))},${f1(-T * (toHip - 0.08))} ${f1(lerp(low0[0], top0[0], 0.8))},${f1(-T * 0.62)} ${f1(top0[0])},${f1(-T * 0.75)} Z`;
      }
      el('path', { d, fill: P.drape, ...ln(fig) }, L.torsoOver);
      if (hatchIt) el('path', { d, fill: hatch(fig) }, L.torsoOver);
      return { c: fig.chain(tailLen, T * seg, 0.5), p: el('path', { fill: P.drape, ...ln(fig, { stroke: P.drapeTrim, 'stroke-width': 2.2 }) }, L.back), h: el('path', { fill: hatch(fig) }, L.back) };
    },
    update(fig, st, J, V) {
      const B = fig.B, T = B.torso, [eR, eL] = torsoEdges(B, V, 0.96);
      const anc = V.name === 'back' ? [B.shoulderW * 0.4, -T + 4] : [eL * 0.95, -T + 4];
      const [ax, ay] = tp(J.torsoM, anc[0], anc[1]);
      // from behind the cloth lies on the back: little wind, more weight
      fig.stepChain(st.c, ax, ay, V.name === 'back' ? { gravity: gravity * 1.6, push: -B.shoulderW * 0.4, wind: wind * 0.2 } : { gravity, push, wind });
      const d = ribbon(chainPts(st.c), B.armW * w0 * (V.name === 'back' ? 1.6 : 1), B.armW * w1 * (V.name === 'back' ? 1.2 : 1), wave, J.t * 2);
      st.p.setAttribute('d', d); st.h.setAttribute('d', d);
    },
  };
}
defineAnglePart('drape', 'pallu', crossDrape({}));
defineAnglePart('drape', 'shawl', crossDrape({ tailLen: 7, seg: 0.12, gravity: 800, push: -80, wind: 1, w0: 1.3, w1: 1.9, wave: 0, toHip: 0.1, hatchIt: false }));
defineAnglePart('drape', 'cape', {
  build(fig, L) { return { c: fig.chain(9, fig.B.torso * 0.15, 0.45), p: el('path', { fill: fig.pal.drape, ...ln(fig, { stroke: fig.pal.drapeTrim, 'stroke-width': 2.2 }) }, L.back), h: el('path', { fill: hatch(fig) }, L.back) }; },
  update(fig, st, J, V) {
    const B = fig.B, T = B.torso, [eR, eL] = torsoEdges(B, V, 0.96);
    const [ax, ay] = tp(J.torsoM, V.name === 'back' ? 0 : eL * 0.6, -T + 4);
    fig.stepChain(st.c, ax, ay, V.name === 'back' ? { gravity: 1100, push: 0, wind: 0.25 } : { gravity: 600, push: -160, wind: 1.6 });
    // seen side-on the cape is a narrow flag; from behind it is the full width of the shoulders
    const k = V.name === 'back' ? 1 : V.name === 'q' ? 0.75 : 0.55;
    const d = ribbon(chainPts(st.c), B.shoulderW * 0.95 * k, B.shoulderW * 1.5 * k, 2.2, J.t * 2);
    st.p.setAttribute('d', d); st.h.setAttribute('d', d);
  },
});

/* ----- tails ----- */
function tailA({ seg = 11, count = 11, w0 = 7, w1 = 3, start = 150, curl = -14, bushy = false, tip = null }) {
  return {
    build(fig, L) { return { p: el('path', { fill: fig.pal.hair, ...ln(fig) }, L.back), tip: tip ? el('path', { fill: tip, ...ln(fig) }, L.back) : null, lag: 0 }; },
    update(fig, st, J, V) {
      const B = fig.B, [r, l] = torsoEdges(B, V, 0.08);
      st.lag = approach(st.lag, clamp(-J.vx * 0.06 * fig.facing, -30, 30), 4, J.dt);
      // it grows from the back of the hips: the left edge in profile and 3/4, the middle from behind
      let a = (V.name === 'back' ? start - 70 : start) + st.lag * 0.5;
      let p = tp(J.torsoM, V.name === 'back' ? 0 : l * 0.85, -B.torso * 0.08);
      const pts = [p];
      for (let i = 0; i < count; i++) {
        a += curl + Math.sin(J.t * 1.7 + i * 0.45) * 5 * fig.personality.energy + st.lag * 0.08;
        const rr = (a * Math.PI) / 180;
        p = add(p, [Math.cos(rr) * seg * (B.headR / 19), Math.sin(rr) * seg * (B.headR / 19)]);
        pts.push(p);
      }
      // it rests on the floor rather than going through it
      if (J.groundY != null) pts.forEach((q) => { if (q[1] > J.groundY - 2) q[1] = J.groundY - 2; });
      if (bushy) {
        const W = (i) => { const t = i / (pts.length - 1); return Math.sin(Math.PI * Math.min(1, t * 1.15)) * w1 + w0 * (1 - t); };
        const Lp = [], Rp = [];
        pts.forEach((q, i) => { const a2 = pts[Math.max(0, i - 1)], b2 = pts[Math.min(pts.length - 1, i + 1)], n = norm([-(b2[1] - a2[1]), b2[0] - a2[0]]); Lp.push(add(q, mul(n, W(i) / 2))); Rp.push(sub(q, mul(n, W(i) / 2))); });
        st.p.setAttribute('d', smooth([...Lp, ...Rp.reverse()], true));
        if (st.tip) { const k = Math.floor(pts.length * 0.72); st.tip.setAttribute('d', ribbon(pts.slice(k), W(k), 2)); }
      } else st.p.setAttribute('d', ribbon(pts, w0, w1));
    },
  };
}
defineAnglePart('tail', 'monkey', tailA({ seg: 12, count: 12, w0: 7, w1: 4, start: 160, curl: -15 }));
defineAnglePart('tail', 'fox', tailA({ seg: 10, count: 9, w0: 6, w1: 24, start: 165, curl: -12, bushy: true, tip: '#fbf6ee' }));

/* ----- more jewellery ----- */
defineAnglePart('jewellery', 'nosering', {
  build(fig, L, V) {
    if (V.name === 'back') return {};
    const { w, h } = fig.H, x = V.name === 'side' ? 0.9 * w : faceCX(fig, V) + 0.18 * w;
    el('circle', { cx: x, cy: fig.F.noseY + h * 0.06, r: w * 0.1, fill: 'none', stroke: fig.pal.metal, 'stroke-width': 1.3 }, L.faceOver);
    return {};
  },
});
defineAnglePart('jewellery', 'beads', {
  build(fig, L, V) {
    const B = fig.B, T = B.torso;
    if (V.name === 'back') return {};
    const [eR, eL] = torsoEdges(B, V, 0.95), c = centreX(B, V, 0.75);
    const a = [eL * (V.name === 'side' ? 0.3 : 0.45), -T + 2], b = [eR * 0.6, -T + 2];
    el('path', { d: `M${f1(a[0])},${f1(a[1])} Q${f1(c - (V.name === 'side' ? 6 : 0))},${f1(-T + 36)} ${f1(b[0])},${f1(b[1])}`, fill: 'none', stroke: '#6b3b1f', 'stroke-width': 4, 'stroke-dasharray': '0.1 5', 'stroke-linecap': 'round' }, L.torsoOver);
    return {};
  },
});

/* ===================== the rest of the parts box (so every part a creator offers turns) ===================== */
// hair: short crop and bun
defineAnglePart('hairBack', 'short', {
  build(fig, L, V) {
    const { w, h } = fig.H;
    const pts = V.name === 'side' ? [[0.2, -0.95], [-0.5, -1.12], [-1.1, -0.6], [-1.16, 0.15], [-1.02, 0.62], [-0.62, 0.7], [-0.3, 0.4]]
      : V.name === 'q' ? [[0.1, -1.0], [-0.6, -1.1], [-1.16, -0.5], [-1.2, 0.2], [-1.04, 0.64], [-0.6, 0.72], [0.3, 0.4]]
        : [[-1.08, 0.1], [-1.14, -0.6], [-0.6, -1.12], [0.6, -1.12], [1.14, -0.6], [1.08, 0.1], [1.02, 0.62], [0, 0.8], [-1.02, 0.62]];
    el('path', { d: pathOf(pts, w, h), fill: fig.pal.hair, ...ln(fig) }, L.headBack);
    return {};
  },
});
defineAnglePart('hairBack', 'bun', {
  build(fig, L, V) {
    const { w, h } = fig.H;
    // the knot sits high at the back of the head: behind it from the side, on top of it from behind
    const [cx, cy, par] = V.name === 'side' ? [-0.95, -0.62, L.headBack] : V.name === 'q' ? [-0.72, -0.78, L.headBack] : [0, -0.55, L.headTop];
    el('circle', { cx: cx * w, cy: cy * h, r: w * 0.42, fill: fig.pal.hair, ...ln(fig) }, par);
    el('path', { d: `M${f1((cx - 0.25) * w)},${f1((cy - 0.05) * h)} Q${f1(cx * w)},${f1((cy - 0.3) * h)} ${f1((cx + 0.25) * w)},${f1((cy - 0.05) * h)}`, fill: 'none', stroke: fig.pal.line, 'stroke-opacity': 0.4, 'stroke-width': 1.2 }, par);
    return {};
  },
});
// hair: fringe, swept, spiky are the parted cap with their own front edge or top
function capPlus(extra) {
  return {
    build(fig, L, V) {
      ANGLE_PARTS.hairFront.parted.build(fig, L, V);
      if (V.name !== 'back') extra(fig, L, V);
      return {};
    },
  };
}
defineAnglePart('hairFront', 'fringe', capPlus((fig, L, V) => {
  const { w, h } = fig.H, x1 = V.name === 'side' ? 0.88 : faceCX(fig, V) / w + 0.55, x0 = V.name === 'side' ? 0.05 : x1 - 1.5;
  let d = `M${f1(x0 * w)},${f1(-0.72 * h)}`;
  const n = V.name === 'side' ? 4 : 6;
  for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; d += ` L${f1(x * w)},${f1(-h * (i % 2 ? 0.4 : 0.5))}`; }
  d += ` L${f1(x1 * w)},${f1(-0.8 * h)} Q${f1(((x0 + x1) / 2) * w)},${f1(-1.02 * h)} ${f1(x0 * w)},${f1(-0.72 * h)} Z`;
  el('path', { d, fill: fig.pal.hair, ...ln(fig) }, L.headTop);
}));
defineAnglePart('hairFront', 'swept', capPlus((fig, L, V) => {
  const { w, h } = fig.H, fx = V.name === 'side' ? 0.9 : faceCX(fig, V) / w + 0.5;
  // a wave of hair lifts off the forehead and sweeps back over the crown
  el('path', { d: `M${f1(fx * w)},${f1(-0.62 * h)} C${f1((fx + 0.12) * w)},${f1(-1.05 * h)} ${f1(-0.2 * w)},${f1(-1.28 * h)} ${f1(-0.85 * w)},${f1(-0.82 * h)} C${f1(-0.3 * w)},${f1(-1.0 * h)} ${f1((fx - 0.3) * w)},${f1(-0.95 * h)} ${f1(fx * w)},${f1(-0.62 * h)} Z`, fill: fig.pal.hair, ...ln(fig) }, L.headTop);
}));
defineAnglePart('hairFront', 'spiky', capPlus((fig, L, V) => {
  const { w, h } = fig.H;
  // spikes along the crown, leaning back as they go
  let d = '';
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * (1.12 + i * 0.16), bx = Math.cos(a) * 0.98, by = Math.sin(a) * 0.98 - 0.05, tx = Math.cos(a - 0.25) * 1.45, ty = Math.sin(a - 0.25) * 1.35 - 0.05;
    d += `M${f1((bx - 0.14) * w)},${f1(by * h)} L${f1(tx * w)},${f1(ty * h)} L${f1((bx + 0.16) * w)},${f1((by + 0.04) * h)} Z `;
  }
  el('path', { d, fill: fig.pal.hair, ...ln(fig) }, L.headBack);
}));
// facial hair: short beard, stubble
defineAnglePart('facialHair', 'beard', {
  build(fig, L, V) {
    const { w, h } = fig.H;
    if (V.name === 'back') return {};
    const c = V.name === 'side' ? 0.6 : faceCX(fig, V) / w;
    const pts = V.name === 'side' ? [[-0.25, 0.1], [0.1, 0.45], [0.55, 0.56], [0.92, 0.64], [0.9, 0.9], [0.6, 1.12], [0.25, 1.05], [-0.15, 0.7]]
      : [[-0.8, 0.0], [-0.74, 0.62], [c - 0.4, 1.05], [c, 1.18], [c + 0.4, 1.05], [0.86, 0.62], [0.9, 0.05], [c + 0.35, 0.5], [c, 0.47], [c - 0.45, 0.5]];
    el('path', { d: pathOf(pts, w, h), fill: fig.pal.hair, ...ln(fig) }, L.faceUnder);
    moustacheA(fig, L, V);
    return {};
  },
});
defineAnglePart('facialHair', 'stubble', {
  build(fig, L, V) {
    const { w, h } = fig.H;
    if (V.name === 'back') return {};
    const c = V.name === 'side' ? 0.55 : faceCX(fig, V) / w;
    const pts = V.name === 'side' ? [[-0.1, 0.25], [0.3, 0.5], [0.85, 0.6], [0.8, 0.82], [0.4, 0.86], [0.0, 0.6]] : [[-0.68, 0.15], [c - 0.3, 0.8], [c + 0.3, 0.8], [0.8, 0.15], [c + 0.3, 0.55], [c - 0.3, 0.55]];
    el('path', { d: pathOf(pts, w, h), fill: fig.pal.hair, opacity: 0.28 }, L.faceOver);
    return {};
  },
});
// headwear: turban, circlet, horns
defineAnglePart('headwear', 'turban', {
  build(fig, L, V) {
    const { w, h } = fig.H, c = fig.pal.drape;
    const ox = V.name === 'side' ? -0.1 : V.name === 'q' ? -0.05 : 0;
    el('path', { d: `M${f1((ox - 1.1) * w)},${f1(-0.3 * h)} C${f1((ox - 1.25) * w)},${f1(-1.55 * h)} ${f1((ox + 1.2) * w)},${f1(-1.6 * h)} ${f1((ox + 1.08) * w)},${f1(-0.4 * h)} Q${f1(ox * w)},${f1(-0.68 * h)} ${f1((ox - 1.1) * w)},${f1(-0.3 * h)} Z`, fill: c, ...ln(fig) }, L.headTop);
    el('path', { d: `M${f1((ox - 1.0) * w)},${f1(-0.62 * h)} Q${f1(ox * w)},${f1(-1.2 * h)} ${f1((ox + 0.95) * w)},${f1(-1.0 * h)} M${f1((ox - 0.95) * w)},${f1(-0.95 * h)} Q${f1((ox - 0.1) * w)},${f1(-1.42 * h)} ${f1((ox + 0.75) * w)},${f1(-1.3 * h)}`, fill: 'none', stroke: fig.pal.line, 'stroke-opacity': 0.45, 'stroke-width': 1.3 }, L.headTop);
    if (V.name !== 'back') { const gx = V.name === 'side' ? 0.85 * w : faceCX(fig, V); el('circle', { cx: gx, cy: -h * 0.78, r: w * 0.11, fill: fig.pal.gem, ...ln(fig, { 'stroke-width': 1 }) }, L.headTop); }
    return {};
  },
});
defineAnglePart('headwear', 'circlet', {
  build(fig, L, V) {
    const { w, h } = fig.H, P = fig.pal;
    const d = V.name === 'side' ? `M${f1(0.85 * w)},${f1(-h * 0.55)} Q${f1(-0.1 * w)},${f1(-h * 0.85)} ${f1(-1.0 * w)},${f1(-h * 0.35)}`
      : V.name === 'back' ? `M${f1(-w * 1.0)},${f1(-h * 0.4)} Q0,${f1(-h * 0.62)} ${f1(w * 1.0)},${f1(-h * 0.4)}` : `M${f1(0.92 * w)},${f1(-h * 0.42)} Q${f1(faceCX(fig, V))},${f1(-h * 0.8)} ${f1(-1.0 * w)},${f1(-h * 0.42)}`;
    el('path', { d, fill: 'none', ...ln(fig, { stroke: P.metal, 'stroke-width': 2.6 }) }, L.headTop);
    return {};
  },
});
defineAnglePart('headwear', 'horns', {
  build(fig, L, V) {
    const { w, h } = fig.H;
    const horn = (bx, s, par) => el('path', { d: `M${f1(bx - 0.12 * w)},${f1(-h * 0.8)} C${f1(bx + s * 0.1 * w)},${f1(-h * 1.4)} ${f1(bx + s * 0.75 * w)},${f1(-h * 1.55)} ${f1(bx + s * 0.9 * w)},${f1(-h * 1.3)} C${f1(bx + s * 0.55 * w)},${f1(-h * 1.3)} ${f1(bx + s * 0.4 * w)},${f1(-h * 1.0)} ${f1(bx + 0.18 * w)},${f1(-h * 0.62)} Z`, fill: '#efe3c8', ...ln(fig) }, par);
    // seen from the side both horns line up and sweep back; turned, the far one peeks over the crown
    if (V.name === 'side') { horn(-0.3 * w, -1, L.headBack); horn(-0.1 * w, -1, L.headTop); }
    else if (V.name === 'q') { horn(-0.55 * w, -1, L.headTop); horn(faceCX(fig, V) + 0.25 * w, 1, L.headBack); }
    else { horn(-0.45 * w, -1, L.headTop); horn(0.45 * w, 1, L.headTop); }
    return {};
  },
});
// ears: pointed
defineAnglePart('ears', 'pointed', {
  build(fig, L, V) {
    const { w, h } = fig.H, P = fig.pal;
    const ear = (x, s, par) => el('path', { d: `M${f1(x)},${f1(-h * 0.1)} C${f1(x - s * w * 0.3)},${f1(-h * 0.35)} ${f1(x - s * w * 0.45)},${f1(-h * 0.55)} ${f1(x - s * w * 0.55)},${f1(-h * 0.62)} C${f1(x - s * w * 0.35)},${f1(-h * 0.1)} ${f1(x - s * w * 0.2)},${f1(h * 0.3)} ${f1(x)},${f1(h * 0.32)} Z`, fill: P.skin, ...ln(fig) }, par);
    if (V.name === 'back') { fig._earPts = [-1, 1].map((s) => { ear(s * w * 0.95, -s, L.neck); return [s * w * 1.0, h * 0.28]; }); return {}; }
    const x = V.name === 'side' ? -0.05 * w : -0.65 * w;
    ear(x, 1, L.head);
    fig._earPts = [[x, h * 0.33]];
    return {};
  },
});
// face mark: war paint
defineAnglePart('faceMark', 'warpaint', {
  build(fig, L, V) {
    if (V.name === 'back') return {};
    const { w, h } = fig.H, c = V.name === 'side' ? 0.5 * w : faceCX(fig, V);
    const xs = V.name === 'side' ? [c] : [c - w * 0.45, c + w * 0.4];
    xs.forEach((x) => [0, 1].forEach((k) => el('path', { d: `M${f1(x - w * 0.14)},${f1(h * (0.02 + k * 0.12))} L${f1(x + w * 0.14)},${f1(h * (0.0 + k * 0.12))}`, stroke: '#c62828', 'stroke-width': 2.4, 'stroke-linecap': 'round', fill: 'none' }, L.faceOver)));
    return {};
  },
});
// clothes: robe top, armour, trousers, loincloth, sash
defineAnglePart('upper', 'robeTop', {
  build(fig, L, V) {
    const B = fig.B, T = B.torso, P = fig.pal, d = torsoPath(B, V, { bottom: 0.0, widen: 1.08 });
    el('path', { d, fill: P.upper, ...ln(fig) }, L.torso);
    el('path', { d, fill: hatch(fig) }, L.torso);
    if (V.name !== 'back') { const c = centreX(B, V, 0.95), c2 = centreX(B, V, 0.3); el('path', { d: `M${f1(c - B.shoulderW * 0.14)},${f1(-T + 1)} L${f1(c2 + B.shoulderW * 0.08)},${f1(-T * 0.3)}`, fill: 'none', stroke: P.upperTrim, 'stroke-width': 2.4 }, L.torso); }
    return sleevesA(fig, L, V, 'long');
  },
  update: updSleevesA,
});
defineAnglePart('upper', 'armor', {
  build(fig, L, V) {
    const B = fig.B, T = B.torso, P = fig.pal, d = torsoPath(B, V, { bottom: 0.08, widen: 1.1 });
    el('path', { d, fill: P.metal, ...ln(fig) }, L.torso);
    const lines = [0.35, 0.55, 0.75].map((t) => { const [r, l] = torsoEdges(B, V, t, 1.1); return `M${f1(l + 2)},${f1(-T * t)} Q${f1((l + r) / 2)},${f1(-T * t + 3)} ${f1(r - 2)},${f1(-T * t)}`; }).join(' ');
    el('path', { d: lines, fill: 'none', stroke: P.line, 'stroke-opacity': 0.45, 'stroke-width': 1.3 }, L.torso);
    const st = sleevesA(fig, L, V, 'short');
    st.s.forEach((p) => p.setAttribute('fill', P.metal));
    return st;
  },
  update: updSleevesA,
});
defineAnglePart('lower', 'pants', {
  build(fig, L, V) { return { l: [0, 1].map((i) => el('path', { fill: (V.name === 'back' || i === V.near ? fig.pal : fig.palFar).lower, ...ln(fig) }, L.lowerI[i])), band: el('path', { fill: fig.pal.lower, ...ln(fig) }, L.lower) }; },
  update(fig, st, J, V) {
    const B = fig.B, T = B.torso, M = J.torsoM, [r, l] = torsoEdges(B, V, 0.12);
    st.l.forEach((p, i) => p.setAttribute('d', capsule(J.Hp[i], J.K[i], B.legW * 1.35, B.legW * 1.22) + capsule(J.K[i], mix2(J.K[i], J.A[i], 0.9), B.legW * 1.22, B.legW * 1.05)));
    const a = tp(M, l - 2, -T * 0.14), b = tp(M, r + 2, -T * 0.14), c = tp(M, r + 1, 6), d = tp(M, l - 1, 6);
    st.band.setAttribute('d', smooth([a, b, c, add(J.P, [0, B.legW * 0.7]), d], true));
  },
});
defineAnglePart('lower', 'loincloth', {
  build(fig, L, V) { return { band: el('path', { fill: fig.pal.lower, ...ln(fig) }, L.lower), flap: el('path', { fill: fig.pal.lowerTrim, ...ln(fig) }, L.lower) }; },
  update(fig, st, J, V) {
    const B = fig.B, T = B.torso, M = J.torsoM, [r, l] = torsoEdges(B, V, 0.1);
    const a = tp(M, l - 1, -T * 0.12), b = tp(M, r + 1, -T * 0.12), c = tp(M, r, 4), d = tp(M, l, 4);
    st.band.setAttribute('d', smooth([a, b, c, add(J.P, [0, B.legW * 0.5]), d], true));
    // the flap hangs in front (from the side it sits on the front edge)
    const fx = V.name === 'side' ? r - 3 : V.name === 'back' ? 0 : centreX(B, V, 0.1);
    const top = tp(M, fx, 2), half = B.hipW * (V.name === 'side' ? 0.12 : 0.2);
    st.flap.setAttribute('d', `M${f1(top[0] - half)},${f1(top[1])} L${f1(top[0] + half)},${f1(top[1])} L${f1(top[0] + half * 0.8)},${f1(top[1] + B.thigh * 0.55)} L${f1(top[0] - half * 0.8)},${f1(top[1] + B.thigh * 0.55)} Z`);
  },
});
defineAnglePart('drape', 'sash', crossDrape({ tailLen: 4, seg: 0.1, gravity: 900, push: -60, wind: 0.6, w0: 1.0, w1: 1.3, wave: 0.4, toHip: 0.3, hatchIt: false }));
