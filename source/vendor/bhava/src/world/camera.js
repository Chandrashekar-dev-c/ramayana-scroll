// Bhava World: the camera. Follows one character or a group (leading a little in the direction they
// walk), glides to a point, rises and falls with the terrain, and can be dragged on long places.
// x, y are the current view offset in world units; tx, ty where it is heading.
import { clamp } from './paint.js';

export class Camera {
  constructor(world) {
    this.world = world;
    this.x = 0; this.y = 0; this.tx = 0; this.ty = 0;
    this.follow = null; // a cast id, or an array of ids
    this.manual = false; // true after a drag or a camera(x): stop auto-framing
    this.lead = 0;
    this._vb = '';
    this.zones = []; // camera zones (see setZones)
    this.zone = null; this._zk = 0;
  }

  reset() { this.x = this.tx = 0; this.y = this.ty = 0; this.follow = null; this.manual = false; this.zone = null; this._zk = 0; }

  /**
   * Camera zones: while the followed character is inside a stretch of the place, the framing changes.
   *   setZones([{ x0: 0.2, x1: 0.45, offset: 0.15, lead: 0, y: -40, name: 'bridge' },
   *             { x0: 0.6, x1: 0.8, lock: 0.7 }])      // x in 0..1 of the place, or world units
   * offset: shift the frame by this much of the screen width (positive looks ahead to the right)
   * lead:   multiplies the usual look-ahead in the walking direction (0 = none, 2 = double)
   * y:      raise (negative) or lower the camera, in world units
   * lock:   hold the camera centred on this x while inside (a set-piece frame)
   * ease:   how fast the framing changes, per second (default 1.5)
   * The world emits 'zone' (onzone(zone, previous)) when the leader enters or leaves one.
   */
  setZones(zones = []) { this.zones = zones.map((z) => ({ ...z })); this.zone = null; return this; }
  _zoneAt(x) {
    const w = this.world;
    for (const z of this.zones) if (x >= w.X(z.x0) && x <= w.X(z.x1)) return z;
    return null;
  }

  /** The height the camera sits at when framing x: it climbs with the ground. */
  autoY(cx) {
    const w = this.world;
    if (w.place.kind === 'indoor') return 0;
    return clamp((w.terrain.groundAt(cx) - w.GY) * 0.85, -460, 110);
  }

  /** camera(id | [ids]) follows; camera(x) jumps there; camera(x, { over: s }) glides there; camera(null) stops following. */
  to(target, o = {}) {
    const w = this.world;
    if (target == null || target === false) { this.follow = null; return Promise.resolve(); }
    if (typeof target === 'string' || Array.isArray(target)) { this.follow = target; this.manual = false; return Promise.resolve(); }
    this.follow = null; this.manual = true;
    const x = clamp(w.X(target) - w.W / 2, 0, w.WW - w.W);
    if (!o.over) {
      this.tx = this.x = x;
      this.ty = this.y = this.autoY(x + w.W / 2);
      this.apply(true);
      return Promise.resolve();
    }
    const x0 = this.tx;
    return w.clock.tween(o.over, (k) => {
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      this.tx = x0 + (x - x0) * e;
      this.ty = this.autoY(this.tx + w.W / 2);
    });
  }

  /** Frame the followed group at once (scene starts). */
  snapToFollow() {
    const w = this.world, fs = [].concat(this.follow || []).map((id) => w.figs[id]).filter(Boolean);
    if (!fs.length) return;
    const mx = fs.reduce((a, f) => a + f.x, 0) / fs.length, my = Math.min(...fs.map((f) => f.y));
    this.x = this.tx = clamp(mx - w.W * 0.5, 0, w.WW - w.W);
    this.y = this.ty = w.place.kind === 'indoor' ? 0 : clamp(my - w.GY + 12, -470, 110);
    this.lead = 0;
    this.apply(true);
  }

  update(dt) {
    const w = this.world, W = w.W, WW = w.WW, outdoor = w.place.kind !== 'indoor';
    const grp = (Array.isArray(this.follow) ? this.follow : this.follow ? [this.follow] : []).map((id) => w.figs[id]).filter(Boolean);
    if (grp.length) {
      let mx = 0, my = 0, dir = 0;
      for (const f of grp) { mx += f.x; my += f.y; dir += f.motion && f.motion.walk > 0.3 ? f.facing : 0; }
      mx /= grp.length;
      my = Math.min(...grp.map((f) => f.y));
      // camera zones: framing changes where the leader stands (no zones: exactly as before)
      let Z = null;
      if (this.zones.length || this._zk > 0.001) {
        Z = this._zoneAt(grp[0].x);
        if (Z !== this.zone) { const prev = this.zone; this.zone = Z; w.onzone && w.onzone(Z, prev); }
        this._zk += ((Z ? 1 : 0) - this._zk) * Math.min(1, dt * ((Z && Z.ease) || 1.5));
      }
      const zl = Z && Z.lead != null ? Z.lead : 1;
      this.lead = (this.lead || 0) + (clamp(dir, -1, 1) * W * 0.1 * zl - (this.lead || 0)) * Math.min(1, dt * 1.5);
      let cx = mx - W * 0.5 + this.lead, cy = outdoor ? clamp(my - w.GY + 12, -470, 110) : 0;
      if (Z || this._zk > 0.001) {
        const z = Z || this._zLast || {}, k = this._zk;
        if (Z) this._zLast = Z;
        const zx = z.lock != null ? w.X(z.lock) - W * 0.5 : cx + (z.offset || 0) * W;
        cx += (zx - cx) * k;
        cy += (z.y || 0) * k;
      }
      this.tx = clamp(cx, 0, WW - W);
      this.ty = cy;
    } else if (!this.manual) {
      this.ty = this.autoY(this.tx + W / 2);
    }
    const ks = Math.min(1, dt * 6), kx = grp.length ? Math.min(1, dt * 5) : ks;
    this.x += (this.tx - this.x) * kx;
    this.y += (this.ty - this.y) * Math.min(1, dt * 7);
    if (Math.abs(this.tx - this.x) < 0.05) this.x = this.tx;
    this.apply();
  }

  /** Move the characters' SVG (and its effects overlay) with the camera. Only touches the DOM when the view changed. */
  apply(force) {
    const w = this.world, vb = `${this.x.toFixed(1)} ${this.y.toFixed(1)} ${w.W} ${w.H}`;
    if (force || vb !== this._vb) {
      this._vb = vb;
      // the stage keeps the view too, so characters outside it stop redrawing
      if (w.stage.setView) w.stage.setView(+this.x.toFixed(1), +this.y.toFixed(1), w.W, w.H);
      else w.stage.svg.setAttribute('viewBox', vb);
      w.layers.overlay.setAttribute('viewBox', vb);
    }
  }

  /** Drag to scroll long places. Returns a function that removes the listeners. */
  attachDrag(el) {
    const w = this.world;
    let dn = null;
    const pd = (e) => { dn = { x: e.clientX, y: e.clientY, cx: this.tx, cy: this.ty, moved: false }; };
    const pm = (e) => {
      if (!dn || w.WW <= w.W + 1) return;
      const dx = e.clientX - dn.x;
      if (Math.abs(dx) > 8) dn.moved = true;
      if (dn.moved) {
        const k = w.W / el.clientWidth;
        this.follow = null; this.manual = true;
        this.tx = clamp(dn.cx - dx * k, 0, w.WW - w.W);
        this.ty = this.autoY(this.tx + w.W / 2);
      }
    };
    const pu = () => { this.lastDragMoved = dn && dn.moved; dn = null; };
    el.addEventListener('pointerdown', pd);
    addEventListener('pointermove', pm);
    addEventListener('pointerup', pu);
    return () => { el.removeEventListener('pointerdown', pd); removeEventListener('pointermove', pm); removeEventListener('pointerup', pu); };
  }
}
