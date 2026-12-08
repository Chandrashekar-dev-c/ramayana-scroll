# Bhava.js

Expressive, hand-drawn characters driven by **rasa** emotions (hasya, karuna, raudra, veera, adbhuta and the rest of the navarasa).
Every character is drawn separately from the front, three-quarter, side and back, with cloth and hair that lag and flutter,
Indian eyes and bow brows, folk-art emotion marks, keyed strikes, game fighters, crowds of hundreds and painted watercolour places.

Bhava is **engine-agnostic**. It draws, animates and tells you what happened (events). Your game owns the rules:
hit boxes, health, combos, input and the game loop. Use it on its own, or under a game engine such as Phaser.

```
src/                    the library (plain ES modules, no build step needed with a bundler)
  index.js              one import for the whole character library
  bhava.js              Stage, emotion engine (PRESETS), the pencil World, Character, helpers
  bhava-look.js         face tables: almond eyes, kajal flick, bow brows, emotion marks (re-exported by bhava.js)
  bhava-figure.js       Figure (the SVG rig), parts, poses, the built-in cast, Cast, Story
  bhava-angles.js       separately drawn front / 3/4 / side / back views, turns, jumps, dust
  bhava-angle-parts.js  turned drawings of every part (hair, headwear, garments, props)
  bhava-combat.js       figure.strike(): keyed strikes with smears and impacts, WEAPONS, MOVES
  bhava-actor.js        Actor and Arena: canvas game fighters at a fixed 120 Hz step
  bhava-actor-drawn.js  Arena fighters wear the drawn angle models (side-effect import)
  bhava-actor-gl.js     Arena WebGL renderer (side-effect import)
  bhava-gl.js           GLSprites: a small WebGL sprite batcher, usable on its own
  bhava-crowd.js        Crowd: hundreds of characters baked to an atlas, WebGL2 instanced, emotional contagion
  bhava-world.js        painted watercolour places (separate entry: bhava-js/world)
  world/                the painted world's modules
  addons/bhava-ravana.js  optional: ten-headed Ravana (prototype)
examples/playground/    the playground page (Figures, World, Living world, Create, Story, Arena, Crowd, API tabs)
scripts/build.mjs       builds dist/ (script-tag bundles and the one-file playground)
test/                   npm test: loads the library and every playground tab in headless Chromium
```

**New here?** Read [docs/GUIDE.md](docs/GUIDE.md): what is in Bhava, which piece to use for which job, how to wire it into a game loop or engine, how to build levels and stories, and how to keep a game fast on phones.

## Install

Bhava is not on npm yet. Use it straight from your GitHub repository:

```
npm install github:<your-user>/<your-repo>
```

or copy the folder into your project and `npm install` inside it. It needs four small runtime libraries, installed for you:
`gsap` (with its DrawSVGPlugin), `perfect-freehand`, `roughjs` and `simplex-noise`.

To work on Bhava itself (Node.js 18 or newer):

```
npm install
npm run build      # dist/bhava.min.js, dist/bhava-world.min.js, dist/bhava-ravana.min.js, dist/playground/index.html
npm test           # build + headless check (needs: npm i -D playwright && npx playwright install chromium)
```

Open `dist/playground/index.html` by double-clicking it. It is one self-contained file and works offline.

## Quick start

With a bundler (Vite, esbuild, webpack):

```js
import { Stage, Figure } from 'bhava-js';

const stage = new Stage(document.getElementById('game'), { width: 1200, height: 700, groundY: 540 });
const rama  = new Figure(stage, 'rama', { x: 300, scale: 1.2 });
rama.angleMode = 'auto';             // front at rest, side when acting
await rama.walkTo(600);
await rama.jump({ height: 80 });
rama.feel('hasya', 0.8);
await rama.strike();                 // his own move (shoot); strike('slash') picks one
```

With a script tag (after `npm run build`):

```html
<div id="game"></div>
<script src="dist/bhava.min.js"></script>
<script>
  const { Stage, Figure } = Bhava;
  const stage = new Stage(document.getElementById('game'));
  new Figure(stage, 'sita', { x: 400 }).feel('shringara');
</script>
```

Entry points:

| Import | What you get |
| --- | --- |
| `bhava-js` | Everything for characters: Stage, Figure, angles, strikes, Arena/Actor (drawn + WebGL), Crowd, GLSprites, emotions, the look |
| `bhava-js/world` | The painted watercolour World, places, palettes, weather, the place editor |
| `bhava-js/ravana` | Optional ten-headed Ravana add-on |
| `bhava-js/src/<file>.js` | One module at a time, if you want a smaller bundle |
| `dist/*.min.js` | Script-tag builds: `window.Bhava`, `window.BhavaWorld`, `window.BhavaRavana` |

Note that there are two different things called `World`: `World` from `bhava-js` is the pencil world that draws itself
stroke by stroke; `World` from `bhava-js/world` is the painted watercolour place.

## Hooking Bhava into your game

**Your own loop.** By default the Stage runs on gsap's ticker. To drive it from your game loop instead:

```js
const stage = new Stage(el, { autoRun: false });
function frame(dt) {           // dt in seconds
  // ...your input, physics, hit boxes, health...
  stage.update(dt);            // Bhava moves and draws every character, fighter and crowd on this stage
}
```

The painted world does the same with `new World(Bhava, el, { autoRun: false })` then `world.update(dt); world.render()`.
Acting tweens (a reaction's overshoot, a speech bubble) still use gsap's own clock, which is a requestAnimationFrame;
if you also want those on your clock, call `gsap.ticker.remove(gsap.updateRoot)` and `gsap.updateRoot(seconds)` yourself
(`gsap` is exported by `bhava-js`).

**One frame, one clock.** Every Stage (and the World, Arena and Crowd on it) is a system of one shared `frame`.
To drive all of it, and every gsap tween, from your loop with a single clock:

```js
import { frame } from 'bhava-js';
frame.useOwnLoop(gsap);                    // Bhava stops ticking on its own; tweens follow frame.tick too
frame.add({ name: 'game', fixed: true, update(dt) { /* your logic at a steady 1/60 s */ } });
function loop(dt) { frame.tick(dt); }      // dt in seconds, once per frame
```

`stage.update(dt)` with `autoRun: false` still works too. A host engine (Phaser, your own) can call either.

**Events, not rules.** Bhava tells you what happened and leaves the consequences to you:

```js
rama.on('strike', ({ phase, x, y, power, targets }) => {
  if (phase === 'impact') myGame.resolveHit(rama, x, y, power);   // your hit box, your damage
});
arena.on('hit', ({ by, target, dmg }) => hud.flash(target));
arena.on('ko', ({ actor }) => myGame.score(actor));
stage.on('tap', (p) => player.walkTo(p.x));
```

Arena Actors can be driven entirely from your own input: `actor.move(dir)`, `actor.jump()`, `actor.attack()`, `actor.dodge()`,
`actor.takeHit({ from, dmg, knock })`. The built-in `brain: 'enemy'` and `arena.bindKeys()` exist for demos; leave them out in a real game.

## API

### Stage (`bhava.js`)
The SVG paper every character and world lives on. Runs one ticker for all of them.

| Call | What it does |
| --- | --- |
| `new Stage(el, { width, height, groundY, horizon, boil, seed, wind, quality, step, background, autoRun })` | Make the paper inside `el`. `boil` turns on hand-drawn line boil; `quality: 'auto'` drops boil when frames get slow; `step: 'auto' \| 'ones' \| 'twos'` draws characters on twos on slow devices; `autoRun: false` for your own loop. |
| `stage.update(dt)` | Advance one frame (seconds). Use with `autoRun: false`. |
| `stage.on('tick', ({ time, dt }) => …)` | Called each frame. Also `off`, `emit`, and `'tap'`, `'quality'` events. |
| `stage.toLocal(pointerEvent)` | Screen point to stage units. |
| `stage.setBoil(on)` | Line boil on or off. |
| `stage.pause()` · `resume()` · `destroy()` | Stop and restart, or remove the stage. |

### Pencil World (`bhava.js`)
A world that draws itself stroke by stroke. Characters that `watch()` it follow the pencil and react to what appears.

| Call | What it does |
| --- | --- |
| `new World(stage, { ink, speed, pencil })` | Make a world on the stage. |
| `world.draw(name, opts)` | Draw a prefab. Calls queue. Prefabs: `ground, sun, tree, mountains, cloud, rain, flower, house, birds, door, kite`. |
| `world.sketch({ outline, fills, mood, intensity, focus, setup })` | Draw your own shape spec. |
| `world.remove(item, dur)` · `world.clear()` · `world.find(name)` | Erase things. |
| `world.on('event', e => …)` | Story events, e.g. `door-open`. |

### Character: the emotion engine (`bhava.js`)
The base of every Figure: rasa presets, acting beats, blinking, attention, speech, cloth chains, personalities.

| Call | What it does |
| --- | --- |
| `feel(name, intensity = 1)` | Ease into an emotion: `feel('hasya', .8)` or `feel('joy')`. |
| `mix({ hasya: .6, adbhuta: .4 })` | Blend several emotions. |
| `react(name, intensity, { hold, emote })` | Full acting beat: anticipation, overshoot into the emotion, emote mark, settle. |
| `emote(type)` | Hand-drawn mark. Folk art: `kolam` (joy), `lotus` (love), `shiver` (fear). Cartoon: `gloom` (sorrow), `vein` (anger), `sparkle` (courage, wonder), `squiggle` (disgust). Everyday: `hearts, burst, sweat, exclaim, question, zzz`. |
| `say(text, { emotion, intensity, hold })` · `hush()` | Speech bubble with typewriter text and lip flap. |
| `lookAt(x, y)` · `follow(fn)` · `glance(target, dur)` · `lookAhead()` | Eyes snap, head follows. |
| `walkTo(x, { speed })` · `moveTo(x)` · `face(dir)` | Walk with bob, step squash and lean. |
| `hop()` · `stomp()` · `wave()` · `nod()` · `shakeHead()` · `shrug()` · `blink()` | Small gestures. |
| `hit({ from, x })` | Knockback, flash, then the personality's hit reaction. |
| `watch(world, { react, pointer })` | Follow the pencil and react to what appears. |
| `on('feel' \| 'react' \| 'view' \| 'strike', fn)` | Events. |

Rasas: `shanta, hasya, shringara, karuna, raudra, veera, bhayanaka, bibhatsa, adbhuta`, plus extras such as `surprise` and `curious`.
Shanta has no mark. Each rasa has its classical glance (lowered for peace, sidelong for love, up for wonder...).


**More emotions.** Besides the nine rasas, 16 shades (the Natya Shastra's passing bhavas) with plain-English names:
`harsha` delight, `garva` pride, `vrida` shame, `chinta` worry, `vishada` despair, `nirveda` weariness, `glani` exhaustion,
`shanka` suspicion, `smriti` remembering, `autsukya` longing, `amarsha` indignation, `dhriti` resolve, `moha` daze,
`vitarka` pondering, `avega` alarm, `dainya` pleading, plus `surprise`, `curious`, `shy`, `sleepy`. English names work too
(`fig.feel('longing')`). Lists: `RASAS`, `SHADES`, `EXTRAS`, `EMOTION_ALIASES`. Mix them: `fig.mix({ karuna: 0.6, smriti: 0.5 })`.

**Tuning.** `tunePreset('karuna', { tear: 0.5 }, { face: { outer: 4 } })` changes some values and keeps the rest;
`definePreset(name, params, { emote, label, face })` adds a new one. The playground's Figures tab has a Tune panel with a slider
for every value, live on the character, and Copy code gives these lines.

### Figure (`bhava-figure.js`)
A full skeleton built from a body spec; everything visible is a part in a slot.

| Call | What it does |
| --- | --- |
| `new Figure(stage, 'rama', { x, y, scale })` | Built-in cast: `rama, lakshmana, vishwamitra, tataka, sita, hanuman, fox`. |
| `new Figure(stage, { body, palette, parts, jewellery, personality, pose })` | Your own character from parts. |
| `pose(name)` | `stand, hold, archer, leap, bless, namaste, menace, prowl, think, point, guard, crouch, wide`. |
| `shoot(target)` | Shoot an arrow at a point or a character (needs a bow). |
| `toSpec()` · `destroy()` | Get the spec back, or remove. |

### Drawn angles (`bhava-angles.js`, `bhava-angle-parts.js`)
Separately drawn front, 3/4, side and back views. The side view is drawn, not derived from the front.
Turns step through the drawings on twos, and the face leads.

| Call | What it does |
| --- | --- |
| `fig.angleMode = 'auto' \| 'front' \| 'side' \| 'manual'` | Auto shows the front at rest and the side while walking, jumping, shooting or striking. |
| `turnTo(angle, dir)` | 0 front, 45 three-quarter, 90 side, 180 back. `dir` 1 right, -1 left. |
| `setAngle(angle)` | Jump straight to an angle (model sheets and stills). |
| `jump({ height, distance })` | Drawn jump: crouch, stretch, tuck, open, land low, settle. |
| `dust({ count, power })` | Inked dust puffs at the feet. |
| `defineAnglePart(slot, name, impl)` · `definePose3(name, values)` | Add parts and poses for the turned views. |

### Strikes (`bhava-combat.js`)

| Call | What it does |
| --- | --- |
| `strike(move?, { power })` | Keyed strike: guard, wind-up, strike with smear, impact, recover. Without a move each character does its own. Resolves when it ends. |
| Moves | `smash, swing, slash, swipe, kick, punch, astra` (and `shoot` for archers). |
| `defaultMove()` | The character's own move. |
| `on('strike', { phase: 'windup' \| 'impact' \| 'end', x, y, power, targets })` | Hook your game's damage into `impact`. |
| `shakeStage(stage, amount, duration)` · `WEAPONS` · `MOVES` | Helpers and tables. |

### Cast and Story (`bhava-figure.js`)

```js
const cast = new Cast(stage);
cast.add('rama', rama); cast.add('lakshmana', lak);
cast.relate('rama', 'lakshmana', 'ally');   // Lakshmana responds to Rama
const story = new Story({ stage, world, cast });
await story.play([
  { draw: 'sun' },
  { say: 'rama', text: 'What a morning!', emotion: 'hasya' },
  { parallel: [{ walk: 'rama', to: 500 }, { react: 'lakshmana', emotion: 'veera' }] },
  { wait: 0.5 }, { emote: 'rama', type: 'sparkle' },
]);
```

Relations: `ally, enemy, fears, loves, mentor, rival` (add your own with `defineRelation`).
Story steps: `say, feel, react, mix, pose, shoot, walk, look, face, act, emote, draw, wait, parallel`, or any async function. `story.stop()` interrupts.

### Arena and Actor (`bhava-actor.js`, `bhava-actor-drawn.js`, `bhava-actor-gl.js`)
Game-ready characters drawn on one canvas at a fixed 120 Hz step. With `bhava-actor-drawn.js` loaded (it is, through `bhava-js`)
the fighters wear the hand-drawn front, 3/4, side and back models, redrawn 30 times a second into a sprite and moved every frame.

| Call | What it does |
| --- | --- |
| `new Arena(stage, { groundY, depth, light, showHealth, renderer })` | The game layer. `renderer: 'webgl'` lets the GPU show the fighters and shadows (falls back to Canvas 2D). |
| `arena.add(id, { x, team, brain, hp, scale, look })` | Add an Actor. `look: 'classic'` opts one fighter back to the older turnable puppet. |
| `arena.on('hit' \| 'ko' \| 'gone' \| 'react', fn)` | Events. Also `setLight`, `remove`, `clear`, `modelSheet(canvas, spec)`. |
| `arena.on('drawUnder' \| 'drawOver', ({ gl, k, sx, sy }) => gl.image(pic, x * k + sx, y * k + sy, w * k, h * k))` | Your own pictures (backdrop, props) in the same WebGL pass. |
| `arena.setRenderer('webgl' \| 'canvas')` · `arena.rendererKind` | Switch, and see what is running (`webgl2`, `webgl1`, `canvas`). |
| `arena.quality = 'auto'` · `arena.drawHz = 30` | Lower the pixel density once if frames stay slow; how often drawings update. |
| `new Arena(stage, { parts })` · `arena.parts = true` | Draw fighters from pre-baked parts: pieces of a drawing that did not change (a head between blinks, a crown, a bow, clothes) are painted once into small bitmaps and only moved after that. About 2.5x faster Arena frames where the canvas is drawn by the CPU; edges a touch softer (under 1% of pixels differ visibly). Left unset it follows `quality`: off at high, on at medium and low. |
| `arena.bindKeys(actor)` · `unbindKeys()` | Demo controls: arrows move, Shift walks, Space jumps, J attacks, K dodges. |
| `actor.move(dir, walk)` · `stop()` · `moveDepth(dir)` | Drive it from your own input. |
| `actor.jump()` · `attack()` · `dodge()` · `play(clip)` | Actions; clips: `shoot, slash, smash, punch, claw, cast` and gestures. `defineClip` adds more. |
| `actor.feel / mix / react / say / lookAt / turnTo(deg)` | Same emotions as Figure. |
| `actor.takeHit({ from, dmg, knock })` | Hurt, knockback, KO. |

`GLSprites` (`bhava-gl.js`) knows nothing about Bhava and can be used on its own.

### Crowd (`bhava-crowd.js`)
Hundreds of characters baked to an atlas and drawn with WebGL2 instancing (2D canvas fallback).

| Call | What it does |
| --- | --- |
| `new Crowd(stage, { contagion, wander, farScale, renderer, maxPages })` | The crowd layer. |
| `crowd.add(id, { x, y })` → member | Add a member. Also `remove`, `clear`, `defineSpec`. |
| `crowd.stimulus(x, y, emotion, intensity)` | A feeling ripples outward from a point through neighbours. |
| `crowd.prewarm(emotions)` | Bake common looks in idle time. |
| `member.react / feel / walkTo / hop / say / setPose` | Per-member acting. |
| `crowd.stats` | Members, update and draw ms, fps. |

### Painted world (`bhava-js/world`)
Watercolour places: indoor halls, verandas and long side-scrolling landscapes, with time of day, weather that lands on things,
light, a camera, scene scripting and a place builder.

```js
import * as Bhava from 'bhava-js';
import { World, definePlace, PlaceEditor } from 'bhava-js/world';

const world = new World(Bhava, document.getElementById('scene'), { place: 'tataka-forest', time: 18 });
world.cast('rama', { x: 0.3 });
world.setWeather('rain');
await world.playScene({ place: 'ashram-veranda', time: 15.5, cast: [{ id: 'rama', x: 0.4 }], steps: [{ say: 'rama', text: 'Rain!' }] });
```

- Your own loop: `{ autoRun: false }`, then `world.update(dt)` and `world.render()` each frame (or `world.frame(dt)`).
  Nothing in the world uses timers or its own animation frame, so pausing your loop pauses the story too.
- Phones: `quality: 'auto'` (default) starts at the full look and switches once to `'lite'` if frames stay slow.
  `world.setQuality('high' | 'lite' | 'auto')` changes it at any time.
- Content is data: `definePalette`, `definePiece`, `definePlace`, plus `PALETTES`, `PIECES`, `PLACES`, `SCENES`, `WEATHER`, `SKY`, `skyAt`, `sunAt`, `paint`.
- `PlaceEditor`, `BUILD_PIECES` and `placeToCode` are the place builder used by the playground's World tab.
- Paint ahead: `world.prebake(place, { budgetMs, thread })` paints the next place before it is needed, on a background
  thread (`thread: 'worker'`, OffscreenCanvas) or in small steps in quiet frames on the page (`'page'`); `'auto'` picks.
  `setPlace` then shows it at once. Also `isPrebaked`, `dropPrebaked`, `loadPlace(place)` (resolves when shown).
- Kept on the device: `new World(B, el, { cache: true })` stores painted places in IndexedDB (lossless PNG); a second visit
  loads in about 150 ms instead of painting. Newest 8 kept. `clearPlaceCache()`, `BAKE_VERSION`.
- Invisible cuts: `await world.cut('flash' | 'wipe' | 'whip' | 'closeup', { place, then, on, dir, hold, speed })` covers the
  screen, puts in the new place (painted ahead while covering) and runs `then()`, then reveals. `world.oncut(kind, phase)`.
  `CUTS` lists the kinds.
- Camera zones: `world.setZones([{ x0, x1, offset, lead, y, lock, ease, name }])` (or `zones` in a place) changes the
  framing while the followed character is inside a stretch: look ahead, raise the camera, or lock it on a set-piece.
  `world.onzone(zone, previous)`.
- Weather particles stay under caps (`world.fx.caps`), halved at lite.

### Ten-headed Ravana (`bhava-js/ravana`, optional prototype)

```js
import { Figure } from 'bhava-js';
import { addHeads } from 'bhava-js/ravana';      // also defines the 'ravana' character
const ravana = new Figure(stage, 'ravana', { x: 400 });
const heads = addHeads(ravana, { layout: 'row' });  // or 'halo'
ravana.feel('raudra');            // main head and body, as usual
heads.get(4).feel('hasya');       // one extra head (0..8, left to right)
heads.ripple('hasya');            // a feeling spreads from head to head
heads.all('bhayanaka');           // all ten at once
heads.settle();                   // each head back to its own rasa
heads.lookAt(sita);               // all ten look
```

Each extra head is a real Figure with its body hidden, so it keeps the whole face and its own emotion. Head spots are drawn per
angle (`HEAD_LAYOUTS`). It costs about one extra character per head: one Ravana walking ran at 48 fps at 4x slowed CPU. For a game,
bake each head (9 rasas x 4 angles) to sprites instead. It still uses the kid body.

### Extending

Characters made in the playground's Create tab are ordinary specs. Paste the code it gives you.

| Call | What it does |
| --- | --- |
| `defineCharacter(id, spec)` | Add a named character for Figure, Actor and Crowd. |
| `definePart(slot, name, impl)` · `svgPart({ bone, svg, … })` | New hair, headwear, garments, props as data. |
| `definePose(name, values)` · `definePreset(name, params, { emote })` | New poses and emotions. |
| `definePrefab(name, (opts, world) => spec)` | New things the pencil world can draw. |

### Frame, memory, quality, profiler (`bhava-frame.js`, `bhava-memory.js`, `bhava-quality.js`, `bhava-profiler.js`)

| | |
|---|---|
| `frame` | The shared frame. `add(sys)` / `remove(sys)` (`sys.update(dt, alpha)`, `fixed: true` for fixed steps), `tick(dt)`, `useOwnLoop(gsap)` / `useAutoLoop()`, `budgetMs` (16.7), `fixedStep` (1/60), `stats` { fps, frameMs, p95Ms, workMs, sections, systems }, `mark(name, ms)`, `on('frame')`. |
| `memory` | One budget (`budgetMB`, from the device's memory). `register(kind, bytes, { owner, pinned, free })`, `track(kind, canvas, opts)` → handle { `touch`, `resize`, `release` }. Over budget, least recently used freeable items are freed. `report()`, `on('trim')`, `on('pressure')`. World tiles, sway trees, clouds and screens, fighter screens and sprites, crowd atlas and GPU textures are counted and freed on `destroy()`. |
| `quality` | One controller. `set('auto' \| 'high' \| 'medium' \| 'low' \| 'off')`, `level`, `reason`, `on('change')`, `LEVELS` (tune them). Speed check over the first second, then down after 2 s of slow frames, up after 8 s of steady ones. Only parts left on 'auto' are managed. |
| `showProfiler({ corner, key, stats })` | On-screen panel: fps, frame time vs budget, Bhava work per part (world, characters, fighters, crowd), quality, characters drawn / skipped / off screen, memory by kind. `hideProfiler()`, `toggleProfiler()`, `profilerText()`, `profilerData()`. Pass a stats.js instance as `stats` for its graphs. Playground: the Profiler button, or F2. |
| Update rates | Characters outside the stage's view (plus a margin) are not redrawn; they think about twice a second and are redrawn the frame they come back. `figure.rate = 2 \| 3`, `figure.background = true` (twos, threes on low). Stage options `cull`, `cullMargin`, `offscreenRate`; `stage.setView(x, y, w, h)` (the world camera calls it); `stage.setStep('ones' \| 'twos')`; `stage.counts`. |
| Angle views on demand | A Figure builds its 3/4, side and back drawings the first time it turns (`figure.buildAngles()` builds them now). 12 figures: about 8,500 SVG nodes down to 2,400. All Arenas share one hidden stage for their fighters' drawings. |
| Small on screen | At medium and low quality, characters smaller than `smallPx` on screen get lighter cloth and hair physics and their face on threes (`figure.lod`). |
| Pools and pages | Arena sparks and dust are capped (`arena.maxFx`, 160), turn dust per stage (60). The crowd's GPU atlas starts at one page and grows; pages nobody draws from are let go (`crowd.trimPages(idle)`), at once under memory pressure. |
| Drawings kept between repaints | A fighter repainted 30 times a second reads only the parts of its SVG that changed since the last paint (a MutationObserver tells which); the rest is kept. Same pixels. `drawSvg(ctx, root, { live, parts })`, `drawStats()`, `releaseDrawing(root)`. |
| Unchanged writes | While characters update, an attribute write that sets the value already there is skipped (about 3 in 4 of them), so the browser re-parses and repaints less. The picture is identical. `new Stage(el, { skipUnchanged: false })` turns it off; `skipUnchangedWrites(fn)` does it for your own code. |

### Add-ons (`bhava-addons.js`)

Every optional part of Bhava (angles, strikes, drawn fighters, WebGL, save, poses, reactions, acting, story tools) is an add-on. Yours plug in the same way.

| Call | What it does |
| --- | --- |
| `use(defineAddon({ name, requires, install(api, opts) }), opts)` | Install an add-on. `install` may return a function that undoes it; `remove(name)` calls it. |
| `api.on(hook, fn)` | Hooks: `stage:create` `stage:tick` `stage:destroy` `figure:build` `figure:update` `figure:destroy` `arena:create` `actor:add` `actor:remove` `arena:destroy` `world:create` `world:place` `world:update` `world:destroy` `animal:create` `animal:destroy`. |
| `api.extend(Class, methods)` · `api.wrap(Class, name, (orig) => fn)` · `api.proto(Class)` | Add methods (clashes refused unless `{ override: true }`), wrap one, or set many. All undone by `remove`. |
| `addons.list()` · `addons.has(name)` · `hooks.names()` | What is installed and what it touches. |

### Repeatable runs (`bhava-replay.js`)

| Call | What it does |
| --- | --- |
| `seed(n)` · `seededRandom(n)` | Make `Math.random` repeatable (`seed()` puts it back). |
| `record({ seed, dt, keys, pointer })` → `{ input(name, value), stop() }` | Records keys, pointer and your own inputs per frame. |
| `replay(run, { onInput, onFrame, realtime })` | Plays a recording back frame by frame on the shared frame: the same run every time. |
| `measure(step, { frames, warmup })` | Average, p95 and worst frame time, memory and its growth: speed tests for CI. |

### Save and load (`bhava-save.js`, world)

`figure.toJSON()` / `figureFromJSON(stage, j)`, `arena.save()` / `arena.load(j)`, `world.save()` / `world.load(j)` (place, time, weather, wind, cast with emotions and poses, camera and zones). TypeScript declarations ship in `types/`.

### Poses (`bhava-poses.js`)

`sit()` `sitChair()` `kneel()` `standUp()`, poses `carry` `give` `receive` `embrace` `throwWind` `throwRelease`; each picks the angle it reads best from. `blendPose({ sit: 1, namaste: 1 }, { only: { sit: 'legs', namaste: 'arms' } })` mixes poses by body part. `throw(target, { object: 'stone' | 'fruit' | 'flower' | svg })` flies an object and hits whoever is there. `defineFullPose(name, front, turned, { view })`.

### Reactions (`bhava-reactions.js`)

`block(on)` (hits become a spark and a small push), `dodge(from)`, `stumble(from)`, `fall(from)` / `getUp()`, `isDown`, `isBlocking`. `hit({ from, power })`: power 1 a recoil, 1.6+ a stumble, 2.4+ a fall. `reach(hand, target, { at: 'shoulder' | 'head' | 'hand' | 'waist' })` plants a hand on a point or a character (stepping in when too far; `null` lets go). `watchChar(other)` keeps the eyes on someone. Events `blocked` `dodge` `stumble` `fall` `up`.

### Acting (`bhava-acting.js`)

`fig.lipSync(audioElement)` moves the mouth with real speech (loudness opens it, brightness widens it); `say()` shapes vowels and closes on m, b, p. `setActing(stage, { walks: true, idle: true })` (or `fig.acting = {...}`): walks show the feeling (sorrow slow with short steps and a low head, veera long strides), and characters standing still do small things in their mood (`WALK_STYLES`, `IDLE_LOOPS`).

### Animals (`bhava-animals.js`)

| Call | What it does |
| --- | --- |
| `new Animal(stage, 'deer' \| 'goldenDeer' \| 'horse' \| 'elephant' \| 'jatayu' \| 'crow' \| 'parrot', { x, y, scale })` | A full side-view rig in the cast's style. `stand()` `graze()` `walk()` `run()` `walkTo(x, { run })` `startle(from)` (looks, then flees) `mood('calm' \| 'alert' \| 'afraid' \| 'angry' \| 'happy')`; thrown stones startle it. |
| Birds | `fly()` `glide()` `flyTo(x, y)` `land()` `wings('spread')`. |
| Riding | `horse.mount(rama)` (he sits and moves with it), `dismount()`. `seat`, `headPos`. |
| `new AnimalLoops(stage, { layer, px })` · `add(id, { x, y, action, speed, scale })` | Herds and flocks for the background: each animal's cycle is baked once and shared; one canvas, one drawImage each. |
| `defineAnimal(id, spec)` | Your own animal from the quad or bird rig. |

### Background people (`bhava-npc.js`)

`npc(fig, steps, { loop })` runs a routine: `{ walkTo }` `{ wait: [2, 4] }` `{ say: ['Mangoes!'] }` `{ feel }` `{ pose: 'sit' }` `{ standUp: true }` `{ face }` `{ act: 'wave' }` `{ lookAt }` `{ until: fn }` `{ do: fn }` `{ pick: [...] }`. `pause()` `resume()` `stop()`, `await interrupt(fn)` (the player talks to them, then they carry on). `group(stage, members, { formation: 'line' \| 'file' \| 'cluster' })` walks together (`walkTo`, `follow(target)`, `feel`, `say`). Far from the camera (`npcs(stage).sleepBeyond`, 900 units past the view) they sleep: not drawn or updated, while their walks and routines go on, so they are where they should be when the camera returns.

### Story tools (`bhava-story.js`)

| Call | What it does |
| --- | --- |
| `fig.hold('ring' \| 'mango' \| 'flower' \| 'lotus' \| 'garland' \| 'letter' \| 'lamp' \| 'pot' \| 'stone' \| 'bow' \| svg)` | An object in the hand that follows it. `holding()`, `drop()`, `await pickUp(prop)`, `await give(other)`. `defineProp(name, draw)`. |
| `moment('embrace' \| 'greet' \| 'blessing' \| 'console' \| 'farewell' \| 'argue', a, b, opts)` | Two-person moments, staged and timed. `defineMoment(name, fn)`. |
| `divine(stage, 'flowerRain' \| 'halo' \| 'lightColumn' \| 'descend' \| 'vanish' \| 'sparkle' \| 'radiance', { on })` | Divine effects. |
| `lightingMood(worldOrStage, 'dawn' \| 'golden' \| 'romance' \| 'tense' \| 'sorrow' \| 'fear' \| 'battle' \| 'divine' \| 'none')` | Colours the whole scene for a feeling (on a World it also sets time, weather and wind). `defineMood`. |
| Scene steps | `{ take: 'sita', object: 'garland' }` `{ give: 'rama', to: 'hanuman' }` `{ drop }` `{ moment: 'embrace', a, b }` `{ divine: 'flowerRain' }` `{ mood: 'sorrow', over: 2 }`; your own with `defineStep(key, fn)` (`bhava-js/world`). |

### More worlds (`bhava-js/world`)

Places `ocean-floor` (underwater: light shafts, caustics, fish, bubbles, jellyfish), `svarga` (the heavens: cloud floors, sky palaces, petals, radiance), `cosmos` (space: nebulae, planets, stars) and `village-market`. A place takes `realm: 'underwater' | 'celestial' | 'space'` and `life: [{ type: 'fish' | 'bubbles' | 'jellyfish' | 'butterflies' | 'birds' | 'fireflies' | 'petals' | 'sparkles', count, x0, x1 }]`. Backdrops `seabed` `kelp` `cloudbank` `palaces` `planets`; pieces `coral` `seaweed` `shell` `chest` `lotus` `pot` `well` `cart` `stall` `cloud-pillar`; palettes `ocean` `heaven` `cosmos`; `sky: { sun: 0, moon: 0, stars: 0 }`. Extend with `defineRealm`, `defineBackdrop`, `defineLife`.

### Level editor and phone preview

`new LevelEditor(world)` (`bhava-js/world`): modes `piece` `select` (drag the labels) `ground` `cast` `zone` (two taps) `life`; `move` `scale` `flip` `toFront` `remove` `set({ palette, realm, length, time, weather })` `undo`; `save()` / `load(j)` (a level is a saved world) and `code(name)`. The playground's Level editor tab is built on it. `new PhonePreview(el, { device: 'iphone-se' | 'iphone-15' | 'pixel-7' | 'budget-android' | 'ipad', slow })` shows the scene at the phone's size and pixel density, optionally with a slower processor (`setSlow(3)` or `'device'`), `rotate()`, `stats` (fps, quality).

## Living places (residents)

A place can bring its own people and animals, and they live there by themselves. Background people run routines (they chat one at a time and greet the cast as it walks past). Animals graze and stroll, and run off when someone gets close. Birds on the ground take off and land again later. Flyers cross the sky now and then, and happenings like flower rain run on a timer. The village market, svarga, ocean floor and cosmos come with residents.

```js
definePlace('my-village', { /* ... */
  residents: [
    { who: 'vendor', x: 0.2, greet: 'Namaste!', routine: [{ say: ['Mangoes!', 'Fresh bananas!'] }, { wait: [4, 7] }] },
    { who: 'child', x: 0.4, routine: [{ walkTo: [0.3, 0.6], speed: 220 }, { wait: 1 }] },   // walk targets are place fractions
    { animal: 'deer', x: 0.7, wander: [0.6, 0.9], shy: 200 },
    { animal: 'crow', x: 0.3, flock: 3, shy: 150 },
    { animal: 'parrot', flyover: [15, 30] },
  ],
  happenings: [{ every: [20, 35], divine: 'flowerRain', duration: 5 }],
});
world.setPlace('my-village', { residents: false });   // the same place, empty
defineResident('potter', { body: 'stout', palette: { /* ... */ }, parts: { /* ... */ } });
```
Ready-made looks: villager, vendor, shopper, child, elder, deva, apsara, rishi. Residents are not the cast, so `clearCast()` leaves them and scenes play among them. Fish dart away from anyone nearby, and underwater places can add `{ type: 'breath' }` life for bubble trails.

## Performance

Measured at 4x slowed CPU with a software GPU (a stand-in for a mid-range phone): Figures and Story 60 fps, Crowd of 60 / 120
at 57 / 40 fps, Arena 33, painted World 34. Not yet measured on a real phone. The stage switches to drawing on twos, and the
world to its lite quality, when frames stay slow; since the foundation work one quality controller does this for every part
together (see `quality`), and `showProfiler()` shows where the frame time goes.

## Licence

MIT (see LICENSE). Put your own name in the copyright line if you like.
The runtime libraries keep their own licences: gsap (GSAP's standard "no charge" licence, https://gsap.com/standard-license), perfect-freehand (MIT),
roughjs (MIT), simplex-noise (MIT).
