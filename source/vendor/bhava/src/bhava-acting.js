/*!
 * Bhava Acting: lip sync, walks that show how a character feels, and idle loops for each rasa.
 *
 *   rama.say('Where is Sita?');                     // mouth shapes follow the letters (m/b/p close,
 *                                                   //   o/u round, e/i wide, a open)
 *   const stop = rama.lipSync(audioElement);        // or a recorded line: the mouth follows the sound
 *   await rama.speak('Where is Sita?', { audio });  // bubble + voice + lips together
 *
 *   rama.acting = { walks: true, idle: true };      // this character
 *   setActing(stage, { walks: true, idle: true });  // or everyone on a stage (and new arrivals)
 *
 * walks: walkTo() takes on the feeling: sorrow drags (slow, short steps, head down), joy bounces,
 *   anger stomps (fast, leaning in), fear hurries in small steps, valour strides, peace strolls.
 * idle: standing still for a while, a character does small things in its mood: a sigh, a glance
 *   round, a clenched shake of the head, a little hop, a look up in wonder.
 * Both are off unless asked for, so scenes you have already made look and move exactly as before.
 * Written as an add-on (bhava-addons.js).
 */
import { gsap, clamp, resolveEmotion, Character } from './bhava.js';
import { defineAddon, use } from './bhava-addons.js';

/* ───────────── lip sync ───────────── */
/** mouth shape for a letter: open (0..1) and extra width (in mouth units) */
export function viseme(c) {
  c = c.toLowerCase();
  if ('mbp'.includes(c)) return [0, -1];
  if ('ou'.includes(c) || c === 'w') return [0.5, -5];
  if ('ei'.includes(c) || c === 'y') return [0.35, 4];
  if (c === 'a' || 'áà'.includes(c)) return [0.7, 1];
  if ('fv'.includes(c)) return [0.12, 1];
  if (/[ ,.!?;:]/.test(c)) return [0, 0];
  return [0.18, 0];
}

/** follow a sound with the mouth: an <audio>/<video> element, an AudioNode or a MediaStream */
function lipSync(fig, source, { gain = 1, ctx } = {}) {
  const AC = typeof AudioContext !== 'undefined' ? AudioContext : typeof webkitAudioContext !== 'undefined' ? webkitAudioContext : null;
  if (!AC) return () => {};
  const ac = ctx || (lipSync._ac ||= new AC());
  let node;
  if (source instanceof AudioNode) node = source;
  else if (typeof MediaStream !== 'undefined' && source instanceof MediaStream) node = ac.createMediaStreamSource(source);
  else { node = source.__bhavaNode || (source.__bhavaNode = ac.createMediaElementSource(source)); node.connect(ac.destination); }
  const an = ac.createAnalyser(); an.fftSize = 512; node.connect(an);
  const buf = new Float32Array(an.fftSize), spec = new Uint8Array(an.frequencyBinCount);
  let alive = true;
  fig._lip = () => {
    if (!alive) return;
    an.getFloatTimeDomainData(buf); an.getByteFrequencyData(spec);
    let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
    const rms = Math.sqrt(s / buf.length) * gain;
    let num = 0, den = 0; for (let i = 2; i < spec.length; i++) { num += i * spec[i]; den += spec[i]; }
    const bright = den ? num / den / spec.length : 0; // 0 dark (o, u) .. 1 bright (e, i, s)
    const open = clamp((rms - 0.015) * 7, 0, 1);
    fig._talk = fig._talk * 0.4 + open * 0.6;
    fig._talkW = open > 0.05 ? clamp((bright - 0.18) * 30, -5, 4) : 0;
  };
  return () => { alive = false; fig._lip = null; fig._talk = 0; fig._talkW = 0; try { node.disconnect(an); } catch (e) {} };
}

/* ───────────── walks and idles by feeling ───────────── */
/** speed (x), stride (x), arm swing (x), lean (deg forward), head nod (deg down) */
export const WALK_STYLES = {
  karuna:    { speed: 0.55, stride: 0.7, swing: 0.4, lean: 5, nod: 8 },
  vishada:   { speed: 0.45, stride: 0.6, swing: 0.3, lean: 6, nod: 10 },
  glani:     { speed: 0.5, stride: 0.65, swing: 0.3, lean: 4, nod: 6 },
  hasya:     { speed: 1.15, stride: 1.05, swing: 1.4, lean: -1, nod: -3 },
  harsha:    { speed: 1.2, stride: 1.1, swing: 1.5, lean: -1, nod: -3 },
  raudra:    { speed: 1.35, stride: 1.15, swing: 1.2, lean: 7, nod: 3 },
  amarsha:   { speed: 1.25, stride: 1.1, swing: 1.1, lean: 5, nod: 2 },
  bhayanaka: { speed: 1.3, stride: 0.6, swing: 0.5, lean: 6, nod: 2 },
  shanka:    { speed: 0.7, stride: 0.75, swing: 0.6, lean: 3, nod: 1 },
  veera:     { speed: 1.1, stride: 1.25, swing: 1.2, lean: -3, nod: -2 },
  garva:     { speed: 0.85, stride: 1.15, swing: 0.9, lean: -5, nod: -4 },
  shanta:    { speed: 0.75, stride: 0.95, swing: 0.8, lean: 0, nod: 1 },
  adbhuta:   { speed: 0.8, stride: 0.9, swing: 0.8, lean: -2, nod: -5 },
  shringara: { speed: 0.9, stride: 1, swing: 1, lean: -1, nod: -1 },
  bibhatsa:  { speed: 1, stride: 0.85, swing: 0.6, lean: -4, nod: 2 },
};
/** small things a character does when standing still, by feeling (names of Character gestures) */
export const IDLE_LOOPS = {
  hasya: ['hop', 'sway', 'nod'], harsha: ['hop', 'sway'],
  karuna: ['sigh', 'lookDown'], vishada: ['sigh', 'lookDown'],
  raudra: ['shakeHead', 'stomp', 'clench'], amarsha: ['shakeHead', 'clench'],
  bhayanaka: ['glanceRound', 'tremble'], shanka: ['glanceRound'],
  adbhuta: ['lookUp', 'glanceRound'], veera: ['shift', 'nod'], garva: ['shift', 'lookUp'],
  shanta: ['breath', 'blink'], shringara: ['tilt', 'blink'], bibhatsa: ['shakeHead', 'turnAway'],
  default: ['blink', 'shift', 'glanceRound'],
};

function mood(f) {
  const w = f.mixWeights;
  if (w) { let best = null, bw = 0.25; for (const k in w) if (w[k] > bw) { bw = w[k]; best = k; } if (best) return resolveEmotion(best); }
  return f.current ? resolveEmotion(f.current) : null;
}

const IDLES = {
  hop: (f) => f.hop && f.hop({ height: 14, duration: 0.4 }),
  sway: (f) => f._run('idle', gsap.timeline().to(f.gesture, { lean: -4, headTilt: 5, duration: 0.5, ease: 'sine.inOut' }).to(f.gesture, { lean: 0, headTilt: 0, duration: 0.6, ease: 'sine.inOut' })),
  nod: (f) => f.nod && f.nod(),
  sigh: (f) => f._run('idle', gsap.timeline().to(f.gesture, { shoulder: 4, headNod: -2, duration: 0.6, ease: 'sine.in' }).to(f.gesture, { shoulder: -3, headNod: 6, duration: 0.9, ease: 'sine.out' }).to(f.gesture, { shoulder: 0, headNod: 0, duration: 0.8 })),
  lookDown: (f) => f._run('idle', gsap.timeline().to(f.gesture, { headNod: 8, duration: 0.7 }).to(f.gesture, { headNod: 0, duration: 0.9, delay: 1 })),
  shakeHead: (f) => f.shakeHead && f.shakeHead(),
  stomp: (f) => f.stomp && f.stomp(),
  clench: (f) => f._run('idle', gsap.timeline().to(f.gesture, { elbowL: 30, elbowR: 30, shoulder: 3, duration: 0.15 }).to(f.gesture, { elbowL: 0, elbowR: 0, shoulder: 0, duration: 0.5, delay: 0.5 })),
  glanceRound: (f) => { const s = f.stage, y = f.y + f.metrics.headY * f.scale; f.glance({ x: f.x - 300, y }, 0.6); gsap.delayedCall(0.7, () => f.glance({ x: f.x + 300, y }, 0.6)); },
  tremble: (f) => f._run('idle', gsap.timeline().to(f.state, { tremble: (f.state.tremble || 0) + 0.6, duration: 0.1 }).to(f.state, { tremble: f.state.tremble || 0, duration: 0.8, delay: 0.5 })),
  lookUp: (f) => f.glance({ x: f.x + f.facing * 60, y: f.y + (f.metrics.topY - 300) * f.scale }, 1.4),
  shift: (f) => f._run('idle', gsap.timeline().to(f.gesture, { lean: 2, faceX: 2, duration: 0.4, ease: 'sine.inOut' }).to(f.gesture, { lean: 0, faceX: 0, duration: 0.5, ease: 'sine.inOut', delay: 0.6 })),
  breath: (f) => f._run('idle', gsap.timeline().to(f.gesture, { shoulder: 2.5, duration: 1.2, ease: 'sine.inOut' }).to(f.gesture, { shoulder: 0, duration: 1.4, ease: 'sine.inOut' })),
  blink: (f) => f.blink(),
  tilt: (f) => f._run('idle', gsap.timeline().to(f.gesture, { headTilt: 7, duration: 0.6, ease: 'sine.inOut' }).to(f.gesture, { headTilt: 0, duration: 0.8, delay: 0.8 })),
  turnAway: (f) => f._run('idle', gsap.timeline().to(f.gesture, { faceX: -6, headTilt: -5, duration: 0.3 }).to(f.gesture, { faceX: 0, headTilt: 0, duration: 0.6, delay: 0.7 })),
};

/** Turn acting on for everyone on a stage (and anyone added later): setActing(stage, { walks, idle }) */
export function setActing(stage, opts = { walks: true, idle: true }) {
  stage.acting = { ...opts };
  for (const a of stage.actors) if (a instanceof Character) a.acting = { ...opts };
  return stage;
}

use(defineAddon({
  name: 'acting',
  install(api) {
    api.wrap(Character, '_viseme', () => function (c) {
      const [o, w] = viseme(c);
      this._talk = o ? o * (0.85 + Math.random() * 0.3) : 0;
      this._talkW = w;
    });
    api.wrap(Character, 'say', (say) => async function (...a) {
      try { return await say.apply(this, a); } finally { this._talkW = 0; }
    });
    api.wrap(Character, 'walkTo', (walkTo) => function (x, o = {}) {
      const A = this.acting, st = A && A.walks ? WALK_STYLES[mood(this)] : null;
      if (!st) return walkTo.call(this, x, o);
      this._walkK = st.stride; this._swingK = st.swing;
      gsap.to(this.gesture, { lean: st.lean, headNod: st.nod, duration: 0.3, overwrite: 'auto' });
      const p = walkTo.call(this, x, { ...o, speed: (o.speed ?? 150) * st.speed });
      const done = () => { if (this.motion.walk < 0.5) { this._walkK = 1; this._swingK = 1; gsap.to(this.gesture, { lean: 0, headNod: 0, duration: 0.4 }); } };
      Promise.resolve(p).then(done, done);
      return p;
    });
    api.extend(Character, {
      lipSync(source, opts) { if (this._lipStop) this._lipStop(); this._lipStop = lipSync(this, source, opts); return this._lipStop; },
      /** say a line with a voice: the bubble types along while the recording plays and the lips follow it */
      async speak(text, { audio, ...o } = {}) {
        if (!audio) return this.say(text, o);
        const stop = this.lipSync(audio);
        this._viseme = () => {}; // the sound drives the mouth, not the letters
        try {
          const done = new Promise((r) => { audio.addEventListener('ended', r, { once: true }); });
          try { await audio.play(); } catch (e) { /* autoplay blocked: just the bubble */ }
          await Promise.all([this.say(text, o), done]);
        } finally { delete this._viseme; stop(); }
      },
    });
    api.on('figure:build', (f) => { if (f.stage && f.stage.acting) f.acting = { ...f.stage.acting }; });
    api.on('figure:update', (f, t, dt) => {
      if (f._lip) f._lip();
      const A = f.acting; if (!A || !A.idle) return;
      const busy = f.motion.walk > 0.05 || f._ch?.move || f._ch?.gesture || f._ch?.idle || f._acting > 0 || f._striking || f._down || f._bubble;
      if (busy) { f._idleT = 0; return; }
      f._idleT = (f._idleT || 0) + dt;
      if (f._idleT > (f._idleNext ??= 2.5 + Math.random() * 3)) {
        f._idleT = 0; f._idleNext = 3 + Math.random() * 4 / (f.personality.energy || 1);
        const list = IDLE_LOOPS[mood(f)] || IDLE_LOOPS.default, k = list[Math.floor(Math.random() * list.length)];
        f.lastIdle = k;
        try { IDLES[k] && IDLES[k](f); } catch (e) { /* a gesture this character lacks */ }
      }
    });
  },
}));
