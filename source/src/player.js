// Rama under the player's hands: run, jump (higher while held), climb trunks and vines, ride drifting
// logs, fall in the water. Physics runs at a fixed 60 steps a second; the drawing follows.
// The library draws and acts (drawn side and back views, keyed jump poses, squash, dust); this file
// owns the rules, as Bhava intends.
import * as Bhava from 'bhava/index.js';
const { gsap, POSE3_BASE } = Bhava;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

export const TUNE = {
  run: 270, accel: 2400, decel: 3000, airAccel: 1500,
  gravity: 2500, jumpV: 830, cut: 0.45, maxFall: 1500,
  coyote: 0.1, buffer: 0.13, climb: 165, footR: 12, headH: 150, step: 28,
};

const K3 = (v) => ({ ...POSE3_BASE, ...v });
// key drawings for the turned rig, as an animator would key a jump: stretch, tuck, open, land
const KEYS = {
  stretch: K3({ lP0: -10, lP1: -20, k0: 4, k1: 12, aP0: 150, aR0: 14, e0: 12, aP1: 120, aR1: 20, e1: 26, spine: -8, nod: -6 }),
  tuck: K3({ lP0: 74, lP1: 96, k0: 112, k1: 128, aP0: 46, aR0: 22, e0: 100, aP1: 34, aR1: 26, e1: 96, spine: 12, nod: 4 }),
  open: K3({ lP0: 20, lP1: -12, k0: 26, k1: 40, aP0: 60, aR0: 60, e0: 30, aP1: 40, aR1: 60, e1: 34, spine: 2, nod: -2 }),
  land: K3({ lP0: 40, lP1: 26, k0: 84, k1: 70, aP0: 14, aR0: 36, e0: 44, aP1: 10, aR1: 36, e1: 44, spine: 22, nod: 8 }),
  climbA: K3({ aP0: 168, aR0: 16, e0: 30, aP1: 120, aR1: 22, e1: 84, lP0: 54, lR0: 14, k0: 82, lP1: 8, lR1: 14, k1: 18, spine: 4, nod: -10 }),
  climbB: K3({ aP0: 120, aR0: 22, e0: 84, aP1: 168, aR1: 16, e1: 30, lP0: 8, lR0: 14, k0: 18, lP1: 54, lR1: 14, k1: 82, spine: 4, nod: -10 }),
  hang: K3({ aP0: 160, aR0: 14, e0: 40, aP1: 160, aR1: 14, e1: 40, lP0: 14, lR0: 10, k0: 30, lP1: 26, lR1: 10, k1: 44, spine: 2, nod: -8 }),
};
const A3KEYS = Object.keys(POSE3_BASE);
function setA(A, a, b, t, w) { for (const k of A3KEYS) A[k] = lerp(a[k], b[k], t); A.w = w; }

export class Player {
  constructor(game, fig) {
    this.g = game; this.f = fig;
    this.x = fig.x; this.y = fig.y; this.vx = 0; this.vy = 0;
    this.mode = 'ground'; this.dir = 1;
    this.coyote = 0; this.buffer = 0; this.grabCool = 0; this.climbPh = 0;
    this.support = null; this.lastGroundY = this.y;
    this.control = false; this.falls = 0;
    // the world keeps every cast member on the terrain; Rama stands on logs and branches too,
    // so his y is ours: the world's writes are ignored while we drive him
    let py = fig.y; this.lockY = true;
    Object.defineProperty(fig, 'y', { get: () => py, set: (v) => { if (!this.lockY) py = v; }, configurable: true });
    this._setY = (v) => { py = v; };
  }
  get L() { return this.g.level; }
  get world() { return this.g.world; }

  /** put Rama at x (on whatever is under x), standing */
  place(x, y) {
    this.x = x; this.vx = 0; this.vy = 0;
    this.y = y ?? this.floorAt(x, -1e4).y;
    this.mode = 'ground'; this.support = null; this.lastGroundY = this.y;
    this.f.x = x; this._setY(this.y); this.f.motion.y = 0; this.f.motion.walk = 0;
    this.f.angleMode = 'auto'; this.f._jumping = false; this.f.act3.w = 0;
  }

  /* ───────────── the shapes of the level ───────────── */
  /** the highest surface at x that is at or below feet height yFrom (bigger y is lower) */
  floorAt(x, yFrom, oneWayFrom = yFrom) {
    const L = this.L, r = TUNE.footR;
    let best = { y: this.world.groundAt(x), kind: 'terrain' };
    for (const s of L.solids) if (x > s.x0 - r && x < s.x1 + r && s.y >= yFrom - 2 && s.y < best.y) best = { y: s.y, kind: 'solid', ref: s };
    for (const p of L.platforms) if (x > p.x0 - r && x < p.x1 + r && p.y >= oneWayFrom - 2 && p.y < best.y) best = { y: p.y, kind: 'platform', ref: p };
    for (const m of L.movers || []) if (x > m.x - m.w / 2 - r && x < m.x + m.w / 2 + r && m.y >= oneWayFrom - 2 && m.y < best.y) best = { y: m.y, kind: 'mover', ref: m };
    return best;
  }
  /** can't walk from x0 to x1 at feet height y? returns the x to stop at, or null */
  wallBetween(x0, x1, y) {
    const r = TUNE.footR + 4, head = y - TUNE.headH;
    for (const s of this.L.solids) {
      if (y <= s.y + 3 || head >= s.bottom) continue;
      if (x0 <= s.x0 - r && x1 > s.x0 - r) return s.x0 - r;
      if (x0 >= s.x1 + r && x1 < s.x1 + r) return s.x1 + r;
    }
    // the ground itself rising faster than a step: a cliff
    const d = Math.sign(x1 - x0);
    if (d && this.world.groundAt(x1 + d * r) < y - TUNE.step) return x0;
    return null;
  }
  climbNear(x, y) {
    for (const c of this.L.climbs) {
      const hands = y - 120;
      if (Math.abs(x - c.x) < 30 && y > c.y0 - 4 && hands < c.y1 + 6) return c;
    }
    return null;
  }
  water(x) { const w = this.L.water; return w && x > w.x0 && x < w.x1 ? w : null; }

  /* ───────────── one fixed step ───────────── */
  step(dt, I) {
    const T = TUNE, f = this.f;
    this.grabCool = Math.max(0, this.grabCool - dt);
    if (this.mode === 'dead' || this.mode === 'script') return;
    const want = this.control ? (I.right ? 1 : 0) - (I.left ? 1 : 0) : 0;
    if (this.control && I.jumpPressed) this.buffer = T.buffer; else this.buffer = Math.max(0, this.buffer - dt);
    if (want) this.dir = want;

    if (this.mode === 'climb') return this._climb(dt, I, want);

    // carried by a drifting log
    if (this.mode === 'ground' && this.support && this.support.kind === 'mover') {
      const m = this.support.ref; this.x += m.dx;
    }
    // run
    const acc = this.mode === 'ground' ? (want ? T.accel : T.decel) : T.airAccel;
    this.vx += clamp(want * T.run - this.vx, -acc * dt, acc * dt);
    let nx = this.x + this.vx * dt;
    const wall = this.wallBetween(this.x, nx, this.y);
    if (wall != null) { nx = wall; this.vx = 0; }
    this.x = clamp(nx, 30, this.world.WW - 30);

    if (this.mode === 'ground') {
      const fl = this.floorAt(this.x, this.y - T.step);
      if (fl.y - this.y > 22 || (fl.kind === 'terrain' && this.water(this.x) && fl.y > this.water(this.x).y)) {
        // walked off an edge (or into the water): fall, with a moment of grace to still jump
        this.mode = 'air'; this.vy = 0; this.coyote = T.coyote; this.support = null;
      } else { this.y = fl.y; this.support = fl; this.lastGroundY = fl.y; }
    }
    // jump
    if (this.buffer > 0 && (this.mode === 'ground' || this.coyote > 0)) this._jump();
    if (this.mode === 'air') {
      this.coyote = Math.max(0, this.coyote - dt);
      if (this.control && !I.jump && this.vy < -T.jumpV * 0.35) this.vy *= Math.pow(T.cut, dt * 10); // let go early: a smaller hop
      this.vy = Math.min(T.maxFall, this.vy + T.gravity * dt);
      const ny = this.y + this.vy * dt;
      if (this.vy >= 0) {
        const fl = this.floorAt(this.x, this.y, this.y);
        const w = this.water(this.x);
        if (w && fl.kind === 'terrain' && ny >= w.y + 6) { this.y = w.y + 6; return this.g.splash(); }
        if (ny >= fl.y) { this.y = fl.y; this._land(fl); }
        else this.y = ny;
      } else {
        this.y = ny;
        for (const s of this.L.solids) if (this.x > s.x0 && this.x < s.x1 && this.y - T.headH < s.bottom && this.y - T.headH > s.y) { this.vy = 0; break; }
      }
      // catch a vine or a trunk on the way past
      if (this.grabCool <= 0) { const c = this.climbNear(this.x, this.y); if (c && (c.swing || (this.control && I.up))) this._grab(c); }
      if (this.y > 700) return this.g.fell(); // below the frame: the ravine has him
    }
    // climb from the ground
    if (this.mode === 'ground' && this.control && I.up) { const c = this.climbNear(this.x, this.y); if (c) this._grab(c); }
  }

  _jump() {
    const f = this.f, A = f.act3;
    this.mode = 'air'; this.vy = -TUNE.jumpV; this.coyote = 0; this.buffer = 0;
    if (this.support && this.support.kind === 'mover') this.vx += this.support.ref.v * 0.5;
    this.support = null;
    f._jumping = true;
    gsap.killTweensOf(A); gsap.killTweensOf(f.motion, 'sq');
    setA(A, A, KEYS.stretch, 1, 1);
    f.motion.sq = -0.14; gsap.to(f.motion, { sq: 0, duration: 0.3, ease: 'power2.out' });
    f.dust && f.dust({ count: 3, power: 0.5, x: this.x, y: this.y });
    this.g.sfx('jump');
  }
  _land(fl) {
    const f = this.f, hard = this.vy > 1050, A = f.act3;
    this.mode = 'ground'; this.support = fl; this.lastGroundY = fl.y; this.vy = 0;
    f._jumping = false;
    gsap.killTweensOf(A);
    setA(A, A, KEYS.land, 1, 1);
    gsap.to(A, { w: 0, duration: hard ? 0.5 : 0.28, delay: hard ? 0.12 : 0.03, ease: 'power2.out' });
    f.motion.sq = hard ? 0.2 : 0.12;
    gsap.to(f.motion, { sq: 0, duration: 0.45, ease: 'elastic.out(1.1,0.4)' });
    f.dust && f.dust({ count: hard ? 8 : 4, power: hard ? 1.1 : 0.6, x: this.x, y: fl.y });
    if (hard) { this.vx *= 0.3; this.g.shake(4); }
    this.g.sfx(fl.kind === 'mover' ? 'thud' : 'land', hard);
  }
  _grab(c) {
    const f = this.f;
    this.mode = 'climb'; this.climbing = c; this.vx = 0; this.vy = 0; this.support = null;
    this.y = clamp(this.y, c.y0 + 120, c.y1 + 6);
    f._jumping = false; gsap.killTweensOf(f.act3);
    f.turnTo(180);
    this.g.sfx('grab');
  }
  _climb(dt, I, want) {
    const c = this.climbing, T = TUNE, f = this.f;
    this.x += (c.x - this.x) * Math.min(1, dt * 14);
    const dy = this.control ? (I.down ? 1 : 0) - (I.up ? 1 : 0) : 0;
    const ny = this.y + dy * T.climb * dt;
    this.climbPh += Math.abs(ny - this.y) / 46;
    // at the top: pull up onto the ledge or branch
    if (dy < 0 && ny <= c.y0 + 120 && c.top) return this._mantle(c);
    this.y = clamp(ny, c.y0 + 120, c.y1 + 6);
    // at the bottom: step off onto the ground
    if (dy > 0) { const fl = this.floorAt(this.x, this.y - 4); if (fl.y - this.y < 4) { this._release(); this.y = fl.y; this.mode = 'ground'; this.support = fl; return; } }
    if (this.buffer > 0) {
      // leap off, the way you push (or the way you face)
      const d = want || this.dir;
      this._release(); this.mode = 'air'; this.vy = -T.jumpV * 0.82; this.vx = d * T.run * 0.95; this.dir = d; this.buffer = 0;
      f.face(d); f._jumping = true; setA(f.act3, f.act3, KEYS.stretch, 1, 1); this.grabCool = 0.3; this.g.sfx('jump');
    }
  }
  _release() { this.climbing = null; this.grabCool = 0.25; this.f.angleMode = 'auto'; }
  _mantle(c) {
    const f = this.f, A = f.act3;
    this.mode = 'script'; this._release();
    const p = { x: this.x, y: this.y };
    f.face(Math.sign(c.top.x - c.x) || 1);
    f._jumping = true;
    setA(A, A, KEYS.tuck, 1, 1);
    this.g.sfx('grab');
    gsap.timeline()
      .to(p, { y: c.top.y - 30, duration: 0.18, ease: 'power2.out', onUpdate: () => { this.y = p.y; } })
      .to(p, { x: c.top.x, y: c.top.y, duration: 0.2, ease: 'power2.in', onUpdate: () => { this.x = p.x; this.y = p.y; } })
      .call(() => { this.mode = 'ground'; this.vx = 0; this._land(this.floorAt(this.x, this.y - 4)); });
  }

  /* ───────────── the drawing follows ───────────── */
  draw(dt) {
    const f = this.f, A = f.act3, M = f.motion;
    f.x = this.x;
    const sh = f.shadowEl;
    if (this.mode === 'air') {
      const fl = this.floorAt(this.x, this.y, this.y), drop = fl.y - this.y;
      if (drop < 320) { this._setY(fl.y); M.y = this.y - fl.y; if (sh) sh.style.visibility = ''; } else { this._setY(this.y); M.y = 0; if (sh) sh.style.visibility = 'hidden'; }
      // keyed air poses from the speed: stretch on the way up, tuck at the top, open on the way down
      const v = this.vy;
      if (v < 0) setA(A, KEYS.stretch, KEYS.tuck, clamp(1 + v / TUNE.jumpV, 0, 1), 1);
      else setA(A, KEYS.tuck, KEYS.open, clamp(v / 700, 0, 1), 1);
      M.walk = 0;
    } else if (this.mode === 'climb') {
      this._setY(this.y); M.y = 0; if (sh) sh.style.visibility = 'hidden';
      const ph = (Math.sin(this.climbPh * Math.PI) + 1) / 2;
      setA(A, KEYS.climbA, KEYS.climbB, ph, 1);
      M.walk = 0;
    } else {
      this._setY(this.y); M.y = 0; if (sh) sh.style.visibility = '';
      M.walk = this.mode === 'ground' ? clamp(Math.abs(this.vx) / TUNE.run, 0, 1) : 0;
    }
    if (this.mode === 'ground' || this.mode === 'air') { if (Math.abs(this.vx) > 20 && Math.sign(this.vx) !== f.facing && this.control) f.face(Math.sign(this.vx)); }
    // footsteps on the beat of the walk
    if (M.walk > 0.3) { const n = Math.floor((f._ph || 0) / Math.PI); if (n !== this._stepN) { this._stepN = n; this.g.sfx('step', this.support && this.support.kind); } }
  }
}
