/*!
 * Bhava Figure 0.2 — build any character from parts, and let it emote.
 *
 *   const rama = new Figure(stage, 'rama', { x: 300 });
 *   const me   = new Figure(stage, { body: 'hero', palette: {...}, parts: {...}, personality: {...} });
 *
 * A Figure is a full skeleton (pelvis, spine, neck, head, two arms, two legs) whose
 * proportions come from a body spec. Everything visible is a part in a slot
 * (hair, headwear, garments, drapes, props, tails ...). Parts are plain objects
 * registered with definePart(), so new looks are data, not engine changes.
 * Figures inherit the whole emotion engine from Character: rasa presets, acting
 * beats, blinking, attention, cloth physics, speech, channels and personalities.
 */
import { gsap, Character, resolveEmotion, el, clamp, lerp, approach, Chain, wait, FACE0, almondEye, bowBrow, noseWrinkle, scleraColor } from './bhava.js';

let FID = 0;
const f1 = (n) => (Math.round(n * 10) / 10).toString();
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const mix2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const rot = (v, deg) => { const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c]; };
const dir = (deg, side) => { const r = (deg * Math.PI) / 180; return [side * Math.sin(r), Math.cos(r)]; };
const tp = (m, x, y) => { const p = m.transformPoint(new DOMPoint(x, y)); return [p.x, p.y]; };
const norm = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
const deg = (v) => (Math.atan2(v[1], v[0]) * 180) / Math.PI;
const mstr = (m) => `matrix(${m.a.toFixed(4)},${m.b.toFixed(4)},${m.c.toFixed(4)},${m.d.toFixed(4)},${m.e.toFixed(2)},${m.f.toFixed(2)})`;

/** tapered limb between two points, slightly fuller in the middle */
function capsule(a, b, w1, w2, bulge = 1.08) {
  const d = sub(b, a), L = Math.hypot(d[0], d[1]) || 1, n = [-d[1] / L, d[0] / L];
  const r1 = w1 / 2, r2 = w2 / 2, rm = ((r1 + r2) / 2) * bulge, m = mix2(a, b, 0.5);
  const p0 = add(a, mul(n, r1)), p2 = add(b, mul(n, r2)), q0 = sub(b, mul(n, r2)), q2 = sub(a, mul(n, r1));
  const c1 = sub(mul(add(m, mul(n, rm)), 2), mul(add(p0, p2), 0.5));
  const c2 = sub(mul(sub(m, mul(n, rm)), 2), mul(add(q0, q2), 0.5));
  return `M${f1(p0[0])},${f1(p0[1])} Q${f1(c1[0])},${f1(c1[1])} ${f1(p2[0])},${f1(p2[1])} A${f1(r2)},${f1(r2)} 0 0 0 ${f1(q0[0])},${f1(q0[1])} Q${f1(c2[0])},${f1(c2[1])} ${f1(q2[0])},${f1(q2[1])} A${f1(r1)},${f1(r1)} 0 0 0 ${f1(p0[0])},${f1(p0[1])} Z`;
}
/** smooth Catmull-Rom path through points */
function smooth(pts, closed = true) {
  const n = pts.length;
  const get = (i) => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
  let d = `M${f1(pts[0][0])},${f1(pts[0][1])}`;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f1(c1[0])},${f1(c1[1])} ${f1(c2[0])},${f1(c2[1])} ${f1(p2[0])},${f1(p2[1])}`;
  }
  return closed ? d + 'Z' : d;
}
/** tapered ribbon along a polyline (cloth, hair strands, tails) */
function ribbon(pts, w0, w1, wave = 0, phase = 0) {
  const L = [], R = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const d = Math.hypot(nx, ny) || 1; nx /= d; ny /= d;
    const w = lerp(w0, w1, i / (n - 1)) / 2;
    const wv = wave ? Math.sin(i * 1.3 + phase) * wave * (i / n) : 0;
    L.push([pts[i][0] + nx * (w + wv), pts[i][1] + ny * (w + wv)]);
    R.push([pts[i][0] - nx * (w - wv), pts[i][1] - ny * (w - wv)]);
  }
  return smooth([...L, ...R.reverse()], true);
}
// Small on screen (lod 1+), cloth and hair are drawn from every other point: fewer curve segments,
// the same shape at that size. Full size (lod 0, always at 'high' quality) uses every point.
const chainPts = (c) => {
  if (!(c.lod > 0) || c.p.length < 5) return c.p.map((q) => [q.x, q.y]);
  const out = [], n = c.p.length;
  for (let i = 0; i < n - 1; i += 2) out.push([c.p[i].x, c.p[i].y]);
  out.push([c.p[n - 1].x, c.p[n - 1].y]);
  return out;
};

/* ───────────────────────── bodies ───────────────────────── */

export const BODIES = {
  hero: { headR: 19, headW: 0.86, headH: 1.17, jaw: 0.55, neck: 9, neckW: 9.5, torso: 68, shoulderW: 52, chestW: 42, waistW: 31, hipW: 35, bust: 0, belly: 0, upperArm: 45, foreArm: 41, armW: 11.5, handS: 1, thigh: 64, shin: 60, legW: 15.5, footL: 17, posture: 0, browW: 2.6 },
  heroine: { headR: 18, headW: 0.84, headH: 1.16, jaw: 0.5, neck: 10, neckW: 8, torso: 62, shoulderW: 40, chestW: 36, waistW: 25, hipW: 38, bust: 0.7, belly: 0, upperArm: 41, foreArm: 38, armW: 9, handS: 0.9, thigh: 60, shin: 56, legW: 13.5, footL: 15, posture: 0, browW: 1.9 },
  elder: { headR: 19, headW: 0.85, headH: 1.2, jaw: 0.45, neck: 8, neckW: 8.5, torso: 64, shoulderW: 44, chestW: 38, waistW: 32, hipW: 33, bust: 0, belly: 0.15, upperArm: 43, foreArm: 40, armW: 9.5, handS: 1, thigh: 60, shin: 57, legW: 12.5, footL: 16, posture: 6, browW: 2.6 },
  giant: { headR: 22, headW: 0.92, headH: 1.15, jaw: 0.6, neck: 10, neckW: 12, torso: 80, shoulderW: 62, chestW: 54, waistW: 40, hipW: 54, bust: 0.8, belly: 0.3, upperArm: 54, foreArm: 50, armW: 15, handS: 1.35, thigh: 72, shin: 66, legW: 20, footL: 21, posture: 3, browW: 3.2 },
  child: { headR: 21, headW: 0.92, headH: 1.08, jaw: 0.3, neck: 6, neckW: 8, torso: 46, shoulderW: 34, chestW: 30, waistW: 27, hipW: 28, bust: 0, belly: 0.2, upperArm: 30, foreArm: 28, armW: 9, handS: 0.85, thigh: 40, shin: 38, legW: 12, footL: 13, posture: 0, browW: 2 },
  stout: { headR: 20, headW: 0.94, headH: 1.1, jaw: 0.35, neck: 7, neckW: 12, torso: 62, shoulderW: 54, chestW: 50, waistW: 50, hipW: 46, bust: 0, belly: 0.8, upperArm: 40, foreArm: 37, armW: 13, handS: 1.05, thigh: 50, shin: 48, legW: 18, footL: 17, posture: 0, browW: 3 },
  monkey: { headR: 20, headW: 0.95, headH: 1.05, jaw: 0.4, neck: 7, neckW: 11, torso: 66, shoulderW: 56, chestW: 46, waistW: 32, hipW: 34, bust: 0, belly: 0, upperArm: 50, foreArm: 46, armW: 13, handS: 1.15, thigh: 56, shin: 54, legW: 16, footL: 20, posture: 5, browW: 3 },
  chibi: { headR: 38, headW: 0.98, headH: 1.0, jaw: 0.2, neck: 5, neckW: 10, torso: 60, shoulderW: 44, chestW: 40, waistW: 40, hipW: 44, bust: 0, belly: 0.3, upperArm: 28, foreArm: 26, armW: 11, handS: 1, thigh: 22, shin: 20, legW: 12, footL: 13, posture: 0, browW: 3.4 },
};

export const DEFAULT_PALETTE = {
  skin: '#d6a27a', skinShade: '#b9835e', hair: '#1e1715', line: '#2a1d1a', lips: '#8a3434', cheek: '#e8737c',
  iris: '#3a2418', sclera: '#fbf6ee', lower: '#e8b23a', lowerTrim: '#c4532d', upper: '#3f6fb5', upperTrim: '#e8b23a',
  drape: '#d9542b', drapeTrim: '#f0c24a', metal: '#e2b13c', gem: '#c8283a', wood: '#8a5a2b', muzzle: '#e6c6a0',
};
export const DEFAULT_PARTS = {
  hairBack: 'none', hairFront: 'parted', headwear: 'none', facialHair: 'none', faceMark: 'none', face: 'human',
  ears: 'human', eyes: 'almond', mouthExtra: 'none', upper: 'shirt', lower: 'pants', drape: 'none', back: 'none',
  tail: 'none', propR: 'none', propL: 'none',
};
const SLOT_ORDER = ['tail', 'back', 'hairBack', 'ears', 'face', 'lower', 'upper', 'drape', 'facialHair', 'faceMark', 'hairFront', 'headwear', 'propR', 'propL', 'mouthExtra', 'eyes'];

/* ───────────────────────── parts registry ───────────────────────── */

export const PARTS = {};
/**
 * definePart(slot, name, { build(fig, L) -> state, update?(fig, state, J), topExtra? })
 *  L holds layer groups: back, backTorso, backHead, legs, legsOver, torso, torsoOver, lower,
 *  headUnder, head, faceUnder, faceOver, headTop, arms, armsOver, props, front.
 *  Groups named *Torso/torso* are already in torso space (origin = pelvis, up = -y),
 *  *Head/head/face* groups are in head space (origin = head centre). Others are body space,
 *  where update() gets the joints J each frame.
 */
export function definePart(slot, name, impl) { (PARTS[slot] ||= {})[name] = impl; }
export const partNames = (slot) => Object.keys(PARTS[slot] || {});
export const SLOTS = Object.keys(DEFAULT_PARTS);
export const JEWELLERY = () => Object.keys(PARTS.jewellery || {});

/* Custom art: draw any SVG markup attached to a bone. bone: 'head' | 'torso' | 'handR' | 'handL' */
export function svgPart({ bone = 'head', svg, x = 0, y = 0, scale = 1, rotate = 0, behind = false }) {
  return {
    build(fig, L) {
      const layer = bone === 'head' ? (behind ? L.backHead : L.headTop) : bone === 'torso' ? (behind ? L.backTorso : L.torsoOver) : L.props;
      const g = el('g', { transform: `translate(${x},${y}) rotate(${rotate}) scale(${scale})` }, layer);
      g.innerHTML = svg;
      const wrap = bone.startsWith('hand') ? el('g', {}, L.props) : null;
      if (wrap) wrap.appendChild(g);
      return { wrap, i: bone === 'handL' ? 0 : 1 };
    },
    update(fig, st, J) {
      if (!st.wrap) return;
      const h = J.H[st.i], a = deg(J.d2[st.i]) - 90;
      st.wrap.setAttribute('transform', `translate(${f1(h[0])},${f1(h[1])}) rotate(${f1(a)})`);
    },
  };
}

/* ── helpers used by parts ── */
const ln = (fig, extra = {}) => ({ stroke: fig.pal.line, 'stroke-width': 1.8, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', ...extra });
const hatch = (fig) => `url(#${fig.stage.id}-hatch)`;

/* ===== hair (back) ===== */
definePart('hairBack', 'none', { build() { return {}; } });
definePart('hairBack', 'shoulder', {
  build(fig, L) {
    const { w, h } = fig.H;
    const d = `M${-w * 1.02},${-h * 0.2} C${-w * 1.18},${h * 0.6} ${-w * 1.3},${h * 1.3} ${-w * 1.0},${h * 1.8} Q${-w * 0.6},${h * 1.62} ${-w * 0.35},${h * 1.9} Q0,${h * 1.6} ${w * 0.35},${h * 1.9} Q${w * 0.6},${h * 1.62} ${w * 1.0},${h * 1.8} C${w * 1.3},${h * 1.3} ${w * 1.18},${h * 0.6} ${w * 1.02},${-h * 0.2} C${w * 0.9},${-h * 1.25} ${-w * 0.9},${-h * 1.25} ${-w * 1.02},${-h * 0.2} Z`;
    el('path', { d, fill: fig.pal.hair, ...ln(fig) }, L.backHead);
    return {};
  },
});
definePart('hairBack', 'short', {
  build(fig, L) {
    const { w, h } = fig.H;
    el('path', { d: `M${-w * 1.08},${h * 0.1} C${-w * 1.2},${-h * 1.2} ${w * 1.2},${-h * 1.2} ${w * 1.08},${h * 0.1} L${w * 1.02},${h * 0.62} Q0,${h * 0.8} ${-w * 1.02},${h * 0.62} Z`, fill: fig.pal.hair, ...ln(fig) }, L.backHead);
    return {};
  },
});
definePart('hairBack', 'bun', {
  build(fig, L) {
    const { w, h } = fig.H;
    el('circle', { cx: w * 0.55, cy: -h * 0.72, r: w * 0.42, fill: fig.pal.hair, ...ln(fig) }, L.backHead);
    return {};
  },
});
function strandHair(count, { spread = 0.9, lenK = 1, wK = 1, gravity = 900, push = 0, wave = 0, arc = [-200, 20], back = true, volume = 0 }) {
  return {
    topExtra: volume * 0.5,
    build(fig, L) {
      const { w, h } = fig.H;
      if (volume) el('ellipse', { cx: 0, cy: -h * 0.15, rx: w * (1.15 + volume), ry: h * (1.0 + volume * 0.6), fill: fig.pal.hair, ...ln(fig) }, L.backHead);
      const strands = [];
      for (let i = 0; i < count; i++) {
        const a = ((arc[0] + ((arc[1] - arc[0]) * i) / Math.max(1, count - 1)) * Math.PI) / 180;
        const seg = fig.B.headR * 0.45 * lenK * (0.85 + Math.random() * 0.35);
        const c = fig.chain(8, seg, back ? 0.55 : 0.8);
        strands.push({ c, ax: Math.cos(a) * w * spread, ay: Math.sin(a) * h * spread * 0.9 + h * 0.15, side: Math.sign(Math.cos(a)) || (i % 2 ? 1 : -1), path: el('path', { fill: fig.pal.hair, ...ln(fig, { 'stroke-width': 1.3 }) }, L.back), ph: Math.random() * 6 });
      }
      return { strands };
    },
    update(fig, st, J) {
      const wR = fig.B.headR * 0.62 * wK;
      st.strands.forEach((s) => {
        const [ax, ay] = tp(J.headM, s.ax, s.ay);
        fig.stepChain(s.c, ax, ay, { gravity, push: push * s.side, wind: push ? 0.7 : 0.25 });
        s.path.setAttribute('d', ribbon(chainPts(s.c), wR, wR * 0.18, wave, J.t * 3 + s.ph));
      });
    },
  };
}
definePart('hairBack', 'long', strandHair(5, { spread: 0.75, lenK: 1.05, gravity: 950, arc: [150, 30], wave: 0.6 }));
definePart('hairBack', 'wild', strandHair(11, { spread: 0.95, lenK: 1.25, wK: 1.15, gravity: 320, push: 380, wave: 2.5, arc: [195, -15], volume: 0.35 }));
definePart('hairBack', 'braid', {
  build(fig, L) {
    const c = fig.chain(9, fig.B.headR * 0.5, 0.55);
    return { c, p: el('path', { fill: fig.pal.hair, ...ln(fig, { 'stroke-width': 1.4 }) }, L.back), tie: el('circle', { r: fig.B.headR * 0.18, fill: fig.pal.drape, ...ln(fig, { 'stroke-width': 1.2 }) }, L.back), marks: el('path', { fill: 'none', stroke: '#000', 'stroke-opacity': 0.3, 'stroke-width': 1.2 }, L.back) };
  },
  update(fig, st, J) {
    const { w, h } = fig.H;
    const [ax, ay] = tp(J.headM, -w * 0.3, h * 0.2);
    fig.stepChain(st.c, ax, ay, { gravity: 1100, push: -60 });
    const pts = chainPts(st.c), R = fig.B.headR;
    st.p.setAttribute('d', ribbon(pts, R * 0.62, R * 0.3));
    let m = '';
    for (let i = 1; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], n = norm([-(b[1] - a[1]), b[0] - a[0]]); m += `M${f1(a[0] - n[0] * R * 0.2)},${f1(a[1] - n[1] * R * 0.2)} L${f1(a[0] + n[0] * R * 0.22)},${f1(a[1] + n[1] * R * 0.22 + 3)} `; }
    st.marks.setAttribute('d', m);
    const e = pts[pts.length - 1]; st.tie.setAttribute('cx', e[0]); st.tie.setAttribute('cy', e[1]);
  },
});

/* ===== hair (front) ===== */
definePart('hairFront', 'none', { build() { return {}; } });
definePart('hairFront', 'parted', {
  build(fig, L) {
    const { w, h } = fig.H;
    el('path', { d: `M${-w * 1.03},${-h * 0.02} C${-w * 1.1},${-h * 0.9} ${-w * 0.45},${-h * 1.1} 0,${-h * 1.06} C${w * 0.45},${-h * 1.1} ${w * 1.1},${-h * 0.9} ${w * 1.03},${-h * 0.02} C${w * 0.95},${-h * 0.42} ${w * 0.62},${-h * 0.62} ${w * 0.2},${-h * 0.6} L0,${-h * 0.5} L${-w * 0.2},${-h * 0.6} C${-w * 0.62},${-h * 0.62} ${-w * 0.95},${-h * 0.42} ${-w * 1.03},${-h * 0.02} Z`, fill: fig.pal.hair, ...ln(fig) }, L.headTop);
    el('path', { d: `M${-w * 0.7},${-h * 0.85} Q${-w * 0.35},${-h * 0.98} ${-w * 0.1},${-h * 0.95}`, fill: 'none', stroke: '#fff', 'stroke-opacity': 0.2, 'stroke-width': 1.4, 'stroke-linecap': 'round' }, L.headTop);
    return {};
  },
});
definePart('hairFront', 'fringe', {
  build(fig, L) {
    const { w, h } = fig.H;
    let d = `M${-w * 1.04},${-h * 0.05} C${-w * 1.1},${-h * 0.95} ${w * 1.1},${-h * 0.95} ${w * 1.04},${-h * 0.05}`;
    for (let i = 0; i <= 6; i++) { const x = w * 1.0 - (i * w * 2) / 6; d += ` L${f1(x)},${f1(-h * (i % 2 ? 0.42 : 0.5))}`; }
    el('path', { d: d + ' Z', fill: fig.pal.hair, ...ln(fig) }, L.headTop);
    return {};
  },
});
definePart('hairFront', 'swept', {
  build(fig, L) {
    const { w, h } = fig.H;
    el('path', { d: `M${-w * 1.03},${-h * 0.05} C${-w * 1.1},${-h * 1.0} ${w * 0.9},${-h * 1.15} ${w * 1.05},${-h * 0.2} C${w * 0.7},${-h * 0.6} ${w * 0.1},${-h * 0.75} ${-w * 0.5},${-h * 0.42} C${-w * 0.75},${-h * 0.3} ${-w * 0.9},${-h * 0.2} ${-w * 1.03},${-h * 0.05} Z`, fill: fig.pal.hair, ...ln(fig) }, L.headTop);
    return {};
  },
});
definePart('hairFront', 'receding', {
  build(fig, L) {
    const { w, h } = fig.H;
    [-1, 1].forEach((s) => el('path', { d: `M${s * w * 1.04},${h * 0.15} C${s * w * 1.12},${-h * 0.5} ${s * w * 0.8},${-h * 0.85} ${s * w * 0.45},${-h * 0.95} C${s * w * 0.65},${-h * 0.62} ${s * w * 0.85},${-h * 0.3} ${s * w * 0.9},${h * 0.1} Z`, fill: fig.pal.hair, ...ln(fig) }, L.headTop));
    return {};
  },
});
definePart('hairFront', 'fur', {
  build(fig, L) {
    const { w, h } = fig.H;
    let d = `M${-w * 1.12},${h * 0.5}`;
    const pts = 14;
    for (let i = 0; i <= pts; i++) {
      const a = Math.PI * (1.05 + (i / pts) * 0.9 - 0.05);
      const r = i % 2 ? 1.14 : 1.24;
      d += ` L${f1(Math.cos(a) * w * r)},${f1(Math.sin(a) * h * r * 0.95)}`;
    }
    d += ` L${w * 1.12},${h * 0.5} C${w * 0.95},${-h * 0.1} ${w * 0.55},${-h * 0.55} 0,${-h * 0.5} C${-w * 0.55},${-h * 0.55} ${-w * 0.95},${-h * 0.1} ${-w * 1.12},${h * 0.5} Z`;
    el('path', { d, fill: fig.pal.hair, ...ln(fig) }, L.headTop);
    return {};
  },
});
definePart('hairFront', 'spiky', {
  build(fig, L) {
    const { w, h } = fig.H;
    let d = `M${-w * 1.04},${-h * 0.1}`;
    for (let i = 0; i <= 8; i++) { const t = i / 8, x = -w * 1.04 + t * w * 2.08; d += ` L${f1(x)},${f1(-h * (i % 2 ? 1.38 : 0.95) + Math.abs(t - 0.5) * h * 0.5)}`; }
    d += ` L${w * 1.04},${-h * 0.1} C${w * 0.6},${-h * 0.55} ${-w * 0.6},${-h * 0.55} ${-w * 1.04},${-h * 0.1} Z`;
    el('path', { d, fill: fig.pal.hair, ...ln(fig) }, L.headTop);
    return {};
  },
});

/* ===== headwear ===== */
definePart('headwear', 'none', { build() { return {}; } });
definePart('headwear', 'mukuta', {
  topExtra: 1.25,
  build(fig, L) {
    const { w, h } = fig.H, P = fig.pal;
    const g = el('g', {}, L.headTop);
    const d = `M${-w * 0.98},${-h * 0.6} Q0,${-h * 0.8} ${w * 0.98},${-h * 0.6} L${w * 0.86},${-h * 1.0} L${w * 0.6},${-h * 1.1} L${w * 0.5},${-h * 1.5} L${w * 0.26},${-h * 1.62} L0,${-h * 2.25} L${-w * 0.26},${-h * 1.62} L${-w * 0.5},${-h * 1.5} L${-w * 0.6},${-h * 1.1} L${-w * 0.86},${-h * 1.0} Z`;
    el('path', { d, fill: P.metal, ...ln(fig) }, g);
    el('path', { d, fill: hatch(fig), opacity: 0.6 }, g);
    el('path', { d: `M${-w * 0.92},${-h * 0.74} Q0,${-h * 0.94} ${w * 0.92},${-h * 0.74} M${-w * 0.56},${-h * 1.2} Q0,${-h * 1.34} ${w * 0.56},${-h * 1.2}`, fill: 'none', ...ln(fig, { 'stroke-width': 1.3 }) }, g);
    [[0, -0.96, 0.17], [-0.5, -0.88, 0.1], [0.5, -0.88, 0.1], [0, -1.45, 0.11]].forEach(([x, y, r]) => el('circle', { cx: x * w, cy: y * h, r: r * w, fill: P.gem, ...ln(fig, { 'stroke-width': 1 }) }, g));
    el('circle', { cx: 0, cy: -h * 2.28, r: w * 0.1, fill: P.metal, ...ln(fig, { 'stroke-width': 1 }) }, g);
    [-1, 1].forEach((s) => el('path', { d: `M${s * w * 0.98},${-h * 0.62} q${s * w * 0.25},${h * 0.05} ${s * w * 0.18},${h * 0.32}`, fill: 'none', ...ln(fig, { stroke: P.metal, 'stroke-width': 2.4 }) }, g));
    return {};
  },
});
definePart('headwear', 'tiara', {
  topExtra: 0.25,
  build(fig, L) {
    const { w, h } = fig.H;
    el('path', { d: `M${-w * 0.9},${-h * 0.62} Q0,${-h * 0.95} ${w * 0.9},${-h * 0.62}`, fill: 'none', ...ln(fig, { stroke: fig.pal.metal, 'stroke-width': 3 }) }, L.headTop);
    el('path', { d: `M${-w * 0.12},${-h * 0.8} L0,${-h * 1.05} L${w * 0.12},${-h * 0.8} Z`, fill: fig.pal.metal, ...ln(fig, { 'stroke-width': 1 }) }, L.headTop);
    el('circle', { cx: 0, cy: -h * 0.66, r: w * 0.09, fill: fig.pal.gem }, L.headTop);
    return {};
  },
});
definePart('headwear', 'jata', {
  topExtra: 0.75,
  build(fig, L) {
    const { w, h } = fig.H;
    const g = el('g', {}, L.headTop);
    el('ellipse', { cx: 0, cy: -h * 1.15, rx: w * 0.5, ry: h * 0.42, fill: fig.pal.hair, ...ln(fig) }, g);
    el('ellipse', { cx: 0, cy: -h * 1.5, rx: w * 0.32, ry: h * 0.26, fill: fig.pal.hair, ...ln(fig) }, g);
    el('path', { d: `M${-w * 0.45},${-h * 1.05} q${w * 0.45},${-h * 0.2} ${w * 0.9},0 M${-w * 0.3},${-h * 1.4} q${w * 0.3},${-h * 0.12} ${w * 0.6},0`, fill: 'none', stroke: fig.pal.line, 'stroke-opacity': 0.4, 'stroke-width': 1.2 }, g);
    el('path', { d: `M${-w * 0.42},${-h * 0.95} Q0,${-h * 0.88} ${w * 0.42},${-h * 0.95}`, fill: 'none', ...ln(fig, { stroke: '#8a5a2b', 'stroke-width': 2.6 }) }, g);
    return {};
  },
});
definePart('headwear', 'turban', {
  topExtra: 0.55,
  build(fig, L) {
    const { w, h } = fig.H, c = fig.pal.drape;
    el('path', { d: `M${-w * 1.08},${-h * 0.35} C${-w * 1.2},${-h * 1.55} ${w * 1.2},${-h * 1.55} ${w * 1.08},${-h * 0.35} Q0,${-h * 0.62} ${-w * 1.08},${-h * 0.35} Z`, fill: c, ...ln(fig) }, L.headTop);
    el('path', { d: `M${-w * 0.95},${-h * 0.62} Q0,${-h * 1.2} ${w * 0.9},${-h * 1.05} M${-w * 0.9},${-h * 0.9} Q${-w * 0.1},${-h * 1.4} ${w * 0.7},${-h * 1.32}`, fill: 'none', stroke: fig.pal.line, 'stroke-opacity': 0.45, 'stroke-width': 1.3 }, L.headTop);
    el('circle', { cx: 0, cy: -h * 0.72, r: w * 0.12, fill: fig.pal.gem, ...ln(fig, { 'stroke-width': 1 }) }, L.headTop);
    return {};
  },
});
definePart('headwear', 'circlet', {
  build(fig, L) {
    const { w, h } = fig.H;
    el('path', { d: `M${-w * 1.0},${-h * 0.45} Q0,${-h * 0.72} ${w * 1.0},${-h * 0.45}`, fill: 'none', ...ln(fig, { stroke: fig.pal.metal, 'stroke-width': 2.6 }) }, L.headTop);
    return {};
  },
});
definePart('headwear', 'horns', {
  topExtra: 0.65,
  build(fig, L) {
    const { w, h } = fig.H;
    [-1, 1].forEach((s) => el('path', { d: `M${s * w * 0.45},${-h * 0.8} C${s * w * 0.6},${-h * 1.4} ${s * w * 1.2},${-h * 1.55} ${s * w * 1.35},${-h * 1.3} C${s * w * 1.0},${-h * 1.3} ${s * w * 0.85},${-h * 1.0} ${s * w * 0.75},${-h * 0.62} Z`, fill: '#efe6d2', ...ln(fig) }, L.headTop));
    return {};
  },
});

/* ===== ears ===== */
definePart('ears', 'human', {
  build(fig, L) {
    const { w, h } = fig.H;
    fig.earPts = [-1, 1].map((s) => { el('ellipse', { cx: s * w * 0.98, cy: h * 0.08, rx: w * 0.17, ry: h * 0.26, fill: fig.pal.skin, ...ln(fig) }, L.headUnder); return [s * w * 1.0, h * 0.28]; });
    return {};
  },
});
definePart('ears', 'pointed', {
  build(fig, L) {
    const { w, h } = fig.H;
    fig.earPts = [-1, 1].map((s) => { el('path', { d: `M${s * w * 0.9},${-h * 0.1} L${s * w * 1.45},${-h * 0.45} L${s * w * 1.0},${h * 0.35} Z`, fill: fig.pal.skin, ...ln(fig) }, L.headUnder); return [s * w * 1.0, h * 0.3]; });
    return {};
  },
});
definePart('ears', 'monkey', {
  build(fig, L) {
    const { w, h } = fig.H;
    fig.earPts = [-1, 1].map((s) => {
      el('circle', { cx: s * w * 1.05, cy: -h * 0.02, r: w * 0.36, fill: fig.pal.hair, ...ln(fig) }, L.headUnder);
      el('circle', { cx: s * w * 1.05, cy: -h * 0.02, r: w * 0.2, fill: fig.pal.muzzle }, L.headUnder);
      return [s * w * 1.1, h * 0.3];
    });
    return {};
  },
});
definePart('ears', 'animal', {
  build(fig, L) {
    const { w, h } = fig.H;
    fig.earPts = [];
    [-1, 1].forEach((s) => {
      el('path', { d: `M${s * w * 0.25},${-h * 0.85} L${s * w * 0.75},${-h * 1.6} L${s * w * 0.95},${-h * 0.45} Z`, fill: fig.pal.hair, ...ln(fig) }, L.headUnder);
      el('path', { d: `M${s * w * 0.42},${-h * 0.85} L${s * w * 0.72},${-h * 1.35} L${s * w * 0.82},${-h * 0.62} Z`, fill: fig.pal.muzzle }, L.headUnder);
    });
    return {};
  },
});
definePart('ears', 'none', { build(fig) { fig.earPts = []; return {}; } });

/* ===== face type ===== */
definePart('face', 'human', { build() { return {}; } });
definePart('face', 'monkey', {
  build(fig, L) {
    const { w, h } = fig.H;
    fig.F.eyeY = -h * 0.12; fig.F.mouthY = h * 0.6; fig.F.noseY = h * 0.3;
    el('path', { d: `M${-w * 0.95},${-h * 0.05} C${-w * 0.9},${-h * 0.5} ${-w * 0.2},${-h * 0.55} 0,${-h * 0.3} C${w * 0.2},${-h * 0.55} ${w * 0.9},${-h * 0.5} ${w * 0.95},${-h * 0.05} C${w * 0.95},${h * 0.3} ${w * 0.75},${h * 0.95} 0,${h * 0.95} C${-w * 0.75},${h * 0.95} ${-w * 0.95},${h * 0.3} ${-w * 0.95},${-h * 0.05} Z`, fill: fig.pal.muzzle, ...ln(fig, { 'stroke-width': 1.4 }) }, L.faceUnder);
    fig.F.nose = 'monkey';
    return {};
  },
});
definePart('face', 'animal', {
  build(fig, L) {
    const { w, h } = fig.H;
    fig.F.mouthY = h * 0.66; fig.F.noseY = h * 0.32;
    el('ellipse', { cx: 0, cy: h * 0.5, rx: w * 0.5, ry: h * 0.38, fill: fig.pal.muzzle, ...ln(fig, { 'stroke-width': 1.4 }) }, L.faceUnder);
    fig.F.nose = 'animal';
    return {};
  },
});

/* ===== facial hair (beard under the mouth, moustache over it) ===== */
definePart('facialHair', 'none', { build() { return {}; } });
const moustache = (fig, L) => {
  const { w, h } = fig.H, y = fig.F.mouthY - h * 0.1;
  el('path', { d: `M0,${y - h * 0.06} C${-w * 0.2},${y - h * 0.12} ${-w * 0.42},${y - h * 0.02} ${-w * 0.5},${y + h * 0.14} C${-w * 0.32},${y + h * 0.04} ${-w * 0.15},${y + h * 0.04} 0,${y + h * 0.02} C${w * 0.15},${y + h * 0.04} ${w * 0.32},${y + h * 0.04} ${w * 0.5},${y + h * 0.14} C${w * 0.42},${y - h * 0.02} ${w * 0.2},${y - h * 0.12} 0,${y - h * 0.06} Z`, fill: fig.pal.hair, ...ln(fig, { 'stroke-width': 1.2 }) }, L.faceOver);
};
definePart('facialHair', 'moustache', { build(fig, L) { moustache(fig, L); return {}; } });
definePart('facialHair', 'beard', {
  build(fig, L) {
    const { w, h } = fig.H;
    el('path', { d: `M${-w * 0.98},${h * 0.05} C${-w * 0.95},${h * 0.85} ${-w * 0.5},${h * 1.25} 0,${h * 1.28} C${w * 0.5},${h * 1.25} ${w * 0.95},${h * 0.85} ${w * 0.98},${h * 0.05} C${w * 0.8},${h * 0.45} ${w * 0.4},${h * 0.5} 0,${h * 0.46} C${-w * 0.4},${h * 0.5} ${-w * 0.8},${h * 0.45} ${-w * 0.98},${h * 0.05} Z`, fill: fig.pal.hair, ...ln(fig) }, L.faceUnder);
    moustache(fig, L);
    return {};
  },
});
definePart('facialHair', 'longbeard', {
  build(fig, L) {
    const { w, h } = fig.H;
    const g = el('g', {}, L.faceUnder);
    el('path', { d: `M${-w * 0.98},${h * 0.0} C${-w * 1.0},${h * 1.1} ${-w * 0.6},${h * 1.9} ${-w * 0.1},${h * 2.55} L${w * 0.05},${h * 2.2} L${w * 0.18},${h * 2.5} C${w * 0.6},${h * 1.9} ${w * 1.0},${h * 1.1} ${w * 0.98},${h * 0.0} C${w * 0.8},${h * 0.45} ${w * 0.4},${h * 0.52} 0,${h * 0.48} C${-w * 0.4},${h * 0.52} ${-w * 0.8},${h * 0.45} ${-w * 0.98},${h * 0.0} Z`, fill: fig.pal.hair, ...ln(fig) }, g);
    el('path', { d: `M${-w * 0.5},${h * 0.9} Q${-w * 0.35},${h * 1.6} ${-w * 0.1},${h * 2.1} M${w * 0.4},${h * 0.9} Q${w * 0.3},${h * 1.5} ${w * 0.1},${h * 2.0} M0,${h * 0.75} L0,${h * 1.6}`, fill: 'none', stroke: fig.pal.line, 'stroke-opacity': 0.35, 'stroke-width': 1.1 }, g);
    moustache(fig, L);
    return { g };
  },
  update(fig, st) { st.g.setAttribute('transform', `rotate(${f1(clamp(-fig.headVel * 0.04, -8, 8))} 0 ${fig.H.h * 0.4})`); },
});
definePart('facialHair', 'stubble', {
  build(fig, L) {
    const { w, h } = fig.H;
    el('path', { d: `M${-w * 0.92},${h * 0.2} C${-w * 0.8},${h * 0.9} ${w * 0.8},${h * 0.9} ${w * 0.92},${h * 0.2} C${w * 0.6},${h * 0.6} ${-w * 0.6},${h * 0.6} ${-w * 0.92},${h * 0.2} Z`, fill: fig.pal.hair, opacity: 0.25 }, L.faceUnder);
    return {};
  },
});

/* ===== face marks ===== */
definePart('faceMark', 'none', { build() { return {}; } });
definePart('faceMark', 'bindi', { build(fig, L) { el('circle', { cx: 0, cy: -fig.H.h * 0.36, r: fig.H.w * 0.08, fill: fig.pal.gem }, L.faceOver); return {}; } });
definePart('faceMark', 'vaishnava', {
  build(fig, L) {
    const { w, h } = fig.H;
    el('path', { d: `M${-w * 0.14},${-h * 0.62} L${-w * 0.08},${-h * 0.24} Q0,${-h * 0.16} ${w * 0.08},${-h * 0.24} L${w * 0.14},${-h * 0.62}`, fill: 'none', stroke: '#fbf3e4', 'stroke-width': 2, 'stroke-linecap': 'round' }, L.faceOver);
    el('path', { d: `M0,${-h * 0.58} L0,${-h * 0.26}`, stroke: '#d62828', 'stroke-width': 2, 'stroke-linecap': 'round' }, L.faceOver);
    return {};
  },
});
definePart('faceMark', 'tripundra', {
  build(fig, L) {
    const { w, h } = fig.H;
    [-0.5, -0.42, -0.34].forEach((y) => el('path', { d: `M${-w * 0.5},${h * y} Q0,${h * (y - 0.04)} ${w * 0.5},${h * y}`, fill: 'none', stroke: '#f3eee4', 'stroke-width': 1.6, 'stroke-linecap': 'round' }, L.faceOver));
    el('circle', { cx: 0, cy: -h * 0.42, r: w * 0.06, fill: '#d62828' }, L.faceOver);
    return {};
  },
});
definePart('faceMark', 'warpaint', {
  build(fig, L) {
    const { w, h } = fig.H;
    [-1, 1].forEach((s) => el('path', { d: `M${s * w * 0.35},${h * 0.25} l${s * w * 0.35},${-h * 0.05} M${s * w * 0.38},${h * 0.36} l${s * w * 0.32},${-h * 0.04}`, stroke: '#c62828', 'stroke-width': 2.2, 'stroke-linecap': 'round' }, L.faceOver));
    return {};
  },
});

/* ===== upper garments (torso space) ===== */
function torsoOutline(B, top = 1, bottom = 0.0, neck = 'round', widen = 1) {
  const T = B.torso, sw = (B.shoulderW / 2) * widen, cw = (B.chestW / 2) * widen, ww = (B.waistW / 2 + B.belly * 7) * widen, hw = (B.hipW / 2) * widen;
  const yb = -T * bottom + (bottom === 0 ? 3 : 0);
  const sideAt = (y) => { const t = clamp(-y / T, 0, 1); return t > 0.72 ? lerp(cw, sw, (t - 0.72) / 0.28) : t > 0.3 ? lerp(ww, cw, (t - 0.3) / 0.42) : lerp(hw, ww, t / 0.3); };
  const pts = [];
  const ys = [-T + 5, -T * 0.72, -T * 0.5, -T * 0.3, -T * 0.12, yb].filter((y) => y >= -T * top - 0.1 && y <= yb + 0.1);
  ys.forEach((y) => pts.push([-sideAt(y), y]));
  const right = ys.slice().reverse().map((y) => [sideAt(y), y]);
  let d = `M${f1(-sw * 0.5)},${f1(-T)} L${f1(-sw)},${f1(-T + 5)}`;
  pts.slice(1).forEach((p) => (d += ` L${f1(p[0])},${f1(p[1])}`));
  right.slice(0, -1).forEach((p) => (d += ` L${f1(p[0])},${f1(p[1])}`));
  d += ` L${f1(sw)},${f1(-T + 5)} L${f1(sw * 0.5)},${f1(-T)}`;
  if (neck === 'scoop') d += ` Q0,${f1(-T + 15)} ${f1(-sw * 0.5)},${f1(-T)} Z`;
  else if (neck === 'v') d += ` L0,${f1(-T * 0.7)} Z`;
  else d += ` Q0,${f1(-T + 5)} ${f1(-sw * 0.5)},${f1(-T)} Z`;
  return { d, yb, sideAt };
}
definePart('upper', 'bare', {
  build(fig, L) {
    const B = fig.B, T = B.torso, cw = B.chestW / 2;
    if (!B.bust) {
      el('path', { d: `M${-cw * 0.8},${-T * 0.66} Q${-cw * 0.38},${-T * 0.56} -2,${-T * 0.64} M${cw * 0.8},${-T * 0.66} Q${cw * 0.38},${-T * 0.56} 2,${-T * 0.64} M0,${-T * 0.5} L0,${-T * 0.36}`, fill: 'none', stroke: fig.pal.skinShade, 'stroke-width': 1.4, 'stroke-linecap': 'round', opacity: 0.8 }, L.torso);
    }
    el('circle', { cx: 0, cy: -T * 0.2, r: 1.2, fill: fig.pal.skinShade }, L.torso);
    return {};
  },
});
const sleeves = (fig, L, kind) => ({ kind, s: [0, 1].map(() => el('path', { fill: fig.pal.upper, ...ln(fig) }, L.armsOver)) });
const updSleeves = (fig, st, J) => st.s.forEach((p, i) => {
  const B = fig.B;
  if (st.kind === 'short') p.setAttribute('d', capsule(J.S[i], mix2(J.S[i], J.E[i], 0.34), B.armW * 1.18, B.armW * 1.12, 1));
  else if (st.kind === 'long') p.setAttribute('d', capsule(J.S[i], J.E[i], B.armW * 1.3, B.armW * 1.15) + capsule(J.E[i], mix2(J.E[i], J.W[i], 0.92), B.armW * 1.15, B.armW * 1.0));
  else if (st.kind === 'wide') p.setAttribute('d', capsule(J.S[i], J.E[i], B.armW * 1.4, B.armW * 1.35) + capsule(J.E[i], mix2(J.E[i], J.W[i], 0.85), B.armW * 1.4, B.armW * 1.9, 1));
});
definePart('upper', 'blouse', {
  build(fig, L) {
    const o = torsoOutline(fig.B, 1, 0.55, 'scoop', 1.03);
    el('path', { d: o.d, fill: fig.pal.upper, ...ln(fig) }, L.torso);
    el('path', { d: o.d, fill: hatch(fig) }, L.torso);
    el('path', { d: `M${f1(-o.sideAt(o.yb))},${f1(o.yb)} L${f1(o.sideAt(o.yb))},${f1(o.yb)}`, stroke: fig.pal.upperTrim, 'stroke-width': 3 }, L.torso);
    return sleeves(fig, L, 'short');
  },
  update: updSleeves,
});
definePart('upper', 'shirt', {
  build(fig, L) {
    const o = torsoOutline(fig.B, 1, 0.02, 'round', 1.04);
    el('path', { d: o.d, fill: fig.pal.upper, ...ln(fig) }, L.torso);
    el('path', { d: o.d, fill: hatch(fig) }, L.torso);
    const T = fig.B.torso;
    el('path', { d: `M${-fig.B.shoulderW * 0.22},${-T + 1} L0,${-T + 9} L${fig.B.shoulderW * 0.22},${-T + 1}`, fill: 'none', stroke: fig.pal.upperTrim, 'stroke-width': 2 }, L.torso);
    return sleeves(fig, L, 'long');
  },
  update: updSleeves,
});
definePart('upper', 'robeTop', {
  build(fig, L) {
    const o = torsoOutline(fig.B, 1, 0, 'v', 1.06);
    el('path', { d: o.d, fill: fig.pal.upper, ...ln(fig) }, L.torso);
    el('path', { d: o.d, fill: hatch(fig) }, L.torso);
    const T = fig.B.torso, sw = fig.B.shoulderW / 2;
    el('path', { d: `M${f1(-sw * 0.5)},${-T} L0,${f1(-T * 0.7)} L${f1(sw * 0.5)},${-T}`, fill: 'none', stroke: fig.pal.upperTrim, 'stroke-width': 3 }, L.torso);
    return sleeves(fig, L, 'wide');
  },
  update: updSleeves,
});
definePart('upper', 'armor', {
  build(fig, L) {
    const o = torsoOutline(fig.B, 1, 0.1, 'round', 1.06);
    el('path', { d: o.d, fill: fig.pal.metal, ...ln(fig) }, L.torso);
    const T = fig.B.torso, cw = fig.B.chestW / 2;
    el('path', { d: `M${-cw * 0.8},${-T * 0.62} Q0,${-T * 0.5} ${cw * 0.8},${-T * 0.62} M${-cw * 0.7},${-T * 0.42} Q0,${-T * 0.32} ${cw * 0.7},${-T * 0.42} M0,${-T * 0.95} L0,${-T * 0.15}`, fill: 'none', ...ln(fig, { 'stroke-width': 1.4 }) }, L.torso);
    el('circle', { cx: 0, cy: -T * 0.72, r: 4, fill: fig.pal.gem, ...ln(fig, { 'stroke-width': 1 }) }, L.torso);
    return sleeves(fig, L, 'short');
  },
  update: updSleeves,
});
definePart('upper', 'none', { build() { return {}; } });

/* ===== lower garments (body space, follow the legs) ===== */
function legNormal(J, i) { const s = i ? 1 : -1, d = norm(sub(J.K[i], J.Hp[i])); let n = [d[1], -d[0]]; if (Math.sign(n[0]) !== s) n = mul(n, -1); return n; }
definePart('lower', 'dhoti', {
  build(fig, L) {
    const P = fig.pal;
    const legs = [0, 1].map(() => ({ p: el('path', { fill: P.lower, ...ln(fig) }, L.lower), h: el('path', { fill: hatch(fig) }, L.lower), cuff: el('path', { fill: 'none', stroke: P.lowerTrim, 'stroke-width': 3, 'stroke-linecap': 'round' }, L.lower), fold: el('path', { fill: 'none', stroke: P.line, 'stroke-opacity': 0.35, 'stroke-width': 1.1 }, L.lower) }));
    // the seat: cloth that bridges the two legs, so no crotch shows between them
    const seat = el('path', { fill: P.lower }, L.lower), seatH = el('path', { fill: hatch(fig) }, L.lower);
    const seatFold = el('path', { fill: 'none', stroke: P.line, 'stroke-opacity': 0.3, 'stroke-width': 1.1, 'stroke-linecap': 'round' }, L.lower);
    const band = el('path', { fill: P.lower, ...ln(fig) }, L.lower);
    const bandTrim = el('path', { fill: 'none', stroke: P.lowerTrim, 'stroke-width': 2.4 }, L.lower);
    const pleat = fig.chain(5, fig.B.thigh * 0.17, 0.7);
    const pleatP = el('path', { fill: P.lower, ...ln(fig, { stroke: P.lowerTrim, 'stroke-width': 2.2 }) }, L.lower);
    return { legs, seat, seatH, seatFold, band, bandTrim, pleat, pleatP };
  },
  update(fig, st, J) {
    const B = fig.B, T = B.torso;
    st.legs.forEach((g, i) => {
      const s = i ? 1 : -1, n = legNormal(J, i), K = J.K[i], C = mix2(K, J.A[i], 0.6);
      const nk = norm(sub(J.A[i], K)); let nc = [nk[1], -nk[0]]; if (Math.sign(nc[0]) !== s) nc = mul(nc, -1);
      const waist = tp(J.torsoM, s * (B.hipW / 2 + 3), -T * 0.12);
      const crotch = add(J.P, [s * 2, B.legW * 0.6]);
      const pts = [waist, add(J.Hp[i], add(mul(n, B.legW * 0.95), [0, 4])), add(K, mul(n, B.legW * 1.05)), add(C, mul(nc, B.legW * 0.78)), add(C, mul(nc, -B.legW * 0.62)), add(K, mul(n, -B.legW * 0.72)), crotch];
      const d = smooth(pts, true);
      g.p.setAttribute('d', d); g.h.setAttribute('d', d);
      const c0 = add(C, mul(nc, B.legW * 0.78)), c1 = add(C, mul(nc, -B.legW * 0.62));
      g.cuff.setAttribute('d', `M${f1(c0[0])},${f1(c0[1])} L${f1(c1[0])},${f1(c1[1])}`);
      const kk = add(K, mul(n, -B.legW * 0.2));
      g.fold.setAttribute('d', `M${f1(waist[0] * 0.5)},${f1(waist[1] + 8)} Q${f1(kk[0])},${f1(kk[1] - 18)} ${f1(kk[0])},${f1(kk[1] + 6)}`);
    });
    {
      // inner edge of each leg a little below the crotch, pushed into the leg's own fill to hide its outline
      const inner = [0, 1].map((i) => { const s = i ? 1 : -1, n = legNormal(J, i), cr = add(J.P, [s * 2, B.legW * 0.6]), ki = add(J.K[i], mul(n, -B.legW * 0.72)); return add(mix2(cr, ki, 0.42), [s * 5, 0]); });
      const top0 = tp(J.torsoM, -B.hipW * 0.32, -T * 0.13), top1 = tp(J.torsoM, B.hipW * 0.32, -T * 0.13);
      const mid = mix2(inner[0], inner[1], 0.5), low = [mid[0], Math.max(mid[1], J.P[1] + B.legW * 1.2) + 4];
      const d = `M${f1(top0[0])},${f1(top0[1])} L${f1(top1[0])},${f1(top1[1])} L${f1(inner[1][0])},${f1(inner[1][1])} Q${f1(low[0] + 3)},${f1(low[1])} ${f1(low[0])},${f1(low[1])} Q${f1(low[0] - 3)},${f1(low[1])} ${f1(inner[0][0])},${f1(inner[0][1])} Z`;
      st.seat.setAttribute('d', d); st.seatH.setAttribute('d', d);
      const f0 = add(J.P, [0, -B.legW * 0.6]);
      st.seatFold.setAttribute('d', `M${f1(f0[0] - 3)},${f1(f0[1])} Q${f1(low[0] - 1)},${f1((f0[1] + low[1]) / 2)} ${f1(low[0] + 1)},${f1(low[1] - 2)}`);
    }
    const wl = tp(J.torsoM, -B.hipW / 2 - 3, -T * 0.18), wr = tp(J.torsoM, B.hipW / 2 + 3, -T * 0.18), bl = tp(J.torsoM, -B.hipW / 2 - 3, -T * 0.08), br = tp(J.torsoM, B.hipW / 2 + 3, -T * 0.08);
    st.band.setAttribute('d', `M${f1(wl[0])},${f1(wl[1])} L${f1(wr[0])},${f1(wr[1])} L${f1(br[0])},${f1(br[1])} L${f1(bl[0])},${f1(bl[1])} Z`);
    st.bandTrim.setAttribute('d', `M${f1(bl[0])},${f1(bl[1])} L${f1(br[0])},${f1(br[1])}`);
    const [ax, ay] = tp(J.torsoM, B.hipW * 0.08, -T * 0.1);
    fig.stepChain(st.pleat, ax, ay, { gravity: 900, wind: 0.6 });
    st.pleatP.setAttribute('d', ribbon(chainPts(st.pleat), B.legW * 0.55, B.legW * 0.95, 0.8, J.t * 2));
  },
});
function skirtPart({ flare = 10, pleats = 3, trim = true, length = 1 }) {
  return {
    build(fig, L) {
      const P = fig.pal;
      return { p: el('path', { fill: P.lower, ...ln(fig) }, L.lower), h: el('path', { fill: hatch(fig) }, L.lower), hem: el('path', { fill: 'none', stroke: P.lowerTrim, 'stroke-width': 6, 'stroke-linecap': 'round', opacity: trim ? 1 : 0 }, L.lower), pl: el('path', { fill: 'none', stroke: P.line, 'stroke-opacity': 0.4, 'stroke-width': 1.2 }, L.lower), plTrim: el('path', { fill: 'none', stroke: P.lowerTrim, 'stroke-width': 3 }, L.lower) };
    },
    update(fig, st, J) {
      const B = fig.B, T = B.torso;
      const wl = tp(J.torsoM, -B.hipW / 2 - 2, -T * 0.16), wr = tp(J.torsoM, B.hipW / 2 + 2, -T * 0.16);
      const hl = tp(J.torsoM, -B.hipW / 2 - 6, 8), hr = tp(J.torsoM, B.hipW / 2 + 6, 8);
      const xs = [J.A[0][0], J.A[1][0]];
      const groundY = Math.max(J.A[0][1], J.A[1][1]);
      const hemY = lerp(J.P[1] + B.thigh * 0.95, groundY - 3, length);
      const hemL = [Math.min(...xs) - B.legW * 0.6 - flare, hemY], hemR = [Math.max(...xs) + B.legW * 0.6 + flare, hemY];
      const midL = [lerp(hl[0], hemL[0], 0.5) - 2, lerp(hl[1], hemY, 0.5)], midR = [lerp(hr[0], hemR[0], 0.5) + 2, lerp(hr[1], hemY, 0.5)];
      const hemM = [(hemL[0] + hemR[0]) / 2, hemY + 3];
      const d = smooth([wl, hl, midL, hemL, hemM, hemR, midR, hr, wr], true);
      st.p.setAttribute('d', d); st.h.setAttribute('d', d);
      st.hem.setAttribute('d', `M${f1(hemL[0] + 3)},${f1(hemY - 3)} Q${f1(hemM[0])},${f1(hemY + 1)} ${f1(hemR[0] - 3)},${f1(hemY - 3)}`);
      let pl = '';
      for (let j = 0; j < pleats; j++) {
        const sx = lerp(wl[0], wr[0], 0.55 + j * 0.07), sy = lerp(wl[1], wr[1], 0.55 + j * 0.07);
        const ex = lerp(hemL[0], hemR[0], 0.48 + j * 0.1);
        pl += `M${f1(sx)},${f1(sy + 4)} Q${f1(sx + (ex - sx) * 0.4)},${f1(lerp(sy, hemY, 0.5))} ${f1(ex)},${f1(hemY)} `;
      }
      st.pl.setAttribute('d', pl);
      if (pleats) { const ex = lerp(hemL[0], hemR[0], 0.48 + pleats * 0.1); st.plTrim.setAttribute('d', `M${f1(lerp(wl[0], wr[0], 0.55 + pleats * 0.07))},${f1(lerp(wl[1], wr[1], 0.6) + 4)} Q${f1(ex - 4)},${f1(lerp(wl[1], hemY, 0.5))} ${f1(ex)},${f1(hemY)}`); }
    },
  };
}
definePart('lower', 'saree', skirtPart({ flare: 12, pleats: 3 }));
definePart('lower', 'robe', skirtPart({ flare: 4, pleats: 0 }));
definePart('lower', 'skirt', skirtPart({ flare: 10, pleats: 0, length: 0.55 }));
definePart('lower', 'pants', {
  build(fig, L) { return { l: [0, 1].map(() => el('path', { fill: fig.pal.lower, ...ln(fig) }, L.lower)), band: el('path', { fill: fig.pal.lower, ...ln(fig) }, L.lower) }; },
  update(fig, st, J) {
    const B = fig.B, T = B.torso;
    st.l.forEach((p, i) => p.setAttribute('d', capsule(J.Hp[i], J.K[i], B.legW * 1.3, B.legW * 1.15) + capsule(J.K[i], mix2(J.K[i], J.A[i], 0.95), B.legW * 1.12, B.legW * 1.0)));
    const a = tp(J.torsoM, -B.hipW / 2 - 2, -T * 0.14), b = tp(J.torsoM, B.hipW / 2 + 2, -T * 0.14), c = add(J.Hp[1], [B.legW * 0.6, 4]), d = add(J.Hp[0], [-B.legW * 0.6, 4]);
    st.band.setAttribute('d', smooth([a, b, c, add(J.P, [0, B.legW * 0.7]), d], true));
  },
});
definePart('lower', 'shorts', {
  build(fig, L) { return { l: [0, 1].map(() => el('path', { fill: fig.pal.lower, ...ln(fig) }, L.lower)), band: el('path', { fill: fig.pal.lower, ...ln(fig) }, L.lower) }; },
  update(fig, st, J) {
    const B = fig.B, T = B.torso;
    st.l.forEach((p, i) => p.setAttribute('d', capsule(J.Hp[i], mix2(J.Hp[i], J.K[i], 0.75), B.legW * 1.35, B.legW * 1.3, 1)));
    const a = tp(J.torsoM, -B.hipW / 2 - 2, -T * 0.14), b = tp(J.torsoM, B.hipW / 2 + 2, -T * 0.14), c = add(J.Hp[1], [B.legW * 0.6, 4]), d = add(J.Hp[0], [-B.legW * 0.6, 4]);
    st.band.setAttribute('d', smooth([a, b, c, add(J.P, [0, B.legW * 0.7]), d], true));
  },
});
definePart('lower', 'loincloth', {
  build(fig, L) { return { band: el('path', { fill: fig.pal.lower, ...ln(fig) }, L.lower), c: fig.chain(5, fig.B.thigh * 0.16, 0.7), p: el('path', { fill: fig.pal.lower, ...ln(fig, { stroke: fig.pal.lowerTrim, 'stroke-width': 2 }) }, L.lower) }; },
  update(fig, st, J) {
    const B = fig.B, T = B.torso;
    const a = tp(J.torsoM, -B.hipW / 2 - 2, -T * 0.14), b = tp(J.torsoM, B.hipW / 2 + 2, -T * 0.14), c = tp(J.torsoM, B.hipW / 2 + 3, 4), d = tp(J.torsoM, -B.hipW / 2 - 3, 4);
    st.band.setAttribute('d', smooth([a, b, c, add(J.P, [0, 10]), d], true));
    const [ax, ay] = tp(J.torsoM, 0, -T * 0.05);
    fig.stepChain(st.c, ax, ay, { gravity: 900, wind: 0.7 });
    st.p.setAttribute('d', ribbon(chainPts(st.c), B.hipW * 0.5, B.hipW * 0.6));
  },
});
definePart('lower', 'none', { build() { return {}; } });

/* ===== drapes: cloth with physics ===== */
definePart('drape', 'none', { build() { return {}; } });
definePart('drape', 'angavastram', {
  build(fig, L) {
    const B = fig.B, T = B.torso, sw = B.shoulderW / 2, P = fig.pal;
    el('path', { d: `M${-sw * 0.5},${-T + 3} Q0,${-T - 7} ${sw * 0.5},${-T + 3}`, fill: 'none', stroke: P.drape, 'stroke-width': 8, 'stroke-linecap': 'round' }, L.backTorso);
    const ends = [0, 1].map(() => ({ c: fig.chain(9, T * 0.115, 0.6), p: el('path', { fill: P.drape, ...ln(fig, { stroke: P.drapeTrim, 'stroke-width': 2 }) }, L.lower), h: el('path', { fill: hatch(fig) }, L.lower) }));
    return { ends };
  },
  update(fig, st, J) {
    const B = fig.B, T = B.torso, sw = B.shoulderW / 2;
    st.ends.forEach((e, i) => {
      const s = i ? 1 : -1;
      const [ax, ay] = tp(J.torsoM, s * sw * 0.55, -T + 3);
      fig.stepChain(e.c, ax, ay, { gravity: 850, push: s * 70, wind: 1 });
      const d = ribbon(chainPts(e.c), B.armW * 0.75, B.armW * 1.15, 0.6, J.t * 2.4 + i);
      e.p.setAttribute('d', d); e.h.setAttribute('d', d);
    });
  },
});
definePart('drape', 'pallu', {
  build(fig, L) {
    const B = fig.B, T = B.torso, sw = B.shoulderW / 2, cw = B.chestW / 2, P = fig.pal;
    const d = `M${-sw * 1.0},${-T + 4} L${-sw * 0.4},${-T + 1} C${-cw * 0.1},${-T * 0.7} ${cw * 0.6},${-T * 0.5} ${cw * 1.05},${-T * 0.38} L${cw * 1.0},${-T * 0.14} C${cw * 0.3},${-T * 0.3} ${-sw * 0.6},${-T * 0.6} ${-sw * 1.0},${-T + 4} Z`;
    el('path', { d, fill: P.drape, ...ln(fig) }, L.torsoOver);
    el('path', { d, fill: hatch(fig) }, L.torsoOver);
    el('path', { d: `M${-sw * 0.4},${-T + 1} C${-cw * 0.1},${-T * 0.7} ${cw * 0.6},${-T * 0.5} ${cw * 1.05},${-T * 0.38}`, fill: 'none', stroke: P.drapeTrim, 'stroke-width': 3 }, L.torsoOver);
    return { c: fig.chain(11, T * 0.13, 0.5), p: el('path', { fill: P.drape, ...ln(fig, { stroke: P.drapeTrim, 'stroke-width': 2.2 }) }, L.back), h: el('path', { fill: hatch(fig) }, L.back) };
  },
  update(fig, st, J) {
    const B = fig.B, T = B.torso;
    const [ax, ay] = tp(J.torsoM, -B.shoulderW * 0.5, -T + 4);
    fig.stepChain(st.c, ax, ay, { gravity: 650, push: -120, wind: 1.4 });
    const d = ribbon(chainPts(st.c), B.armW * 1.3, B.armW * 2.6, 1.5, J.t * 2);
    st.p.setAttribute('d', d); st.h.setAttribute('d', d);
  },
});
definePart('drape', 'shawl', {
  build(fig, L) {
    const B = fig.B, T = B.torso, sw = B.shoulderW / 2, cw = B.chestW / 2, hw = B.hipW / 2, P = fig.pal;
    const d = `M${-sw * 1.05},${-T + 3} L${-sw * 0.2},${-T + 1} C${cw * 0.2},${-T * 0.6} ${hw * 0.8},${-T * 0.3} ${hw * 1.1},${-T * 0.05} L${hw * 0.9},${6} C${hw * 0.1},${-T * 0.15} ${-cw * 0.6},${-T * 0.4} ${-sw * 1.05},${-T * 0.75} Z`;
    el('path', { d, fill: P.drape, ...ln(fig) }, L.torsoOver);
    el('path', { d, fill: hatch(fig) }, L.torsoOver);
    el('path', { d: `M${-sw * 0.2},${-T + 1} C${cw * 0.2},${-T * 0.6} ${hw * 0.8},${-T * 0.3} ${hw * 1.1},${-T * 0.05}`, fill: 'none', stroke: P.drapeTrim, 'stroke-width': 2.5 }, L.torsoOver);
    return { c: fig.chain(7, T * 0.12, 0.6), p: el('path', { fill: P.drape, ...ln(fig, { stroke: P.drapeTrim, 'stroke-width': 2 }) }, L.back) };
  },
  update(fig, st, J) {
    const B = fig.B, T = B.torso;
    const [ax, ay] = tp(J.torsoM, -B.shoulderW * 0.52, -T + 6);
    fig.stepChain(st.c, ax, ay, { gravity: 800, push: -80 });
    st.p.setAttribute('d', ribbon(chainPts(st.c), B.armW * 1.3, B.armW * 1.9));
  },
});
definePart('drape', 'cape', {
  build(fig, L) { return { c: fig.chain(9, fig.B.torso * 0.15, 0.45), p: el('path', { fill: fig.pal.drape, ...ln(fig, { stroke: fig.pal.drapeTrim, 'stroke-width': 2.2 }) }, L.back), h: el('path', { fill: hatch(fig) }, L.back) }; },
  update(fig, st, J) {
    const B = fig.B, T = B.torso;
    const [ax, ay] = tp(J.torsoM, 0, -T + 4);
    fig.stepChain(st.c, ax, ay, { gravity: 600, push: -160, wind: 1.6 });
    const d = ribbon(chainPts(st.c), B.shoulderW * 0.95, B.shoulderW * 1.5, 2.2, J.t * 2);
    st.p.setAttribute('d', d); st.h.setAttribute('d', d);
  },
});
definePart('drape', 'sash', {
  build(fig, L) { return { c: fig.chain(6, fig.B.torso * 0.12, 0.6), p: el('path', { fill: fig.pal.drape, ...ln(fig, { stroke: fig.pal.drapeTrim, 'stroke-width': 2 }) }, L.lower) }; },
  update(fig, st, J) {
    const B = fig.B, T = B.torso;
    const [ax, ay] = tp(J.torsoM, B.hipW * 0.42, -T * 0.12);
    fig.stepChain(st.c, ax, ay, { gravity: 900, push: 40 });
    st.p.setAttribute('d', ribbon(chainPts(st.c), B.legW * 0.6, B.legW * 0.8, 0.6, J.t * 3));
  },
});

/* ===== back ===== */
definePart('back', 'none', { build() { return {}; } });
definePart('back', 'quiver', {
  build(fig, L) {
    const B = fig.B, T = B.torso, sw = B.shoulderW / 2;
    const g = el('g', { transform: `translate(${-sw * 0.45},${-T * 0.45}) rotate(-24)` }, L.backTorso);
    const qh = T * 0.95;
    for (let i = 0; i < 4; i++) {
      const x = -6 + i * 4;
      el('line', { x1: x, y1: -qh * 0.3, x2: x + (i - 1.5) * 2, y2: -qh * 0.82, stroke: fig.pal.wood, 'stroke-width': 1.4 }, g);
      el('path', { d: `M${x + (i - 1.5) * 2},${-qh * 0.82} l-3,-8 l3,3 l3,-3 Z`, fill: '#f3ead8', ...ln(fig, { 'stroke-width': 0.8 }) }, g);
    }
    el('rect', { x: -9, y: -qh * 0.62, width: 18, height: qh, rx: 6, fill: fig.pal.wood, ...ln(fig) }, g);
    el('path', { d: `M-9,${-qh * 0.5} h18 M-9,${qh * 0.25} h18`, stroke: fig.pal.metal, 'stroke-width': 2.4 }, g);
    return {};
  },
});

/* ===== tails (procedural, they lag behind movement) ===== */
function tailPart({ seg = 11, count = 11, w0 = 7, w1 = 3, start = 150, curl = -14, bushy = false, tip = null }) {
  return {
    build(fig, L) {
      return { p: el('path', { fill: fig.pal.hair, ...ln(fig) }, L.back), tip: tip ? el('path', { fill: tip, ...ln(fig) }, L.back) : null, lag: 0 };
    },
    update(fig, st, J) {
      const B = fig.B;
      st.lag = approach(st.lag, clamp(-J.vx * 0.06, -30, 30), 4, J.dt);
      let a = start + st.lag * 0.5;
      let p = tp(J.torsoM, -B.hipW * 0.15, -B.torso * 0.05);
      const pts = [p];
      for (let i = 0; i < count; i++) {
        a += curl + Math.sin(J.t * 1.7 + i * 0.45) * 5 * fig.personality.energy + st.lag * 0.08;
        const r = (a * Math.PI) / 180;
        p = add(p, [Math.cos(r) * seg * (B.headR / 19), Math.sin(r) * seg * (B.headR / 19)]);
        pts.push(p);
      }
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
definePart('tail', 'none', { build() { return {}; } });
definePart('tail', 'monkey', tailPart({ seg: 12, count: 12, w0: 7, w1: 4, start: 160, curl: -15 }));
definePart('tail', 'fox', tailPart({ seg: 10, count: 9, w0: 6, w1: 24, start: 165, curl: -12, bushy: true, tip: '#fbf6ee' }));

/* ===== props in hands ===== */
definePart('propR', 'none', { build() { return {}; } });
definePart('propL', 'none', { build() { return {}; } });
function propPart(kind) {
  return (side) => ({
    build(fig, L) {
      const P = fig.pal, i = side === 'L' ? 0 : 1, g = el('g', {}, L.props), B = fig.B;
      const st = { i, g, kind };
      if (kind === 'bow') {
        const len = (B.upperArm + B.foreArm) * 1.35, bulge = len * 0.22;
        st.len = len;
        el('path', { d: `M0,${-len / 2} C${bulge},${-len / 3} ${bulge},${len / 3} 0,${len / 2} C${bulge - 4},${len / 3} ${bulge - 4},${-len / 3} 0,${-len / 2} Z`, fill: P.wood, ...ln(fig, { 'stroke-width': 1.6 }) }, g);
        el('path', { d: `M${bulge * 0.72},-5 L${bulge * 0.72},5`, stroke: P.metal, 'stroke-width': 5 }, g);
        [-1, 1].forEach((s) => el('circle', { cx: 0, cy: (s * len) / 2, r: 2.4, fill: P.metal }, g));
        st.string = el('path', { fill: 'none', stroke: '#f6efe0', 'stroke-width': 1.3 }, L.props);
        st.arrow = el('g', {}, L.props);
        el('path', { d: 'M0,0 L-86,0', stroke: P.wood, 'stroke-width': 2.2 }, st.arrow);
        el('path', { d: 'M0,-4 L9,0 L0,4 Z', fill: '#cfd3d6', ...ln(fig, { 'stroke-width': 1 }) }, st.arrow);
        el('path', { d: 'M-86,0 l-8,-5 l4,5 l-4,5 Z M-80,0 l-8,-5 l4,5 l-4,5 Z', fill: '#e8473a', ...ln(fig, { 'stroke-width': 0.8 }) }, st.arrow);
        fig.hasBow = true;
      } else if (kind === 'mace') {
        el('rect', { x: -2.6, y: -64, width: 5.2, height: 76, rx: 2, fill: P.metal, ...ln(fig, { 'stroke-width': 1.4 }) }, g);
        el('circle', { cx: 0, cy: -70, r: 15, fill: P.metal, ...ln(fig) }, g);
        el('path', { d: 'M-15,-70 h30 M0,-85 v30 M-10,-81 q10,8 20,0 M-10,-59 q10,-8 20,0', fill: 'none', stroke: P.line, 'stroke-opacity': 0.45, 'stroke-width': 1.2 }, g);
        el('circle', { cx: 0, cy: -87, r: 3, fill: P.gem }, g);
      } else if (kind === 'staff') {
        st.shaft = el('path', { fill: 'none', stroke: P.wood, 'stroke-width': 4.5, 'stroke-linecap': 'round' }, L.props);
        st.top = el('circle', { r: 4, fill: P.wood, ...ln(fig, { 'stroke-width': 1.2 }) }, L.props);
      } else if (kind === 'sword') {
        el('path', { d: 'M-3,-8 L-3,-78 L0,-88 L3,-78 L3,-8 Z', fill: '#dfe3e6', ...ln(fig, { 'stroke-width': 1.2 }) }, g);
        el('rect', { x: -10, y: -10, width: 20, height: 4, rx: 2, fill: P.metal, ...ln(fig, { 'stroke-width': 1 }) }, g);
        el('rect', { x: -2.5, y: -6, width: 5, height: 14, fill: P.wood }, g);
      } else if (kind === 'lotus') {
        for (let k = -2; k <= 2; k++) el('path', { d: 'M0,0 C-5,-6 -3,-14 0,-18 C3,-14 5,-6 0,0 Z', fill: '#f2a3b8', ...ln(fig, { 'stroke-width': 1 }), transform: `rotate(${k * 24})` }, g);
      } else if (kind === 'kamandalu') {
        el('path', { d: 'M-9,8 C-14,22 -10,34 0,34 C10,34 14,22 9,8 Z', fill: P.metal, ...ln(fig) }, g);
        el('path', { d: 'M-6,8 Q0,-6 6,8', fill: 'none', ...ln(fig, { 'stroke-width': 2 }) }, g);
      }
      return st;
    },
    update(fig, st, J) {
      const h = J.H[st.i], fd = J.d2[st.i], phi = deg(fd);
      if (st.kind === 'bow') {
        const k = clamp((J.armRaise[st.i] - 25) / 45, 0, 1);
        const r = phi - 90 * (1 - k);
        st.g.setAttribute('transform', `translate(${f1(h[0])},${f1(h[1])}) rotate(${f1(r)})`);
        const m = new DOMMatrix().translate(h[0], h[1]).rotate(r);
        const t1 = tp(m, 0, -st.len / 2), t2 = tp(m, 0, st.len / 2);
        const draw = fig.bowDraw, other = J.H[1 - st.i];
        const mid = mix2(t1, t2, 0.5), nock = draw > 0.01 ? mix2(mid, other, draw) : mid;
        st.string.setAttribute('d', `M${f1(t1[0])},${f1(t1[1])} L${f1(nock[0])},${f1(nock[1])} L${f1(t2[0])},${f1(t2[1])}`);
        const show = fig.arrowNocked && draw > 0.05;
        st.arrow.setAttribute('opacity', show ? 1 : 0);
        if (show) { const ad = norm(sub(h, nock)); const tip = add(nock, mul(ad, 86)); st.arrow.setAttribute('transform', `translate(${f1(tip[0])},${f1(tip[1])}) rotate(${f1(deg(ad))})`); fig._nockPt = nock; fig._arrowDir = ad; fig._arrowTip = tip; }
      } else if (st.kind === 'staff') {
        st.shaft.setAttribute('d', `M${f1(h[0])},${f1(h[1] - 70)} L${f1(h[0])},${f1(Math.max(h[1] + 10, J.groundY - 2))}`);
        st.top.setAttribute('cx', f1(h[0])); st.top.setAttribute('cy', f1(h[1] - 72));
      } else if (st.kind === 'mace' || st.kind === 'sword') {
        // forearm down: weapon hangs along it; forearm up: weapon stands upright, leaning back a little
        const k = lerp(0.3, 1, clamp(fd[1] * 1.5 + 0.5, 0, 1));
        let r = phi + 90; if (r > 180) r -= 360;
        st.g.setAttribute('transform', `translate(${f1(h[0])},${f1(h[1])}) rotate(${f1(r * k - 8 * (1 - k))})`);
      } else {
        st.g.setAttribute('transform', `translate(${f1(h[0])},${f1(h[1])})`);
      }
    },
  });
}
['bow', 'mace', 'staff', 'sword', 'lotus', 'kamandalu'].forEach((k) => { const mk = propPart(k); definePart('propR', k, mk('R')); definePart('propL', k, mk('L')); });

/* ===== small extras ===== */
definePart('mouthExtra', 'none', { build() { return {}; } });
definePart('mouthExtra', 'fangs', { build(fig) { fig.F.fangs = true; return {}; } });
definePart('mouthExtra', 'tusks', { build(fig) { fig.F.fangs = 'tusks'; return {}; } });
['almond', 'round', 'fierce'].forEach((e) => definePart('eyes', e, { build(fig) { fig.F.eyes = e; return {}; } }));

/* ===== jewellery (multi-select) ===== */
definePart('jewellery', 'necklace', {
  build(fig, L) {
    const B = fig.B, T = B.torso, sw = B.shoulderW / 2, P = fig.pal;
    el('path', { d: `M${-sw * 0.45},${-T + 1} Q0,${-T + 17} ${sw * 0.45},${-T + 1}`, fill: 'none', stroke: P.metal, 'stroke-width': 3 }, L.torsoOver);
    el('path', { d: `M${-sw * 0.5},${-T + 2} Q0,${-T + 30} ${sw * 0.5},${-T + 2}`, fill: 'none', stroke: P.metal, 'stroke-width': 1.8, 'stroke-dasharray': '0.1 4', 'stroke-linecap': 'round' }, L.torsoOver);
    el('circle', { cx: 0, cy: -T + 17, r: 3.4, fill: P.gem, ...ln(fig, { 'stroke-width': 1 }) }, L.torsoOver);
    return {};
  },
});
definePart('jewellery', 'sacredThread', {
  build(fig, L) {
    const B = fig.B, T = B.torso;
    el('path', { d: `M${-B.shoulderW * 0.36},${-T + 3} Q${B.chestW * 0.1},${-T * 0.5} ${B.hipW * 0.42},${-T * 0.1}`, fill: 'none', stroke: '#f7efd8', 'stroke-width': 1.6 }, L.torsoOver);
    return {};
  },
});
definePart('jewellery', 'beads', {
  build(fig, L) {
    const B = fig.B, T = B.torso, sw = B.shoulderW / 2;
    el('path', { d: `M${-sw * 0.5},${-T + 2} Q0,${-T + 36} ${sw * 0.5},${-T + 2}`, fill: 'none', stroke: '#6b3b1f', 'stroke-width': 4, 'stroke-dasharray': '0.1 5', 'stroke-linecap': 'round' }, L.torsoOver);
    return {};
  },
});
definePart('jewellery', 'armlets', {
  build(fig, L) { return { b: [0, 1].map(() => el('path', { fill: 'none', stroke: fig.pal.metal, 'stroke-width': 3.4, 'stroke-linecap': 'round' }, L.armsOver)) }; },
  update(fig, st, J) {
    st.b.forEach((p, i) => { const c = mix2(J.S[i], J.E[i], 0.42), d = norm(sub(J.E[i], J.S[i])), n = [-d[1], d[0]], w = fig.B.armW * 0.55; p.setAttribute('d', `M${f1(c[0] + n[0] * w)},${f1(c[1] + n[1] * w)} L${f1(c[0] - n[0] * w)},${f1(c[1] - n[1] * w)}`); });
  },
});
definePart('jewellery', 'bangles', {
  build(fig, L) { return { b: [0, 1].map(() => el('path', { fill: 'none', stroke: fig.pal.metal, 'stroke-width': 2.2, 'stroke-linecap': 'round' }, L.armsOver)) }; },
  update(fig, st, J) {
    st.b.forEach((p, i) => {
      const d = norm(sub(J.W[i], J.E[i])), n = [-d[1], d[0]], w = fig.B.armW * 0.42; let s = '';
      [0.8, 0.9].forEach((t) => { const c = mix2(J.E[i], J.W[i], t); s += `M${f1(c[0] + n[0] * w)},${f1(c[1] + n[1] * w)} L${f1(c[0] - n[0] * w)},${f1(c[1] - n[1] * w)} `; });
      p.setAttribute('d', s);
    });
  },
});
definePart('jewellery', 'anklets', {
  build(fig, L) { return { b: [0, 1].map(() => el('path', { fill: 'none', stroke: fig.pal.metal, 'stroke-width': 2, 'stroke-dasharray': '0.1 3', 'stroke-linecap': 'round' }, L.legsOver)) }; },
  update(fig, st, J) { st.b.forEach((p, i) => { const a = add(J.A[i], [0, -4]), w = fig.B.legW * 0.4; p.setAttribute('d', `M${f1(a[0] - w)},${f1(a[1])} L${f1(a[0] + w)},${f1(a[1])}`); }); },
});
definePart('jewellery', 'earrings', {
  build(fig, L) {
    const pts = fig.earPts && fig.earPts.length ? fig.earPts : [[-fig.H.w, fig.H.h * 0.28], [fig.H.w, fig.H.h * 0.28]];
    return { e: pts.map((p) => ({ p, a: 0, v: 0, g: (() => { const g = el('g', {}, L.head); el('circle', { cx: 0, cy: fig.H.w * 0.22, r: fig.H.w * 0.2, fill: 'none', stroke: fig.pal.metal, 'stroke-width': 2.2 }, g); return g; })() })) };
  },
  update(fig, st, J) {
    st.e.forEach((e) => {
      const acc = -e.a * 120 - e.v * 7 - fig.headVel * 2.2 - J.vx * 0.4;
      e.v += acc * J.dt; e.a = clamp(e.a + e.v * J.dt, -45, 45);
      e.g.setAttribute('transform', `translate(${f1(e.p[0] + J.fX * 0.3)},${f1(e.p[1])}) rotate(${f1(e.a - J.headAng)})`);
    });
  },
});
definePart('jewellery', 'nosering', { build(fig, L) { el('circle', { cx: fig.H.w * 0.12, cy: fig.F.noseY + fig.H.h * 0.06, r: fig.H.w * 0.1, fill: 'none', stroke: fig.pal.metal, 'stroke-width': 1.3 }, L.faceOver); return {}; } });

/* ───────────────────────── poses ───────────────────────── */

const POSE_KEYS = ['armL', 'armR', 'elbowL', 'elbowR', 'hipL', 'hipR', 'kneeL', 'kneeR', 'spine', 'headTilt', 'wL', 'wR'];
export const POSE_BASE = { armL: 8, armR: 8, elbowL: 10, elbowR: 10, hipL: 3, hipR: 3, kneeL: 0, kneeR: 0, spine: 0, headTilt: 0, wL: 0, wR: 0, handL: 'open', handR: 'open' };
export const POSES = {
  stand: {},
  hold: { armR: 14, elbowR: 28, wR: 1, handR: 'grip' },
  archer: { armR: 90, elbowR: 4, armL: 84, elbowL: 164, wL: 1, wR: 1, hipL: 16, hipR: 20, kneeL: 8, kneeR: 16, spine: -5, headTilt: 3, handR: 'grip', handL: 'fist' },
  leap: { armR: 90, elbowR: 4, armL: 84, elbowL: 164, wL: 1, wR: 1, hipL: 30, hipR: 46, kneeL: 75, kneeR: 105, spine: -4, handR: 'grip', handL: 'fist' },
  bless: { armR: 26, elbowR: 138, wR: 1, handR: 'mudra' },
  namaste: { armL: 22, elbowL: 128, armR: 22, elbowR: 128, wL: 1, wR: 1, handL: 'flat', handR: 'flat' },
  menace: { armL: 150, armR: 150, elbowL: 35, elbowR: 35, wL: 1, wR: 1, hipL: 14, hipR: 16, kneeL: 12, kneeR: 12, spine: 5, handL: 'claw', handR: 'claw' },
  prowl: { armL: 40, armR: 42, elbowL: 68, elbowR: 72, wL: 1, wR: 1, hipL: 12, hipR: 14, kneeL: 12, kneeR: 12, spine: 7, handL: 'claw', handR: 'claw' },
  think: { armR: 18, elbowR: 156, wR: 1, handR: 'fist', headTilt: 6 },
  point: { armR: 86, elbowR: 6, wR: 1, handR: 'point' },
  guard: { armR: 22, elbowR: 148, wR: 1, handR: 'grip' },
  crouch: { hipL: 26, hipR: 26, kneeL: 62, kneeR: 62, spine: 10 },
  wide: { hipL: 16, hipR: 16, kneeL: 6, kneeR: 6 },
};
export function definePose(name, values) { POSES[name] = values; }

/* ───────────────────────── characters (presets) ───────────────────────── */

export const CHARACTERS = {
  rama: {
    name: 'Rama', body: 'hero', pose: 'hold',
    palette: { skin: '#5d82c9', skinShade: '#4566a8', hair: '#1a1418', lips: '#6e2c3c', cheek: '#c97a9a', lower: '#f2b632', lowerTrim: '#c4401f', drape: '#e0662a', drapeTrim: '#f2c14e', metal: '#e3b23c', iris: '#2a1a14' },
    parts: { hairBack: 'shoulder', hairFront: 'parted', headwear: 'mukuta', faceMark: 'vaishnava', upper: 'bare', lower: 'dhoti', drape: 'angavastram', back: 'quiver', propR: 'bow' },
    jewellery: ['necklace', 'sacredThread', 'armlets', 'bangles', 'earrings', 'anklets'],
    personality: { expressiveness: 0.85, tempo: 0.9, energy: 0.7, mood: 'shanta', moodIntensity: 0.5, hitReaction: 'veera' },
  },
  lakshmana: {
    name: 'Lakshmana', body: { base: 'hero', headR: 18.5, torso: 64, shoulderW: 50 }, pose: 'hold',
    palette: { skin: '#e4b48a', skinShade: '#c8946a', lower: '#efb84a', lowerTrim: '#b83a1e', drape: '#d8572a', drapeTrim: '#f2c14e' },
    parts: { hairBack: 'shoulder', hairFront: 'parted', headwear: 'mukuta', faceMark: 'vaishnava', upper: 'bare', lower: 'dhoti', drape: 'angavastram', back: 'quiver', propR: 'bow' },
    jewellery: ['necklace', 'sacredThread', 'armlets', 'bangles', 'earrings', 'anklets'],
    personality: { expressiveness: 1.15, tempo: 1.15, energy: 1.05, mood: 'veera', moodIntensity: 0.3, hitReaction: 'raudra' },
  },
  vishwamitra: {
    name: 'Vishwamitra', body: 'elder', pose: 'bless',
    palette: { skin: '#c98d62', skinShade: '#a8714a', hair: '#efeae2', lower: '#d9662a', lowerTrim: '#9c3c16', drape: '#e07a35', drapeTrim: '#f2c14e', upper: '#d9662a' },
    parts: { hairBack: 'long', hairFront: 'receding', headwear: 'jata', facialHair: 'longbeard', faceMark: 'tripundra', upper: 'bare', lower: 'robe', drape: 'shawl' },
    jewellery: ['beads', 'earrings'],
    personality: { expressiveness: 0.6, tempo: 0.7, energy: 0.5, mood: 'shanta', moodIntensity: 0.65, hitReaction: 'raudra' },
  },
  tataka: {
    name: 'Tataka', body: 'giant', pose: 'prowl', scale: 1.2,
    palette: { skin: '#4d5650', skinShade: '#3a423d', hair: '#121012', lips: '#3a1a1a', cheek: '#7a3030', lower: '#a8262b', lowerTrim: '#e0a63a', upper: '#7d1c22', upperTrim: '#e0a63a', drape: '#b52a2f', drapeTrim: '#e0a63a', metal: '#c9962e', iris: '#d11f1f', sclera: '#f3e7c8' },
    parts: { hairBack: 'wild', hairFront: 'parted', eyes: 'fierce', mouthExtra: 'fangs', upper: 'blouse', lower: 'saree', drape: 'pallu' },
    jewellery: ['necklace', 'armlets', 'bangles', 'earrings', 'anklets'],
    personality: { expressiveness: 1.35, tempo: 1.25, energy: 1.4, mood: 'raudra', moodIntensity: 0.5, hitReaction: 'karuna' },
  },
  sita: {
    name: 'Sita', body: 'heroine',
    palette: { skin: '#e3ac83', skinShade: '#c68f68', lower: '#d63c5e', lowerTrim: '#f2c14e', upper: '#f0b23a', upperTrim: '#d63c5e', drape: '#d63c5e', drapeTrim: '#f2c14e' },
    parts: { hairBack: 'braid', hairFront: 'parted', headwear: 'tiara', faceMark: 'bindi', upper: 'blouse', lower: 'saree', drape: 'pallu' },
    jewellery: ['necklace', 'bangles', 'earrings', 'nosering', 'anklets'],
    personality: { expressiveness: 0.95, tempo: 0.9, energy: 0.8, mood: 'shanta', moodIntensity: 0.45, hitReaction: 'bhayanaka' },
  },
  hanuman: {
    name: 'Hanuman', body: 'monkey', pose: 'guard',
    palette: { skin: '#c8783c', skinShade: '#a65f2c', hair: '#a35a26', muzzle: '#f0c49a', lips: '#7a2a20', lower: '#e05a2a', lowerTrim: '#f2c14e', drape: '#f2b632', drapeTrim: '#d8572a' },
    parts: { face: 'monkey', ears: 'monkey', hairFront: 'fur', headwear: 'mukuta', faceMark: 'vaishnava', upper: 'bare', lower: 'dhoti', drape: 'angavastram', tail: 'monkey', propR: 'mace' },
    jewellery: ['necklace', 'armlets', 'bangles', 'earrings'],
    personality: { expressiveness: 1.3, tempo: 1.3, energy: 1.3, mood: 'hasya', moodIntensity: 0.35, hitReaction: 'raudra' },
  },
  fox: {
    name: 'Kit the fox', body: 'child',
    palette: { skin: '#e07b39', skinShade: '#c0612a', hair: '#e07b39', muzzle: '#fbf1e4', lips: '#5a2a1a', upper: '#3f6fb5', upperTrim: '#f2c14e', lower: '#5a4a3a', drape: '#2f8a6e', drapeTrim: '#f2c14e', iris: '#3a2a10' },
    parts: { face: 'animal', ears: 'animal', hairFront: 'fur', upper: 'shirt', lower: 'shorts', drape: 'cape', tail: 'fox', eyes: 'round' },
    jewellery: [],
    personality: { expressiveness: 1.25, tempo: 1.2, energy: 1.2, mood: 'hasya', moodIntensity: 0.3 },
  },
};
export function defineCharacter(id, spec) { CHARACTERS[id] = spec; }

export function resolveSpec(spec) {
  const src = typeof spec === 'string' ? CHARACTERS[spec] : spec || {};
  if (!src) throw new Error(`Bhava: unknown character "${spec}"`);
  const b = src.body;
  const body = typeof b === 'string' ? { ...BODIES[b] } : { ...BODIES[(b && b.base) || 'hero'], ...(b || {}) };
  delete body.base;
  return {
    name: src.name ?? 'Someone', body, bodyBase: typeof b === 'string' ? b : (b && b.base) || 'hero',
    palette: { ...DEFAULT_PALETTE, ...(src.palette || {}) }, parts: { ...DEFAULT_PARTS, ...(src.parts || {}) },
    jewellery: [...(src.jewellery || [])], pose: src.pose ?? 'stand', personality: { ...(src.personality || {}) }, scale: src.scale,
    custom: src.custom || [],
  };
}

/* ───────────────────────── Figure ───────────────────────── */

export class Figure extends Character {
  /**
   * new Figure(stage, specOrPresetName, { x, y, scale, facing })
   * spec: { name, body, palette, parts, jewellery, pose, personality, custom: [partImpl,...] }
   */
  constructor(stage, spec = 'rama', opts = {}) {
    const S = resolveSpec(spec);
    super(stage, { ...opts, spec: S, specIn: spec, scale: opts.scale ?? S.scale ?? 1, personality: { ...S.personality, ...(opts.personality || {}) } });
    this.name = S.name;
    if (S.pose && S.pose !== 'stand') this.pose(S.pose, { duration: 0.01 });
  }

  _build() {
    const S = (this.spec = this.opts.spec), st = this.stage;
    this.uid = `${st.id}f${++FID}`;
    this.B = S.body; this.pal = S.palette;
    const B = this.B;
    this.H = { w: B.headR * B.headW, h: B.headR * B.headH };
    const { w, h } = this.H;
    this.kf = (B.headR / 42) * 1.3;
    this.F = { eyeY: h * 0.02, mouthY: h * 0.6, noseY: h * 0.32, eyes: 'almond', fangs: false, nose: 'human' };
    this.chains = [];
    this.poseState = { ...POSE_BASE };
    this.hands = ['open', 'open'];
    this.bowDraw = 0; this.arrowNocked = false; this.aimDeg = 0; this.headVel = 0;
    this._lastHeadAng = 0; this._flash = 0;

    this.shadowEl = el('ellipse', { rx: 40, ry: 7, fill: '#2a1608', opacity: 0.28, filter: `url(#${st.id}-soft)` }, st.layers.shadows);
    this.root = el('g', { class: 'bhava-figure', style: 'cursor:pointer' }, st.layers.actors);
    const names = ['back', 'backTorso', 'backHead', 'legs', 'legsOver', 'torso', 'torsoOver', 'lower', 'headUnder', 'head', 'faceUnder', 'faceCore', 'faceOver', 'headTop', 'arms', 'armsOver', 'hands', 'props', 'front'];
    const L = (this.L = {});
    names.forEach((n) => (L[n] = el('g', { 'data-layer': n }, this.root)));
    // face groups live inside the head so they move with it
    ['faceUnder', 'faceCore', 'faceOver'].forEach((n) => L.head.appendChild(L[n]));
    this.fxG = el('g', {}, st.layers.fx);
    const P = this.pal, line = { stroke: P.line, 'stroke-width': 1.8, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };

    // core body
    this.legEls = [0, 1].map(() => ({ thigh: el('path', { fill: P.skin, ...line }, L.legs), shin: el('path', { fill: P.skin, ...line }, L.legs), foot: el('ellipse', { fill: P.skin, ...line }, L.legs) }));
    const tor = torsoOutline(B, 1, 0, 'round');
    el('path', { d: tor.d, fill: P.skin, ...line }, L.torso);
    el('path', { d: `M${-B.chestW * 0.45},${-B.torso * 0.3} Q0,${-B.torso * 0.22} ${B.chestW * 0.45},${-B.torso * 0.3}`, fill: 'none', stroke: P.skinShade, 'stroke-width': 1, opacity: B.belly > 0.3 ? 0.6 : 0 }, L.torso);
    if (B.bust > 0) el('path', { d: `M${-B.chestW * 0.42},${-B.torso * 0.6} Q${-B.chestW * 0.22},${-B.torso * (0.5 - B.bust * 0.05)} -2,${-B.torso * 0.6} M${B.chestW * 0.42},${-B.torso * 0.6} Q${B.chestW * 0.22},${-B.torso * (0.5 - B.bust * 0.05)} 2,${-B.torso * 0.6}`, fill: 'none', stroke: P.skinShade, 'stroke-width': 1.2, opacity: 0.7 }, L.torsoOver);
    el('path', { d: capsule([0, h * 0.55], [0, h * 0.9 + B.neck + 6], B.neckW, B.neckW * 1.15, 1), fill: P.skinShade, ...line }, L.headUnder);
    const headD = `M0,${-h} C${w * 0.56},${-h} ${w},${-h * 0.6} ${w},${-h * 0.08} C${w},${h * 0.38} ${w * (0.78 - B.jaw * 0.25)},${h * 0.8} 0,${h} C${-w * (0.78 - B.jaw * 0.25)},${h * 0.8} ${-w},${h * 0.38} ${-w},${-h * 0.08} C${-w},${-h * 0.6} ${-w * 0.56},${-h} 0,${-h} Z`;
    this.headD = headD;
    el('path', { d: headD, fill: P.skin, ...line }, L.head);
    el('path', { d: `M${-w * 0.9},${h * 0.3} Q0,${h * 1.05} ${w * 0.9},${h * 0.3} Q0,${h * 0.85} ${-w * 0.9},${h * 0.3} Z`, fill: P.skinShade, opacity: 0.3 }, L.head);
    this.flushEl = el('path', { d: headD, fill: '#d7262b', opacity: 0 }, L.head);
    L.head.appendChild(L.faceUnder); L.head.appendChild(L.faceCore); L.head.appendChild(L.faceOver);
    this.armEls = [0, 1].map(() => ({ upper: el('path', { fill: P.skin, ...line }, L.arms), fore: el('path', { fill: P.skin, ...line }, L.arms) }));
    this.handEls = [0, 1].map(() => this._buildHand(L.hands));

    // parts, in slot order
    this.partStates = [];
    this.metrics = { headY: 0, headR: B.headR * 1.15, topY: 0 };
    let topExtra = 0;
    const order = [...SLOT_ORDER];
    order.forEach((slot) => {
      const name = S.parts[slot];
      const impl = PARTS[slot] && PARTS[slot][name];
      if (!impl) return;
      const st2 = impl.build(this, L) || {};
      if (impl.update) this.partStates.push([impl, st2]);
      topExtra = Math.max(topExtra, impl.topExtra || 0);
    });
    S.jewellery.forEach((j) => { const impl = PARTS.jewellery && PARTS.jewellery[j]; if (!impl) return; const st2 = impl.build(this, L) || {}; if (impl.update) this.partStates.push([impl, st2]); });
    (S.custom || []).forEach((impl) => { const st2 = impl.build(this, L) || {}; if (impl.update) this.partStates.push([impl, st2]); });
    this._buildFace(L.faceCore);

    const headY = -(B.thigh + B.shin + B.footL * 0.28 + B.torso + B.neck + h * 0.9);
    this.metrics.headY = headY;
    this.metrics.topY = headY - h * (1 + topExtra);
  }

  _buildHand(parent) {
    const P = this.pal, B = this.B, hs = B.handS, line = { stroke: P.line, 'stroke-width': 1.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
    const g = el('g', {}, parent), styles = {};
    const mk = (name, fn) => { const sg = el('g', { opacity: 0 }, g); fn(sg); styles[name] = sg; };
    mk('open', (sg) => { el('ellipse', { cx: 0, cy: 1, rx: 4.6 * hs, ry: 6.2 * hs, fill: P.skin, ...line }, sg); el('ellipse', { cx: -3.6 * hs, cy: -1.5 * hs, rx: 1.8 * hs, ry: 3.4 * hs, fill: P.skin, ...line, transform: 'rotate(25)' }, sg); });
    mk('fist', (sg) => { el('circle', { cx: 0, cy: 0, r: 5.4 * hs, fill: P.skin, ...line }, sg); el('path', { d: `M${-3 * hs},${2 * hs} h${6 * hs}`, ...line, 'stroke-width': 1, fill: 'none' }, sg); });
    mk('grip', (sg) => { el('circle', { cx: 0, cy: 0, r: 5.6 * hs, fill: P.skin, ...line }, sg); });
    mk('flat', (sg) => { el('ellipse', { cx: 0, cy: 2, rx: 3.6 * hs, ry: 7.5 * hs, fill: P.skin, ...line }, sg); });
    mk('point', (sg) => { el('circle', { cx: 0, cy: 0, r: 5.2 * hs, fill: P.skin, ...line }, sg); el('path', { d: `M0,${3 * hs} L0,${12 * hs}`, fill: 'none', stroke: P.skin, 'stroke-width': 3 * hs, 'stroke-linecap': 'round' }, sg); el('path', { d: `M0,${3 * hs} L0,${12 * hs}`, fill: 'none', ...line, 'stroke-width': 0.8 }, sg); });
    mk('claw', (sg) => {
      el('ellipse', { cx: 0, cy: 1, rx: 5 * hs, ry: 5.6 * hs, fill: P.skin, ...line }, sg);
      for (let i = -1.5; i <= 1.5; i++) el('path', { d: `M${i * 2.6 * hs},${4 * hs} q${i * 0.8},${5 * hs} ${i * 1.4 + 1},${8 * hs}`, fill: 'none', stroke: '#1d1412', 'stroke-width': 1.6 * hs, 'stroke-linecap': 'round' }, sg);
    });
    mk('mudra', (sg) => {
      el('ellipse', { cx: 0, cy: 1, rx: 4.8 * hs, ry: 5.4 * hs, fill: P.skin, ...line }, sg);
      for (let i = -1.5; i <= 1.5; i++) { const d = `M${i * 2.4 * hs},${4 * hs} L${i * 2.6 * hs},${11 * hs}`; el('path', { d, fill: 'none', stroke: P.skin, 'stroke-width': 2.4 * hs, 'stroke-linecap': 'round' }, sg); el('path', { d, fill: 'none', ...line, 'stroke-width': 0.6 }, sg); }
      el('circle', { cx: 0, cy: 1, r: 1.4, fill: '#d62828', opacity: 0.8 }, sg);
    });
    return { g, styles, cur: null };
  }

  _buildFace(F) {
    const P = this.pal, { w, h } = this.H, st = this.stage;
    this.cheeks = [-1, 1].map((s) => el('ellipse', { cx: s * w * 0.55, cy: h * 0.42, rx: w * 0.2, ry: h * 0.09, fill: P.cheek, opacity: 0.15 }, F));
    this.eyes = [-1, 1].map((s, i) => {
      const g = el('g', {}, F);
      const clipId = `${this.uid}-eye${i}`;
      const cp = el('clipPath', { id: clipId }, st.defs);
      const cpath = el('path', {}, cp);
      const sclera = el('path', { fill: this.F.eyes === 'round' ? '#1d1412' : P.sclera }, g);
      const iris = el('g', { 'clip-path': `url(#${clipId})` }, g);
      const irisC = el('circle', { r: 1, fill: this.F.eyes === 'fierce' ? P.iris : P.iris }, iris);
      const pupil = el('circle', { r: 1, fill: '#0c0807' }, iris);
      const hl = el('circle', { r: 1, fill: '#fff' }, iris);
      const lid = el('path', { fill: 'none', stroke: P.line, 'stroke-width': this.F.eyes === 'round' ? 1.4 : 1.4, 'stroke-linecap': 'round' }, g);
      // kajal on the upper lid ending in a small upswept wing, a touch of kohl on the outer lower rim, a faint lid crease
      const crease = el('path', { fill: 'none', stroke: P.line, 'stroke-width': 0.7, 'stroke-linecap': 'round', opacity: 0.22 }, g);
      const kohl = el('path', { fill: '#140c0a', stroke: 'none' }, g);
      const lowKohl = el('path', { fill: 'none', stroke: '#140c0a', 'stroke-width': 0.9, 'stroke-linecap': 'round', opacity: 0 }, g);
      if (this.F.eyes === 'round') { irisC.setAttribute('r', 0); pupil.setAttribute('r', 0); }
      return { s, g, cp, cpath, sclera, iris, irisC, pupil, hl, lid, crease, kohl, lowKohl };
    });
    // bow-shaped brows: a filled shape, thick at the inner end, thin at the temple
    this.brows = [-1, 1].map(() => el('path', { fill: P.hair === '#efeae2' ? '#d8d2c6' : P.hair, stroke: 'none' }, F));
    this.wrinkleEl = el('path', { fill: 'none', stroke: P.skinShade, 'stroke-width': 0.9, 'stroke-linecap': 'round', opacity: 0 }, F);
    if (this.F.nose === 'monkey') this.nose = el('path', { d: `M${-w * 0.12},${this.F.noseY} a1.6,1.2 0 1,0 0.1,0 M${w * 0.12},${this.F.noseY} a1.6,1.2 0 1,0 0.1,0`, fill: 'none', stroke: P.line, 'stroke-width': 2 }, F);
    else if (this.F.nose === 'animal') this.nose = el('path', { d: `M${-w * 0.16},${this.F.noseY - h * 0.05} L${w * 0.16},${this.F.noseY - h * 0.05} L0,${this.F.noseY + h * 0.08} Z`, fill: '#1d1412' }, F);
    else this.nose = el('path', { d: `M${w * 0.02},${h * 0.08} L${w * 0.08},${this.F.noseY} Q0,${this.F.noseY + h * 0.06} ${-w * 0.08},${this.F.noseY}`, fill: 'none', stroke: P.skinShade, 'stroke-width': 1.4, 'stroke-linecap': 'round' }, F);
    this.mouth = el('path', { fill: P.lips, stroke: P.line, 'stroke-width': 1.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, F);
    this.fangEl = el('path', { fill: '#fbf6ee', stroke: P.line, 'stroke-width': 0.8, opacity: 0 }, F);
    this.tears = [-1, 1].map(() => el('path', { d: 'M0,-2.4 Q2.4,1.6 0,3.2 Q-2.4,1.6 0,-2.4 Z', fill: '#bfe3ff', stroke: '#5c8fb8', 'stroke-width': 0.6, opacity: 0 }, F));
    this.sweatEl = el('path', { d: `M${w * 1.05},${-h * 0.6} q${w * 0.18},${h * 0.25} ${w * 0.06},${h * 0.36} q${-w * 0.18},${-h * 0.05} ${-w * 0.06},${-h * 0.36} Z`, fill: '#cfeeff', stroke: '#4f86b0', 'stroke-width': 1, opacity: 0 }, this.L.headTop);
  }

  /** register a cloth/hair chain so it lags when the figure moves */
  chain(n, seg, drag = 0.6) { const c = new Chain(n, seg, 0, 0); c.drag = drag; c.ready = false; this.chains.push(c); return c; }
  stepChain(c, ax, ay, { gravity = 900, damping = 0.93, wind = 1, push = 0 } = {}) {
    if (!c.ready) { c.reset(ax, ay); c.ready = true; }
    c.lod = this.lod | 0; c.iters = c.lod ? 2 : 4; // small on screen: half the constraint passes
    const st = this.stage, t = st.time, sd = this._seed, fc = this.facing;
    c.step(ax, ay, this._dt || 0.016, (i) => (st.wind + st.noise(t * 0.8 + i * 0.15, sd + i) * st.wind * 1.6) * 30 * wind * fc + push, gravity, damping);
  }

  /** Strike a pose: pose('archer'), pose('bless'), pose('stand'). Blends from wherever the body is. */
  pose(name, { duration = 0.45, ease = 'power2.inOut' } = {}) {
    const p = { ...POSE_BASE, ...(POSES[name] || {}) };
    this.currentPose = name;
    this.hands = [p.handL, p.handR];
    const vars = {};
    POSE_KEYS.forEach((k) => (vars[k] = p[k]));
    return this._run('pose', gsap.timeline().to(this.poseState, { ...vars, duration: duration / this.personality.tempo, ease }));
  }

  /** Shoot an arrow at a point or another character (needs a bow). */
  async shoot(target, { speed = 1100 } = {}) {
    if (!this.hasBow || this._shooting) return null;
    this._shooting = true;
    const tgtChar = target && target.headPos ? target : null;
    const T = tgtChar ? { x: tgtChar.x, y: tgtChar.y + tgtChar.metrics.headY * tgtChar.scale * 0.55 } : target;
    const dirX = Math.sign(T.x - this.x) || this.facing;
    this.face(dirX);
    this.lookAt(T.x, T.y);
    const shoulder = { x: this.x + dirX * this.B.shoulderW * 0.45 * this.scale, y: this.y + (this.metrics.headY + this.H.h * 2.2) * this.scale };
    const aim = clamp((Math.atan2(-(T.y - shoulder.y), Math.abs(T.x - shoulder.x)) * 180) / Math.PI, -35, 55);
    const tempo = this.personality.tempo;
    this.arrowNocked = true;
    gsap.to(this, { aimDeg: aim, duration: 0.3 / tempo });
    await this.pose('archer', { duration: 0.3 });
    await new Promise((r) => gsap.to(this, { bowDraw: 1, duration: 0.5 / tempo, ease: 'power2.in', onComplete: r }));
    await wait(0.12 / tempo);
    // release
    const m = this._rootM;
    const tip = this._arrowTip ? m.transformPoint(new DOMPoint(...this._arrowTip)) : { x: shoulder.x, y: shoulder.y };
    this.arrowNocked = false;
    gsap.to(this, { bowDraw: 0, duration: 0.5, ease: 'elastic.out(1.4,0.25)' });
    this._run('body', gsap.timeline().to(this.motion, { sq: -0.04, duration: 0.06 }).to(this.motion, { sq: 0, duration: 0.4, ease: 'elastic.out(1,0.4)' }));
    const hit = await this._flyArrow({ x: tip.x, y: tip.y }, T, speed, tgtChar);
    gsap.delayedCall(0.5, () => { this.pose(this.spec.pose || 'stand'); gsap.to(this, { aimDeg: 0, duration: 0.4 }); this.lookAhead(); });
    this._shooting = false;
    return hit;
  }

  _flyArrow(from, to, speed, tgtChar) {
    const st = this.stage, P = this.pal;
    const g = el('g', { 'pointer-events': 'none' }, st.layers.fx);
    const arrow = el('g', {}, g);
    el('path', { d: 'M0,0 L-60,0', stroke: P.wood, 'stroke-width': 2.2 }, arrow);
    el('path', { d: 'M0,-4 L10,0 L0,4 Z', fill: '#f7d36a', stroke: P.line, 'stroke-width': 0.8 }, arrow);
    el('path', { d: 'M-60,0 l-7,-5 l3,5 l-3,5 Z', fill: '#e8473a' }, arrow);
    const trail = el('g', {}, g);
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const ctrl = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 - dist * 0.16 };
    const o = { t: 0 }; let lastDot = -1;
    return new Promise((res) => gsap.to(o, {
      t: 1, duration: clamp(dist / speed, 0.22, 0.9), ease: 'none',
      onUpdate: () => {
        const t = o.t, u = 1 - t;
        const x = u * u * from.x + 2 * u * t * ctrl.x + t * t * to.x, y = u * u * from.y + 2 * u * t * ctrl.y + t * t * to.y;
        const dx = 2 * u * (ctrl.x - from.x) + 2 * t * (to.x - ctrl.x), dy = 2 * u * (ctrl.y - from.y) + 2 * t * (to.y - ctrl.y);
        arrow.setAttribute('transform', `translate(${f1(x)},${f1(y)}) rotate(${f1((Math.atan2(dy, dx) * 180) / Math.PI)})`);
        const k = Math.floor((t * dist) / 16);
        if (k !== lastDot) { lastDot = k; el('circle', { cx: f1(x), cy: f1(y), r: 1.8, fill: '#fffaf0', stroke: '#6b4a2a', 'stroke-width': 0.6, opacity: 0.85 }, trail); }
      },
      onComplete: () => {
        arrow.remove();
        gsap.to(trail, { opacity: 0, duration: 0.9, delay: 0.4, onComplete: () => g.remove() });
        sparkle(st, to.x, to.y);
        const victim = tgtChar || st.actors.find((a) => a !== this && Math.abs(a.x - to.x) < 34 * a.scale && to.y > a.y + a.metrics.topY * a.scale - 10 && to.y < a.y + 6);
        st.emit('hit', { x: to.x, y: to.y, by: this, target: victim || null });
        if (victim) victim.hit({ from: this });
        res(victim || null);
      },
    }));
  }

  destroy() {
    this.eyes?.forEach((e) => e.cp.remove());
    super.destroy();
  }

  /** The spec this figure was built from (pass it back to new Figure() to rebuild). */
  toSpec() {
    const S = this.spec;
    return { name: S.name, body: { base: S.bodyBase, ...S.body }, palette: { ...S.palette }, parts: { ...S.parts }, jewellery: [...S.jewellery], pose: S.pose, personality: { ...this.personality } };
  }

  /* ── per-frame ── */
  update(t, dt) {
    if (!this.B) return;
    this._dt = dt;
    const S = this.state, G = this.gesture, M = this.motion, st = this.stage, n = st.noise, sd = this._seed, B = this.B, Pn = this.personality, E = Pn.energy, Z = this.poseState;
    const { w, h } = this.H, kf = this.kf;

    if (t > this._nextBlink) { this.blink(); if (Math.random() < 0.15) this.blink(0.22); }
    const target = this._lookTarget(t);
    const hp = this.headPos;
    let gx = 0, gy = 0, fx = 0, fy = 0, tilt = 0;
    if (target) {
      const dx = (target.x - hp.x) * this.facing, dy = target.y - hp.y;
      gx = clamp(dx / 110, -1, 1) * 3.4; gy = clamp(dy / 110, -1, 1) * 2.8;
      fx = clamp(dx / 260, -1, 1) * 6; fy = clamp(dy / 260, -1, 1) * 5;
      tilt = clamp(dx / 400, -1, 1) * 4;
    }
    const sc = this._sacc;
    if (t > sc.next) { sc.tx = (Math.random() - 0.5) * (target ? 0.8 : 2.4); sc.ty = (Math.random() - 0.5) * (target ? 0.6 : 1.6); sc.next = t + (0.5 + Math.random() * 2.2) / E; }
    sc.x = approach(sc.x, sc.tx, 40, dt); sc.y = approach(sc.y, sc.ty, 40, dt);
    const Lk = this.look;
    Lk.gx = approach(Lk.gx, gx, 22, dt); Lk.gy = approach(Lk.gy, gy, 22, dt);
    Lk.fx = approach(Lk.fx, fx, 5 * Pn.tempo, dt); Lk.fy = approach(Lk.fy, fy, 5 * Pn.tempo, dt);
    Lk.tilt = approach(Lk.tilt, tilt, 3.5, dt);

    if (M.walk > 0) M.step += Math.abs(this.x - this._lastX) / (B.thigh * 0.62);
    const dxRoot = this.x - this._lastX;
    const vx = dt > 0 ? dxRoot / dt : 0;
    this._lastX = this.x;
    const walkBob = M.walk * Math.abs(Math.sin(M.step * Math.PI)) * -3;

    this._breathPh += dt * 1.7 * S.breath;
    const br = Math.sin(this._breathPh) * Math.min(1.4, E);
    const swayA = n(t * 0.22, sd) * 1.4 * S.sway * E;
    const swayX = n(sd, t * 0.18) * 1.4 * S.sway * E;
    const tx = n(t * 22, sd + 5) * 1.3 * S.tremble, ty = n(sd + 9, t * 22) * 0.8 * S.tremble;
    const sq = S.squash + M.sq;

    // pose blending: per arm weight, emotion arms underneath
    const armSwing = M.walk * Math.sin(M.step * Math.PI) * 16 * (this._swingK || 1);
    const aim = this.aimDeg;
    const armL = lerp(S.armL + G.armL + armSwing, Z.armL - aim * 0.9, Z.wL) + br * 1.2;
    const armR = lerp(S.armR + G.armR - armSwing, Z.armR + aim, Z.wR) + br * 1.2;
    const elbowL = lerp(S.elbowL + G.elbowL, Z.elbowL, Z.wL);
    const elbowR = lerp(S.elbowR + G.elbowR, Z.elbowR, Z.wR);
    const air = clamp(-M.y / 30, 0, 1);
    const legPh = [M.step * Math.PI, M.step * Math.PI + Math.PI];
    const hipA = [Z.hipL + M.walk * Math.max(0, Math.sin(legPh[0])) * 12 + air * 22, Z.hipR + M.walk * Math.max(0, Math.sin(legPh[1])) * 12 + air * 22];
    const kneeA = [Z.kneeL + M.walk * Math.max(0, Math.sin(legPh[0])) * 38 + air * 55, Z.kneeR + M.walk * Math.max(0, Math.sin(legPh[1])) * 38 + air * 55];
    const spine = S.lean + G.lean + swayA + Z.spine + B.posture + M.walk * 3 + tx * 0.4;
    const nod = S.headNod + G.headNod;
    const headTilt = S.headTilt + G.headTilt + Lk.tilt + Z.headTilt + n(t * 0.3, sd + 2) * 1.5 * S.sway * E + tx * 0.8;

    // skeleton
    const legs = [0, 1].map((i) => {
      const s = i ? 1 : -1, Hp = [s * B.hipW * 0.28, 0], d1 = dir(hipA[i], s), K = add(Hp, mul(d1, B.thigh)), d2 = dir(hipA[i] - kneeA[i], s), A = add(K, mul(d2, B.shin));
      return { Hp, K, A };
    });
    const low = Math.max(legs[0].A[1], legs[1].A[1]) + B.footL * 0.28;
    const Pp = [0, -low];
    legs.forEach((l) => { l.Hp = add(l.Hp, Pp); l.K = add(l.K, Pp); l.A = add(l.A, Pp); });
    const torsoM = new DOMMatrix().translate(Pp[0], Pp[1]).rotate(spine);
    const shoulderY = -S.shoulder - G.shoulder - br * 0.6;
    const J = this._J = { t, dt, vx, P: Pp, Hp: legs.map((l) => l.Hp), K: legs.map((l) => l.K), A: legs.map((l) => l.A), torsoM, groundY: 0, armRaise: [armL, armR], S: [], E: [], W: [], H: [], d1: [], d2: [] };
    [0, 1].forEach((i) => {
      const s = i ? 1 : -1, a = i ? armR : armL, e = i ? elbowR : elbowL;
      const Sp = tp(torsoM, s * (B.shoulderW / 2 - B.armW * 0.35), -B.torso + B.armW * 0.45 + shoulderY);
      const d1 = rot(dir(a, s), spine), Ep = add(Sp, mul(d1, B.upperArm)), d2 = rot(dir(a - e, s), spine), Wp = add(Ep, mul(d2, B.foreArm)), Hc = add(Wp, mul(d2, 5 * B.handS));
      J.S.push(Sp); J.E.push(Ep); J.W.push(Wp); J.H.push(Hc); J.d1.push(d1); J.d2.push(d2);
    });
    const N = tp(torsoM, 0, -B.torso + 2 + shoulderY * 0.4);
    const headAng = spine + headTilt;
    const headM = new DOMMatrix().translate(N[0], N[1] + nod * 0.35 * kf).rotate(headAng).translate(0, -(B.neck + h * 0.9));
    const fX = (S.faceX + G.faceX + Lk.fx) * kf * 0.55, fY = (S.faceY + nod * 0.55 + Lk.fy) * kf * 0.55;
    const faceM = headM.translate(fX, fY);
    J.headM = headM; J.faceM = faceM; J.headAng = headAng; J.fX = fX; J.N = N;
    this.headVel = (headAng - this._lastHeadAng) / Math.max(dt, 0.001);
    this._lastHeadAng = headAng;

    // group transforms
    const tm = mstr(torsoM), hm = mstr(headM);
    this.L.backTorso.setAttribute('transform', tm); this.L.torso.setAttribute('transform', tm); this.L.torsoOver.setAttribute('transform', tm);
    this.L.backHead.setAttribute('transform', hm); this.L.headUnder.setAttribute('transform', hm); this.L.head.setAttribute('transform', hm); this.L.headTop.setAttribute('transform', hm);
    const fm = `translate(${f1(fX)},${f1(fY)})`;
    this.L.faceUnder.setAttribute('transform', fm); this.L.faceCore.setAttribute('transform', fm); this.L.faceOver.setAttribute('transform', fm);

    // limbs
    legs.forEach((l, i) => {
      const e = this.legEls[i], s = i ? 1 : -1;
      e.thigh.setAttribute('d', capsule(l.Hp, l.K, B.legW, B.legW * 0.82));
      e.shin.setAttribute('d', capsule(l.K, l.A, B.legW * 0.8, B.legW * 0.55));
      e.foot.setAttribute('cx', f1(l.A[0] + s * B.footL * 0.15)); e.foot.setAttribute('cy', f1(l.A[1] + B.footL * 0.12));
      e.foot.setAttribute('rx', f1(B.footL * 0.5)); e.foot.setAttribute('ry', f1(B.footL * 0.22));
    });
    [0, 1].forEach((i) => {
      this.armEls[i].upper.setAttribute('d', capsule(J.S[i], J.E[i], B.armW, B.armW * 0.84));
      this.armEls[i].fore.setAttribute('d', capsule(J.E[i], J.W[i], B.armW * 0.8, B.armW * 0.58));
      const hd = this.handEls[i], style = this.hands[i] || 'open';
      if (hd.cur !== style) { if (hd.cur) hd.styles[hd.cur].setAttribute('opacity', 0); (hd.styles[style] || hd.styles.open).setAttribute('opacity', 1); hd.cur = style; }
      hd.g.setAttribute('transform', `translate(${f1(J.H[i][0])},${f1(J.H[i][1])}) rotate(${f1(deg(J.d2[i]) - 90)})`);
    });

    this._renderFace(t, dt, Lk, sc, kf);

    // chains lag behind when the figure moves
    const shift = -(dxRoot / this.scale) * this.facing;
    if (Math.abs(dxRoot) > 60) this.chains.forEach((c) => (c.ready = false));
    else if (shift) this.chains.forEach((c) => c.shift(shift * c.drag, 0));
    for (const [impl, ps] of this.partStates) impl.update(this, ps, J);

    // root
    const s = this.scale;
    let rootM = new DOMMatrix().translate(this.x + swayX + tx, this.y + M.y + walkBob + ty);
    if (M.rot) rootM = rootM.rotate(M.rot); // a fall: the whole body turns about the feet
    rootM = rootM.scale(s * this.facing * (1 + sq), s * (1 - sq));
    this._rootM = rootM;
    this.root.setAttribute('transform', mstr(rootM));
    const spread = Math.abs(legs[1].A[0] - legs[0].A[0]);
    const airK = clamp(-M.y / 80, 0, 0.7);
    this.shadowEl.setAttribute('cx', f1(this.x + 4)); this.shadowEl.setAttribute('cy', f1(this.y + 2));
    this.shadowEl.setAttribute('rx', f1((spread + B.footL * 2 + 14) * 0.6 * s * (1 - airK * 0.5)));
    this.shadowEl.setAttribute('opacity', (0.28 * (1 - airK)).toFixed(2));

    if (this._emote) this._emote.g.setAttribute('transform', `translate(${f1(this.x - this._emote.ax)},${f1(this.y + M.y + walkBob - this._emote.ay)})`);
    if (this._bubble) { const b = this._bubble; const bx = clamp(this.x - b.ax, -b.x + 8, st.width - b.x - b.w - 8); b.g.setAttribute('transform', `translate(${f1(bx)},${f1(Math.min(0, this.y + M.y + walkBob - b.ay))})`); }
  }

  _renderFace(t, dt, Lk, sc, kf) {
    // tiny on screen (lod 2): the face is a few pixels, so it is redrawn on threes (blinks still show)
    if (this.lod >= 2 && (this._faceN = ((this._faceN | 0) + 1) % 3) && !this.blinkAmt) return;
    const S = this.state, G = this.gesture, { w, h } = this.H, F = this.F;
    const open = Math.max(0, S.eyeOpen * (1 - this.blinkAmt));
    const wide = S.eyeWide, smile = S.eyeSmile;
    const gzx = clamp(S.gazeX + Lk.gx + sc.x, -4.5, 4.5), gzy = clamp(S.gazeY + Lk.gy + sc.y, -3.5, 3.5);
    const round = F.eyes === 'round', fierce = F.eyes === 'fierce', nv = this.nv || FACE0;
    const sclera = round ? '#1d1412' : scleraColor(this.pal.sclera, nv.red);
    this.eyes.forEach((e) => {
      const cx = e.s * w * 0.42, cy = F.eyeY - S.browY * kf * 0.08;
      const ox = gzx * kf * 0.25;
      e.g.setAttribute('transform', `translate(${f1(cx)},${f1(cy)})`);
      if (round) {
        // bead eyes (animals): a dark lens with a shine
        const rx = w * 0.17 * wide, ry = h * 0.17 * wide;
        const top = -2 * ry * Math.min(open, 1.3), bot = 2 * ry * open * (1 - smile) - smile * 1.1 * ry * Math.min(open, 1);
        const d = `M${f1(-rx)},0 Q${f1(ox)},${f1(top)} ${f1(rx)},0 Q${f1(ox)},${f1(bot)} ${f1(-rx)},0 Z`;
        e.sclera.setAttribute('d', d); e.cpath.setAttribute('d', d);
        e.hl.setAttribute('cx', f1(-rx * 0.3 + ox)); e.hl.setAttribute('cy', f1(-ry * 0.4 * Math.min(open, 1))); e.hl.setAttribute('r', f1(rx * 0.3));
        e.hl.setAttribute('opacity', open * (1 - smile) > 0.35 ? 1 : 0);
        e.lid.setAttribute('d', `M${f1(-rx - 1)},0.4 Q${f1(ox)},${f1(top)} ${f1(rx + 1.2)},0.4`);
        return;
      }
      // almond "fish-shaped" eye with a lifted outer corner and a kajal flick
      const rx = w * 0.25 * wide, ry = h * 0.12 * wide;
      const E = almondEye({ s: e.s, rx, ry, open, smile, ox, kajal: nv.kajal, fierce });
      e.sclera.setAttribute('d', E.sclera); e.cpath.setAttribute('d', E.sclera); e.sclera.setAttribute('fill', sclera);
      const ir = ry * 1.15 * nv.iris;
      const ix = clamp(gzx * kf * 0.46, -rx + ir * 0.7, rx - ir * 0.7), iy = gzy * kf * 0.32 + E.irisDy;
      e.irisC.setAttribute('cx', f1(ix)); e.irisC.setAttribute('cy', f1(iy)); e.irisC.setAttribute('r', f1(ir));
      e.pupil.setAttribute('cx', f1(ix)); e.pupil.setAttribute('cy', f1(iy)); e.pupil.setAttribute('r', f1(ir * (fierce ? 0.35 : 0.5)));
      e.hl.setAttribute('cx', f1(ix - ir * 0.35)); e.hl.setAttribute('cy', f1(iy - ir * 0.4)); e.hl.setAttribute('r', f1(ir * 0.2));
      e.lid.setAttribute('d', E.lid);
      e.kohl.setAttribute('d', E.kohl);
      e.lowKohl.setAttribute('d', E.lowKohl); e.lowKohl.setAttribute('opacity', E.lowKohlOpacity.toFixed(2));
      e.crease.setAttribute('d', E.crease);
    });
    this.brows.forEach((b, i) => {
      const sgn = i === 0 ? -1 : 1;
      const asym = (i === 0 ? -1 : 0.3) * S.browAsym;
      const base = F.eyeY - h * 0.25 + (S.browY + G.browY + asym) * kf * 0.6 - (open > 1 ? (open - 1) * 3 : 0) + (fierce ? 1 : 0);
      const fi = fierce ? 2.2 : 0;
      const inY = base - S.browInner * kf * 0.6 + 0.8 + fi, outY = base + S.browInner * 0.3 * kf * 0.6 + nv.outer * kf * 0.6 + 1.2 - fi * 0.4;
      const peakX = sgn * w * (0.42 - 0.04 * nv.arch), peakY = Math.min(inY, outY) - h * 0.05 * nv.arch - 0.8;
      b.setAttribute('d', bowBrow(sgn * w * 0.1, inY, sgn * w * 0.8, outY, peakX, peakY, this.B.browW * 0.95, sgn));
    });
    const wr = clamp(nv.wrinkle, 0, 1);
    this.wrinkleEl.setAttribute('opacity', (wr * 0.7).toFixed(2));
    if (wr > 0.01) this.wrinkleEl.setAttribute('d', noseWrinkle(w, F.eyeY - h * 0.03));
    const k = kf, wM = (S.mouthWidth + (this._talkW || 0)) * k, hw = wM / 2, sm = S.mouthSmile;
    const mo = clamp(S.mouthOpen + G.mouthOpen + this._talk * (0.6 + this.stage.noise(t * 18, this._seed) * 0.4), 0, 1.2);
    const my = F.mouthY, cy0 = my - sm * 3.5 * k;
    const lY = cy0 - S.mouthAsym * 0.5 * k, rY = cy0 + S.mouthAsym * 0.5 * k;
    if (mo < 0.06) { this.mouth.setAttribute('d', `M${f1(-hw)},${f1(lY)} Q0,${f1(my + sm * 6 * k)} ${f1(hw)},${f1(rY)}`); this.mouth.setAttribute('fill', 'none'); }
    else {
      const up = cy0 - sm * 1.5 * k - mo * (3 + Math.max(0, 14 - S.mouthWidth) * 0.45) * k, lowY = cy0 + sm * 8 * k + mo * 16 * k;
      this.mouth.setAttribute('d', `M${f1(-hw)},${f1(lY)} Q0,${f1(up)} ${f1(hw)},${f1(rY)} Q0,${f1(lowY)} ${f1(-hw)},${f1(lY)} Z`);
      this.mouth.setAttribute('fill', this.pal.lips);
    }
    if (F.fangs) {
      const fy = (cy0 + (cy0 - mo * 3 * k)) / 2, big = F.fangs === 'tusks' ? 2 : 1;
      this.fangEl.setAttribute('d', `M${f1(-hw * 0.55)},${f1(fy)} l${f1(1.6 * big)},${f1(4 * big * k)} l${f1(1.6 * big)},${f1(-4 * big * k)} Z M${f1(hw * 0.55 - 3.2 * big)},${f1(fy)} l${f1(1.6 * big)},${f1(4 * big * k)} l${f1(1.6 * big)},${f1(-4 * big * k)} Z`);
      this.fangEl.setAttribute('opacity', mo > 0.12 || F.fangs === 'tusks' ? 1 : 0);
    }
    this.cheeks.forEach((c) => c.setAttribute('opacity', clamp(S.blush, 0, 1).toFixed(2)));
    this.flushEl.setAttribute('opacity', (clamp(S.flush, 0, 1) * 0.28 + (this._flash || 0) * 0.45).toFixed(2));
    const tc = (t * 0.7) % 1;
    this.tears.forEach((te, i) => {
      const sgn = i === 0 ? -1 : 1;
      te.setAttribute('transform', `translate(${f1(sgn * w * 0.42)},${f1(F.eyeY + h * 0.12 + tc * h * 0.45)}) scale(${(0.8 + tc * 0.4).toFixed(2)})`);
      te.setAttribute('opacity', (clamp(S.tear, 0, 1) * (1 - tc * 0.6)).toFixed(2));
    });
    const sw = (t * 0.5) % 1;
    this.sweatEl.setAttribute('transform', `translate(0,${f1(sw * h * 0.25)})`);
    this.sweatEl.setAttribute('opacity', (clamp(S.sweat, 0, 1) * (1 - sw * 0.5)).toFixed(2));
  }
}

function sparkle(stage, x, y) {
  const g = el('g', { transform: `translate(${f1(x)},${f1(y)})`, 'pointer-events': 'none' }, stage.layers.fx);
  const s = el('g', {}, g);
  el('path', { d: 'M0,-26 Q3,-3 26,0 Q3,3 0,26 Q-3,3 -26,0 Q-3,-3 0,-26 Z', fill: '#ffd65a', stroke: '#9a6a00', 'stroke-width': 1.5 }, s);
  el('circle', { r: 5, fill: '#fffbe6' }, s);
  gsap.timeline({ onComplete: () => g.remove() })
    .fromTo(s, { scale: 0.1, rotation: 0, svgOrigin: '0 0' }, { scale: 1.25, rotation: 45, svgOrigin: '0 0', duration: 0.18, ease: 'back.out(3)' })
    .to(s, { scale: 0, rotation: 90, svgOrigin: '0 0', duration: 0.4, ease: 'power2.in' }, '+=0.15');
}

/* ───────────────────────── Cast: relationships & emotional contagion ───────────────────────── */

const RESPONSES = {
  ally: { hasya: ['hasya', 0.7], veera: ['veera', 0.75], karuna: ['karuna', 0.6], bhayanaka: ['veera', 0.8], adbhuta: ['adbhuta', 0.6], raudra: ['veera', 0.5], shringara: ['hasya', 0.4] },
  enemy: { veera: ['raudra', 0.8], raudra: ['raudra', 0.6], hasya: ['raudra', 0.5], bhayanaka: ['hasya', 0.6], karuna: ['hasya', 0.5] },
  fears: { raudra: ['bhayanaka', 0.9], veera: ['bhayanaka', 0.7], hasya: ['curious', 0.4] },
  loves: { hasya: ['shringara', 0.7], karuna: ['karuna', 0.8], bhayanaka: ['bhayanaka', 0.6], shringara: ['shringara', 0.9] },
  mentor: { veera: ['shanta', 0.6], hasya: ['shanta', 0.5], bhayanaka: ['veera', 0.5], karuna: ['karuna', 0.5] },
  rival: { hasya: ['bibhatsa', 0.5], veera: ['veera', 0.7], adbhuta: ['bibhatsa', 0.4] },
};
export function defineRelation(type, map) { RESPONSES[type] = map; }

export class Cast {
  constructor(stage) { this.stage = stage; this.members = new Map(); this.links = []; this._offs = []; }
  add(id, character) {
    this.members.set(id, character); character.castId = id;
    this._offs.push(character.on('react', (e) => this._spread(character, e)));
    return character;
  }
  get(id) { return typeof id === 'string' ? this.members.get(id) : id; }
  /** b responds to a. relate('lakshmana', 'rama', 'ally') makes Lakshmana mirror Rama. */
  relate(a, b, type, strength = 0.8) { this.links.push({ a: this.get(a), b: this.get(b), type, strength }); return this; }
  unrelate(id) { const c = this.get(id); this.links = this.links.filter((l) => l.a !== c && l.b !== c); }
  remove(id) { const c = this.get(id); this.unrelate(id); this.members.delete(c?.castId); }
  _spread(src, { key, intensity, source }) {
    if (source === 'contagion') return; // one hop only, so feelings don't echo forever
    this.links.filter((l) => l.a === src && l.b && l.b.stage).forEach((l) => {
      const r = (RESPONSES[l.type] || {})[key];
      l.b.glance(src, 1.4);
      if (!r) return;
      gsap.delayedCall(0.25 + Math.random() * 0.3, () => l.b.root.isConnected && l.b.react(r[0], clamp(intensity * r[1] * l.strength, 0, 1), { source: 'contagion' }));
    });
  }
}

/* ───────────────────────── Story: scripts you can interrupt ───────────────────────── */

export class Story {
  constructor({ stage, world = null, cast }) { this.stage = stage; this.world = world; this.cast = cast; this.running = false; }
  stop() { this.stopped = true; this.cast.members.forEach((c) => c.hush()); }
  async play(script) {
    this.stopped = false; this.running = true;
    try { for (const step of script) { if (this.stopped) break; await this.step(step); } }
    finally { this.running = false; }
    return !this.stopped;
  }
  _who(id) { const c = this.cast.get(id); if (!c) throw new Error(`Story: nobody called "${id}"`); return c; }
  async step(s) {
    if (this.stopped) return;
    if (typeof s === 'function') return s(this);
    if (s.parallel) return Promise.all(s.parallel.map((p) => this.step(p)));
    if (s.wait != null) return wait(s.wait);
    if (s.say) return this._who(s.say).say(s.text, { emotion: s.emotion, intensity: s.intensity });
    if (s.feel) return this._who(s.feel).feel(s.emotion, s.intensity ?? 1);
    if (s.react) return this._who(s.react).react(s.emotion, s.intensity ?? 1);
    if (s.mix) return this._who(s.mix).mix(s.weights);
    if (s.pose) return this._who(s.pose).pose(s.name);
    if (s.shoot) return this._who(s.shoot).shoot(typeof s.at === 'string' ? this._who(s.at) : s.at);
    if (s.walk) return this._who(s.walk).walkTo(typeof s.to === 'string' ? this._who(s.to).x - 90 * Math.sign(this._who(s.to).x - this._who(s.walk).x) : s.to);
    if (s.look) { const c = this._who(s.look); const t = typeof s.at === 'string' ? this._who(s.at) : s.at; c.glance(t, s.for ?? 2); return; }
    if (s.face) { const c = this._who(s.face); const t = this._who(s.toward); c.face(Math.sign(t.x - c.x)); return; }
    if (s.act) { const c = this._who(s.act); return c[s.do](...(s.args || [])); }
    if (s.emote) return this._who(s.emote).emote(s.type);
    if (s.draw && this.world) return this.world.draw(s.draw, s.opts || {});
  }
}

/* drawing helpers, shared with the angle models in bhava-angles.js */
export const _geom = { capsule, smooth, ribbon, add, sub, mul, mix2, rot, tp, norm, deg, mstr, f1, torsoOutline, ln, hatch, chainPts };
Figure.bhavaName = 'Figure';
