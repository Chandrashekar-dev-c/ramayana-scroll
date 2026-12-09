# The Jasmine Thread in HD pixel art (look test)

Backgrounds only, no characters. Built on the pixelcore engine (WebGL2), palette snapped to the game's 31 colours.
`main.js` + `index.html` are the source; the engine folder comes from the pixelcore skill (`new-project.mjs --kind game`).
Build: `esbuild main.js --bundle --format=esm --minify`, then inline the bundle as one `<script type="module">` in
index.html (the site page is `pixel/index.html`). Controls: hold ◀ ▶ / arrows / A D, drag, ⏯ or Space for auto walk.
`?full` turns on the engine's GI and sun-shadow passes (heavy).
