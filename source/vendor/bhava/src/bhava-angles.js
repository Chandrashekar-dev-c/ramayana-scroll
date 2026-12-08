/*!
 * Bhava Angles — every character drawn at four angles: front, three-quarter, side and back.
 *
 *   import './bhava-angles.js';            // after bhava-figure.js; Figures gain the angles
 *   rama.turnTo(90)                         // step round to a side view (on twos, face leads)
 *   rama.turnTo(180)                        // show the back
 *   rama.angleMode = 'auto'                 // default: front at rest, side while walking, shooting, jumping
 *   rama.jump()                             // crouch, stretch, tuck, land
 *
 * The front view is v1's Figure, untouched. The other three are separate models, drawn
 * for their angle the way a 2D animator draws a model sheet: their own head outline,
 * their own face layout, their own costume shapes and their own overlap order.
 * Nothing is rotated. Only the skeleton is shared (a small 3D stick figure, so a pose
 * reads the same from every angle); the drawings are attached to its projected joints.
 * A turn steps through the drawings (front, 3/4, side, back) instead of tweening.
 */
import { gsap, el, clamp, lerp, approach, Chain, FACE0, kohlWing, bowBrow } from './bhava.js';
import { Figure, PARTS, _geom } from './bhava-figure.js';
import { defineAddon, use } from './bhava-addons.js';

const { capsule, smooth, ribbon, add, sub, mul, mix2, tp, norm, deg, mstr, f1, torsoOutline, ln, hatch, chainPts } = _geom;
const R = Math.PI / 180;

/* ───────────── colour helpers ───────────── */
function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function mixHex(a, b, t) {
  if (!a || a[0] !== '#' || a.length !== 7) return a;
  const A = hexToRgb(a), B = hexToRgb(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

/* ───────────── a tiny 3D stick figure (local space: a = side, y = down, f = forward) ───────────── */
const vadd = (p, q) => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];
const vsub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const vmul = (p, k) => [p[0] * k, p[1] * k, p[2] * k];
const vdot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const vlen = (p) => Math.hypot(p[0], p[1], p[2]);
function limbDir(pitch, roll, side) { const p = pitch * R, r = roll * R; return [side * Math.cos(p) * Math.sin(r), Math.cos(p) * Math.cos(r), Math.sin(p)]; }
function bendToward(d, pole, angle) {
  let pp = vsub(pole, vmul(d, vdot(d, pole)));
  const l = vlen(pp); pp = l < 1e-4 ? [0, 0, 1] : vmul(pp, 1 / l);
  const a = angle * R;
  return vadd(vmul(d, Math.cos(a)), vmul(pp, Math.sin(a)));
}

/* ───────────── poses for the turned views (pitch = forward swing, roll = outward raise) ───────────── */
// index 0 is the figure's L side, 1 its R side (the bow hand), as in v1.
const P3_KEYS = ['aP0', 'aR0', 'e0', 'aP1', 'aR1', 'e1', 'lP0', 'lR0', 'k0', 'lP1', 'lR1', 'k1', 'spine', 'nod', 'w0', 'w1'];
export const POSE3_BASE = { aP0: 4, aR0: 7, e0: 12, aP1: 4, aR1: 7, e1: 12, lP0: 0, lR0: 3, k0: 0, lP1: 0, lR1: 3, k1: 0, spine: 0, nod: 0, w0: 0, w1: 0 };
export const POSES3 = {
  stand: {},
  hold: { aP1: 10, aR1: 6, e1: 26, w1: 1 },
  archer: { aP1: 88, aR1: 4, e1: 4, aP0: 90, aR0: 2, e0: 150, w0: 1, w1: 1, lP0: -16, lP1: 18, k0: 6, k1: 14, spine: -4 },
  leap: { aP1: 88, aR1: 4, e1: 4, aP0: 90, aR0: 2, e0: 150, w0: 1, w1: 1, lP0: 30, lP1: 45, k0: 70, k1: 95 },
  bless: { aP1: 30, aR1: 14, e1: 118, w1: 1 },
  namaste: { aP0: 26, aR0: 10, e0: 116, aP1: 26, aR1: 10, e1: 116, w0: 1, w1: 1, nod: 6 },
  menace: { aP0: 120, aR0: 40, e0: 30, aP1: 120, aR1: 40, e1: 30, w0: 1, w1: 1, lP0: -12, lP1: 14, k0: 10, k1: 12, spine: 6 },
  prowl: { aP0: 35, aR0: 28, e0: 60, aP1: 40, aR1: 28, e1: 64, w0: 1, w1: 1, lP0: -10, lP1: 14, k0: 12, k1: 14, spine: 9 },
  think: { aP1: 16, aR1: 12, e1: 150, w1: 1, nod: 4 },
  point: { aP1: 88, aR1: 4, e1: 4, w1: 1 },
  guard: { aP1: 26, aR1: 12, e1: 140, w1: 1 },
  crouch: { lP0: 45, lP1: 35, k0: 85, k1: 75, spine: 15 },
  wide: { lR0: 12, lR1: 12, lP0: -10, lP1: 12 },
};
export function definePose3(name, values) { POSES3[name] = values; }

/* ───────────── the angle part registry ───────────── */
// defineAnglePart(slot, name, { build(fig, L, V) -> state, update?(fig, state, J, V) })
// V = { name: 'q' | 'side' | 'back', th: degrees, near: index of the limb nearer the viewer }
export const ANGLE_PARTS = {};
export function defineAnglePart(slot, name, impl) { (ANGLE_PARTS[slot] ||= {})[name] = impl; }
const NONE = { build() { return {}; } };

/* ───────────── view descriptions: overlap order is drawn per angle ───────────── */
const ORDER = {
  q: ['back', 'headBack', 'farArm', 'farArmOver', 'farHand', 'farProps', 'backTorso', 'farLeg', 'farLower', 'torso', 'torsoOver', 'nearLeg', 'nearLower', 'lower', 'frontDrape', 'neck', 'head', 'headTop', 'nearArm', 'nearArmOver', 'nearHand', 'props', 'front'],
  side: ['back', 'farArm', 'farArmOver', 'farHand', 'farProps', 'backTorso', 'farLeg', 'farLower', 'torso', 'torsoOver', 'nearLeg', 'nearLower', 'lower', 'frontDrape', 'headBack', 'neck', 'head', 'headTop', 'nearArm', 'nearArmOver', 'nearHand', 'props', 'front'],
  back: ['frontDrape', 'farProps', 'props', 'farLeg', 'nearLeg', 'farLower', 'nearLower', 'lower', 'torso', 'torsoOver', 'farArm', 'farArmOver', 'farHand', 'nearArm', 'nearArmOver', 'nearHand', 'neck', 'head', 'backTorso', 'headBack', 'headTop', 'back', 'front'],
};
const VIEWS = { q: { name: 'q', th: 45, near: 0 }, side: { name: 'side', th: 90, near: 0 }, back: { name: 'back', th: 180, near: 0 } };
const STEPS = [0, 45, 90, 180]; // the drawn angles, per side

/* ───────────── body shape per angle ───────────── */
// half-widths seen from the front, and depths seen from the side, at a height fraction t (0 pelvis .. 1 shoulder)
function frontHalf(B, t) {
  const sw = B.shoulderW / 2, cw = B.chestW / 2, ww = B.waistW / 2 + B.belly * 7, hw = B.hipW / 2;
  return t > 0.72 ? lerp(cw, sw, (t - 0.72) / 0.28) : t > 0.3 ? lerp(ww, cw, (t - 0.3) / 0.42) : lerp(hw, ww, t / 0.3);
}
// Side body style for men. 'column' (default) follows the person's Rama reference: a slim straight
// column, chest a touch deeper than the bare anatomy, flat back, barely any waist pinch, so the torso
// lines up with the dhoti below it. 'thin' is the original v1 depth. Set globalThis.BHAVA_SIDE_BODY.
const sideStyle = () => (globalThis.BHAVA_SIDE_BODY === 'thin' ? 'thin' : 'column');
const isBroad = (B) => B.bust < 0.2 && sideStyle() === 'column';
function sideDepth(B) {
  if (!isBroad(B)) return { cd: B.chestW * 0.5 + B.bust * 3, wd: B.waistW * 0.55 + B.belly * 9, hd: B.hipW * 0.56 };
  return { cd: B.chestW * 0.74 + (B.shoulderW - B.chestW) * 0.1, wd: B.waistW * 0.84 + B.belly * 9, hd: B.hipW * 0.68 };
}
const smooth01 = (a, b, t) => { const x = clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
// in profile a man's chest is cheated a little toward camera, on the front edge only (no back hump)
function chestOpen(B, t) { return isBroad(B) ? 0.08 * smooth01(0.4, 0.75, t) * frontHalf(B, t) : 0; }
const pw = (tab, t) => { for (let i = 1; i < tab.length; i++) if (t <= tab[i][0]) { const [t0, a] = tab[i - 1], [t1, b] = tab[i]; return lerp(a, b, (t - t0) / (t1 - t0)); } return tab[tab.length - 1][1]; };
// profile: how far the chest/belly reaches forward, and the back reaches backward
function profFront(B, t) {
  const { cd, wd, hd } = sideDepth(B);
  if (isBroad(B)) return pw([[0, 0.46 * hd], [0.15, 0.47 * hd + B.belly * 5], [0.35, 0.48 * wd + B.belly * 10], [0.55, 0.5 * cd], [0.72, 0.54 * cd], [0.9, 0.46 * cd], [1, 0.26 * cd]], t);
  return pw([[0, 0.44 * hd], [0.15, 0.47 * hd + B.belly * 5], [0.35, 0.46 * wd + B.belly * 10], [0.55, 0.5 * cd + B.bust * 3], [0.72, 0.6 * cd + B.bust * 6], [0.9, 0.48 * cd], [1, 0.26 * cd]], t);
}
function profBack(B, t) {
  const { cd, wd, hd } = sideDepth(B);
  if (isBroad(B)) return pw([[0, 0.5 * hd], [0.1, 0.52 * hd], [0.3, 0.47 * wd], [0.5, 0.48 * cd], [0.72, 0.5 * cd], [0.88, 0.44 * cd], [1, 0.3 * cd]], t);
  return pw([[0, 0.5 * hd], [0.08, 0.58 * hd], [0.25, 0.45 * hd], [0.45, 0.4 * wd], [0.7, 0.52 * cd], [0.9, 0.5 * cd], [1, 0.3 * cd]], t);
}
/** right (forward) and left (backward) edge of the torso at height t, for a view */
function torsoEdges(B, V, t, widen = 1) {
  if (V.name === 'side') { const o = chestOpen(B, t); return [(profFront(B, t) + o) * widen, -profBack(B, t) * widen]; }
  if (V.name === 'back') { const w = frontHalf(B, t) * widen; return [w, -w]; }
  // three-quarter: the front half-width foreshortened, plus the profile showing on the forward edge
  const W = frontHalf(B, t);
  return [(W * 0.6 + profFront(B, t) * 0.62) * widen, -(W * 0.66 + profBack(B, t) * 0.5) * widen];
}
/** x of the body's centre line (breastbone) seen from this view */
function centreX(B, V, t) { return V.name === 'q' ? profFront(B, t) * 0.62 - frontHalf(B, t) * 0.1 : V.name === 'side' ? profFront(B, t) : 0; }
/** closed torso outline in torso space for a view, from height `bottom` to `top` */
function torsoPath(B, V, { top = 1, bottom = 0, widen = 1 } = {}) {
  if (V.name === 'back') return torsoOutline(B, top, bottom, 'round', widen).d;
  const T = B.torso, ts = [0, 0.08, 0.2, 0.35, 0.5, 0.62, 0.72, 0.82, 0.9, 0.96, 1].filter((t) => t >= bottom - 1e-6 && t <= top + 1e-6);
  if (ts[0] > bottom) ts.unshift(bottom);
  const R_ = ts.map((t) => [torsoEdges(B, V, t, widen)[0], -t * T]);
  const L_ = ts.slice().reverse().map((t) => [torsoEdges(B, V, t, widen)[1], -t * T]);
  // the shoulder top is drawn as a soft slope toward the neck
  const pts = [R_[0], R_[0], ...R_.slice(1), ...L_, L_[L_.length - 1]];
  return smooth(pts, true);
}

/* ───────────── head outline per angle (head space: origin = head centre, facing +x) ───────────── */
function headPts(fig, V) {
  const B = fig.B, face = fig.spec.parts.face, r = clamp((B.headW - 0.84) / 0.14, 0, 1), j = B.jaw;
  if (V.name === 'side') {
    if (face === 'monkey') return [[-0.05, -1], [0.55, -0.88], [0.85, -0.52], [0.92, -0.2], [0.98, 0.06], [1.16, 0.24], [1.24, 0.46], [1.18, 0.68], [0.98, 0.88], [0.66, 0.98], [0.25, 0.9], [-0.15, 0.64], [-0.62, 0.56], [-0.98, 0.14], [-0.86, -0.62]];
    if (face === 'animal') return [[-0.05, -1], [0.55, -0.86], [0.85, -0.46], [1.05, -0.08], [1.35, 0.16], [1.6, 0.33], [1.6, 0.47], [1.32, 0.6], [1.0, 0.72], [0.65, 0.9], [0.25, 0.9], [-0.15, 0.64], [-0.62, 0.56], [-0.98, 0.14], [-0.86, -0.62]];
    const nose = 0.12 - 0.06 * r;
    return [[-0.06, -1.0], [0.52, -0.88], [0.84, -0.52], [0.92, -0.2], [0.88, 0.02], [0.9 + nose * 0.55, 0.17], [0.92 + nose, 0.3], [0.9, 0.38], [0.89, 0.5], [0.86, 0.6], [0.8 + j * 0.06 - r * 0.06, 0.78], [0.6, 0.93 + j * 0.03], [0.26, 0.9 + j * 0.06], [-0.12, 0.66], [-0.6, 0.58], [-0.97, 0.16], [-0.88, -0.6]];
  }
  if (V.name === 'q') {
    if (face === 'animal') return [[-0.06, -1], [0.55, -0.85], [0.85, -0.42], [1.0, -0.05], [1.28, 0.25], [1.32, 0.42], [1.1, 0.62], [0.72, 0.86], [0.25, 0.98], [-0.25, 0.88], [-0.65, 0.6], [-0.97, 0.15], [-0.96, -0.4], [-0.66, -0.86]];
    if (face === 'monkey') return [[-0.06, -1], [0.58, -0.86], [0.88, -0.45], [0.96, -0.1], [1.06, 0.25], [1.06, 0.55], [0.85, 0.85], [0.42, 1.0], [-0.1, 0.94], [-0.6, 0.65], [-0.97, 0.15], [-0.96, -0.4], [-0.66, -0.86]];
    return [[-0.06, -1], [0.58, -0.86], [0.86, -0.46], [0.92, -0.12], [0.9, 0.2], [0.82, 0.52 - j * 0.05], [0.58 + j * 0.1, 0.84], [0.24, 0.99], [-0.22, 0.9], [-0.62, 0.62], [-0.96, 0.15], [-0.95, -0.4], [-0.66, -0.86]];
  }
  return null; // back: the v1 egg
}
function headPath(fig, V) {
  if (V.name === 'back') return fig.headD;
  const { w, h } = fig.H;
  return smooth(headPts(fig, V).map(([x, y]) => [x * w, y * h]), true);
}
/** where the face's centre line sits on the head for each angle */
const faceCX = (fig, V) => (V.name === 'q' ? fig.H.w * (fig.spec.parts.face === 'animal' ? 0.5 : 0.4) : V.name === 'side' ? fig.H.w * 0.55 : 0);

/* ───────────────────────── the Figure gains angles ───────────────────────── */
// an add-on on record: every method set on proto is listed in addons.list() and can be removed
const proto = use(defineAddon({ name: 'angles', install() {} })).proto(Figure);
const _build = proto._build, _update = proto.update, _pose = proto.pose, _face = proto.face, _applyFilter = proto._applyFilter, _destroy = proto.destroy, _shoot = proto.shoot;

proto._build = function () {
  _build.call(this);
  const P = this.pal;
  this.palFar = Object.fromEntries(Object.entries(P).map(([k, c]) => [k, mixHex(c, '#1b1210', 0.17)]));
  this.palFar.skin = mixHex(P.skin, P.skinShade, 0.8);
  this.palFar.line = P.line;
  this.pose3 = { ...POSE3_BASE };
  this.act3 = { ...POSE3_BASE, w: 0, lift: 0, wpn: 0, ww: 0, g2: 0, sm: 0 };
  this.angle = 0; this.angleTarget = 0; this.angleMode = this.opts.angles ?? 'auto';
  this._ph = 0; this._stepT = 0; this._viewNow = 'front'; this._sideUntil = 0; this._faceLead = 0;
  this.views = {};
  this._frontChains = this.chains; this.chains = [...this.chains];
  this.views.front = { root: this.root, chains: this._frontChains };
  // The 3/4, side and back drawings are built the first time they are needed (a turn, setAngle, or
  // anything that reads figure.views.side), not up front: a character that only ever faces the
  // camera costs a quarter of the elements. Until built, they are not listed by for...in.
  for (const v of ['q', 'side', 'back']) {
    Object.defineProperty(this.views, v, { configurable: true, enumerable: false, get: () => this._buildView(v) });
  }
};
/** Build every drawn angle now (e.g. before a scene, so the first turn costs nothing). */
proto.buildAngles = function () { for (const v of ['q', 'side', 'back']) void this.views[v]; return this; };

proto.chain = function (n, seg, drag = 0.6) {
  // as v1's chain(), plus a note of which angle model owns it
  const c = new Chain(n, seg, 0, 0); c.drag = drag; c.ready = false; c.stiff = 0.9; this.chains.push(c);
  if (this._buildingView) this._buildingView.chains.push(c);
  return c;
};

proto._buildView = function (vname) {
  const V = VIEWS[vname], st = this.stage, S = this.spec, B = this.B, { w, h } = this.H;
  const root = el('g', { class: 'bhava-figure bhava-' + vname, style: 'cursor:pointer;display:none' }, st.layers.actors);
  // keep the drawing order: this figure's views sit right after its front drawing, as q, side, back
  const vs = this.views, before = [this.root, ...['q', 'side', 'back'].slice(0, ['q', 'side', 'back'].indexOf(vname)).map((k) => Object.getOwnPropertyDescriptor(vs, k)?.value?.root)].filter(Boolean);
  const after = before[before.length - 1];
  if (after && after.parentNode === root.parentNode) after.parentNode.insertBefore(root, after.nextSibling);
  root.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.emit('tap', this); });
  const L = {};
  ORDER[vname].forEach((n) => (L[n] = el('g', { 'data-layer': n }, root)));
  ['faceUnder', 'faceCore', 'faceOver'].forEach((n) => (L[n] = el('g', {}, L.head)));
  // per-limb groups: index 0 / 1 -> near / far for this view
  const nf = (near, far) => (V.near === 0 ? [L[near], L[far]] : [L[far], L[near]]);
  L.legI = nf('nearLeg', 'farLeg'); L.lowerI = nf('nearLower', 'farLower'); L.armI = nf('nearArm', 'farArm');
  L.armOverI = nf('nearArmOver', 'farArmOver'); L.handI = nf('nearHand', 'farHand'); L.propI = nf('props', 'farProps');
  const view = { V, root, L, states: [], chains: [] };
  Object.defineProperty(this.views, vname, { value: view, enumerable: true, configurable: true, writable: true });
  this._buildingView = view;
  const col = (i) => (i === V.near || vname === 'back' ? this.pal : this.palFar);
  view.col = col;
  const P = this.pal, line = { stroke: P.line, 'stroke-width': 1.8, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };

  // ---- core body, drawn for this angle ----
  view.leg = [0, 1].map((i) => ({ thigh: el('path', { fill: col(i).skin, ...line }, L.legI[i]), shin: el('path', { fill: col(i).skin, ...line }, L.legI[i]), foot: el('path', { fill: col(i).skin, ...line }, L.legI[i]) }));
  el('path', { d: torsoPath(B, V), fill: P.skin, ...line }, L.torso);
  if (B.belly > 0.3 && vname !== 'back') { const c = centreX(B, V, 0.3); el('path', { d: `M${f1(c - B.chestW * 0.3)},${f1(-B.torso * 0.3)} Q${f1(c)},${f1(-B.torso * 0.22)} ${f1(c + B.chestW * 0.12)},${f1(-B.torso * 0.3)}`, fill: 'none', stroke: P.skinShade, 'stroke-width': 1, opacity: 0.6 }, L.torso); }
  if (vname === 'back') {
    // a back has its own landmarks: the spine and two shoulder blades
    const T = B.torso, cw = B.chestW / 2;
    el('path', { d: `M0,${f1(-T * 0.86)} L0,${f1(-T * 0.2)} M${f1(-cw * 0.62)},${f1(-T * 0.78)} Q${f1(-cw * 0.38)},${f1(-T * 0.64)} ${f1(-cw * 0.12)},${f1(-T * 0.72)} M${f1(cw * 0.62)},${f1(-T * 0.78)} Q${f1(cw * 0.38)},${f1(-T * 0.64)} ${f1(cw * 0.12)},${f1(-T * 0.72)}`, fill: 'none', stroke: P.skinShade, 'stroke-width': 1.2, 'stroke-linecap': 'round', opacity: 0.75 }, L.torso);
  }
  if (B.bust > 0 && vname !== 'back') {
    const T = B.torso, c = centreX(B, V, 0.62), f = torsoEdges(B, V, 0.62)[0];
    el('path', { d: `M${f1(c - B.chestW * 0.18)},${f1(-T * 0.6)} Q${f1(f)},${f1(-T * (0.52 - B.bust * 0.05))} ${f1(f - 1)},${f1(-T * 0.62)}`, fill: 'none', stroke: P.skinShade, 'stroke-width': 1.2, opacity: 0.7 }, L.torsoOver);
  }
  // neck: in profile it leans forward into the back of the jaw
  const nx = vname === 'side' ? -0.12 * w : vname === 'q' ? -0.05 * w : 0;
  el('path', { d: capsule([nx * 0.6, h * 0.55], [nx, h * 0.9 + B.neck + 6], B.neckW * (vname === 'side' ? 1.15 : 1), B.neckW * 1.15 * (vname === 'side' ? 1.1 : 1), 1), fill: P.skinShade, ...line }, L.neck);
  const hd = headPath(this, V);
  view.headD = hd;
  el('path', { d: hd, fill: P.skin, ...line }, L.head);
  if (vname !== 'back') {
    // soft shade under the jaw, like v1's chin shadow but following this angle's jaw
    const jaw = vname === 'side' ? `M${f1(-0.1 * w)},${f1(0.62 * h)} Q${f1(0.3 * w)},${f1(0.98 * h)} ${f1(0.66 * w)},${f1(0.9 * h)} Q${f1(0.3 * w)},${f1(0.8 * h)} ${f1(-0.1 * w)},${f1(0.62 * h)} Z`
      : `M${f1(-0.7 * w)},${f1(0.5 * h)} Q${f1(0.1 * w)},${f1(1.06 * h)} ${f1(0.8 * w)},${f1(0.5 * h)} Q${f1(0.1 * w)},${f1(0.86 * h)} ${f1(-0.7 * w)},${f1(0.5 * h)} Z`;
    el('path', { d: jaw, fill: P.skinShade, opacity: 0.3 }, L.head);
  }
  view.flush = el('path', { d: hd, fill: '#d7262b', opacity: 0 }, L.head);
  L.head.appendChild(L.faceUnder); L.head.appendChild(L.faceCore); L.head.appendChild(L.faceOver);
  view.arm = [0, 1].map((i) => ({ upper: el('path', { fill: col(i).skin, ...line }, L.armI[i]), fore: el('path', { fill: col(i).skin, ...line }, L.armI[i]) }));
  view.hand = [0, 1].map((i) => this._buildHandCol(L.handI[i], col(i).skin));

  // ---- parts, in v1's slot order ----
  const order = ['tail', 'back', 'hairBack', 'ears', 'face', 'lower', 'upper', 'drape', 'facialHair', 'faceMark', 'hairFront', 'headwear', 'propR', 'propL', 'mouthExtra', 'eyes'];
  const use = (impl) => { if (!impl) return; const s = impl.build(this, L, V) || {}; if (impl.update) view.states.push([impl, s]); };
  order.forEach((slot) => {
    const name = S.parts[slot];
    if (name === 'none') return;
    const impl = ANGLE_PARTS[slot]?.[name];
    if (!impl) { if (PARTS[slot]?.[name]) console.warn(`Bhava angles: no ${vname} drawing for ${slot} "${name}" yet`); return; }
    use(impl);
  });
  S.jewellery.forEach((j) => use(ANGLE_PARTS.jewellery?.[j]));
  if (vname !== 'back') view.face = this._buildAngleFace(L.faceCore, V);
  this._buildingView = null;
  this._applyFilter();
  this.emit('angle-built', { view: vname });
  return view;
};

proto._buildHandCol = function (parent, skin) {
  const keep = this.pal.skin; this.pal.skin = skin;
  const hd = this._buildHand(parent); this.pal.skin = keep; return hd;
};

proto._applyFilter = function () {
  _applyFilter.call(this);
  const f = this.root.getAttribute('filter');
  if (this.views) for (const k in this.views) if (k !== 'front') this.views[k].root.setAttribute('filter', f);
};
proto.destroy = function () { if (this.views) for (const k in this.views) if (k !== 'front') this.views[k].root.remove(); _destroy.call(this); };

/* ───────────── the face, laid out for each angle ───────────── */
proto._buildAngleFace = function (F, V) {
  const P = this.pal, { w, h } = this.H, st = this.stage, eyesT = this.F.eyes, fc = this.F;
  const out = { V };
  const cx = faceCX(this, V);
  out.cheeks = (V.name === 'q' ? [[cx - w * 0.42, 1], [cx + w * 0.4, 0.55]] : [[w * 0.32, 1]]).map(([x, k]) => el('ellipse', { cx: x, cy: h * 0.42, rx: w * 0.2 * k, ry: h * 0.09, fill: P.cheek, opacity: 0.15 }, F));
  // q: a near eye and a smaller far eye; side: one eye
  const eyePos = V.name === 'q' ? [[cx - w * 0.38, 1], [cx + w * 0.3, 0.7]] : [[w * (this.spec.parts.face === 'animal' ? 0.46 : 0.5), 0.78]];
  out.eyes = eyePos.map(([x, k], i) => {
    const g = el('g', {}, F), clipId = `${this.uid}-${V.name}eye${i}`;
    const cp = el('clipPath', { id: clipId }, st.defs), cpath = el('path', {}, cp);
    const sclera = el('path', { fill: eyesT === 'round' ? '#1d1412' : P.sclera }, g);
    const iris = el('g', { 'clip-path': `url(#${clipId})` }, g);
    const irisC = el('circle', { r: 0, fill: P.iris }, iris), pupil = el('circle', { r: 0, fill: '#0c0807' }, iris), hl = el('circle', { r: 0, fill: '#fff' }, iris);
    const lid = el('path', { fill: 'none', stroke: P.line, 'stroke-width': 1.5, 'stroke-linecap': 'round' }, g);
    const kohl = el('path', { fill: '#140c0a', stroke: 'none' }, g);   // kajal wing at the outer corner
    return { x, k, g, cp, cpath, sclera, irisC, pupil, hl, lid, kohl, far: i === 1 };
  });
  // bow brows, filled like the front view's
  out.brows = eyePos.map(() => el('path', { fill: P.hair === '#efeae2' ? '#d8d2c6' : P.hair, stroke: 'none' }, F));
  // nose: q keeps v1's little hooked stroke, turned toward the forward edge; the profile's nose is in the outline
  if (fc.nose === 'human') {
    out.nose = V.name === 'q' ? el('path', { d: `M${f1(cx + w * 0.02)},${f1(h * 0.06)} L${f1(cx + w * 0.16)},${f1(fc.noseY)} Q${f1(cx + w * 0.06)},${f1(fc.noseY + h * 0.07)} ${f1(cx - w * 0.06)},${f1(fc.noseY)}`, fill: 'none', stroke: P.skinShade, 'stroke-width': 1.4, 'stroke-linecap': 'round' }, F)
      : el('path', { d: `M${f1(w * 0.86)},${f1(h * 0.34)} q${f1(-w * 0.07)},${f1(h * 0.02)} ${f1(-w * 0.08)},${f1(-h * 0.05)}`, fill: 'none', stroke: P.skinShade, 'stroke-width': 1.3, 'stroke-linecap': 'round' }, F);
  } else if (fc.nose === 'monkey') {
    const nx = V.name === 'q' ? cx + w * 0.3 : w * 1.1;
    out.nose = el('path', { d: `M${f1(nx)},${f1(fc.noseY)} a1.6,1.2 0 1,0 0.1,0` + (V.name === 'q' ? ` M${f1(nx - w * 0.2)},${f1(fc.noseY)} a1.6,1.2 0 1,0 0.1,0` : ''), fill: 'none', stroke: P.line, 'stroke-width': 2 }, F);
  } else if (fc.nose === 'animal') {
    const nx = V.name === 'q' ? w * 1.22 : w * 1.58, ny = V.name === 'q' ? h * 0.3 : h * 0.37;
    out.nose = el('ellipse', { cx: nx, cy: ny, rx: w * 0.13, ry: h * 0.08, fill: '#1d1412' }, F);
  }
  out.mouth = el('path', { fill: P.lips, stroke: P.line, 'stroke-width': 1.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, F);
  out.fang = el('path', { fill: '#fbf6ee', stroke: P.line, 'stroke-width': 0.8, opacity: 0 }, F);
  out.tear = el('path', { d: 'M0,-2.4 Q2.4,1.6 0,3.2 Q-2.4,1.6 0,-2.4 Z', fill: '#bfe3ff', stroke: '#5c8fb8', 'stroke-width': 0.6, opacity: 0 }, F);
  return out;
};

proto._renderAngleFace = function (view, t, Lk, sc, kf) {
  const fo = view.face; if (!fo) return;
  const S = this.state, G = this.gesture, { w, h } = this.H, F = this.F, V = fo.V;
  const open = Math.max(0, S.eyeOpen * (1 - this.blinkAmt)), wide = S.eyeWide, smile = S.eyeSmile;
  const gzx = clamp(S.gazeX + Lk.gx + sc.x, -4.5, 4.5), gzy = clamp(S.gazeY + Lk.gy + sc.y, -3.5, 3.5);
  const round = F.eyes === 'round', fierce = F.eyes === 'fierce', nv = this.nv || FACE0;
  // in 3/4 the features slide toward where the character is looking, like ref 1's face leading a turn
  const slide = V.name === 'q' ? clamp((S.faceX + G.faceX + Lk.fx) * kf * 0.35 + this._faceLead * w * 0.18, -w * 0.25, w * 0.25) : 0;
  const cyF = (S.faceY + Lk.fy) * kf * 0.3;
  fo.eyes.forEach((e) => {
    const k = e.k;
    const rx = (round ? w * 0.17 : w * 0.25) * wide * k, ry = (round ? h * 0.17 : h * 0.12) * wide;
    const top = -2 * ry * Math.min(open, 1.3), bot = 2 * ry * open * (1 - smile) * (round ? 1 : 0.7) - smile * 1.1 * ry * Math.min(open, 1);
    const cx = e.x + slide, cy = F.eyeY - S.browY * kf * 0.08 + cyF;
    e.g.setAttribute('transform', `translate(${f1(cx)},${f1(cy)})`);
    let d;
    if (V.name === 'side') {
      // profile eye: open toward the front, closed in a point at the back
      const inner = fierce ? 1.4 : 0;
      d = `M${f1(-rx * 1.05)},${f1(0.3)} Q${f1(-rx * 0.1)},${f1(top)} ${f1(rx * 0.55)},${f1(top * 0.6 + inner)} Q${f1(rx * 0.78)},${f1((top + bot) * 0.2)} ${f1(rx * 0.6)},${f1(bot * 0.6)} Q${f1(-rx * 0.1)},${f1(bot)} ${f1(-rx * 1.05)},${f1(0.3)} Z`;
    } else {
      const inner = fierce ? 1.4 : 0, ox = gzx * kf * 0.2;
      d = `M${f1(-rx)},${f1(inner * (e.far ? 0 : 1))} Q${f1(ox)},${f1(top)} ${f1(rx)},${f1(inner * (e.far ? 1 : 0))} Q${f1(ox)},${f1(bot)} ${f1(-rx)},${f1(inner * (e.far ? 0 : 1))} Z`;
    }
    e.sclera.setAttribute('d', d); e.cpath.setAttribute('d', d);
    if (!round) {
      const ir = ry * 1.15;
      // turned eyes look the way the head points; gaze nudges them
      const ix = V.name === 'side' ? rx * 0.18 + clamp(gzx * 0.1, -1, 1) : clamp(rx * 0.22 + gzx * kf * 0.25, -rx + ir * 0.8, rx - ir * 0.6), iy = gzy * kf * 0.3;
      e.irisC.setAttribute('cx', f1(ix)); e.irisC.setAttribute('cy', f1(iy)); e.irisC.setAttribute('r', f1(ir));
      e.pupil.setAttribute('cx', f1(ix)); e.pupil.setAttribute('cy', f1(iy)); e.pupil.setAttribute('r', f1(ir * (fierce ? 0.35 : 0.5)));
      e.hl.setAttribute('cx', f1(ix - ir * 0.35)); e.hl.setAttribute('cy', f1(iy - ir * 0.4)); e.hl.setAttribute('r', f1(ir * 0.28));
    } else {
      e.hl.setAttribute('cx', f1(rx * 0.1)); e.hl.setAttribute('cy', f1(-ry * 0.4 * Math.min(open, 1))); e.hl.setAttribute('r', f1(rx * 0.32));
      e.hl.setAttribute('opacity', open * (1 - smile) > 0.35 ? 1 : 0);
    }
    const lid = V.name === 'side'
      ? `M${f1(-rx * 1.25)},${f1(0.8)} Q${f1(-rx * 0.1)},${f1(top)} ${f1(rx * 0.62)},${f1(top * 0.6)}`
      : `M${f1(-rx - 1)},${f1(0.4)} Q${f1(gzx * kf * 0.2)},${f1(top)} ${f1(rx + 1.2)},${f1(0.4)}`;
    e.lid.setAttribute('d', lid); e.lid.setAttribute('stroke-width', round ? 1.4 : e.far ? 1.3 : 1.5);
    const outerS = V.name === 'side' ? -1 : e.far ? 1 : -1;   // which way the outer corner points
    e.kohl.setAttribute('d', round || open < 0.12 ? '' : kohlWing({ xo: V.name === 'side' ? -rx * 1.05 : outerS * rx, outerS, rx, ry, top, yTop: V.name === 'side' ? 0.3 : 0, kajal: nv.kajal }));
  });
  fo.brows.forEach((b, i) => {
    const e = fo.eyes[i], k = e.k, cx = e.x + slide;
    const base = F.eyeY - h * 0.25 + (S.browY + G.browY) * kf * 0.6 - (open > 1 ? (open - 1) * 3 : 0) + (F.eyes === 'fierce' ? 1 : 0) + cyF;
    const fi = F.eyes === 'fierce' ? 2.2 : 0;
    const inY = base - S.browInner * kf * 0.6 + 0.8 + fi, outY = base + S.browInner * 0.3 * kf * 0.6 + nv.outer * kf * 0.6 + 1.2 - fi * 0.4;
    // the inner end of a brow is the one toward the face's centre line
    const inner = V.name === 'side' ? 1 : e.far ? -1 : 1;
    const peakY = Math.min(inY, outY) - h * 0.05 * nv.arch - 0.8;
    b.setAttribute('d', bowBrow(cx + inner * w * 0.26 * k, inY, cx - inner * w * 0.42 * k, outY, cx - inner * w * 0.04 * k, peakY, this.B.browW * 0.95 * (e.far ? 0.85 : 1), -inner));
  });
  // mouth
  const k = kf, sm = S.mouthSmile, my = F.mouthY + cyF;
  const mo = clamp(S.mouthOpen + G.mouthOpen + this._talk * (0.6 + this.stage.noise(t * 18, this._seed) * 0.4), 0, 1.2);
  const cy0 = my - sm * 3.5 * k;
  if (V.name === 'side') {
    // profile mouth: a corner set back from the lips at the front edge
    const face = this.spec.parts.face, fx = face === 'monkey' ? w * 1.12 : face === 'animal' ? w * 1.25 : w * 0.86, mx = fx - w * (face === 'animal' ? 0.4 : 0.26);
    const fy = face === 'animal' ? h * 0.6 : my;
    if (mo < 0.06) { fo.mouth.setAttribute('d', `M${f1(mx)},${f1(cy0 - sm * 2 * k)} Q${f1((mx + fx) / 2)},${f1(fy + sm * 2.5 * k)} ${f1(fx)},${f1(fy + 0.5)}`); fo.mouth.setAttribute('fill', 'none'); }
    else {
      const up = fy - mo * 2.5 * k, dn = fy + mo * 11 * k;
      fo.mouth.setAttribute('d', `M${f1(mx)},${f1(cy0)} Q${f1((mx + fx) / 2)},${f1(up - 1)} ${f1(fx + 1)},${f1(up)} L${f1(fx - 1)},${f1(dn)} Q${f1((mx + fx) / 2)},${f1(dn)} ${f1(mx)},${f1(cy0)} Z`);
      fo.mouth.setAttribute('fill', this.pal.lips);
    }
    if (F.fangs) { fo.fang.setAttribute('d', `M${f1(fx - 4)},${f1(fy - mo * 2 * k)} l1.6,${f1(4 * k)} l1.6,${f1(-4 * k)} Z`); fo.fang.setAttribute('opacity', mo > 0.12 || F.fangs === 'tusks' ? 1 : 0); }
  } else {
    const mcx = faceCX(this, V) + slide + w * 0.04, wM = (S.mouthWidth + (this._talkW || 0)) * k * 0.85, hw = wM / 2, asym = S.mouthAsym * 0.5 * k;
    if (mo < 0.06) { fo.mouth.setAttribute('d', `M${f1(mcx - hw)},${f1(cy0 - asym)} Q${f1(mcx)},${f1(my + sm * 6 * k)} ${f1(mcx + hw * 0.8)},${f1(cy0 + asym)}`); fo.mouth.setAttribute('fill', 'none'); }
    else {
      const up = cy0 - sm * 1.5 * k - mo * (3 + Math.max(0, 14 - S.mouthWidth) * 0.45) * k, lowY = cy0 + sm * 8 * k + mo * 16 * k;
      fo.mouth.setAttribute('d', `M${f1(mcx - hw)},${f1(cy0 - asym)} Q${f1(mcx)},${f1(up)} ${f1(mcx + hw * 0.8)},${f1(cy0 + asym)} Q${f1(mcx)},${f1(lowY)} ${f1(mcx - hw)},${f1(cy0 - asym)} Z`);
      fo.mouth.setAttribute('fill', this.pal.lips);
    }
    if (F.fangs) { const fy = cy0 - mo * 1.5 * k; fo.fang.setAttribute('d', `M${f1(mcx - hw * 0.5)},${f1(fy)} l1.6,${f1(4 * k)} l1.6,${f1(-4 * k)} Z M${f1(mcx + hw * 0.3)},${f1(fy)} l1.6,${f1(4 * k)} l1.6,${f1(-4 * k)} Z`); fo.fang.setAttribute('opacity', mo > 0.12 || F.fangs === 'tusks' ? 1 : 0); }
  }
  fo.cheeks.forEach((c) => c.setAttribute('opacity', clamp(S.blush, 0, 1).toFixed(2)));
  view.flush.setAttribute('opacity', (clamp(S.flush, 0, 1) * 0.28 + (this._flash || 0) * 0.45).toFixed(2));
  const tc = (t * 0.7) % 1, e0 = fo.eyes[0];
  fo.tear.setAttribute('transform', `translate(${f1(e0.x + slide)},${f1(F.eyeY + h * 0.12 + tc * h * 0.45)}) scale(${(0.8 + tc * 0.4).toFixed(2)})`);
  fo.tear.setAttribute('opacity', (clamp(S.tear, 0, 1) * (1 - tc * 0.6)).toFixed(2));
};

/* ───────────── turning: step through the drawn angles ───────────── */
/** Turn to a drawn angle: 0 front, 45 three-quarter, 90 side, 180 back. dir picks the side (1 right, -1 left). */
proto.turnTo = function (angle, dir = this.facing) {
  this.angleMode = 'manual';
  this.angleTarget = angle === 0 || angle === 180 ? angle : Math.abs(angle) * (Math.sign(angle) || dir);
  return this;
};
/** Show an angle straight away, without stepping (for model sheets and stills). */
proto.setAngle = function (angle) {
  this.angleMode = 'manual'; this.angle = this.angleTarget = angle;
  if (angle !== 0 && angle !== 180) this.facing = Math.sign(angle);
  const v = angle === 0 ? 'front' : Math.abs(angle) === 45 ? 'q' : Math.abs(angle) === 90 ? 'side' : 'back';
  this._showView(v); this._stepT = 0;
  // pose the new drawing now: setAngle is often called between frames (a hit cuts to the side
  // view during hit-stop), and an unposed view would flash empty for a frame
  if (this.B && this.stage) { this._needPose = false; if (v === 'front') { this._groundLocal = null; _update.call(this, this.stage.time, 0); } else this._updateAngle(this.stage.time, 0); }
  return this;
};
proto.face = function (dir) {
  // with angles, a change of direction is a turn through the front, not a flip
  if (!dir || dir === this.facing) return;
  if (this._viewNow !== 'front' && this.views) { this._wantDir = dir; return; }
  _face.call(this, dir);
};
const nextStep = (cur, target) => {
  // signed angles: +90 = side facing right, -90 = side facing left, 180 = back
  if (cur === target) return cur;
  const ring = [-180, -90, -45, 0, 45, 90, 180];
  let a = ring.indexOf(cur === 180 && target < 0 ? -180 : cur), b = ring.indexOf(target === 180 && cur < 0 ? -180 : target);
  if (a < 0 || b < 0) return target;
  return ring[a + Math.sign(b - a)];
};
proto._pickAngle = function (t, dt) {
  const M = this.motion;
  if (this.angleMode === 'auto') {
    const acting = M.walk > 0.05 || this._shooting || this._jumping || this._striking || this._acting > 0;
    if (acting) this._sideUntil = t + 0.35;
    const dir = this._wantDir || this.facing;
    // at rest the front drawing, unless the pose rests in another (a seat or a kneel reads in 3/4)
    this.angleTarget = acting || this._sideUntil > t ? 90 * dir : this._restAngle ? this._restAngle * dir : 0;
  } else if (this.angleMode === 'front' || this.angleMode === 'side') this.angleTarget = this.angleMode === 'front' ? 0 : 90 * (this._wantDir || this.facing);
  // step on twos: one new drawing at most every 1/12 s. A turn starts with the face: eyes and
  // features slide toward the new direction one drawing before the body follows.
  this._stepT -= dt;
  const want = this.angleTarget;
  if (want !== this.angle && this._stepT <= 0) {
    const next = nextStep(this.angle, want);
    if (!this._turning) {
      this._turning = true;
      // which way the features slide, in this drawing's terms: toward profile (+) or back toward camera (-)
      const toProfile = Math.abs(next) > Math.abs(this.angle) && Math.abs(next) <= 90;
      this._faceLead = toProfile ? 1 : -1;
      if (this.angle === 0) gsap.to(this.gesture, { faceX: 7 * ((this._wantDir || Math.sign(next) || this.facing) * this.facing), duration: 0.07, overwrite: 'auto' });
      this._stepT = 1 / 12;
      return;
    }
    this.angle = next;
    this._stepT = 1 / 12;
    if (this.angle !== 0 && this.angle !== 180) { const d = Math.sign(this.angle); if (d !== this.facing) this.facing = d; }
    if (this.angle === 0 && this._wantDir && this._wantDir !== this.facing) this.facing = this._wantDir;
    if (Math.abs(this.angle) !== 45) this._faceLead = 0;
    gsap.to(this.gesture, { faceX: 0, duration: 0.15, overwrite: 'auto' });
  }
  if (want === this.angle) { this._turning = false; this._faceLead = approach(this._faceLead, 0, 4, dt); }
  if (this.angle === want && this._wantDir === this.facing) this._wantDir = 0;
  const v = this.angle === 0 ? 'front' : Math.abs(this.angle) === 45 ? 'q' : Math.abs(this.angle) === 90 ? 'side' : 'back';
  if (v !== this._viewNow) this._showView(v);
};
proto._showView = function (v) {
  const prev = this._viewNow;
  this._viewNow = v; this._needPose = true;
  void this.views[v]; // build it now if this is its first showing
  for (const k in this.views) this.views[k].root.style.display = k === v ? '' : 'none';
  this.views[v].chains.forEach((c) => (c.ready = false));
  // a tiny squash on the cut, like v1's face() pop
  if (prev && !this._ch?.body) this._run('body', gsap.timeline().fromTo(this.motion, { sq: -0.035 }, { sq: 0, duration: 0.22, ease: 'back.out(2)' }));
  this.emit('view', { view: v });
};

/* ───────────── poses & actions for the turned views ───────────── */
proto.pose = function (name, opts = {}) {
  const { duration = 0.45, ease = 'power2.inOut' } = opts;
  if (this.pose3) gsap.to(this.pose3, { ...POSE3_BASE, ...(POSES3[name] || {}), duration: duration / this.personality.tempo, ease, overwrite: 'auto' });
  return _pose.call(this, name, opts);
};
proto.shoot = async function (...args) {
  const r = await _shoot.apply(this, args);
  this._sideUntil = this.stage.time + 0.9;
  return r;
};
/** Little inked puffs of dust at the feet, kicked out to both sides (landing, take-off, skids). */
proto.dust = function ({ count = 6, power = 1, x = this.x, y = this.y } = {}) {
  const st = this.stage, s = this.scale, B = this.B;
  // a pool of puff circles per stage, at most DUST_CAP live: reused instead of made and thrown away
  const pool = (st._dustPool ||= { free: [], live: 0 });
  for (let i = 0; i < count; i++) {
    if (pool.live >= DUST_CAP) break;
    const side = i % 2 ? 1 : -1, r = (3 + Math.random() * 4) * s * (0.6 + power * 0.4);
    const at = { cx: x + side * (B.footL * 0.6 + Math.random() * 10) * s, cy: y - r * 0.6, r };
    let c = pool.free.pop();
    if (c) { for (const k in at) c.setAttribute(k, at[k]); c.style.opacity = ''; c.style.display = ''; st.layers.fx.appendChild(c); }
    else c = el('circle', { ...at, fill: '#d8c9a8', 'fill-opacity': 0.85, stroke: '#2a1d17', 'stroke-width': 1.4, 'stroke-opacity': 0.55 }, st.layers.fx);
    pool.live++;
    gsap.to(c, { attr: { cx: `+=${side * (20 + Math.random() * 35) * power * s}`, cy: `-=${(4 + Math.random() * 10) * power * s}`, r: r * 1.8 }, opacity: 0, duration: 0.45 + Math.random() * 0.25, ease: 'power2.out', onComplete: () => { c.style.display = 'none'; pool.live--; if (pool.free.length < DUST_CAP) pool.free.push(c); else c.remove(); } });
  }
};
const DUST_CAP = 60;
/** A drawn jump: crouch (anticipation), stretch up, tuck in the air, open, land low, settle. */
proto.jump = function ({ height = 70, distance = 0 } = {}) {
  if (this._jumping) return Promise.resolve();
  this._jumping = true;
  const A = this.act3, M = this.motion, tempo = this.personality.tempo;
  const k = (v) => ({ ...POSE3_BASE, ...v });
  const crouch = k({ lP0: 42, lP1: 34, k0: 80, k1: 72, aP0: -40, aR0: 12, aP1: -34, aR1: 12, e0: 24, e1: 24, spine: 18, nod: 6 });
  const stretch = k({ lP0: -8, lP1: -16, k0: 0, k1: 6, aP0: 170, aR0: 12, e0: 8, aP1: 130, aR1: 22, e1: 24, spine: -8, nod: -8 });
  const tuck = k({ lP0: 78, lP1: 92, k0: 122, k1: 132, aP0: 40, aR0: 20, e0: 110, aP1: 30, aR1: 24, e1: 100, spine: 12, nod: 5 });
  const open = k({ lP0: 16, lP1: 26, k0: 18, k1: 34, aP0: 30, aR0: 55, e0: 40, aP1: 25, aR1: 55, e1: 40, spine: 4 });
  const land = k({ lP0: 40, lP1: 30, k0: 80, k1: 68, aP0: 10, aR0: 38, e0: 45, aP1: 10, aR1: 38, e1: 45, spine: 20, nod: 6 });
  const t = (x) => x / tempo;
  const tl = gsap.timeline();
  tl.to(A, { ...crouch, w: 1, duration: t(0.14), ease: 'power2.out' })
    .to(M, { sq: 0.12, duration: t(0.14), ease: 'power2.out' }, '<')
    .call(() => this.dust({ count: 3, power: 0.5 }))
    .to(A, { ...stretch, duration: t(0.08), ease: 'power3.in' })
    .to(M, { sq: -0.15, y: -height * 0.3, duration: t(0.08), ease: 'power3.in' }, '<')
    .to({}, { duration: t(0.05) }) // hold the stretch for a couple of frames, like a drawn key
    .to(A, { ...tuck, duration: t(0.18), ease: 'power2.out' })
    .to(M, { sq: 0, y: -height, duration: t(0.24), ease: 'power2.out' }, '<')
    .to(A, { ...open, duration: t(0.16), ease: 'sine.inOut' }, '>-0.04')
    .to(M, { y: 0, duration: t(0.24), ease: 'power2.in' }, '<')
    .call(() => this.dust({ count: 7, power: 1 }))
    .to(A, { ...land, duration: t(0.05), ease: 'power1.out' })
    .to(M, { sq: 0.15, duration: t(0.05) }, '<')
    .to(M, { sq: 0, duration: t(0.45), ease: 'elastic.out(1.1,0.4)' })
    .to(A, { w: 0, duration: t(0.4), ease: 'power2.inOut' }, '<0.08')
    .call(() => { this._jumping = false; });
  tl._cleanup = () => { this._jumping = false; A.w = 0; M.y = 0; };
  if (distance) tl.to(this, { x: this.x + distance * this.facing, duration: t(0.55), ease: 'sine.inOut' }, t(0.18));
  return this._run('body', tl);
};

/* ───────────── per frame ───────────── */
// cloth and hair can't go through the floor: they rest on it and slide with friction
const _stepChain = proto.stepChain;
proto.stepChain = function (c, ax, ay, opts) {
  _stepChain.call(this, c, ax, ay, opts);
  const g = this._groundLocal;
  if (g == null) return;
  for (let i = 1; i < c.p.length; i++) { const q = c.p[i]; if (q.y > g - 1) { q.y = g - 1; q.py = q.y; q.px = lerp(q.px, q.x, 0.5); } }
};

proto.update = function (t, dt) {
  if (!this.B) return;
  if (this._freezeUntil > this.stage.time) {
    // hit-stop: the whole drawing holds. But a view cut during the hold (a hit turns the victim
    // straight to the side) must be posed once, or the new drawing sits unplaced and vanishes.
    if (!this._needPose) return;
    dt = 0;
  }
  this._needPose = false;
  if (!this.views) return _update.call(this, t, dt);
  this._pickAngle(t, dt);
  if (this._viewNow === 'front') { this._groundLocal = null; return _update.call(this, t, dt); }
  return this._updateAngle(t, dt);
};

proto._updateAngle = function (t, dt) {
  this._dt = dt;
  const view = this.views[this._viewNow], V = view.V, L = view.L;
  const S = this.state, G = this.gesture, M = this.motion, st = this.stage, n = st.noise, sd = this._seed, B = this.B, Pn = this.personality, E = Pn.energy;
  const Z = this.pose3, A3 = this.act3, Zw = this.poseState;
  const { w, h } = this.H, kf = this.kf;

  // ---- shared life: blinks, attention, breath (as v1) ----
  if (t > this._nextBlink) { this.blink(); if (Math.random() < 0.15) this.blink(0.22); }
  const target = this._lookTarget(t), hp = this.headPos;
  let gx = 0, gy = 0, fx = 0, fy = 0;
  if (target) { const dx = (target.x - hp.x) * this.facing, dy = target.y - hp.y; gx = clamp(dx / 110, -1, 1) * 3.4; gy = clamp(dy / 110, -1, 1) * 2.8; fx = clamp(dx / 260, -1, 1) * 6; fy = clamp(dy / 260, -1, 1) * 5; }
  const sc = this._sacc;
  if (t > sc.next) { sc.tx = (Math.random() - 0.5) * (target ? 0.8 : 2.4); sc.ty = (Math.random() - 0.5) * (target ? 0.6 : 1.6); sc.next = t + (0.5 + Math.random() * 2.2) / E; }
  sc.x = approach(sc.x, sc.tx, 40, dt); sc.y = approach(sc.y, sc.ty, 40, dt);
  const Lk = this.look;
  Lk.gx = approach(Lk.gx, gx, 22, dt); Lk.gy = approach(Lk.gy, gy, 22, dt);
  Lk.fx = approach(Lk.fx, fx, 5 * Pn.tempo, dt); Lk.fy = approach(Lk.fy, fy, 5 * Pn.tempo, dt);
  const dxRoot = this.x - this._lastX, vx = dt > 0 ? dxRoot / dt : 0;
  this._lastX = this.x;
  if (M.walk > 0) M.step += Math.abs(dxRoot) / (B.thigh * 0.62);
  this._breathPh += dt * 1.7 * S.breath;
  const br = Math.sin(this._breathPh) * Math.min(1.4, E);
  const swayA = n(t * 0.22, sd) * 1.4 * S.sway * E, swayX = n(sd, t * 0.18) * 1.4 * S.sway * E;
  const tx = n(t * 22, sd + 5) * 1.3 * S.tremble, ty = n(sd + 9, t * 22) * 0.8 * S.tremble;

  // ---- walk phase: a stride that matches the ground, so feet don't skate ----
  const legLen = B.thigh + B.shin, A0 = 24 * (this.strideK || 1) * (this._walkK || 1), stride = 2 * legLen * Math.sin(A0 * R) * 0.95;
  const wk = M.walk;
  if (wk > 0) this._ph += (Math.abs(dxRoot) / this.scale / stride) * Math.PI;
  const air = clamp(-M.y / 30, 0, 1) * (1 - A3.w);

  // ---- pose channels: pose, emotion, walk, action ----
  const aw = A3.w, mixA = (k, base) => lerp(base, A3[k], aw);
  const aim = this.aimDeg;
  const emoA = [S.armL + G.armL, S.armR + G.armR], emoE = [S.elbowL + G.elbowL, S.elbowR + G.elbowR];
  const ch = [0, 1].map((i) => {
    const phi = this._ph + (i ? Math.PI : 0), wgt = i ? Zw.wR : Zw.wL;
    const swing = -wk * 20 * Math.sin(phi);
    let aP = lerp(emoA[i] * 0.25 + swing, Z['aP' + i] + aim, wgt);
    let aR = lerp(emoA[i] * 0.75, Z['aR' + i], wgt);
    let e = lerp(emoE[i] * 0.85 + wk * Math.max(0, -Math.sin(phi)) * 20, Z['e' + i], wgt);
    let lP = Z['lP' + i] + wk * A0 * Math.sin(phi) + air * 22;
    let lR = Z['lR' + i];
    let k = Z['k' + i] + wk * Math.max(0, Math.cos(phi)) * 50 * Math.sqrt(this.strideK || 1) + air * 55;
    aP = mixA('aP' + i, aP) + br * 0.8; aR = mixA('aR' + i, aR); e = mixA('e' + i, e);
    lP = mixA('lP' + i, lP); lR = mixA('lR' + i, lR); k = mixA('k' + i, k);
    return { aP, aR, e, lP, lR, k };
  });
  const lean = mixA('spine', -(S.lean + G.lean) * 0.8 + Z.spine + B.posture + wk * 4 + swayA * 0.4 + tx * 0.3);
  const tilt = swayA * 0.6 + tx * 0.4;
  const shrug = S.shoulder + G.shoulder + br * 0.6;
  const nod = mixA('nod', S.headNod + G.headNod + Z.nod);

  // ---- skeleton in 3D, then projected for this angle ----
  const th = V.th * R, cT = Math.cos(th), sT = Math.sin(th);
  const proj = (q) => [q[0] * cT + q[2] * sT, q[1]];
  const depth = (q) => -q[0] * sT + q[2] * cT;
  const cl = Math.cos(-lean * R), sl = Math.sin(-lean * R), ct = Math.cos(tilt * R), stt = Math.sin(tilt * R);
  const spineV = (v) => { let [a, y, f] = v; const y1 = y * cl - f * sl, f1_ = f * cl + y * sl; y = y1; f = f1_; return [a * ct - y * stt, a * stt + y * ct, f]; };
  const legs = [0, 1].map((i) => {
    const s = i ? 1 : -1, Hj = [s * B.hipW * 0.26, 0, 0], c = ch[i];
    const d1 = limbDir(c.lP, c.lR, s), K = vadd(Hj, vmul(d1, B.thigh)), d2 = bendToward(d1, [0, 0, -1], c.k), Aa = vadd(K, vmul(d2, B.shin));
    return { Hj, K, A: Aa, d2 };
  });
  const low = Math.max(legs[0].A[1], legs[1].A[1]) + B.footL * 0.28;
  const P3 = [0, -low, 0];
  legs.forEach((l) => { l.Hj = vadd(l.Hj, P3); l.K = vadd(l.K, P3); l.A = vadd(l.A, P3); });
  const up = (o) => vadd(P3, spineV(o));
  const T = B.torso;
  const J = (this._J = { t, dt, vx, groundY: -M.y / this.scale, S: [], E: [], W: [], H: [], d1: [], d2: [], armRaise: [], Hp: [], K: [], A: [], view: V.name });
  J.P = proj(P3);
  legs.forEach((l) => { J.Hp.push(proj(l.Hj)); J.K.push(proj(l.K)); J.A.push(proj(l.A)); });
  // torso space: origin at the pelvis, rotated to the drawn spine
  const top2 = proj(up([0, -T, 0])), tiltDeg = Math.atan2(top2[0] - J.P[0], -(top2[1] - J.P[1])) / R;
  J.torsoM = new DOMMatrix().translate(J.P[0], J.P[1]).rotate(tiltDeg);
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1, c = ch[i];
    const Sp = up([s * (B.shoulderW / 2 - B.armW * 0.35), -T + B.armW * 0.45 - shrug, 0]);
    const d1 = spineV(limbDir(c.aP, c.aR, s)), Ep = vadd(Sp, vmul(d1, B.upperArm));
    const d2 = bendToward(d1, spineV([-s * 0.25, -0.15, 1]), c.e), Wp = vadd(Ep, vmul(d2, B.foreArm));
    const Hc = vadd(Wp, vmul(d2, 5 * B.handS));
    const s2 = proj(Sp), e2 = proj(Ep), w2 = proj(Wp), h2 = proj(Hc);
    J.S.push(s2); J.E.push(e2); J.W.push(w2); J.H.push(h2);
    J.d1.push(norm(sub(e2, s2))); J.d2.push(norm(sub(w2, e2)));
    J.armRaise.push(c.aP);
  }
  // head: sits forward of the neck in profile; nods show in side and 3/4, tilts in front and back
  const N3 = up([0, -T + 2 + shrug * 0.4, 0]);
  J.N = proj(N3);
  const headRot = tiltDeg * 0.5 + nod * sT * 1.1 + Lk.fy * 0.6 * sT + (S.headTilt + G.headTilt) * Math.abs(cT) * 0.8 + n(t * 0.3, sd + 2) * 1.5 * S.sway * E;
  const fwd = V.name === 'side' ? w * 0.1 : V.name === 'q' ? w * 0.05 : 0;
  J.headM = new DOMMatrix().translate(J.N[0], J.N[1] + nod * 0.25 * kf).rotate(headRot).translate(fwd, -(B.neck + h * 0.9));
  J.faceM = J.headM; J.headAng = headRot; J.fX = 0;
  this.headVel = (headRot - this._lastHeadAng) / Math.max(dt, 0.001);
  this._lastHeadAng = headRot;
  J.depth = { legs: legs.map((l) => depth(l.K)) };

  // ---- place groups ----
  const tm = mstr(J.torsoM), hm = mstr(J.headM);
  ['torso', 'torsoOver', 'backTorso'].forEach((k) => L[k].setAttribute('transform', tm));
  ['headBack', 'neck', 'head', 'headTop'].forEach((k) => L[k].setAttribute('transform', hm));

  // weapons, a second hand on the grip, smears (bhava-combat.js)
  if (this._preLimbs) this._preLimbs(J, V, view, A3);

  // ---- limbs ----
  for (let i = 0; i < 2; i++) {
    const e = view.leg[i], Hp = J.Hp[i], K = J.K[i], Aa = J.A[i];
    e.thigh.setAttribute('d', capsule(Hp, K, B.legW, B.legW * 0.82));
    e.shin.setAttribute('d', capsule(K, Aa, B.legW * 0.8, B.legW * 0.55));
    e.foot.setAttribute('d', this._footPath(V, Aa, legs[i], i));
    const a = view.arm[i];
    // side-on, a man's arm is drawn a little fuller so it holds its own against the torso
    const aw = V.name === 'side' && isBroad(B) ? B.armW * 1.25 : B.armW;
    a.upper.setAttribute('d', capsule(J.S[i], J.E[i], aw, aw * 0.84));
    a.fore.setAttribute('d', capsule(J.E[i], J.W[i], aw * 0.8, aw * 0.6));
    const hd = view.hand[i], style = this.hands[i] || 'open';
    if (hd.cur !== style) { if (hd.cur) hd.styles[hd.cur].setAttribute('opacity', 0); (hd.styles[style] || hd.styles.open).setAttribute('opacity', 1); hd.cur = style; }
    hd.g.setAttribute('transform', `translate(${f1(J.H[i][0])},${f1(J.H[i][1])}) rotate(${f1(deg(J.d2[i]) - 90)})`);
  }

  if (!(this.lod >= 2 && (this._faceN = ((this._faceN | 0) + 1) % 3) && !this.blinkAmt)) this._renderAngleFace(view, t, Lk, sc, kf);

  // chains lag behind when the figure moves
  // Sideways the cloth is dragged as in v1. Up and down it feels the body's acceleration instead:
  // pushed up off the ground it sinks, at the top of a jump it floats, and when the feet hit the
  // floor it keeps falling for a moment.
  const rootY = this.y + M.y, dyRoot = this._lastRootY == null ? 0 : rootY - this._lastRootY;
  this._lastRootY = rootY;
  const vy = dt > 0 ? dyRoot / dt : 0, ay = dt > 0 && this._lastVy != null ? clamp((vy - this._lastVy) / dt, -3000, 3000) : 0;
  this._lastVy = vy;
  this._ayS = lerp(this._ayS || 0, ay, 0.5);
  const shift = -(dxRoot / this.scale) * this.facing, kickY = (-this._ayS / this.scale) * dt * dt * 0.45; // a drawn jump accelerates harder than gravity; this keeps the float gentle
  J.shift = [shift, 0]; J.kickY = kickY; J.groundY = -M.y / this.scale; J.air = air;
  this._groundLocal = J.groundY;
  if (Math.abs(dxRoot) > 60 || Math.abs(dyRoot) > 60) { view.chains.forEach((c) => (c.ready = false)); J.shift = [0, 0]; J.kickY = 0; J.reset = true; }
  else view.chains.forEach((c) => { if (shift) c.shift(shift * c.drag, 0); if (kickY) c.p.forEach((q, i) => { if (i) q.y += kickY * (0.5 + c.drag * 0.5); }); });
  for (const [impl, ps] of view.states) impl.update(this, ps, J, V);

  // ---- root, shadow, emotes (as v1) ----
  const s = this.scale, sq = S.squash + M.sq;
  let rootM = new DOMMatrix().translate(this.x + swayX + tx, this.y + M.y + ty);
  if (M.rot) rootM = rootM.rotate(M.rot); // a fall: the whole body turns about the feet
  rootM = rootM.scale(s * this.facing * (1 + sq), s * (1 - sq));
  this._rootM = rootM;
  view.root.setAttribute('transform', mstr(rootM));
  const spread = Math.abs(J.A[1][0] - J.A[0][0]), airK = clamp(-M.y / 80, 0, 0.7);
  this.shadowEl.setAttribute('cx', f1(this.x + 4)); this.shadowEl.setAttribute('cy', f1(this.y + 2));
  this.shadowEl.setAttribute('rx', f1((spread + B.footL * 2 + 14) * 0.6 * s * (1 - airK * 0.5)));
  this.shadowEl.setAttribute('opacity', (0.28 * (1 - airK)).toFixed(2));
  if (this._emote) this._emote.g.setAttribute('transform', `translate(${f1(this.x - this._emote.ax)},${f1(this.y + M.y - this._emote.ay)})`);
  if (this._bubble) { const b = this._bubble; const bx = clamp(this.x - b.ax, -b.x + 8, st.width - b.x - b.w - 8); b.g.setAttribute('transform', `translate(${f1(bx)},${f1(Math.min(0, this.y + M.y - b.ay))})`); }
  this._lastJ = J;
};

/** feet are drawn per angle: a long foot in profile, a short oval from the back */
proto._footPath = function (V, Aa, leg, i) {
  const B = this.B, fl = B.footL;
  if (V.name === 'back') { const cx = Aa[0], cy = Aa[1] + fl * 0.12; return `M${f1(cx - fl * 0.34)},${f1(cy)} a${f1(fl * 0.34)},${f1(fl * 0.2)} 0 1,0 ${f1(fl * 0.68)},0 a${f1(fl * 0.34)},${f1(fl * 0.2)} 0 1,0 ${f1(-fl * 0.68)},0 Z`; }
  // toe follows the shin a little: a pointed toe when the leg trails, flat when planted
  const shin2 = [leg.d2[2] * Math.sin(V.th * R) + leg.d2[0] * Math.cos(V.th * R), leg.d2[1]];
  const toeDrop = clamp(-shin2[0] * 0.6, -0.15, 0.7);
  const len = V.name === 'side' ? fl * 1.05 : fl * 0.85, heel = V.name === 'side' ? fl * 0.22 : fl * 0.3;
  const hx = Aa[0] - heel, hy = Aa[1] + fl * 0.14, tx2 = Aa[0] + len * Math.cos(toeDrop), ty2 = Aa[1] + fl * 0.16 + len * Math.sin(toeDrop) * 0.8, ht = fl * 0.21;
  return `M${f1(hx)},${f1(hy - ht)} C${f1(hx - ht * 1.2)},${f1(hy - ht)} ${f1(hx - ht * 1.2)},${f1(hy + ht)} ${f1(hx)},${f1(hy + ht)} L${f1(tx2 - ht * 0.3)},${f1(ty2 + ht * 0.8)} C${f1(tx2 + ht * 0.9)},${f1(ty2 + ht * 0.8)} ${f1(tx2 + ht * 0.9)},${f1(ty2 - ht * 0.9)} ${f1(tx2 - ht * 0.4)},${f1(ty2 - ht)} Z`;
};

export { VIEWS, torsoPath, torsoEdges, centreX, frontHalf, profFront, profBack, headPts, faceCX, mixHex };
