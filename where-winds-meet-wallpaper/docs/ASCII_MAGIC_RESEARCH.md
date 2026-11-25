# ASCII Magic research (what was actually found)

Sources read on 2026-11-24 (public pages only): `ascii-magic.com/ascii` (library index), `/ascii/docs`, the repository front page
`github.com/kailashsr38/ascii-magic-art`, and the piece pages Bamboo Grove Path, Bamboo Raft Karsts, Wind Through Grass, Falling Leaves,
Rising Smoke (`fluid-smoke`), Waving Flag (`cloth-flag`) and Ink in Water.

**V3 limits (superseded by the V4 pass below):** during V3 only the website pages were read, not the repository sources. The "Layered
ASCII" name from the brief appears nowhere in the fetched text ("Dense ASCII" is a *glyph look*, not a piece). The site's index and its
FAQ disagree on the number of pieces (734 vs about 634).

## V4 pass: the repository sources (read 2026-11-24 by a read-only research sub-agent, its report reviewed here)

**Actually read:** repository front page + README, `package.json`, `LICENSE`, `NOTICE`, `lib/kit.js`, `lib/image.js`, `lib/scene.js`,
`runtime/glyphs.js`, `runtime/player.js`, `runtime/canvas.js`, `bin/cli.js`, three pieces (`autumn-road-cyclist.js`,
`aurora-curtains.js`, `candle-flame.js`), directory listings of `pieces/ runtime/ lib/ scripts/`, plus the website pages
`/ascii`, `/ascii/docs`, `/licenses` and the piece pages listed above.
**Failed / not read:** npmjs.com returned HTTP 403; `scripts/from-image.py` (referenced by `lib/image.js`) does **not exist** in the
repo (404); not read: `runtime/ascii.js`, `scripts/validate.mjs`, `scripts/stress.mjs`, `categories.json`, `assets/`, the two photo pieces
and every other piece. Conclusions below therefore hold for the files above, not for all 734 pieces.

**Licence.** Code and most pieces are MIT (`Copyright (c) 2026 ASCII Magic (ascii-magic.com)`). `NOTICE`: `ocean-sunset.js` and
`starry-ridge.js` embed halftone renderings of Unsplash photos whose image data stays under the Unsplash License (not MIT; may be
used/modified, not sold unaltered). The site's `/licenses` page lists a few shader-based pieces under Apache-2.0
(`@paper-design/shaders`). **Nothing from the repository is included in this project**, so no MIT notice has to be distributed;
the ideas adopted are credited in `THIRD_PARTY_LICENSES.md`.

**What the sources show about the technique** (relevant to "image -> ASCII", "sprites", "layered characters"):

* Glyph choice (`runtime/glyphs.js`) is a **1-D lookup**: a cell's darkness = glyph ink coverage x colour luminance; the look's
  characters are sorted by ink and the nearest wins (`R[1 + floor(d*n)]`). **No edge detection, no glyph-shape matching, no temporal
  hysteresis.** Our pass (12-region shape matching + hysteresis + halftone buckets) is a different, more detailed method.
* `lib/image.js` defines a pre-baked picture format `{color: [rows], level: [rows]}` (levels 0-7 drawn as bar glyphs) produced by a
  script that is not in the repo. There is **no converter, no sprite-sheet system and no segmentation/depth/material map** to reuse.
* `lib/scene.js` is a hand-built painting toolkit: an RGB canvas with a per-pixel *mask byte* (sky, water, building...) so moving
  layers (birds, clouds, mist, rain, smoke, flag) can be restricted to a region; the still picture is painted once, each frame copies
  it and adds the moving layers; a median-cut palette is fitted; a level glyph is chosen per pixel. This is the closest thing to
  "layered ASCII", and it matches our split (painted base + animated layers), but it works on a 192x108 CPU grid.
* Figures are procedural line primitives, not sprites: the cyclist (`autumn-road-cyclist.js`) is built from `seg()` lines, a head
  disc, rotating wheels and a sine scarf wobble on a 16 s loop. Cloth-like motion (`aurora-curtains.js`) is a sum of two sines per
  ribbon with a slope-based fold term. Header rule of the library: *"real things moving, never shimmer"* (no twinkle / breathing brightness).
* `runtime/canvas.js` renders through a glyph atlas (glyphs drawn once, then `drawImage`) - the same idea as our `GlyphAtlas`.

**Decision for V4.** Nothing in the repository gives a character pipeline to adopt; the protagonist is therefore built with our own
offline painting + baked-light layers (see `README.md`, "V4 protagonist"). Taken as *ideas* only: painted base + per-layer motion
masks, seeded determinism, "motion must be physical, not shimmer" (the sash stays on Verlet/PBD, the rest follows the wind field).

## V3 notes (website pages only)

## Origin, licence, usage

* Package `ascii-magic-art` (npm), repository `kailashsr38/ascii-magic-art`, MIT. The repo/docs say the licence covers all pieces, the web
  player, the element and the terminal player; two pieces (ocean-sunset, starry-ridge) keep the Unsplash licence of their source photos.
  The ASCII Magic *editor* is a separate product and not part of the package.
* A piece is one ES module exporting `meta` and `create()` that returns `draw(t)`; frames are pure functions of time (seeded noise), so
  playback is deterministic. Pieces draw on a small character grid (e.g. 192x108 at 15 fps for the landscapes, 96x32 at 24 fps for the
  weather pieces) through a `Grid` helper (`set`, `setZ`, `text`, `block`, `box`, `fill`, `line`, `circle`, `shade`, `frame`).
* Usage options: `<ascii-art piece="...">` element (React/Vue/Svelte/Astro snippets in the docs), `npx ascii-magic-art <piece>` in a
  terminal, GIF/MP4/WebM/PNG export from the website (1080p default, 4K optional).

## What each relevant piece does (from the piece pages)

| Piece | Construction |
| --- | --- |
| Bamboo Grove Path | A base layer painted once (sky gradient, glow, stone path, **four ranks** of ringed bamboo stalks, woven fences, palette fitted to 48 colours); per frame only the moving parts are redrawn: fBm-driven leaf sprays sway, a rickshaw and walkers move on loops, 30 particles drift. This is the "layered sprite + procedural animation" split the brief asks for. |
| Bamboo Raft Karsts | Dawn sky, **four ranks of karst peaks**, near bank with bamboo, river as a mirrored copy of the scene; per frame a mist band, a raft on a 60 s loop, a cormorant on a 9 s cycle. |
| Wind Through Grass | Sky/clouds from fBm; blades drawn as the glyphs `\| / \ ) '` chosen by **slope**; a gust field (fBm moving with time) bends the blades; shading glyphs ` ░▒▓█` with per-cell colour ramps. |
| Falling Leaves | Canopy from fBm with glyphs `@ % ▓ &`, 64 leaves on individual 5-11 s cycles with sway and a spin glyph cycle `◆ ► - ◄ / \| \`. |
| Rising Smoke | Smoke column whose sway and width grow with height (laminar base, turbulent top), noise curl, ramp ` ░▒▓█`. |
| Waving Flag | Cloth sampled densely, displaced by travelling sine waves plus a gust term, depth-tested, glyph chosen from the cloth normal. |
| Ink in Water | Re-dropped ink plumes from fBm domain swirl, three ink palettes. |

Glyph sets documented for the "looks": `dense` = ``.'`^",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$`` (sorted by
ink, nearest drawn), `ascii` `.,-~:;=!*#$@`, `letters` `ilcoeaxkdbAHMW`, `blocks` `░▒▓█`, `dither` (8x8 Bayer ordered dither), plus a halftone
dots look with `dot-size`, `density`, `steps`.

**Edge-aware glyph selection: not documented. Temporal glyph stability: not documented as a feature.** The `/ \ |` in Wind Through Grass
come from blade slope, not from image edges. The validator only checks frame time (< 12 ms) and that a piece animates.

## What this project took from it, and what it did not

* **Adopted as ideas (nothing copied):** the base-layer + animated-overlay split (our independent layers: backdrop, tree, back grass,
  figure, scarf, front grass, particles), gust fields moving with time for grass (our blade shader), glyph-by-slope for thin vegetation
  (our shape matcher already picks `/ \ |` from the local luminance structure), ink-sorted glyph ramps (our halftone buckets are ink
  sorted too), deterministic frames from seeded noise (tree and grass are generated from a seed).
* **Not used:** no ASCII Magic source, asset or output is included in this project; the glyph pass is our own GPU shape matcher
  (12-region coverage vectors per glyph, temporal hysteresis) and is documented in `README.md`. `THIRD_PARTY_LICENSES.md` lists what
  *is* bundled (Three.js, Cascadia Mono). If code from `ascii-magic-art` is adopted later, keep its MIT notice.
* **Why not reuse its pieces directly:** they are 96-192 column grids rendered by a CPU `Grid` at 15-24 fps; this wallpaper needs a
  full-resolution GPU pipeline with physics-driven cloth and wind, so only the compositional ideas transfer.

## Other techniques studied for the tree (published algorithms, implemented from scratch here)

* **Space colonization** (Runions, Lane, Prusinkiewicz, "Modeling Trees with a Space Colonization Algorithm", 2007): used for the
  skeleton; attractors fill an irregular, holed crown envelope so gaps between branches emerge naturally.
* **Pipe model** (Shinozaki 1964 / Leonardo's rule): branch thickness from the number of tips each limb carries.
* L-systems and recursive branching were considered and rejected: they produce symmetric, regular crowns; space colonization gives
  the asymmetric, wind-bent, mature look the brief asks for.
