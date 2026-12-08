/*!
 * Bhava Actor, drawn look — the Arena's game characters wear the hand-drawn angle models.
 *
 *   import './bhava-actor-drawn.js';     // after bhava-actor.js; every Actor now draws with it
 *   arena.add('rama', { look: 'classic' }) // per actor opt-out: the older turnable canvas puppet
 *
 * The Actor keeps everything that makes it a game character: controller, springs, gait with
 * planted feet, clips with hit windows, hurt and KO. Only the drawing changes. Each frame its
 * joint angles drive a Figure that owns the separately drawn front, ¾, side and back models
 * (bhava-angles.js), and that Figure is painted straight onto the Arena's canvas.
 *
 * Which drawing shows follows the Figure's own rule: front at rest, side while moving, jumping,
 * attacking or getting hit, stepping through the in-between drawings on twos. A reversal
 * while running is a straight cut to the other side, as a 2D animator would do it.
 */
import { Stage, skipUnchangedWrites } from './bhava.js';
import { Figure } from './bhava-figure.js';
import { Actor, Arena } from './bhava-actor.js';
import { drawSvg, releaseDrawing } from './bhava-crowd.js';
import './bhava-angles.js';
import './bhava-angle-parts.js';
import { memory, freeCanvas } from './bhava-memory.js';
import { defineAddon, use } from './bhava-addons.js';

// an add-on on record: the methods set below are listed in addons.list() and can be removed
const _addon = use(defineAddon({ name: 'actor-drawn', requires: ['angles'], install() {} }));
const ArenaP = _addon.proto(Arena), ActorP = _addon.proto(Actor);

/** an actor's sprite is counted by the memory manager; if memory runs short and the actor hasn't
 *  been drawn for a while, the sprite is dropped and simply repainted the next time it is drawn */
/** destroy an actor's hidden Figure and the pre-baked parts of each of its drawings */
function dropFig(a) {
  const f = a._fig; if (!f) return;
  for (const v of [f.root, ...Object.values(f.views || {}).map((x) => x && x.root)]) if (v) releaseDrawing(v);
  f.destroy?.(); a._fig = null;
}
function dropSprite(a) { if (a._sprMem) { a._sprMem.release(); a._sprMem = null; } freeCanvas(a._spr); a._spr = null; }

const R = Math.PI / 180;
const W = 800, G = 840, X0 = 400;
let host = null;

// One hidden stage for every Arena's fighters: each fighter's drawing lives there and is painted
// into its own sprite, so several arenas (or an arena rebuilt each level) share one SVG.
let shared = null, sharedRefs = 0;
function skinStage(arena) {
  if (arena._skinStage) return arena._skinStage;
  if (!host) {
    host = document.createElement('div');
    // display:none: the SVG is only read, never laid out or painted by the browser
    host.style.display = 'none'; host.setAttribute('aria-hidden', 'true');
    document.body.appendChild(host);
  }
  if (!shared) {
    const div = document.createElement('div');
    div.style.width = W + 'px';
    host.appendChild(div);
    shared = new Stage(div, { width: W, height: G + 60, groundY: G, background: 'none', boil: false, quality: 'high', label: 'actor-skin' });
    shared.pause();
    shared._div = div;
  }
  sharedRefs++;
  arena._skinStage = shared;
  return shared;
}
function releaseSkin(arena) {
  if (!arena._skinStage) return;
  arena._skinStage = null;
  if (--sharedRefs <= 0 && shared) { shared.destroy(); shared._div.remove(); shared = null; sharedRefs = 0; }
}

const _add = ArenaP.add;
ArenaP.add = function (spec, opts = {}) {
  const a = _add.call(this, spec, opts);
  a._specIn = spec; a.look = opts.look ?? this.look ?? 'drawn';
  return a;
};
const _destroy = ArenaP.destroy;
ArenaP.destroy = function () {
  for (const a of this.actors) { dropFig(a); dropSprite(a); }
  releaseSkin(this);
  return _destroy.call(this);
};
const _clear = ArenaP.clear;
ArenaP.clear = function () { for (const a of this.actors) { dropFig(a); dropSprite(a); } return _clear.call(this); };
const _remove = ArenaP.remove;
ArenaP.remove = function (a) { dropFig(a); dropSprite(a); return _remove.call(this, a); };

/** leg direction → the pitch/roll/knee channels the angle renderer takes (inverse of limbDir) */
function legAngles(Hj, K, A, s, out, i) {
  let d1 = [K[0] - Hj[0], K[1] - Hj[1], K[2] - Hj[2]], d2 = [A[0] - K[0], A[1] - K[1], A[2] - K[2]];
  const l1 = Math.hypot(d1[0], d1[1], d1[2]) || 1, l2 = Math.hypot(d2[0], d2[1], d2[2]) || 1;
  d1 = [d1[0] / l1, d1[1] / l1, d1[2] / l1]; d2 = [d2[0] / l2, d2[1] / l2, d2[2] / l2];
  out['lP' + i] = Math.asin(Math.max(-1, Math.min(1, d1[2]))) / R;
  out['lR' + i] = Math.atan2(d1[0] * s, d1[1]) / R;
  out['k' + i] = Math.acos(Math.max(-1, Math.min(1, d1[0] * d2[0] + d1[1] * d2[1] + d1[2] * d2[2]))) / R;
}

ActorP._skin = function () {
  if (this._fig) return this._fig;
  const st = skinStage(this.arena);
  const f = new Figure(st, this._specIn ?? this.spec, { x: X0, scale: 1 });
  f.shadowEl?.remove();
  f.root.removeAttribute('filter'); f._applyFilter = () => {};
  f.angleMode = 'auto';
  // the Actor does the acting; the Figure only blinks, breathes and wears the face
  f.personality.settle = 0;
  this._fig = f; this._emoSeen = null; this._figFacing = 0;
  return f;
};

const _draw = ActorP.draw;
ActorP.draw = function (ctx, k) {
  if (this.look === 'classic' || !Figure.prototype._updateAngle) return _draw.call(this, ctx, k);
  const spr = this._paint(k), sc = k * this.es, { ax, ay } = this._sprB;
  const ox = this.x * k, oy = (this.baseY + this.yOff) * k;
  // the paper-cutout shadow: the sprite's own silhouette, offset and tinted (a hard edge, so no
  // blur pass), drawn in the same call as the sprite
  const A = this.arena;
  if (A.cutout) { ctx.save(); ctx.shadowColor = 'rgba(42,22,8,0.3)'; ctx.shadowBlur = 0; ctx.shadowOffsetX = Math.round(3 * k); ctx.shadowOffsetY = Math.round(4 * k); }
  ctx.drawImage(spr, 0, 0, this._outW, this._outH, Math.round(ox - ax * sc), Math.round(oy - ay * sc), this._outW, this._outH);
  if (A.cutout) ctx.restore();
};

/**
 * Bring this actor's sprite up to date (repainted at drawHz) and return its canvas. The drawing
 * fills (0, 0, _outW, _outH); its feet are at (_sprB.ax, _sprB.ay) × k × es. _sprT changes on
 * every repaint, so a renderer that keeps a copy (a WebGL texture) knows when to refresh it.
 */
ActorP._paint = function (k) {
  const f = this._skin(), p = this.p, A3 = f.act3, st = f.stage;
  const J = this.skeleton();
  this._lastJ = J;

  // emotion: hand the same weights over whenever they change
  if (this._emoSeen !== this.emoW) { this._emoSeen = this.emoW; f.mix(this.emoW, { duration: 0.35 }); }

  // which drawing: the Figure's rule, fed with the Actor's state
  const acting = !!this.clip || this.state === 'dodge' || this.state === 'down' || this.state === 'action';
  f.motion.walk = this.gw; f._striking = acting; f._jumping = !this.grounded;
  if (this.facing !== this._figFacing) {
    const v = f._viewNow;
    if (this._figFacing && v && v !== 'front') { f.setAngle(90 * this.facing); f.angleMode = 'auto'; }
    else if (f.face) f.face(this.facing);
    if (!this._figFacing) f.facing = this.facing;
    this._figFacing = this.facing;
  }

  // pose: the Actor's joints drive the drawn rig completely
  A3.w = 1;
  A3.aP0 = p.aPitL; A3.aR0 = p.aRollL; A3.e0 = p.elbL;
  A3.aP1 = p.aPitR; A3.aR1 = p.aRollR; A3.e1 = p.elbR;
  legAngles(J.Hj[0], J.K[0], J.A[0], -1, A3, 0);
  legAngles(J.Hj[1], J.K[1], J.A[1], 1, A3, 1);
  A3.spine = p.lean; A3.nod = -p.headPitch;
  f.motion.y = 0; f.motion.sq = 0;

  const s = this.es, sc = k * s;
  // The drawing itself is redrawn at drawHz (30 a second by default, like animation on twos at
  // game speed) into this actor's own sprite; position, jumps and shake move it every frame.
  const now = this.arena.time, hz = this.arena.drawHz ?? 30;
  let spr = this._spr;
  const due = !spr || now - this._sprT >= 1 / hz - 1e-4 || now < this._sprT || this._sprK !== sc;
  if (due) {
    // a sprite just big enough for this drawing: the skeleton's reach plus room for hair, cloth
    // and whatever is in the hands (a smaller sprite is cheaper to fill and to blit)
    const hU = this.height / s, B = this.B;
    let mx = 0, top = 0, bot = 0;
    for (const set of [J.S, J.E, J.W, J.Hd, J.K, J.A, J.Hj]) for (const q of set) { const r = J.proj(q); mx = Math.max(mx, Math.abs(r[0])); top = Math.min(top, r[1]); bot = Math.max(bot, r[1]); }
    const C = J.proj(J.C), headR = B.headR * B.headH;
    if (Math.abs(p.spin) > 0.5) { mx = Math.max(mx, hU * 1.05); top = Math.min(top, -hU * 1.05); }
    mx = Math.max(mx, Math.abs(C[0]) + headR * 1.6); top = Math.min(top, C[1] - headR * 2.2);
    const prop = this.parts.propR !== 'none' || this.parts.propL !== 'none' ? 80 : 0;
    const side = hU * 0.32 + prop, up = hU * 0.12 + prop * 0.8;
    this._sprB = { ax: mx + side, ay: -top + up, w: 2 * (mx + side), h: -top + up + Math.max(bot, 0) + 14 };
  }
  const { ax, ay, w: Wu, h: Hu } = this._sprB;
  if (due) {
    const dt = Math.min(0.1, Math.max(1 / 240, this._sprT != null && now > this._sprT ? now - this._sprT : 1 / 60));
    this._sprT = now;
    st.time = now;
    skipUnchangedWrites(() => f.update(st.time, dt));
    const pw = Math.ceil(Wu * sc), ph = Math.ceil(Hu * sc);
    if (!spr) {
      spr = this._spr = document.createElement('canvas');
      this._sprMem = memory.track('fighter sprites', spr, { owner: this.arena, free: () => { this._sprMem = null; freeCanvas(this._spr); this._spr = null; } });
    }
    if (spr.width < pw || spr.height < ph) { spr.width = Math.max(spr.width, pw); spr.height = Math.max(spr.height, ph); this._sprMem && this._sprMem.resize(); }
    this._sprMem && this._sprMem.touch();
    this._sprK = sc;
    const g = spr.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, spr.width, spr.height);
    g.setTransform(sc * (1 + this.sq), 0, 0, sc * (1 - this.sq), ax * sc, ay * sc);
    if (Math.abs(p.spin) > 0.5) {
      const c = J.proj(J.P);
      if (this.state === 'down') g.translate(0, (-c[1] - this.B.chestW * 0.42) * Math.min(1, Math.abs(p.spin) / 88));
      g.translate(0, c[1]); g.rotate(p.spin * R * this.facing); g.translate(0, -c[1]);
    }
    g.translate(-X0, -G);
    drawSvg(g, (f.views && f.views[f._viewNow] || { root: f.root }).root, { live: true, parts: !!this.arena.parts });
    // bake the scene light and the paper-cutout shadow into the sprite now, 30 times a second,
    // instead of tinting and blurring the whole Arena every frame
    const A = this.arena, bw = Math.min(spr.width, pw), bh = Math.min(spr.height, ph);
    const wm = A.light && A.light.warmth;
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (wm) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = wm > 0 ? `rgba(255,170,70,${0.16 * wm})` : `rgba(80,110,200,${-0.16 * wm})`; g.fillRect(0, 0, bw, bh); g.globalCompositeOperation = 'source-over'; }
    this._outW = bw; this._outH = bh;
  }
  return spr;
};

const _render = ArenaP.render;
ArenaP.render = function (dt) {
  // every fighter drawn from its own sprite: no shared layer, tint or full-screen blur needed
  this._direct = !!Figure.prototype._updateAngle && this.actors.every((a) => a.look !== 'classic');
  return _render.call(this, dt);
};
const _frame = ArenaP.frame;
ArenaP.frame = function (dt) {
  this._lastDt = dt;
  // quality 'auto': if frames stay slow, draw the canvas at a lower pixel density (once, no flicker)
  if ((this.quality ?? 'auto') === 'auto' && !this._lowRes) {
    this._fms = (this._fms ?? 16) + (dt * 1000 - (this._fms ?? 16)) * 0.05;
    this._slow = this._fms > 22 ? (this._slow || 0) + dt : 0;
    if (this._slow > 1 && this.dprCap > 1) { this._lowRes = true; this.dprCap = Math.max(1, Math.min(this.dprCap, (devicePixelRatio || 1)) * 0.6); this._resize(); this.emit('quality', { dpr: this.dprCap }); }
  }
  return _frame.call(this, dt);
};
