/*!
 * Bhava Quality: one quality controller for the whole page.
 *
 * Before, each part guessed on its own (the stage dropped its line boil, the world went lite, the
 * stage went on twos), at different times and sometimes fighting. Now one controller watches the
 * shared frame and moves everything together, one level at a time:
 *
 *   high    the full look (what you see today on a laptop)
 *   medium  no line boil, world painted at 1x density and on twos, fighters drawn 24 times a second
 *           from pre-baked parts
 *   low     as medium, plus characters on twos, background characters on threes, fighters at 15
 *
 * At start it watches one second of real frames (a speed check) and picks the level, then keeps
 * watching: frames slow for 2 s step it down, a steady full rate for 8 s steps it back up. It never
 * changes more than once every 4 s, and if stepping up makes things slow it stays down for 30 s.
 *
 *   import { quality } from 'bhava-js';
 *   quality.set('auto');     // default
 *   quality.set('medium');   // pin a level
 *   quality.on('change', ({ level, reason }) => ...);
 *   quality.LEVELS.low.drawHz = 12;   // tune a level
 *
 * Only parts left on their 'auto' setting are managed: new Stage(el, { quality: 'high' }) or
 * new World(BH, el, { quality: 'lite' }) or new Arena(stage, { drawHz: 30 }) stay as you set them.
 */
import { frame } from './bhava-frame.js';

export const LEVELS = {
  high:   { boil: true,  twos: false, world: 'high', drawHz: 30, dpr: 2,   backgroundRate: 2, smallRate: 1, smallPx: 0,   parts: false },
  medium: { boil: false, twos: false, world: 'lite', drawHz: 24, dpr: 1.5, backgroundRate: 2, smallRate: 2, smallPx: 90,  parts: true },
  low:    { boil: false, twos: true,  world: 'lite', drawHz: 15, dpr: 1,   backgroundRate: 3, smallRate: 3, smallPx: 140, parts: true },
};
const ORDER = ['low', 'medium', 'high'];

const APPLY = {
  stage(s, L) {
    if (s._autoBoil && s.boilEnabled !== (L.boil && s._boilWanted)) s.setBoil(L.boil && s._boilWanted);
    if (s._autoStep) s.setStep(L.twos ? 'twos' : 'ones');
    s.backgroundRate = L.backgroundRate; s.smallRate = L.smallRate; s.smallPx = L.smallPx;
  },
  world(w, L) { w._setLook && w._setLook(L.world); },
  arena(a, L) {
    a.drawHz = L.drawHz;
    if (a._autoParts) a.parts = L.parts;
    if (a.dprCap !== L.dpr) { a.dprCap = L.dpr; a._resize && a._resize(); }
  },
};

export class Quality {
  constructor() {
    this.LEVELS = LEVELS;
    this.mode = 'auto';
    this.level = 'high';
    this.reason = 'start';
    this.items = { stage: new Set(), world: new Set(), arena: new Set() };
    this.slowAt = 1.35;  // frame time over budget × this is slow
    this.okAt = 1.12;    // under budget × this is a full rate
    this._h = {};
    this._seen = 0; this._slow = 0; this._ok = 0; this._lastChange = -1e9; this._noUpUntil = 0;
    this._check = null; this._t = 0;
    const hw = typeof navigator !== 'undefined' ? navigator : {};
    // a hint only, until the speed check has measured
    if ((hw.deviceMemory && hw.deviceMemory <= 2) || (hw.hardwareConcurrency && hw.hardwareConcurrency <= 2)) { this.level = 'medium'; this.reason = 'small device'; }
    this._offFrame = frame.on('frame', (e) => this._onFrame(e));
  }
  on(e, f) { (this._h[e] ||= []).push(f); return () => { this._h[e] = this._h[e].filter((x) => x !== f); }; }
  emit(e, d) { const l = this._h[e]; if (l) for (const f of l.slice()) f(d); }

  /** true while frames are coming through the shared frame (so the stage's own guesses stay off) */
  get active() { return this.mode !== 'off' && (typeof performance !== 'undefined' ? performance.now() : Date.now()) - this._seen < 500; }
  get settings() { return LEVELS[this.level]; }

  /** 'auto' | 'high' | 'medium' | 'low' | 'off' (off: the parts go back to guessing on their own) */
  set(mode) {
    this.mode = mode;
    if (LEVELS[mode]) this._go(mode, 'set');
    else if (mode === 'auto') { this._check = null; this._lastChange = -1e9; }
    return this;
  }

  /** Let the controller drive a part ('stage', 'world', 'arena'). Returns a function that stops it. */
  manage(kind, obj) {
    const set = this.items[kind];
    if (!set) return () => {};
    set.add(obj);
    if (this.level !== 'high') APPLY[kind](obj, LEVELS[this.level]);
    return () => set.delete(obj);
  }

  _go(level, reason, frameMs) {
    if (!LEVELS[level]) return;
    const changed = level !== this.level;
    this.level = level; this.reason = reason; this._lastChange = this._t; this._slow = this._ok = 0;
    const L = LEVELS[level];
    for (const k in this.items) for (const o of this.items[k]) { try { APPLY[k](o, L); } catch (e) { /* a part that is being destroyed */ } }
    if (changed) this.emit('change', { level, reason, frameMs });
  }

  _onFrame({ raw }) {
    if (!frame.systems.length) return;
    this._seen = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (this.mode !== 'auto') return;
    const dt = Math.min(raw, 0.25);
    this._t += dt;
    const budget = frame.budgetMs, ms = frame.stats.frameMs;
    // the speed check: one second of real frames, after a short settle
    if (!this._check) this._check = { t: 0, sum: 0, n: 0, done: false };
    const c = this._check;
    if (!c.done) {
      c.t += dt;
      if (c.t > 0.25) { c.sum += raw * 1000; c.n++; }
      if (c.t >= 1.25 && c.n > 3) {
        c.done = true;
        const avg = c.sum / c.n, r = avg / budget;
        const pick = r > 2.2 ? 'low' : r > this.slowAt ? 'medium' : 'high';
        this._go(pick, 'speed check', avg);
      }
      return;
    }
    const i = ORDER.indexOf(this.level), since = this._t - this._lastChange;
    if (ms > budget * this.slowAt) { this._slow += dt; this._ok = 0; } else if (ms < budget * this.okAt) { this._ok += dt; this._slow = 0; } else { this._slow = Math.max(0, this._slow - dt); this._ok = 0; }
    if (since < 4) return;
    if (this._slow > 2 && i > 0) {
      // slow right after stepping up: that level is too much for now
      if (this._steppedUp && since < 10) this._noUpUntil = this._t + 30;
      this._steppedUp = false;
      this._go(ORDER[i - 1], 'slow frames', ms);
    } else if (this._ok > 8 && i < ORDER.length - 1 && this._t > this._noUpUntil) {
      this._steppedUp = true;
      this._go(ORDER[i + 1], 'steady frames', ms);
    }
  }
}

const G = typeof globalThis !== 'undefined' ? globalThis : window;
/** The one shared quality controller. */
export const quality = G.__bhavaQuality || (G.__bhavaQuality = new Quality());
