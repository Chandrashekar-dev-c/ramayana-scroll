/*!
 * Bhava Reactions: blocking, dodging, stumbling, falling and getting up, hands that stay planted on
 * something, and eyes that keep track of someone.
 *
 *   rama.block();               // guard up: hits are blocked (a spark, a small push, no hurt)
 *   rama.block(false);          // guard down
 *   await rama.dodge(tataka);   // a quick step back and lean away from her
 *   await rama.stumble(tataka); // knocked off balance: two steps back, arms out, recover
 *   await rama.fall(tataka);    // knocked down: stays down until...
 *   await rama.getUp();
 *   rama.hit({ from, power });  // power 1 a recoil (as before), 1.6+ a stumble, 2.4+ a fall
 *   rama.reach(1, { x: 640, y: 380 });      // right hand to a point (or a character, or a function)
 *   rama.reach(1, sita, { at: 'shoulder' }); // a hand on her shoulder, following her (steps in if too far)
 *   rama.reach(1, null);                     // let go
 *   rama.watchChar(sita);       // keep looking at her as she moves
 *
 * Characters stay on their feet by themselves: the walk already plants each foot where it lands.
 * Events: 'blocked', 'dodge', 'stumble', 'fall', 'up'. Written as an add-on (bhava-addons.js).
 */
import { gsap, clamp, wait } from './bhava.js';
import { Figure, POSES, POSE_BASE } from './bhava-figure.js';
import { POSES3, POSE3_BASE } from './bhava-angles.js';
import { defineAddon, use } from './bhava-addons.js';

const R = Math.PI / 180;
const sideOf = (fig, from) => (from && from.x != null ? Math.sign(fig.x - from.x) || -fig.facing : -fig.facing);
const k3 = (o) => ({ ...POSE3_BASE, ...o });

POSES.block = POSES.block || { armL: 40, elbowL: 128, armR: 52, elbowR: 118, wL: 1, wR: 1, spine: -4, headTilt: -3, hipL: 10, hipR: 12, kneeL: 10, kneeR: 10, handL: 'fist', handR: 'fist' };
POSES3.block = POSES3.block || { aP0: 64, aR0: 10, e0: 118, aP1: 78, aR1: 8, e1: 104, w0: 1, w1: 1, lP0: 14, k0: 14, lP1: -12, k1: 10, spine: -6, nod: 6 };

/** 2-bone IK in a plane: angles (deg) of the upper limb from straight down toward +x, and the bend */
function ik2(sx, sy, tx, ty, L1, L2) {
  const dx = tx - sx, dy = ty - sy, d = clamp(Math.hypot(dx, dy), Math.abs(L1 - L2) + 0.01, L1 + L2 - 0.01);
  const phi = Math.atan2(dx, dy) / R;
  const A = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)) / R;
  const Bn = Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1)) / R;
  return { up: phi - A, down: phi + A, bend: 180 - Bn };
}

use(defineAddon({
  name: 'reactions',
  requires: ['combat'],
  install(api) {
    api.wrap(Figure, 'hit', (hit) => function (o = {}) {
      const power = o.power ?? 1;
      if (this._blocking) return this._blocked(o);
      if (this._down) return this;
      if (power >= 2.4) { this.fall(o.from ?? o); return this; }
      const r = hit.call(this, o);
      if (power >= 1.6) gsap.delayedCall(0.2, () => this.stumble(o.from ?? o, { power: power / 1.6 }));
      return r;
    });

    api.extend(Figure, {
      block(on = true) {
        if (on === this._blocking) return this;
        this._blocking = on;
        if (on) { this._preBlock = this.currentPose || 'stand'; this._acting = (this._acting || 0) + 1; this.pose('block', { duration: 0.12 }); }
        else { this._acting = Math.max(0, (this._acting || 0) - 1); this.pose(this._preBlock || 'stand', { duration: 0.25 }); }
        return this;
      },
      _blocked({ from, x, power = 1 } = {}) {
        const dir = sideOf(this, from ?? { x });
        this._run('move', gsap.timeline().to(this, { x: this.x + dir * 12 * this.scale * power, duration: 0.18, ease: 'power2.out' }));
        this._run('body', gsap.timeline().to(this.motion, { sq: 0.06, duration: 0.05 }).to(this.motion, { sq: 0, duration: 0.3, ease: 'elastic.out(1,0.4)' }));
        if (this._impact) {
          const hx = this.x - dir * this.B.shoulderW * 0.6 * this.scale, hy = this.y + (this.metrics.headY + this.H.h * 2.4) * this.scale;
          try { this._impact({ x: hx, y: hy }, { power: 0.6 }); } catch (e) { /* no spark drawn */ }
        }
        this.emit('blocked', { from, character: this });
        return this;
      },
      /** a quick step back and lean away (from: who or where the danger is) */
      async dodge(from, { distance = 70 } = {}) {
        const dir = sideOf(this, from), A = this.act3, M = this.motion, tempo = this.personality.tempo;
        this._acting = (this._acting || 0) + 1;
        this.emit('dodge', { character: this, from });
        const lean = k3({ spine: -26, nod: -10, aP0: 40, aR0: 30, e0: 50, aP1: -20, aR1: 30, e1: 40, lP0: 24, k0: 30, lP1: -20, k1: 20, w0: 1, w1: 1 });
        if (A) this._run('recoil', gsap.timeline().to(A, { ...lean, w: 1, duration: 0.08 / tempo }).to(A, { w: 0, duration: 0.35 / tempo, delay: 0.12 }));
        this._run('body', gsap.timeline().to(M, { y: -14, duration: 0.12 / tempo, ease: 'power2.out' }).to(M, { y: 0, duration: 0.16 / tempo, ease: 'power2.in' }));
        await this._run('move', gsap.timeline().to(this, { x: this.x + dir * distance * this.scale, duration: 0.28 / tempo, ease: 'power3.out' }));
        await wait(0.2 / tempo);
        this._acting = Math.max(0, this._acting - 1);
        return this;
      },
      /** knocked off balance: two steps back with the arms out, then back to standing */
      async stumble(from, { power = 1 } = {}) {
        if (this._down) return this;
        const dir = sideOf(this, from), A = this.act3, tempo = this.personality.tempo;
        this._acting = (this._acting || 0) + 1;
        this.emit('stumble', { character: this, from });
        const a = k3({ spine: -22, nod: -12, aP0: 110, aR0: 60, e0: 30, aP1: 60, aR1: 70, e1: 20, lP0: -20, k0: 10, lP1: 24, k1: 30, w0: 1, w1: 1 });
        const b = k3({ spine: -14, nod: -6, aP0: 60, aR0: 70, e0: 20, aP1: 120, aR1: 55, e1: 30, lP0: 22, k0: 30, lP1: -18, k1: 12, w0: 1, w1: 1 });
        if (A) this._run('recoil', gsap.timeline().to(A, { ...a, w: 1, duration: 0.12 / tempo }).to(A, { ...b, duration: 0.18 / tempo }).to(A, { ...a, duration: 0.16 / tempo }).to(A, { w: 0, duration: 0.4 / tempo }));
        const step = 26 * this.scale * power;
        await this._run('move', gsap.timeline()
          .to(this, { x: this.x + dir * step, duration: 0.2 / tempo, ease: 'power2.out' })
          .to(this, { x: this.x + dir * step * 1.8, duration: 0.22 / tempo, ease: 'power2.out' })
          .to(this, { x: this.x + dir * step * 2.2, duration: 0.25 / tempo, ease: 'power1.out' }));
        await wait(0.25 / tempo);
        this._acting = Math.max(0, this._acting - 1);
        return this;
      },
      /** knocked down: the body goes over backwards (away from `from`) and stays down until getUp() */
      async fall(from, { stayDown = true } = {}) {
        if (this._down) return this;
        const dir = sideOf(this, from), A = this.act3, M = this.motion, tempo = this.personality.tempo;
        this._down = true; this._acting = (this._acting || 0) + 1;
        this._blocking = false;
        this.emit('fall', { character: this, from });
        if (from && from.x != null && this.setAngle) { const mode = this.angleMode; this.setAngle(90 * -dir); this.angleMode = mode; this._wantDir = -dir; }
        const flail = k3({ spine: -30, nod: -20, aP0: 150, aR0: 40, e0: 30, aP1: 130, aR1: 50, e1: 40, lP0: 40, k0: 30, lP1: 10, k1: 20, w0: 1, w1: 1 });
        const flat = k3({ spine: 0, nod: -6, aP0: 170, aR0: 20, e0: 10, aP1: 160, aR1: 30, e1: 20, lP0: 6, k0: 8, lP1: 0, k1: 4, w0: 1, w1: 1 });
        // the side drawing faces -dir, so "backwards" is a turn of +90 in its own terms
        const rot = 90 * -dir * this.facing * this.facing * (this.facing === -dir ? -1 : 1);
        if (A) this._run('recoil', gsap.timeline().to(A, { ...flail, w: 1, duration: 0.1 }).to(A, { ...flat, duration: 0.4 }));
        this._run('move', gsap.timeline().to(this, { x: this.x + dir * 50 * this.scale, duration: 0.5, ease: 'power2.out' }));
        // its own channel: a reaction's squash on 'body' must not cut the fall short
        await this._run('down', gsap.timeline()
          .to(M, { rot: rot, duration: 0.45 / tempo, ease: 'power2.in' })
          .to(M, { y: -10, duration: 0.08 }).to(M, { y: 0, duration: 0.2, ease: 'bounce.out' }));
        gsap.delayedCall(0.06, () => this.react(this.personality.hitReaction, 1, { source: 'hit' }));
        if (!stayDown) { await wait(0.8); await this.getUp(); }
        return this;
      },
      /** back up after a fall */
      async getUp() {
        if (!this._down) return this;
        const A = this.act3, M = this.motion, tempo = this.personality.tempo;
        const crouch = k3({ lP0: 50, k0: 90, lP1: 40, k1: 80, aP0: 40, aR0: 20, e0: 30, aP1: 30, aR1: 20, e1: 30, spine: 20, nod: 8, w0: 1, w1: 1 });
        if (A) this._run('recoil', gsap.timeline().to(A, { ...crouch, w: 1, duration: 0.3 / tempo }).to(A, { w: 0, duration: 0.4 / tempo, delay: 0.25 / tempo }));
        await this._run('down', gsap.timeline().to(M, { rot: 0, duration: 0.55 / tempo, ease: 'power2.inOut' }));
        M.rot = 0;
        await wait(0.3 / tempo);
        this._down = false; this._acting = Math.max(0, (this._acting || 0) - 1);
        this.emit('up', { character: this });
        return this;
      },
      get isDown() { return !!this._down; },
      get isBlocking() { return !!this._blocking; },

      /**
       * Plant a hand on something: hand 0 (left) or 1 (right); target a point { x, y }, a character
       * (opts.at: 'shoulder' | 'head' | 'hand' | 'waist'), a function returning a point, or null to let go.
       */
      reach(hand, target, { at = 'shoulder', approach = true } = {}) {
        this._reach = this._reach || [null, null];
        if (target == null) {
          if (this._reach[hand]) { this._reach[hand] = null; if (!this._reach[0] && !this._reach[1]) this.pose(this.currentPose || 'stand', { duration: 0.3 }); }
          return this;
        }
        const fn = typeof target === 'function' ? target : target.headPos ? () => pointOn(target, at) : () => target;
        this._reach[hand] = fn;
        // out of arm's reach: step in close enough first (approach: false to stay put)
        const p = fn();
        if (p && approach) {
          const arm = (this.B.upperArm + this.B.foreArm) * this.scale, dx = p.x - this.x, v = this._viewNow;
          // stand where the arm is nearly straight: the front drawing reaches from its shoulder, a 3/4 arm is foreshortened
          const near = v === 'q' ? arm * 0.8 : v === 'side' ? arm * 0.85 : arm * 0.92 + this.B.shoulderW * 0.4 * this.scale;
          if (Math.abs(dx) > near) return this.walkTo(p.x - Math.sign(dx) * near, { speed: 110 }).then(() => this);
        }
        return this;
      },
      /** keep looking at a character as it moves (null: stop) */
      watchChar(other) {
        if (!other) return this.lookAhead();
        return this.follow(() => other.headPos);
      },
    });

    // each frame, after the drawing: aim the reaching arms for the next frame
    api.on('figure:update', (f) => { if (f._reach && (f._reach[0] || f._reach[1])) aimArms(f); });
  },
}));

function pointOn(o, at) {
  const s = o.scale, m = o.metrics;
  if (at === 'head') {
    // the crown of the head where it is drawn now (kneeling, bowing too)
    const J = o._J, M = o._rootM;
    if (J && J.headM && M && J.headM.multiply) { const p = M.multiply(J.headM).transformPoint(new DOMPoint(0, -(o.H ? o.H.h : 40) * 0.75)); return { x: p.x, y: p.y }; }
    return { x: o.x, y: o.y + m.headY * s };
  }
  if (at === 'waist') return { x: o.x, y: o.y + (m.headY * 0.45) * s };
  if (at === 'hand') return { x: o.x + o.facing * o.B.shoulderW * 0.6 * s, y: o.y + m.headY * 0.4 * s };
  return { x: o.x - o.facing * o.B.shoulderW * 0.35 * s, y: o.y + (m.headY + o.H.h * 1.7) * s }; // shoulder
}

function aimArms(f) {
  const J = f._J, m = f._rootM; if (!J || !m || !J.S.length) return;
  const inv = m.inverse(), B = f.B, L1 = B.upperArm, L2 = B.foreArm + 5 * B.handS;
  const front = f._viewNow === 'front' || !f.views;
  for (let i = 0; i < 2; i++) {
    const fn = f._reach[i]; if (!fn) continue;
    const p = fn(); if (!p) continue;
    const q = inv.transformPoint(new DOMPoint(p.x, p.y)), S = J.S[i];
    if (front) {
      // front drawing: arm angle from straight down, outward for this side; elbow bends inward
      const s = i ? 1 : -1, sol = ik2(0, 0, s * (q.x - S[0]), q.y - S[1], L1, L2);
      const Z = f.poseState, a = clamp(sol.down, -40, 175);
      Z[i ? 'armR' : 'armL'] = a; Z[i ? 'elbowR' : 'elbowL'] = clamp(sol.bend, 0, 170); Z[i ? 'wR' : 'wL'] = 1;
    } else {
      // turned drawings: pitch forward from straight down, elbow bends up toward the front
      // the forward swing shows foreshortened in the 3/4 drawing (by about sin of the turn)
      const fz = Math.max(0.5, Math.sin(Math.min(90, Math.abs(f.angle ?? 90)) * R));
      const sol = ik2(0, 0, (q.x - S[0]) / fz, q.y - S[1], L1, L2), Z = f.pose3;
      Z['aP' + i] = clamp(sol.up, -60, 175); Z['e' + i] = clamp(sol.bend, 0, 160); Z['aR' + i] = 6; Z['w' + i] = 1;
      const Zw = f.poseState; Zw[i ? 'wR' : 'wL'] = 1;
    }
  }
}
