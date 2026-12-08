// Bhava World: painted places kept on the device (IndexedDB), so a place painted once loads again
// in a moment, even after the page is closed. Pixels are stored losslessly (PNG), so a place from the
// cache looks exactly as freshly painted. Oldest places are dropped past `max` entries.
//
// A cached place is keyed by the place itself, the canvas size it was painted for, BAKE_VERSION and,
// for pieces you defined yourself, their code: change any of these and it is painted again.
import { PIECES } from './registry.js';
import { BUILTIN_PIECES } from './pieces.js';

export const BAKE_VERSION = 1;
const DB = 'bhava-world', STORE = 'places';

let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('no IndexedDB'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  dbp.catch(() => {});
  return dbp;
}
const tx = (mode, fn) => db().then((d) => new Promise((res, rej) => {
  const t = d.transaction(STORE, mode), s = t.objectStore(STORE); let out;
  Promise.resolve(fn(s)).then((v) => (out = v));
  t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
}));
const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

/** a short hash of a string */
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

/** the cache key for a bake key (adds the version and the code of any of your own pieces) */
export function cacheKey(bakeKey, place) {
  const own = [...new Set(place.items.map((it) => it.type))].filter((t) => !BUILTIN_PIECES.has(t) && PIECES[t]).map((t) => t + ':' + hash(String(PIECES[t].paint)));
  return 'v' + BAKE_VERSION + ':' + hash(bakeKey + '|' + own.join(','));
}

function plain(v, seen = new Map()) {
  if (v === null || typeof v !== 'object') return typeof v === 'function' ? undefined : v;
  if (seen.has(v)) return seen.get(v);
  if (Array.isArray(v)) { const a = []; seen.set(v, a); for (const x of v) a.push(plain(x, seen)); return a; }
  const o = {}; seen.set(v, o);
  for (const k in v) { const x = v[k]; if (typeof x !== 'function') o[k] = plain(x, seen); }
  return o;
}
function toBlob(c) {
  if (c.toBlob) return new Promise((res) => c.toBlob(res, 'image/png'));
  if (c.convertToBlob) return c.convertToBlob({ type: 'image/png' });
  // an ImageBitmap: copy it onto a canvas first
  const o = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(c.width, c.height) : Object.assign(document.createElement('canvas'), { width: c.width, height: c.height });
  o.getContext('2d').drawImage(c, 0, 0);
  return toBlob(o);
}

/** Store a finished bake under key (in the background; failures are ignored). */
export async function saveBaked(key, baked, max = 8) {
  try {
    const A = baked.A, cans = [], at = (c) => { if (!c) return -1; cans.push(c); return cans.length - 1; };
    const layer = (L) => { const { g, c, tiles, c0, ...rest } = L; return { ...plain(rest), tiles: tiles.map((t) => ({ ...plain({ ...t, c: null }), ci: at(t.c) })) }; };
    const meta = {
      P: baked.P, openX: baked.openX, puddles: baked.puddles, fireflies: baked.fireflies, bk: baked.bk, geo: plain(baked.geo),
      A: { bgs: A.bgs.map(layer), ter: layer(A.ter), back: layer(A.back), front: layer(A.front), sway: A.sway.map((s) => ({ ...plain({ ...s, c: null }), ci: at(s.c) })) },
    };
    const blobs = await Promise.all(cans.map(toBlob));
    if (blobs.some((b) => !b)) return false;
    await tx('readwrite', (s) => { s.put({ meta, blobs, at: Date.now() }, key); });
    await trim(max);
    return true;
  } catch (e) { return false; }
}

/** Load a bake stored under key, as ImageBitmaps (decoded off the page's thread). null when not there. */
export async function loadBaked(key) {
  try {
    const rec = await tx('readonly', (s) => req(s.get(key)));
    if (!rec) return null;
    const bms = await Promise.all(rec.blobs.map((b) => createImageBitmap(b)));
    const m = rec.meta, L = (l) => ({ ...l, c: null, tiles: l.tiles.map(({ ci, ...t }) => ({ ...t, c: bms[ci] })) });
    tx('readwrite', (s) => { rec.at = Date.now(); s.put(rec, key); }).catch(() => {});
    return { P: m.P, openX: m.openX, puddles: m.puddles, fireflies: m.fireflies, bk: m.bk, geo: m.geo,
      A: { bgs: m.A.bgs.map(L), ter: L(m.A.ter), back: L(m.A.back), front: L(m.A.front), sway: m.A.sway.map(({ ci, ...s }) => ({ ...s, c: bms[ci] })) } };
  } catch (e) { return null; }
}

/** keep the newest `max` places */
async function trim(max) {
  const all = await tx('readonly', (s) => Promise.all([req(s.getAllKeys()), req(s.getAll())]));
  if (!all || all[0].length <= max) return;
  const order = all[0].map((k, i) => [k, all[1][i].at]).sort((a, b) => b[1] - a[1]);
  await tx('readwrite', (s) => { for (const [k] of order.slice(max)) s.delete(k); });
}

/** Forget every place kept on this device. */
export function clearPlaceCache() { return tx('readwrite', (s) => { s.clear(); }).catch(() => {}); }
