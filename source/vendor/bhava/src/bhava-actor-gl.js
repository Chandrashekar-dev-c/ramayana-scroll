/*!
 * Bhava Actor, WebGL renderer — the Arena's fighters shown by the GPU.
 *
 *   import './bhava-actor-gl.js';                       // after bhava-actor.js (brings the drawn look)
 *   const arena = new Arena(stage, { renderer: 'webgl' });
 *   arena.setRenderer('canvas' | 'webgl');               // switch at any time
 *   arena.rendererKind                                   // 'webgl2', 'webgl1' or 'canvas' (what is running)
 *
 * The drawing does not change: every fighter is still painted by the 2D canvas, from its separately
 * drawn front / ¾ / side / back models, 30 times a second (arena.drawHz). What WebGL takes over is
 * putting those pictures on the screen 60 times a second:
 *   - each fighter's picture is a texture, refreshed only when it was repainted, and only the
 *     rectangle the drawing fills;
 *   - the paper-cutout shadow is the same texture drawn in one colour (no canvas shadow pass);
 *   - ground shadows are ellipses in the shader.
 * Projectiles, sparks, dust, health bars, emotes and speech stay on the 2D canvas above, unchanged.
 * If the browser has no WebGL, or a fighter uses look: 'classic', the Arena draws with the 2D canvas.
 *
 * Your own pictures in the same GPU pass (a backdrop, falling mangoes):
 *   arena.on('drawUnder', ({ gl, k, sx, sy }) => gl.image(backdrop, sx, sy, W * k, H * k));
 *   arena.on('drawOver',  ({ gl, k, sx, sy }) => gl.image(mango, x * k + sx, y * k + sy, 34 * k, 40 * k));
 * gl is a GLSprites (bhava-gl.js); k is canvas pixels per stage unit; sx, sy the camera shake.
 */
import { Arena } from './bhava-actor.js';
import './bhava-actor-drawn.js';
import { GLSprites, glColor } from './bhava-gl.js';
import { defineAddon, use } from './bhava-addons.js';

// an add-on on record: the methods set below are listed in addons.list() and can be removed
const _addon = use(defineAddon({ name: 'actor-gl', requires: ['actor-drawn'], install() {} }));
const ArenaP = _addon.proto(Arena);

const SHADOW = glColor('#2a1608', 0.3), GROUND = glColor('#2a1608', 0.28);

ArenaP.setRenderer = function (kind = 'webgl', opts = {}) {
  this.renderer = kind;
  if (kind === 'canvas') { this._glOff(); this.emit('renderer', { kind: 'canvas' }); return this; }
  if (!this.gl) {
    const c = document.createElement('canvas');
    Object.assign(c.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none' });
    const gl = GLSprites.create(c, { webgl1: kind === 'webgl1' || opts.webgl1 });
    if (!gl) { this.renderer = 'canvas'; this.emit('renderer', { kind: 'canvas', reason: 'no WebGL' }); return this; }
    // under the 2D canvas, which keeps what goes over the fighters
    this.canvas.parentNode.insertBefore(c, this.canvas);
    gl.onRestore = () => { for (const a of this.actors) a._glT = null; };
    this.gl = gl; this.glCanvas = c;
    this._resize();
  }
  this.emit('renderer', { kind: this.gl.kind });
  return this;
};
ArenaP._glOff = function () {
  if (!this.gl) return;
  for (const a of this.actors) { this.gl.free(a._glTex); a._glTex = null; a._glT = null; }
  this.gl.destroy(); this.glCanvas.remove(); this.gl = null; this.glCanvas = null;
};
Object.defineProperty(Arena.prototype, 'rendererKind', {
  get() { return this.gl && this._glLast ? this.gl.kind : 'canvas'; },
});

const _resize = ArenaP._resize;
ArenaP._resize = function () {
  _resize.call(this);
  if (this.glCanvas) { this.glCanvas.width = this.canvas.width; this.glCanvas.height = this.canvas.height; }
};
const _remove = ArenaP.remove;
ArenaP.remove = function (a) { this.gl?.free(a._glTex); a._glTex = null; return _remove.call(this, a); };
const _clear = ArenaP.clear;
ArenaP.clear = function () { if (this.gl) for (const a of this.actors) { this.gl.free(a._glTex); a._glTex = null; } return _clear.call(this); };
const _destroy = ArenaP.destroy;
ArenaP.destroy = function () { this._glOff(); return _destroy.call(this); };

const _render = ArenaP.render;
ArenaP.render = function (dt) {
  // the drawn look only (a 'classic' fighter is a vector puppet painted straight onto the canvas)
  const useGL = this.gl && !this.gl.lost && this.actors.every((a) => a.look !== 'classic' && a._paint);
  if (!useGL) {
    if (this._glLast) { this.gl?.begin(this.glCanvas.width, this.glCanvas.height); this.gl?.end(); this._glLast = false; }
    return _render.call(this, dt);
  }
  this._glLast = true;
  return this._renderGL(dt);
};

ArenaP._renderGL = function (dt) {
  const gl = this.gl, ctx = this.ctx2, k = this.k, W = this.canvas.width, H = this.canvas.height;
  // camera shake, exactly as the 2D renderer does it
  let sx = 0, sy = 0;
  if (this.shake > 0.1) { sx = (Math.random() - 0.5) * this.shake * k; sy = (Math.random() - 0.5) * this.shake * k; this.shake *= Math.pow(0.002, dt); } else this.shake = 0;

  gl.begin(W, H);
  const ev = this._h.drawUnder || this._h.drawOver ? { gl, k, sx, sy, W, H } : null;
  if (this._h.drawUnder) { this.emit('drawUnder', ev); }
  // ground shadows (on the paper, under the fighters)
  for (const a of this.actors) {
    const air = Math.min(0.7, Math.max(0, -a.yOff / 120)), w = (a.B.shoulderW + 30) * a.es * (1 - air * 0.5) * k;
    GROUND[3] = 0.28 * (1 - air) * (a._fade ?? 1);
    gl.ellipse(a.x * k + sx, (a.baseY + 2) * k + sy, w, 7 * a.es * k, GROUND);
  }
  // fighters, far to near: refresh a texture only when its drawing was repainted
  const sorted = this.actors.slice().sort((p, q) => q.z - p.z || p.lane - q.lane);
  const offX = Math.round(3 * k), offY = Math.round(4 * k);
  for (const a of sorted) {
    let alpha = 1;
    if (a._gone) { a._fade = (a._fade ?? 1) - dt * 1.5; if (a._fade <= 0) { this.remove(a); continue; } alpha = a._fade; }
    const spr = a._paint(k);
    const t = a._glTex || (a._glTex = gl.texture());
    if (a._glT !== a._sprT || !t.gl) { gl.upload(t, spr, 0, 0, a._outW, a._outH); a._glT = a._sprT; }
    const sc = k * a.es, B = a._sprB;
    const x = Math.round(a.x * k - B.ax * sc) + sx, y = Math.round((a.baseY + a.yOff) * k - B.ay * sc) + sy;
    if (this.cutout) { SHADOW[3] = 0.3; gl.draw(t, x + offX, y + offY, a._outW, a._outH, { alpha, shadow: SHADOW }); }
    gl.draw(t, x, y, a._outW, a._outH, { alpha });
  }
  if (this._h.drawOver) this.emit('drawOver', ev);
  gl.end();

  // the 2D canvas above: projectiles, effects, health, emotes, speech (cleared only if it was used)
  const busy = this.shots.length || this.fx.length || this.showHealth || this.actors.some((a) => a.emote || a.sayText);
  if (busy || this._topDirty) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H); }
  this._topDirty = !!busy;
  if (busy) { ctx.translate(sx, sy); this._renderTop(ctx, k, W); }
};
