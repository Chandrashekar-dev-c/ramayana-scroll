/*!
 * Bhava Crowd 0.3 — hundreds of emoting characters on one canvas.
 *
 *   const crowd = new Crowd(stage);
 *   const m = crowd.add('rama', { x: 300, y: 520 });
 *   m.react('hasya');               // anticipation, step into joy, hop, emote, settle back
 *   crowd.stimulus(600, 400, 'adbhuta');   // a wave of wonder spreads from that point
 *
 * How it stays fast:
 *  - Every character is ONE drawImage per frame on a single canvas (GPU friendly).
 *  - Looks are baked: the full SVG Figure rig renders each distinct state once
 *    (character × emotion level × blink × gaze × pose × walk frame × size tier)
 *    into a cached canvas that every matching character shares.
 *  - Expressions animate "on twos" (~12 key changes a second, like hand-drawn
 *    animation); position, hops, squash and stretch, breathing and jitter are
 *    canvas transforms at full frame rate.
 *  - Size tiers (level of detail) keep small, distant characters cheap.
 *  - Baking runs inside a per-frame time budget, most-wanted looks first; until
 *    a look is ready the nearest cached look stands in.
 *  - No allocations in the per-character hot loop; a spatial grid keeps
 *    contagion between neighbours O(n).
 */
import { Stage, PRESETS, resolveEmotion, blendTarget, clamp, lerp, drawMark, faceExtra } from './bhava.js';
import { Figure, resolveSpec, POSES, POSE_BASE } from './bhava-figure.js';
import { frame } from './bhava-frame.js';
import { memory, freeCanvas } from './bhava-memory.js';

const TIERS = [96, 192, 384];
const SAMPLE_HZ = 12; // expression key changes per second ("on twos")
const now = () => performance.now();


/* ───────────────────────── tiny SVG → canvas renderer (for the subset the rig uses) ───────────────────────── */

const _paths = new Map();
let _live = false; // live drawings change every frame: don't fill the cache with one-off paths
function p2d(d) {
  if (_live) return new Path2D(d);
  let p = _paths.get(d);
  if (!p) { p = new Path2D(d); if (_paths.size > 20000) _paths.clear(); _paths.set(d, p); }
  return p;
}
function applyTransform(ctx, tr) {
  if (!tr) return;
  const re = /(matrix|translate|rotate|scale)\(([^)]*)\)/g;
  let m;
  while ((m = re.exec(tr))) {
    const v = m[2].split(/[\s,]+/).filter(Boolean).map(Number);
    if (m[1] === 'matrix') ctx.transform(v[0], v[1], v[2], v[3], v[4], v[5]);
    else if (m[1] === 'translate') ctx.translate(v[0], v[1] || 0);
    else if (m[1] === 'scale') ctx.scale(v[0], v.length > 1 ? v[1] : v[0]);
    else if (m[1] === 'rotate') { const a = (v[0] * Math.PI) / 180; if (v.length > 2) { ctx.translate(v[1], v[2]); ctx.rotate(a); ctx.translate(-v[1], -v[2]); } else ctx.rotate(a); }
  }
}
let _hatch = null;
function hatchPattern(ctx) {
  if (!_hatch) { const c = document.createElement('canvas'); c.width = c.height = 5; const g = c.getContext('2d'); g.strokeStyle = 'rgba(40,20,10,0.16)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 5); g.stroke(); _hatch = c; }
  const pat = ctx.createPattern(_hatch, 'repeat');
  pat.setTransform(new DOMMatrix().rotate(35));
  return pat;
}
const num = (v, d) => (v == null || v === '' ? d : +v);
function paint(ctx, el, st) {
  const op = num(el.getAttribute('opacity'), 1) * st.op;
  if (op <= 0.003) return;
  const fillA = el.getAttribute('fill'), strokeA = el.getAttribute('stroke');
  const fill = fillA ?? st.fill, stroke = strokeA ?? st.stroke;
  const sw = num(el.getAttribute('stroke-width'), st.sw);
  const tag = el.tagName;
  if (tag === 'g') {
    const tr = el.getAttribute('transform'), clip = el.getAttribute('clip-path');
    ctx.save();
    applyTransform(ctx, tr);
    if (clip) { const id = clip.slice(5, -1), cp = document.getElementById(id); const cpp = cp && cp.firstElementChild; if (cpp && cpp.getAttribute('d')) ctx.clip(p2d(cpp.getAttribute('d'))); }
    const nst = { op, fill, stroke, sw, cap: el.getAttribute('stroke-linecap') ?? st.cap, join: el.getAttribute('stroke-linejoin') ?? st.join, sop: num(el.getAttribute('stroke-opacity'), st.sop) };
    for (let c = el.firstElementChild; c; c = c.nextElementSibling) paint(ctx, c, nst);
    ctx.restore();
    return;
  }
  let path = null;
  if (tag === 'path') { const d = el.getAttribute('d'); if (!d) return; path = p2d(d); }
  else if (tag === 'circle') { path = new Path2D(); path.arc(+el.getAttribute('cx') || 0, +el.getAttribute('cy') || 0, Math.max(0, +el.getAttribute('r') || 0), 0, Math.PI * 2); }
  else if (tag === 'ellipse') { path = new Path2D(); path.ellipse(+el.getAttribute('cx') || 0, +el.getAttribute('cy') || 0, Math.max(0, +el.getAttribute('rx') || 0), Math.max(0, +el.getAttribute('ry') || 0), 0, 0, Math.PI * 2); }
  else if (tag === 'rect') { path = new Path2D(); const x = +el.getAttribute('x') || 0, y = +el.getAttribute('y') || 0, w = +el.getAttribute('width') || 0, h = +el.getAttribute('height') || 0, r = +el.getAttribute('rx') || 0; if (r && path.roundRect) path.roundRect(x, y, w, h, r); else path.rect(x, y, w, h); }
  else if (tag === 'line') { path = new Path2D(); path.moveTo(+el.getAttribute('x1') || 0, +el.getAttribute('y1') || 0); path.lineTo(+el.getAttribute('x2') || 0, +el.getAttribute('y2') || 0); }
  else return;
  const tr = el.getAttribute('transform');
  if (tr) { ctx.save(); applyTransform(ctx, tr); }
  ctx.globalAlpha = op;
  if (fill !== 'none' && tag !== 'line') {
    ctx.fillStyle = fill && fill.startsWith('url(') ? hatchPattern(ctx) : fill || '#000';
    ctx.fill(path);
  }
  if (stroke && stroke !== 'none' && sw > 0) {
    ctx.globalAlpha = op * num(el.getAttribute('stroke-opacity'), st.sop);
    ctx.strokeStyle = stroke; ctx.lineWidth = sw;
    ctx.lineCap = el.getAttribute('stroke-linecap') ?? st.cap; ctx.lineJoin = el.getAttribute('stroke-linejoin') ?? st.join;
    const dash = el.getAttribute('stroke-dasharray');
    ctx.setLineDash(dash ? dash.split(/[\s,]+/).map(Number) : []);
    ctx.stroke(path);
  }
  if (tr) ctx.restore();
}
/* Live drawings (a fighter repainted 30 times a second): the pose changes, the drawing mostly doesn't.
 * Each element's drawing (its path, colours, transform) is read from the SVG once and kept; a
 * MutationObserver on the drawing tells which elements the rig changed since the last paint, and only
 * those are read again. The canvas calls are exactly the ones paint() makes, so the pixels are too. */
const _watch = new WeakMap();
// every group also keeps a content version (__cv): it goes up when anything inside it changes. A
// group's own transform is its pose, not its content, so moving a group changes its parent's version.
const bump = (e) => { for (; e && e.nodeType === 1; e = e.parentNode) e.__cv = (e.__cv | 0) + 1; };
function dropDL(rs) {
  for (const r of rs) {
    const t = r.target;
    if (r.type === 'attributes') { t.__dl = null; bump(t.tagName === 'g' && r.attributeName === 'transform' ? t.parentNode : t); }
    else bump(t);
  }
}
function watched(root) {
  let o = _watch.get(root);
  if (!o) { o = new MutationObserver(dropDL); o.observe(root, { attributes: true, subtree: true, childList: true }); _watch.set(root, o); }
  else dropDL(o.takeRecords());
  return o;
}
function parseOps(tr) {
  if (!tr) return null;
  const ops = [], re = /(matrix|translate|rotate|scale)\(([^)]*)\)/g;
  let m;
  while ((m = re.exec(tr))) ops.push(m[1], m[2].split(/[\s,]+/).filter(Boolean).map(Number));
  return ops;
}
function applyOps(ctx, ops) {
  for (let i = 0; i < ops.length; i += 2) {
    const k = ops[i], v = ops[i + 1];
    if (k === 'matrix') ctx.transform(v[0], v[1], v[2], v[3], v[4], v[5]);
    else if (k === 'translate') ctx.translate(v[0], v[1] || 0);
    else if (k === 'scale') ctx.scale(v[0], v.length > 1 ? v[1] : v[0]);
    else { const a = (v[0] * Math.PI) / 180; if (v.length > 2) { ctx.translate(v[1], v[2]); ctx.rotate(a); ctx.translate(-v[1], -v[2]); } else ctx.rotate(a); }
  }
}
const NOPE = { skip: true };
function readDL(el) {
  const tag = el.tagName, A = (n) => el.getAttribute(n);
  const d = { tag, op: A('opacity'), fill: A('fill'), stroke: A('stroke'), sw: A('stroke-width'), cap: A('stroke-linecap'), join: A('stroke-linejoin'), sop: A('stroke-opacity'), tr: parseOps(A('transform')), path: null };
  if (tag === 'g') { d.clip = A('clip-path'); return d; }
  if (tag === 'path') { const s = A('d'); if (!s) return NOPE; d.path = new Path2D(s); }
  else if (tag === 'circle') { d.path = new Path2D(); d.path.arc(+A('cx') || 0, +A('cy') || 0, Math.max(0, +A('r') || 0), 0, Math.PI * 2); }
  else if (tag === 'ellipse') { d.path = new Path2D(); d.path.ellipse(+A('cx') || 0, +A('cy') || 0, Math.max(0, +A('rx') || 0), Math.max(0, +A('ry') || 0), 0, 0, Math.PI * 2); }
  else if (tag === 'rect') { d.path = new Path2D(); const x = +A('x') || 0, y = +A('y') || 0, w = +A('width') || 0, h = +A('height') || 0, r = +A('rx') || 0; if (r && d.path.roundRect) d.path.roundRect(x, y, w, h, r); else d.path.rect(x, y, w, h); }
  else if (tag === 'line') { d.path = new Path2D(); d.path.moveTo(+A('x1') || 0, +A('y1') || 0); d.path.lineTo(+A('x2') || 0, +A('y2') || 0); }
  else return NOPE;
  const dash = A('stroke-dasharray');
  d.dash = dash ? dash.split(/[\s,]+/).map(Number) : [];
  return d;
}
let _dlStats = { read: 0, kept: 0 };
function paintDL(ctx, el, st) {
  let d = el.__dl;
  if (d) _dlStats.kept++; else { d = el.__dl = readDL(el); _dlStats.read++; }
  if (d.skip) return;
  const op = num(d.op, 1) * st.op;
  if (op <= 0.003) return;
  const fill = d.fill ?? st.fill, stroke = d.stroke ?? st.stroke, sw = num(d.sw, st.sw);
  if (d.tag === 'g') {
    ctx.save();
    if (d.tr) applyOps(ctx, d.tr);
    const clip = d.clip;
    if (clip) { const id = clip.slice(5, -1), cp = document.getElementById(id); const cpp = cp && cp.firstElementChild; if (cpp && cpp.getAttribute('d')) ctx.clip(p2d(cpp.getAttribute('d'))); }
    const nst = { op, fill, stroke, sw, cap: d.cap ?? st.cap, join: d.join ?? st.join, sop: num(d.sop, st.sop) };
    if (!(_parts && op === 1 && fromPart(ctx, el, nst))) for (let c = el.firstElementChild; c; c = c.nextElementSibling) paintDL(ctx, c, nst);
    ctx.restore();
    return;
  }
  _dlStats.drawn = (_dlStats.drawn | 0) + 1;
  if (d.tr) { ctx.save(); applyOps(ctx, d.tr); }
  ctx.globalAlpha = op;
  if (fill !== 'none' && d.tag !== 'line') {
    ctx.fillStyle = fill && fill.startsWith('url(') ? hatchPattern(ctx) : fill || '#000';
    ctx.fill(d.path);
  }
  if (stroke && stroke !== 'none' && sw > 0) {
    ctx.globalAlpha = op * num(d.sop, st.sop);
    ctx.strokeStyle = stroke; ctx.lineWidth = sw;
    ctx.lineCap = d.cap ?? st.cap; ctx.lineJoin = d.join ?? st.join;
    ctx.setLineDash(d.dash);
    ctx.stroke(d.path);
  }
  if (d.tr) ctx.restore();
}
/* Pre-baked parts (drawSvg { parts: true }). A group whose content has not changed since the last
 * paint (a head between blinks, a crown, a bow, a torso drawing) is painted once into its own small
 * bitmap, in its own space, and from then on only that bitmap is drawn, wherever the pose puts it.
 * The pose (each group's transform) still changes every frame; the drawing is reused. A bitmap is
 * resampled when its part turns or scales, so edges are very slightly softer than vector: that is
 * why it is off at quality 'high' and on at 'medium' and 'low'. */
let _parts = false, _root = null;
const PART_MAX = 1400 * 1400;
let _pStats = { hits: 0, bakes: 0 };
/** conservative bounds of a path's d (control points included, arcs padded): [x0, y0, x1, y1] */
function pathBounds(d) {
  const T = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g);
  if (!T) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, cx = 0, cy = 0, sx = 0, sy = 0, cmd = '', i = 0;
  const add = (x, y, r = 0) => { if (x - r < x0) x0 = x - r; if (y - r < y0) y0 = y - r; if (x + r > x1) x1 = x + r; if (y + r > y1) y1 = y + r; };
  const n = () => +T[i++];
  while (i < T.length) {
    if (/[a-zA-Z]/.test(T[i])) cmd = T[i++];
    if (cmd === 'Z' || cmd === 'z') { cx = sx; cy = sy; continue; }
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(), bx = rel ? cx : 0, by = rel ? cy : 0;
    if (i >= T.length || /[a-zA-Z]/.test(T[i])) { i++; continue; }
    if (C === 'H') { cx = bx + n(); add(cx, cy); continue; }
    if (C === 'V') { cy = by + n(); add(cx, cy); continue; }
    if (C === 'A') {
      const rx = Math.abs(n()), ry = Math.abs(n()); i += 3; const x = bx + n(), y = by + n();
      const r = Math.max(2 * Math.max(rx, ry), Math.hypot(x - cx, y - cy));
      add(cx, cy, r); add(x, y, r); cx = x; cy = y; continue;
    }
    const k = C === 'C' ? 3 : C === 'S' || C === 'Q' ? 2 : 1;
    for (let j = 0; j < k; j++) { const x = bx + n(), y = by + n(); add(x, y); if (j === k - 1) { cx = x; cy = y; } }
    if (C === 'M') { sx = cx; sy = cy; cmd = rel ? 'l' : 'L'; }
  }
  return x0 <= x1 ? [x0, y0, x1, y1] : null;
}
function shapeBounds(el) {
  const A = (n) => +el.getAttribute(n) || 0;
  switch (el.tagName) {
    case 'path': { const d = el.getAttribute('d'); return d ? pathBounds(d) : null; }
    case 'circle': { const r = Math.abs(A('r')); return [A('cx') - r, A('cy') - r, A('cx') + r, A('cy') + r]; }
    case 'ellipse': { const rx = Math.abs(A('rx')), ry = Math.abs(A('ry')); return [A('cx') - rx, A('cy') - ry, A('cx') + rx, A('cy') + ry]; }
    case 'rect': return [A('x'), A('y'), A('x') + A('width'), A('y') + A('height')];
    case 'line': return [Math.min(A('x1'), A('x2')), Math.min(A('y1'), A('y2')), Math.max(A('x1'), A('x2')), Math.max(A('y1'), A('y2'))];
  }
  return null;
}
function opsMatrix(ops) {
  let m = new DOMMatrix();
  for (let i = 0; i < ops.length; i += 2) {
    const k = ops[i], v = ops[i + 1];
    if (k === 'matrix') m = m.multiply(new DOMMatrix(v.slice(0, 6)));
    else if (k === 'translate') m = m.translate(v[0], v[1] || 0);
    else if (k === 'scale') m = m.scale(v[0], v.length > 1 ? v[1] : v[0]);
    else if (v.length > 2) m = m.translate(v[1], v[2]).rotate(v[0]).translate(-v[1], -v[2]); else m = m.rotate(v[0]);
  }
  return m;
}
/** bounds of what a group's children draw, in the group's own space (null: nothing) */
function groupBounds(g, st) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, shapes = 0;
  for (let c = g.firstElementChild; c; c = c.nextElementSibling) {
    const d = c.__dl || (c.__dl = readDL(c));
    if (d.skip || num(d.op, 1) * st.op <= 0.003) continue;
    let b;
    if (d.tag === 'g') {
      const nst = { op: num(d.op, 1) * st.op, sw: num(d.sw, st.sw), join: d.join ?? st.join, stroke: d.stroke ?? st.stroke };
      const r = groupBounds(c, nst); if (!r) continue; b = r.b; shapes += r.shapes;
    } else {
      b = shapeBounds(c); if (!b) continue; shapes++;
      const stroke = d.stroke ?? st.stroke, sw = num(d.sw, st.sw);
      if (stroke && stroke !== 'none' && sw > 0) { const j = d.join ?? st.join, p = sw * (j === 'miter' ? 5 : 0.5) + 0.5; b = [b[0] - p, b[1] - p, b[2] + p, b[3] + p]; }
    }
    if (d.tr) {
      const m = opsMatrix(d.tr); let q0 = Infinity, q1 = Infinity, q2 = -Infinity, q3 = -Infinity;
      for (const [x, y] of [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]]) { const p = m.transformPoint({ x, y }); q0 = Math.min(q0, p.x); q1 = Math.min(q1, p.y); q2 = Math.max(q2, p.x); q3 = Math.max(q3, p.y); }
      b = [q0, q1, q2, q3];
    }
    x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]);
  }
  return x0 <= x1 ? { b: [x0, y0, x1, y1], shapes } : null;
}
let _sc = null;
/** one scratch canvas to paint parts into (grown as needed) */
function _scratch(w, h) {
  if (!_sc) _sc = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas');
  if (_sc.width < w || _sc.height < h || _sc.width > w * 2 || _sc.height > h * 2) { _sc.width = w; _sc.height = h; }
  return _sc;
}
function _toBitmap(sc, w, h) {
  if (sc.width === w && sc.height === h && sc.transferToImageBitmap) { const b = sc.transferToImageBitmap(); return b; }
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  c.getContext('2d').drawImage(sc, 0, 0);
  return c.transferToImageBitmap ? c.transferToImageBitmap() : c;
}
/** draw a group from its baked bitmap if it has one that still holds; false: paint it as usual */
function fromPart(ctx, g, st) {
  const cv = g.__cv | 0, key = st.fill + '|' + st.stroke + '|' + st.sw + '|' + st.cap + '|' + st.join + '|' + st.sop;
  let e = g.__pc;
  if (!e || e.cv !== cv || e.key !== key) {
    if (e && e.mem) { e.mem.release(); freeCanvas(e.c); }
    else if (e && e.c) freeCanvas(e.c);
    g.__pc = { cv, key, seen: 1, c: null };
    return false;
  }
  if (e.no) return false;
  if (++e.seen < 6) return false; // unchanged for five paints in a row: worth baking
  const m = ctx.getTransform(), s = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1;
  if (!e.c || Math.abs(s / e.s - 1) > 0.15) {
    if (!e.b) { const r = groupBounds(g, st); if (!r || r.shapes < 2) { e.no = true; return false; } e.b = r.b; }
    const [x0, y0, x1, y1] = e.b, ps = Math.min(2.5, s * 1.25); // a little extra resolution for turns
    const w = Math.ceil((x1 - x0) * ps) + 2, h = Math.ceil((y1 - y0) * ps) + 2;
    if (w * h > PART_MAX || w < 3 || h < 3) { e.no = true; return false; }
    const oc = _scratch(w, h), bg = oc.getContext('2d');
    bg.setTransform(1, 0, 0, 1, 0, 0); bg.clearRect(0, 0, w, h);
    bg.setTransform(ps, 0, 0, ps, (1 - x0 * ps), (1 - y0 * ps));
    _parts = false;
    for (let ch = g.firstElementChild; ch; ch = ch.nextElementSibling) paintDL(bg, ch, st);
    _parts = true;
    bg.globalAlpha = 1; bg.setLineDash([]);
    // an ImageBitmap: drawn faster than a canvas, and its pixels can be let go of at once
    if (e.c) freeCanvas(e.c);
    const c = (e.c = _toBitmap(oc, w, h));
    if (e.mem) e.mem.resize(w * h * 4);
    else e.mem = memory.register('fighter parts', w * h * 4, { owner: _root, free: () => { freeCanvas(e.c); e.c = null; e.mem = null; } });
    e.s = s; e.ps = ps; e.w = w; e.h = h; _pStats.bakes++;
  }
  e.mem && e.mem.touch();
  ctx.globalAlpha = 1;
  ctx.drawImage(e.c, 0, 0, e.w, e.h, e.b[0] - 1 / e.ps, e.b[1] - 1 / e.ps, e.w / e.ps, e.h / e.ps);
  _pStats.hits++;
  return true;
}

/** Let go of the pre-baked parts of a drawing (call when the drawing is destroyed). */
export function releaseDrawing(root) { memory.releaseAll(root, true); const o = _watch.get(root); if (o) { o.disconnect(); _watch.delete(root); } }

/** how many elements live paints read again vs kept from before, and parts drawn from their baked
 *  bitmap (hits) or baked (bakes), since the last call */
export function drawStats() { const s = { ..._dlStats, ..._pStats }; _dlStats = { read: 0, kept: 0 }; _pStats = { hits: 0, bakes: 0 }; return s; }

/** draw an SVG subtree into a 2D context (current transform = the subtree's parent user space).
 *  live: the subtree is a rig repainted often; its drawing is kept between paints (see above).
 *  parts: also draw unchanged groups from pre-baked bitmaps (see above; live only). */
export function drawSvg(ctx, node, { live = false, parts = false } = {}) {
  _live = live;
  const st = { op: 1, fill: '#000', stroke: null, sw: 1, cap: 'butt', join: 'miter', sop: 1 };
  if (live && typeof MutationObserver !== 'undefined') { watched(node); _parts = !!parts; _root = node; paintDL(ctx, node, st); _parts = false; _root = null; }
  else paint(ctx, node, st);
  _live = false;
  ctx.globalAlpha = 1; ctx.setLineDash([]);
}


/* ───────────────────────── atlas: baked looks packed into big pages ───────────────────────── */

const PAGE = 2048, PAD = 2;
class Atlas {
  constructor({ maxPages = 4, keepCanvas = true, onUpload = null, onEvict = null }) {
    Object.assign(this, { maxPages, keepCanvas, onUpload, onEvict });
    this.pages = [];
  }
  _newPage() {
    const pg = { i: this.pages.length, shelves: [], nextY: PAD, used: 0, pinned: false, canvas: null, ctx: null };
    if (this.keepCanvas) { pg.canvas = document.createElement('canvas'); pg.canvas.width = pg.canvas.height = PAGE; pg.ctx = pg.canvas.getContext('2d'); pg.mem = memory.track('crowd atlas', pg.canvas, { owner: this, pinned: true }); }
    this.pages.push(pg);
    return pg;
  }
  _place(pg, w, h) {
    for (const sh of pg.shelves) if (h <= sh.h && h >= sh.h * 0.7 && sh.x + w + PAD <= PAGE) { const x = sh.x; sh.x += w + PAD; return { x, y: sh.y }; }
    if (pg.nextY + h + PAD <= PAGE && w + 2 * PAD <= PAGE) { const sh = { y: pg.nextY, h, x: PAD + w + PAD }; pg.shelves.push(sh); pg.nextY += h + PAD; return { x: PAD, y: sh.y }; }
    return null;
  }
  _reset(pg) { pg.shelves = []; pg.nextY = PAD; pg.pinned = false; if (pg.ctx) pg.ctx.clearRect(0, 0, PAGE, PAGE); }
  resetAll() { this.pages.forEach((p) => this._reset(p)); }
  destroy() { for (const p of this.pages) { p.mem && p.mem.release(); freeCanvas(p.canvas); } this.pages = []; }
  /** Let go of trailing pages nothing has drawn from for `idle` frames. Returns how many went. */
  trimTail(frame, idle) {
    let n = 0;
    while (this.pages.length > 1) {
      const pg = this.pages[this.pages.length - 1];
      if (pg.pinned || frame - pg.used < idle) break;
      this.onEvict && this.onEvict(pg.i);
      pg.mem && pg.mem.release(); freeCanvas(pg.canvas);
      this.pages.pop(); n++;
    }
    return n;
  }
  /** copy a w×h canvas into the atlas; returns { page, x, y } or null when everything is in use */
  insert(src, w, h, frame, pinned = false) {
    let pg = null, pos = null;
    for (let i = this.pages.length - 1; i >= 0 && !pos; i--) { pg = this.pages[i]; pos = this._place(pg, w, h); }
    if (!pos) {
      if (this.pages.length < this.maxPages) { pg = this._newPage(); pos = this._place(pg, w, h); }
      else {
        // recycle the least recently used page that isn't on screen
        pg = this.pages.filter((p) => !p.pinned && frame - p.used > 30).sort((a, b) => a.used - b.used)[0];
        if (!pg) return null;
        this._reset(pg); this.onEvict && this.onEvict(pg.i);
        pos = this._place(pg, w, h);
      }
    }
    if (!pos) return null;
    if (pinned) pg.pinned = true;
    pg.used = frame;
    if (pg.ctx) { pg.ctx.clearRect(pos.x, pos.y, w, h); pg.ctx.drawImage(src, 0, 0, w, h, pos.x, pos.y, w, h); }
    this.onUpload && this.onUpload(pg.i, pos.x, pos.y, src, w, h);
    return { page: pg.i, x: pos.x, y: pos.y };
  }
}

/* ───────────────────────── WebGL2: every sprite in ONE instanced draw call ───────────────────────── */

const STRIDE = 13; // x y w h | u0 v0 u1 v1 | ax ay flip alpha | layer
class GLSprites {
  constructor(canvas, maxPages) {
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false, depth: false, stencil: false });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl; this.maxPages = maxPages; this.canvas = canvas;
    this.layers = 1; // pages on the GPU: grows as the atlas needs pages, shrinks when the last ones go unused
    this.data = new Float32Array(STRIDE * 2048); this.n = 0;
    this._init();
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this._init(); this.lost = false; this.onRestore && this.onRestore(); });
  }
  _init() {
    const gl = this.gl;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const vs = `#version 300 es
layout(location=0) in vec2 aC; layout(location=1) in vec4 iDst; layout(location=2) in vec4 iUV; layout(location=3) in vec4 iM; layout(location=4) in float iL;
uniform vec2 uView; out vec2 vUV; out float vA; flat out float vL;
void main(){ vec2 p = iDst.xy + vec2((aC.x - iM.x) * iDst.z * iM.z, (aC.y - iM.y) * iDst.w); vec2 n = p / uView * 2.0 - 1.0;
gl_Position = vec4(n.x, -n.y, 0.0, 1.0); vUV = mix(iUV.xy, iUV.zw, aC); vA = iM.w; vL = iL; }`;
    const fs = `#version 300 es
precision mediump float; precision mediump sampler2DArray;
uniform sampler2DArray uT; in vec2 vUV; in float vA; flat in float vL; out vec4 o;
void main(){ o = texture(uT, vec3(vUV, vL)) * vA; }`;
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    this.pr = pr; this.uView = gl.getUniformLocation(pr, 'uView');
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.inst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    const B = STRIDE * 4;
    [[1, 4, 0], [2, 4, 16], [3, 4, 32], [4, 1, 48]].forEach(([loc, size, off]) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, B, off); gl.vertexAttribDivisor(loc, 1); });
    gl.bindVertexArray(null);
    this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    this._texArray(this.layers);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  _texArray(n) {
    const gl = this.gl;
    this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, PAGE, PAGE, n);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.layers = n;
  }
  /** Re-make the page array with n pages, copying the pages that stay on the GPU (no CPU copy kept). */
  resize(n) {
    n = Math.max(1, Math.min(this.maxPages, n));
    if (n === this.layers || this.lost) return;
    const gl = this.gl, old = this.tex, keep = Math.min(n, this.layers);
    this._texArray(n);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb);
    for (let i = 0; i < keep; i++) {
      gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, old, 0, i);
      gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, 0, 0, PAGE, PAGE);
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteTexture(old);
    this.onResize && this.onResize(n);
  }
  destroy() { const gl = this.gl; if (!this.lost) gl.deleteTexture(this.tex); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  upload(page, x, y, src, w, h) {
    if (this.lost) return;
    if (page >= this.layers) this.resize(page + 1);
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, x, y, page, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, src);
  }
  begin(cap) { if (this.data.length < cap * STRIDE) this.data = new Float32Array(Math.ceil(cap * 1.5) * STRIDE); this.n = 0; }
  push(x, y, w, h, u0, v0, u1, v1, ax, ay, flip, a, layer) {
    const d = this.data, o = this.n++ * STRIDE;
    d[o] = x; d[o + 1] = y; d[o + 2] = w; d[o + 3] = h; d[o + 4] = u0; d[o + 5] = v0; d[o + 6] = u1; d[o + 7] = v1;
    d[o + 8] = ax; d[o + 9] = ay; d[o + 10] = flip; d[o + 11] = a; d[o + 12] = layer;
  }
  flush(W, H) {
    if (this.lost) return;
    const gl = this.gl;
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (!this.n) return;
    gl.useProgram(this.pr); gl.uniform2f(this.uView, W, H);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.subarray(0, this.n * STRIDE), gl.STREAM_DRAW);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n);
    gl.bindVertexArray(null);
  }
}


/** bounding box of visible pixels (alpha > 6), padded by 1px */
function trim(g, w, h) {
  const d = g.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    let row = y * w * 4 + 3;
    for (let x = 0; x < w; x++, row += 4) if (d[row] > 6) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
  }
  if (x1 < 0) return null;
  x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(w - 1, x1 + 1); y1 = Math.min(h - 1, y1 + 1);
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/* ───────────────────────── Baker: SVG rig → cached canvases ───────────────────────── */

class Baker {
  constructor({ atlas }) {
    this.atlas = atlas;
    this.cache = new Map(); // key -> sprite (a rectangle in an atlas page)
    this.wanted = new Map(); // key -> { req, score, seen }
    this.inflight = 0;
    this.rigs = new Map();
    this.frame = 0;
    this.stats = { baked: 0, evicted: 0, bakeMs: 0 };
    this.host = document.createElement('div');
    // display:none: the rigs are only read, never rendered by the browser, so DOM changes cost no paint or layout
    Object.assign(this.host.style, { display: 'none' });
    this.host.setAttribute('aria-hidden', 'true');
    document.body.appendChild(this.host);
  }

  rig(specId, spec, view = 'front') {
    const rk = view === 'front' ? specId : specId + '@' + view;
    let r = this.rigs.get(rk);
    if (r) return r;
    const W = 700, H = 900, ground = H - 60;
    const div = document.createElement('div');
    div.style.width = W + 'px';
    this.host.appendChild(div);
    const st = new Stage(div, { width: W, height: H, groundY: ground, background: 'none', boil: false, quality: 'high', label: 'bake' });
    st.pause();
    st.wind = 6;
    const fig = new Figure(st, spec, { x: W / 2, scale: 1 });
    fig.shadowEl.remove();
    fig.root.removeAttribute('filter'); fig._applyFilter = () => {};
    fig.personality.settle = 0;
    fig._nextBlink = Infinity;
    fig._sacc.next = Infinity;
    // with the drawn angle models loaded, walking looks are baked from the separately drawn side view
    if (view === 'side' && fig.setAngle) fig.setAngle(90);
    // let cloth and hair settle into a natural hang
    for (let i = 0; i < 75; i++) { st.time += 1 / 30; fig.state.sway = 0; fig.update(st.time, 1 / 30); }
    const top = fig.metrics.topY;
    const hgt = -top + 70, wid = hgt * 1.08;
    const frame = { x0: W / 2 - wid / 2, y0: ground + top - 50, w: wid, h: hgt + 26 };
    frame.ax = 0.5; frame.ay = (ground - frame.y0) / frame.h;
    r = { st, fig, frame, spec, view };
    this.rigs.set(rk, r);
    return r;
  }

  get(key) { const s = this.cache.get(key); if (s) s.used = this.frame; return s; }
  has(key) { return this.cache.has(key); }

  want(key, req, score = 1) {
    if (this.cache.has(key)) return;
    const w = this.wanted.get(key);
    if (w) { if (!w.busy) { w.score += score; w.seen = this.frame; } }
    else this.wanted.set(key, { key, req, score, seen: this.frame, busy: false });
  }

  /** bake as many looks as fit in the budget, most wanted first */
  pump(budgetMs) {
    this.frame++;
    if (!this.wanted.size) return;
    const t0 = now();
    // drop requests nobody has asked for in a while
    if (this.frame % 60 === 0) for (const [k, w] of this.wanted) if (!w.busy && this.frame - w.seen > 240) this.wanted.delete(k);
    let list = null;
    while (now() - t0 < budgetMs) {
      if (!list) { list = [...this.wanted.values()].filter((w) => !w.busy).sort((a, b) => b.score - a.score); if (!list.length) break; }
      const w = list.shift();
      if (!w) break;
      w.busy = true;
      this._bake(w);
    }
    this.stats.bakeMs = now() - t0;
  }

  _bake(w) {
    const { req } = w;
    const side = req.walkF >= 0 && !!Figure.prototype._updateAngle;
    const r = this.rig(req.specId, req.spec, side ? 'side' : 'front');
    const f = r.fig, st = r.st;
    // put the rig into exactly this state, with no idle noise
    const { out } = blendTarget(req.emo === 'neutral' || !req.lvl ? {} : { [req.emo]: req.lvl === 1 ? 0.55 : 1 });
    Object.assign(f.state, out);
    f.nv = faceExtra(req.emo === 'neutral' || !req.lvl ? {} : { [req.emo]: req.lvl === 1 ? 0.55 : 1 });
    f.state.sway = 0; f.state.tremble = 0;
    for (const k in f.gesture) f.gesture[k] = 0;
    f.motion.y = 0; f.motion.sq = 0;
    f.motion.walk = req.walkF >= 0 ? 1 : 0; f.motion.step = req.walkF >= 0 ? req.walkF / 3 : 0;
    const p = { ...POSE_BASE, ...(POSES[req.pose] || {}) };
    Object.assign(f.poseState, p); f.hands = [p.handL, p.handR];
    f.blinkAmt = req.blink ? 1 : 0;
    f._talk = req.talk ? 0.7 : 0;
    f.look.gx = req.gaze * 3.2; f.look.gy = 0; f.look.fx = req.gaze * 5; f.look.fy = 0; f.look.tilt = req.gaze * 2.5;
    f._sacc.x = f._sacc.y = 0;
    f._breathPh = 0; f._lastX = f.x;
    f.lookTarget = null; f._lookFn = null; f._glance = null;
    if (side) { f._ph = (req.walkF * Math.PI) / 3; f.motion.walk = 1; }
    f.update(st.time, 0);
    // draw just the frame around the figure, at the tier's pixel size, straight to canvas
    const fr = r.frame, pxH = req.tier, pxW = Math.round((req.tier * fr.w) / fr.h), k = pxH / fr.h;
    const tmp = this._tmp || (this._tmp = document.createElement('canvas'));
    if (tmp.width < pxW || tmp.height < pxH) { tmp.width = Math.max(tmp.width, pxW); tmp.height = Math.max(tmp.height, pxH); }
    const tg = tmp.getContext('2d');
    tg.setTransform(1, 0, 0, 1, 0, 0); tg.clearRect(0, 0, pxW, pxH);
    tg.setTransform(k, 0, 0, k, -fr.x0 * k, -fr.y0 * k);
    drawSvg(tg, f.views ? f.views[f._viewNow].root : f.root);
    // paper-cutout drop shadow, then the figure, into an exactly-sized canvas for upload
    const c = this._spr || (this._spr = document.createElement('canvas'));
    c.width = pxW; c.height = pxH;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.shadowColor = 'rgba(42,22,8,0.3)'; g.shadowBlur = 3.5 * k; g.shadowOffsetX = 3 * k; g.shadowOffsetY = 4 * k;
    g.drawImage(tmp, 0, 0, pxW, pxH, 0, 0, pxW, pxH);
    this.wanted.delete(w.key);
    // trim transparent margins: smaller quads = less pixel fill and more looks per atlas page
    const t = trim(g, pxW, pxH);
    if (t && (t.w < pxW || t.h < pxH)) {
      const tc = this._trimC || (this._trimC = document.createElement('canvas'));
      tc.width = t.w; tc.height = t.h;
      tc.getContext('2d').drawImage(c, t.x, t.y, t.w, t.h, 0, 0, t.w, t.h);
      this.store(w.key, tc, t.w, t.h, (fr.ax * pxW - t.x) / t.w, (fr.ay * pxH - t.y) / t.h, (fr.h * t.h) / pxH);
    } else this.store(w.key, c, pxW, pxH, fr.ax, fr.ay, fr.h);
  }

  /** put a finished canvas into the atlas under a key */
  store(key, c, w, h, ax, ay, unitH, pinned = false) {
    const slot = this.atlas.insert(c, w, h, this.frame, pinned);
    if (!slot) return null;
    const spr = { page: slot.page, sx: slot.x, sy: slot.y, w, h, ax, ay, unitH, used: this.frame, u0: slot.x / PAGE, v0: slot.y / PAGE, u1: (slot.x + w) / PAGE, v1: (slot.y + h) / PAGE };
    this.cache.set(key, spr);
    this.stats.baked++;
    return spr;
  }
  dropPage(i) { for (const [k, s] of this.cache) if (s.page === i) { this.cache.delete(k); this.stats.evicted++; } }

  destroy() { this.host.remove(); this.cache.clear(); this.wanted.clear(); }
}

/* ───────────────────────── one crowd member (no DOM) ───────────────────────── */

const RESPOND = { raudra: 'bhayanaka' }; // what an emotion turns into when it spreads; others spread as themselves

export class CrowdMember {
  constructor(crowd, specId, opts) {
    this.crowd = crowd;
    this.specId = specId;
    const S = crowd._spec(specId);
    this.name = S.name;
    this.x = opts.x; this.y = opts.y;
    this.baseScale = opts.scale ?? 1;
    this.facing = opts.facing ?? (Math.random() < 0.5 ? -1 : 1);
    const P = S.personality || {};
    const jitter = () => 0.85 + Math.random() * 0.3;
    this.expr = (P.expressiveness ?? 1) * jitter();
    this.tempo = (P.tempo ?? 1) * jitter();
    this.energy = (P.energy ?? 1) * jitter();
    this.mood = P.mood ? resolveEmotion(P.mood) : 'neutral';
    this.moodLvl = P.mood ? 1 : 0;
    this.emo = this.mood; this.lvl = this.moodLvl; this.tEmo = this.mood; this.tLvl = this.moodLvl;
    this.pose = S.pose || 'stand';
    this.blink = 0; this.nextBlink = Math.random() * 4; this.gaze = 0; this.talk = 0; this.walkF = -1;
    this.sampleT = Math.random() / SAMPLE_HZ;
    this.sq = 0; this.sqV = 0; this.hopY = 0; this.hopV = 0;
    this.breathPh = Math.random() * 6.28;
    this.jx = 0; this.jy = 0; this.jt = 0;
    this.targetX = null; this.speed = 0; this.stepDist = 0;
    this.settleAt = 0; this.refractory = 0;
    this.emote = null; this.emoteT = 0;
    this.sayText = null; this.sayUntil = 0; this.sayShown = 0;
    this.key = ''; this.tier = 96;
    this.tremble = 0;
    this.sc = this.baseScale * crowd.depthScale(this.y);
    this._key();
  }

  /** big reaction: anticipation, step into the emotion, maybe hop, emote, spread, settle back */
  react(emotion, intensity = 1, { spread = true } = {}) {
    const k = resolveEmotion(emotion), p = PRESETS[k];
    const lvl = intensity * this.expr > 0.62 ? 2 : 1;
    this.tEmo = k; this.tLvl = lvl;
    const up = (p.params.squash ?? 0) <= 0;
    this.sq = up ? 0.09 : -0.05; this.sqV = 0; // anticipation, then the spring overshoots
    if ((k === 'hasya' || k === 'adbhuta' || k === 'surprise') && lvl >= 2 && this.hopY === 0) this.hopV = -(160 + 80 * this.energy);
    if (p.emote && lvl >= 2) { this.emote = p.emote; this.emoteT = 0; }
    this.tremble = (p.params.tremble ?? 0) * lvl / 2;
    this.settleAt = this.crowd.time + (2.4 + Math.random()) / this.tempo;
    this.blink = 1; this.sampleT = 0;
    if (spread) this.crowd._spread(this, k, intensity);
    return this;
  }
  /** quietly ease into a feeling (no anticipation, no spreading) */
  feel(emotion, intensity = 1) { this.tEmo = resolveEmotion(emotion); const I = intensity * this.expr; this.tLvl = I < 0.15 ? 0 : I > 0.62 ? 2 : 1; this.settleAt = 0; return this; }
  walkTo(x, speed = 55) { this.targetX = x; this.speed = speed * this.tempo; this.facing = Math.sign(x - this.x) || this.facing; return this; }
  setPose(name) { this.pose = name; return this; }
  hop() { if (this.hopY === 0) this.hopV = -(170 + 70 * this.energy); this.sq = 0.1; return this; }
  say(text, seconds = 2.4) { this.sayText = text; this.sayUntil = this.crowd.time + seconds; this.sayShown = 0; return this; }

  get scale() { return this.sc; }

  _key() {
    // gaze and walk frames only exist for the resting look; emotions use the straight-ahead, standing look
    const rest = this.emo === this.mood && this.lvl === this.moodLvl;
    const g = rest ? this.gaze : 0, wf = rest ? this.walkF : -1, b = wf >= 0 ? 0 : this.blink;
    this.key = `${this.specId}|${this.emo}|${this.lvl}|${b}|${g}|${this.pose}|${wf}|0|${this.tier}`;
    this._g = g; this._wf = wf; this._b = b;
  }

  /** advance expression "on twos" */
  _sample(t, pointer) {
    // emotion: step down out of the old feeling through a low level, then up into the new one
    if (this.emo !== this.tEmo) {
      if (this.lvl > 1) this.lvl--;
      else { this.emo = this.tEmo; this.lvl = Math.min(1, this.tLvl); }
    } else if (this.lvl < this.tLvl) this.lvl++;
    else if (this.lvl > this.tLvl) this.lvl--;
    if (this.emo !== 'neutral' && this.lvl === 0) this.emo = this.tEmo === 'neutral' ? 'neutral' : this.emo;
    if (this.emo === 'neutral') this.lvl = 0;
    // blink
    if (this.blink) this.blink = 0;
    else if (t > this.nextBlink) { this.blink = 1; this.nextBlink = t + 1.8 + Math.random() * 3.5; }
    // talk
    if (this.sayText) this.talk = this.talk ? 0 : Math.random() < 0.75 ? 1 : 0; else this.talk = 0;
    // gaze toward the pointer when it's near, otherwise an occasional glance
    if (pointer && Math.abs(pointer.x - this.x) < 280 && Math.abs(pointer.y - (this.y - 120 * this.scale)) < 260) {
      const dx = (pointer.x - this.x) * this.facing;
      this.gaze = dx > 25 ? 1 : dx < -25 ? -1 : 0;
    } else if (Math.random() < 0.02) this.gaze = Math.random() < 0.6 ? 0 : Math.random() < 0.5 ? -1 : 1;
    // walk frames
    this.walkF = this.targetX != null ? Math.floor(this.stepDist / 12) % 6 : -1;
    // boil-like jitter, redrawn on twos
    this.jx = (Math.random() - 0.5) * 0.9; this.jy = (Math.random() - 0.5) * 0.6;
  }
}

/* ───────────────────────── Crowd ───────────────────────── */

export class Crowd {
  /**
   * new Crowd(stage, { renderer: 'webgl2'|'2d', dpr, maxPages, contagion: { radius, speed, decay, min }, wander })
   * Draws on a canvas laid over the stage's SVG (below nothing: it is the top layer).
   */
  constructor(stage, opts = {}) {
    this.stage = stage;
    this.members = [];
    this.time = 0;
    this.specs = new Map();
    this.contagion = { radius: 85, speed: 260, decay: 0.78, min: 0.28, ...(opts.contagion || {}) };
    this.wander = opts.wander ?? 0.02;
    this.horizon = opts.horizon ?? stage.horizon + 60;
    this.near = opts.near ?? stage.height;
    this.farScale = opts.farScale ?? 0.38;
    this.dprCap = opts.dpr ?? 1.5;
    this.resScale = 1; // adaptive resolution: drops when frames are slow, recovers when there's headroom
    this.adaptive = opts.adaptive ?? true;
    this._slow = 0; this._fast = 0;
    this.events = [];
    this.stats = { members: 0, updateMs: 0, drawMs: 0, fps: 60, frameMs: 16 };
    this._sorted = true;

    const host = stage.svg.parentNode;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    this.canvas = document.createElement('canvas');
    Object.assign(this.canvas.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none' });
    host.appendChild(this.canvas);
    // GPU path: WebGL2 instancing. Fallback: 2D canvas drawing from atlas pages.
    const maxPages = opts.maxPages ?? 4;
    this.gl = null;
    if (opts.renderer !== '2d') { try { this.gl = new GLSprites(this.canvas, maxPages); } catch (e) { this.gl = null; } }
    if (!this.gl) this.ctx = this.canvas.getContext('2d');
    this.renderer = this.gl ? 'webgl2' : '2d';
    const atlas = new Atlas({ maxPages, keepCanvas: !this.gl, onUpload: this.gl ? (pg, x, y, src, w, h) => this.gl.upload(pg, x, y, src, w, h) : null, onEvict: (i) => this.baker.dropPage(i) });
    this.baker = new Baker({ atlas }); this.atlas = atlas;
    // the GPU atlas: maxPages pages of 2048 × 2048, allocated up front
    // the GPU atlas: pages of 2048 × 2048, as many as are in use (it grows and shrinks)
    if (this.gl) { this._gpuMem = memory.register('crowd gpu', PAGE * PAGE * 4 * this.gl.layers, { owner: this, pinned: true }); this.gl.onResize = (n) => this._gpuMem && this._gpuMem.resize(PAGE * PAGE * 4 * n); }
    // short of memory: let go of unused pages sooner
    this._offPressure = memory.on('pressure', () => this.trimPages(60));
    // speech and emote marks live on a light 2D overlay above the sprites
    this.overlay = document.createElement('canvas');
    Object.assign(this.overlay.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none' });
    host.appendChild(this.overlay);
    this.octx = this.overlay.getContext('2d');
    this._resize();
    this._ro = new ResizeObserver(() => this._resize());
    this._ro.observe(stage.svg);
    const shc = this._makeShadow();
    this._shadowSpr = this.baker.store('__shadow', shc, shc.width, shc.height, 0.5, 0.5, 1, true);
    if (this.gl) this.gl.onRestore = () => { this.baker.cache.clear(); atlas.resetAll(); this._shadowSpr = this.baker.store('__shadow', shc, shc.width, shc.height, 0.5, 0.5, 1, true); };

    this._onTick = ({ dt }) => { const t = now(); this.frame(dt); frame.mark('crowd', now() - t); };
    this._offTick = stage.on('tick', this._onTick);
  }

  _resize() {
    const r = this.stage.svg.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, this.dprCap) * this.resScale;
    this.canvas.width = this.overlay.width = Math.max(1, Math.round(r.width * dpr));
    this.canvas.height = this.overlay.height = Math.max(1, Math.round(r.height * dpr));
    this.k = this.canvas.width / this.stage.width; // device px per stage unit
  }

  _makeShadow() {
    const c = document.createElement('canvas'); c.width = 64; c.height = 16;
    const g = c.getContext('2d'), grd = g.createRadialGradient(32, 8, 1, 32, 8, 32);
    grd.addColorStop(0, 'rgba(42,22,8,0.42)'); grd.addColorStop(1, 'rgba(42,22,8,0)');
    g.fillStyle = grd; g.scale(1, 0.25); g.fillRect(0, 0, 64, 64);
    const c2 = document.createElement('canvas'); c2.width = 64; c2.height = 16;
    const g2 = c2.getContext('2d'), grd2 = g2.createRadialGradient(32, 8, 1, 32, 8, 30);
    grd2.addColorStop(0, 'rgba(42,22,8,0.42)'); grd2.addColorStop(1, 'rgba(42,22,8,0)');
    g2.setTransform(1, 0, 0, 0.25, 0, 6); g2.fillStyle = grd2; g2.fillRect(0, 0, 64, 64);
    return c2;
  }

  _spec(id) {
    let s = this.specs.get(id);
    if (!s) { s = resolveSpec(typeof id === 'string' ? id : id); this.specs.set(id, s); }
    return s;
  }

  /** register a custom spec under a name so many members can share it */
  defineSpec(id, spec) { this.specs.set(id, resolveSpec(spec)); return id; }

  depthScale(y) { return lerp(this.farScale, 1, clamp((y - this.horizon) / (this.near - this.horizon), 0, 1)); }

  add(specId, opts = {}) {
    const m = new CrowdMember(this, specId, { x: opts.x ?? Math.random() * this.stage.width, y: opts.y ?? lerp(this.horizon + 20, this.near - 10, Math.random()), ...opts });
    m.tier = this._tierFor(m); m._key();
    this.members.push(m);
    this._sorted = false;
    // make sure the resting look gets baked first
    this.baker.want(m.key, this._req(m), 1000);
    return m;
  }
  remove(m) { const i = this.members.indexOf(m); if (i >= 0) this.members.splice(i, 1); }
  clear() { this.members.length = 0; this.events.length = 0; }

  /** Send a feeling outward from a point, like a ripple through the crowd. */
  stimulus(x, y, emotion, intensity = 1) {
    const k = resolveEmotion(emotion), R = this.contagion.radius * 1.6;
    for (const m of this.members) {
      const d = Math.hypot(m.x - x, (m.y - y) * 1.4);
      if (d < R) this._schedule(this.time + d / this.contagion.speed, m, k, intensity * (1 - (d / R) * 0.25));
    }
  }

  _schedule(t, m, emo, I) {
    const ev = { t, m, emo, I };
    const a = this.events;
    let lo = 0, hi = a.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (a[mid].t < t) lo = mid + 1; else hi = mid; }
    a.splice(lo, 0, ev);
  }

  _spread(src, emo, I) {
    const C = this.contagion, next = I * C.decay;
    if (next < C.min) return;
    const out = RESPOND[emo] || emo;
    this._ensureGrid();
    const cs = C.radius, cx = Math.floor(src.x / cs), cy = Math.floor(src.y / cs);
    for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
      const cell = this._grid.get(gx * 73856093 ^ gy * 19349663);
      if (!cell) continue;
      for (const m of cell) {
        if (m === src || m.refractory > this.time) continue;
        const d = Math.hypot(m.x - src.x, (m.y - src.y) * 1.4);
        if (d > C.radius) continue;
        this._schedule(this.time + d / C.speed + Math.random() * 0.08, m, out, next);
      }
    }
  }

  _ensureGrid() {
    if (this._gridFrame === this._frameNo) return;
    this._gridFrame = this._frameNo;
    const cs = this.contagion.radius, g = (this._grid ||= new Map());
    g.clear();
    for (const m of this.members) {
      const key = Math.floor(m.x / cs) * 73856093 ^ Math.floor(m.y / cs) * 19349663;
      let cell = g.get(key); if (!cell) g.set(key, (cell = [])); cell.push(m);
    }
  }

  _req(m) { return { specId: m.specId, spec: this._spec(m.specId), emo: m.emo, lvl: m.lvl, blink: m._b, gaze: m._g, pose: m.pose, walkF: m._wf, talk: 0, tier: m.tier }; }

  _tierFor(m) {
    const px = 300 * m.scale * this.k; // approximate on-screen height in device pixels
    for (const t of TIERS) if (t >= px * 0.8) return t;
    return TIERS[TIERS.length - 1];
  }

  /** the best available look for a member (exact, else the closest cached stand-in) */
  _sprite(m) {
    const b = this.baker;
    let s = b.get(m.key);
    if (s) return s;
    b.want(m.key, this._req(m), 1);
    const base = `${m.specId}|`;
    const tries = [
      `${base}${m.emo}|${m.lvl}|0|0|${m.pose}|-1|0|${m.tier}`,
      `${base}${m.emo}|${Math.max(0, m.lvl - 1)}|0|0|${m.pose}|-1|0|${m.tier}`,
      `${base}${m.mood}|${m.moodLvl}|0|0|${m.pose}|-1|0|${m.tier}`,
      `${base}neutral|0|0|0|${m.pose}|-1|0|${m.tier}`,
    ];
    for (const k of tries) { s = b.get(k); if (s) return s; }
    for (const t of TIERS) { s = b.get(`${base}neutral|0|0|0|${m.pose}|-1|0|${t}`) || b.get(`${base}${m.mood}|${m.moodLvl}|0|0|${m.pose}|-1|0|${t}`); if (s) return s; }
    // ask for the resting look with high priority so something shows soon
    const rest = { ...this._req(m), emo: 'neutral', lvl: 0, blink: 0, gaze: 0, walkF: -1, talk: 0 };
    b.want(`${base}neutral|0|0|0|${m.pose}|-1|0|${m.tier}`, rest, 50);
    return null;
  }

  /** warm the cache with the common looks for the characters in use (runs in idle budget) */
  prewarm(emotions = ['hasya', 'adbhuta', 'bhayanaka', 'karuna', 'raudra', 'shringara', 'veera', 'shanta', 'surprise']) {
    const seen = new Set();
    for (const m of this.members) {
      const id = `${m.specId}|${m.tier}|${m.pose}`;
      if (seen.has(id)) continue;
      seen.add(id);
      for (const e of emotions) for (let l = 1; l <= 2; l++) {
        for (const bl of [0, 1]) {
          const req = { ...this._req(m), emo: e, lvl: l, blink: bl, gaze: 0, walkF: -1, talk: 0 };
          this.baker.want(`${m.specId}|${e}|${l}|${bl}|0|${m.pose}|-1|0|${m.tier}`, req, bl ? 0.3 : 0.5);
        }
      }
      for (const g of [-1, 1]) this.baker.want(`${m.specId}|${m.emo}|${m.lvl}|0|${g}|${m.pose}|-1|0|${m.tier}`, { ...this._req(m), blink: 0, gaze: g, walkF: -1, talk: 0 }, 0.8);
      this.baker.want(`${m.specId}|${m.emo}|${m.lvl}|1|0|${m.pose}|-1|0|${m.tier}`, { ...this._req(m), blink: 1, gaze: 0, walkF: -1, talk: 0 }, 0.9);
    }
  }

  /* ── per frame ── */
  frame(dt) {
    this._frameNo = (this._frameNo || 0) + 1;
    const t0 = now();
    this.time += dt;
    const t = this.time, st = this.stage, pointer = st.pointer;

    // scheduled contagion events
    const ev = this.events;
    let n = 0;
    while (n < ev.length && ev[n].t <= t) {
      const e = ev[n++];
      if (e.m.refractory > t) continue;
      e.m.refractory = t + 1.4;
      e.m.react(e.emo, e.I, { spread: true });
    }
    if (n) ev.splice(0, n);

    const W = st.width, sampleDt = 1 / SAMPLE_HZ;
    for (let i = 0; i < this.members.length; i++) {
      const m = this.members[i];
      m.sc = m.baseScale * this.depthScale(m.y);
      // expression on twos
      m.sampleT += dt * m.tempo;
      if (m.sampleT >= sampleDt) {
        m.sampleT -= sampleDt;
        if (m.settleAt && t > m.settleAt) { m.tEmo = m.mood; m.tLvl = m.moodLvl; m.settleAt = 0; m.tremble *= 0.3; }
        if (m.sayText && t > m.sayUntil) m.sayText = null;
        m._sample(t, pointer);
        m.tier = this._tierFor(m);
        m._key();
      }
      // continuous motion
      if (m.targetX != null) {
        const d = m.targetX - m.x, step = m.speed * dt;
        if (Math.abs(d) <= step) { m.x = m.targetX; m.targetX = null; }
        else { m.x += Math.sign(d) * step; m.stepDist += step; }
      } else if (this.wander && Math.random() < this.wander * dt) {
        m.walkTo(clamp(m.x + (Math.random() - 0.5) * 220, 30, W - 30), 35 + Math.random() * 30);
      }
      if (m.hopV || m.hopY) {
        m.hopV += 900 * dt; m.hopY += m.hopV * dt * m.scale;
        if (m.hopY >= 0) { m.hopY = 0; m.hopV = 0; m.sq = 0.12; }
      }
      // squash spring (overshoot gives the elastic settle)
      m.sqV += (-m.sq * 260 - m.sqV * 14) * dt;
      m.sq += m.sqV * dt;
      m.breathPh += dt * 1.7 * m.energy;
      if (m.emote) { m.emoteT += dt; if (m.emoteT > 1.6) m.emote = null; }
    }
    if (!this._sorted || this._frameNo % 15 === 0) { this.members.sort((a, b) => a.y - b.y); this._sorted = true; }
    const t1 = now();
    this._draw();
    const t2 = now();
    // spend leftover time baking new looks
    const used = t2 - t0;
    // on a struggling device bake in smaller slices, so the crowd keeps moving while looks fill in
    const slow = this.stats.frameMs > 22;
    this.baker.pump(slow ? Math.max(1, 4 - used) : Math.max(1.5, 9 - used));
    this.stats.members = this.members.length;
    // every couple of seconds, give back atlas pages that no one has drawn from for ~10 s
    if ((this._frameNo % 120) === 0) this.trimPages(600);
    this.stats.updateMs += (t1 - t0 - this.stats.updateMs) * 0.1;
    this.stats.drawMs += (t2 - t1 - this.stats.drawMs) * 0.1;
    this.stats.frameMs += (dt * 1000 - this.stats.frameMs) * 0.08;
    this.stats.fps = 1000 / Math.max(1, this.stats.frameMs);
    if (this.adaptive && this.members.length) {
      const fm = this.stats.frameMs;
      this._slow = fm > 22 ? this._slow + dt : 0;
      this._fast = fm < 17.5 ? this._fast + dt : 0;
      if (this._slow > 1.2 && this.resScale > 0.5) { this.resScale = Math.max(0.5, this.resScale - 0.15); this._slow = 0; this._resize(); }
      else if (this._fast > 4 && this.resScale < 1) { this.resScale = Math.min(1, this.resScale + 0.1); this._fast = 0; this._resize(); }
    }
    this.stats.resScale = this.resScale;
  }

  /** Free atlas pages (at the end of the atlas) that nothing has drawn from for `idle` frames. */
  trimPages(idle = 600) {
    const A = this.atlas; if (!A) return 0;
    const n = A.trimTail(this.baker.frame, idle);
    if (n && this.gl) this.gl.resize(A.pages.length);
    if (n) this.stats.pagesFreed = (this.stats.pagesFreed || 0) + n;
    return n;
  }
  get atlasPages() { return this.atlas ? this.atlas.pages.length : 0; }

  _draw() {
    const k = this.k, ms = this.members, A = this.baker.atlas, fno = this.baker.frame, sh = this._shadowSpr;
    if (this.gl) {
      const R = this.gl;
      R.begin(ms.length * 2 + 1);
      if (sh) for (let i = 0; i < ms.length; i++) {
        const m = ms[i], s = m.sc * k, air = clamp(-m.hopY / 60, 0, 0.7);
        R.push(m.x * k, m.y * k, 92 * s * (1 - air * 0.5), 18 * s, sh.u0, sh.v0, sh.u1, sh.v1, 0.5, 0.5, 1, 1 - air, sh.page);
      }
      for (let i = 0; i < ms.length; i++) {
        const m = ms[i], spr = this._sprite(m);
        if (!spr) continue;
        const s = m.sc * k, dh = spr.unitH * s, dw = (dh * spr.w) / spr.h;
        const br = Math.sin(m.breathPh) * 0.008;
        const trem = m.tremble ? (Math.random() - 0.5) * 1.6 * m.tremble * s : 0;
        R.push((m.x + m.jx) * k + trem, (m.y + m.jy + m.hopY) * k, dw * (1 + m.sq), dh * (1 - m.sq + br), spr.u0, spr.v0, spr.u1, spr.v1, spr.ax, spr.ay, m.facing, 1, spr.page);
        A.pages[spr.page].used = fno;
      }
      R.flush(this.canvas.width, this.canvas.height);
    } else {
      const ctx = this.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      if (sh) {
        const pc = A.pages[sh.page].canvas;
        for (let i = 0; i < ms.length; i++) {
          const m = ms[i], s = m.sc * k, air = clamp(-m.hopY / 60, 0, 0.7), w = 92 * s * (1 - air * 0.5), h = 18 * s;
          ctx.globalAlpha = 1 - air;
          ctx.drawImage(pc, sh.sx, sh.sy, sh.w, sh.h, m.x * k - w / 2, m.y * k - h / 2, w, h);
        }
        ctx.globalAlpha = 1;
      }
      for (let i = 0; i < ms.length; i++) {
        const m = ms[i], spr = this._sprite(m);
        if (!spr) continue;
        const s = m.sc * k, dh = spr.unitH * s, dw = (dh * spr.w) / spr.h;
        const br = Math.sin(m.breathPh) * 0.008;
        const trem = m.tremble ? (Math.random() - 0.5) * 1.6 * m.tremble * s : 0;
        ctx.setTransform(m.facing * (1 + m.sq), 0, 0, 1 - m.sq + br, (m.x + m.jx) * k + trem, (m.y + m.jy + m.hopY) * k);
        ctx.drawImage(A.pages[spr.page].canvas, spr.sx, spr.sy, spr.w, spr.h, -spr.ax * dw, -spr.ay * dh, dw, dh);
        A.pages[spr.page].used = fno;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    // overlay: only touched when something is (or just was) on it
    let any = false;
    for (let i = 0; i < ms.length; i++) if (ms[i].emote || ms[i].sayText) { any = true; break; }
    if (any || this._overlayDirty) {
      const o = this.octx;
      o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, this.overlay.width, this.overlay.height);
      if (any) {
        for (let i = 0; i < ms.length; i++) if (ms[i].emote) this._drawEmote(ms[i]);
        for (let i = 0; i < ms.length; i++) if (ms[i].sayText) this._drawBubble(ms[i]);
      }
      this._overlayDirty = any;
    }
  }

  _headTop(m) { const s = this._spec(m.specId); const b = s.body; return -(b.thigh + b.shin + b.torso + b.neck + b.headR * b.headH * 2.2) * m.scale; }

  _drawEmote(m) {
    const ctx = this.octx, k = this.k, s = m.scale * k;
    if (s < 0.28) return;
    const a = m.emoteT < 0.15 ? m.emoteT / 0.15 : m.emoteT > 1.25 ? Math.max(0, (1.6 - m.emoteT) / 0.35) : 1;
    const pop = m.emoteT < 0.2 ? 0.5 + (m.emoteT / 0.2) * 0.7 : 1.2 - Math.min(0.2, (m.emoteT - 0.2) * 0.4);
    const x = (m.x + 40 * m.scale * m.facing) * k, y = (m.y + this._headTop(m) + m.hopY) * k;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, y - m.emoteT * 10 * s);
    ctx.scale(s * pop, s * pop);
    drawMark(ctx, m.emote, -40 * m.facing, 30, m.emoteT);   // bhava-look.js: the same marks the Figure draws
    ctx.restore();
  }

  _drawBubble(m) {
    const ctx = this.octx, k = this.k;
    const x = m.x * k, y = (m.y + this._headTop(m) - 18 * m.scale + m.hopY) * k;
    const fs = Math.max(11, 20 * Math.min(1.2, m.scale) * k);
    ctx.font = `${fs}px Kalam, "Comic Sans MS", cursive`;
    m.sayShown = Math.min(m.sayText.length, m.sayShown + 0.6);
    const txt = m.sayText.slice(0, Math.ceil(m.sayShown));
    const w = ctx.measureText(m.sayText).width + fs * 1.2, h = fs * 1.7;
    const bx = clamp(x - w / 2, 4, this.overlay.width - w - 4), by = y - h - fs * 0.7;
    ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = '#2a1d1a'; ctx.lineWidth = Math.max(1.5, 2 * k);
    ctx.beginPath(); ctx.roundRect(bx, by, w, h, h * 0.4); ctx.moveTo(x - fs * 0.3, by + h); ctx.lineTo(x, by + h + fs * 0.6); ctx.lineTo(x + fs * 0.3, by + h); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2a1d1a'; ctx.fillText(txt, bx + fs * 0.6, by + h * 0.68);
  }

  destroy() {
    this._offTick?.(); this._offPressure?.(); this._ro.disconnect(); this.canvas.remove(); this.overlay.remove(); this.baker.destroy();
    this.atlas && this.atlas.destroy(); this._gpuMem && this._gpuMem.release();
    if (this.gl && this.gl.destroy) { try { this.gl.destroy(); } catch (e) {} }
    freeCanvas(this.overlay); if (!this.gl) freeCanvas(this.canvas);
  }
}

