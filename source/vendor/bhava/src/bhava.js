/*!
 * Bhava.js 0.1 — emotive hand-drawn characters and self-drawing worlds.
 *
 * Built by mixing:
 *   GSAP (+ DrawSVGPlugin)  timelines, easing, line reveals
 *   perfect-freehand        pressure-tapered pencil strokes
 *   Rough.js                colored-pencil hatching fills
 *   simplex-noise           organic idle motion, tremble, hand wobble
 *
 * Ideas it encodes (the "why it feels alive" layer):
 *   - Emotions are blends of ~30 face/body parameters, with Navarasa presets.
 *   - Eyes lead, head follows, body follows, arms last (overlapping action).
 *   - Every reaction has anticipation -> overshoot -> settle.
 *   - Characters never freeze: breathing, blinking, saccades, weight shift.
 *   - Cloth and hair are simulated chains, so they lag and flutter (follow-through).
 *   - Lines "boil" on twos like hand-drawn animation.
 *   - The world is drawn stroke by stroke with a pencil, and characters
 *     watch the pencil and react to what appears.
 */
import { gsap } from 'gsap';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { getStroke } from 'perfect-freehand';
import rough from 'roughjs';
import { createNoise2D } from 'simplex-noise';

gsap.registerPlugin(DrawSVGPlugin);
import { frame } from './bhava-frame.js';
import { hooks } from './bhava-addons.js';
import { quality } from './bhava-quality.js';
import { markShapes, MARK_ALIASES, MARK_LOOPS, FACE0, FACE_EXTRA, faceExtra } from './bhava-look.js';
export * from './bhava-look.js';

export const VERSION = '0.1.0';
const NS = 'http://www.w3.org/2000/svg';
let UID = 0;

/* ───────────────────────── utilities ───────────────────────── */

export function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const approach = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** perfect-freehand outline -> SVG path data */
function outlineToPath(pts) {
  if (!pts.length) return '';
  const avg = (a, b) => (a + b) / 2;
  let d = `M${pts[0][0].toFixed(2)},${pts[0][1].toFixed(2)} Q`;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    d += `${x0.toFixed(2)},${y0.toFixed(2)} ${avg(x0, x1).toFixed(2)},${avg(y0, y1).toFixed(2)} `;
  }
  return d + 'Z';
}

export function matStr(m) {
  return `matrix(${m.a.toFixed(4)},${m.b.toFixed(4)},${m.c.toFixed(4)},${m.d.toFixed(4)},${m.e.toFixed(2)},${m.f.toFixed(2)})`;
}

class Emitter {
  constructor() { this._h = {}; }
  on(evt, fn) { (this._h[evt] ||= []).push(fn); return () => this.off(evt, fn); }
  off(evt, fn) { this._h[evt] = (this._h[evt] || []).filter((f) => f !== fn); }
  emit(evt, data) { (this._h[evt] || []).slice().forEach((f) => f(data)); }
}

const wait = (s) => new Promise((r) => gsap.delayedCall(s, r));

/* ───────────────────────── Stage ───────────────────────── */

/* ── Skip writes that change nothing ──
 * A character rewrites its drawing every frame, but most of it is the same as last frame (in a
 * test of six figures, 3 of every 4 attribute writes set the value already there). The browser
 * still treats each write as a change: path data is parsed again and the element is marked for
 * style, layout and paint. While characters update, setAttribute first compares, and skips the
 * write when the value is the same. Nothing else changes: same values, same picture.
 */
const NATIVE_SET = typeof Element !== 'undefined' ? Element.prototype.setAttribute : null;
function setIfChanged(k, v) { if (this.getAttribute(k) !== String(v)) NATIVE_SET.call(this, k, v); }
let guardDepth = 0;
/** Run fn with unchanged attribute writes skipped (Bhava's own character updates use this). */
export function skipUnchangedWrites(fn) {
  if (!NATIVE_SET) return fn();
  if (guardDepth++ === 0) Element.prototype.setAttribute = setIfChanged;
  try { return fn(); } finally { if (--guardDepth === 0) Element.prototype.setAttribute = NATIVE_SET; }
}

/**
 * The paper-on-a-desk world everything lives in.
 * new Stage(container, { width, height, groundY, boil, background })
 */
export class Stage extends Emitter {
  constructor(container, opts = {}) {
    super();
    this.id = `bhava${++UID}`;
    this.width = opts.width ?? 1200;
    this.height = opts.height ?? 700;
    this.groundY = opts.groundY ?? 540;
    this.horizon = opts.horizon ?? 105;
    this.boilEnabled = opts.boil ?? true;
    this.fontFamily = opts.fontFamily ?? 'Kalam, "Comic Sans MS", cursive';
    this.rand = mulberry32(opts.seed ?? 7);
    this.noise = createNoise2D(this.rand);
    this.actors = [];
    this.worlds = [];
    this.wind = opts.wind ?? 12;
    this.time = 0;

    this.svg = el('svg', {
      viewBox: `0 0 ${this.width} ${this.height}`,
      class: 'bhava-stage',
      role: 'img',
      'aria-label': opts.label ?? 'Animated drawing',
      style: 'display:block;width:100%;height:auto;touch-action:manipulation;user-select:none',
    }, container);
    this.defs = el('defs', {}, this.svg);
    this._buildDefs();

    const L = (name, extra = {}) => el('g', { class: `bhava-${name}`, ...extra }, this.svg);
    this.layers = {};
    this.layers.bg = L('bg');
    this.layers.world = L('world', { filter: `url(#${this.id}-boil)` });
    this.layers.shadows = L('shadows');
    this.layers.actors = L('actors');
    this.layers.fx = L('fx', { filter: `url(#${this.id}-boil)` });
    this.layers.pencil = L('pencil');
    this.layers.over = L('over', { 'pointer-events': 'none' });
    this._measure = el('path', { visibility: 'hidden' }, el('g', { visibility: 'hidden' }, this.svg));

    if ((opts.background ?? 'desk') === 'desk') this._buildDesk();
    else el('rect', { width: this.width, height: this.height, fill: opts.background }, this.layers.bg);

    this.setBoil(this.boilEnabled);

    this._boilClock = 0;
    this._boilSeed = 1;
    this.quality = opts.quality ?? 'auto'; // 'auto' drops the line boil if frames get slow
    this.step = opts.step ?? 'auto'; // 'ones' | 'twos' | 'auto' (twos once frames get slow)
    this._twos = this.step === 'twos'; this._slowStep = 0; this._frameNo = 0;
    this._frameMs = 16;
    this._slowFor = 0;
    // What the shared quality controller may change: only what was left on 'auto'.
    this._boilWanted = this.boilEnabled;
    this._autoBoil = this.quality === 'auto';
    this._autoStep = this.step === 'auto';
    // Update rates. Off screen: characters outside the view (plus a margin) only think, about twice a
    // second, and are redrawn the moment they come back. figure.rate (1, 2, 3) or figure.background
    // puts a character on twos or threes; the quality controller raises these on slow devices.
    this.cull = opts.cull ?? true;
    this.cullMargin = opts.cullMargin ?? 140;  // stage units, plus 240 × the character's scale
    this.offscreenRate = opts.offscreenRate ?? 30;
    this.backgroundRate = 2; this.smallRate = 1; this.smallPx = 0;
    this.skipUnchanged = opts.skipUnchanged ?? true; // skip attribute writes that set the value already there
    this.view = { x: 0, y: 0, w: this.width, h: this.height };
    this._pxW = 0;
    this.counts = { updated: 0, skipped: 0, offscreen: 0 };
    const clock = typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
    this._tick = (time, deltaMs) => {
      const dt = Math.min(deltaMs / 1000, 0.05);
      this._frameMs += (deltaMs - this._frameMs) * 0.05;
      const managed = quality.active; // one controller decides for everyone; the old guesses stay off
      if (this.quality === 'auto' && this.boilEnabled && !managed) {
        this._slowFor = this._frameMs > 26 ? this._slowFor + dt : 0;
        if (this._slowFor > 1.5) { this.setBoil(false); this.emit('quality', { boil: false, frameMs: this._frameMs }); }
      }
      this.time += dt;
      this._boilClock += dt;
      if (this.boilEnabled && this._boilClock > 1 / 9) {
        this._boilClock = 0;
        this._boilSeed = (this._boilSeed % 5) + 1;
        this._boilTurbs.forEach((t) => t.setAttribute('seed', this._boilSeed));
      }
      // 'auto' step: if frames stay slow (a phone), characters are redrawn on twos, half of them
      // on each frame, as hand-drawn animation is. Each catches up the time it skipped.
      if (this.step === 'auto' && !this._twos && !managed) {
        this._slowStep = this._frameMs > 20 ? this._slowStep + dt : 0;
        if (this._slowStep > 0.8) { this._twos = true; this.emit('quality', { twos: true, frameMs: this._frameMs }); }
      }
      let t0 = clock();
      if (this.worlds.length) { this.worlds.forEach((w) => w.update(this.time, dt)); const t1 = clock(); frame.mark('world', t1 - t0); t0 = t1; }
      this._frameNo++;
      const twos = this._twos && this.actors.length > 0;
      const C = this.counts; C.updated = C.skipped = C.offscreen = 0;
      const V = this.view, vx0 = V.x, vx1 = V.x + V.w, cull = this.cull;
      const small = this.smallPx > 0 && this.smallRate > 1 && this._pxW > 0, pxPerUnit = small ? this._pxW / V.w : 0;
      const guard = !!(this.skipUnchanged && NATIVE_SET);
      if (guard && guardDepth++ === 0) Element.prototype.setAttribute = setIfChanged;
      try {
      for (let i = 0; i < this.actors.length; i++) {
        const a = this.actors[i];
        let rate = a.rate > 1 ? a.rate : 1;
        if (a.background && this.backgroundRate > rate) rate = this.backgroundRate;
        if (twos && rate < 2) rate = 2;
        if (small) {
          // how big it is on screen picks its detail: lod 0 full, 1 small (lighter cloth, hair), 2 tiny (face on threes)
          const px = (a.scale || 1) * 330 * pxPerUnit;
          if (px < this.smallPx && this.smallRate > rate) rate = this.smallRate;
          a.lod = a.lodFixed ?? (px < this.smallPx * 0.5 ? 2 : px < this.smallPx ? 1 : 0);
        } else a.lod = a.lodFixed ?? 0;
        if (cull && typeof a.x === 'number') {
          const m = this.cullMargin + 240 * (a.scale || 1), dx = a._drawnX ?? a.x;
          // off screen only when both where it is and where it was last drawn are out of view
          const off = (a.x < vx0 - m || a.x > vx1 + m) && (dx < vx0 - m || dx > vx1 + m);
          if (off) { C.offscreen++; rate = Math.max(rate, this.offscreenRate); }
          else if (a.offscreen) rate = 1; // just came into view: draw it now
          a.offscreen = off;
        }
        if (rate > 1 && (i + this._frameNo) % rate) { a._owedDt = (a._owedDt || 0) + dt; C.skipped++; continue; }
        const d = dt + (a._owedDt || 0); a._owedDt = 0;
        a.update(this.time, Math.min(d, 0.07));
        if (hooks.has['figure:update']) hooks.emit('figure:update', a, this.time, Math.min(d, 0.07));
        a._drawnX = a.x;
        C.updated++;
      }
      } finally { if (guard && --guardDepth === 0) Element.prototype.setAttribute = NATIVE_SET; }
      if (this.actors.length) { const t1 = clock(); frame.mark('characters', t1 - t0); t0 = t1; }
      this.emit('tick', { time: this.time, dt });
      if (hooks.has['stage:tick']) hooks.emit('stage:tick', this, dt);
    };
    // One frame for everything: with autoRun (default) the stage is a system of the shared frame,
    // which rides gsap's ticker so tweens and characters move in the same beat.
    // Your own game loop: new Stage(el, { autoRun: false }), then stage.update(dt) every frame,
    // or keep autoRun and call frame.useOwnLoop() once, then frame.tick(dt) every frame.
    this.autoRun = opts.autoRun ?? true;
    this._sys = { name: opts.label === 'actor-skin' ? 'actor skin' : 'stage ' + this.id.replace('bhava', '#'), update: (d) => this.update(d), stage: this };
    if (!frame._driver) { frame._gsap = gsap; frame.attach(gsap.ticker); }
    if (this.autoRun) frame.add(this._sys);
    this._unmanage = quality.manage('stage', this);
    hooks.emit('stage:create', this);
    // the stage's size on screen, for "small on screen" (read when it changes, never per frame)
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver((es) => { for (const e of es) this._pxW = e.contentRect.width; });
      this._ro.observe(this.svg);
    }

    this.pointer = null;
    this.svg.addEventListener('pointermove', (e) => { this.pointer = this.toLocal(e); });
    this.svg.addEventListener('pointerleave', () => { this.pointer = null; });
    this.svg.addEventListener('pointerdown', (e) => this.emit('tap', this.toLocal(e)));
  }

  toLocal(e) {
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(this.svg.getScreenCTM().inverse());
    return { x: pt.x, y: pt.y };
  }

  setBoil(on) {
    this.boilEnabled = on;
    const f = on ? `url(#${this.id}-boil)` : null;
    [this.layers.world, this.layers.fx].forEach((g) => (f ? g.setAttribute('filter', f) : g.removeAttribute('filter')));
    this.actors.forEach((a) => a._applyFilter());
  }

  samplePath(d, step = 3) {
    this._measure.setAttribute('d', d);
    const len = this._measure.getTotalLength();
    const n = Math.max(2, Math.ceil(len / step));
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const p = this._measure.getPointAtLength((i / n) * len);
      pts.push([p.x, p.y]);
    }
    return { pts, len };
  }

  /** Advance one frame by dt seconds. Use it with { autoRun: false } to drive Bhava from your own loop. */
  update(dt) { if (!this.paused) this._tick(this.time * 1000, dt * 1000); return this; }
  pause() { frame.remove(this._sys); this.paused = true; }
  resume() { if (this.paused) { if (this.autoRun) frame.add(this._sys); this.paused = false; } }
  destroy() { hooks.emit('stage:destroy', this); frame.remove(this._sys); this._unmanage?.(); this._ro?.disconnect(); this.svg.remove(); }
  /** 'ones' | 'twos' | 'auto' */
  setStep(s) { this.step = s; if (s !== 'auto') this._twos = s === 'twos'; return this; }
  /** The part of the stage on screen, in stage units (a camera calls this). Characters outside it stop redrawing. */
  setView(x, y, w, h) {
    const V = this.view;
    if (V.x === x && V.y === y && V.w === w && V.h === h) return this;
    V.x = x; V.y = y; V.w = w; V.h = h;
    this.svg.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
    return this;
  }

  _buildDefs() {
    const id = this.id, d = this.defs;
    // line boil: displacement that changes seed ~9x/second, like drawing on twos
    const boil = el('filter', { id: `${id}-boil`, x: '-5%', y: '-5%', width: '110%', height: '110%' }, d);
    const t1 = el('feTurbulence', { type: 'turbulence', baseFrequency: '0.03', numOctaves: 2, seed: 1, result: 'n' }, boil);
    el('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: 2.6, xChannelSelector: 'R', yChannelSelector: 'G' }, boil);

    // actors: boil + paper-cutout drop shadow
    const act = el('filter', { id: `${id}-actor`, x: '-30%', y: '-20%', width: '160%', height: '140%' }, d);
    const t2 = el('feTurbulence', { type: 'turbulence', baseFrequency: '0.03', numOctaves: 2, seed: 1, result: 'n' }, act);
    el('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: 2.2, xChannelSelector: 'R', yChannelSelector: 'G', result: 'b' }, act);
    el('feDropShadow', { in: 'b', dx: 4, dy: 5, stdDeviation: 3.5, 'flood-color': '#2a1608', 'flood-opacity': 0.32 }, act);
    const actPlain = el('filter', { id: `${id}-actor-plain`, x: '-30%', y: '-20%', width: '160%', height: '140%' }, d);
    el('feDropShadow', { dx: 4, dy: 5, stdDeviation: 3.5, 'flood-color': '#2a1608', 'flood-opacity': 0.32 }, actPlain);
    this._boilTurbs = [t1, t2];

    // colored-pencil grain: knocks speckles out of fills so paper shows through
    const grain = el('filter', { id: `${id}-grain`, x: 0, y: 0, width: '100%', height: '100%' }, d);
    el('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.9', numOctaves: 2, seed: 3, result: 'g' }, grain);
    el('feColorMatrix', { in: 'g', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 1.55', result: 'a' }, grain);
    el('feComposite', { in: 'SourceGraphic', in2: 'a', operator: 'in' }, grain);

    const soft = el('filter', { id: `${id}-soft`, x: '-50%', y: '-50%', width: '200%', height: '200%' }, d);
    el('feGaussianBlur', { stdDeviation: 4 }, soft);
    const dof = el('filter', { id: `${id}-dof`, x: '-20%', y: '-20%', width: '140%', height: '140%' }, d);
    el('feGaussianBlur', { stdDeviation: 16 }, dof);

    const paperNoise = el('filter', { id: `${id}-paper` }, d);
    el('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.75', numOctaves: 3, seed: 9 }, paperNoise);
    el('feColorMatrix', { type: 'matrix', values: '0 0 0 0 0.35  0 0 0 0 0.27  0 0 0 0 0.18  0 0 0 0.3 0' }, paperNoise);

    // pencil shading pattern used on costumes
    const hatch = el('pattern', { id: `${id}-hatch`, width: 5, height: 5, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(35)' }, d);
    el('line', { x1: 0, y1: 0, x2: 0, y2: 5, stroke: 'rgba(40,20,10,0.16)', 'stroke-width': 1.3 }, hatch);

    const grad = (gid, stops, attrs = {}, tag = 'linearGradient') => {
      const g = el(tag, { id: `${id}-${gid}`, ...attrs }, d);
      stops.forEach(([o, c, op = 1]) => el('stop', { offset: o, 'stop-color': c, 'stop-opacity': op }, g));
      return g;
    };
    grad('desk', [[0, '#2b2019'], [1, '#5e4532']], { x1: 0, y1: 0, x2: 0, y2: 1 });
    grad('paperfill', [[0, '#e2d8c6'], [0.3, '#f1eadc'], [1, '#e0d5c1']], { x1: 0, y1: 0, x2: 0, y2: 1 });
    grad('lamp', [[0, '#fff3d6', 0.55], [1, '#fff3d6', 0]], { cx: 0.62, cy: 0.35, r: 0.6 }, 'radialGradient');
    grad('vignette', [[0.6, '#1a0e06', 0], [1, '#1a0e06', 0.34]], { cx: 0.5, cy: 0.5, r: 0.75 }, 'radialGradient');
    grad('void', [[0, '#3a4fb8'], [0.6, '#16205a'], [1, '#090d2c']], { cx: 0.5, cy: 0.45, r: 0.7 }, 'radialGradient');
  }

  _buildDesk() {
    const { width: W, height: H, horizon: hz, id } = this, bg = this.layers.bg, r = this.rand;
    el('rect', { width: W, height: H, fill: `url(#${id}-desk)` }, bg);
    const far = el('g', { filter: `url(#${id}-dof)` }, bg);
    const lights = ['#f2b46b', '#c98a4b', '#7fa3b8', '#e8c48f', '#a7643a'];
    for (let i = 0; i < 9; i++) {
      el('circle', { cx: r() * W, cy: 10 + r() * (hz - 20), r: 16 + r() * 36, fill: lights[i % lights.length], opacity: 0.25 + r() * 0.3 }, far);
    }
    // blurred pencils lying at the back of the desk
    el('rect', { x: W * 0.58, y: hz - 46, width: W * 0.36, height: 22, rx: 10, fill: '#e07a22', opacity: 0.85 }, far);
    el('rect', { x: W * 0.62, y: hz - 20, width: W * 0.33, height: 18, rx: 9, fill: '#d86d1c', opacity: 0.8 }, far);
    el('rect', { x: W * 0.05, y: hz - 30, width: W * 0.12, height: 26, rx: 6, fill: '#efe9df', opacity: 0.7 }, far);
    // paper sheet, edge softened (shallow depth of field)
    const paperD = `M-60,${hz + 8} L${W + 60},${hz - 6} L${W + 120},${H + 20} L-120,${H + 20} Z`;
    el('path', { d: paperD, fill: `url(#${id}-paperfill)` }, bg);
    const cp = el('clipPath', { id: `${id}-paperclip` }, this.defs);
    el('path', { d: paperD }, cp);
    el('rect', { width: W, height: H, filter: `url(#${id}-paper)`, 'clip-path': `url(#${id}-paperclip)`, opacity: 0.45 }, bg);
    el('rect', { x: 0, y: hz - 24, width: W, height: 48, fill: '#e2d8c6', opacity: 0.55, filter: `url(#${id}-dof)` }, bg);
    el('rect', { width: W, height: H, fill: `url(#${id}-lamp)`, style: 'mix-blend-mode:soft-light' }, bg);
    el('rect', { width: W, height: H, fill: `url(#${id}-vignette)` }, this.layers.over);
  }
}

/* ───────────────────────── Pencil ───────────────────────── */

export class Pencil {
  constructor(stage, opts = {}) {
    this.stage = stage;
    this.x = stage.width + 260; this.y = stage.height + 160; this.lift = 1;
    this.angle = opts.angle ?? -38;
    this.g = el('g', { class: 'bhava-pencil', 'pointer-events': 'none', opacity: 0 }, stage.layers.pencil);
    this.shadow = el('g', {}, this.g);
    el('line', { x1: 0, y1: 0, x2: 330, y2: 0, stroke: '#2a1608', 'stroke-width': 13, 'stroke-linecap': 'round', opacity: 0.22, filter: `url(#${stage.id}-soft)` }, this.shadow);
    this.body = el('g', {}, this.g);
    const b = this.body, c = opts.color ?? '#f08a24';
    el('path', { d: 'M34,-8 L10,-2.4 L10,2.4 L34,8 Z', fill: '#e9c79d' }, b);
    el('path', { d: 'M10,-2.4 L0,0 L10,2.4 Z', fill: '#3a3634' }, b);
    el('rect', { x: 34, y: -8, width: 236, height: 16, fill: c }, b);
    el('rect', { x: 34, y: -8, width: 236, height: 5, fill: '#fff', opacity: 0.25 }, b);
    el('rect', { x: 34, y: 3, width: 236, height: 5, fill: '#000', opacity: 0.14 }, b);
    el('path', { d: 'M34,-8 Q30,-4 34,-2 Q30,1 34,3 Q30,6 34,8', fill: c }, b);
    el('rect', { x: 270, y: -8.5, width: 22, height: 17, fill: '#c8c2b6' }, b);
    el('path', { d: 'M275,-8 v16 M281,-8 v16 M287,-8 v16', stroke: '#9b958a', 'stroke-width': 1 }, b);
    el('rect', { x: 292, y: -8, width: 22, height: 16, rx: 4, fill: '#e58f8a' }, b);
    this.visible = false;
    this.render();
  }
  at(x, y) { this.x = x; this.y = y; this.render(); }
  render() {
    const l = this.lift;
    this.body.setAttribute('transform', `translate(${this.x.toFixed(1)},${(this.y - l * 16).toFixed(1)}) rotate(${this.angle})`);
    this.shadow.setAttribute('transform', `translate(${(this.x + 4 + l * 26).toFixed(1)},${(this.y + 3 + l * 8).toFixed(1)}) rotate(${this.angle + 14})`);
    this.shadow.setAttribute('opacity', (1 - l * 0.5).toFixed(2));
  }
  show() {
    if (this.visible) return Promise.resolve();
    this.visible = true;
    gsap.set(this.g, { opacity: 1 });
    return Promise.resolve();
  }
  hide() {
    if (!this.visible) return Promise.resolve();
    this.visible = false;
    return new Promise((r) => gsap.to(this, {
      x: this.stage.width + 280, y: this.stage.height + 180, lift: 1, duration: 0.7, ease: 'power2.in',
      onUpdate: () => this.render(), onComplete: () => { gsap.set(this.g, { opacity: 0 }); r(); },
    }));
  }
  /** lift, travel, put down */
  travel(x, y) {
    const dist = Math.hypot(x - this.x, y - this.y);
    if (dist < 6) return Promise.resolve();
    const dur = clamp(dist / 1400, 0.06, 0.55);
    gsap.killTweensOf(this);
    return new Promise((r) => {
      gsap.timeline({ onUpdate: () => this.render(), onComplete: r })
        .to(this, { lift: 1, duration: dur * 0.35, ease: 'power1.out' }, 0)
        .to(this, { x, y, duration: dur, ease: 'power2.inOut' }, 0)
        .to(this, { lift: 0, duration: dur * 0.35, ease: 'power2.in' }, dur * 0.65);
    });
  }
}

/* ───────────────────────── World (self-drawing) ───────────────────────── */

const PREFABS = {};
/** Register your own drawable: definePrefab('kite', (opts, world) => spec) */
export function definePrefab(name, fn) { PREFABS[name] = fn; }
export const prefabs = PREFABS;

export class World extends Emitter {
  constructor(stage, opts = {}) {
    super();
    this.stage = stage;
    this.layer = el('g', { class: 'bhava-world-items' }, stage.layers.world);
    this.pencil = new Pencil(stage, opts.pencil);
    this.ink = opts.ink ?? '#2a1f1d';
    this.speed = opts.speed ?? 1;
    this.items = [];
    this.gen = rough.generator();
    this._idle = null;
    this._queue = Promise.resolve();
    stage.worlds.push(this);
  }

  update(t, dt) { this.items.forEach((it) => it.update && it.update(t, dt, this)); }

  /** Draw a registered prefab. Calls are queued, so `world.draw(a); world.draw(b)` draws a then b. */
  draw(name, opts = {}) {
    const fn = PREFABS[name];
    if (!fn) throw new Error(`Bhava: unknown prefab "${name}"`);
    return this.sketch(fn({ ...opts }, this), opts);
  }

  /** Draw a spec: { outline:[d|{d,size,color,mode}], fills:[{d,color,angle,gap,solid}], mood, intensity, focus, setup(item) } */
  sketch(spec, opts = {}) {
    const run = async () => {
      if (this._idle) this._idle.kill();
      // depth: 0 = far (sun, mountains), 1 = sky & ground line, 2 = things standing on the ground
      const depth = opts.depth ?? spec.depth ?? 2;
      const item = { spec, name: spec.name, depth, g: el('g', { class: 'bhava-item' }), focus: spec.focus };
      const after = this.items.find((i) => i.depth > depth && i.g.parentNode === this.layer);
      this.layer.insertBefore(item.g, after ? after.g : null);
      item.fillG = el('g', {}, item.g);
      item.lineG = el('g', {}, item.g);
      this.items.push(item);
      this.emit('start', { item, focus: spec.focus });
      await this.pencil.show();
      for (const o of spec.outline || []) {
        if (item.removed) break;
        const s = typeof o === 'string' ? { d: o } : o;
        if (s.mode === 'line') await this._quickLine(s, item.lineG);
        else await this._stroke(s, item.lineG);
      }
      for (const f of spec.fills || []) { if (item.removed) break; await this._fill(f, item.fillG); }
      if (item.removed) { this._idle = gsap.delayedCall(0.6, () => this.pencil.hide()); return item; }
      if (spec.setup) spec.setup(item, this);
      const mood = opts.mood !== undefined ? opts.mood : spec.mood;
      this.emit('drawn', { item, mood, intensity: opts.intensity ?? spec.intensity ?? 1, focus: spec.focus });
      this._idle = gsap.delayedCall(opts.keepPencil ? 9999 : 1.1, () => this.pencil.hide());
      return item;
    };
    const p = this._queue.then(run);
    this._queue = p.catch(() => {});
    return p;
  }

  async _stroke(s, parent) {
    const st = this.stage, pen = this.pencil;
    const { pts, len } = st.samplePath(s.d, 2.5);
    const wob = s.wobble ?? 0.7, seed = st.rand() * 100;
    pts.forEach((p, i) => { p[0] += st.noise(i * 0.04, seed) * wob; p[1] += st.noise(seed, i * 0.04) * wob; });
    const size = s.size ?? 3.4;
    const path = el('path', { fill: s.color ?? this.ink, opacity: s.opacity ?? 0.92 }, parent);
    await pen.travel(pts[0][0], pts[0][1]);
    const dur = (s.duration ?? clamp(len / 820, 0.14, 2.2)) / this.speed;
    const o = { p: 0 };
    const opt = { size, thinning: 0.6, smoothing: 0.55, streamline: 0.3, simulatePressure: true, start: { taper: size * 5, cap: true } };
    return new Promise((r) => gsap.to(o, {
      p: 1, duration: dur, ease: 'power1.inOut',
      onUpdate: () => {
        const n = Math.max(2, Math.ceil(o.p * pts.length));
        const done = o.p >= 1;
        const outline = getStroke(pts.slice(0, n), { ...opt, last: done, end: { taper: done ? size * 4 : 0, cap: true } });
        path.setAttribute('d', outlineToPath(outline));
        const tip = pts[n - 1];
        pen.at(tip[0], tip[1]);
        this.emit('stroke', { x: tip[0], y: tip[1] });
      },
      onComplete: r,
    }));
  }

  async _quickLine(s, parent) {
    const p = el('path', { d: s.d, fill: 'none', stroke: s.color ?? this.ink, 'stroke-width': s.size ?? 2, 'stroke-linecap': 'round', opacity: 0.85 }, parent);
    const L = p.getTotalLength();
    const a = p.getPointAtLength(0);
    await this.pencil.travel(a.x, a.y);
    const dur = (s.duration ?? clamp(L / 1200, 0.05, 0.6)) / this.speed;
    const o = { p: 0 };
    gsap.set(p, { drawSVG: '0%' });
    return new Promise((r) => gsap.to(o, {
      p: 1, duration: dur, ease: 'none', onComplete: r,
      onUpdate: () => {
        gsap.set(p, { drawSVG: `0% ${(o.p * 100).toFixed(2)}%` });
        const q = p.getPointAtLength(o.p * L);
        this.pencil.at(q.x, q.y);
        this.emit('stroke', { x: q.x, y: q.y });
      },
    }));
  }

  async _fill(f, parent) {
    const st = this.stage;
    const color = f.color ?? '#e07b39';
    const solid = el('path', { d: f.d, fill: color, opacity: 0, filter: `url(#${st.id}-grain)` }, parent);
    const drawable = this.gen.path(f.d, {
      fill: color, fillStyle: f.style ?? 'hachure', hachureAngle: f.angle ?? -41, hachureGap: f.gap ?? 4.2,
      fillWeight: f.weight ?? 1.7, roughness: f.roughness ?? 1.1, stroke: 'none', seed: Math.floor(st.rand() * 1e5),
    });
    const hg = el('g', { opacity: f.hatchOpacity ?? 0.8, filter: `url(#${st.id}-grain)` }, parent);
    const segs = [];
    this.gen.toPaths(drawable).forEach((pi) => {
      if (pi.fill && pi.fill !== 'none') return;
      pi.d.split(/(?=M)/).forEach((part) => {
        if (part.trim().length < 6) return;
        segs.push(el('path', { d: part, fill: 'none', stroke: color, 'stroke-width': pi.strokeWidth ?? 1.7, 'stroke-linecap': 'round' }, hg));
      });
    });
    const total = (f.duration ?? clamp(segs.length * 0.028, 0.35, 1.8)) / this.speed;
    const each = total / Math.max(1, segs.length);
    gsap.to(solid, { opacity: f.solid ?? 0.4, duration: total, ease: 'power1.in' });
    const first = segs[0] && segs[0].getPointAtLength(0);
    if (first) await this.pencil.travel(first.x, first.y);
    const tl = gsap.timeline();
    segs.forEach((seg, i) => {
      const L = seg.getTotalLength();
      const rev = i % 2 === 1; // zig-zag like a real hand
      tl.fromTo(seg, { drawSVG: rev ? '100% 100%' : '0% 0%' }, {
        drawSVG: '0% 100%', duration: each, ease: 'none',
        onUpdate: () => {
          const t = tl.time(); // keep pencil on the active hatch
          const prog = clamp((t - i * each) / each, 0, 1);
          const q = seg.getPointAtLength((rev ? 1 - prog : prog) * L);
          this.pencil.at(q.x, q.y);
          this.emit('stroke', { x: q.x, y: q.y });
        },
      }, i * each);
    });
    return new Promise((r) => tl.eventCallback('onComplete', r));
  }

  remove(item, dur = 0.5) {
    item.removed = true;
    this.items = this.items.filter((i) => i !== item);
    if (item.kill) item.kill();
    gsap.to(item.g, { opacity: 0, duration: dur, onComplete: () => item.g.remove() });
  }
  clear(dur = 0.6) { [...this.items].forEach((i) => this.remove(i, dur)); }
  find(name) { return this.items.filter((i) => i.name === name); }
}

/* ───────── prefab geometry helpers ───────── */

function blobPath(cx, cy, rx, ry, bumps, rnd, puff = 1.45, flatBottom = false) {
  const pts = [];
  for (let i = 0; i < bumps; i++) {
    const a = Math.PI * 0.5 + (i / bumps) * Math.PI * 2 + (rnd() - 0.5) * 0.25;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry * (flatBottom && Math.sin(a) > 0 ? 0.55 : 1)]);
  }
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    const k = puff + (rnd() - 0.5) * 0.2;
    d += ` Q${(cx + (mx - cx) * k).toFixed(1)},${(cy + (my - cy) * k).toFixed(1)} ${q[0].toFixed(1)},${q[1].toFixed(1)}`;
  }
  return d + ' Z';
}
function circlePath(cx, cy, r, start = -110, sweep = 375) {
  const a0 = (start * Math.PI) / 180, steps = 24;
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((sweep * Math.PI) / 180) * (i / steps);
    const rr = r * (1 + Math.sin(i * 0.7) * 0.01);
    d += `${i ? ' L' : 'M'}${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`;
  }
  return d;
}

definePrefab('ground', (o, w) => {
  const st = w.stage, y = o.y ?? st.groundY, x1 = o.x1 ?? 30, x2 = o.x2 ?? st.width - 30, r = st.rand;
  const ticks = [];
  for (let x = x1 + 20; x < x2 - 10; x += 26 + r() * 22) {
    const yy = y + 8 + r() * 10;
    ticks.push({ d: `M${x.toFixed(1)},${yy.toFixed(1)} l${(6 + r() * 6).toFixed(1)},${(r() * 2 - 1).toFixed(1)}`, mode: 'line', size: 1.6, duration: 0.05 });
  }
  return {
    name: 'ground', depth: 1,
    outline: [{ d: `M${x1},${y} C${x1 + (x2 - x1) * 0.3},${y - 3} ${x1 + (x2 - x1) * 0.6},${y + 3} ${x2},${y - 1}`, size: 3, duration: 1.1 }, ...ticks],
    focus: { x: (x1 + x2) / 2, y }, mood: o.mood ?? null,
  };
});

definePrefab('sun', (o, w) => {
  const x = o.x ?? 900, y = o.y ?? 190, r = o.r ?? 56;
  return {
    name: 'sun', depth: 0, outline: [{ d: circlePath(x, y, r), size: 3.2 }],
    fills: [{ d: circlePath(x, y, r - 2, 0, 360) + ' Z', color: o.color ?? '#f08a2c', angle: -30, gap: 3.4, solid: 0.6 }],
    focus: { x, y }, mood: o.mood ?? 'hasya', intensity: o.intensity ?? 0.7,
    setup(item) { gsap.to(item.g, { scale: 1.03, svgOrigin: `${x} ${y}`, duration: 2.4, yoyo: true, repeat: -1, ease: 'sine.inOut' }); item.kill = () => gsap.killTweensOf(item.g); },
  };
});

definePrefab('tree', (o, w) => {
  const st = w.stage, x = o.x ?? 150, base = o.y ?? st.groundY, h = o.h ?? 250, r = st.rand;
  const top = base - h * 0.55, cw = h * 0.42;
  const canopy = blobPath(x, base - h * 0.72, cw, h * 0.3, 9, r);
  const trunk = `M${x - 9},${base} C${x - 7},${base - h * 0.2} ${x - 10},${top + 20} ${x - 6},${top} L${x + 7},${top} C${x + 9},${top + 20} ${x + 7},${base - h * 0.2} ${x + 11},${base} Z`;
  const item = {
    name: 'tree',
    outline: [{ d: `M${x - 9},${base} C${x - 7},${base - h * 0.2} ${x - 10},${top + 20} ${x - 6},${top}`, size: 3 },
      { d: `M${x + 11},${base} C${x + 7},${base - h * 0.2} ${x + 9},${top + 20} ${x + 7},${top}`, size: 3 },
      { d: canopy, size: 3.2 }],
    fills: [{ d: trunk, color: '#8a5a33', angle: 80, gap: 3.2, solid: 0.5 }, { d: canopy, color: o.color ?? '#5f9e3a', angle: -45, gap: 4, solid: 0.45 }],
    focus: { x, y: base - h * 0.7 }, mood: o.mood ?? 'shanta', intensity: o.intensity ?? 0.5,
    setup(it, world) {
      const ph = r() * 10;
      it.update = (t) => { const a = Math.sin(t * 1.3 + ph) * 0.6 + world.stage.noise(t * 0.4, ph) * world.stage.wind * 0.06; it.g.setAttribute('transform', `rotate(${a.toFixed(2)} ${x} ${base})`); };
    },
  };
  return item;
});

definePrefab('mountains', (o, w) => {
  const st = w.stage, x1 = o.x1 ?? 260, x2 = o.x2 ?? 760, y = o.y ?? st.groundY - 30, h = o.h ?? 120, r = st.rand;
  const n = o.peaks ?? 4, pts = [[x1, y]];
  for (let i = 0; i < n; i++) {
    const px = x1 + ((i + 0.5) / n) * (x2 - x1), vx = x1 + ((i + 1) / n) * (x2 - x1);
    pts.push([px + (r() - 0.5) * 20, y - h * (0.55 + r() * 0.45)]);
    if (i < n - 1) pts.push([vx, y - h * (0.15 + r() * 0.2)]);
  }
  pts.push([x2, y]);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i];
    d += ` Q${((p[0] + q[0]) / 2 + (r() - 0.5) * 8).toFixed(1)},${((p[1] + q[1]) / 2 - 4).toFixed(1)} ${q[0].toFixed(1)},${q[1].toFixed(1)}`;
  }
  return {
    name: 'mountains', depth: 0, outline: [{ d, size: 3 }],
    fills: [{ d: d + ' Z', color: o.color ?? '#5d8fc4', angle: -60, gap: 4.4, solid: 0.45 }],
    focus: { x: (x1 + x2) / 2, y: y - h * 0.6 }, mood: o.mood ?? 'shanta', intensity: o.intensity ?? 0.4,
  };
});

function cloudSpec(o, w, dark) {
  const st = w.stage, x = o.x ?? 640, y = o.y ?? 140, cw = o.w ?? 120;
  const d = blobPath(x, y, cw, cw * 0.38, 8, st.rand, 1.55, true);
  return {
    d, x, y, cw,
    outline: [{ d, size: 3 }],
    fills: [{ d, color: dark ? '#5e6672' : '#a9bfd6', angle: -20, gap: 3.6, solid: dark ? 0.55 : 0.35 }],
  };
}
definePrefab('cloud', (o, w) => {
  const c = cloudSpec(o, w, false);
  return {
    name: 'cloud', depth: 1, outline: c.outline, fills: c.fills, focus: { x: c.x, y: c.y }, mood: o.mood ?? null,
    setup(it) { const ph = Math.random() * 6; it.update = (t) => it.g.setAttribute('transform', `translate(${(Math.sin(t * 0.25 + ph) * 18).toFixed(1)},0)`); },
  };
});
definePrefab('rain', (o, w) => {
  const c = cloudSpec(o, w, true), st = w.stage, groundY = o.groundY ?? st.groundY;
  return {
    name: 'rain', depth: 1, outline: c.outline, fills: c.fills, focus: { x: c.x, y: c.y + 40 }, mood: o.mood ?? 'karuna', intensity: o.intensity ?? 0.8,
    setup(it) {
      const g = el('g', { stroke: '#4d6a8a', 'stroke-width': 1.8, 'stroke-linecap': 'round', opacity: 0.85 }, it.g);
      const drops = [];
      for (let i = 0; i < (o.drops ?? 28); i++) {
        const dx = c.x + (Math.random() - 0.5) * c.cw * 1.6;
        drops.push({ x: dx, y: c.y + 20 + Math.random() * (groundY - c.y), v: 380 + Math.random() * 160, n: el('line', {}, g) });
      }
      it.rainRect = { x1: c.x - c.cw * 0.8, x2: c.x + c.cw * 0.8, y1: c.y, y2: groundY };
      it.update = (t, dt) => drops.forEach((d) => {
        d.y += d.v * dt;
        if (d.y > groundY) { d.y = c.y + 22; }
        d.n.setAttribute('x1', d.x); d.n.setAttribute('x2', d.x - 2);
        d.n.setAttribute('y1', d.y); d.n.setAttribute('y2', d.y + 12);
      });
    },
  };
});

definePrefab('flower', (o, w) => {
  const st = w.stage, x = o.x ?? 300, base = o.y ?? st.groundY, h = o.h ?? 46, cy = base - h, pr = o.r ?? 7;
  const petals = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    petals.push(circlePath(x + Math.cos(a) * pr * 1.4, cy + Math.sin(a) * pr * 1.4, pr, -100, 360) + ' Z');
  }
  return {
    name: 'flower',
    outline: [{ d: `M${x},${base} C${x - 4},${base - h * 0.4} ${x + 4},${base - h * 0.7} ${x},${cy}`, size: 2.6 },
      { d: `M${x},${base - h * 0.35} q12,-10 18,-4 q-8,9 -18,4`, size: 2.2 }, ...petals.map((d) => ({ d, size: 2.2, duration: 0.18 }))],
    fills: [...petals.map((d) => ({ d, color: o.color ?? '#f4f0f6', angle: 30, gap: 2.4, solid: 0.7, duration: 0.2 })),
      { d: circlePath(x, cy, pr * 0.8, 0, 360) + ' Z', color: '#f2b51d', gap: 2, solid: 0.8, duration: 0.2 }],
    focus: { x, y: cy }, mood: o.mood ?? 'shringara', intensity: o.intensity ?? 0.8,
  };
});

definePrefab('kite', (o, w) => {
  const x = o.x ?? 700, y = o.y ?? 150, s = o.size ?? 1;
  const kite = `M${x},${y - 30 * s} L${x + 22 * s},${y} L${x},${y + 34 * s} L${x - 22 * s},${y} Z`;
  const spars = `M${x},${y - 30 * s} L${x},${y + 34 * s} M${x - 22 * s},${y} L${x + 22 * s},${y}`;
  const tail = `M${x},${y + 34 * s} q-10,16 0,30 q10,16 0,30`;
  const bows = [0, 1, 2].map((i) => { const by = y + (46 + i * 22) * s, bx = x + (i % 2 ? 4 : -4) * s; return `M${bx - 7 * s},${by - 4 * s} L${bx + 7 * s},${by + 4 * s} L${bx + 7 * s},${by - 4 * s} L${bx - 7 * s},${by + 4 * s} Z`; });
  const string = `M${x},${y + 4 * s} Q${x - 60 * s},${y + 140 * s} ${o.toX ?? x - 120 * s},${o.toY ?? w.stage.groundY}`;
  return {
    name: 'kite', depth: 1,
    outline: [{ d: kite, size: 3 }, { d: spars, size: 2 }, { d: tail, size: 2.2 }, ...bows.map((d) => ({ d, size: 1.8, duration: 0.12 })), { d: string, size: 1.4, duration: 0.5 }],
    fills: [{ d: kite, color: o.color ?? '#e2553b', angle: 25, gap: 3, solid: 0.65 }, ...bows.map((d) => ({ d, color: '#f2b51d', gap: 2, solid: 0.8, duration: 0.12 }))],
    focus: { x, y }, mood: o.mood ?? 'hasya', intensity: o.intensity ?? 0.7,
    setup(it) { const ph = Math.random() * 6; it.update = (t) => it.g.setAttribute('transform', `translate(${(Math.sin(t * 0.9 + ph) * 10).toFixed(1)},${(Math.cos(t * 1.3 + ph) * 6).toFixed(1)}) rotate(${(Math.sin(t * 1.1 + ph) * 4).toFixed(1)} ${x} ${y})`); },
  };
});

definePrefab('house', (o, w) => {
  const st = w.stage, x = o.x ?? 640, base = o.y ?? st.groundY, wd = o.w ?? 110, h = wd * 0.6;
  const L = x - wd / 2, R = x + wd / 2, top = base - h;
  const walls = `M${L},${base} L${L},${top} L${R},${top} L${R},${base} Z`;
  const roof = `M${L - 14},${top + 2} L${x - wd * 0.1},${top - h * 0.55} L${R + 10},${top - h * 0.5} L${R + 16},${top + 2} Z`;
  const door = `M${x - 10},${base} L${x - 10},${base - h * 0.55} L${x + 10},${base - h * 0.55} L${x + 10},${base}`;
  return {
    name: 'house', outline: [{ d: walls, size: 3 }, { d: roof, size: 3 }, { d: door, size: 2.6 }, { d: `M${R - 30},${top + 14} h18 v14 h-18 Z`, size: 2.2 }],
    fills: [{ d: walls, color: '#ead9b8', angle: 10, gap: 4, solid: 0.5 }, { d: roof, color: '#c4532d', angle: -35, gap: 3.2, solid: 0.55 }, { d: door + ' Z', color: '#7a4a2a', gap: 2.6, solid: 0.6 }],
    focus: { x, y: top }, mood: o.mood ?? 'shanta', intensity: o.intensity ?? 0.7,
  };
});

definePrefab('birds', (o, w) => {
  const x = o.x ?? 760, y = o.y ?? 120, n = o.count ?? 3, r = w.stage.rand;
  const birds = [];
  for (let i = 0; i < n; i++) {
    const bx = x + i * 34 + r() * 14, by = y + (r() - 0.5) * 30, s = 0.8 + r() * 0.4;
    birds.push({ bx, by, s, d: `M${bx - 12 * s},${by - 4 * s} Q${bx - 5 * s},${by - 9 * s} ${bx},${by} Q${bx + 5 * s},${by - 9 * s} ${bx + 12 * s},${by - 4 * s}` });
  }
  return {
    name: 'birds', depth: 1, outline: birds.map((b) => ({ d: b.d, size: 2.6, duration: 0.25 })),
    focus: { x: x + n * 15, y }, mood: o.mood ?? 'adbhuta', intensity: o.intensity ?? 0.6,
    setup(it, world) {
      const paths = [...it.lineG.children];
      const ph = birds.map(() => Math.random() * 6);
      let t0 = null;
      it.update = (t) => {
        if (t0 == null) t0 = t;
        const k = t - t0;
        paths.forEach((p, i) => {
          const flap = 0.55 + Math.abs(Math.sin(k * 9 + ph[i])) * 0.6;
          const dx = o.flyAway === false ? Math.sin(k + ph[i]) * 10 : k * (60 + i * 12);
          const dy = o.flyAway === false ? Math.cos(k * 1.3 + ph[i]) * 6 : -k * 18 + Math.sin(k * 2 + ph[i]) * 6;
          p.setAttribute('transform', `translate(${dx.toFixed(1)},${dy.toFixed(1)}) translate(${birds[i].bx},${birds[i].by}) scale(1,${flap.toFixed(2)}) translate(${-birds[i].bx},${-birds[i].by})`);
        });
        it.focus = { x: x + n * 15 + (o.flyAway === false ? 0 : k * 66), y: y - k * 18 };
        if (k > 14) world.remove(it, 0.1);
      };
    },
  };
});

definePrefab('door', (o, w) => {
  const st = w.stage, x = o.x ?? 820, base = o.y ?? st.groundY, wd = o.w ?? 84, h = o.h ?? 168;
  const L = x - wd / 2, R = x + wd / 2, top = base - h;
  const frame = `M${L},${base} L${L},${top} L${R},${top} L${R},${base}`;
  return {
    name: 'door', outline: [{ d: frame, size: 3.4 }, { d: circlePath(R - 13, base - h * 0.48, 3.5, 0, 370), size: 2.4, duration: 0.15 }],
    focus: { x, y: base - h / 2 }, mood: o.mood ?? 'curious', intensity: o.intensity ?? 0.8,
    setup(it, world) {
      const id = world.stage.id;
      const voidG = el('g', { opacity: 0 }, it.g);
      it.g.insertBefore(voidG, it.fillG);
      el('rect', { x: L, y: top, width: wd, height: h, fill: `url(#${id}-void)` }, voidG);
      const stars = [];
      for (let i = 0; i < 26; i++) stars.push(el('circle', { cx: L + 6 + Math.random() * (wd - 12), cy: top + 6 + Math.random() * (h - 12), r: 0.6 + Math.random() * 1.5, fill: '#fff' }, voidG));
      const panel = el('g', {}, it.g);
      el('rect', { x: L, y: top, width: wd, height: h, fill: '#e3d7c3', stroke: world.ink, 'stroke-width': 2.4 }, panel);
      el('circle', { cx: R - 13, cy: base - h * 0.48, r: 3.5, fill: world.ink }, panel);
      panel.style.opacity = 0;
      it.isOpen = false;
      it.open = () => new Promise((res) => {
        if (it.isOpen) return res();
        it.isOpen = true;
        panel.style.opacity = 1;
        gsap.timeline({ onComplete: res })
          .to(voidG, { opacity: 1, duration: 0.01 })
          .to(panel, { scaleX: -0.32, skewY: -9, svgOrigin: `${R} ${base}`, duration: 0.9, ease: 'power3.inOut' })
          .add(() => world.emit('event', { type: 'door-open', item: it, mood: 'adbhuta', focus: { x, y: base - h / 2 } }), 0.3);
        stars.forEach((s) => gsap.to(s, { opacity: 0.2, duration: 0.4 + Math.random(), yoyo: true, repeat: -1, delay: Math.random() }));
      });
      it.close = () => new Promise((res) => { it.isOpen = false; gsap.to(panel, { scaleX: 1, skewY: 0, svgOrigin: `${R} ${base}`, duration: 0.6, ease: 'power2.inOut', onComplete: res }); });
      it.kill = () => stars.forEach((s) => gsap.killTweensOf(s));
    },
  };
});

/* ───────────────────────── Emotions ───────────────────────── */

/** Every face/body parameter a character has, at rest. */
export const NEUTRAL = {
  browY: 0, browInner: 0, browAsym: 0,
  eyeOpen: 1, eyeSmile: 0, eyeWide: 1, gazeX: 0, gazeY: 0,
  faceX: 0, faceY: 0,
  mouthSmile: 0.25, mouthOpen: 0, mouthWidth: 14, mouthAsym: 0,
  blush: 0.15, flush: 0, tear: 0, sweat: 0,
  headTilt: 0, headNod: 0,
  lean: 0, squash: 0, shoulder: 0,
  armL: 8, armR: 8, elbowL: 10, elbowR: 10,
  breath: 1, sway: 1, tremble: 0,
};

/** Navarasa (the nine rasas of the Natya Shastra) plus everyday extras. Each rasa has its classical
 *  glance (drishti): lowered for peace, sidelong for love, down for sorrow, up for wonder, aside for fear. */
export const PRESETS = {
  neutral: { params: {}, emote: null },
  shanta: { label: 'Peace', params: { eyeOpen: 0.42, eyeSmile: 0.2, gazeY: 2.6, mouthSmile: 0.45, mouthWidth: 11, blush: 0.25, headTilt: 4, breath: 0.6, sway: 0.6 }, emote: null },
  hasya: { label: 'Joy', params: { browY: -3, eyeOpen: 0.9, eyeSmile: 0.9, mouthSmile: 1, mouthOpen: 0.55, mouthWidth: 18, blush: 0.65, headTilt: -6, headNod: -2, squash: -0.04, armL: 30, armR: 30, elbowL: 40, elbowR: 40, breath: 1.4 }, emote: 'kolam' },
  shringara: { label: 'Love', params: { browY: -1, browAsym: 2.5, eyeOpen: 0.6, eyeSmile: 0.35, gazeX: 4.2, gazeY: 0.6, mouthSmile: 0.7, mouthWidth: 11, blush: 1, faceX: -2, headTilt: -10, armL: 14, armR: 14, elbowL: 118, elbowR: 118, sway: 1.5, breath: 0.9 }, emote: 'lotus' },
  karuna: { label: 'Sorrow', params: { browY: 1, browInner: 7.5, eyeOpen: 0.5, gazeY: 3, faceY: 2, mouthSmile: -0.7, mouthOpen: 0.04, mouthWidth: 10, blush: 0.1, tear: 1, headTilt: -7, headNod: 6, lean: 2, squash: 0.03, shoulder: -3, armL: 3, armR: 3, elbowL: 4, elbowR: 4, breath: 0.6, sway: 0.5 }, emote: 'gloom' },
  raudra: { label: 'Anger', params: { browY: 2.5, browInner: -8, eyeOpen: 0.72, eyeSmile: 0.12, mouthSmile: -0.7, mouthOpen: 0.18, mouthWidth: 14, flush: 0.55, blush: 0, headNod: 4, lean: -4, squash: 0.05, shoulder: 2, armL: 26, armR: 26, elbowL: 55, elbowR: 55, breath: 1.9, tremble: 0.35 }, emote: 'vein' },
  veera: { label: 'Courage', params: { browY: 0.5, browInner: -2.5, eyeOpen: 0.92, gazeY: -0.4, mouthSmile: 0.3, mouthWidth: 12, headNod: -4, lean: -2, squash: -0.03, armL: 40, armR: 40, elbowL: 95, elbowR: 95, breath: 1.1, sway: 0.4 }, emote: 'sparkle' },
  bhayanaka: { label: 'Fear', params: { browY: -4, browInner: 5, eyeOpen: 1.05, eyeWide: 1.04, gazeX: -4.2, mouthSmile: -0.45, mouthOpen: 0.35, mouthWidth: 9, sweat: 0.7, blush: 0, headNod: 3, lean: 6, squash: 0.07, shoulder: 5, armL: 22, armR: 22, elbowL: 135, elbowR: 135, breath: 2.3, tremble: 1 }, emote: 'shiver' },
  bibhatsa: { label: 'Disgust', params: { browY: 1.5, browInner: -3, browAsym: -3, eyeOpen: 0.42, gazeX: -4, gazeY: 1, mouthSmile: -0.6, mouthOpen: 0.1, mouthAsym: 5, faceX: -3, headTilt: -10, lean: 6, armL: 6, armR: 45, elbowL: 6, elbowR: 85 }, emote: 'squiggle' },
  adbhuta: { label: 'Wonder', params: { browY: -6, browInner: 1.5, eyeOpen: 1.05, eyeWide: 1.04, gazeY: -3.2, faceY: -2, mouthSmile: 0.2, mouthOpen: 0.6, mouthWidth: 8, blush: 0.45, headNod: -4, lean: 2, squash: -0.06, armL: 14, armR: 14, elbowL: 70, elbowR: 70, breath: 1.3 }, emote: 'sparkle' },
  // extras
  surprise: { label: 'Surprise', params: { browY: -7, eyeOpen: 1.25, eyeWide: 1.2, mouthSmile: 0, mouthOpen: 0.6, mouthWidth: 10, lean: 4, squash: -0.07, armL: 30, armR: 30, elbowL: 30, elbowR: 30 }, emote: 'exclaim' },
  curious: { label: 'Curious', params: { browY: -2, browAsym: 4, eyeOpen: 1.05, mouthSmile: 0.1, mouthAsym: 2, mouthWidth: 11, headTilt: 14, faceX: 3, lean: -3, armL: 10, armR: 22, elbowL: 10, elbowR: 125 }, emote: 'question' },
  shy: { label: 'Shy', params: { eyeOpen: 0.6, eyeSmile: 0.45, gazeX: -2, gazeY: 2, faceX: -4, faceY: 2, mouthSmile: 0.45, mouthWidth: 10, blush: 1, headTilt: -12, headNod: 4, squash: 0.02, armL: 6, armR: 6, elbowL: 100, elbowR: 100, sway: 1.6 }, emote: null },
  sleepy: { label: 'Sleepy', params: { browY: 1, eyeOpen: 0.2, mouthSmile: 0.05, mouthOpen: 0.1, mouthWidth: 10, headTilt: 12, headNod: 6, squash: 0.03, breath: 0.45, sway: 1.8, armL: 2, armR: 2 }, emote: 'zzz' },
  /* ── shades: passing feelings (the Natya Shastra's vyabhichari bhavas) for finer acting.
   *    Each is its own face and body, and mixes with the rasas: mix({ karuna: 0.6, smriti: 0.5 }). */
  harsha: { label: 'Delight', params: { browY: -4, eyeOpen: 1, eyeSmile: 0.6, mouthSmile: 0.9, mouthOpen: 0.35, mouthWidth: 16, blush: 0.5, headNod: -4, squash: -0.05, armL: 48, armR: 48, elbowL: 60, elbowR: 60, breath: 1.5, sway: 1.2 }, emote: 'burst' },
  garva: { label: 'Pride', params: { browY: 0.5, browAsym: 1.5, eyeOpen: 0.62, eyeSmile: 0.15, gazeY: 0.8, mouthSmile: 0.35, mouthAsym: 3, mouthWidth: 12, headTilt: 3, headNod: -7, lean: -4, squash: -0.03, shoulder: -2, armL: 16, armR: 16, elbowL: 14, elbowR: 14, breath: 0.8, sway: 0.5 }, emote: 'sparkle' },
  vrida: { label: 'Shame', params: { eyeOpen: 0.45, gazeX: -2, gazeY: 3.5, faceY: 3, mouthSmile: -0.1, mouthWidth: 9, blush: 1.1, flush: 0.25, headTilt: -6, headNod: 8, lean: 3, squash: 0.04, shoulder: 4, armL: 4, armR: 4, elbowL: 115, elbowR: 115, sway: 0.8 }, emote: null },
  chinta: { label: 'Worry', params: { browY: -1, browInner: 6, eyeOpen: 0.75, gazeX: 2, gazeY: 1.2, mouthSmile: -0.35, mouthAsym: 2, mouthWidth: 9, headTilt: 5, headNod: 2, lean: 1, armL: 6, armR: 40, elbowL: 8, elbowR: 140, breath: 1.2, sway: 0.4, tremble: 0.1 }, emote: 'sweat' },
  vishada: { label: 'Despair', params: { browY: 2, browInner: 6, eyeOpen: 0.35, gazeY: 4, faceY: 3, mouthSmile: -0.9, mouthOpen: 0.08, mouthWidth: 10, blush: 0, headTilt: -3, headNod: 10, lean: 5, squash: 0.06, shoulder: -5, armL: 1, armR: 1, elbowL: 2, elbowR: 2, breath: 0.4, sway: 0.3 }, emote: 'gloom' },
  nirveda: { label: 'Weariness', params: { browY: 1, browInner: 2, eyeOpen: 0.45, gazeY: 2, mouthSmile: -0.15, mouthWidth: 11, headTilt: 4, headNod: 3, lean: 2, squash: 0.03, shoulder: -3, armL: 4, armR: 4, elbowL: 6, elbowR: 6, breath: 0.5, sway: 0.4 }, emote: null },
  glani: { label: 'Exhaustion', params: { browY: 1.5, browInner: 3, eyeOpen: 0.3, gazeY: 2.5, mouthSmile: -0.2, mouthOpen: 0.25, mouthWidth: 11, sweat: 0.5, headTilt: 6, headNod: 7, lean: 4, squash: 0.07, shoulder: -4, armL: 2, armR: 2, elbowL: 4, elbowR: 4, breath: 2, sway: 0.3 }, emote: 'sweat' },
  shanka: { label: 'Suspicion', params: { browY: 1.5, browInner: -2, browAsym: 4, eyeOpen: 0.55, gazeX: -4.5, mouthSmile: -0.3, mouthAsym: -3, mouthWidth: 10, faceX: -3, headTilt: 6, lean: 3, armL: 20, armR: 8, elbowL: 120, elbowR: 10, breath: 1.2 }, emote: 'question' },
  smriti: { label: 'Remembering', params: { browY: -1, browInner: 3, eyeOpen: 0.55, eyeSmile: 0.25, gazeX: 3, gazeY: -2.5, mouthSmile: 0.25, mouthWidth: 10, blush: 0.2, headTilt: -8, headNod: -2, armL: 6, armR: 6, elbowL: 20, elbowR: 20, breath: 0.7, sway: 1.2 }, emote: null },
  autsukya: { label: 'Longing', params: { browY: -2, browInner: 4, eyeOpen: 0.85, gazeX: 4, gazeY: -1, mouthSmile: 0.1, mouthOpen: 0.12, mouthWidth: 10, blush: 0.4, faceX: 3, headTilt: -5, lean: -5, armL: 10, armR: 40, elbowL: 15, elbowR: 30, breath: 1.2 }, emote: 'lotus' },
  amarsha: { label: 'Indignation', params: { browY: 2, browInner: -6, eyeOpen: 0.65, mouthSmile: -0.5, mouthOpen: 0.02, mouthWidth: 11, flush: 0.3, headNod: 2, lean: -1, shoulder: 2, armL: 10, armR: 10, elbowL: 60, elbowR: 60, breath: 1.5, tremble: 0.15 }, emote: 'vein' },
  dhriti: { label: 'Resolve', params: { browY: 0.5, browInner: -1.5, eyeOpen: 0.8, mouthSmile: 0.1, mouthWidth: 12, headNod: -2, lean: -1, squash: -0.02, armL: 12, armR: 12, elbowL: 30, elbowR: 30, breath: 0.8, sway: 0.3 }, emote: null },
  moha: { label: 'Daze', params: { browY: -3, browInner: 3, browAsym: 2, eyeOpen: 0.95, gazeY: 0.5, mouthSmile: -0.05, mouthOpen: 0.3, mouthWidth: 9, faceX: -1, headTilt: 9, lean: 1, squash: 0.02, armL: 6, armR: 6, elbowL: 15, elbowR: 15, breath: 0.7, sway: 1.5 }, emote: 'question' },
  vitarka: { label: 'Pondering', params: { browY: -1, browAsym: 5, eyeOpen: 0.7, gazeX: -3, gazeY: -3, mouthSmile: 0, mouthAsym: 3, mouthWidth: 9, faceX: -2, headTilt: 8, armL: 8, armR: 62, elbowL: 10, elbowR: 160, breath: 0.8, sway: 0.5 }, emote: 'question' },
  avega: { label: 'Alarm', params: { browY: -5, browInner: 4, eyeOpen: 1.1, eyeWide: 1.1, gazeX: 3, mouthSmile: -0.3, mouthOpen: 0.45, mouthWidth: 11, sweat: 0.4, lean: 4, squash: -0.05, shoulder: 4, armL: 35, armR: 35, elbowL: 60, elbowR: 60, breath: 2.2, tremble: 0.5 }, emote: 'exclaim' },
  dainya: { label: 'Pleading', params: { browY: -1, browInner: 7, eyeOpen: 0.8, gazeY: -1.5, mouthSmile: -0.3, mouthOpen: 0.15, mouthWidth: 9, blush: 0.2, headTilt: -8, headNod: 3, lean: -2, squash: 0.03, shoulder: 3, armL: 30, armR: 30, elbowL: 110, elbowR: 110, breath: 1.1 }, emote: null },
};

const ALIASES = {
  joy: 'hasya', happy: 'hasya', love: 'shringara', sorrow: 'karuna', sad: 'karuna', anger: 'raudra', angry: 'raudra',
  courage: 'veera', brave: 'veera', determined: 'veera', fear: 'bhayanaka', scared: 'bhayanaka', disgust: 'bibhatsa',
  wonder: 'adbhuta', awe: 'adbhuta', peace: 'shanta', calm: 'shanta',
  delight: 'harsha', elated: 'harsha', pride: 'garva', proud: 'garva', shame: 'vrida', ashamed: 'vrida', embarrassed: 'vrida',
  worry: 'chinta', worried: 'chinta', anxious: 'chinta', despair: 'vishada', hopeless: 'vishada', weariness: 'nirveda', weary: 'nirveda', resigned: 'nirveda',
  exhaustion: 'glani', exhausted: 'glani', tired: 'glani', suspicion: 'shanka', suspicious: 'shanka', remembering: 'smriti', wistful: 'smriti', nostalgic: 'smriti', memory: 'smriti',
  longing: 'autsukya', yearning: 'autsukya', eager: 'autsukya', indignation: 'amarsha', indignant: 'amarsha', resentful: 'amarsha', resolve: 'dhriti', resolute: 'dhriti', steadfast: 'dhriti',
  daze: 'moha', dazed: 'moha', bewildered: 'moha', confused: 'moha', pondering: 'vitarka', thinking: 'vitarka', thoughtful: 'vitarka', alarm: 'avega', alarmed: 'avega', panic: 'avega',
  pleading: 'dainya', helpless: 'dainya', humble: 'dainya',
};
/** The names: the nine rasas, the shades (passing feelings) and the everyday extras. */
export const RASAS = ['shanta', 'hasya', 'shringara', 'karuna', 'raudra', 'veera', 'bhayanaka', 'bibhatsa', 'adbhuta'];
export const SHADES = ['harsha', 'garva', 'vrida', 'chinta', 'vishada', 'nirveda', 'glani', 'shanka', 'smriti', 'autsukya', 'amarsha', 'dhriti', 'moha', 'vitarka', 'avega', 'dainya'];
export const EXTRAS = ['surprise', 'curious', 'shy', 'sleepy'];
export { ALIASES as EMOTION_ALIASES };
export function resolveEmotion(name) { return PRESETS[name] ? name : ALIASES[name] || 'neutral'; }
/**
 * Add or override an emotion. params: any of NEUTRAL's keys (values, not changes). face: the extra
 * face values (arch, outer, red, iris, wrinkle, kajal; see FACE0). Tune a built-in one by passing its name.
 */
export function definePreset(name, params, { emote = null, label, face } = {}) {
  PRESETS[name] = { params, emote, label: label ?? name };
  if (face) FACE_EXTRA[name] = { ...face };
}
/** Change some values of an emotion and keep the rest: tunePreset('karuna', { tear: 0.5 }) */
export function tunePreset(name, params = {}, { face, emote, label } = {}) {
  const key = resolveEmotion(name), p = PRESETS[key];
  if (!p || key === 'neutral' && name !== 'neutral') throw new Error('Bhava: unknown emotion ' + name);
  p.params = { ...p.params, ...params };
  if (emote !== undefined) p.emote = emote;
  if (label) p.label = label;
  if (face) FACE_EXTRA[key] = { ...(FACE_EXTRA[key] || {}), ...face };
  return p;
}

const GROUPS = {
  eyes: ['eyeOpen', 'eyeSmile', 'eyeWide', 'gazeX', 'gazeY', 'browY', 'browInner', 'browAsym'],
  mouth: ['mouthSmile', 'mouthOpen', 'mouthWidth', 'mouthAsym', 'blush', 'flush', 'tear', 'sweat'],
  head: ['headTilt', 'headNod', 'faceX', 'faceY'],
  body: ['lean', 'squash', 'shoulder', 'breath', 'sway', 'tremble'],
  arms: ['armL', 'armR', 'elbowL', 'elbowR'],
};
// overlapping action: eyes lead, then mouth, head, body, arms
const GROUP_DELAY = { eyes: 0, mouth: 0.05, head: 0.1, body: 0.16, arms: 0.22 };

export function blendTarget(weights) {
  const out = { ...NEUTRAL };
  let total = 0;
  for (const k in weights) total += Math.max(0, weights[k]);
  for (const name in weights) {
    const w = weights[name];
    const p = PRESETS[resolveEmotion(name)].params;
    for (const key in p) out[key] += (p[key] - NEUTRAL[key]) * w;
  }
  return { out, total };
}

/* ───────────────────────── Chain (cloth, braids) ───────────────────────── */

export class Chain {
  constructor(n, seg, x, y) {
    this.seg = seg;
    this.p = Array.from({ length: n }, (_, i) => ({ x, y: y + i * seg, px: x, py: y + i * seg }));
  }
  reset(x, y) { this.p.forEach((q, i) => { q.x = q.px = x; q.y = q.py = y + i * this.seg; }); }
  step(ax, ay, dt, fx, gravity = 900, damping = 0.93) {
    const p = this.p;
    p[0].x = ax; p[0].y = ay; p[0].px = ax; p[0].py = ay;
    for (let i = 1; i < p.length; i++) {
      const q = p[i];
      const vx = (q.x - q.px) * damping, vy = (q.y - q.py) * damping;
      q.px = q.x; q.py = q.y;
      q.x += vx + fx(i) * dt * dt;
      q.y += vy + gravity * dt * dt;
    }
    for (let k = 0, it = this.iters || 4; k < it; k++) {
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
        const diff = (d - this.seg) / d;
        if (i === 1) { b.x -= dx * diff; b.y -= dy * diff; }
        else { a.x += dx * diff * 0.5; a.y += dy * diff * 0.5; b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5; }
      }
      // optional bending stiffness: cloth can curve but not fold back on itself into a knot
      if (this.stiff) {
        const minD = this.seg * (1 + this.stiff);
        for (let i = 2; i < p.length; i++) {
          const a = p[i - 2], b = p[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
          if (d < minD) { const k = ((minD - d) / d) * 0.5; if (i > 2) { a.x -= dx * k; a.y -= dy * k; } b.x += dx * k * (i > 2 ? 1 : 2); b.y += dy * k * (i > 2 ? 1 : 2); }
        }
        // and over three links, so it can't roll up into a spiral either
        const minD3 = this.seg * (1.4 + this.stiff * 1.2);
        for (let i = 3; i < p.length; i++) {
          const a = p[i - 3], b = p[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
          if (d < minD3) { const k = ((minD3 - d) / d) * 0.5; if (i > 3) { a.x -= dx * k; a.y -= dy * k; } b.x += dx * k * (i > 3 ? 1 : 2); b.y += dy * k * (i > 3 ? 1 : 2); }
        }
      }
    }
  }
  shift(dx, dy) { this.p.forEach((q, i) => { if (i) { q.x += dx; q.y += dy; q.px += dx; q.py += dy; } }); }
  ribbon(w0, w1) {
    const p = this.p, L = [], R = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)];
      let nx = -(b.y - a.y), ny = b.x - a.x; const d = Math.hypot(nx, ny) || 1; nx /= d; ny /= d;
      const w = lerp(w0, w1, i / (p.length - 1)) / 2;
      L.push([p[i].x + nx * w, p[i].y + ny * w]); R.push([p[i].x - nx * w, p[i].y - ny * w]);
    }
    const pts = [...L, ...R.reverse()];
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      const m = [(pts[i - 1][0] + pts[i][0]) / 2, (pts[i - 1][1] + pts[i][1]) / 2];
      d += ` Q${pts[i - 1][0].toFixed(1)},${pts[i - 1][1].toFixed(1)} ${m[0].toFixed(1)},${m[1].toFixed(1)}`;
    }
    return d + ` L${pts[pts.length - 1][0].toFixed(1)},${pts[pts.length - 1][1].toFixed(1)} Z`;
  }
}

/* ───────────────────────── Character ───────────────────────── */

export const PALETTES = {
  saffron: { skin: '#b9744f', skinShade: '#9b5c3c', hair: '#1f1716', outfit: '#e8692a', outfitTrim: '#2f7f86', scarf: '#2fa39a', line: '#2a1d1a', cheek: '#e8707a', lips: '#7d2b2b', earring: '#e4b33a' },
  indigo: { skin: '#d39a74', skinShade: '#b47c58', hair: '#2b1d17', outfit: '#3d4fa8', outfitTrim: '#f0b23a', scarf: '#e0563f', line: '#221b24', cheek: '#ef7d86', lips: '#8a3434', earring: '#f0c24a' },
  leaf: { skin: '#8d5a3c', skinShade: '#73472e', hair: '#141010', outfit: '#4f9a4c', outfitTrim: '#e6c13c', scarf: '#f0eadc', line: '#1f1a16', cheek: '#d86a6a', lips: '#6e2626', earring: '#e8c04a' },
  rose: { skin: '#e2b08d', skinShade: '#c99272', hair: '#5a3422', outfit: '#d9547b', outfitTrim: '#f6e3b0', scarf: '#8d6cc7', line: '#2b1d22', cheek: '#f08a93', lips: '#9a3a46', earring: '#d9b44a' },
};

/**
 * new Character(stage, { x, y, scale, palette, hair: 'braid'|'bun'|'short', scarf: true, name })
 */
export class Character extends Emitter {
  constructor(stage, opts = {}) {
    super();
    this.stage = stage;
    this.name = opts.name ?? 'Tara';
    this.x = opts.x ?? stage.width / 2;
    this.y = opts.y ?? stage.groundY;
    this.scale = opts.scale ?? 1;
    this.facing = opts.facing ?? 1;
    this.pal = { ...PALETTES.saffron, ...(typeof opts.palette === 'string' ? PALETTES[opts.palette] : opts.palette) };
    this.hairStyle = opts.hair ?? 'braid';
    this.hasScarf = opts.scarf ?? true;
    this.state = { ...NEUTRAL };
    this.gesture = { armL: 0, armR: 0, elbowL: 0, elbowR: 0, headTilt: 0, headNod: 0, faceX: 0, lean: 0, shoulder: 0, browY: 0, mouthOpen: 0 };
    this.motion = { y: 0, sq: 0, walk: 0, step: 0 };
    this.look = { gx: 0, gy: 0, fx: 0, fy: 0, tilt: 0 };
    this.lookTarget = null;
    this._lookFn = null;
    this.blinkAmt = 0;
    this._nextBlink = 1 + Math.random() * 2;
    this._sacc = { x: 0, y: 0, tx: 0, ty: 0, next: 0.5 };
    this._breathPh = Math.random() * 6;
    this._seed = Math.random() * 100;
    this._talk = 0;
    this._earring = [{ a: 0, v: 0 }, { a: 0, v: 0 }];
    this._lastX = this.x;
    this._lastHeadRot = 0;
    this.current = 'neutral';
    this.reactive = opts.reactive ?? true; // set false to stop automatic reactions to the world
    /** How this character emotes. expressiveness scales every emotion, tempo scales speed,
     *  energy scales idle motion, mood is the baseline it settles back to after a reaction. */
    this.personality = { expressiveness: 1, tempo: 1, energy: 1, mood: null, moodIntensity: 0.4, settle: 2.6, hitReaction: 'bhayanaka', ...(opts.personality || {}) };
    this.opts = opts;
    // where the head is, relative to the feet (unscaled). Subclasses with other bodies override this.
    this.metrics = { headY: -166, headR: 42, topY: -214 };
    this._build();
    hooks.emit('figure:build', this);
    this._applyFilter();
    stage.actors.push(this);
    this.update(0, 0.016);
    this.root.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.emit('tap', this); });
  }

  /* ── construction ── */
  _build() {
    const P = this.pal, st = this.stage, line = { stroke: P.line, 'stroke-width': 2.3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
    this.shadowEl = el('ellipse', { rx: 46, ry: 8, fill: '#2a1608', opacity: 0.28, filter: `url(#${st.id}-soft)` }, st.layers.shadows);
    this.root = el('g', { class: 'bhava-character', style: 'cursor:pointer' }, st.layers.actors);
    this.backG = el('g', {}, this.root);
    this.scarfEl = this.hasScarf ? el('path', { fill: P.scarf, ...line, 'stroke-width': 1.8 }, this.backG) : null;
    this.scarfHatch = this.hasScarf ? el('path', { fill: `url(#${st.id}-hatch)` }, this.backG) : null;
    this.braidEl = this.hairStyle === 'braid' ? el('path', { fill: P.hair, ...line, 'stroke-width': 1.6 }, this.backG) : null;
    this.braidTie = this.hairStyle === 'braid' ? el('circle', { r: 4.5, fill: P.scarf, ...line, 'stroke-width': 1.4 }, this.backG) : null;

    this.body = el('g', {}, this.root);
    // legs + feet
    this.legs = [-1, 1].map((s) => {
      const g = el('g', {}, this.body);
      el('path', { d: `M${s * 9 - 3},-16 L${s * 9 - 3},-3 L${s * 9 + 3},-3 L${s * 9 + 3},-16 Z`, fill: P.skin, ...line, 'stroke-width': 1.6 }, g);
      el('ellipse', { cx: s * 9 + s * 2, cy: -2, rx: 8, ry: 4, fill: P.line }, g);
      return g;
    });
    const dress = 'M-19,-121 C-29,-119 -34,-110 -36,-98 L-46,-16 C-30,-9 30,-9 46,-16 L36,-98 C34,-110 29,-119 19,-121 Z';
    el('path', { d: dress, fill: P.outfit, ...line }, this.body);
    el('path', { d: dress, fill: `url(#${st.id}-hatch)` }, this.body);
    el('path', { d: 'M-44.5,-28 C-30,-21 30,-21 44.5,-28 L46,-16 C30,-9 -30,-9 -46,-16 Z', fill: P.outfitTrim, ...line, 'stroke-width': 1.6 }, this.body);
    for (let i = -4; i <= 4; i++) el('circle', { cx: i * 9.5, cy: -18.5 - (1 - Math.abs(i) / 5) * 1.5, r: 1.4, fill: '#fff6e0', opacity: 0.9 }, this.body);
    el('path', { d: 'M-10,-120 Q0,-108 10,-120', fill: 'none', ...line, 'stroke-width': 1.8 }, this.body);
    el('path', { d: 'M-6,-131 L-6,-118 Q0,-114 6,-118 L6,-131 Z', fill: P.skinShade }, this.body);

    // head
    this.headPivot = el('g', {}, this.body);
    const H = this.headPivot;
    if (this.hairStyle === 'short') el('path', { d: 'M-46,-40 C-50,-92 50,-92 46,-40 L44,-14 C30,-8 -30,-8 -44,-14 Z', fill: P.hair, ...line }, H);
    if (this.hairStyle === 'bun') el('circle', { cx: 0, cy: -92, r: 17, fill: P.hair, ...line }, H);
    this.ears = [-1, 1].map((s) => el('ellipse', { cx: s * 41, cy: -42, rx: 6, ry: 8, fill: P.skin, ...line, 'stroke-width': 1.8 }, H));
    this.earrings = [-1, 1].map((s) => {
      const g = el('g', {}, H);
      el('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: P.earring, 'stroke-width': 1.4 }, g);
      el('circle', { cx: 0, cy: 9, r: 3.6, fill: 'none', stroke: P.earring, 'stroke-width': 2 }, g);
      return g;
    });
    el('circle', { cx: 0, cy: -44, r: 42, fill: P.skin, ...line }, H);
    el('path', { d: 'M-40,-30 Q-36,-6 0,-3 Q36,-6 40,-30 Q36,-12 0,-9 Q-36,-12 -40,-30 Z', fill: P.skinShade, opacity: 0.35 }, H);
    this.flushEl = el('circle', { cx: 0, cy: -44, r: 41, fill: '#d7262b', opacity: 0 }, H);

    this.faceG = el('g', {}, H);
    const F = this.faceG;
    this.cheeks = [-1, 1].map((s) => el('ellipse', { cx: s * 25, cy: -29, rx: 8, ry: 4.5, fill: P.cheek, opacity: 0.2 }, F));
    this.eyes = [-1, 1].map((s) => {
      const g = el('g', {}, F);
      const shape = el('path', { fill: '#1d1412', stroke: P.line, 'stroke-width': 1.6, 'stroke-linejoin': 'round' }, g);
      const hl = el('circle', { r: 1.9, fill: '#fff' }, g);
      const hl2 = el('circle', { r: 0.9, fill: '#fff', opacity: 0.8 }, g);
      return { s, g, shape, hl, hl2 };
    });
    this.brows = [-1, 1].map(() => el('path', { fill: 'none', stroke: P.hair, 'stroke-width': 3.6, 'stroke-linecap': 'round' }, F));
    this.mouth = el('path', { fill: P.lips, stroke: P.line, 'stroke-width': 1.8, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, F);
    this.nose = el('path', { d: 'M-1,-35 Q2,-31 -1.5,-29.5', fill: 'none', stroke: P.skinShade, 'stroke-width': 1.6, 'stroke-linecap': 'round' }, F);
    this.tears = [-1, 1].map(() => el('path', { d: 'M0,-3 Q3,2 0,4 Q-3,2 0,-3 Z', fill: '#bfe3ff', stroke: '#5c8fb8', 'stroke-width': 0.8, opacity: 0 }, F));

    // front hair (or hood) sits over the face edge but under the brows' layer order is fine
    this.hairFront = el('g', {}, H);
    {
      el('path', { d: 'M-43,-38 C-46,-80 -22,-94 0,-92 C22,-94 46,-80 43,-38 C40,-56 30,-66 20,-68 C12,-70 5,-68 1,-63 C-4,-68 -12,-70 -20,-68 C-30,-66 -40,-56 -43,-38 Z', fill: P.hair, ...line }, this.hairFront);
      el('path', { d: 'M-30,-80 Q-18,-86 -6,-84 M10,-85 Q22,-84 30,-78', fill: 'none', stroke: '#fff', 'stroke-width': 1.4, opacity: 0.18, 'stroke-linecap': 'round' }, this.hairFront);
    }
    this.bindi = el('circle', { cx: 0, cy: -58, r: 2.4, fill: '#c81e2b' }, this.hairFront);
    this.sweatEl = el('path', { d: 'M48,-74 Q55,-62 50,-57 Q44,-60 48,-74 Z', fill: '#cfeeff', stroke: '#4f86b0', 'stroke-width': 1.2, opacity: 0 }, H);

    // arms (front, so hands can cover the face)
    this.arms = [-1, 1].map((s) => {
      const sh = el('g', {}, this.body);
      el('path', { d: 'M-6.5,0 L6.5,0 L6,30 Q0,35 -6,30 Z', fill: P.outfit, ...line, 'stroke-width': 2 }, sh);
      el('path', { d: 'M-6.5,0 L6.5,0 L6,30 Q0,35 -6,30 Z', fill: `url(#${st.id}-hatch)` }, sh);
      const fore = el('g', {}, sh);
      el('path', { d: 'M-4.5,0 L4.5,0 L4,27 L-4,27 Z', fill: P.skin, ...line, 'stroke-width': 1.8 }, fore);
      el('circle', { cx: 0, cy: 31, r: 6.4, fill: P.skin, ...line, 'stroke-width': 1.8 }, fore);
      el('path', { d: 'M-4.6,24 h9.2', stroke: P.earring, 'stroke-width': 2.2 }, fore);
      // sleeve cuff drawn over the elbow joint
      el('path', { d: 'M-6.8,26 Q0,33 6.8,26', fill: 'none', ...line, 'stroke-width': 1.8 }, sh);
      return { s, sh, fore };
    });
    // move arms after head so they draw in front
    this.arms.forEach((a) => this.body.appendChild(a.sh));

    this.scarfChain = new Chain(9, 11, 0, -120);
    this.braidChain = new Chain(8, 10.5, 0, -100);
    this.fxG = el('g', {}, st.layers.fx);
  }

  _applyFilter() {
    const id = this.stage.id;
    this.root.setAttribute('filter', `url(#${id}-${this.stage.boilEnabled ? 'actor' : 'actor-plain'})`);
  }

  /* ── emotions ── */

  /** Ease into an emotion. feel('hasya', 0.8) or feel('joy') */
  feel(name, intensity = 1, opts = {}) {
    if (!opts._fromReact) this._settleCall?.kill();
    const key = resolveEmotion(name);
    this.current = key;
    return this.mix({ [key]: intensity }, opts);
  }

  /** Blend several emotions: mix({ hasya: .6, adbhuta: .4 }) */
  mix(weights, { duration = 0.65, ease = 'power3.out', stagger = 1, raw = false } = {}) {
    const P = this.personality;
    this.mixWeights = { ...weights }; // what was asked for (saved with the character)
    if (!raw) { const w2 = {}; for (const n in weights) w2[n] = clamp(weights[n] * P.expressiveness, 0, 1.35); weights = w2; }
    duration /= P.tempo; stagger /= P.tempo;
    const { out } = blendTarget(weights);
    const changed = Math.abs(out.eyeOpen - this.state.eyeOpen) + Math.abs(out.mouthSmile - this.state.mouthSmile) > 0.4;
    if (changed && Math.random() < 0.7) this.blink(0.05);
    const tweens = [];
    for (const g in GROUPS) {
      const vars = {};
      GROUPS[g].forEach((k) => (vars[k] = out[k]));
      tweens.push(gsap.to(this.state, { ...vars, duration: duration * (g === 'arms' ? 1.15 : 1), ease, delay: GROUP_DELAY[g] * stagger, overwrite: 'auto' }));
    }
    // the extra face values (brow arch, red eyes, small iris...) follow the same blend
    this.nv ||= { ...FACE0 };
    tweens.unshift(gsap.to(this.nv, { ...faceExtra(weights), duration, ease, overwrite: 'auto' }));
    this.emit('feel', { weights });
    return new Promise((r) => tweens[tweens.length - 1].eventCallback('onComplete', r));
  }

  /** A full acting beat: anticipation -> overshoot into the emotion -> emote mark -> settle. */
  /**
   * Channels keep animations from fighting. Each body part group has one channel
   * ('body' = squash/hop/stomp, 'gesture' = arms/head gestures, 'move' = x position).
   * Starting a new action on a channel interrupts the old one, which resolves its
   * promise early, and the new one blends on from wherever the old one stopped.
   */
  _run(channel, tl) {
    this._ch ||= {};
    const prev = this._ch[channel];
    if (prev) { prev.kill(); prev._cleanup?.(); prev._resolve?.(); }
    this._ch[channel] = tl;
    return new Promise((r) => {
      tl._resolve = r;
      tl.eventCallback('onComplete', () => { if (this._ch[channel] === tl) this._ch[channel] = null; r(); });
    });
  }

  async react(name, intensity = 1, { hold = 0, emote = true, source = 'direct' } = {}) {
    const key = resolveEmotion(name);
    const p = PRESETS[key];
    const P = this.personality;
    this._settleCall?.kill();
    this.emit('react', { key, intensity, source, character: this });
    const goesUp = (p.params.squash ?? 0) <= 0;
    const id = (this._reactId = (this._reactId || 0) + 1);
    this.blink(0.04);
    // anticipation, then settle; both on the body channel so a newer beat replaces them
    await this._run('body', gsap.timeline().to(this.motion, { sq: goesUp ? 0.07 : -0.04, duration: 0.13, ease: 'power2.in' }));
    if (id !== this._reactId) return; // a newer reaction took over during the anticipation
    const bigHop = (key === 'hasya' || key === 'adbhuta') && intensity > 0.65;
    if (bigHop) this.hop({ height: 18 + intensity * 16 });
    else if (key === 'raudra' && intensity > 0.6) this.stomp();
    else this._run('body', gsap.timeline().to(this.motion, { sq: 0, y: 0, duration: 0.7, ease: 'elastic.out(1.1,0.38)' }));
    const f = this.feel(key, intensity, { duration: 0.5, ease: 'back.out(1.7)', _fromReact: true });
    if (emote && p.emote && intensity * P.expressiveness > 0.3) this.emote(p.emote);
    if ((key === 'bhayanaka' || key === 'surprise') && intensity > 0.5 && !this._ch?.move) {
      this._run('move', gsap.timeline().to(this, { x: this.x - 14 * this.facing, duration: 0.25, ease: 'power2.out' }));
    }
    await f;
    if (hold) await wait(hold);
    // settle back to this character's own baseline mood
    if (P.settle > 0 && id === this._reactId) {
      this._settleCall = gsap.delayedCall(P.settle / P.tempo, () => {
        if (id !== this._reactId) return;
        this.mix(P.mood ? { [resolveEmotion(P.mood)]: P.moodIntensity } : { neutral: 0 }, { duration: 1.4, ease: 'sine.inOut' });
      });
    }
  }

  /** Little hand-drawn mark near the head (bhava-look.js): kolam, lotus, shiver (folk art), gloom, vein,
   *  sparkle, squiggle, hearts, burst, sweat, exclaim, question, zzz. */
  emote(type) {
    // one emote at a time per character: the old one fades out quickly
    if (this._emote) { const old = this._emote; old.tl.kill(); gsap.to(old.g, { opacity: 0, duration: 0.15, onComplete: () => old.g.remove() }); old.resolve(); this._emote = null; }
    type = MARK_ALIASES[type] || type;
    const M = this.metrics, R = M.headR, m = markShapes(type, R);
    if (!m) return Promise.resolve();
    const s = this.scale;
    // if a speech bubble is up (it sits on the facing side), put the emote on the other side
    const side = this._bubble ? -this.facing : this.facing;
    const outer = el('g', { 'pointer-events': 'none' }, this.fxG); // follows her (walks, hops)
    const g = el('g', {}, outer), inner = el('g', {}, g);
    const paths = m.items.map((it) => {
      const a = { d: it.d, fill: it.fill ?? 'none', stroke: it.stroke ?? 'none', 'stroke-width': it.w ?? 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
      if (it.op != null) a.opacity = it.op;
      if (it.dash) a['stroke-dasharray'] = it.dash.join(' ');
      return el('path', a, inner);
    });
    let ox = this.x + (R + 18) * s * side, oy = this.y + (M.headY - R * 1.1) * s;
    if (m.anchor === 'head') { ox = this.x; oy = this.y + M.headY * s; }
    else if (type === 'gloom') { ox = this.x; oy = this.y + (M.topY - 22) * s; }
    else if (type === 'zzz') ox = this.x + 30 * s * this.facing;
    g.setAttribute('transform', `translate(${ox},${oy}) scale(${s})`);
    const tl = gsap.timeline();
    tl.from(paths, { drawSVG: '0%', duration: 0.22, stagger: 0.04, ease: 'power1.inOut' });
    tl.from(inner, { scale: 0.4, svgOrigin: '0 0', duration: 0.35, ease: 'back.out(3)' }, 0);
    const { duration = 1, repeat, ...lv } = MARK_LOOPS[type] || { y: -6, duration: 1.2 };
    tl.to(inner, { ...lv, svgOrigin: '0 0', duration, yoyo: true, repeat: repeat ?? 1, ease: 'sine.inOut' }, 0.3);
    tl.to(g, { opacity: 0, duration: 0.35 }, '+=0.2');
    return new Promise((r) => {
      const rec = { g: outer, tl, resolve: r, ax: this.x, ay: this.y + this.motion.y };
      this._emote = rec;
      tl.eventCallback('onComplete', () => { outer.remove(); if (this._emote === rec) this._emote = null; r(); });
    });
  }

  /* ── eyes & attention ── */

  blink(delay = 0) {
    gsap.timeline({ delay })
      .to(this, { blinkAmt: 1, duration: 0.06, ease: 'power2.in' })
      .to(this, { blinkAmt: 0, duration: 0.11, ease: 'power2.out' });
    this._nextBlink = this.stage.time + delay + 2 + Math.random() * 3.5;
  }
  /** Look at a stage point (eyes snap, head follows). Pass null to look ahead. */
  lookAt(x, y) { this._lookFn = null; this.lookTarget = x == null ? null : { x, y }; return this; }
  /** Keep looking at whatever fn() returns each frame ({x,y} or null). */
  follow(fn) { this._lookFn = fn; return this; }
  lookAhead() { this._lookFn = null; this.lookTarget = null; return this; }
  /** Look at a point or another character for a moment, then go back to whatever it was doing. */
  glance(target, dur = 1.2) { this._glance = { target, until: this.stage.time + dur }; return this; }
  _lookTarget(t) {
    const g = this._glance;
    if (g && t < g.until) return g.target.headPos ? g.target.headPos : g.target;
    return this._lookFn ? this._lookFn() : this.lookTarget;
  }
  /** Get hit (by an arrow, a ball, a story beat): knockback, flash, then the personality's hit reaction. */
  hit({ from, x } = {}) {
    const dir = from ? Math.sign(this.x - from.x) || 1 : x != null ? Math.sign(this.x - x) || 1 : -this.facing;
    this._run('move', gsap.timeline().to(this, { x: this.x + dir * 22 * this.scale, duration: 0.25, ease: 'power2.out' }));
    this._run('body', gsap.timeline().to(this.motion, { sq: 0.14, duration: 0.06 }).to(this.motion, { sq: 0, duration: 0.5, ease: 'elastic.out(1,0.3)' }));
    gsap.fromTo(this, { _flash: 1 }, { _flash: 0, duration: 0.45, ease: 'power2.out' });
    if (from) this.glance(from, 1.5);
    this.emit('hit', { from, character: this });
    gsap.delayedCall(0.06, () => this.react(this.personality.hitReaction, 1, { source: 'hit' }));
  }
  get headPos() { return { x: this.x, y: this.y + this.motion.y + this.metrics.headY * this.scale }; }

  /** Watch a World: follow the pencil, then react to what appeared. */
  watch(world, { react = true, pointer = true } = {}) {
    let pt = null, until = 0, focusUntil = 0, focus = null;
    this._offs = this._offs || [];
    this._offs.push(world.on('stroke', (p) => { pt = p; until = this.stage.time + 0.6; }));
    this._offs.push(world.on('drawn', ({ mood, intensity, focus: f }) => {
      focus = f; focusUntil = this.stage.time + 1.6;
      if (react && mood && this.reactive) gsap.delayedCall(0.25, () => this.react(mood, intensity));
    }));
    this._offs.push(world.on('event', ({ mood, focus: f }) => { focus = f; focusUntil = this.stage.time + 2; if (react && mood && this.reactive) this.react(mood, 1); }));
    this.follow(() => {
      const t = this.stage.time;
      if (pt && t < until) return pt;
      if (focus && t < focusUntil) return focus;
      if (pointer && this.stage.pointer) return this.stage.pointer;
      return null;
    });
    return this;
  }

  /* ── gestures & movement ── */

  hop({ height = 34, duration = 0.55 } = {}) {
    const m = this.motion;
    const air = m.y < -4; // already in the air: skip the crouch and keep going
    const tl = gsap.timeline();
    if (!air) tl.to(m, { sq: 0.14, duration: 0.1, ease: 'power2.in' });
    tl.to(m, { sq: -0.12, y: -height, duration: duration * 0.45, ease: 'power2.out' })
      .to(m, { sq: -0.03, duration: duration * 0.2 }, '<')
      .to(m, { y: 0, sq: -0.08, duration: duration * 0.4, ease: 'power2.in' })
      .to(m, { sq: 0.16, duration: 0.07, ease: 'power1.out' })
      .to(m, { sq: 0, duration: 0.5, ease: 'elastic.out(1.2,0.35)' });
    return this._run('body', tl);
  }
  stomp() {
    const m = this.motion;
    return this._run('body', gsap.timeline()
      .to(m, { y: -10, sq: -0.05, duration: 0.12, ease: 'power2.out' })
      .to(m, { y: 0, sq: 0.15, duration: 0.07, ease: 'power3.in' })
      .to(m, { sq: 0, duration: 0.35, ease: 'elastic.out(1,0.3)' }));
  }
  _gest(frames, total = 1) {
    const g = this.gesture;
    // every gesture starts by easing all gesture offsets it doesn't use back to 0,
    // and ends at 0, so an interrupted wave can't leave an arm stuck in the air
    const zeros = Object.fromEntries(Object.keys(g).map((k) => [k, 0]));
    const tl = gsap.timeline();
    frames.forEach(([vars, dur, ease], i) => {
      const v = i === 0 ? { ...zeros, ...vars } : i === frames.length - 1 ? { ...zeros, ...vars } : vars;
      tl.to(g, { ...v, duration: dur * total, ease: ease ?? 'sine.inOut' });
    });
    return this._run('gesture', tl);
  }
  wave(side = 'right') {
    const A = side === 'right' ? 'armR' : 'armL', E = side === 'right' ? 'elbowR' : 'elbowL';
    return this._gest([[{ [A]: 140, [E]: 20, headTilt: 6 }, 0.25, 'back.out(2)'],
      [{ [E]: 55 }, 0.16], [{ [E]: 10 }, 0.16], [{ [E]: 55 }, 0.16], [{ [E]: 10 }, 0.16], [{ [E]: 45 }, 0.16],
      [{ [A]: 0, [E]: 0, headTilt: 0 }, 0.4, 'power2.inOut']]);
  }
  nod() { return this._gest([[{ headNod: 7, browY: -1 }, 0.14], [{ headNod: -2 }, 0.14], [{ headNod: 6 }, 0.14], [{ headNod: 0, browY: 0 }, 0.25]]); }
  shakeHead() { return this._gest([[{ faceX: -6, headTilt: -3 }, 0.12], [{ faceX: 6, headTilt: 3 }, 0.16], [{ faceX: -5, headTilt: -2 }, 0.16], [{ faceX: 4, headTilt: 2 }, 0.15], [{ faceX: 0, headTilt: 0 }, 0.2]]); }
  shrug() {
    return this._gest([[{ shoulder: 7, armL: 34, armR: 34, elbowL: 70, elbowR: 70, headTilt: 9, browY: -4, mouthOpen: 0.05 }, 0.25, 'back.out(2)'],
      [{}, 0.5], [{ shoulder: 0, armL: 0, armR: 0, elbowL: 0, elbowR: 0, headTilt: 0, browY: 0, mouthOpen: 0 }, 0.35, 'power2.inOut']]);
  }
  /** Walk to an x position with bob, step squash and a slight forward lean. */
  walkTo(x, { speed = 150 } = {}) {
    const dist = x - this.x;
    if (Math.abs(dist) < 2) return Promise.resolve();
    const walking = !!this._ch?.move && this.motion.walk > 0.5;
    this.face(Math.sign(dist));
    gsap.killTweensOf(this.motion, 'walk');
    this.motion.walk = 1;
    // (fix) _run() replaces a timeline's onComplete, so the walk never wound down; end it inside the timeline
    const tl = gsap.timeline();
    // starting from a walk, keep the speed up instead of easing in again
    tl.to(this, { x, duration: Math.abs(dist) / speed, ease: walking ? 'sine.out' : 'sine.inOut' });
    tl.call(() => gsap.to(this.motion, { walk: 0, duration: 0.2 }));
    tl._cleanup = () => { this.motion.walk = 0; };
    return this._run('move', tl);
  }
  face(dir) {
    if (!dir || dir === this.facing) return;
    this.facing = dir;
    if (!this._ch?.body) this._run('body', gsap.timeline().fromTo(this.motion, { sq: -0.08 }, { sq: 0, duration: 0.3, ease: 'back.out(2)' }));
  }
  moveTo(x, y, duration = 0.6) { return this._run('move', gsap.timeline().to(this, { x, y, duration, ease: 'power2.inOut' })); }

  /** Stop talking now and remove the speech bubble. */
  hush() {
    this._sayId = (this._sayId || 0) + 1;
    this._talk = 0;
    if (this._bubble) { const b = this._bubble; this._bubble = null; this.stage._bubbles?.delete(b); gsap.to(b.g, { opacity: 0, duration: 0.15, onComplete: () => b.g.remove() }); }
  }

  /** Speech bubble with typewriter text and lip flap. */
  async say(text, { emotion, intensity = 0.8, hold } = {}) {
    this.hush(); // one bubble per character: a new line replaces the old one
    const myId = this._sayId;
    if (emotion) this.feel(emotion, intensity);
    const st = this.stage, s = this.scale;
    st._bubbles ||= new Set();
    const g = el('g', { 'pointer-events': 'none' }, st.layers.fx);
    const inner = el('g', {}, g); // inner pops in; outer follows the character
    const t = el('text', { 'font-family': st.fontFamily, 'font-size': 24, fill: this.pal.line }, inner);
    t.textContent = text;
    const bb = t.getBBox();
    const w = clamp(bb.width + 34, 70, 520), h = bb.height + 22;
    let bx = clamp(this.x + 40 * s * this.facing - (this.facing < 0 ? w : 0), 10, st.width - w - 10);
    let by = this.y + (this.metrics.topY - 54) * s - h;
    // stack above any other character's bubble that would overlap this one
    for (let tries = 0; tries < 4; tries++) {
      const hit = [...st._bubbles].find((o) => bx < o.x + o.w + 8 && bx + w + 8 > o.x && by < o.y + o.h + 26 && by + h + 26 > o.y);
      if (!hit) break;
      by = hit.y - h - 30;
    }
    by = Math.max(8, by);
    const rec = { g, x: bx, y: by, w, h, owner: this, ax: this.x, ay: this.y };
    this._bubble = rec;
    st._bubbles.add(rec);
    if (this._emote) this._emote.g.setAttribute('opacity', 0.35); // don't let an emote sit under the words
    const tailX = clamp(this.x + 18 * s * this.facing, bx + 16, bx + w - 16);
    const d = `M${bx + 14},${by} H${bx + w - 14} Q${bx + w},${by} ${bx + w},${by + 14} V${by + h - 14} Q${bx + w},${by + h} ${bx + w - 14},${by + h} H${tailX + 10} L${tailX - 2},${by + h + 18} L${tailX - 6},${by + h} H${bx + 14} Q${bx},${by + h} ${bx},${by + h - 14} V${by + 14} Q${bx},${by} ${bx + 14},${by} Z`;
    const bubble = el('path', { d, fill: '#fffaf0', stroke: this.pal.line, 'stroke-width': 2.4, 'stroke-linejoin': 'round' }, inner);
    inner.insertBefore(bubble, t);
    t.setAttribute('x', bx + 17); t.setAttribute('y', by + h / 2 + bb.height * 0.32);
    t.textContent = '';
    await new Promise((r) => gsap.timeline({ onComplete: r }).from(bubble, { drawSVG: '0%', duration: 0.35, ease: 'power1.inOut' }).from(inner, { scale: 0.85, svgOrigin: `${tailX} ${by + h}`, duration: 0.35, ease: 'back.out(2)' }, 0));
    for (let i = 0; i < text.length; i++) {
      if (this._sayId !== myId) return; // interrupted by hush() or a newer say()
      t.textContent = text.slice(0, i + 1);
      const c = text[i].toLowerCase();
      this._viseme(c);
      await wait(c === ',' || c === '.' ? 0.16 : 0.045);
    }
    this._talk = 0;
    await wait(hold ?? clamp(text.length * 0.04, 0.8, 2.6));
    if (this._sayId !== myId) return;
    this.hush();
    await wait(0.15);
  }

  /** the mouth for one letter while talking (bhava-acting.js gives it proper mouth shapes) */
  _viseme(c) { this._talk = /[aeiouáéíóú]/.test(c) ? 0.45 + Math.random() * 0.25 : /[ ,.!?]/.test(c) ? 0 : 0.15; }

  destroy() {
    hooks.emit('figure:destroy', this);
    this.hush();
    if (this._emote) { this._emote.tl.kill(); this._emote.g.remove(); }
    Object.values(this._ch || {}).forEach((tl) => tl && tl.kill());
    (this._offs || []).forEach((off) => off());
    gsap.killTweensOf([this, this.state, this.gesture, this.motion]);
    this.stage.actors = this.stage.actors.filter((a) => a !== this);
    this.root.remove(); this.shadowEl.remove(); this.fxG.remove();
  }

  /* ── per-frame render ── */
  update(t, dt) {
    const S = this.state, G = this.gesture, M = this.motion, st = this.stage, n = st.noise, sd = this._seed;

    // blinking
    if (t > this._nextBlink) { this.blink(); if (Math.random() < 0.15) this.blink(0.22); }

    // look / attention
    const target = this._lookTarget(t);
    const hp = this.headPos;
    let gx = 0, gy = 0, fx = 0, fy = 0, tilt = 0;
    if (target) {
      const dx = (target.x - hp.x) * this.facing, dy = target.y - hp.y;
      gx = clamp(dx / 110, -1, 1) * 3.4; gy = clamp(dy / 110, -1, 1) * 2.8;
      fx = clamp(dx / 260, -1, 1) * 6; fy = clamp(dy / 260, -1, 1) * 5;
      tilt = clamp(dx / 400, -1, 1) * 4;
    }
    // saccades when idle-looking
    const sc = this._sacc;
    if (t > sc.next) { sc.tx = (Math.random() - 0.5) * (target ? 0.8 : 2.4); sc.ty = (Math.random() - 0.5) * (target ? 0.6 : 1.6); sc.next = t + 0.5 + Math.random() * 2.2; }
    sc.x = approach(sc.x, sc.tx, 40, dt); sc.y = approach(sc.y, sc.ty, 40, dt);
    const L = this.look;
    L.gx = approach(L.gx, gx, 22, dt); L.gy = approach(L.gy, gy, 22, dt); // eyes: fast
    L.fx = approach(L.fx, fx, 5, dt); L.fy = approach(L.fy, fy, 5, dt); // head: slower
    L.tilt = approach(L.tilt, tilt, 3.5, dt);

    // walking
    if (M.walk > 0) M.step += Math.abs(this.x - this._lastX) / 26;
    const walkBob = M.walk * Math.abs(Math.sin(M.step * Math.PI)) * -5;
    const walkLean = M.walk * 4;
    const dxRoot = this.x - this._lastX;
    this._lastX = this.x;

    // breathing, sway, tremble
    this._breathPh += dt * 1.7 * S.breath;
    const br = Math.sin(this._breathPh);
    const swayA = n(t * 0.22, sd) * 1.6 * S.sway;
    const swayX = n(sd, t * 0.18) * 1.5 * S.sway;
    const trem = S.tremble;
    const tx = n(t * 22, sd + 5) * 1.3 * trem, ty = n(sd + 9, t * 22) * 0.8 * trem;

    const sq = S.squash + M.sq;
    const lean = S.lean + G.lean + swayA + walkLean;

    // root transform
    const s = this.scale;
    const rootM = new DOMMatrix().translate(this.x + swayX + tx, this.y + M.y + walkBob + ty).scale(s * this.facing, s);
    this.root.setAttribute('transform', matStr(rootM));
    this.shadowEl.setAttribute('cx', this.x + 4); this.shadowEl.setAttribute('cy', this.y + 2);
    const air = clamp(-M.y / 80, 0, 0.7);
    this.shadowEl.setAttribute('rx', (46 * s * (1 + sq) * (1 - air * 0.5)).toFixed(1));
    this.shadowEl.setAttribute('opacity', (0.28 * (1 - air)).toFixed(2));

    // body: squash/stretch from the feet, lean
    const bodyM = new DOMMatrix().rotate(lean).scale(1 + sq, 1 - sq).translate(0, 0);
    // breathing lifts chest/head slightly
    this.body.setAttribute('transform', matStr(bodyM));
    this.legs.forEach((lg, i) => {
      const ph = M.step * Math.PI + i * Math.PI;
      const lift = M.walk * Math.max(0, Math.sin(ph)) * -5;
      const off = M.walk * Math.cos(ph) * 5;
      lg.setAttribute('transform', `translate(${off.toFixed(1)},${lift.toFixed(1)})`);
    });

    const shoulderY = -S.shoulder - G.shoulder - br * 0.6;
    const nod = S.headNod + G.headNod;
    const headRot = S.headTilt + G.headTilt + L.tilt + n(t * 0.3, sd + 2) * 1.5 * S.sway + tx * 0.8;
    const headM = new DOMMatrix().translate(0, -122 + nod * 0.45 - br * 1.1 + shoulderY * 0.4).rotate(headRot);
    this.headPivot.setAttribute('transform', matStr(headM));

    // face slides inside the head (fake 3/4 turn)
    const fX = S.faceX + G.faceX + L.fx, fY = S.faceY + nod * 0.55 + L.fy;
    this.faceG.setAttribute('transform', `translate(${fX.toFixed(2)},${fY.toFixed(2)})`);
    this.hairFront.setAttribute('transform', `translate(${(fX * 0.35).toFixed(2)},${(fY * 0.2).toFixed(2)})`);
    this.ears[0].setAttribute('cx', -41 + fX * 0.3); this.ears[1].setAttribute('cx', 41 + fX * 0.3);

    // eyes
    const open = Math.max(0, S.eyeOpen * (1 - this.blinkAmt));
    const wide = S.eyeWide;
    const gzx = clamp(S.gazeX + L.gx + sc.x, -4.5, 4.5), gzy = clamp(S.gazeY + L.gy + sc.y, -3.5, 3.5);
    this.eyes.forEach((e) => {
      const rx = 6.4 * wide, ry = 7.8 * wide;
      const smile = S.eyeSmile;
      const top = -2 * ry * Math.min(open, 1.3);
      const bot = 2 * ry * open * (1 - smile) - smile * 1.1 * ry * Math.min(open, 1);
      const cx = e.s * 15 + gzx * 0.7, cy = -42 + gzy * 0.6 - S.browY * 0.1;
      e.g.setAttribute('transform', `translate(${cx.toFixed(2)},${cy.toFixed(2)})`);
      e.shape.setAttribute('d', `M${-rx},0 Q${(gzx * 0.3).toFixed(2)},${top.toFixed(2)} ${rx},0 Q${(gzx * 0.3).toFixed(2)},${bot.toFixed(2)} ${-rx},0 Z`);
      const showHl = open * (1 - smile) > 0.35;
      e.hl.setAttribute('cx', (-1.8 * wide + gzx * 0.35).toFixed(2)); e.hl.setAttribute('cy', (-2.6 * wide * Math.min(open, 1)).toFixed(2));
      e.hl2.setAttribute('cx', (1.8 * wide + gzx * 0.35).toFixed(2)); e.hl2.setAttribute('cy', (1.6 * wide * Math.min(open, 1)).toFixed(2));
      e.hl.setAttribute('opacity', showHl ? 1 : 0); e.hl2.setAttribute('opacity', showHl ? 0.8 : 0);
    });

    // brows
    this.brows.forEach((b, i) => {
      const sgn = i === 0 ? -1 : 1;
      const asym = (i === 0 ? -1 : 0.3) * S.browAsym;
      const base = -55 + S.browY + G.browY + asym - (open > 1 ? (open - 1) * 6 : 0);
      const inY = base - S.browInner, outY = base + S.browInner * 0.35;
      b.setAttribute('d', `M${sgn * 8},${inY.toFixed(2)} Q${sgn * 15},${(Math.min(inY, outY) - 3).toFixed(2)} ${sgn * 23},${outY.toFixed(2)}`);
    });

    // mouth
    const w = S.mouthWidth, hw = w / 2, sm = S.mouthSmile;
    const mo = clamp(S.mouthOpen + G.mouthOpen + this._talk * (0.6 + n(t * 18, sd) * 0.4), 0, 1.2);
    const cy0 = -20 - sm * 3.5;
    const lY = cy0 - S.mouthAsym * 0.5, rY = cy0 + S.mouthAsym * 0.5;
    if (mo < 0.06) {
      this.mouth.setAttribute('d', `M${-hw},${lY.toFixed(2)} Q0,${(-20 + sm * 6).toFixed(2)} ${hw},${rY.toFixed(2)}`);
      this.mouth.setAttribute('fill', 'none');
    } else {
      const up = cy0 - sm * 1.5 - mo * (3 + Math.max(0, 14 - w) * 0.45);
      const low = cy0 + sm * 8 + mo * 16;
      this.mouth.setAttribute('d', `M${-hw},${lY.toFixed(2)} Q0,${up.toFixed(2)} ${hw},${rY.toFixed(2)} Q0,${low.toFixed(2)} ${-hw},${lY.toFixed(2)} Z`);
      this.mouth.setAttribute('fill', this.pal.lips);
    }

    this.cheeks.forEach((c) => c.setAttribute('opacity', clamp(S.blush, 0, 1).toFixed(2)));
    this.flushEl.setAttribute('opacity', (clamp(S.flush, 0, 1) * 0.28 + (this._flash || 0) * 0.45).toFixed(2));

    // tears and sweat
    const tearCycle = (t * 0.7) % 1;
    this.tears.forEach((te, i) => {
      const sgn = i === 0 ? -1 : 1;
      const yy = -36 + tearCycle * 22;
      te.setAttribute('transform', `translate(${sgn * 17 + gzx * 0.4},${yy.toFixed(1)}) scale(${(0.8 + tearCycle * 0.4).toFixed(2)})`);
      te.setAttribute('opacity', (clamp(S.tear, 0, 1) * (1 - tearCycle * 0.6)).toFixed(2));
    });
    const sw = (t * 0.5) % 1;
    this.sweatEl.setAttribute('transform', `translate(0,${(sw * 10).toFixed(1)})`);
    this.sweatEl.setAttribute('opacity', (clamp(S.sweat, 0, 1) * (1 - sw * 0.5)).toFixed(2));

    // arms
    const armSwing = M.walk * Math.sin(M.step * Math.PI) * 14;
    this.arms.forEach((a) => {
      const left = a.s < 0;
      const raise = (left ? S.armL + G.armL : S.armR + G.armR) + (left ? armSwing : -armSwing) + br * 1.2;
      const bend = left ? S.elbowL + G.elbowL : S.elbowR + G.elbowR;
      const rot = left ? raise : -raise;
      a.sh.setAttribute('transform', `translate(${a.s * 27},${(-111 + shoulderY).toFixed(2)}) rotate(${rot.toFixed(2)})`);
      a.fore.setAttribute('transform', `translate(0,29) rotate(${(left ? -bend : bend).toFixed(2)})`);
    });

    // earrings: damped pendulums driven by head rotation & body motion
    const headVel = (headRot - this._lastHeadRot) / Math.max(dt, 0.001);
    this._lastHeadRot = headRot;
    this._earring.forEach((e, i) => {
      const acc = -e.a * 120 - e.v * 7 - headVel * 2.2 - dxRoot * 40 * this.facing;
      e.v += acc * dt; e.a += e.v * dt;
      e.a = clamp(e.a, -45, 45);
      const sgn = i === 0 ? -1 : 1;
      this.earrings[i].setAttribute('transform', `translate(${sgn * 42 + fX * 0.3},-35) rotate(${(e.a - headRot - lean).toFixed(2)})`);
    });

    // emote marks follow her too
    if (this._emote) this._emote.g.setAttribute('transform', `translate(${(this.x - this._emote.ax).toFixed(1)},${(this.y + M.y + walkBob - this._emote.ay).toFixed(1)})`);

    // speech bubble follows the speaker (walks and hops)
    if (this._bubble) {
      const b = this._bubble;
      const bx = clamp(this.x - b.ax, -b.x + 8, st.width - b.x - b.w - 8);
      b.g.setAttribute('transform', `translate(${bx.toFixed(1)},${Math.min(0, this.y + M.y + walkBob - b.ay).toFixed(1)})`);
    }

    // secondary motion chains (in root-local space)
    const wind = st.wind;
    const fxf = (i) => (wind + n(t * 0.8 + i * 0.15, sd) * wind * 1.6) * 30 * this.facing - 0;
    const toLocal = (px, py) => {
      const m = bodyM.multiply(headM);
      const p = m.transformPoint(new DOMPoint(px, py));
      return [p.x, p.y];
    };
    const k = dt > 0 ? 1 : 0;
    if (Math.abs(dxRoot) > 50 || !this._chainsReady) { // first frame or teleport: reset
      this._chainsReady = true;
      this.scarfChain.reset(...toLocal(-34, -74)); this.braidChain.reset(...toLocal(-6, -64));
    } else if (k) {
      const shiftX = -(dxRoot / s) * this.facing, shiftY = 0;
      this.scarfChain.shift(shiftX * 0.9, shiftY); this.braidChain.shift(shiftX * 0.6, shiftY);
    }
    if (this.scarfEl && k) {
      const [ax, ay] = toLocal(-34, -74);
      this.scarfChain.step(ax, ay, dt, (i) => fxf(i) - 40, 700, 0.94);
      const d = this.scarfChain.ribbon(12, 24);
      this.scarfEl.setAttribute('d', d); this.scarfHatch.setAttribute('d', d);
    }
    if (this.braidEl && k) {
      const [ax, ay] = toLocal(-6, -64);
      this.braidChain.step(ax, ay, dt, (i) => fxf(i) * 0.25 - 60, 1100, 0.9);
      this.braidEl.setAttribute('d', this.braidChain.ribbon(15, 7));
      const end = this.braidChain.p[this.braidChain.p.length - 1];
      this.braidTie.setAttribute('cx', end.x); this.braidTie.setAttribute('cy', end.y);
    }
  }
}

/* ───────────────────────── convenience ───────────────────────── */

/** Run steps in order: await sequence([() => a.feel('joy'), () => world.draw('sun')]) */
export async function sequence(steps) { for (const s of steps) await s(); }
export { wait, gsap };

export default { VERSION, Stage, World, Character, Pencil, PRESETS, NEUTRAL, PALETTES, definePreset, definePrefab, prefabs, resolveEmotion, sequence, wait, gsap };
// names that survive minifying (add-on records, errors)
Stage.bhavaName = 'Stage'; Character.bhavaName = 'Character';
