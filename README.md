# Ramayana Quest

Chapter one: **The Jasmine Thread**.

A playable slice of the journey to find Sita, built on the Bhava library: a painted forest at dawn,
one continuous shot, with a memory of Sita that happens in place and a sunrise as Rama makes his vow.

**Play:** open `index.html` in a browser (it is one self-contained file), or the GitHub Pages site
for this repository.

**Controls:** ◀ ▶ (or A / D) to run, Space or ⤒ to jump (hold to jump higher), ▲ ▼ to climb,
▲ or E to pick things up. Best in landscape on phones.

`marketing/` has key art, a banner, a link-preview image, a square, a phone poster and four
screenshots, all rendered by Bhava from the game itself (`source/test/stills.cjs`, `poster.cjs`,
`marketing.cjs`; the game stages them with `?poster=key|vow|memory|mist`).

![Ramayana Quest](marketing/key-art-16x9.jpg)

**Painted cast:** `painted/index.html` is the same chapter with the hand-painted Rama and Sita (on GitHub Pages at `/painted/`).

`source/` holds the slice's code. It carries its own copy of the Bhava library in `source/vendor/bhava/`,
so `cd source && npm install && node build.mjs` builds it; see `source/README.md`.

The game that was here before is kept in git history on the branch `old-ramayana-scroll`
and on its other branches.
