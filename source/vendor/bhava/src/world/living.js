// Bhava World: residents. A place can bring its own people and animals, and they live there on their
// own: routines (bhava-npc), wandering and shy animals (bhava-animals), birds that take off when
// someone walks up and land again later, flyers that cross the sky now and then, people who greet
// the cast as it passes, and happenings on a timer (flower rain, radiance... from bhava-story).
//
//   definePlace('my-village', { ..., residents: [
//     { who: 'villager', x: 0.3, routine: [{ say: ['Mangoes!'] }, { wait: [3, 6] }], greet: 'Namaste!' },
//     { who: 'child', x: 0.4, routine: [{ walkTo: [0.3, 0.6], speed: 200 }, { wait: 1 }] },
//     { animal: 'deer', x: 0.7, wander: [0.6, 0.9], shy: 220 },       // grazes, strolls, flees from the cast
//     { animal: 'crow', x: 0.2, flock: 3, shy: 160 },                  // pecks; flies off; comes back
//     { animal: 'jatayu', flyover: [25, 45] },                          // crosses the sky every 25-45 s
//   ], happenings: [{ every: [20, 35], divine: 'flowerRain', duration: 5 }] });
//
//   world.living.residents   // [{ spec, fig | animal, npc }]
//   world.setPlace('my-village', { residents: false })   // the place without them
//   defineResident('villager', { body: 'stout', palette: {...}, parts: {...} })   // your own people
//
// All x values are fractions of the place's length, like items. Walk targets in a routine are too.
// Residents are not the cast: clearCast() leaves them, and scenes play among them.
import { hooks } from '../bhava-addons.js';

/** Background people, written like CHARACTERS entries. */
export const RESIDENT_LOOKS = {
  villager: {
    name: 'Villager', body: 'stout',
    palette: { skin: '#c98d62', skinShade: '#a8714a', hair: '#1a1418', lower: '#efe4c8', lowerTrim: '#b8643a', drape: '#e0a040', drapeTrim: '#b8643a' },
    parts: { hairBack: 'short', hairFront: 'receding', headwear: 'turban', facialHair: 'moustache', upper: 'bare', lower: 'dhoti', drape: 'shawl' },
    jewellery: ['earrings'], personality: { expressiveness: 1.1, tempo: 1, energy: 0.9, mood: 'hasya', moodIntensity: 0.35 },
  },
  vendor: {
    name: 'Vendor', body: 'heroine',
    palette: { skin: '#b97a52', skinShade: '#9a6040', lower: '#2f8a6e', lowerTrim: '#f2c14e', upper: '#e07a35', upperTrim: '#2f8a6e', drape: '#2f8a6e', drapeTrim: '#f2c14e' },
    parts: { hairBack: 'bun', hairFront: 'parted', faceMark: 'bindi', upper: 'blouse', lower: 'saree', drape: 'pallu' },
    jewellery: ['necklace', 'bangles', 'earrings', 'nosering'], personality: { expressiveness: 1.2, tempo: 1.05, energy: 1, mood: 'hasya', moodIntensity: 0.4 },
  },
  shopper: {
    name: 'Shopper', body: 'heroine',
    palette: { skin: '#e0a87e', skinShade: '#c48a62', lower: '#7a4ab0', lowerTrim: '#f2c14e', upper: '#f2c14e', upperTrim: '#7a4ab0', drape: '#7a4ab0', drapeTrim: '#f2c14e' },
    parts: { hairBack: 'braid', hairFront: 'parted', faceMark: 'bindi', upper: 'blouse', lower: 'saree', drape: 'pallu' },
    jewellery: ['bangles', 'earrings', 'anklets'], personality: { expressiveness: 1, tempo: 0.95, energy: 0.85, mood: 'shanta', moodIntensity: 0.4 },
  },
  child: {
    name: 'Child', body: 'child',
    palette: { skin: '#c98d62', skinShade: '#a8714a', hair: '#1a1418', lower: '#e8473a', lowerTrim: '#f2c14e', upper: '#f2e0c0' },
    parts: { hairBack: 'short', hairFront: 'fringe', upper: 'shirt', lower: 'shorts' },
    jewellery: [], personality: { expressiveness: 1.4, tempo: 1.35, energy: 1.4, mood: 'hasya', moodIntensity: 0.5 },
  },
  elder: {
    name: 'Elder', body: 'elder',
    palette: { skin: '#b97a52', skinShade: '#9a6040', hair: '#efeae2', lower: '#efe4c8', lowerTrim: '#8a6a3a', drape: '#d8c8a8', drapeTrim: '#8a6a3a' },
    parts: { hairBack: 'short', hairFront: 'receding', facialHair: 'beard', faceMark: 'tripundra', upper: 'bare', lower: 'dhoti', drape: 'shawl' },
    jewellery: ['beads'], personality: { expressiveness: 0.7, tempo: 0.7, energy: 0.5, mood: 'shanta', moodIntensity: 0.6 },
  },
  deva: {
    name: 'Deva', body: 'hero',
    palette: { skin: '#f0c89a', skinShade: '#d8a878', lower: '#f6e6b0', lowerTrim: '#e8b84a', drape: '#f2a0b8', drapeTrim: '#e8b84a', metal: '#e8b84a' },
    parts: { hairBack: 'shoulder', hairFront: 'parted', headwear: 'mukuta', faceMark: 'vaishnava', upper: 'bare', lower: 'dhoti', drape: 'angavastram' },
    jewellery: ['necklace', 'sacredThread', 'armlets', 'bangles', 'earrings'], personality: { expressiveness: 0.7, tempo: 0.8, energy: 0.6, mood: 'shanta', moodIntensity: 0.6 },
  },
  apsara: {
    name: 'Apsara', body: 'heroine',
    palette: { skin: '#f0c49a', skinShade: '#d8a478', lower: '#f6b0c8', lowerTrim: '#e8b84a', upper: '#e8b84a', upperTrim: '#f6b0c8', drape: '#c8a8f0', drapeTrim: '#e8b84a' },
    parts: { hairBack: 'long', hairFront: 'parted', headwear: 'tiara', faceMark: 'bindi', upper: 'blouse', lower: 'saree', drape: 'pallu' },
    jewellery: ['necklace', 'bangles', 'earrings', 'anklets'], personality: { expressiveness: 1.1, tempo: 0.9, energy: 0.8, mood: 'shringara', moodIntensity: 0.4 },
  },
  rishi: {
    name: 'Rishi', body: 'elder',
    palette: { skin: '#c98d62', skinShade: '#a8714a', hair: '#efeae2', lower: '#e8b0a0', lowerTrim: '#9c3c16', drape: '#f0e0c0', drapeTrim: '#c8a050' },
    parts: { hairBack: 'long', hairFront: 'receding', headwear: 'jata', facialHair: 'longbeard', faceMark: 'tripundra', upper: 'bare', lower: 'robe', drape: 'shawl' },
    jewellery: ['beads'], personality: { expressiveness: 0.5, tempo: 0.6, energy: 0.4, mood: 'shanta', moodIntensity: 0.8 },
  },
};
export function defineResident(id, spec) { RESIDENT_LOOKS[id] = spec; return spec; }

const rnd = (v) => (Array.isArray(v) ? v[0] + Math.random() * (v[1] - v[0]) : v);

export class Living {
  constructor(world) {
    this.world = world; this._talkUntil = 0; this.residents = []; this.figs = []; this._t = 0; this._acc = 0; this._timers = [];
  }
  get BH() { return this.world.BH; }
  /** the cast's figures (the people the player follows), not residents */
  _cast() { return this.world.figs ? Object.values(this.world.figs) : []; }
  _wait(s) { return new Promise((r) => this._timers.push({ at: this._t + s, r })); }

  /** bring in the place's residents (setPlace calls this) */
  populate(place = this.world.place) {
    this.clear();
    const list = place.residents || [];
    for (const spec of list) { try { this._spawn(spec); } catch (e) { console.warn('Bhava World: resident failed', spec, e); } }
    for (const h of place.happenings || []) this._happen(h, this._gen);
    if (hooks.has['world:residents']) hooks.emit('world:residents', this.world, this.residents);
    return this;
  }
  clear() {
    this._gen = (this._gen || 0) + 1;
    for (const r of this.residents) {
      try { r.npc && r.npc.stop(); } catch (e) { /* gone */ }
      try { r.halo && r.halo.remove(); } catch (e) { /* gone */ }
      try { (r.fig || r.animal) && (r.fig || r.animal).destroy(); } catch (e) { /* gone */ }
      for (const a of r.flock || []) { try { a.destroy(); } catch (e) { /* gone */ } }
    }
    this.residents = []; this.figs = []; this._timers.forEach((t) => t.r()); this._timers = [];
  }

  _spawn(spec) {
    const w = this.world, BH = this.BH, X = (f) => w.X(f);
    if (spec.who) {
      const look = typeof spec.who === 'string' ? (RESIDENT_LOOKS[spec.who] || spec.who) : spec.who;
      const x = X(spec.x ?? 0.5), f = new BH.Figure(w.stage, look, { x, scale: (spec.scale ?? 0.92) * w.SC });
      f.y = w.groundAt(x); f.angleMode = 'auto';
      if (spec.face) f.face(spec.face);
      Object.assign(f, { _resident: true, wet: 0, snow: 0, cold: 0, heat: 0, breathT: Math.random() * 2, dripT: 0, sweatT: Math.random() * 2 });
      if (spec.feel) f.feel(spec.feel, spec.intensity ?? 0.6);
      if (spec.pose) f.pose?.(spec.pose, { duration: 0.01 });
      const r = { spec, fig: f, greetAt: -99 };
      if (spec.halo && BH.divine) r.halo = BH.divine(w.stage, 'halo', { on: f, size: spec.halo === true ? 70 : spec.halo });
      if (spec.routine && BH.npc) r.npc = BH.npc(f, spec.routine.map((s) => this._step(s)), { loop: spec.loop !== false, name: spec.name || look.name });
      this.figs.push(f); this.residents.push(r);
      return r;
    }
    if (spec.animal) {
      if (spec.flyover) { const r = { spec, flyer: true }; this.residents.push(r); this._flyover(r, this._gen); return r; }
      const n = spec.flock || 1, out = [];
      for (let i = 0; i < n; i++) {
        const x = X(spec.x ?? 0.5) + (i - (n - 1) / 2) * (spec.spacing ?? 34) * w.SC;
        const a = new BH.Animal(w.stage, spec.animal, { x, y: w.groundAt(x), scale: (spec.scale ?? 0.8) * w.SC });
        if (spec.face) a.facing = spec.face; else if (Math.random() < 0.5) a.facing = -1;
        a._home = x; out.push(a);
        if (spec.action === 'graze' || spec.wander) a.graze();
      }
      const r = { spec, animal: out[0], flock: out.slice(1), all: out, busy: false };
      this.residents.push(r);
      if (spec.wander) for (const a of out) this._wander(r, a, this._gen);
      return r;
    }
    return null;
  }
  /** routine steps: walk targets are place fractions */
  _step(s) {
    if (s.say != null) {
      // one voice at a time: a resident only chats when nobody else is talking
      const lines = Array.isArray(s.say) ? s.say : [s.say];
      return { do: async (f) => {
        if (this._talkUntil > this._t || f._asleep) return this._wait(1.5);
        const t = lines[Math.floor(Math.random() * lines.length)];
        this._talkUntil = this._t + 1.2 + t.length * 0.06 + (s.hold ?? 1.4);
        await f.say(t, { hold: s.hold ?? 1.4 });
      } };
    }
    if (s.walkTo == null || typeof s.walkTo === 'function') return s;
    const X = (v) => this.world.X(v);
    return { ...s, walkTo: () => X(rnd(s.walkTo)) };
  }

  async _wander(r, a, gen) {
    const w = this.world, [x0, x1] = r.spec.wander;
    await this._wait(Math.random() * 3);
    while (this._gen === gen && !a._dead) {
      if (r.busy) { await this._wait(1); continue; }
      a.graze(); await this._wait(rnd(r.spec.graze ?? [4, 9]));
      if (this._gen !== gen || r.busy) continue;
      const to = w.X(x0 + Math.random() * (x1 - x0));
      a.facing = to > a.x ? 1 : -1;
      try { await a.walkTo(to); } catch (e) { /* stopped */ }
    }
  }
  async _flyover(r, gen) {
    const w = this.world, BH = this.BH, s = r.spec;
    await this._wait(rnd(s.first ?? [3, 8]));
    while (this._gen === gen) {
      const V = w.stage.view || { x: w.cam.x, w: w.W }, dir = Math.random() < 0.5 ? 1 : -1;
      const y = w.GY - (s.height ?? 320) * w.SC - Math.random() * 80 * w.SC;
      const a = new BH.Animal(w.stage, s.animal, { x: dir > 0 ? V.x - 160 : V.x + V.w + 160, y, scale: (s.scale ?? 0.6) * w.SC });
      a.facing = dir; a.fly(); r.animal = a;
      try { await a.flyTo(dir > 0 ? V.x + V.w + 200 : V.x - 200, y - 40 * w.SC, { speed: s.speed ?? 260 }); } catch (e) { /* stopped */ }
      try { a.destroy(); } catch (e) { /* gone */ }
      r.animal = null;
      if (this._gen !== gen) return;
      await this._wait(rnd(s.flyover));
    }
  }
  async _happen(h, gen) {
    const w = this.world, BH = this.BH;
    await this._wait(rnd(h.first ?? h.every));
    while (this._gen === gen) {
      try {
        if (h.divine && BH.divine) await BH.divine(w.stage, h.divine, { duration: h.duration ?? 4, on: h.on === 'cast' ? this._cast()[0] : undefined });
        else if (h.do) await h.do(w, this);
      } catch (e) { console.warn('Bhava World: happening failed', h, e); }
      await this._wait(rnd(h.every));
    }
  }
  /** a bird on the ground takes off when someone comes near, circles away, then lands home again */
  async _takeOff(r, from) {
    const w = this.world; r.busy = true;
    const birds = r.all;
    await Promise.all(birds.map(async (a, i) => {
      const dir = Math.sign(a.x - from.x) || 1; a.facing = dir; a.fly();
      try { await a.flyTo(a.x + dir * (260 + i * 40) * w.SC, a.y - (220 + i * 30) * w.SC, { speed: 240 }); } catch (e) { /* stopped */ }
    }));
    await this._wait(rnd(r.spec.away ?? [6, 10]));
    await Promise.all(birds.map(async (a) => {
      const dir = Math.sign(a._home - a.x) || 1; a.facing = dir;
      try { await a.flyTo(a._home, w.groundAt(a._home) - 40 * w.SC, { speed: 200 }); await a.land(a._home); } catch (e) { /* stopped */ }
      a.facing = Math.random() < 0.5 ? 1 : -1;
    }));
    r.busy = false;
  }
  async _flee(r, from) {
    r.busy = true;
    await Promise.all(r.all.map((a) => a.startle(from, { distance: (r.spec.flee ?? 380) * this.world.SC }).catch(() => {})));
    await this._wait(rnd([4, 7])); r.busy = false;
  }
  async _greet(r, who) {
    const f = r.fig, text = Array.isArray(r.spec.greet) ? r.spec.greet[Math.floor(Math.random() * r.spec.greet.length)] : r.spec.greet;
    const go = async () => {
      f.face(Math.sign(who.x - f.x) || 1);
      const sitting = r.spec.pose === 'sit';
      if (!sitting) f.pose?.('namaste', { duration: 0.35 });
      f.feel?.('hasya', 0.7);
      this._talkUntil = this._t + 1.2 + text.length * 0.06 + 1.6;
      await f.say(text, { hold: 1.6 });
      if (!sitting) f.pose?.(r.spec.pose || 'stand', { duration: 0.4 });
    };
    if (r.npc) await r.npc.interrupt(go); else await go();
  }

  update(dt) {
    this._t += dt;
    if (this._timers.length) { const due = this._timers.filter((x) => x.at <= this._t); if (due.length) { this._timers = this._timers.filter((x) => x.at > this._t); due.forEach((x) => x.r()); } }
    if ((this._acc += dt) < 0.2) return;
    this._acc = 0;
    const cast = this._cast(); if (!cast.length) return;
    const SC = this.world.SC;
    for (const r of this.residents) {
      if (r.busy || r.flyer) continue;
      const s = r.spec;
      if (r.fig && s.greet) {
        if (this._t - r.greetAt < (s.greetEvery ?? 25)) continue;
        const who = cast.find((c) => Math.abs(c.x - r.fig.x) < (s.greetAt ?? 150) * SC);
        if (who && this._talkUntil <= this._t) { r.greetAt = this._t; this._talkUntil = this._t + 4; this._greet(r, who); }
        continue;
      }
      if (r.all && s.shy) {
        const who = cast.find((c) => r.all.some((a) => Math.abs(c.x - a.x) < s.shy * SC));
        if (!who) continue;
        if (r.animal.kind === 'bird') this._takeOff(r, who); else this._flee(r, who);
      }
    }
  }
}
