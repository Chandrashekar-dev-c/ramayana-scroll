// Bhava World: a level editor. Place and move pieces, shape the ground, put the cast, mark camera
// zones, add life, pick the palette, realm, time and weather; undo; save the level as JSON or as
// definePlace() code. Markers for every piece and zone are drawn over the world so you can see and
// drag them. Drive it from your own UI (the playground's Build tab is one).
//
//   const ed = new LevelEditor(world);
//   ed.mode = 'piece'; ed.piece = 'coral';      // then taps on the world place coral
//   ed.mode = 'select';                         // tap a marker, drag it; ed.scale(1.2); ed.remove(); ed.flip()
//   ed.mode = 'ground'; ed.raiseBy = -60;       // taps lower the ground
//   ed.mode = 'cast'; ed.character = 'sita';    // taps put Sita there (again: moves her)
//   ed.mode = 'zone';                           // two taps mark a camera zone (ed.zone = { y: -40, lead: 0 })
//   ed.mode = 'life'; ed.life = 'fish';
//   ed.set({ palette: 'ocean', realm: 'underwater', length: 3 });  ed.undo();
//   const level = ed.save();  ed.load(level);  ed.code('my-reef');
//   ed.on('change', (what) => ...);  ed.destroy();
import { PIECES, PALETTES } from './registry.js';
import { REALMS, LIFE } from './realms.js';

const clone = (v) => JSON.parse(JSON.stringify(v));
const LABEL_CSS = 'position:absolute;transform:translate(-50%,-100%);font:600 10px system-ui;color:#fff;background:rgba(40,28,20,.72);padding:1px 5px;border-radius:8px;white-space:nowrap;cursor:grab;touch-action:none;pointer-events:auto';

export class LevelEditor {
  constructor(world, { markers = true } = {}) {
    this.world = world; this.mode = 'piece'; this.piece = 'tree'; this.character = 'rama'; this.life = 'fish';
    this.raiseBy = 60; this.zone = { y: -30, lead: 0.5 }; this.selected = -1; this._hist = []; this._h = {};
    this._zone0 = null; this.showMarkers = markers;
    this.overlay = document.createElement('div');
    this.overlay.style.cssText = 'position:absolute;inset:0;z-index:9;pointer-events:none;overflow:hidden';
    world.layers.el.appendChild(this.overlay);
    this._onDown = (e) => this._down(e);
    world.stage.svg.addEventListener('pointerdown', this._onDown);
    this._offTick = world.stage.on('tick', () => this._drawMarkers());
  }
  on(e, f) { (this._h[e] ||= []).push(f); return () => (this._h[e] = this._h[e].filter((x) => x !== f)); }
  _emit(e, d) { (this._h[e] || []).forEach((f) => f(d)); }
  get place() { return this.world.place; }
  get items() { return this.world.place.items; }
  /** every piece type you can place (built in and your own) */
  get pieceTypes() { return Object.keys(PIECES); }
  get lifeTypes() { return Object.keys(LIFE); }
  get realms() { return ['none', ...Object.keys(REALMS)]; }
  get palettes() { return Object.keys(PALETTES); }

  _snap() { this._hist.push({ place: clone(this.place), cast: this._castList() }); if (this._hist.length > 60) this._hist.shift(); }
  _castList() { return Object.entries(this.world.figs).map(([id, f]) => ({ id, character: typeof f.opts?.specIn === 'string' ? f.opts.specIn : id, x: +(f.x / this.world.WW).toFixed(3), face: f.facing })); }
  _rebake(what) { this.world.bake(); this._emit('change', what); }
  _x01(e) { const p = this.world.stage.toLocal(e); return { x: +(p.x / this.world.WW).toFixed(3), u: p.x, y: p.y }; }

  /** act on a tap at a pointer event, by mode. Returns a short description of what it did. */
  tap(e) {
    const w = this.world, { x, u } = this._x01(e);
    if (this.mode === 'piece') {
      this._snap();
      const it = { type: this.piece, x };
      if (this.piece === 'boulder') it.s = 1.6;
      this.items.push(it); this.selected = this.items.length - 1; this._rebake('piece');
      return 'Placed ' + this.piece;
    }
    if (this.mode === 'select') { this.selected = this.pick(u); this._emit('select', this.selectedItem); return this.selected >= 0 ? 'Selected ' + this.items[this.selected].type : 'Nothing there'; }
    if (this.mode === 'ground') { this._snap(); w.raise(u, this.raiseBy); this._emit('change', 'ground'); return this.raiseBy > 0 ? 'Ground raised' : 'Ground lowered'; }
    if (this.mode === 'cast') {
      this._snap();
      const id = this.castId || this.character, f = w.figs[id];
      if (f) { f.x = u; f.y = w.groundAt(u); } else w.cast(id, { character: this.character, x });
      this._emit('change', 'cast'); return 'Placed ' + id;
    }
    if (this.mode === 'zone') {
      if (this._zone0 == null) { this._zone0 = x; this._emit('change', 'zone-start'); return 'Tap where the zone ends'; }
      this._snap();
      const z = { x0: Math.min(this._zone0, x), x1: Math.max(this._zone0, x), ...this.zone };
      this._zone0 = null; this.place.zones = [...(this.place.zones || []), z]; w.setZones(this.place.zones);
      this._emit('change', 'zone'); return 'Camera zone added';
    }
    if (this.mode === 'life') {
      this._snap();
      (this.place.life ||= []).push({ type: this.life, x0: Math.max(0, +(x - 0.08).toFixed(3)), x1: Math.min(1, +(x + 0.08).toFixed(3)), count: LIFE[this.life] && /fish|bubbles|sparkles|fireflies|petals/.test(this.life) ? 14 : 6 });
      this._emit('change', 'life'); return 'Added ' + this.life;
    }
    return '';
  }
  /** the item nearest x (world units), or -1 */
  pick(u, within = 70) {
    let best = -1, bd = within;
    this.items.forEach((it, i) => { if (it.x == null) return; const d = Math.abs(this.world.X(it.x) - u); if (d < bd) { bd = d; best = i; } });
    return best;
  }
  get selectedItem() { return this.items[this.selected] || null; }
  select(i) { this.selected = i; this._emit('select', this.selectedItem); return this; }
  /** move the selected piece to x (0..1 of the place) */
  move(x) { const it = this.selectedItem; if (!it) return this; this._snap(); it.x = +Math.max(0, Math.min(1, x)).toFixed(3); this._rebake('move'); return this; }
  /** make the selected piece bigger or smaller */
  scale(k) {
    const it = this.selectedItem; if (!it) return this; this._snap();
    if (it.h != null || ['tree', 'pine', 'palm', 'crag', 'seaweed', 'cloud-pillar', 'flag'].includes(it.type)) it.h = Math.round((it.h ?? 300) * k);
    else if (it.w != null || ['hut', 'boat', 'stall', 'mat', 'rug', 'lotus'].includes(it.type)) it.w = Math.round((it.w ?? 140) * k);
    else it.s = +((it.s ?? 1) * k).toFixed(2);
    this._rebake('scale'); return this;
  }
  flip() { const it = this.selectedItem; if (!it) return this; this._snap(); it.flip = !it.flip; this._rebake('flip'); return this; }
  /** send the selected piece in front of the cast, or back behind it */
  toFront(on = true) { const it = this.selectedItem; if (!it) return this; this._snap(); it.front = on; if (PIECES[it.type]?.layer !== 'auto') it.layer = on ? 'front' : 'back'; this._rebake('layer'); return this; }
  remove() { if (this.selected < 0) return this; this._snap(); this.items.splice(this.selected, 1); this.selected = -1; this._rebake('remove'); return this; }
  /** change the place: { palette, realm ('none' to clear), length, time, weather, wind, kind } */
  set(o) {
    this._snap();
    const w = this.world, spec = {};
    for (const k of ['palette', 'length', 'kind']) if (o[k] != null) spec[k] = o[k];
    if (o.realm !== undefined) spec.realm = o.realm === 'none' ? undefined : o.realm;
    if (Object.keys(spec).length) w.setPlace(spec, { keep: true });
    if (o.time != null) { this.place.time = o.time; w.setTime(o.time); }
    if (o.weather) { this.place.weather = o.weather; w.setWeather(o.weather, { instant: true }); }
    if (o.wind != null) { this.place.wind = o.wind; w.atmos.windBase = o.wind; }
    this._emit('change', 'place'); return this;
  }
  clearZones() { this._snap(); this.place.zones = []; this.world.setZones([]); this._emit('change', 'zones'); return this; }
  clearLife() { this._snap(); this.place.life = []; this._emit('change', 'life'); return this; }
  undo() {
    const h = this._hist.pop(); if (!h) return this;
    const w = this.world;
    w.place = clone(h.place); w._setLength(); w.setZones(w.place.zones || []); w.bake();
    const now = this._castList().map((c) => c.id);
    for (const id of now) if (!h.cast.find((c) => c.id === id)) w.remove(id);
    for (const c of h.cast) { const f = w.figs[c.id]; if (f) { f.x = w.X(c.x); f.y = w.groundAt(f.x); } else w.cast(c.id, { character: c.character, x: c.x, face: c.face }); }
    this.selected = -1; this._emit('change', 'undo'); return this;
  }

  /** the level as JSON (the world's save: place with its items, terrain, zones and life, the cast, time, weather) */
  save() { const j = this.world.save(); j.type = 'world'; j.level = 1; return j; }
  load(j) { this.world.load(j); this._hist = []; this.selected = -1; this._emit('change', 'load'); return this; }
  /** definePlace() code for the place (zones and life included) */
  code(name = 'my-level') { const p = clone(this.place); delete p.name; return `definePlace(${JSON.stringify(name)}, ${JSON.stringify(p, null, 1).replace(/\n\s*/g, ' ')});`; }

  /* ───── dragging and markers ───── */
  _down(e) {
    if (this.mode === 'select') {
      const { u } = this._x01(e), i = this.pick(u);
      if (i >= 0) { this._startDrag(i, e); e.stopPropagation(); return; }
    }
  }
  _startDrag(i, e) {
    this.select(i); this._snap();
    const it = this.items[i], el = this.world.stage.svg, id = e.pointerId;
    try { el.setPointerCapture(id); } catch (err) { /* synthetic events */ }
    this.world.cam.lastDragMoved = true;
    const mv = (ev) => { const { x } = this._x01(ev); it.x = Math.max(0, Math.min(1, x)); this._drawMarkers(true); };
    const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); it.x = +it.x.toFixed(3); this._rebake('move'); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
  /** world units to pixels in the world element */
  _px(u, y) {
    const st = this.world.stage, V = st.view, r = st.svg.getBoundingClientRect(), R = this.world.layers.el.getBoundingClientRect();
    return [(u - V.x) / V.w * r.width + (r.left - R.left), (y - V.y) / V.h * r.height + (r.top - R.top)];
  }
  _drawMarkers(force) {
    if (!this.showMarkers) { this.overlay.textContent = ''; return; }
    const w = this.world, key = [w.cam.x, w.cam.y, this.items.length, this.selected, (this.place.zones || []).length, this._zone0, force && Math.random()].join();
    if (key === this._mk) return; this._mk = key;
    const O = this.overlay; O.textContent = '';
    for (const z of this.place.zones || []) {
      const [a] = this._px(w.X(z.x0), 0), [b] = this._px(w.X(z.x1), 0), d = document.createElement('div');
      d.style.cssText = `position:absolute;top:0;bottom:0;left:${a}px;width:${Math.max(2, b - a)}px;background:rgba(80,140,255,.10);border-left:2px dashed rgba(80,140,255,.6);border-right:2px dashed rgba(80,140,255,.6)`;
      O.appendChild(d);
    }
    if (this._zone0 != null) { const [a] = this._px(w.X(this._zone0), 0), d = document.createElement('div'); d.style.cssText = `position:absolute;top:0;bottom:0;left:${a}px;width:2px;background:#4a8cff`; O.appendChild(d); }
    this.items.forEach((it, i) => {
      if (it.x == null) return;
      const u = w.X(it.x), [x, y] = this._px(u, w.groundAt(u));
      if (x < -40 || x > O.clientWidth + 40) return;
      const d = document.createElement('div'); d.textContent = it.type; d.style.cssText = LABEL_CSS + `;left:${x}px;top:${y + 16}px` + (i === this.selected ? ';background:#d8742f' : '');
      d.addEventListener('pointerdown', (ev) => { if (this.mode !== 'select') this.mode = 'select'; ev.preventDefault(); this._startDrag(i, ev); });
      O.appendChild(d);
    });
  }
  destroy() { this._offTick?.(); this.world.stage.svg.removeEventListener('pointerdown', this._onDown); this.overlay.remove(); }
}
