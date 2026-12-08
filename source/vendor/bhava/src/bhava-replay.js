/*!
 * Bhava Replay: repeatable runs. Seeded random numbers, recorded inputs you can play back frame for
 * frame, and measured runs (frame time and memory) for tests that check speed and memory too.
 *
 *   import { seed, record, replay, measure } from 'bhava-js';
 *
 *   seed(42);                                      // Math.random is now repeatable (seed() puts it back)
 *   const rec = record({ keys: window });          // keys pressed are noted with the frame they fell on
 *   rec.input('tap', { x: 120, y: 300 });          // ...and anything your game wants to note
 *   const run = rec.stop();                        // plain JSON: { seed, dt, frames, events }
 *
 *   await replay(run, { onInput: (name, value) => game.apply(name, value) });
 *   // same seed, same fixed step, the same keys on the same frames: the same game, every time
 *
 *   const m = await measure(() => frame.tick(1 / 60), { frames: 300 });
 *   // { avgMs, p95Ms, maxMs, memoryMB, memoryGrowthMB, heapMB }
 *
 * record() and replay() both run on Bhava's own frame (bhava-frame.js); replay drives it with
 * frame.tick(dt) at a fixed step, so it does not depend on the speed of the machine.
 */
import { frame } from './bhava-frame.js';
import { memory } from './bhava-memory.js';
import { quality } from './bhava-quality.js';

const G = typeof globalThis !== 'undefined' ? globalThis : window;
const NATIVE_RANDOM = G.__bhavaNativeRandom || (G.__bhavaNativeRandom = Math.random);
let _seed = null;

/** A small, fast seeded generator (mulberry32): returns a function like Math.random. */
export function seededRandom(s) {
  let a = s >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** seed(n): Math.random becomes repeatable from n. seed() puts the real one back. Returns n. */
export function seed(n) {
  if (n == null) { Math.random = NATIVE_RANDOM; _seed = null; return null; }
  Math.random = seededRandom(n); _seed = n;
  return n;
}
export const currentSeed = () => _seed;

const KEY_FIELDS = ['key', 'code', 'shiftKey', 'ctrlKey', 'altKey', 'metaKey', 'repeat'];

/**
 * Start recording. opts: { seed (default: a new one, applied now), dt (the fixed step replay uses,
 * default 1/60), keys (an element or window whose keydown/keyup are noted), pointer (an element whose
 * pointer events are noted, in element-relative pixels) }.
 */
export function record(opts = {}) {
  const s = opts.seed ?? ((NATIVE_RANDOM() * 2 ** 31) | 0);
  seed(s);
  const start = frame.count, events = [], offs = [];
  const at = () => frame.count - start;
  const note = (name, value) => events.push([at(), name, value]);
  if (opts.keys) {
    const t = opts.keys, h = (e) => { const v = { type: e.type }; for (const k of KEY_FIELDS) v[k] = e[k]; note('key', v); };
    t.addEventListener('keydown', h, true); t.addEventListener('keyup', h, true);
    offs.push(() => { t.removeEventListener('keydown', h, true); t.removeEventListener('keyup', h, true); });
  }
  if (opts.pointer) {
    const el = opts.pointer, h = (e) => { const r = el.getBoundingClientRect(); note('pointer', { type: e.type, x: e.clientX - r.left, y: e.clientY - r.top, button: e.button }); };
    for (const ty of ['pointerdown', 'pointermove', 'pointerup']) el.addEventListener(ty, h, true);
    offs.push(() => { for (const ty of ['pointerdown', 'pointermove', 'pointerup']) el.removeEventListener(ty, h, true); });
  }
  let stopped = null;
  return {
    /** note a game input of your own (it is handed to onInput on replay) */
    input: note,
    get frames() { return at(); },
    stop() {
      if (stopped) return stopped;
      offs.forEach((f) => f());
      stopped = { version: 1, seed: s, dt: opts.dt ?? 1 / 60, frames: at(), events };
      return stopped;
    },
  };
}

/**
 * Play a recording back. opts: { keys (where to send key events, default window), pointer (element
 * for pointer events), onInput(name, value, frameNo) for your own inputs, onFrame(i), realtime (wait
 * for each animation frame instead of running as fast as possible), frames (stop early),
 * holdQuality (default true: an 'auto' quality level is held for the run) }.
 * Seeds Math.random as recorded, takes Bhava's loop over (frame.useOwnLoop) and gives it back after.
 */
export async function replay(run, opts = {}) {
  if (!run || run.version !== 1) throw new Error('BhavaReplay: not a recording');
  seed(run.seed);
  const own = frame._own;
  if (!own) frame.useOwnLoop();
  // the quality controller reacts to the machine's speed; hold its level so the run can't differ
  const qMode = quality.mode, qHold = opts.holdQuality !== false && qMode === 'auto';
  if (qHold) quality.set(quality.level);
  const byFrame = new Map();
  for (const e of run.events) { const l = byFrame.get(e[0]); if (l) l.push(e); else byFrame.set(e[0], [e]); }
  const keysT = opts.keys || (typeof window !== 'undefined' ? window : null), N = Math.min(run.frames, opts.frames ?? Infinity);
  try {
    for (let i = 0; i < N; i++) {
      for (const [, name, v] of byFrame.get(i) || []) {
        if (name === 'key' && keysT) keysT.dispatchEvent(new KeyboardEvent(v.type, { ...v, bubbles: true, cancelable: true }));
        else if (name === 'pointer' && opts.pointer) { const r = opts.pointer.getBoundingClientRect(); opts.pointer.dispatchEvent(new PointerEvent(v.type, { clientX: r.left + v.x, clientY: r.top + v.y, button: v.button, bubbles: true })); }
        else if (opts.onInput) opts.onInput(name, v, i);
      }
      frame.tick(run.dt);
      opts.onFrame && opts.onFrame(i);
      if (opts.realtime) await new Promise((r) => requestAnimationFrame(r));
      else if (i % 30 === 29) await Promise.resolve();
    }
  } finally {
    if (!own) frame.useAutoLoop();
    if (qHold) quality.set(qMode);
  }
  return { frames: N, seed: run.seed };
}

/**
 * Run step() for `frames` frames (each one timed) and report speed and memory.
 * opts: { frames = 300, warmup = 30, raf = false (await an animation frame between steps, so the
 * browser's own drawing is counted) }.
 */
export async function measure(step, { frames = 300, warmup = 30, raf = false } = {}) {
  const next = () => new Promise((r) => (raf ? requestAnimationFrame(() => r()) : r()));
  for (let i = 0; i < warmup; i++) { step(i); await next(); }
  const mem0 = memory.totalMB, times = [];
  let last = performance.now();
  for (let i = 0; i < frames; i++) {
    const t = performance.now(); step(i);
    if (raf) { await next(); const n = performance.now(); times.push(n - last); last = n; } else times.push(performance.now() - t);
  }
  const s = times.slice().sort((a, b) => a - b), avg = s.reduce((a, b) => a + b, 0) / s.length;
  const heap = typeof performance !== 'undefined' && performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null;
  const r1 = (v) => Math.round(v * 100) / 100;
  return { frames, avgMs: r1(avg), p95Ms: r1(s[Math.floor(s.length * 0.95)]), maxMs: r1(s[s.length - 1]), memoryMB: r1(memory.totalMB), memoryGrowthMB: r1(memory.totalMB - mem0), heapMB: heap == null ? null : r1(heap) };
}
