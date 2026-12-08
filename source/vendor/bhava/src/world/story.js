// Bhava World: scenes and stories. A scene sets the place, time, weather and cast, then plays its
// steps in order. Waits run on the world clock. Starting another scene (or stop()) cancels the one
// that is playing: every await checks its token.
//
// Steps: say, feel, react, emote, pose, look, face, walk, enter, exit, cast, shoot, strike, hit, act,
//        camera, wait, caption, fade, place, time (+over), weather, wind, parallel, or any function(world);
//        take, give, drop, moment, divine, mood (story tools), and your own with defineStep().

/**
 * More step kinds: defineStep('key', (step, world, story) => promise). Built in (with the story tools
 * of the character library): take, give, drop, moment, divine, mood.
 */
export const STEPS = {};
export function defineStep(key, fn) { STEPS[key] = fn; return fn; }
const lib = (w, name) => w.BH && w.BH[name];
defineStep('take', (st, w) => { const f = w.figs[st.take]; return f && f.hold && f.hold(st.object, { hand: st.hand ?? 1 }); });
defineStep('give', (st, w) => { const f = w.figs[st.give], o = w.figs[st.to]; return f && o && f.give && f.give(o, { hand: st.hand ?? 1 }); });
defineStep('drop', (st, w) => { const f = w.figs[st.drop]; return f && f.drop && f.drop(st.hand ?? 1); });
defineStep('moment', (st, w) => { const m = lib(w, 'moment'), a = w.figs[st.a], b = w.figs[st.b]; return m && a && b && m(st.moment, a, b, st); });
defineStep('divine', (st, w) => { const d = lib(w, 'divine'); return d && d(w.stage, st.divine, { ...st, on: st.on ? w.figs[st.on] : undefined, x: st.x != null ? w.X(st.x) : undefined }); });
defineStep('mood', (st, w) => { const m = lib(w, 'lightingMood'); return m && m(w, st.mood, { duration: st.over ?? st.duration ?? 1.5, world: st.world ?? true }); });

export class Story {
  constructor(world) { this.world = world; this.token = 0; this.storyToken = 0; }

  stop() {
    this.token++;
    this.storyToken++;
    for (const f of Object.values(this.world.figs)) { try { f.hush && f.hush(); } catch (e) {} }
  }

  async playScene(sc, o = {}) {
    const w = this.world, tk = ++this.token;
    for (const f of Object.values(w.figs)) { try { f.hush(); } catch (e) {} }
    if (!o.noFade) await w.fade(1, 0.5);
    if (tk !== this.token) return;
    w.clearCast();
    if (sc.place) w.setPlace(sc.place);
    if (sc.time != null) w.setTime(sc.time);
    if (sc.weather) w.setWeather(sc.weather, { instant: true });
    if (sc.wind != null) w.atmos.windBase = sc.wind;
    for (const c of sc.cast || []) w.cast(c.id, c);
    if (sc.camera) w.camera(sc.camera);
    if (typeof sc.camera === 'string' || Array.isArray(sc.camera)) w.cam.snapToFollow();
    w.caption(sc.title || '', sc.sub || '');
    await w.fade(0, 0.7);
    if (tk !== this.token) return;
    for (const st of sc.steps || []) {
      if (tk !== this.token) return;
      try { await this.run(st, tk); } catch (e) { console.warn('step', st, e); }
    }
  }

  async playStory(scenes) {
    const tk = ++this.storyToken;
    for (const s of scenes) {
      if (tk !== this.storyToken) return;
      await this.playScene(s);
      if (tk !== this.storyToken) return;
      await this.world.wait(0.8);
    }
  }

  async run(st, tk = this.token) {
    const w = this.world;
    if (tk !== this.token) return;
    if (typeof st === 'function') return st(w);
    const F = (id) => w.figs[id];
    if (st.parallel) return Promise.all(st.parallel.map((s) => this.run(s, tk)));
    if (st.enter) {
      const from = st.from === 'left' ? w.cam.x - 60 : st.from === 'right' ? w.cam.x + w.W + 60 : w.X(st.from ?? -0.1);
      const f = w.cast(st.enter, { ...st, x: from });
      if (typeof st.from === 'number') w.fadeFigure(f, 0, 1, 0.6);
      await f.walkTo(w.X(st.to ?? 0.5), { speed: st.speed ?? 140 });
      if (st.face) f.face(st.face);
      return;
    }
    if (st.exit) {
      const f = F(st.exit);
      if (!f) return;
      const to = st.to === 'left' ? w.cam.x - 80 : st.to === 'right' ? w.cam.x + w.W + 80 : w.X(st.to ?? 1);
      await f.walkTo(to, { speed: st.speed ?? 150 });
      return w.remove(st.exit, { fade: st.fade ?? 0.5 });
    }
    if (st.camera !== undefined) return w.camera(st.camera, st);
    if (st.wait != null) return w.wait(st.wait);
    if (st.caption != null) return w.caption(st.caption, st.sub);
    if (st.fade) return w.fade(st.fade === 'out' ? 1 : 0, st.dur ?? 0.6);
    if (st.place) return w.setPlace(st.place);
    if (st.time != null) return st.over ? w.setTime(st.time, { over: st.over }) : w.setTime(st.time);
    if (st.weather) return w.setWeather(st.weather);
    if (st.wind != null) return w.setWind(st.wind);
    if (st.cast) return w.cast(st.cast, st);
    for (const k in STEPS) if (st[k] !== undefined) return STEPS[k](st, w, this);
    const f = F(st.walk || st.say || st.feel || st.react || st.emote || st.pose || st.look || st.face || st.shoot || st.strike || st.hit || st.act);
    if (!f) return;
    if (st.walk) { await f.walkTo(w.X(st.to), { speed: st.speed ?? 140 }); if (st.faceTo) f.face(st.faceTo); return; }
    if (st.say) { await f.say(st.text, { emotion: st.emotion, intensity: st.intensity ?? 0.8, hold: st.hold }); return; }
    if (st.feel) return f.feel(st.emotion, st.intensity ?? 0.8);
    if (st.react) return f.react(st.emotion, st.intensity ?? 1, { emote: st.mark, hold: st.hold });
    if (st.emote) return f.emote(st.type);
    if (st.pose) return f.pose(st.name);
    if (st.face) return f.face(st.dir);
    if (st.look) {
      const t = typeof st.at === 'string' ? w.figs[st.at] : st.at;
      const p = t && t.root ? { x: t.x, y: t.y - 180 * w.SC } : t ? { x: w.X(t.x), y: t.y } : { x: f.x, y: f.y - 400 };
      return f.glance(p, st.dur ?? 1.2);
    }
    if (st.shoot) { const t = w.figs[st.at]; return f.shoot(t || { x: w.X(st.at ?? 0.9), y: w.GY - 150 }); }
    if (st.strike) return f.strike(st.move);
    if (st.hit) { const by = w.figs[st.from]; return f.hit({ x: by ? by.x : f.x - 60 }); }
    if (st.act) return f[st.act] && f[st.act]();
  }
}
