// Rama's live brows, eyes and mouth, traced from his painted reference faces
// (bhava-character-art/pieces/rama/{front,three-quarter,side}/rama-*-face-ref-head-painted-face.png).
// Each eye's outline, iris and crease are hand-traced from the reference for that view (TPL, in units of
// the eye's width, x' pointing away from the nose, y down), drawn ~13 % bigger than the reference about its
// own centre. Placement and the skin clip come from tools/rama_fit.py (F.rama = {skin, eyes}).
// Everything is clipped to the face's skin so no stroke lands on the hair. Live from Bhava's face state.

import { drawPaintedEye } from './painteyes.js';
import { drawPaintedMouth } from './paintmouth.js';

export const RAMA_STYLE = {
  ink: '#2a1a14', brow: '#2a1d18', browT: 0.085,
  irisTop: '#3e2616', irisMid: '#5a3a24', irisLow: '#8a5a34', pupil: '#24140b',
  sclera: '#f3f2f4', soft: '#6a3a2c', lid: 0.105, irisK: 1.0, openK: 1.06,
  mouthK: 0.9, mouthLine: 0.1, upLip: '#b9868f', lowLip: '#d9a3a8', inside: '#5e2a2a', tongue: '#b5606a', blush: '228,150,170',
};

/* Rama's reference eyes traced by hand (tools/rama_eye_trace.py): lidTop/lidBot the upper lid's top and
   bottom edges (outer tail to inner corner), lower the lower lid, crease, side 'front' the opening's front edge,
   iris [x, y, r] or [x, y, rx, ry]. Eye units: +x' toward the outer corner (side: toward the nose), y down. */
export const TRACE = {"front": {"lidTop": [[0.5341, 0.0568], [0.4659, -0.0227], [0.375, -0.0909], [0.2841, -0.1477], [0.1477, -0.1932], [0.0114, -0.2045], [-0.125, -0.1932], [-0.2386, -0.1591], [-0.3523, -0.0909], [-0.4205, 0.0], [-0.4659, 0.0909], [-0.4773, 0.1591]], "lidBot": [[0.5114, 0.0682], [0.4432, 0.0341], [0.3295, -0.0227], [0.2386, -0.0682], [0.1477, -0.1023], [0.0114, -0.1136], [-0.125, -0.1023], [-0.2386, -0.0682], [-0.3295, -0.0114], [-0.3977, 0.0455], [-0.4545, 0.1477]], "lower": [[0.5114, 0.0795], [0.4205, 0.1477], [0.2841, 0.2045], [0.1477, 0.2386], [-0.0114, 0.25], [-0.1705, 0.2386], [-0.3068, 0.2045], [-0.3977, 0.1818], [-0.4545, 0.1591]], "crease": [[0.4886, -0.1136], [0.3977, -0.2045], [0.2841, -0.2727], [0.1477, -0.3114], [-0.0114, -0.3273], [-0.1705, -0.3114], [-0.3068, -0.2727], [-0.4205, -0.2045], [-0.4886, -0.1136]], "iris": [-0.0227, 0.0523, 0.2159], "ext": [-0.4773, 0.5341, -0.3273, 0.25]}, "qN": {"lidTop": [[0.7386, 0.0682], [0.625, -0.0114], [0.5114, -0.0795], [0.3977, -0.1364], [0.2841, -0.1818], [0.1705, -0.2045], [0.0341, -0.2159], [-0.1023, -0.2045], [-0.2159, -0.1705], [-0.3068, -0.1136], [-0.375, -0.0227], [-0.3977, 0.0909], [-0.3977, 0.1591]], "lidBot": [[0.5568, 0.0568], [0.4659, 0.0], [0.3523, -0.0568], [0.2386, -0.1023], [0.125, -0.125], [-0.0114, -0.125], [-0.1477, -0.1023], [-0.2386, -0.0568], [-0.3068, 0.0227], [-0.3636, 0.1477]], "lower": [[0.5568, 0.0682], [0.4886, 0.1364], [0.375, 0.1932], [0.2386, 0.2273], [0.1023, 0.25], [-0.0568, 0.25], [-0.1932, 0.2273], [-0.3068, 0.1932], [-0.3636, 0.1591]], "crease": [[0.4886, -0.2045], [0.3523, -0.2727], [0.1705, -0.3182], [-0.0114, -0.3341], [-0.1932, -0.3182], [-0.3295, -0.2614], [-0.4432, -0.1818]], "iris": [-0.0227, 0.05, 0.2159], "ext": [-0.3977, 0.7386, -0.3341, 0.25]}, "qF": {"lidTop": [[-0.4559, 0.0441], [-0.4412, -0.0294], [-0.3529, -0.1324], [-0.2353, -0.2059], [-0.0882, -0.25], [0.0882, -0.2559], [0.2353, -0.2353], [0.3529, -0.1765], [0.4265, -0.0882], [0.4559, 0.0294], [0.4706, 0.1029]], "lidBot": [[-0.4118, 0.0735], [-0.3235, -0.0588], [-0.2059, -0.1176], [-0.0588, -0.1618], [0.0882, -0.1618], [0.2353, -0.1324], [0.3235, -0.0588], [0.3824, 0.0882]], "lower": [[-0.4118, 0.0882], [-0.3676, 0.2206], [-0.2353, 0.2794], [-0.0882, 0.3029], [0.0882, 0.3088], [0.2353, 0.2941], [0.3382, 0.2059], [0.3824, 0.0882]], "crease": [[-0.4412, -0.2941], [-0.2941, -0.3824], [-0.1176, -0.4265], [0.0882, -0.4265], [0.2647, -0.3824], [0.3824, -0.2941], [0.4412, -0.1765]], "iris": [0.1176, 0.0882, 0.2647], "ext": [-0.4559, 0.4706, -0.4265, 0.3088]}, "side": {"lidTop": [[-0.65, 0.1333], [-0.5167, 0.0333], [-0.3833, -0.05], [-0.2167, -0.1333], [-0.05, -0.2167], [0.1167, -0.2667], [0.2833, -0.3], [0.45, -0.3067], [0.55, -0.2667], [0.5667, -0.1833]], "lidBot": [[-0.4667, 0.1167], [-0.3167, 0.0167], [-0.15, -0.05], [0.0167, -0.1], [0.15, -0.1333], [0.2833, -0.15], [0.4167, -0.1633], [0.5333, -0.1733]], "lower": [[-0.4667, 0.1333], [-0.35, 0.2167], [-0.1833, 0.3], [-0.0167, 0.35], [0.15, 0.3833], [0.2833, 0.4167], [0.35, 0.45], [0.4, 0.4667]], "crease": [[-0.5167, -0.1167], [-0.35, -0.25], [-0.15, -0.3667], [0.05, -0.45], [0.25, -0.5], [0.45, -0.5], [0.55, -0.45]], "front": [[0.5333, -0.1733], [0.45, 0.0167], [0.4, 0.2167], [0.4, 0.4667]], "iris": [0.21, 0.1167, 0.14, 0.2667], "ext": [-0.65, 0.5667, -0.5, 0.4667]}};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** a tapered ink stroke along a quadratic curve: w0 at the start, wPeak at `peak`, w1 at the end */
function taper(ctx, P0, C, P1, w0, w1, wPeak, peak = 0.6, n = 16) {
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

/** the two-tone watercolour iris: darker rim and top third, warm light below, pupil, top-left catch-lights */
function iris(ctx, x, y, rx, ry, ST) {
  const g = ctx.createLinearGradient(x, y - ry, x, y + ry);
  g.addColorStop(0, ST.irisTop); g.addColorStop(0.38, ST.irisMid); g.addColorStop(1, ST.irisLow);
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(36,20,11,.8)'; ctx.lineWidth = Math.max(0.5, rx * 0.13); ctx.stroke();
  ctx.fillStyle = ST.pupil; ctx.beginPath(); ctx.ellipse(x, y, rx * 0.45, ry * 0.47, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,236,205,.28)'; ctx.beginPath(); ctx.ellipse(x, y + ry * 0.55, rx * 0.62, ry * 0.26, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fbf7f0';
  ctx.beginPath(); ctx.ellipse(x - rx * 0.33, y - ry * 0.34, rx * 0.3, ry * 0.25, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + rx * 0.36, y + ry * 0.36, Math.max(0.45, rx * 0.12), 0, Math.PI * 2); ctx.fill();
}

/** a smooth (Catmull-Rom) resampling of a polyline */
function smooth(P, n = 5) {
  if (P.length < 3) return P;
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    for (let j = 0; j < n; j++) {
      const t = j / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(k => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  out.push(P[P.length - 1]); return out;
}
/** a tapered stroke along a polyline: wf(t) the width at t in 0..1 */
function strokeLine(ctx, P, wf) {
  const L = [], R = [], n = P.length;
  for (let i = 0; i < n; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, w = wf(i / (n - 1)) / 2;
    L.push([P[i][0] - dy / l * w, P[i][1] + dx / l * w]); R.push([P[i][0] + dy / l * w, P[i][1] - dx / l * w]);
  }
  ctx.beginPath(); ctx.moveTo(...L[0]); for (const p of L.slice(1)) ctx.lineTo(...p); for (const p of R.reverse()) ctx.lineTo(...p); ctx.closePath(); ctx.fill();
}
/** y of a polyline (sorted or not) at x, by linear interpolation, clamped at its ends */
function yAt(P, x) {
  const Q = P[0][0] <= P[P.length - 1][0] ? P : [...P].reverse();
  if (x <= Q[0][0]) return Q[0][1]; if (x >= Q[Q.length - 1][0]) return Q[Q.length - 1][1];
  for (let i = 1; i < Q.length; i++) if (x <= Q[i][0]) { const t = (x - Q[i - 1][0]) / (Q[i][0] - Q[i - 1][0] || 1); return Q[i - 1][1] + (Q[i][1] - Q[i - 1][1]) * t; }
  return Q[Q.length - 1][1];
}
/**
 * A traced eye. c its centre (the reference eye point mapped onto the cel), w its drawn width, out +1 if
 * +x' points right on the canvas (front/3/4: the outer corner; side: the nose). The lids open and close by
 * sliding the traced upper lid (both its edges, so its painted thickness is kept) down onto the traced lower
 * lid, so a shut eye is the reference's own lid lying along the lower lid's curve; a smile lifts the lower lid.
 */
function tracedEye(ctx, c, w, out, TR, st, ST) {
  const open = clamp(st.open, 0, 1.25) * (0.95 + 0.05 * st.wide), sm = clamp(st.eyeSmile, 0, 1);
  const lower = TR.lower.map(([x, y]) => [x, y - sm * 0.42 * (y - yAt(TR.lidBot, x))]);
  const move = (p, k = 1) => { const top = yAt(TR.lidBot, p[0]), base = yAt(lower, p[0]) - 0.012; return [p[0], p[1] + (base + (top - base) * open - top) * k]; };
  const M = (p) => [c[0] + out * p[0] * w, c[1] + p[1] * w];
  const lidTop = smooth(TR.lidTop.map(p => move(p))).map(M), lidBot = smooth(TR.lidBot.map(p => move(p))).map(M);
  const low = smooth(lower).map(M);
  let front = null;
  if (TR.front) { const y0 = TR.front[0][1], y1 = TR.front[TR.front.length - 1][1]; front = smooth(TR.front.map(([x, y]) => { const t = (y - y0) / (y1 - y0 || 1); const m = move([x, y0]); return [x, m[1] + (y1 - m[1]) * t + (y - (y0 + (y1 - y0) * t)) * open]; }), 3).map(M); }
  const lw = w * ST.lid;
  if (open > 0.08) {
    // the opening: the traced lids (and, in profile, the front edge) closed into one shape
    const P = new Path2D(); P.moveTo(...lidBot[0]); for (const p of lidBot.slice(1)) P.lineTo(...p);
    if (front) for (const p of front.slice(1)) P.lineTo(...p);
    for (const p of [...low].reverse()) P.lineTo(...p); P.closePath();
    ctx.save(); ctx.fillStyle = ST.sclera; ctx.fill(P); ctx.clip(P);
    const I = TR.iris, rx = (I.length > 3 ? I[2] : I[2]) * w * ST.irisK, ry = (I.length > 3 ? I[3] : I[2] * 1.03) * w * ST.irisK;
    const ix = c[0] + out * I[0] * w + st.gx * w * (TR.front ? 0.04 : 0.12), iy = c[1] + I[1] * w + st.gy * w * 0.05;
    iris(ctx, ix, iy, rx, ry, ST);
    const top = Math.min(...lidBot.map(p => p[1]));
    const sh = ctx.createLinearGradient(0, top, 0, top + w * 0.2); sh.addColorStop(0, 'rgba(70,50,80,.4)'); sh.addColorStop(1, 'rgba(70,50,80,0)');
    ctx.fillStyle = sh; ctx.fillRect(c[0] - w, top - w * 0.05, w * 2, w * 0.3);
    ctx.restore();
  }
  // the lower lid: the traced thin line, finest at the inner corner
  ctx.fillStyle = ST.ink; ctx.globalAlpha = 0.8;
  strokeLine(ctx, low, (t) => w * 0.03 * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 1.25 + 0.05))));
  // the crease, warm and faint, riding up with the lid
  ctx.fillStyle = ST.soft; ctx.globalAlpha = 0.45;
  strokeLine(ctx, smooth(TR.crease.map(p => move(p, 0.35))).map(M), (t) => w * 0.032 * Math.sin(Math.PI * t));
  ctx.globalAlpha = 1;
  // the upper lid: the painted stroke itself, top edge then bottom edge back
  ctx.fillStyle = ST.ink; ctx.beginPath(); ctx.moveTo(...lidTop[0]); for (const p of lidTop.slice(1)) ctx.lineTo(...p);
  for (const p of [...lidBot].reverse()) ctx.lineTo(...p); ctx.closePath(); ctx.fill();
  if (front && open > 0.08) { ctx.globalAlpha = 0.5; strokeLine(ctx, front, (t) => lw * 0.35 * (1 - t * 0.6)); ctx.globalAlpha = 1; }
}

/* ── brows (unchanged for now: the brow step comes after the eyes and the mouth) ── */
function brow(ctx, inner, outer, T, colour) {
  const L = Math.hypot(outer[0] - inner[0], outer[1] - inner[1]) || 1;
  const C = [(inner[0] + outer[0]) / 2, (inner[1] + outer[1]) / 2 - L * 0.12];
  ctx.fillStyle = colour; ctx.globalAlpha = 0.95;
  taper(ctx, inner, C, outer, T * 0.8, T * 0.15, T, 0.3);
  ctx.globalAlpha = 1;
}

/** a brow traced from the reference: its centre line from the inner end out, blunt and full at the inner end,
 * tapering to a point at the outer end (pts in cel px, w the inner end's thickness) */
function browStroke(ctx, pts, w, dy, dyInner, colour, hold = 0.3) {
  const n = pts.length, P = pts.map(([x, y], i) => [x, y + dy + dyInner * (1 - i / (n - 1)) ** 2]);
  const prof = (t) => w * (t < hold ? 0.9 + 0.1 * Math.sin(Math.min(1, t / 0.3) * Math.PI / 2) : 1 - 0.8 * ((t - hold) / (1 - hold)) ** 1.6) / 2;
  const L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dyy = b[1] - a[1], l = Math.hypot(dx, dyy) || 1, h = prof(i / (n - 1));
    L.push([P[i][0] - dyy / l * h, P[i][1] + dx / l * h]); R.push([P[i][0] + dyy / l * h, P[i][1] - dx / l * h]);
  }
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const curve = (Q) => { for (let i = 1; i < Q.length - 1; i++) { const m = mid(Q[i], Q[i + 1]); ctx.quadraticCurveTo(Q[i][0], Q[i][1], m[0], m[1]); } ctx.lineTo(...Q[Q.length - 1]); };
  ctx.fillStyle = colour; ctx.globalAlpha = 0.95; ctx.beginPath();
  ctx.moveTo(...L[0]); curve(L); const Rr = R.slice().reverse(); ctx.lineTo(...Rr[0]); curve(Rr);
  // the inner end: rounded, as painted
  ctx.fill();
  const c0 = P[0], r0 = prof(0); ctx.beginPath(); ctx.arc(c0[0], c0[1], r0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
}

/* ── mouth, traced from the reference ── */
/** a tapered stroke along a cubic: width wf(t) */
function cubicStroke(ctx, P0, C1, C2, P3, wf, n = 20) {
  const pt = (t) => { const m = 1 - t; return [m * m * m * P0[0] + 3 * m * m * t * C1[0] + 3 * m * t * t * C2[0] + t * t * t * P3[0], m * m * m * P0[1] + 3 * m * m * t * C1[1] + 3 * m * t * t * C2[1] + t * t * t * P3[1]]; };
  const L = [], R = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = pt(t), q = pt(Math.min(1, t + 0.01)), o = pt(Math.max(0, t - 0.01));
    const dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1, w = wf(t) / 2;
    L.push([p[0] - dy / l * w, p[1] + dx / l * w]); R.push([p[0] + dy / l * w, p[1] - dx / l * w]);
  }
  ctx.beginPath(); ctx.moveTo(...L[0]); for (const p of L.slice(1)) ctx.lineTo(...p); for (const p of R.reverse()) ctx.lineTo(...p); ctx.closePath(); ctx.fill();
}
/** a soft watercolour lens between two curves (lip tint), no outline */
function lens(ctx, A, B, top, bot, colour, alpha) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = colour;
  ctx.beginPath(); ctx.moveTo(...A); ctx.bezierCurveTo(...top[0], ...top[1], ...B); ctx.bezierCurveTo(...bot[0], ...bot[1], ...A); ctx.closePath(); ctx.fill();
  ctx.restore();
}
/**
 * The front / 3/4 mouth, traced from the reference: a short ink line that sags a little in the middle,
 * thicker there, with small rounded corners turned up; a mauve upper-lip crescent above it and a dusty-rose
 * lower lip lens below it; a faint shadow under the lower lip. Open (talking, moods): a small rounded D
 * with a dark warm inside. Lc/Rc the corners, h the half-width, k how far along the centre sits (0..1).
 */
function mouthFront(ctx, Lc0, Rc0, st, ST) {
  const h = (Rc0[0] - Lc0[0]) / 2, sm = clamp(st.smile, -1, 1.2), mo = clamp(st.mOpen, 0, 1.2), lw = h * ST.mouthLine;
  const lift = (sm - 0.25) * 0.14 * h, asym = st.mAsym * 0.03 * h;
  const Lc = [Lc0[0], Lc0[1] - lift - asym], Rc = [Rc0[0], Rc0[1] - lift + asym];
  const dip = h * (0.17 + Math.max(0, sm - 0.25) * 0.08 - Math.max(0, -sm) * 0.2);
  const C1 = [Lc[0] + h * 0.45, Lc[1] + dip * 1.33 + lift * 0.9], C2 = [Rc[0] - h * 0.45, Rc[1] + dip * 1.33 + lift * 0.9];
  const mid = [(Lc[0] + Rc[0]) / 2, (Lc[1] + Rc[1]) / 2 + dip + lift * 0.7];
  const open = mo > 0.06, depth = open ? h * (0.14 + mo * 0.5) : 0;
  // lower lip: a lens from just inside the corners, sitting under the line (or under the open mouth)
  const la = lerp(Lc, Rc, 0.12), lb = lerp(Lc, Rc, 0.86), ly = mid[1] + depth * 0.85;
  lens(ctx, [la[0], la[1] + h * 0.05 + depth * 0.4], [lb[0], lb[1] + h * 0.05 + depth * 0.4],
    [[la[0] + h * 0.3, ly + h * 0.02], [lb[0] - h * 0.3, ly + h * 0.02]], [[lb[0] - h * 0.2, ly + h * 0.5], [la[0] + h * 0.2, ly + h * 0.5]], ST.lowLip, 0.62);
  // upper lip: a thin mauve crescent above the line
  const ua = lerp(Lc, Rc, 0.14), ub = lerp(Lc, Rc, 0.88);
  lens(ctx, ua, ub, [[ua[0] + h * 0.3, ua[1] - h * 0.14], [ub[0] - h * 0.3, ub[1] - h * 0.14]], [[ub[0] - h * 0.3, mid[1] - h * 0.02], [ua[0] + h * 0.3, mid[1] - h * 0.02]], ST.upLip, 0.5);
  if (open) {
    const P = new Path2D(); P.moveTo(...Lc); P.bezierCurveTo(C1[0], C1[1] - depth * 0.15, C2[0], C2[1] - depth * 0.15, ...Rc);
    P.bezierCurveTo(Rc[0] - h * 0.15, Rc[1] + depth * 1.25, Lc[0] + h * 0.15, Lc[1] + depth * 1.25, ...Lc); P.closePath();
    ctx.save(); ctx.fillStyle = ST.inside; ctx.fill(P); ctx.clip(P);
    ctx.fillStyle = ST.tongue; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.ellipse(mid[0], mid[1] + depth * 0.95, h * 0.42, depth * 0.38, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = ST.ink; ctx.globalAlpha = 0.55; ctx.lineWidth = lw * 0.45; ctx.stroke(P); ctx.globalAlpha = 1;
  }
  // the line itself (the open mouth's top edge): thicker in the middle, fine toward the corners
  ctx.fillStyle = ST.ink;
  const lc = (t) => lw * (0.45 + 0.65 * Math.sin(Math.PI * t));
  cubicStroke(ctx, Lc, open ? [C1[0], C1[1] - depth * 0.15] : C1, open ? [C2[0], C2[1] - depth * 0.15] : C2, Rc, lc);
  // small rounded corners, turned up with the smile (down when sad)
  const turn = Math.max(-0.5, Math.min(1, (sm + 0.3))) * h * 0.06;
  for (const [c, sgn] of [[Lc, -1], [Rc, 1]]) {
    ctx.beginPath(); ctx.arc(c[0], c[1], lw * 0.55, 0, Math.PI * 2); ctx.fill();
    taper(ctx, [c[0] + sgn * -lw * 0.4, c[1] + lw * 0.1], [c[0] + sgn * lw * 0.4, c[1] - turn * 0.3], [c[0] + sgn * lw * 0.9, c[1] - turn], lw * 0.8, lw * 0.2, lw * 0.7, 0.4, 6);
  }
}
/**
 * The profile mouth: a short line from the lips' edge back into the cheek with a rounded back corner,
 * a mauve upper lip and a rose lower lip bump at the profile. F the front point (at the lips' edge), B the back
 * corner; d +1 facing right. Open: a small wedge with a dark warm inside.
 */
function mouthSide(ctx, Fp, Bp, d, st, ST) {
  const Lm = Math.abs(Fp[0] - Bp[0]), sm = clamp(st.smile, -1, 1.2), mo = clamp(st.mOpen, 0, 1.2), lw = Lm * ST.mouthLine * 0.55;
  const B = [Bp[0], Bp[1] - (sm - 0.25) * 0.14 * Lm], F = Fp, depth = mo > 0.06 ? Lm * (0.1 + mo * 0.3) : 0;
  const at = (t, dy = 0) => [B[0] + (F[0] - B[0]) * t, B[1] + (F[1] - B[1]) * t + dy];
  // lower lip bump and upper lip
  lens(ctx, at(0.3, Lm * 0.04 + depth), at(1.02, Lm * 0.06 + depth), [[at(0.5)[0], at(0.5, Lm * 0.06 + depth)[1]], [at(0.95)[0], at(0.95, Lm * 0.04 + depth)[1]]],
    [[at(1.0)[0], at(1.0, Lm * 0.4 + depth)[1]], [at(0.45)[0], at(0.45, Lm * 0.36 + depth)[1]]], ST.lowLip, 0.62);
  lens(ctx, at(0.35, -Lm * 0.01), at(1.0, -Lm * 0.02), [[at(0.55)[0], at(0.55, -Lm * 0.2)[1]], [at(0.95)[0], at(0.95, -Lm * 0.28)[1]]],
    [[at(0.9)[0], at(0.9, 0)[1]], [at(0.5)[0], at(0.5, 0)[1]]], ST.upLip, 0.5);
  if (depth) {
    const P = new Path2D(); P.moveTo(...B); P.quadraticCurveTo(...at(0.6, -Lm * 0.02), ...at(1.0)); P.lineTo(...at(0.98, depth)); P.quadraticCurveTo(...at(0.55, depth * 1.1), ...B); P.closePath();
    ctx.fillStyle = ST.inside; ctx.fill(P);
  }
  ctx.fillStyle = ST.ink;
  const w = (t) => lw * (1.1 - 0.5 * t);
  cubicStroke(ctx, B, at(0.33, Lm * 0.03), at(0.7, Lm * 0.02), at(0.97), w, 14);
  ctx.beginPath(); ctx.arc(B[0], B[1], lw * 0.65, 0, Math.PI * 2); ctx.fill();
  const turn = Math.max(-0.5, Math.min(1, sm + 0.3)) * Lm * 0.07;
  taper(ctx, [B[0] + d * lw * 0.5, B[1] + lw * 0.1], [B[0] - d * lw * 0.3, B[1] - turn * 0.3], [B[0] - d * lw * 0.8, B[1] - turn], lw * 0.9, lw * 0.2, lw * 0.8, 0.4, 6);
}

/**
 * One eye: the reference's own paint cut into live layers (tools/rama_cut.py -> ST.paintedEyes[key] from makeEye),
 * the shared method with Sita (painteyes.js); fully shut, the traced lid lying along the traced lower lid.
 * Without the cut layers it falls back to the traced vector eye.
 */
function eyeOf(ctx, ST, key, tpl, e, d, st) {
  const PE = ST.paintedEyes && ST.paintedEyes[key];
  const out = tpl === 'side' ? d : e.out * d;
  // profile: the painted eye is open at the front, so the iris may only look forward (a backward glance would
  // show white past the lid); turning the head does the looking back
  if (tpl === 'side' && st.gx && st.gx * d < 0) st = { ...st, gx: 0 };
  if (e.rot) { ctx.save(); ctx.translate(e.c[0], e.c[1]); ctx.rotate(e.rot * Math.PI / 180); ctx.translate(-e.c[0], -e.c[1]); }
  if (PE && st.open >= 0.14) drawPaintedEye(ctx, PE, e.c[0], e.c[1], e.w, d < 0, st, e.sq || 1);
  else {
    ctx.save();
    if (tpl === 'qF') { // the shut far eye stops at the nose-bridge line, as the open one does
      const xb = e.c[0] - out * e.w * 0.3 * (e.sq || 1); ctx.beginPath(); ctx.rect(out > 0 ? xb : xb - e.w * 3, e.c[1] - e.w * 2, e.w * 3, e.w * 4); ctx.clip();
    }
    if (e.sq) { ctx.translate(e.c[0], e.c[1]); ctx.scale(e.sq, 1); ctx.translate(-e.c[0], -e.c[1]); }
    tracedEye(ctx, e.c, e.w, out, TRACE[tpl], PE ? { ...st, open: Math.min(st.open, 0.05) } : st, ST);
    ctx.restore();
  }
  if (e.rot) ctx.restore();
}

/**
 * Paint Rama's features. ctx maps cel pixels to the canvas; F the cel's face marks with F.fit (facefit.py)
 * and F.rama (rama_fit.py: skin clip polygon + eye placement); facing 'front' | 'right' | 'left'.
 */
export function drawRamaFeatures(ctx, F, facing, st0, ST = RAMA_STYLE) {
  const d = facing === 'left' ? -1 : 1, fit = F.fit, R = F.rama;
  // Bhava's face state is in its own units: browInner about -8..8 and browY -7..3 (px on Bhava's small
  // vector head). Map both to -1..1 so a sad or angry brow lifts or drops by a believable amount on the
  // painted face. A lowered lid (sad 0.5, angry 0.72) eases toward open, so a heavy mood still shows the
  // painted eye; a blink still closes it fully.
  const st = { ...st0, browInner: clamp((st0.browInner || 0) / 8, -1, 1), browY: clamp((st0.browY || 0) / 7, -1, 0.5),
    browAsym: clamp((st0.browAsym || 0) / 4, -1, 1), open: st0.open < 1 ? 1 - (1 - Math.max(0, st0.open)) ** 1.5 : st0.open };
  if (!fit || !R) return false;
  ctx.save();
  if (R.skin && R.skin.length > 2) { const c = new Path2D(); c.moveTo(...R.skin[0]); for (const p of R.skin) c.lineTo(...p); c.closePath(); ctx.clip(c); }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const u = F.u || 40, up = (p, k) => [p[0], p[1] + k], by = st.browY * 0.07 * u;
  if (fit.view === 'side') {
    const e = R.eyes[0];
    if (R.brows) browStroke(ctx, R.brows[0].pts, R.brows[0].w, by, -st.browInner * 0.09 * u, ST.brow);
    else { const br = fit.brows[0]; brow(ctx, up(br[0], by - st.browInner * 0.02 * u), up(br[1], by), ST.browT * 2 * fit.eyeW[0] * 1.5, ST.brow); }
    eyeOf(ctx, ST, 'side', 'side', e, d, st);
    if (ST.paintedMouths && R.mouth) { const m = R.mouth; drawPaintedMouth(ctx, ST.paintedMouths.side, m.c[0], m.c[1], m.s, m.rot, d < 0, st); ctx.restore(); return true; }
    const mp = fit.mouthPts, front = mp[mp.length - 1], back = mp[0], k = ST.mouthK * clamp(st.mWidth, 0.7, 1.25);
    mouthSide(ctx, front, [front[0] + (back[0] - front[0]) * k, back[1] + (front[1] - back[1]) * (1 - k)], d, st, ST);
    ctx.restore(); return true;
  }
  R.eyes.forEach((e, i) => {
    const far = e.tpl === 'qF', asym = (i === 0 ? 1 : -1) * st.browAsym * 0.04 * u;
    if (R.brows) browStroke(ctx, R.brows[i].pts, R.brows[i].w, by + asym, -st.browInner * 0.1 * u, ST.brow, R.brows[i].hold);
    else { const br = fit.brows[i]; brow(ctx, up(br[0], by + asym - st.browInner * 0.022 * u), up(br[1], by + asym), ST.browT * 2 * fit.eyeW[0] * (far ? 0.85 : 1), ST.brow); }
    eyeOf(ctx, ST, e.tpl === 'front' ? (i ? 'frontR' : 'front') : e.tpl === 'qN' ? 'qNear' : 'qFar', e.tpl, e, d, st);
  });
  if (ST.paintedMouths && R.mouth) { const m = R.mouth; drawPaintedMouth(ctx, ST.paintedMouths[fit.view === 'front' ? 'front' : 'q'], m.c[0], m.c[1], m.s, m.rot, d < 0, st, m); }
  else { const mp = R.mouthPts || fit.mouthPts, k = ST.mouthK * clamp(st.mWidth, 0.7, 1.3), cx = (mp[0][0] + mp[2][0]) / 2;
    mouthFront(ctx, [cx + (mp[0][0] - cx) * k, mp[0][1]], [cx + (mp[2][0] - cx) * k, mp[2][1]], st, ST); }
  const bl = clamp(st.blush - 0.2, 0, 1) * 0.5;
  if (bl > 0.02) for (const [i, e] of R.eyes.entries()) {
    const cx = e.c[0] + (i ? 0.08 : -0.08) * u, cy = e.c[1] + 0.48 * u, r = 0.3 * u, g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(${ST.blush},${bl})`); g.addColorStop(1, `rgba(${ST.blush},0)`); ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  ctx.restore(); return true;
}
