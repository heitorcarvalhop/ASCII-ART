# ASCII Magic research (what was actually found)

Sources read on 2026-11-24 (public pages only): `ascii-magic.com/ascii` (library index), `/ascii/docs`, the repository front page
`github.com/kailashsr38/ascii-magic-art`, and the piece pages Bamboo Grove Path, Bamboo Raft Karsts, Wind Through Grass, Falling Leaves,
Rising Smoke (`fluid-smoke`), Waving Flag (`cloth-flag`) and Ink in Water.

**Not read / not found** (stated so nothing here is mistaken for verified fact): the repository's `LICENSE`, `NOTICE`, `README.md`,
`package.json`, `lib/kit.js`, `lib/scene.js` and `runtime/*.js` were not opened; the tail of the 59k-character library index was only seen
through a summary; the "Layered ASCII" name from the brief appears nowhere in the fetched text ("Dense ASCII" is a *glyph look*, not a
piece). The site's index and its FAQ disagree on the number of pieces (734 vs about 634). No source code of any piece was read, only
their descriptions.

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
