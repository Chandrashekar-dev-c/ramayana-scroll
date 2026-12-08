// A mouth cut straight from the painted reference face (tools/rama_mouth_cut.py): the painting's own ink line
// and lip watercolour in two layers split at the line, so it can still smile, frown and talk.
//   smile > 0 lifts the corners (the line and both lips bend together), smile < 0 drops them;
//   mOpen parts the lips: the lower lip drops (most in the middle, nothing at the corners) and the gap shows the
//   warm dark inside; mWidth narrows or widens it about its middle.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// a scratch canvas; older Safari has OffscreenCanvas without a 2D context, so fall back to a plain canvas
const makeCanvas = (w, h) => {
  if (typeof OffscreenCanvas !== 'undefined') { try { const o = new OffscreenCanvas(w, h); if (o.getContext('2d')) return o; } catch (e) { /* use a canvas */ } }
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
};

/** imgs: { upper, lower } loaded images; meta: rama-mouth.json entry */
export function makeMouth(imgs, meta) {
  const [x0, y0, x1, y1] = meta.box, [c0, c1] = meta.corners;
  return { ...meta, imgs, x0, y0, W: x1 - x0, H: y1 - y0, xl: Math.min(c0[0], c1[0]), xr: Math.max(c0[0], c1[0]),
    lineAt: (x) => meta.line[clamp(Math.round(x - x0), 0, meta.line.length - 1)] };
}

/**
 * Draw mouth M with its anchor at (cx, cy) in the current (cel) space, scaled s (reference px to cel px),
 * turned rot degrees, mirrored if the head faces the other way. st: { smile, mOpen, mWidth }.
 */
export function drawPaintedMouth(ctx, M, cx, cy, s, rot, mirror, st, opt = {}) {
  const sqFar = opt.sqFar ?? 1, vs = opt.vs ?? 1;
  // a bowed head (vs < 1) sees the mouth from above: its curve flattens toward a gentle arch and the lower lip
  // shows less
  const pitch = clamp(1 - vs, 0, 0.5);
  const sm = clamp(st.smile ?? 0, -1, 1.2), open = clamp(st.mOpen ?? 0, 0, 1.2), wk = clamp(st.mWidth ?? 1, 0.7, 1.3) * (1 + 0.09 * clamp(sm - 0.25, 0, 1));
  const { upper, lower } = M.imgs, { x0, y0, W, H } = M;
  const xm = (M.xl + M.xr) / 2, hw = (M.xr - M.xl) / 2;
  // a profile mouth bends and opens about its front end (the lips), a front/3/4 one about its middle
  const pivot = M.anchor[0] > xm + hw * 0.5 ? M.anchor[0] : xm;
  const u = (x) => clamp((x - xm) / hw, -1.2, 1.2);
  // ref px: corners up for a smile; a frown drops them well past flat (the painted line already turns up ~5 px)
  const bend0 = (x) => sm >= 0 ? -sm * 8 * u(x) ** 2 + sm * 1.4 : -sm * 15 * u(x) ** 2 + sm * 1.4;
  const bend = (x) => bend0(x) + pitch * 12 * u(x) ** 2;
  const prof = M.anchor[0] > xm + hw * 0.5, xEnd = prof ? M.xr - 3 : M.xr - 1;
  // a fuller lower lip in a smile, swelling in the middle
  const full = (x) => (1 + 0.22 * clamp(sm - 0.3, 0, 1) * Math.max(0, 1 - u(x) ** 2)) * (1 - pitch * 1.2);
  // the painted corner curls turn up: they fade out as the mouth turns down
  const curl = (x) => Math.abs(u(x)) > (prof ? 0.6 : 0.985) && sm < 0 ? clamp(1 + sm * 1.4, 0, 1) : 1;
  const gap = (x) => open * 7.5 * Math.max(0, 1 - u(x) ** 2) ** 1.7; // ref px: the lower lip's drop
  // everything is laid into a scratch canvas at the reference's own pixels first (no seams), then drawn in two
  // halves: the near half as is, the far half squeezed across by sqFar (a head turned further than the reference)
  const pad = 14, Sc = M._scratch || (M._scratch = makeCanvas(W, H + pad * 2)), g = Sc.getContext('2d');
  g.clearRect(0, 0, Sc.width, Sc.height);
  g.save(); g.translate(-x0, pad - y0);
  // the inside first, so the lips' paint sits over its edges
  if (open > 0.02) {
    const P = new Path2D(); let first = true;
    for (let x = M.xl + 1; x <= xEnd; x += 0.5) { const y = M.lineAt(x) + bend(x) + 0.6; first ? P.moveTo(x, y) : P.lineTo(x, y); first = false; }
    for (let x = xEnd; x >= M.xl + 1; x -= 0.5) P.lineTo(x, M.lineAt(x) + bend(x) + 2.2 + gap(x) * 1.0);
    P.closePath();
    const [r, gg, b] = M.inside; g.fillStyle = `rgb(${r},${gg},${b})`; g.fill(P);
    if (open > 0.35) { // a hint of tongue at the bottom of a wide-open mouth
      g.save(); g.clip(P); g.fillStyle = 'rgba(170,90,100,.6)';
      const ty = M.lineAt(xm) + bend(xm) + gap(xm); g.beginPath(); g.ellipse(xm, ty + 1, hw * 0.45, gap(xm) * 0.45, 0, 0, Math.PI * 2); g.fill(); g.restore();
    }
  }
  g.restore();
  // the two layers, a 1 px column at a time, each column moved by the bend (and the lower one by the gap)
  for (let i = 0; i < W; i++) {
    const x = x0 + i + 0.5, b = bend(x), k = full(x), Ly = M.lineAt(x) - y0;
    g.globalAlpha = curl(x);
    g.drawImage(upper, i, 0, 1, H, i, pad + b, 1, H);
    g.drawImage(lower, i, 0, 1, H, i, pad + b + gap(x) + Ly * (1 - k), 1, H * k);
  }
  g.globalAlpha = 1;
  ctx.save();
  ctx.translate(cx, cy); if (rot) ctx.rotate(rot * Math.PI / 180);
  ctx.scale((mirror ? -s : s) * wk, s * vs); ctx.translate(-pivot, -M.anchor[1]);
  let out = Sc;
  if (sqFar < 0.999) { // the far half squeezed, column by whole column into a second scratch (no seams)
    const split = Math.round(clamp(pivot, x0, x0 + W) - x0), S2 = M._scratch2 || (M._scratch2 = makeCanvas(W, Sc.height)), h = S2.getContext('2d');
    h.clearRect(0, 0, S2.width, S2.height); h.drawImage(Sc, 0, 0, split, Sc.height, 0, 0, split, Sc.height);
    const n = Math.round((W - split) * sqFar);
    for (let j = 0; j < n; j++) h.drawImage(Sc, split + j / sqFar, 0, 1 / sqFar, Sc.height, split + j, 0, 1, Sc.height);
    out = S2;
  }
  ctx.drawImage(out, x0, y0 - pad);
  ctx.restore();
}
