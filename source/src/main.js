// Ramayana Quest, chapter one, The Jasmine Thread: a vertical slice. One painted forest, played as one continuous shot, in real time.
//
//  A (misty dawn): the forest edge, a fallen log, a stream of stepping stones, a rise, the ravine
//    (climb the giant tree, run the branch, leap to a vine, leap to the far branch), the jasmine on the thorns.
//  The memory, in place: the light turns gold, Sita runs ahead laughing, you follow; she gives you a flower
//    and is gone. A close-up on Rama hides the swap to B (painted ahead while you played A).
//  B (sunrise): the light comes up with his resolve; root steps, a river of drifting logs, two cliff vines,
//    a gap, and the view south.
import * as Bhava from 'bhava/index.js';
import { World } from 'bhava/bhava-world.js';
import './cast.js';
import { paint, painted } from './painted.js';
import './pieces.js';
import { LEVELS } from './level.js';
import { Player, TUNE } from './player.js';
import { Director, setCamTop } from './director.js';
import { Cinema, makeMovers, stepMovers, makeJasmine } from './fx.js';
import { UI } from './ui.js';
import { sfx, music, forest, play } from './audio.js';

const { frame, gsap, quality, lightingMood, defineMood, showProfiler } = Bhava;
const Q = new URLSearchParams(location.search);
const AUTO = Q.has('auto'), DEBUG = Q.has('debug');

defineMood('fs-memory', { tint: '#ffc48a', alpha: 0.34, blend: 'soft-light', time: 16.4, weather: 'clear', wind: 0.12 });

/* ───────────── the frame ─────────────
   The frame fills the whole screen. The world inside it is always 2:1 (so the level is the same on every
   screen), scaled to cover the screen and centred: a little of the edges is cropped instead of black bars.
   A phone held upright still plays in landscape: the frame is turned sideways until the phone is. */
const fr = document.getElementById('frame'), el = document.getElementById('world');
const coarse = matchMedia('(pointer: coarse)').matches;
let rotated = false;
function fit(allowTurn = true) {
  const port = coarse && innerHeight > innerWidth;
  const VW = port ? innerHeight : innerWidth, VH = port ? innerWidth : innerHeight;
  fr.style.width = VW + 'px'; fr.style.height = VH + 'px';
  rotated = port && allowTurn;
  fr.style.transform = `translate(-50%,-50%)${rotated ? ' rotate(90deg)' : ''}`;
  const h = Math.round(Math.max(VW / 2, VH)), w = h * 2;
  el.style.cssText = `position:absolute;inset:auto;width:${w}px;height:${h}px;left:${Math.round((VW - w) / 2)}px;top:${Math.round((VH - h) / 2)}px`;
}
fit(false);

quality.LEVELS.high.dpr = 1.5; // phones: a touch softer, much cheaper
frame.useOwnLoop(gsap);

// phones start in lite (painted world on twos, 1x pixels) instead of switching mid-game, which repaints
const world = new World(Bhava, el, { place: 'fs-mist', autoRun: false, pan: false, height: el.clientHeight, quality: coarse ? 'lite' : 'auto' });
{
  // sizes come from the element's layout box, not its on-screen box (which is turned when the frame is)
  const box = (n) => () => { const w = n.offsetWidth, h = n.offsetHeight; return { x: 0, y: 0, left: 0, top: 0, width: w, height: h, right: w, bottom: h }; };
  el.getBoundingClientRect = box(el); world.layers.host.getBoundingClientRect = box(el);
  fit();
  // the world's own resize handler throws away the pre-painted sunrise half on every resize (phones fire
  // resize when the address bar moves): ours repaints only when the size really changed, keeps the
  // pre-painted half, and never during the close-up cut
  removeEventListener('resize', world._onResize);
  let bakedW = el.offsetWidth, rs = 0;
  const relayout = () => {
    if (game.cutting) { rs = setTimeout(relayout, 500); return; }
    const w = el.offsetWidth;
    if (Math.abs(w / bakedW - 1) < 0.12) return;
    bakedW = w;
    world.K = world.layers.size(world.W, world.maxDpr); world.renderer.bakeClouds(); world.bake();
    if (game.level === LEVELS.A && game.started) world.prebake('fs-sunrise').catch(() => {});
  };
  addEventListener('resize', () => { fit(); clearTimeout(rs); rs = setTimeout(relayout, 400); });
  // a quality switch repaints and drops the pre-painted half: paint it again
  const resize0 = world.resize.bind(world);
  world.resize = () => { resize0(); bakedW = el.offsetWidth; if (game.level === LEVELS.A && game.started) world.prebake('fs-sunrise').catch(() => {}); };
  // remember where the camera was when the painted world was last drawn (it is drawn on twos on phones)
  const render0 = world.render.bind(world);
  world.render = () => { render0(); if (world.renderEvery <= 1 || (world._renders || 0) % world.renderEvery === 0) world._drawn = { x: world.cam.x, y: world.cam.y }; };
}
world.layers.clockEl.style.display = 'none';
const ui = new UI(fr);

const game = {
  world, ui, levels: LEVELS, level: LEVELS.A, T: 0, paused: false, falls: 0, t0: 0,
  sfx: (n, a) => play(n, a),
  shake: (n) => { game.director.shake = Math.max(game.director.shake, n); },
};
ui.clock = (s) => world.wait(s);
const W = world.W;

/* ───────────── cast ───────────── */
const rama = world.cast('rama', { character: 'pt-rama', x: 150, scale: 0.72 });
paint(world, rama, 'rama', game);
rama.expressiveness = 1.2;
rama.mix({ karuna: 0.45, bhayanaka: 0.35 });
const player = (game.player = new Player(game, rama));
player.place(150);
game.director = new Director(game);
const cinema = (game.cinema = new Cinema(game, fr));
cinema.setLevel(LEVELS.A);
let movers = null, jasmine = makeJasmine(world.stage, LEVELS.A.jasmine);

/* ───────────── falling and checkpoints ───────────── */
let checkpoint = LEVELS.A.checkpoints[0].x, busy = false;
async function respawn(kind) {
  if (busy) return; busy = true;
  const was = player.control; player.control = false; player.mode = 'dead'; game.falls++;
  if (kind === 'water') { play('splash'); rama.react('bhayanaka', 0.8); }
  else rama.react('bhayanaka', 1);
  await ui.fade(1, 0.35);
  player.place(checkpoint);
  rama.face(1);
  game.director.snap();
  rama.mix({ karuna: 0.3, dhriti: 0.4 });
  await ui.wait(0.25);
  await ui.fade(0, 0.4);
  player.control = was; busy = false;
}
game.splash = () => respawn('water');
game.fell = () => respawn('pit');
function updateCheckpoint() {
  if (player.mode !== 'ground' || (player.support && player.support.kind === 'mover')) return;
  for (const c of game.level.checkpoints) if (player.x >= c.x && c.x > checkpoint) checkpoint = c.x;
}

/* ───────────── hints that come and go with the place ───────────── */
const touch = () => fr.classList.contains('touch');
const K = { jump: () => (touch() ? '⤒' : 'Space'), up: () => (touch() ? '▲' : '▲ / W'), use: () => (touch() ? '▲' : 'E / ▲') };
let usable = null;
function prompts() {
  let p = null; usable = null;
  if (player.control) {
    if (game.level === LEVELS.A && !memoryDone && Math.abs(player.x - LEVELS.A.jasmine.x) < 110 && player.mode === 'ground') { p = `${K.use()}  Remember`; usable = 'jasmine'; }
    else if (player.mode === 'climb') p = player.climbing.top ? `${K.up()} climb  ·  ${K.jump()} leap off` : `${K.jump()} leap`;
    else if (player.mode === 'ground' && player.climbNear(player.x, player.y)) p = `${K.up()}  Climb`;
  }
  ui.setPrompt(p);
}

/* ───────────── the story ───────────── */
let memoryDone = false, ended = false, memChase = null, sita = null;
game.onzone = (z, prev) => {
  if (z && z.name === 'ravine') { music.play('tense', 3); forest.set({ wind: 0.7 }); }
  if (prev && prev.name === 'ravine') { music.play('karuna', 4); forest.set({ wind: 0.3 }); }
};

async function intro() {
  // open on the canopy in the mist, then crane down to him
  const c = world.cam;
  c.follow = null; c.manual = true; c.x = c.tx = 0; c.y = c.ty = -430; c.apply(true);
  await ui.wait(0.3);
  ui.setTitle('The Jasmine Thread', 'Dandaka forest · the morning after she vanished...');
  music.play('karuna', 4);
  await game.director.crane(() => game.director.target(0, true), AUTO ? 0.5 : 5.2);
  game.directing = true;
  ui.setTitle('', '', false);
  const D = game.director;
  // a slow push in on him while he searches the trees
  const inShot = D.shot({ on: rama, zoom: 2.3, dur: 3.6 });
  rama.glance({ x: rama.x - 300, y: rama.y - 140 }, 1.3);
  await ui.wait(1.6);
  rama.glance({ x: rama.x + 400, y: rama.y - 160 }, 1.3);
  await inShot;
  await ui.wait(0.4);
  rama.react('chinta', 0.8);
  await ui.say(rama, 'Rama', 'Sita! Sita, where are you?!', { hold: 1.7 });
  await ui.wait(0.8);
  // let the moment finish, then ease out to the forest; control comes back as the frame opens
  D.wide(4.5);
  await ui.wait(2.4);
  player.control = true; ui.showPad(true);
  game.t0 = game.T;
  ui.setHint(touch() ? 'Hold ◀ ▶ to run · ⤒ to jump, hold it to jump higher' : '◀ ▶ or A D to run · Space to jump, hold it to jump higher');
  world.wait(7).then(() => ui.setHint(''));
  // paint the sunrise half of the forest while this half is played
  world.prebake('fs-sunrise').catch(() => {});
}

async function remember() {
  // the jasmine: kneel, take it, and the forest turns into the day he remembers
  memoryDone = true; player.control = false; ui.setPrompt(null);
  const J = LEVELS.A.jasmine;
  player.mode = 'script';
  rama.face(1);
  const D = game.director;
  D.shot({ on: () => ({ x: rama.x + 30, y: rama.y - 95 }), zoom: 2.6, dur: 3.2 });
  await walkRama(J.x - 52, 180);
  rama.pose('kneel'); await ui.wait(0.45);
  jasmine.remove();
  rama.hold('jasmine', { hand: 0 });
  play('pick');
  await ui.wait(0.4);
  rama.pose('stand'); await ui.wait(0.3);
  const flowerShot = D.shot({ on: rama, zoom: 2.9, dur: 2.6 });
  rama.mix({ karuna: 0.5, smriti: 0.7 });
  rama.lookAt(rama.x + 20, rama.y - 120);
  await flowerShot;
  await ui.wait(1.4);
  rama.lookAhead();
  // the light changes first, then she is there
  play('magic'); music.play('memory', 2.5);
  forest.set({ wind: 0.1, birds: 1 });
  cinema.memory(0.6, 2.5);
  lightingMood(world, 'fs-memory', { duration: 2.8 });
  world.place.life.push({ type: 'petals', count: 36, colors: ['#fffdf2', '#fff0c8', '#f6d0a0'] });
  cinema.light = 1.6;
  gsap.to(cinema, { mistK: 0.25, duration: 3 });
  // the memory opens up around him: pull back enough to see her arrive
  const openShot = D.shot({ on: () => ({ x: (rama.x + 3500) / 2, y: rama.headPos.y + 10 }), zoom: 1.25, dur: 4 });
  await ui.wait(1.8);
  sita = world.cast('sita', { character: 'pt-sita', x: 3500, scale: 0.7 });
  paint(world, sita, 'sita', game);
  sita.face(-1); sita.mix({ hasya: 0.8 });
  world.fadeFigure(sita, 0, 0.86, 1.4);
  await openShot;
  await ui.wait(0.6);
  await D.shot({ on: sita, zoom: 2.6, dur: 3.2 });
  await ui.wait(0.3);
  sita.react('hasya', 1);
  await ui.say(sita, 'Sita', 'Catch me if you can, Raghava! Or is that bow slowing you down?', { hold: 1.4 });
  // across to him, slowly, as the smile reaches his face
  const smile = D.shot({ on: rama, zoom: 2.6, dur: 3 });
  await ui.wait(1);
  rama.mix({ hasya: 0.7, smriti: 0.5 });
  await smile;
  await ui.wait(1.3);
  D.wide(4);
  await ui.wait(1.6);
  // she runs, and you run after her: the memory is played, not watched
  player.mode = 'ground'; player.control = true;
  memChase = (async () => {
    sita.face(1);
    await sita.walkTo(3592, { speed: 250 });
    await sita.jump({ height: 80, distance: 150 });
    await sita.walkTo(3836, { speed: 220 });
    sita.face(-1); sita.mix({ hasya: 0.6, shringara: 0.4 });
  })();
}
async function farewell() {
  player.control = false; ui.showPad(false); // he may still be in the air: let him land first
  await memChase;
  const D = game.director;
  const two = D.shot({ on: () => [rama, sita], zoom: 1.7, dur: 3.5 });
  await walkRama(3738, 160);
  rama.face(1);
  sita.hold('flower');
  sita.pose('give');
  await two;
  await ui.wait(0.6);
  await D.shot({ on: sita, zoom: 3.0, dur: 3.2 });
  await ui.wait(0.3);
  await ui.say(sita, 'Sita', 'Hide in any forest in the world, and I\'d still know your footsteps by heart.', { hold: 1.9 });
  const answer = D.shot({ on: rama, zoom: 3.0, dur: 3.2 });
  await ui.wait(0.8);
  rama.mix({ shringara: 0.6, hasya: 0.4 });
  await answer;
  await ui.wait(1.8);
  // she is gone
  play('whoosh');
  world.fadeFigure(sita, null, 0, 1.3);
  world.place.life.push({ type: 'petals', count: 60, colors: ['#fffdf2', '#ffe8c0'] });
  rama.mix({ karuna: 0.9, smriti: 0.4 });
  // she is gone, and the frame slowly opens until he is small and alone in the forest
  await ui.wait(1.2);
  const alone = D.shot({ on: rama, zoom: 1, dur: 5.5 });
  await ui.wait(2.2);
  rama.pose('stand');
  await ui.say(rama, 'Rama', 'Wait... don\'t go. Not again.', { hold: 1.7 });
  await alone;
  await ui.wait(1);
  // a close-up hides the turn: the second half of the forest is already painted, so nothing loads
  music.play(null, 2);
  D.unzoom(); D.suspended = true; game.cutting = true;
  await world.cut('closeup', {
    on: rama, place: 'fs-sunrise', hold: 6,
    then: () => {
      world.remove('sita'); sita = null;
      game.level = LEVELS.B; checkpoint = LEVELS.B.checkpoints[0].x;
      lightingMood(world, 'none', { duration: 0, world: false });
      cinema.memory(0, 0.01);
      world.setTime(6.15);
      cinema.setLevel(LEVELS.B); cinema.light = 0; cinema.mistK = 1;
      movers = makeMovers(world.stage, LEVELS.B);
      stepMovers(LEVELS.B, game.T, 0);
      player.place(230); rama.face(1);
      rama.mix({ karuna: 0.35, dhriti: 0.6 });
      game.director.reset(); game.director.snap();
      world.dropPrebaked();
    },
  });
  D.suspended = false; game.cutting = false;
  // the sun comes up with his resolve: the one light change of the slice
  world.setTime(7.6, { over: 9 });
  const resolve = D.shot({ on: rama, zoom: 2.8, dur: 4.5 });
  gsap.to(cinema, { light: 1, duration: 8, ease: 'sine.inOut' });
  forest.set({ wind: 0.3, birds: 1 });
  music.play('hope', 3);
  await ui.wait(2.6);
  rama.react('veera', 0.7);
  await resolve;
  await ui.say(rama, 'Rama', 'However far, whatever it takes... I will find you.', { hold: 1.7 });
  rama.mix({ veera: 0.45, dhriti: 0.5, karuna: 0.2 });
  await ui.wait(1.2);
  D.wide(4.5);
  await ui.wait(2.4);
  player.mode = 'ground'; player.control = true; ui.showPad(true);
}
async function finale() {
  ended = true; player.control = false; player.mode = 'script'; ui.showPad(false); ui.setPrompt(null);
  await walkRama(3150, 150);
  rama.turnTo(90, 1);
  world.place.life.push({ type: 'birds', count: 9, color: 'rgba(30,24,24,.75)' });
  music.play('vow', 3);
  rama.mix({ veera: 0.6, karuna: 0.3 });
  const D = game.director;
  await ui.wait(0.5);
  await D.shot({ on: rama, zoom: 2.7, dur: 3.8 });
  await ui.wait(0.6);
  await ui.say(rama, 'Rama', 'Hold on, Sita. Past every river, over every mountain... I\'m coming for you!', { hold: 2.1 });
  await ui.wait(1.2);
  rama.angleMode = 'auto';
  // and the camera lets go of him, out to the whole valley he has to cross
  await D.wide(6.5);
  await ui.wait(1.2);
  const secs = Math.round(game.T - game.t0);
  ui.endEl.innerHTML = `<div class="card"><div class="k">Ramayana Quest · end of chapter one</div><h1>The Jasmine Thread</h1><p>And so, the journey south begins...</p><div class="stats">${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')} · ${game.falls} ${game.falls === 1 ? 'fall' : 'falls'}</div><button id="again">Play again</button></div>`;
  ui.endEl.classList.add('on');
  document.getElementById('again').onclick = () => location.reload();
  window.__done = { secs, falls: game.falls };
}
function walkRama(x, speed = 170) {
  // scripted walking still goes through the player's body, so the feet stay on logs and slopes
  return new Promise((res) => { game.scriptWalk = { x, speed, res }; if (player.mode !== 'air') player.mode = 'ground'; });
}

/* ───────────── the loop ───────────── */
const I = ui.input;
const bot = AUTO ? makeBot() : null;
frame.add({ name: 'game', fixed: true, update(dt) {
  if (game.paused) return;
  game.T += dt;
  if (game.level.movers) stepMovers(game.level, game.T, dt);
  const input = bot ? bot(I) : I;
  if (game.scriptWalk) {
    const s = game.scriptWalk, d = s.x - player.x;
    if (Math.abs(d) < 6 && player.mode !== 'air') { game.scriptWalk = null; player.vx = 0; player.mode = 'script'; s.res(); }
    else { player.control = true; player.step(dt, Math.abs(d) < 6 ? {} : { left: d < 0, right: d > 0 }); player.control = false; player.vx = Math.sign(d) * Math.min(Math.abs(player.vx), s.speed); }
  } else player.step(dt, input);
  if (player.control && input.usePressed && usable === 'jasmine') remember();
  if (memoryDone && sita && player.control && player.x > 3726) farewell();
  if (game.level === LEVELS.B && !ended && player.control && player.x >= LEVELS.B.end.x) finale();
  updateCheckpoint();
  ui.consume();
} });
// order inside a frame: Rama and the camera, the painted world, the characters, the glass on top
frame.remove(world.stage._sys);
frame.add({ name: 'pre', update(dt) {
  player.draw(dt);
  if (game.craning) game.craning.update(dt); else if (game.directing) game.director.update(dt);
  jasmine && jasmine.g.isConnected && jasmine.update(game.T);
  const w = game.level.water, near = w ? Math.max(0, 1 - Math.max(0, Math.max(w.x0 - player.x, player.x - w.x1)) / 700) : 0;
  forest.set({ river: near });
  prompts();
} });
frame.add({ name: 'world', update(dt) { world.frame(dt); } });
frame.add(world.stage._sys);
frame.add({ name: 'post', update(dt) { game.director.applyView(); cinema.update(dt, game.T); if (DEBUG) hud(); } });
window.painted = painted;

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!document.hidden) frame.tick(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
if (DEBUG) { ui.hud.style.display = 'block'; showProfiler && Q.has('profiler') && showProfiler({ corner: 'top-right' }); }
function hud() { const s = frame.stats; ui.hud.textContent = `${s.fps.toFixed(0)} fps  ${s.frameMs.toFixed(1)} ms  p95 ${s.p95Ms.toFixed(1)}\nx ${player.x.toFixed(0)} y ${player.y.toFixed(0)} ${player.mode}  look ${world.look}  q ${quality.level || ''}`; }
addEventListener('visibilitychange', () => { last = performance.now(); });

/* ───────────── start ───────────── */
function begin() {
  if (game.started) return; game.started = true;
  // phones: go full screen and hold landscape where the browser allows it (Android); elsewhere the
  // frame is turned sideways by fit() until the phone is
  if (coarse && !AUTO) {
    const d = document.documentElement, fs = d.requestFullscreen || d.webkitRequestFullscreen;
    try {
      const p = fs && fs.call(d, { navigationUI: 'hide' });
      Promise.resolve(p).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {});
    } catch (e) { /* not allowed here */ }
  }
  sfx.unlock(); forest.start(); forest.set({ wind: 0.35, birds: 0.25 });
  ui.startEl.style.opacity = '0'; ui.startEl.style.pointerEvents = 'none';
  setTimeout(() => ui.startEl.remove(), 1300);
  intro();
}
document.getElementById('go').onclick = begin;
addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && ui.startEl.isConnected && ui.startEl.style.opacity !== '0') begin(); });
{ const c = world.cam; c.follow = null; c.manual = true; c.x = c.tx = 0; c.y = c.ty = -430; c.apply(true); }
if (AUTO) setTimeout(begin, 300);
// ?poster=key | memory | mist — a still, staged with the game's own world and cast, for marketing images
const POSTER = Q.get('poster');
if (POSTER) setTimeout(() => poster(POSTER), 300);
async function poster(name) {
  game.started = true; ui.startEl.remove(); player.control = false; player.mode = 'script';
  game.directing = true;
  const D = game.director;
  if (name === 'key' || name === 'vow') {
    world.setPlace('fs-sunrise');
    game.level = LEVELS.B;
    cinema.setLevel(LEVELS.B); cinema.light = 1; cinema.mistK = 0.6;
    movers = makeMovers(world.stage, LEVELS.B); stepMovers(LEVELS.B, game.T, 0);
    world.setTime(name === 'key' ? 6.55 : 7.2);
    player.place(name === 'key' ? 3170 : 3150);
    rama.setAngle(name === 'key' ? 180 : 45);
    rama.mix({ veera: 0.6, dhriti: 0.5, karuna: 0.25 });
    rama.lookAt(rama.x + 400, rama.y - 260);
    world.place.life.push({ type: 'birds', count: 9, color: 'rgba(30,24,24,.75)' });
    world.place.life.push({ type: 'petals', count: 26, colors: ['#fffdf2', '#fff0c8'] });
    D.reset(); D.snap();
    if (name === 'key') D.shot({ on: () => ({ x: rama.x + 230, y: rama.headPos.y + 10 }), zoom: 1.45, dur: 0.01 });
    else D.shot({ on: () => ({ x: rama.x + 150, y: rama.headPos.y + 40 }), zoom: 2.6, dur: 0.01 });
  } else if (name === 'memory') {
    player.place(3738); rama.face(1);
    memoryDone = true; jasmine.remove();
    lightingMood(world, 'fs-memory', { duration: 0.01 });
    cinema.memory(0.6, 0.01); cinema.light = 1.6; cinema.mistK = 0.3;
    world.place.life.push({ type: 'petals', count: 60, colors: ['#fffdf2', '#fff0c8', '#f6d0a0'] });
    sita = world.cast('sita', { character: 'pt-sita', x: 3836, scale: 0.7 });
    paint(world, sita, 'sita', game);
    sita.face(-1); sita.hold('flower'); sita.pose('give'); sita.mix({ hasya: 0.5, shringara: 0.6 });
    rama.mix({ shringara: 0.6, hasya: 0.4 });
    D.reset(); D.snap();
    D.shot({ on: () => [rama, sita], zoom: 2.5, dur: 0.01 });
  } else if (name === 'mist') {
    player.place(260); rama.face(1);
    rama.mix({ bhayanaka: 0.5, karuna: 0.5, chinta: 0.6 });
    rama.lookAt(rama.x + 300, rama.y - 180);
    D.reset(); D.snap();
    D.shot({ on: () => ({ x: rama.x + 160, y: rama.headPos.y + 30 }), zoom: 2.1, dur: 0.01 });
  }
  await ui.wait(3);
  window.__posed = true;
}
window.game = game; window.Bhava = Bhava; window.setCamTop = setCamTop;

/* ───────────── a self-playing test (?auto): proves the level can be finished ───────────── */
function makeBot() {
  const out = { left: false, right: false, up: false, down: false, jump: false, jumpPressed: false, usePressed: false };
  let holdJump = 0, waitT = 0;
  return () => {
    for (const k in out) out[k] = false;
    const P = player, L = game.level, x = P.x, y = P.y;
    if (!P.control) return out;
    if (usable === 'jasmine') { out.usePressed = true; return out; }
    const landing = (dx, t) => {
      const lx = x + dx;
      for (const m of L.movers || []) { const mx = m.c + Math.sin(((game.T + t) / m.period) * Math.PI * 2 + m.phase) * m.amp; if (Math.abs(lx - mx) < m.w / 2 - 14) return true; }
      const fl = P.floorAt(lx, y - 140, y - 140); const w = P.water(lx);
      return !(w && fl.kind === 'terrain') && fl.y < 900;
    };
    if (P.mode === 'climb') {
      const c = P.climbing;
      if (c.top) { out.up = true; return out; }
      // a vine over the ravine: climb a little, then leap right
      if (y > 200) { out.up = true; return out; }
      out.right = true; out.jumpPressed = true; out.jump = true; holdJump = 0.4; return out;
    }
    if (holdJump > 0) { holdJump -= 1 / 60; out.jump = true; out.right = true; return out; }
    if (P.mode !== 'ground') { out.right = true; out.jump = true; return out; }
    // a climb with a top here: go up
    const c = P.climbNear(x, y);
    if (c && c.top && y > c.y0 + 100) { out.up = true; return out; }
    // a climb just ahead with a top: walk to it
    for (const cl of L.climbs) if (cl.top && cl.x > x && cl.x - x < 60 && Math.abs(y - (cl.y1 + 6)) < 30) { out.right = true; return out; }
    // what is ahead?
    const ahead = 46, fl = P.floorAt(x + ahead, y - TUNE.step), w = P.water(x + ahead);
    const safeDrop = fl.y - y < 260 && !(w && fl.kind === 'terrain') && fl.y < 700;
    const gap = (fl.y - y > 40 && !safeDrop) || (w && fl.kind === 'terrain') || (P.support && P.support.kind === 'mover' && !(x + ahead < P.support.ref.x + P.support.ref.w / 2));
    const wall = P.wallBetween(x, x + ahead, y) != null;
    // a vine across a gap: run at it and jump from the very end
    const vine = L.climbs.find((cl) => cl.swing && cl.x > x && cl.x - x < 240);
    if (vine && gap) { out.right = true; out.jumpPressed = true; out.jump = true; holdJump = 0.4; return out; }
    if (gap || wall) {
      if (wall && P.climbNear(x + 30, y)) { out.right = true; return out; }
      if (gap && !landing(150, 0.6) && !landing(110, 0.5)) { waitT += 1 / 60; if (P.support && P.support.kind === 'mover') { out.right = x < P.support.ref.x + P.support.ref.w / 2 - 30; } return out; }
      out.right = true; out.jumpPressed = true; out.jump = true; holdJump = 0.35; return out;
    }
    out.right = true; return out;
  };
}

// a game, not a page: double-tap and pinch must not zoom the browser (iOS Safari ignores user-scalable=no)
{
  const stop = (e) => e.preventDefault();
  for (const t of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(t, stop, { passive: false });
  let lastTap = 0;
  document.addEventListener('touchend', (e) => { const now = performance.now(); if (now - lastTap < 350 && !e.target.closest('button')) e.preventDefault(); lastTap = now; }, { passive: false });
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
}
