// Bhava World: the World itself. A thin front that wires the parts together and keeps the public API.
//
//   const world = new World(Bhava, el, { place: 'tataka-forest', time: 18 });
//
// Loop: by default the world rides the Bhava stage's own update (autoRun), so it just works.
// To own the loop in your game, pass { autoRun: false } and each frame call
//   world.update(dt);   // seconds
//   world.render();
// or world.frame(dt) for both. Nothing in the world uses timers or its own requestAnimationFrame:
// waits, camera glides, time changes and fades all move on world.update().
import { clamp } from './paint.js';
import { PLACES } from './registry.js';
import { Terrain } from './terrain.js';
import { bakePlace, bakePlaceSteps } from './bake.js';
import { BUILTIN_PIECES, openingGeom } from './pieces.js';
import { PALETTES } from './registry.js';
import { cacheKey, saveBaked, loadBaked } from './cache.js';
import { Atmosphere } from './atmosphere.js';
import { WeatherFx } from './weather-fx.js';
import { Camera } from './camera.js';
import { cut as runCut } from './cuts.js';
import { Layers } from './layers.js';
import { Renderer } from './render.js';
import { Story } from './story.js';
import { Living } from './living.js';
import { Clock, cssEase, easeOut } from './clock.js';
import { placeToCode } from './editor.js';
import { quality } from '../bhava-quality.js';
import { frame } from '../bhava-frame.js';
import { hooks } from '../bhava-addons.js';
import { memory, freeCanvas } from '../bhava-memory.js';

/* ---------- the background-thread baker, shared by every world on the page ---------- */
let worker = null, workerFailed = false, workerSeq = 0;
const pending = new Map();
function bakeWorker() {
  if (worker || workerFailed) return worker;
  try {
    if (typeof OffscreenCanvas === 'undefined' || typeof Worker === 'undefined' || !OffscreenCanvas.prototype.transferToImageBitmap) throw new Error('no OffscreenCanvas');
    // the script-tag builds carry the worker's code inside; with a bundler it is its own module
    // eslint-disable-next-line no-undef
    if (typeof __BHAVA_BAKE_WORKER__ !== 'undefined') worker = new Worker(URL.createObjectURL(new Blob([__BHAVA_BAKE_WORKER__], { type: 'text/javascript' })));
    else worker = new Worker(new URL('./bake-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); e.data.error ? p.rej(new Error(e.data.error)) : p.res(e.data.baked); };
    worker.onerror = (e) => { workerFailed = true; for (const p of pending.values()) p.rej(e); pending.clear(); worker = null; };
  } catch (e) { workerFailed = true; worker = null; }
  return worker;
}
function workerJob(msg) {
  return new Promise((res, rej) => {
    const id = ++workerSeq; pending.set(id, { res, rej });
    try { worker.postMessage({ id, ...msg }); } catch (e) { pending.delete(id); rej(e); }
  });
}
function freeBaked(b) { const A = b.A; for (const L of [...A.bgs, A.ter, A.back, A.front]) for (const t of L.tiles) freeCanvas(t.c); for (const s of A.sway) freeCanvas(s.c); }

export class World {
  /**
   * @param BH    the Bhava library (needs Stage and Figure)
   * @param el    the element to fill
   * @param opts  { place, time, wind, height, scale, autoRun = true, pan = true, quality = 'auto' | 'high' | 'lite' }
   *
   * quality: 'high' paints the world at up to 1.5x pixel density every frame (the full look).
   *          'lite' paints it at 1x density and on twos (every other frame); characters still move every frame.
   *          'auto' (default) starts high and switches to lite once, if frames stay slow for 1.5 s (a phone).
   *          onquality(q) is called when it switches. Fine tune with { maxDpr, renderEvery }.
   */
  constructor(BH, el, opts = {}) {
    this.BH = BH;
    this.el = el;
    this.R = Math.random;
    this.opts = opts;
    this.quality = opts.quality ?? 'auto';
    this._applyQuality(this.quality === 'lite' ? 'lite' : 'high');
    this._slowFor = 0; this._frameMs = 16;
    const layers = (this.layers = new Layers(el));

    // world units: 640 high, as wide as the element's shape allows; the ground line at GY
    const vw = el.clientWidth || innerWidth - 24, dh = opts.height ?? Math.min(innerHeight - 12, vw / 0.75);
    this.H = 640;
    this.W = Math.round(this.H * clamp(vw / Math.max(200, dh), 0.75, 2.4));
    this._W0 = this.W;
    this.GY = this.H - 118;
    this.WW = this.W;
    this.SC = opts.scale ?? clamp(this.W / 1150, 0.6, 0.92);
    this.stage = new BH.Stage(layers.host, { width: this.W, height: this.H, groundY: this.GY, boil: true, background: 'none', seed: 11, step: 'ones' });
    layers.addOverlay(this.stage, this.W, this.H);
    this.stage.groundAt = (x) => this.terrain.groundAt(x); // animals and props follow the terrain
    this.living = new Living(this); // the place's own residents (place.residents)

    this.figs = {};
    this.figList = [];
    this.T = 0;
    this.running = true;
    this.clock = new Clock();
    this.terrain = new Terrain(this);
    this.atmos = new Atmosphere(this, opts);
    this.fx = new WeatherFx(this);
    this.cam = new Camera(this);
    this.story = new Story(this);
    this.renderer = new Renderer(this, layers);
    layers.grain();
    this.K = layers.size(this.W, this.maxDpr);
    this.renderer.bakeClouds();
    this.setPlace(opts.place ?? { kind: 'outdoor', palette: 'forest', items: [] });

    this._onResize = () => { clearTimeout(this._rs); this._rs = setTimeout(() => this.resize(), 200); };
    addEventListener('resize', this._onResize);
    this._undrag = opts.pan === false ? null : this.cam.attachDrag(el);
    if (opts.autoRun !== false) this.startLoop();
    // left on 'auto', the shared quality controller picks high or lite with everything else
    if (this.quality === 'auto') this._unmanage = quality.manage('world', this);
    hooks.emit('world:create', this);
  }

  /** The quality controller's switch: like setQuality, but the world stays on 'auto'. */
  _setLook(look) {
    if (look === this.look) return;
    const dpr0 = this.maxDpr;
    this._applyQuality(look);
    if (this.maxDpr !== dpr0) this.resize();
    this.onquality && this.onquality(look);
  }

  /** Count the baked canvases with the memory manager (pinned: the place needs them), and let go of the old ones. */
  _trackMemory() {
    const old = this._mem || [];
    this._mem = [];
    const A = this.baked && this.baked.A, add = (kind, c) => { if (c && c.width) this._mem.push(memory.track(kind, c, { owner: this, pinned: true })); };
    if (A) {
      for (const L of [...A.bgs, A.ter, A.back, A.front]) { for (const t of L.tiles || []) add('world tiles', t.c); if (L.c && !(L.tiles || []).some((t) => t.c === L.c)) add('world tiles', L.c); }
      for (const sw of A.sway || []) add('world sway', sw.c && sw.c.c ? sw.c.c : sw.c);
    }
    for (const cl of (this.renderer && this.renderer.clouds) || []) { add('world clouds', cl.light.c); add('world clouds', cl.dark.c); }
    for (const k in this.layers.cv) add('world screen', this.layers.cv[k]);
    // the old canvases are no longer drawn: free their pixels now, not at the next garbage collection
    const keep = new Set(this._mem.map((h) => h.canvas));
    for (const h of old) { if (!keep.has(h.canvas)) freeCanvas(h.canvas); h.release(); }
  }

  _applyQuality(q) {
    this.look = q;
    this.renderEvery = this.opts.renderEvery ?? (q === 'lite' ? 2 : 1);
    this.maxDpr = this.opts.maxDpr ?? (q === 'lite' ? 1 : 1.5);
  }
  /** 'high' | 'lite' | 'auto'. Changing the pixel density repaints the place once. */
  setQuality(q) {
    this.quality = q;
    const look = q === 'lite' ? 'lite' : 'high', dpr0 = this.maxDpr;
    this._applyQuality(look);
    this._slowFor = 0;
    if (this.maxDpr !== dpr0) this.resize();
    this.onquality && this.onquality(look);
    return this;
  }
  /** 'auto': watch the frame time (from dt) and drop to lite once if it stays slow. */
  _watchSpeed(rawDt) {
    if (this.quality !== 'auto' || this.look === 'lite' || !(rawDt > 0) || (this._unmanage && quality.active)) return;
    this._frameMs += (rawDt * 1000 - this._frameMs) * 0.05;
    this._slowFor = this._frameMs > 24 ? this._slowFor + Math.min(rawDt, 0.1) : 0;
    if (this._slowFor > 1.5) { this.setQuality('lite'); this.quality = 'auto'; }
  }

  /* ---------- loop ---------- */
  /** Advance the world by dt seconds: clock, camera, weather, particles. */
  update(dt) {
    if (!this.running) return;
    this._watchSpeed(dt);
    dt = Math.min(0.05, Math.max(0, dt));
    this.T += dt;
    this.clock.update(dt);
    const figs = (this.figList = this.living.figs.length ? Object.values(this.figs).concat(this.living.figs) : Object.values(this.figs));
    if (this.place.kind !== 'indoor') for (const f of figs) { const gy = this.terrain.groundAt(f.x); if (Math.abs(f.y - gy) > 0.1) f.y = gy; }
    this.cam.update(dt);
    const wind = this.atmos.update(dt);
    this.stage.wind = 12 + wind * 70;
    const h = this.atmos.hour, ck = String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.floor((h % 1) * 60)).padStart(2, '0');
    if (ck !== this._ck) { this._ck = ck; this.layers.clock(ck); this.ontime && this.ontime(h); }
    this.fx.update(dt, wind);
    if (this._jobs && this._jobs.length) this._pump();
    this.living.update(dt);
    if (hooks.has['world:update']) hooks.emit('world:update', this, dt);
  }
  /** Draw the current state. */
  render() {
    if (!this.running) return;
    // renderEvery 2: the painted world is redrawn on twos (characters still move every frame)
    if (this.renderEvery > 1 && (this._renders = (this._renders || 0) + 1) % this.renderEvery) return;
    this.renderer.render();
  }
  frame(dt) { this.update(dt); this.render(); }

  /** Ride the Bhava stage's update (before the characters move), instead of your own loop. */
  startLoop() {
    if (this._driver) return;
    this._driver = { update: (t, dt) => this.frame(dt) };
    this.stage.worlds.unshift(this._driver);
  }
  stopLoop() {
    if (!this._driver) return;
    const i = this.stage.worlds.indexOf(this._driver);
    if (i >= 0) this.stage.worlds.splice(i, 1);
    this._driver = null;
  }
  /** Resolve after s seconds of world time. */
  wait(s) { return this.clock.wait(s); }
  /** An invisible cut: cover the screen (flash, wipe, whip, closeup), change the world, reveal. See cuts.js. */
  cut(kind, o) { return runCut(this, kind, o); }
  /** Camera zones (framing changes by where the leader stands). See Camera.setZones. A place can carry its own `zones`. */
  setZones(z) { this.cam.setZones(z); return this; }

  /* ---------- place ---------- */
  X(v) { return v <= 1 && v >= 0 ? v * this.WW : v; }
  get length() { return this.WW / this.W; }
  get geo() { return this.baked.geo; }

  setPlace(spec, o = {}) {
    if (typeof spec === 'string') {
      const p = PLACES[spec];
      if (!p) throw new Error('BhavaWorld: unknown place ' + spec);
      spec = p;
    }
    if (o.keep) {
      this.place = JSON.parse(JSON.stringify({ ...this.place, ...spec }));
      this._setLength();
      this.bake();
      return this;
    }
    this.place = JSON.parse(JSON.stringify({ kind: 'outdoor', palette: 'forest', length: 1, items: [], ...spec }));
    this._setLength();
    this.atmos.resetGround();
    this.fx.clear();
    this.cam.reset();
    this.cam.setZones(this.place.zones || []);
    if (this.place.time != null) this.atmos.hour = this.place.time;
    if (this.place.weather) this.setWeather(this.place.weather, { instant: true });
    if (this.place.wind != null) this.atmos.windBase = this.place.wind;
    this.bake();
    this.cam.apply(true);
    if (o.residents !== false) this.living.populate(); else this.living.clear();
    hooks.emit('world:place', this, this.place);
    return this;
  }
  _setLength() { this.WW = Math.round(this.W * Math.max(1, this.place.length || 1)); this.stage.width = this.WW; }
  /** Repaint the place (after editing it). Uses a prebaked copy of this place when there is one. */
  bake() {
    const key = this._pre && this._pre.size ? this._bakeKey(this.place, this.WW) : null, job = key && this._pre.get(key);
    if (job) {
      // painted ahead (or partly): finish what is left now, and use it
      if (!job.done && job.gen) this._finish(job);
      this._pre.delete(key);
      if (job.baked) { this.terrain.prepare(this.place); this.baked = job.baked; job.mem.forEach((h) => h.release()); this._trackMemory(); return; }
    }
    this.baked = bakePlace(this); this._trackMemory();
    if (this.opts.cache && this.place) { const b = this.baked, k = cacheKey(this._bakeKey(this.place, this.WW), this.place); setTimeout(() => saveBaked(k, b, this.opts.cacheMax ?? 8), 0); }
  }
  resize() { if (!this.running) return; this._reshape(); this.K = this.layers.size(this.W, this.maxDpr); this.dropPrebaked(); this.renderer.bakeClouds(); this.bake(); }
  /** An element given an explicit height (a phone preview, a game's own layout) gets a world as wide as its shape. */
  _reshape() {
    let W = this._W0;
    if (this.el.style.height) { const r = this.el.getBoundingClientRect(); if (r.width < 50 || r.height < 50) return; W = Math.round(this.H * clamp(r.width / r.height, 0.75, 2.4)); }
    if (W === this.W) return;
    this.W = W; this._setLength();
    this.layers.overlay && this.layers.overlay.setAttribute('viewBox', `0 0 ${W} ${this.H}`);
    this.renderer = new Renderer(this, this.layers);
    this.cam.apply(true);
  }

  /* ---------- painting the next place ahead ---------- */
  _normPlace(spec) {
    if (typeof spec === 'string') { const p = PLACES[spec]; if (!p) throw new Error('BhavaWorld: unknown place ' + spec); spec = p; }
    return JSON.parse(JSON.stringify({ kind: 'outdoor', palette: 'forest', length: 1, items: [], ...spec }));
  }
  _bakeKey(place, WW) { return JSON.stringify([place, WW, this.W, this.H, +this.K.toFixed(4)]); }
  /**
   * Paint a place ahead, a few milliseconds at a time in quiet frames, so that setPlace(place) later
   * is instant (one continuous shot: bake the next area while the player walks this one).
   * Resolves when it is ready. { budgetMs = 4 } is the most it takes from one frame.
   */
  prebake(spec, { budgetMs = 4, thread = 'auto' } = {}) {
    const place = this._normPlace(spec), WW = Math.round(this.W * Math.max(1, place.length || 1)), key = this._bakeKey(place, WW);
    this._pre ||= new Map(); this._jobs ||= [];
    const have = this._pre.get(key);
    if (have) return have.promise;
    const job = { key, done: false, baked: null, mem: [], place, WW, budgetMs, waited: 0, thread: true };
    job.promise = new Promise((res, rej) => { job.res = res; job.rej = rej; });
    job.promise.catch(() => {});
    this._pre.set(key, job);
    const alive = () => this._pre && this._pre.get(key) === job;
    const fix = (b) => { b.geo.openingGeom = (o) => openingGeom(o, b.geo); b.geo.X = (v) => (v <= 1 && v >= 0 ? v * WW : v); return b; };
    const paint = () => {
      // On a background thread when it can be (every piece built in, the browser has OffscreenCanvas);
      // otherwise on the page, a few ms at a time in quiet frames.
      if (thread !== 'page' && place.items.every((it) => BUILTIN_PIECES.has(it.type)) && bakeWorker()) {
        const pal = typeof place.palette === 'string' ? { [place.palette]: PALETTES[place.palette] } : null;
        workerJob({ place, W: this.W, H: this.H, GY: this.GY, K: this.K, WW, keepBaked: !!this.opts.keepBaked, palettes: pal }).then((b) => {
          if (!alive()) { freeBaked(b); return; }
          this._done(job, fix(b));
        }, () => { if (alive()) this._onPage(job); });
      } else this._onPage(job);
    };
    // kept on this device from an earlier visit? (world option cache: true)
    if (this.opts.cache) {
      job.ck = cacheKey(key, place);
      loadBaked(job.ck).then((b) => {
        if (!alive()) { if (b) freeBaked(b); return; }
        if (b) { job.fromCache = true; this._done(job, fix(b)); } else paint();
      });
    } else paint();
    return job.promise;
  }
  /** paint a job on the page, in slices (the fallback when there is no background thread) */
  _onPage(job) {
    const place = job.place, WW = job.WW;
    const shadow = { W: this.W, H: this.H, GY: this.GY, K: this.K, R: this.R, opts: this.opts, place, WW, X: (v) => (v <= 1 && v >= 0 ? v * WW : v) };
    shadow.terrain = new Terrain(shadow);
    job.thread = false; job.gen = bakePlaceSteps(shadow);
    this._jobs.push(job);
  }
  /**
   * Go to a place, painting it first without stopping the game (from the device's cache, a background
   * thread, or a few ms a frame). Resolves once the place is shown. A place painted ahead shows at once.
   */
  async loadPlace(spec, o = {}) {
    try { await this.prebake(spec, o); } catch (e) { /* painted on the spot instead */ }
    if (!this.running) return this;
    return this.setPlace(spec);
  }
  /** Is this place painted ahead and ready? */
  isPrebaked(spec) { const p = this._normPlace(spec), j = this._pre && this._pre.get(this._bakeKey(p, Math.round(this.W * Math.max(1, p.length || 1)))); return !!(j && j.done); }
  /** Forget places painted ahead (and free their pixels). */
  dropPrebaked() {
    if (!this._pre) return;
    for (const j of this._pre.values()) { j.mem.forEach((h) => { freeCanvas(h.canvas); h.release(); }); if (!j.done) j.rej(new Error('dropped')); }
    this._pre.clear(); this._jobs = [];
  }
  _pump() {
    const job = this._jobs[0], fs = frame.stats;
    // quiet moments: only when the frame has room (or it has waited 3 s)
    job.waited += 1;
    if (fs.frameMs > frame.budgetMs * 1.25 && job.waited < 180) return;
    const t0 = performance.now();
    try {
      while (performance.now() - t0 < job.budgetMs) { const r = job.gen.next(); if (r.done) { this._done(job, r.value); break; } }
    } catch (e) { this._jobs.shift(); this._pre.delete(job.key); job.rej(e); }
  }
  _finish(job) {
    try { let r; do r = job.gen.next(); while (!r.done); this._done(job, r.value); } catch (e) { this._jobs = this._jobs.filter((j) => j !== job); job.rej(e); }
  }
  _done(job, baked) {
    job.done = true; job.baked = baked; this._jobs = this._jobs.filter((j) => j !== job);
    if (this.opts.cache && !job.fromCache) saveBaked(job.ck || cacheKey(job.key, job.place), baked, this.opts.cacheMax ?? 8);
    // counted, and freeable: if memory runs short a place painted ahead is simply painted again later
    const free = () => { if (this._pre && this._pre.get(job.key) === job) { this._pre.delete(job.key); job.mem.forEach((h) => { freeCanvas(h.canvas); h.release(); }); } };
    const A = baked.A;
    for (const L of [...A.bgs, A.ter, A.back, A.front]) for (const t of L.tiles || []) job.mem.push(memory.track('world painted ahead', t.c, { owner: job, free }));
    for (const sw of A.sway || []) job.mem.push(memory.track('world painted ahead', sw.c, { owner: job, free }));
    job.res(baked);
  }

  terrainH(x) { return this.terrain.height(x); }
  groundAt(x) { return this.terrain.groundAt(x); }
  surfaceAt(x) { return this.terrain.surfaceAt(x); }
  waterY(x) { return this.terrain.waterY(x); }

  /* ---------- editing ---------- */
  setTerrain(t) { this.place.terrain = t; this.bake(); return this; }
  raise(x, dh) { this.terrain.raise(x, dh); this.bake(); return this; }
  add(item) { this.place.items.push(item); this.bake(); return this; }
  undo() { this.place.items.pop(); this.bake(); return this; }
  toCode(name = 'my-place') { return placeToCode(this.place, name); }
  wasDrag() { return !!this.cam.lastDragMoved; }

  /* ---------- camera ---------- */
  camera(target, o = {}) { return this.cam.to(target, o); }

  /* ---------- cast ---------- */
  cast(id, o = {}) {
    if (this.figs[id]) this.remove(id);
    const BH = this.BH, sc = (o.scale ?? 1) * this.SC * (id === 'tataka' ? 1.15 : 1);
    const x = this.X(o.x ?? 0.5);
    const f = new BH.Figure(this.stage, o.character ?? id, { x, scale: sc });
    f.y = this.groundAt(x);
    f.angleMode = 'auto';
    if (o.face) f.face(o.face);
    Object.assign(f, { _id: id, wet: 0, snow: 0, cold: 0, heat: 0, breathT: Math.random() * 2, dripT: 0, sweatT: Math.random() * 2 });
    this.figs[id] = f;
    return f;
  }
  get(id) { return this.figs[id]; }

  /* ---------- save and load ---------- */
  /** The world as plain JSON: the place, time, weather, wind, who is where and how they feel, the camera. */
  save() {
    const r2 = (v) => Math.round(v * 100) / 100;
    return {
      type: 'world', version: 1,
      place: JSON.parse(JSON.stringify(this.place)),
      hour: r2(this.atmos.hour), weather: this.atmos.weather, wind: this.atmos.windBase,
      cast: Object.entries(this.figs).map(([id, f]) => ({
        id, character: typeof f.opts.specIn === 'string' ? f.opts.specIn : f.toSpec(), x: r2(f.x), facing: f.facing,
        scale: r2(f.scale / (this.SC * (id === 'tataka' ? 1.15 : 1))), emotion: f.mixWeights ? { ...f.mixWeights } : null, pose: f.currentPose && f.currentPose !== 'stand' ? f.currentPose : null,
      })),
      camera: { follow: this.cam.follow, x: r2(this.cam.x), y: r2(this.cam.y), manual: this.cam.manual },
      zones: this.cam.zones.map((z) => ({ ...z })),
    };
  }
  /** Put a world back from save(). */
  load(j) {
    if (!j || j.type !== 'world') throw new Error('BhavaWorld: not a saved world');
    this.clearCast();
    this.setPlace(j.place);
    this.setTime(j.hour);
    if (j.weather) this.setWeather(j.weather, { instant: true });
    if (j.wind != null) this.atmos.windBase = j.wind;
    for (const c of j.cast || []) {
      const f = this.cast(c.id, { character: c.character, x: c.x, scale: c.scale });
      if (c.facing && f.face) f.face(c.facing);
      if (c.pose) f.pose(c.pose, { duration: 0.01 });
      if (c.emotion) f.mix(c.emotion, { duration: 0.01 });
    }
    if (j.zones) this.cam.setZones(j.zones);
    const C = j.camera || {};
    if (C.follow) { this.cam.follow = C.follow; this.cam.snapToFollow(); }
    else if (C.x != null) { this.cam.manual = !!C.manual; this.cam.x = this.cam.tx = C.x; this.cam.y = this.cam.ty = C.y || 0; this.cam.apply(true); }
    return this;
  }
  async remove(id, o = {}) {
    const f = this.figs[id];
    if (!f) return;
    delete this.figs[id];
    if (o.fade) await this.fadeFigure(f, null, 0, o.fade === true ? 0.8 : o.fade);
    try { f.destroy(); } catch (e) {}
  }
  clearCast() { for (const id of Object.keys(this.figs)) this.remove(id); }
  /** Fade a character (and its shadow) from opacity `from` (null: as it is) to `to` over dur seconds. */
  fadeFigure(f, from, to, dur) {
    const els = [f.root, f.shadowEl].filter(Boolean), a = els.map((e) => (from ?? parseFloat(e.style.opacity || '1')));
    return this.clock.tween(dur, (k) => { const e = easeOut(k); els.forEach((el, i) => { el.style.opacity = a[i] + (to - a[i]) * e; }); });
  }

  /* ---------- weather and time ---------- */
  get hour() { return this.atmos.hour; }
  set hour(h) { this.atmos.hour = h; }
  get dayRun() { return this.atmos.dayRun; }
  set dayRun(v) { this.atmos.dayRun = v; }
  get daySeconds() { return this.atmos.daySeconds; }
  set daySeconds(v) { this.atmos.daySeconds = v; }
  get windBase() { return this.atmos.windBase; }
  set windBase(v) { this.atmos.windBase = v; }
  get weather() { return this.atmos.weather; }
  get env() { return this.atmos.env; }
  get G() { return this.atmos.G; }
  get P() { return this.fx.P; }

  setWeather(k, o = {}) { this.atmos.setWeather(k, o.instant); this.onchange && this.onchange(); return this; }
  setWind(v) { this.atmos.windBase = v; return this; }
  setTime(h, o = {}) {
    const a = this.atmos;
    if (!o.over) { a.hour = ((h % 24) + 24) % 24; return Promise.resolve(); }
    let from = a.hour, to = h;
    while (to < from) to += 24;
    return this.clock.tween(o.over, (k) => { a.hour = (from + (to - from) * k) % 24; });
  }

  /* ---------- titles ---------- */
  caption(title, sub = '') { this.layers.caption(title, sub); }
  /** Fade to dark (1) or back (0) over dur seconds. */
  fade(to, dur = 0.6) {
    const el = this.layers.fadeEl, from = parseFloat(el.style.opacity || '0'), id = (this._fadeId = (this._fadeId || 0) + 1);
    return this.clock.tween(dur, (k) => { if (id === this._fadeId) el.style.opacity = String(from + (to - from) * cssEase(k)); });
  }

  /* ---------- story ---------- */
  stop() { this.story.stop(); }
  playScene(sc, o) { return this.story.playScene(sc, o); }
  playStory(scenes) { return this.story.playStory(scenes); }
  run(st, tk) { return this.story.run(st, tk); }
  get token() { return this.story.token; }

  destroy() {
    if (!this.running) return;
    hooks.emit('world:destroy', this);
    this.story.stop();
    this.living.clear();
    this.stopLoop();
    this.running = false;
    this.clock.flush();
    clearTimeout(this._rs);
    removeEventListener('resize', this._onResize);
    if (this._undrag) this._undrag();
    try { this.stage.destroy(); } catch (e) {}
    this._unmanage && this._unmanage();
    this.dropPrebaked();
    for (const h of this._mem || []) { freeCanvas(h.canvas); h.release(); }
    this._mem = [];
    if (this._cutEl) { this._cutEl.remove(); this._cutEl = null; }
    this.layers.destroy();
  }
}
World.bhavaName = 'World';
