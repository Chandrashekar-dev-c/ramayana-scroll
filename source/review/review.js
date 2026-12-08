// Review page for the painted cast: big, on a flat background (magenta for the gap test), one move at a time.
import * as Bhava from 'bhava/index.js';
import '../src/cast.js';
import { loadRig, loadProps, PaintedLayer, PaintedLook } from 'painted/bhava-painted.js';
import { createAnimator } from 'motion/painted-walk.js';
import { RIGS, PROPS } from 'rigs/index.js';
const Q = new URLSearchParams(location.search);
const host = document.getElementById('stage');
const st = new Bhava.Stage(host, { width: 900, height: 520, groundY: 3000, background: Q.get('bg') || '#ff00ff', boil: false, autoRun: false, quality: 'high' });
const char = Q.get('char') || 'rama';
const fig = new Bhava.Figure(st, 'pt-' + char, { x: 450, y: 505, scale: +(Q.get('scale') || 1.75) });
fig.blink = () => {};
const world = { stage: st };
const layer = new PaintedLayer(world, Bhava, { autoRun: false });
const anim = createAnimator(char, { onTwos: false });
let S = { mode: 'ground', speed: 0, vy: 0, phase: 0, act: null, view: 'front' };
const pick = (f) => { const r = anim.update({ ...S, facing: f.facing, t: layer.t, view: f._viewNow }, 1 / 60); window.__last = r; return { cel: Q.get('cel') || r.cel, bend: S.bend || r.bend, dy: r.dy, squash: r.squash, live: r.move === 'stand' }; };
window.setState = (o) => { S = { ...S, ...o }; };
window.fig = fig; window.layer = layer; window.Bhava = Bhava;
window.step = (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) { st.update(dt); layer.t += dt; } layer.draw(); };
(async () => {
  const [rig, pr] = await Promise.all([loadRig(RIGS[char].manifest, (s) => RIGS[char].images[s]), loadProps(PROPS.manifest, (s) => PROPS.images[s])]);
  window.rig = rig;
  layer.add(new PaintedLook(fig, rig, { Bhava, character: 'pt-' + char, pick, props: Q.has('props') && char === 'rama' ? pr : null }));
  window.step(5); window.__ready = true;
})();
