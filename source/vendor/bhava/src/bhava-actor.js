/*!
 * Bhava Actor 0.4 — smooth, turnable, game-ready characters.
 *
 *   const arena = new Arena(stage);
 *   const rama  = arena.add('rama', { x: 200, team: 'hero' });
 *   arena.bindKeys(rama);                 // ← → move, ↑/Space jump, J attack, K dodge
 *   const t = arena.add('tataka', { x: 900, team: 'rakshasa', brain: 'enemy' });
 *
 * What's different from Figure (bhava-figure.js):
 *  - 2.5D skeleton: every joint has depth, the body and the head each have a yaw angle,
 *    so characters turn smoothly through ¾ and profile to their back. Parts are drawn
 *    back to front by depth every frame, so the far arm goes behind the body by itself.
 *  - Every pose channel is a critically damped spring: interrupting any action mid-way
 *    never pops, which is what fast game input needs.
 *  - Procedural locomotion: idle → walk → run blended by real speed, with the stance foot
 *    locked to the ground (no foot sliding), arm swing, bounce and lean.
 *  - Two-bone IK for legs (foot planting) and hands (reach).
 *  - Game controller: acceleration, coyote time, jump buffering, gravity, landing squash.
 *  - Action clips (shoot, slash, smash, punch, claw, cast, gestures) with hit windows,
 *    events, upper-body masking (attack while running), dodge rolls, hurt and KO.
 *  - Drawn live with Canvas 2D on one shared canvas (no SVG DOM churn), at a fixed
 *    120 Hz simulation step for consistent feel on any display.
 * Emotions (rasas, mixes, personalities, emotes, speech) work exactly as before.
 */
import { PRESETS, NEUTRAL, resolveEmotion, blendTarget, clamp, lerp, Chain, drawMark, faceExtra, almondEye, bowBrow, scleraColor } from './bhava.js';
import { resolveSpec, CHARACTERS, defineCharacter } from './bhava-figure.js';
import { frame } from './bhava-frame.js';
import { hooks } from './bhava-addons.js';
import { quality } from './bhava-quality.js';
import { memory, freeCanvas } from './bhava-memory.js';

/* A chibi heroine in the spirit of hand-drawn picture books: big head, big white eyes,
   saree with a veil over her head that catches the wind. */
defineCharacter('tara', {
  name: 'Tara', body: { base: 'chibi', headR: 36, torso: 58, thigh: 26, shin: 22, shoulderW: 40, chestW: 36, waistW: 34, hipW: 40, upperArm: 30, foreArm: 27, armW: 10 },
  palette: { skin: '#b8724c', skinShade: '#9a5a3a', hair: '#1e1615', lips: '#7d2b2b', cheek: '#e8707a', lower: '#e8692a', lowerTrim: '#2f7f86', upper: '#2f9fa0', upperTrim: '#e8692a', drape: '#ef6a24', drapeTrim: '#f2a33a', metal: '#4fb3c6', gem: '#f4f1ea', sclera: '#ffffff', iris: '#1a1210' },
  parts: { hairFront: 'parted', hairBack: 'none', eyes: 'button', faceMark: 'bindi', upper: 'blouse', lower: 'saree', drape: 'veil' },
  jewellery: ['earrings', 'nosering', 'bangles'],
  angles: { home: 32, move: 62, turn: 1.1 },
  personality: { expressiveness: 1.25, tempo: 1.05, energy: 1.1, mood: 'shanta', moodIntensity: 0.35, hitReaction: 'bhayanaka' },
});

const R = Math.PI / 180;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrapDeg = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const STEP = 1 / 120;

/* ───────────────────────── small vector helpers (local space: a = side, y = down, f = forward) ───────────────────────── */
const v3 = (a, y, f) => [a, y, f];
const vadd = (p, q) => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];
const vsub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const vmul = (p, k) => [p[0] * k, p[1] * k, p[2] * k];
const vdot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const vlen = (p) => Math.hypot(p[0], p[1], p[2]);
const vnorm = (p) => { const l = vlen(p) || 1; return [p[0] / l, p[1] / l, p[2] / l]; };
const vlerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
/** limb direction from forward swing (pitch) and outward raise (roll); side = -1 | 1 */
function limbDir(pitch, roll, side) {
  const p = pitch * R, r = roll * R;
  return [side * Math.cos(p) * Math.sin(r), Math.cos(p) * Math.cos(r), Math.sin(p)];
}
/** rotate unit d toward pole by angle (deg) */
function bendToward(d, pole, angle) {
  let pp = vsub(pole, vmul(d, vdot(d, pole)));
  const l = vlen(pp);
  if (l < 1e-4) pp = [0, 0, 1]; else pp = vmul(pp, 1 / l);
  const a = angle * R;
  return vadd(vmul(d, Math.cos(a)), vmul(pp, Math.sin(a)));
}
/** analytic two-bone IK: returns [joint, end] from root S toward target T */
function ik2(S, T, L1, L2, pole) {
  const D = vsub(T, S);
  const dist = clamp(vlen(D), Math.abs(L1 - L2) + 0.01, L1 + L2 - 0.01);
  const u = vnorm(D);
  const a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  let pp = vsub(pole, vmul(u, vdot(pole, u)));
  pp = vlen(pp) < 1e-4 ? [0, 0, 1] : vnorm(pp);
  return [vadd(vadd(S, vmul(u, a)), vmul(pp, h)), vadd(S, vmul(u, dist))];
}

/* ───────────────────────── pose channels (every one is a spring) ───────────────────────── */
const CH = {
  yaw: 6.5, headYaw: 16, headPitch: 9, headTilt: 9, lean: 10, tilt: 9, crouch: 14, shrug: 12, spin: 18,
  aPitL: 16, aRollL: 16, elbL: 18, aPitR: 16, aRollR: 16, elbR: 18,
  lPitL: 16, lRollL: 14, kneL: 18, lPitR: 16, lRollR: 14, kneR: 18,
  legIK: 12, bowDraw: 14, reachW: 10, upper: 14,
};
const REST = {
  yaw: 55, headYaw: 0, headPitch: 0, headTilt: 0, lean: 0, tilt: 0, crouch: 0, shrug: 0, spin: 0,
  aPitL: 4, aRollL: 9, elbL: 14, aPitR: 4, aRollR: 9, elbR: 14,
  lPitL: 0, lRollL: 4, kneL: 0, lPitR: 0, lRollR: 4, kneR: 0,
  legIK: 1, bowDraw: 0, reachW: 0, upper: 0,
};
const UPPER_KEYS = ['aPitL', 'aRollL', 'elbL', 'aPitR', 'aRollR', 'elbR', 'lean', 'headPitch', 'shrug'];

/* ───────────────────────── action clips: keyframes feed spring targets ───────────────────────── */
// keys: [t (0..1), {channel: value}] ; events: [{ t, type, box? }] ; upper: legs keep walking
export const CLIPS = {
  shoot: { dur: 0.72, upper: true, aim: true, keys: [
    [0, {}],
    [0.22, { aPitR: 90, aRollR: 4, elbR: 4, aPitL: 84, aRollL: 2, elbL: 158, bowDraw: 0.15, lean: -3 }],
    [0.68, { aPitR: 90, elbR: 2, aPitL: 86, elbL: 160, bowDraw: 1, lean: -5 }],
    [0.74, { bowDraw: 0, aPitL: 70, elbL: 60, lean: -1 }],
    [1, {}],
  ], events: [{ t: 0.69, type: 'release' }] },
  slash: { dur: 0.52, upper: true, keys: [
    [0, {}], [0.3, { aPitR: 165, aRollR: 14, elbR: 70, aPitL: 40, elbL: 30, lean: -7, shrug: 3 }],
    [0.46, { aPitR: 35, aRollR: 6, elbR: 8, aPitL: -20, lean: 12 }], [1, {}],
  ], events: [{ t: 0.33, type: 'hit', until: 0.5, box: { fx: 46, y: 150, w: 96, h: 130 }, dmg: 14, knock: 330 }] },
  smash: { dur: 0.78, upper: false, keys: [
    [0, {}], [0.38, { aPitR: 195, aRollR: 10, elbR: 50, aPitL: 150, aRollL: 20, elbL: 60, lean: -12, crouch: 0.15, kneL: 10, kneR: 10 }],
    [0.55, { aPitR: 60, elbR: 10, aPitL: 40, elbL: 20, lean: 18, crouch: 0.45, lPitR: 30, kneR: 40, lPitL: -18 }], [1, {}],
  ], events: [{ t: 0.47, type: 'hit', until: 0.62, box: { fx: 60, y: 90, w: 120, h: 110 }, dmg: 22, knock: 460, shake: 7 }] },
  punch: { dur: 0.36, upper: true, keys: [
    [0, {}], [0.25, { aPitR: 20, elbR: 120, lean: -4 }], [0.45, { aPitR: 88, elbR: 2, lean: 9, aPitL: 30, elbL: 110 }], [1, {}],
  ], events: [{ t: 0.38, type: 'hit', until: 0.58, box: { fx: 46, y: 175, w: 70, h: 60 }, dmg: 9, knock: 220 }] },
  claw: { dur: 0.7, upper: false, keys: [
    [0, {}], [0.35, { aPitR: 170, aRollR: 25, elbR: 50, aPitL: 160, aRollL: 25, elbL: 50, lean: -10, crouch: 0.1 }],
    [0.52, { aPitR: 40, aRollR: 10, elbR: 10, aPitL: 55, aRollL: 10, elbL: 15, lean: 16, crouch: 0.3, lPitR: 25, kneR: 30 }], [1, {}],
  ], events: [{ t: 0.45, type: 'hit', until: 0.6, box: { fx: 70, y: 150, w: 130, h: 170 }, dmg: 18, knock: 420, shake: 5 }] },
  cast: { dur: 0.8, upper: true, keys: [
    [0, {}], [0.35, { aPitR: 120, elbR: 70, aPitL: 120, elbL: 70, lean: -6, headPitch: -6 }],
    [0.55, { aPitR: 88, elbR: 6, aPitL: 86, elbL: 8, lean: 6 }], [1, {}],
  ], events: [{ t: 0.55, type: 'cast' }] },
  wave: { dur: 1.3, upper: true, keys: [
    [0, {}], [0.15, { aRollR: 150, aPitR: 10, elbR: 30 }], [0.3, { aRollR: 150, elbR: 65 }], [0.45, { aRollR: 150, elbR: 20 }],
    [0.6, { aRollR: 150, elbR: 65 }], [0.75, { aRollR: 150, elbR: 25 }], [1, {}],
  ] },
  bless: { dur: 1.4, upper: true, keys: [[0, {}], [0.2, { aPitR: 40, aRollR: 15, elbR: 125, headPitch: 4 }], [0.8, { aPitR: 40, aRollR: 15, elbR: 125, headPitch: 4 }], [1, {}]] },
  namaste: { dur: 1.4, upper: true, keys: [[0, {}], [0.2, { aPitR: 30, aRollR: 8, elbR: 120, aPitL: 30, aRollL: 8, elbL: 120, headPitch: 8, lean: 4 }], [0.8, { aPitR: 30, elbR: 120, aPitL: 30, elbL: 120, headPitch: 8, lean: 4 }], [1, {}]] },
  taunt: { dur: 1.1, upper: false, keys: [[0, {}], [0.25, { aRollR: 70, aRollL: 70, elbR: 40, elbL: 40, lean: -10, headPitch: -8, crouch: 0.1 }], [0.7, { aRollR: 80, aRollL: 80, elbR: 30, elbL: 30, lean: -12, headPitch: -10 }], [1, {}]] },
  shrug: { dur: 0.9, upper: true, keys: [[0, {}], [0.3, { shrug: 7, aRollR: 34, aRollL: 34, elbR: 80, elbL: 80, headTilt: 9 }], [0.7, { shrug: 7, aRollR: 34, aRollL: 34, elbR: 80, elbL: 80, headTilt: 9 }], [1, {}]] },
  nod: { dur: 0.7, upper: true, keys: [[0, {}], [0.25, { headPitch: 12 }], [0.45, { headPitch: -3 }], [0.65, { headPitch: 10 }], [1, {}]] },
  hurt: { dur: 0.38, upper: false, keys: [[0, {}], [0.2, { lean: -18, headPitch: -14, aRollR: 40, aRollL: 40, aPitR: 40, aPitL: 40, elbR: 50, elbL: 50, crouch: 0.15 }], [1, {}]] },
};
export function defineClip(name, clip) { CLIPS[name] = clip; }
function sampleClip(clip, t) {
  const k = clip.keys;
  let i = 0;
  while (i < k.length - 2 && t > k[i + 1][0]) i++;
  const [t0, a] = k[i], [t1, b] = k[i + 1];
  const u = sstep(0, 1, (t - t0) / Math.max(1e-4, t1 - t0));
  const out = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    const va = key in a ? a[key] : null, vb = key in b ? b[key] : null;
    out[key] = va == null ? vb : vb == null ? va : lerp(va, vb, u);
    out[key + '__w'] = va == null ? u : vb == null ? 1 - u : 1;
  }
  return out;
}

/* ───────────────────────── canvas helpers ───────────────────────── */
function capsulePath(ctx, ax, ay, bx, by, w1, w2) {
  const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-3, nx = -dy / L, ny = dx / L;
  const r1 = w1 / 2, r2 = w2 / 2, ang = Math.atan2(dy, dx);
  ctx.moveTo(ax + nx * r1, ay + ny * r1);
  ctx.lineTo(bx + nx * r2, by + ny * r2);
  ctx.arc(bx, by, r2, ang + Math.PI / 2, ang - Math.PI / 2, true);
  ctx.lineTo(ax - nx * r1, ay - ny * r1);
  ctx.arc(ax, ay, r1, ang - Math.PI / 2, ang + Math.PI / 2, true);
  ctx.closePath();
}

/** one smooth tapered outline through several joints (no seams at elbows/knees) */
function limbPath(ctx, pts, ws) {
  const n = pts.length, L = [], Rr = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const d = Math.hypot(nx, ny) || 1; nx /= d; ny /= d;
    const r = ws[i] / 2;
    L.push([pts[i][0] + nx * r, pts[i][1] + ny * r]); Rr.push([pts[i][0] - nx * r, pts[i][1] - ny * r]);
  }
  const d0 = [pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]], l0 = Math.hypot(d0[0], d0[1]) || 1;
  const d1 = [pts[n - 1][0] - pts[n - 2][0], pts[n - 1][1] - pts[n - 2][1]], l1 = Math.hypot(d1[0], d1[1]) || 1;
  const capS = [pts[0][0] + (d0[0] / l0) * ws[0] * 0.45, pts[0][1] + (d0[1] / l0) * ws[0] * 0.45];
  const capE = [pts[n - 1][0] + (d1[0] / l1) * ws[n - 1] * 0.45, pts[n - 1][1] + (d1[1] / l1) * ws[n - 1] * 0.45];
  smoothPath(ctx, [...L, capE, ...Rr.reverse(), capS]);
}
function smoothPath(ctx, pts, closed = true) {
  const n = pts.length; if (n < 2) return;
  const g = (i) => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
  ctx.moveTo(pts[0][0], pts[0][1]);
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
    ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
  }
  if (closed) ctx.closePath();
}
function ribbonPts(pts, w0, w1, wave = 0, ph = 0) {
  const L = [], Rr = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const d = Math.hypot(nx, ny) || 1; nx /= d; ny /= d;
    const w = lerp(w0, w1, i / Math.max(1, n - 1)) / 2, wv = wave ? Math.sin(i * 1.3 + ph) * wave * (i / n) : 0;
    L.push([pts[i][0] + nx * (w + wv), pts[i][1] + ny * (w + wv)]); Rr.push([pts[i][0] - nx * (w - wv), pts[i][1] - ny * (w - wv)]);
  }
  return [...L, ...Rr.reverse()];
}
let _hatchC = null;
function hatch(ctx) {
  if (!_hatchC) { _hatchC = document.createElement('canvas'); _hatchC.width = _hatchC.height = 6; const g = _hatchC.getContext('2d'); g.strokeStyle = 'rgba(40,20,10,0.16)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 6); g.stroke(); }
  const p = ctx.createPattern(_hatchC, 'repeat'); p.setTransform(new DOMMatrix().rotate(35)); return p;
}
function mixHex(a, b, t) {
  if (!t) return a;
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const c = [16, 8, 0].map((s) => Math.round(lerp((pa >> s) & 255, (pb >> s) & 255, t)));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/* ───────────────────────── Actor ───────────────────────── */

let AID = 0;
export class Actor {
  constructor(arena, spec, opts = {}) {
    const S = (this.spec = resolveSpec(spec));
    this.id = ++AID;
    this.arena = arena;
    this.name = S.name;
    this.B = S.body; this.pal = S.palette; this.parts = S.parts; this.jew = new Set(S.jewellery);
    this.scale = opts.scale ?? S.scale ?? 0.9;
    this.x = opts.x ?? 300; this.lane = opts.lane ?? 0;
    this.yOff = 0; this.vx = 0; this.vy = 0; this.grounded = true;
    this.facing = opts.facing ?? 1;
    this.team = opts.team ?? 'neutral';
    this.maxHp = opts.hp ?? Math.round(60 + this.B.torso * 0.6 + (this.B.shoulderW - 40));
    this.hp = this.maxHp;
    this.walkSpeed = opts.walkSpeed ?? 110; this.runSpeed = opts.runSpeed ?? (this.B.torso > 75 ? 190 : 250);
    this.jumpV = opts.jumpV ?? 760;
    const rawSpec = typeof spec === 'string' ? CHARACTERS[spec] : spec;
    const ang = { home: 50, move: 78, turn: 1.35, ...(rawSpec && rawSpec.angles), ...(opts.angles || {}) };
    this.homeYaw = ang.home; this.moveYaw = ang.move; this.turnK = ang.turn;
    this.idleYaw = this.homeYaw;
    this.z = opts.z ?? 0; this.vz = 0;      // depth: 0 = nearest lane, larger = farther from the camera
    this._bodyYawT = (opts.facing ?? 1) * this.homeYaw; this._yawDelay = 0; this._turnBlinked = true;
    this.yawLock = null;
    const P = { expressiveness: 1, tempo: 1, energy: 1, mood: null, moodIntensity: 0.4, settle: 2.6, hitReaction: 'bhayanaka', ...S.personality, ...(opts.personality || {}) };
    this.personality = P;
    this.ctrl = { left: 0, right: 0, up: 0, down: 0, walk: false, jump: false, attack: false, dodge: false, special: false };
    this.brain = opts.brain ?? null;
    this.target = null;

    // pose springs
    this.p = { ...REST }; this.v = {}; this.t = { ...REST };
    for (const k in CH) this.v[k] = 0;
    this.p.yaw = this.t.yaw = this.facing * this.idleYaw;
    this.sq = 0; this.sqV = 0;
    // face/body emotion params (springs too)
    this.fp = { ...NEUTRAL }; this.fv = {}; this.ft = { ...NEUTRAL };
    for (const k in NEUTRAL) this.fv[k] = 0;
    this.emoW = {};
    if (P.mood) this.feel(P.mood, P.moodIntensity);
    // gait
    this.phase = Math.random(); this.gw = 0; this.feet = [[-this.B.hipW * 0.28, 0, 0], [this.B.hipW * 0.28, 0, 0]];
    // actions
    this.state = 'idle'; this.clip = null; this.clipT = 0; this.clipName = null; this.firedEvents = new Set(); this.hitDone = new Set();
    this.stateT = 0; this.coyote = 0; this.jumpBuf = 0; this.invuln = 0; this.flash = 0; this.cooldown = 0;
    this.weapon = this.parts.propR === 'bow' ? 'bow' : this.parts.propR === 'sword' ? 'sword' : this.parts.propR === 'mace' ? 'mace' : this.parts.propR === 'staff' ? 'staff' : (this.B.torso > 75 || this.parts.mouthExtra === 'fangs') ? 'claws' : 'fists';
    this.attackClip = { bow: 'shoot', sword: 'slash', mace: 'smash', staff: 'cast', claws: 'claw', fists: 'punch' }[this.weapon];
    // looks
    this.blink = 0; this.nextBlink = 1 + Math.random() * 3; this.gaze = [0, 0]; this.talk = 0;
    this.boil = 0; this.seed = Math.random() * 1000; this.time = 0;
    this.emote = null; this.emoteT = 0; this.sayText = null; this.sayT = 0;
    this.chains = [];
    this._buildChains();
    this.lookAtPt = null;
  }

  /* ── public API (all interruptible) ── */
  move(dir, walk = false) { this.ctrl.left = dir < 0 ? 1 : 0; this.ctrl.right = dir > 0 ? 1 : 0; this.ctrl.walk = walk; return this; }
  stop() { this.ctrl.left = this.ctrl.right = this.ctrl.up = this.ctrl.down = 0; return this; }
  jump() { this.ctrl.jump = true; return this; }
  attack() { this.ctrl.attack = true; return this; }
  dodge() { this.ctrl.dodge = true; return this; }
  play(name) { if (CLIPS[name]) this._startClip(name); return this; }
  /** turn to a yaw in degrees (0 = facing camera, 90 = screen right, ±180 = back). null releases it. */
  turnTo(deg) { this.yawLock = deg; return this; }
  lookAt(pt) { this.lookAtPt = pt; return this; }

  feel(name, intensity = 1) { const k = resolveEmotion(name); this.emoW = k === 'neutral' ? {} : { [k]: clamp(intensity * this.personality.expressiveness, 0, 1.3) }; this._emoTarget(); this._settle = 0; return this; }
  mix(weights) { this.emoW = {}; for (const k in weights) this.emoW[resolveEmotion(k)] = clamp(weights[k] * this.personality.expressiveness, 0, 1.3); this._emoTarget(); return this; }
  react(name, intensity = 1) {
    const k = resolveEmotion(name), p = PRESETS[k];
    this.feel(k, intensity);
    this.sqV += (p.params.squash ?? 0) <= 0 ? -3 : 2.5; // anticipation kick; the spring overshoots back
    if (p.emote && intensity * this.personality.expressiveness > 0.35) { this.emote = p.emote; this.emoteT = 0; }
    this.blink = 0.12;
    this._settle = this.time + this.personality.settle / this.personality.tempo;
    this.arena?.emit('react', { actor: this, emotion: k, intensity });
    return this;
  }
  say(text, seconds = 2.4) { this.sayText = text; this.sayT = 0; this.sayDur = seconds; return this; }
  get alive() { return this.hp > 0; }
  get height() { const B = this.B; return (B.thigh + B.shin + B.torso + B.neck + B.headR * B.headH * 2.1) * this.es; }
  /** effective scale after perspective (farther = smaller) */
  get es() { return this.scale * (1 - this.z * 0.0017); }
  /** screen y of the feet (farther = higher on the paper) */
  get baseY() { return this.arena.groundY + this.lane - this.z * 0.42; }
  /** move toward (+1 = away from the camera, -1 = toward it) */
  moveDepth(dir) { this.ctrl.up = dir > 0 ? 1 : 0; this.ctrl.down = dir < 0 ? 1 : 0; return this; }

  _emoTarget() {
    const { out } = blendTarget(this.emoW);
    this.ft = out;
  }

  _startClip(name) {
    if (this.state === 'down' || this.state === 'dodge') return false;
    const c = CLIPS[name];
    this.clip = c; this.clipName = name; this.clipT = 0; this.firedEvents.clear(); this.hitDone.clear();
    if (!c.upper || !this.grounded) this.state = 'action';
    return true;
  }

  takeHit({ from, dmg = 10, knock = 300, dir } = {}) {
    if (this.invuln > 0 || this.state === 'down') return false;
    const d = dir ?? (from ? Math.sign(this.x - from.x) || 1 : -this.facing);
    this.hp = Math.max(0, this.hp - dmg);
    this.vx = d * knock; if (this.grounded) { this.vy = -knock * 0.35; this.grounded = false; }
    this.flash = 1;
    this.invuln = 0.25;
    this.facing = -d; // turn toward the hit
    if (this.hp <= 0) {
      this.state = 'down'; this.stateT = 0; this.clip = null;
      this.react('karuna', 1);
      this.arena?.emit('ko', { actor: this, by: from });
    } else {
      this.clip = CLIPS.hurt; this.clipName = 'hurt'; this.clipT = 0; this.state = 'action'; this.firedEvents.clear();
      this.react(this.personality.hitReaction, Math.min(1, 0.5 + dmg / 25));
    }
    return true;
  }

  /* ── chains for cloth, hair, tails ── */
  _buildChains() {
    const P = this.parts, B = this.B;
    const mk = (n, seg, drag = 0.6) => { const c = new Chain(n, seg, 0, 0); c.ready = false; c.drag = drag; this.chains.push(c); return c; };
    this.ch = {};
    if (P.drape === 'angavastram') this.ch.anga = [mk(8, B.torso * 0.12), mk(8, B.torso * 0.12)];
    if (P.drape === 'pallu') this.ch.pallu = mk(10, B.torso * 0.13, 0.5);
    if (P.drape === 'shawl') this.ch.shawl = mk(6, B.torso * 0.12);
    if (P.drape === 'cape') this.ch.cape = mk(9, B.torso * 0.15, 0.45);
    if (P.drape === 'sash') this.ch.sash = mk(6, B.torso * 0.12);
    if (P.drape === 'veil') this.ch.veil = mk(9, B.headR * 0.42, 0.5);
    if (P.lower === 'dhoti' || P.lower === 'loincloth') this.ch.pleat = mk(5, B.thigh * 0.17, 0.7);
    if (P.hairBack === 'long') this.ch.hair = [-30, -10, 10, 30].map(() => mk(8, B.headR * 0.5, 0.55));
    if (P.hairBack === 'wild') this.ch.hair = Array.from({ length: 9 }, () => mk(8, B.headR * 0.55 * (0.85 + Math.random() * 0.35), 0.5));
    if (P.hairBack === 'braid') this.ch.braid = mk(9, B.headR * 0.5, 0.55);
  }
  _step(c, ax, ay, dt, { gravity = 900, push = 0, wind = 1, damping = 0.93 } = {}) {
    if (!c.ready) { c.reset(ax, ay); c.ready = true; }
    const st = this.arena.stage, t = st.time;
    c.step(ax, ay, dt, (i) => (st.wind + st.noise(t * 0.8 + i * 0.15, this.seed + i) * st.wind * 1.6) * 30 * wind + push, gravity, damping);
  }

  /* ───────────── simulation (fixed 120 Hz) ───────────── */
  step(h) {
    const c = this.ctrl, P = this.personality, B = this.B;
    this.time += h; this.stateT += h;
    if (this.invuln > 0) this.invuln -= h;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - h * 4);
    if (this.cooldown > 0) this.cooldown -= h;
    if (this.brain) this.brain(this, h);

    const busy = this.state === 'action' || this.state === 'dodge' || this.state === 'down';
    const canMove = !busy || (this.clip && this.clip.upper && this.state !== 'action');
    // horizontal control
    let want = 0;
    if (canMove && this.alive) want = (c.right - c.left) * (c.walk ? this.walkSpeed : this.runSpeed) * (this.clip && this.clip.aim ? 0.45 : 1);
    const acc = this.grounded ? (want ? 2200 : 2600) : 1300;
    if (this.state === 'dodge') { /* momentum only */ }
    else if (this.state === 'down' || (this.state === 'action' && this.clipName === 'hurt')) this.vx *= Math.pow(this.grounded ? 0.02 : 0.5, h);
    else { const d = want - this.vx; this.vx += clamp(d, -acc * h, acc * h); }
    if (want && !(this.clip && this.clip.aim)) this.facing = Math.sign(want);
    // depth (toward / away from the camera)
    let wantZ = 0;
    if (canMove && this.alive && this.arena.depth) wantZ = (c.up - c.down) * (c.walk ? this.walkSpeed : this.runSpeed) * 0.62;
    if (this.state === 'down' || this.state === 'dodge') this.vz *= Math.pow(0.02, h);
    else { const dz = wantZ - this.vz; this.vz += clamp(dz, -acc * 0.8 * h, acc * 0.8 * h); }
    this.z = clamp(this.z + this.vz * h, 0, this.arena.zMax || 0);
    if (this.z <= 0 || this.z >= (this.arena.zMax || 0)) this.vz = 0;
    // jump with buffer + coyote time
    if (c.jump) { this.jumpBuf = 0.12; c.jump = false; }
    if (this.grounded) this.coyote = 0.1; else this.coyote -= h;
    this.jumpBuf -= h;
    if (this.jumpBuf > 0 && this.coyote > 0 && this.alive && this.state !== 'down' && this.state !== 'dodge' && (!this.clip || this.clip.upper)) {
      this.vy = -this.jumpV; this.grounded = false; this.jumpBuf = 0; this.coyote = 0; this.sqV -= 5;
      if (this.state === 'action') { this.state = 'idle'; this.clip = null; }
    }
    // attack / dodge
    if (c.attack) { c.attack = false; if (this.alive && !this.clip && this.state !== 'dodge' && this.state !== 'down' && this.cooldown <= 0) { this._startClip(this.attackClip); this.cooldown = 0.12; } }
    if (c.dodge) { c.dodge = false; if (this.alive && this.state !== 'down' && this.state !== 'dodge' && this.grounded) { this.state = 'dodge'; this.stateT = 0; this.clip = null; this.vx = this.facing * 560; this.invuln = 0.38; this.arena?.dust(this.x, this); } }
    if (this.state === 'dodge') { this.vx *= Math.pow(0.18, h); if (this.stateT > 0.42) { this.state = 'idle'; } }
    // physics
    if (!this.grounded) {
      this.vy += 2300 * h; this.yOff += this.vy * h;
      if (this.yOff >= 0) { this.yOff = 0; const impact = this.vy; this.vy = 0; this.grounded = true; this.sqV += clamp(impact / 180, 1, 6); this.v.crouch += clamp(impact / 250, 1, 5); if (impact > 400) this.arena?.dust(this.x, this); }
    }
    this.x += this.vx * h;
    const W = this.arena.stage.width;
    if (this.x < 40) { this.x = 40; this.vx = Math.max(0, this.vx); } else if (this.x > W - 40) { this.x = W - 40; this.vx = Math.min(0, this.vx); }
    if (this.state === 'down' && this.stateT > 2.4 && this.team !== 'hero' && !this._gone) { this._gone = true; this.arena?.emit('gone', { actor: this }); }

    // clip time + events
    if (this.clip) {
      this.clipT += (h / this.clip.dur) * (this.clipName === 'hurt' ? 1 : P.tempo);
      for (const e of this.clip.events || []) {
        if (this.clipT >= e.t && !this.firedEvents.has(e)) { this.firedEvents.add(e); this.arena?.clipEvent(this, e); }
        if (e.type === 'hit' && this.clipT >= e.t && this.clipT <= e.until) this.arena?.hitCheck(this, e);
      }
      if (this.clipT >= 1) { this.clip = null; this.clipName = null; if (this.state === 'action') this.state = 'idle'; }
    }

    this._targets(h);
    // springs
    for (const k in CH) {
      const w = CH[k] * (k === 'yaw' ? P.tempo * this.turnK : 1);
      let x = this.p[k], v = this.v[k], tg = this.t[k];
      v += (w * w * (tg - x) - 2 * w * v) * h; x += v * h;
      this.p[k] = x; this.v[k] = v;
    }
    this.sqV += (-this.sq * 240 - this.sqV * 13) * h; this.sq += this.sqV * h;
    const fw = 9 * P.tempo;
    for (const k in this.fp) { let x = this.fp[k], v = this.fv[k]; v += (fw * fw * (this.ft[k] - x) - 2 * fw * v) * h; this.fp[k] = x + v * h; this.fv[k] = v; }
    // settle back to mood
    if (this._settle && this.time > this._settle) { this._settle = 0; if (P.mood) this.feel(P.mood, P.moodIntensity); else this.feel('neutral'); }
    // blink, talk, emote timers
    if (this.blink > 0) this.blink -= h; else if (this.time > this.nextBlink) { this.blink = 0.13; this.nextBlink = this.time + 2 + Math.random() * 3.5; }
    if (this.sayText) { this.sayT += h; this.talk = Math.max(0, Math.sin(this.sayT * 22)) * 0.6; if (this.sayT > this.sayDur) this.sayText = null; } else this.talk = 0;
    if (this.emote) { this.emoteT += h; if (this.emoteT > 1.6) this.emote = null; }
  }

  _targets(h) {
    const t = this.t, B = this.B, P = this.personality, fp = this.fp;
    Object.assign(t, REST);
    const speed = Math.hypot(this.vx, this.vz);
    const moving = speed > 12 && this.grounded;
    // yaw: profile while moving/acting, ¾ toward camera at rest
    const planar = Math.hypot(this.vx, this.vz);
    const movingAny = planar > 12 && this.grounded;
    let D;
    if (this.yawLock != null) D = this.yawLock;
    else if (this.clip || this.state === 'action' || this.state === 'dodge' || !this.grounded) D = this.facing * 86;
    else if (movingAny) {
      // walk direction decides the angle: toward the camera = front, away = back, sideways = the character's move angle
      const raw = Math.atan2(this.vx, -this.vz) / R, ar = Math.abs(raw), sg = Math.sign(raw) || this.facing;
      D = ar <= 90 ? raw * (this.moveYaw / 90) : sg * (this.moveYaw + ((ar - 90) * (180 - this.moveYaw)) / 90);
    } else D = this.facing * this.homeYaw;
    // body follows a beat after the head (turn choreography)
    const bigChange = Math.abs(wrapDeg(D - this._bodyYawT)) > 35;
    if (bigChange && this._yawDelay <= 0 && Math.abs(wrapDeg(D - this.p.yaw)) > 35) { this._yawDelay = 0.09 / this.turnK; this.sqV += 1.4; this._pendingYaw = D; }
    if (this._yawDelay > 0) { this._yawDelay -= h; if (this._yawDelay <= 0) this._bodyYawT = this._pendingYaw; }
    else this._bodyYawT = D;
    // choose the turning path: shortest way, but through the camera when it's a half turn
    let diff = wrapDeg(this._bodyYawT - this.p.yaw);
    if (Math.abs(diff) > 165) diff = -Math.sign(this.p.yaw || 1) * Math.abs(diff);
    t.yaw = this.p.yaw + diff;
    if (Math.abs(this.p.yaw) > 540) { const k = Math.round(this.p.yaw / 360) * 360; this.p.yaw -= k; t.yaw -= k; }
    // blink in the middle of a big turn, like animators do to hide it
    if (Math.abs(diff) > 80 && !this._turnBlinked) { this.blink = 0.12; this._turnBlinked = true; }
    if (Math.abs(diff) < 20) this._turnBlinked = false;
    this._headLead = wrapDeg(D - this.p.yaw);
    // locomotion
    const runK = sstep(this.walkSpeed * 0.9, this.runSpeed * 0.85, speed);
    this.gw = approach(this.gw, moving ? 1 : 0, 10, h);
    // motion in local axes: forward component drives the stride
    const yawR = this.p.yaw * R, vzc = -this.vz, fwd = this.vx * Math.sin(yawR) + vzc * Math.cos(yawR), side = this.vx * Math.cos(yawR) - vzc * Math.sin(yawR);
    const legLen = B.thigh + B.shin;
    const stepLen = lerp(legLen * 0.42, legLen * 0.85, runK);
    this.phase += (speed * h) / (2 * stepLen) * (fwd < -2 ? -1 : 1) * (moving ? 1 : 0);
    const sF = lerp(0.62, 0.36, runK), lift = lerp(0.1, 0.24, runK) * legLen;
    const dirA = speed > 1 ? side / speed : 0, dirF = speed > 1 ? Math.abs(fwd) / speed : 1;
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      let ph = (((this.phase + i * 0.5) % 1) + 1) % 1;
      let off, up = 0;
      if (ph < sF) off = sF * stepLen * (1 - (2 * ph) / sF);
      else { const u = (ph - sF) / (1 - sF); off = lerp(-sF * stepLen, sF * stepLen, sstep(0, 1, u)); up = Math.sin(Math.PI * u) * lift; }
      const restA = s * B.hipW * 0.3;
      const ga = this.gw, fOff = off * dirF * ga, aOff = off * dirA * ga * 0.5;
      this.feet[i] = [restA + aOff, -up * ga, fOff];
    }
    // arms swing opposite to legs; body lean and bounce
    const sw = this.gw * lerp(22, 55, runK), swing = Math.sin((this.phase) * Math.PI * 2);
    t.aPitL = 4 + swing * sw; t.aPitR = 4 - swing * sw;
    t.elbL = t.elbR = 14 + this.gw * lerp(10, 85, runK);
    t.lean = this.gw * lerp(3, 13, runK) + clamp((this.vx * this.facing - (this._lastVx || 0) * this.facing) / h * 0.004, -6, 8);
    this._lastVx = this.vx;
    this.bounce = this.gw * Math.abs(Math.cos(this.phase * Math.PI * 2)) * lerp(2.5, 7, runK);
    t.legIK = this.grounded ? 1 : 0;
    t.headPitch = -this.gw * runK * 4;

    // air pose
    if (!this.grounded && this.state !== 'down') {
      const rising = this.vy < 0;
      t.lPitL = rising ? 35 : 10; t.kneL = rising ? 70 : 25;
      t.lPitR = rising ? -10 : -5; t.kneR = rising ? 30 : 15;
      t.aRollL = t.aRollR = rising ? 40 : 60; t.aPitL = 30; t.aPitR = -10; t.elbL = t.elbR = 40;
      t.lean = rising ? 6 : -4;
    }
    // dodge roll: tuck and spin
    if (this.state === 'dodge') {
      const u = clamp(this.stateT / 0.42, 0, 1);
      t.spin = this.facing * 360 * sstep(0, 1, u);
      t.crouch = 0.7 * Math.sin(Math.PI * u); t.legIK = 0;
      t.lPitL = t.lPitR = 80; t.kneL = t.kneR = 130; t.aPitL = t.aPitR = 60; t.elbL = t.elbR = 110; t.lean = 25;
    } else if (Math.abs(this.p.spin) > 300) { this.p.spin -= Math.sign(this.p.spin) * 360; } // unwind after a roll
    // KO
    if (this.state === 'down') {
      t.spin = -this.facing * 88; t.legIK = 0; t.lPitL = 10; t.lPitR = -6; t.kneL = 20; t.kneR = 8;
      t.aRollL = t.aRollR = 70; t.elbL = t.elbR = 20; t.headTilt = 10;
    }

    // emotion layer (additive), stronger when idle
    const idle = this.state === 'idle' && !this.clip && this.grounded;
    const eW = idle ? 1 - this.gw * 0.6 : 0.3;
    t.lean += fp.lean * eW; t.shrug += (fp.shoulder) * eW; t.headTilt += fp.headTilt; t.headPitch += fp.headNod * 1.2;
    t.crouch += clamp(fp.squash * 3, -0.1, 0.4) * eW;
    if (idle) {
      t.aRollL += (fp.armL - NEUTRAL.armL) * (1 - this.gw); t.aRollR += (fp.armR - NEUTRAL.armR) * (1 - this.gw);
      t.elbL += (fp.elbowL - NEUTRAL.elbowL) * (1 - this.gw); t.elbR += (fp.elbowR - NEUTRAL.elbowR) * (1 - this.gw);
    }
    // weapons at rest
    if (idle && this.weapon === 'bow') { t.aPitR = 10; t.elbR = 25; }
    if (idle && this.weapon === 'mace') { t.aPitR = 30; t.elbR = 140; t.aRollR = 18; }
    if (idle && this.weapon === 'claws') { t.aPitL = t.aPitR = 12; t.elbL = t.elbR = 80; t.aRollL = t.aRollR = 40; t.crouch += 0.08; t.lean += 6; }

    // clip layer (masked for upper-body clips)
    if (this.clip) {
      const s = sampleClip(this.clip, clamp(this.clipT, 0, 1));
      for (const k in s) {
        if (k.endsWith('__w')) continue;
        if (this.clip.upper && this.state !== 'action' && !UPPER_KEYS.includes(k) && k !== 'bowDraw' && k !== 'headTilt') continue;
        const w = s[k + '__w'];
        t[k] = lerp(t[k], s[k], w);
      }
      if (this.clip.aim && this.aimDeg) { t.aPitR += this.aimDeg; t.aPitL += this.aimDeg; }
      if (!this.clip.upper || this.state === 'action') t.legIK = this.grounded && this.clipName !== 'smash' && this.clipName !== 'claw' ? t.legIK : 0;
    }
    // head looks at its target (within limits)
    const lp = this.lookAtPt || (this.target && this.target.alive ? { x: this.target.x, y: this.target.screenHeadY } : null);
    t.headYaw = clamp(this._headLead || 0, -75, 75);
    if (Math.abs(this._headLead || 0) > 25) this.gaze[0] = clamp(Math.sign(this._headLead) * 3 * Math.cos(this.p.yaw * R), -3, 3);
    if (lp) {
      const dx = lp.x - this.x;
      const want = Math.abs(dx) < 20 ? 0 : Math.sign(dx) * 90;
      t.headYaw = clamp(wrapDeg(want - this.p.yaw), -60, 60) * 0.8;
      this.gaze[0] = clamp(dx / 200, -1, 1) * 3; this.gaze[1] = clamp((lp.y - this.screenHeadY) / 200, -1, 1) * 2;
    } else { this.gaze[0] *= 0.95; this.gaze[1] *= 0.95; }
  }

  get screenHeadY() { return this.baseY + this.yOff - this.height * 0.88; }

  /* ───────────── skeleton (computed once per rendered frame) ───────────── */
  skeleton() {
    const B = this.B, p = this.p, yaw = p.yaw * R, cy = Math.cos(yaw), sy = Math.sin(yaw);
    const lean = p.lean * R, cl = Math.cos(lean), sl = Math.sin(lean), tilt = p.tilt * R, ct = Math.cos(tilt), st = Math.sin(tilt);
    const legLen = B.thigh + B.shin;
    const hipH = (legLen * 0.985 + B.footL * 0.28) * (1 - clamp(p.crouch, -0.1, 0.8) * 0.4) - this.bounce;
    const Pv = [0, -hipH, 0];
    const spine = (v) => { // rotate an upper-body offset (relative to pelvis) by lean + tilt
      let [a, y, f] = v;
      const y1 = y * cl + f * sl, f1 = f * cl - y * sl; y = y1; f = f1;
      const a1 = a * ct - y * st, y2 = a * st + y * ct;
      return [a1, y2, f];
    };
    const up = (o) => vadd(Pv, spine(o));
    const J = { P: Pv, cy, sy, yaw: p.yaw, Hj: [], K: [], A: [], S: [], E: [], W: [], Hd: [], fd: [] };
    // legs: blend FK pose with IK to planted feet
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, Hj = vadd(Pv, [s * B.hipW * 0.28, 0, 0]);
      const pit = i ? p.lPitR : p.lPitL, rol = i ? p.lRollR : p.lRollL, kne = i ? p.kneR : p.kneL;
      const d1 = limbDir(pit, rol, s), Kf = vadd(Hj, vmul(d1, B.thigh)), d2 = bendToward(d1, [0, 0, -1], kne), Af = vadd(Kf, vmul(d2, B.shin));
      let K = Kf, A = Af;
      if (p.legIK > 0.01) {
        const ft = this.feet[i], T = [ft[0], ft[1] - B.footL * 0.28, ft[2]];
        const [Ki, Ai] = ik2(Hj, T, B.thigh, B.shin, [s * 0.15, 0, 1]);
        const w = clamp(p.legIK, 0, 1);
        K = vlerp(Kf, Ki, w); A = vlerp(Af, Ai, w);
      }
      J.Hj.push(Hj); J.K.push(K); J.A.push(A);
    }
    // ground FK poses (keep the lowest foot on the floor)
    if (this.grounded && p.legIK < 0.99 && this.state !== 'down') {
      const low = Math.max(J.A[0][1], J.A[1][1]) + B.footL * 0.28;
      const off = -low * (1 - clamp(p.legIK, 0, 1));
      [J.P, ...J.Hj, ...J.K, ...J.A].forEach((q) => (q[1] += off));
    }
    const T = B.torso;
    J.spine = (frac, a = 0, f = 0) => up([a, -frac * T, f]);
    const shY = -T + B.armW * 0.45 - p.shrug;
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      const S = up([s * (B.shoulderW / 2 - B.armW * 0.35), shY, 0]);
      const pit = i ? p.aPitR : p.aPitL, rol = i ? p.aRollR : p.aRollL, elb = i ? p.elbR : p.elbL;
      const d1 = spine(limbDir(pit, rol, s));
      const E = vadd(S, vmul(d1, B.upperArm));
      const pole = spine([-s * 0.25, -0.15, 1]);
      const d2 = bendToward(d1, pole, elb);
      const Wp = vadd(E, vmul(d2, B.foreArm));
      J.S.push(S); J.E.push(E); J.W.push(Wp); J.Hd.push(vadd(Wp, vmul(d2, 5 * B.handS))); J.fd.push(d2);
    }
    J.N = up([0, -T + 2 - p.shrug * 0.4, 0]);
    const hh = B.headR * B.headH;
    const headUp = spine([0, -(B.neck + hh * 0.9), 0]);
    J.C = vadd(J.N, headUp);
    J.proj = (q) => [q[0] * cy + q[2] * sy, q[1], -q[0] * sy + q[2] * cy];
    return J;
  }

  /* ───────────── rendering ───────────── */
  draw(ctx, k) {
    const J = this.skeleton(), B = this.B, p = this.p, pr = J.proj;
    const items = [];
    const fl = this.flash > 0 ? this.flash : 0;
    const col = (c) => (fl ? mixHex(c, '#ffffff', fl * 0.75) : c);
    const pal = this.pal, line = pal.line, lw = 1.7;
    const cy = J.cy, sy = J.sy;
    const s = this.es;
    const ox = this.x * k, oy = (this.baseY + this.yOff) * k;
    this._ctx = ctx;
    // light direction (screen space) from the scene light to this character's chest
    const Lg = this.arena.light;
    if (Lg) { const lx = Lg.x - this.x, ly = Lg.y - (this.baseY - this.height * 0.6), ll = Math.hypot(lx, ly) || 1; this._L = [lx / ll, ly / ll]; this._Ls = Lg.strength ?? 1; } else this._L = null;
    const P2 = (q) => { const r = pr(q); return r; };
    ctx.save();
    ctx.transform(k * s * (1 + this.sq), 0, 0, k * s * (1 - this.sq), ox, oy);
    if (Math.abs(p.spin) > 0.5) {
      const c = P2(J.P);
      // lying down: lower the pelvis toward the floor as the body tips over
      if (this.state === 'down') ctx.translate(0, (-c[1] - B.chestW * 0.42) * clamp(Math.abs(p.spin) / 88, 0, 1));
      ctx.translate(c[0], c[1]); ctx.rotate(p.spin * R); ctx.translate(-c[0], -c[1]);
    }
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const fillStroke = (fill, w = lw, sh) => { ctx.fillStyle = fill; ctx.fill(); if (sh) this._shade(ctx, sh[0], sh[1], sh[2]); ctx.strokeStyle = line; ctx.lineWidth = w; ctx.stroke(); };

    // ---- legs + feet ----
    for (let i = 0; i < 2; i++) {
      const H = P2(J.Hj[i]), K = P2(J.K[i]), A = P2(J.A[i]);
      const z = (K[2] + A[2]) / 2 - 6;
      items.push([z, () => {
        ctx.beginPath(); limbPath(ctx, [H, [lerp(H[0], K[0], 0.5), lerp(H[1], K[1], 0.5)], K, A], [B.legW, B.legW * 0.92, B.legW * 0.74, B.legW * 0.56]); fillStroke(col(pal.skin), lw, [K[0], K[1], B.legW * 0.55]);
        const fx = A[0] + sy * B.footL * 0.32, rx = B.footL * (0.24 + 0.28 * Math.abs(sy));
        ctx.beginPath(); ctx.ellipse(fx, A[1] + B.footL * 0.12, rx, B.footL * 0.21, 0, 0, Math.PI * 2); fillStroke(col(pal.skin));
        if (this.jew.has('anklets')) { ctx.beginPath(); ctx.moveTo(A[0] - B.legW * 0.35, A[1] - 3); ctx.lineTo(A[0] + B.legW * 0.35, A[1] - 3); ctx.strokeStyle = pal.metal; ctx.lineWidth = 2; ctx.setLineDash([0.1, 3]); ctx.stroke(); ctx.setLineDash([]); }
        this._legGarment(ctx, i, H, K, A, col);
      }]);
    }
    // skirt-like garments cover both legs
    if (['saree', 'robe', 'skirt'].includes(this.parts.lower)) {
      const z = Math.max(...J.K.map((q) => pr(q)[2])) + 1;
      items.push([z, () => this._skirt(ctx, J, col)]);
    }
    // ---- torso ----
    items.push([pr(J.spine(0.5))[2], () => this._torso(ctx, J, col)]);
    // ---- arms ----
    for (let i = 0; i < 2; i++) {
      const S = P2(J.S[i]), E = P2(J.E[i]), W = P2(J.W[i]), Hd = P2(J.Hd[i]);
      const z = (E[2] + W[2]) / 2 + 3;
      items.push([z, () => this._arm(ctx, i, S, E, W, Hd, J, col)]);
    }
    // ---- head ----
    const C = P2(J.C);
    items.push([C[2] + 6, () => this._head(ctx, J, C, col)]);
    // ---- cloth, hair strands, tails, back items ----
    this._clothItems(items, J, col);

    items.sort((a, b) => a[0] - b[0]);
    for (const it of items) it[1]();
    ctx.restore();
    this._lastJ = J;
  }

  /** light from the scene: highlight on the lit side, soft shadow on the far side (fills the current path) */
  _shade(ctx, cx, cy, e) {
    const L = this._L; if (!L) return;
    const Lg = this.arena.light, st = this._Ls, lc = Lg.color, sc = Lg.shadow;
    const g = ctx.createLinearGradient(cx + L[0] * e, cy + L[1] * e, cx - L[0] * e, cy - L[1] * e);
    g.addColorStop(0, `rgba(${lc[0]},${lc[1]},${lc[2]},${0.26 * st})`); g.addColorStop(0.22, `rgba(${lc[0]},${lc[1]},${lc[2]},0)`);
    g.addColorStop(0.5, `rgba(${sc[0]},${sc[1]},${sc[2]},0)`); g.addColorStop(1, `rgba(${sc[0]},${sc[1]},${sc[2]},${0.36 * st})`);
    ctx.fillStyle = g; ctx.fill();
  }
  _legGarment(ctx, i, H, K, A, col) {
    const L = this.parts.lower, B = this.B, pal = this.pal;
    if (L === 'pants' || L === 'shorts' || L === 'dhoti') {
      const mid = [lerp(K[0], A[0], L === 'dhoti' ? 0.6 : 0.95), lerp(K[1], A[1], L === 'dhoti' ? 0.6 : 0.95)];
      const wt = L === 'dhoti' ? 1.95 : 1.3, wk = L === 'dhoti' ? 1.75 : 1.15;
      const top = [H[0], H[1] - 5], th = [lerp(H[0], K[0], 0.5), lerp(H[1], K[1], 0.5)];
      ctx.beginPath();
      if (L === 'shorts') limbPath(ctx, [top, th, [lerp(H[0], K[0], 0.8), lerp(H[1], K[1], 0.8)]], [B.legW * 1.4, B.legW * 1.35, B.legW * 1.3]);
      else limbPath(ctx, [top, th, K, mid], [B.legW * wt, B.legW * wt * 0.98, B.legW * wk, B.legW * (L === 'dhoti' ? 1.35 : 1.0)]);
      ctx.fillStyle = col(pal.lower); ctx.fill(); ctx.fillStyle = hatch(ctx); ctx.fill(); this._shade(ctx, K[0], K[1], B.legW * 1.0); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.6; ctx.stroke();
      if (L === 'dhoti') {
        const d = Math.atan2(mid[1] - K[1], mid[0] - K[0]) + Math.PI / 2, r = B.legW * 0.68;
        ctx.beginPath(); ctx.moveTo(mid[0] + Math.cos(d) * r, mid[1] + Math.sin(d) * r); ctx.lineTo(mid[0] - Math.cos(d) * r, mid[1] - Math.sin(d) * r);
        ctx.strokeStyle = pal.lowerTrim; ctx.lineWidth = 3; ctx.stroke();
      }
    }
  }

  /** torso silhouette from cross-sections: each level has half-width, half-depth and a forward offset */
  _levels() {
    const B = this.B, bu = B.bust || 0, be = B.belly || 0;
    return [
      [0.0, B.hipW / 2, B.hipW * 0.4, -2],
      [0.28, B.waistW / 2 + be * 6, B.waistW * 0.42 + be * 9, be * 8],
      [0.52, lerp(B.waistW, B.chestW, 0.6) / 2, B.chestW * 0.4 + be * 4, be * 3 + bu * 3],
      [0.72, B.chestW / 2, B.chestW * 0.42 + bu * 6, bu * 7 + 2],
      [0.9, B.shoulderW / 2 - 2, B.chestW * 0.36, 0],
      [1.0, B.shoulderW * 0.28, B.neckW * 0.6, 0],
    ];
  }
  _silhouette(J, from = 0, to = 1, widen = 1) {
    const pr = J.proj, cy = J.cy, sy = J.sy, L = [], Rr = [];
    const lv = this._levels();
    const pts = [];
    for (let i = 0; i < lv.length - 1; i++) {
      const [f0] = lv[i], [f1] = lv[i + 1];
      pts.push(lv[i]);
      if (f1 > from && f0 < to) { /* keep */ }
    }
    pts.push(lv[lv.length - 1]);
    const interp = (f) => { for (let i = 0; i < lv.length - 1; i++) if (f <= lv[i + 1][0]) { const u = (f - lv[i][0]) / (lv[i + 1][0] - lv[i][0]); return lv[i].map((v, j) => lerp(v, lv[i + 1][j], u)); } return lv[lv.length - 1]; };
    const fr = [from, ...lv.map((l) => l[0]).filter((f) => f > from && f < to), to];
    for (const f of fr) {
      const [, hw, hd, c] = interp(f);
      const cP = pr(J.spine(f, 0, c));
      const e = Math.sqrt((hw * cy) ** 2 + (hd * sy) ** 2) * widen;
      L.push([cP[0] - e, cP[1]]); Rr.push([cP[0] + e, cP[1]]);
    }
    return [...L, ...Rr.reverse()];
  }
  /** a curve across the front surface of the torso (necklaces, trims); only the visible part */
  _frontLine(J, f0, f1, a0, a1, sag = 0, n = 10) {
    const pr = J.proj, lv = this._levels();
    const interp = (f) => { for (let i = 0; i < lv.length - 1; i++) if (f <= lv[i + 1][0]) { const u = (f - lv[i][0]) / (lv[i + 1][0] - lv[i][0]); return lv[i].map((v, j) => lerp(v, lv[i + 1][j], u)); } return lv[lv.length - 1]; };
    const out = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, f = lerp(f0, f1, u), [, hw, hd, c] = interp(f), a = lerp(a0, a1, u) * hw;
      const fz = hd * Math.sqrt(Math.max(0, 1 - (a / hw) ** 2)) + c;
      const q = pr(J.spine(f, a, fz));
      q[1] += sag * Math.sin(Math.PI * u);
      if (q[2] > -0.5) out.push(q);
    }
    return out;
  }

  _torso(ctx, J, col) {
    const pal = this.pal, B = this.B, U = this.parts.upper, sil = this._silhouette(J, 0, 1);
    const tc = J.proj(J.spine(0.5)), te = Math.max(...sil.map((q) => q[0])) - Math.min(...sil.map((q) => q[0]));
    this._tc = [tc[0], tc[1], te * 0.55];
    ctx.beginPath(); smoothPath(ctx, sil); ctx.fillStyle = col(pal.skin); ctx.fill(); this._shade(ctx, ...this._tc); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.7; ctx.stroke();
    const front = J.cy; // >0 front visible
    if (U === 'bare' && front > 0.25 && !B.bust) {
      ctx.globalAlpha = Math.min(1, front * 1.2) * 0.75; ctx.strokeStyle = pal.skinShade; ctx.lineWidth = 1.3;
      for (const side of [-1, 1]) { const ln = this._frontLine(J, 0.66, 0.68, side * 0.8, side * 0.05, 4, 6); if (ln.length > 1) { ctx.beginPath(); smoothPath(ctx, ln, false); ctx.stroke(); } }
      ctx.globalAlpha = 1;
    }
    if (U && U !== 'bare' && U !== 'none') {
      const from = U === 'blouse' ? 0.55 : 0.02;
      const sil2 = this._silhouette(J, from, 1, 1.05);
      ctx.beginPath(); smoothPath(ctx, sil2); ctx.fillStyle = col(U === 'armor' ? pal.metal : pal.upper); ctx.fill(); ctx.fillStyle = hatch(ctx); ctx.fill(); this._shade(ctx, ...this._tc); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.7; ctx.stroke();
      const trim = this._frontLine(J, from + 0.01, from + 0.01, -1, 1, 0, 8);
      if (trim.length > 1) { ctx.beginPath(); smoothPath(ctx, trim, false); ctx.strokeStyle = pal.upperTrim; ctx.lineWidth = 3; ctx.stroke(); }
    }
    // waist band for lower garments
    if (['dhoti', 'pants', 'shorts', 'loincloth'].includes(this.parts.lower)) {
      const band = this._silhouette(J, 0, 0.16, 1.08);
      ctx.beginPath(); smoothPath(ctx, band); ctx.fillStyle = col(pal.lower); ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.5; ctx.stroke();
      const t = this._frontLine(J, 0.15, 0.15, -1, 1, 0, 8); if (t.length > 1) { ctx.beginPath(); smoothPath(ctx, t, false); ctx.strokeStyle = pal.lowerTrim; ctx.lineWidth = 2.4; ctx.stroke(); }
    }
    // jewellery & drapes on the front of the chest
    if (this.jew.has('sacredThread')) { const t = this._frontLine(J, 0.97, 0.1, -0.7, 0.8, 0, 12); if (t.length > 1) { ctx.beginPath(); smoothPath(ctx, t, false); ctx.strokeStyle = '#f7efd8'; ctx.lineWidth = 1.6; ctx.stroke(); } }
    if (this.jew.has('beads')) { const t = this._frontLine(J, 0.99, 0.99, -0.55, 0.55, 30, 12); if (t.length > 1) { ctx.beginPath(); smoothPath(ctx, t, false); ctx.strokeStyle = '#6b3b1f'; ctx.lineWidth = 4; ctx.setLineDash([0.1, 5]); ctx.stroke(); ctx.setLineDash([]); } }
    if (this.jew.has('necklace')) {
      const t = this._frontLine(J, 0.99, 0.99, -0.45, 0.45, 15, 10);
      if (t.length > 1) { ctx.beginPath(); smoothPath(ctx, t, false); ctx.strokeStyle = pal.metal; ctx.lineWidth = 3; ctx.stroke(); const m = t[Math.floor(t.length / 2)]; ctx.beginPath(); ctx.arc(m[0], m[1] + 2, 3.2, 0, 7); ctx.fillStyle = pal.gem; ctx.fill(); }
    }
    if (this.parts.drape === 'pallu' || this.parts.drape === 'shawl') {
      const a = this._frontLine(J, 0.97, 0.36, -1, 1, 0, 10), b = this._frontLine(J, 0.86, 0.12, -1, 1, 0, 10);
      if (a.length > 2 && b.length > 2) {
        ctx.beginPath(); smoothPath(ctx, [...a, ...b.reverse()]); ctx.fillStyle = col(pal.drape); ctx.fill(); ctx.fillStyle = hatch(ctx); ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.beginPath(); smoothPath(ctx, a, false); ctx.strokeStyle = pal.drapeTrim; ctx.lineWidth = 2.6; ctx.stroke();
      }
    }
    if (this.parts.back === 'quiver') {
      // drawn here only when the back faces the camera (otherwise it's behind the body)
    }
  }

  _skirt(ctx, J, col) {
    const pal = this.pal, B = this.B, pr = J.proj, L = this.parts.lower;
    const waist = this._silhouette(J, 0.13, 0.15, 1.05);
    const wl = waist[0], wr = waist[waist.length - 1];
    const hips = this._silhouette(J, 0, 0.02, 1.15);
    const hl = hips[0], hr = hips[hips.length - 1];
    const A = J.A.map(pr), K = J.K.map(pr);
    const hemY = L === 'skirt' ? Math.max(K[0][1], K[1][1]) + 12 : Math.max(A[0][1], A[1][1]) - 3;
    const flare = L === 'saree' ? 12 : L === 'robe' ? 4 : 10;
    const xs = [A[0][0], A[1][0]];
    const hemL = [Math.min(...xs, hl[0]) - B.legW * 0.6 - flare, hemY], hemR = [Math.max(...xs, hr[0]) + B.legW * 0.6 + flare, hemY];
    const hemM = [(hemL[0] + hemR[0]) / 2, hemY + 3];
    const pts = [wl, hl, [lerp(hl[0], hemL[0], 0.5) - 2, lerp(hl[1], hemY, 0.5)], hemL, hemM, hemR, [lerp(hr[0], hemR[0], 0.5) + 2, lerp(hr[1], hemY, 0.5)], hr, wr];
    ctx.beginPath(); smoothPath(ctx, pts); ctx.fillStyle = col(pal.lower); ctx.fill(); ctx.fillStyle = hatch(ctx); ctx.fill(); this._shade(ctx, (hemL[0] + hemR[0]) / 2, (wl[1] + hemY) / 2, (hemR[0] - hemL[0]) * 0.55); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.7; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(hemL[0] + 3, hemY - 3); ctx.quadraticCurveTo(hemM[0], hemY + 1, hemR[0] - 3, hemY - 3); ctx.strokeStyle = pal.lowerTrim; ctx.lineWidth = 6; ctx.stroke();
    if (L === 'saree' && J.cy > 0.3) {
      ctx.globalAlpha = Math.min(1, J.cy); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.2; ctx.beginPath();
      for (let j = 0; j < 3; j++) { const sx = lerp(wl[0], wr[0], 0.55 + j * 0.07), ex = lerp(hemL[0], hemR[0], 0.48 + j * 0.1); ctx.moveTo(sx, wl[1] + 4); ctx.quadraticCurveTo(sx + (ex - sx) * 0.4, lerp(wl[1], hemY, 0.5), ex, hemY); }
      ctx.stroke(); ctx.globalAlpha = 1;
    }
  }

  _arm(ctx, i, S, E, W, Hd, J, col) {
    const B = this.B, pal = this.pal, U = this.parts.upper;
    ctx.beginPath(); limbPath(ctx, [S, [lerp(S[0], E[0], 0.5), lerp(S[1], E[1], 0.5)], E, W], [B.armW, B.armW * 0.92, B.armW * 0.78, B.armW * 0.6]); ctx.fillStyle = col(pal.skin); ctx.fill(); this._shade(ctx, E[0], E[1], B.armW * 0.6); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.6; ctx.stroke();
    if (U === 'blouse' || U === 'armor' || U === 'shirt' || U === 'robeTop') {
      const end = U === 'blouse' || U === 'armor' ? [lerp(S[0], E[0], 0.36), lerp(S[1], E[1], 0.36)] : E;
      ctx.beginPath();
      if (U === 'shirt' || U === 'robeTop') limbPath(ctx, [S, E, [lerp(E[0], W[0], 0.9), lerp(E[1], W[1], 0.9)]], [B.armW * 1.25, B.armW * 1.15, B.armW * (U === 'robeTop' ? 1.7 : 1.0)]);
      else limbPath(ctx, [S, [lerp(S[0], end[0], 0.5), lerp(S[1], end[1], 0.5)], end], [B.armW * 1.25, B.armW * 1.2, B.armW * 1.15]);
      ctx.fillStyle = col(U === 'armor' ? pal.metal : pal.upper); ctx.fill(); ctx.strokeStyle = pal.line; ctx.stroke();
    }
    const band = (a, b, t, w, c, lwid) => { const x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), d = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2; ctx.beginPath(); ctx.moveTo(x + Math.cos(d) * w, y + Math.sin(d) * w); ctx.lineTo(x - Math.cos(d) * w, y - Math.sin(d) * w); ctx.strokeStyle = c; ctx.lineWidth = lwid; ctx.stroke(); };
    if (this.jew.has('armlets')) band(S, E, 0.42, B.armW * 0.55, pal.metal, 3.2);
    if (this.jew.has('bangles')) { band(E, W, 0.82, B.armW * 0.42, pal.metal, 2.2); band(E, W, 0.92, B.armW * 0.4, pal.metal, 2.2); }
    // hand
    const hs = B.handS, fist = this.clip && ['slash', 'smash', 'punch', 'shoot'].includes(this.clipName);
    ctx.beginPath(); ctx.arc(Hd[0], Hd[1], (fist ? 5.4 : 5.8) * hs, 0, Math.PI * 2); ctx.fillStyle = col(pal.skin); ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.5; ctx.stroke();
    if (this.weapon === 'claws') { const d = Math.atan2(W[1] - E[1], W[0] - E[0]); ctx.strokeStyle = '#1d1412'; ctx.lineWidth = 1.6 * hs; ctx.beginPath(); for (let f = -1.5; f <= 1.5; f++) { const a = d + f * 0.35; ctx.moveTo(Hd[0] + Math.cos(a) * 4 * hs, Hd[1] + Math.sin(a) * 4 * hs); ctx.lineTo(Hd[0] + Math.cos(a) * 10 * hs, Hd[1] + Math.sin(a) * 10 * hs); } ctx.stroke(); }
    if (i === 1) this._prop(ctx, J, E, W, Hd);
  }

  _prop(ctx, J, E, W, Hd) {
    const pal = this.pal, B = this.B, w = this.weapon, d = Math.atan2(W[1] - E[1], W[0] - E[0]);
    ctx.lineCap = 'round';
    if (w === 'bow') {
      const kk = clamp((this.p.aPitR - 30) / 45, 0, 1);
      // raised: bow stands across the arm; lowered: bow hangs along the arm
      const axis = lerp(d, d - Math.PI / 2, kk);
      const len = (B.upperArm + B.foreArm) * 1.3, bul = len * 0.2;
      const ax = Math.cos(axis), ay = Math.sin(axis);
      let nx = -ay, ny = ax;
      const fwdX = Math.abs(J.sy) > 0.2 ? Math.sign(J.sy) : this.facing;
      const away = kk > 0.5 ? [Math.cos(d), Math.sin(d)] : [fwdX, 0];
      if (nx * away[0] + ny * away[1] < 0) { nx = -nx; ny = -ny; }
      const t1 = [Hd[0] + ax * len / 2, Hd[1] + ay * len / 2], t2 = [Hd[0] - ax * len / 2, Hd[1] - ay * len / 2];
      const c1 = [Hd[0] + ax * len / 3 + nx * bul, Hd[1] + ay * len / 3 + ny * bul], c2 = [Hd[0] - ax * len / 3 + nx * bul, Hd[1] - ay * len / 3 + ny * bul];
      ctx.beginPath(); ctx.moveTo(t1[0], t1[1]); ctx.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], t2[0], t2[1]); ctx.strokeStyle = pal.line; ctx.lineWidth = 5.2; ctx.stroke(); ctx.strokeStyle = pal.wood; ctx.lineWidth = 3.2; ctx.stroke();
      const other = J.proj(J.Hd[0]), draw = clamp(this.p.bowDraw, 0, 1.1), mid = [(t1[0] + t2[0]) / 2, (t1[1] + t2[1]) / 2];
      const nock = [lerp(mid[0], other[0], draw), lerp(mid[1], other[1], draw)];
      ctx.beginPath(); ctx.moveTo(t1[0], t1[1]); ctx.lineTo(nock[0], nock[1]); ctx.lineTo(t2[0], t2[1]); ctx.strokeStyle = '#f6efe0'; ctx.lineWidth = 1.2; ctx.stroke();
      if (draw > 0.1 && this.clipName === 'shoot' && this.clipT < 0.69) {
        const dx = Hd[0] - nock[0], dy = Hd[1] - nock[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
        ctx.beginPath(); ctx.moveTo(nock[0], nock[1]); ctx.lineTo(nock[0] + ux * 80, nock[1] + uy * 80); ctx.strokeStyle = pal.wood; ctx.lineWidth = 2; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(nock[0] + ux * 88, nock[1] + uy * 88); ctx.lineTo(nock[0] + ux * 79 - uy * 4, nock[1] + uy * 79 + ux * 4); ctx.lineTo(nock[0] + ux * 79 + uy * 4, nock[1] + uy * 79 - ux * 4); ctx.closePath(); ctx.fillStyle = '#cfd3d6'; ctx.fill();
      }
    } else if (w === 'sword') {
      const tip = [Hd[0] + Math.cos(d) * 78, Hd[1] + Math.sin(d) * 78];
      ctx.beginPath(); ctx.moveTo(Hd[0], Hd[1]); ctx.lineTo(tip[0], tip[1]); ctx.strokeStyle = pal.line; ctx.lineWidth = 6.5; ctx.stroke(); ctx.strokeStyle = '#e4e8ea'; ctx.lineWidth = 4.2; ctx.stroke();
      const g = d + Math.PI / 2; ctx.beginPath(); ctx.moveTo(Hd[0] + Math.cos(d) * 7 + Math.cos(g) * 9, Hd[1] + Math.sin(d) * 7 + Math.sin(g) * 9); ctx.lineTo(Hd[0] + Math.cos(d) * 7 - Math.cos(g) * 9, Hd[1] + Math.sin(d) * 7 - Math.sin(g) * 9); ctx.strokeStyle = pal.metal; ctx.lineWidth = 4; ctx.stroke();
    } else if (w === 'mace') {
      const end = [Hd[0] + Math.cos(d) * 62, Hd[1] + Math.sin(d) * 62];
      ctx.beginPath(); ctx.moveTo(Hd[0] - Math.cos(d) * 10, Hd[1] - Math.sin(d) * 10); ctx.lineTo(end[0], end[1]); ctx.strokeStyle = pal.line; ctx.lineWidth = 7; ctx.stroke(); ctx.strokeStyle = pal.metal; ctx.lineWidth = 4.5; ctx.stroke();
      ctx.beginPath(); ctx.arc(end[0] + Math.cos(d) * 10, end[1] + Math.sin(d) * 10, 15, 0, 7); ctx.fillStyle = pal.metal; ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.beginPath(); ctx.arc(end[0] + Math.cos(d) * 10, end[1] + Math.sin(d) * 10, 8, 0, 7); ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1.2; ctx.stroke();
    } else if (w === 'staff') {
      ctx.beginPath(); ctx.moveTo(Hd[0], Hd[1] - 70); ctx.lineTo(Hd[0], Math.max(Hd[1] + 10, -2)); ctx.strokeStyle = pal.wood; ctx.lineWidth = 4.5; ctx.stroke();
    }
  }

  /* ── head: an ellipsoid; the face is the visible part of a region on its surface ── */
  _head(ctx, J, C, col) {
    const B = this.B, pal = this.pal, P = this.parts, fp = this.fp;
    const w = B.headR * B.headW, h = B.headR * B.headH, kf = (B.headR / 42) * 1.3;
    const hdDeg = wrapDeg(this.p.yaw + this.p.headYaw), hy = hdDeg * R;
    const rr = (y) => Math.sqrt(Math.max(0, 1 - (y / h) ** 2));
    const vis = (a) => Math.cos(a * R + hy);
    const sx = (a, y) => w * rr(y) * Math.sin(a * R + hy);
    const nod = (this.p.headPitch) * 0.35 * kf;
    const hairStyle = P.hairFront, bald = hairStyle === 'none' || !hairStyle;
    const veil = P.drape === 'veil';
    const base = veil ? pal.drape : bald ? pal.skin : pal.hair;
    ctx.save();
    ctx.translate(C[0], C[1]);
    ctx.rotate(this.p.headTilt * R);
    // neck
    ctx.beginPath(); capsulePath(ctx, 0, h * 0.55, 0, h * 0.9 + B.neck + 6, B.neckW, B.neckW * 1.15); ctx.fillStyle = col(pal.skinShade); ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.5; ctx.stroke();
    // back hair (shoulder / short / bun) behind the head
    const backX = -Math.sin(hy) * w * 0.32;
    if (veil) { // the veil falls behind the head to the shoulders
      const wd = w * 1.22, bot = h * 1.7;
      ctx.beginPath(); smoothPath(ctx, [[backX - wd, -h * 0.3], [backX - wd * 1.1, bot * 0.55], [backX - wd * 0.85, bot], [backX, bot * 0.94], [backX + wd * 0.85, bot], [backX + wd * 1.1, bot * 0.55], [backX + wd, -h * 0.3], [backX, -h * 1.12]]);
      ctx.fillStyle = col(pal.drape); ctx.fill(); ctx.fillStyle = hatch(ctx); ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.6; ctx.stroke();
    }
    if (P.hairBack === 'shoulder' || P.hairBack === 'short') {
      const bot = P.hairBack === 'shoulder' ? h * 1.85 : h * 0.7, wd = w * (P.hairBack === 'shoulder' ? 1.18 : 1.1);
      ctx.beginPath(); smoothPath(ctx, [[backX - wd, -h * 0.2], [backX - wd * 1.08, bot * 0.6], [backX - wd * 0.8, bot], [backX, bot * 0.92], [backX + wd * 0.8, bot], [backX + wd * 1.08, bot * 0.6], [backX + wd, -h * 0.2], [backX, -h * 1.05]]);
      ctx.fillStyle = col(pal.hair); ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.6; ctx.stroke();
    }
    const bunX = sx(180, -h * 0.72), bunBehind = vis(180) < 0;
    const drawBun = () => { ctx.beginPath(); ctx.arc(bunX * 0.9, -h * 0.75, w * 0.42, 0, 7); ctx.fillStyle = col(pal.hair); ctx.fill(); ctx.strokeStyle = pal.line; ctx.stroke(); };
    if (P.hairBack === 'bun' && bunBehind) drawBun();
    // ears behind (far side)
    const ear = (side) => {
      const a = side * 92, c = vis(a); const x = sx(a, h * 0.05);
      if (P.ears === 'monkey') { ctx.beginPath(); ctx.arc(x * 1.05, -h * 0.02, w * (0.26 + 0.12 * Math.max(0, c)), 0, 7); ctx.fillStyle = col(pal.hair); ctx.fill(); ctx.strokeStyle = pal.line; ctx.stroke(); ctx.beginPath(); ctx.arc(x * 1.05, -h * 0.02, w * 0.15, 0, 7); ctx.fillStyle = col(pal.muzzle); ctx.fill(); return; }
      if (P.ears === 'animal' || P.ears === 'none') return;
      ctx.beginPath(); ctx.ellipse(x, h * 0.08, w * (0.1 + 0.12 * Math.max(0, c)), h * 0.25, 0, 0, 7); ctx.fillStyle = col(pal.skin); ctx.fill(); ctx.strokeStyle = pal.line; ctx.stroke();
    };
    const earsBack = [-1, 1].filter((sd) => vis(sd * 92) < 0.05), earsFront = [-1, 1].filter((sd) => vis(sd * 92) >= 0.05);
    earsBack.forEach(ear);
    // animal ears on top
    const topEar = (side, front) => {
      const a = side * 50, c = vis(a); if ((c >= 0) !== front) return;
      const x = sx(a, -h * 0.7);
      ctx.beginPath(); ctx.moveTo(x - w * 0.28, -h * 0.75); ctx.lineTo(x + side * w * 0.05 * Math.sign(Math.cos(hy) || 1), -h * 1.55); ctx.lineTo(x + w * 0.28, -h * 0.72); ctx.closePath();
      ctx.fillStyle = col(pal.hair); ctx.fill(); ctx.strokeStyle = pal.line; ctx.stroke();
    };
    if (P.ears === 'animal') { topEar(-1, false); topEar(1, false); }
    // horns behind
    const horn = (side, front) => {
      const a = side * 40, c = vis(a); if ((c >= 0) !== front) return;
      const x = sx(a, -h * 0.75), out = Math.sign(x || side) * w;
      ctx.beginPath(); ctx.moveTo(x - w * 0.12, -h * 0.75); ctx.quadraticCurveTo(x + out * 0.2, -h * 1.5, x + out * 0.75, -h * 1.45); ctx.quadraticCurveTo(x + out * 0.3, -h * 1.2, x + w * 0.16, -h * 0.65); ctx.closePath();
      ctx.fillStyle = '#efe6d2'; ctx.fill(); ctx.strokeStyle = pal.line; ctx.stroke();
    };
    if (P.headwear === 'horns') { horn(-1, false); horn(1, false); }
    // head base
    ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2); ctx.fillStyle = col(base); ctx.fill();
    const headPath = new Path2D(); headPath.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
    // face region: rows across the face, each clipped to what's visible from this angle
    const allowed = (y) => {
      if (bald) return [-88, 88];
      switch (hairStyle) {
        case 'parted': { const A = clamp((85 * (y + 0.58 * h)) / (0.5 * h), 0, 85); return [-A, A]; }
        case 'fringe': return y > -0.32 * h ? [-85, 85] : null;
        case 'spiky': return y > -0.4 * h ? [-85, 85] : null;
        case 'swept': { const A0 = clamp((85 * (y + 0.6 * h)) / (0.4 * h), 0, 85), A1 = clamp((85 * (y + 0.35 * h)) / (0.4 * h), 0, 85); return [-A0, A1]; }
        case 'receding': { const A = clamp((85 * (y + 0.85 * h)) / (0.6 * h), 0, 85); return [-A, A]; }
        case 'fur': return y > -0.4 * h ? [-64, 64] : null;
        default: { const A = clamp((85 * (y + 0.58 * h)) / (0.5 * h), 0, 85); return [-A, A]; }
      }
    };
    const region = (yTop, yBot, allow, n = 16) => {
      const Lp = [], Rp = [];
      for (let i = 0; i <= n; i++) {
        const y = lerp(yTop, yBot, i / n), A = allow(y); if (!A) continue;
        const lo = Math.max(A[0], -90 - hdDeg), hi = Math.min(A[1], 90 - hdDeg);
        if (lo >= hi) continue;
        Lp.push([sx(lo, y), y + nod * 0.3]); Rp.push([sx(hi, y), y + nod * 0.3]);
      }
      return Lp.length > 1 ? [...Lp, ...Rp.reverse()] : null;
    };
    ctx.save(); ctx.clip(headPath);
    if (veil) { // a band of hair shows between the veil and the face
      const hairBand = region(-h, h * 0.99, (y) => allowed(y + 0.2 * h));
      if (hairBand) { ctx.beginPath(); smoothPath(ctx, hairBand); ctx.fillStyle = col(pal.hair); ctx.fill(); ctx.strokeStyle = pal.drapeTrim; ctx.lineWidth = 3; ctx.stroke(); }
    }
    if (!bald) { const face = region(-h, h * 0.99, allowed); if (face) { ctx.beginPath(); smoothPath(ctx, face); ctx.fillStyle = col(pal.skin); ctx.fill(); } }
    if (this._L) { // round light on the head
      const L = this._L, Lg = this.arena.light, lc = Lg.color, sc = Lg.shadow, st = this._Ls;
      const g = ctx.createRadialGradient(L[0] * w * 0.5, L[1] * h * 0.5, w * 0.1, L[0] * w * 0.2, L[1] * h * 0.2, w * 1.35);
      g.addColorStop(0, `rgba(${lc[0]},${lc[1]},${lc[2]},${0.2 * st})`); g.addColorStop(0.4, `rgba(${lc[0]},${lc[1]},${lc[2]},0)`); g.addColorStop(0.68, `rgba(${sc[0]},${sc[1]},${sc[2]},0)`); g.addColorStop(1, `rgba(${sc[0]},${sc[1]},${sc[2]},${0.34 * st})`);
      ctx.fillStyle = g; ctx.fillRect(-w * 1.2, -h * 1.2, w * 2.4, h * 2.4);
    }
    const fv = vis(0); // how much the face points at us
    // monkey muzzle / animal snout base
    if (P.face === 'monkey') { const m = region(-0.3 * h, h * 0.99, (y) => [-58, 58]); if (m) { ctx.beginPath(); smoothPath(ctx, m); ctx.fillStyle = col(pal.muzzle); ctx.fill(); } }
    // beard
    if (P.facialHair === 'beard' || P.facialHair === 'longbeard') { const bd = region(0.42 * h, h, () => [-86, 86]); if (bd) { ctx.beginPath(); smoothPath(ctx, bd); ctx.fillStyle = col(pal.hair); ctx.fill(); } }
    ctx.restore();
    ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.7; ctx.stroke();
    if (P.hairBack === 'bun' && !bunBehind) drawBun();
    if (P.facialHair === 'longbeard' && fv > -0.3) {
      const cx = sx(0, h * 0.85), wd = w * (0.35 + 0.35 * Math.max(0, fv)), sway = clamp(-this.vx * 0.02, -6, 6);
      ctx.beginPath(); smoothPath(ctx, [[cx - wd, h * 0.7], [cx - wd * 0.7 + sway * 0.5, h * 1.6], [cx + sway, h * 2.45], [cx + wd * 0.7 + sway * 0.5, h * 1.6], [cx + wd, h * 0.7]]);
      ctx.fillStyle = col(pal.hair); ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.5; ctx.stroke();
    }
    // cheeks
    for (const sd of [-1, 1]) { const a = sd * 45, c = vis(a); if (c < 0.15) continue; ctx.globalAlpha = clamp(fp.blush, 0, 1) * c; ctx.beginPath(); ctx.ellipse(sx(a, h * 0.42), h * 0.42 + nod, w * 0.2 * c, h * 0.09, 0, 0, 7); ctx.fillStyle = pal.cheek; ctx.fill(); ctx.globalAlpha = 1; }
    if (fp.flush > 0.05 || this.flash > 0) { ctx.save(); ctx.clip(headPath); ctx.globalAlpha = clamp(fp.flush, 0, 1) * 0.28; ctx.fillStyle = '#d7262b'; ctx.fillRect(-w, -h, w * 2, h * 2); ctx.restore(); ctx.globalAlpha = 1; }
    // eyes + brows
    const open = Math.max(0, fp.eyeOpen * (this.blink > 0 ? 0.05 : 1)), wide = fp.eyeWide, smile = fp.eyeSmile;
    const eyeY = (P.face === 'monkey' ? -0.12 * h : 0.02 * h) + nod;
    const eyesStyle = P.eyes || 'almond', round = eyesStyle === 'round', fierce = eyesStyle === 'fierce', button = eyesStyle === 'button';
    const nv = faceExtra(this.emoW || {});
    for (const sd of [-1, 1]) {
      const a = sd * (button ? 24 : 27), c = vis(a); if (c < 0.12) continue;
      const x = sx(a, eyeY);
      ctx.save(); ctx.translate(x, eyeY); ctx.scale(Math.max(0.2, c), 1);
      const rx = (round ? w * 0.17 : w * 0.25) * wide, ry = (round ? h * 0.17 : h * 0.12) * wide;
      const top = -2 * ry * Math.min(open, 1.3), bot = 2 * ry * open * (1 - smile) * (round ? 1 : 0.7) - smile * 1.1 * ry * Math.min(open, 1);
      const inner = fierce ? sd * -1.4 : 0;
      const E = !round && !button ? almondEye({ s: sd, rx, ry, open, smile, kajal: nv.kajal, fierce }) : null;
      if (E) ctx.beginPath(); else { ctx.beginPath(); ctx.moveTo(-rx, sd < 0 ? 0 : inner); ctx.quadraticCurveTo(0, top, rx, sd < 0 ? inner : 0); ctx.quadraticCurveTo(0, bot, -rx, sd < 0 ? 0 : inner); ctx.closePath(); }
      if (button) {
        // big white eyes with dark pupils; happy eyes become arcs
        const bx = w * 0.19 * wide, by = h * 0.24 * wide;
        if (smile > 0.55 && open > 0.2) { ctx.beginPath(); ctx.moveTo(-bx, by * 0.15); ctx.quadraticCurveTo(0, -by * 0.9, bx, by * 0.15); ctx.strokeStyle = pal.line; ctx.lineWidth = 2.6; ctx.stroke(); }
        else {
          const oy = Math.max(0.06, Math.min(open, 1.3));
          ctx.beginPath(); ctx.ellipse(0, 0, bx, by * oy, 0, 0, 7); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.8; ctx.stroke();
          if (oy > 0.25) {
            ctx.save(); ctx.clip();
            const pr2 = bx * 0.62, px = clamp((this.gaze[0] + fp.gazeX) * kf * 0.8, -bx + pr2 * 0.8, bx - pr2 * 0.8), py = clamp((this.gaze[1] + fp.gazeY) * kf * 0.6 + by * 0.12, -by + pr2, by - pr2 * 0.6);
            ctx.beginPath(); ctx.arc(px, py, pr2, 0, 7); ctx.fillStyle = '#16100e'; ctx.fill();
            ctx.beginPath(); ctx.arc(px - pr2 * 0.35, py - pr2 * 0.4, pr2 * 0.3, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
            ctx.restore();
          }
        }
      } else if (round) { ctx.fillStyle = '#1d1412'; ctx.fill(); if (open * (1 - smile) > 0.35) { ctx.beginPath(); ctx.arc(-rx * 0.3, -ry * 0.4, rx * 0.3, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); } }
      else {
        const ep = new Path2D(E.sclera);
        ctx.fillStyle = scleraColor(pal.sclera, nv.red); ctx.fill(ep); ctx.save(); ctx.clip(ep);
        const ir = ry * 1.15 * nv.iris, ix = clamp((this.gaze[0] + fp.gazeX) * kf * 0.46, -rx + ir * 0.7, rx - ir * 0.7), iy = (this.gaze[1] + fp.gazeY) * kf * 0.32 + E.irisDy;
        ctx.beginPath(); ctx.arc(ix, iy, ir, 0, 7); ctx.fillStyle = pal.iris; ctx.fill();
        ctx.beginPath(); ctx.arc(ix, iy, ir * (fierce ? 0.35 : 0.5), 0, 7); ctx.fillStyle = '#0c0807'; ctx.fill();
        ctx.beginPath(); ctx.arc(ix - ir * 0.35, iy - ir * 0.4, ir * 0.2, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#140c0a'; ctx.fill(new Path2D(E.kohl));
      }
      if (E) { ctx.strokeStyle = pal.line; ctx.lineWidth = 1.4; ctx.stroke(new Path2D(E.lid)); }
      else if (!button) { ctx.beginPath(); ctx.moveTo(-rx - 1, sd < 0 ? 0.4 : inner); ctx.quadraticCurveTo(0, top, rx + 1, sd < 0 ? inner : 0.4); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.4; ctx.stroke(); }
      // brow
      const asym = (sd < 0 ? -1 : 0.3) * fp.browAsym, bb = -h * (button ? 0.36 : 0.24) + (fp.browY + asym) * kf * 0.6 - (open > 1 ? (open - 1) * 3 : 0) + (fierce ? 1 : 0);
      // bow brow: thick at the inner end, thin at the temple
      const inY = bb - fp.browInner * kf * 0.6 + 0.8 + (fierce ? 2.2 : 0), outY = bb + fp.browInner * 0.3 * kf * 0.6 + nv.outer * kf * 0.6 + 1.2 - (fierce ? 0.9 : 0);
      const peakY = Math.min(inY, outY) - h * 0.05 * nv.arch - 0.8;
      ctx.fillStyle = pal.hair === '#efeae2' ? '#d8d2c6' : pal.hair;
      ctx.fill(new Path2D(bowBrow(-sd * w * 0.32, inY, sd * w * 0.38, outY, -sd * w * 0.04 * nv.arch, peakY, B.browW * 0.95, sd)));
      ctx.restore();
    }
    // nose: a mark from the front, a shape in profile
    const noseY = (P.face === 'monkey' ? 0.3 : 0.32) * h + nod, side = Math.sin(hy);
    if (fv > -0.25) {
      if (P.face === 'animal') {
        const cx = sx(0, 0.45 * h) + side * w * 0.3;
        ctx.beginPath(); ctx.ellipse(cx, 0.48 * h + nod, w * (0.34 + 0.18 * Math.abs(side)), h * 0.3, 0, 0, 7); ctx.fillStyle = col(pal.muzzle); ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.4; ctx.stroke();
        const tx = cx + side * w * (0.2 + 0.2 * Math.abs(side));
        ctx.beginPath(); ctx.moveTo(tx - w * 0.14, 0.3 * h + nod); ctx.lineTo(tx + w * 0.14, 0.3 * h + nod); ctx.lineTo(tx, 0.42 * h + nod); ctx.closePath(); ctx.fillStyle = '#1d1412'; ctx.fill();
      } else if (Math.abs(side) > 0.35) {
        const bx = sx(0, noseY), tip = bx + side * w * 0.2 * Math.abs(side);
        ctx.beginPath(); ctx.moveTo(sx(0, noseY - h * 0.22) - side * 1, noseY - h * 0.22); ctx.lineTo(tip, noseY + h * 0.02); ctx.lineTo(bx - side * 1.5, noseY + h * 0.08); ctx.closePath();
        ctx.fillStyle = col(P.face === 'monkey' ? pal.muzzle : pal.skin); ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.3; ctx.stroke();
      } else if (P.face === 'monkey') {
        const x = sx(0, noseY); ctx.fillStyle = pal.line; for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(x + d * w * 0.1 * fv, noseY, 1.6, 1.2, 0, 0, 7); ctx.fill(); }
      } else { const x = sx(0, noseY); ctx.beginPath(); ctx.moveTo(x + w * 0.05, h * 0.08 + nod); ctx.lineTo(x + w * 0.08, noseY); ctx.quadraticCurveTo(x, noseY + h * 0.06, x - w * 0.08, noseY); ctx.strokeStyle = pal.skinShade; ctx.lineWidth = 1.4; ctx.stroke(); }
    }
    if (this.jew.has('nosering') && vis(14) > 0.15) { ctx.beginPath(); ctx.arc(sx(14, noseY + 0.04 * h), noseY + 0.07 * h, w * 0.09, 0, 7); ctx.strokeStyle = pal.metal; ctx.lineWidth = 1.4; ctx.stroke(); }
    // mouth (+ fangs, moustache)
    if (fv > -0.15) {
      const my = (P.face === 'monkey' ? 0.6 : 0.6) * h + nod, x0 = sx(0, my), kx = Math.max(0.35, fv);
      ctx.save(); ctx.translate(x0, 0); ctx.scale(kx, 1);
      const k2 = kf, wM = fp.mouthWidth * k2, hw = wM / 2, sm = fp.mouthSmile;
      const mo = clamp(fp.mouthOpen + this.talk, 0, 1.2), cy0 = my - sm * 3.5 * k2, lY = cy0 - fp.mouthAsym * 0.5 * k2, rY = cy0 + fp.mouthAsym * 0.5 * k2;
      ctx.beginPath();
      if (mo < 0.06) { ctx.moveTo(-hw, lY); ctx.quadraticCurveTo(0, my + sm * 6 * k2, hw, rY); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.5; ctx.stroke(); }
      else {
        const upY = cy0 - sm * 1.5 * k2 - mo * (3 + Math.max(0, 14 - fp.mouthWidth) * 0.45) * k2, lowY = cy0 + sm * 8 * k2 + mo * 16 * k2;
        ctx.moveTo(-hw, lY); ctx.quadraticCurveTo(0, upY, hw, rY); ctx.quadraticCurveTo(0, lowY, -hw, lY); ctx.closePath(); ctx.fillStyle = pal.lips; ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.4; ctx.stroke();
        if (P.mouthExtra === 'fangs') { ctx.beginPath(); for (const d of [-1, 1]) { ctx.moveTo(d * hw * 0.55 - 1.6, cy0); ctx.lineTo(d * hw * 0.55, cy0 + 4 * k2); ctx.lineTo(d * hw * 0.55 + 1.6, cy0); } ctx.fillStyle = '#fbf6ee'; ctx.fill(); }
      }
      if (P.facialHair && P.facialHair !== 'none' && P.facialHair !== 'stubble') {
        const y = my - h * 0.1; ctx.beginPath(); ctx.moveTo(0, y - h * 0.06); ctx.quadraticCurveTo(-w * 0.4, y - h * 0.06, -w * 0.5, y + h * 0.14); ctx.quadraticCurveTo(-w * 0.25, y + h * 0.03, 0, y + h * 0.02); ctx.quadraticCurveTo(w * 0.25, y + h * 0.03, w * 0.5, y + h * 0.14); ctx.quadraticCurveTo(w * 0.4, y - h * 0.06, 0, y - h * 0.06);
        ctx.fillStyle = col(pal.hair); ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.1; ctx.stroke();
      }
      ctx.restore();
    }
    // forehead marks
    if (fv > 0.2) {
      const x = sx(0, -0.4 * h); ctx.globalAlpha = Math.min(1, fv * 1.4);
      if (P.faceMark === 'bindi') { ctx.beginPath(); ctx.arc(x, -0.36 * h + nod, w * 0.08, 0, 7); ctx.fillStyle = pal.gem; ctx.fill(); }
      else if (P.faceMark === 'vaishnava') { ctx.save(); ctx.translate(x, nod); ctx.scale(fv, 1); ctx.beginPath(); ctx.moveTo(-w * 0.14, -h * 0.62); ctx.lineTo(-w * 0.08, -h * 0.24); ctx.quadraticCurveTo(0, -h * 0.16, w * 0.08, -h * 0.24); ctx.lineTo(w * 0.14, -h * 0.62); ctx.strokeStyle = '#fbf3e4'; ctx.lineWidth = 2; ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, -h * 0.58); ctx.lineTo(0, -h * 0.26); ctx.strokeStyle = '#d62828'; ctx.stroke(); ctx.restore(); }
      else if (P.faceMark === 'tripundra') { ctx.save(); ctx.translate(x, nod); ctx.scale(fv, 1); ctx.strokeStyle = '#f3eee4'; ctx.lineWidth = 1.6; for (const yy of [-0.5, -0.42, -0.34]) { ctx.beginPath(); ctx.moveTo(-w * 0.5, h * yy); ctx.quadraticCurveTo(0, h * (yy - 0.04), w * 0.5, h * yy); ctx.stroke(); } ctx.beginPath(); ctx.arc(0, -h * 0.42, w * 0.06, 0, 7); ctx.fillStyle = '#d62828'; ctx.fill(); ctx.restore(); }
      ctx.globalAlpha = 1;
    }
    // hair front details
    if (hairStyle === 'spiky') { ctx.beginPath(); for (let i = 0; i <= 8; i++) { const t = i / 8, x = lerp(-w, w, t), yb = -h * Math.sqrt(Math.max(0, 1 - (x / w) ** 2)); ctx.lineTo(x, yb - (i % 2 ? h * 0.32 : 0)); } ctx.fillStyle = col(pal.hair); ctx.fill(); ctx.strokeStyle = pal.line; ctx.stroke(); }
    if (hairStyle === 'parted' && fv > 0.3) { const x = sx(0, -0.8 * h); ctx.beginPath(); ctx.moveTo(x, -h * 0.95); ctx.lineTo(sx(0, -0.55 * h), -h * 0.55); ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1.2; ctx.stroke(); }
    // headwear
    this._headwear(ctx, w, h, vis, sx, col);
    earsFront.forEach(ear);
    if (P.ears === 'animal') { topEar(-1, true); topEar(1, true); }
    if (P.headwear === 'horns') { horn(-1, true); horn(1, true); }
    // earrings
    if (this.jew.has('earrings') && P.ears !== 'animal') {
      for (const sd of [-1, 1]) { const c = vis(sd * 92); if (c < -0.4) continue; const x = sx(sd * 92, h * 0.3), sway = clamp(-this.vx * 0.04, -12, 12) * R; ctx.beginPath(); ctx.arc(x + Math.sin(sway) * w * 0.22, h * 0.3 + w * 0.22, w * 0.19, 0, 7); ctx.strokeStyle = pal.metal; ctx.lineWidth = 2.2; ctx.stroke(); }
    }
    // sweat / tears
    if (fp.tear > 0.1) { const c = vis(27); if (c > 0.1) { const tc = (this.time * 0.7) % 1; ctx.globalAlpha = clamp(fp.tear, 0, 1) * (1 - tc * 0.6); ctx.beginPath(); ctx.ellipse(sx(27, eyeY), eyeY + h * 0.15 + tc * h * 0.4, 2, 3, 0, 0, 7); ctx.fillStyle = '#bfe3ff'; ctx.fill(); ctx.globalAlpha = 1; } }
    if (fp.sweat > 0.1) { const sw = (this.time * 0.5) % 1; ctx.globalAlpha = clamp(fp.sweat, 0, 1) * (1 - sw * 0.5); ctx.beginPath(); ctx.ellipse(w * 1.08, -h * 0.4 + sw * h * 0.25, 2.6, 4, 0, 0, 7); ctx.fillStyle = '#cfeeff'; ctx.fill(); ctx.strokeStyle = '#4f86b0'; ctx.lineWidth = 1; ctx.stroke(); ctx.globalAlpha = 1; }
    ctx.restore();
  }

  _headwear(ctx, w, h, vis, sx, col) {
    const pal = this.pal, hw = this.parts.headwear, fv = vis(0), jx = sx(0, -0.9 * h);
    const jewel = (y, r) => { if (fv > 0.15) { ctx.beginPath(); ctx.arc(jx * (Math.abs(y) < h ? 1 : 0.8), y, r * Math.max(0.4, fv), 0, 7); ctx.fillStyle = pal.gem; ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = 1; ctx.stroke(); } };
    ctx.lineWidth = 1.7; ctx.strokeStyle = pal.line;
    if (hw === 'mukuta') {
      const pts = [[-w * 0.98, -h * 0.6], [w * 0.98, -h * 0.6], [w * 0.86, -h * 1.0], [w * 0.6, -h * 1.1], [w * 0.5, -h * 1.5], [w * 0.26, -h * 1.62], [0, -h * 2.25], [-w * 0.26, -h * 1.62], [-w * 0.5, -h * 1.5], [-w * 0.6, -h * 1.1], [-w * 0.86, -h * 1.0]];
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); ctx.quadraticCurveTo(0, -h * 0.8, pts[1][0], pts[1][1]); for (let i = 2; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath();
      ctx.fillStyle = col(pal.metal); ctx.fill(); ctx.fillStyle = hatch(ctx); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-w * 0.92, -h * 0.74); ctx.quadraticCurveTo(0, -h * 0.94, w * 0.92, -h * 0.74); ctx.lineWidth = 1.2; ctx.stroke();
      jewel(-h * 0.96, w * 0.17);
      ctx.beginPath(); ctx.arc(0, -h * 2.28, w * 0.1, 0, 7); ctx.fillStyle = pal.metal; ctx.fill(); ctx.stroke();
    } else if (hw === 'tiara') {
      ctx.beginPath(); ctx.moveTo(-w * 0.9, -h * 0.62); ctx.quadraticCurveTo(0, -h * 0.95, w * 0.9, -h * 0.62); ctx.strokeStyle = pal.metal; ctx.lineWidth = 3; ctx.stroke(); jewel(-h * 0.7, w * 0.09);
    } else if (hw === 'jata') {
      ctx.beginPath(); ctx.ellipse(0, -h * 1.15, w * 0.5, h * 0.42, 0, 0, 7); ctx.fillStyle = col(pal.hair); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, -h * 1.5, w * 0.32, h * 0.26, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-w * 0.42, -h * 0.95); ctx.quadraticCurveTo(0, -h * 0.88, w * 0.42, -h * 0.95); ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2.6; ctx.stroke();
    } else if (hw === 'turban') {
      ctx.beginPath(); ctx.moveTo(-w * 1.08, -h * 0.35); ctx.bezierCurveTo(-w * 1.2, -h * 1.55, w * 1.2, -h * 1.55, w * 1.08, -h * 0.35); ctx.quadraticCurveTo(0, -h * 0.62, -w * 1.08, -h * 0.35); ctx.fillStyle = col(pal.drape); ctx.fill(); ctx.stroke(); jewel(-h * 0.72, w * 0.12);
    } else if (hw === 'circlet') {
      ctx.beginPath(); ctx.moveTo(-w, -h * 0.45); ctx.quadraticCurveTo(0, -h * 0.72, w, -h * 0.45); ctx.strokeStyle = pal.metal; ctx.lineWidth = 2.6; ctx.stroke();
    }
  }

  /* ── cloth & hair strands: simulated in screen space, anchored to 3D points ── */
  _clothItems(items, J, col) {
    const B = this.B, pr = J.proj, pal = this.pal, dt = this.arena._frameDt || 1 / 60, P = this.parts;
    // drag cloth behind when the body moves (world motion → local shift)
    const dx = this.x - (this._lx ?? this.x), dy = this.yOff - (this._ly ?? this.yOff);
    this._lx = this.x; this._ly = this.yOff;
    const shx = -dx / this.es, shy = -dy / this.es;
    if (Math.abs(dx) > 80) this.chains.forEach((c) => (c.ready = false));
    else this.chains.forEach((c) => c.shift(shx * c.drag, shy * c.drag));
    const T = B.torso, sw = B.shoulderW / 2, back = -B.chestW * 0.4;
    const ribbon = (c, w0, w1, fill, trim, wave = 0.8) => () => { const pts = ribbonPts(c.p.map((q) => [q.x, q.y]), w0, w1, wave, this.time * 2.4); const m = c.p[Math.floor(c.p.length / 2)]; ctx.beginPath(); smoothPath(ctx, pts); ctx.fillStyle = col(fill); ctx.fill(); ctx.fillStyle = hatch(ctx); ctx.fill(); this._shade(ctx, m.x, m.y, w1); ctx.strokeStyle = trim || pal.line; ctx.lineWidth = trim ? 2 : 1.5; ctx.stroke(); };
    const ctx = this._ctx;
    const anchor = (q) => { const r = pr(q); return r; };
    if (this.ch.anga) this.ch.anga.forEach((c, i) => {
      const s = i ? 1 : -1, A = anchor(J.spine(0.97, s * sw * 0.45, B.chestW * 0.25));
      this._step(c, A[0], A[1], dt, { gravity: 850, push: Math.sign(A[0] - pr(J.spine(0.97))[0]) * 50 });
      items.push([A[2] + 2, ribbon(c, B.armW * 0.75, B.armW * 1.15, pal.drape, pal.drapeTrim)]);
    });
    if (this.ch.pallu) { const A = anchor(J.spine(0.95, -sw * 0.5, back)); this._step(this.ch.pallu, A[0], A[1], dt, { gravity: 650, push: -120 * Math.sign(J.sy || 1), wind: 1.4 }); items.push([A[2] - 4, ribbon(this.ch.pallu, B.armW * 1.3, B.armW * 2.6, pal.drape, pal.drapeTrim, 1.5)]); }
    if (this.ch.shawl) { const A = anchor(J.spine(0.95, -sw * 0.52, back)); this._step(this.ch.shawl, A[0], A[1], dt, { gravity: 800, push: -80 * Math.sign(J.sy || 1) }); items.push([A[2] - 4, ribbon(this.ch.shawl, B.armW * 1.3, B.armW * 1.9, pal.drape, pal.drapeTrim)]); }
    if (this.ch.cape) { const A = anchor(J.spine(0.95, 0, back)); this._step(this.ch.cape, A[0], A[1], dt, { gravity: 600, push: -160 * Math.sign(J.sy || 0.3), wind: 1.6 }); items.push([A[2] - 6, ribbon(this.ch.cape, B.shoulderW * 0.9, B.shoulderW * 1.45, pal.drape, pal.drapeTrim, 2.2)]); }
    if (this.ch.sash) { const A = anchor(J.spine(0.12, B.hipW * 0.42, 0)); this._step(this.ch.sash, A[0], A[1], dt, { gravity: 900, push: 40 }); items.push([A[2] + 1, ribbon(this.ch.sash, B.legW * 0.6, B.legW * 0.8, pal.drape, pal.drapeTrim)]); }
    if (this.ch.pleat) { const A = anchor(J.spine(0.1, B.hipW * 0.06, B.hipW * 0.42)); this._step(this.ch.pleat, A[0], A[1], dt, { gravity: 900, wind: 0.6 }); items.push([A[2] + 0.5, ribbon(this.ch.pleat, B.legW * (P.lower === 'loincloth' ? 1.4 : 0.55), B.legW * (P.lower === 'loincloth' ? 1.6 : 0.95), pal.lower, pal.lowerTrim)]); }
    // hair strands anchored around the back of the head
    const hd = (this.p.yaw + this.p.headYaw) * R, w = B.headR * B.headW, h = B.headR * B.headH, C = pr(J.C);
    const headPt = (a, y) => { const rr = Math.sqrt(Math.max(0, 1 - (y / h) ** 2)); return [C[0] + w * rr * Math.sin(a * R + hd), C[1] + y, C[2] + w * rr * Math.cos(a * R + hd)]; };
    if (this.ch.hair) {
      const n = this.ch.hair.length, wild = P.hairBack === 'wild';
      this.ch.hair.forEach((c, i) => {
        const a = 180 + lerp(wild ? -130 : -55, wild ? 130 : 55, n > 1 ? i / (n - 1) : 0.5), y = wild ? lerp(-0.6 * h, 0.3 * h, Math.abs(i / (n - 1) - 0.5) * 2) : 0.15 * h;
        const A = headPt(a, y);
        const out = Math.sign(A[0] - C[0]) || (i % 2 ? 1 : -1);
        this._step(c, A[0], A[1], dt, { gravity: wild ? 320 : 950, push: wild ? 380 * out : -40 * Math.sign(J.sy || 0), wind: wild ? 0.7 : 0.25 });
        items.push([A[2] - 1, () => { const pts = ribbonPts(c.p.map((q) => [q.x, q.y]), B.headR * (wild ? 0.7 : 0.62), B.headR * 0.12, wild ? 2.5 : 0.6, this.time * 3 + i); ctx.beginPath(); smoothPath(ctx, pts); ctx.fillStyle = col(pal.hair); ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.2; ctx.stroke(); }]);
      });
      if (wild) items.push([C[2] - 2, () => { ctx.beginPath(); ctx.ellipse(C[0] - Math.sin(hd) * w * 0.2, C[1] - h * 0.15, w * 1.45, h * 1.2, 0, 0, 7); ctx.fillStyle = col(pal.hair); ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.5; ctx.stroke(); }]);
    }
    if (this.ch.veil) {
      const A = headPt(180, -0.1 * h);
      this._step(this.ch.veil, A[0], A[1], dt, { gravity: 520, push: -150 * (Math.abs(J.sy) > 0.2 ? Math.sign(J.sy) : 0.4), wind: 1.7 });
      items.push([A[2] - 1.5, ribbon(this.ch.veil, B.headR * 1.0, B.headR * 1.7, pal.drape, pal.drapeTrim, 2)]);
    }
    if (this.ch.braid) {
      const A = headPt(180, 0.2 * h);
      this._step(this.ch.braid, A[0], A[1], dt, { gravity: 1100, push: -60 * Math.sign(J.sy || 1) });
      items.push([A[2] - 1, () => { const pts = ribbonPts(this.ch.braid.p.map((q) => [q.x, q.y]), B.headR * 0.62, B.headR * 0.3); ctx.beginPath(); smoothPath(ctx, pts); ctx.fillStyle = col(pal.hair); ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.3; ctx.stroke(); const e = this.ch.braid.p[this.ch.braid.p.length - 1]; ctx.beginPath(); ctx.arc(e.x, e.y, B.headR * 0.18, 0, 7); ctx.fillStyle = pal.drape; ctx.fill(); ctx.stroke(); }]);
    }
    // tails trail away from the facing direction
    if (P.tail === 'monkey' || P.tail === 'fox') {
      const A = anchor(J.spine(0.05, 0, -B.hipW * 0.42));
      const bx = Math.abs(J.sy) < 0.2 ? 0.7 : -Math.sign(J.sy);
      const fox = P.tail === 'fox';
      this._tailLag = approach(this._tailLag || 0, clamp(-this.vx * 0.06, -30, 30), 4, dt);
      items.push([A[2] - 3, () => {
        let ang = bx < 0 ? 160 : 20, q = [A[0], A[1]];
        const pts = [q], seg = (fox ? 10 : 12) * (B.headR / 19), n = fox ? 9 : 12, curl = bx < 0 ? -15 : 15;
        for (let i = 0; i < n; i++) { ang += curl * (fox ? 0.8 : 1) + Math.sin(this.time * 1.7 + i * 0.45) * 5 * this.personality.energy + this._tailLag * 0.08; q = [q[0] + Math.cos(ang * R) * seg, q[1] + Math.sin(ang * R) * seg]; pts.push(q); }
        ctx.beginPath(); smoothPath(ctx, fox ? ribbonPts(pts, 6, 22) : ribbonPts(pts, 7, 4)); ctx.fillStyle = col(pal.hair); ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.5; ctx.stroke();
        if (fox) { ctx.beginPath(); smoothPath(ctx, ribbonPts(pts.slice(-3), 16, 3)); ctx.fillStyle = '#fbf6ee'; ctx.fill(); ctx.stroke(); }
      }]);
    }
    if (P.back === 'quiver') {
      const A = anchor(J.spine(0.62, -sw * 0.25, back)), top = anchor(J.spine(1.12, -sw * 0.55, back));
      items.push([A[2] - 2, () => {
        ctx.beginPath(); capsulePath(ctx, A[0], A[1] + 14, top[0], top[1], 17, 17); ctx.fillStyle = col(pal.wood); ctx.fill(); ctx.strokeStyle = pal.line; ctx.lineWidth = 1.5; ctx.stroke();
        const d = Math.atan2(top[1] - A[1], top[0] - A[0]);
        for (let j = -1; j <= 1; j++) { const bx2 = top[0] + Math.cos(d + Math.PI / 2) * j * 4, by2 = top[1] + Math.sin(d + Math.PI / 2) * j * 4; ctx.beginPath(); ctx.moveTo(bx2, by2); ctx.lineTo(bx2 + Math.cos(d) * 18, by2 + Math.sin(d) * 18); ctx.strokeStyle = pal.wood; ctx.lineWidth = 1.4; ctx.stroke(); ctx.beginPath(); ctx.arc(bx2 + Math.cos(d) * 20, by2 + Math.sin(d) * 20, 3, 0, 7); ctx.fillStyle = '#e8473a'; ctx.fill(); }
      }]);
    }
  }
}
const approach = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

/* ───────────────────────── brains (simple, readable AI) ───────────────────────── */
export const BRAINS = {
  enemy(a, h) {
    const foes = a.arena.actors.filter((o) => o.team !== a.team && o.alive && o.team !== 'neutral');
    if (!a.alive || !foes.length) { a.stop(); return; }
    const t = (a.target = foes.sort((p, q) => Math.abs(p.x - a.x) - Math.abs(q.x - a.x))[0]);
    const dx = t.x - a.x, dist = Math.abs(dx);
    const range = a.weapon === 'bow' || a.weapon === 'staff' ? 420 : a.weapon === 'claws' ? 120 : a.weapon === 'mace' ? 110 : 85;
    a._think = (a._think || 0) - h;
    if (a.hp < a.maxHp * 0.25 && a.personality.expressiveness > 1 && !a._fled) { a._fled = true; a.react('bhayanaka', 1); a._fleeT = 1.2; }
    if (a._fleeT > 0) { a._fleeT -= h; a.move(-Math.sign(dx)); return; }
    const dz = t.z - a.z;
    a.moveDepth(Math.abs(dz) > 14 ? Math.sign(dz) : 0);
    if (dist > range) a.move(Math.sign(dx), dist < range * 1.6);
    else { a.ctrl.left = a.ctrl.right = 0; a.facing = Math.sign(dx) || a.facing; if (a._think <= 0 && !a.clip && Math.abs(dz) < 26) { a.attack(); a._think = (0.9 + Math.random() * 0.9) / a.personality.tempo; if (Math.random() < 0.3) a.react('raudra', 0.7); } }
  },
  ally(a, h) { return BRAINS.enemy(a, h); },
};

/* ───────────────────────── Arena: fixed-step loop, combat, projectiles, effects ───────────────────────── */
export class Arena {
  constructor(stage, opts = {}) {
    this.stage = stage;
    this.groundY = opts.groundY ?? stage.groundY;
    this.actors = []; this.shots = []; this.fx = [];
    this.hitstop = 0; this.shake = 0; this.acc = 0; this.time = 0;
    this.showHealth = opts.showHealth ?? true;
    this.depth = opts.depth ?? true; this.zMax = opts.zMax ?? 200;
    /** scene light: where it comes from, its colour, the shadow colour, strength, and warmth (tint) */
    this.light = { x: stage.width * 0.72, y: 150, color: [255, 242, 214], shadow: [44, 22, 70], strength: 1, warmth: 0.25, ...(opts.light || {}) };
    this.cutout = opts.cutout ?? true;
    this._h = {};
    this.stats = { simMs: 0, drawMs: 0, fps: 60, frameMs: 16 };
    const host = stage.svg.parentNode;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    this.canvas = document.createElement('canvas');
    Object.assign(this.canvas.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none' });
    host.appendChild(this.canvas);
    this.ctx2 = this.canvas.getContext('2d');
    this.layer = document.createElement('canvas'); this.lctx = this.layer.getContext('2d');
    this.dprCap = opts.dpr ?? 2;
    // parts: draw fighters from pre-baked parts (faster, edges a touch softer). Left unset, it follows
    // the quality level (off at 'high', on at 'medium' and 'low')
    this.parts = !!opts.parts; this._autoParts = opts.parts == null;
    this._resize();
    this._ro = new ResizeObserver(() => this._resize()); this._ro.observe(stage.svg);
    this._off = stage.on('tick', ({ dt }) => { const t = performance.now(); this.frame(dt); frame.mark('fighters', performance.now() - t); });
    // drawHz and pixel density move with the shared quality controller, unless you set them
    if (opts.drawHz == null && opts.dpr == null) this._unmanage = quality.manage('arena', this);
    else if (opts.drawHz != null) this.drawHz = opts.drawHz;
    // renderer: 'webgl' needs bhava-actor-gl.js; without it (or without WebGL) the 2D canvas draws
    if (opts.renderer && opts.renderer !== 'canvas' && this.setRenderer) this.setRenderer(opts.renderer);
    hooks.emit('arena:create', this);
  }
  on(e, f) { (this._h[e] ||= []).push(f); return () => (this._h[e] = this._h[e].filter((x) => x !== f)); }
  emit(e, d) { (this._h[e] || []).forEach((f) => f(d)); }
  _resize() {
    const r = this.stage.svg.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, this.dprCap);
    this.canvas.width = this.layer.width = Math.max(1, Math.round(r.width * dpr)); this.canvas.height = this.layer.height = Math.max(1, Math.round(r.height * dpr)); this.k = this.canvas.width / this.stage.width;
    if (!this._mem) this._mem = [memory.track('fighters screen', this.canvas, { owner: this, pinned: true }), memory.track('fighters screen', this.layer, { owner: this, pinned: true })];
    else this._mem.forEach((h) => h.resize());
  }
  /** move or retint the scene light: setLight({ x, y, warmth, strength }) */
  setLight(o) { Object.assign(this.light, o); return this; }

  add(spec, opts = {}) {
    const a = new Actor(this, spec, opts);
    if (typeof opts.brain === 'string') a.brain = BRAINS[opts.brain];
    this.actors.push(a);
    hooks.emit('actor:add', a, this, opts, spec);
    return a;
  }
  remove(a) { hooks.emit('actor:remove', a, this); this.actors = this.actors.filter((x) => x !== a); }
  clear() { this.actors = []; this.shots = []; this.fx = []; }

  /** keyboard: ← → / A D move, ↑ ↓ / W S move away or toward the camera (Shift walks), Space jump, J attack, K dodge */
  bindKeys(actor, target = window) {
    this.unbindKeys();
    const keys = new Set();
    const sync = () => {
      actor.ctrl.left = keys.has('ArrowLeft') || keys.has('a') ? 1 : 0; actor.ctrl.right = keys.has('ArrowRight') || keys.has('d') ? 1 : 0;
      actor.ctrl.up = keys.has('ArrowUp') || keys.has('w') ? 1 : 0; actor.ctrl.down = keys.has('ArrowDown') || keys.has('s') ? 1 : 0;
      actor.ctrl.walk = keys.has('Shift');
    };
    const down = (e) => {
      // leave keys alone only where they edit something (text, numbers, dropdowns, sliders)
      if (e.target.matches && e.target.matches('textarea, select, input:not([type]), input[type="text"], input[type="number"], input[type="search"], input[type="range"], input[type="email"]')) return;
      if (this.stage.paused || !this.stage.svg.isConnected) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'a', 'd', 'w', 's', 'j', 'k', 'Shift'].includes(k)) e.preventDefault();
      if (!keys.has(k)) { if (k === ' ') actor.jump(); if (k === 'j') actor.attack(); if (k === 'k') actor.dodge(); }
      keys.add(k); sync();
    };
    const up = (e) => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; keys.delete(k); sync(); };
    const blur = () => { keys.clear(); sync(); };
    const focusStage = () => { const ae = document.activeElement; if (ae && ae !== document.body && ae.blur) ae.blur(); };
    this.stage.svg.addEventListener('pointerdown', focusStage);
    target.addEventListener('keydown', down); target.addEventListener('keyup', up); window.addEventListener('blur', blur);
    this._unbind = () => { target.removeEventListener('keydown', down); target.removeEventListener('keyup', up); window.removeEventListener('blur', blur); this.stage.svg.removeEventListener('pointerdown', focusStage); };
    return this;
  }
  unbindKeys() { this._unbind?.(); this._unbind = null; }

  hurtbox(a) { const w = a.B.shoulderW * 0.55 * a.es, y1 = a.baseY + a.yOff; return { x0: a.x - w, x1: a.x + w, y0: y1 - a.height, y1 }; }
  hitCheck(a, e) {
    const b = e.box, s = a.es, cx = a.x + a.facing * b.fx * s, cy = a.baseY + a.yOff - b.y * s;
    const box = { x0: cx - (b.w / 2) * s, x1: cx + (b.w / 2) * s, y0: cy - (b.h / 2) * s, y1: cy + (b.h / 2) * s };
    for (const o of this.actors) {
      if (o === a || o.team === a.team || !o.alive || a.hitDone.has(o) || Math.abs(o.z - a.z) > 34) continue;
      const hb = this.hurtbox(o);
      if (box.x0 < hb.x1 && box.x1 > hb.x0 && box.y0 < hb.y1 && box.y1 > hb.y0) {
        if (o.takeHit({ from: a, dmg: e.dmg, knock: e.knock })) {
          a.hitDone.add(o); this.hitstop = Math.max(this.hitstop, 0.07 + e.dmg * 0.002); this.shake = Math.max(this.shake, e.shake ?? 3);
          this.spark((Math.max(box.x0, hb.x0) + Math.min(box.x1, hb.x1)) / 2, (Math.max(box.y0, hb.y0) + Math.min(box.y1, hb.y1)) / 2);
          this.emit('hit', { by: a, target: o, dmg: e.dmg });
        }
      }
    }
  }
  clipEvent(a, e) {
    const s = a.es, y = a.baseY + a.yOff - a.height * 0.7;
    if (e.type === 'release') {
      const ang = (a.aimDeg || 0) * R, sp = 1150;
      this.shots.push({ kind: 'arrow', x: a.x + a.facing * 40 * s, y, vx: Math.cos(ang) * sp * a.facing, vy: -Math.sin(ang) * sp, team: a.team, z: a.z, from: a, dmg: 12, knock: 260, life: 1.6, trail: [] });
    } else if (e.type === 'cast') {
      this.shots.push({ kind: 'orb', x: a.x + a.facing * 50 * s, y: y + 10, vx: 520 * a.facing, vy: 0, team: a.team, z: a.z, from: a, dmg: 10, knock: 200, life: 1.8, trail: [] });
    } else if (e.type === 'hit') a.hitDone.clear();
  }
  // hit sparks and dust: at most maxFx at once (a brawl can't flood the frame)
  spark(x, y) { if (this.fx.length < (this.maxFx ?? 160)) this.fx.push({ kind: 'spark', x, y, t: 0 }); }
  dust(x, a) { const y = a.baseY; for (let i = 0; i < 5; i++) if (this.fx.length < (this.maxFx ?? 160)) this.fx.push({ kind: 'dust', x: x + (Math.random() - 0.5) * 30, y, vx: (Math.random() - 0.5) * 80, t: 0, r: 4 + Math.random() * 6 }); }

  frame(dt) {
    const t0 = performance.now();
    dt = Math.min(dt, 0.1);
    this._frameDt = dt;
    if (this.hitstop > 0) this.hitstop -= dt;
    else {
      this.acc += dt;
      let n = 0;
      while (this.acc >= STEP && n < 12) { this.acc -= STEP; this.simStep(STEP); n++; }
    }
    const t1 = performance.now();
    this.render(dt);
    const t2 = performance.now();
    this.stats.simMs += (t1 - t0 - this.stats.simMs) * 0.1; this.stats.drawMs += (t2 - t1 - this.stats.drawMs) * 0.1;
    this.stats.frameMs += (dt * 1000 - this.stats.frameMs) * 0.08; this.stats.fps = 1000 / Math.max(1, this.stats.frameMs);
  }
  simStep(h) {
    this.time += h;
    for (const a of this.actors) {
      // aim the bow at the current target
      if (a.weapon === 'bow') { const t = a.target && a.target.alive ? a.target : null; if (t) { const dx = Math.abs(t.x - a.x), dy = (a.screenHeadY + 30) - (t.screenHeadY + 40); a.aimDeg = clamp(Math.atan2(dy, dx) / R, -25, 35); } else a.aimDeg = 0; }
      a.step(h);
    }
    for (const s of this.shots) {
      s.life -= h; s.vy += (s.kind === 'arrow' ? 420 : 0) * h; s.x += s.vx * h; s.y += s.vy * h;
      if (s.trail.length === 0 || Math.hypot(s.x - s.trail[s.trail.length - 1][0], s.y - s.trail[s.trail.length - 1][1]) > 16) s.trail.push([s.x, s.y]);
      if (s.trail.length > 18) s.trail.shift();
      for (const o of this.actors) {
        if (o.team === s.team || !o.alive || s.life <= 0 || Math.abs(o.z - (s.z || 0)) > 34) continue;
        const hb = this.hurtbox(o);
        if (s.x > hb.x0 && s.x < hb.x1 && s.y > hb.y0 && s.y < hb.y1) {
          if (o.takeHit({ from: s.from, dmg: s.dmg, knock: s.knock, dir: Math.sign(s.vx) })) { this.hitstop = 0.06; this.shake = 3; this.spark(s.x, s.y); this.emit('hit', { by: s.from, target: o, dmg: s.dmg }); }
          s.life = 0;
        }
      }
      if (s.y > this.groundY + 20 - (s.z || 0) * 0.42) s.life = Math.min(s.life, 0.02);
    }
    this.shots = this.shots.filter((s) => s.life > 0 && s.x > -50 && s.x < this.stage.width + 50);
    for (const f of this.fx) { f.t += h; if (f.vx) f.x += f.vx * h; }
    { const F = this.fx; let j = 0; for (let i = 0; i < F.length; i++) if (F[i].t < (F[i].kind === 'spark' ? 0.35 : 0.6)) F[j++] = F[i]; F.length = j; }
  }

  render(dt) {
    const ctx = this.ctx2, lc = this.lctx, k = this.k, W = this.canvas.width, H = this.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
    if (!this._direct) { lc.setTransform(1, 0, 0, 1, 0, 0); lc.clearRect(0, 0, W, H); }
    let sx = 0, sy = 0;
    if (this.shake > 0.1) { sx = (Math.random() - 0.5) * this.shake * k; sy = (Math.random() - 0.5) * this.shake * k; this.shake *= Math.pow(0.002, dt); } else this.shake = 0;
    ctx.translate(sx, sy);
    // ground shadows (on the paper, under the cutout layer)
    for (const a of this.actors) {
      const air = clamp(-a.yOff / 120, 0, 0.7), w = (a.B.shoulderW + 30) * a.es * (1 - air * 0.5) * k;
      ctx.globalAlpha = 0.28 * (1 - air) * (a._fade ?? 1);
      ctx.beginPath(); ctx.ellipse(a.x * k, (a.baseY + 2) * k, w, 7 * a.es * k, 0, 0, 7); ctx.fillStyle = '#2a1608'; ctx.fill();
    }
    ctx.globalAlpha = 1;
    // characters, far to near, onto their own layer
    const sorted = this.actors.slice().sort((p, q) => q.z - p.z || p.lane - q.lane);
    if (this._direct) {
      // sprites that already carry their shadow and light: straight onto the canvas, no layer
      for (const a of sorted) {
        if (a._gone) { a._fade = (a._fade ?? 1) - dt * 1.5; if (a._fade <= 0) { this.remove(a); continue; } ctx.globalAlpha = a._fade; }
        a.draw(ctx, k);
        ctx.globalAlpha = 1;
      }
    } else {
    for (const a of sorted) {
      if (a._gone) { a._fade = (a._fade ?? 1) - dt * 1.5; if (a._fade <= 0) { this.remove(a); continue; } lc.globalAlpha = a._fade; }
      lc.setTransform(1, 0, 0, 1, 0, 0);
      a.draw(lc, k);
      lc.globalAlpha = 1;
    }
    lc.setTransform(1, 0, 0, 1, 0, 0);
    // warm or cool the characters with the scene light (only where they are drawn)
    if (this.light && this.light.warmth) {
      lc.globalCompositeOperation = 'source-atop';
      const wm = this.light.warmth;
      lc.fillStyle = wm > 0 ? `rgba(255,170,70,${0.16 * wm})` : `rgba(80,110,200,${-0.16 * wm})`;
      lc.fillRect(0, 0, W, H);
      lc.globalCompositeOperation = 'source-over';
    }
    // paper-cutout drop shadow for the whole layer, then the layer
    ctx.save();
    if (this.cutout) { ctx.shadowColor = 'rgba(42,22,8,0.3)'; ctx.shadowBlur = 4 * k; ctx.shadowOffsetX = 3 * k; ctx.shadowOffsetY = 4 * k; }
    ctx.drawImage(this.layer, 0, 0);
    ctx.restore();
    }
    this._renderTop(ctx, k, W);
  }

  /** what goes over the fighters: projectiles, hit sparks and dust, health bars, emotes, speech */
  _renderTop(ctx, k, W) {
    // projectiles
    for (const s of this.shots) {
      ctx.fillStyle = s.kind === 'orb' ? 'rgba(255,214,90,0.6)' : '#fffaf0'; ctx.strokeStyle = '#6b4a2a';
      for (const p of s.trail) { ctx.beginPath(); ctx.arc(p[0] * k, p[1] * k, (s.kind === 'orb' ? 3 : 1.8) * k, 0, 7); ctx.fill(); if (s.kind !== 'orb') { ctx.lineWidth = 0.6 * k; ctx.stroke(); } }
      if (s.kind === 'arrow') {
        const a = Math.atan2(s.vy, s.vx); ctx.save(); ctx.translate(s.x * k, s.y * k); ctx.rotate(a); ctx.scale(k, k);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-60, 0); ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2.2; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(10, 0); ctx.lineTo(0, 4); ctx.closePath(); ctx.fillStyle = '#f7d36a'; ctx.fill();
        ctx.beginPath(); ctx.moveTo(-60, 0); ctx.lineTo(-67, -5); ctx.lineTo(-64, 0); ctx.lineTo(-67, 5); ctx.closePath(); ctx.fillStyle = '#e8473a'; ctx.fill(); ctx.restore();
      } else { const g = ctx.createRadialGradient(s.x * k, s.y * k, 1, s.x * k, s.y * k, 16 * k); g.addColorStop(0, '#fffbe6'); g.addColorStop(0.5, '#ffd65a'); g.addColorStop(1, 'rgba(255,170,40,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x * k, s.y * k, 16 * k, 0, 7); ctx.fill(); }
    }
    // effects
    for (const f of this.fx) {
      if (f.kind === 'spark') {
        const u = f.t / 0.35, sc = (u < 0.4 ? u / 0.4 : 1 - (u - 0.4) / 0.6) * 1.3; ctx.save(); ctx.translate(f.x * k, f.y * k); ctx.rotate(u * 1.6); ctx.scale(sc * k, sc * k);
        ctx.beginPath(); ctx.moveTo(0, -24); ctx.quadraticCurveTo(3, -3, 24, 0); ctx.quadraticCurveTo(3, 3, 0, 24); ctx.quadraticCurveTo(-3, 3, -24, 0); ctx.quadraticCurveTo(-3, -3, 0, -24); ctx.fillStyle = '#ffd65a'; ctx.fill(); ctx.strokeStyle = '#9a6a00'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
      } else { ctx.globalAlpha = 0.4 * (1 - f.t / 0.6); ctx.beginPath(); ctx.arc(f.x * k, (f.y - f.t * 30) * k, f.r * (1 + f.t * 2) * k, 0, 7); ctx.fillStyle = '#a89070'; ctx.fill(); ctx.globalAlpha = 1; }
    }
    // health, emotes, speech
    for (const a of this.actors) {
      if (a._gone) continue;
      const top = (a.baseY + a.yOff - a.height - 18) * k, x = a.x * k;
      if (this.showHealth && a.team !== 'neutral') {
        const w = 46 * k; ctx.fillStyle = 'rgba(30,20,10,0.35)'; ctx.fillRect(x - w / 2, top - 8 * k, w, 4 * k);
        ctx.fillStyle = a.team === 'hero' ? '#3f9e5a' : '#c4532d'; ctx.fillRect(x - w / 2, top - 8 * k, (w * a.hp) / a.maxHp, 4 * k);
      }
      if (a.emote) drawEmote(ctx, a.emote, x + 34 * a.es * k * a.facing, top + 8 * k, k * a.es * 1.1, a.emoteT, a.facing);
      if (a.sayText) drawBubble(ctx, a.sayText, x, top - 14 * k, k, W);
    }
  }

  /**
   * Model sheet: draw one character at several angles side by side (for checking that it stays
   * on model and that its signature parts read from every side).
   */
  modelSheet(canvas, spec, { angles = [0, 45, 90, 135, 180, -135, -90, -45], emotion = null } = {}) {
    const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
    const fake = { stage: this.stage, groundY: 0, light: this.light, depth: false, zMax: 0, actors: [], _frameDt: 1 / 60, emit() {}, dust() {}, clipEvent() {}, hitCheck() {} };
    const probe = new Actor(fake, spec, { scale: 1 });
    const unit = probe.height * 1.25, k = Math.min(H / unit, W / angles.length / (probe.B.shoulderW * 2.4));
    fake.groundY = (H / k) * 0.94;
    angles.forEach((ang, i) => {
      const a = new Actor(fake, spec, { scale: 1, x: (W / k) * ((i + 0.5) / angles.length) });
      a.turnTo(ang);
      if (emotion) a.feel(emotion, 1);
      a.p.yaw = ang; a._bodyYawT = ang;
      for (let n = 0; n < 160; n++) a.step(1 / 120);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 0.22; ctx.beginPath(); ctx.ellipse(a.x * k, fake.groundY * k + 2, (a.B.shoulderW + 24) * k, 6 * k, 0, 0, 7); ctx.fillStyle = '#2a1608'; ctx.fill(); ctx.globalAlpha = 1;
      a.draw(ctx, k);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#5a6178'; ctx.font = `${Math.max(10, 12 * k)}px system-ui, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText(`${ang}°`, a.x * k, H - 4);
    });
  }
  destroy() {
    hooks.emit('arena:destroy', this);
    this._off?.(); this._unmanage?.(); this._ro.disconnect(); this.canvas.remove(); this.unbindKeys();
    memory.releaseAll(this); freeCanvas(this.canvas); freeCanvas(this.layer);
  }
}

function drawEmote(ctx, type, x, y, s, t, facing = 1) {
  const a = t < 0.15 ? t / 0.15 : t > 1.25 ? Math.max(0, (1.6 - t) / 0.35) : 1, pop = t < 0.2 ? 0.5 + (t / 0.2) * 0.7 : 1.2 - Math.min(0.2, (t - 0.2) * 0.4);
  ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y - t * 10 * s); ctx.scale(s * pop, s * pop);
  drawMark(ctx, type, -31 * facing, 30, t);   // bhava-look.js: the same marks the Figure draws
  ctx.restore();
}
function drawBubble(ctx, text, x, y, k, W) {
  const fs = 18 * k; ctx.font = `${fs}px Kalam, "Comic Sans MS", cursive`;
  const w = ctx.measureText(text).width + fs * 1.2, h = fs * 1.7, bx = clamp(x - w / 2, 4, W - w - 4), by = y - h;
  ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = '#2a1d1a'; ctx.lineWidth = 2 * k;
  ctx.beginPath(); ctx.roundRect(bx, by, w, h, h * 0.4); ctx.moveTo(x - fs * 0.3, by + h); ctx.lineTo(x, by + h + fs * 0.6); ctx.lineTo(x + fs * 0.3, by + h); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#2a1d1a'; ctx.fillText(text, bx + fs * 0.6, by + h * 0.68);
}
Arena.bhavaName = 'Arena'; Actor.bhavaName = 'Actor';
