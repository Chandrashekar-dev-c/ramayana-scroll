/*!
 * Bhava combat: weapons in the hand, strikes drawn as key poses, and what an impact does.
 *
 * A strike is staged the way a 2D animator would key it:
 *   guard → anticipation (wind up the other way, a held "moving hold") → strike (a few frames,
 *   with a smear) → impact (hit-stop, shake, dust, cracks, a flash frame) → follow-through →
 *   recover back to guard.
 * Heavier weapons wind up longer and recover slower; a quick character's tempo speeds it all up.
 * The weapon is a rigid stick in the hand: it can't go through the floor (it stops on it, and
 * that's where a smash lands) and a second hand can grip the shaft.
 *
 * Engine hooks: figure.strike(move?) resolves when the move ends; the figure emits 'strike'
 * events { phase: 'windup' | 'impact' | 'end', x, y, power, move } and calls hit() on anyone
 * standing within reach of the impact point. stage.emit('hit', …) as for arrows.
 */
import { gsap, el, clamp, lerp } from './bhava.js';
import { Figure, _geom } from './bhava-figure.js';
import { POSE3_BASE, defineAnglePart } from './bhava-angles.js';
import { defineAddon, use } from './bhava-addons.js';

const { ribbon, add, sub, mul, norm, deg, f1, ln, mix2 } = _geom;
const proto = use(defineAddon({ name: 'combat', requires: ['angles'], install() {} })).proto(Figure);
const R = Math.PI / 180;

/* ───────────── weapons ───────────── */
// len: grip to the striking end; r: radius of the striking end; weight scales timing and impact
export const WEAPONS = {
  mace: { len: 70, r: 15, weight: 1.45, hand: 1, grip2: 0.3, smear: 'metal' },
  sword: { len: 84, r: 4, weight: 0.8, hand: 1, grip2: 0.12, smear: 'blade' },
};

function drawWeapon(kind, fig, g) {
  const P = fig.pal;
  if (kind === 'mace') {
    el('rect', { x: -2.6, y: -64, width: 5.2, height: 76, rx: 2, fill: P.metal, ...ln(fig, { 'stroke-width': 1.4 }) }, g);
    el('circle', { cx: 0, cy: -70, r: 15, fill: P.metal, ...ln(fig) }, g);
    el('path', { d: 'M-15,-70 h30 M0,-85 v30 M-10,-81 q10,8 20,0 M-10,-59 q10,-8 20,0', fill: 'none', stroke: P.line, 'stroke-opacity': 0.45, 'stroke-width': 1.2 }, g);
    el('circle', { cx: 0, cy: -87, r: 3, fill: P.gem }, g);
  } else if (kind === 'sword') {
    el('path', { d: 'M-3,-8 L-3,-78 L0,-88 L3,-78 L3,-8 Z', fill: '#dfe3e6', ...ln(fig, { 'stroke-width': 1.2 }) }, g);
    el('rect', { x: -10, y: -10, width: 20, height: 4, rx: 2, fill: P.metal, ...ln(fig, { 'stroke-width': 1 }) }, g);
    el('rect', { x: -2.5, y: -6, width: 5, height: 14, fill: P.wood }, g);
  }
}

// the held weapon, for the turned views: placed from fig._wpn (worked out before the arms are drawn)
['mace', 'sword'].forEach((kind) => {
  ['propR', 'propL'].forEach((slot) => {
    const i = slot === 'propR' ? 1 : 0;
    defineAnglePart(slot, kind, {
      build(fig, L) {
        fig._wpnKind = kind; fig._wpnHand = i;
        const g = el('g', {}, L.propI[i]);
        drawWeapon(kind, fig, g);
        return { g, back: L.propI[i], front: L.propI[0], inFront: i === 0 };
      },
      update(fig, st) {
        const w = fig._wpn;
        if (!w) return;
        // in a strike the weapon is shown in front of the body, so the action reads (a cheat:
        // the far hand's weapon would really be half hidden by the chest)
        const front = st.back === st.front || w.front;
        if (front !== st.inFront) { (front ? st.front : st.back).appendChild(st.g); st.inFront = front; }
        st.g.setAttribute('transform', `translate(${f1(w.H[0])},${f1(w.H[1])}) rotate(${f1(w.a)})`);
      },
    });
  });
});

/* ───────────── before the arms are drawn: weapon, second hand, smear ───────────── */
function ik2(S, T, l1, l2, bendDown = true) {
  let d = sub(T, S), L = Math.hypot(d[0], d[1]);
  const Lc = clamp(L, Math.abs(l1 - l2) + 0.5, l1 + l2 - 0.5);
  const u = L > 1e-4 ? mul(d, 1 / L) : [0, 1];
  const a = Math.acos(clamp((l1 * l1 + Lc * Lc - l2 * l2) / (2 * l1 * Lc), -1, 1));
  const rot = (v, t) => [v[0] * Math.cos(t) - v[1] * Math.sin(t), v[0] * Math.sin(t) + v[1] * Math.cos(t)];
  const e1 = add(S, mul(rot(u, a), l1)), e2 = add(S, mul(rot(u, -a), l1));
  const E = bendDown ? (e1[1] > e2[1] ? e1 : e2) : (e1[1] > e2[1] ? e2 : e1);
  const Tc = add(S, mul(u, Lc));
  return { E, T: Tc };
}

proto._preLimbs = function (J, V, view, A3) {
  const B = this.B;
  // ---- the weapon: a rigid stick from the hand ----
  if (this._wpnKind) {
    const W = WEAPONS[this._wpnKind], i = this._wpnHand ?? W.hand, H = J.H[i], fd = J.d2[i];
    // at rest it follows the forearm (hangs along it when the arm is down, stands up when raised)
    const phi = deg(fd), k = lerp(0.3, 1, clamp(fd[1] * 1.5 + 0.5, 0, 1));
    let r = phi + 90; if (r > 180) r -= 360;
    const rest = r * k - 8 * (1 - k);
    let a = lerp(rest, A3.wpn, A3.ww);
    const len = W.len;
    let head = [H[0] + Math.sin(a * R) * len, H[1] - Math.cos(a * R) * len];
    // it can't go through the floor: it stops on it
    const floor = J.groundY - W.r, onFloor = head[1] > floor;
    if (onFloor) {
      const c = clamp((H[1] - floor) / len, -1, 1), s = Math.sign(Math.sin(a * R)) || 1;
      a = (s * Math.acos(-c)) / R; // head.y = H.y - len·cos(a) = floor
      head = [H[0] + Math.sin(a * R) * len, H[1] - Math.cos(a * R) * len];
    }
    this._wpn = { a, H: H.slice(), head, onFloor, dir: norm(sub(head, H)), front: A3.ww > 0.5 || A3.g2 > 0.5, len };
    this._restWpn = rest;
    // ---- a second hand on the shaft ----
    if (A3.g2 > 0.01) {
      const o = 1 - i, grip = add(H, mul(this._wpn.dir, len * W.grip2 + 4));
      const hr = 5 * B.handS, l2 = B.foreArm + hr;
      const { E, T } = ik2(J.S[o], grip, B.upperArm, l2, true);
      const g2 = A3.g2;
      const Wp = add(E, mul(norm(sub(T, E)), B.foreArm));
      J.E[o] = mix2(J.E[o], E, g2); J.W[o] = mix2(J.W[o], Wp, g2); J.H[o] = mix2(J.H[o], T, g2);
      J.d1[o] = norm(sub(J.E[o], J.S[o])); J.d2[o] = norm(sub(J.W[o], J.E[o]));
    }
  } else this._wpn = null;

  // ---- a strike that has just landed ----
  if (this._pendingImpact) {
    const { at, opts } = this._pendingImpact; this._pendingImpact = null;
    const p = at === 'weapon' ? (this._wpn ? this._wpn.head : J.H[1]) : at === 'foot0' ? J.A[0] : J.H[0];
    this._impact(p, { ...opts, floor: opts.floor && !!this._wpn?.onFloor });
  }

  // ---- smear: the path of the striking end over the last few frames, drawn as one shape ----
  const sm = this._smearSrc;
  if (!view._smear) view._smear = el('path', { 'stroke-linejoin': 'round' }, view.L.propI[0]);
  const path = view._smear;
  if (sm && A3.sm > 0.02) {
    const p = sm.get(J, this);
    const hist = (this._smearHist ||= []);
    hist.push({ p, t: J.t });
    while (hist.length > 2 && J.t - hist[0].t > 0.1) hist.shift();
    if (hist.length > 2) {
      path.setAttribute('d', ribbon(hist.map((h) => h.p), 1, sm.w * 2, 0, 0));
      path.setAttribute('fill', sm.fill); path.setAttribute('fill-opacity', (0.75 * A3.sm).toFixed(2));
      path.setAttribute('stroke', this.pal.line); path.setAttribute('stroke-opacity', (0.5 * A3.sm).toFixed(2)); path.setAttribute('stroke-width', 1.4);
    }
  } else { this._smearHist = []; path.setAttribute('d', ''); }
};

/* ───────────── impact: hit-stop, shake, flash, dust, cracks ───────────── */
const toWorld = (fig, p) => { const m = fig._rootM; if (!m) return { x: fig.x, y: fig.y }; const q = m.transformPoint(new DOMPoint(p[0], p[1])); return { x: q.x, y: q.y }; };

export function shakeStage(stage, amount = 6, duration = 0.3) {
  const layers = ['world', 'shadows', 'actors', 'fx'].map((k) => stage.layers[k]).filter(Boolean);
  const o = { k: 1 };
  gsap.killTweensOf(stage, 'shakeK');
  gsap.to(o, {
    k: 0, duration, ease: 'power2.out',
    onUpdate: () => { const x = (Math.random() - 0.5) * 2 * amount * o.k, y = (Math.random() - 0.5) * 2 * amount * o.k * 0.6; layers.forEach((l) => l.setAttribute('transform', `translate(${f1(x)},${f1(y)})`)); },
    onComplete: () => layers.forEach((l) => l.removeAttribute('transform')),
  });
}

function flash(stage, x, y, size, line) {
  // one or two drawn frames of a burst, like an anime impact frame
  const n = 12, pts = [];
  for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 + Math.random() * 0.1, r = (i % 2 ? 0.42 : 1) * size * (0.85 + Math.random() * 0.3); pts.push(`${f1(x + Math.cos(a) * r)},${f1(y + Math.sin(a) * r * 0.8)}`); }
  const g = el('g', {}, stage.layers.fx);
  el('polygon', { points: pts.join(' '), fill: '#fff7e0', stroke: line, 'stroke-width': 2.4, 'stroke-linejoin': 'round' }, g);
  el('circle', { cx: x, cy: y, r: size * 0.28, fill: '#ffe28a' }, g);
  gsap.to(g, { opacity: 0, duration: 0.08, delay: 0.07, onComplete: () => g.remove() });
}

function cracks(stage, x, y, size, line) {
  // jagged ink cracks spreading along the ground (flattened, the floor is seen at a low angle)
  const g = el('g', {}, stage.layers.world || stage.layers.fx);
  el('ellipse', { cx: x, cy: y + 1, rx: size * 0.55, ry: size * 0.12, fill: line, opacity: 0.18 }, g);
  for (let i = 0; i < 7; i++) {
    const side = i % 2 ? 1 : -1, ang = (side > 0 ? 0 : Math.PI) + (Math.random() - 0.5) * 0.9;
    let px = x, py = y, d = `M${f1(px)},${f1(py)}`;
    const L = size * (0.5 + Math.random() * 0.7), steps = 4;
    for (let s = 1; s <= steps; s++) { px = x + Math.cos(ang) * (L * s) / steps + (Math.random() - 0.5) * 6; py = y + Math.sin(ang) * (L * s) / steps * 0.28 + (Math.random() - 0.5) * 2; d += ` L${f1(px)},${f1(py)}`; }
    el('path', { d, fill: 'none', stroke: line, 'stroke-width': 2.2 - i * 0.15, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
  }
  gsap.to(g, { opacity: 0, duration: 0.8, delay: 1.4, onComplete: () => g.remove() });
}

function slashMarks(stage, x, y, size, dir, line) {
  // three claw streaks across the hit point
  const g = el('g', {}, stage.layers.fx);
  for (let i = -1; i <= 1; i++) {
    const o = i * size * 0.22, a = [x - size * 0.5 * dir + o * 0.3, y - size * 0.5 + o], b = [x + size * 0.5 * dir + o * 0.3, y + size * 0.5 + o];
    el('path', { d: `M${f1(a[0])},${f1(a[1])} Q${f1((a[0] + b[0]) / 2 + 6 * dir)},${f1((a[1] + b[1]) / 2 - 6)} ${f1(b[0])},${f1(b[1])}`, fill: 'none', stroke: '#fff7e0', 'stroke-width': 5 - Math.abs(i), 'stroke-linecap': 'round' }, g);
    el('path', { d: `M${f1(a[0])},${f1(a[1])} Q${f1((a[0] + b[0]) / 2 + 6 * dir)},${f1((a[1] + b[1]) / 2 - 6)} ${f1(b[0])},${f1(b[1])}`, fill: 'none', stroke: line, 'stroke-width': 1, 'stroke-linecap': 'round', opacity: 0.6 }, g);
  }
  gsap.fromTo(g, { opacity: 1 }, { opacity: 0, duration: 0.35, delay: 0.12, onComplete: () => g.remove() });
}

/** What the impact does to the world. p is in the figure's own space. */
proto._impact = function (p, { power = 1, floor = false, claws = false, move = '' } = {}) {
  const st = this.stage, w = toWorld(this, p), line = this.pal.line, s = this.scale;
  const stop = 0.05 + 0.05 * power;
  this._freezeUntil = st.time + stop;
  flash(st, w.x, w.y, 30 * s * (0.7 + power * 0.4), line);
  if (floor) { cracks(st, w.x, Math.max(w.y, this.y), 60 * s * power, line); this.dust({ count: 8, power: 1.2 * power, x: w.x, y: this.y }); }
  if (claws) slashMarks(st, w.x, w.y, 46 * s, this.facing, line);
  shakeStage(st, 3 + 5 * power, 0.25 + 0.15 * power);
  // anyone standing where it lands takes the hit (and holds for the same hit-stop)
  const reach = 60 * s;
  const victims = st.actors.filter((a) => a !== this && a.hit && Math.abs(a.x - w.x) < reach + 20 * (a.scale || 1) && w.y > a.y + (a.metrics?.topY ?? -300) * (a.scale || 1) - 10 && w.y < a.y + 12);
  victims.forEach((v) => { v._freezeUntil = st.time + stop; v.hit({ from: this, x: w.x, power: clamp(power, 0.6, 1.4) }); });
  st.emit?.('hit', { x: w.x, y: w.y, by: this, target: victims[0] || null, move });
  this.emit?.('strike', { phase: 'impact', x: w.x, y: w.y, power, move, targets: victims });
};

/* ───────────── strikes ───────────── */
const k3 = (v) => ({ ...POSE3_BASE, ...v });
const handPt = (i) => (J) => J.H[i];
const footPt = (i) => (J) => J.A[i];
const wpnHead = (J, fig) => fig._wpn?.head || J.H[1];

/**
 * Each move: keys of [pose, seconds, ease, extras]. Seconds are scaled by weight / tempo.
 * extras: wpn (weapon angle, 0 = up, 90 = forward, 180 = down), g2 (second hand on grip),
 * sm (smear), lunge (forward step in body units), impact ({ at, power, floor, claws }).
 */
export const MOVES = {
  // the mace: two hands, wound up over the back, brought down onto the floor in front
  smash: {
    hands: ['grip', 'grip'], smear: { get: wpnHead, w: 13, fill: 'metal' },
    keys: [
      [{ aP1: 195, aR1: 10, e1: 55, aP0: 175, aR0: 12, e0: 70, spine: -20, nod: -8, lP0: 22, k0: 14, lP1: -14, k1: 24 }, 0.3, 'power2.out', { wpn: -130, g2: 1 }],
      [{ aP1: 200, aR1: 10, e1: 58, aP0: 180, aR0: 12, e0: 72, spine: -23, nod: -9, lP0: 22, k0: 16, lP1: -14, k1: 26 }, 0.12, 'sine.inOut', { wpn: -138 }],
      [{ aP1: 92, aR1: 6, e1: 4, aP0: 88, aR0: 8, e0: 14, spine: 40, nod: 14, lP0: 62, k0: 100, lP1: -34, k1: 46 }, 0.08, 'power3.in', { wpn: 150, sm: 1, lunge: 26 }],
      [null, 0, null, { impact: { at: 'weapon', power: 1.3, floor: true } }],
      [{ aP1: 90, e1: 6, aP0: 86, e0: 16, spine: 44, nod: 16, k0: 106, k1: 52 }, 0.12, 'power2.out', { sm: 0 }],
      [null, 0.1],
    ],
  },
  // the mace: a flat swing across at chest height, the body twisting through
  swing: {
    hands: ['grip', 'grip'], smear: { get: wpnHead, w: 13, fill: 'metal' },
    keys: [
      [{ aP1: -40, aR1: 30, e1: 40, aP0: -20, aR0: 20, e0: 70, spine: -10, nod: -4, lP0: 18, k0: 18, lP1: -16, k1: 20 }, 0.26, 'power2.out', { wpn: -150, g2: 1 }],
      [{ aP1: -46, aR1: 30, e1: 40, aP0: -24, aR0: 20, e0: 72, spine: -12, nod: -5, lP0: 18, k0: 20, lP1: -16, k1: 22 }, 0.1, 'sine.inOut', { wpn: -158 }],
      [{ aP1: 112, aR1: 10, e1: 6, aP0: 108, aR0: 12, e0: 16, spine: 14, nod: 4, lP0: 36, k0: 40, lP1: -26, k1: 12 }, 0.09, 'power3.in', { wpn: 95, sm: 1, lunge: 18 }],
      [null, 0, null, { impact: { at: 'weapon', power: 1 } }],
      [{ aP1: 136, aR1: 20, e1: 20, aP0: 126, aR0: 20, e0: 30, spine: 16, nod: 6, lP0: 38, k0: 44, lP1: -26, k1: 14 }, 0.14, 'power2.out', { wpn: 60, sm: 0 }],
      [null, 0.18],
    ],
  },
  // a sword: one hand, a quick diagonal cut
  slash: {
    hands: [null, 'grip'], smear: { get: wpnHead, w: 7, fill: 'blade' },
    keys: [
      [{ aP1: 190, aR1: 20, e1: 70, aP0: 40, aR0: 30, e0: 60, spine: -10, nod: -5, lP0: 16, k0: 12, lP1: -14, k1: 18 }, 0.2, 'power2.out', { wpn: -60 }],
      [null, 0.08],
      [{ aP1: 78, aR1: 10, e1: 6, aP0: -20, aR0: 30, e0: 40, spine: 18, nod: 6, lP0: 40, k0: 50, lP1: -26, k1: 12 }, 0.07, 'power3.in', { wpn: 150, sm: 1, lunge: 20 }],
      [null, 0, null, { impact: { at: 'weapon', power: 0.8 } }],
      [{ aP1: 58, aR1: 12, e1: 10, spine: 20, nod: 7 }, 0.12, 'power2.out', { wpn: 175, sm: 0 }],
      [null, 0.15],
    ],
  },
  // claws: the near arm thrown up and raked down and across
  swipe: {
    hands: ['claw', 'claw'], smear: { get: handPt(0), w: 16, fill: 'claw' },
    keys: [
      [{ aP0: 215, aR0: 18, e0: 40, aP1: -30, aR1: 30, e1: 60, spine: -18, nod: -8, lP0: 18, k0: 14, lP1: -14, k1: 26 }, 0.24, 'power2.out'],
      [{ aP0: 222, aR0: 18, e0: 44, spine: -21, nod: -9 }, 0.12, 'sine.inOut'],
      [{ aP0: 112, aR0: 8, e0: 4, aP1: 80, aR1: 30, e1: 50, spine: 26, nod: 10, lP0: 46, k0: 60, lP1: -28, k1: 14 }, 0.08, 'power3.in', { sm: 1, lunge: 36 }],
      [null, 0, null, { impact: { at: 'hand0', power: 0.9, claws: true } }],
      [{ aP0: 60, e0: 16, spine: 32, nod: 12, lP0: 44, k0: 64 }, 0.12, 'power2.out', { sm: 0 }],
      [null, 0.2],
    ],
  },
  // a kick with the near leg: knee up (chamber), snap out, then back down
  kick: {
    hands: ['fist', 'fist'], smear: { get: footPt(0), w: 10, fill: 'skin' },
    keys: [
      [{ lP0: 75, k0: 115, lP1: -4, k1: 14, aP0: -30, aR0: 20, e0: 70, aP1: 60, aR1: 20, e1: 90, spine: -10, nod: -4 }, 0.17, 'power2.out'],
      [null, 0.07],
      [{ lP0: 96, k0: 2, lP1: -8, k1: 8, aP0: -50, aR0: 30, e0: 40, aP1: 70, aR1: 30, e1: 80, spine: -22, nod: -6 }, 0.06, 'power3.in', { sm: 1, lunge: 14 }],
      [null, 0, null, { impact: { at: 'foot0', power: 0.7 } }],
      [{ lP0: 92, k0: 8, spine: -24, nod: -7 }, 0.1, 'power2.out', { sm: 0 }],
      [{ lP0: 60, k0: 100, spine: -8 }, 0.12, 'power2.inOut'],
    ],
  },
  // an open palm: draw the hand back, then a straight push
  punch: {
    hands: ['fist', 'fist'], smear: { get: handPt(0), w: 10, fill: 'skin' },
    keys: [
      [{ aP0: -40, aR0: 14, e0: 120, aP1: 70, aR1: 20, e1: 100, spine: -8, nod: -4, lP0: 16, k0: 12, lP1: -12, k1: 18 }, 0.17, 'power2.out'],
      [null, 0.06],
      [{ aP0: 100, aR0: 4, e0: 2, aP1: -20, aR1: 20, e1: 90, spine: 12, nod: 4, lP0: 34, k0: 36, lP1: -24, k1: 10 }, 0.06, 'power3.in', { sm: 1, lunge: 18 }],
      [null, 0, null, { impact: { at: 'hand0', power: 0.6 } }],
      [{ aP0: 98, e0: 6, spine: 14 }, 0.12, 'power2.out', { sm: 0 }],
      [null, 0.14],
    ],
  },
  // a sage's astra: the hand drawn back and charged, then thrust open; the light flies out
  astra: {
    hands: ['flat', 'mudra'],
    keys: [
      [{ aP0: -35, aR0: 12, e0: 115, aP1: 30, aR1: 16, e1: 120, spine: -8, nod: -6, lP0: 12, k0: 8, lP1: -10, k1: 14 }, 0.35, 'power2.out', { charge: true }],
      [null, 0.3],
      [{ aP0: 100, aR0: 4, e0: 0, aP1: 20, aR1: 16, e1: 110, spine: 10, nod: 3, lP0: 24, k0: 16, lP1: -16, k1: 8 }, 0.08, 'power3.in', { lunge: 10, release: true }],
      [null, 0.35],
    ],
  },
};
const SMEAR_FILL = (fig, f) => (f === 'metal' ? fig.pal.metal : f === 'blade' ? '#eef2f4' : f === 'claw' ? '#fff3dc' : fig.pal.skin);

/** Which move a character does by default. */
proto.defaultMove = function () {
  if (this._wpnKind === 'mace') return 'smash';
  if (this._wpnKind === 'sword') return 'slash';
  if (this.hasBow) return 'shoot';
  const S = this.spec || {};
  if (S.strike) return S.strike;
  if (S.parts?.facialHair === 'longbeard') return 'astra';
  if (/prowl|menace/.test(S.pose || '')) return 'swipe';
  if (S.parts?.tail === 'fox') return 'kick';
  return 'punch';
};

/** Strike: figure.strike() does the character's own move; strike('swing') picks one. */
proto.strike = function (name, { power = 1 } = {}) {
  name ||= this.defaultMove();
  if (name === 'shoot') return this.shoot({ x: this.x + this.facing * 600, y: this.y - 120 * this.scale });
  const mv = MOVES[name];
  if (!mv || this._striking) return Promise.resolve();
  if (!this.views) return Promise.resolve();
  this._striking = true;
  const A = this.act3, M = this.motion, W = WEAPONS[this._wpnKind] || { weight: 0.8 };
  const tempo = this.personality.tempo, wt = name === 'astra' ? 1 : W.weight;
  const T = (s) => (s * wt) / tempo;
  const handsBefore = this.hands.slice();
  this._sideUntil = this.stage.time + 1.6;
  if (this._wpn) A.wpn = this._restWpn ?? this._wpn.a; // start the weapon from where it is
  this._smearSrc = mv.smear ? { get: mv.smear.get, w: mv.smear.w * (W.r ? 1 : 1), fill: SMEAR_FILL(this, mv.smear.fill) } : null;
  const tl = gsap.timeline();
  tl.call(() => { this.hands = mv.hands.map((h, i) => h || handsBefore[i]); this.emit?.('strike', { phase: 'windup', move: name, x: this.x, y: this.y }); });
  let first = true, cur = k3({});
  for (const [pose, secs, ease, ex = {}] of mv.keys) {
    const d = T(secs || 0);
    if (pose) {
      cur = { ...cur, ...pose }; // a key only names what changes; the rest carries over
      tl.to(A, { ...cur, ...(first ? { w: 1 } : {}), ...(ex.wpn != null ? { wpn: ex.wpn, ww: 1 } : {}), ...(ex.g2 != null ? { g2: ex.g2 } : {}), ...(ex.sm != null ? { sm: ex.sm } : {}), duration: Math.max(d, 0.01), ease });
      first = false;
      if (ex.lunge) tl.to(this, { x: `+=${ex.lunge * this.scale * this.facing * power}`, duration: d, ease: 'power2.in' }, '<');
      if (ex.charge) tl.call(() => this._charge(d + T(0.3)), null, '<');
    } else if (ex.impact) {
      tl.call(() => {
        // the contact is measured on the next drawn frame, when the strike pose is fully on
        const ip = ex.impact;
        this._pendingImpact = { at: ip.at, opts: { power: ip.power * power, floor: ip.floor, claws: ip.claws, move: name } };
        tl.pause(); gsap.delayedCall(0.07 + 0.05 * ip.power, () => tl.resume());
      });
      tl.to(M, { sq: 0.08 * (ex.impact.power || 1), duration: 0.04 }).to(M, { sq: 0, duration: 0.35, ease: 'elastic.out(1,0.45)' });
    } else if (d) tl.to({}, { duration: d });
    if (ex.release) tl.call(() => this._release(power));
  }
  // recover: back to guard; heavy weapons come back slower
  tl.to(A, { w: 0, ww: 0, g2: 0, sm: 0, duration: T(0.5), ease: 'power2.inOut' })
    .call(() => { this.hands = handsBefore; this._striking = false; this._smearSrc = null; this.emit?.('strike', { phase: 'end', move: name }); });
  tl._cleanup = () => { this._striking = false; A.w = 0; A.ww = 0; A.g2 = 0; A.sm = 0; this.hands = handsBefore; this._smearSrc = null; };
  return this._run('body', tl);
};

/* the astra: light gathering in the palm, then a bolt that flies out and bursts */
proto._charge = function (dur) {
  const st = this.stage, g = el('g', {}, st.layers.fx);
  const glow = el('circle', { r: 2, fill: '#fff3b0', stroke: '#f2a93b', 'stroke-width': 2 }, g);
  const ring = el('circle', { r: 2, fill: 'none', stroke: '#f2c14e', 'stroke-width': 1.6 }, g);
  const o = { r: 2 };
  this._chargeG = g;
  const follow = () => { const J = this._lastJ; if (!J) return; const p = toWorld(this, J.H[0]); g.setAttribute('transform', `translate(${f1(p.x)},${f1(p.y)})`); glow.setAttribute('r', f1(o.r)); ring.setAttribute('r', f1(o.r * 1.8 + Math.sin(st.time * 30) * 2)); };
  gsap.to(o, { r: 16 * this.scale, duration: dur, ease: 'power1.in', onUpdate: follow });
  gsap.ticker.add(follow); this._chargeFollow = follow;
};
proto._release = function (power) {
  const st = this.stage, g = this._chargeG;
  if (this._chargeFollow) gsap.ticker.remove(this._chargeFollow);
  if (!g) return;
  this._chargeG = null;
  const J = this._lastJ, p0 = toWorld(this, J.H[0]), dist = 420 * this.scale * power, to = { x: p0.x + dist * this.facing, y: p0.y };
  const trail = el('g', {}, st.layers.fx), o = { t: 0 };
  gsap.to(o, {
    t: 1, duration: 0.32, ease: 'power1.in',
    onUpdate: () => {
      const x = lerp(p0.x, to.x, o.t), y = p0.y + Math.sin(o.t * Math.PI * 3) * 3;
      g.setAttribute('transform', `translate(${f1(x)},${f1(y)})`);
      el('circle', { cx: f1(x), cy: f1(y), r: f1(9 * this.scale * (1 - o.t * 0.4)), fill: '#ffe28a', opacity: 0.55 }, trail);
    },
    onComplete: () => {
      g.remove();
      gsap.to(trail, { opacity: 0, duration: 0.4, onComplete: () => trail.remove() });
      const local = this._rootM ? this._rootM.inverse().transformPoint(new DOMPoint(to.x, to.y)) : { x: 0, y: 0 };
      this._impact([local.x, local.y], { power: 0.9 * power, move: 'astra' });
      for (let i = 0; i < 3; i++) {
        const c = el('circle', { cx: to.x, cy: to.y, r: 6, fill: 'none', stroke: i ? '#f2c14e' : '#fff3b0', 'stroke-width': 3 - i * 0.6 }, st.layers.fx);
        gsap.to(c, { attr: { r: (40 + i * 22) * this.scale }, opacity: 0, duration: 0.45 + i * 0.1, delay: i * 0.05, ease: 'power2.out', onComplete: () => c.remove() });
      }
    },
  });
};

/* ───────────── taking a hit: a drawn recoil, not just a squash ───────────── */
const _hit = proto.hit;
proto.hit = function ({ from, x, power = 1 } = {}) {
  if (!this.views || this._striking) return _hit.call(this, { from, x });
  const dir = from ? Math.sign(this.x - from.x) || 1 : x != null ? Math.sign(this.x - x) || 1 : -this.facing;
  // turn to face whoever hit them, side-on, and get knocked back a step
  // a hit is a cut: straight to the side drawing, no turn in between
  const mode = this.angleMode;
  this.setAngle(90 * -dir); this.angleMode = mode; this._wantDir = -dir;
  this._sideUntil = this.stage.time + 1.4;
  this._run('move', gsap.timeline().to(this, { x: this.x + dir * 40 * this.scale * power, duration: 0.3, ease: 'power2.out' }));
  const A = this.act3, M = this.motion;
  const recoil = k3({ spine: -32 * power, nod: -18, aP0: 150, aR0: 50, e0: 40, aP1: -35, aR1: 45, e1: 60, lP0: 30, k0: 50, lP1: -14, k1: 20, w0: 1, w1: 1 });
  const tl = gsap.timeline()
    .to(A, { ...recoil, w: 1, duration: 0.05, ease: 'power3.out' })
    .to(M, { sq: 0.12, duration: 0.05 }, '<')
    .to(A, { spine: -26 * power, nod: -14, aP0: 140, duration: 0.18, ease: 'sine.out' })
    .to(M, { sq: 0, duration: 0.45, ease: 'elastic.out(1,0.35)' }, '<')
    .to(A, { w: 0, duration: 0.45, ease: 'power2.inOut' });
  tl._cleanup = () => { A.w = 0; M.sq = 0; };
  this._run('recoil', tl); // its own channel, so the emotional reaction that follows doesn't cut it
  gsap.fromTo(this, { _flash: 1 }, { _flash: 0, duration: 0.45, ease: 'power2.out' });
  if (from) this.glance?.(from, 1.5);
  this.emit?.('hit', { from, character: this });
  gsap.delayedCall(0.06, () => this.react(this.personality.hitReaction, 1, { source: 'hit' }));
};
