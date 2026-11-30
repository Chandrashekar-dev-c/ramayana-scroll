// The level: two painted places joined by an invisible cut inside the memory, so it plays as one shot.
// Each place is both a picture (definePlace items, painted once) and a set of shapes to stand on,
// built from the same numbers. World units: the screen is 1280 x 640, the flat ground line is y = 522.
// Up is smaller y. A place is 3.1 screens (3968 units) long.
import { definePlace } from 'bhava/bhava-world.js';
export const GY = 522, LEN = 3.1, WW = Math.round(1280 * LEN);
const Y = (h) => GY - h; // height above the ground line -> world y

/* ───────────────────────────── A: the misty forest at first light ───────────────────────────── */
const A = { name: 'fs-mist' };
A.terrain = [[0, 8], [400, 0], [900, 4], [1170, 0], [1200, -46], [1590, -46], [1622, 2], [1800, 24], [2000, 56], [2180, 62], [2236, 60], [2262, -430], [2866, -430], [2892, 62], [3100, 48], [3500, 26], [3968, 30]];
A.water = { x0: 1186, x1: 1606, y: GY + 22 };
A.solids = [
  { x0: 820, x1: 980, y: Y(46), bottom: GY + 4, art: 'log' },
  { x0: 1250, x1: 1310, y: Y(8), bottom: GY + 60, art: 'stone' },
  { x0: 1380, x1: 1440, y: Y(10), bottom: GY + 60, art: 'stone' },
  { x0: 1500, x1: 1560, y: Y(7), bottom: GY + 60, art: 'stone' },
  { x0: 1840, x1: 1940, y: Y(118), bottom: GY + 10, art: 'rock' },
  { x0: 3620, x1: 3720, y: Y(70), bottom: GY + 4, art: 'log' },
  { x0: 3860, x1: 3968, y: Y(420), bottom: GY + 40, art: 'none' }, // the thicket: the memory is the way on
];
A.platforms = [
  { x0: 2100, x1: 2370, y: 190, art: 'branch', name: 'near branch' },
  { x0: 2650, x1: 3000, y: 252, art: 'branch', name: 'far branch' },
];
A.climbs = [
  { x: 2122, y0: 196, y1: 462, art: 'trunk', top: { x: 2168, y: 190 } },
  { x: 2520, y0: -20, y1: 330, art: 'vine', swing: true },
  { x: 2992, y0: 258, y1: 468, art: 'trunk' },
];
A.checkpoints = [{ x: 160 }, { x: 1120 }, { x: 1650 }, { x: 2050 }, { x: 3060 }];
A.zones = [
  // the ravine: the camera sinks below Rama so the drop fills the frame, and looks ahead over the gap
  { x0: 2040, x1: 2960, y: 150, offset: 0.1, lead: 0.4, name: 'ravine', ease: 1.2 },
  // the jasmine: hold the frame still around the bush and the clearing ahead
  { x0: 3200, x1: 3968, lock: 3560, y: 20, name: 'clearing', ease: 0.9 },
];
A.jasmine = { x: 3300, y: Y(36) };
A.place = {
  kind: 'outdoor', palette: 'forest', length: LEN, time: 6.1, weather: 'cloudy', wind: 0.18,
  colors: { grass: '#6f7c4a', ground: '#7a7650', dirt: '#6e5e42', rock: '#6f6d66', water: '#4a6f7a' },
  sky: { clouds: 0.5 },
  background: [
    { type: 'fs-treeline', color: '#9aa8a6', height: 380, parallax: 0.12 },
    { type: 'fs-treeline', color: '#7f948a', height: 330, parallax: 0.28 },
    { type: 'fs-treeline', color: '#63786a', height: 280, parallax: 0.5 },
  ],
  water: { x0: A.water.x0, x1: A.water.x1, level: GY - A.water.y },
  terrain: { points: A.terrain, surfaces: [[0, 1186, 'grass'], [1186, 1606, 'dirt'], [1606, 2236, 'grass'], [2236, 2892, 'rock', { rough: 10 }], [2892, 3968, 'grass']] },
  life: [{ type: 'fireflies', count: 26, x0: 0.02, x1: 0.5, always: true }, { type: 'birds', count: 3 }],
  items: [
    { type: 'pine', x: 120, h: 420 }, { type: 'tree', x: 330, h: 380 }, { type: 'bush', x: 470 }, { type: 'tree', x: 640, h: 440 },
    { type: 'pine', x: 760, h: 360 }, { type: 'tree', x: 1060, h: 400 }, { type: 'reeds', x: 1180 }, { type: 'reeds', x: 1615 },
    { type: 'tree', x: 1700, h: 420 }, { type: 'pine', x: 1990, h: 380 }, { type: 'bush', x: 2010 },
    { type: 'tree', x: 3160, h: 430 }, { type: 'pine', x: 3420, h: 400 }, { type: 'tree', x: 3790, h: 460 }, { type: 'flowers', x: 3560, w: 200 },
    { type: 'fs-chasm', x0: 2250, x1: 2880, y: 440 },
    { type: 'fs-giant', x: 2122, y: Y(62), h: 600, w: 44, branches: [{ x0: 2110, x1: 2372, y: 190, t: 18 }] },
    { type: 'fs-giant', x: 2992, y: Y(52), h: 640, w: 50, branches: [{ x0: 3000, x1: 2470, y: -34, t: 22 }, { x0: 3000, x1: 2648, y: 252, t: 18 }] },
    { type: 'fs-vine', x: 2520, y0: -30, y1: 336 }, { type: 'fs-vine', x: 2602, y0: -26, y1: 150 }, { type: 'fs-vine', x: 2420, y0: -32, y1: 60 },
    { type: 'fs-thorn', x: A.jasmine.x, y: Y(36), s: 1 },
    { type: 'fs-thorn', x: 3880, y: Y(30), s: 1.6 }, { type: 'fs-thorn', x: 3940, y: Y(30), s: 1.9 },
    { type: 'fs-fern', x: 60, y: GY + 60, s: 1.2 }, { type: 'fs-fern', x: 1040, y: GY + 70, s: 1.1 }, { type: 'fs-fern', x: 1720, y: GY + 50, s: 1 },
    { type: 'fs-fern', x: 3150, y: GY + 60, s: 1.2 }, { type: 'fs-fern', x: 3760, y: GY + 60, s: 1 },
  ],
};
A.fg = [
  { x: 300, k: 'trunk', s: 1.2 }, { x: 760, k: 'fern', s: 1 }, { x: 1250, k: 'leaves', s: 1.1 }, { x: 1700, k: 'trunk', s: 1.4 },
  { x: 2250, k: 'leaves', s: 1.3, top: true }, { x: 2700, k: 'fern', s: 1.3 }, { x: 3180, k: 'trunk', s: 1.2 }, { x: 3600, k: 'leaves', s: 1, top: true }, { x: 4100, k: 'fern', s: 1.1 },
];
A.fgQuiet = [[4150, 5800]];
A.mist = [{ y: 470, p: 0.55, a: 0.55, s: 1.2, drift: 6 }, { y: 520, p: 0.85, a: 0.5, s: 1.4, drift: 10 }, { y: 600, p: 1.25, a: 0.35, s: 1.6, drift: 14, front: true }];
A.shafts = [{ x: 700, w: 140, a: 0.12 }, { x: 1500, w: 110, a: 0.1 }, { x: 2600, w: 180, a: 0.14 }, { x: 3500, w: 160, a: 0.16 }];

/* ───────────────────────────── B: sunrise, the river and the cliff ───────────────────────────── */
const B = { name: 'fs-sunrise' };
B.terrain = [[0, 30], [400, 24], [1000, 20], [1290, 20], [1322, -48], [1956, -48], [1988, 20], [2180, 22], [2196, 172], [2460, 176], [2476, 340], [2760, 342], [2780, -420], [2980, -420], [3000, 342], [3240, 344], [3268, -420], [3968, -420]];
B.water = { x0: 1306, x1: 1972, y: GY + 20 };
B.solids = [
  { x0: 560, x1: 650, y: Y(80), bottom: GY + 8, art: 'rock' },
  { x0: 700, x1: 800, y: Y(146), bottom: GY + 8, art: 'rock' },
  { x0: 850, x1: 980, y: Y(204), bottom: GY + 8, art: 'rock' },
  { x0: 1060, x1: 1170, y: Y(64), bottom: GY + 4, art: 'log' },
  { x0: 2840, x1: 2920, y: Y(340), bottom: Y(300), art: 'log' },
];
B.platforms = [];
B.movers = [
  { c: 1478, amp: 72, period: 5, phase: 0, w: 130, y: GY + 10, art: 'raft' },
  { c: 1768, amp: 72, period: 5, phase: Math.PI, w: 130, y: GY + 10, art: 'raft' },
];
B.climbs = [
  { x: 2182, y0: Y(172) + 8, y1: Y(22) - 6, art: 'vine', top: { x: 2226, y: Y(172) } },
  { x: 2462, y0: Y(340) + 8, y1: Y(176) - 6, art: 'vine', top: { x: 2506, y: Y(340) } },
];
B.checkpoints = [{ x: 240 }, { x: 1240 }, { x: 2040 }, { x: 2260 }, { x: 2560 }, { x: 3030 }];
B.zones = [
  // the cliff: Rama climbs into a frame that already shows the top, so the eye knows where it is going
  { x0: 2120, x1: 2560, y: -90, lead: 0.2, offset: 0.05, name: 'cliff', ease: 1.2 },
  // the view: the frame stops following and opens on the south, Rama small on the left
  { x0: 2940, x1: 3968, lock: 3460, y: -60, name: 'view', ease: 0.7 },
];
B.end = { x: 3110 };
B.place = {
  kind: 'outdoor', palette: 'forest', length: LEN, time: 6.9, weather: 'clear', wind: 0.25,
  colors: { grass: '#8a9448', ground: '#958a58', dirt: '#8a7650', rock: '#7a7464', water: '#4f8a94' },
  sky: { clouds: 0.6 },
  background: [
    { type: 'peaks', color: '#9fb0c8', height: 330, parallax: 0.05 },
    { type: 'hills', color: '#8aa0a8', height: 220, parallax: 0.12 },
    { type: 'fs-treeline', color: '#7f9a90', height: 200, parallax: 0.18, endCam: 2400 },
    { type: 'fs-valley', color: '#6f8a6a', height: 40, parallax: 0.36, start: 2450 },
    { type: 'fs-treeline', color: '#6f8a72', height: 300, parallax: 0.3, endCam: 2300 },
    { type: 'fs-treeline', color: '#55704f', height: 250, parallax: 0.5, endCam: 2250 },
  ],
  water: { x0: B.water.x0, x1: B.water.x1, level: GY - B.water.y },
  terrain: { points: B.terrain, surfaces: [[0, 1306, 'grass'], [1306, 1972, 'dirt'], [1972, 2180, 'grass'], [2180, 3968, 'rock', { rough: 6 }]] },
  life: [{ type: 'butterflies', count: 8, x0: 0.02, x1: 0.3 }, { type: 'birds', count: 5 }],
  items: [
    { type: 'tree', x: 90, h: 460 }, { type: 'pine', x: 340, h: 400 }, { type: 'flowers', x: 420, w: 160 }, { type: 'tree', x: 520, h: 420 },
    { type: 'pine', x: 1040, h: 380 }, { type: 'reeds', x: 1290 }, { type: 'reeds', x: 1990 }, { type: 'tree', x: 2060, h: 440 },
    { type: 'pine', x: 2330, h: 320, dy: 0 }, { type: 'pine', x: 2640, h: 300 }, { type: 'tree', x: 3020, h: 340 }, { type: 'flowers', x: 3150, w: 140 },
    { type: 'fs-face', x0: 2200, x1: 2766, y: Y(172) + 4, bottom: 700 }, { type: 'fs-face', x0: 2480, x1: 2766, y: Y(342) + 4, bottom: 700 }, { type: 'fs-face', x0: 2994, x1: 3262, y: Y(344) + 4, bottom: 700 },
    { type: 'fs-cliff', x: 2196, y0: Y(172), y1: Y(22), w: 60 }, { type: 'fs-cliff', x: 2476, y0: Y(340), y1: Y(176), w: 60 },
    { type: 'fs-vine', x: 2182, y0: Y(172) - 6, y1: Y(22) },
    { type: 'fs-vine', x: 2462, y0: Y(340) - 6, y1: Y(176) },
    { type: 'fs-cliff', x: 2766, y0: Y(342), y1: Y(-40), w: 50, dir: -1 }, { type: 'fs-cliff', x: 2994, y0: Y(342), y1: Y(-40), w: 50 }, { type: 'fs-cliff', x: 3262, y0: Y(344), y1: Y(-40), w: 60, dir: -1 },
    { type: 'fs-fern', x: 180, y: GY + 60, s: 1.1 }, { type: 'fs-fern', x: 1180, y: GY + 70, s: 1 }, { type: 'fs-fern', x: 2030, y: GY + 60, s: 1.2 },
  ],
};
B.fg = [{ x: 200, k: 'trunk', s: 1.3 }, { x: 900, k: 'leaves', s: 1.1, top: true }, { x: 1500, k: 'fern', s: 1.2 }, { x: 2100, k: 'trunk', s: 1.2 }, { x: 2700, k: 'fern', s: 1 }];
B.fgQuiet = [[4050, 5800]];
B.mist = [{ y: 500, p: 0.5, a: 0.3, s: 1.2, drift: 5 }];
B.shafts = [{ x: 260, w: 200, a: 0.22 }, { x: 800, w: 150, a: 0.18 }, { x: 1600, w: 240, a: 0.2 }, { x: 2350, w: 180, a: 0.18 }, { x: 3100, w: 300, a: 0.16 }];

// the art for solids and platforms comes from the same numbers
for (const L of [A, B]) {
  for (const s of L.solids) {
    if (s.art === 'log') L.place.items.push({ type: 'fs-log', x0: s.x0, x1: s.x1, y: s.y, r: Math.min(28, (s.bottom - s.y) / 2) });
    else if (s.art === 'stone') L.place.items.push({ type: 'fs-stone', x: (s.x0 + s.x1) / 2, w: s.x1 - s.x0, y: s.y, wy: L.water.y });
    else if (s.art === 'rock') L.place.items.push({ type: 'fs-rock', x0: s.x0, x1: s.x1, y: s.y, bottom: s.bottom + 20 });
  }
  L.place.zones = []; // the slice's director frames the shot (see director.js); the zones live on the level
  definePlace(L.name, L.place);
}
export const LEVELS = { A, B };
