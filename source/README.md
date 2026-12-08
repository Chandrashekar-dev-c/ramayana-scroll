# Ramayana Quest · chapter one, The Jasmine Thread

A playable vertical slice that shows how a cinematic side-scroller feels when Bhava renders it live:
one painted forest, played as one continuous shot, with no loading and no cuts you can see.

**Play:** `dist/index.html` (one file, works offline). Hosted as a claude.ai artifact (see project memory).
Keys: ◀ ▶ / A D run · Space jump (hold for higher) · ▲ ▼ / W S climb · E or ▲ use. On a phone: the on-screen pad.
`?debug` shows frame time, `?debug&profiler` adds Bhava's profiler, `?auto` plays itself.

## The slice (about 1 to 2 minutes)
1. **Misty dawn.** The camera cranes down from the canopy to Rama. He calls for Sita. A fallen log, then a stream of stepping stones.
2. **The ravine** (camera zone 1). The frame sinks so the drop fills it. Climb the giant tree, run its branch, leap to a vine,
   leap again to the far tree's branch. Fall and you are back at the tree, quickly.
3. **The jasmine.** Her jasmine is caught on a thorn bush. Take it, and the memory happens *in place*: the light turns gold,
   the mist thins, petals fall, and Sita is there, laughing, running ahead. You chase her (played, not watched).
   She tells him she would know his footsteps in any forest, and is gone.
4. **The invisible cut.** A close-up on Rama's face covers the swap to the second half of the forest, which was painted
   in the background while you played the first half. Nothing loads.
5. **Sunrise** (the light change). The sun comes up with his resolve: rock steps, a river of drifting logs (wait for them
   to line up), two cliff vines, a gap with a fallen log, and **the view** (camera zone 2): the frame stops following and
   opens on the valley and the blue mountains to the south.

## How it is built
| File | What it does |
| --- | --- |
| `src/level.js` | Both places as data: terrain, water, pieces, and the shapes you stand on, built from the same numbers. Checkpoints, camera zones, mist, light shafts. |
| `src/pieces.js` | The slice's own watercolour pieces (`definePiece`): logs, stepping stones, rock steps, cliff faces, the giant climbable trees and vines (sway sprites), thorns, ferns, a chasm; and two backdrops (`defineBackdrop`): a forest wall and a valley seen from above. |
| `src/player.js` | The controls and physics (fixed 60 Hz): run, variable-height jump with coyote time and a jump buffer, climbing, vine catches, mantling onto ledges, riding logs, water and drops. Drives the drawn angles: side view while moving, back view while climbing, keyed jump drawings (stretch, tuck, open, land) on the turned rig, squash and dust. |
| `src/director.js` | The camera: look-ahead in the running direction, no bobbing on jumps, camera zones in the library's format (`offset`, `lead`, `y`, `lock`, `ease`), crane moves, shake. |
| `src/fx.js` | The filmed look: out-of-focus foreground plants on a closer plane, drifting mist, light shafts, vignette, the memory glow. All painted once into small bitmaps and moved only by CSS transforms. Also the drifting logs and the jasmine. |
| `src/main.js` | The story beats (intro, memory, invisible cut, sunrise, the view), checkpoints, the loop, and the self-playing test. |
| `src/ui.js`, `src/audio.js` | Subtitles that move the speaker's lips, prompts, touch pad, cards; forest sound (wind, birds, river), footsteps by surface, the raga score from the journey game. |

Bhava pieces used: `World` (painted places, prebake, `cut('closeup')`, time and weather, `fadeFigure`, life), `Figure` with drawn angles
(`turnTo`, `act3` keyed poses, `dust`, `hold`, poses `kneel` and `give`, `mix`/`react` with rasas and shades), `lightingMood` + `defineMood`,
`frame.useOwnLoop` with a fixed-step game system, `quality` (auto, dpr capped at 1.5), the memory manager.

### Notes for the library
- Rama stands on logs and branches, so his `y` is the game's: the world normally snaps every cast member to the terrain each
  frame. The slice overrides `y` on its own figure (player.js). A `figure.free = true` flag in the world would be cleaner.
- The camera follows the game's anchor (feet, not the jump arc), so the slice drives `world.cam` itself; zones keep the library's format.
- The painted ground layers (terrain, back and front pieces) start at y = 0. Anything taller must be a sway sprite, which is
  why the giant trees and vines are sway pieces. The sky above is safe to show.

## Build and test
Needs the library next to this folder (`../bhava-release`, with `npm install` run there) and esbuild here (`npm install`).
- `node build.mjs` (or `BHAVA=/path/to/bhava node build.mjs`) writes `dist/index.html`. `DEV=1` skips minifying.
- `node test/play.cjs` plays the whole slice by itself in headless Chromium, prints where Rama is every few seconds,
  saves screenshots, and reports the end card's time and falls.
- `node test/phone.cjs` runs it as a phone in landscape with the CPU slowed 4x and prints frame time and Bhava's work per system.
- `node test/look.cjs <x> 0 <hour> <weather> [B]` takes a still of any spot.

## Painted cast and the bundled Bhava (Dec 2026)
- `vendor/bhava/` is the Bhava.js library (the release the slice was built with), so the game builds on its own: `npm install && node build.mjs`. `BHAVA=path/to/bhava` still overrides it.
- `painted/` holds the painted Rama and Sita (runtime, motion, built rigs, tools); see `painted/README.md`. `review/` builds a page with every painted cel on magenta at its bend limits (`npm run review`).
- The built painted game is `../painted/index.html` at the repository root. The root `index.html` is still the vector-cast build.
