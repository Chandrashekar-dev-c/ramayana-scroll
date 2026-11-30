// Sound: the copied journey sfx and raga score, plus the forest itself: wind in the leaves, birds that
// wake up with the light, the river when it is near, and footsteps that know what they land on.
import { sfx } from './sfx.js';
import { music } from './music.js';
export { sfx, music };

let amb = null;
function noiseBuf(c, secs = 2) { const n = c.sampleRate * secs, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { l = l * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = l * 6; } return b; }
export const forest = {
  start() {
    const c = sfx.ctx; if (!c || amb) return;
    const src = c.createBufferSource(); src.buffer = noiseBuf(c, 3); src.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.6;
    const wind = c.createGain(); wind.gain.value = 0.05;
    src.connect(bp).connect(wind).connect(c.destination); src.start();
    const s2 = c.createBufferSource(); s2.buffer = noiseBuf(c, 2.3); s2.loop = true;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
    const river = c.createGain(); river.gain.value = 0;
    s2.connect(hp).connect(river).connect(c.destination); s2.start();
    amb = { wind, bp, river, birds: 0.3, next: 0 };
    this._iv = setInterval(() => this._tick(), 200);
  },
  /** wind 0..1, river 0..1 (by distance), birds 0..1 (more as the light comes) */
  set({ wind, river, birds }) {
    if (!amb) return; const c = sfx.ctx, t = c.currentTime;
    // called every frame: only touch the audio graph when something really changed
    const key = [wind, river, birds].map((v) => (v == null ? '-' : v.toFixed(2))).join();
    if (key === amb.key) return; amb.key = key;
    if (river != null && wind == null && birds == null && amb.lastRiver != null && Math.abs(river - amb.lastRiver) < 0.03) return;
    if (river != null) amb.lastRiver = river;
    if (wind != null) { amb.wind.gain.setTargetAtTime(sfx.muted ? 0 : 0.02 + wind * 0.07, t, 0.5); amb.bp.frequency.setTargetAtTime(380 + wind * 500, t, 0.8); }
    if (river != null) amb.river.gain.setTargetAtTime(sfx.muted ? 0 : river * 0.05, t, 0.3);
    if (birds != null) amb.birds = birds;
  },
  _tick() {
    const c = sfx.ctx; if (!c || !amb || sfx.muted || c.state !== 'running') return;
    if (c.currentTime < amb.next) return;
    amb.next = c.currentTime + (1.2 + Math.random() * 3) / Math.max(0.15, amb.birds);
    // a bird: two to five quick falling chirps
    const base = 2200 + Math.random() * 1800, n = 2 + ((Math.random() * 4) | 0), vol = 0.015 + amb.birds * 0.025;
    for (let i = 0; i < n; i++) {
      const t0 = c.currentTime + i * (0.07 + Math.random() * 0.05), o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(base * (1 + Math.random() * 0.2), t0); o.frequency.exponentialRampToValueAtTime(base * 0.7, t0 + 0.06);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.08);
      o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + 0.1);
    }
  },
};

function thump(freq, vol, dur = 0.12, noiseVol = 0.06, nf = 600) {
  const c = sfx.ctx; if (!c || sfx.muted || c.state !== 'running') return;
  const t0 = c.currentTime, o = c.createOscillator(), g = c.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(freq, t0); o.frequency.exponentialRampToValueAtTime(freq * 0.5, t0 + dur);
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  const n = Math.floor(c.sampleRate * 0.08), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g2 = c.createGain(); s.buffer = b; f.type = 'lowpass'; f.frequency.value = nf; g2.gain.value = noiseVol;
  s.connect(f).connect(g2).connect(c.destination); s.start(t0);
}
export function play(name, arg) {
  switch (name) {
    case 'step': return arg === 'solid' || arg === 'mover' ? thump(180, 0.05, 0.05, 0.05, 900) : thump(120, 0.03, 0.05, 0.05, 1400);
    case 'land': return arg ? thump(70, 0.3, 0.25, 0.16, 500) : thump(110, 0.12, 0.12, 0.08, 700);
    case 'thud': return thump(150, 0.16, 0.16, 0.08, 500);
    case 'grab': return sfx.play('rustle');
    default: return sfx.play(name, arg);
  }
}
