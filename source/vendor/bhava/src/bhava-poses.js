/*!
 * Bhava Poses: sitting, kneeling, carrying, giving, embracing and throwing, and poses that blend.
 *
 *   rama.pose('sit');                         // cross-legged on the ground (reads from the front)
 *   rama.pose('sitChair');                    // on a seat; shown in 3/4, where a seated body reads
 *   rama.pose('kneel');                       // one knee down
 *   rama.pose('carry'); rama.pose('give'); rama.pose('embrace');
 *   rama.pose('think', { only: 'arms' });     // arms only: the legs keep what they were doing
 *   rama.blendPose({ sit: 1, namaste: 1 }, { only: { namaste: 'arms', sit: 'legs' } });
 *   rama.blendPose({ guard: 0.5, stand: 0.5 });  // halfway between two poses
 *   await rama.throw(tataka, { object: 'stone' }); // wind up, release, an arc, a hit
 *
 * Every pose has a drawing for the front (v1 rig) and for the turned views. Poses that read badly
 * from the front (a seat, a kneel, an embrace, a throw) say which drawing they rest in: as a 2D
 * animator would, the character turns to the 3/4 or side view to sit down, and back to the front
 * when it stands. Written as an add-on (bhava-addons.js).
 */
import { gsap, el, clamp, wait } from './bhava.js';
import { Figure, POSES, POSE_BASE } from './bhava-figure.js';
import { POSES3, POSE3_BASE } from './bhava-angles.js';
import { defineAddon, use } from './bhava-addons.js';

const NEW_POSES = {
  sit:          { hipL: 80, hipR: 80, kneeL: 164, kneeR: 164, armL: 30, elbowL: 62, armR: 30, elbowR: 62, wL: 1, wR: 1, spine: 2, handL: 'open', handR: 'open' },
  sitChair:     { hipL: 6, hipR: 6, kneeL: 0, kneeR: 0, armL: 14, elbowL: 50, armR: 14, elbowR: 50, wL: 1, wR: 1 },
  kneel:        { hipL: 8, hipR: 4, kneeL: 0, kneeR: 0, armL: 10, elbowL: 30, armR: 10, elbowR: 30, wL: 1, wR: 1, spine: 3 },
  carry:        { armL: 26, elbowL: 112, armR: 26, elbowR: 112, wL: 1, wR: 1, spine: -4, handL: 'grip', handR: 'grip' },
  give:         { armR: 58, elbowR: 26, wR: 1, handR: 'flat', spine: 3, headTilt: 3 },
  receive:      { armL: 50, elbowL: 34, armR: 50, elbowR: 34, wL: 1, wR: 1, handL: 'flat', handR: 'flat', spine: 2 },
  embrace:      { armL: 64, elbowL: 104, armR: 64, elbowR: 104, wL: 1, wR: 1, spine: 5, headTilt: 5, handL: 'open', handR: 'open' },
  throwWind:    { armR: 160, elbowR: 64, armL: 50, elbowL: 20, wL: 1, wR: 1, spine: -7, hipL: 12, hipR: 16, kneeL: 8, kneeR: 12, handR: 'grip', handL: 'open' },
  throwRelease: { armR: 96, elbowR: 2, armL: 14, elbowL: 40, wL: 1, wR: 1, spine: 9, hipL: 14, hipR: 18, kneeL: 16, kneeR: 8, handR: 'open', handL: 'open' },
};
const NEW_POSES3 = {
  sit:          { lP0: 88, lR0: 40, k0: 166, lP1: 88, lR1: 40, k1: 168, aP0: 34, aR0: 16, e0: 54, aP1: 34, aR1: 16, e1: 54, w0: 1, w1: 1, spine: 4 },
  sitChair:     { lP0: 88, lR0: 4, k0: 92, lP1: 84, lR1: 4, k1: 88, aP0: 26, aR0: 6, e0: 64, aP1: 26, aR1: 6, e1: 64, w0: 1, w1: 1, spine: -2 },
  kneel:        { lP0: 78, lR0: 3, k0: 84, lP1: -6, lR1: 3, k1: 100, aP0: 12, aR0: 10, e0: 30, aP1: 12, aR1: 10, e1: 30, w0: 1, w1: 1, spine: 3, nod: 4 },
  carry:        { aP0: 42, aR0: 12, e0: 84, aP1: 42, aR1: 12, e1: 84, w0: 1, w1: 1, spine: -5 },
  give:         { aP1: 72, aR1: 6, e1: 16, w1: 1, spine: 5, nod: 4 },
  receive:      { aP0: 60, aR0: 10, e0: 24, aP1: 60, aR1: 10, e1: 24, w0: 1, w1: 1, spine: 4 },
  embrace:      { aP0: 82, aR0: 30, e0: 88, aP1: 82, aR1: 30, e1: 88, w0: 1, w1: 1, spine: 7, nod: 5 },
  throwWind:    { aP1: -52, aR1: 30, e1: 72, aP0: 54, aR0: 10, e0: 30, w0: 1, w1: 1, lP0: 22, k0: 12, lP1: -16, k1: 10, spine: -10 },
  throwRelease: { aP1: 122, aR1: 4, e1: 6, aP0: -22, aR0: 10, e0: 30, w0: 1, w1: 1, lP0: 26, k0: 22, lP1: -22, k1: 16, spine: 14 },
};
/** the drawing a pose rests in (degrees: 45 = 3/4, 90 = side). Poses not listed rest in the front view. */
export const POSE_VIEWS = { sitChair: 45, kneel: 45, give: 45, receive: 45, embrace: 45, throwWind: 90, throwRelease: 90 };

const ARM_KEYS = ['armL', 'armR', 'elbowL', 'elbowR', 'wL', 'wR'], LEG_KEYS = ['hipL', 'hipR', 'kneeL', 'kneeR'];
const ARM3 = ['aP0', 'aR0', 'e0', 'aP1', 'aR1', 'e1', 'w0', 'w1'], LEG3 = ['lP0', 'lR0', 'k0', 'lP1', 'lR1', 'k1'];
const FRONT_KEYS = [...ARM_KEYS, ...LEG_KEYS, 'spine', 'headTilt'], TURN_KEYS = [...ARM3, ...LEG3, 'spine', 'nod'];
const partKeys = (only, turned) => only === 'arms' ? (turned ? ARM3 : ARM_KEYS) : only === 'legs' ? (turned ? LEG3 : LEG_KEYS) : turned ? TURN_KEYS : FRONT_KEYS;

/** Define a pose for both rigs at once: front channels, turned-view channels, and the view it rests in. */
export function defineFullPose(name, front, turned = {}, { view = 0 } = {}) {
  POSES[name] = front; POSES3[name] = turned;
  if (view) POSE_VIEWS[name] = view; else delete POSE_VIEWS[name];
}

/** the channels of a weighted mix of poses (only: one 'arms' / 'legs' per pose, or for all) */
function mixPoses(weights, only, base, table, turned) {
  const out = {}, sum = {};
  for (const name in weights) {
    const w = weights[name]; if (!(w > 0)) continue;
    const p = { ...base, ...(table[name] || {}) }, o = typeof only === 'object' && only ? only[name] : only;
    for (const k of partKeys(o, turned)) { out[k] = (out[k] || 0) + p[k] * w; sum[k] = (sum[k] || 0) + w; }
  }
  for (const k in out) out[k] /= sum[k];
  return out;
}

use(defineAddon({
  name: 'poses',
  requires: ['angles'],
  install(api) {
    for (const k in NEW_POSES) if (!POSES[k]) POSES[k] = NEW_POSES[k];
    for (const k in NEW_POSES3) if (!POSES3[k]) POSES3[k] = NEW_POSES3[k];

    api.wrap(Figure, 'pose', (pose) => function (name, opts = {}) {
      this._restAngle = POSE_VIEWS[name] || 0;
      if (!opts.only) return pose.call(this, name, opts);
      return this.blendPose({ [name]: 1 }, opts);
    });

    api.extend(Figure, {
      /**
       * Blend poses: blendPose({ guard: 0.5, stand: 0.5 }), or put parts together:
       * blendPose({ sit: 1, namaste: 1 }, { only: { sit: 'legs', namaste: 'arms' } }).
       * opts: { only: 'arms' | 'legs' | { [pose]: 'arms' | 'legs' }, duration, ease }
       */
      blendPose(weights, { only = null, duration = 0.45, ease = 'power2.inOut' } = {}) {
        const names = Object.keys(weights).filter((n) => weights[n] > 0);
        if (!names.length) return Promise.resolve();
        const top = names.reduce((a, b) => (weights[b] > weights[a] ? b : a));
        const dur = duration / this.personality.tempo;
        const front = mixPoses(weights, only, POSE_BASE, POSES, false);
        // hands: from the pose that sets the arms (the heaviest one)
        const armsFrom = typeof only === 'object' && only ? names.find((n) => only[n] === 'arms') || top : top;
        const P = { ...POSE_BASE, ...(POSES[armsFrom] || {}) };
        if (only !== 'legs') this.hands = [P.handL, P.handR];
        this.currentPose = names.length === 1 ? names[0] : names.join('+');
        const legsFrom = typeof only === 'object' && only ? names.find((n) => only[n] === 'legs') || top : top;
        this._restAngle = POSE_VIEWS[legsFrom] || POSE_VIEWS[armsFrom] || 0;
        if (this.pose3) gsap.to(this.pose3, { ...mixPoses(weights, only, POSE3_BASE, POSES3, true), duration: dur, ease, overwrite: 'auto' });
        return this._run('pose', gsap.timeline().to(this.poseState, { ...front, duration: dur, ease }));
      },
      sit(opts) { return this.pose('sit', opts); },
      sitChair(opts) { return this.pose('sitChair', opts); },
      kneel(opts) { return this.pose('kneel', opts); },
      /** back on the feet: the character's own resting pose */
      standUp(opts) { return this.pose(this.spec.pose || 'stand', opts); },

      /**
       * Throw something at a character or a point: wind up, release, a little arc, a hit.
       * opts: { object: 'stone' | 'fruit' | 'flower' | an SVG string, speed, power }. Resolves with whoever it hit.
       */
      async throw(target, { object = 'stone', speed = 900, power = 1 } = {}) {
        if (this._throwing) return null;
        this._throwing = true;
        const tgtChar = target && target.headPos ? target : null;
        const T = tgtChar ? { x: tgtChar.x, y: tgtChar.y + tgtChar.metrics.headY * tgtChar.scale * 0.5 } : target;
        const d = Math.sign(T.x - this.x) || this.facing;
        if (d !== this.facing) this.face(d);
        this.lookAt(T.x, T.y);
        const tempo = this.personality.tempo, prev = this.currentPose || 'stand';
        this._striking = true; // acting: the side drawing
        await this.pose('throwWind', { duration: 0.28 });
        await wait(0.08 / tempo);
        this.pose('throwRelease', { duration: 0.1 });
        await wait(0.06 / tempo);
        const from = { x: this.x + d * this.B.shoulderW * 0.7 * this.scale, y: this.y + (this.metrics.headY + this.H.h * 1.6) * this.scale };
        const hit = await flyObject(this, from, T, { object, speed, tgtChar, power });
        await wait(0.2 / tempo);
        this._striking = false; this._throwing = false;
        this.pose(prev === 'throwRelease' || prev === 'throwWind' ? 'stand' : prev);
        this.lookAhead();
        return hit;
      },
    });
  },
}));

const OBJECTS = {
  stone: (g, P) => el('ellipse', { rx: 6, ry: 5, fill: '#9a8f84', stroke: P.line || '#2a1d1a', 'stroke-width': 1.2 }, g),
  fruit: (g, P) => { el('circle', { r: 6.5, fill: '#f0a020', stroke: P.line || '#2a1d1a', 'stroke-width': 1.2 }, g); el('path', { d: 'M0,-6 q2,-4 5,-4', fill: 'none', stroke: '#4a7a2a', 'stroke-width': 1.6 }, g); },
  flower: (g) => { for (let i = 0; i < 5; i++) el('ellipse', { rx: 3, ry: 5.5, fill: '#f06d8a', transform: `rotate(${i * 72}) translate(0,-4)` }, g); el('circle', { r: 2.4, fill: '#f7d36a' }, g); },
};

function flyObject(fig, from, to, { object, speed, tgtChar, power }) {
  const st = fig.stage, g = el('g', { 'pointer-events': 'none' }, st.layers.fx), P = fig.pal || {};
  const body = el('g', {}, g);
  if (typeof object === 'string' && OBJECTS[object]) OBJECTS[object](body, P); else body.innerHTML = String(object);
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const top = Math.min(from.y, to.y) - dist * 0.28;
  const o = { t: 0 }, spin = (Math.random() < 0.5 ? -1 : 1) * 540;
  return new Promise((res) => gsap.to(o, {
    t: 1, duration: clamp(dist / speed, 0.3, 1.1), ease: 'none',
    onUpdate: () => {
      const t = o.t, u = 1 - t, x = from.x + (to.x - from.x) * t, y = u * u * from.y + 2 * u * t * top + t * t * to.y;
      body.setAttribute('transform', `translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${(t * spin).toFixed(0)})`);
    },
    onComplete: () => {
      const victim = tgtChar || st.actors.find((a) => a !== fig && Math.abs(a.x - to.x) < 34 * a.scale && to.y > a.y + a.metrics.topY * a.scale - 10 && to.y < a.y + 6);
      st.emit('hit', { x: to.x, y: to.y, by: fig, target: victim || null, object });
      if (victim && object !== 'flower') victim.hit({ from: fig, power });
      gsap.to(body, { opacity: 0, duration: 0.25, delay: object === 'flower' ? 0.6 : 0.05, onComplete: () => g.remove() });
      res(victim || null);
    },
  }));
}
