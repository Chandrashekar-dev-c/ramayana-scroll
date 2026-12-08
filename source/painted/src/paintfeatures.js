// The live features (brows, eyes, mouth) painted onto a painted head. Placement comes from the painted
// reference faces (bhava-character-art/pieces/<char>/{front,three-quarter,side}/*-face-ref-head-painted-face.png)
// fitted onto each cel (tools/facefit.py -> face.fit); the nose is the reference's, baked into the cel.
// Eyes, lashes and mouth are drawn anime-cute (big glossy irises, two catch-lights, swept lashes, a small
// expressive mouth) in the painting's brown ink. Driven live by the hidden Bhava figure's face state.

/** Per character. Sizes are fractions of the fitted eye width (w) or of u (the eye-to-eye distance). */
export const FEATURE_STYLES = {
  rama: {
    ink: '#21140f', brow: '#2a1d18', browT: 0.085,
    eyeK: 1.18, eyeH: 0.62, irisW: 0.62, irisH: 0.86, irisTop: '#2a170e', irisMid: '#5e3a22', irisLow: '#a8703f',
    lid: 0.11, wing: 0.18, lashes: 1, lowerLash: 0,
    mouthK: 0.62, mouthLine: 0.032, lip: '#c08a9a', tongue: '#d77a7a', blush: '228,150,170',
  },
  sita: {
    ink: '#1f120c', brow: '#2c1b14', browT: 0.11,
    eyeK: 1.25, eyeH: 0.74, irisW: 0.6, irisH: 0.9, irisTop: '#331a0c', irisMid: '#7a4624', irisLow: '#c98a48',
    lid: 0.12, wing: 0.24, lashes: 3, lowerLash: 0, trace: 'sita', traceK: 1.12, clipSkin: 1,
    mouthK: 0.56, mouthLine: 0.032, lip: '#c06e60', tongue: '#e07c78', blush: '222,120,104',
  },
};

import { EYE_TRACES, EYE_COLOURS, drawTracedEye, eyeFit } from './tracedeyes.js';
import { drawPaintedEye, paintedEyeFit } from './painteyes.js';
/** preview switches: hide features not under review */
export const HIDE = { brows: false, mouth: false };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** the live face state, read off the hidden Bhava figure */
export function liveFace(f, t) {
  const S = f.state || {}, G = f.gesture || {};
  const n = Math.sin(t * 17.3 + (f._seed || 0)) * 0.5 + Math.sin(t * 11.1) * 0.5;
  return {
    open: clamp((S.eyeOpen ?? 1) * (1 - (f.blinkAmt || 0)), 0, 1.3), wide: S.eyeWide ?? 1, eyeSmile: S.eyeSmile || 0,
    gx: clamp(S.gazeX || 0, -4.5, 4.5) / 4.5, gy: clamp(S.gazeY || 0, -3.5, 3.5) / 3.5,
    browY: (S.browY || 0) + (G.browY || 0), browInner: S.browInner || 0, browAsym: S.browAsym || 0,
    smile: S.mouthSmile ?? 0.25, mOpen: clamp((S.mouthOpen || 0) + (G.mouthOpen || 0) + (f._talk || 0) * (0.6 + n * 0.4), 0, 1.2),
    mWidth: (S.mouthWidth ?? 14) / 14, mAsym: S.mouthAsym || 0, blush: S.blush ?? 0.15,
  };
}

/* ── eyes ── */
/** a tapered ink stroke along a quadratic curve: fine at the ends, wPeak at `peak` */
function taper(ctx, P0, C, P1, w0, w1, wPeak, peak = 0.6, n = 14) {
  const pt = (t) => [(1 - t) * (1 - t) * P0[0] + 2 * (1 - t) * t * C[0] + t * t * P1[0], (1 - t) * (1 - t) * P0[1] + 2 * (1 - t) * t * C[1] + t * t * P1[1]];
  const L = [], R = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = pt(t), q = pt(Math.min(1, t + 0.01)), o = pt(Math.max(0, t - 0.01));
    const dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1;
    const w = (t < peak ? w0 + (wPeak - w0) * Math.sin((t / peak) * Math.PI / 2) : wPeak + (w1 - wPeak) * (1 - Math.cos(((t - peak) / (1 - peak)) * Math.PI / 2))) / 2;
    L.push([p[0] - dy / l * w, p[1] + dx / l * w]); R.push([p[0] + dy / l * w, p[1] - dx / l * w]);
  }
  ctx.beginPath(); ctx.moveTo(...L[0]); for (const p of L.slice(1)) ctx.lineTo(...p); for (const p of R.reverse()) ctx.lineTo(...p); ctx.closePath(); ctx.fill();
}
/** a big glossy anime iris: dark under the lid, warm light at the bottom, a pupil and two catch-lights */
function iris(ctx, x, y, rx, ry, ST) {
  const g = ctx.createLinearGradient(x, y - ry, x, y + ry);
  g.addColorStop(0, ST.irisTop); g.addColorStop(0.45, ST.irisMid); g.addColorStop(0.95, ST.irisLow);
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(25,12,6,.85)'; ctx.lineWidth = Math.max(0.6, rx * 0.12); ctx.stroke();
  ctx.fillStyle = 'rgba(18,8,4,.95)'; ctx.beginPath(); ctx.ellipse(x, y - ry * 0.05, rx * 0.42, ry * 0.46, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,240,210,.35)'; ctx.beginPath(); ctx.ellipse(x, y + ry * 0.55, rx * 0.6, ry * 0.25, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(x - rx * 0.34, y - ry * 0.36, rx * 0.3, ry * 0.24, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + rx * 0.36, y + ry * 0.38, Math.max(0.5, rx * 0.13), 0, Math.PI * 2); ctx.fill();
}
/** swept anime lashes at the outer corner O, fanning out and up (out: +1 if outward is +x) */
function lashes(ctx, O, out, s, n, ST) {
  ctx.fillStyle = ST.ink;
  for (let i = 0; i < n; i++) {
    const a = -0.35 - i * 0.42, len = s * (0.55 - i * 0.08), bx = O[0] - out * s * i * 0.2, by = O[1] - s * i * 0.09;
    const tip = [bx + out * Math.cos(a) * len, by + Math.sin(a) * len * 1.05], c = [bx + out * len * 0.55, by - len * 0.05];
    taper(ctx, [bx - out * s * 0.05, by + s * 0.03], c, tip, s * 0.09, 0, s * 0.11, 0.25, 8);
  }
}
/** a front or 3/4 eye at (cx, cy), w its width; out: +1 if its outer corner is to the right */
function eye(ctx, cx, cy, w, out, st, ST, squeeze = 1) {
  const a = w / 2 * squeeze, h = w * ST.eyeH / 2, open = clamp(st.open, 0, 1.25) * (0.94 + 0.06 * st.wide), lw = w * ST.lid;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.fillStyle = ST.ink;
  if (open < 0.2) { // shut: a happy downward arc with the lashes
    const I = [cx - out * a * 0.95, cy], O = [cx + out * a * 1.05, cy - h * 0.05];
    taper(ctx, I, [cx, cy + h * 0.75], O, lw * 0.3, lw * 0.2, lw * 0.95, 0.65);
    if (ST.lashes > 1) lashes(ctx, O, out, w * 0.5, 2, ST);
    return;
  }
  const top = h * Math.min(open, 1.15), smile = st.eyeSmile, bot = h * Math.min(open, 1) * (1 - 0.6 * smile);
  const I = [cx - out * a, cy + h * 0.12], O = [cx + out * a, cy - h * 0.12];
  const Cu = [cx - out * a * 0.08, cy - top * 1.75], Cl = [cx + out * a * 0.05, cy + bot * 1.45];
  const P = new Path2D(); P.moveTo(...I); P.quadraticCurveTo(...Cu, ...O); P.quadraticCurveTo(...Cl, ...I); P.closePath();
  ctx.save(); ctx.fillStyle = '#fbf8f2'; ctx.fill(P); ctx.clip(P);
  const rx = a * ST.irisW, ry = h * ST.irisH * 1.05;
  iris(ctx, cx + st.gx * a * 0.3 + out * a * 0.02, cy + h * 0.06 + st.gy * h * 0.18, rx, ry, ST);
  const sh = ctx.createLinearGradient(0, cy - top, 0, cy); sh.addColorStop(0, 'rgba(60,40,60,.32)'); sh.addColorStop(1, 'rgba(60,40,60,0)');
  ctx.fillStyle = sh; ctx.fillRect(cx - a * 1.3, cy - top * 1.8, a * 2.6, top * 1.8);
  ctx.restore();
  // the upper lid: one bold tapered stroke, thickest toward the outer corner, ending in a little wing
  ctx.fillStyle = ST.ink;
  const Ow = [O[0] + out * w * ST.wing, O[1] - h * 0.32];
  taper(ctx, [I[0] - out * lw * 0.2, I[1] + lw * 0.1], Cu, O, lw * 0.25, lw * 0.75, lw * 1.05, 0.7);
  taper(ctx, [O[0] - out * a * 0.35, O[1] - top * 0.55], [O[0] + out * w * ST.wing * 0.4, O[1] - h * 0.05], Ow, lw * 0.9, 0, lw * 0.75, 0.2, 8);
  // lower lid: a short soft stroke at the outer third
  ctx.globalAlpha = 0.7;
  taper(ctx, [cx + out * a * 0.1, cy + bot * 1.0], [cx + out * a * 0.7, cy + bot * 0.95], [O[0] - out * a * 0.12, O[1] + bot * 0.45], 0, lw * 0.1, lw * 0.28, 0.6, 8);
  ctx.globalAlpha = 1;
  if (ST.lashes > 1) lashes(ctx, [O[0] - out * w * 0.02, O[1] - h * 0.35], out, w * 0.62, ST.lashes, ST);
  if (ST.lowerLash) taper(ctx, [O[0] - out * a * 0.2, O[1] + bot * 0.55], [O[0] + out * a * 0.02, O[1] + bot * 0.75], [O[0] + out * a * 0.12, O[1] + bot * 1.1], lw * 0.25, 0, lw * 0.3, 0.3, 6);
  // the crease, faint
  ctx.globalAlpha = 0.35;
  taper(ctx, [cx - out * a * 0.55, cy - top * 1.45 - h * 0.2], [cx + out * a * 0.1, cy - top * 1.85 - h * 0.25], [cx + out * a * 0.85, cy - top * 1.05 - h * 0.2], 0, 0, lw * 0.25, 0.5, 8);
  ctx.globalAlpha = 1;
}
/** the profile eye: a wedge open toward the front (d: +1 facing right), the iris at its front */
function eyeSide(ctx, ex, ey, w, d, st, ST) {
  const h = w * ST.eyeH / 2, open = clamp(st.open, 0, 1.2), lw = w * ST.lid;
  const B = [ex - d * w * 0.5, ey + h * 0.05];
  ctx.fillStyle = ST.ink; ctx.lineCap = 'round';
  if (open < 0.2) {
    taper(ctx, B, [ex, ey + h * 0.7], [ex + d * w * 0.35, ey + h * 0.05], lw * 0.3, lw * 0.2, lw * 0.9, 0.6);
    if (ST.lashes > 1) lashes(ctx, [ex - d * w * 0.3, ey + h * 0.15], -d, w * 0.5, 2, ST);
    return;
  }
  const top = h * Math.min(open, 1.1), bot = h * Math.min(open, 1) * (1 - 0.55 * st.eyeSmile);
  const Ft = [ex + d * w * 0.38, ey - top * 0.85], Fb = [ex + d * w * 0.3, ey + bot * 0.75];
  const P = new Path2D(); P.moveTo(...B); P.quadraticCurveTo(ex - d * w * 0.05, ey - top * 1.5, ...Ft); P.quadraticCurveTo(ex + d * w * 0.46, ey, ...Fb); P.quadraticCurveTo(ex - d * w * 0.05, ey + bot * 1.1, ...B); P.closePath();
  ctx.save(); ctx.fillStyle = '#fbf8f2'; ctx.fill(P); ctx.clip(P);
  iris(ctx, ex + d * w * 0.17 + d * st.gx * w * 0.04, ey + h * 0.05 + st.gy * h * 0.15, w * 0.2, h * ST.irisH * 1.05, ST);
  ctx.restore();
  ctx.fillStyle = ST.ink;
  taper(ctx, [B[0] - d * w * 0.06, B[1] - top * 0.05], [ex - d * w * 0.05, ey - top * 1.5], [Ft[0] + d * w * 0.06, Ft[1] + top * 0.1], lw * 0.4, lw * 0.5, lw * 1.05, 0.6);
  ctx.globalAlpha = 0.6; taper(ctx, B, [ex - d * w * 0.05, ey + bot * 1.1], Fb, lw * 0.3, 0, lw * 0.3, 0.4, 8); ctx.globalAlpha = 1;
  if (ST.lashes > 1) lashes(ctx, [B[0] + d * w * 0.05, B[1] - top * 0.35], -d, w * 0.55, ST.lashes, ST);
  else lashes(ctx, [B[0] + d * w * 0.05, B[1] - top * 0.3], -d, w * 0.4, 1, ST);
}

/* ── brows ── */
/** a filled brow from its inner end (toward the nose) to its outer end, thick inside, tapering out */
function brow(ctx, inner, outer, T, colour) {
  if (HIDE.brows) return;
  const L = Math.hypot(outer[0] - inner[0], outer[1] - inner[1]) || 1;
  const C = [(inner[0] + outer[0]) / 2, (inner[1] + outer[1]) / 2 - L * 0.12];
  ctx.fillStyle = colour; ctx.globalAlpha = 0.95;
  taper(ctx, inner, C, outer, T * 0.8, T * 0.15, T, 0.3);
  ctx.globalAlpha = 1;
}

/* ── mouth ── */
/** a small anime mouth: closed, a short curved line with soft lip colour; open, a rounded shape with a tongue */
function mouth(ctx, mx, my, hl, hr, u, st, ST) {
  if (HIDE.mouth) return;
  const sm = clamp(st.smile, -1, 1.2), mo = st.mOpen, lw = ST.mouthLine * u;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const Lc = [mx - hl, my - sm * 0.05 * u + st.mAsym * 0.004 * u], Rc = [mx + hr, my - sm * 0.05 * u - st.mAsym * 0.004 * u];
  if (mo > 0.08) {
    const up = my - mo * 0.03 * u - Math.max(0, sm) * 0.02 * u, dn = my + mo * 0.26 * u + Math.max(0, sm) * 0.04 * u;
    const P = new Path2D(); P.moveTo(...Lc); P.quadraticCurveTo(mx, up, ...Rc); P.bezierCurveTo(Rc[0], dn, Lc[0], dn, ...Lc); P.closePath();
    ctx.save(); ctx.fillStyle = '#5a2422'; ctx.fill(P); ctx.clip(P);
    ctx.fillStyle = ST.tongue; ctx.beginPath(); ctx.ellipse(mx + (hr - hl) * 0.3, dn - (dn - up) * 0.12, (hl + hr) * 0.32, (dn - up) * 0.38, 0, 0, Math.PI * 2); ctx.fill();
    if (mo > 0.35) { ctx.fillStyle = 'rgba(252,248,242,.95)'; ctx.fillRect(mx - hl, up - u, hl + hr, u + (dn - up) * 0.18); }
    ctx.restore();
    ctx.strokeStyle = ST.ink; ctx.lineWidth = lw * 0.9; ctx.stroke(P);
    return;
  }
  // a soft lower-lip wash
  ctx.fillStyle = ST.lip; ctx.globalAlpha = 0.5;
  ctx.beginPath(); ctx.ellipse(mx + (hr - hl) * 0.2, my + lw * 1.6 + sm * 0.01 * u, (hl + hr) * 0.3, lw * 1.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  // the line: a gentle curve, a touch thicker in the middle, corners tucked up with the smile
  ctx.fillStyle = ST.ink;
  taper(ctx, Lc, [mx, my + sm * 0.06 * u], Rc, lw * 0.35, lw * 0.35, lw * 1.05, 0.5);
  if (sm > 0.3) for (const [c, s] of [[Lc, -1], [Rc, 1]]) taper(ctx, [c[0] - s * lw * 0.2, c[1] + lw * 0.2], [c[0] + s * lw * 0.6, c[1] - lw * 0.2], [c[0] + s * lw * 0.7, c[1] - lw * 1.2], lw * 0.5, 0, lw * 0.5, 0.3, 6);
}

/**
 * Paint the features. ctx maps cel pixels to the canvas. F: the cel's face marks (with F.fit from the
 * reference fit); facing: the cel's 'front' | 'right' | 'left'.
 */
export function drawFeatures(ctx, F, facing, st, ST) {
  const d = facing === 'left' ? -1 : 1, fit = F.fit;
  ctx.save();
  let SK = null;
  if (fit && fit.skin && ST.clipSkin) { SK = F._skin || (F._skin = new Path2D()); if (!SK._made) { fit.skin.forEach((p, i) => (i ? SK.lineTo(p[0], p[1]) : SK.moveTo(p[0], p[1]))); SK.closePath(); SK._made = 1; } }
  // an eye cut from the painted reference (ST.paintedEyes: { front, frontR, qNear, qFar, side } from makeEye)
  const painted = (E, i, e, w, mirror, nose) => {
    const sq = (fit && fit.eyeSq && fit.eyeSq[i]) || 1;
    F._eyeFit = F._eyeFit || {};
    const A = SK ? (F._eyeFit[i] || (F._eyeFit[i] = paintedEyeFit(ctx, SK, E, e[0], e[1], w, mirror, nose, ST.traceK, sq))) : { dx: 0, k: 1 };
    if (typeof window !== 'undefined' && window.__eyefit) window.__eyefit.push([i, A]);
    ctx.save(); if (SK) ctx.clip(SK);
    if (st.open < 0.3 && ST.trace && EYE_TRACES[ST.trace]) {
      // shut (or nearly): the closed lid, an arc traced from the same reference's lash line
      const TT = EYE_TRACES[ST.trace], key = E.key === 'frontR' ? 'front' : E.key;
      drawTracedEye(ctx, TT[key], e[0] + A.dx, e[1], w * A.k * (E.key === 'side' ? 1 : 1), mirror ? -E.out : E.out, { ...st, open: 0 }, EYE_COLOURS[ST.trace]);
    } else drawPaintedEye(ctx, E, e[0] + A.dx, e[1], w * A.k, mirror, st, sq);
    ctx.restore();
  };
  // a traced eye, kept on the skin: the shift/scale is worked out once per cel and eye, at rest
  const traced = (T, i, e, w, sx, profile) => {
    F._eyeFit = F._eyeFit || {};
    const A = SK ? (F._eyeFit[i] || (F._eyeFit[i] = eyeFit(ctx, SK, T, e[0], e[1], w, sx, profile, ST.traceK))) : { dx: 0, k: 1 };
    if (typeof window !== 'undefined' && window.__eyefit) window.__eyefit.push([i, A]);
    ctx.save(); if (SK) ctx.clip(SK);
    drawTracedEye(ctx, T, e[0] + sx * A.dx * w, e[1], w * A.k, sx, st, EYE_COLOURS[ST.trace]); ctx.restore();
  };
  const up = (p, k) => [p[0], p[1] + k];
  const by = st.browY * 0.03 * (F.u || 40);
  if (F.profile) {
    const e = fit ? fit.eyes[0] : F.eyes[0], m = F.mouth, u = F.u || 40;
    const w = (fit ? fit.eyeW[0] : u * 0.3) * ST.eyeK;
    const br = fit ? fit.brows[0] : [[e[0] + d * 0.2 * u, e[1] - 0.35 * u], [e[0] - d * 0.24 * u, e[1] - 0.33 * u]];
    brow(ctx, up(br[0], by - st.browInner * 0.02 * u), up(br[1], by), ST.browT * 2 * (fit ? fit.eyeW[0] * 1.5 : u * 0.5), ST.brow);
    const TR = ST.trace && EYE_TRACES[ST.trace];
    const PE = ST.paintedEyes;
    if (PE) painted(PE.side, 0, e, (fit ? fit.eyeW[0] : u * 0.3) * ST.traceK, d < 0, d);
    else if (TR) traced(TR.side, 0, e, (fit ? fit.eyeW[0] : u * 0.3) * ST.traceK, d, true);
    else eyeSide(ctx, e[0], e[1], w, d, st, ST);
    const mp = fit ? fit.mouthPts : [[m[0] - d * 0.2 * u, m[1]], m];
    const front = mp[mp.length - 1], back = mp[0], len = Math.abs(front[0] - back[0]) * ST.mouthK * 1.25 * clamp(st.mWidth, 0.6, 1.3);
    if (!F.ownMouth || st.mOpen > 0.08) {
      const mx = front[0] - d * len * 0.5;
      ctx.save(); ctx.translate(mx, front[1]); ctx.scale(d, 1); mouth(ctx, 0, 0, len * 0.5, len * 0.5, u, st, ST); ctx.restore();
    }
    ctx.restore(); return;
  }
  const E = fit ? fit.eyes : [...F.eyes].sort((a, b) => a[0] - b[0]), u = F.u || Math.abs(E[1][0] - E[0][0]);
  const q = facing !== 'front';
  E.forEach((e, i) => {
    const out = i === 0 ? -1 : 1, far = q && out === d;
    const w = (fit ? fit.eyeW[i] : u * 0.5 * (far ? 0.8 : 1)) * ST.eyeK;
    const asym = (i === 0 ? 1 : -1) * st.browAsym * 0.012 * u;
    let br = fit ? fit.brows[i] : [[e[0] - out * 0.25 * u, e[1] - 0.36 * u], [e[0] + out * 0.38 * u, e[1] - 0.33 * u]];
    if (far) br = [[br[0][0] + (br[1][0] - br[0][0]) * 0.25, br[0][1] + (br[1][1] - br[0][1]) * 0.25], br[1]]; // keep the far brow off the tilak
    brow(ctx, up(br[0], by + asym - st.browInner * 0.022 * u), up(br[1], by + asym), ST.browT * 2 * (fit ? fit.eyeW[d > 0 ? 0 : 1] : u * 0.5) * (far ? 0.85 : 1), ST.brow);
    const TR = ST.trace && EYE_TRACES[ST.trace];
    const PE = ST.paintedEyes;
    if (PE) {
      // which painted eye, and flipped or not: the reference's left eye has its outer corner at the left
      const Ep = q ? (far ? PE.qFar : PE.qNear) : (i === 0 ? PE.front : PE.frontR);
      painted(Ep, i, e, (fit ? fit.eyeW[i] : u * 0.5) * ST.traceK, Ep.out !== out, -out);
    } else if (TR) traced(q ? (far ? TR.qFar : TR.qNear) : TR.front, i, e, (fit ? fit.eyeW[i] : u * 0.5) * ST.traceK, out, false);
    else eye(ctx, e[0], e[1], w, out, st, ST, far ? 0.86 : 1);
  });
  const mp = fit ? fit.mouthPts : [[F.mouth[0] - u * 0.3, F.mouth[1]], F.mouth, [F.mouth[0] + u * 0.3, F.mouth[1]]];
  const k = ST.mouthK * clamp(st.mWidth, 0.6, 1.35);
  mouth(ctx, mp[1][0], mp[1][1], (mp[1][0] - mp[0][0]) * k, (mp[2][0] - mp[1][0]) * k, u, st, ST);
  // cheeks: only what the mood adds over the painting's own colour
  const bl = clamp(st.blush - 0.2, 0, 1) * 0.5;
  if (bl > 0.02) for (const [i, e] of E.entries()) {
    const cx = e[0] + (i ? 0.08 : -0.08) * u, cy = e[1] + 0.48 * u, r = 0.3 * u, g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(${ST.blush},${bl})`); g.addColorStop(1, `rgba(${ST.blush},0)`); ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  ctx.restore();
}
