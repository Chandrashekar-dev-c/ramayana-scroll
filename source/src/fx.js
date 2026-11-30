// What makes the frame feel filmed: out-of-focus foreground plants that slide past faster than the world
// (depth), soft shafts of light, a vignette, and the warm glow of a memory. All of it is painted once into
// a few small bitmaps and only moved by the compositor each frame (CSS transforms), so it costs almost
// nothing on a phone. Also the moving things that are not painted into the place: drifting logs and the
// jasmine, drawn as a few SVG shapes on the stage.
import * as Bhava from 'bhava/index.js';
const { el, PROPS } = Bhava;

function sprite(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  return c.toDataURL('image/png');
}
let R = 1; const rnd = () => ((R = (R * 16807) % 2147483647) / 2147483647);
const BLUR = (g, px) => { g.filter = `blur(${px}px)`; };
const SPRITES = {};
function makeSprites() {
  if (SPRITES.fern) return SPRITES;
  SPRITES.fern = { w: 460, h: 300, url: sprite(460, 300, (g, w, h) => {
    BLUR(g, 4);
    for (let f = 0; f < 9; f++) {
      const a = -Math.PI / 2 + (f - 4) * 0.28, L = 160 + rnd() * 80, x0 = w / 2 + (rnd() - 0.5) * 60, y0 = h + 10;
      g.fillStyle = f % 2 ? '#141c12' : '#1c2618';
      for (let k = 1; k < 14; k++) {
        const t = k / 14, px = x0 + Math.cos(a) * L * t, py = y0 + Math.sin(a) * L * t + t * t * 60, lw = (1 - t) * 34 + 6;
        g.beginPath(); g.ellipse(px, py, lw, 7, a + 1.2, 0, 7); g.fill();
        g.beginPath(); g.ellipse(px, py, lw, 7, a - 1.2 + Math.PI, 0, 7); g.fill();
      }
    }
  }) };
  SPRITES.trunk = { w: 190, h: 760, url: sprite(190, 760, (g, w, h) => {
    BLUR(g, 5);
    g.fillStyle = '#17120e'; g.beginPath(); g.moveTo(60, h); g.bezierCurveTo(70, h * 0.6, 50, h * 0.3, 70, -10); g.lineTo(122, -10); g.bezierCurveTo(118, h * 0.4, 140, h * 0.7, 140, h); g.closePath(); g.fill();
    g.fillStyle = '#141c12';
    for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(95 + (rnd() - 0.5) * 120, 80 + rnd() * 200, 40 + rnd() * 30, 16, rnd() * 3, 0, 7); g.fill(); }
  }) };
  SPRITES.leaves = { w: 760, h: 300, url: sprite(760, 300, (g, w, h) => {
    BLUR(g, 5);
    for (let i = 0; i < 80; i++) {
      const x = 40 + rnd() * (w - 80), y = Math.pow(rnd(), 1.6) * (h - 70) * (1 - Math.abs(x / w - 0.5) * 1.4), r = 14 + rnd() * 26;
      g.fillStyle = i % 3 ? '#141e12' : '#1d2a18'; g.beginPath(); g.ellipse(x, y, r, r * 0.55, rnd() * 3, 0, 7); g.fill();
    }
    g.strokeStyle = '#121a10'; g.lineWidth = 3;
    for (let i = 0; i < 6; i++) { const x = 60 + rnd() * (w - 120); g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + 20, h * 0.5, x - 10 + rnd() * 20, h * (0.6 + rnd() * 0.35)); g.stroke(); }
  }) };
  SPRITES.mist = { w: 1400, h: 260, url: sprite(1400, 260, (g, w, h) => {
    g.filter = 'blur(18px)';
    for (let i = 0; i < 26; i++) {
      const rx = 110 + rnd() * 180, ry = 20 + rnd() * 24, x = rx + 50 + rnd() * (w - 2 * rx - 100), y = h * 0.5 + (rnd() - 0.5) * 40;
      g.fillStyle = `rgba(236,238,242,${0.18 + rnd() * 0.2})`; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill();
    }
  }) };
  SPRITES.shaft = { w: 300, h: 900, url: sprite(300, 900, (g, w, h) => {
    const gx = g.createLinearGradient(0, 0, w, 0);
    gx.addColorStop(0, 'rgba(255,255,255,0)'); gx.addColorStop(0.5, 'rgba(255,255,255,1)'); gx.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gx; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-in';
    const gy = g.createLinearGradient(0, 0, 0, h);
    gy.addColorStop(0, 'rgba(0,0,0,.9)'); gy.addColorStop(0.75, 'rgba(0,0,0,.35)'); gy.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gy; g.fillRect(0, 0, w, h);
  }) };
  return SPRITES;
}

export class Cinema {
  constructor(game, frameEl) {
    this.g = game; this.frameEl = frameEl;
    makeSprites();
    const mk = (z, css = '') => { const d = document.createElement('div'); d.style.cssText = `position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:${z};${css}`; game.world.el.appendChild(d); return d; };
    this.shaftEl = mk(2);
    this.fgEl = mk(2);
    this.vignette = mk(6, 'background:radial-gradient(ellipse at 50% 46%, rgba(0,0,0,0) 52%, rgba(12,8,4,.5) 100%)');
    this.memGlow = mk(6, 'display:none;opacity:0;background:radial-gradient(ellipse at 50% 55%, rgba(255,226,170,.0) 30%, rgba(255,214,150,.55) 100%);mix-blend-mode:normal');
    this.items = []; this.shafts = []; this.mists = [];
    this.scale = 1;
    this.resize();
    addEventListener('resize', () => this.resize());
  }
  resize() { this.scale = (this.g.world.el.clientWidth || 1280) / 1280; for (const it of [...this.items, ...this.shafts, ...this.mists]) this._size(it); }
  _size(it) { const S = SPRITES[it.k]; it.el.style.width = (S.w * it.s * this.scale) + 'px'; it.el.style.height = (S.h * it.s * this.scale) + 'px'; }

  /** set up the foreground and light for a level */
  setLevel(L, { tint = '255,236,200' } = {}) {
    this.fgEl.innerHTML = ''; this.shaftEl.innerHTML = ''; this.items = []; this.shafts = []; this.mists = [];
    R = L === this.g.levels.A ? 7 : 19;
    // foreground: out-of-focus plants on a closer plane (moves 1.5x the world)
    const span = (L.place.length * 1280) * 1.5 + 1280;
    const kinds = ['fern', 'trunk', 'fern', 'leaves', 'fern', 'trunk'];
    let x = 380, i = 0;
    while (x < span) {
      const k = kinds[i++ % kinds.length], quiet = (L.fgQuiet || []).some(([a, b]) => x > a && x < b);
      if (!quiet) this._add({ k, x, s: 0.9 + rnd() * 0.5, p: 1.5, top: k === 'leaves', flip: rnd() < 0.5 });
      x += 620 + rnd() * 520;
    }
    for (const s of L.shafts) {
      const e = document.createElement('img'); e.src = SPRITES.shaft.url; e.style.cssText = `position:absolute;left:0;top:0;will-change:transform,opacity;filter:none;opacity:0;transform-origin:50% 0`;
      e.style.background = 'none'; e.style.mixBlendMode = 'normal';
      // tint the white beam with a coloured backdrop multiply is costly; a CSS drop of colour via opacity layering is enough
      e.style.filter = `sepia(1) saturate(1.6) hue-rotate(${L === this.g.levels.A ? 160 : -12}deg) brightness(1.25)`;
      this.shaftEl.appendChild(e);
      const it = { k: 'shaft', x: s.x, s: (s.w / 300) * 1.4, a: s.a, el: e, p: 0.92, ph: rnd() * 6 }; this._size(it); this.shafts.push(it);
    }
    // low mist on two planes, drifting
    for (const m of L.mist || []) for (let k = 0; k < 2; k++) {
      const e = document.createElement('img'); e.src = SPRITES.mist.url; e.alt = '';
      e.style.cssText = `position:absolute;left:0;top:0;will-change:transform;opacity:${m.a}`;
      (m.front ? this.fgEl : this.shaftEl).appendChild(e);
      const it = { k: 'mist', s: m.s ?? 1, el: e, p: m.p, y: m.y, tile: k, drift: m.drift ?? 8, a: m.a }; this._size(it); this.mists.push(it);
    }
    this.light = 1; this.mistK = 1;
  }
  _add(it) {
    const e = document.createElement('img'); e.src = SPRITES[it.k].url; e.alt = '';
    e.style.cssText = 'position:absolute;left:0;top:0;will-change:transform;display:none';
    this.fgEl.appendChild(e); it.el = e; this._size(it); this.items.push(it);
  }
  update(dt, T) {
    this._mist(T);
    const cam = this.g.world.cam, sc = this.scale;
    for (const it of this.items) {
      const S = SPRITES[it.k], w = S.w * it.s, h = S.h * it.s, sx = it.x - cam.x * it.p;
      const vis = sx > -w - 40 && sx < 1320;
      if (vis !== it.vis) { it.vis = vis; it.el.style.display = vis ? '' : 'none'; }
      if (!vis) continue;
      const sy = it.top ? -h * 0.18 - cam.y * 0.08 : 640 - h * 0.82 - cam.y * 0.08;
      it.el.style.transform = `translate3d(${(sx * sc).toFixed(1)}px,${(sy * sc).toFixed(1)}px,0)${it.flip ? ' scaleX(-1)' : ''}`;
    }
    for (const it of this.shafts) {
      const S = SPRITES.shaft, w = S.w * it.s, sx = it.x - cam.x * it.p - w / 2;
      const vis = sx > -w * 1.6 && sx < 1280 + w * 0.6;
      if (vis !== it.vis) { it.vis = vis; it.el.style.display = vis ? '' : 'none'; }
      if (!vis) continue;
      const sy = -60 - cam.y * 0.5;
      it.el.style.transform = `translate3d(${(sx * sc).toFixed(1)}px,${(sy * sc).toFixed(1)}px,0) rotate(-16deg)`;
      it.el.style.opacity = (it.a * this.light * (0.75 + 0.25 * Math.sin(T * 0.6 + it.ph))).toFixed(3);
    }
  }
  _mist(T) {
    const cam = this.g.world.cam, sc = this.scale;
    for (const it of this.mists) {
      const w = SPRITES.mist.w * it.s, span = w * 2, raw = -(cam.x * it.p) + T * it.drift + it.tile * w;
      const sx = ((raw % span) + span) % span - w * 0.5, sy = it.y - cam.y * it.p - SPRITES.mist.h * it.s * 0.5;
      it.el.style.transform = `translate3d(${(sx * sc).toFixed(1)}px,${(sy * sc).toFixed(1)}px,0)`;
      it.el.style.opacity = (it.a * this.mistK).toFixed(3);
    }
  }
  /** the warm haze of remembering, 0..1 */
  memory(k, dur = 1.5) {
    const e = this.memGlow; clearTimeout(this._mt);
    if (k > 0) e.style.display = '';
    e.style.transition = `opacity ${dur}s ease`; e.style.opacity = String(k);
    if (k <= 0) this._mt = setTimeout(() => { e.style.display = 'none'; }, dur * 1000 + 50); // a hidden layer costs nothing to composite
  }
}

/** the drifting logs on the river: plain SVG on the stage, moved each step */
export function makeMovers(stage, L) {
  const g = el('g', {}, stage.layers.bg);
  for (const m of L.movers || []) {
    const w = m.w, r = 13;
    m.el = el('g', {}, g);
    el('ellipse', { cx: 0, cy: r + 8, rx: w / 2 + 10, ry: 6, fill: '#2a4a52', opacity: 0.35 }, m.el);
    el('path', { d: `M${-w / 2},${0} Q0,-3 ${w / 2},0 L${w / 2},${r * 2} Q0,${r * 2 + 3} ${-w / 2},${r * 2} Z`, fill: '#6a5038', stroke: '#2a1d17', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }, m.el);
    el('path', { d: `M${-w / 2 + 10},${r * 0.7} h${w * 0.35} M${-w / 2 + 30},${r * 1.3} h${w * 0.4} M${w * 0.05},${r * 0.5} h${w * 0.3}`, stroke: '#4a3424', 'stroke-width': 1.2, fill: 'none', opacity: 0.7 }, m.el);
    el('ellipse', { cx: w / 2, cy: r, rx: 6, ry: r, fill: '#c8a070', stroke: '#2a1d17', 'stroke-width': 1.2 }, m.el);
    el('path', { d: `M${-w * 0.2},${-1} q8,-8 18,-2 M${w * 0.15},${-1} q6,-6 12,-1`, stroke: '#5a7a34', 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round' }, m.el);
    m.x = m.c; m.v = 0; m.dx = 0;
  }
  return { el: g, remove() { g.remove(); } };
}
export function stepMovers(L, T, dt) {
  for (const m of L.movers || []) {
    const nx = m.c + Math.sin((T / m.period) * Math.PI * 2 + m.phase) * m.amp;
    m.dx = nx - m.x; m.v = dt > 0 ? m.dx / dt : 0; m.x = nx;
    const bob = Math.sin(T * 2.1 + m.phase) * 1.5;
    m.el && m.el.setAttribute('transform', `translate(${m.x.toFixed(1)},${(m.y + bob).toFixed(1)})`);
  }
}

/** the jasmine caught on the thorns: a soft glow that breathes, so the eye finds it */
export function makeJasmine(stage, p) {
  const st = stage, defs = st.defs;
  const gid = 'fs-jglow';
  if (!defs.querySelector('#' + gid)) {
    const rg = el('radialGradient', { id: gid }, defs);
    el('stop', { offset: '0%', 'stop-color': '#fff6d8', 'stop-opacity': 0.9 }, rg);
    el('stop', { offset: '100%', 'stop-color': '#ffe8a8', 'stop-opacity': 0 }, rg);
  }
  const g = el('g', { transform: `translate(${p.x},${p.y})` }, st.layers.bg);
  const glow = el('circle', { r: 34, fill: `url(#${gid})` }, g);
  const flower = el('g', { transform: 'rotate(-12) scale(1.15)' }, g);
  PROPS.jasmine(flower, el);
  return {
    g, update(T) { glow.setAttribute('r', (30 + Math.sin(T * 2.4) * 6).toFixed(1)); glow.setAttribute('opacity', (0.7 + Math.sin(T * 2.4) * 0.3).toFixed(2)); },
    remove() { g.remove(); },
  };
}
