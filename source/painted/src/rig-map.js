// How Bhava's skeleton maps onto a painted cel.
//
// A cel's joints are painted points (cel pixels). Bones turn about them. Every bend in here is in
// "screen degrees for the cel as painted": positive turns clockwise on screen (y down), so the same
// number means the same thing whether it came from the motion cycles, from Bhava's live pose, or from
// the rig's own rest angles. Mirroring for the other facing happens once, at draw time.

export const LIMITS = { shoulder: 25, elbow: 60, hip: 35, knee: 60, ankle: 20, neck: 12, spine: 8, shrug: 2.5 };

// bone: [pivot joint, parent bone, the bend key that turns it]
export const BONES = {
  root: [null, null, null],
  torso: ['pelvis', 'root', 'spine'],
  head: ['neck', 'torso', 'neck'],
  upperArmL: ['shoulderL', 'torso', 'shoulderL'], foreArmL: ['elbowL', 'upperArmL', 'elbowL'], handL: ['wristL', 'foreArmL', null],
  upperArmR: ['shoulderR', 'torso', 'shoulderR'], foreArmR: ['elbowR', 'upperArmR', 'elbowR'], handR: ['wristR', 'foreArmR', null],
  thighL: ['hipL', 'root', 'hipL'], shinL: ['kneeL', 'thighL', 'kneeL'], footL: ['ankleL', 'shinL', 'ankleL'],
  thighR: ['hipR', 'root', 'hipR'], shinR: ['kneeR', 'thighR', 'kneeR'], footR: ['ankleR', 'shinR', 'ankleR'],
};
export const BONE_ORDER = Object.keys(BONES);
// a mesh's keys may be Bhava pose keys: which bone turns after that joint
export const KEY_TO_BONE = { armL: 'upperArmL', armR: 'upperArmR', elbowL: 'foreArmL', elbowR: 'foreArmR', hipL: 'thighL', hipR: 'thighR', kneeL: 'shinL', kneeR: 'shinR', ankleL: 'footL', ankleR: 'footR', wL: 'handL', wR: 'handR', spine: 'torso', headTilt: 'head', neck: 'head' };
export const boneOfKey = (k) => (k == null ? null : KEY_TO_BONE[k] || (BONES[k] ? k : null));
const LIMIT_OF = (k) => k === 'shrug' ? 'shrug' : k === 'spine' ? 'spine' : k === 'neck' ? 'neck' : k.replace(/[LRNF]$/, '');

/** clamp a bend set to the painting's limits */
export function clampBend(b, limits = LIMITS) {
  const o = {};
  for (const k in b) { const L = limits[LIMIT_OF(k)] ?? 30; o[k] = Math.max(-L, Math.min(L, b[k])); }
  return o;
}

/** Which side of the character is nearer the camera in a cel: 'R' for a right-facing profile. */
export function nearSide(cel) { return cel.near || (cel.facing === 'left' ? 'L' : 'R'); }

// the motion cycles speak in anatomy ("shoulderN forward 20"); positive = flex forward for shoulder,
// hip and elbow, knee flex = shin back, spine and neck = lean forward. In a right-facing cel forward is
// +x: the shoulder turning forward is counter-clockwise on screen.
const SEM_SIGN = { shoulder: -1, elbow: -1, hip: -1, knee: 1, ankle: -1, spine: 1, neck: 1 };
/** motion bend (N/F, anatomical) -> screen bend for this cel (L/R) */
export function motionToScreen(bend, cel) {
  if (!bend) return {};
  const near = nearSide(cel), far = near === 'R' ? 'L' : 'R', dir = cel.facing === 'left' ? -1 : 1, o = {};
  for (const k in bend) {
    if (k === 'shrug') { o.shrug = bend[k]; continue; }
    const m = /^(shoulder|elbow|hip|knee|ankle|spine|neck)([NFLR]?)$/.exec(k); if (!m) continue;
    const side = m[2] === 'N' ? near : m[2] === 'F' ? far : m[2];
    let v = bend[k]; if (m[1] === 'elbow' || m[1] === 'knee') v = Math.max(-10, v); // elbows and knees only fold
    o[m[1] + side] = (o[m[1] + side] || 0) + v * SEM_SIGN[m[1]] * dir;
  }
  return o;
}

// how much of Bhava's live arm pose reaches a painting that faces the camera
export const LIVE = { shoulder: 0.4, shoulderMax: { front: 8, back: 8, right: 14, left: 14 }, elbow: 0.4, elbowMax: { front: 8, back: 8, right: 16, left: 16 }, hip: 0.5 };
const cap = (v, m) => Math.max(-m, Math.min(m, v));
const ang = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
const wrap = (d) => ((d + 540) % 360) - 180;
const matAng = (m) => Math.atan2(m.b, m.a) * 180 / Math.PI;
/** a Bhava figure's joint frame (its _J, figure units, drawn facing +x) as plain angles */
export function jointAngles(J) {
  if (!J || !J.S || J.S.length < 2) return null;
  const o = { spine: J.torsoM ? matAng(J.torsoM) : 0, neck: (J.headAng ?? 0) - (J.torsoM ? matAng(J.torsoM) : 0), shrug: (J.S[0][1] + J.S[1][1]) / 2, x: [] };
  for (let i = 0; i < 2; i++) {
    const a1 = ang(J.S[i], J.E[i]), a2 = ang(J.E[i], J.W[i]), h1 = ang(J.Hp[i], J.K[i]), h2 = ang(J.K[i], J.A[i]);
    o.x.push({ sx: J.S[i][0], hx: J.Hp[i][0], shoulder: a1, elbow: wrap(a2 - a1), hip: h1, knee: wrap(h2 - h1) });
  }
  return o;
}
/**
 * Bhava's live pose as a screen bend for a cel: the difference between the figure now and the same
 * figure at rest in that view, given to the painted joint on the same side of the picture.
 */
export function liveBend(now, rest, cel, k = 1) {
  if (!now || !rest) return {};
  const o = { spine: wrap(now.spine - rest.spine) * k, neck: wrap(now.neck - rest.neck) * k, shrug: -(now.shrug - rest.shrug) * k };
  const J = cel.joints || {}; if (cel.facing === 'right' || cel.facing === 'left') return o; // profile: limbs come from the motion cycles
  // front, 3/4 and back: Bhava's limb on the left of the picture drives the painted limb on the left of the picture
  const sideOf = (a, b) => (J[a] && J[b] ? (J[a][0] < J[b][0] ? 0 : 1) : null);
  const order = (a, b, nowv) => (nowv[0] <= nowv[1] ? [0, 1] : [1, 0]);
  const so = order(0, 0, [now.x[0].sx, now.x[1].sx]), ho = order(0, 0, [now.x[0].hx, now.x[1].hx]);
  for (const S of ['L', 'R']) {
    const ps = sideOf('shoulder' + S, S === 'L' ? 'shoulderR' : 'shoulderL'), ph = sideOf('hip' + S, S === 'L' ? 'hipR' : 'hipL');
    // facing the camera an elbow folds toward it, not across the picture: only a little of Bhava's elbow
    // (and a softer shoulder) bends a front, 3/4 or back painting, so the forearm never snaps sideways
    if (ps != null) { const i = so[ps]; o['shoulder' + S] = cap(wrap(now.x[i].shoulder - rest.x[i].shoulder) * k * LIVE.shoulder, LIVE.shoulderMax[cel.facing] ?? 10); o['elbow' + S] = cap(wrap(now.x[i].elbow - rest.x[i].elbow) * k * LIVE.elbow, LIVE.elbowMax[cel.facing] ?? 15); }
    if (ph != null) { const i = ho[ph]; o['hip' + S] = wrap(now.x[i].hip - rest.x[i].hip) * k * LIVE.hip; o['knee' + S] = cap(wrap(now.x[i].knee - rest.x[i].knee) * k * LIVE.hip, 10); }
  }
  return o;
}
