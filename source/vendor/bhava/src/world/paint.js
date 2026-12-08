// Bhava World: colour maths, seeded randomness and the watercolour brushes every piece paints with.
// Pure functions, no DOM. The look of the whole world comes from wash() and flat().

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* ---------- colour ---------- */
export const h2r = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
export const r2h = (c) => '#' + c.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => { const x = h2r(a), y = h2r(b); return r2h(x.map((v, i) => v + (y[i] - v) * t)); };
export const mul = (a, k) => r2h(h2r(a).map((v, i) => v * k[i]));
export const rgba = (h, a) => { const c = h2r(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };
export const lum = (h) => { const c = h2r(h); return (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255; };
export const darken = (h, f = 0.65) => r2h(h2r(h).map((v) => v * f));
/** The colour to paint so that, multiplied by the ambient light `amb`, it shows as `want`. */
export const divCol = (want, amb) => { const w = h2r(want), a = h2r(amb); return r2h(w.map((v, i) => v / Math.max(30, a[i]) * 255)); };

/* ---------- randomness and noise ---------- */
export const mulberry = (a) => () => {
  a |= 0; a = a + 0x6D2B79F5 | 0;
  let t = Math.imul(a ^ a >>> 15, 1 | a);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
export const gauss = (r) => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
export const pick = (r, a) => a[(r() * a.length) | 0];
const hash = (x) => { const s = Math.sin(x * 127.1) * 43758.5453; return s - Math.floor(s); };
export const vnoise = (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u; };

/* ---------- shapes ---------- */
/** Recursive midpoint displacement: the wobbly edge of a watercolour stroke. */
export function deform(pts, depth, v, rnd) {
  let p = pts;
  for (let d = 0; d < depth; d++) {
    const out = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], vv = a.v ?? v, len = Math.hypot(b.x - a.x, b.y - a.y);
      out.push(a, { x: (a.x + b.x) / 2 + gauss(rnd) * len * vv * 0.5, y: (a.y + b.y) / 2 + gauss(rnd) * len * vv * 0.5, v: vv * 0.9 });
    }
    p = out;
  }
  return p;
}
export function trace(g, p) { g.beginPath(); g.moveTo(p[0].x, p[0].y); for (let i = 1; i < p.length; i++) g.lineTo(p[i].x, p[i].y); g.closePath(); }
export function blob(cx, cy, rx, ry, n = 10, v = 0.4) {
  const pts = [];
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, v }); }
  return pts;
}
export function rect(x0, y0, x1, y1, v = 0.03) { return [{ x: x0, y: y0, v }, { x: x1, y: y0, v }, { x: x1, y: y1, v }, { x: x0, y: y1, v }]; }
export function archPath(g, x, top, w, bottom) {
  const r = w / 2;
  g.beginPath(); g.moveTo(x - r, bottom); g.lineTo(x - r, top + r); g.arc(x, top + r, r, Math.PI, 0); g.lineTo(x + r, bottom); g.closePath();
}
/** Continues the current path with an opening's arch (used to cut openings out of a clip). */
export function archPathTo(g, o) { const r = o.w / 2; g.lineTo(o.x + r, o.top + r); g.arc(o.x, o.top + r, r, 0, Math.PI, true); g.lineTo(o.x - r, o.bottom); g.closePath(); }

/* ---------- brushes ---------- */
/** A watercolour wash: many translucent, slightly different layers of the same shape, and a soft darker edge. */
export function wash(g, poly, color, rnd, o = {}) {
  const { layers = 16, alpha = 0.07, v = 0.3, baseDepth = 3, layerDepth = 2, under = 0, edge = true } = o;
  const base = deform(poly, baseDepth, v, rnd);
  g.fillStyle = color;
  if (under) { g.globalAlpha = under; trace(g, deform(base, 1, v * 0.2, rnd)); g.fill(); }
  for (let i = 0; i < layers; i++) { g.globalAlpha = alpha; trace(g, deform(base, layerDepth, v * 0.8, rnd)); g.fill(); }
  if (edge) { g.globalAlpha = 0.18; g.strokeStyle = darken(color); g.lineWidth = 1.1; trace(g, deform(base, 1, v * 0.25, rnd)); g.stroke(); }
  g.globalAlpha = 1;
}
/** A flatter, more opaque wash for built things (walls, wood, cloth). */
export function flat(g, poly, color, rnd, o = {}) { wash(g, poly, color, rnd, { layers: 10, alpha: 0.08, v: 0.03, under: 0.7, baseDepth: 2, layerDepth: 1, ...o }); }
export function line(g, x0, y0, x1, y1, color, w, a = 1, qx, qy) {
  g.globalAlpha = a; g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x0, y0); qx != null ? g.quadraticCurveTo(qx, qy, x1, y1) : g.lineTo(x1, y1); g.stroke();
  g.globalAlpha = 1;
}
