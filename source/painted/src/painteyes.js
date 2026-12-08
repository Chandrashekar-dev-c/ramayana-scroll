// Sita's eyes, traced from her painted reference faces (tools/cut.py): each eye is the reference's own paint,
// cut into live layers so it can still blink, smile, go wide and look around:
//   upper: the lash line, lashes, crease and lid shading (ink with alpha, the skin taken out)
//   lower: the lower lid line;  ball: the opening's white;  iris: the painted iris
// plus the opening's top and bottom edge per column. The upper lid comes down column by column (its lashes
// and line move with it, the crease above follows a little), the lower lid rises for a smile, and the iris
// moves inside the opening. Coordinates are the reference image's pixels; the fitted eye on a cel
// (fit.eyes[i], fit.eyeW[i]) places them.

// a scratch canvas; older Safari has OffscreenCanvas without a 2D context, so fall back to a plain canvas
const makeCanvas = (w, h) => {
  if (typeof OffscreenCanvas !== 'undefined') { try { const o = new OffscreenCanvas(w, h); if (o.getContext('2d')) return o; } catch (e) { /* use a canvas */ } }
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

/** one eye's trace: meta from sita-eyes.json plus its four images */
export function makeEye(meta, imgs) {
  const xs = meta.top.map((p) => p[0]), lo = Math.min(...xs), hi = Math.max(...xs);
  const T = meta.top.map((p) => p[1]), B = meta.bot.map((p) => p[1]);
  const at = (A) => (x) => { const f = clamp(x, lo, hi) - lo, i = Math.min(Math.floor(f), A.length - 2); return lerp(A[i], A[i + 1], f - i); };
  return { ...meta, imgs, topAt: at(T), botAt: at(B), lo, hi };
}

/**
 * Draw one eye. E: makeEye(); (cx, cy): fitted centre on the cel; w: fitted eye width (with enlargement);
 * mirror: draw it flipped left-right; st: live face state (open, wide, eyeSmile, gx, gy).
 */
export function drawPaintedEye(ctx, E, cx, cy, w, mirror, st, sq = 1) {
  const open = clamp(st.open, 0, 1.25) * (1 + clamp((st.wide ?? 1) - 1, 0, 0.5) * 0.3), smile = clamp(st.eyeSmile || 0, 0, 1);
  const [x0, y0] = E.box, { upper, lower, ball, iris } = E.imgs, s = w / E.w;
  const L = [E.lo, E.botAt(E.lo)], R = [E.hi, E.botAt(E.hi)];
  const lin = (x) => lerp(L[1], R[1], (x - L[0]) / (R[0] - L[0] || 1));
  const shut = (x) => lerp(lin(x), E.botAt(x), 0.72 + 0.2 * smile);
  const xm0 = (E.lo + E.hi) / 2, hw0 = (E.hi - E.lo) / 2 + 1.5, bow0 = (x) => { const u = (x - xm0) / hw0; return Math.max(0, 1 - u * u); };
  const topN = (x) => E.topAt(x) + (shut(xm0) + (E.topAt(xm0) - shut(xm0)) * open - E.topAt(xm0)) * bow0(x);
  const botN = (x) => E.botAt(x) - smile * 0.42 * (E.botAt(xm0) - lin(xm0)) * bow0(x);
  ctx.save();
  ctx.translate(cx, cy); ctx.scale((mirror ? -s : s) * sq, s); ctx.translate(-E.c[0], -E.c[1]);
  // the opening: the painting itself while the eye is at rest; the white and the moving iris otherwise
  const [ix, iy, rx, ry] = E.iris, gx = (st.gx || 0) * rx * 0.5 * (mirror ? -1 : 1), gy = (st.gy || 0) * ry * 0.18;
  const still = Math.abs(gx) + Math.abs(gy) < 0.3 && Math.abs(open - 1) < 0.02 && smile < 0.01;
  const H = upper.height, W = upper.width;
  if (still) { ctx.drawImage(E.imgs.whole, x0, y0); ctx.drawImage(lower, x0, y0); ctx.drawImage(upper, x0, y0); ctx.restore(); return; }
  const gap = Math.max(...E.top.map(([x]) => botN(x) - topN(x)));
  if (open > 0.15 && gap > 1.2) {
    const P = new Path2D(); P.moveTo(E.lo, (topN(E.lo) + botN(E.lo)) / 2);
    for (let x = E.lo; x <= E.hi; x += 0.5) P.lineTo(x, topN(x));
    P.lineTo(E.hi + 0.5, (topN(E.hi) + botN(E.hi)) / 2);
    for (let x = E.hi; x >= E.lo; x -= 0.5) P.lineTo(x, botN(x));
    P.closePath();
    ctx.save(); ctx.clip(P);
    if (Math.abs(gx) + Math.abs(gy) < 0.3 && open <= 1.02) ctx.drawImage(E.imgs.whole, x0, y0);
    else {
      ctx.fillStyle = E.sclera; ctx.fill(P); ctx.drawImage(ball, x0, y0);
      // the iris's hidden top (under the lid), so it never shows a gap when the eye looks down or opens wide
      ctx.fillStyle = E.irisDark; ctx.beginPath(); ctx.ellipse(ix + gx, iy + gy, rx * 0.97, ry * 0.97, 0, Math.PI, 2 * Math.PI); ctx.fill();
      ctx.drawImage(iris, x0 + gx, y0 + gy);
    }
    if (open < 0.98) { // the lid's shade on the eyeball
      const tY = Math.min(...E.top.map(([x]) => topN(x))), g = ctx.createLinearGradient(0, tY, 0, tY + 5);
      g.addColorStop(0, 'rgba(120,70,50,.35)'); g.addColorStop(1, 'rgba(120,70,50,0)'); ctx.fillStyle = g; ctx.fill(P);
    }
    ctx.restore();
  }
  // the lids, re-laid into a scratch canvas at the reference's size, then drawn in one go
  const pad = 20, S = E._scratch || (E._scratch = makeCanvas(W, H + pad * 2)), g = S.getContext('2d');
  g.clearRect(0, 0, S.width, S.height);
  // a smooth bow: deepest mid-eye, nothing at the corners, so the painted strokes bend and never tear
  const xm = (E.lo + E.hi) / 2, hw = (E.hi - E.lo) / 2 + 1.5, bow = (X, D) => { const u = (X - xm) / hw; return D * Math.max(0, 1 - u * u); };
  const Dl = -smile * 0.42 * (E.botAt(xm) - lin(xm));
  if (Math.abs(Dl) > 0.05) for (let x = 0; x < W; x++) g.drawImage(lower, x, 0, 1, H, x, pad + bow(x0 + x + 0.5, Dl), 1, H);
  else g.drawImage(lower, 0, pad);
  const Du = topN(xm) - E.topAt(xm);
  if (Math.abs(Du) > 0.05) for (let x = 0; x < W; x++) g.drawImage(upper, x, 0, 1, H, x, pad + bow(x0 + x + 0.5, Du), 1, H);
  else g.drawImage(upper, 0, pad);
  ctx.drawImage(S, x0, y0 - pad);
  ctx.restore();
}

/** points that must stay on the skin (opening and lash line ends), in the reference's pixels */
export function eyeKeepPoints(E) {
  const every = (a) => a.filter((_, i) => i % 3 === 0 || i === a.length - 1);
  return [...every(E.top).map(([x, y]) => [x, y - 3]), ...every(E.bot), [E.hi + 1, E.topAt(E.hi)], [E.lo - 1, E.topAt(E.lo)], [E.iris[0] + E.iris[2] + 1, E.iris[1]], [E.iris[0] - E.iris[2] - 1, E.iris[1]]];
}

/**
 * Keep the eye on the skin (style guide rule 2): as fitted; else enlarged toward the nose; else less enlarged;
 * else slid toward the nose. Returns { dx (cel px, + = toward +x), k (scale) }.
 */
export function paintedEyeFit(ctx, skin, E, cx, cy, w, mirror, nose, k0, sq = 1) {
  const m = ctx.getTransform(), pts = eyeKeepPoints(E), s = w / E.w, sg = (mirror ? -1 : 1) * sq;
  const ok = (dx, k) => pts.every(([x, y]) => { const q = m.transformPoint({ x: cx + dx + sg * (x - E.c[0]) * s * k, y: cy + (y - E.c[1]) * s * k }); return ctx.isPointInPath(skin, q.x, q.y); });
  // the largest size first (down to the unenlarged eye), then the smallest slide either way (nose side first)
  for (let k = 1; k >= 1 / k0 - 1e-6; k -= 0.02)
    for (let d = 0; d <= 8; d += 0.5) for (const sgn of [nose, -nose]) if (ok(sgn * d, k)) return { dx: sgn * d, k };
  for (let k = 1 / k0; k >= 0.75; k -= 0.03) for (let d = 0; d <= 10; d += 0.5) for (const sgn of [nose, -nose]) if (ok(sgn * d, k)) return { dx: sgn * d, k };
  return { dx: nose * 10, k: 1 / k0 };
}
