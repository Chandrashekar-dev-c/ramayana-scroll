// Eyes traced from a character's painted reference faces, drawn live (blink, eye-smile, wide, gaze).
// Each trace is in the reference image's pixels, around the reference eye's centre (c) and width (w) that
// tools/facefit.py also uses, so the fitted eye on a cel (fit.eyes[i], fit.eyeW[i]) places it directly.
// x runs toward the outer corner (front, 3/4) or toward the face's front (side), so one trace serves
// both eyes and both facings.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

/** Sita, traced from pieces/sita/{front,three-quarter,side}/sita-*-face-ref-head-painted-face.png */
const SITA_RAW = {
  // front: her right eye (screen left, outer corner at the left); the other eye is its mirror
  front: {
    c: [287.5, 207.5], w: 50, out: -1,
    top: [[264, 205], [268, 200], [274, 196], [281, 193.5], [290, 192.5], [299, 193.5], [306, 197], [311, 203], [313.5, 210]],
    bot: [[313.5, 210], [311, 215], [305, 219], [296, 221], [286, 221], [277, 219], [270, 214.5], [264, 205]],
    band: { from: 0, to: 8, t: [3, 3.8, 4.2, 4.3, 4.1, 3.6, 3, 2.2, 1.4], wing: [[255.5, 199.6, 1], [259.5, 199.4, 2.2]], tail: [[315, 213.5, 0.8]] },
    low: [[266, 210.5, 0.4], [272, 217.5, 1.2], [282, 222, 1.5], [292, 223, 1.5], [302, 221.2, 1.3], [309, 217.5, 1], [313.5, 213.5, 0.4]],
    iris: [289.5, 207, 13.5, 14], pupil: [290, 205.5, 7.5, 8], catch: [[286.2, 201.8, 3], [294.5, 212.5, 1.2]],
    fan: { x: [257, 288], n: 5, a: [-4, -50], len: [8.5, 6], bend: 0.4 },
    crease: [[264, 191, 0.4], [272, 186.5, 1], [283, 184, 1.2], [295, 183.5, 1.2], [306, 185.5, 1], [313, 190, 0.4]],
  },
  // 3/4 near eye (screen left, outer corner at the left)
  qNear: {
    c: [315, 207.5], w: 52, out: -1,
    top: [[295, 206], [299, 202], [305, 198.5], [312, 196], [320, 195], [329, 195.5], [335, 199], [339, 205], [341, 212]],
    bot: [[341, 212], [338, 216.5], [331, 219.5], [321, 221], [311, 220.5], [303, 217.5], [298, 212.5], [295, 206]],
    band: { from: 0, to: 8, t: [3.2, 4.2, 4.8, 5, 5, 4.6, 3.8, 2.8, 1.6], wing: [[280.5, 203.2, 1], [287, 202, 2.6]], tail: [[342.5, 215.5, 0.8]] },
    low: [[297, 211.5, 0.4], [303, 218.5, 1.2], [312, 222.5, 1.5], [322, 223, 1.5], [332, 221, 1.3], [339, 217, 0.4]],
    iris: [323, 206.5, 14, 14.5], pupil: [323.5, 205, 8, 8.5], catch: [[316.8, 202.6, 3.1], [329, 212.5, 1.2]],
    fan: { x: [282, 306], n: 5, a: [-2, -46], len: [9, 6.5], bend: 0.4 },
    crease: [[296, 193, 0.4], [304, 189, 1], [315, 186, 1.2], [327, 185.5, 1.2], [337, 188.5, 1], [342, 194, 0.4]],
  },
  // 3/4 far eye (screen right, outer corner at the right)
  qFar: {
    c: [397.5, 207.5], w: 40, out: 1,
    top: [[385, 212], [386.5, 205], [390, 199], [396, 195.5], [403, 194.5], [409, 196], [413.5, 200.5], [416, 207], [416.5, 211]],
    bot: [[416.5, 211], [414.5, 215.5], [410, 218.5], [402, 220], [394, 219.5], [388.5, 216.5], [385, 212]],
    band: { from: 7, to: 0, t: [3, 3.8, 4, 4, 3.8, 3.4, 2.6, 1.6], wing: [[422.5, 201, 0.8], [419.5, 203, 2.2]], tail: [[384, 214, 0.6]] },
    low: [[386.5, 215, 0.4], [392, 220, 1.2], [400, 222.2, 1.5], [408, 221.2, 1.3], [414, 217.5, 1], [417.5, 212.5, 0.4]],
    iris: [400.5, 206, 12.5, 13], pupil: [401, 204.5, 7, 7.5], catch: [[394.6, 202.2, 2.7], [405.5, 211.5, 1]],
    fan: { x: [421, 411], n: 4, a: [-4, -45], len: [5.5, 4.5], bend: 0.35 },
    crease: [[384, 196, 0.4], [389, 190, 1], [397, 187, 1.2], [406, 186.5, 1.2], [414, 188.5, 1], [419.5, 193, 0.4]],
  },
  // profile, facing right: the eye is a wedge open toward the front, the iris an upright ellipse at its front
  side: {
    c: [392.5, 210], w: 34, out: 1,
    top: [[370, 206], [375, 203], [381, 199.5], [387, 197.5], [392, 196.5], [397, 196.5], [400, 198], [401, 204], [400, 212], [398, 219]],
    bot: [[398, 219], [391, 217.5], [383, 213.5], [376, 209], [370, 206]],
    band: { from: 0, to: 6, t: [2.6, 3.4, 4, 4.3, 4.3, 3.8, 2.6], wing: [[361.5, 204.8, 1], [366, 204.2, 2]], tail: [[402.5, 196, 1.4], [404, 197.5, 0.6]] },
    low: [[369, 207, 0.4], [376, 211.5, 1.1], [384, 216, 1.3], [392, 219.6, 1.3], [398.5, 221, 1.6], [401, 220.5, 0.6]],
    iris: [395.5, 208, 5.5, 11.2], pupil: [396.5, 206.5, 3, 7], catch: [[393.8, 202, 2], [397.6, 214, 0.8]],
    fan: { x: [402.5, 388], n: 5, a: [-18, -70], len: [8, 6.5], bend: 0.35 },
    crease: [[367, 199, 0.4], [374, 194, 1], [383, 189.5, 1.2], [392, 187, 1.1], [398, 186.5, 0.4]],
  },
};

/** normalise a raw trace: points become [x toward the outer corner (or the front), y down] in eye widths */
function norm(R) {
  // the lash line: its lower edge IS the opening's top edge (no skin gap, no overflow), from the outer
  // corner's wing to the inner corner's tail; t is its painted thickness at each top point
  const B = R.band, idx = [];
  for (let i = B.from; B.from <= B.to ? i <= B.to : i >= B.to; i += B.from <= B.to ? 1 : -1) idx.push(i);
  const lid = [...B.wing, ...idx.map((i, j) => [R.top[i][0], R.top[i][1] - B.t[j] / 2 + 0.6, B.t[j]]), ...B.tail];
  R = { ...R, lid };
  // the lashes: a fan of curved hairs rooted on the lash line's upper edge, from the outer end (x[0]) inward,
  // swept outward (angle a[0], degrees from 'outward', negative = up) turning upright (a[1]) further in
  const lidTop = R.lid.map(([x, y, t]) => [x, y - t / 2 + 0.4]);
  const lashes = [];
  for (let i = 0; i < R.fan.n; i++) {
    const k = i / (R.fan.n - 1), x = lerp(R.fan.x[0], R.fan.x[1], k), y = yAt(lidTop, x);
    const ang = (lerp(R.fan.a[0], R.fan.a[1], k) * Math.PI) / 180, L = lerp(R.fan.len[0], R.fan.len[1], k);
    const dir = [Math.cos(ang) * R.out, Math.sin(ang)], tip = [x + dir[0] * L, y + dir[1] * L];
    // bend: the hair curls outward and up, so its middle sits lower/outward than the straight chord
    const mid = [x + dir[0] * L * 0.5 + R.out * L * R.fan.bend * 0.3, y + dir[1] * L * 0.5 + L * R.fan.bend * 0.35];
    lashes.push([[x, y, 0, 1.9 - 0.4 * k], mid, tip]);
  }
  R.lashes = lashes;
  // the lower lid: a thin line on its outer two thirds only, fading out toward the inner corner
  {
    const xs2 = R.low.map((p) => (p[0] - R.c[0]) * R.out), a = Math.min(...xs2), b = Math.max(...xs2), cut = a + (b - a) / 3;
    const keep = R.low.filter((p, i) => xs2[i] >= cut - 0.01);
    const inner = keep.reduce((m, p) => ((p[0] - R.c[0]) * R.out < (m[0] - R.c[0]) * R.out ? p : m));
    R = { ...R, low: keep.map((p) => (p === inner ? [p[0], p[1], 0.2] : p)) };
  }
  const P = ([x, y, ...r]) => [((x - R.c[0]) * R.out) / R.w, (y - R.c[1]) / R.w, ...r.map((v) => v / R.w)];
  const E = ([x, y, rx, ry]) => [((x - R.c[0]) * R.out) / R.w, (y - R.c[1]) / R.w, rx / R.w, ry / R.w];
  return {
    top: R.top.map(P), bot: R.bot.map(P), lid: R.lid.map(P), low: R.low.map(P), crease: R.crease.map(P),
    iris: E(R.iris), pupil: E(R.pupil), catch: R.catch.map(P), lashes: R.lashes.map((l) => l.map(P)),
  };
}
export const EYE_TRACES = {
  sita: { front: norm(SITA_RAW.front), qNear: norm(SITA_RAW.qNear), qFar: norm(SITA_RAW.qFar), side: norm(SITA_RAW.side) },
};

/** y of a polyline (sorted or not) at x, by its nearest segment spanning x */
function yAt(pts, x) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    if ((x - x0) * (x - x1) <= 0 && x0 !== x1) return lerp(y0, y1, (x - x0) / (x1 - x0));
  }
  const s = [...pts].sort((a, b) => a[0] - b[0]);
  return x < s[0][0] ? s[0][1] : s[s.length - 1][1];
}
/** a smooth path through points (Catmull-Rom as quadratic midpoints) */
function smooth(ctx, pts, move = true) {
  if (move) ctx.moveTo(pts[0][0], pts[0][1]); else ctx.lineTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
}
/** a filled ribbon along [x, y, width] points: the traced ink line, its width varying along it */
function ribbon(ctx, pts) {
  const L = [], R = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, h = p[2] / 2;
    L.push([p[0] - (dy / l) * h, p[1] + (dx / l) * h]); R.push([p[0] + (dy / l) * h, p[1] - (dx / l) * h]);
  });
  ctx.beginPath(); smooth(ctx, L); smooth(ctx, R.reverse(), false); ctx.closePath(); ctx.fill();
}
/** a lash: a curved hair from its root to its tip, tapering to nothing */
function lash(ctx, [r, m, t], w) {
  const n = [-(t[1] - r[1]), t[0] - r[0]], l = Math.hypot(...n) || 1, k = (w / 2) / l;
  ctx.beginPath(); ctx.moveTo(r[0] + n[0] * k, r[1] + n[1] * k); ctx.quadraticCurveTo(m[0] + n[0] * k * 0.5, m[1] + n[1] * k * 0.5, t[0], t[1]);
  ctx.quadraticCurveTo(m[0] - n[0] * k * 0.5, m[1] - n[1] * k * 0.5, r[0] - n[0] * k, r[1] - n[1] * k); ctx.closePath(); ctx.fill();
}

export const EYE_COLOURS = {
  sita: {
    ink: '#2a1a14', lower: 'rgba(92,52,36,.6)', crease: 'rgba(150,88,58,.4)', shadow: '118,62,40',
    sclera: '#f8ede2', scleraShade: 'rgba(150,96,70,.32)', catch: '#fbf7f0',
    irisRing: '#3a1a0b', irisTop: '#3d1d0c', irisMid: '#7a421d', irisLow: '#b8743e', pupil: '#24100a',
  },
};

/**
 * Draw one traced eye.
 *  T: a normalised trace; (cx, cy): the fitted eye centre on the cel; w: the fitted eye width (scaled);
 *  sx: +1 if the trace's outer corner (or the profile's front) points to +x on the cel, else -1;
 *  st: the live face state (open, wide, eyeSmile, gx, gy); C: colours.
 */
export function drawTracedEye(ctx, T, cx, cy, w, sx, st, C) {
  const open = clamp(st.open, 0, 1.25), smile = clamp(st.eyeSmile || 0, 0, 1), wide = clamp((st.wide ?? 1) - 1, 0, 0.5);
  // where the upper lid lands when shut: a soft arc a little above the lower lid (lower still when smiling)
  const corners = [T.bot[0], T.bot[T.bot.length - 1]];
  const shut = (x) => { const lin = lerp(corners[0][1], corners[1][1], (x - corners[0][0]) / (corners[1][0] - corners[0][0] || 1)); return lerp(lin, yAt(T.bot, x), 0.72 + 0.2 * smile); };
  const o = open * (1 + wide * 0.25);
  // the lower lid rises with an eye-smile (cheeks pushing up)
  const lowLift = (x) => -smile * 0.42 * (yAt(T.bot, x) - lerp(corners[0][1], corners[1][1], (x - corners[0][0]) / (corners[1][0] - corners[0][0] || 1)));
  const U = (p) => [p[0], shut(p[0]) + (p[1] - shut(p[0])) * o, ...p.slice(2)];
  const D = (p) => [p[0], p[1] + lowLift(p[0]), ...p.slice(2)];
  const X = (p) => [cx + sx * p[0] * w, cy + p[1] * w, ...p.slice(2).map((v) => v * w)];
  const up = (pts) => pts.map((p) => X(U(p))), dn = (pts) => pts.map((p) => X(D(p)));
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const topP = up(T.top), botP = dn(T.bot);
  // how open the opening still is: shut once the upper edge meets the lower one
  const gap = T.top.reduce((m, p) => Math.max(m, yAt(T.bot, p[0]) + lowLift(p[0]) - U(p)[1]), 0) * w;
  if (open > 0.12 && gap > w * 0.035) {
    const P = new Path2D(); smooth(P, topP); smooth(P, botP.slice(1), false); P.closePath();
    ctx.save(); ctx.clip(P);
    ctx.fillStyle = C.sclera; ctx.fill(P);
    const [ix, iy, rx, ry] = T.iris, gx = (st.gx || 0) * rx * 0.55, gy = (st.gy || 0) * ry * 0.18;
    const I = X([ix + gx, iy + gy]), irx = rx * w, iry = ry * w;
    const g = ctx.createLinearGradient(0, I[1] - iry, 0, I[1] + iry);
    g.addColorStop(0, C.irisTop); g.addColorStop(0.5, C.irisMid); g.addColorStop(0.92, C.irisLow);
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(I[0], I[1], irx, iry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = C.irisRing; ctx.lineWidth = Math.max(0.7, irx * 0.13); ctx.stroke();
    const [px, py, prx, pry] = T.pupil, Pp = X([px + gx, py + gy]);
    ctx.fillStyle = C.pupil; ctx.beginPath(); ctx.ellipse(Pp[0], Pp[1], prx * w, pry * w, 0, 0, Math.PI * 2); ctx.fill();
    // a warm glow low in the iris, as painted
    const gl = ctx.createRadialGradient(I[0], I[1] + iry * 0.55, 0, I[0], I[1] + iry * 0.55, irx * 0.8);
    gl.addColorStop(0, 'rgba(230,160,90,.45)'); gl.addColorStop(1, 'rgba(230,160,90,0)'); ctx.fillStyle = gl; ctx.fillRect(I[0] - irx, I[1], irx * 2, iry);
    // the lid's shade on the top of the eyeball
    const tY = Math.min(...topP.map((p) => p[1])), sh = ctx.createLinearGradient(0, tY, 0, tY + w * 0.16);
    sh.addColorStop(0, C.scleraShade); sh.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = sh; ctx.fill(P);
    ctx.fillStyle = C.catch;
    for (const [i, c] of T.catch.entries()) { const Q = X([c[0] + gx, c[1] + gy]); ctx.globalAlpha = i ? 0.7 : 1; ctx.beginPath(); ctx.arc(Q[0], Q[1], c[2] * w, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1; ctx.restore();
  }
  // the lower lid line, the crease, the lash line and the lashes, all in the painting's ink
  ctx.globalAlpha = clamp(open * 3, 0.25, 1); ctx.fillStyle = C.lower; ribbon(ctx, dn(T.low)); ctx.globalAlpha = 1;
  // the crease stays put as the lid comes down (only a touch of follow-through)
  ctx.fillStyle = C.crease; ribbon(ctx, T.crease.map((p) => X([p[0], lerp(U(p)[1], p[1], 0.75), p[2]])));
  const thin = 0.55 + 0.45 * clamp(open, 0, 1);
  ctx.fillStyle = C.ink; ribbon(ctx, up(T.lid).map((p) => [p[0], p[1], p[2] * thin]));
  for (const l of T.lashes) lash(ctx, up(l), w * l[0][3]);
  ctx.restore();
}

/**
 * Keep a traced eye on the skin (style guide rule 2): if any of its ink (lash line ends, lash tips, lower lid,
 * crease) or a margin past its outer corner falls outside the skin outline, slide it toward the nose, then,
 * if that is not enough, make it a little smaller. Returns { dx, k }: shift in eye widths along the trace's
 * x (inward for front/3/4, forward for a profile) and a scale. skin: Path2D in cel pixels; ctx: the transform.
 */
export function eyeFit(ctx, skin, T, cx, cy, w, sx, profile, k0 = 1) {
  const m = ctx.getTransform(), dir = profile ? 1 : -1;
  // what must stay on the skin: the opening, the lower lid, the crease and the lash line over the opening
  // (the wing's tip and the lash tips may be trimmed by the clip)
  const xs = T.top.map((p) => p[0]), lo = Math.min(...xs) - 0.02, hi = Math.max(...xs) + 0.02;
  const pts = [...T.lid.filter((p) => p[0] >= lo && p[0] <= hi).map((p) => [p[0], p[1] - p[2] / 2]), ...T.low, ...T.crease, ...T.top, ...T.bot];
  const far = T.top.reduce((a, p) => (dir * p[0] < dir * a[0] ? p : a)); // the opening's corner away from the nose
  pts.push([far[0] - dir * 0.05, far[1]]);
  const ok = (dx, k) => pts.every((p) => { const q = m.transformPoint({ x: cx + sx * (p[0] * k + dx) * w, y: cy + p[1] * k * w }); return ctx.isPointInPath(skin, q.x, q.y); });
  // 1: as fitted. 2: enlarged toward the nose (the far corner stays where the reference puts it).
  // 3: less enlargement. 4: slide toward the nose.
  if (ok(0, 1)) return { dx: 0, k: 1 };
  const g = dir * -far[0] * (1 - 1 / k0); // shift that keeps the far corner where the unscaled eye has it
  if (ok(g, 1)) return { dx: g, k: 1 };
  for (let k = 0.98; k >= 1 / k0 - 1e-6; k -= 0.02) { const gk = dir * -far[0] * (k - 1 / k0); if (ok(gk, k)) return { dx: gk, k }; }
  for (let dx = 0.02; dx <= 0.3001; dx += 0.02) if (ok(dir * dx, 1 / k0)) return { dx: dir * dx, k: 1 / k0 };
  return { dx: dir * 0.3, k: 1 / k0 };
}
