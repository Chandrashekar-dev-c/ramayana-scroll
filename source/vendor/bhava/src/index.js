/*!
 * Bhava.js: expressive hand-drawn characters driven by rasa emotions.
 * One import for the whole character library. The painted world is a separate entry
 * (bhava-js/world) because it has its own World and PALETTES.
 */
export * from './bhava-addons.js';    // defineAddon, use, remove, hooks, addons: one known way to extend Bhava
export * from './bhava-frame.js';     // frame: one frame and one clock for everything
export * from './bhava-memory.js';    // memory: one memory manager and budget
export * from './bhava-quality.js';   // quality: one quality controller (high / medium / low)
export * from './bhava-replay.js';    // seed, record, replay, measure: repeatable runs, speed and memory tests
export * from './bhava-profiler.js';  // showProfiler(): on-screen frame, work, memory and quality numbers
export * from './bhava.js';            // Stage, emotions (PRESETS), the look (eyes, brows, marks), Character
export * from './bhava-figure.js';     // Figure, defineCharacter, the cast, Cast, Story
export * from './bhava-angles.js';     // drawn front / 3/4 / side / back views
export * from './bhava-angle-parts.js';// turned drawings of every part
export * from './bhava-poses.js';      // sit, kneel, carry, give, embrace, throw, blendPose
export * from './bhava-combat.js';     // figure.strike(), WEAPONS, MOVES
export * from './bhava-reactions.js';  // block, dodge, stumble, fall, getUp, reach, watchChar
export * from './bhava-acting.js';     // lip sync, speak, emotion walks, idle loops (setActing)
export * from './bhava-actor.js';      // Actor, Arena (canvas game fighters)
import './bhava-actor-drawn.js';       // Arena fighters wear the drawn angle models
import './bhava-actor-gl.js';          // Arena renderer: 'webgl'
export * from './bhava-gl.js';         // GLSprites (stand-alone WebGL sprite batcher)
export * from './bhava-crowd.js';      // Crowd (hundreds of characters, contagion)
export * from './bhava-save.js';       // figure.toJSON(), figureFromJSON, arena.save() / load(): save games
export * from './bhava-animals.js';    // new Animal(stage, 'deer'), horse.mount(rama), AnimalLoops for herds and flocks
export * from './bhava-npc.js';       // npc(fig, routine), group(stage, members), npcs(stage).sleepBeyond
export * from './bhava-story.js';     // fig.hold/give/drop/pickUp, moment(), divine(), lightingMood()
export * from './bhava-preview.js';   // PhonePreview(el, { device, slow }), DEVICES
