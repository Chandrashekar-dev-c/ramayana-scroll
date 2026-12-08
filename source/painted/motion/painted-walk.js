// painted-walk.js: which painted cel to show, and how far to bend it, for each frame.
//
// Pure ES module, no DOM. The rule for every move:
//   - a whole painting (a "cel") is the pose, because it looks the least like a cut-out;
//   - the rig only bends it a little, never past the limits a painting can take;
//   - a move that would need more than the limits swaps to another painted cel instead.
//
//   import { pickCel, createAnimator, LIMITS, CELS } from './painted-walk.js';
//   const r = pickCel('rama', { mode: 'ground', speed: 270, vy: 0, phase: 0.3, facing: 1, t });
//   // r = { cel: 'side.run1', bend: { kneeN: 6, ... }, lean: 1.5 (deg, whole cels), flipX: false, dy: -3, squash: 0, view: 'side', move: 'run', key: 'side.run1@3' }
//
//   const anim = createAnimator('rama', { onTwos: true });   // keeps sinceLand, climb speed and the twos hold
//   const r = anim.update(state, dt);
//
// state = { mode: 'ground'|'air'|'climb'|'script'|'dead', speed (px/s, abs), vy (px/s, down +),
//           phase (Bhava walk phase 0..1 over a full two-step cycle), facing (1 | -1), t (s),
//           onTwos, sinceLand (s since touching down, optional), climbPh (Player.climbPh, optional),
//           climbSpeed (px/s, optional), view ('front'|'q'|'side'|'back', optional, for standing),
//           act (optional script pose: 'kneel' | 'reach' | 'give' | 'namaste' | 'armsUp' | 'ready'),
//           angles (optional, Bhava pose channels relative to its rest: { shoulderN, elbowN, ..., neck, shrug }),
//           talk (0..1, optional), run (run speed for the character, default 270) }
//
// bend keys: shoulderN/F, elbowN/F, hipN/F, kneeN/F (N = limb nearer the camera), neck, shrug, spine.
// Degrees relative to the painted cel (shrug in Bhava units), already clamped to LIMITS.

export const LIMITS = { shoulder: 25, elbow: 60, hip: 35, knee: 60, neck: 12, shrug: 2.5, spine: 8 };

const JOINT_LIMIT = (k) => LIMITS[k.replace(/[NF]$/, '')] ?? 0;
// elbows and knees only fold: -10 (a touch straighter than painted) .. +limit (more bent)
const FOLD = { elbow: -10, knee: -10 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const frac = (x) => x - Math.floor(x);
const smooth = (x) => x * x * (3 - 2 * x);

/** Clamp every bend to what a painting can take. Returns { bend, over } where over is how far past the limits the ask went. */
export function clampBend(bend) {
  const out = {}; let over = 0;
  for (const k in bend) {
    const L = JOINT_LIMIT(k), v = bend[k], lo = FOLD[k.replace(/[NF]$/, '')] ?? -L;
    out[k] = Math.round(clamp(v, lo, L) * 10) / 10;
    over = Math.max(over, v - L, lo - v);
  }
  return { bend: out, over };
}

// ─── the cel table ───────────────────────────────────────────────────────────
// Each character lists the cels it has (piece id from bhava-character-art/pieces/catalogue.json),
// and for a cel it lacks, the painted cel it borrows. A borrowed cel is still a painting: never Bhava's drawing.
// pose: the painted angles of each cel, by eye (the rig manifest's joints replace these once read with setCelPose).
// hips/shoulders: + = forward of the body line, knees/elbows: + = bent.
export const CELS = {
  rama: {
    front: { piece: '01a' }, q: { piece: '01b' }, side: { piece: '01c' }, back: { piece: '01d' },
    'side.stride': { piece: '04a', pose: { hipN: 24, hipF: -22, kneeN: 4, kneeF: 18 } },
    'side.walk': { piece: '07a', pose: { hipN: -8, hipF: 10, kneeN: 10, kneeF: 22 } },
    'side.run0': { piece: '07b' }, 'side.run1': { piece: '07c' }, 'side.run2': { piece: '07d' },
    'side.crouch': { piece: '08b' }, 'side.rise': { use: 'side.run2' }, 'side.peak': { piece: '08a' },
    'side.fall': { use: 'side.run2' }, 'side.land': { piece: '08c' },
    'back.climb0': { piece: '09b' }, 'back.climb1': { piece: '09c' }, 'back.hang': { piece: '09d' },
    'q.kneel': { piece: '03c' }, 'q.reach': { piece: '03d' },
    'front.namaste': { piece: '10a', missing: 'face to erase on 10a' },
  },
  sita: {
    front: { piece: '11a' }, q: { piece: '11b' }, side: { piece: '11c' }, back: { piece: '11d' },
    // no painted walk yet: the stand (as the passing pose) and the run contact (as the stride), slowed
    'side.stride': { use: 'side.run0', missing: 'walk' }, 'side.walk': { use: 'side.run1', missing: 'walk' },
    'side.run0': { piece: '14a' }, 'side.run1': { piece: '14b' }, 'side.run2': { piece: '14c' },
    // no painted jump yet: run contact for the crouch and landing, run flight in the air
    'side.crouch': { use: 'side.run0', missing: 'jump' }, 'side.rise': { use: 'side.run2', missing: 'jump' },
    'side.peak': { use: 'side.run2', missing: 'jump' }, 'side.fall': { use: 'side.run2', missing: 'jump' },
    'side.land': { use: 'side.run0', missing: 'jump' },
    // no painted climb or kneel yet: the back stand, and the front stand
    'back.climb0': { use: 'back', missing: 'climb' }, 'back.climb1': { use: 'back', missing: 'climb' },
    'back.hang': { use: 'back', missing: 'climb' },
    'q.kneel': { use: 'q', missing: 'kneel' }, 'q.reach': { use: 'q', missing: 'kneel' },
    'front.namaste': { use: 'front', missing: 'namaste' },
  },
};

/** The cel key that is actually drawn for a wanted key (follows borrowings). */
export function resolveCel(char, key) {
  const T = CELS[char] || CELS.rama;
  let k = key, n = 0;
  while (T[k] && T[k].use && n++ < 4) k = T[k].use;
  if (!T[k]) k = key.split('.')[0];             // e.g. 'q.something' → 'q'
  return T[k] ? k : 'side';
}

/** Moves this character has to borrow cels for (each is a painting to ask for). */
export function missingMoves(char) {
  const s = new Set();
  for (const c of Object.values(CELS[char] || {})) if (c.missing) s.add(c.missing);
  return [...s];
}

/** Read painted angles from a rig manifest cel's joints (image y is down). Replaces the by-eye guesses. */
export function setCelPose(char, key, joints, facing = 1) {
  const T = CELS[char]; if (!T || !T[key] || !joints) return;
  const ang = (a, b) => { const A = joints[a], B = joints[b]; if (!A || !B) return null; return Math.atan2((B[0] - A[0]) * facing, B[1] - A[1]) * 180 / Math.PI; };
  const pose = {};
  for (const s of ['N', 'F']) {
    const th = ang('hip' + s, 'knee' + s), sh = ang('knee' + s, 'ankle' + s);
    if (th != null) pose['hip' + s] = Math.round(th);
    if (th != null && sh != null) pose['knee' + s] = Math.round(th - sh);
    const ua = ang('shoulder' + s, 'elbow' + s), fa = ang('elbow' + s, 'wrist' + s);
    if (ua != null) pose['shoulder' + s] = Math.round(ua);
    if (ua != null && fa != null) pose['elbow' + s] = Math.round(ua - fa);
  }
  T[key].pose = { ...(T[key].pose || {}), ...pose };
}

/** Read every cel's painted angles from a rig manifest ({ char, cels: { key: { joints, facing } } }). */
export function useManifest(manifest) {
  const ch = manifest && manifest.char; if (!ch || !CELS[ch]) return;
  for (const [key, c] of Object.entries(manifest.cels || {})) {
    if (!CELS[ch][key]) CELS[ch][key] = { piece: c.source || key };
    else delete CELS[ch][key].use;              // a painted cel now exists: stop borrowing
    setCelPose(ch, key, c.joints, c.facing === 'left' || c.facing === -1 ? -1 : 1);
  }
}

// ─── the moves ───────────────────────────────────────────────────────────────
const RUN = 270;          // the game's run speed (ramayana-scroll TUNE.run)
const STILL = 18;         // px/s: below this the figure stands
const WALK_MAX = 0.62;    // fraction of run speed: above it the run cels take over

/** Stand, talk, act: bend the stand within the limits; ask past the limits → a painted pose instead. */
function stand(char, s) {
  const view = s.view || 'front', t = s.t || 0;
  const breath = Math.sin(t * 1.7);
  const bend = { shrug: 0.9 * breath, spine: 0.6 * Math.sin(t * 0.37), neck: 2.5 * Math.sin(t * 0.23 + 1) };
  if (s.talk) { bend.neck += 4 * s.talk * Math.sin(t * 5.3) * Math.sin(t * 1.3); bend.elbowN = 10 * s.talk * (0.5 + 0.5 * Math.sin(t * 2.1)); }
  for (const k in s.angles || {}) bend[k] = (bend[k] || 0) + s.angles[k];
  const { bend: b, over } = clampBend(bend);
  // too far for a painting: pick a painted pose that is close, if there is one for this view
  if (over > 6) {
    const a = s.angles || {}, up = Math.max(a.shoulderN || 0, a.shoulderF || 0);
    if (up > 120 && view === 'back') return { cel: 'back.hang', bend: clampBend({ shrug: bend.shrug }).bend, dy: 0, move: 'act' };
    if ((a.kneeN || 0) > 80 && (a.hipN || 0) > 60) return { cel: view === 'side' ? 'side.crouch' : 'q.kneel', bend: {}, dy: 0, move: 'act' };
  }
  return { cel: view, bend: b, dy: -0.8 * breath, move: 'stand', over };
}

/** Walk: painted stride and passing cels on the beat, the bend carries between them.
 *  Phase 0 = stride, 0.25 = passing, 0.5 = stride with the other leg forward, 0.75 = passing.
 *  If the painted stride is narrow enough (swap ≤ hip limit) the legs swap at 0.5 by bending;
 *  if not, the stride cel is shown again (a painted cel beats an over-bent leg). */
function walk(char, s) {
  const ph = frac(s.phase || 0), T = CELS[char];
  const st = T['side.stride'].pose || {}, swapNeed = Math.abs((st.hipN || 0) - (st.hipF || 0));
  const canSwap = !T['side.stride'].use && swapNeed <= LIMITS.hip;
  const q = frac(ph * 2);                         // 0..1 within one step
  const cel = q < 0.125 || q >= 0.625 ? 'side.stride' : 'side.walk';
  // within a key: ease the legs toward the next key a little (slight bend), knees soften on the down beat
  const into = cel === 'side.stride' ? frac(q + 0.375) / 0.5 : (q - 0.125) / 0.5;   // 0..1 progress through this key
  const bend = {
    hipN: lerp(-4, 4, into), hipF: lerp(4, -4, into),
    kneeN: cel === 'side.walk' ? 6 * Math.sin(into * Math.PI) : 0,
    shoulderN: 6 * Math.sin(ph * 2 * Math.PI), shoulderF: -6 * Math.sin(ph * 2 * Math.PI),
    shrug: 0.4 * Math.cos(q * 2 * Math.PI),
  };
  if (canSwap && ph >= 0.5) { bend.hipN -= st.hipN - st.hipF; bend.hipF += st.hipN - st.hipF; }
  // the body is lowest on the stride, highest on the passing pose
  const dy = 2.2 * Math.cos(q * 2 * Math.PI);
  return { cel, bend: clampBend(bend).bend, dy, move: 'walk', legsSwapped: ph >= 0.5 };
}

/** Run: contact, push, flight in each step (twice per cycle), slight bends between them. */
function run(char, s) {
  const ph = frac(s.phase || 0), q = frac(ph * 2) * 3;
  const i = Math.floor(q) % 3, into = q - Math.floor(q);
  const cel = 'side.run' + i;
  const bend = {
    // drift toward the next key: push extends the back knee, flight tucks it
    kneeF: [6, -4, 8][i] * into, kneeN: [-4, 6, -6][i] * into,
    shoulderN: [-4, 4, 6][i] * into, elbowN: [0, 6, -6][i] * into,
    spine: 1.5, shrug: 0.5 * Math.sin(into * Math.PI),
  };
  const dy = [3, -2, -12][i] + [-5, -10, 15][i] * smooth(into);   // down on contact, up in flight
  return { cel, bend: clampBend(bend).bend, dy, move: 'run' };
}

/** Jump: by vertical speed in the air, by time since touch-down on the ground. */
function air(char, s) {
  const vy = s.vy || 0, jv = s.jumpV || 830;
  let cel, bend = {};
  if (vy < -0.42 * jv) { cel = 'side.rise'; bend = { kneeF: 10 * clamp(1 + vy / jv, 0, 1), spine: -3 }; }
  else if (vy < 0.34 * jv) { const k = (vy + 0.42 * jv) / (0.76 * jv); cel = 'side.peak'; bend = { kneeN: 12 * k, shoulderN: -10 * k }; }
  else { cel = 'side.fall'; bend = { kneeN: -6, kneeF: -8, shoulderN: 8, spine: 2 }; }
  return { cel, bend: clampBend(bend).bend, dy: 0, move: 'jump' };
}
function landing(char, s) {
  const tl = s.sinceLand, moving = (s.speed || 0) > STILL * 3;
  if (tl < 0.09) return { cel: 'side.land', bend: {}, dy: 0, squash: 0.08 * (1 - tl / 0.09), move: 'land' };
  if (!moving && tl < 0.24) return { cel: 'side.crouch', bend: clampBend({ kneeN: -20 * (tl - 0.09) / 0.15, hipN: -10 * (tl - 0.09) / 0.15 }).bend, dy: 0, move: 'land' };
  return null;
}

/** Climb (back view): two painted keys swapped on the climb beat, the hang pose when holding still. */
function climb(char, s) {
  const moving = (s.climbSpeed ?? 1) > 4;
  if (!moving) return { cel: 'back.hang', bend: clampBend({ shrug: 0.6 * Math.sin((s.t || 0) * 1.7) }).bend, dy: 0, move: 'hang' };
  const ph = (Math.sin((s.climbPh || 0) * Math.PI) + 1) / 2;       // the same beat as the player's climbA/climbB blend
  const cel = ph < 0.5 ? 'back.climb0' : 'back.climb1';
  const d = ph < 0.5 ? 0.5 - ph : ph - 0.5;                        // distance from the swap point
  const bend = { shoulderN: -8 * (0.5 - d), shoulderF: 8 * (0.5 - d), kneeN: 10 * (0.5 - d) };
  return { cel, bend: clampBend(bend).bend, dy: 3 * (0.5 - d), move: 'climb' };
}

const ACT = { kneel: 'q.kneel', reach: 'q.reach', give: 'q.reach', namaste: 'front.namaste', armsUp: 'back.hang', ready: 'side.crouch' };

/**
 * pickCel(char, state) → { cel, want, bend, flipX, dy, squash, view, move, key, missing }
 * cel: the cel key to draw (borrowings resolved). want: the key the move asked for.
 * key: changes exactly when the drawing should change; the runtime can skip a redraw when it is the same.
 */
export function pickCel(char, s) {
  const runV = s.run || RUN, sp = Math.abs(s.speed || 0);
  let r;
  if (s.act && ACT[s.act]) r = { cel: ACT[s.act], bend: stand(char, { ...s, angles: null }).bend, dy: 0, move: 'act' };
  else if (s.mode === 'air') r = air(char, s);
  else if (s.mode === 'climb') r = climb(char, s);
  else {
    r = s.sinceLand != null && s.sinceLand < 0.3 ? landing(char, s) : null;
    if (!r) r = sp < STILL ? stand(char, s) : sp < WALK_MAX * runV ? walk(char, s) : run(char, s);
  }
  const want = r.cel, cel = resolveCel(char, want), T = CELS[char] || {};
  // a borrowed walk or stand runs slower so a run cel reads as a walk
  r.cel = cel; r.want = want; r.view = cel.split('.')[0];
  r.flipX = r.view === 'side' || r.view === 'q' ? (s.facing || 1) < 0 : false;
  r.squash = r.squash || 0;
  // a whole-painting cel has no limbs to bend: it leans as one piece about its ground point instead
  r.lean = r.bend.spine || 0;
  r.missing = (T[want] && T[want].missing) || null;
  r.key = cel + ':' + Object.entries(r.bend).map(([k, v]) => k + Math.round(v)).join(',');
  return r;
}

/** Stateful helper: tracks time since landing and climb speed, and holds the pose on twos (12 a second). */
export function createAnimator(char, { onTwos = false, fps = 12 } = {}) {
  const m = { mode: null, sinceLand: 99, climbPh: null, climbSpeed: 0, slot: -1, last: null, onTwos };
  return {
    get onTwos() { return m.onTwos; }, set onTwos(v) { m.onTwos = !!v; m.slot = -1; },
    update(s, dt) {
      if (m.mode === 'air' && s.mode === 'ground') m.sinceLand = 0; else m.sinceLand += dt;
      if (s.mode === 'climb' && s.climbPh != null) {
        const d = m.climbPh == null ? 0 : Math.abs(s.climbPh - m.climbPh) * 46 / Math.max(dt, 1e-3);
        m.climbSpeed = lerp(m.climbSpeed, d, Math.min(1, dt * 12)); m.climbPh = s.climbPh;
      } else { m.climbPh = null; m.climbSpeed = 0; }
      const modeChanged = s.mode !== m.mode; m.mode = s.mode;
      const twos = s.onTwos ?? m.onTwos;
      const slot = Math.floor((s.t || 0) * fps);
      // on twos: the pose holds for 1/12 s; a change of move (take-off, landing, grab) shows at once
      if (twos && m.last && slot === m.slot && !modeChanged && !(m.sinceLand === 0)) return { ...m.last, flipX: (s.facing || 1) < 0 && (m.last.view === 'side' || m.last.view === 'q'), held: true };
      m.slot = slot;
      m.last = pickCel(char, { ...s, sinceLand: s.sinceLand ?? m.sinceLand, climbSpeed: s.climbSpeed ?? m.climbSpeed });
      return m.last;
    },
  };
}

export default pickCel;
