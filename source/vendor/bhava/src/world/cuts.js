// Bhava World: invisible cuts. A cut covers the screen for a moment (a flash, a painted wipe, a whip
// pan, a close-up on a face), and while it is covered the world can change: a new place is put in,
// characters are moved, a memory begins. The cut waits there until the new place is painted (it is
// started ahead with prebake), so loading is never seen. One continuous shot, without loading screens.
//
//   await world.cut('whip', { place: 'pampa-to-rishyamukha', then: () => world.cast('rama', { x: 0.2 }) });
//   await world.cut('closeup', { on: 'rama', then: () => startMemory() });
//
// kinds: 'flash' | 'wipe' | 'whip' | 'closeup'. Options: place (put in while covered), then() (your
// change while covered, may be async), dir (1 or -1, for wipe and whip), hold (most seconds to wait
// for the place, default 4), speed (1 = normal). Timing runs on the world's clock (world.update).
// world.oncut(kind, 'cover' | 'reveal') is called as the cut covers and as it starts to reveal.
import { easeOut } from './clock.js';

const easeIn = (k) => k * k * k;
const PAPER = '#f1e8d4';

function overlay(world) {
  if (world._cutEl) return world._cutEl;
  const d = document.createElement('div');
  d.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:9;opacity:0';
  world.el.appendChild(d);
  world._cutEl = d;
  return d;
}
/** the world's own layers (what a whip or close-up moves), not the cut overlay */
const layersOf = (world) => [...world.el.children].filter((c) => c !== world._cutEl);

const COVER = {
  flash: {
    async cover(w, o, el) { el.style.background = '#fffdf4'; el.style.clipPath = ''; await w.clock.tween(0.12 / o.speed, (k) => { el.style.opacity = String(easeOut(k)); }); },
    async reveal(w, o, el) { await w.clock.tween(0.4 / o.speed, (k) => { el.style.opacity = String(1 - k); }); },
  },
  wipe: {
    // a sheet of paper slides across, and slides off the other side
    async cover(w, o, el) {
      el.style.background = `linear-gradient(${o.dir > 0 ? 90 : 270}deg, ${PAPER} 0 94%, rgba(241,232,212,0))`; el.style.opacity = '1';
      await w.clock.tween(0.35 / o.speed, (k) => { const p = (1 - easeOut(k)) * 100; el.style.clipPath = o.dir > 0 ? `inset(0 ${p}% 0 0)` : `inset(0 0 0 ${p}%)`; });
    },
    async reveal(w, o, el) {
      await w.clock.tween(0.35 / o.speed, (k) => { const p = easeIn(k) * 100; el.style.clipPath = o.dir > 0 ? `inset(0 0 0 ${p}%)` : `inset(0 ${p}% 0 0)`; });
      el.style.opacity = '0'; el.style.clipPath = '';
    },
  },
  whip: {
    // the camera whips sideways: everything streaks and blurs, and the new view arrives from the other side
    async cover(w, o, el) {
      const L = layersOf(w), px = w.el.clientWidth * 0.45 * -o.dir;
      el.style.background = `linear-gradient(90deg, rgba(241,232,212,.0), rgba(241,232,212,.9) 30% 70%, rgba(241,232,212,.0))`; el.style.clipPath = '';
      await w.clock.tween(0.16 / o.speed, (k) => {
        const e = easeIn(k);
        L.forEach((c) => { c.style.transform = `translateX(${px * e}px)`; c.style.filter = `blur(${(e * 16).toFixed(1)}px)`; });
        el.style.opacity = String(Math.max(0, (e - 0.4) / 0.6));
      });
    },
    async reveal(w, o, el) {
      const L = layersOf(w), px = w.el.clientWidth * 0.45 * o.dir;
      await w.clock.tween(0.22 / o.speed, (k) => {
        const e = 1 - easeOut(k);
        L.forEach((c) => { c.style.transform = `translateX(${px * e}px)`; c.style.filter = e > 0.01 ? `blur(${(e * 16).toFixed(1)}px)` : ''; });
        el.style.opacity = String(Math.max(0, (e - 0.4) / 0.6));
      });
      L.forEach((c) => { c.style.transform = ''; c.style.filter = ''; });
      el.style.opacity = '0';
    },
  },
  closeup: {
    // push in on a face until it fills the frame and the world around it falls dark
    async cover(w, o, el) {
      const f = typeof o.on === 'string' ? w.figs[o.on] : o.on, L = layersOf(w);
      const vb = w.stage.view, m = f && f.metrics ? f.metrics : { headY: -300 }, s = (f && f.scale) || w.SC;
      const hx = f ? (f.x - vb.x) / vb.w : 0.5, hy = f ? (f.y + m.headY * s - vb.y) / vb.h : 0.4;
      const origin = `${(hx * 100).toFixed(1)}% ${(hy * 100).toFixed(1)}%`;
      o._origin = origin;
      el.style.background = `radial-gradient(circle at ${origin}, rgba(20,12,8,0) 0 9%, rgba(20,12,8,.96) 22%)`; el.style.clipPath = '';
      await w.clock.tween(0.5 / o.speed, (k) => {
        const e = easeIn(k), z = 1 + e * 3.2;
        L.forEach((c) => { c.style.transformOrigin = origin; c.style.transform = `scale(${z.toFixed(3)})`; });
        el.style.opacity = String(Math.min(1, e * 1.4));
      });
      // fully covered: the dark closes over the face too
      el.style.background = 'rgb(20,12,8)';
    },
    async reveal(w, o, el) {
      const L = layersOf(w);
      el.style.background = `radial-gradient(circle at 50% 45%, rgba(20,12,8,0) 0 9%, rgba(20,12,8,.96) 22%)`;
      await w.clock.tween(0.55 / o.speed, (k) => {
        const e = 1 - easeOut(k), z = 1 + e * 3.2;
        L.forEach((c) => { c.style.transformOrigin = '50% 45%'; c.style.transform = `scale(${z.toFixed(3)})`; });
        el.style.opacity = String(Math.min(1, e * 1.4));
      });
      L.forEach((c) => { c.style.transform = ''; c.style.transformOrigin = ''; });
      el.style.opacity = '0';
    },
  },
};

export const CUTS = Object.keys(COVER);

/** Run a cut. See the top of this file. Resolves when the new view is fully shown. */
export async function cut(world, kind = 'flash', opts = {}) {
  const K = COVER[kind];
  if (!K) throw new Error('BhavaWorld: unknown cut ' + kind + ' (flash, wipe, whip, closeup)');
  const o = { dir: 1, hold: 4, speed: 1, ...opts };
  const el = overlay(world);
  // start painting the next place now; the cover hides however long is left
  const ready = o.place ? world.prebake(o.place).catch(() => {}) : null;
  world.oncut && world.oncut(kind, 'cover');
  await K.cover(world, o, el);
  if (ready) await Promise.race([ready, world.wait(o.hold)]);
  const follow = world.cam.follow;
  if (o.place) world.setPlace(o.place);
  if (o.then) await o.then();
  // a new place resets the camera: keep following whoever it followed, unless then() chose
  if (o.place && world.cam.follow == null && follow && !world.cam.manual) world.cam.follow = follow;
  if (world.cam.follow) world.cam.snapToFollow();
  world.oncut && world.oncut(kind, 'reveal');
  await K.reveal(world, o, el);
  return world;
}
