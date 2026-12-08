# Painted Rama and Sita

The cast `pt-rama` and `pt-sita` are the same Bhava figures as `fs-rama` and `fs-sita`, drawn as the hand-painted Rama and Sita. Bhava's hidden figure still drives every motion and the live face; the painting is what you see. How this was made: `docs/JASMINE-THREAD.md` in the `Chandrashekar-dev-c/bhava` repository.

- `src/`: the runtime. `bhava-painted.js` (`PaintedLook` skins the rig cels to the hidden figure; `PaintedLayer` draws them on one canvas over the SVG, with line boil, keyline, shadow and scene light), `paintfeatures.js` (live eyes, lashes, brows and mouth), `rig-map.js` (bones, bend limits, pose to screen angles). `paintface.js` is no longer used.
- `motion/painted-walk.js`: which painted cel to show for each move and view (`createAnimator`, `pickCel`).
- `rigs/`: the built rigs the game imports (`index.js`, `gen/` WebP atlases + manifests, `standin/`, `props/`, `face-fit.json`, `face-fix.json`).
- `tools/`: `gen-rigs.py` rebuilds `rigs/` from the rig tool's output. It reads `RIG_GUIDED` (default `../bhava/painted/rig-guided`, a checkout of the bhava repo beside this one) and `ART_PIECES` (default `../bhava/art/pieces`). Needs numpy, pillow, opencv-python-headless, scipy.

The game's hook is `../src/painted.js`; `../src/cast.js` defines the cast and `../src/main.js` casts it. Faces were still being redrawn (eyes, then mouth, then brows) on 8 Dec 2026, so they are a snapshot.
