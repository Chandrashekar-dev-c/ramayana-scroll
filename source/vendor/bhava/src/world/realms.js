// Bhava World: more worlds and more life. Underwater and celestial realms (their own light, sky and
// effects), new backdrops (seabed, kelp, cloud banks, sky palaces), new pieces (coral, seaweed, shells,
// lotus, pots, a well, a cart, a market stall, a chest, cloud pillars) and living things that move
// each frame without baking (fish, bubbles, jellyfish, butterflies, birds, fireflies, petals, sparkles).
//
//   definePlace('my-reef', { realm: 'underwater', palette: 'ocean', life: [{ type: 'fish', count: 12 }], items: [...] });
//   defineRealm('dream', { sky(r, g, look) {...}, draw(r, look) {...} });   // your own
//   defineLife('lanterns', { draw(g, it, T, r) {...} });
//   world.place.life.push({ type: 'butterflies', count: 6, x0: 0.2, x1: 0.5 });   // add life at any time
//
// Everything here is data in the registries, so the default places look exactly as before.
import { definePalette, definePiece, definePlace } from './registry.js';
import { gauss, pick, mix, darken, blob, wash, flat, line, rgba, mulberry } from './paint.js';

/* ───────────── registries ───────────── */
/** Realms: a place's own sky decoration (behind everything) and effects (over the scene). */
export const REALMS = {};
export function defineRealm(name, def) { REALMS[name] = def; return def; }
/** Backdrops: new kinds of far background layer, painted once. paint(g, b, ctx) with ctx = { bw, H, GY, top, col, r, P } */
export const BACKDROPS = {};
export function defineBackdrop(type, paint) { BACKDROPS[type] = paint; }
/** Life: things drawn fresh each frame in world units. draw(g, item, T, renderer); item gets a seeded state once. */
export const LIFE = {};
export function defineLife(type, def) { LIFE[type] = def; return def; }

/* ───────────── palettes ───────────── */
definePalette('ocean', {
  ground: '#c8b88a', sand: '#d8c89a', rock: '#6f8a8a', dirt: '#a8987a', grass: '#5f8a6a', water: '#2a6a8a',
  hillFar: '#2f6f86', hillMid: '#3d7f8a', meadow: '#4f8a80', wood: '#5a4a3a', stone: '#8aa0a0',
  coral: ['#e8735a', '#f2a07a', '#d8507a', '#f2c46a', '#b8609a'], weed: ['#3f7a4a', '#5a8f4a', '#2f6a5a'],
  foliage: ['#3f7a4a', '#5a8f4a', '#2f6a5a'], flowers: ['#f2a07a', '#f2c46a', '#ffffff'],
}, 'coast');
definePalette('heaven', {
  ground: '#fff4e6', cloud: '#fffaf2', snow: '#fffaf2', sand: '#fff0d8', grass: '#f4e8d0', rock: '#e8dcc8', dirt: '#f0e2c8',
  wall: '#fff2dc', wallDark: '#e8c890', trim: '#d9a43a', gold: '#e8b84a', stone: '#fff2e0', cloth: '#e86a8a', cloth2: '#f2a03a',
  hillFar: '#f2d8e8', hillMid: '#f8e4ec', meadow: '#fff0f0', water: '#9ad0e8',
  foliage: ['#8ac87a', '#a8d88a', '#6ab87a'], flowers: ['#ffc8d8', '#fff2a8', '#ffffff', '#e8b0f0'],
}, 'palace');
definePalette('cosmos', {
  ground: '#8a84a8', rock: '#7c7698', dirt: '#948eb0', sand: '#a49ec0', snow: '#dcd8f0', grass: '#8a84a8', moon: '#9c96b8',
  hillFar: '#2e2a58', hillMid: '#46406e', meadow: '#5e5884', stone: '#b0aacb', gold: '#f2d27a', wood: '#4a4466',
  foliage: ['#6a5a9a', '#8a7ab8'], flowers: ['#e8d8ff', '#ffe8a8', '#a8e8ff'],
}, 'mountain');

/* ───────────── backdrops ───────────── */
defineBackdrop('seabed', (g, b, { bw, H, top, col, r }) => {
  const pts = [];
  for (let x = -40; x <= bw + 40; x += 50) pts.push({ x, y: top + Math.sin(x * 0.006 + (b.phase || 0)) * 26 + gauss(r) * 5, v: 0.3 });
  pts.push({ x: bw + 60, y: H + 120, v: 0.04 }, { x: -60, y: H + 120, v: 0.04 });
  wash(g, pts, col, r, { alpha: 0.05, under: 0.55, layers: 12 });
  // rocks and coral heads on the far seabed
  for (let k = 0; k < bw / 120; k++) {
    const x = r() * bw, y = top + 10 + r() * 30, s = 10 + r() * 22;
    wash(g, blob(x, y, s * 1.4, s, 8, 0.4), darken(col, 0.85), r, { layers: 6, alpha: 0.09, edge: false });
  }
});
defineBackdrop('kelp', (g, b, { bw, H, GY, top, col, r }) => {
  // tall strands rising from the bottom, faded by distance
  for (let k = 0; k < bw / (b.gap ?? 70); k++) {
    const x = r() * bw, h = (b.height ?? 260) * (0.5 + r() * 0.6), y0 = GY + 40;
    g.globalAlpha = 0.55; g.strokeStyle = col; g.lineWidth = 4 + r() * 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y0);
    for (let t = 1; t <= 8; t++) g.lineTo(x + Math.sin(t * 0.9 + k) * 12, y0 - (h * t) / 8);
    g.stroke();
    for (let t = 1; t < 8; t++) { const yy = y0 - (h * t) / 8, xx = x + Math.sin(t * 0.9 + k) * 12; wash(g, blob(xx + (t % 2 ? 9 : -9), yy, 9, 4, 6, 0.3), col, r, { layers: 3, alpha: 0.12, edge: false }); }
  }
  g.globalAlpha = 1;
});
defineBackdrop('cloudbank', (g, b, { bw, H, top, col, r }) => {
  // a floor of piled clouds: rounded tops, lit from above
  for (let x = -60; x < bw + 60; x += 40 + r() * 50) {
    const rr = 40 + r() * 60, y = top + r() * 30;
    wash(g, blob(x, y + rr * 0.4, rr * 1.4, rr, 12, 0.18), col, r, { layers: 6, alpha: 0.16, under: 0.7, edge: false });
    wash(g, blob(x - rr * 0.2, y + rr * 0.1, rr * 0.8, rr * 0.45, 10, 0.2), mix(col, '#ffffff', 0.6), r, { layers: 4, alpha: 0.12, edge: false });
  }
  g.fillStyle = col; g.globalAlpha = 0.9; g.fillRect(-60, top + 70, bw + 120, H + 120 - top); g.globalAlpha = 1;
});
defineBackdrop('palaces', (g, b, { bw, top, col, r, P }) => {
  // far sky palaces: domes and spires on clouds, softened by distance
  for (let x = 120 + r() * 200; x < bw; x += 380 + r() * 420) {
    const w = 90 + r() * 90, h = 70 + r() * 80, base = top + 40 + r() * 40;
    g.globalAlpha = 0.75; g.fillStyle = col;
    g.fillRect(x - w / 2, base - h, w, h);
    g.beginPath(); g.arc(x, base - h, w * 0.32, Math.PI, 0); g.fill();
    for (const s of [-1, 1]) { g.fillRect(x + s * w * 0.55 - 8, base - h * 1.2, 16, h * 1.2); g.beginPath(); g.moveTo(x + s * w * 0.55 - 10, base - h * 1.2); g.lineTo(x + s * w * 0.55, base - h * 1.2 - 34); g.lineTo(x + s * w * 0.55 + 10, base - h * 1.2); g.fill(); }
    g.fillStyle = P.gold || '#e8b84a'; g.globalAlpha = 0.5;
    g.beginPath(); g.moveTo(x - 3, base - h - w * 0.32); g.lineTo(x, base - h - w * 0.32 - 22); g.lineTo(x + 3, base - h - w * 0.32); g.fill();
    g.globalAlpha = 1;
    wash(g, blob(x, base + 6, w * 1.1, 26, 10, 0.25), '#ffffff', r, { layers: 5, alpha: 0.18, edge: false });
  }
});
defineBackdrop('temples', (g, b, { bw, top, col, r, P }) => {
  // far golden temples (curved shikhara towers) standing on cloud islands, lit from the left
  const gold = P.gold || '#e8b84a', lit = mix(col, '#fffaf0', 0.55), shade = darken(col, 0.86);
  const tower = (x, base, w, h) => {
    const pts = [];
    for (let t = 0; t <= 1.0001; t += 0.1) pts.push({ x: x - (w / 2) * (1 - Math.pow(t, 1.7)) - 0.5, y: base - h * t, v: 0.01 });
    for (let t = 1; t >= -0.0001; t -= 0.1) pts.push({ x: x + (w / 2) * (1 - Math.pow(t, 1.7)) + 0.5, y: base - h * t, v: 0.01 });
    flat(g, pts, col, r);
    g.save(); g.beginPath(); g.rect(x, base - h - 4, w, h + 8); g.clip(); flat(g, pts, shade, r); g.restore();
    g.globalAlpha = 0.7;
    for (let t = 0.12; t < 0.95; t += 0.11) { const hw = (w / 2) * (1 - Math.pow(t, 1.7)); line(g, x - hw, base - h * t, x + hw, base - h * t, darken(col, 0.78), 1.2, 0.8); }
    line(g, x - w * 0.28, base - 4, x - w * 0.04, base - h * 0.9, lit, 2, 0.6);
    g.globalAlpha = 1;
    g.fillStyle = gold; g.beginPath(); g.ellipse(x, base - h - 3, w * 0.14, 5, 0, 0, 7); g.fill();
    g.beginPath(); g.moveTo(x - 4, base - h - 6); g.quadraticCurveTo(x - 6, base - h - 16, x, base - h - 24); g.quadraticCurveTo(x + 6, base - h - 16, x + 4, base - h - 6); g.fill();
  };
  for (let x = 140 + r() * 160; x < bw; x += 420 + r() * 380) {
    const s = 0.8 + r() * 0.5, base = top + 70 + r() * 40, w = 110 * s, h = 190 * s;
    // cloud island under it
    wash(g, blob(x, base + 12, w * 1.5, 34 * s, 12, 0.25), mix(col, '#ffffff', 0.7), r, { layers: 7, alpha: 0.2, under: 0.8, edge: false });
    // plinth and hall
    flat(g, [{ x: x - w * 0.9, y: base - 18 * s, v: 0.01 }, { x: x + w * 0.9, y: base - 18 * s, v: 0.01 }, { x: x + w * 0.95, y: base, v: 0.01 }, { x: x - w * 0.95, y: base, v: 0.01 }], lit, r);
    line(g, x - w * 0.9, base - 18 * s, x + w * 0.9, base - 18 * s, gold, 2.5, 0.9);
    tower(x - w * 0.62, base - 18 * s, w * 0.42, h * 0.42); tower(x + w * 0.62, base - 18 * s, w * 0.42, h * 0.42);
    tower(x, base - 18 * s, w * 0.7, h);
    wash(g, blob(x - w * 0.6, base + 4, w * 0.8, 18 * s, 10, 0.3), '#ffffff', r, { layers: 5, alpha: 0.2, edge: false });
    wash(g, blob(x + w * 0.7, base + 8, w * 0.7, 14 * s, 10, 0.3), '#ffffff', r, { layers: 5, alpha: 0.18, edge: false });
  }
});
defineBackdrop('reef', (g, b, { bw, GY, top, col, r }) => {
  // far rock stacks and arches on the seabed, with a lighter rim where the light falls
  for (let x = 80 + r() * 200; x < bw; x += 300 + r() * 320) {
    const w = 220 + r() * 160, h = (b.height ?? 200) * (0.55 + r() * 0.45), base = GY + 30;
    const pts = [];
    for (let t = 0; t <= 12; t++) { const a = Math.PI * (t / 12); pts.push({ x: x - Math.cos(a) * w / 2 + gauss(r) * 6, y: base - Math.pow(Math.sin(a), 0.6) * h * (0.85 + 0.15 * Math.sin(a * 4 + x)), v: 0.12 }); }
    wash(g, pts, col, r, { layers: 9, alpha: 0.13, under: 0.75 });
    if (r() < 0.6) { // an arch opening
      g.save(); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 0.85;
      g.beginPath(); g.ellipse(x + gauss(r) * w * 0.08, base, w * 0.17, h * 0.5, 0, Math.PI, 0); g.fill(); g.restore();
    }
    g.globalAlpha = 0.35; g.strokeStyle = mix(col, '#d8f4ff', 0.5); g.lineWidth = 3; g.beginPath();
    for (let t = 2; t <= 6; t++) { const a = Math.PI * (t / 12); const px = x - Math.cos(a) * w / 2, py = base - Math.pow(Math.sin(a), 0.6) * h * (0.85 + 0.15 * Math.sin(a * 4 + x)); t === 2 ? g.moveTo(px, py) : g.lineTo(px, py); }
    g.stroke(); g.globalAlpha = 1;
  }
});
defineBackdrop('nebula', (g, b, { bw, GY, r }) => {
  // the deep sky, painted once: a night gradient, the Milky Way across it, nebula clouds in watercolour, star dust
  const gr = g.createLinearGradient(0, 0, 0, GY);
  gr.addColorStop(0, b.top ?? '#0b0a24'); gr.addColorStop(0.6, b.mid ?? '#1c1846'); gr.addColorStop(1, b.low ?? '#3a2e5e');
  g.fillStyle = gr; g.fillRect(-60, -80, bw + 120, GY + 160);
  const band = (t) => [t * bw, GY * (0.85 - t * 0.7)];
  for (let k = 0; k < 26; k++) {               // the Milky Way: a soft diagonal river of light
    const t = k / 25, [x, y] = band(t), rr = 70 + r() * 90;
    wash(g, blob(x + gauss(r) * 30, y + gauss(r) * 30, rr * 1.6, rr * 0.7, 12, 0.35), pick(r, ['#3a3a7a', '#4a3a80', '#2f4a7a']), r, { layers: 5, alpha: 0.07, edge: false });
  }
  for (const [cx, cy, rr, cols] of b.clouds ?? [[0.22, 0.3, 170, ['#7a3a8a', '#a8508a', '#5a3a9a']], [0.72, 0.22, 210, ['#2a6a9a', '#3a8aa8', '#4a5aa8']], [0.5, 0.5, 130, ['#a85a7a', '#c8786a']]]) {
    for (let k = 0; k < 9; k++) wash(g, blob(cx * bw + gauss(r) * rr * 0.6, cy * GY + gauss(r) * rr * 0.35, rr * (0.5 + r() * 0.6), rr * (0.3 + r() * 0.3), 12, 0.45), pick(r, cols), r, { layers: 5, alpha: 0.06, edge: false });
  }
  for (let k = 0; k < bw * GY / 900; k++) {    // star dust, thicker along the band
    const t = r(), [bx, by] = band(t), near = r() < 0.6;
    const x = near ? bx + gauss(r) * 90 : r() * bw, y = near ? by + gauss(r) * 70 : r() * GY;
    g.globalAlpha = 0.25 + r() * 0.6; g.fillStyle = pick(r, ['#ffffff', '#dfe6ff', '#fff1d0', '#e8d8ff']);
    g.fillRect(x, y, 0.8 + r() * 1.2, 0.8 + r() * 1.2);
  }
  g.globalAlpha = 1;
});
defineBackdrop('planets', (g, b, { bw, GY, r }) => {
  // b.list: [{ x: 0..1, y: 0..1 of the sky, r, color, bands, ring }]; or a hero planet and a small moon
  const list = b.list ?? [{ x: 0.68, y: 0.3, r: 110, color: '#d8925a', bands: '#f2c48a', ring: true }, { x: 0.2, y: 0.18, r: 26, color: '#9ab8e0' }, { x: 0.08, y: 0.5, r: 13, color: '#e8d8b0' }];
  for (const P of list) {
    const x = P.x * bw, y = P.y * GY, R = P.r, col = P.color, tilt = P.tilt ?? -0.28;
    const ring = (front) => { g.save(); g.translate(x, y); g.rotate(tilt); g.beginPath(); g.ellipse(0, 0, R * 1.9, R * 0.42, 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2);
      g.strokeStyle = rgba(mix(col, '#ffffff', 0.55), 0.75); g.lineWidth = R * 0.12; g.stroke(); g.strokeStyle = rgba(mix(col, '#ffffff', 0.3), 0.45); g.lineWidth = R * 0.05; g.beginPath(); g.ellipse(0, 0, R * 1.6, R * 0.34, 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2); g.stroke(); g.restore(); };
    if (P.ring) ring(false);
    // a soft glow round it
    const halo = g.createRadialGradient(x, y, R * 0.9, x, y, R * 1.6); halo.addColorStop(0, rgba(mix(col, '#ffffff', 0.3), 0.25)); halo.addColorStop(1, rgba(col, 0));
    g.fillStyle = halo; g.beginPath(); g.arc(x, y, R * 1.6, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(x, y, R, 0, 7); g.clip();
    g.fillStyle = col; g.fillRect(x - R, y - R, R * 2, R * 2);
    if (P.bands !== false) for (let k = 0; k < 7; k++) {   // watercolour bands
      const yy = y - R + (k + 0.5) * (R * 2 / 7) + gauss(r) * R * 0.04;
      wash(g, [{ x: x - R * 1.2, y: yy - R * 0.08, v: 0.2 }, { x: x + R * 1.2, y: yy - R * 0.06, v: 0.2 }, { x: x + R * 1.2, y: yy + R * 0.08, v: 0.2 }, { x: x - R * 1.2, y: yy + R * 0.07, v: 0.2 }], k % 2 ? (P.bands || mix(col, '#ffffff', 0.35)) : darken(col, 0.85), r, { layers: 4, alpha: 0.18, edge: false });
    }
    for (let k = 0; k < (P.craters ?? (R < 40 ? 5 : 0)); k++) { g.fillStyle = rgba(darken(col, 0.75), 0.5); g.beginPath(); g.arc(x + gauss(r) * R * 0.4, y + gauss(r) * R * 0.4, R * (0.08 + r() * 0.12), 0, 7); g.fill(); }
    const sh = g.createRadialGradient(x - R * 0.45, y - R * 0.45, R * 0.2, x - R * 0.2, y - R * 0.2, R * 1.45);   // lit from the upper left
    sh.addColorStop(0, 'rgba(255,255,255,0.22)'); sh.addColorStop(0.55, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(8,6,30,0.75)');
    g.fillStyle = sh; g.fillRect(x - R, y - R, R * 2, R * 2);
    g.restore();
    g.strokeStyle = rgba(mix(col, '#ffffff', 0.6), 0.5); g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, R - 0.5, Math.PI * 0.9, Math.PI * 1.6); g.stroke();
    if (P.ring) ring(true);
  }
});

/* ───────────── pieces ───────────── */
definePiece('coral', {
  layer: 'back',
  paint(g, it, c) {
    const x = c.X(it.x), s = (it.s ?? 1) * c.S, cols = c.P.coral || ['#e8735a', '#f2a07a', '#d8507a'];
    const col = it.color ?? pick(c.rnd, cols);
    const branch = (x0, y0, a, len, w, d) => {
      const x1 = x0 + Math.sin(a) * len, y1 = y0 - Math.cos(a) * len;
      line(g, x0, y0, x1, y1, col, w, 0.95);
      if (d > 0) { branch(x1, y1, a - 0.35 - c.rnd() * 0.3, len * 0.72, w * 0.7, d - 1); branch(x1, y1, a + 0.35 + c.rnd() * 0.3, len * 0.72, w * 0.7, d - 1); }
      else { g.fillStyle = mix(col, '#ffffff', 0.35); g.beginPath(); g.arc(x1, y1, w * 0.7, 0, 7); g.fill(); }
    };
    if (it.kind === 'fan') {
      const fc = it.color ?? '#b8609a', n = 22, R = 70 * s;
      for (let i = 0; i < n; i++) {
        const a = -1.1 + (2.2 * i) / (n - 1), len = R * (0.75 + c.rnd() * 0.3);
        g.strokeStyle = rgba(fc, 0.75); g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, c.GY);
        g.quadraticCurveTo(x + Math.sin(a) * len * 0.4, c.GY - len * 0.5, x + Math.sin(a) * len, c.GY - Math.cos(a) * len * 0.9); g.stroke();
      }
      for (let k = 0; k < 4; k++) { g.strokeStyle = rgba(fc, 0.35); g.beginPath(); g.ellipse(x, c.GY, R * (0.3 + k * 0.17), R * (0.27 + k * 0.155), 0, -Math.PI / 2 - 1.1, -Math.PI / 2 + 1.1); g.stroke(); }
      return;
    }
    if (it.kind === 'brain') wash(g, blob(x, c.GY - 22 * s, 38 * s, 26 * s, 12, 0.2), col, c.rnd, { layers: 10, alpha: 0.12, under: 0.6 });
    else for (let i = 0; i < 3; i++) branch(x + (i - 1) * 10 * s, c.GY, (i - 1) * 0.3, 34 * s, 7 * s, 3);
  },
});
definePiece('seaweed', {
  layer: 'sway',
  paint(g, it, c) {
    const h = (it.h ?? 160) * c.S, cols = c.P.weed || c.P.foliage;
    for (let k = 0; k < (it.n ?? 4); k++) {
      const col = pick(c.rnd, cols), x0 = (k - 1.5) * 9, ph = c.rnd() * 6;
      const pts = [];
      for (let t = 0; t <= 10; t++) pts.push({ x: x0 + Math.sin(t * 0.8 + ph) * 8 - 4 * (1 - t / 10), y: -h * (t / 10) * (0.7 + 0.3 * ((k * 7) % 3) / 2), v: 0.04 });
      for (let t = 10; t >= 0; t--) pts.push({ x: x0 + Math.sin(t * 0.8 + ph) * 8 + 4 * (1 - t / 10) + 2, y: -h * (t / 10) * (0.7 + 0.3 * ((k * 7) % 3) / 2), v: 0.04 });
      wash(g, pts, col, c.rnd, { layers: 7, alpha: 0.13, under: 0.5 });
    }
  },
  size: (it, S) => { const h = (it.h ?? 160) * S; return { w: 80, h: h * 1.05, ox: 40, oy: h * 1.02 }; },
});
definePiece('shell', {
  layer: 'back',
  paint(g, it, c) {
    for (let i = 0; i < (it.n ?? 5); i++) {
      const x = c.X(it.x) + gauss(c.rnd) * 40, y = c.GY - 2, s = (4 + c.rnd() * 5) * (it.s ?? 1);
      g.fillStyle = pick(c.rnd, ['#f6e8d8', '#f2c8b8', '#e8d8c0']); g.beginPath(); g.arc(x, y, s, Math.PI, 0); g.fill();
      g.strokeStyle = 'rgba(90,60,40,.4)'; g.lineWidth = 0.8;
      for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + k * s * 0.4, y - s * 0.9); g.stroke(); }
    }
  },
});
definePiece('chest', {
  layer: 'auto',
  paint(g, it, c) {
    const x = c.X(it.x), y = c.GY, w = 70 * (it.s ?? 1), h = 44 * (it.s ?? 1);
    flat(g, [{ x: x - w / 2, y: y - h, v: 0.03 }, { x: x + w / 2, y: y - h, v: 0.03 }, { x: x + w / 2, y, v: 0.03 }, { x: x - w / 2, y, v: 0.03 }], c.P.wood, c.rnd);
    flat(g, blob(x, y - h, w / 2, h * 0.35, 12, 0.03).filter((p) => p.y <= y - h + 1), darken(c.P.wood, 0.85), c.rnd);
    g.fillStyle = c.P.gold; g.fillRect(x - w / 2, y - h * 0.55, w, 4); g.fillRect(x - 5, y - h * 0.7, 10, 12);
    if (it.open) for (let i = 0; i < 9; i++) { g.fillStyle = pick(c.rnd, ['#f2c14e', '#ffe08a', '#e8473a', '#3aa8e8']); g.beginPath(); g.arc(x + gauss(c.rnd) * w * 0.25, y - h - 4 - c.rnd() * 8, 3 + c.rnd() * 2, 0, 7); g.fill(); }
  },
});
definePiece('lotus', {
  layer: 'back',
  paint(g, it, c) {
    const x0 = c.X(it.x), w = (it.w ?? 120) * c.S, y = c.waterY ?? c.GY;
    for (let i = 0; i < (it.n ?? 4); i++) {
      const x = x0 + (c.rnd() - 0.5) * w, yy = y - 2;
      wash(g, blob(x + 14, yy + 2, 16, 5, 10, 0.15), pick(c.rnd, ['#5a8a4a', '#6a9a50']), c.rnd, { layers: 4, alpha: 0.2, edge: false });
      if (c.rnd() < 0.7) {
        const col = it.color ?? pick(c.rnd, ['#f2a0b8', '#ffffff', '#f6c0d0']);
        for (let p = -2; p <= 2; p++) { g.fillStyle = p ? col : mix(col, '#ffffff', 0.4); g.beginPath(); g.ellipse(x + p * 4, yy - 8 + Math.abs(p) * 2, 4, 10 - Math.abs(p) * 2, p * 0.35, 0, 7); g.fill(); }
        g.strokeStyle = 'rgba(120,50,70,.35)'; g.lineWidth = 0.8; g.beginPath(); g.ellipse(x, yy - 8, 4, 10, 0, 0, 7); g.stroke();
      }
    }
  },
});
definePiece('pot', {
  layer: 'auto',
  paint(g, it, c) {
    for (let i = 0; i < (it.n ?? 1); i++) {
      const x = c.X(it.x) + i * 34, y = c.GY, s = (it.s ?? 1) * (i ? 0.8 : 1), col = it.color ?? '#b8643a';
      wash(g, blob(x, y - 18 * s, 18 * s, 18 * s, 12, 0.05), col, c.rnd, { layers: 8, alpha: 0.14, under: 0.7 });
      flat(g, [{ x: x - 8 * s, y: y - 40 * s, v: 0.02 }, { x: x + 8 * s, y: y - 40 * s, v: 0.02 }, { x: x + 10 * s, y: y - 32 * s, v: 0.02 }, { x: x - 10 * s, y: y - 32 * s, v: 0.02 }], darken(col, 0.85), c.rnd);
      line(g, x - 14 * s, y - 20 * s, x + 14 * s, y - 20 * s, '#f2e0c0', 1.6, 0.6);
    }
  },
});
definePiece('well', {
  layer: 'auto',
  paint(g, it, c) {
    const x = c.X(it.x), y = c.GY, w = 90 * (it.s ?? 1), h = 46 * (it.s ?? 1), P = c.P;
    flat(g, [{ x: x - w / 2, y: y - h, v: 0.03 }, { x: x + w / 2, y: y - h, v: 0.03 }, { x: x + w / 2, y, v: 0.03 }, { x: x - w / 2, y, v: 0.03 }], P.stone, c.rnd);
    for (let r2 = 0; r2 < 3; r2++) line(g, x - w / 2, y - h + 14 * r2 + 6, x + w / 2, y - h + 14 * r2 + 6, darken(P.stone, 0.75), 1, 0.5);
    line(g, x - w * 0.42, y - h, x - w * 0.42, y - h - 70, P.wood, 6); line(g, x + w * 0.42, y - h, x + w * 0.42, y - h - 70, P.wood, 6);
    line(g, x - w * 0.5, y - h - 70, x + w * 0.5, y - h - 70, P.wood, 7);
    line(g, x, y - h - 70, x, y - h - 30, '#7a6a4a', 1.5); wash(g, blob(x, y - h - 24, 9, 8, 8, 0.1), '#8a5a3a', c.rnd, { layers: 4, alpha: 0.3 });
  },
});
definePiece('cart', {
  layer: 'auto',
  paint(g, it, c) {
    const x = c.X(it.x), y = c.GY, w = 150 * (it.s ?? 1), P = c.P;
    flat(g, [{ x: x - w / 2, y: y - 70, v: 0.02 }, { x: x + w / 2, y: y - 70, v: 0.02 }, { x: x + w / 2, y: y - 40, v: 0.02 }, { x: x - w / 2, y: y - 40, v: 0.02 }], P.wood, c.rnd);
    line(g, x + w / 2, y - 50, x + w / 2 + 70, y - 46, darken(P.wood, 0.8), 5);
    if (it.load !== false) wash(g, blob(x, y - 82, w * 0.42, 20, 12, 0.25), it.load ?? P.thatch ?? '#bb9a52', c.rnd, { layers: 8, alpha: 0.14 });
    for (const s of [-1, 1]) {
      const wx = x + s * w * 0.3, wy = y - 26, R = 26;
      g.strokeStyle = darken(P.wood, 0.7); g.lineWidth = 4; g.beginPath(); g.arc(wx, wy, R, 0, 7); g.stroke();
      g.lineWidth = 2; for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; g.beginPath(); g.moveTo(wx, wy); g.lineTo(wx + Math.cos(a) * R, wy + Math.sin(a) * R); g.stroke(); }
    }
  },
});
definePiece('stall', {
  layer: 'auto',
  paint(g, it, c) {
    const x = c.X(it.x), y = c.GY, w = (it.w ?? 160) * c.S, P = c.P, cloth = it.color ?? P.cloth2;
    line(g, x - w / 2, y, x - w / 2, y - 150, P.wood, 6); line(g, x + w / 2, y, x + w / 2, y - 150, P.wood, 6);
    flat(g, [{ x: x - w / 2 - 14, y: y - 150, v: 0.02 }, { x: x + w / 2 + 14, y: y - 150, v: 0.02 }, { x: x + w / 2, y: y - 120, v: 0.02 }, { x: x - w / 2, y: y - 120, v: 0.02 }], cloth, c.rnd);
    for (let k = 0; k < w / 20; k++) { g.fillStyle = k % 2 ? cloth : mix(cloth, '#ffffff', 0.5); g.beginPath(); g.arc(x - w / 2 + 10 + k * 20, y - 120, 10, 0, Math.PI); g.fill(); }
    flat(g, [{ x: x - w / 2, y: y - 56, v: 0.02 }, { x: x + w / 2, y: y - 56, v: 0.02 }, { x: x + w / 2, y, v: 0.02 }, { x: x - w / 2, y, v: 0.02 }], darken(P.wood, 1.15), c.rnd);
    const goods = it.goods ?? ['#f2a03a', '#e8473a', '#8ac04a', '#f2d06a'];
    for (let k = 0; k < w / 9; k++) { g.fillStyle = pick(c.rnd, goods); g.beginPath(); g.arc(x - w / 2 + 8 + c.rnd() * (w - 16), y - 60 - c.rnd() * 10, 5 + c.rnd() * 2, 0, 7); g.fill(); }
  },
});
definePiece('cloud-pillar', {
  layer: 'auto',
  paint(g, it, c) {
    const x = c.X(it.x), y = c.GY, h = (it.h ?? 280) * c.S, w = 42 * c.S, P = c.P, gold = P.gold, wall = P.wall;
    // fluted shaft, lit from the left
    const gr = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    gr.addColorStop(0, mix(wall, '#ffffff', 0.6)); gr.addColorStop(0.45, wall); gr.addColorStop(1, darken(wall, 0.84));
    g.fillStyle = gr; g.fillRect(x - w / 2, y - h + 30, w, h - 60);
    for (let k = 1; k < 6; k++) line(g, x - w / 2 + (k * w) / 6, y - h + 34, x - w / 2 + (k * w) / 6, y - 34, darken(wall, 0.86), 1.2, 0.6);
    // gold bands with beads
    for (const f of [0.34, 0.66]) {
      const by = y - h + 30 + (h - 60) * f; g.fillStyle = gold; g.fillRect(x - w / 2 - 2, by - 4, w + 4, 8);
      g.fillStyle = mix(gold, '#ffffff', 0.5); for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x - w / 2 + 4 + (k * (w - 8)) / 4, by, 1.6, 0, 7); g.fill(); }
    }
    // lotus capital: petals turned down, a slab on top
    g.fillStyle = gold;
    for (let k = -3; k <= 3; k++) { g.beginPath(); g.ellipse(x + k * w * 0.16, y - h + 26, w * 0.1, 12, k * 0.18, 0, 7); g.fill(); }
    g.fillStyle = darken(gold, 0.85); g.fillRect(x - w * 0.62, y - h + 8, w * 1.24, 10);
    g.fillStyle = gold; g.fillRect(x - w * 0.72, y - h, w * 1.44, 9);
    g.fillStyle = mix(gold, '#ffffff', 0.45); g.fillRect(x - w * 0.72, y - h, w * 1.44, 2.5);
    // stepped base
    g.fillStyle = gold; g.fillRect(x - w * 0.62, y - 34, w * 1.24, 8);
    g.fillStyle = wall; g.fillRect(x - w * 0.75, y - 26, w * 1.5, 26);
    g.fillStyle = darken(wall, 0.85); g.fillRect(x + w * 0.2, y - 26, w * 0.55, 26);
    // a garland of flowers wound round the shaft
    if (it.garland !== false) {
      const cols = ['#f2a0b8', '#ffd27a', '#ffffff'];
      for (let t = 0; t < 1; t += 0.035) {
        const yy = y - h + 46 + t * (h - 90), xx = x + Math.sin(t * Math.PI * 5) * w * 0.5;
        if (Math.cos(t * Math.PI * 5) < -0.2) continue; // behind the shaft
        g.fillStyle = cols[(t * 100 | 0) % 3]; g.beginPath(); g.arc(xx, yy, 3.2, 0, 7); g.fill();
      }
    }
    // clouds wrapped round the foot
    for (let k = 0; k < 4; k++) wash(g, blob(x + (k - 1.5) * w * 0.7, y - 4 - c.rnd() * 8, w * (0.6 + c.rnd() * 0.4), 14, 10, 0.3), '#ffffff', c.rnd, { layers: 5, alpha: 0.22, edge: false });
  },
});

definePiece('crystal', {
  layer: 'back',
  paint(g, it, c) {
    const x = c.X(it.x), s = (it.s ?? 1) * c.S, col = it.color ?? '#8ad8ff', y = c.GY + 4;
    // a cluster of glowing shards, lit from inside
    const gl = g.createRadialGradient(x, y - 30 * s, 0, x, y - 30 * s, 90 * s); gl.addColorStop(0, rgba(col, 0.35)); gl.addColorStop(1, rgba(col, 0));
    g.fillStyle = gl; g.fillRect(x - 90 * s, y - 120 * s, 180 * s, 180 * s);
    const shards = it.n ?? 5;
    for (let k = 0; k < shards; k++) {
      const a = (k - (shards - 1) / 2) * 0.32 + gauss(c.rnd) * 0.08, h = (40 + c.rnd() * 50) * s * (k === (shards >> 1) ? 1.4 : 1), w = (9 + c.rnd() * 6) * s, bx = x + (k - (shards - 1) / 2) * 9 * s;
      const tx = bx + Math.sin(a) * h, ty = y - Math.cos(a) * h, nx = Math.cos(a) * w, ny = Math.sin(a) * w;
      g.fillStyle = mix(col, '#2a2050', 0.35); g.beginPath(); g.moveTo(bx - nx, y - ny); g.lineTo(tx, ty); g.lineTo(bx + nx, y + ny); g.closePath(); g.fill();
      g.fillStyle = mix(col, '#ffffff', 0.45); g.beginPath(); g.moveTo(bx - nx * 0.2, y - ny * 0.2); g.lineTo(tx, ty); g.lineTo(bx + nx, y + ny); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(30,20,60,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(bx - nx, y - ny); g.lineTo(tx, ty); g.lineTo(bx + nx, y + ny); g.stroke();
    }
    c.lights.push({ x, y: y - 30 * s, r: 220 * s, kind: 'lamp', color: col });
  },
});
definePiece('crater', {
  layer: 'back',
  paint(g, it, c) {
    const x = c.X(it.x), w = (it.w ?? 90) * c.S, y = c.GY + 3, col = c.P.moon || c.P.rock;
    wash(g, blob(x, y, w * 0.55, w * 0.12, 14, 0.08), darken(col, 0.72), c.rnd, { layers: 6, alpha: 0.2, edge: false });
    g.strokeStyle = rgba(mix(col, '#ffffff', 0.35), 0.35); g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, y + 1, w * 0.55, w * 0.12, 0, 0.1, Math.PI - 0.1); g.stroke();
    g.strokeStyle = rgba(darken(col, 0.55), 0.6); g.lineWidth = 1.4; g.beginPath(); g.ellipse(x, y, w * 0.55, w * 0.12, 0, Math.PI + 0.1, Math.PI * 2 - 0.1); g.stroke();
  },
});

/* ───────────── life: drawn each frame, never baked ───────────── */
const seeded = (it, n, make) => {
  if (it._s && it._s.length === n) return it._s;
  const r = mulberry(it.seed ?? 99); it._s = Array.from({ length: n }, (_, i) => make(r, i)); return it._s;
};
const span = (it, w) => [w.X(it.x0 ?? 0), w.X(it.x1 ?? 1)];
defineLife('fish', {
  draw(g, it, T, R) {
    const w = R.world, [a, b] = span(it, w), n = it.count ?? 10, GY = w.GY;
    const S = seeded(it, n, (r, i) => ({ x: a + r() * (b - a), y: GY - (it.y0 ?? 60) - r() * ((it.y1 ?? 260) - (it.y0 ?? 60)), sp: (30 + r() * 40) * (r() < 0.5 ? -1 : 1), ph: r() * 6, s: 0.7 + r() * 0.6, col: pick(r, it.colors || ['#f2a03a', '#f2d06a', '#e8735a', '#8ad0e8']) }));
    const near = w.figList || [], SC = w.SC || 1;
    for (const f of S) {
      const L = b - a, x0 = a + ((((f.x - a) + f.sp * T) % L) + L) % L, y0 = f.y + Math.sin(T * 1.3 + f.ph) * 10;
      // darting away from anyone close by, then drifting back into the school
      let px = 0, py = 0;
      for (const c of near) { const dx = x0 - c.x, dy = y0 - (c.y - 150 * SC); if (Math.abs(dx) < 170 * SC && Math.abs(dy) < 190 * SC) { const k = 1 - Math.abs(dx) / (170 * SC); px += (Math.sign(dx) || 1) * k * 120 * SC; py += (dy < 0 ? -1 : 1) * k * 50 * SC; } }
      f.fx = (f.fx || 0) + (px - (f.fx || 0)) * 0.08; f.fy = (f.fy || 0) + (py - (f.fy || 0)) * 0.08;
      const x = x0 + f.fx, y = y0 + f.fy, fleeing = Math.abs(px - f.fx) > 20;
      const d = fleeing ? (Math.sign(px - f.fx) || Math.sign(f.sp)) : Math.sign(f.sp), s = f.s * (it.s ?? 1), wag = Math.sin(T * (fleeing ? 22 : 9) + f.ph) * 3;
      g.fillStyle = f.col; g.beginPath(); g.ellipse(x, y, 11 * s, 5 * s, 0, 0, 7); g.fill();
      g.beginPath(); g.moveTo(x - d * 9 * s, y); g.lineTo(x - d * 17 * s, y - 5 * s + wag); g.lineTo(x - d * 17 * s, y + 5 * s + wag); g.fill();
      g.fillStyle = '#1e1410'; g.beginPath(); g.arc(x + d * 6 * s, y - 1 * s, 1.3 * s, 0, 7); g.fill();
    }
  },
});
defineLife('bubbles', {
  draw(g, it, T, R) {
    const w = R.world, [a, b] = span(it, w), n = it.count ?? 30, GY = w.GY, top = it.top ?? 0;
    const S = seeded(it, n, (r) => ({ x: a + r() * (b - a), ph: r() * 10, sp: 30 + r() * 50, s: 1.5 + r() * 3.5 }));
    g.strokeStyle = 'rgba(230,250,255,.7)'; g.lineWidth = 1;
    for (const p of S) {
      const H = GY - top, y = GY - ((p.ph * 40 + T * p.sp) % H), x = p.x + Math.sin(T * 2 + p.ph) * 5;
      g.beginPath(); g.arc(x, y, p.s, 0, 7); g.stroke();
    }
  },
});
defineLife('breath', {
  // little trails of bubbles from everyone's mouth, in puffs (underwater places)
  draw(g, it, T, R) {
    const w = R.world, SC = w.SC || 1;
    g.strokeStyle = 'rgba(235,252,255,.75)'; g.lineWidth = 1;
    (w.figList || []).forEach((f, j) => {
      const gg = w.fx.geom(f), seed = (j * 0.37) % 1, d = f.facing || 1;
      for (let i = 0; i < 4; i++) {
        const k = (T * 0.45 + seed + i * 0.06) % 1; if (k > 0.55) continue; // a puff, then a pause
        const t = k / 0.55, x = f.x + d * gg.hr * 0.4 + Math.sin(T * 3 + i * 2) * 4 * SC, y = gg.hy + gg.hr * 0.2 - t * 180 * SC;
        g.globalAlpha = 1 - t; g.beginPath(); g.arc(x, y, (2 + i * 0.8) * SC * (0.7 + t * 0.6), 0, 7); g.stroke();
      }
    });
    g.globalAlpha = 1;
  },
});
defineLife('jellyfish', {
  draw(g, it, T, R) {
    const w = R.world, [a, b] = span(it, w), n = it.count ?? 4, GY = w.GY;
    const S = seeded(it, n, (r) => ({ x: a + r() * (b - a), y: GY - 180 - r() * 200, ph: r() * 6, col: pick(r, ['#f2b8e8', '#b8d8f8', '#f8d8b8']) }));
    for (const j of S) {
      const pulse = Math.sin(T * 2 + j.ph), x = j.x + Math.sin(T * 0.3 + j.ph) * 30, y = j.y - (pulse * 6) + Math.sin(T * 0.4 + j.ph) * 20, rw = 16 + pulse * 3;
      g.globalAlpha = 0.7; g.fillStyle = j.col; g.beginPath(); g.ellipse(x, y, rw, 12 - pulse * 2, 0, Math.PI, 0); g.fill();
      g.strokeStyle = j.col; g.lineWidth = 1.4;
      for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x + k * 5, y); g.quadraticCurveTo(x + k * 5 + Math.sin(T * 3 + k) * 6, y + 16, x + k * 4, y + 30 + pulse * 4); g.stroke(); }
      g.globalAlpha = 1;
    }
  },
});
defineLife('butterflies', {
  draw(g, it, T, R) {
    const w = R.world, [a, b] = span(it, w), n = it.count ?? 6, GY = w.GY;
    const S = seeded(it, n, (r) => ({ x: a + r() * (b - a), y: GY - 40 - r() * 120, ph: r() * 6, col: pick(r, it.colors || ['#f2a03a', '#f2d06a', '#ffffff', '#e8b0f0']) }));
    for (const f of S) {
      const x = f.x + Math.sin(T * 0.5 + f.ph) * 60, y = f.y + Math.sin(T * 1.7 + f.ph) * 20, flap = Math.abs(Math.sin(T * 14 + f.ph));
      g.fillStyle = f.col;
      g.beginPath(); g.ellipse(x - 3, y, 5 * flap + 1, 4, -0.4, 0, 7); g.fill();
      g.beginPath(); g.ellipse(x + 3, y, 5 * flap + 1, 4, 0.4, 0, 7); g.fill();
      g.fillStyle = '#2a1d1a'; g.fillRect(x - 0.6, y - 3, 1.2, 6);
    }
  },
});
defineLife('birds', {
  draw(g, it, T, R) {
    const w = R.world, n = it.count ?? 5, cam = w.cam;
    const S = seeded(it, n, (r, i) => ({ x: r() * w.W, y: 60 + r() * 140, ph: r() * 6, sp: 40 + r() * 30, i }));
    g.strokeStyle = it.color ?? 'rgba(40,30,30,.7)'; g.lineWidth = 1.6;
    for (const p of S) {
      const L = w.W + 200, x = cam.x + ((((p.x + p.sp * T) % L) + L) % L) - 100, y = cam.y + p.y + Math.sin(T + p.ph) * 8, f = Math.sin(T * 6 + p.ph) * 5;
      g.beginPath(); g.moveTo(x - 9, y - f); g.quadraticCurveTo(x - 4, y - 3, x, y); g.quadraticCurveTo(x + 4, y - 3, x + 9, y - f); g.stroke();
    }
  },
});
defineLife('fireflies', {
  glow: true,
  draw(g, it, T, R) {
    const w = R.world, [a, b] = span(it, w), n = it.count ?? 20, GY = w.GY, night = 1 - (w.atmos.look?.S.dayness ?? 0);
    if (night < 0.1 && !it.always) return;
    const S = seeded(it, n, (r) => ({ x: a + r() * (b - a), y: GY - 20 - r() * 140, ph: r() * 6 }));
    for (const p of S) {
      const x = p.x + Math.sin(T * 0.7 + p.ph) * 30, y = p.y + Math.sin(T * 1.1 + p.ph * 2) * 16, on = Math.max(0, Math.sin(T * 1.5 + p.ph * 3));
      g.fillStyle = `rgba(230,255,140,${(0.8 * on * (it.always ? 1 : night)).toFixed(2)})`; g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill();
    }
  },
});
defineLife('petals', {
  draw(g, it, T, R) {
    const w = R.world, n = it.count ?? 40, cam = w.cam, H = w.H;
    const S = seeded(it, n, (r) => ({ x: r() * w.W, y: r() * H, ph: r() * 6, sp: 30 + r() * 30, col: pick(r, it.colors || ['#f6a0b8', '#fff0a8', '#ffffff', '#f2c0e0']) }));
    for (const p of S) {
      const y = cam.y + ((p.y + T * p.sp) % (H + 20)) - 10, x = cam.x + ((p.x + Math.sin(T + p.ph) * 30 + T * 10) % w.W), a = T * 2 + p.ph;
      g.fillStyle = p.col; g.beginPath(); g.ellipse(x, y, 4, 2.2, a, 0, 7); g.fill();
    }
  },
});
defineLife('comets', {
  glow: true,
  draw(g, it, T, R) {
    // now and then a shooting star crosses the sky
    const w = R.world, every = it.every ?? 5, n = it.count ?? 2;
    for (let k = 0; k < n; k++) {
      const t = (T + k * every * 0.53) % every, life = 1.1; if (t > life) continue;
      const seedK = Math.floor((T + k * every * 0.53) / every) * 7 + k, rx = ((Math.sin(seedK * 12.9898) * 43758.5453) % 1 + 1) % 1, ry = ((Math.sin(seedK * 78.233) * 12345.678) % 1 + 1) % 1;
      const u = t / life, x0 = w.cam.x + rx * w.W, y0 = w.cam.y + 40 + ry * w.GY * 0.35, x = x0 - u * 340, y = y0 + u * 150, a = Math.sin(u * Math.PI);
      const gr = g.createLinearGradient(x, y, x + 120, y - 53); gr.addColorStop(0, `rgba(255,255,240,${0.9 * a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.strokeStyle = gr; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 120, y - 53); g.stroke();
    }
  },
});
defineLife('sparkles', {
  glow: true,
  draw(g, it, T, R) {
    const w = R.world, [a, b] = span(it, w), n = it.count ?? 30, GY = w.GY;
    const S = seeded(it, n, (r) => ({ x: a + r() * (b - a), y: GY - 30 - r() * (it.height ?? 400), ph: r() * 6, s: 3 + r() * 5 }));
    g.strokeStyle = it.color ?? '#fff4c0'; g.lineWidth = 1.2;
    for (const p of S) {
      const k = Math.max(0, Math.sin(T * 2.2 + p.ph * 3)); if (k < 0.05) continue;
      g.globalAlpha = k; const s = p.s * k;
      g.beginPath(); g.moveTo(p.x - s, p.y); g.lineTo(p.x + s, p.y); g.moveTo(p.x, p.y - s); g.lineTo(p.x, p.y + s); g.stroke();
    }
    g.globalAlpha = 1;
  },
});

/* ───────────── realms ───────────── */
const UNDER_KEYS = [[0, '#06223a', '#0e3a52', '#3a6a9a'], [6, '#0e4a6a', '#2a7a8a', '#6aa8c8'], [12, '#1a6a8a', '#4aa0a8', '#9ad0e0'], [18, '#0e4a6a', '#2a7a8a', '#6aa8c8'], [24, '#06223a', '#0e3a52', '#3a6a9a']];
const HEAVEN_KEYS = [[0, '#1a1440', '#4a2a6a', '#8a7ac8'], [5.5, '#4a3a7a', '#e8a0b8', '#e8c8e8'], [9, '#b8a8e0', '#ffd8b8', '#fff8f0'], [15, '#c0a8e0', '#ffd8b0', '#fff8f0'], [18.5, '#8a5a9a', '#f6b088', '#f8d8d0'], [20.5, '#2a1a50', '#5a3a7a', '#9a88c8'], [24, '#1a1440', '#4a2a6a', '#8a7ac8']];
const SPACE_KEYS = [[0, '#0b0a24', '#3a2e5e', '#e2def4'], [24, '#0b0a24', '#3a2e5e', '#e2def4']]; // ambient near white: the painted colours show as painted
export const REALM_SKIES = { underwater: UNDER_KEYS, celestial: HEAVEN_KEYS, space: SPACE_KEYS };

defineRealm('underwater', {
  keys: UNDER_KEYS,
  draw(R, look) {
    const w = R.world, g = R.cx.glow, T = w.T, W = w.W, GY = w.GY;
    // light shafts from the surface, swaying with the water
    R._screen(g);
    for (let i = 0; i < 6; i++) {
      const x = ((i * 0.19 + 0.07) * W + Math.sin(T * 0.3 + i) * 40 - w.cam.x * 0.15) % (W + 200), sk = 80 + i * 10;
      const gr = g.createLinearGradient(0, 0, 0, GY);
      gr.addColorStop(0, 'rgba(200,240,255,.20)'); gr.addColorStop(1, 'rgba(200,240,255,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 50, 0); g.lineTo(x + 50 + sk, GY); g.lineTo(x + sk - 20, GY); g.fill();
    }
    // the surface far above: a band of rippling light
    for (let k = 0; k < 3; k++) {
      g.strokeStyle = `rgba(220,248,255,${0.16 - k * 0.04})`; g.lineWidth = 3 - k; g.beginPath();
      for (let x = 0; x <= W; x += 16) { const yy = 10 + k * 14 + Math.sin(x * 0.02 + T * (1 + k * 0.3) + k) * 5; x ? g.lineTo(x, yy) : g.moveTo(x, yy); }
      g.stroke();
    }
    // caustics: a moving net of light on the sand (two families of wavy lines, fading with depth)
    R._world(g);
    const x0 = Math.floor(w.cam.x / 24) * 24 - 24, x1 = w.cam.x + W + 24;
    g.lineWidth = 1.6;
    for (let row = 0; row < 4; row++) {
      g.strokeStyle = `rgba(230,252,255,${0.2 - row * 0.04})`; g.beginPath();
      for (let x = x0; x <= x1; x += 12) {
        const y = (w.terrain ? w.terrain.groundAt(x) : GY) + 6 + row * 14 + Math.sin(x * 0.045 + T * 1.4 + row * 2) * 4 + Math.sin(x * 0.11 - T * 0.9) * 2;
        x === x0 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.stroke();
    }
  },
});
defineRealm('celestial', {
  keys: HEAVEN_KEYS,
  sky(R, g, look) { drawStarfield(R, g, look, 0.6); },
  draw(R, look) {
    const w = R.world, g = R.cx.glow, T = w.T;
    R._screen(g);
    // a soft divine radiance from above
    const gr = g.createRadialGradient(w.W * 0.5, -80, 20, w.W * 0.5, -80, w.H * 0.9);
    gr.addColorStop(0, `rgba(255,240,200,${(0.35 + Math.sin(T * 0.5) * 0.05).toFixed(3)})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w.W, w.H);
    // slow turning rays of light from above the frame
    const cx = w.W * 0.5, cy = -60, L = w.H * 1.3;
    for (let i = 0; i < 9; i++) {
      const a = Math.PI / 2 + (i - 4) * 0.2 + Math.sin(T * 0.12 + i) * 0.05, s = 0.035;
      g.fillStyle = `rgba(255,236,190,${(0.06 + 0.03 * Math.sin(T * 0.4 + i * 1.7)).toFixed(3)})`;
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a - s) * L, cy + Math.sin(a - s) * L); g.lineTo(cx + Math.cos(a + s) * L, cy + Math.sin(a + s) * L); g.fill();
    }
  },
});
defineRealm('space', {
  keys: SPACE_KEYS,
  sky(R, g, look) { drawStarfield(R, g, look, 0.9); },
});
function drawStarfield(R, g, look, strength, nebula) {
  const w = R.world, T = w.T, S = look.S, night = Math.max(1 - S.dayness, strength === 1 ? 1 : 0) * strength;
  if (!R._realmStars) { const r = mulberry(7); R._realmStars = Array.from({ length: Math.round(w.W / 3) }, () => ({ x: r() * w.W, y: r() * w.GY, s: 0.5 + r() * 1.8, p: r() * 6 })); }
  if (nebula) {
    for (const [cx, cy, rr, col] of [[0.25, 0.3, 260, '120,80,200'], [0.7, 0.2, 320, '200,90,150'], [0.55, 0.55, 220, '60,140,200']]) {
      const x = cx * w.W - w.cam.x * 0.02, y = cy * w.GY;
      const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, `rgba(${col},.28)`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
  }
  if (night < 0.02) return;
  g.fillStyle = '#fffbe8';
  for (const s of R._realmStars) { g.globalAlpha = night * (0.45 + 0.55 * Math.sin(T * 1.7 + s.p)); g.fillRect(s.x - w.cam.x * 0.01, s.y, s.s, s.s); }
  g.globalAlpha = 1;
}

/* ───────────── places ───────────── */
definePlace('ocean-floor', {
  kind: 'outdoor', realm: 'underwater', palette: 'ocean', length: 2.4,
  sky: { clouds: 0, sun: 0, moon: 0, stars: 0 },
  background: [
    { type: 'seabed', color: '#2f6f86', height: 160, parallax: 0.12 },
    { type: 'reef', color: '#367a8c', height: 190, parallax: 0.18 },
    { type: 'kelp', color: '#2f6a5a', height: 300, parallax: 0.25 },
    { type: 'seabed', color: '#4f8a80', height: 70, parallax: 0.45, phase: 2 },
  ],
  terrain: { points: [[0, 0], [0.3, 18], [0.55, -6], [0.8, 24], [1, 6]], surfaces: [[0, 1, 'sand']] },
  life: [{ type: 'fish', count: 14 }, { type: 'fish', count: 6, y0: 200, y1: 360, colors: ['#8ad0e8', '#ffffff'] }, { type: 'fish', count: 12, x0: 0.55, x1: 0.75, y0: 40, y1: 140, s: 0.7, colors: ['#f2d06a'] }, { type: 'bubbles', count: 36 }, { type: 'breath' }, { type: 'jellyfish', count: 4, x0: 0.4, x1: 0.9 }],
  residents: [
    { who: 'rishi', x: 0.66, pose: 'sit', halo: 60, greet: ['Om.', 'Even here, the breath is enough.'], greetAt: 170, routine: [{ wait: [10, 16] }, { feel: 'shanta', intensity: 0.9 }] },
  ],
  items: [
    { type: 'seaweed', x: 0.05, h: 200 }, { type: 'coral', x: 0.12 }, { type: 'rock', x: 0.18, s: 0.9 }, { type: 'shell', x: 0.24 },
    { type: 'coral', x: 0.32, kind: 'brain' }, { type: 'seaweed', x: 0.38, h: 240 }, { type: 'coral', x: 0.45, s: 1.3 }, { type: 'coral', x: 0.5, kind: 'fan', color: '#d86a9a' },
    { type: 'chest', x: 0.56, open: true }, { type: 'seaweed', x: 0.62 }, { type: 'boulder', x: 0.7, s: 1.6 }, { type: 'coral', x: 0.74, kind: 'fan', color: '#9a70c8', s: 1.2 }, { type: 'coral', x: 0.78, s: 0.9 },
    { type: 'shell', x: 0.84 }, { type: 'seaweed', x: 0.9, h: 220 }, { type: 'coral', x: 0.96, kind: 'brain', s: 1.2 },
  ],
});
definePlace('svarga', {
  kind: 'outdoor', realm: 'celestial', palette: 'heaven', length: 2.4,
  sky: { clouds: 0.5, stars: 0 },
  background: [
    { type: 'temples', color: '#f2d6b8', height: 300, parallax: 0.1 },
    { type: 'cloudbank', color: '#f8e4ec', height: 170, parallax: 0.2 },
    { type: 'cloudbank', color: '#fff4f4', height: 90, parallax: 0.4 },
  ],
  terrain: { points: [[0, 0], [0.5, 10], [1, 0]], surfaces: [[0, 1, 'cloud']] },
  life: [{ type: 'petals', count: 36 }, { type: 'sparkles', count: 40 }, { type: 'birds', count: 4, color: 'rgba(255,255,255,.8)' }],
  items: [
    { type: 'cloud-pillar', x: 0.08 }, { type: 'lotus', x: 0.16 }, { type: 'cloud-pillar', x: 0.26, h: 320 },
    { type: 'tree', x: 0.42, h: 360, colors: { foliage: ['#f6a0c0', '#f8c0d8', '#ffd8e8'] } }, { type: 'flowers', x: 0.5, w: 160 },
    { type: 'cloud-pillar', x: 0.6 }, { type: 'lamp', x: 0.66 }, { type: 'cloud-pillar', x: 0.74, h: 320 }, { type: 'pot', x: 0.82, n: 2, color: '#e8b84a' },
    { type: 'cloud-pillar', x: 0.92 },
  ],
  residents: [
    { who: 'deva', x: 0.34, pose: 'bless', halo: 64, greet: ['Welcome to Svarga.', 'Rest here, travellers.'], routine: [{ wait: [7, 12] }, { feel: 'shanta', intensity: 0.8 }] },
    { who: 'apsara', x: 0.5, routine: [{ walkTo: [0.45, 0.58], speed: 55 }, { pose: 'namaste' }, { feel: 'shringara', intensity: 0.6 }, { wait: [2, 4] }, { pose: 'stand' }, { wait: [2, 3] }], greet: ['Namaste!', 'The flowers fall for you today.'] },
    { who: 'rishi', x: 0.86, pose: 'sit', halo: 56, greet: 'Om shanti.', routine: [{ wait: [12, 18] }] },
    { animal: 'goldenDeer', x: 0.68, wander: [0.62, 0.8], shy: 170 },
    { animal: 'parrot', x: 0.18, flock: 2, shy: 140 },
    { animal: 'parrot', flyover: [12, 22], height: 340 },
  ],
  happenings: [{ every: [18, 30], first: [6, 10], divine: 'flowerRain', duration: 5 }],
});
definePlace('cosmos', {
  kind: 'outdoor', realm: 'space', palette: 'cosmos', length: 2.2,
  sky: { clouds: 0, sun: 0, moon: 0, stars: 0 },
  background: [
    { type: 'nebula', parallax: 0.02 },
    { type: 'planets', parallax: 0.04 },
    { type: 'rocky', color: '#2e2a58', height: 110, parallax: 0.18 },
    { type: 'hills', color: '#4a4474', height: 60, parallax: 0.38, amp: 14 },
  ],
  terrain: { points: [[0, 0], [0.18, 16], [0.4, -6], [0.62, 22], [0.85, 4], [1, 10]], surfaces: [[0, 1, 'moon', { rough: 6 }]] },
  residents: [
    { who: 'rishi', x: 0.3, pose: 'sit', halo: 70, greet: ['You walk among the stars now.', 'Om.'], routine: [{ wait: [14, 20] }] },
    { animal: 'jatayu', flyover: [22, 40], first: [5, 9], height: 380, speed: 220 },
  ],
  life: [{ type: 'comets', count: 2, every: 6 }, { type: 'sparkles', count: 18, color: '#cfe6ff', height: 200 }],
  items: [
    { type: 'crater', x: 0.06, w: 120 }, { type: 'crystal', x: 0.12 }, { type: 'boulder', x: 0.22, s: 1.2, color: '#6e6890' },
    { type: 'crater', x: 0.33, w: 70 }, { type: 'crag', x: 0.44, h: 200, color: '#5e5884' }, { type: 'crystal', x: 0.5, color: '#e0a0ff', n: 4 },
    { type: 'crater', x: 0.6, w: 150 }, { type: 'rock', x: 0.7, color: '#6e6890' }, { type: 'crystal', x: 0.8, s: 1.3 }, { type: 'crater', x: 0.9, w: 80 },
  ],
});

/* ───────────── the renderer's calls ───────────── */
/** sky keys for a place in a realm (unless the place gives its own) */
export function realmKeys(place) { return (place.sky && place.sky.keys) || (place.realm && REALMS[place.realm] && REALMS[place.realm].keys) || null; }
/** drawn on the sky canvas right after the sky gradient */
export function drawRealmSky(R, g, look) { const rl = R.world.place.realm && REALMS[R.world.place.realm]; if (rl && rl.sky) rl.sky(R, g, look); }
/** realm effects and life, after the frame's own layers */
export function drawRealm(R, look) {
  const pl = R.world.place, rl = pl.realm && REALMS[pl.realm];
  if (rl && rl.draw) rl.draw(R, look);
  if (pl.life && pl.life.length) {
    const T = R.world.T;
    for (const it of pl.life) {
      const L = LIFE[it.type]; if (!L) continue;
      const g = L.glow ? R.cx.glow : R.cx.fx;
      R._world(g); g.save(); L.draw(g, it, T, R); g.restore();
    }
  }
}
definePlace('village-market', {
  kind: 'outdoor', palette: 'ashram', length: 2,
  water: { x0: 0.82, x1: 1, level: 0 },
  life: [{ type: 'butterflies', count: 6, x0: 0.05, x1: 0.5 }, { type: 'birds', count: 4 }, { type: 'fireflies', count: 24, x0: 0.6, x1: 1 }],
  items: [
    { type: 'tree', x: 0.04, h: 380 }, { type: 'stall', x: 0.14 }, { type: 'pot', x: 0.22, n: 3 }, { type: 'stall', x: 0.32, color: '#3a7a8a', goods: ['#f2d06a', '#e8735a', '#ffffff'] },
    { type: 'hut', x: 0.44, w: 150 }, { type: 'cart', x: 0.55 }, { type: 'well', x: 0.67 }, { type: 'bush', x: 0.74 }, { type: 'flowers', x: 0.78 },
    { type: 'lotus', x: 0.9, w: 160 }, { type: 'reeds', x: 0.83 }, { type: 'palm', x: 0.97, h: 300 },
  ],
  residents: [
    { who: 'elder', x: 0.065, pose: 'sit', greet: ['Bless you, child.', 'Sit a while, travellers.'], routine: [{ wait: [9, 15] }, { say: ['In my day the mangoes were bigger.', 'Hmm. Rain by evening.', 'These children never sit still!'] }] },
    { who: 'vendor', x: 0.165, face: 1, greet: ['Namaste! A mango for the road?', 'Fresh today, take one!'], routine: [{ say: ['Mangoes! Sweet mangoes!', 'Bananas, fresh today!', 'Come, come, taste one!'] }, { wait: [4, 7] }, { feel: 'hasya' }, { wait: [3, 5] }] },
    { who: 'villager', x: 0.355, face: -1, greet: ['Ram Ram!', 'Good pots, cool water!'], routine: [{ say: ['Pots! Good clay pots!', 'Water stays cool all day!'] }, { wait: [5, 8] }, { pose: 'think' }, { wait: [2, 4] }, { pose: 'stand' }] },
    { who: 'shopper', x: 0.25, routine: [{ walkTo: 0.215 }, { face: -1 }, { say: ['How much for the mangoes?', 'Are these ripe?'] }, { wait: [3, 5] }, { walkTo: 0.3 }, { face: 1 }, { say: ['That one, please.', 'Too dear!'] }, { wait: [3, 5] }, { walkTo: 0.64 }, { wait: [4, 7] }] },
    { who: 'child', x: 0.42, scale: 0.85, routine: [{ walkTo: [0.4, 0.6], speed: 230 }, { feel: 'hasya', intensity: 0.9 }, { wait: [0.5, 1.5] }, { walkTo: [0.1, 0.3], speed: 230 }, { say: ['Catch me!', 'Hee hee!', 'Too slow!'] }, { wait: [1, 2] }] },
    { animal: 'crow', x: 0.26, flock: 3, shy: 150 },
    { animal: 'horse', x: 0.6, wander: [0.58, 0.62], graze: [8, 14] },
    { animal: 'parrot', flyover: [14, 26], height: 300 },
  ],
});
