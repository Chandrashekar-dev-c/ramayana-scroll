// The painted cast: PaintedLook over the hidden Bhava figures (runtime in painted/, motion cycles in motion/).
import * as Bhava from 'bhava/index.js';
import { loadRig, loadProps, PaintedLayer, PaintedLook } from 'painted/bhava-painted.js';
import { createAnimator } from 'motion/painted-walk.js';
import { RIGS, PROPS } from 'rigs/index.js';
const props = loadProps(PROPS.manifest, (s) => PROPS.images[s]);

const Q = new URLSearchParams(location.search);
export const STEP = Q.get('step') || 'twos'; // 'twos': the pose changes 12 times a second, the place every frame
const rigs = {};
for (const k in RIGS) rigs[k] = loadRig(RIGS[k].manifest, (s) => RIGS[k].images[s]);
let layer = null;
// held objects (the jasmine, the flower) follow the painted hand
if (Bhava.Prop && !Bhava.Prop.prototype._ptFollow) {
  const f0 = (Bhava.Prop.prototype._ptFollow = Bhava.Prop.prototype._follow);
  Bhava.Prop.prototype._follow = function () {
    const L = this.holder && this.holder._painted, h = L && L.handPos(this.hand);
    if (!h) return f0.call(this);
    this.x = h.x; this.y = h.y; this.scale = this.holder.scale * 1.3; this._place();
  };
}

// script poses that have their own painting
const ACTS = { kneel: 'kneel', give: 'give', reach: 'reach', namaste: 'namaste' };

/** what the figure is doing, in the motion cycles' terms */
function stateOf(fig, game, mem, dt, t) {
  const p = game && game.player && game.player.f === fig ? game.player : null;
  const M = fig.motion || { y: 0 };
  const dx = mem.x == null ? 0 : fig.x - mem.x, dy = mem.my == null ? 0 : (M.y || 0) - mem.my;
  mem.x = fig.x; mem.my = M.y || 0;
  const vx = p && p.mode !== 'script' ? Math.abs(p.vx) : Math.abs(dx) / Math.max(dt, 1e-3);
  mem.speed = mem.speed == null ? vx : mem.speed + (vx - mem.speed) * Math.min(1, dt * 14);
  let mode = 'ground';
  if (p && p.mode === 'climb') mode = 'climb';
  else if (p && p.mode === 'air') mode = 'air';
  else if ((M.y || 0) < -2 || fig._jumping) mode = 'air';
  const vy = p && (p.mode === 'air' || p.mode === 'climb') ? p.vy : dy / Math.max(dt, 1e-3);
  return {
    mode, speed: mem.speed, vy, facing: fig.facing || 1, t, onTwos: STEP === 'twos',
    phase: (((fig._ph || 0) / (2 * Math.PI)) % 1 + 1) % 1,
    climbPh: p ? p.climbPh : undefined, view: fig._viewNow || 'front',
    act: fig._ptAct || undefined, talk: fig._bubble ? 1 : 0,
  };
}

/** paint a cast figure: hidden at once (Bhava's drawing never shows), painted as soon as its rig is ready */
export function paint(world, fig, char, game, o = {}) {
  if (!layer) layer = new PaintedLayer(world, Bhava, { finish: Q.get('finish') !== '0' });
  fig.root.style.visibility = 'hidden';
  // remember the last script pose that has a painting (kneel, give...), until it stands again
  const pose0 = fig.pose.bind(fig);
  fig.pose = (name, ...a) => { fig._ptAct = ACTS[name] || undefined; return pose0(name, ...a); };
  const anim = createAnimator(char, { onTwos: STEP === 'twos' }), mem = {};
  let last = performance.now() / 1000;
  const pick = (f) => {
    const t = layer.t, dt = Math.min(0.1, Math.max(1 / 240, t - (mem.t ?? t - 1 / 60))); mem.t = t;
    const r = anim.update(stateOf(f, game, mem, dt, t), dt);
    return { cel: r.cel, bend: r.bend, dy: r.dy, squash: r.squash, live: r.move === 'stand' };
  };
  return Promise.all([rigs[char], props]).then(([rig, pr]) => (fig._painted = layer.add(new PaintedLook(fig, rig, { Bhava, character: 'pt-' + char, pick, step: STEP, props: char === 'rama' ? pr : null, ...o }))));
}
export const painted = () => layer;
