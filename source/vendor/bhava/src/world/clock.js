// Bhava World: time that only moves when the world is updated. Waits, camera glides, time-of-day
// changes and fades all run on this clock, so pausing your game loop pauses the story with it.

export class Clock {
  constructor() { this.items = []; this.t = 0; }

  /** Resolve after s seconds of world time. */
  wait(s) { return this.tween(s, null); }

  /** Call fn(k) with k going 0 -> 1 over s seconds of world time (fn(0) at once), then resolve. */
  tween(s, fn) {
    return new Promise((resolve) => {
      const it = { s: Math.max(0, s || 0), e: 0, fn, resolve };
      if (fn) fn(it.s ? 0 : 1);
      if (!it.s) { if (fn) fn(1); resolve(); return; }
      this.items.push(it);
    });
  }

  update(dt) {
    this.t += dt;
    if (!this.items.length) return;
    const done = [];
    for (const it of this.items) {
      it.e += dt;
      const k = Math.min(1, it.e / it.s);
      if (it.fn) it.fn(k);
      if (k >= 1) done.push(it);
    }
    if (done.length) { this.items = this.items.filter((it) => !done.includes(it)); done.forEach((it) => it.resolve()); }
  }

  /** Settle everything at once (on destroy): tweens jump to their end. */
  flush() { const its = this.items; this.items = []; for (const it of its) { if (it.fn) it.fn(1); it.resolve(); } }
}

/** CSS 'ease' (cubic-bezier .25,.1,.25,1), so fades look as they did with a CSS transition. */
export function cssEase(x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  // solve bezier x(t) = x for t by Newton steps, then return y(t)
  const ax = 3 * 0.25, bx = 3 * (0.25 - 0.25) - ax, cx = 1 - ax - bx;
  const ay = 3 * 0.1, by = 3 * (1 - 0.1) - ay, cy = 1 - ay - by;
  let t = x;
  for (let i = 0; i < 6; i++) {
    const fx = ((cx * t + bx) * t + ax) * t - x, d = (3 * cx * t + 2 * bx) * t + ax;
    if (Math.abs(fx) < 1e-5 || !d) break;
    t -= fx / d;
  }
  return ((cy * t + by) * t + ay) * t;
}
/** gsap's default ease (power1.out). */
export const easeOut = (k) => 1 - (1 - k) * (1 - k);
