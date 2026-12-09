// @ts-check
// The Jasmine Thread, chapter one of Ramayana Quest, as HD pixel art: backgrounds only, no characters.
// One long scene: place A (the misty forest at first light) then place B (sunrise, the river and the cliff),
// laid end to end the way the slice joins them with its invisible cut inside the memory. Every number of the
// level comes from the slice's level.js (world units: 1280 x 640 screen, ground line y 522); here 2 world units
// = 1 art px, so the frame is 640 x 320 (the slice's 2:1) and the whole level is 3968 px long.
// Colours: the person's 31-colour palette, nothing else (the lit frame is snapped to exactly these).
import {
  createApp, setFrame, bakeScene, layerStack, registerPalette, hexToLinear, mergeEnv, keyLight, withUrlEnv, Z,
  paintSurface, shapePoly, shapeRect, shapeBlob, shapeFn, shapeEllipse, formFlat, formPlane, formRound, formRelief, formFacet,
  patternOf, patternSum, treeTrunk, crownMass, cliffFace, Plate, ridgeline, crownBand, puffMass, cloudField, fogBank,
  createLife, createWind, createBlades, createStrands, makeStyle, hash2, valueNoise, OCC_CAST,
} from './engine/pixelcore.js';

/* ───────────── the palette (the person's, exactly) ───────────── */
const C = {
  deep_sepia: 0x3A2B24, soft_umber: 0x574237, warm_parchment: 0xF9F4E8, cream_paper: 0xF2E6D0, warm_sand: 0xE5D2B5,
  rama_light: 0xCED9ED, rama_mid: 0xB8C5DF, rama_shadow: 0x8E9BB5, sita_light: 0xF2C9A8, sita_mid: 0xE6B38A,
  sita_shadow: 0xC78E67, blush_tint: 0xD6887A, deep_vermilion: 0xB85327, burnt_saffron: 0xD97834, golden_ochre: 0xE8A85A,
  soft_marigold: 0xF4CA85, antique_gold: 0xCFA052, rudraksha_wood: 0x73422B, sunlit_moss: 0xC2CC8E, sage_leaf: 0xA5B57B,
  warm_olive: 0x84945B, forest_teal: 0x52685A, pine_slate: 0x3D524A, bark_taupe: 0x967B66, trunk_umber: 0x6E5443,
  deep_soil: 0x4E3A2E, mist_highlight: 0xDCE6E8, dusty_cerulean: 0x9EB9C7, muted_indigo: 0x6B7FA3, lilac_mist: 0xB8B0C9,
  lotus_pink: 0xE3A19E,
};
const PALETTE = Object.values(C);
registerPalette('jt', PALETTE);

// material ramps, dark → light, every step a palette colour
const BARK = [C.deep_sepia, C.deep_soil, C.trunk_umber, C.bark_taupe, C.warm_sand];
const LEAF = [C.pine_slate, C.forest_teal, C.warm_olive, C.sage_leaf, C.sunlit_moss];
const MOSS = [C.forest_teal, C.warm_olive, C.sage_leaf, C.sunlit_moss];
const EARTH = [C.deep_sepia, C.deep_soil, C.soft_umber, C.trunk_umber, C.bark_taupe];
const ROCK = [C.deep_sepia, C.soft_umber, C.trunk_umber, C.bark_taupe, C.warm_sand, C.cream_paper];
const STONE = [C.pine_slate, C.muted_indigo, C.rama_shadow, C.rama_mid, C.rama_light];
const WATER = [C.pine_slate, C.muted_indigo, C.rama_shadow, C.dusty_cerulean, C.mist_highlight];
const THORN = [C.deep_sepia, C.rudraksha_wood, C.soft_umber, C.trunk_umber];
const INK = [C.deep_sepia, C.soft_umber, C.pine_slate];

/* ───────────── the frame and the level, from the slice's numbers ───────────── */
const W = 640, H = 320;
const S = setFrame(W, H);
const GY = 522, LENW = 3968;                 // world: ground line, one place's length
const TOP = -300;                            // world y at the top of the scene
const SW = Number(new URLSearchParams(location.search).get("sw") || LENW), SH = 560;                 // scene px: A + B, 2 world units per px
const BX = LENW / 2;                         // where B starts, px
const px = (wx, place = 0) => Math.round(wx / 2 + (place ? BX : 0));
const py = (wy) => Math.round((wy - TOP) / 2);
const Y = (h) => GY - h;                     // height above the ground line → world y

const A = {
  terrain: [[0, 8], [400, 0], [900, 4], [1170, 0], [1200, -46], [1590, -46], [1622, 2], [1800, 24], [2000, 56], [2180, 62], [2236, 60], [2262, -430], [2866, -430], [2892, 62], [3100, 48], [3500, 26], [3968, 30]],
  water: { x0: 1186, x1: 1606, y: GY + 22 },
  logs: [{ x0: 820, x1: 980, y: Y(46), bottom: GY + 4 }, { x0: 3620, x1: 3720, y: Y(70), bottom: GY + 4 }],
  stones: [{ x0: 1250, x1: 1310, y: Y(8) }, { x0: 1380, x1: 1440, y: Y(10) }, { x0: 1500, x1: 1560, y: Y(7) }],
  rocks: [{ x0: 1840, x1: 1940, y: Y(118), bottom: GY + 30 }],
  giants: [
    { x: 2122, y: Y(62), h: 600, w: 44, branches: [{ x0: 2110, x1: 2372, y: 190, t: 18 }] },
    { x: 2992, y: Y(52), h: 640, w: 50, branches: [{ x0: 3000, x1: 2470, y: -34, t: 22 }, { x0: 3000, x1: 2648, y: 252, t: 18 }] },
  ],
  vines: [{ x: 2520, y0: -30, y1: 336 }, { x: 2602, y0: -26, y1: 150 }, { x: 2420, y0: -32, y1: 60 }],
  trees: [['pine', 120, 420], ['tree', 330, 380], ['tree', 640, 440], ['pine', 760, 360], ['tree', 1060, 400], ['tree', 1700, 420], ['pine', 1990, 380], ['tree', 3160, 430], ['pine', 3420, 400], ['tree', 3790, 460]],
  bushes: [470, 2010], reeds: [1180, 1615], flowers: [[3560, 200]],
  ferns: [[60, 1.2], [1040, 1.1], [1720, 1], [3150, 1.2], [3760, 1]],
  jasmine: { x: 3300, y: Y(36) },
  thicket: [[3880, 1.6], [3940, 1.9]],
  fg: [[300, 'trunk', 1.2], [760, 'fern', 1], [1250, 'leaves', 1.1], [1700, 'trunk', 1.4], [2250, 'leaves', 1.3], [2700, 'fern', 1.3], [3180, 'trunk', 1.2], [3600, 'leaves', 1]],
  shafts: [{ x: 700, w: 140, a: 0.12 }, { x: 1500, w: 110, a: 0.1 }, { x: 2600, w: 180, a: 0.14 }, { x: 3500, w: 160, a: 0.16 }],
};
const B = {
  terrain: [[0, 30], [400, 24], [1000, 20], [1290, 20], [1322, -48], [1956, -48], [1988, 20], [2180, 22], [2196, 172], [2460, 176], [2476, 340], [2760, 342], [2780, -420], [2980, -420], [3000, 342], [3240, 344], [3268, -420], [3968, -420]],
  water: { x0: 1306, x1: 1972, y: GY + 20 },
  rocks: [{ x0: 560, x1: 650, y: Y(80), bottom: GY + 16 }, { x0: 700, x1: 800, y: Y(146), bottom: GY + 16 }, { x0: 850, x1: 980, y: Y(204), bottom: GY + 16 }],
  logs: [{ x0: 1060, x1: 1170, y: Y(64), bottom: GY + 4 }, { x0: 2836, x1: 2924, y: Y(340), bottom: Y(300) }],
  rafts: [{ c: 1478, amp: 72, period: 5, phase: 0, w: 130 }, { c: 1768, amp: 72, period: 5, phase: Math.PI, w: 130 }],
  vines: [{ x: 2182, y0: Y(172) - 6, y1: Y(22) }, { x: 2462, y0: Y(340) - 6, y1: Y(176) }],
  trees: [['tree', 90, 460], ['pine', 340, 400], ['tree', 520, 420], ['pine', 1040, 380], ['tree', 2060, 440], ['pine', 2330, 320, Y(172)], ['pine', 2640, 300, Y(340)], ['tree', 3020, 340, Y(342)]],
  reeds: [1290, 1990], flowers: [[420, 160], [3150, 140, Y(344)]],
  ferns: [[180, 1.1], [1180, 1], [2030, 1.2]],
  fg: [[200, 'trunk', 1.3], [900, 'leaves', 1.1], [1500, 'fern', 1.2], [2100, 'trunk', 1.2], [2700, 'fern', 1]],
  shafts: [{ x: 260, w: 200, a: 0.22 }, { x: 800, w: 150, a: 0.18 }, { x: 1600, w: 240, a: 0.2 }, { x: 2350, w: 180, a: 0.18 }, { x: 3100, w: 300, a: 0.16 }],
};

/** ground height (px y of the top) at scene px x */
function groundAt(x) {
  const place = x >= BX ? 1 : 0, T = place ? B.terrain : A.terrain, wx = (x - (place ? BX : 0)) * 2;
  for (let i = 1; i < T.length; i++) if (wx <= T[i][0]) {
    const [x0, h0] = T[i - 1], [x1, h1] = T[i], t = (wx - x0) / Math.max(1, x1 - x0);
    return py(Y(h0 + (h1 - h0) * t));
  }
  return py(Y(T[T.length - 1][1]));
}
/** 0 in place A … 1 in place B, eased over the memory (scene px of the camera centre) */
const DAWN_END = px(3300), SUN_START = BX + 160;
const sunShare = (x) => { const t = Math.max(0, Math.min(1, (x - DAWN_END) / (SUN_START - DAWN_END))); return t * t * (3 - 2 * t); };

/* ───────────── planes ───────────── */
const STACK = layerStack({
  planes: [{ name: 'near', depth: 0.05, parallax: 0.75, detail: 0.9 }, { name: 'mid', depth: 0.5, parallax: 0.45, detail: 0.65 }, { name: 'far', depth: 1, parallax: 0.18, detail: 0.4 }],
  near: [{ name: 'fore', z: 0.14, parallax: 1.25 }],
  sky: { parallax: 0.1 },
  haze: { color: C.mist_highlight, near: C.lilac_mist, from: 0.14, to: 0.55 },
  quiet: true,
});
const PLAY = 'surface';
const plane = (n) => /** @type {any} */ (STACK.planes.find((p) => p.name === n));

/* ───────────── small helpers ───────────── */
const lerp = (a, b, t) => a + (b - a) * t;
/** a flat [x, y, …] polygon of the terrain between two scene x, closed down to `bottom` */
function terrainPoly(x0, x1, bottom) {
  const pts = [];
  for (let x = x0; x <= x1; x += 2) pts.push(x, groundAt(x));
  pts.push(x1, bottom, x0, bottom);
  return pts;
}
/** an ordered-dither pick between two values (4x4 Bayer, a function of the px) */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

/* ───────────── bake stages ───────────── */
/** the sky: dawn mist on the left, sunrise on the right, one banded field in the sky layer's own px */
const sky = {
  name: 'sky', paint(ctx) {
    const L = ctx.layers.sky, w = L.w, h = L.h;
    const DAWN = [C.rama_shadow, C.rama_mid, C.lilac_mist, C.rama_light, C.mist_highlight, C.cream_paper, C.warm_parchment];
    const SUN = [C.dusty_cerulean, C.rama_mid, C.rama_light, C.cream_paper, C.soft_marigold, C.sita_light, C.warm_parchment];
    const [lx0] = ctx.toLayer('sky', DAWN_END + W / 2 - 40, 0), [lx1] = ctx.toLayer('sky', SUN_START + W / 2, 0);
    const [sx, sy] = ctx.toLayer('sky', BX + 900, py(Y(140)));
    L.brush({ z: 1, occ: 0 });
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const wy = y + 6 * (valueNoise(x * 0.012, 0.5, 3) * 2 - 1);
      let v = Math.max(0, Math.min(1, wy / (h * 0.86))) * 6;
      const tb = Math.max(0, Math.min(1, (x - lx0) / Math.max(1, lx1 - lx0)));
      const sun = bayer(x, y) < tb;
      if (sun) { const d = Math.hypot((x - sx) / 150, (y - sy) / 90); if (d < 1) v = Math.min(6, v + 2.6 * (1 - d) * (1 - d)); }
      const f = v - Math.floor(v), i = Math.floor(v) + (bayer(x + 1, y + 2) < (f - 0.35) / 0.3 ? 1 : 0);
      const tones = sun ? SUN : DAWN;
      L.put(x, y, tones[Math.max(0, Math.min(6, i))]);
    }
    // clouds: a few long dawn streaks, warmer over the sunrise
    const P = new Plate(w, h);
    cloudField(P, { top: h * 0.12, bottom: h * 0.5, cover: 0.34, tones: { shade: 1, body: 2, lit: 3, rim: 4 }, cell: [120, 14], light: [-1, 0.3], seed: 11 });
    const P2 = new Plate(w, h);
    for (let i = 0; i < P.d.length; i++) if (P.d[i]) { const x = i % w; if (bayer(x, (i / w) | 0) < Math.max(0, Math.min(1, (x - lx0) / Math.max(1, lx1 - lx0)))) { P2.d[i] = P.d[i]; P.d[i] = 0; } }
    P.flush(L.brush({ z: 1, occ: 0 }), [C.lilac_mist, C.rama_light, C.mist_highlight, C.warm_parchment]);
    P2.flush(L.brush({ z: 1, occ: 0 }), [C.sita_light, C.soft_marigold, C.cream_paper, C.warm_parchment]);
    // the sun: a low disc behind the far hills of B
    for (let y = -14; y <= 14; y++) for (let x = -14; x <= 14; x++) { const d = Math.hypot(x, y); if (d <= 13) L.put(sx + x, sy + y + 30, d < 9 ? C.warm_parchment : C.cream_paper); }
  },
};

/** a forest wall in a Plate: trunks of a few widths and a hanging canopy, A only (x < xEnd) */
function forestWall(P, o) {
  const { gy, x0 = 0, x1, seed, trunkTones, canopy, gap = [10, 26], wide = [2, 6], top = 0 } = o;
  for (let x = x0 + 2, i = 0; x < x1; i++) {
    const w = wide[0] + Math.round(hash2(i, 2, seed) * (wide[1] - wide[0]));
    const tone = trunkTones[(hash2(i, 3, seed) * trunkTones.length) | 0];
    const lean = (hash2(i, 4, seed) - 0.5) * 0.04;
    for (let y = top; y < gy; y++) { const xx = Math.round(x + (gy - y) * lean); const ww = w + (y > gy - 6 ? 2 : 0); P.hspan(xx, xx + ww - 1, y, tone); }
    x += w + gap[0] + Math.round(hash2(i, 5, seed) * (gap[1] - gap[0]));
  }
  if (canopy) crownBand(P, { edge: canopy.edge, depth: canopy.depth, tones: canopy.tones, seed: seed + 1, size: canopy.size, gaps: 0.15, x0, x1: x1 + 20 });
}

/** far plane: A a pale misty forest wall, B the peaks and the hills to the south */
const far = {
  name: 'far', paint(ctx) {
    const pl = plane('far'), L = ctx.layers.far, w = L.w, h = L.h;
    const [bx] = ctx.toLayer('far', DAWN_END + W / 2 + 40, 0);
    const [, gy] = ctx.toLayer('far', 0, py(GY) - 10);
    const P = new Plate(w, h);
    forestWall(P, { gy, x1: bx, seed: 21, trunkTones: [1, 2], gap: [8, 20], wide: [2, 4], canopy: { edge: Math.round(gy * 0.42), depth: 30, size: 14, tones: { under: 2, body: 2, cap: 3 } } });
    P.rect(0, gy, bx, h - gy, 2);
    // B: lilac peaks, then two bands of round hills of trees
    const Q = new Plate(w, h);
    ridgeline(Q, { base: 0.36, amp: 0.3, tone: 4, lit: 5, seed: 23, freq: 0.01, ridge: 0.75, slope: 1.4, lightX: -1, x0: bx - 40 });
    crownBand(Q, { edge: Math.round(h * 0.5), depth: 30, tones: { under: 6, body: 6, cap: 7 }, seed: 25, up: true, size: 16, gaps: 0.05, x0: bx - 60 });
    for (let i = 0; i < Q.d.length; i++) if (Q.d[i] && (i % w) >= bx - 60) P.d[i] = Q.d[i];
    P.flush(L.brush({ z: pl.z, occ: 0 }), [C.rama_mid, C.rama_light, C.mist_highlight, C.lilac_mist, C.rama_light, C.dusty_cerulean, C.rama_mid]);
    // the valley south: a river of light far below, seen past the cliff of B
    const [vx0, vy] = ctx.toLayer('far', BX + px(2700), py(Y(-110)));
    L.brush({ z: pl.z, occ: 0 });
    for (let x = vx0; x < w; x++) {
      const yy = vy + Math.round(5 * Math.sin(x * 0.03) + 2 * Math.sin(x * 0.11));
      for (let y = yy - 30; y < yy; y++) L.put(x, y, C.dusty_cerulean);
      for (let k = 0; k < 3; k++) L.put(x, yy + k, k === 1 ? C.warm_parchment : C.mist_highlight);
      for (let y = yy + 3; y < h; y++) L.put(x, y, C.rama_mid);
    }
  },
};

/** mid plane: A a green-grey wall of trunks under a canopy, B round hills of trees */
const mid = {
  name: 'mid', paint(ctx) {
    const pl = plane('mid'), L = ctx.layers.mid, w = L.w, h = L.h;
    const [bx] = ctx.toLayer('mid', DAWN_END + W / 2 + 60, 0), [cx] = ctx.toLayer('mid', BX + px(2150), 0);
    const [, gy] = ctx.toLayer('mid', 0, py(GY) - 6);
    const P = new Plate(w, h);
    forestWall(P, { gy, x1: bx, seed: 31, trunkTones: [1, 2, 2], gap: [14, 34], wide: [3, 6], canopy: { edge: Math.round(gy * 0.36), depth: 40, size: 20, tones: { under: 1, body: 2, cap: 3 } } });
    P.rect(0, gy, bx, h - gy, 2);
    crownBand(P, { edge: gy - 70, depth: 40, tones: { under: 4, body: 4, cap: 5 }, seed: 33, up: true, size: 18, gaps: 0.1, x0: bx - 30, x1: cx });
    crownBand(P, { edge: gy - 30, depth: 40, tones: { under: 6, body: 6, cap: 4 }, seed: 35, up: true, size: 14, gaps: 0.1, x0: bx - 30, x1: cx });
    P.flush(L.brush({ z: pl.z, occ: 0 }), [C.forest_teal, C.rama_shadow, C.sage_leaf, C.sage_leaf, C.sunlit_moss, C.warm_olive]);
  },
};

/** near plane: the forest trees of each place, trunks rising out of the frame into a canopy */
const near = {
  name: 'near', paint(ctx) {
    const pl = plane('near'), L = ctx.layers.near, det = pl.detail;
    const put = (list, place, seed) => {
      for (const [i, t] of list.entries()) {
        const [kind, wx, hh, foot] = t;
        const [x, y] = ctx.toLayer('near', px(wx, place), py(foot ?? GY) + 4);
        const camTop = ctx.toLayer('near', 0, groundAt(px(wx, place)) - H * 0.84)[1];
        const sunny = place === 1 && wx < 2100;
        const hp = sunny ? Math.round(hh / 2 * 0.85) : Math.max(60, y - camTop + 10 - Math.round(hash2(i, 9, seed) * 30));
        L.brush({ z: pl.z, occ: 0 });
        if (kind === 'pine') {
          treeTrunk(L, { x, y, h: hp, w: 7, ramp: BARK, lean: (hash2(i, 3, seed) - 0.5) * 6, flare: 3, seed: seed + i, surface: true, detail: det });
          for (let k = 0; k < 6; k++) crownMass(L, { x: x + (hash2(i, k, seed) - 0.5) * 4, y: y - hp * (0.4 + k * 0.12), rx: Math.round(26 - k * 3.4), ry: 8, ramp: LEAF, body: 1, flat: 0.55, seed: seed + i * 7 + k });
        } else {
          const tr = treeTrunk(L, { x, y, h: hp, w: 9, ramp: BARK, lean: (hash2(i, 4, seed) - 0.5) * 8, flare: 5, limbs: 2, seed: seed + i, surface: true, detail: det });
          for (let k = 0; k < tr.tips.length; k += 2) crownMass(L, { x: tr.tips[k], y: tr.tips[k + 1], rx: 24, ry: 14, ramp: LEAF, body: 2, seed: seed + i * 5 + k });
          crownMass(L, { x: tr.top[0], y: tr.top[1], rx: 44, ry: 22, ramp: LEAF, body: 2, seed: seed + i * 11 });
        }
      }
    };
    put(A.trees, 0, 100); put(B.trees, 1, 200);
    for (const [i, wx] of A.bushes.entries()) { const [x, y] = ctx.toLayer('near', px(wx), py(GY)); crownMass(L.brush({ z: pl.z, occ: 0 }), { x, y: y - 8, rx: 20, ry: 11, ramp: LEAF, body: 2, seed: 300 + i }); }
  },
};

/** the play plane: ground, water, logs, stones, rocks, giant trees, branches, the chasm, cliffs, thorns */
const play = {
  name: 'play', paint(ctx) {
    const L = ctx.layers[PLAY], seed = ctx.seed;
    // the ground of both places, earth body with a grass crust; rock where the place is rock
    const isRock = (x) => (x >= px(2236) && x < px(2892)) || x >= BX + px(2180);
    for (const [x0, x1] of [[0, BX - 1], [BX, SW - 1]]) {
      const pts = terrainPoly(x0, x1, SH + 4), shp = shapePoly(pts);
      paintSurface(L, shp, formRelief({ shape: shp, round: 6, bumps: [[0.04, 6], [0.1, 2]], seed }),
        { ramp: EARTH, body: 1, pattern: patternOf('grain', { align: 'rows', seed: seed + 3 }), wear: 0.2, occ: 255, seed }, { z: Z.SURFACE });
    }
    // rock faces: the ravine walls and the cliffs of B, recut into facets
    const rockShape = shapeFn(0, 0, SW, SH, (x, y) => (isRock(x) && y > groundAt(x) - 1 ? 1 : 0));
    paintSurface(L, rockShape, formFacet(formRelief({ shape: rockShape, round: 8, bumps: [[0.05, 5]], seed: seed + 9 }), { cell: 14, seed }),
      { ramp: ROCK, body: 2, pattern: patternOf('cells', { cell: 10, cracks: 0.4, seed }), wear: 0.4, occ: 255, seed: seed + 9 }, { z: Z.SURFACE });
    // grass crust on the earth tops (not on rock, not under water)
    const inWater = (x) => (x >= px(A.water.x0) && x <= px(A.water.x1)) || (x >= px(B.water.x0, 1) && x <= px(B.water.x1, 1));
    const crust = shapeFn(0, 0, SW, SH, (x, y) => { const g = groundAt(x); return !isRock(x) && !inWater(x) && y >= g && y < g + 7 + ((hash2(x >> 2, 1, 5) * 4) | 0) ? 1 : 0; });
    paintSurface(L, crust, formPlane({ pitch: 55 }), { ramp: MOSS, body: 1, pattern: patternOf('marks', { amount: 0.3, seed }), occ: 255 }, { z: Z.SURFACE - 0.01, ztest: false });
    // water: stream (A) and river (B)
    for (const [wtr, place] of [[A.water, 0], [B.water, 1]]) {
      const x0 = px(wtr.x0, place), x1 = px(wtr.x1, place), y0 = py(wtr.y);
      const shp = shapeFn(x0, y0, x1 - x0, SH - y0, (x, y) => (y >= y0 && y < groundAt(x) + 40 ? 1 : 0));
      paintSurface(L, shp, formPlane({ pitch: 70, horizon: y0 - 60 }), { ramp: WATER, body: 2, pattern: patternOf('streaks', { along: 'u', cell: 2, seed }), occ: 0, light: { reflect: 0.5, receive: 0.6, gloss: 0.6 } }, { z: Z.SURFACE - 0.04, ztest: false });
    }
    // the chasm of A: a dark fall between the ravine walls
    // logs
    for (const [lg, place] of [...A.logs.map((l) => [l, 0]), ...B.logs.map((l) => [l, 1])]) {
      const x0 = px(lg.x0, place), x1 = px(lg.x1, place), y0 = py(lg.y), y1 = py(lg.bottom), r = (y1 - y0) / 2;
      const shp = shapeFn(x0 - 2, y0, x1 - x0 + 4, y1 - y0, (x, y) => { const ex = Math.min(x - x0 + 2, x1 + 2 - x); return ex > 0 && (ex > r * 0.6 || Math.hypot(r * 0.6 - ex, y - y0 - r) < r) ? 1 : 0; });
      paintSurface(L, shp, formRound({ of: 'cylinderX', box: [x0 - 2, y0, x1 - x0 + 4, y1 - y0], light: [-0.5, -1] }), { ramp: BARK, body: 2, pattern: patternOf('streaks', { along: 'u', cell: 2, seed }), wear: 0.3, occ: OCC_CAST }, { z: Z.PROP });
      // cut end rings
      const ex = x1 + 1, ey = y0 + r;
      paintSurface(L, shapeEllipse(ex, ey, Math.max(2, r * 0.45), r), formFlat(), { ramp: [C.trunk_umber, C.bark_taupe, C.warm_sand], body: 1, pattern: patternOf('none'), occ: OCC_CAST }, { z: Z.PROP - 0.01 });
    }
    // stepping stones
    for (const [i, st] of A.stones.entries()) {
      const cx = px((st.x0 + st.x1) / 2), y0 = py(st.y), wq = px(st.x1 - st.x0) / 2 + 2;
      const shp = shapeBlob(cx, y0 + 8, wq, 10, { seed: seed + i });
      paintSurface(L, shp, formRelief({ shape: shp, round: 5, bumps: [[0.06, 4]], seed: seed + i }), { ramp: STONE, body: 2, pattern: patternOf('grain', { seed }), wear: 0.4, occ: OCC_CAST, seed: seed + i }, { z: Z.PROP });
      const moss = shapeFn(cx - wq, y0 - 1, wq * 2, 3, (x, y) => (shpHas(shp, x, y) && !shpHas(shp, x, y - 2) ? 1 : 0));
      paintSurface(L, moss, formPlane({ pitch: 60 }), { ramp: MOSS, body: 2, occ: OCC_CAST }, { z: Z.PROP - 0.01, ztest: false });
    }
    // boulders (A's big rock, B's rock steps)
    for (const [rk, place, i] of [...A.rocks.map((r, i) => [r, 0, i]), ...B.rocks.map((r, i) => [r, 1, i + 4])]) {
      const x0 = px(rk.x0, place), x1 = px(rk.x1, place), y0 = py(rk.y), y1 = py(rk.bottom);
      const pts = [x0 - 3, y1, x0, y0 + 10, x0 + 6, y0 + 2, x0 + (x1 - x0) * 0.45, y0 - 1, x1 - 5, y0 + 1, x1 + 1, y0 + 9, x1 + 4, y1];
      const shp = shapePoly(pts);
      paintSurface(L, shp, formFacet(formRelief({ shape: shp, round: 6, bumps: [[0.05, 4]], seed: seed + i }), { cell: 9, seed: seed + i }), { ramp: ROCK, body: 2, pattern: patternOf('cells', { cell: 8, cracks: 0.5, seed }), wear: 0.4, occ: OCC_CAST, seed: seed + i }, { z: Z.PROP + 0.01 });
      const cap = shapeFn(x0, y0 - 2, x1 - x0, 5, (x, y) => (shpHas(shp, x, y) && !shpHas(shp, x, y - 3) ? 1 : 0));
      paintSurface(L, cap, formPlane({ pitch: 60 }), { ramp: MOSS, body: 1, occ: OCC_CAST }, { z: Z.PROP, ztest: false });
    }
    // giant trees with their branches (the climb and the high path over the ravine)
    for (const [i, g] of A.giants.entries()) {
      const x = px(g.x), y = py(g.y) + 4, hp = Math.round(g.h / 2), wq = Math.round(g.w / 2) + 6;
      treeTrunk(L.brush({ z: Z.WALL - 0.02, occ: OCC_CAST }), { x, y, h: hp, w: wq, top: wq * 0.6, ramp: BARK, flare: 10, knees: 3, seed: seed + 40 + i, surface: true });
      for (const [j, br] of g.branches.entries()) {
        const bx0 = px(br.x0), bx1 = px(br.x1), by = py(br.y), t = Math.round(br.t / 2) + 2, dir = Math.sign(bx1 - bx0);
        const pts = [bx0, by - t, bx1, by - 2, bx1, by + 1, bx0, by + t + 2];
        const shp = shapePoly(pts);
        paintSurface(L, shp, formRound({ of: 'cylinderX', box: [Math.min(bx0, bx1), by - t, Math.abs(bx1 - bx0), t * 2 + 2] }), { ramp: BARK, body: 2, pattern: patternOf('streaks', { along: 'u', cell: 2, seed }), wear: 0.3, occ: OCC_CAST }, { z: Z.WALL - 0.03 });
        const moss = shapeFn(Math.min(bx0, bx1), by - t - 2, Math.abs(bx1 - bx0), t + 2, (xx, yy) => (shpHas(shp, xx, yy + 1) && !shpHas(shp, xx, yy - 1) ? 1 : 0));
        paintSurface(L, moss, formPlane({ pitch: 60 }), { ramp: MOSS, body: 2, occ: OCC_CAST }, { z: Z.WALL - 0.04, ztest: false });
        // leaves at the far end
        crownMass(L.brush({ z: Z.WALL - 0.035, occ: 0 }), { x: bx1 + dir * 4, y: by - 8, rx: 16, ry: 9, ramp: LEAF, body: 2, seed: seed + 60 + i * 4 + j });
        void dir;
      }
      // the crown: mostly above the frame, a dark canopy edge
      crownMass(L.brush({ z: Z.WALL - 0.02, occ: 0 }), { x, y: y - hp, rx: 70, ry: 32, ramp: LEAF, body: 1, seed: seed + 70 + i });
    }
    // thorn bushes: the jasmine one and the thicket that closes A
    const thorn = (cx, cy, s, sd) => {
      L.brush({ z: Z.PROP + 0.02, occ: OCC_CAST });
      crownMass(L, { x: cx, y: cy, rx: Math.round(16 * s), ry: Math.round(11 * s), ramp: THORN, body: 1, gaps: 0.35, seed: sd });
      for (let k = 0; k < 14 * s; k++) { const a = hash2(k, 1, sd) * Math.PI * 2, r = (12 + hash2(k, 2, sd) * 6) * s, ex = cx + Math.cos(a) * r * 1.3, ey = cy + Math.sin(a) * r * 0.8; L.brush({ z: Z.PROP + 0.02, occ: 0 }); line(L, cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.5, ex, ey, C.deep_sepia); }
    };
    thorn(px(A.jasmine.x), py(A.jasmine.y) - 4, 1, 501);
    for (const [i, [wx, s]] of A.thicket.entries()) thorn(px(wx), py(GY) - 18 * s, s * 1.3, 510 + i);
    thorn(px(3910), py(GY) - 60, 2.2, 520);
    // jasmine flowers on the thorns
    for (let k = 0; k < 16; k++) {
      const fx = px(A.jasmine.x) + Math.round((hash2(k, 1, 77) - 0.5) * 34), fy = py(A.jasmine.y) - 4 + Math.round((hash2(k, 2, 77) - 0.6) * 22);
      L.brush({ z: Z.PROP + 0.01, occ: 0, emis: 40 });
      L.put(fx, fy, C.warm_parchment); L.put(fx + 1, fy, C.warm_parchment); L.put(fx, fy + 1, C.cream_paper); L.put(fx + 1, fy + 1, C.warm_parchment);
      if (k % 3 === 0) L.put(fx, fy - 1, C.soft_marigold);
    }
    L.brush({ z: Z.SURFACE, occ: 255, emis: 0 });
    // flowers on the meadow edges
    for (const [[wx, ww, foot], place] of [...A.flowers.map((f) => [f, 0]), ...B.flowers.map((f) => [f, 1])]) {
      for (let k = 0; k < ww / 6; k++) {
        const x = px(wx - ww / 2 + hash2(k, 3, 91) * ww, place), y = (foot ? py(foot) : groundAt(x)) - 2 - ((hash2(k, 4, 91) * 3) | 0);
        const c = [C.lotus_pink, C.warm_parchment, C.soft_marigold, C.blush_tint][(hash2(k, 5, 91) * 4) | 0];
        L.brush({ z: Z.PROP - 0.02, occ: 0 });
        L.put(x, y, c); L.put(x + 1, y, c); L.put(x, y + 1, C.warm_olive);
      }
    }
  },
};

/** the fore plane: dark framing ink in three unlit tones */
const fore = {
  name: 'fore', paint(ctx) {
    const L = ctx.layers.fore;
    const ink = (place, list, sd) => {
      for (const [i, [wx, k, s]] of list.entries()) {
        const [x] = ctx.toLayer('fore', px(wx, place), 0), [, gy] = ctx.toLayer('fore', 0, py(GY) + 40);
        L.brush({ z: 0.14, occ: 0 });
        const mat = (b) => ({ ramp: INK, body: b, light: { unlit: true }, occ: 0 });
        if (k === 'trunk') {
          const w = Math.round(14 * s), shp = shapeFn(x - w, 0, w * 2 + 8, L.h, (xx, yy) => Math.abs(xx - x - Math.sin(yy * 0.01 + i) * 4) < w * (0.55 + 0.25 * (yy / L.h)) ? 1 : 0);
          paintSurface(L, shp, formFlat(), { ...mat(0), pattern: patternOf('streaks', { along: 'v', cell: 3, seed: sd + i }) }, { z: 0.14 });
        } else if (k === 'fern') {
          for (let f = 0; f < 7; f++) {
            const a = -Math.PI / 2 + (f - 3) * 0.32, len = (40 + hash2(f, i, sd) * 20) * s;
            frond(L, x + (f - 3) * 4, gy, a, len, f % 2 ? INK[0] : INK[2]);
          }
        } else {
          for (let f = 0; f < 9; f++) {
            const lx = x + (f - 4) * 14 * s, ly = 0;
            frond(L, lx, ly, Math.PI / 2 + (hash2(f, i, sd) - 0.5) * 0.7, (30 + hash2(f, 2, sd) * 30) * s, f % 2 ? INK[0] : INK[2]);
          }
        }
      }
    };
    ink(0, A.fg, 600); ink(1, B.fg, 700);
  },
};

/* ───────────── raster helpers on a PixelBuf ───────────── */
/** does a shape hold (x, y) */
function shpHas(s, x, y) { const i = x - s.x, j = y - s.y; return i >= 0 && j >= 0 && i < s.w && j < s.h && s.m[j * s.w + i] > 0; }
/** a 1 px line */
function line(L, x0, y0, x1, y1, c) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let k = 0; k <= n; k++) L.put(Math.round(x0 + ((x1 - x0) * k) / n), Math.round(y0 + ((y1 - y0) * k) / n), c);
}
/** a fern frond / hanging leaf spray: a curved rib with paired leaflets, 2 px wide */
function frond(L, x, y, a, len, c) {
  let px_ = x, py_ = y;
  for (let k = 0; k < len; k++) {
    const t = k / len, aa = a + t * 0.6 * Math.sign(Math.cos(a) || 1);
    px_ += Math.cos(aa); py_ += Math.sin(aa);
    L.put(Math.round(px_), Math.round(py_), c); L.put(Math.round(px_) + 1, Math.round(py_), c);
    if (k % 4 === 0 && t > 0.1) {
      const ll = (1 - t) * 10 + 2;
      for (const sgn of [-1, 1]) { const na = aa + sgn * 1.1; for (let q = 0; q < ll; q++) { L.put(Math.round(px_ + Math.cos(na) * q), Math.round(py_ + Math.sin(na) * q), c); L.put(Math.round(px_ + Math.cos(na) * q), Math.round(py_ + Math.sin(na) * q) + 1, c); } }
    }
  }
}

/* ───────────── the light: dawn (A) and sunrise (B), blended along the level ───────────── */
const ENV_DAWN = mergeEnv({
  palette: 'jt',
  ambient: { near: hexToLinear(C.rama_mid).map((c) => c * 0.42), far: hexToLinear(C.mist_highlight).map((c) => c * 0.6), form: 0.3 },
  sun: { color: hexToLinear(C.cream_paper), intensity: 0.85, wrap: 0.7 },
  sky: { top: hexToLinear(C.rama_mid), bottom: hexToLinear(C.mist_highlight) },
  gi: { sky: [0.12, 0.13, 0.16] },
  litClamp: 0.95,
  bloom: { halo: 0, threshold: 0.95 },
  lights: { dither: 0.02 },
  grade: { dither: 0.04 },
}, keyLight({ azimuth: 120, elevation: 45 }));
const ENV_SUN = mergeEnv({
  palette: 'jt',
  ambient: { near: hexToLinear(C.rama_mid).map((c) => c * 0.36), far: hexToLinear(C.rama_light).map((c) => c * 0.55), form: 0.3 },
  sun: { color: hexToLinear(C.soft_marigold), intensity: 1.35, wrap: 0.7 },
  sky: { top: hexToLinear(C.dusty_cerulean), bottom: hexToLinear(C.cream_paper) },
  gi: { sky: [0.12, 0.12, 0.13] },
  litClamp: 1,
  bloom: { halo: 0, threshold: 0.95 },
  lights: { dither: 0.02 },
  grade: { dither: 0.04 },
}, keyLight({ azimuth: 160, elevation: 28 }));
const BASE_DAWN = withUrlEnv(STACK.apply(structuredClone(ENV_DAWN)));
const BASE_SUN = withUrlEnv(STACK.apply(mergeEnv(structuredClone(ENV_SUN), { fog: { layers: undefined } })));
/** a blend of two envs: numbers and number arrays mixed, everything else from `a` */
function blendInto(out, a, b, t) {
  for (const k of Object.keys(a)) {
    const va = a[k], vb = b?.[k];
    if (typeof va === 'number' && typeof vb === 'number') out[k] = lerp(va, vb, t);
    else if (Array.isArray(va) && Array.isArray(vb) && typeof va[0] === 'number') { out[k] = out[k] && Array.isArray(out[k]) ? out[k] : []; for (let i = 0; i < va.length; i++) out[k][i] = lerp(va[i], vb[i] ?? va[i], t); }
    else if (va && typeof va === 'object' && !Array.isArray(va) && vb && typeof vb === 'object') { out[k] = out[k] && typeof out[k] === 'object' ? out[k] : {}; blendInto(out[k], va, vb, t); }
    else out[k] = va;
  }
  return out;
}
const ENV = blendInto({}, BASE_DAWN, BASE_SUN, 0);

/* ───────────── the scene ───────────── */
/** camera: a plain { x, y } the renderer reads; it pans by itself and the person can drag it */
const cam = { x: 0, y: 0 };
const camY = (cx) => {
  // the frame rides the ground under its centre, lifted where the slice's camera zones lift it
  const mid = cx + W / 2;
  let g = Infinity;
  for (let d = -120; d <= 120; d += 12) g = Math.min(g, groundAt(Math.max(0, Math.min(SW - 1, mid + d))));
  let y = g - H * 0.84;
  const wz = (x0, x1, dy) => { if (mid > x0 && mid < x1) y += dy * Math.min(1, (mid - x0) / 60, (x1 - mid) / 60); };
  wz(px(2040), px(2960), 40);                   // the ravine: look down into the drop
  wz(BX + px(2120), BX + px(2560), -30);       // the cliff: show the top
  wz(BX + px(2940), SW, 10);                    // the view south
  return Math.max(0, Math.min(SH - H, y));
};

function level(app) {
  const DBG = new URLSearchParams(location.search);
  const ST = DBG.get('stages') ? [sky, far, mid, near, play, fore].filter((s) => DBG.get('stages').split(',').includes(s.name)) : [sky, far, mid, near, play, fore];
  const baked = bakeScene({ layers: STACK.layers, stages: ST, view: [W, H], size: [SW, SH], seed: 7 });
  const wind = createWind({ x: S.len(10), gust: S.len(16), seed: 7 });
  const life = createLife({ wind, view: [W, H], seed: 7, layers: STACK });
  // grass along the meadow tops, reeds at the water, vines from the branches and the cliffs
  for (let x = 4; x < SW - 8; x += 26) {
    const isR = (x >= px(2236) && x < px(2892)) || x >= BX + px(2180);
    const wet = (x >= px(A.water.x0) && x <= px(A.water.x1)) || (x >= px(B.water.x0, 1) && x <= px(B.water.x1, 1));
    if (isR || wet) continue;
    life.add(createBlades({ x, y: groundAt(x + 12) + 1, w: 24, preset: 'grass', colors: [C.warm_olive, C.sage_leaf, C.sunlit_moss], seed: x, density: 0.8 }));
  }
  for (const [wx, place] of [...A.reeds.map((r) => [r, 0]), ...B.reeds.map((r) => [r, 1])]) {
    const x = px(wx, place) - 10;
    life.add(createBlades({ x, y: groundAt(x + 10) + 2, w: 22, preset: 'reeds', colors: [C.forest_teal, C.warm_olive, C.antique_gold], seed: wx }));
  }
  for (const [v, place] of [...A.vines.map((v) => [v, 0]), ...B.vines.map((v) => [v, 1])]) {
    life.add(createStrands({ x: px(v.x, place), y: py(v.y0), w: 0, len: (v.y1 - v.y0) / 2, preset: 'vine', colors: [C.pine_slate, C.forest_teal, C.warm_olive, C.sage_leaf], seed: v.x, th: 2 }));
  }
  for (const g of A.giants) for (const br of g.branches) {
    const x0 = Math.min(px(br.x0), px(br.x1)) + 10, w = Math.abs(px(br.x1) - px(br.x0)) - 20;
    life.add(createStrands({ x: x0, y: py(br.y) + 6, w, len: 22, lenVar: 0.6, preset: 'vine', colors: [C.pine_slate, C.forest_teal, C.warm_olive, C.sage_leaf], seed: br.x0, density: 0.35 }));
  }

  // auto pan, drag to scrub, keys to step
  let t = 0, auto = true, hold = 0, speed = 34;
  const q = new URLSearchParams(location.search);
  const startX = Number(q.get('x') ?? 0);
  cam.x = Math.max(0, Math.min(SW - W, startX)); cam.y = camY(cam.x);
  if (q.has('x') && !q.has('play')) auto = false;
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('view'));
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { if (e.target !== canvas) return; drag = { x: e.clientX, cx: cam.x, moved: false }; hold = 4; });
  addEventListener('pointermove', (e) => { if (!drag) return; const k = W / canvas.clientWidth * 1.6; const nx = drag.cx - (e.clientX - drag.x) * k; if (Math.abs(e.clientX - drag.x) > 4) drag.moved = true; cam.x = Math.max(0, Math.min(SW - W, nx)); hold = 4; });
  addEventListener('pointerup', () => { if (drag && !drag.moved) { auto = !auto; hold = 0; } drag = null; });
  addEventListener('wheel', (e) => { cam.x = Math.max(0, Math.min(SW - W, cam.x + (e.deltaY + e.deltaX) * 0.5)); hold = 3; }, { passive: true });
  // walking: hold ← → / A D, or the on-screen buttons; Space or the ⏯ button toggles the auto walk
  const held = { l: false, r: false };
  const keyOf = (k) => (k === 'ArrowRight' || k === 'd' || k === 'D' ? 'r' : k === 'ArrowLeft' || k === 'a' || k === 'A' ? 'l' : '');
  addEventListener('keydown', (e) => { const k = keyOf(e.key); if (k) { held[k] = true; auto = false; e.preventDefault(); } if (e.key === ' ') { auto = !auto; hold = 0; e.preventDefault(); } });
  addEventListener('keyup', (e) => { const k = keyOf(e.key); if (k) held[k] = false; });
  const btn = (id, k) => { const el = document.getElementById(id); if (!el) return; const on = (v) => (e) => { e.preventDefault(); e.stopPropagation(); held[k] = v; if (v) auto = false; }; el.addEventListener('pointerdown', on(true)); for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(ev, on(false)); };
  btn('bl', 'l'); btn('br', 'r');
  const pb = document.getElementById('bp'); if (pb) pb.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); auto = !auto; hold = 0; });
  const help = document.getElementById('help'); if (help) setTimeout(() => help.classList.add('fade'), 7000);

  let ty = cam.y, share = -1;
  const rafts = B.rafts.map((r) => ({ ...r, x: 0 }));
  const motes = Array.from({ length: 70 }, (_, i) => ({ x: hash2(i, 1, 3) * px(3000), y: 0, ph: hash2(i, 2, 3) * 6.28, sp: 0.4 + hash2(i, 3, 3) }));
  const leaves = Array.from({ length: 24 }, (_, i) => ({ s: hash2(i, 4, 3), ph: hash2(i, 5, 3) }));
  const petals = Array.from({ length: 30 }, (_, i) => ({ s: hash2(i, 6, 3), ph: hash2(i, 7, 3) }));

  const S_RAFT = makeStyle({ z: Z.PROP - 0.02, occ: OCC_CAST, emis: 0 });
  const S_JAS = makeStyle({ z: Z.PROP - 0.03, occ: 0, emis: 120 });

  return {
    camera: cam,
    enter() { setTimeout(() => document.getElementById('load')?.remove(), 300); app.renderer.setEnvironment(ENV); app.renderer.preloadPalette('jt'); app.setLayers(baked); },
    update(dt) {
      t += dt;
      if (hold > 0) hold -= dt;
      if (held.l || held.r) { cam.x = Math.max(0, Math.min(SW - W, cam.x + (held.r ? 1 : -1) * 110 * dt)); }
      else if (hold > 0) {}
      else if (auto) { cam.x += speed * dt * (cam.x > SW - W - 2 ? 0 : 1); if (cam.x >= SW - W) cam.x = SW - W; }
      ty = camY(cam.x);
      cam.y += (ty - cam.y) * Math.min(1, dt * 1.5);
      cam.y = Math.round(cam.y * 4) / 4;
      const s = Math.round(sunShare(cam.x + W / 2) * 32) / 32;
      if (s !== share && !DBG.has('noenv')) { share = s; blendInto(ENV, BASE_DAWN, BASE_SUN, s); app.renderer.setEnvironment(ENV); }
      for (const r of rafts) r.x = r.c + Math.sin((t / r.period) * Math.PI * 2 + r.phase) * r.amp;
      life.update(dt, cam);
    },
    time(tt) { t = tt; },
    render(r) {
      if (DBG.has('norender')) return;
      const b = r.batch, fx = r.fx, cx = cam.x, cy = cam.y;
      life.draw(b, 0, r.camera);
      // drifting log rafts on the river of B
      for (const rf of rafts) {
        const x0 = Math.round(px(rf.x - rf.w / 2, 1)), x1 = Math.round(px(rf.x + rf.w / 2, 1)), y = py(GY + 10) - 3 + Math.round(Math.sin(t * 1.3 + rf.phase));
        b.style(S_RAFT);
        b.capsule(x0, y, x1, y, 5, 5, C.trunk_umber);
        b.capsule(x0 + 2, y - 3, x1 - 2, y - 3, 2, 2, C.bark_taupe);
      }
      life.draw(b, 1);
      // the water: a moving shimmer and glints
      for (const [wtr, place] of [[A.water, 0], [B.water, 1]]) {
        const x0 = px(wtr.x0, place), x1 = px(wtr.x1, place), y0 = py(wtr.y);
        if (x1 < cx - 10 || x0 > cx + W + 10) continue;
        fx.style({ blend: 'alpha', z: Z.SURFACE - 0.05 });
        fx.shimmer(x0, y0, x1 - x0, 30, 1, Math.floor(t * 6));
        fx.style({ blend: 'add' });
        for (let k = 0; k < (x1 - x0) / 9; k++) {
          const gx = x0 + ((k * 37 + Math.floor(t * 8 + k) * 3) % (x1 - x0)), gy = y0 + 2 + ((k * 7) % 22);
          if (((Math.floor(t * 4) + k) % 5) < 2) fx.rect(gx, gy, 3 + (k % 3), 1, hexToLinear(C.mist_highlight), 0.4);
        }
      }
      fx.resetStyle();
      // the mist: three bands in A, thinning toward sunrise, drifting
      const dawn = 1 - share;
      fx.style({ blend: 'mix', air: true });
      fx.veilStyle({ levels: 3, cell: [70, 10], grain: 0.7, edge: 0.6, dither: 0.25, parallax: 1, seed: 3 });
      const mistC = hexToLinear(C.mist_highlight), warmC = hexToLinear(C.cream_paper);
      const mc = mistC.map((c, i) => lerp(c, warmC[i], share));
      const bands = [[py(470), 0.5 * dawn + 0.18, 14, 6], [py(520), 0.32 * dawn + 0.1, 18, 10], [py(560), 0.18 * dawn + 0.05, 12, 14]];
      for (const [y, a, hh, drift] of bands) fx.veilRect(cx - 20, y - hh, W + 40, hh * 2, mc, a, t * drift, 0);
      // mist sinking into the ravine
      if (cx + W > px(2236) && cx < px(2892)) { fx.veilStyle({ levels: 3, cell: [40, 16], grain: 0.6, edge: 0.4, seed: 5 }); fx.veilRect(px(2250), py(680), px(2880) - px(2250), 160, hexToLinear(C.lilac_mist), 0.7, t * 4, 0); }
      fx.resetStyle();
      // shafts of light: soft beams in the air
      fx.style({ blend: 'add', air: true });
      for (const [list, place, k] of [[A.shafts, 0, 1], [B.shafts, 1, 1.2]]) for (const sh of list) {
        const x = px(sh.x, place);
        if (x < cx - 200 || x > cx + W + 200) continue;
        const a = sh.a * k * (0.8 + 0.2 * Math.sin(t * 0.4 + x));
        const col = hexToLinear(place ? C.soft_marigold : C.cream_paper);
        fx.band(x + 60, cy - 10, x - 40, cy + H * 0.9, sh.w / 3, sh.w / 1.6, col, a * 0.7);
      }
      fx.resetStyle();
      // fireflies over the dawn forest, dust motes in the sunrise
      fx.style({ blend: 'add', air: true });
      for (const [i, m] of motes.entries()) {
        const x = Math.round(m.x + Math.sin(t * 0.3 * m.sp + m.ph) * 20), y = Math.round(groundAt(Math.max(0, x)) - 20 - 30 * (0.5 + 0.5 * Math.sin(t * 0.2 * m.sp + i)));
        if (x < cx || x > cx + W) continue;
        const on = 0.5 + 0.5 * Math.sin(t * 2 * m.sp + m.ph);
        if (on > 0.3) fx.point(x, y, 2, hexToLinear(C.soft_marigold), on * 0.8 * (1 - share));
      }
      // falling leaves (everywhere) and petals in the sunrise
      for (const [i, l] of leaves.entries()) {
        const T = 14, u = ((t / T + l.ph) % 1), x = Math.round(cx + ((l.s * 977 + u * 60) % W) + Math.sin(u * 12 + i) * 8), y = Math.round(cy + u * (H + 20) - 10);
        fx.style({ blend: 'alpha' }); fx.rect(x, y, 2, 1 + ((Math.floor(t * 5 + i) % 2)), hexToLinear(i % 3 ? C.golden_ochre : C.sage_leaf), 0.9);
      }
      for (const [i, p] of petals.entries()) {
        const u = ((t / 11 + p.ph) % 1), x = Math.round(cx + ((p.s * 1213 - u * 120) % W + W) % W), y = Math.round(cy + u * H + Math.sin(u * 9 + i) * 6);
        if (share > 0.05) fx.rect(x, y, 2, 1, hexToLinear(i % 2 ? C.warm_parchment : C.lotus_pink), share);
      }
      fx.resetStyle();
      // the jasmine: the golden memory light breathes over the thorns
      const jx = px(A.jasmine.x), jy = py(A.jasmine.y) - 6;
      if (jx > cx - 200 && jx < cx + W + 200) {
        const k = 0.75 + 0.25 * Math.sin(t * 1.6);
        r.addLight({ x: jx, y: jy - 10, radius: 110, color: hexToLinear(C.golden_ochre).map((c) => c * 1.1 * k), kind: 'point', soft: true, intensity: 0.6 });
        fx.style({ blend: 'add' });
        for (let k2 = 0; k2 < 18; k2++) {
          const u = ((t * 0.12 + k2 / 18) % 1), x = Math.round(jx + Math.sin(k2 * 2.1 + t * 0.7) * (8 + u * 30)), y = Math.round(jy - u * 70);
          fx.point(x, y, 1 + (k2 % 2), hexToLinear(C.soft_marigold), (1 - u) * 0.9);
        }
        fx.resetStyle();
        b.style(S_JAS);
      }
      // the sun at the view: warm rim light
      life.drawFx(fx);
    },
    inspect() { return { camX: Math.round(cam.x), camY: Math.round(cam.y), share, auto }; },
    boxes() { return []; },
  };
}

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('view'));
const app = await createApp({ canvas, width: W, height: H, seed: 7, scenes: { level }, initial: 'level', rendererOptions: { depth: STACK.depth, ...(new URLSearchParams(location.search).has('full') ? {} : { nopasses: 'gi,sun' }) } });
if (typeof app.renderer.setAutoQuality === "function" && !new URLSearchParams(location.search).has("q")) app.renderer.setAutoQuality(true);
app.start();
canvas.focus();
