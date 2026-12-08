/**
 * Bhava look: the cast's faces (Indian eyes and bow brows) and the emotion marks.
 *
 * FACES
 * Almond "fish-shaped" (meen-akshi) eyes with a lifted outer corner and a small kajal flick, and long
 * bow-shaped (dhanush) brows, thick at the inner end and thin at the temple. Each rasa has its classical
 * glance (drishti, in PRESETS in bhava.js). Anger reddens the whites a little, fear shrinks the iris,
 * disgust wrinkles the nose: those extra values are FACE_EXTRA, blended by faceExtra(weights).
 * The geometry is plain path strings, shared by the SVG Figure (all angles) and the canvas Actor.
 *
 * MARKS
 * The little drawings that pop up beside a character's head. Folk art for three rasas: kolam petals
 * (hasya, joy), lotus (shringara, love) and Madhubani shiver lines (bhayanaka, fear). Cartoon marks for
 * the rest: gloom (karuna), vein (raudra), sparkle (veera and adbhuta), squiggle (bibhatsa). Shanta has
 * none. Everyday: hearts, burst, sweat, exclaim, question, zzz.
 *
 * Marks are plain shape data, so the SVG Figure, the canvas Actor and the Crowd all draw the same thing:
 *   markShapes('vein', headR) -> { anchor: 'side' | 'head', items: [{ d, fill, stroke, w, op, dash }] }
 *   drawMark(ctx, 'vein', headDx, headDy, t)   // on a canvas already moved to the mark's spot
 */

const f1 = (v) => (Math.round(v * 10) / 10).toString();
const INK = '#2a1d1a';
const C = { vermilion: '#d8402a', red: '#e3445a', turmeric: '#f2b632', gold: '#ffd34d', marigold: '#ef8a1e', indigo: '#3d4f8f', sky: '#cbd6ec', leaf: '#5f8c3a', leafLight: '#8cbf5a', lotus: '#ec8fa8', lotusDeep: '#c2456b', cream: '#fff6e2', drop: '#cfeeff', dropLine: '#4f86b0', clay: '#c9733a' };
const circ = (x, y, r) => `M${f1(x - r)},${f1(y)} a${r},${r} 0 1,0 ${f1(2 * r)},0 a${r},${r} 0 1,0 ${f1(-2 * r)},0 Z`;
const star4 = (x, y, r) => `M${f1(x)},${f1(y - r)} Q${f1(x + r * 0.14)},${f1(y - r * 0.14)} ${f1(x + r)},${f1(y)} Q${f1(x + r * 0.14)},${f1(y + r * 0.14)} ${f1(x)},${f1(y + r)} Q${f1(x - r * 0.14)},${f1(y + r * 0.14)} ${f1(x - r)},${f1(y)} Q${f1(x - r * 0.14)},${f1(y - r * 0.14)} ${f1(x)},${f1(y - r)} Z`;
const heart = (x, y, k) => `M${f1(x)},${f1(y + 6 * k)} C${f1(x - 12 * k)},${f1(y - 4 * k)} ${f1(x - 6 * k)},${f1(y - 14 * k)} ${f1(x)},${f1(y - 6 * k)} C${f1(x + 6 * k)},${f1(y - 14 * k)} ${f1(x + 12 * k)},${f1(y - 4 * k)} ${f1(x)},${f1(y + 6 * k)} Z`;

/** old and alternative names still work */
export const MARK_ALIASES = { heart: 'lotus', raincloud: 'gloom', cloud: 'gloom', sun: 'sparkle', rangoli: 'sparkle', wonder: 'sparkle', vine: 'squiggle', flame: 'vein', 'nav-kolam': 'kolam', 'nav-lotus': 'lotus', 'nav-shiver': 'shiver', 'nav-cloud': 'gloom', 'nav-flame': 'vein', 'nav-sun': 'sparkle', 'nav-vine': 'squiggle', 'nav-rangoli': 'sparkle' };
export const MARKS = ['kolam', 'lotus', 'shiver', 'gloom', 'vein', 'sparkle', 'squiggle', 'hearts', 'burst', 'sweat', 'exclaim', 'question', 'zzz'];

/** how each mark moves while it is up (gsap vars for the SVG Figure) */
export const MARK_LOOPS = {
  kolam: { scale: 1.12, duration: 0.3, repeat: 2 }, lotus: { y: -20, duration: 1.6 }, shiver: { x: 3, duration: 0.06, repeat: 13 },
  gloom: { y: 6, duration: 1.4 }, vein: { scale: 1.25, duration: 0.25, repeat: 5 }, sparkle: { rotate: 20, duration: 1.4 },
  squiggle: { x: 4, duration: 0.2, repeat: 7 }, hearts: { y: -24, duration: 1.6 }, burst: { scale: 1.2, duration: 0.3, repeat: 2 },
  sweat: { y: 10, duration: 0.9 }, exclaim: { y: -6, duration: 0.18, repeat: 3 }, question: { rotate: 12, duration: 0.6 }, zzz: { y: -12, duration: 2 },
};

export function markShapes(type, R = 19) {
  type = MARK_ALIASES[type] || type;
  const out = []; let anchor = 'side';
  const P = (d, a = {}) => out.push({ d, fill: 'none', stroke: INK, w: 2.4, ...a });
  const dot = (x, y, r, fill = INK) => out.push({ d: circ(x, y, r), fill, stroke: 'none' });
  switch (type) {
    // ── folk art: joy, love, fear ──
    case 'kolam': // joy: kolam petals and dots around the head
      anchor = 'head';
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI * 0.92 + (i / 6) * Math.PI * 0.84, r0 = R * 1.45, r1 = R * 1.85;
        const cx = Math.cos(a), sy = Math.sin(a) * 1.05;
        const tx = cx * r1, ty = sy * r1, bx = cx * r0, by = sy * r0, nx = -sy * 3.2, ny = cx * 3.2;
        P(`M${f1(bx)},${f1(by)} Q${f1((bx + tx) / 2 + nx)},${f1((by + ty) / 2 + ny)} ${f1(tx)},${f1(ty)} Q${f1((bx + tx) / 2 - nx)},${f1((by + ty) / 2 - ny)} ${f1(bx)},${f1(by)} Z`, { fill: i % 2 ? C.marigold : C.turmeric, stroke: '#9a4f10', w: 1.1 });
        dot(cx * (r1 + 5), sy * (r1 + 5), 1.6, C.vermilion);
      }
      break;
    case 'lotus': { // love: two pink lotuses, Madhubani double outline
      const lotus = (x, y, k) => {
        const pet = (ang) => `M${x},${y} Q${f1(x + Math.cos(ang - 0.45) * 13 * k)},${f1(y + Math.sin(ang - 0.45) * 13 * k)} ${f1(x + Math.cos(ang) * 16 * k)},${f1(y + Math.sin(ang) * 16 * k)} Q${f1(x + Math.cos(ang + 0.45) * 13 * k)},${f1(y + Math.sin(ang + 0.45) * 13 * k)} ${x},${y} Z`;
        [-2.5, -0.64, -Math.PI / 2].forEach((a) => P(pet(a), { fill: C.lotus, stroke: C.lotusDeep, w: 1.2 }));
        P(`M${f1(x - 3 * k)},${f1(y - 5 * k)} L${x},${f1(y - 12 * k)} L${f1(x + 3 * k)},${f1(y - 5 * k)}`, { stroke: C.lotusDeep, w: 0.9 });
        P(`M${f1(x - 9 * k)},${f1(y + 1)} Q${x},${f1(y + 6 * k)} ${f1(x + 9 * k)},${f1(y + 1)}`, { stroke: C.leaf, w: 2.2 });
        dot(x, y + 1, 1.3 * k, C.turmeric);
      };
      lotus(0, 0, 1); lotus(24, -18, 0.62);
      break;
    }
    case 'shiver': // fear: Madhubani shiver lines, a double line with a dot on top
      [-8, 2, 12].forEach((x) => {
        P(`M${x},-16 q-3,4 0,8 t0,8 t0,8`, { stroke: C.indigo, w: 1.6 });
        P(`M${x + 3},-16 q-3,4 0,8 t0,8 t0,8`, { stroke: C.indigo, w: 0.8 });
        dot(x + 1.5, -21, 1.2, C.indigo);
      });
      break;
    // ── cartoon: sorrow, anger, courage, disgust, wonder (and everyday) ──
    case 'gloom': // sorrow: wavy lines hanging over the head
      [-14, 0, 14].forEach((dx) => P(`M${dx},-26 q-4,6 0,12 q4,6 0,12`, { stroke: '#4a5d8a', w: 2.4 }));
      break;
    case 'vein': // anger: the red cross vein
      ['M-4,-12 Q-4,-4 -12,-4', 'M4,-12 Q4,-4 12,-4', 'M-4,12 Q-4,4 -12,4', 'M4,12 Q4,4 12,4'].forEach((d) => P(d, { stroke: '#d0262e', w: 3.4 }));
      break;
    case 'sparkle': // courage and wonder: three gold sparkles
      [[0, 0, 1], [24, -16, 0.6], [-14, -26, 0.5]].forEach(([x, y, k]) => P(star4(x, y, 11 * k), { fill: C.gold, stroke: '#9a6a00', w: 1.6 }));
      break;
    case 'squiggle': // disgust: green wavy lines
      P('M-14,-10 q4,-8 8,0 t8,0 t8,0 M-12,4 q4,-8 8,0 t8,0 t8,0', { stroke: C.leaf, w: 2.6 });
      break;
    case 'hearts':
      [[0, 0, 1], [26, -18, 0.7]].forEach(([x, y, k]) => P(heart(x, y, k), { fill: C.red, stroke: '#8f1f2f', w: 2 }));
      break;
    case 'burst':
      anchor = 'head';
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI * 0.92 + (i / 6) * Math.PI * 0.84, r0 = R * 1.38, r1 = R * 1.72;
        P(`M${f1(Math.cos(a) * r0)},${f1(Math.sin(a) * r0 * 1.05)} L${f1(Math.cos(a) * r1)},${f1(Math.sin(a) * r1 * 1.05)}`, { w: 3 });
      }
      break;
    case 'sweat':
      P('M0,-16 Q10,0 4,6 Q-4,8 -5,0 Q-4,-6 0,-16 Z', { fill: C.drop, stroke: C.dropLine, w: 2 });
      break;
    case 'exclaim':
      P('M0,-26 L1,-2', { w: 4.5 }); dot(1, 7.5, 2.8);
      break;
    case 'question':
      P('M-8,-18 Q-7,-30 3,-29 Q13,-27 11,-18 Q9,-11 2,-8 Q0,-6 0,0', { w: 3.6 }); dot(0, 8.5, 2.6);
      break;
    case 'zzz':
      [[0, 0, 1], [16, -16, 0.75], [28, -30, 0.55]].forEach(([dx, dy, k]) => P(`M${f1(dx - 7 * k)},${f1(dy - 7 * k)} h${f1(14 * k)} l${f1(-14 * k)},${f1(14 * k)} h${f1(14 * k)}`, { w: 2.4 }));
      break;
    default: return null;
  }
  return { anchor, items: out };
}

const PATHS = new Map();
/**
 * Draw a mark on a 2D canvas already moved and scaled to the mark's spot. For 'head' marks
 * (hx, hy) is the face centre from there. t (seconds since the mark appeared) wiggles it a little.
 * Returns false for an unknown mark.
 */
export function drawMark(ctx, type, hx = -34, hy = 20, t = 0) {
  type = MARK_ALIASES[type] || type;
  const m = markShapes(type, 19); if (!m) return false;
  ctx.save();
  if (m.anchor === 'head') ctx.translate(hx, hy);
  if (type === 'sparkle') ctx.rotate(Math.sin(t * 2.2) * 0.3);
  if (type === 'vein') { const k = 1 + Math.abs(Math.sin(t * 14)) * 0.15; ctx.scale(k, k); }
  if (type === 'shiver' || type === 'squiggle') ctx.translate(Math.sin(t * 40) * 1.5, 0);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const it of m.items) {
    let p = PATHS.get(it.d); if (!p) { p = new Path2D(it.d); PATHS.set(it.d, p); }
    const a0 = ctx.globalAlpha; ctx.globalAlpha = a0 * (it.op ?? 1);
    if (it.fill && it.fill !== 'none') { ctx.fillStyle = it.fill; ctx.fill(p); }
    if (it.stroke && it.stroke !== 'none') { ctx.strokeStyle = it.stroke; ctx.lineWidth = it.w ?? 2.4; ctx.setLineDash(it.dash || []); ctx.stroke(p); }
    ctx.globalAlpha = a0;
  }
  ctx.setLineDash([]);
  ctx.restore();
  return true;
}

/* ───────────────────────── faces ───────────────────────── */

/** extra face values the eyes and brows use, at rest and per rasa */
export const FACE0 = { arch: 1, outer: 0, red: 0, iris: 1, wrinkle: 0, kajal: 0.6 };
export const FACE_EXTRA = {
  shanta: { arch: 0.9, outer: 0.5 },
  hasya: { arch: 1.3 },
  shringara: { arch: 1.15, outer: -0.5 },
  karuna: { arch: 0.5, outer: 3 },
  raudra: { arch: 0.5, outer: -5, red: 0.8, kajal: 0.8 },
  veera: { arch: 0.6, outer: -0.5, kajal: 0.8 },
  bhayanaka: { arch: 1.2, outer: 1.5, iris: 0.68 },
  bibhatsa: { arch: 0.8, outer: -1, wrinkle: 1 },
  adbhuta: { arch: 1.7, outer: 0.5, iris: 0.92 },
  // shades
  harsha: { arch: 1.4 },
  garva: { arch: 0.9, outer: -1 },
  vrida: { arch: 0.7, outer: 2 },
  chinta: { arch: 0.8, outer: 2 },
  vishada: { arch: 0.4, outer: 3.5 },
  nirveda: { arch: 0.6, outer: 1.5 },
  glani: { arch: 0.6, outer: 2 },
  shanka: { arch: 0.8, outer: -1 },
  smriti: { arch: 1, outer: 1.5 },
  autsukya: { arch: 1.2, outer: 1 },
  amarsha: { arch: 0.6, outer: -3.5, red: 0.3 },
  dhriti: { arch: 0.7, outer: -1, kajal: 0.75 },
  moha: { arch: 1.3, iris: 0.85 },
  vitarka: { arch: 1, outer: 0 },
  avega: { arch: 1.4, outer: 1, iris: 0.8 },
  dainya: { arch: 0.6, outer: 2.5 },
};
/** the extra face values for a blend of emotions: faceExtra({ raudra: 1 }) */
export function faceExtra(weights = {}) {
  const nv = { ...FACE0 };
  for (const k in weights) { const t = FACE_EXTRA[k]; if (!t) continue; const w = Math.max(0, Math.min(1.2, weights[k])); for (const p in t) nv[p] += (t[p] - FACE0[p]) * w; }
  return nv;
}

/** whites tinted toward red by red (0..1) */
export function scleraColor(base, red) {
  if (!(red > 0.01)) return base;
  const pa = parseInt(base.slice(1), 16), pb = 0xf2a99a, t = Math.min(1, red);
  const ch = (sh) => Math.round(((pa >> sh) & 255) + (((pb >> sh) & 255) - ((pa >> sh) & 255)) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

/**
 * A front eye, centred on (0, 0). s: -1 for the screen-left eye (its outer corner is at -rx), 1 for the
 * right. ox: the gaze nudge of the lid peaks. Returns path strings and where the iris sits.
 */
export function almondEye({ s, rx, ry, open, smile, ox = 0, kajal = 0.6, fierce = false }) {
  const xo = s * rx, xi = -s * rx * 0.96;
  const lift = ry * (fierce ? 0.5 : 0.3);
  const yo = -lift, yi = ry * 0.12;
  const op = Math.min(open, 1.3);
  const top = -2.05 * ry * op;
  const bot = 1.7 * ry * open * (1 - smile) - smile * 1.3 * ry * Math.min(open, 1);
  const dx = xo - xi;
  const tA = [xi + dx * 0.18 + ox * 0.5, yi + top], tB = [xi + dx * 0.62 + ox * 0.5, yo + top * 0.85];
  const bA = [xi + dx * 0.7 + ox * 0.4, yo + bot * 0.55 + lift * 0.6], bB = [xi + dx * 0.22 + ox * 0.4, yi + bot * 0.95];
  const P = (p) => `${f1(p[0])},${f1(p[1])}`;
  const upper = `M${f1(xi)},${f1(yi)} C${P(tA)} ${P(tB)} ${f1(xo)},${f1(yo)}`;
  const sclera = `${upper} C${P(bA)} ${P(bB)} ${f1(xi)},${f1(yi)} Z`;
  const k = Math.max(0, Math.min(1.6, kajal)), th = (0.9 + 0.9 * k) * (0.6 + 0.4 * Math.min(1, open + 0.2));
  const wingX = xo + s * rx * 0.26 * k, wingY = yo - ry * (0.32 + 0.18 * k);
  const kohl = `M${f1(xi)},${f1(yi)} C${f1(tA[0])},${f1(tA[1] - th * 0.6)} ${f1(tB[0])},${f1(tB[1] - th)} ${f1(xo)},${f1(yo - th * 0.9)} L${f1(wingX)},${f1(wingY)} L${f1(xo + s * 0.4)},${f1(yo + 0.3)} C${P(tB)} ${P(tA)} ${f1(xi)},${f1(yi)} Z`;
  const lowKohl = `M${f1(xi + dx * 0.72)},${f1(yo + bot * 0.42 + lift * 0.5)} Q${f1(xi + dx * 0.9)},${f1(yo + bot * 0.25 + lift * 0.2)} ${f1(xo)},${f1(yo)}`;
  const cr = -ry * 0.9 - (1 - Math.min(op, 1)) * ry * 0.6;
  const crease = `M${f1(xi + dx * 0.2)},${f1(yi + top * 0.5 + cr)} Q${f1(xi + dx * 0.55)},${f1(yi + top * 0.85 + cr)} ${f1(xo - dx * 0.02)},${f1(yo + top * 0.4 + cr)}`;
  return { sclera, lid: upper, kohl, lowKohl, lowKohlOpacity: open > 0.3 && smile < 0.6 ? 0.5 * Math.min(1, k) : 0, crease, irisDy: -ry * 0.15 };
}

/**
 * A turned eye's kajal (3/4 and side): a thicker line on the outer part of the upper lid with a small
 * upswept wing. xo: the outer corner (x), outerS: which way it points, top: the lid's control height.
 */
export function kohlWing({ xo, outerS, rx, ry, top, yTop = 0, kajal = 0.6 }) {
  const kj = Math.max(0, Math.min(1.6, kajal)), th = 0.9 + 0.8 * kj, mx = xo * 0.35, my = top * 0.5;
  return `M${f1(mx)},${f1(my - th * 0.5)} Q${f1(xo * 0.8)},${f1(top * 0.35 - th)} ${f1(xo + outerS * rx * 0.28 * kj)},${f1(yTop - ry * (0.35 + 0.2 * kj))} L${f1(xo)},${f1(yTop + 0.3)} Q${f1(xo * 0.8)},${f1(top * 0.3)} ${f1(mx)},${f1(my + 0.2)} Z`;
}

/** a bow brow from its inner end (x0, inY) to its outer tip (x1, outY); sgn points from inner to outer */
export function bowBrow(x0, inY, x1, outY, peakX, peakY, T, sgn) {
  const ux = x0 + sgn * T * 0.7, uy = inY - T * 0.55 + (peakY - inY) * 0.12;
  return `M${f1(x0)},${f1(inY + T * 0.45)} Q${f1(x0 - sgn * T * 0.45)},${f1(inY - T * 0.25)} ${f1(ux)},${f1(uy)} Q${f1(peakX)},${f1(peakY - T * 0.75)} ${f1(x1)},${f1(outY)} Q${f1(peakX)},${f1(peakY + T * 0.6)} ${f1(x0)},${f1(inY + T * 0.45)} Z`;
}

/** the little disgust creases on the bridge of the nose */
export function noseWrinkle(w, y) {
  return [0, 1.7].map((o, n) => `M${f1(-w * (0.08 - n * 0.02))},${f1(y + o)} q${f1(w * (0.08 - n * 0.02))},-1 ${f1(w * (0.16 - n * 0.04))},0`).join(' ');
}
