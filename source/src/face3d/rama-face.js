// Rama's face as live SVG, for Ramayana Scroll / Bhava.
//
// Coordinates are the front model sheet's pixel space (viewBox 780 220 240 260), which is also the
// head's face-UV space on the 3D model, so the same SVG works flat in 2D or painted onto the 3D head.
//
// Every expression is a set of numbers, so expressions blend smoothly (mixFace) and Bhava can drive
// them frame by frame: rasa presets, blinking, gaze, talking (mouth open), all on top of each other.

export const VIEWBOX = [780, 220, 240, 260];

const C = {
  ink: '#24140c', iris: '#6b3a1e', irisDark: '#3a1d0e', pupil: '#140a05', white: '#f7eedd',
  shade: '#6a3a22', lip: '#8a4632', mouthIn: '#47170f', tongue: '#b8574c', tilak: '#c23f24',
};

// neutral = the model-sheet face (gentle smile)
export const NEUTRAL = {
  browIn: 0, browOut: 0, browKnit: 0,   // inner/outer brow lift (+ up), knit pulls inner ends together
  open: 1, lower: 0, blink: 0,          // upper lid openness, lower-lid squeeze, blink 0..1
  iris: 1, lookX: 0, lookY: 0,          // iris scale, gaze in face units (about -1..1)
  smile: 0.5, mouthOpen: 0, mouthWide: 0, // smile -1 (frown) .. 1, open 0..1, wide -1..1
};

// the nine rasas plus the everyday faces the game needs
export const RASA = {
  shanta:    { ...NEUTRAL, smile: 0.25 },                                                  // calm
  shringara: { ...NEUTRAL, smile: 0.75, open: 0.92, lower: 0.25, browIn: 2, lookY: 0.1 },  // love, warmth
  hasya:     { ...NEUTRAL, smile: 1, mouthOpen: 0.45, mouthWide: 0.5, lower: 0.5, open: 0.8, browIn: 3, browOut: 2 }, // laughter
  karuna:    { ...NEUTRAL, smile: -0.4, browIn: 9, browOut: -3, open: 0.82, lower: 0.1, lookY: 0.35 }, // compassion, sorrow
  raudra:    { ...NEUTRAL, smile: -0.7, mouthOpen: 0.8, mouthWide: 0.1, browIn: -11, browOut: 4, browKnit: 1, open: 1.08, lower: 0.35, iris: 0.88 }, // fury, battle cry
  vira:      { ...NEUTRAL, smile: 0, browIn: -6, browOut: 1, browKnit: 0.6, open: 0.92, lower: 0.2 },  // heroic resolve
  bhayanaka: { ...NEUTRAL, smile: -0.5, mouthOpen: 0.25, mouthWide: -0.2, browIn: 10, browOut: 4, browKnit: 0.5, open: 1.35, iris: 0.75 }, // fear
  bibhatsa:  { ...NEUTRAL, smile: -0.7, browIn: -4, browOut: 3, browKnit: 0.8, open: 0.7, lower: 0.5 }, // disgust
  adbhuta:   { ...NEUTRAL, smile: 0, mouthOpen: 0.55, mouthWide: -0.95, browIn: 11, browOut: 9, open: 1.4, iris: 0.82 }, // wonder, surprise
};

export function mixFace(a, b, t) {
  const o = {};
  for (const k of Object.keys(NEUTRAL)) o[k] = (a[k] ?? NEUTRAL[k]) + ((b[k] ?? NEUTRAL[k]) - (a[k] ?? NEUTRAL[k])) * t;
  return o;
}

const f = (n) => Math.round(n * 100) / 100;

function eye(cx, cy, side, p, id) {
  const w = 29;
  const open = Math.max(0, p.open * (1 - p.blink));
  const h = 13.5 * open, lo = 11 * (1 - p.lower) * (1 - p.blink * 0.7);
  const o = cx + side * w, i = cx - side * w;          // outer and inner corners
  const top = `M ${f(i)} ${f(cy + 1)} C ${f(i + side * 13)} ${f(cy - h - 4)}, ${f(o - side * 15)} ${f(cy - h - 3)}, ${f(o)} ${f(cy + 2)}`;
  const bot = `C ${f(o - side * 13)} ${f(cy + lo + 1)}, ${f(i + side * 11)} ${f(cy + lo)}, ${f(i)} ${f(cy + 1)} Z`;
  // socket shadow under the brow, and a soft fold above the lid
  const socket = `<path d="M ${f(i - side * 2)} ${f(cy - 4)} C ${f(i + side * 8)} ${f(cy - 24)}, ${f(o - side * 4)} ${f(cy - 25)}, ${f(o + side * 5)} ${f(cy - 3)} ` +
    `C ${f(o - side * 8)} ${f(cy - h - 6)}, ${f(i + side * 10)} ${f(cy - h - 8)}, ${f(i - side * 2)} ${f(cy - 4)} Z" fill="${C.shade}" opacity="0.26"/>`;
  const under = `<path d="M ${f(i + side * 4)} ${f(cy + lo + 3)} C ${f(cx)} ${f(cy + lo + 9)}, ${f(o - side * 6)} ${f(cy + lo + 6)}, ${f(o - side * 2)} ${f(cy + lo)}" fill="none" stroke="${C.shade}" stroke-width="3" opacity="0.22" stroke-linecap="round"/>`;
  if (open < 0.12) {   // closed: a single curved lid line with the lash flick
    return socket + `<path d="M ${f(i)} ${f(cy + 2)} C ${f(i + side * 14)} ${f(cy + 8)}, ${f(o - side * 14)} ${f(cy + 8)}, ${f(o)} ${f(cy + 2)}" fill="none" stroke="${C.ink}" stroke-width="5.5" stroke-linecap="round"/>` +
      `<path d="M ${f(o - side * 2)} ${f(cy + 2)} l ${side * 6} ${-3}" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/>`;
  }
  const r = 15 * p.iris, ix = cx - side * 2 + p.lookX * 9, iy = cy + 1 + p.lookY * 4;
  return `${socket}
    <clipPath id="${id}"><path d="${top} ${bot}"/></clipPath>
    <path d="${top} ${bot}" fill="${C.white}"/>
    <g clip-path="url(#${id})">
      <circle cx="${f(ix)}" cy="${f(iy)}" r="${f(r)}" fill="${C.iris}"/>
      <circle cx="${f(ix)}" cy="${f(iy)}" r="${f(r - 1.4)}" fill="none" stroke="${C.irisDark}" stroke-width="2.8"/>
      <circle cx="${f(ix)}" cy="${f(iy)}" r="${f(r * 0.46)}" fill="${C.pupil}"/>
      <circle cx="${f(ix - 4.5)}" cy="${f(iy - 4.5)}" r="${f(r * 0.27)}" fill="#fff"/>
      <path d="M ${f(i - 5)} ${f(cy - h - 8)} L ${f(o + 5)} ${f(cy - h - 8)} L ${f(o)} ${f(cy - h * 0.25)} Q ${f(cx)} ${f(cy - h * 0.75)} ${f(i)} ${f(cy - h * 0.25)} Z" fill="#000" opacity="0.16"/>
    </g>
    <path d="${top}" fill="none" stroke="${C.ink}" stroke-width="5.5" stroke-linecap="round"/>
    <path d="M ${f(o - side * 3)} ${f(cy + 1)} l ${side * 7} ${-4}" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/>
    <path d="M ${f(o - side * 4)} ${f(cy + lo - 1)} C ${f(cx + side * 8)} ${f(cy + lo + 2)}, ${f(i + side * 10)} ${f(cy + lo + 1)}, ${f(i + side * 3)} ${f(cy + 3)}" fill="none" stroke="${C.ink}" stroke-width="2" opacity="0.6" stroke-linecap="round"/>
    ${under}`;
}

function brow(side, p) {
  const c = 901, knit = p.browKnit * 4;
  const ix = c + side * (16 - knit), ox = c + side * 96, mx = c + side * 54;
  const iy = 306 - p.browIn * 1.35, oy = 313 - p.browOut, my = 297 - (p.browIn * 0.8 + p.browOut * 0.6) / 2;
  // thick tapered shape: ~14px at the inner end, ~5px at the tail
  return `<path d="M ${f(ix)} ${f(iy + 8)} C ${f(mx)} ${f(my + 9)}, ${f(ox - side * 14)} ${f(oy + 1)}, ${f(ox)} ${f(oy + 2)} ` +
    `C ${f(ox - side * 18)} ${f(oy - 9)}, ${f(mx)} ${f(my - 7)}, ${f(ix)} ${f(iy - 6)} ` +
    `Q ${f(ix - side * 8)} ${f(iy + 1)} ${f(ix)} ${f(iy + 8)} Z" fill="${C.ink}"/>` +
    (p.browKnit > 0.3 ? `<path d="M ${f(c + side * 5)} ${f(iy + 2)} l ${side * 2} 10" stroke="${C.shade}" stroke-width="2.4" opacity="${f(0.35 * p.browKnit)}" stroke-linecap="round"/>` : '');
}

function nose() {
  // nostrils and tip only; the sculpted nose on the 3D head supplies the bridge
  return `<path d="M 881 386 C 873 394, 877 405, 891 405" fill="none" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/>
    <path d="M 921 386 C 929 394, 925 405, 911 405" fill="none" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/>
    <path d="M 893 408 C 898 410, 904 410, 909 408" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>
    <path d="M 888 411 C 896 415, 906 415, 914 411" fill="none" stroke="${C.shade}" stroke-width="4" opacity="0.25" stroke-linecap="round"/>`;
}

function mouth(p) {
  const cx = 901, my = 424, hw = 47 * (1 + p.mouthWide * 0.45) * (1 - p.mouthOpen * 0.12), s = p.smile, op = p.mouthOpen;
  const lx = cx - hw, rx = cx + hw, cy = my - s * 7;     // corners rise with the smile
  const mid = my + s * 5;
  const upper = `M ${f(lx)} ${f(cy)} C ${f(cx - hw * 0.5)} ${f(mid + 1)}, ${f(cx + hw * 0.5)} ${f(mid + 1)}, ${f(rx)} ${f(cy)}`;
  let out = '';
  if (op > 0.04) {
    const drop = 6 + op * 50, bot = mid + drop;
    const shape = `${upper} C ${f(cx + hw * (0.95 - op * 0.3))} ${f(bot)}, ${f(cx - hw * (0.95 - op * 0.3))} ${f(bot)}, ${f(lx)} ${f(cy)} Z`;
    out += `<clipPath id="mclip"><path d="${shape}"/></clipPath>
      <path d="${shape}" fill="${C.mouthIn}"/>
      <g clip-path="url(#mclip)">
        <path d="M ${f(lx)} ${f(cy - 2)} L ${f(rx)} ${f(cy - 2)} L ${f(rx)} ${f(mid + 6 + op * 2)} Q ${f(cx)} ${f(mid + 9)} ${f(lx)} ${f(mid + 6 + op * 2)} Z" fill="${C.white}"/>
        <ellipse cx="${cx}" cy="${f(bot - 2)}" rx="${f(hw * 0.5)}" ry="${f(6 + op * 6)}" fill="${C.tongue}"/>
      </g>
      <path d="${shape}" fill="none" stroke="${C.ink}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M ${f(cx - 16)} ${f(bot + 9)} C ${f(cx - 6)} ${f(bot + 13)}, ${f(cx + 6)} ${f(bot + 13)}, ${f(cx + 16)} ${f(bot + 9)}" fill="none" stroke="${C.shade}" stroke-width="4" opacity="0.3" stroke-linecap="round"/>`;
  } else {
    out += `<path d="${upper}" fill="none" stroke="${C.ink}" stroke-width="4.6" stroke-linecap="round"/>
      <path d="M ${f(cx - 20)} ${f(my + 21)} C ${f(cx - 8)} ${f(my + 25)}, ${f(cx + 8)} ${f(my + 25)}, ${f(cx + 20)} ${f(my + 21)}" fill="none" stroke="${C.lip}" stroke-width="4" stroke-linecap="round"/>
`;
  }
  if (s > 0.3) {          // dimples at the corners; smile lines only on a big smile, so he doesn't look aged
    for (const sd of [-1, 1]) {
      const x = cx + sd * hw;
      out += `<path d="M ${f(x - sd * 2)} ${f(cy - 2)} q ${sd * 4} ${2} ${sd * 6} ${6}" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>` +
        (s > 0.7 ? `<path d="M ${f(cx + sd * 34)} ${f(402)} C ${f(cx + sd * 44)} ${f(408)}, ${f(x + sd * 6)} ${f(cy - 8)}, ${f(x + sd * 7)} ${f(cy + 1)}" fill="none" stroke="${C.shade}" stroke-width="2.6" opacity="${f(0.35 * (s - 0.7) / 0.3)}" stroke-linecap="round"/>` : '');
    }
  } else if (s < -0.3) {  // frown pulls the corners down
    for (const sd of [-1, 1]) {
      const x = cx + sd * hw;
      out += `<path d="M ${f(x)} ${f(cy)} q ${sd * 3} ${3} ${sd * 2} ${8}" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round" opacity="0.8"/>`;
    }
  }
  return out;
}

function tilak() {
  return `<path d="M 887 248 C 887 270, 888 289, 893 297 C 897 303, 905 303, 909 297 C 914 289, 915 270, 915 248" fill="none" stroke="${C.tilak}" stroke-width="4.4" stroke-linecap="round"/>
    <path d="M 901 265 C 906 274, 909 282, 901 295 C 893 282, 896 274, 901 265 Z" fill="${C.tilak}"/>
    <circle cx="901" cy="313" r="4" fill="${C.tilak}"/>`;
}

export function faceSVG(params = NEUTRAL, { scale = 4, id = 'rf' } = {}) {
  const p = { ...NEUTRAL, ...params };
  const [x, y, w, h] = VIEWBOX;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w * scale}" height="${h * scale}">
  <g id="tilak">${tilak()}</g>
  <g id="eyes">${eye(848, 338, -1, p, id + 'L')}${eye(954, 338, 1, p, id + 'R')}</g>
  <g id="brows">${brow(-1, p)}${brow(1, p)}</g>
  <g id="nose">${nose()}</g>
  <g id="mouth">${mouth(p).replaceAll('mclip', id + 'M')}</g>
</svg>`;
}

// In the browser: paint the face into a canvas (e.g. the head's three.js CanvasTexture) each time it changes.
export function paintFace(ctx, params, size = [960, 1040]) {
  const svg = faceSVG(params, { scale: size[0] / VIEWBOX[2] });
  const img = new Image();
  return new Promise((res) => {
    img.onload = () => { ctx.clearRect(0, 0, size[0], size[1]); ctx.drawImage(img, 0, 0, size[0], size[1]); res(); };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}
