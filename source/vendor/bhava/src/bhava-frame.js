/*!
 * Bhava Frame: one frame and one clock for everything Bhava draws.
 *
 * Every Stage (and so every World, Arena and Crowd riding on it) is a system of one shared frame.
 * Each frame the systems update in the order they were added, once, with the same dt, and the
 * frame keeps the numbers the quality controller and the profiler read: frame time, work time per
 * system and how far over budget the frame is.
 *
 *   import { frame } from 'bhava-js';
 *   frame.budgetMs = 1000 / 60;                     // the frame time to keep under
 *   frame.add({ name: 'game', fixed: true, update(dt) { ... } }); // your logic at a fixed 60 Hz
 *   frame.add({ name: 'hud', update(dt, alpha) { ... } });         // once per frame
 *
 * Your own loop (one clock for your game, Bhava and every gsap tween):
 *   frame.useOwnLoop();                 // stop Bhava's own ticking
 *   function loop(now) { frame.tick(dt); requestAnimationFrame(loop); }
 *
 * The old way still works: new Stage(el, { autoRun: false }) then stage.update(dt).
 *
 * No dependencies. There is one shared frame per page, even when Bhava is bundled more than once
 * (the script-tag builds), so every part reads the same clock.
 */

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export class Frame {
  constructor(opts = {}) {
    this.systems = [];
    this.budgetMs = opts.budgetMs ?? 1000 / 60;
    this.fixedStep = opts.fixedStep ?? 1 / 60; // for systems with { fixed: true }
    this.maxDt = opts.maxDt ?? 0.05;            // a long stall (tab hidden, a hitch) is one 50 ms step, not a jump
    this.maxFixedSteps = opts.maxFixedSteps ?? 4;
    this.time = 0; this.count = 0; this.alpha = 0;
    this._acc = 0;
    this._h = {};
    /** live numbers, refreshed every frame */
    this.stats = {
      fps: 60, frameMs: 16.7, p95Ms: 16.7, workMs: 0, overBudget: 0,
      systems: {},   // name -> work ms this frame (EMA)
      sections: {},  // name -> work ms this frame (EMA), from frame.mark()
    };
    this._marks = {};
    this._ring = new Float32Array(120); this._ri = 0; this._rn = 0;
    this._last = 0;
    this._driver = null; this._raf = 0; this._own = false;
    this._run = (t) => this._onDriver(t);
  }

  on(e, f) { (this._h[e] ||= []).push(f); return () => this.off(e, f); }
  off(e, f) { this._h[e] = (this._h[e] || []).filter((x) => x !== f); }
  emit(e, d) { const l = this._h[e]; if (l) for (const f of l.slice()) f(d); }

  /** add a system: anything with update(dt, alpha). { fixed: true } systems get fixed steps. */
  add(sys) {
    if (!this.systems.includes(sys)) this.systems.push(sys);
    if (!this._own) this.start();
    return () => this.remove(sys);
  }
  remove(sys) {
    const i = this.systems.indexOf(sys);
    if (i >= 0) this.systems.splice(i, 1);
    if (!this.systems.length) this.stop(); // nothing to run: no ticking at all
    return this;
  }

  /** Time a piece of work inside a frame (the stage uses it for world, characters, listeners). */
  mark(name, ms) { this._marks[name] = (this._marks[name] || 0) + ms; }

  /**
   * Drive the frame from a ticker, e.g. gsap.ticker (Bhava does this for you, so gsap tweens and
   * the characters move in the same beat, tweens first). Without one it uses requestAnimationFrame.
   */
  attach(ticker) {
    if (this._driver === ticker) return this;
    const running = this._running;
    this.stop();
    this._driver = ticker;
    if (running) this.start();
    return this;
  }
  start() {
    if (this._running || this._own) return this;
    this._running = true; this._last = 0;
    if (this._driver) this._driver.add(this._run);
    else if (typeof requestAnimationFrame !== 'undefined') {
      const loop = (t) => { if (!this._running || this._driver) return; this._onDriver(t / 1000, null); this._raf = requestAnimationFrame(loop); };
      this._raf = requestAnimationFrame(loop);
    }
    return this;
  }
  stop() {
    if (!this._running) return this;
    this._running = false;
    if (this._driver) this._driver.remove(this._run);
    if (this._raf) cancelAnimationFrame(this._raf), (this._raf = 0);
    return this;
  }
  get running() { return !!this._running; }

  /**
   * Stop Bhava's own ticking: you call frame.tick(dt) from your game loop.
   * gsap (when given) is moved onto the same clock too, so tweens advance only on frame.tick().
   */
  useOwnLoop(gsap) {
    this.stop(); this._own = true;
    const g = gsap ?? this._gsap;
    if (g && !this._gsapOwned) { g.ticker.remove(g.updateRoot); this._gsapOwned = g; this._gsapTime = g.ticker.time; }
    return this;
  }
  /** Back to Bhava's own ticking. */
  useAutoLoop() {
    this._own = false;
    const g = this._gsapOwned;
    if (g) { g.ticker.add(g.updateRoot); this._gsapOwned = null; }
    if (this.systems.length) this.start();
    return this;
  }

  _onDriver(time) {
    // gsap.ticker calls (time s, deltaTime ms); our rAF loop calls with time in s
    const t = typeof time === 'number' ? time : now() / 1000;
    const dtMs = this._last ? (t - this._last) * 1000 : 1000 / 60;
    this._last = t;
    this.tick(dtMs / 1000);
  }

  /** Advance one frame by dt seconds: every system once, fixed systems in fixed steps. */
  tick(dt) {
    const t0 = now();
    const raw = Math.max(0, dt || 0);
    this._interval(raw * 1000);
    dt = Math.min(raw, this.maxDt);
    this.time += dt; this.count++;
    if (this._gsapOwned) { this._gsapTime += dt; this._gsapOwned.updateRoot(this._gsapTime); }

    const S = this.systems, st = this.stats.systems;
    // fixed systems first: game logic sees a steady 1/60 s, at most a few steps a frame
    let hasFixed = false;
    for (let i = 0; i < S.length; i++) if (S[i].fixed) { hasFixed = true; break; }
    if (hasFixed) {
      this._acc += dt;
      let n = 0;
      while (this._acc >= this.fixedStep && n < this.maxFixedSteps) {
        for (let i = 0; i < S.length; i++) if (S[i].fixed) this._run1(S[i], this.fixedStep, 1, st);
        this._acc -= this.fixedStep; n++;
      }
      if (n === this.maxFixedSteps) this._acc = Math.min(this._acc, this.fixedStep);
      this.alpha = this._acc / this.fixedStep;
    }
    for (let i = 0; i < S.length; i++) if (!S[i].fixed) this._run1(S[i], dt, this.alpha, st);

    const work = now() - t0;
    const s = this.stats;
    s.workMs += (work - s.workMs) * 0.1;
    for (const k in this._marks) { s.sections[k] = (s.sections[k] || 0) + (this._marks[k] - (s.sections[k] || 0)) * 0.1; this._marks[k] = 0; }
    this.emit('frame', { dt, raw, time: this.time, workMs: work });
  }
  _run1(sys, dt, alpha, st) {
    const a = now();
    sys.update(dt, alpha);
    const name = sys.name || 'system';
    const ms = now() - a;
    st[name] = (st[name] || 0) + (ms - (st[name] || 0)) * 0.1;
  }
  _interval(ms) {
    if (!(ms > 0) || ms > 1000) return; // a hidden tab or the very first frame says nothing about speed
    const s = this.stats;
    s.frameMs += (ms - s.frameMs) * 0.08;
    s.fps = 1000 / s.frameMs;
    s.overBudget = s.frameMs / this.budgetMs;
    this._ring[this._ri] = ms; this._ri = (this._ri + 1) % this._ring.length; this._rn = Math.min(this._rn + 1, this._ring.length);
    if ((this.count & 15) === 0 && this._rn > 8) {
      const a = Array.from(this._ring.subarray(0, this._rn)).sort((x, y) => x - y);
      s.p95Ms = a[Math.floor(a.length * 0.95)];
    }
  }
}

const G = typeof globalThis !== 'undefined' ? globalThis : window;
/** The one shared frame. */
export const frame = G.__bhavaFrame || (G.__bhavaFrame = new Frame());
