// Tiny sounds made on the fly with WebAudio (no files to load): taps, twangs, chimes, poofs.
let ctx = null;
const notes = { C: 261.6, D: 293.7, E: 329.6, F: 349.2, G: 392, A: 440, B: 493.9 };

function tone(f, { t = 0, dur = 0.15, type = 'sine', vol = 0.18, slide = 0, attack = 0.005 } = {}) {
  const c = ctx, t0 = c.currentTime + t, o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}
function noise({ t = 0, dur = 0.25, vol = 0.15, freq = 900, q = 0.8, slide = 0.4 } = {}) {
  const c = ctx, t0 = c.currentTime + t, n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = b; f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(freq, t0); f.frequency.exponentialRampToValueAtTime(freq * slide, t0 + dur);
  g.gain.value = vol;
  s.connect(f).connect(g).connect(c.destination);
  s.start(t0);
}

const SOUNDS = {
  step: () => noise({ dur: 0.06, vol: 0.05, freq: 900 + Math.random() * 500, slide: 0.6, q: 0.7 }),
  splash: () => { noise({ dur: 0.5, vol: 0.18, freq: 1400, slide: 0.3, q: 0.5 }); tone(420, { t: 0.05, dur: 0.2, type: 'sine', vol: 0.06, slide: 1.8 }); },
  crackle: () => { for (let i = 0; i < 4; i++) noise({ t: Math.random() * 0.3, dur: 0.03, vol: 0.08, freq: 2500 + Math.random() * 2000, slide: 0.8, q: 1.5 }); },
  ignite: () => { noise({ dur: 1.2, vol: 0.22, freq: 260, slide: 3, q: 0.5 }); },
  rustle: () => noise({ dur: 0.35, vol: 0.12, freq: 2200, slide: 0.6, q: 0.6 }),
  pluck: (f = 440) => { tone(f, { dur: 0.9, type: 'triangle', vol: 0.1 }); tone(f * 2, { dur: 0.4, type: 'sine', vol: 0.03 }); },
  tap: () => tone(660, { dur: 0.07, type: 'triangle', vol: 0.12 }),
  pick: () => { tone(notes.E * 2, { dur: 0.1, type: 'triangle' }); tone(notes.G * 2, { t: 0.07, dur: 0.14, type: 'triangle' }); },
  twang: () => { tone(180, { dur: 0.25, type: 'sawtooth', vol: 0.08, slide: 0.6 }); noise({ dur: 0.18, vol: 0.12, freq: 2400, slide: 0.3 }); },
  hit: () => { noise({ dur: 0.18, vol: 0.25, freq: 700, slide: 0.5 }); tone(140, { dur: 0.15, type: 'square', vol: 0.08, slide: 0.5 }); },
  poof: () => noise({ dur: 0.4, vol: 0.2, freq: 500, slide: 0.3, q: 0.5 }),
  bonk: () => { tone(200, { dur: 0.18, type: 'triangle', vol: 0.2, slide: 0.55 }); },
  boing: () => tone(220, { dur: 0.35, type: 'sine', vol: 0.2, slide: 2.4 }),
  jump: () => tone(300, { dur: 0.2, type: 'triangle', vol: 0.12, slide: 2 }),
  chime: () => [notes.C, notes.E, notes.G].forEach((f, i) => tone(f * 2, { t: i * 0.08, dur: 0.4, type: 'sine', vol: 0.14 })),
  win: () => [notes.C, notes.E, notes.G, notes.C * 2].forEach((f, i) => tone(f * 2, { t: i * 0.1, dur: 0.5, type: 'triangle', vol: 0.12 })),
  sad: () => [notes.E, notes.D, notes.C].forEach((f, i) => tone(f, { t: i * 0.22, dur: 0.5, type: 'sine', vol: 0.12 })),
  magic: () => { for (let i = 0; i < 6; i++) tone(900 + i * 180, { t: i * 0.045, dur: 0.18, type: 'sine', vol: 0.07 }); },
  flap: () => noise({ dur: 0.12, vol: 0.1, freq: 400, slide: 0.6, q: 0.4 }),
  whoosh: () => noise({ dur: 0.45, vol: 0.14, freq: 300, slide: 4, q: 0.6 }),
  count: (n = 1) => tone(notes.C * Math.pow(2, (n - 1) / 12 * 2), { dur: 0.2, type: 'triangle', vol: 0.14 }),
  thunder: () => { noise({ dur: 1.6, vol: 0.32, freq: 160, slide: 0.4, q: 0.4 }); noise({ t: 0.05, dur: 0.3, vol: 0.2, freq: 1200, slide: 0.2 }); },
  clash: () => { tone(1250, { dur: 0.35, type: 'square', vol: 0.05, slide: 0.98 }); tone(1870, { dur: 0.3, type: 'triangle', vol: 0.06 }); noise({ dur: 0.12, vol: 0.2, freq: 3200, slide: 0.5 }); },
  slash: () => noise({ dur: 0.22, vol: 0.18, freq: 1800, slide: 0.35, q: 1.2 }),
  hurt: () => { tone(160, { dur: 0.25, type: 'sawtooth', vol: 0.09, slide: 0.6 }); noise({ dur: 0.15, vol: 0.2, freq: 500, slide: 0.5 }); },
  drum: () => { tone(90, { dur: 0.3, type: 'sine', vol: 0.3, slide: 0.5 }); noise({ dur: 0.08, vol: 0.1, freq: 200 }); },
  heart: () => { tone(60, { dur: 0.14, type: 'sine', vol: 0.3, slide: 0.7 }); tone(56, { t: 0.2, dur: 0.16, type: 'sine', vol: 0.22, slide: 0.7 }); },
  low: () => [notes.D, notes.C, notes.A / 2].forEach((f, i) => tone(f / 2, { t: i * 0.35, dur: 0.9, type: 'triangle', vol: 0.1 })),
  bell: () => { tone(notes.A * 2, { dur: 1.4, type: 'sine', vol: 0.12 }); tone(notes.A * 4.02, { dur: 0.9, type: 'sine', vol: 0.05 }); },
  roar: () => { tone(110, { dur: 0.5, type: 'sawtooth', vol: 0.07, slide: 0.7 }); noise({ dur: 0.5, vol: 0.12, freq: 300, slide: 0.6 }); },
};

export const sfx = {
  muted: false,
  get ctx() { return ctx; },
  unlock() {
    if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; } }
    if (ctx && ctx.state === 'suspended') ctx.resume();
  },
  play(name, arg) {
    if (this.muted || !ctx || ctx.state !== 'running') return;
    try { SOUNDS[name] && SOUNDS[name](arg); } catch (e) {}
  },
};
