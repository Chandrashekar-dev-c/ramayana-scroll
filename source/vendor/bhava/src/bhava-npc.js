/*!
 * Bhava NPCs: daily routines for background characters, groups that move together, and sleep for
 * anyone far from the camera so a big living world stays cheap.
 *
 *   const seller = npc(vendor, [
 *     { walkTo: 300 }, { feel: 'hasya' }, { say: ['Mangoes!', 'Sweet mangoes!'] },
 *     { wait: [2, 4] }, { pose: 'sit' }, { wait: 6 }, { standUp: true }, { walkTo: 520 },
 *   ], { loop: true });
 *   seller.pause(); seller.resume(); seller.stop();
 *   await seller.interrupt(async (f) => { f.face(-1); await f.say('Namaste!'); });   // then back to work
 *
 *   const sages = group(stage, [a, b, c], { formation: 'file', spacing: 60 });
 *   await sages.walkTo(900);          // the leader walks, the rest keep their places
 *   sages.follow(rama, { gap: 120 });  // trail someone; sages.unfollow()
 *
 *   npcs(stage).sleepBeyond = 900;    // stage units past the view's edge: further away, they sleep
 *
 * Routine steps (one key each, plus options):
 *   walkTo: x (speed)   wait: s | [min, max]   feel: name (intensity)   say: text | [texts] (hold)
 *   pose: name   standUp: true   face: 1 | -1   act: 'wave' (args)   lookAt: character | null
 *   until: () => bool   do: async (fig) => {}   pick: [step, step, ...] (one at random)
 *
 * Sleeping NPCs leave the stage's draw loop and hide; their walks still move them (one number tween),
 * and their routine still runs, so the world is where it should be when the camera comes back.
 * Speech is skipped while asleep (nobody can hear it).
 */
import { hooks } from './bhava-addons.js';

const rnd = (v) => (Array.isArray(v) ? v[0] + Math.random() * (v[1] - v[0]) : v);

/** The NPC manager for a stage: sleep and wake by distance from the view, and timers on stage time. */
class NPCs {
  constructor(stage) {
    this.stage = stage; this.list = new Set(); this.sleepers = new Set(); this.sleepBeyond = 900; this.checkEvery = 0.25;
    this._acc = 0; this._t = 0; this._timers = [];
    this._off = stage.on('tick', ({ dt }) => this._tick(dt));
  }
  /** resolves after s seconds of stage time (pauses with the stage, follows your own loop) */
  wait(s) { return new Promise((r) => this._timers.push({ at: this._t + s, r })); }
  _tick(dt) {
    this._t += dt;
    if (this._timers.length) { const due = this._timers.filter((x) => x.at <= this._t); if (due.length) { this._timers = this._timers.filter((x) => x.at > this._t); due.forEach((x) => x.r()); } }
    for (const n of this.list) n._tick?.(dt);
    if ((this._acc += dt) < this.checkEvery) return;
    this._acc = 0;
    const V = this.stage.view, x0 = V.x - this.sleepBeyond, x1 = V.x + V.w + this.sleepBeyond;
    for (const f of this.sleepers) {
      const far = f.x < x0 || f.x > x1;
      if (far && !f._asleep) sleep(f); else if (!far && f._asleep) wake(f);
    }
  }
  get stats() { let asleep = 0; for (const f of this.sleepers) if (f._asleep) asleep++; return { npcs: this.sleepers.size, asleep, awake: this.sleepers.size - asleep }; }
  /** let a character sleep when far away (npc() and group() do this for you) */
  manage(f) { this.sleepers.add(f); return this; }
  release(f) { this.sleepers.delete(f); if (f._asleep) wake(f); return this; }
  destroy() { this._off?.(); for (const n of [...this.list]) n.stop(); this.stage._npcs = null; }
}
/** the NPC manager of a stage (made on first use) */
export function npcs(stage) { return stage._npcs || (stage._npcs = new NPCs(stage)); }

function sleep(f) {
  const st = f.stage; f._asleep = true;
  st.actors = st.actors.filter((a) => a !== f);
  f.root.style.display = 'none'; if (f.shadowEl) f.shadowEl.style.display = 'none';
  f.hush?.();
}
function wake(f) {
  const st = f.stage; f._asleep = false;
  if (!st.actors.includes(f)) st.actors.push(f);
  f.root.style.display = ''; if (f.shadowEl) f.shadowEl.style.display = '';
  f.offscreen = true; // drawn on the next frame
}

let hooked = false;
function hookOnce() {
  if (hooked) return; hooked = true;
  hooks.on('figure:destroy', (f) => { if (f._npc) f._npc.stop(); f.stage._npcs?.sleepers.delete(f); });
  hooks.on('stage:destroy', (st) => st._npcs?.destroy());
}

export class NPC {
  constructor(fig, steps = [], { loop = true, name, start = true } = {}) {
    hookOnce();
    this.fig = fig; this.steps = steps; this.loop = loop; this.name = name || fig.name || 'npc';
    this.i = 0; this.running = false; this.paused = false; this._gen = 0;
    this.mgr = npcs(fig.stage); this.mgr.list.add(this); this.mgr.manage(fig);
    fig._npc = this;
    if (start) this.start();
  }
  get asleep() { return !!this.fig._asleep; }
  start() { if (this.running) return this; this.running = true; this._loop(++this._gen); return this; }
  stop() { this.running = false; this._gen++; this.mgr.list.delete(this); this.mgr.release(this.fig); this.fig._npc = null; return this; }
  pause() { this.paused = true; return this; }
  resume() { this.paused = false; this._kick?.(); return this; }
  /** step out of the routine for a moment (the player talks to them), then carry on where they were */
  async interrupt(fn) {
    this.paused = true; const g = ++this._gen;
    if (this.fig._asleep) wake(this.fig);
    try { await fn(this.fig, this); } finally {
      if (this._gen === g && this.running) { this.paused = false; this._loop(++this._gen); }
    }
  }
  async _loop(g) {
    const f = this.fig;
    while (this.running && this._gen === g) {
      if (this.paused) { await new Promise((r) => (this._kick = r)); this._kick = null; continue; }
      if (this.i >= this.steps.length) { if (!this.loop) { this.running = false; return; } this.i = 0; }
      if (!this.steps.length) return;
      const step = this.steps[this.i];
      try { await this._do(step, f); } catch (e) { console.warn('Bhava NPC step failed', step, e); }
      if (this._gen !== g) return;
      this.i++;
    }
  }
  async _do(s, f) {
    if (s.pick) return this._do(s.pick[Math.floor(Math.random() * s.pick.length)], f);
    if (s.walkTo != null) return f.walkTo(typeof s.walkTo === 'function' ? s.walkTo(f) : rnd(s.walkTo), { speed: s.speed ?? 120 });
    if (s.wait != null) return this.mgr.wait(rnd(s.wait));
    if (s.feel) return void f.feel(s.feel, s.intensity ?? 0.8);
    if (s.say != null) { if (f._asleep) return this.mgr.wait(1.5); const t = Array.isArray(s.say) ? s.say[Math.floor(Math.random() * s.say.length)] : s.say; return f.say(t, { hold: s.hold }); }
    if (s.pose) return f.pose?.(s.pose, { duration: s.duration ?? 0.45 });
    if (s.standUp) return f.standUp ? f.standUp() : f.pose?.('stand');
    if (s.face) return void f.face(s.face);
    if (s.lookAt !== undefined) { const o = s.lookAt; if (!o) f.lookAt(null); else f.watchChar ? f.watchChar(o) : f.lookAt(o.x, o.y - 200); return; }
    if (s.act) return f[s.act]?.(...(s.args || []));
    if (s.until) { while (!s.until(f)) await this.mgr.wait(0.2); return; }
    if (s.do) return s.do(f, this);
  }
  _tick() {}
}
/** give a character a routine: npc(fig, steps, { loop }) */
export function npc(fig, steps, opts) { return new NPC(fig, steps, opts); }

/* ───────────── groups ───────────── */
const FORMATIONS = {
  line: (i, n, s) => [(i - (n - 1) / 2) * s, 0],          // side by side
  file: (i, n, s) => [-i * s, 0],                           // one behind the other (in walking direction)
  cluster: (i, n, s) => [((i * 7) % 5 - 2) * s * 0.45, 0],  // loose, uneven bunch
};

export class Group {
  constructor(stage, members = [], { formation = 'line', spacing = 70, leader } = {}) {
    hookOnce();
    this.stage = stage; this.members = [...members]; this.formation = formation; this.spacing = spacing;
    this.leader = leader || this.members[0];
    this._follow = null; this.mgr = npcs(stage); this.mgr.list.add(this);
    this.members.forEach((m) => this.mgr.manage(m));
  }
  add(f) { this.members.push(f); this.mgr.manage(f); if (!this.leader) this.leader = f; return this; }
  remove(f) { this.members = this.members.filter((m) => m !== f); if (this.leader === f) this.leader = this.members[0]; return this; }
  /** where member i stands when the group is at x, walking in direction dir */
  slot(i, x, dir = 1) {
    const others = this.members.filter((m) => m !== this.leader), j = others.indexOf(this.members[i]);
    if (this.members[i] === this.leader) return x;
    const [dx] = (FORMATIONS[this.formation] || FORMATIONS.line)(j + 1, others.length + 1, this.spacing);
    return x + (this.formation === 'line' || this.formation === 'cluster' ? dx : dx * dir);
  }
  /** everyone walks to x, keeping their places; the leader first, the others a beat later */
  walkTo(x, { speed = 130, stagger = 0.15 } = {}) {
    const dir = Math.sign(x - (this.leader?.x ?? x)) || 1;
    return Promise.all(this.members.map(async (m, i) => {
      const k = m === this.leader ? 0 : i;
      if (k) await this.mgr.wait(k * stagger);
      return m.walkTo(this.slot(i, x, dir), { speed: speed * (1 + ((i * 37) % 7 - 3) * 0.01) });
    }));
  }
  /** keep within gap of someone (a character or anything with x); called again it changes target */
  follow(target, { gap = 120, speed = 140 } = {}) { this._follow = { target, gap, speed }; return this; }
  unfollow() { this._follow = null; return this; }
  _tick() {
    const F = this._follow; if (!F) return;
    const tx = F.target.x, L = this.leader; if (!L || L._ch?.move) return;
    const d = tx - L.x;
    if (Math.abs(d) > F.gap * 1.6) this.walkTo(tx - Math.sign(d) * F.gap, { speed: F.speed });
  }
  feel(name, intensity = 0.8) { this.members.forEach((m, i) => setTimeout(() => m.feel(name, intensity), i * 90)); return this; }
  face(dir) { this.members.forEach((m) => m.face(dir)); return this; }
  /** one member says it (a random one unless who is given) */
  say(text, { who } = {}) { const m = who || this.members[Math.floor(Math.random() * this.members.length)]; return m?.say(text); }
  each(fn) { this.members.forEach(fn); return this; }
  stop() { this.mgr.list.delete(this); this._follow = null; this.members.forEach((m) => this.mgr.release(m)); }
}
/** group(stage, members, { formation: 'line' | 'file' | 'cluster', spacing, leader }) */
export function group(stage, members, opts) { return new Group(stage, members, opts); }
