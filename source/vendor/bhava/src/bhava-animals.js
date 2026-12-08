/*!
 * Bhava Animals: full rigs for four-legged animals and birds, drawn in the cast's style, and cheap
 * baked loops for many animals in the background.
 *
 *   const deer = new Animal(stage, 'deer', { x: 500 });
 *   deer.graze(); deer.walkTo(800); deer.run(); deer.startle(rama);   // flees from Rama
 *   deer.mood('alert');                         // 'calm' | 'alert' | 'afraid' | 'angry' | 'happy'
 *   const horse = new Animal(stage, 'horse', { x: 300 });
 *   horse.mount(rama);                          // Rama rides: he sits the horse and moves with it
 *   const jatayu = new Animal(stage, 'jatayu', { x: 600, y: 200 });
 *   jatayu.fly(); jatayu.flyTo(900, 150); await jatayu.land(); jatayu.wings('spread');
 *   defineAnimal('tiger', { kind: 'quad', ...ANIMALS.deer, colors: { ... } });
 *
 *   const herd = new AnimalLoops(stage, { layer: 'back' });     // baked loops: one canvas, many animals
 *   herd.add('deer', { x: 900, y: 520, action: 'graze', scale: 0.5 });
 *   herd.add('crow', { x: 0, y: 140, action: 'fly', speed: 60, scale: 0.4 });   // crosses the sky
 *
 * Rigs are side views (animals read best in profile, as in folk painting); they face left or right.
 * Animals are actors on the stage, so off-screen culling, quality and the frame budget apply.
 */
import { el, clamp, lerp, approach, gsap } from './bhava.js';
import { drawSvg } from './bhava-crowd.js';
import { memory, freeCanvas } from './bhava-memory.js';
import { hooks } from './bhava-addons.js';

const R = Math.PI / 180, f1 = (v) => (Math.round(v * 10) / 10).toString();
const LINE = '#2a1d1a';
const line = (w = 1.8) => ({ stroke: LINE, 'stroke-width': w, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });

/** a tapered limb from a to b: width wa at a, wb at b */
function limb(a, b, wa, wb) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  const p = (q, w, s) => [q[0] + nx * w * s, q[1] + ny * w * s];
  const a1 = p(a, wa / 2, 1), a2 = p(a, wa / 2, -1), b1 = p(b, wb / 2, 1), b2 = p(b, wb / 2, -1);
  return `M${f1(a1[0])},${f1(a1[1])} L${f1(b1[0])},${f1(b1[1])} A${f1(wb / 2)},${f1(wb / 2)} 0 0 1 ${f1(b2[0])},${f1(b2[1])} L${f1(a2[0])},${f1(a2[1])} A${f1(wa / 2)},${f1(wa / 2)} 0 0 1 ${f1(a1[0])},${f1(a1[1])} Z`;
}
/** one continuous leg outline: hip to knee to foot, no seam at the knee (the top tucks under the body) */
function legPath(a, k, f, wa, wk, wf) {
  const nrm = (p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
  const n1 = nrm(a, k), n2 = nrm(k, f); let nk = [n1[0] + n2[0], n1[1] + n2[1]]; const nl = Math.hypot(nk[0], nk[1]) || 1; nk = [nk[0] / nl, nk[1] / nl];
  const P = (q, n, w, s) => [q[0] + n[0] * w * s / 2, q[1] + n[1] * w * s / 2];
  const a1 = P(a, n1, wa, 1), k1 = P(k, nk, wk, 1), f1_ = P(f, n2, wf, 1), f2 = P(f, n2, wf, -1), k2 = P(k, nk, wk, -1), a2 = P(a, n1, wa, -1);
  // knees as soft curves: control points slightly past the knee on each side
  return `M${f1(a1[0])},${f1(a1[1])} Q${f1(k1[0])},${f1(k1[1])} ${f1((k1[0] + f1_[0]) / 2)},${f1((k1[1] + f1_[1]) / 2)} L${f1(f1_[0])},${f1(f1_[1])} A${f1(wf / 2)},${f1(wf / 2)} 0 0 1 ${f1(f2[0])},${f1(f2[1])} L${f1((k2[0] + f2[0]) / 2)},${f1((k2[1] + f2[1]) / 2)} Q${f1(k2[0])},${f1(k2[1])} ${f1(a2[0])},${f1(a2[1])} Z`;
}
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const polar = (len, deg) => [Math.sin(deg * R) * len, Math.cos(deg * R) * len]; // 0 = straight down, + = forward

export const ANIMALS = {
  deer: {
    kind: 'quad', name: 'Deer', scale: 1, body: [120, 52], leg: [40, 44], legW: [13, 7], neck: [58, 50], head: [40, 22], tail: 14,
    colors: { body: '#d79a4e', belly: '#f6e3c2', dark: '#a86a2c', hoof: '#3a2a20', spots: '#f6e3c2', eye: '#1e1410', nose: '#2a1d1a' },
    spots: true, antlers: true, ears: 'long', gaits: { walk: 70, run: 300 },
  },
  goldenDeer: {
    kind: 'quad', name: 'Golden deer', scale: 1, body: [118, 50], leg: [40, 44], legW: [12, 7], neck: [60, 52], head: [40, 21], tail: 14,
    colors: { body: '#f2c14e', belly: '#fff3c8', dark: '#c98a1c', hoof: '#6a4a1a', spots: '#fff8e0', eye: '#1e1410', nose: '#6a3a1a', glow: '#fff1a8' },
    spots: true, antlers: true, ears: 'long', gaits: { walk: 70, run: 320 }, sparkle: true,
  },
  horse: {
    kind: 'quad', name: 'Horse', scale: 1.25, body: [150, 62], leg: [52, 56], legW: [17, 9], neck: [66, 42], head: [56, 24], tail: 40,
    colors: { body: '#f4efe6', belly: '#e2d8c8', dark: '#b9ab96', hoof: '#3a2a20', mane: '#8a6a4a', eye: '#1e1410', nose: '#5a4a3a' },
    mane: true, ears: 'short', saddle: true, gaits: { walk: 80, run: 380 },
  },
  elephant: {
    kind: 'quad', name: 'Elephant', scale: 1.6, body: [170, 104], leg: [50, 46], legW: [36, 32], neck: [20, 10], head: [62, 58], tail: 26,
    colors: { body: '#8e8a92', belly: '#a9a5ad', dark: '#6c6872', hoof: '#e9e2d4', eye: '#1e1410', tusk: '#fbf6ea', cloth: '#c8283a', clothTrim: '#f2c14e' },
    trunk: true, tusks: true, ears: 'fan', caparison: true, gaits: { walk: 55, run: 160 },
  },
  jatayu: {
    kind: 'bird', name: 'Jatayu', scale: 1.7, body: [90, 46], wing: [110, 90], neck: 34, head: [26, 20], tail: 46, leg: [22, 18],
    colors: { body: '#6a4a3a', belly: '#a98a6a', wing: '#4a3226', wingTip: '#2a1d16', head: '#e8dcc8', beak: '#e2b13c', eye: '#c8283a', leg: '#e2b13c', crown: '#e2b13c' },
    crown: true, ruff: true,
  },
  crow: {
    kind: 'bird', name: 'Crow', scale: 0.5, body: [70, 34], wing: [80, 64], neck: 18, head: [22, 18], tail: 32, leg: [16, 14],
    colors: { body: '#2a2a32', belly: '#3a3a44', wing: '#22222a', wingTip: '#14141a', head: '#2a2a32', beak: '#3a3a40', eye: '#e8e8e8', leg: '#3a3a40' },
  },
  parrot: {
    kind: 'bird', name: 'Parrot', scale: 0.4, body: [60, 30], wing: [66, 54], neck: 14, head: [24, 20], tail: 56, leg: [14, 12],
    colors: { body: '#3aa84a', belly: '#7ad36a', wing: '#2a8a3a', wingTip: '#1a5a8a', head: '#3aa84a', beak: '#e8473a', eye: '#1e1410', leg: '#8a8a8a' },
  },
};
export function defineAnimal(id, spec) { ANIMALS[id] = spec; return spec; }

const MOODS = {
  calm:   { ear: 0, tail: 0, neck: 0, alert: 0 },
  alert:  { ear: -25, tail: 15, neck: -14, alert: 1 },
  afraid: { ear: 35, tail: -20, neck: 8, alert: 1 },
  angry:  { ear: 45, tail: 25, neck: 18, alert: 1 },
  happy:  { ear: -10, tail: 30, neck: -6, alert: 0 },
};

let AID = 0;
export class Animal {
  constructor(stage, spec = 'deer', opts = {}) {
    const S = typeof spec === 'string' ? ANIMALS[spec] : spec;
    if (!S) throw new Error('BhavaAnimals: unknown animal ' + spec);
    this.stage = stage; this.spec = S; this.kind = S.kind; this.name = S.name; this.id = ++AID; this.specId = typeof spec === 'string' ? spec : S.name;
    this.x = opts.x ?? 400; this.y = opts.y ?? stage.groundY; this.scale = (opts.scale ?? 1) * (S.scale || 1);
    this.facing = opts.facing ?? 1;
    this.action = opts.action ?? (S.kind === 'bird' && opts.y != null && opts.y < stage.groundY - 40 ? 'fly' : 'stand');
    this.speed = 0; this.ph = Math.random() * 10; this.t = 0;
    this.m = { ...MOODS.calm }; this._mood = 'calm'; this.graze_ = 0; this.alt = 0;
    this.metrics = { headY: -(S.kind === 'bird' ? 60 : (S.leg[0] + S.leg[1] + S.body[1] + (S.neck[0] || 30))), topY: -200 };
    this.rate = opts.rate ?? 1; this.background = !!opts.background; this.lod = 0;
    this.motion = { walk: 0, y: 0 };
    this._h = {};
    this.shadowEl = el('ellipse', { rx: 50, ry: 8, fill: '#2a1608', opacity: 0.25, filter: `url(#${stage.id}-soft)` }, stage.layers.shadows);
    this.root = el('g', { class: 'bhava-animal', style: 'cursor:pointer' }, stage.layers.actors);
    this.root.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.emit('tap', this); });
    if (S.kind === 'bird') this._buildBird(); else this._buildQuad();
    this._applyFilter();
    stage.actors.push(this);
    this.update(stage.time, 0.016);
    (stage.animals || (stage.animals = new Set())).add(this); // worlds draw their sun shadows
    hooks.emit('animal:create', this);
  }
  on(e, f) { (this._h[e] ||= []).push(f); return () => (this._h[e] = this._h[e].filter((x) => x !== f)); }
  emit(e, d) { (this._h[e] || []).forEach((f) => f(d)); }

  /* ───── building ───── */
  _buildQuad() {
    const S = this.spec, C = S.colors, g = this.root;
    this.G = {};
    const mk = (name) => (this.G[name] = el('g', {}, g));
    mk('far'); mk('tail'); mk('near'); mk('body'); mk('neck'); mk('head');
    this.legs = [0, 1, 2, 3].map((i) => {
      const far = i % 2 === 1, grp = far ? this.G.far : this.G.near;
      const fill = far ? C.dark : C.body;
      return { up: el('path', { fill, ...line() }, grp), hoof: el('path', { fill: C.hoof, ...line(1.4) }, grp), front: i < 2, far };
    });
    this.tailEl = el('path', { fill: S.mane ? C.mane : C.dark, ...line(1.4) }, this.G.tail);
    this.bodyEl = el('path', { fill: C.body, ...line() }, this.G.body);
    this.bellyEl = el('path', { fill: C.belly, opacity: 0.9 }, this.G.body);
    if (S.spots) { this.spotsG = el('g', { fill: C.spots, opacity: 0.85 }, this.G.body); for (let i = 0; i < 9; i++) el('ellipse', { cx: -S.body[0] * 0.35 + (i % 5) * S.body[0] * 0.16 + (i > 4 ? 8 : 0), cy: -S.body[1] * (0.62 - Math.floor(i / 5) * 0.2), rx: 4, ry: 3 }, this.spotsG); }
    if (S.saddle) { this.saddleEl = el('path', { fill: '#c8283a', ...line(1.4) }, this.G.body); this.saddleTrim = el('path', { fill: 'none', stroke: '#f2c14e', 'stroke-width': 2 }, this.G.body); }
    if (S.caparison) { this.capEl = el('path', { fill: C.cloth, ...line(1.4) }, this.G.body); this.capTrim = el('path', { fill: 'none', stroke: C.clothTrim, 'stroke-width': 3, 'stroke-dasharray': '6 4' }, this.G.body); }
    if (S.mane) this.maneEl = el('path', { fill: C.mane, ...line(1.4) }, this.G.neck); // behind the neck: shows along its top
    this.neckEl = el('path', { fill: C.body, ...line() }, this.G.neck);
    this.headG = el('g', {}, this.G.head);
    const [hl, hh] = S.head;
    if (S.ears === 'fan') this.earEl = el('path', { fill: C.dark, ...line() }, this.headG);
    if (S.antlers) this.antlerEl = el('path', { fill: 'none', stroke: '#8a6a3a', 'stroke-width': 3.2, 'stroke-linecap': 'round' }, this.headG);
    if (S.ears && S.ears !== 'fan') this.earEl = el('path', { fill: C.body, ...line(1.5) }, this.headG);
    this.headEl = el('path', { fill: C.body, ...line() }, this.headG);
    if (S.trunk) this.trunkEl = el('path', { fill: 'none', stroke: LINE, 'stroke-width': 1.8 }, this.headG), this.trunkFill = el('path', { fill: C.body, ...line() }, this.headG);
    if (S.tusks) this.tuskEl = el('path', { fill: C.tusk, ...line(1.4) }, this.headG);
    this.eyeEl = el('ellipse', { rx: S.trunk ? 3 : 3.4, ry: S.trunk ? 3 : 4, fill: C.eye }, this.headG);
    this.eyeHi = el('circle', { r: 1.1, fill: '#fff' }, this.headG);
    if (!S.trunk) this.noseEl = el('ellipse', { rx: 3, ry: 2.4, fill: C.nose }, this.headG);
    if (S.sparkle) this.glowEl = el('ellipse', { rx: S.body[0] * 0.8, ry: S.body[1] * 1.2, fill: C.glow, opacity: 0.25, filter: `url(#${this.stage.id}-soft)` }, this.root), this.root.insertBefore(this.glowEl, this.root.firstChild);
    this._hl = hl; this._hh = hh;
  }
  _buildBird() {
    const S = this.spec, C = S.colors, g = this.root;
    this.G = {};
    ['farWing', 'tail', 'legs', 'body', 'head', 'nearWing'].forEach((n) => (this.G[n] = el('g', {}, g)));
    this.wingEls = [0, 1].map((i) => {
      const grp = i ? this.G.farWing : this.G.nearWing;
      return { arm: el('path', { fill: i ? C.wingTip : C.wing, ...line() }, grp), tip: el('path', { fill: C.wingTip, ...line() }, grp) };
    });
    this.tailEl = el('path', { fill: C.wing, ...line() }, this.G.tail);
    this.legEls = [0, 1].map(() => el('path', { fill: 'none', stroke: C.leg, 'stroke-width': 3.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, this.G.legs));
    this.bodyEl = el('path', { fill: C.body, ...line() }, this.G.body);
    this.bellyEl = el('path', { fill: C.belly, opacity: 0.9 }, this.G.body);
    if (S.ruff) this.ruffEl = el('path', { fill: C.head, ...line(1.4) }, this.G.body);
    this.headG = el('g', {}, this.G.head);
    this.headEl = el('path', { fill: C.head, ...line() }, this.headG);
    this.beakEl = el('path', { fill: C.beak, ...line(1.4) }, this.headG);
    this.eyeEl = el('circle', { r: 2.8, fill: C.eye, stroke: LINE, 'stroke-width': 0.8 }, this.headG);
    if (S.crown) this.crownEl = el('path', { fill: C.crown, ...line(1.2) }, this.headG);
  }

  /* ───── acting ───── */
  mood(name) { const M = MOODS[name] || MOODS.calm; this._mood = name; gsap.to(this.m, { ...M, duration: 0.4, overwrite: 'auto' }); return this; }
  stand() { this.action = 'stand'; this.speed = 0; this._target = null; return this; }
  graze() { this.action = 'graze'; this.speed = 0; this._target = null; return this; }
  walk(dir = this.facing) { this.facing = dir; this.action = 'walk'; this.speed = this.spec.gaits ? this.spec.gaits.walk : 60; return this; }
  run(dir = this.facing) { this.facing = dir; this.action = 'run'; this.speed = this.spec.gaits ? this.spec.gaits.run : 240; return this; }
  /** walk (or run) to x; resolves on arrival */
  walkTo(x, { run = false } = {}) {
    this._target = x; this.facing = Math.sign(x - this.x) || this.facing;
    if (this.kind === 'bird' && this.action === 'fly') return this.flyTo(x, this.y);
    run ? this.run(this.facing) : this.walk(this.facing);
    return new Promise((r) => (this._arrive = r));
  }
  /** something frightening: look, then flee away from it (a point or a character) */
  async startle(from, { distance = 500 } = {}) {
    const dir = Math.sign(this.x - (from && from.x != null ? from.x : this.x - this.facing)) || 1;
    this.mood('alert'); this.action = 'stand'; this.speed = 0;
    await new Promise((r) => setTimeout(r, 250));
    this.mood('afraid');
    this.emit('startle', { animal: this, from });
    if (this.kind === 'bird') { this.fly(); return this.flyTo(this.x + dir * distance, this.y - 200); }
    return this.walkTo(this.x + dir * distance, { run: true });
  }
  /** struck by a thrown stone, an arrow or a blow: the animal flees from whoever did it */
  hit({ from } = {}) { this.emit('hit', { animal: this, from }); if (!this.rider) this.startle(from); return this; }
  _applyFilter() { const st = this.stage; this.root.setAttribute('filter', `url(#${st.id}-${st.boilEnabled ? 'actor' : 'actor-plain'})`); }
  /* birds */
  fly() { if (this.kind !== 'bird') return this; this.action = 'fly'; return this; }
  glide() { if (this.kind !== 'bird') return this; this.action = 'glide'; return this; }
  wings(pose = 'spread') { this._wingPose = pose; return this; }
  flyTo(x, y, { speed = 220 } = {}) {
    this.action = 'fly'; this.facing = Math.sign(x - this.x) || this.facing;
    const d = Math.hypot(x - this.x, y - this.y);
    return new Promise((r) => gsap.to(this, { x, y, duration: d / speed, ease: 'sine.inOut', onComplete: r, overwrite: 'auto' }));
  }
  async land(x = this.x) {
    await this.flyTo(x, this.stage.groundAt ? this.stage.groundAt(x) : this.stage.groundY, { speed: 180 });
    this.action = 'stand'; this.emit('land', { animal: this });
    return this;
  }
  /* riding */
  /** a character rides this animal: they sit astride, and move with it until dismount() */
  mount(rider) {
    this.rider = rider; rider._riding = this;
    if (rider.pose) { rider.pose('sitChair', { duration: 0.3 }); rider._restAngle = 90; }
    rider.angleMode = 'auto';
    // the rider is drawn just in front of the animal they sit on
    this.stage.layers.actors.insertBefore(rider.root, this.root.nextSibling);
    return this;
  }
  dismount(dx = 60) {
    const r = this.rider; if (!r) return this;
    this.rider = null; r._riding = null;
    r.y = this.stage.groundY; r.x = this.x + dx * this.facing;
    r.pose && r.pose(r.spec?.pose || 'stand', { duration: 0.3 });
    this.stage.layers.actors.appendChild(r.root);
    return this;
  }

  /* ───── frame ───── */
  update(t, dt) {
    this.t = t;
    if (this._target != null && this.speed > 0) {
      const d = this._target - this.x;
      const step = Math.sign(d) * Math.min(Math.abs(d), this.speed * this.scale * dt);
      this.x += step;
      if (Math.abs(d) < 1) { this.x = this._target; this._target = null; this.speed = 0; this.action = 'stand'; const r = this._arrive; this._arrive = null; r && r(this); this.mood(this._mood === 'afraid' ? 'alert' : this._mood); }
    } else if (this.speed > 0 && this.kind !== 'bird') this.x += this.facing * this.speed * this.scale * dt;
    if (this.kind === 'bird') this._poseBird(t, dt); else this._poseQuad(t, dt);
    if (this.rider) this._carry();
  }
  _poseQuad(t, dt) {
    const S = this.spec, C = S.colors, M = this.m;
    const [BL, BH] = S.body, [L1, L2] = S.leg, [W1, W2] = S.legW;
    const moving = this.action === 'walk' || this.action === 'run', run = this.action === 'run';
    const hz = run ? 2.6 : 1.4;
    if (moving) this.ph += dt * hz * (this.speed / (run ? S.gaits?.run || 300 : S.gaits?.walk || 70)) * 2 * Math.PI * 0.5 + dt * hz * Math.PI;
    this.graze_ = approach(this.graze_, this.action === 'graze' ? 1 : 0, 3, dt);
    const ph = this.ph, legLen = L1 + L2;
    const bob = moving ? Math.abs(Math.sin(ph)) * (run ? 6 : 2) : Math.sin(t * 1.6) * 0.8;
    const hipY = -legLen + 4 - bob + (run ? 4 : 0);
    const hip = [-BL * 0.36, hipY - BH * 0.15], sh = [BL * 0.34, hipY - BH * 0.2];
    // gait: walk = four-beat (LH, LF, RH, RF); run = gallop
    const offs = run ? [0, 0.1, 0.55, 0.65] : [0.25, 0.75, 0, 0.5]; // [near front, far front, near hind, far hind]
    const amp = run ? 38 : 20;
    const legAt = (i) => {
      const front = i < 2, base = front ? sh : hip, p = ph + offs[i] * 2 * Math.PI;
      // the foot lifts while it swings forward (sin rising), and pushes back while planted
      const sw = moving ? Math.sin(p) * amp : this.graze_ * (front ? -6 : 3);
      const lift = moving ? Math.max(0, Math.cos(p)) * (run ? 70 : 45) : 0;
      const a1 = sw + (front ? 6 : -10), a2 = a1 + (front ? -lift : lift) * 0.9;
      const k = add(base, polar(L1, a1)), f = add(k, polar(L2, a2));
      return { base, k, f };
    };
    const legs = [0, 1, 2, 3].map(legAt);
    // keep the lowest hoof on the ground
    const low = Math.max(...legs.map((l) => l.f[1]));
    const dy = -low;
    legs.forEach((l, i) => {
      const L = this.legs[i], o = (q) => [q[0] + (L.far ? 6 : 0), q[1] + dy];
      L.up.setAttribute('d', legPath(o([l.base[0], l.base[1] - W1 * 0.6]), o(l.k), o(l.f), W1 * 1.25, W1 * 0.72, W2));
      const f = o(l.f), hw = W2 * 0.75;
      L.hoof.setAttribute('d', `M${f1(f[0] - hw)},${f1(f[1] - 5)} L${f1(f[0] + hw + 2)},${f1(f[1] - 5)} L${f1(f[0] + hw + 3)},${f1(f[1] + 1)} L${f1(f[0] - hw)},${f1(f[1] + 1)} Z`);
    });
    const bx0 = -BL / 2, bx1 = BL / 2, by = hipY + dy;
    const top = by - BH * 0.75, bot = by + BH * 0.25;
    this.bodyEl.setAttribute('d', `M${f1(bx0)},${f1(by - BH * 0.3)} C${f1(bx0)},${f1(top - 4)} ${f1(bx0 + BL * 0.3)},${f1(top)} ${f1(0)},${f1(top + 2)} C${f1(bx1 - BL * 0.2)},${f1(top + 4)} ${f1(bx1 + 6)},${f1(top - 6)} ${f1(bx1 + 4)},${f1(by - BH * 0.25)} C${f1(bx1 + 4)},${f1(bot)} ${f1(bx1 - BL * 0.2)},${f1(bot + 4)} ${f1(0)},${f1(bot + 2)} C${f1(bx0 + BL * 0.2)},${f1(bot + 2)} ${f1(bx0 - 4)},${f1(bot)} ${f1(bx0)},${f1(by - BH * 0.3)} Z`);
    this.bellyEl.setAttribute('d', `M${f1(bx0 + BL * 0.15)},${f1(bot - 2)} Q0,${f1(bot + 6)} ${f1(bx1 - BL * 0.2)},${f1(bot - 2)} Q0,${f1(bot - BH * 0.3)} ${f1(bx0 + BL * 0.15)},${f1(bot - 2)} Z`);
    if (this.spotsG) this.spotsG.setAttribute('transform', `translate(0,${f1(by)})`);
    if (this.saddleEl) { const sx = -BL * 0.05; this.saddleEl.setAttribute('d', `M${f1(sx - 28)},${f1(top + 4)} Q${f1(sx)},${f1(top + 12)} ${f1(sx + 28)},${f1(top + 4)} L${f1(sx + 24)},${f1(top + 28)} Q${f1(sx)},${f1(top + 34)} ${f1(sx - 24)},${f1(top + 28)} Z`); this.saddleTrim.setAttribute('d', `M${f1(sx - 24)},${f1(top + 26)} Q${f1(sx)},${f1(top + 32)} ${f1(sx + 24)},${f1(top + 26)}`); this._seat = [sx, top + 2]; }
    if (this.capEl) { this.capEl.setAttribute('d', `M${f1(bx0 + 20)},${f1(top + 6)} Q0,${f1(top - 4)} ${f1(bx1 - 20)},${f1(top + 6)} L${f1(bx1 - 26)},${f1(bot - 10)} Q0,${f1(bot)} ${f1(bx0 + 26)},${f1(bot - 10)} Z`); this.capTrim.setAttribute('d', `M${f1(bx0 + 26)},${f1(bot - 14)} Q0,${f1(bot - 4)} ${f1(bx1 - 26)},${f1(bot - 14)}`); this._seat = [0, top]; }
    if (!this._seat) this._seat = [0, top];
    else this._seat[1] = top + (S.saddle ? 2 : 0);
    // neck and head: up when alert, down to the grass when grazing
    const [NL, NA] = S.neck;
    // NA: how far the neck rises above level, in degrees; grazing lowers it to the grass
    const rise = lerp(NA, -55, this.graze_) - M.neck + (moving ? Math.sin(ph * 2) * 3 : Math.sin(t * 0.9) * 2);
    const nb = [bx1 - BL * 0.08, by - BH * 0.45], nA = rise * R, ntop = [nb[0] + Math.cos(nA) * NL, nb[1] - Math.sin(nA) * NL];
    const nw = BH * 0.42;
    this.neckEl.setAttribute('d', limb(nb, ntop, nw, nw * 0.6));
    if (this.maneEl) {
      // a band along the back of the neck, a little wider than it, tufted at the top
      const ux = Math.sin(nA), uy = Math.cos(nA), o = nw * 0.32, sw2 = moving ? Math.sin(ph * 2) * 3 : 0;
      const m0 = [nb[0] - ux * o - nw * 0.25, nb[1] - uy * o], m1 = [ntop[0] - ux * o * 0.8, ntop[1] - uy * o * 0.8 - 6];
      this.maneEl.setAttribute('d', limb(m0, m1, nw * 0.75, nw * 0.45) + ` M${f1(m1[0])},${f1(m1[1])} l${f1(-8 - sw2)},-6 l6,6 Z`);
    }
    const headA = lerp(S.trunk ? 0 : 25, 60, this.graze_) + M.neck * 0.5;
    this.headG.setAttribute('transform', `translate(${f1(ntop[0])},${f1(ntop[1])}) rotate(${f1(headA)})`);
    this._headPos = ntop;
    const hl = this._hl, hh = this._hh;
    if (!this._headBuilt) {
      this._headBuilt = true;
      if (S.trunk) this.headEl.setAttribute('d', `M${-hl * 0.5},${-hh * 0.4} C${-hl * 0.5},${-hh * 1.1} ${hl * 0.6},${-hh * 1.1} ${hl * 0.6},${-hh * 0.1} C${hl * 0.6},${hh * 0.5} ${hl * 0.3},${hh * 0.7} 0,${hh * 0.6} C${-hl * 0.4},${hh * 0.5} ${-hl * 0.5},${hh * 0.2} ${-hl * 0.5},${-hh * 0.4} Z`);
      else this.headEl.setAttribute('d', `M${-hl * 0.25},${-hh * 0.6} C${hl * 0.2},${-hh * 0.85} ${hl * 0.7},${-hh * 0.4} ${hl},${hh * 0.05} C${hl * 1.02},${hh * 0.5} ${hl * 0.7},${hh * 0.6} ${hl * 0.4},${hh * 0.45} C${hl * 0.1},${hh * 0.4} ${-hl * 0.3},${hh * 0.5} ${-hl * 0.3},${hh * 0.1} Z`);
      this.eyeEl.setAttribute('cx', S.trunk ? hl * 0.15 : hl * 0.12); this.eyeEl.setAttribute('cy', S.trunk ? -hh * 0.35 : -hh * 0.2);
      this.eyeHi.setAttribute('cx', (S.trunk ? hl * 0.15 : hl * 0.12) + 1); this.eyeHi.setAttribute('cy', (S.trunk ? -hh * 0.35 : -hh * 0.2) - 1.2);
      if (this.noseEl) { this.noseEl.setAttribute('cx', hl * 0.92); this.noseEl.setAttribute('cy', hh * 0.08); }
      if (this.antlerEl) this.antlerEl.setAttribute('d', `M${-hl * 0.1},${-hh * 0.6} q-4,-18 -14,-26 m8,12 q-10,-2 -16,-10 m22,-6 q2,-12 -4,-20 M${hl * 0.05},${-hh * 0.65} q2,-18 12,-28 m-6,14 q10,-4 14,-12`);
      if (this.tuskEl) this.tuskEl.setAttribute('d', `M${hl * 0.35},${hh * 0.4} Q${hl * 0.7},${hh * 0.9} ${hl * 0.95},${hh * 0.55} Q${hl * 0.65},${hh * 0.65} ${hl * 0.45},${hh * 0.3} Z`);
    }
    if (this.earEl) {
      const ea = M.ear + (moving ? 0 : Math.sin(t * 0.7) * 3);
      if (S.ears === 'fan') this.earEl.setAttribute('d', `M${-hl * 0.2},${-hh * 0.5} C${-hl * 0.9},${-hh * 0.8} ${-hl * 1.1},${hh * 0.4} ${-hl * 0.5},${hh * 0.8 + Math.sin(t * 2) * 3} C${-hl * 0.2},${hh * 0.7} ${-hl * 0.05},${hh * 0.2} ${-hl * 0.2},${-hh * 0.5} Z`);
      else { const L = S.ears === 'long' ? 22 : 13; const a = (-60 + ea) * R, ex = -hl * 0.15, ey = -hh * 0.55, tx = ex - Math.cos(a) * L, ty = ey + Math.sin(a) * L; this.earEl.setAttribute('d', `M${f1(ex - 3)},${f1(ey + 2)} Q${f1((ex + tx) / 2 - 6)},${f1((ey + ty) / 2)} ${f1(tx)},${f1(ty)} Q${f1((ex + tx) / 2 + 4)},${f1((ey + ty) / 2 + 2)} ${f1(ex + 5)},${f1(ey + 2)} Z`); }
    }
    if (this.trunkFill) {
      const sw = Math.sin(t * 1.3) * 10 + (moving ? Math.sin(ph) * 8 : 0) + this.graze_ * 30, base = [hl * 0.45, hh * 0.3];
      const c1 = [hl * 0.8, hh * 0.9], c2 = [hl * 0.55 + sw * 0.3, hh * 1.6], tip = [hl * 0.4 + sw * 0.6, hh * 2.1 - this.graze_ * 10];
      this.trunkFill.setAttribute('d', `M${f1(base[0] - 9)},${f1(base[1] - 4)} C${f1(c1[0])},${f1(c1[1] - 10)} ${f1(c2[0] + 6)},${f1(c2[1])} ${f1(tip[0] + 5)},${f1(tip[1])} L${f1(tip[0] - 4)},${f1(tip[1] + 2)} C${f1(c2[0] - 8)},${f1(c2[1])} ${f1(c1[0] - 16)},${f1(c1[1])} ${f1(base[0] - 14)},${f1(base[1] + 10)} Z`);
    }
    // tail: swishes, up when alert or happy
    const tl = S.tail, ta = (-40 - M.tail) * R + Math.sin(t * (moving ? 6 : 2.2)) * 0.25, tb = [bx0 + 2, by - BH * 0.55];
    const tt = [tb[0] - Math.cos(ta) * tl, tb[1] - Math.sin(ta) * tl];
    const tw = S.mane ? 9 : 5;
    this.tailEl.setAttribute('d', `M${f1(tb[0])},${f1(tb[1] - tw / 2)} Q${f1((tb[0] + tt[0]) / 2 - 4)},${f1((tb[1] + tt[1]) / 2 - 4)} ${f1(tt[0])},${f1(tt[1])} Q${f1((tb[0] + tt[0]) / 2 + 4)},${f1((tb[1] + tt[1]) / 2 + 4)} ${f1(tb[0])},${f1(tb[1] + tw / 2)} Z`);
    this._place(dy);
  }
  _poseBird(t, dt) {
    const S = this.spec, [BL, BH] = S.body, [WA, WT] = S.wing, flying = this.action === 'fly' || this.action === 'glide';
    const air = this.y < this.stage.groundY - 2 || flying;
    const flap = this.action === 'fly' ? Math.sin(t * (S.scale > 1 ? 5 : 9)) : this.action === 'glide' ? Math.sin(t * 1.2) * 0.15 : 0;
    const wp = this._wingPose;
    const folded = !air && wp !== 'spread';
    const lift = !air ? (wp === 'spread' ? 0.6 : -0.12) : flap; // folded along the back on the ground unless spread
    const by = air ? 0 : -(S.leg[0] + S.leg[1]) - BH * 0.2;
    const tilt = air ? -6 : -24;
    const bodyD = `M${f1(-BL * 0.5)},${f1(by)} C${f1(-BL * 0.3)},${f1(by - BH * 0.7)} ${f1(BL * 0.3)},${f1(by - BH * 0.75)} ${f1(BL * 0.5)},${f1(by - BH * 0.2)} C${f1(BL * 0.45)},${f1(by + BH * 0.35)} ${f1(-BL * 0.1)},${f1(by + BH * 0.45)} ${f1(-BL * 0.5)},${f1(by)} Z`;
    this.bodyEl.setAttribute('d', bodyD);
    this.bellyEl.setAttribute('d', `M${f1(-BL * 0.3)},${f1(by + BH * 0.2)} Q${f1(BL * 0.1)},${f1(by + BH * 0.45)} ${f1(BL * 0.42)},${f1(by)} Q${f1(BL * 0.1)},${f1(by + BH * 0.1)} ${f1(-BL * 0.3)},${f1(by + BH * 0.2)} Z`);
    for (const g of [this.G.body, this.G.head, this.G.legs, this.G.tail, this.G.nearWing, this.G.farWing]) g.setAttribute('transform', `rotate(${tilt},0,${f1(by)})`);
    // wings: shoulder near the back; the arm rises and falls with the flap, the tip follows late
    this.wingEls.forEach((W, i) => {
      const s0 = [BL * 0.08 - i * 6, by - BH * 0.45], a = (lift * 70 + (i ? 8 : 0)) * R;
      const elb = [s0[0] - WA * 0.35 * Math.cos(a * 0.3), s0[1] - Math.sin(a) * WA * 0.55];
      const ta = a * 1.25 - (this.action === 'fly' ? Math.cos(t * 9) * 0.2 : 0);
      const tip = folded ? [elb[0] - WT * 0.7, elb[1] + 6] : [elb[0] - WT * 0.55, elb[1] - Math.sin(ta) * WT * 0.6];
      W.arm.setAttribute('d', `M${f1(s0[0] + 14)},${f1(s0[1] + 4)} Q${f1(s0[0])},${f1(s0[1] - 6)} ${f1(elb[0])},${f1(elb[1])} L${f1(elb[0] - 6)},${f1(elb[1] + 14)} Q${f1(s0[0] - 10)},${f1(s0[1] + 16)} ${f1(s0[0] + 14)},${f1(s0[1] + 4)} Z`);
      const n = 5; let d = `M${f1(elb[0])},${f1(elb[1])}`;
      for (let k = 0; k <= n; k++) { const u = k / n, fx = lerp(tip[0], elb[0] - 6, u), fy = lerp(tip[1], elb[1] + 14, u); d += ` L${f1(fx - 8)},${f1(fy + 4)} L${f1(fx)},${f1(fy)}`; }
      W.tip.setAttribute('d', d + ' Z');
    });
    const tl = S.tail, tb = [-BL * 0.45, by - 2];
    this.tailEl.setAttribute('d', `M${f1(tb[0])},${f1(tb[1] - 6)} L${f1(tb[0] - tl)},${f1(tb[1] - 10 + Math.sin(t * 2) * 2)} L${f1(tb[0] - tl * 0.9)},${f1(tb[1] + 4)} L${f1(tb[0] - tl)},${f1(tb[1] + 12)} L${f1(tb[0])},${f1(tb[1] + 6)} Z`);
    const [L1, L2] = S.leg;
    this.legEls.forEach((Lg, i) => {
      const hx = BL * 0.05 + i * 8, hy = by + BH * 0.3;
      if (air) Lg.setAttribute('d', `M${f1(hx)},${f1(hy)} L${f1(hx - L1 * 0.8)},${f1(hy + 6)} l-6,2 m6,-2 l-4,5`);
      else Lg.setAttribute('d', `M${f1(hx)},${f1(hy)} L${f1(hx + 3)},${f1(hy + L1)} L${f1(hx)},${f1(hy + L1 + L2)} m-8,0 l14,0 m-10,0 l-4,3`);
    });
    if (this.ruffEl) this.ruffEl.setAttribute('d', `M${f1(BL * 0.25)},${f1(by - BH * 0.55)} l6,-8 l4,8 l6,-8 l4,8 l6,-6 l0,10 Q${f1(BL * 0.35)},${f1(by - BH * 0.2)} ${f1(BL * 0.25)},${f1(by - BH * 0.55)} Z`);
    const nk = S.neck, hx = BL * 0.5 + nk * 0.4, hy = by - BH * 0.45 - nk * 0.5 + (air ? 6 : 0);
    const [hl, hh] = S.head;
    this.headG.setAttribute('transform', `translate(${f1(hx)},${f1(hy)}) rotate(${f1(this.m.neck * 0.5 + Math.sin(t * 1.7) * 3)})`);
    this._headPos = [hx, hy];
    if (!this._headBuilt) {
      this._headBuilt = true;
      this.headEl.setAttribute('d', `M${-hl * 0.6},${hh * 0.3} C${-hl * 0.6},${-hh * 0.7} ${hl * 0.4},${-hh * 0.8} ${hl * 0.55},${-hh * 0.05} C${hl * 0.5},${hh * 0.4} ${-hl * 0.1},${hh * 0.55} ${-hl * 0.6},${hh * 0.3} Z`);
      this.beakEl.setAttribute('d', `M${hl * 0.45},${-hh * 0.25} Q${hl * 1.2},${-hh * 0.2} ${hl * 1.25},${hh * 0.35} Q${hl * 0.9},${hh * 0.15} ${hl * 0.45},${hh * 0.2} Z`);
      this.eyeEl.setAttribute('cx', hl * 0.15); this.eyeEl.setAttribute('cy', -hh * 0.15);
      if (this.crownEl) this.crownEl.setAttribute('d', `M${-hl * 0.3},${-hh * 0.55} l3,-12 l4,8 l4,-12 l4,12 l4,-8 l2,12 Z`);
    }
    this._place(0);
  }
  _place(dy) {
    const s = this.scale, st = this.stage;
    // on uneven ground (a World sets stage.groundAt), walking animals keep their feet on it
    const gy = this.groundY ?? (st.groundAt ? st.groundAt(this.x) : st.groundY);
    if (st.groundAt && this.kind !== 'bird' && this.groundY == null) this.y = gy;
    this.root.setAttribute('transform', `translate(${f1(this.x)},${f1(this.y)}) scale(${f1(s * this.facing * 100) / 100},${f1(s * 100) / 100})`);
    const air = clamp((gy - this.y) / 300, 0, 1);
    this.shadowEl.setAttribute('cx', f1(this.x)); this.shadowEl.setAttribute('cy', f1(gy + 2));
    this.shadowEl.setAttribute('rx', f1((this.kind === 'bird' ? this.spec.body[0] * 0.5 : this.spec.body[0] * 0.55) * s * (1 - air * 0.6)));
    this.shadowEl.setAttribute('ry', f1(7 * s * (1 - air * 0.6)));
    this.shadowEl.setAttribute('opacity', (0.25 * (1 - air * 0.8)).toFixed(2));
  }
  /** where a rider sits, in stage units */
  get seat() { const q = this._seat || [0, -100]; return { x: this.x + q[0] * this.scale * this.facing, y: this.y + q[1] * this.scale }; }
  get headPos() { const q = this._headPos || [0, -100]; return { x: this.x + q[0] * this.scale * this.facing, y: this.y + q[1] * this.scale }; }
  _carry() {
    const r = this.rider, p = this.seat;
    r.x = p.x; r.facing !== this.facing && r.face && (r._wantDir = this.facing, r.facing = this.facing);
    // the rider's seat (pelvis) sits on the saddle: their feet hang below it
    const B = r.B, hang = B ? (B.shin + B.footL * 0.28) * r.scale : 60;
    r.y = p.y + hang;
    r.motion.walk = 0;
  }
  destroy() {
    hooks.emit('animal:destroy', this);
    if (this.stage.animals) this.stage.animals.delete(this);
    if (this.rider) this.dismount();
    gsap.killTweensOf(this); gsap.killTweensOf(this.m);
    this.stage.actors = this.stage.actors.filter((a) => a !== this);
    this.root.remove(); this.shadowEl.remove();
  }
}

/* ───────────── baked loops: many animals, one canvas ───────────── */
const LOOP_FRAMES = { walk: 12, run: 10, graze: 16, stand: 12, fly: 10, glide: 8 };
const _bakes = new Map();
/** bake one cycle of an animal's action into frames (shared by every loop of that animal + action + size) */
function bakeLoop(stage, id, action, px) {
  const key = id + '|' + action + '|' + px;
  if (_bakes.has(key)) return _bakes.get(key);
  const S = ANIMALS[id], n = LOOP_FRAMES[action] || 12;
  const host = document.createElement('div'); host.style.cssText = 'position:absolute;left:-9999px;width:400px';
  document.body.appendChild(host);
  const hs = new stage.constructor(host, { width: 800, height: 600, groundY: 500, autoRun: false, boil: false, background: 'none', label: 'animal-bake', cull: false });
  const a = new Animal(hs, id, { x: 400, y: S.kind === 'bird' && (action === 'fly' || action === 'glide') ? 300 : 500, action });
  if (action === 'walk' || action === 'run') { a.action = action; a.speed = 0; }
  const k = px / 300, frames = [];
  const w = Math.ceil(420 * k), h = Math.ceil(420 * k);
  const period = action === 'fly' ? (2 * Math.PI) / (S.scale > 1 ? 5 : 9) : action === 'run' ? 1 / 2.6 : 1 / 1.4;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * (action === 'graze' || action === 'stand' ? 4 : period);
    if (action === 'walk' || action === 'run') { a.ph = (i / n) * 2 * Math.PI; a.speed = 0.0001; a.action = action; }
    a.update(t, 0);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, w / 2 - 400 * k, h - 500 * k - 10 * k);
    if (S.kind === 'bird' && a.y < 500) g.translate(0, 200);
    drawSvg(g, a.root);
    frames.push(c);
  }
  a.destroy(); hs.destroy(); host.remove();
  const rec = { frames, w, h, k, ay: h - 10 * k, mem: memory.register('animal loops', frames.length * w * h * 4, { free: () => { _bakes.delete(key); frames.forEach(freeCanvas); } }) };
  _bakes.set(key, rec);
  return rec;
}

/**
 * Many animals for the background, each a baked loop drawn with one drawImage a frame.
 * new AnimalLoops(stage, { layer: 'back' | 'front', px: 120 }), then add(id, { x, y, action, scale, speed, facing, wrap })
 */
export class AnimalLoops {
  constructor(stage, { layer = 'back', px = 140 } = {}) {
    this.stage = stage; this.px = px; this.items = [];
    this.canvas = document.createElement('canvas');
    Object.assign(this.canvas.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: layer === 'front' ? '3' : '0' });
    const host = stage.svg.parentNode; if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    layer === 'front' ? host.appendChild(this.canvas) : host.insertBefore(this.canvas, stage.svg);
    this.ctx = this.canvas.getContext('2d');
    this._off = stage.on('tick', ({ dt }) => this.frame(dt));
    this._mem = null;
  }
  add(id, { x = 0, y = this.stage.groundY, action = 'stand', scale = 1, speed = 0, facing = 1, wrap = true } = {}) {
    const S = ANIMALS[id]; if (!S) throw new Error('BhavaAnimals: unknown animal ' + id);
    const loop = bakeLoop(this.stage, id, action, Math.round(this.px * (S.scale || 1)));
    const it = { id, x, y, action, scale, speed, facing, wrap, loop, t: Math.random() * 10 };
    this.items.push(it);
    return it;
  }
  remove(it) { this.items = this.items.filter((x) => x !== it); }
  frame(dt) {
    const st = this.stage, c = this.canvas, r = st.svg.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2), W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; if (this._mem) this._mem.resize(); else this._mem = memory.track('animal loops', c, { owner: this, pinned: true }); }
    const g = this.ctx, V = st.view, kx = W / V.w, ky = H / V.h;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
    for (const it of this.items) {
      it.t += dt; it.x += it.speed * it.facing * dt;
      if (it.wrap && it.speed) { const span = Math.max(st.width, V.x + V.w) + 400; if (it.facing > 0 && it.x > span) it.x = -200; else if (it.facing < 0 && it.x < -200) it.x = span; }
      const L = it.loop, n = L.frames.length, fps = it.action === 'graze' || it.action === 'stand' ? 4 : 12;
      const fr = L.frames[Math.floor(it.t * fps) % n];
      const dw = L.w / L.k * it.scale, dh = L.h / L.k * it.scale;
      const sx = (it.x - V.x) * kx, sy = (it.y - V.y) * ky;
      if (sx < -dw * kx || sx > W + dw * kx) continue; // off screen
      g.save(); g.translate(sx, sy); g.scale(it.facing * kx, ky);
      g.drawImage(fr, -dw / 2, -L.ay / L.k * it.scale, dw, dh);
      g.restore();
    }
  }
  destroy() { this._off?.(); this.canvas.remove(); this._mem && this._mem.release(); freeCanvas(this.canvas); this.items = []; }
}
