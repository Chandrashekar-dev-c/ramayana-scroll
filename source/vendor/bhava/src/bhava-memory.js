/*!
 * Bhava Memory: one memory manager for every big thing Bhava keeps (canvases, tiles, atlas pages,
 * sprites, GPU textures). Each is registered with its size in bytes; there is one budget for the
 * whole page and, when it is passed, the least recently used items that can be rebuilt are freed
 * first. Pinned items (the baked world on screen, atlas pages in use) are counted but never freed.
 *
 *   import { memory } from 'bhava-js';
 *   memory.budgetMB = 256;                               // default: from the device's memory
 *   const h = memory.track('my-tiles', canvas, { free: () => dropIt(), owner: this });
 *   h.touch();          // used this frame (keeps it from being freed first)
 *   h.resize();         // the canvas changed size
 *   h.release();        // gone (destroy)
 *   memory.report();    // { totalMB, budgetMB, kinds: { 'world tiles': { count, MB } ... } }
 *   memory.on('trim', ({ freedMB }) => ...);
 *
 * One shared manager per page, even when Bhava is bundled more than once.
 */

const MB = 1024 * 1024;

class Handle {
  constructor(m, kind, bytes, o) {
    this.m = m; this.kind = kind; this.bytes = bytes;
    this.owner = o.owner ?? null; this.label = o.label ?? '';
    this.pinned = !!o.pinned; this.free = o.free ?? null; this.canvas = o.canvas ?? null;
    this.last = m.clock; this.alive = true;
  }
  touch() { this.last = this.m.clock; return this; }
  /** new size in bytes, or nothing to re-read the tracked canvas */
  resize(bytes) {
    if (!this.alive) return this;
    const b = bytes ?? (this.canvas ? canvasBytes(this.canvas) : this.bytes);
    this.m.total += b - this.bytes; this.bytes = b;
    this.m._check();
    return this;
  }
  pin(on = true) { this.pinned = on; return this; }
  release() {
    if (!this.alive) return;
    this.alive = false; this.m.total -= this.bytes; this.m.items.delete(this);
  }
}

export const canvasBytes = (c) => (c ? (c.width | 0) * (c.height | 0) * 4 : 0);

/** Let go of a canvas's pixels now instead of waiting for the garbage collector (phones run out first). */
export function freeCanvas(c) {
  if (!c) return;
  if (typeof c.close === 'function' && !('getContext' in c)) { c.close(); return; } // an ImageBitmap
  if (c.width) { c.width = 0; c.height = 0; }
}

function defaultBudgetMB() {
  const dm = typeof navigator !== 'undefined' && navigator.deviceMemory;
  if (!dm) return 384;
  return dm <= 2 ? 128 : dm <= 4 ? 256 : 512;
}

export class Memory {
  constructor() {
    this.items = new Set();
    this.total = 0;
    this.budgetMB = defaultBudgetMB();
    this.freed = 0; // bytes freed by trims, all time
    this._h = {};
  }
  on(e, f) { (this._h[e] ||= []).push(f); return () => { this._h[e] = this._h[e].filter((x) => x !== f); }; }
  emit(e, d) { const l = this._h[e]; if (l) for (const f of l.slice()) f(d); }

  /** Register bytes of something. opts { owner, label, pinned, free() } */
  register(kind, bytes, opts = {}) {
    const h = new Handle(this, kind, bytes | 0, opts);
    this.items.add(h); this.total += h.bytes;
    this._check();
    return h;
  }
  /** Register a canvas: its bytes are read from its size. free() defaults to nothing (counted only). */
  track(kind, canvas, opts = {}) { return this.register(kind, canvasBytes(canvas), { ...opts, canvas }); }

  /** ms clock used for 'least recently used' */
  get clock() { return typeof performance !== 'undefined' ? performance.now() : Date.now(); }
  get totalMB() { return this.total / MB; }
  get budget() { return this.budgetMB * MB; }

  /** Free least recently used, freeable, unpinned items until the total is under target bytes. */
  trim(target = this.budget * 0.85) {
    if (this.total <= target) return 0;
    const now = this.clock; // anything used in the last half second stays
    const can = [...this.items].filter((h) => h.free && !h.pinned && h.last < now - 500).sort((a, b) => a.last - b.last);
    let freed = 0;
    for (const h of can) {
      if (this.total <= target) break;
      const b = h.bytes;
      try { h.free(h); } catch (e) { /* an owner that is already gone */ }
      h.release(); freed += b;
    }
    if (freed) { this.freed += freed; this.emit('trim', { freedMB: freed / MB, totalMB: this.totalMB }); }
    if (this.total > this.budget) this.emit('pressure', { totalMB: this.totalMB, budgetMB: this.budgetMB });
    return freed;
  }
  _check() {
    if (this.total > this.budget && !this._pending) {
      this._pending = true;
      // after this frame's work, not in the middle of it
      Promise.resolve().then(() => { this._pending = false; this.trim(); });
    }
  }
  /** Everything owned by owner (or of a kind): release, and free when asked. */
  releaseAll(match, free = false) {
    for (const h of [...this.items]) if (h.owner === match || h.kind === match) { if (free && h.free) { try { h.free(h); } catch (e) {} } h.release(); }
  }
  report() {
    const kinds = {};
    for (const h of this.items) { const k = (kinds[h.kind] ||= { count: 0, MB: 0 }); k.count++; k.MB += h.bytes / MB; }
    for (const k in kinds) kinds[k].MB = Math.round(kinds[k].MB * 10) / 10;
    return { totalMB: Math.round(this.totalMB * 10) / 10, budgetMB: this.budgetMB, freedMB: Math.round(this.freed / MB * 10) / 10, kinds };
  }
}

const G = typeof globalThis !== 'undefined' ? globalThis : window;
/** The one shared memory manager. */
export const memory = G.__bhavaMemory || (G.__bhavaMemory = new Memory());
