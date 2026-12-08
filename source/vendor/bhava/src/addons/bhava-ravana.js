/*!
 * Bhava Ravana — ten heads on one Figure (optional add-on, prototype).
 *
 *   import { Figure } from 'bhava-js';
 *   import { addHeads } from 'bhava-js/ravana';
 *   const ravana = new Figure(stage, 'ravana', { x: 400 });
 *   const heads = addHeads(ravana);                 // nine more heads, one per rasa
 *   ravana.feel('raudra');                          // the main head (and the body) as usual
 *   heads.get(3).feel('hasya');                     // one extra head on its own
 *   heads.ripple('hasya');                          // a laugh that spreads from head to head
 *   heads.all('bhayanaka');                         // every head at once
 *   heads.setLayout('halo');                        // 'row' (classical) or 'halo'
 *   heads.lookAt(sita);                             // all ten turn to look
 *
 * How it works: each extra head is a real Figure of the same character with its body
 * hidden, so it keeps the whole face system (Indian eyes, bow brows, rasa marks, blinks,
 * glances, tears) and its own emotion. The main Figure drives them: every frame it
 * updates them, shows the matching angle drawing and pins each head to a spot that is
 * drawn per angle (the HEAD_LAYOUTS table), the way an animator cheats a model sheet.
 * Nothing is rotated: in side view the heads fan out behind like a deck of cards
 * instead of hiding behind one another.
 */
import { el, gsap } from '../bhava.js';
import { Figure, defineCharacter, CHARACTERS } from '../bhava-figure.js';

defineCharacter('ravana', {
  name: 'Ravana', body: { base: 'child', shoulderW: 40, chestW: 34, armW: 10 }, pose: 'stand',
  palette: { skin: '#b5754c', skinShade: '#93573a', hair: '#17110f', lips: '#6a2630', cheek: '#c9705a', lower: '#7a2350', lowerTrim: '#e8b23a', drape: '#9a2f2a', drapeTrim: '#f0c24e', metal: '#e6b43a', gem: '#2f9a6a', iris: '#2a160e' },
  parts: { hairBack: 'shoulder', hairFront: 'parted', headwear: 'mukuta', facialHair: 'moustache', faceMark: 'tripundra', upper: 'bare', lower: 'dhoti', drape: 'angavastram' },
  jewellery: ['necklace', 'armlets', 'bangles', 'earrings', 'anklets'],
  personality: { expressiveness: 1.2, tempo: 1.05, energy: 1.1, mood: 'veera', moodIntensity: 0.35, hitReaction: 'raudra' },
});

/** The nine extra heads, one rasa each, left to right in the row. The main head is the tenth. */
export const NINE = ['shanta', 'karuna', 'bhayanaka', 'bibhatsa', 'hasya', 'shringara', 'adbhuta', 'raudra', 'veera'];

/* Where each extra head sits, per drawn angle: x and y in the main head's half-width (w)
   and half-height (h), s = scale, a = which drawing that head shows (degrees, signed toward
   the screen side it faces; 'same' = the main head's angle). Listed back to front. */
const row = (k, side) => ({ x: side * (0.1 + 1.45 * k), y: -0.06 * k * k + 0.12 * k, s: 0.9 - 0.04 * k, a: k >= 3 ? 45 * side : 0 });
const halo = (i) => { const t = (-84 + i * 21) * Math.PI / 180; return { x: Math.sin(t) * 3.6, y: -0.2 - Math.cos(t) * 2.3, s: 0.74, a: Math.abs(i - 4) >= 3 ? 45 * Math.sign(i - 4) : 0 }; };
// turned views: the heads fan up and back behind the main head, like a peacock's tail, so every face peeks out
const fan = (i, { cx, cy, rx, ry, a0, a1, s0, s1 }) => { const t = (a0 + (a1 - a0) * i / 8) * Math.PI / 180; return { x: cx + Math.cos(t) * rx, y: cy - Math.sin(t) * ry, s: s0 + (s1 - s0) * i / 8, a: 'same' }; };
const nine = (fn) => [...Array(9)].map((_, i) => fn(i));
const order = (a) => a.map((p, i) => ({ ...p, i })).sort((p, q) => p.s - q.s || Math.abs(q.x) - Math.abs(p.x));
// turned views face the +x side: draw the front-most heads first so each head behind covers only
// the back of the one ahead of it, never its face
const orderTurned = (a) => a.map((p, i) => ({ ...p, i })).sort((p, q) => q.x - p.x);
export const HEAD_LAYOUTS = {
  row: {
    // the classical row at the shoulders: five to one side, four to the other, the end ones turning away
    front: order([row(5, -1), row(4, -1), row(3, -1), row(2, -1), row(1, -1), row(1, 1), row(2, 1), row(3, 1), row(4, 1)]),
    q: orderTurned(nine((i) => fan(i, { cx: -0.4, cy: 0.1, rx: 3.6, ry: 2.9, a0: 182, a1: 66, s0: 0.86, s1: 0.8 }))),
    side: orderTurned(nine((i) => fan(i, { cx: -0.3, cy: 0.1, rx: 3.4, ry: 3.0, a0: 186, a1: 70, s0: 0.86, s1: 0.8 }))),
    back: order([row(4, -1), row(3, -1), row(2, -1), row(1, -1), row(1, 1), row(2, 1), row(3, 1), row(4, 1), row(5, 1)].map((p) => ({ ...p, a: 180 }))),
  },
  halo: {
    // nine heads in an arch over the main one, like the arch (prabhavali) behind a temple deity
    front: order(nine(halo)),
    q: orderTurned(nine((i) => { const p = halo(i); return { x: p.x * 0.75 - 0.5, y: p.y, s: p.s, a: 'same' }; })),
    side: orderTurned(nine((i) => { const p = halo(i); return { x: p.x * 0.6 - 0.7, y: p.y, s: p.s, a: 'same' }; })),
    back: order(nine((i) => ({ ...halo(i), a: 180 }))),
  },
};

const KEEP = {
  front: ['backHead', 'headUnder', 'head', 'headTop'],
  turned: ['headBack', 'head', 'headTop'],
};

export class Heads {
  constructor(fig, { rasas = NINE, layout = 'row', spec, crowns = 'small' } = {}) {
    this.fig = fig; this.layout = layout; this.stage = fig.stage;
    const st = fig.stage;
    // one Figure per extra head, same character, smaller crown so the main head stays king
    const S = fig.opts.spec;
    const headSpec = { name: S.name, body: { ...S.body }, palette: { ...S.palette }, parts: { ...S.parts, ...(crowns === 'small' ? { headwear: 'tiara' } : {}), hairBack: 'none' }, jewellery: S.jewellery.filter((j) => j === 'earrings'), personality: { ...S.personality } };
    // a group behind the main figure for the heads
    this.g = el('g', { class: 'bhava-heads' });
    st.layers.actors.insertBefore(this.g, fig.root);
    this.heads = rasas.map((rasa, i) => {
      const h = new Figure(st, { ...headSpec, personality: { ...headSpec.personality, mood: rasa, moodIntensity: 0.85 } }, { x: fig.x, y: fig.y, scale: fig.scale, angles: 'manual' });
      st.actors.splice(st.actors.indexOf(h), 1); // the main figure updates its heads
      h.shadowEl.remove();
      const wrap = el('g', {}, this.g);
      const roots = { front: h.root, ...Object.fromEntries(['q', 'side', 'back'].map((v) => [v, h.views[v].root])) };
      Object.values(roots).forEach((r) => wrap.appendChild(r));
      // hide everything below the chin (the drawings stay built, so a head can be shown again)
      for (const n in h.L) if (h.L[n] instanceof Element && h.L[n].parentNode === h.root && !KEEP.front.includes(n)) h.L[n].style.display = 'none';
      h.L.headUnder.firstChild.style.display = 'none'; // the neck
      for (const v of ['q', 'side', 'back']) { const L = h.views[v].L; for (const n in L) if (L[n] instanceof Element && L[n].parentNode === h.views[v].root && !KEEP.turned.includes(n)) L[n].style.display = 'none'; }
      h.feel(rasa, 0.85);
      return { fig: h, wrap, rasa, dx: 0, dy: 0, view: null, angle: null };
    });
    this._arrange();
    // the main figure drives its heads after it has moved
    const upd = fig.update.bind(fig);
    fig.update = (t, dt) => { upd(t, dt); this.update(t, dt); };
    const destroy = fig.destroy.bind(fig);
    fig.destroy = () => { this.heads.forEach((h) => h.fig.destroy()); this.g.remove(); destroy(); };
    fig.heads = this;
  }

  get(i) { return this.heads[i].fig; }
  get count() { return this.heads.length + 1; }
  setLayout(name) { this.layout = name; this._arrange(); return this; }
  /** Every head, the main one too, at once. */
  all(rasa, intensity = 1) { this.fig.feel(rasa, intensity); this.heads.forEach((h) => h.fig.feel(rasa, intensity)); return this; }
  /** An emotion that spreads from one head to its neighbours (default: from the main head outward). */
  ripple(rasa, { from = 'main', gap = 0.09, intensity = 1 } = {}) {
    const P = HEAD_LAYOUTS[this.layout].front;
    const pos = (i) => P.find((p) => p.i === i);
    const start = from === 'main' ? { x: 0 } : pos(from);
    if (from === 'main') this.fig.feel(rasa, intensity);
    this.heads.forEach((h, i) => gsap.delayedCall(Math.abs(pos(i).x - start.x) / 1.5 * gap, () => h.fig.feel(rasa, intensity)));
    return this;
  }
  /** Back to each head's own rasa. */
  settle() { this.heads.forEach((h) => h.fig.feel(h.rasa, 0.85)); return this; }
  lookAt(x, y) { const T = x && x.headPos ? x : null; this.heads.forEach((h) => (T ? (h.fig._lookFn = () => T.headPos) : h.fig.lookAt(x, y))); if (T) this.fig._lookFn = () => T.headPos; else this.fig.lookAt(x, y); return this; }

  _arrange() {
    // depth: smaller (farther) heads drawn first
    const L = HEAD_LAYOUTS[this.layout];
    const v = this._mainView();
    L[v].forEach((p) => this.g.appendChild(this.heads[p.i].wrap));
  }
  _mainView() { return this.fig._viewNow || 'front'; }
  _headEl(fig) { const v = fig._viewNow || 'front'; return v === 'front' ? fig.L.head : fig.views[v].L.head; }

  update(t, dt) {
    const fig = this.fig, v = this._mainView(), lay = HEAD_LAYOUTS[this.layout][v];
    if (v !== this._lastView) { this._lastView = v; this._arrange(); }
    // where the main head is and how it is turned
    const G = this.g.getCTM(), m = G && this._headEl(fig).getCTM();
    if (!m) return;
    const Gi = G.inverse(), mm = Gi.multiply(m);
    const { w, h } = fig.H;
    const k = fig.scale;
    for (const p of lay) {
      const H = this.heads[p.i], hf = H.fig;
      hf.scale = k * p.s;
      // which drawing this head shows
      const a = p.a === 'same' ? fig.angle : p.a;
      if (a !== H.angle) { hf.facing = fig.facing; hf.setAngle(a); H.angle = a; }
      hf.x = fig.x; hf.y = fig.y;
      hf.update(t, dt);
      // pin the head: target point in the main head's own (tilting) frame
      const lx = p.x * w, ly = p.y * h;
      const tx = mm.a * lx + mm.c * ly + mm.e, ty = mm.b * lx + mm.d * ly + mm.f;
      const c0 = this._headEl(hf).getCTM();
      if (!c0) continue;
      const c = Gi.multiply(c0);
      H.dx += tx - c.e; H.dy += ty - c.f;
      H.wrap.setAttribute('transform', `translate(${H.dx.toFixed(1)},${H.dy.toFixed(1)})`);
    }
  }
}

export function addHeads(fig, opts) { return new Heads(fig, opts); }
