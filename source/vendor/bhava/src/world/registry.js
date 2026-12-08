// Bhava World: the content registries. Everything a place is made of is data registered here,
// so new palettes, pieces and places never need engine changes.

/** Named colour sets. A place picks one with `palette`, and can override any colour with `colors`. */
export const PALETTES = {
  palace:{wall:"#ead6ad",wallDark:"#c9a874",trim:"#b5562e",gold:"#d9a43a",floor:"#d3b388",floorLine:"#a8805a",stone:"#e2d3b4",wood:"#6b4a33",cloth:"#a8402a",cloth2:"#d8742f",ceiling:"#7a4a2e",hillFar:"#a9b8bc",hillMid:"#93a7a2",meadow:"#b9b06e",ground:"#c2b27a",grass:"#9aa55a",sand:"#e6d3a0",rock:"#9a948a",snow:"#f4f6f8",dirt:"#b39b6a",water:"#5f94a8",foliage:["#4f6e34","#6a8a3e","#86a04a","#5d7a34"],flowers:["#e8b4c8","#f2d06a","#ffffff"],thatch:"#bb9a52"},
  ashram:{wall:"#d4b98c",wallDark:"#a8895c",trim:"#8a5a2e",gold:"#c9a23a",floor:"#c2a474",floorLine:"#97784a",stone:"#c9b896",wood:"#5e4330",cloth:"#c8742f",cloth2:"#e0a040",ceiling:"#5e4330",hillFar:"#a3b3b4",hillMid:"#8fa39f",meadow:"#a9a65e",ground:"#b4a86a",grass:"#93a052",sand:"#e2cf9c",rock:"#8f8d82",snow:"#f4f6f8",dirt:"#a8905e",water:"#5a8fa0",foliage:["#3e5e32","#557a3a","#6f8a3a","#7d8f3f"],flowers:["#f2a03a","#f2d06a","#e8e0f0"],thatch:"#b8964a"},
  forest:{wall:"#cbb48c",wallDark:"#9a8460",trim:"#6b4a33",gold:"#c9a23a",floor:"#a89a6a",floorLine:"#807048",stone:"#9a9a8c",wood:"#4f3a2a",cloth:"#a8552a",cloth2:"#c8742f",ceiling:"#4f3a2a",hillFar:"#8a9c98",hillMid:"#6f8670",meadow:"#7e8a52",ground:"#8f8a58",grass:"#7e8a48",sand:"#d8c896",rock:"#7d7a70",snow:"#eef2f5",dirt:"#8a7650",water:"#4f7f8a",foliage:["#2f4a2a","#3e5e32","#4f6e34","#5d6a30"],flowers:["#d86a4a","#f2d06a","#ffffff"],thatch:"#a88a4a"},
  coast:{wall:"#e2d0a8",wallDark:"#b89a6a",trim:"#3a7a8a",gold:"#d9a43a",floor:"#d8c094",floorLine:"#a88a5a",stone:"#d8ccb0",wood:"#7a5a3a",cloth:"#2e7a8a",cloth2:"#e08a3a",ceiling:"#6a4a30",hillFar:"#9fb6c2",hillMid:"#86a8a4",meadow:"#a8b06a",ground:"#c8b47a",grass:"#97a75a",sand:"#ecdcae",rock:"#9a958c",snow:"#f4f6f8",dirt:"#b89c6a",water:"#3f8fa8",foliage:["#4a7a3a","#5e8e40","#7aa04a"],flowers:["#f2c0d0","#ffffff","#f2d06a"],thatch:"#c4a462"},
  mountain:{wall:"#cfc2a8",wallDark:"#a8987a",trim:"#6b4a33",gold:"#c9a23a",floor:"#b0a48a",floorLine:"#857a62",stone:"#b8b2a4",wood:"#4f3a2a",cloth:"#a8402a",cloth2:"#d8742f",ceiling:"#4f3a2a",hillFar:"#a8b4c6",hillMid:"#8f9cae",meadow:"#8a9468",ground:"#9a9068",grass:"#87935a",sand:"#d8c896",rock:"#8c8880",snow:"#f2f5f8",dirt:"#9a8460",water:"#5a86a0",foliage:["#2e4a34","#3a5a3c","#4a6a42"],flowers:["#c8a0e0","#ffffff","#f2d06a"],thatch:"#a88a4a"}
};
/** Add a palette: any colours you give, the rest taken from `base`. */
export function definePalette(name, colors, base = 'forest') { PALETTES[name] = { ...PALETTES[base], ...colors }; return PALETTES[name]; }

/**
 * Pieces are the things a place is built from (wall, tree, hut, fire...).
 * def = { layer: 'back' | 'front' | 'sway' | 'auto', flat?: true (ignores terrain), paint(g, item, ctx), size?(item, S) }
 * 'sway' pieces are painted once into their own sprite (size() gives it) and bend in the wind.
 */
export const PIECES = {};
export function definePiece(type, def) { PIECES[type] = def; }

/** Places: { kind: 'outdoor' | 'indoor' | 'veranda', palette, colors, length, sky, light, background, water, terrain, items } */
export const PLACES = {};
export function definePlace(name, spec) { PLACES[name] = { name, ...spec }; return PLACES[name]; }
