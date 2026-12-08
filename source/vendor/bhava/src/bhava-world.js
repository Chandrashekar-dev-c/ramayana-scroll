/*!
 * Bhava World: painted watercolour places for Bhava.js characters.
 * Indoor halls, verandas and long side-scrolling landscapes, with time of day, weather that lands on
 * things, light, a camera, scene scripting and a place builder.
 *
 *   import * as Bhava from './bhava.js' (+ the figure files);
 *   import { World } from './bhava-world.js';
 *   const world = new World(Bhava, document.getElementById('scene'), { place: 'tataka-forest', time: 18 });
 *   world.cast('rama', { x: 0.3 });
 *   world.setWeather('rain');
 *
 * Your own loop: new World(Bhava, el, { autoRun: false }), then each frame world.update(dt); world.render().
 * Code lives in ./world/: registry (palettes, pieces, places), pieces, bake, terrain, atmosphere,
 * weather-fx, camera, clock, layers, render, story, editor, world.
 */
import './world/pieces.js';
export { World } from './world/world.js';
export { clearPlaceCache, BAKE_VERSION } from './world/cache.js';
export { CUTS } from './world/cuts.js';
export { PALETTES, PIECES, PLACES, definePalette, definePiece, definePlace } from './world/registry.js';
export { SCENES } from './world/places.js';
export { WEATHER, SKY, skyAt, sunAt } from './world/atmosphere.js';
export { PlaceEditor, BUILD_PIECES, placeToCode } from './world/editor.js';
export * as paint from './world/paint.js';
export { REALMS, defineRealm, BACKDROPS, defineBackdrop, LIFE, defineLife } from './world/realms.js';
export { STEPS, defineStep } from './world/story.js';
export { LevelEditor } from './world/level-editor.js';
export { Living, RESIDENT_LOOKS, defineResident } from './world/living.js';
