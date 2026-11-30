// The camera, as a director would hold it: it follows Rama with room to look ahead, does not bob with
// every jump (it rises only when he stands higher, or falls below where he stood), and changes the
// framing through camera zones, eased in and out so a change never reads as a cut.
// Zones use the library's own shape ({ x0, x1, offset, lead, y, lock, ease }); the world's camera is
// driven here by setting its target each frame.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// how high the frame may look: the painted ground layers start at y = 0, but nothing of the level is
// painted above it except tall sway sprites (trees, vines), so the sky above is safe to show
export let CAM_TOP = -260;
export function setCamTop(v) { CAM_TOP = v; }

export class Director {
  constructor(game) {
    this.g = game; this.lead = 0; this.zk = 0; this.zone = null; this.zLast = null;
    this.shake = 0; this.shakeT = 0; this.hold = null; this.vy = 0;
    // close-ups: z is the zoom now, shotT the shot it eases toward (null = the wide play framing)
    this.z = 1; this.shotT = null; this.tr = null; this.suspended = false; this._zv = '';
  }
  get cam() { return this.g.world.cam; }
  reset() { this.zone = null; this.zLast = null; this.zk = 0; this.lead = 0; }
  /**
   * A story shot: glide in on a face (or two) and hold it there while the beat plays.
   *   await shot({ on: fig | [figA, figB] | {x,y} | () => {x,y}, zoom: 2.4, dy: 0, dur: 3 })
   * The move is one even glide (pan and zoom together, slow at both ends) lasting `dur` seconds; the
   * promise resolves when it has arrived. The faces sit a little above the middle. wide() glides back out.
   */
  shot({ on, zoom = 2.2, dy = 0, dur = 3, follow = 1.2 } = {}) {
    const pt = () => {
      const o = typeof on === 'function' ? on() : on;
      const list = Array.isArray(o) ? o : [o];
      let x = 0, y = 0;
      for (const f of list) { const h = f.headPos || f; x += h.x; y += h.y; }
      return { x: x / list.length, y: y / list.length + dy };
    };
    this.shotT = { pt, zoom, follow };
    return this._glide(dur);
  }
  /** glide back out to the play framing */
  wide(dur = 4) { this.shotT = null; return this._glide(dur); }
  _glide(dur) {
    const c = this.cam, w = this.g.world;
    if (this.tr && this.tr.res) this.tr.res();
    return new Promise((res) => { this.tr = { from: { x: c.x + w.W / 2, y: c.y + w.H / 2, z: this.z }, t: 0, dur: Math.max(0.01, dur), res }; });
  }
  /** drop any zoom at once (before a cut, after a respawn) */
  unzoom() { if (this.tr && this.tr.res) this.tr.res(); this.tr = null; this.shotT = null; this.z = 1; this._applyZoom(true); }
  /** frame Rama at once (after a cut) */
  snap() { this.unzoom(); this.play = null; const t = this.target(1 / 60, true); const c = this.cam; c.follow = null; c.manual = true; c.x = c.tx = t.x; c.y = c.ty = t.y; c.apply(true); }
  /** hold the frame on a point for a while (story beats): { x, y } world, or null to let go */
  holdOn(p, ease = 1.2) { this.hold = p ? { ...p, ease } : null; }

  target(dt, instant) {
    const g = this.g, w = g.world, P = g.player, W = w.W;
    const zones = g.level.zones || [];
    let Z = null;
    for (const z of zones) if (P.x >= z.x0 && P.x <= z.x1) { Z = z; break; }
    if (Z !== this.zone) { const prev = this.zone; this.zone = Z; g.onzone && g.onzone(Z, prev); }
    const ez = (Z && Z.ease) || (this.zLast && this.zLast.ease) || 1.5;
    this.zk = instant ? (Z ? 1 : 0) : this.zk + ((Z ? 1 : 0) - this.zk) * Math.min(1, dt * ez);
    if (Z) this.zLast = Z;
    // look ahead in the direction he runs
    const zl = Z && Z.lead != null ? Z.lead : 1, moving = Math.abs(P.vx) > 40 ? Math.sign(P.vx) : 0;
    const want = moving * W * 0.12 * zl;
    this.lead = instant ? want : this.lead + (want - this.lead) * Math.min(1, dt * (moving ? 1.1 : 0.5));
    // vertical anchor: where he stands; in the air, only if he drops below it
    const ay = P.mode === 'air' ? Math.max(P.lastGroundY, P.y) : P.y;
    let cx = P.x - W * 0.5 + this.lead, cy = ay - w.GY + 30;
    const k = this.zk, z = Z || this.zLast;
    if (z && k > 0.001) {
      const zx = z.lock != null ? z.lock - W * 0.5 : cx + (z.offset || 0) * W;
      cx += (zx - cx) * k; cy += (z.y || 0) * k;
    }
    if (this.hold) { const h = this.hold; cx = h.x - W * 0.5; cy = h.y != null ? h.y : cy; }
    return { x: clamp(cx, 0, w.WW - W), y: clamp(cy, CAM_TOP, 110) };
  }

  update(dt) {
    const c = this.cam, w = this.g.world, W = w.W, H = w.H;
    const t = this.target(dt);
    c.follow = null; c.manual = true;
    if (this.suspended) return; // a cut owns the frame
    const S = this.shotT, tr = this.tr;
    // the play framing is always tracked (damped), so a glide back out lands on a calm, moving target
    const P = this.play || (this.play = { x: c.x, y: c.y });
    if (!S && !tr) { P.x = c.x; P.y = c.y; }
    {
      const kx = 1 - Math.exp(-dt * 4.2), ky = 1 - Math.exp(-dt * (this.g.player.mode === 'air' ? 2.2 : 3.2));
      P.x += (t.x - P.x) * kx; P.y += (t.y - P.y) * ky;
    }
    // where this framing wants the centre of the view
    const want = () => {
      if (!S) return { x: P.x + W / 2, y: P.y + H / 2, z: 1 };
      const p = S.pt();
      return { x: p.x, y: p.y + H * 0.1 / S.zoom, z: S.zoom };
    };
    if (tr) {
      // one even glide: smootherstep in time, zoom in log space so the push feels constant
      tr.t += dt;
      const k0 = Math.min(1, tr.t / tr.dur), k = k0 * k0 * k0 * (k0 * (k0 * 6 - 15) + 10), d = want(), f = tr.from;
      const cx = f.x + (d.x - f.x) * k, cy = f.y + (d.y - f.y) * k;
      this.z = Math.exp(Math.log(f.z) + (Math.log(d.z) - Math.log(f.z)) * k);
      c.x = cx - W / 2; c.y = cy - H / 2;
      if (k0 >= 1) { this.tr = null; if (!S) this.z = 1; tr.res && tr.res(); }
    } else if (S) {
      // holding a shot: drift gently with the faces
      const d = want(), kf = 1 - Math.exp(-dt * S.follow);
      this.z = S.zoom;
      c.x += (d.x - W / 2 - c.x) * kf; c.y += (d.y - H / 2 - c.y) * kf;
    } else {
      // play: critically damped follow, quick to start, soft to stop
      c.x = P.x; c.y = P.y;
    }
    { // keep the (zoomed) view inside the painted world
      const z = Math.max(1, this.z), mx = (W / 2) * (1 - 1 / z), my = (H / 2) * (1 - 1 / z);
      c.x = clamp(c.x, -mx, w.WW - W + mx); c.y = clamp(c.y, CAM_TOP - my, 110 + my);
    }
    if (this.shake > 0.05) { this.shakeT += dt * 60; c.x += Math.sin(this.shakeT * 1.7) * this.shake; c.y += Math.cos(this.shakeT * 2.3) * this.shake * 0.6; this.shake *= Math.exp(-dt * 9); }
    c.tx = c.x; c.ty = c.y; // the world's own camera step then has nothing left to ease
    c.apply();
  }
  /**
   * Zoom without re-painting anything: the characters' SVG (and its overlay) zoom through the viewBox, so
   * they stay sharp; each painted canvas and the foreground planes scale on the compositor around the
   * frame's centre. Nothing is written while the zoom is 1 (the normal play framing).
   */
  _applyZoom(force) { if (force) this.applyView(true); }
  /**
   * Called once per frame after the painted world drew (the 'post' system). Two jobs:
   * 1. zoom without re-painting: the characters' SVG (and its overlay) zoom through the viewBox, so they
   *    stay sharp; the painted canvases and the foreground planes scale on the compositor around the centre;
   * 2. on phones the painted world is drawn on twos: on the frames in between, the canvases are shifted by
   *    how far the camera moved since they were drawn, so the forest never lags (jitters) behind Rama.
   */
  applyView(force) {
    const w = this.g.world, c = this.cam, z = this.z, W = w.W, H = w.H;
    if (this.suspended && !force) return;
    const d = w._drawn || c, dx = d.x - c.x, dy = d.y - c.y, still = Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01;
    if (z === 1 && still) {
      if (this._zv === '' && !force) return;
      this._zv = '';
      for (const el of this._zoomEls()) el.style.transform = '';
      this._fade(1);
      c.apply(true);
      return;
    }
    const vw = W / z, vh = H / z, vx = c.x + (W - vw) / 2, vy = c.y + (H - vh) / 2;
    const key = `${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)} ${dx.toFixed(1)} ${dy.toFixed(1)}`;
    if (key === this._zv && !force) return;
    this._zv = key;
    if (z !== 1) {
      w.stage.setView(+vx.toFixed(1), +vy.toFixed(1), +vw.toFixed(1), +vh.toFixed(1));
      w.layers.overlay.setAttribute('viewBox', `${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`);
    } else c.apply(true);
    // the world's camera thinks its view is unchanged, so it leaves the zoomed viewBox alone
    const px = (w.el.clientWidth || W) / W, zs = z.toFixed(4);
    const lag = still ? '' : ` translate(${(dx * px).toFixed(2)}px,${(dy * px).toFixed(2)}px)`;
    const cv = w.layers.cv, ci = this.g.cinema;
    for (const el of [cv.sky, cv.front, cv.fx, cv.light, cv.glow]) { el.style.transformOrigin = '50% 50%'; el.style.transform = `scale(${zs})${lag}`; }
    for (const el of [ci && ci.shaftEl, ci && ci.fgEl]) if (el) { el.style.transformOrigin = '50% 50%'; el.style.transform = z === 1 ? '' : `scale(${zs})`; }
    // the out-of-focus foreground plants give way, so they never cover a face
    this._fade(Math.max(0.25, 1 - (z - 1) * 1.2));
  }
  _zoomEls() {
    const w = this.g.world, cv = w.layers.cv, ci = this.g.cinema;
    return [cv.sky, cv.front, cv.fx, cv.light, cv.glow, ci && ci.shaftEl, ci && ci.fgEl].filter(Boolean);
  }
  _fade(a) { const ci = this.g.cinema; if (ci && ci.fgEl) { const s = a.toFixed(2); if (ci.fgEl.style.opacity !== s) ci.fgEl.style.opacity = s === '1.00' ? '' : s; } }
  /** a crane move: glide the camera from where it is to a target over `over` seconds (intro, story) */
  crane(to, over) {
    const c = this.cam, from = { x: c.x, y: c.y }, g = this.g;
    return new Promise((res) => {
      let t = 0;
      const sys = { name: 'crane', update: (dt) => {
        t += dt; const k = Math.min(1, t / over), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        const tg = typeof to === 'function' ? to() : to;
        c.x = c.tx = from.x + (tg.x - from.x) * e; c.y = c.ty = from.y + (tg.y - from.y) * e; c.apply();
        if (k >= 1) { g.craning = null; res(); }
      } };
      g.craning = sys;
    });
  }
}
