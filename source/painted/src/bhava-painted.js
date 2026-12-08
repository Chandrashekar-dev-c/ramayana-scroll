// PaintedLook: a Bhava figure shown as the user's painting.
//
// The Bhava figure stays in the scene, hidden. It still walks, breathes, sways, emotes, blinks and
// talks. Every frame this module reads it and draws:
//   - the painted cel for what it is doing (picked by the motion cycles, or by its view),
//   - each painted layer skinned to Bhava's bones (rigid, or a strip mesh that bends at its joints),
//     only as far as a painting can bend (rig-map LIMITS),
//   - live brows, eyes and mouth on the painted head, in the painted reference faces' hand (paintfeatures.js)
//
//   const rig = await loadRig(manifest, (src) => url);           // or images as data URLs
//   const layer = new PaintedLayer(world, Bhava);                 // one canvas over the characters' SVG
//   layer.add(new PaintedLook(fig, rig, { Bhava, pick }));
//
import { BONES, BONE_ORDER, LIMITS, boneOfKey, clampBend, motionToScreen, jointAngles, liveBend } from './rig-map.js';
import { drawFeatures, liveFace, FEATURE_STYLES } from './paintfeatures.js';
import { drawRamaFeatures, RAMA_STYLE } from './face-rama.js';
import { RAMA_EYES, SITA_EYES, RAMA_MOUTHS } from './peyes/index.js';
// Rama's approved face (face-rama thread): eyes cut from his painted references; the traced eye until they load
const RAMA_ST = { ...RAMA_STYLE };
RAMA_EYES.then((E) => { RAMA_ST.paintedEyes = E; }).catch(() => {});
RAMA_MOUTHS.then((M) => { RAMA_ST.paintedMouths = M; }).catch(() => {});
// Sita's approved eyes (sita-face thread): cut from her painted references; the drawn eye until they load
let SITA_PE = null; const sitaLooks = [];
SITA_EYES.then((E) => { SITA_PE = E; for (const L of sitaLooks) L.featureStyle.paintedEyes = E; }).catch(() => {});

const jointOfKey = (k) => ({ armL: 'shoulderL', armR: 'shoulderR' })[k] || k;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('painted: cannot load ' + String(src).slice(0, 80))); i.src = src; });

/* ───────── loading ───────── */
/** A rig: the manifest plus its images, each with smaller copies for drawing small. */
export async function loadRig(manifest, resolve = (s) => s) {
  const imgs = {}, want = new Set();
  for (const k in manifest.cels) { const c = manifest.cels[k]; if (c.src) want.add(c.src); for (const L of c.layers || []) if (L.src) want.add(L.src); }
  await Promise.all([...want].map(async (s) => { imgs[s] = mipChain(await loadImg(resolve(s))); }));
  const rig = { ...manifest, imgs, limits: { ...LIMITS, ...(manifest.limits || {}) } };
  for (const k in manifest.cels) prepCel(rig, k, manifest.cels[k]);
  return rig;
}
function mipChain(img) {
  const out = [{ img, k: 1 }];
  let src = img, w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = 1;
  while (w > 96 && h > 96 && out.length < 4) {
    w = Math.round(w / 2); h = Math.round(h / 2); k /= 2;
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h); out.push({ img: c, k }); src = c;
  }
  return out;
}
/** the smallest copy that still has at least `need` source pixels per cel pixel */
const pickMip = (chain, need) => { if (globalThis.__fullMip) need = 1; let m = chain[0]; for (const c of chain) if (c.k >= need) m = c; return m; };

function prepCel(rig, key, c) {
  c.key = key;
  c.joints = c.joints || {};
  c.layers = (c.layers && c.layers.length ? c.layers : [{ name: 'all', rect: [0, 0, ...(c.size || [0, 0])], at: [0, 0] }]).map((L) => {
    const o = { ...L, src: L.src || c.src };
    if (!o.rect) { const ch = rig.imgs[o.src]; const im = ch && ch[0].img; o.rect = [0, 0, im ? im.width : 0, im ? im.height : 0]; }
    if (!o.at) o.at = [o.rect[0], o.rect[1]];
    if (o.mesh) o.m = buildMesh(o.mesh, o);
    return o;
  });
  c.noTorso = !c.layers.some((L) => L.bone === 'torso');
  if (!c.size) { const im = rig.imgs[c.src] && rig.imgs[c.src][0].img; c.size = im ? [im.width, im.height] : [1, 1]; }
}

/* ───────── meshes ───────── */
// a strip along the bone line: NU rows along, NV across; vertex weights follow the joints (smoothstep ±blend px)
function buildMesh(M, L, NU = 3, NV = 1) {
  const P = M.line, H = M.hw || P.map(() => 20), seg = [0];
  for (let i = 1; i < P.length; i++) seg.push(seg[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const total = seg[seg.length - 1], blend = M.blend ?? 9;
  // the strip runs from -e0 to length+e1 (rig format); half-widths are taken as painted (plus a hair)
  const [e0, e1] = M.ext || [M.pad ?? 6, M.pad ?? 6], hpad = M.ext ? 1.5 : (M.pad ?? 6);
  const at = (u) => {
    const uu = Math.max(0, Math.min(total, u)); let i = 0; while (i < P.length - 2 && seg[i + 1] < uu) i++;
    const t = (uu - seg[i]) / ((seg[i + 1] - seg[i]) || 1);
    // direction: the segment here; past an end, carry on straight along the end segment
    const d = [P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]], l = Math.hypot(...d) || 1, ex = u - uu;
    return { p: [P[i][0] + d[0] * t + d[0] / l * ex, P[i][1] + d[1] * t + d[1] / l * ex], n: [-d[1] / l, d[0] / l], h: H[i] + (H[i + 1] - H[i]) * t + hpad };
  };
  const ju = (M.joints || []).map((j) => seg[j]);
  const rootTurns = (!!M.ext || M.rootTurns) && !M.rootBlend; // the root joint turns the whole strip (or blends in over rootBlend px)
  const us = []; const u0 = -e0, u1 = total + e1;
  for (let i = 0; i <= NU; i++) us.push(u0 + (u1 - u0) * i / NU);
  ju.forEach((u, k) => { const bl = k === 0 && M.rootBlend ? M.rootBlend : blend; if (!(k === 0 && rootTurns)) for (const d of [-bl, -bl / 2, 0, bl / 2, bl]) us.push(u + d); });
  us.sort((a, b) => a - b); const U = us.filter((u, i) => u >= u0 && u <= u1 && (i === 0 || u - us[i - 1] > 1.5));
  const verts = U.map((u) => { const q = at(u), row = []; for (let j = 0; j <= NV; j++) { const v = (j / NV) * 2 - 1; row.push([q.p[0] + q.n[0] * v * q.h, q.p[1] + q.n[1] * v * q.h]); } return { u, row, w: ju.map((uj, k) => (k === 0 && rootTurns ? 1 : k === 0 && M.rootBlend ? smooth(uj - M.rootBlend, uj + M.rootBlend, u) : smooth(uj - blend, uj + blend, u))) }; });
  return { verts, NV, keys: M.keys || [], ju };
}

/* ───────── the skeleton in cel pixels ───────── */
function boneMatrices(c, bend, pxPerUnit) {
  const J = c.joints, out = { root: new DOMMatrix() };
  if (c.noTorso && bend.spine) bend = { ...bend, spine: 0 }; // the body is one painted piece: it doesn't lean apart from its arms
  for (const b of BONE_ORDER) {
    if (b === 'root') continue;
    const [piv, parent, key] = BONES[b], P = out[parent] || out.root;
    let m = P;
    const p = piv && J[piv];
    if (p && key) {
      const a = bend[key] || 0;
      if (a) m = m.translate(p[0], p[1]).rotate(a).translate(-p[0], -p[1]);
    }
    if (b.startsWith('upperArm') && bend.shrug) m = m.translate(0, -bend.shrug * pxPerUnit);
    out[b] = m;
  }
  out._bend = bend;
  return out;
}

/* ───────── drawing ───────── */
// each triangle's clip grows by about one output pixel, so neighbours overlap and no seam shows at any size
let GROW = 0.7;
function tri(ctx, img, s, d, R) {
  const [[x0, y0], [x1, y1], [x2, y2]] = s, [[u0, v0], [u1, v1], [u2, v2]] = d;
  const cx = (u0 + u1 + u2) / 3, cy = (v0 + v1 + v2) / 3, gr = GROW;
  // grow the triangle by moving each edge out by gr (a mitred offset, capped so slivers don't spike):
  // neighbours then overlap along every edge, thin slivers at the joints included
  const P = [[u0, v0], [u1, v1], [u2, v2]], ccw = ((u1 - u0) * (v2 - v0) - (v1 - v0) * (u2 - u0)) > 0 ? 1 : -1;
  const nrm = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [ccw * dy / l, -ccw * dx / l]; };
  const N = [nrm(P[0], P[1]), nrm(P[1], P[2]), nrm(P[2], P[0])];
  const G = P.map((p, i) => { const a = N[(i + 2) % 3], b = N[i], dd = 1 + a[0] * b[0] + a[1] * b[1]; let ox = (a[0] + b[0]) / Math.max(dd, 0.15) * gr, oy = (a[1] + b[1]) / Math.max(dd, 0.15) * gr; const l = Math.hypot(ox, oy), cap = gr * 3; if (l > cap) { ox *= cap / l; oy *= cap / l; } return [p[0] + ox, p[1] + oy]; });
  const g = (x, y) => G[x === u0 && y === v0 ? 0 : x === u1 && y === v1 ? 1 : 2];
  const den = x0 * (y1 - y2) + x1 * (y2 - y0) + x2 * (y0 - y1); if (Math.abs(den) < 1e-6) return;
  ctx.save(); ctx.beginPath(); ctx.moveTo(...g(u0, v0)); ctx.lineTo(...g(u1, v1)); ctx.lineTo(...g(u2, v2)); ctx.closePath(); ctx.clip();
  const a = (u0 * (y1 - y2) + u1 * (y2 - y0) + u2 * (y0 - y1)) / den, cc = (u0 * (x2 - x1) + u1 * (x0 - x2) + u2 * (x1 - x0)) / den;
  const e = (u0 * (x1 * y2 - x2 * y1) + u1 * (x2 * y0 - x0 * y2) + u2 * (x0 * y1 - x1 * y0)) / den;
  const b = (v0 * (y1 - y2) + v1 * (y2 - y0) + v2 * (y0 - y1)) / den, dd = (v0 * (x2 - x1) + v1 * (x0 - x2) + v2 * (x1 - x0)) / den;
  const f = (v0 * (x1 * y2 - x2 * y1) + v1 * (x2 * y0 - x0 * y2) + v2 * (x0 * y1 - x1 * y0)) / den;
  ctx.transform(a, b, cc, dd, e, f);
  // sample only this layer's own piece of the atlas, never its neighbours
  if (R) ctx.drawImage(img, R[0], R[1], R[2], R[3], R[0], R[1], R[2], R[3]); else ctx.drawImage(img, 0, 0);
  ctx.restore();
}
const tp = (m, p) => [m.a * p[0] + m.c * p[1] + m.e, m.b * p[0] + m.d * p[1] + m.f];
/** skin one mesh vertex: blend down the chain of bones, joint by joint */
function skin(p, w, mats) {
  let q = tp(mats[mats.length - 1], p);
  for (let k = mats.length - 1; k >= 1; k--) { const a = tp(mats[k - 1], p), t = w[k - 1]; q = [a[0] + (q[0] - a[0]) * t, a[1] + (q[1] - a[1]) * t]; }
  return q;
}
function drawLayer(ctx, rig, c, L, B, mipNeed) {
  const chain = rig.imgs[L.src]; if (!chain) return 0;
  const mip = pickMip(chain, mipNeed), k = mip.k, [rx, ry, rw, rh] = L.rect, [ax, ay] = L.at;
  if (!L.m) {
    let m = B[L.bone] || B.root;
    if (L.follow && L.pivot) { // cloth that follows a joint by a fraction (a sash end after the hip)
      let a = 0; for (const k in L.follow) a += (B._bend[jointOfKey(k)] || 0) * L.follow[k];
      if (a) m = m.translate(L.pivot[0], L.pivot[1]).rotate(a).translate(-L.pivot[0], -L.pivot[1]);
    }
    ctx.save(); ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
    ctx.drawImage(mip.img, rx * k, ry * k, rw * k, rh * k, ax, ay, rw, rh);
    ctx.restore(); return 1;
  }
  const M = L.m, first = boneOfKey(M.keys[0]), parent = first ? BONES[first][1] : null;
  const mats = [B[parent] || B.root, ...M.keys.map((kk) => B[boneOfKey(kk)] || B[parent] || B.root)];
  const D = M.verts.map((r) => r.row.map((p) => skin(p, r.w, mats)));
  const S = M.verts.map((r) => r.row.map((p) => [(p[0] - ax + rx) * k, (p[1] - ay + ry) * k]));
  const R = [rx * k, ry * k, Math.min(rw * k, mip.img.width - rx * k), Math.min(rh * k, mip.img.height - ry * k)];
  let n = 0;
  for (let i = 0; i < M.verts.length - 1; i++) for (let j = 0; j < M.NV; j++) {
    const s = [S[i][j], S[i + 1][j], S[i + 1][j + 1], S[i][j + 1]], d = [D[i][j], D[i + 1][j], D[i + 1][j + 1], D[i][j + 1]];
    tri(ctx, mip.img, [s[0], s[1], s[2]], [d[0], d[1], d[2]], R); tri(ctx, mip.img, [s[0], s[2], s[3]], [d[0], d[2], d[3]], R); n += 2;
  }
  return n;
}

/* ───────── painted props (bhava-props/1) ───────── */
/** load a props manifest's images (with smaller copies) */
export async function loadProps(manifest, resolve = (s) => s) {
  const imgs = {};
  await Promise.all(Object.entries(manifest.props).map(async ([id, P]) => { try { imgs[id] = mipChain(await loadImg(resolve(P.file))); } catch (e) { console.warn(e.message); } }));
  return { ...manifest, imgs };
}
// what hangs where in each view: [prop id, attach preset, layer override]
export const BACK_PROPS = {
  side: [['quiver-side', 'back'], ['bow-strung', 'back']],
  q: [['quiver-side', 'back'], ['bow-strung', 'back']],
  back: [['bow-edge-on', 'back'], ['quiver-back', 'back']],
  front: [['quiver-back', 'backFromFront'], ['bow-edge-on', 'back', 'behind-body']],
};
/** where the back socket is on a cel that does not say: between the shoulder blades */
function backSocket(c) {
  if (c.sockets && c.sockets.back) return c.sockets.back;
  const J = c.joints, h = c.height || c.size[1], g = c.ground;
  const n = J.neck || [g[0], g[1] - h * 0.78], p = J.pelvis || [g[0], g[1] - h * 0.5];
  const v = c.key.split('.')[0], dir = c.facing === 'left' ? 1 : -1;
  const back = v === 'side' ? 0.07 : v === 'q' ? 0.05 : 0;
  return [n[0] + (p[0] - n[0]) * 0.3 + dir * back * h, n[1] + (p[1] - n[1]) * 0.3];
}
function drawProps(ctx, props, c, B, layer, list, mipNeed) {
  if (!props || !list) return;
  for (const [id, preset, lay] of list) {
    const P = props.props[id], A = P && P.attach && P.attach[preset], chain = props.imgs[id];
    if (!A || !chain || (lay || A.layer) !== layer) continue;
    const at = (c.sockets && c.sockets[preset]) || backSocket(c);
    const [pa, pb] = P.axis.map((n) => P.points[n]), axAng = Math.atan2(pb[1] - pa[1], pb[0] - pa[0]), axLen = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
    const celDir = c.facing === 'left' ? 'left' : 'right';
    const flip = !!P.paintedFor && P.paintedFor !== celDir && c.facing !== 'front' && c.facing !== 'back';
    let angle = A.angle; if (c.facing === 'left') angle = 180 - angle;
    const sc = P.length * (c.height || c.size[1]) / axLen, pt = P.points[A.point], mip = pickMip(chain, Math.min(1, mipNeed * sc * 1.2));
    const m = A.follow === 'bone' ? (B.torso || B.root) : B.root;
    ctx.save(); ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
    ctx.translate(at[0], at[1]); ctx.rotate(angle * Math.PI / 180 - (flip ? Math.PI - axAng : axAng)); ctx.scale(sc, sc); if (flip) ctx.scale(-1, 1);
    ctx.drawImage(mip.img, -pt[0], -pt[1], P.size[0], P.size[1]);
    ctx.restore();
  }
}

/* ───────── the look ───────── */
const VIEW_OF = (f) => f._viewNow || 'front';
export const DEFAULT_VIEWMAP = { front: ['front', 'q', 'side'], q: ['q', 'front', 'side'], side: ['side', 'q', 'front'], back: ['back', 'side', 'q', 'front'] };

export class PaintedLook {
  /**
   * @param fig    the Bhava figure (it stays in the scene, hidden, and drives everything)
   * @param rig    a loaded rig (loadRig)
   * @param o.Bhava  the Bhava namespace (for measuring the figure at rest)
   * @param o.pick   (fig, look) => { cel, bend, flipX, dy, squash } | null   (the motion cycles)
   * @param o.viewMap  view -> list of cel keys to try, nearest first
   * @param o.step   'ones' | 'twos' (pose on twos, place on ones)
   * @param o.live   how much of Bhava's live pose bends a standing cel (0..1)
   */
  constructor(fig, rig, o = {}) {
    this.f = fig; this.rig = rig; this.o = o;
    this.pick = o.pick || null;
    this.viewMap = { ...DEFAULT_VIEWMAP, ...(o.viewMap || {}) };
    this.step = o.step || 'ones';
    this.live = o.live ?? 1;
    const who = (o.character || '').replace(/^pt-/, '');
    this.featureStyle = { ...(FEATURE_STYLES[who] || FEATURE_STYLES.rama), ...(rig.featureStyle || {}), ...(o.featureStyle || {}) };
    if (who === 'sita') { if (SITA_PE) this.featureStyle.paintedEyes = SITA_PE; else sitaLooks.push(this); }
    this.visible = true;
    this.stats = { tris: 0, ms: 0 };
    this._measure(o.Bhava);
    this.hideBhava();
  }
  /** the figure at rest, per view: its height, and its joint angles (what "no bend" means) */
  _measure(BH) {
    const f = this.f; this.rest = {};
    let units = null;
    if (BH) {
      const host = document.createElement('div'); host.style.cssText = 'position:absolute;left:-9999px;top:0;width:400px;height:400px;visibility:hidden';
      document.body.appendChild(host);
      try {
        const st = new BH.Stage(host, { width: 400, height: 400, groundY: 3000, background: 'none', boil: false, autoRun: false });
        const r = new BH.Figure(st, this.o.character, { x: 200, y: 380 });
        r.blink = () => {};
        for (const [v, a] of [['front', 0], ['q', 45], ['side', 90], ['back', 180]]) {
          r.setAngle(a); for (let i = 0; i < 4; i++) st.update(1 / 60);
          this.rest[v] = jointAngles(r._J);
          if (v === 'front') { try { const b = r.root.getBBox(); units = b.height; } catch (_) {} }
        }
        st.destroy();
      } catch (e) { console.warn('painted: rest measure failed', e); }
      host.remove();
    }
    this.units = units || 180; // figure height in Bhava units (feet to the top of the hair)
  }
  /** hide every drawing of the Bhava figure (its views are built lazily: call again each frame) */
  hideBhava() {
    const f = this.f, roots = [f.root];
    if (f.views) for (const k of ['q', 'side', 'back']) { const d = Object.getOwnPropertyDescriptor(f.views, k); if (d && d.value) roots.push(d.value.root); }
    for (const r of roots) if (r && r.style.visibility !== 'hidden') r.style.visibility = 'hidden';
  }
  showBhava() { const f = this.f; for (const r of [f.root, ...(f.views ? ['q', 'side', 'back'].map((k) => { const d = Object.getOwnPropertyDescriptor(f.views, k); return d && d.value && d.value.root; }) : [])]) if (r) r.style.visibility = ''; }

  /** the painted hand on stage: Bhava's hand 0 is the left, 1 the right; a cel that paints one hand gives that one */
  handPos(hand = 1) { const H = this.hands || {}; return H[hand ? 'R' : 'L'] || H.R || H.L || null; }
  /** the cel for a key, or the nearest painted one */
  cel(key) {
    const C = this.rig.cels;
    if (C[key]) return C[key];
    const view = key.split('.')[0];
    for (const k of this.viewMap[view] || []) if (C[k]) return C[k];
    return C.side || C.front || C[Object.keys(C)[0]];
  }

  /** what to draw this frame */
  _state(t) {
    const f = this.f, view = VIEW_OF(f);
    let p = this.pick ? this.pick(f, this) : null;
    if (!p || !p.cel) p = { ...(p || {}), cel: view };
    const cel = this.cel(p.cel);
    // bends: the motion cycle's (for its painted poses), plus Bhava's live pose on a standing cel
    let bend = motionToScreen(p.bend, cel);
    const standing = p.live != null ? !!p.live : !p.cel.includes('.');
    if (standing && this.live > 0 && this.rest[view]) {
      const lb = liveBend(jointAngles(f._J), this.rest[view], cel, this.live);
      for (const k in lb) bend[k] = (bend[k] || 0) + lb[k];
    }
    bend = clampBend(bend, this.rig.limits);
    return { p, cel, bend, view };
  }

  /** cel pixels -> stage units for this frame */
  _celToStage(cel, p) {
    const f = this.f, M = f.motion || { y: 0 }, s = (f.scale || 1) * this.units / (cel.height || cel.size[1]);
    const celFacing = cel.facing === 'left' ? -1 : 1, flip = (p.flipX != null ? p.flipX : (f.facing || 1) !== celFacing);
    const sq = p.squash || 0;
    let m = new DOMMatrix().translate(f.x, f.y + (M.y || 0) + (p.dy || 0));
    if (M.rot) m = m.rotate(M.rot);
    m = m.scale((flip ? -1 : 1) * s * (1 + sq), s * (1 - sq));
    return m.translate(-cel.ground[0], -cel.ground[1]);
  }

  /** draw into ctx, whose transform maps stage units to canvas pixels */
  draw(ctx, t, pxPerStage) {
    if (!this.visible) return; this._t = t;
    const f = this.f; if (!f.root || !f.root.isConnected) { this.gone = true; return; }
    this.hideBhava();
    const t0 = performance.now();
    const twos = this.step === 'twos', slot = Math.floor(t * 12);
    const S = twos && this._held && this._q === slot ? this._held : this._state(t);
    if (twos) { this._q = slot; this._held = S; }
    const { cel, bend, p } = S;
    const toStage = this._celToStage(cel, p);
    const pxPerCel = pxPerStage * Math.abs(toStage.d);
    const op = parseFloat(f.root.style.opacity || '1');
    ctx.save();
    ctx.transform(toStage.a, toStage.b, toStage.c, toStage.d, toStage.e, toStage.f);
    if (op < 1) ctx.globalAlpha *= op;
    { // what this draw may touch, in stage units (the cel, plus room for bends and props)
      const mg = (cel.height || cel.size[1]) * 0.4, xs = [], ys = [];
      for (const [x, y] of [[-mg, -mg], [cel.size[0] + mg, -mg], [-mg, cel.size[1] + mg], [cel.size[0] + mg, cel.size[1] + mg]]) { const q = tp(toStage, [x, y]); xs.push(q[0]); ys.push(q[1]); }
      this.box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    }
    // on twos the pose (cel, bend, face) holds for a twelfth of a second; the place still moves every frame
    this.stats.tris = this._paint(ctx, cel, bend, pxPerCel, toStage);
    ctx.restore();
    this.stats.ms = performance.now() - t0;
  }
  _hands(cel, bend, toStage) {
    const B = boneMatrices(cel, bend, (cel.height || cel.size[1]) / this.units);
    const So = cel.sockets || {}; this.hands = {};
    for (const s of ['L', 'R']) { const q = So['hand' + s]; if (q) { const m = toStage.multiply(B['hand' + s] || B['foreArm' + s] || B.root), pp = tp(m, q); this.hands[s] = { x: pp[0], y: pp[1] }; } }
    return B;
  }
  /** the posed painting in cel coordinates; px = output pixels per cel pixel */
  _paint(ctx, cel, bend, px, toStage) {
    const B = this._hands(cel, bend, toStage);
    let n = 0;
    GROW = Math.max(0.7, 0.9 / Math.max(px, 1e-3));
    const need = Math.min(1, px * 1.15), pl = this.o.props && (this.o.propsFor || BACK_PROPS)[cel.key.split('.')[0]];
    drawProps(ctx, this.o.props, cel, B, 'behind-body', pl, px);
    for (const L of cel.layers) n += drawLayer(ctx, this.rig, cel, L, B, need);
    drawProps(ctx, this.o.props, cel, B, 'under-hand', pl, px);
    if (!this.o.noFace) this._face(ctx, cel, B);
    drawProps(ctx, this.o.props, cel, B, 'over-body', pl, px);
    return n;
  }
  /**
   * The live face: brows, eyes and mouth painted in the reference faces' hand at the cel's face marks,
   * turning with the head. The painting keeps its own face shape, hair, ears, skin and nose.
   */
  _face(ctx, cel, B) {
    const F = cel.face; if (!F || F.none || !F.eyes || !F.eyes.length) return;
    const ST = this.featureStyle; if (!ST) return;
    const H = B.head || B.root;
    ctx.save(); ctx.transform(H.a, H.b, H.c, H.d, H.e, H.f);
    const st = liveFace(this.f, this._t || 0);
    if (!(F.rama && F.fit && drawRamaFeatures(ctx, F, cel.facing, st, RAMA_ST))) drawFeatures(ctx, F, cel.facing, st, ST);
    ctx.restore();
  }
}

/* ───────── the canvas layer ───────── */
/**
 * One canvas that sits exactly where the characters' SVG sits (inside the world's host, z-index 1),
 * drawn after the camera and the director's zoom have set the stage's view.
 */
export class PaintedLayer {
  constructor(world, BH, o = {}) {
    this.world = world; this.stage = world.stage; this.looks = []; this.t = 0; this.maxDpr = o.maxDpr || 2;
    const cv = (this.canvas = document.createElement('canvas'));
    cv.className = 'bhava-painted';
    cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none';
    const svg = this.stage.svg; svg.parentNode.insertBefore(cv, svg.nextSibling);
    if (getComputedStyle(svg.parentNode).position === 'static') svg.parentNode.style.position = 'relative';
    this.ctx = cv.getContext('2d'); this.o = o;
    this.sys = { name: 'painted', update: (dt) => { this.t += dt; this.draw(); } };
    if (o.autoRun !== false && BH && BH.frame) BH.frame.add(this.sys);
  }
  /**
   * The paper-cutout finish Bhava gives its own actors, for the paintings: the line boil (the drawing
   * wobbles on a loop, ~9 new frames a second, the stage's own clock), a soft ink keyline that hides any
   * pale edge left from the cut, and the cutout drop shadow. Built once in the stage's <defs>.
   */
  _filters() {
    const st = this.stage, id = st.id, d = st.defs || (st.svg && st.svg.querySelector('defs'));
    if (!d || !id) return null;
    if (this._fid) return this._fid;
    const NS = 'http://www.w3.org/2000/svg', el = (tag, a, par) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); par.appendChild(e); return e; };
    const make = (name, boil) => {
      const f = el('filter', { id: `${id}-${name}`, x: '-10%', y: '-10%', width: '120%', height: '120%', 'color-interpolation-filters': 'sRGB' }, d);
      let src = 'SourceGraphic';
      if (boil) {
        const t = el('feTurbulence', { type: 'turbulence', baseFrequency: '0.03', numOctaves: 2, seed: 1, result: 'n' }, f);
        el('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: 2, xChannelSelector: 'R', yChannelSelector: 'G', result: 'b' }, f);
        if (st._boilTurbs) st._boilTurbs.push(t); src = 'b';
      }
      // keyline: the cutout's edge, grown a hair, in the painting's brown ink, under the painting
      el('feMorphology', { in: src, operator: 'dilate', radius: 0.5, result: 'grow' }, f);
      el('feFlood', { 'flood-color': '#2b1d16', 'flood-opacity': 0.75, result: 'ink' }, f);
      el('feComposite', { in: 'ink', in2: 'grow', operator: 'in', result: 'key' }, f);
      el('feMerge', { result: 'keyed' }, f); const mg = f.lastChild;
      el('feMergeNode', { in: 'key' }, mg); el('feMergeNode', { in: src }, mg);
      el('feDropShadow', { in: 'keyed', dx: 4, dy: 5, stdDeviation: 3.5, 'flood-color': '#2a1608', 'flood-opacity': 0.32 }, f);
    };
    make('painted', true); make('painted-plain', false);
    return (this._fid = id);
  }
  _applyFilter() {
    if (this.o.finish === false) return;
    const id = this._filters(); if (!id) return;
    // with the boil off (Bhava turns it off itself when frames run slow, and on lite phones) only the
    // cheap CSS cutout shadow stays: SVG filters on a full-screen canvas cost real time on phones
    const lite = !this.stage.boilEnabled || (this.world && this.world.look === 'lite');
    const want = lite ? 'drop-shadow(3px 4px 3px rgba(42,22,8,.3))' : `url(#${id}-painted)`;
    if (this._filterNow !== want) { this.canvas.style.filter = want; this._filterNow = want; }
  }
  /**
   * The scene's light on a painting: the side toward the sun (or moon) takes a warm wash and the far side
   * a cool shade; a fire nearby warms the side that faces it. Painted onto the figure only (source-atop).
   */
  _light(g, L) {
    const w = this.world, A = w.atmos && w.atmos.look, b = L.box; if (!A || !b || this.o.light === false) return;
    const V = this.stage.view && this.stage.view.w ? this.stage.view : { x: 0, y: 0, w: this.stage.width, h: this.stage.height };
    const S = A.S, Wd = w.W || V.w, fx = (b[0] + b[2]) / 2, fy = (b[1] + b[3]) / 2, bw = b[2] - b[0];
    const day = S.dayness ?? 1, outdoor = A.outdoor !== false;
    g.save(); g.globalCompositeOperation = 'source-atop';
    if (outdoor) {
      const sx = V.x + (day > 0.3 ? S.sx : S.mx) * V.w / Wd, dir = Math.sign(sx - fx) || 1;
      const low = 1 - Math.min(1, Math.max(0, day > 0.3 ? S.sunAlt : S.moonAlt)) * 0.6; // a low sun lights from the side
      const x0 = fx + dir * bw * 0.5, x1 = fx - dir * bw * 0.5, gr = g.createLinearGradient(x0, fy, x1, fy);
      const warm = day > 0.3 ? '255,236,196' : '200,214,255';
      gr.addColorStop(0, `rgba(${warm},${(0.16 * low * (day > 0.3 ? day : 0.5)).toFixed(3)})`);
      gr.addColorStop(0.45, `rgba(${warm},0)`);
      gr.addColorStop(0.6, 'rgba(40,34,70,0)');
      gr.addColorStop(1, `rgba(40,34,70,${(0.2 * low).toFixed(3)})`);
      g.fillStyle = gr; g.fillRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
    }
    const fires = (w.geo && w.geo.fires) || [], fire = w.atmos.G ? w.atmos.G.fire : 1;
    for (const fr of fires) {
      const d = Math.hypot(fr.x - fx, (fr.y - 30) - fy); if (d > 700) continue;
      const a = (0.42 - 0.3 * day) * fire * (1 - d / 700); if (a < 0.02) continue;
      const rg = g.createRadialGradient(fr.x, fr.y - 30, 0, fr.x, fr.y - 30, 700);
      rg.addColorStop(0, `rgba(255,170,90,${a.toFixed(3)})`); rg.addColorStop(1, 'rgba(255,170,90,0)');
      g.fillStyle = rg; g.fillRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
    }
    g.restore();
  }
  add(look) { this.looks.push(look); return look; }
  remove(look) { this.looks = this.looks.filter((l) => l !== look); look.showBhava(); }
  draw() {
    const cv = this.canvas, svg = this.stage.svg;
    const w = svg.clientWidth || svg.parentNode.clientWidth, h = svg.clientHeight || svg.parentNode.clientHeight;
    // the same pixel density as the painted world (phones run it at 1x in lite)
    const wd = this.world.layers && this.world.layers.DPR;
    const dpr = Math.min(wd || devicePixelRatio || 1, this.maxDpr, globalThis.__bhavaMaxDpr || Infinity);
    const W = Math.max(2, Math.round(w * dpr)), H = Math.max(2, Math.round(h * dpr));
    const g = this.ctx; this._applyFilter();
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; cv.style.height = h + 'px'; this._dirty = null; }
    // clear only where the characters were last frame
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (this._dirty) for (const r of this._dirty) g.clearRect(r[0], r[1], r[2], r[3]); else g.clearRect(0, 0, W, H);
    this._dirty = [];
    const V = this.stage.view && this.stage.view.w ? this.stage.view : { x: 0, y: 0, w: this.stage.width, h: this.stage.height };
    // preserveAspectRatio xMidYMid meet, as the SVG draws its viewBox
    const k = Math.min(W / V.w, H / V.h), ox = (W - V.w * k) / 2, oy = (H - V.h * k) / 2;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    const t0 = performance.now();
    if (this.looks.some((L) => L.gone)) this.looks = this.looks.filter((L) => !L.gone);
    for (const L of this.looks) {
      g.setTransform(k, 0, 0, k, ox - V.x * k, oy - V.y * k);
      L.draw(g, this.t, k);
      if (L.box && L.visible !== false && !L.gone) this._light(g, L);
      if (L.box) { const m = g.getTransform(), b = L.box, xs = [], ys = [];
        for (const [x, y] of [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]]) { xs.push(m.a * x + m.c * y + m.e); ys.push(m.b * x + m.d * y + m.f); }
        const x0 = Math.max(0, Math.floor(Math.min(...xs)) - 2), y0 = Math.max(0, Math.floor(Math.min(...ys)) - 2);
        this._dirty.push([x0, y0, Math.min(W, Math.ceil(Math.max(...xs)) + 2) - x0, Math.min(H, Math.ceil(Math.max(...ys)) + 2) - y0]); }
    }
    this.ms = performance.now() - t0; this.msSum = (this.msSum || 0) + this.ms; this.frames = (this.frames || 0) + 1;
  }
}
