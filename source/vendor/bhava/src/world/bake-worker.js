// Bhava World: the bake on a background thread. Paints a place with OffscreenCanvas and sends the
// finished layers back as ImageBitmaps, so the game never stops for a bake (world.prebake uses it).
// Only the built-in pieces live here; places with pieces you defined yourself bake on the page instead.
import './pieces.js';
import { PALETTES } from './registry.js';
import { bakePlaceSteps } from './bake.js';
import { Terrain } from './terrain.js';

/** a copy that can cross to the page: functions dropped (the page puts its own back) */
function plain(v, seen = new Map()) {
  if (v === null || typeof v !== 'object') return typeof v === 'function' ? undefined : v;
  if (seen.has(v)) return seen.get(v);
  if (Array.isArray(v)) { const a = []; seen.set(v, a); for (const x of v) a.push(plain(x, seen)); return a; }
  const o = {}; seen.set(v, o);
  for (const k in v) { const x = v[k]; if (typeof x !== 'function') o[k] = plain(x, seen); }
  return o;
}

self.onmessage = (e) => {
  const { id, place, W, H, GY, K, WW, keepBaked, palettes } = e.data;
  try {
    if (palettes) Object.assign(PALETTES, palettes);
    const w = { W, H, GY, K, WW, R: Math.random, opts: { keepBaked }, place, X: (v) => (v <= 1 && v >= 0 ? v * WW : v) };
    w.terrain = new Terrain(w);
    const g = bakePlaceSteps(w);
    let r; do r = g.next(); while (!r.done);
    const b = r.value, bitmaps = new Map(), transfer = [];
    const bm = (c) => { if (!c) return null; if (!bitmaps.has(c)) { const x = c.transferToImageBitmap(); bitmaps.set(c, x); transfer.push(x); } return bitmaps.get(c); };
    const layer = (L) => { const { g: _g, c, tiles, ...rest } = L; const tl = tiles.map((t) => ({ ...t, c: bm(t.c) })); return { ...plain(rest), c: c ? bm(c) : null, tiles: tl }; };
    const A = b.A;
    const out = {
      P: b.P, openX: b.openX, puddles: b.puddles, fireflies: b.fireflies, bk: b.bk, geo: plain(b.geo),
      A: { bgs: A.bgs.map(layer), ter: layer(A.ter), back: layer(A.back), front: layer(A.front), sway: A.sway.map((s) => ({ ...plain({ ...s, c: null }), c: bm(s.c) })) },
    };
    self.postMessage({ id, baked: out }, transfer);
  } catch (err) {
    self.postMessage({ id, error: String((err && err.stack) || err) });
  }
};
