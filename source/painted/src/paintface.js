// The live face, drawn over a painted head in the painting's own hand: thin ink, a smaller eye with a
// brown iris, a thin brow, a soft blush. Bhava's nose (and its forehead mark) are never drawn: the
// painting keeps its own. Reads the hidden Bhava figure's face groups (they keep blinking, emoting and
// talking) and paints them onto a canvas.

const R2D = 180 / Math.PI;
const hex = (h) => { h = h.replace('#', ''); if (h.length === 3) h = [...h].map((c) => c + c).join(''); const n = parseInt(h.slice(0, 6), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const toRGB = (c) => { if (!c || c === 'none' || c.startsWith('url(')) return null; if (c[0] === '#') return hex(c); const m = /rgba?\(([^)]+)\)/.exec(c); if (m) return m[1].split(/[\s,]+/).map(Number).slice(0, 3); return c === 'white' ? [255, 255, 255] : c === 'black' ? [0, 0, 0] : null; };
const css = ([r, g, b], a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
const lum = ([r, g, b]) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;

/** an SVG transform attribute as a DOMMatrix (cached by string) */
const _trC = new Map();
export function trMatrix(tr) {
  if (!tr) return null;
  let m = _trC.get(tr); if (m) return m;
  m = new DOMMatrix(); const re = /(matrix|translate|rotate|scale)\(([^)]*)\)/g; let r;
  while ((r = re.exec(tr))) {
    const v = r[2].split(/[\s,]+/).filter(Boolean).map(Number);
    if (r[1] === 'matrix') m = m.multiply(new DOMMatrix(v));
    else if (r[1] === 'translate') m = m.translate(v[0], v[1] || 0);
    else if (r[1] === 'scale') m = m.scale(v[0], v.length > 1 ? v[1] : v[0]);
    else if (v.length > 2) m = m.translate(v[1], v[2]).rotate(v[0]).translate(-v[1], -v[2]); else m = m.rotate(v[0]);
  }
  if (_trC.size > 4000) _trC.clear(); _trC.set(tr, m); return m;
}
/** the matrix from `el`'s own coordinates to `root`'s (root's own transform not included) */
export function localMatrix(el, root, own = true) {
  let m = new DOMMatrix();
  for (let n = own ? el : el.parentNode; n && n !== root && n.nodeType === 1; n = n.parentNode) { const t = trMatrix(n.getAttribute('transform')); if (t) m = t.multiply(m); }
  return m;
}
const _bb = new WeakMap();
/** centre of an element's box in root coordinates (the box is measured once and cached) */
export function centreIn(el, root) {
  let c = _bb.get(el);
  if (!c) { let b; try { b = el.getBBox(); } catch (_) { b = { x: 0, y: 0, width: 0, height: 0 }; } c = [b.x + b.width / 2, b.y + b.height / 2]; if (b.width) _bb.set(el, c); }
  const p = localMatrix(el, root).transformPoint(new DOMPoint(c[0], c[1]));
  return [p.x, p.y];
}

const _p2d = new Map();
function pathOf(el) {
  const t = el.tagName, A = (k) => +el.getAttribute(k) || 0;
  if (t === 'path') { const d = el.getAttribute('d'); if (!d) return null; let p = _p2d.get(d); if (!p) { p = new Path2D(d); if (_p2d.size > 20000) _p2d.clear(); _p2d.set(d, p); } return p; }
  const p = new Path2D();
  if (t === 'circle') { if (A('r') <= 0) return null; p.arc(A('cx'), A('cy'), A('r'), 0, Math.PI * 2); }
  else if (t === 'ellipse') { if (A('rx') <= 0 || A('ry') <= 0) return null; p.ellipse(A('cx'), A('cy'), A('rx'), A('ry'), 0, 0, Math.PI * 2); }
  else if (t === 'rect') p.rect(A('x'), A('y'), A('width'), A('height'));
  else if (t === 'line') { p.moveTo(A('x1'), A('y1')); p.lineTo(A('x2'), A('y2')); }
  else return null;
  return p;
}
function applyTr(ctx, tr) { const m = trMatrix(tr); if (m) ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f); }

/* the painting's hand */
function shape(ctx, S, F) {
  if (S.fill === 'hatch') return;
  // the painting's eyes have no kajal wing: drop the near-black kohl shapes
  if (!S.brow && S.fill && !S.stroke && S.fill[0] < 30 && S.fill[1] < 20 && S.fill[2] < 20 && S.tag === 'path' && S.el.parentNode && S.el.parentNode.querySelector('[clip-path]')) return;
  if (S.fill) {
    if (S.op < 0.3 && S.tag === 'ellipse') { // cheeks: a soft watercolour blush
      // a soft watercolour blush: a radial wash, no blur filter (cheap on phones)
      const e = S.el, cx = +e.getAttribute('cx') || 0, cy = +e.getAttribute('cy') || 0, rx = (+e.getAttribute('rx') || 1) * 1.25, ry = (+e.getAttribute('ry') || 1) * 1.25;
      ctx.save(); ctx.translate(cx, cy); ctx.scale(rx, ry);
      const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, 'rgba(232,160,160,1)'); gr.addColorStop(1, 'rgba(232,160,160,0)');
      ctx.globalAlpha = F.blush; ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    } else {
      let c = S.fill, a = S.op;
      if (S.iris) c = F.iris; // brown iris
      if (S.brow) { c = toRGB(F.brow); a *= F.browAlpha; }
      ctx.globalAlpha = a; ctx.fillStyle = css(c); ctx.fill(S.path);
    }
  }
  if (S.stroke && S.op * S.sop > 0.15) {
    ctx.globalAlpha = Math.min(1, S.op * S.sop * 1.05);
    ctx.strokeStyle = lum(S.stroke) < 0.22 ? F.ink : css(S.stroke);
    ctx.lineWidth = S.sw * F.lineK * (S.brow ? 0.75 : 1); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(S.path);
  }
}
function walk(ctx, el, st, F, env) {
  if (env.skip.has(el)) return;
  if (el.style && el.style.display === 'none') return;
  const op = (el.getAttribute('opacity') != null ? +el.getAttribute('opacity') : 1) * st.op;
  if (op <= 0.02) return;
  const fill = el.getAttribute('fill') ?? st.fill, stroke = el.getAttribute('stroke') ?? st.stroke;
  const sw = el.getAttribute('stroke-width') != null ? +el.getAttribute('stroke-width') : st.sw;
  const sop = el.getAttribute('stroke-opacity') != null ? +el.getAttribute('stroke-opacity') : st.sop;
  const tag = el.tagName;
  if (tag === 'g') {
    ctx.save(); applyTr(ctx, el.getAttribute('transform'));
    const es = env.eyes.get(el); // an eye: drawn smaller about its own centre
    if (es) { ctx.translate(es[0], es[1]); ctx.scale(F.eyeScale, F.eyeScale); ctx.translate(-es[0], -es[1]); }
    const clip = el.getAttribute('clip-path');
    if (clip) { const cp = document.getElementById(clip.slice(5, -1)), s = cp && cp.firstElementChild; const p = s && pathOf(s); if (p) ctx.clip(p); }
    const nst = { op, fill, stroke, sw, sop, iris: st.iris || env.iris.has(el), brow: st.brow || env.brows.has(el) };
    for (let c = el.firstElementChild; c; c = c.nextElementSibling) walk(ctx, c, nst, F, env);
    ctx.restore(); return;
  }
  const path = pathOf(el); if (!path) return;
  ctx.save(); applyTr(ctx, el.getAttribute('transform'));
  if (env.brows.has(el)) { // a thin brow: the same arch, less than half as deep
    let b; try { b = el.getBBox(); } catch (_) {}
    if (b && b.width) { const cx = b.x + b.width / 2, cy = b.y + b.height * 0.4; ctx.translate(cx, cy); ctx.scale(0.96, F.browK); ctx.translate(-cx, -cy); }
  }
  const m = ctx.getTransform(), k = Math.hypot(m.a, m.b) || 1;
  shape(ctx, {
    el, path, op, k, tag, sw, sop, iris: st.iris || env.iris.has(el), brow: st.brow || env.brows.has(el),
    fill: tag !== 'line' && fill !== 'none' ? (fill && fill.startsWith('url(') ? 'hatch' : toRGB(fill || '#000')) : null,
    stroke: stroke && stroke !== 'none' && sw > 0 ? toRGB(stroke) : null,
  }, F);
  ctx.restore();
}

/** What a figure's current view offers for the face: its root, the face groups, the eye and mouth elements. */
export function faceParts(f) {
  const vn = f._viewNow || 'front';
  if (vn === 'back') return null;
  if (vn === 'front') return { view: vn, root: f.root, groups: [f.L.faceCore, f.L.faceOver], eyes: f.eyes || [], brows: f.brows || [], nose: f.nose, mouth: f.mouth };
  const v = f.views[vn];
  if (!v || !v.face) return null;
  return { view: vn, root: v.root, groups: [v.L.faceCore, v.L.faceOver], eyes: v.face.eyes || [], brows: v.face.brows || [], nose: v.face.nose, mouth: v.face.mouth };
}

const DEF = { lineK: 0.42, eyeScale: 0.78, blush: 0.35, iris: '#5a3a26', ink: '#33241f', browK: 0.55, brow: '#3b2a22', browAlpha: 0.9 };
/**
 * Paint the figure's live face. The canvas's current transform must map the figure's local
 * coordinates (its view root's, before the root transform) to the canvas.
 */
export function drawFace(ctx, P, style = {}) {
  const F = { ...DEF, ...style }; F.iris = toRGB(F.iris);
  const env = { skip: new Set(), eyes: new Map(), iris: new Set(), brows: new Set() };
  if (P.nose) env.skip.add(P.nose);
  for (const b of P.brows || []) env.brows.add(b);
  for (const e of P.eyes) {
    const g = e.g || (e.sclera && e.sclera.parentNode);
    if (g && e.sclera) { let b; try { b = e.sclera.getBBox(); } catch (_) {} if (b) env.eyes.set(g, [b.x + b.width / 2, b.y + b.height / 2]); }
    if (e.irisC) env.iris.add(e.irisC);
  }
  for (const grp of P.groups) {
    if (!grp) continue;
    ctx.save();
    const m = localMatrix(grp, P.root, false); ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
    walk(ctx, grp, { op: 1, fill: '#000', stroke: null, sw: 1, sop: 1 }, F, env);
    ctx.restore();
  }
}
