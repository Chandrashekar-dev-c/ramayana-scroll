// A small score made live with WebAudio: a tanpura drone, and a bansuri-like flute that plays slow
// phrases in a raga that suits the moment. No files. music.play('karuna' | 'hope' | 'memory' | 'tense' | 'vow' | null)
import { sfx } from './sfx.js';

const SA = 146.83; // D3
const RAGAS = {
  // semitone sets above Sa
  karuna: [0, 1, 3, 5, 7, 8, 10, 12, 13, 15], // Bhairavi colours: komal re, ga, dha, ni
  hope: [0, 2, 4, 7, 9, 12, 14, 16, 19], // Bhupali: bright, open
  memory: [0, 2, 4, 6, 7, 9, 11, 12, 14, 16], // Yaman: tender, a little far away
  tense: [0, 1, 4, 6, 7, 8, 11, 12], // Marwa-ish unease
  vow: [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19], // Bilawal, rising
};
const FEEL = {
  karuna: { gap: [2.2, 4.5], len: [3, 5], note: [0.5, 1.1], flute: 0.07, drone: 0.05, oct: 2 },
  hope: { gap: [1.4, 3], len: [4, 6], note: [0.32, 0.7], flute: 0.06, drone: 0.045, oct: 2 },
  memory: { gap: [1.2, 2.4], len: [5, 8], note: [0.25, 0.5], flute: 0.0, pluck: 0.07, drone: 0.035, oct: 2 },
  tense: { gap: [2.5, 5], len: [2, 3], note: [0.6, 1.2], flute: 0.05, drone: 0.06, oct: 1, pulse: true },
  vow: { gap: [0.8, 1.6], len: [5, 7], note: [0.35, 0.8], flute: 0.08, drone: 0.06, oct: 2, climb: true },
};
const r = (a, b) => a + Math.random() * (b - a);

export const music = {
  mood: null,
  _bus: null,
  _next: 0,
  _drone: 0,
  _deg: 3,
  start() {
    if (this._iv) return;
    this._iv = setInterval(() => this._sched(), 120);
  },
  get ctx() { return sfx.ctx; },
  _out() {
    const c = this.ctx;
    if (!c) return null;
    if (!this._bus) {
      this._bus = c.createGain(); this._bus.gain.value = 0.0001;
      // a soft room: two short feedback delays
      const d1 = c.createDelay(1), d2 = c.createDelay(1), fb = c.createGain(), lp = c.createBiquadFilter();
      d1.delayTime.value = 0.23; d2.delayTime.value = 0.37; fb.gain.value = 0.32; lp.type = 'lowpass'; lp.frequency.value = 2200;
      this._bus.connect(c.destination);
      this._wet = c.createGain(); this._wet.gain.value = 0.5;
      this._wet.connect(d1); d1.connect(lp); lp.connect(d2); d2.connect(fb); fb.connect(d1); d2.connect(c.destination); lp.connect(c.destination);
    }
    return this._bus;
  },
  play(mood, fade = 2.5) {
    this.start();
    const bus = this._out();
    this.mood = mood;
    if (!bus) return;
    const c = this.ctx, t = c.currentTime;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), t);
    bus.gain.exponentialRampToValueAtTime(mood && !sfx.muted ? 1 : 0.0001, t + fade);
    this._next = Math.max(this._next, t + 0.6);
  },
  _note(f, t0, dur, vol) {
    const c = this.ctx, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), vib = c.createOscillator(), vg = c.createGain(), lp = c.createBiquadFilter();
    o.type = 'sine'; o2.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f * 2.002;
    vib.frequency.value = 5.2; vg.gain.value = f * 0.006;
    vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
    // a little slide up into the note (meend)
    o.frequency.setValueAtTime(f * 0.97, t0); o.frequency.exponentialRampToValueAtTime(f, t0 + 0.12);
    lp.type = 'lowpass'; lp.frequency.value = 1800;
    const g2 = c.createGain(); g2.gain.value = 0.18;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.18, dur * 0.4));
    g.gain.setValueAtTime(vol, t0 + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.25);
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(lp); lp.connect(this._bus); lp.connect(this._wet);
    for (const x of [o, o2, vib]) { x.start(t0); x.stop(t0 + dur + 0.3); }
  },
  _pluck(f, t0, vol, decay = 2.4) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), o2 = c.createOscillator(), g2 = c.createGain();
    o.type = 'triangle'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 3.01;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
    g2.gain.setValueAtTime(vol * 0.25, t0); g2.gain.exponentialRampToValueAtTime(0.0001, t0 + decay * 0.3);
    o.connect(g); o2.connect(g2); g.connect(this._bus); g2.connect(this._bus); g.connect(this._wet);
    o.start(t0); o2.start(t0); o.stop(t0 + decay + 0.05); o2.stop(t0 + decay + 0.05);
  },
  _sched() {
    const c = this.ctx;
    if (!c || c.state !== 'running' || !this.mood || sfx.muted) return;
    this._out();
    const F = FEEL[this.mood] || FEEL.karuna, scale = RAGAS[this.mood] || RAGAS.karuna, now = c.currentTime;
    // tanpura: Pa, Sa', Sa', Sa, every ~1.4 s
    while (this._drone < now + 0.5) {
      const t = Math.max(this._drone, now);
      [[1.5, 0], [2, 0.35], [2, 0.7], [1, 1.05]].forEach(([k, dt]) => this._pluck(SA * k * 0.5, t + dt, F.drone, 3.2));
      if (F.pulse) this._pluck(SA * 0.25, t, F.drone * 1.6, 0.9);
      this._drone = t + 1.4;
    }
    if (now < this._next) return;
    // a phrase: a short walk through the raga, ending on a long note
    let t = now + 0.1;
    const n = Math.round(r(...F.len));
    for (let i = 0; i < n; i++) {
      const step = F.climb ? (Math.random() < 0.7 ? 1 : -1) : Math.random() < 0.5 ? 1 : Math.random() < 0.6 ? -1 : 2;
      this._deg = Math.max(0, Math.min(scale.length - 1, this._deg + step));
      if (this._deg === scale.length - 1 && !F.climb) this._deg -= 2;
      const f = SA * F.oct * Math.pow(2, scale[this._deg] / 12) * 0.5 * 2;
      const last = i === n - 1, d = last ? r(...F.note) * 2.4 : r(...F.note);
      if (F.flute) this._note(f, t, d, F.flute);
      if (F.pluck) this._pluck(f * 2, t, F.pluck, 2);
      t += d;
    }
    if (F.climb && this._deg >= scale.length - 2) this._deg = 2;
    this._next = t + r(...F.gap);
  },
};
