// Bhava World: building places by hand. placeToCode() turns a place into definePlace() code, and
// PlaceEditor is the tap-to-build tool the playground uses (tap to place a piece, raise or lower
// the ground, cycle palettes, undo). Use it for a level editor in your own game.
import { PALETTES } from './registry.js';

export function placeToCode(place, name = 'my-place') {
  const p = { ...place };
  delete p.name;
  return `definePlace(${JSON.stringify(name)}, ${JSON.stringify(p)});`;
}

/** The pieces offered by the build bar: [type, label]. 'raise' and 'lower' change the ground. */
export const BUILD_PIECES = [
  ['tree', '🌳 Tree'], ['pine', '🌲 Pine'], ['palm', '🌴 Palm'], ['bush', '🌿 Bush'], ['flowers', '🌼 Flowers'], ['rock', '🪨 Rock'],
  ['boulder', '⛰ Boulder'], ['crag', '🗻 Crag'], ['hut', '🛖 Hut'], ['fire', '🔥 Fire'], ['lamp', '🪔 Lamp'], ['flag', '🚩 Flag'],
  ['raise', '⬆ Raise ground'], ['lower', '⬇ Lower ground'],
];

export class PlaceEditor {
  constructor(world, { piece = 'tree', step = 70 } = {}) { this.world = world; this.piece = piece; this.step = step; }

  /** Act on a tap at a pointer event: place this.piece there, or raise / lower the ground. Returns what it did. */
  tap(e) {
    const w = this.world, p = w.stage.toLocal(e);
    if (this.piece === 'raise' || this.piece === 'lower') {
      w.raise(p.x, this.piece === 'raise' ? this.step : -this.step);
      return 'Ground ' + (this.piece === 'raise' ? 'raised' : 'lowered');
    }
    const it = { type: this.piece, x: +(p.x / w.WW).toFixed(3) };
    if (this.piece === 'boulder') it.s = 1.6;
    w.add(it);
    return 'Placed ' + this.piece;
  }

  /** Switch the place to the next palette. Returns its name. */
  nextPalette() {
    const w = this.world, ks = Object.keys(PALETTES), cur = typeof w.place.palette === 'string' ? w.place.palette : ks[0];
    w.setPlace({ palette: ks[(ks.indexOf(cur) + 1) % ks.length] }, { keep: true });
    return w.place.palette;
  }

  undo() { this.world.undo(); }
  code(name = 'my-place') { return placeToCode(this.world.place, name); }
}
