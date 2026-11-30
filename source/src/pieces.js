// The slice's own watercolour pieces, painted once into the place (they cost nothing per frame).
// Every piece here takes absolute world coordinates (flat: true), because the level's physics uses the
// very same numbers: what you see is what you stand on.
import { definePiece, defineBackdrop, paint } from 'bhava/bhava-world.js';
const { wash, blob, line, darken, mix, gauss, pick } = paint;

const bark = '#5a4330', barkDark = '#3a2a1e';

/** a fallen log, lying across the path: { x0, x1, y (top), r } */
definePiece('fs-log', {
  layer: 'back', flat: true,
  paint(g, it, c) {
    const r = it.r ?? 22, y = it.y + r, x0 = it.x0, x1 = it.x1, R = c.rnd, col = it.color ?? '#6a5038';
    const pts = [];
    for (let i = 0; i <= 10; i++) pts.push({ x: x0 + (x1 - x0) * (i / 10), y: y - r + Math.sin(i * 1.7) * 1.5, v: 0.03 });
    for (let i = 10; i >= 0; i--) pts.push({ x: x0 + (x1 - x0) * (i / 10), y: y + r * 0.9, v: 0.03 });
    wash(g, pts, col, R, { layers: 12, alpha: 0.1, under: 0.75, v: 0.03, baseDepth: 1.5 });
    wash(g, pts.map((p) => ({ ...p, y: p.y + r * 0.45 })), darken(col, 0.7), R, { layers: 6, alpha: 0.08, edge: false, v: 0.03 });
    for (let i = 0; i < (x1 - x0) / 9; i++) { const x = x0 + R() * (x1 - x0), yy = y - r * 0.6 + R() * r * 1.2; line(g, x, yy, x + 10 + R() * 18, yy + gauss(R) * 2, darken(col, 0.55), 1, 0.45); }
    // the cut end: rings
    wash(g, blob(x1, y + 1, r * 0.55, r * 0.95, 12, 0.15), '#c8a070', R, { layers: 8, alpha: 0.12, under: 0.6 });
    for (let k = 1; k < 4; k++) { g.globalAlpha = 0.35; g.strokeStyle = '#7a5a38'; g.lineWidth = 0.9; g.beginPath(); g.ellipse(x1, y + 1, r * 0.55 * k / 4, r * 0.95 * k / 4, 0, 0, 7); g.stroke(); }
    g.globalAlpha = 1;
    // moss on top
    for (let i = 0; i < (x1 - x0) / 26; i++) { const x = x0 + R() * (x1 - x0); wash(g, blob(x, y - r + 2, 10 + R() * 10, 4 + R() * 3, 8, 0.4), pick(R, ['#6a7a3a', '#7e8a48', '#5a6a32']), R, { layers: 5, alpha: 0.12, edge: false }); }
  },
});

/** a stepping stone in water: { x, w, y (top), wy (water surface) } */
definePiece('fs-stone', {
  layer: 'back', flat: true,
  paint(g, it, c) {
    const R = c.rnd, w = it.w ?? 60, x = it.x, y = it.y, bot = (it.wy ?? y + 20) + 26, col = it.color ?? '#7d7a70';
    const pts = [];
    for (let i = 0; i <= 12; i++) { const a = Math.PI + (i / 12) * Math.PI; pts.push({ x: x + Math.cos(a) * (w / 2 + 8), y: y + 12 + Math.sin(a) * 12 * (0.8 + 0.2 * Math.abs(Math.cos(a))), v: 0.05 }); }
    pts.push({ x: x + w / 2 + 12, y: bot, v: 0.05 }, { x: x - w / 2 - 12, y: bot, v: 0.05 });
    wash(g, pts, col, R, { layers: 12, alpha: 0.1, under: 0.8, v: 0.05, baseDepth: 1.5 });
    wash(g, blob(x - w * 0.12, y + 6, w * 0.3, 4, 8, 0.3), mix(col, '#ffffff', 0.35), R, { layers: 5, alpha: 0.1, edge: false });
    wash(g, blob(x + w * 0.15, bot - 8, w * 0.42, 8, 8, 0.3), darken(col, 0.7), R, { layers: 5, alpha: 0.1, edge: false });
  },
});

/** a rocky step or ledge, flat on top: { x0, x1, y (top), bottom } */
definePiece('fs-rock', {
  layer: 'back', flat: true,
  paint(g, it, c) {
    const R = c.rnd, x0 = it.x0, x1 = it.x1, y = it.y, bot = it.bottom ?? y + 200, col = it.color ?? '#6e6a5e';
    const pts = [{ x: x0 + 6, y: bot, v: 0.04 }, { x: x0 - 4, y: y + (bot - y) * 0.55, v: 0.12 }, { x: x0 - 2, y: y + 18, v: 0.1 }, { x: x0 + 12, y: y + 1, v: 0.06 }];
    for (let i = 1; i < 6; i++) pts.push({ x: x0 + 12 + (x1 - x0 - 24) * (i / 6), y: y + gauss(R) * 1.2, v: 0.03 });
    pts.push({ x: x1 - 12, y: y + 1, v: 0.06 }, { x: x1 + 2, y: y + 18, v: 0.1 }, { x: x1 + 4, y: y + (bot - y) * 0.55, v: 0.12 }, { x: x1 - 6, y: bot, v: 0.04 });
    wash(g, pts, col, R, { layers: 14, alpha: 0.12, under: 1, v: 0.04, baseDepth: 1.5 });
    wash(g, pts.map((p) => ({ ...p, y: Math.min(p.y, y + 10) + (p.y > y + 30 ? 0 : 0) })).slice(2, -2).concat([{ x: x1 - 8, y: y + 26, v: 0.1 }, { x: x0 + 8, y: y + 26, v: 0.1 }]), mix(col, '#e8e0c8', 0.25), R, { layers: 6, alpha: 0.1, edge: false });
    for (let i = 0; i < (x1 - x0) * (bot - y) / 1400; i++) {
      const x = x0 + 8 + R() * (x1 - x0 - 16), yy = y + 14 + R() * (bot - y - 20);
      line(g, x, yy, x + 6 + R() * 16, yy + gauss(R) * 4, darken(col, 0.6), 1, 0.4);
    }
    wash(g, pts.map((p) => ({ ...p, x: p.x + (p.x < (x0 + x1) / 2 ? 6 : -6), y: Math.max(p.y, y + (bot - y) * 0.55) })), darken(col, 0.78), R, { layers: 6, alpha: 0.08, edge: false });
    // moss and grass on the lip
    for (let i = 0; i < (x1 - x0) / 7; i++) { const x = x0 + 8 + R() * (x1 - x0 - 16), l = 4 + R() * 9; line(g, x, y + 2, x + gauss(R) * 3, y - l, R() < 0.5 ? '#5a6a30' : '#7e8a48', 1, 0.7); }
  },
});

/** a cliff face over a terrain rise: { x, y0 (top), y1 (foot), w, dir (1: wall faces left) } */
definePiece('fs-cliff', {
  layer: 'back', flat: true,
  paint(g, it, c) {
    const R = c.rnd, d = it.dir ?? 1, x = it.x, w = it.w ?? 70, y0 = it.y0, y1 = it.y1, col = it.color ?? '#6f6b5f';
    g.save(); if (d < 0) { g.translate(2 * x, 0); g.scale(-1, 1); }
    const pts = [{ x: x - 8, y: y1 + 20, v: 0.03 }];
    for (let i = 0; i <= 10; i++) pts.push({ x: x - 6 + gauss(R) * 4 + Math.sin(i * 1.3) * 5 + (i === 10 ? 10 : 0), y: y1 - (y1 - y0) * (i / 10), v: 0.08 });
    pts.push({ x: x + w, y: y0 - 2, v: 0.05 }, { x: x + w, y: y1 + 20, v: 0.03 });
    wash(g, pts, col, R, { layers: 14, alpha: 0.12, under: 1, v: 0.05 });
    for (let i = 0; i < (y1 - y0) / 9; i++) { const yy = y0 + 6 + R() * (y1 - y0 - 10), xx = x - 4 + R() * w * 0.8; line(g, xx, yy, xx + 8 + R() * 20, yy + gauss(R) * 3, darken(col, 0.58), 1.1, 0.45); }
    wash(g, pts.map((p) => ({ ...p, x: p.x + w * 0.45 })), darken(col, 0.82), R, { layers: 5, alpha: 0.08, edge: false });
    for (let i = 0; i < 6; i++) { const yy = y0 + 4 + R() * 10; line(g, x + R() * w, yy, x + R() * w + gauss(R) * 3, yy - 6 - R() * 10, '#5a6a30', 1.1, 0.7); }
    g.restore();
  },
});

/** a giant old tree you can climb: { x, y (ground), h, w, branches: [{ x0, x1, y, side }] } */
definePiece('fs-giant', {
  // a sway sprite: it may reach above the top of the painted layers, and its crown moves in the wind
  layer: 'sway', flat: true,
  size: (it) => { const b = giantBox(it); return { w: b.x1 - b.x0, h: b.y1 - b.y0, ox: it.x - b.x0, oy: 522 - b.y0 }; },
  paint(g, it, c) {
    g.translate(-it.x, -522);
    const R = c.rnd, x = it.x, y = it.y, h = it.h ?? 520, w = it.w ?? 46, top = y - h;
    // canopy behind the trunk
    const fol = it.foliage ?? ['#2f4a2a', '#3e5e32', '#4a6630', '#35502c'];
    for (let i = 0; i < 34; i++) {
      const a = R() * Math.PI * 2, rr = Math.sqrt(R()), rx = h * 0.5, ry = h * 0.2, r = h * (0.06 + R() * 0.06);
      wash(g, blob(x + Math.cos(a) * rx * rr, top + 40 + Math.sin(a) * ry * rr, r * 1.3, r, 10, 0.45), pick(R, fol), R, { layers: 10, alpha: 0.08 });
    }
    // trunk with root flare
    const pts = [];
    for (let i = 0; i <= 10; i++) { const f = i / 10; pts.push({ x: x - w * (1 - f * 0.35) - (f < 0.12 ? (0.12 - f) * 260 : 0), y: y + 6 - (h - 20) * f, v: 0.03 }); }
    for (let i = 10; i >= 0; i--) { const f = i / 10; pts.push({ x: x + w * (1 - f * 0.35) + (f < 0.12 ? (0.12 - f) * 260 : 0), y: y + 6 - (h - 20) * f, v: 0.03 }); }
    wash(g, pts, bark, R, { layers: 14, alpha: 0.1, under: 0.8, v: 0.03, baseDepth: 2 });
    wash(g, pts.map((p) => ({ ...p, x: x + (p.x - x) * 0.45 + w * 0.4 })), barkDark, R, { layers: 6, alpha: 0.08, edge: false, v: 0.03 });
    for (let i = 0; i < h / 7; i++) { const yy = y - R() * (h - 30), xx = x + gauss(R) * w * 0.35; line(g, xx, yy, xx + gauss(R) * 3, yy - 14 - R() * 22, darken(bark, 0.55), 1.2, 0.45); }
    // knots and climbing holds (the eye reads where hands can go)
    for (let yy = y - 70; yy > top + 60; yy -= 46) { const xx = x + (R() - 0.5) * w * 0.6; wash(g, blob(xx, yy, 5, 3.5, 8, 0.3), barkDark, R, { layers: 4, alpha: 0.2, edge: false }); }
    for (const b of it.branches || []) PIECES_branch(g, b, R);
    // front foliage over the branch roots
    for (let i = 0; i < 10; i++) { const a = R() * Math.PI, r = h * (0.05 + R() * 0.04); wash(g, blob(x + Math.cos(a) * h * 0.35, top + 20 + Math.sin(a) * 30, r * 1.2, r, 10, 0.45), pick(R, fol), R, { layers: 8, alpha: 0.09 }); }
  },
});
function giantBox(it) {
  const h = it.h ?? 520, x = it.x, top = it.y - h;
  let x0 = x - h * 0.62, x1 = x + h * 0.62;
  for (const b of it.branches || []) { x0 = Math.min(x0, b.x0 - 40, b.x1 - 40); x1 = Math.max(x1, b.x0 + 40, b.x1 + 40); }
  return { x0, x1, y0: top - h * 0.28, y1: it.y + 40 };
}
function PIECES_branch(g, b, R) {
  const { x0, x1, y } = b, t = b.t ?? 16, dir = x1 > x0 ? 1 : -1;
  const pts = [{ x: x0, y: y - t * 0.2, v: 0.02 }, { x: x0 + (x1 - x0) * 0.5, y: y - 2, v: 0.03 }, { x: x1, y: y + 2, v: 0.04 }, { x: x1 + dir * 4, y: y + t * 0.35, v: 0.04 }, { x: x0 + (x1 - x0) * 0.5, y: y + t * 0.7, v: 0.03 }, { x: x0, y: y + t * 1.5, v: 0.02 }];
  wash(g, pts, bark, R, { layers: 12, alpha: 0.1, under: 0.8, v: 0.02, baseDepth: 1 });
  wash(g, pts.map((p) => ({ ...p, y: p.y + t * 0.4 })), barkDark, R, { layers: 5, alpha: 0.08, edge: false });
  for (let i = 0; i < 4; i++) { const x = x0 + (x1 - x0) * (0.3 + R() * 0.7); wash(g, blob(x, y + t + 8 + R() * 6, 16 + R() * 10, 8 + R() * 4, 9, 0.45), pick(R, ['#3e5e32', '#4f6e34', '#5d6a30']), R, { layers: 6, alpha: 0.1 }); }
}
/** a thick branch on its own (from the edge of the frame or a tree behind): { x0, x1, y, t } */
definePiece('fs-branch', { layer: 'back', flat: true, paint(g, it, c) { PIECES_branch(g, it, c.rnd); } });

/** a hanging vine: { x, y0 (top), y1 (bottom) } */
definePiece('fs-vine', {
  layer: 'sway', flat: true,
  size: (it) => ({ w: 60, h: it.y1 - it.y0 + 30, ox: 30, oy: 522 - it.y0 + 10 }),
  paint(g, it, c) {
    g.translate(-it.x, -522);
    const R = c.rnd, { x, y0, y1 } = it, col = '#4a5a2a';
    for (let s = 0; s < 2; s++) {
      g.globalAlpha = 0.85; g.strokeStyle = s ? darken(col, 0.8) : col; g.lineWidth = s ? 2 : 3.2; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x + s * 3, y0);
      for (let yy = y0; yy <= y1; yy += 20) g.lineTo(x + s * 3 + Math.sin(yy * 0.03 + s) * 4, yy);
      g.stroke();
    }
    g.globalAlpha = 1;
    for (let yy = y0 + 10; yy < y1; yy += 14 + R() * 12) {
      const sd = R() < 0.5 ? -1 : 1, lx = x + Math.sin(yy * 0.03) * 4;
      wash(g, [{ x: lx, y: yy, v: 0.05 }, { x: lx + sd * 10, y: yy - 6, v: 0.1 }, { x: lx + sd * 16, y: yy + 2, v: 0.05 }, { x: lx + sd * 8, y: yy + 5, v: 0.1 }], pick(R, ['#5a7a34', '#6a8a3e', '#4a6a2e']), R, { layers: 4, alpha: 0.2, edge: false });
    }
  },
});

/** a thorn bush: { x, y (ground), s } */
definePiece('fs-thorn', {
  layer: 'back', flat: true,
  paint(g, it, c) {
    const R = c.rnd, x = it.x, y = it.y, s = it.s ?? 1;
    for (let i = 0; i < 6; i++) { const r = (16 + R() * 14) * s; wash(g, blob(x + gauss(R) * 26 * s, y - 8 - r * 0.6, r * 1.3, r, 10, 0.5), pick(R, ['#3a4a26', '#4a5a2c', '#2e3e22']), R, { layers: 9, alpha: 0.1 }); }
    for (let i = 0; i < 22; i++) { const a = -Math.PI * R(), L = (20 + R() * 34) * s, bx = x + gauss(R) * 18 * s, by = y - 10; line(g, bx, by, bx + Math.cos(a) * L, by + Math.sin(a) * L, '#3a2a1e', 1, 0.7, bx + Math.cos(a) * L * 0.5 + 6, by + Math.sin(a) * L * 0.5); }
  },
});

/** ferns, painted in the front layer (in front of Rama): { x, y, s } */
definePiece('fs-fern', {
  layer: 'front', flat: true,
  paint(g, it, c) {
    const R = c.rnd, x = it.x, y = it.y, s = it.s ?? 1, col = it.color ?? '#3e5a2c';
    for (let f = 0; f < 5; f++) {
      const a = -Math.PI / 2 + (f - 2) * 0.42 + gauss(R) * 0.08, L = (60 + R() * 40) * s;
      const ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L * 0.9;
      for (let k = 1; k < 9; k++) {
        const t = k / 9, px = x + (ex - x) * t + Math.sin(t * 3) * 6 * s, py = y + (ey - y) * t + t * t * 18 * s, lw = (1 - t) * 14 * s + 3;
        for (const sd of [-1, 1]) wash(g, [{ x: px, y: py, v: 0.05 }, { x: px + sd * lw * 0.9 + Math.cos(a) * 4, y: py - lw * 0.35, v: 0.1 }, { x: px + Math.cos(a) * 7, y: py + Math.sin(a) * 7, v: 0.05 }], f % 2 ? col : darken(col, 0.82), R, { layers: 3, alpha: 0.28, edge: false, baseDepth: 1, layerDepth: 1 });
      }
    }
  },
});

/** a far forest wall for the background: tall dark trunks and canopy, one parallax layer */
defineBackdrop('fs-treeline', (g, b, { bw, H, GY, top, col, r }) => {
  const dark = darken(col, 0.85);
  const end = b.endCam != null ? b.endCam * b.parallax + 900 : Infinity;
  for (let x = -20; x < bw + 40; x += 26 + r() * 40) {
    if (x > end + 260 || (x > end && r() < (x - end) / 260)) continue;
    const th = (b.height ?? 300) * (0.65 + r() * 0.45), w = 5 + r() * 7;
    wash(g, [{ x: x - w, y: H + 80, v: 0.02 }, { x: x - w * 0.6, y: GY - th, v: 0.02 }, { x: x + w * 0.6, y: GY - th, v: 0.02 }, { x: x + w, y: H + 80, v: 0.02 }], dark, r, { layers: 5, alpha: 0.12, edge: false, under: 0.4 });
    for (let k = 0; k < 4; k++) { const rr = 20 + r() * 30; wash(g, blob(x + gauss(r) * 30, GY - th + gauss(r) * 20, rr * 1.3, rr, 9, 0.45), k % 2 ? col : dark, r, { layers: 5, alpha: 0.1, edge: false }); }
  }
  const ex = Math.min(bw + 40, end + 120);
  wash(g, [{ x: -40, y: GY - (b.height ?? 300) * 0.35, v: 0.05 }, { x: ex, y: GY - (b.height ?? 300) * 0.3, v: 0.1 }, { x: ex, y: H + 80, v: 0.1 }, { x: -40, y: H + 80, v: 0.02 }], col, r, { layers: 8, alpha: 0.1, under: 0.6, edge: false });
});

/** the dark of a ravine below the mist: { x0, x1, y } */
definePiece('fs-chasm', {
  layer: 'back', flat: true,
  paint(g, it) {
    const gr = g.createLinearGradient(0, it.y, 0, it.y + 210);
    gr.addColorStop(0, 'rgba(30,34,38,0)'); gr.addColorStop(0.2, 'rgba(24,28,30,.55)'); gr.addColorStop(0.5, 'rgba(12,14,16,.92)'); gr.addColorStop(1, 'rgba(10,12,14,.96)');
    g.fillStyle = gr; g.fillRect(it.x0 + 30, it.y, it.x1 - it.x0 - 60, 520);
    for (const [a, b] of [[it.x0, it.x0 + 30], [it.x1, it.x1 - 30]]) { const gx = g.createLinearGradient(a, 0, b, 0); gx.addColorStop(0, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(0,0,0,1)'); g.save(); g.fillStyle = gr; g.globalAlpha = 1; g.beginPath(); g.rect(Math.min(a, b), it.y, 30, 520); g.clip(); for (let k = 0; k < 6; k++) { g.globalAlpha = (k + 1) / 7; g.fillRect(Math.min(a, b) + (a < b ? k * 5 : 25 - k * 5), it.y, 5, 520); } g.restore(); }
  },
});

/** the face of a plateau: strata, cracks, shade toward the foot, moss and grass on the lip: { x0, x1, y, bottom } */
definePiece('fs-face', {
  layer: 'back', flat: true,
  paint(g, it, c) {
    const R = c.rnd, { x0, x1, y } = it, bot = it.bottom ?? 700;
    const sh = g.createLinearGradient(0, y, 0, bot);
    sh.addColorStop(0, 'rgba(40,30,20,0)'); sh.addColorStop(0.6, 'rgba(40,30,20,.22)'); sh.addColorStop(1, 'rgba(30,22,14,.5)');
    g.fillStyle = sh; g.fillRect(x0, y + 8, x1 - x0, bot - y);
    for (let yy = y + 26; yy < bot; yy += 22 + R() * 26) {
      let x = x0 + R() * 30; g.globalAlpha = 0.35; g.strokeStyle = '#4e4636'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(x, yy);
      while (x < x1 - 10) { x += 20 + R() * 40; g.lineTo(Math.min(x, x1 - 6), yy + gauss(R) * 3); }
      g.stroke();
    }
    g.globalAlpha = 1;
    for (let i = 0; i < (x1 - x0) / 40; i++) { const x = x0 + R() * (x1 - x0), yy = y + 30 + R() * (bot - y - 60); line(g, x, yy, x + gauss(R) * 6, yy + 20 + R() * 30, '#4a4232', 1.2, 0.45); }
    for (let i = 0; i < (x1 - x0) / 18; i++) { const x = x0 + R() * (x1 - x0); wash(g, blob(x, y + 3, 8 + R() * 10, 4 + R() * 3, 8, 0.4), pick(R, ['#5a6a30', '#6a7a3a', '#4a5a2a']), R, { layers: 4, alpha: 0.18, edge: false }); }
    for (let i = 0; i < (x1 - x0) / 110; i++) { const x = x0 + 20 + R() * (x1 - x0 - 40), L = 30 + R() * 70; for (let k = 0; k < 2; k++) { g.globalAlpha = 0.7; g.strokeStyle = '#4a5a2a'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x + k * 4, y + 4); g.quadraticCurveTo(x + k * 4 + 6, y + L * 0.5, x + k * 4 - 2, y + L); g.stroke(); } }
    g.globalAlpha = 1;
  },
});

/** a forest valley seen from above, far below a cliff, for the view at the end: { start } (camera x where it begins) */
defineBackdrop('fs-valley', (g, b, { bw, H, GY, col, r }) => {
  const x0 = (b.start ?? 0) * b.parallax + 500, top = GY - (b.height ?? 60);
  const cols = [col, darken(col, 0.85), mix(col, '#ffffff', 0.12)];
  for (let row = 0; row < 4; row++) {
    for (let x = x0 - 80 + row * 30; x < bw + 60; x += 30 + r() * 40) {
      const y = top + row * 46 + gauss(r) * 8, rr = 26 + r() * 22 + row * 6;
      wash(g, blob(x, y, rr * 1.25, rr * 0.8, 9, 0.45), pick(r, cols), r, { layers: 5, alpha: 0.12, edge: false, under: 0.5 });
    }
  }
  wash(g, [{ x: x0 - 60, y: top + 150, v: 0.1 }, { x: bw + 60, y: top + 150, v: 0.05 }, { x: bw + 60, y: H + 80, v: 0.02 }, { x: x0 - 60, y: H + 80, v: 0.02 }], darken(col, 0.8), r, { layers: 6, alpha: 0.12, under: 0.8, edge: false });
  // morning haze lying in the valley
  const hz = g.createLinearGradient(0, top - 40, 0, top + 120);
  hz.addColorStop(0, 'rgba(240,236,226,0)'); hz.addColorStop(0.5, 'rgba(240,236,226,.35)'); hz.addColorStop(1, 'rgba(240,236,226,0)');
  g.fillStyle = hz; g.fillRect(x0 - 100, top - 40, bw - x0 + 200, 160);
});
