/*!
 * Bhava Story tools: objects in hands (hold, give, drop, pick up), two-person moments, divine effects
 * and lighting moods. Scenes as data use these too (world steps: take, give, drop, moment, divine, mood).
 *
 *   const ring = rama.hold('ring');                 // in his right hand; follows the hand every frame
 *   await rama.give(hanuman);                       // walks close, gives, Hanuman receives it in his hand
 *   hanuman.drop(); await sita.pickUp(ring);        // drop to the ground; walk over, bend, pick up
 *   await moment('embrace', rama, bharata, { emotion: 'karuna', hold: 2 });
 *   await moment('blessing', vasishtha, rama);      // rama kneels, a hand on his head
 *   divine(stage, 'flowerRain', { duration: 4 });   divine(stage, 'halo', { on: rama });
 *   await divine(stage, 'descend', { on: indra });  await divine(stage, 'vanish', { on: maricha });
 *   lightingMood(world, 'sorrow', { duration: 2 }); // dawn, golden, romance, tense, sorrow, fear, battle, divine, none
 *
 *   defineProp('conch', (g, el) => { ... });   defineMoment('touchFeet', async (a, b, o) => { ... });
 *   defineMood('dream', { tint: '#c8a0ff', alpha: 0.3, blend: 'soft-light', time: 21 });
 */
import { gsap, el, wait } from './bhava.js';
import { Figure } from './bhava-figure.js';
import { defineAddon, use } from './bhava-addons.js';

const LINE = '#2a1d1a';

/* ───────────── props: small drawn objects ───────────── */
export const PROPS = {
  mango: (g) => { el('path', { d: 'M-7,2 C-9,-8 4,-12 8,-4 C11,3 4,10 -2,9 C-5,8 -6,5 -7,2 Z', fill: '#f2b33a', stroke: LINE, 'stroke-width': 1.2 }, g); el('path', { d: 'M3,-9 q4,-4 8,-3 q-3,3 -8,3', fill: '#5a8a3a' }, g); },
  flower: (g) => { for (let i = 0; i < 5; i++) el('ellipse', { cx: Math.cos(i * 1.257) * 4, cy: Math.sin(i * 1.257) * 4, rx: 3.6, ry: 2.4, transform: `rotate(${i * 72},${Math.cos(i * 1.257) * 4},${Math.sin(i * 1.257) * 4})`, fill: '#f2a0b8', stroke: LINE, 'stroke-width': 0.6 }, g); el('circle', { r: 2.4, fill: '#f2d06a' }, g); },
  lotus: (g) => { for (let p = -2; p <= 2; p++) el('ellipse', { cx: p * 3, cy: -4 + Math.abs(p) * 1.5, rx: 3, ry: 7 - Math.abs(p) * 1.5, transform: `rotate(${p * 18},${p * 3},${-4 + Math.abs(p) * 1.5})`, fill: p ? '#f2a0b8' : '#fbd0dc', stroke: LINE, 'stroke-width': 0.6 }, g); },
  garland: (g) => { const d = []; for (let i = 0; i <= 14; i++) { const a = Math.PI * (i / 14); d.push([Math.cos(a) * 12, Math.sin(a) * 18]); } d.forEach(([x, y], i) => el('circle', { cx: x, cy: y, r: 2.8, fill: i % 3 ? '#f2a03a' : '#f8e8f0', stroke: LINE, 'stroke-width': 0.5 }, g)); },
  ring: (g) => { el('circle', { r: 4.5, fill: 'none', stroke: '#e2b13c', 'stroke-width': 2.2 }, g); el('circle', { cx: 0, cy: -5, r: 2.2, fill: '#c8283a', stroke: LINE, 'stroke-width': 0.6 }, g); },
  letter: (g) => { el('rect', { x: -9, y: -6, width: 18, height: 12, rx: 1.5, fill: '#f6ead0', stroke: LINE, 'stroke-width': 1 }, g); el('path', { d: 'M-6,-2 h12 M-6,1 h9 M-6,4 h11', stroke: '#8a6a4a', 'stroke-width': 0.8 }, g); el('circle', { cx: 6, cy: 4, r: 2, fill: '#c8283a' }, g); },
  lamp: (g) => { el('path', { d: 'M-9,0 Q0,8 9,0 Q0,3 -9,0 Z', fill: '#b8643a', stroke: LINE, 'stroke-width': 1 }, g); el('path', { d: 'M0,-1 C-3,-5 -1,-9 0,-12 C1,-9 3,-5 0,-1 Z', fill: '#ffcf5a', class: 'bhava-flame' }, g); },
  pot: (g) => { el('path', { d: 'M-8,-10 h16 l-2,4 C10,-3 11,6 0,9 C-11,6 -10,-3 -6,-6 Z', fill: '#b8643a', stroke: LINE, 'stroke-width': 1 }, g); },
  stone: (g) => { el('path', { d: 'M-6,2 C-7,-4 -2,-6 3,-5 C7,-3 7,3 3,5 C-1,6 -5,5 -6,2 Z', fill: '#8a8478', stroke: LINE, 'stroke-width': 1 }, g); },
  bow: (g) => { el('path', { d: 'M0,-30 Q14,0 0,30', fill: 'none', stroke: '#7a4a2a', 'stroke-width': 3, 'stroke-linecap': 'round' }, g); el('path', { d: 'M0,-30 L0,30', stroke: '#e8e0d0', 'stroke-width': 0.8 }, g); },
};
export function defineProp(name, draw) { PROPS[name] = draw; return draw; }

/** the hand's point on stage: hand 0 left, 1 right (null before the first frame) */
export function handPos(fig, hand = 1) {
  const J = fig._J, m = fig._rootM; if (!J || !m || !J.H || !J.H[hand]) return null;
  const p = m.transformPoint(new DOMPoint(J.H[hand][0], J.H[hand][1]));
  return { x: p.x, y: p.y };
}

export class Prop {
  constructor(stage, kind = 'mango', { x = 0, y = stage.groundY, scale = 1 } = {}) {
    this.stage = stage; this.kind = kind; this.x = x; this.y = y; this.scale = scale; this.rot = 0;
    this.g = el('g', { class: 'bhava-prop', 'pointer-events': 'none' }, stage.layers.fx);
    this.inner = el('g', {}, this.g);
    if (typeof kind === 'function') kind(this.inner, el);
    else if (typeof kind === 'string' && PROPS[kind]) PROPS[kind](this.inner, el);
    else if (typeof kind === 'string') this.inner.innerHTML = kind; // your own SVG markup
    this.holder = null; this.hand = 1;
    this._off = stage.on('tick', () => this._follow());
    this._place();
  }
  _follow() {
    if (!this.holder) return;
    const p = handPos(this.holder, this.hand); if (!p) return;
    this.x = p.x; this.y = p.y; this.scale = this.holder.scale * 1.3; this._place();
  }
  _place() { this.g.setAttribute('transform', `translate(${this.x.toFixed(1)},${this.y.toFixed(1)}) rotate(${this.rot.toFixed(1)}) scale(${this.scale.toFixed(3)})`); }
  /** move to a point (or a hand) over time; resolves on arrival */
  flyTo(x, y, { duration = 0.45, arc = 30, ease = 'power1.inOut' } = {}) {
    const o = { t: 0 }, x0 = this.x, y0 = this.y;
    return new Promise((r) => gsap.to(o, { t: 1, duration, ease, onUpdate: () => { const t = o.t; this.x = x0 + (x - x0) * t; this.y = y0 + (y - y0) * t - Math.sin(t * Math.PI) * arc; this._place(); }, onComplete: r }));
  }
  destroy() { this._off?.(); gsap.killTweensOf(this); this.g.remove(); if (this.holder) this.holder._held[this.hand] = null; this.holder = null; }
}

async function approach(a, b, dist) {
  const d = b.x - a.x, want = dist * a.scale;
  if (Math.abs(d) > want + 4) await a.walkTo(b.x - Math.sign(d || 1) * want, { speed: 120 });
  a.face(Math.sign(b.x - a.x) || a.facing); b.face(Math.sign(a.x - b.x) || b.facing);
}

use(defineAddon({
  name: 'story',
  requires: ['poses'],
  install(api) {
    api.extend(Figure, {
      /** hold an object (a prop name, a Prop, a draw function or SVG markup) in a hand; returns the Prop */
      hold(obj, { hand = 1 } = {}) {
        this._held ||= [null, null];
        const p = obj instanceof Prop ? obj : new Prop(this.stage, obj, { x: this.x, y: this.y - 100 });
        if (p.holder && p.holder !== this) p.holder._held[p.hand] = null;
        this._held[hand]?.destroy?.();
        p.holder = this; p.hand = hand; this._held[hand] = p; p._follow();
        return p;
      },
      holding(hand = 1) { return (this._held || [])[hand] || null; },
      /** let go: the object falls to the ground and stays there (a Prop you can pick up) */
      drop(hand = 1) {
        const p = this.holding(hand); if (!p) return null;
        this._held[hand] = null; p.holder = null;
        gsap.to(p, { y: this.stage.groundY - 4, rot: 80 * this.facing, duration: 0.45, ease: 'bounce.out', onUpdate: () => p._place() });
        return p;
      },
      /** walk to an object on the ground, bend, take it */
      async pickUp(p, { hand = 1 } = {}) {
        if (Math.abs(p.x - this.x) > 30 * this.scale) await this.walkTo(p.x - Math.sign(p.x - this.x) * 30 * this.scale, { speed: 120 });
        this.face(Math.sign(p.x - this.x) || this.facing);
        await this.pose('kneel', { duration: 0.3 }); await wait(0.15);
        const h = handPos(this, hand); if (h) await p.flyTo(h.x, h.y, { duration: 0.2, arc: 4 });
        p.rot = 0; this.hold(p, { hand });
        await this.pose('stand', { duration: 0.35 });
        return p;
      },
      /** give what is in a hand to someone: walk close, offer, they receive it in their hand */
      async give(other, { hand = 1, to = 1, distance = 70 } = {}) {
        const p = this.holding(hand); if (!p) return null;
        await approach(this, other, distance);
        this.pose('give', { duration: 0.3 }); other.pose('receive', { duration: 0.3 });
        await wait(0.45);
        this._held[hand] = null; p.holder = null;
        const h = handPos(other, to) || { x: other.x, y: other.y - 100 * other.scale };
        await p.flyTo(h.x, h.y, { duration: 0.35, arc: 10 });
        other.hold(p, { hand: to });
        this.emit('give', { from: this, to: other, prop: p }); other.emit('receive', { from: this, to: other, prop: p });
        await wait(0.3);
        this.pose('stand', { duration: 0.4 }); other.pose('stand', { duration: 0.4 });
        return p;
      },
    });
    api.on('figure:destroy', (f) => { (f._held || []).forEach((p) => p && p.destroy()); });
  },
}));

/* ───────────── two-person moments ───────────── */
export const MOMENTS = {
  async embrace(a, b, { emotion = 'karuna', hold = 1.6, intensity = 0.8 } = {}) {
    await approach(a, b, 44);
    a.feel(emotion, intensity); b.feel(emotion, intensity);
    a.pose('embrace', { duration: 0.35 }); b.pose('embrace', { duration: 0.35 });
    await wait(hold);
    a.pose('stand', { duration: 0.5 }); b.pose('stand', { duration: 0.5 });
  },
  async greet(a, b, { hold = 0.9 } = {}) {
    a.face(Math.sign(b.x - a.x) || 1); b.face(Math.sign(a.x - b.x) || -1);
    a.pose('namaste', { duration: 0.3 }); await wait(0.15); b.pose('namaste', { duration: 0.3 });
    a.nod?.(); b.nod?.();
    await wait(hold); a.pose('stand'); b.pose('stand');
  },
  /** b kneels before a, a lays a hand on b's head */
  async blessing(a, b, { hold = 1.4 } = {}) {
    await approach(b, a, 84);
    b.feel('shanta', 0.6); a.feel('shanta', 0.7);
    await b.pose('kneel', { duration: 0.45 });
    a.reach?.(1, b, { at: 'head', approach: false });
    await wait(hold);
    a.reach?.(1, null); await b.pose('stand', { duration: 0.5 });
  },
  /** a comes to b in sorrow and lays a hand on b's shoulder */
  async console(a, b, { hold = 2 } = {}) {
    b.feel('karuna', 0.9); a.feel('karuna', 0.5);
    a.reach?.(1, b, { at: 'shoulder' });
    await wait(1.2 + hold);
    a.reach?.(1, null);
  },
  /** both wave, then a walks away (to: a stage x) */
  async farewell(a, b, { to, emotion = 'karuna' } = {}) {
    a.face(Math.sign(b.x - a.x) || 1); b.face(Math.sign(a.x - b.x) || -1);
    a.feel(emotion, 0.5); b.feel(emotion, 0.6);
    a.wave?.(); await wait(0.3); b.wave?.(); await wait(1);
    if (to != null) await a.walkTo(to, { speed: 110 });
  },
  /** lines alternate between a and b: lines = ['a says', 'b answers', ...] */
  async argue(a, b, { lines = [], emotion = 'raudra' } = {}) {
    a.face(Math.sign(b.x - a.x) || 1); b.face(Math.sign(a.x - b.x) || -1);
    for (let i = 0; i < lines.length; i++) await (i % 2 ? b : a).say(lines[i], { emotion, intensity: 0.6 + i * 0.05 });
  },
};
export function defineMoment(name, fn) { MOMENTS[name] = fn; return fn; }
/** play a two-person moment: moment('embrace', rama, bharata, opts) */
export function moment(kind, a, b, opts) { const m = MOMENTS[kind]; if (!m) throw new Error('Bhava: unknown moment ' + kind); return m(a, b, opts || {}); }

/* ───────────── divine effects ───────────── */
function defs(stage) {
  if (stage._divDefs) return stage._divDefs;
  const d = el('defs', {}, stage.svg), id = stage.id + '-div';
  const rg = el('radialGradient', { id: id + '-glow' }, d);
  el('stop', { offset: '0', 'stop-color': '#fff6c8', 'stop-opacity': '0.95' }, rg); el('stop', { offset: '0.45', 'stop-color': '#ffd870', 'stop-opacity': '0.45' }, rg); el('stop', { offset: '1', 'stop-color': '#ffd870', 'stop-opacity': '0' }, rg);
  const lg = el('linearGradient', { id: id + '-beam', x1: 0, y1: 0, x2: 0, y2: 1 }, d);
  el('stop', { offset: '0', 'stop-color': '#fff6c8', 'stop-opacity': '0' }, lg); el('stop', { offset: '0.3', 'stop-color': '#fff6c8', 'stop-opacity': '0.6' }, lg); el('stop', { offset: '1', 'stop-color': '#fff0b0', 'stop-opacity': '0.15' }, lg);
  return (stage._divDefs = { glow: `url(#${id}-glow)`, beam: `url(#${id}-beam)` });
}
/** the head where it is drawn now (sitting, kneeling and bowing move it), else where it stands */
const headOf = (f) => {
  const J = f._J, M = f._rootM;
  if (J && J.headM && M && M.multiply) { const p = M.multiply(J.headM).transformPoint(new DOMPoint(0, -(f.H ? f.H.h : 40) * 0.35)); return { x: p.x, y: p.y }; }
  return { x: f.x, y: f.y + (f.metrics?.headY ?? -250) * f.scale };
};

export const DIVINE = {
  /** petals fall over the whole view */
  flowerRain(stage, { duration = 4, count = 60, colors = ['#f6a0b8', '#fff0a8', '#ffffff', '#f2a03a'] } = {}) {
    const V = stage.view, g = el('g', { 'pointer-events': 'none' }, stage.layers.fx);
    for (let i = 0; i < count; i++) {
      const x = V.x + Math.random() * V.w, p = el('ellipse', { rx: 4.5, ry: 2.4, fill: colors[i % colors.length], opacity: 0.95 }, g);
      const o = { y: V.y - 20 - Math.random() * 200, x, r: Math.random() * 360 };
      const set = () => p.setAttribute('transform', `translate(${o.x.toFixed(1)},${o.y.toFixed(1)}) rotate(${o.r.toFixed(0)})`); set();
      gsap.to(o, { y: stage.groundY + 4, x: x + (Math.random() - 0.5) * 120, r: o.r + 540, duration: duration * (0.6 + Math.random() * 0.5), delay: Math.random() * duration * 0.5, ease: 'none', onUpdate: set });
    }
    return wait(duration * 1.15).then(() => gsap.to(g, { opacity: 0, duration: 0.6, onComplete: () => g.remove() }));
  },
  /** a glowing halo behind someone's head that follows them; returns { remove() } */
  halo(stage, { on, size = 70 } = {}) {
    const D = defs(stage), A = stage.layers.actors, g = el('g', { 'pointer-events': 'none' });
    A.parentNode.insertBefore(g, A); // behind the characters
    const c = el('circle', { r: size, fill: D.glow, opacity: 0 }, g), ring = el('circle', { r: size * 0.55, fill: 'none', stroke: '#ffe08a', 'stroke-width': 3, opacity: 0 }, g);
    gsap.to([c, ring], { attr: { opacity: 0.9 }, duration: 0.6 });
    const off = stage.on('tick', ({ time }) => { const h = headOf(on), s = on.scale * (1 + Math.sin(time * 2) * 0.04); g.setAttribute('transform', `translate(${h.x.toFixed(1)},${h.y.toFixed(1)}) scale(${s.toFixed(3)})`); });
    return { remove: () => { off(); gsap.to([c, ring], { attr: { opacity: 0 }, duration: 0.4, onComplete: () => g.remove() }); } };
  },
  /** a column of light at x (or on someone) */
  async lightColumn(stage, { on, x, duration = 2, width = 120 } = {}) {
    const D = defs(stage), X = on ? on.x : x ?? stage.view.x + stage.view.w / 2;
    const r = el('rect', { x: X - width / 2, y: stage.view.y - 40, width, height: stage.groundY - stage.view.y + 50, fill: D.beam, opacity: 0, 'pointer-events': 'none' }, stage.layers.fx);
    await new Promise((res) => gsap.timeline({ onComplete: res }).to(r, { attr: { opacity: 1 }, duration: 0.5 }).to(r, { attr: { opacity: 0 }, duration: 0.8, delay: duration }));
    r.remove();
  },
  /** someone comes down from the sky in a column of light */
  async descend(stage, { on, height = 420, duration = 1.8 } = {}) {
    const y = on.y; on.y = y - height; on.root.style.opacity = '0';
    const col = DIVINE.lightColumn(stage, { on, duration: duration + 0.4 });
    gsap.to(on.root.style, { opacity: 1, duration: 0.6 });
    await new Promise((r) => gsap.to(on, { y, duration, ease: 'sine.out', onComplete: r }));
    DIVINE.sparkle(stage, { at: { x: on.x, y }, count: 14 });
    await col;
  },
  /** someone fades away in sparkles */
  async vanish(stage, { on, duration = 1 } = {}) {
    const h = headOf(on); DIVINE.sparkle(stage, { at: { x: on.x, y: (on.y + h.y) / 2 }, count: 24, spread: 90 * on.scale });
    await new Promise((r) => gsap.to(on.root.style, { opacity: 0, duration, onComplete: r }));
    on.shadowEl && (on.shadowEl.style.opacity = '0');
  },
  /** a burst of little stars */
  sparkle(stage, { at, count = 16, spread = 60, color = '#fff2a8' } = {}) {
    const g = el('g', { 'pointer-events': 'none' }, stage.layers.fx);
    for (let i = 0; i < count; i++) {
      const s = el('path', { d: 'M0,-5 L1.2,-1.2 L5,0 L1.2,1.2 L0,5 L-1.2,1.2 L-5,0 L-1.2,-1.2 Z', fill: color }, g);
      const o = { x: at.x, y: at.y, k: 0.3 }, a = Math.random() * Math.PI * 2, d = spread * (0.3 + Math.random() * 0.7);
      const set = () => s.setAttribute('transform', `translate(${o.x.toFixed(1)},${o.y.toFixed(1)}) scale(${o.k.toFixed(2)})`); set();
      gsap.timeline({ onUpdate: set }).to(o, { x: at.x + Math.cos(a) * d, y: at.y + Math.sin(a) * d - 20, k: 1 + Math.random(), duration: 0.5, ease: 'power2.out' }).to(o, { k: 0, duration: 0.6, delay: Math.random() * 0.3 });
    }
    return wait(1.5).then(() => g.remove());
  },
  /** a glow that swells around someone (a blessing, a boon, a divine weapon) */
  async radiance(stage, { on, duration = 1.6, size = 220 } = {}) {
    const D = defs(stage), h = headOf(on), c = el('circle', { cx: on.x, cy: (on.y + h.y) / 2, r: 10, fill: D.glow, opacity: 0.9, 'pointer-events': 'none' }, stage.layers.fx);
    await new Promise((r) => gsap.timeline({ onComplete: r }).to(c, { attr: { r: size * on.scale }, duration: duration * 0.5, ease: 'power2.out' }).to(c, { attr: { opacity: 0 }, duration: duration * 0.5 }));
    c.remove();
  },
};
export function defineDivine(name, fn) { DIVINE[name] = fn; return fn; }
/** divine(stage, 'flowerRain' | 'halo' | 'lightColumn' | 'descend' | 'vanish' | 'sparkle' | 'radiance', opts) */
export function divine(stage, kind, opts = {}) { const d = DIVINE[kind]; if (!d) throw new Error('Bhava: unknown divine effect ' + kind); return d(stage.stage || stage, opts); }

/* ───────────── lighting moods ───────────── */
export const LIGHT_MOODS = {
  none:    { alpha: 0 },
  dawn:    { tint: '#ffb070', alpha: 0.28, blend: 'soft-light', time: 6.4, weather: 'clear' },
  golden:  { tint: '#ffb050', alpha: 0.3, blend: 'soft-light', time: 17.4, weather: 'clear' },
  romance: { tint: '#ff90b0', alpha: 0.22, blend: 'soft-light', time: 18.8 },
  tense:   { tint: '#3a2a6a', alpha: 0.28, blend: 'multiply', weather: 'cloudy', wind: 0.6 },
  sorrow:  { tint: '#506080', alpha: 0.35, blend: 'multiply', weather: 'fog' },
  fear:    { tint: '#14202e', alpha: 0.45, blend: 'multiply', time: 22.5, weather: 'fog' },
  battle:  { tint: '#a03020', alpha: 0.24, blend: 'multiply', weather: 'storm', wind: 0.8 },
  divine:  { tint: '#fff0c0', alpha: 0.4, blend: 'screen' },
};
export function defineMood(name, spec) { LIGHT_MOODS[name] = spec; return spec; }
/**
 * Colour the whole scene for a feeling. target: a World (also sets its time, weather and wind unless
 * { world: false }) or a Stage. Returns a promise that resolves when the change is done.
 */
export function lightingMood(target, name = 'none', { duration = 1.5, world = true } = {}) {
  const M = LIGHT_MOODS[name] || LIGHT_MOODS.none, isWorld = !!(target.layers && target.layers.el && target.stage);
  const host = isWorld ? target.layers.el : (target.svg && target.svg.parentNode);
  if (!host) return Promise.resolve();
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  let ov = host.querySelector(':scope > .bhava-mood');
  if (!ov) { ov = document.createElement('div'); ov.className = 'bhava-mood'; ov.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:6;opacity:0'; host.appendChild(ov); }
  if (M.tint) { ov.style.background = M.tint; ov.style.mixBlendMode = M.blend || 'multiply'; }
  if (isWorld && world) {
    if (M.time != null) target.setTime(M.time, duration > 0 ? { over: duration } : undefined);
    if (M.weather) target.setWeather(M.weather);
    if (M.wind != null) target.setWind?.(M.wind);
  }
  target._lightMood = name;
  return new Promise((r) => gsap.to(ov, { opacity: M.alpha || 0, duration, ease: 'sine.inOut', onComplete: r }));
}
