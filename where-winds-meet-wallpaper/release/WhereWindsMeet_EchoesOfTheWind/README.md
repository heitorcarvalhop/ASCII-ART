# Where Winds Meet — Echoes of the Wind (风之回响)

Animated ASCII wallpaper for **Wallpaper Engine**, "dark wuxia" direction (V4.2 *Crimson Night*: V3 scene + a protagonist rebuilt from the selected sketch): a black night, a
monumental deep-crimson moon half hidden by a gnarled red tree, ink-wash mountains melting into cold fog, a lone swordsman
in a conical hat on a rock, thousands of dark blades of red grass, a sash and leaves in the wind. Everything is drawn by
code. **No PNG/JPG/3D models/videos are shown**: sky, moon, mountains and fog are one procedural shader, the tree is
*grown* (space colonization + thousands of leaves), the grass is thousands of instanced blades, the **protagonist is a layered
sprite painted offline by code** (14 layers cut from the silhouette of the selected sketch, with baked light, deformed in real time
by the wind field), and everything is converted to glyphs on the GPU, with a Verlet/PBD sash and a shared wind field.

TypeScript + Three.js (WebGL2/GLSL) + Vite. Original fan work; no assets from the game are used.

![preview](captures/v42/v42-1080p.png)

## Install in Wallpaper Engine

1. `npm install` then `npm run build` (needs Node 20+; developed on Node 24).
2. The folder `release/WhereWindsMeet_EchoesOfTheWind/` is the wallpaper (`index.html`, `assets/`, `project.json`, `preview.jpg`).
3. Wallpaper Engine → *Open Wallpaper* → *Open from File…* → choose `release/WhereWindsMeet_EchoesOfTheWind/project.json`
   (or copy the folder into `…/wallpaper_engine/projects/myprojects/`).
4. Adjust everything in the right-hand *Properties* panel (preset, FPS limit, quality, density, wind, scene layers, …).

> **Not verified:** I could not run Wallpaper Engine here. The wallpaper was tested as a classic-script page served over
> HTTP in Chromium and the `project.json` is generated from the documented web-wallpaper format, but loading it inside
> Wallpaper Engine itself (property panel, `applyGeneralProperties` FPS, pause handling) is untested. If a property does
> not show up, see `docs/BUILD.md`.

For Steam Workshop publishing use Wallpaper Engine's *Create Wallpaper → Publish* on that folder; keep the attribution in
`THIRD_PARTY_LICENSES.md`.

## Presets (the three chromatic directions)

| Preset | Look |
|---|---|
| **Crimson Night** (`original`, default) | Absolute black, a deep crimson moon, red tree and grass, cold grey fog, silver rim light. |
| Midnight Wuxia (`midnight-wuxia`) | Blue-black night, a **silver** moon and cold fog; only the tree, the grass and the sash are red. |
| Blood Moon (`blood-moon`) | A monumental blood-red moon low in the frame, black silhouettes, dramatic backlight. |
| Crimson Wind | Crimson Night in a storm: grass bent flat, a flood of red leaves, streaming sash. |
| Silent Warrior | Stillness: almost no wind or leaves, quiet fog, a mostly empty frame. |

The palette of each direction lives in `src/config/Palettes.ts` (backdrop, moon, fog, tree, grass **and** the glyph colour
ramps); the *Colour direction* property (`scene`) picks one independently of the preset. Compositions are anchored to
screen fractions, so they hold on 16:9, 21:9 and 32:9.

**Which one is the default and why.** Crimson Night follows the brief most closely: black sky, a crimson moon darker than
the tree so the red tree *reads* against it, mostly black frame. Midnight Wuxia has the strongest figure/moon separation and
is the easiest to read, but it puts ~10 % silver on screen (the brief asks ~3 %); Blood Moon is the most dramatic but red
dominates and the tree merges with the moon. Approximate frame colour mix (blurred ÷8 classification of the 1080p captures
in `captures/v3/`): Crimson Night ≈ 50–64 % black / 6–16 % dark grey / ≈ 30 % crimson / 1 % silver. **Crimson is well above
the 12 % target** (the moon is a large crimson disc and the halftone prints dim red glyphs around lit parts) and silver is
below the 3 % target; I did not tune it further without losing the mood.

Presets change the *look* only; FPS cap, quality, position, scale and interaction are never overwritten.
(In Wallpaper Engine the sliders do not move when a preset is picked; on start-up, sliders still at their default value
do not override the chosen preset.)

## Settings

Defined once in `src/config/Settings.ts` (`SCHEMA`) and used by the runtime, the dev panel, URL parameters, Wallpaper
Engine properties and the tests: FPS limit (display rate/24/30/60/90/120/144), quality (low/medium/high/ultra), power
saving, character size (cell height in px), character set (detailed/classic/minimal), brightness, contrast, gamma,
crimson intensity, scarf colour, light and shadow intensity, wind/gust strength, animation speed, particles, fog,
grass & red field, mountains, red tree, moon, colour direction, figure scale, position X/Y, mouse interaction (wind) and
parallax.

Hidden dev panel: press **F2** (or Ctrl+Shift+D) in a browser; settings persist in `localStorage`. Nothing is drawn on
screen otherwise (no UI, no FPS text).

## Develop

```powershell
npm install
npm run dev          # http://127.0.0.1:5173
npm test             # 69 unit tests (vitest)
npm run build        # typecheck + production build + Wallpaper Engine package
```

URL parameters (dev): any settings key (`?fog=0.5&quality=low&preset=blood-moon&charSize=8`), aliases `mnt arch grass part b c g`,
and debug hooks `rows ss fhz msaa raw t crop only layers key rim amb diag reset` plus, for the protagonist, `hk` (hero cell shrink, default 1.6),
`proc` (procedural folds 0..1, default 0.8), `fg fb fd` (exposure / black cut / dim of the figure), `sprite=<layer,…>` (keep only some layers) and `fig=old` (V3 SDF figure):

- `layers=bg,tree,grass,figure` keeps only those layers (isolated visual proofs);
- `raw=1|tree|grass|back|figure` shows a layer *before* glyph conversion;
- `diag=atlas` shows the whole glyph atlas enlarged, `diag=hist` shows per-layer glyph usage (share of bar / vertical /
  diagonal / dot / bracket / heavy glyphs and the most used glyphs); `window.__ww.glyphStats()` returns the same numbers.

`window.__ww` also exposes `bench()`, `benchStages()`, `scarfSheet()`, `scarfSoak()`, `resources()` and the engine.

## Architecture

```
src/
  engine/Engine.ts          runtime: renderer, layers, loop, FPS limit, pause, settings application
  config/                   Settings (schema/defaults/validation), Presets, Palettes (3 chromatic directions)
  character/                SpriteFigure (V4 layered protagonist) + sprite/ (generated atlases, sash pose), Scarf (sash);
                            StandingFigure/anatomy/FigureRenderer = the V3 SDF figure, kept as `?fig=old` and for the tests
  physics/                  Cloth (PBD ribbon), WindField (shared wind)
  ascii/                    GlyphAtlas (3×4 coverage vectors), AsciiPass (cell match, hysteresis, depth composite, display)
  environment/              ScenePainter (sky, moon, ridged mountains, rock, pond, fog), Tree (space colonization + leaves),
                            Blades (instanced grass)
  particles/                red leaves (detach from the tree crown) and dust
  debug/                    DebugTools, Diagnostics (glyph atlas / glyph-usage views)
  integrations/WallpaperEngine.ts   property listener
  ui/DevPanel.ts
scripts/package-we.mjs      dist → release/… + project.json generated from the schema
tools/character/            offline painter of the protagonist (paintlib.py, paint_warrior.py, export_sprite.py, experiments/)
tests/                      physics, config/presets/WE batches, anatomy/shapes, art (tree, blades, palettes), sprite (data + pose)
docs/                       BUILD.md, ASCII_MAGIC_RESEARCH.md
```

Hybrid composition — *layered sprites + procedural animation*: seven independent layers (backdrop painter, tree, back
grass, figure, scarf, front grass, particles), each converted to glyph cells by matching a 12-region luminance vector
against every glyph of the atlas (shape matching, not a 1-D brightness ramp) with temporal hysteresis, then composited by
depth (front-most layer with enough ink wins the cell; figure/scarf/tree layers *occlude*, i.e. a dark silhouette erases
the backdrop glyph). Each layer has its own exposure (`gain`) and *black cut* (cells darker than the cut stay empty, with a
stippled edge), which is what keeps most of the frame truly black instead of a grey dotted wash.

**The tree** (`Tree.ts`) is not drawn: a 2D space-colonization skeleton (Runions et al. 2007) grows inside an irregular,
holed crown envelope, thickness follows the pipe model, roots flare at the collar, and thousands of individual leaves carry
their own size, rotation, tone (deep wine inside, crimson at the rim, a few hot tips) and phase. Wind moves each branch by
its distance from the root and each leaf by its own flutter; leaves detach from the crown edge.
**The grass** (`Blades.ts`) is ≈ 14 000 instanced tapered blades in clumps with breathing gaps, three depth bands (far ones
dissolve into the mist, near ones are tall and dark), bent by a travelling gust field.
Deterministic from a seed (unit-tested).

Why it no longer looks like scan lines (the first version did): (1) flat tones are not matched to bar/bracket glyphs but
use bucketed halftone — the glyphs of each ink level are picked by a per-cell hash from the whole alphabet; (2) the
threshold noise is a static interleaved-gradient noise with wide amplitude so neighbouring cells land in different ink
buckets; (3) the font is stretched vertically ~16 % so ink fills the row; (4) the painter pre-compensates the glyph-pass
gamma. Measured with `?diag=hist`: horizontal-bar glyphs (`- _ = ~`) are ≈ 0.1 % of the backdrop glyphs and 1–6 % of the
other layers (`captures/v3/diag-glyph-usage.png`). Honest caveat: monospace characters still print in rows, so large
*flat* lit areas (the moon, a lit crown lobe) keep a faint horizontal rhythm when viewed enlarged.

## V4.2 protagonist: the selected sketch, rebuilt (current)

**What happened.** V4 shipped a 21-layer painted warrior ("B"). When the three alternatives were compared on black, the isolated
ASCII sketch "A" (reference-5-derived) was clearly preferred: better silhouette, a natural stance, a readable diagonal Jian and an
interesting cloak, less "technical drawing". V4.2 therefore **stops refining B and rebuilds the character on A's silhouette**.
Backup of the previous state: `../backup-v4-crimson-night/`.

**Strategy: keep the sketch's shape, paint everything else.**
1. `tools/character/sketch_geom.py` takes **only the silhouette** of the sketch (a binary segmentation of the dark figure, resampled
   to the sprite canvas, holes filled, edge smoothed). No luminance, colour or texture of the reference image is used.
2. `tools/character/paint_sketch.py` cuts that silhouette into 14 layers with authored regions (back → front): `hair_back`, `robe`
   (the whole sketch outline), `flare` (the torn left panel that makes the sketch recognisable), `cape` (heavy shoulder cape with a
   torn lower edge), `sash_band` + `sash_knot`, `sleeve` + `cuff`, `sword`, `tassel`, `hand`, `head_hair`, `hair_front`, `hat`. Every
   tone is painted: drapery as warped ridge/crease height fields (folds radiate from the shoulder and the waist, are domain-warped so they are
   not straight columns, and flow towards the wind-swept left), woven-cloth micro texture, large mottled tone variation per
   material (robe, cape, flare and sleeve differ), contact shadows between layers, crimson dust on the hem, a sparse broken moon
   rim, a faint silver sheen on the fold ridges. The body stays a dark mass; light is selective.
3. Hat: a concave douli (not a straight triangle) with radial ribs, concentric weave bands and fibre texture, a frayed brim edge,
   shade under the brim and a left (moon) / right (shade) split. Hair: loose strands that stream with the wind (no ties).
4. Jian: a tapered blade with a central ridge, a straight line along the sketch's diagonal, round guard, wrapped grip, pommel and a
   short crimson tassel; slight metallic glints; it is rigid, so the blade never bends.
5. Sash: a slim deep-crimson band across the waist with a small knot at the back-left; its two ends are the Verlet/PBD ribbons
   (`warriorPose.ts`), heavier and shorter than V3, hanging over the robe and fluttering with the wind. It is an accent, not a block.
6. `export_sprite.py` packs the layers into the same two data atlases as V4 (the runtime `SpriteFigure` and the finer *hero grid*
   glyph pass are unchanged), shifts the sprite by 35 units so that the hem sits just above the ground line, and holds the
   per-layer deformation table: hanging cloth (robe, flare, cape, sleeve, tassel) sways with its distance below an anchor, streamers
   (hair) flow downwind, the hat/head/hand/sash breathe by ~1.5 units, the sword is rigid.
7. Scene integration (10 %): default figure scale 0.95 (the sketch is lower and wider than V4), anchored at 26.2 % of the width,
   and **negative space**: the backdrop shader thins the mist in an ellipse around the figure (`clear` hook / `uClear`, never over
   the moon disk) so the silhouette breathes. Tree, grass, moon, fog, palette, particles, presets and the engine are untouched.

| | Method | Verdict |
|---|---|---|
| **A** | selected sketch: reference-5 segmentation baked as one layer | Best silhouette, but flat, one layer, nothing to animate, no sash; derived from third-party art (see licence note) |
| **B** | V4: 21 hand-built layers (portrait, symmetric robe) | Clean and readable, but stiffer, narrower, the Jian hidden, "technical drawing" |
| **C** (**final**) | V4.2: A's silhouette cut into 14 painted layers + travelling folds + PBD sash | Keeps A's silhouette and stance, adds volume, layered materials, a visible Jian and an animated sash |

C was chosen because it is the most beautiful of the three side by side (`captures/v42/compare-*.png`), not because it is the most
complex: it is *less* complex than B (14 layers instead of 21).

**Licence / provenance (read this).** The silhouette comes from reference image 5 (third-party art supplied by the user, licence
unverified). Only its outline is used, resampled and redrawn into new layers, and the paint is original; but the outline is still a
derivative of that image and it is **embedded in the shipped sprite atlases** (`src/character/sprite/warriorData.ts`). That is fine
for a personal wallpaper made at the user's request; **before redistributing the wallpaper publicly, confirm the rights to that
reference or redraw the silhouette from original curves.** `references/` itself is never copied into `release/`.

Motion (contemplative): hair streams with the wind, the torn flare and the robe hem sway, the cape and sleeve barely move, the
hat/head/hand breathe, the sash ribbons are PBD cloth, the front grass and the particles keep the scene alive. The body stays
stable. Everything is driven by the shared `WindField`.

Review material in `captures/v42/`: `v42-1080p/1440p/4k.png` (full scene), `compare-sketch-v4-v42-isolated-black.png` and
`compare-sketch-v4-v42-in-scene.png` (A / B / C, same scale, light and composition), `protagonist-isolated-black.png`,
`protagonist-lighting-black.png` (three lightings), crops of the hat, cloak, sword and sash (real glyph cells, enlarged,
nearest neighbour), `sequence-wind-frames.png` and `sequence-wind.gif` (frames one second apart; not a real-time recording),
`compare-v4-vs-v42-full.jpg`. All rendered with headless Chrome on SwiftShader.

### History: V4 (superseded)
V4 introduced the layered-sprite pipeline (offline painting → data atlases → per-layer wind deformation → a second, 1.6× finer
glyph pass drawn between the back and front passes so the front grass still covers the feet). V4.2 keeps all of that machinery and
only replaces the painting (`paint_warrior.py` is kept; `python export_sprite.py --v4` regenerates it) and the layer table.
V4 captures are in `captures/v4/`.

## Performance — what was actually measured

**V3, V4 and V4.2 were not profiled.** (The hero glyph pass covers ≈ 190×165 cells and the figure is 14 small quads; expectation only.) The last measurement (V2 pipeline) was in the Claude desktop browser pane on an **Intel UHD 770
integrated GPU** (ANGLE/D3D11), 1920×1080, *High* quality, GPU-inclusive frame time, 60–90 frames per point:

| Rows | Cells | Frame time (iGPU, V2) |
|---|---|---|
| 112 | 42.9 k | 31.6 ms |
| 160 (default at 1080p) | 87.5 k | 38.4 ms |
| 220 | 165 k | 51.4 ms |

V3 adds a tree (≈ 1 000 instanced segments + ≈ 2 200 leaf quads), ≈ 14 000 grass blades and three more layers to
convert; that should be cheap on a discrete GPU, but it is an expectation, not a measurement, and the V3 captures were
rendered with headless Chrome on the **SwiftShader software renderer** (the pane's GPU context was lost after a driver
reset). **I did not measure on the target machine (RTX 5070).** If a machine is slow: *Quality: Low/Medium*, *Power
saving*, a larger *Character size*, a lower FPS limit, or lower *Grass* / *Red tree* sliders.

Resolutions rendered for review (`captures/v3/`, `captures/v4/`, `captures/v42/`): 1920×1080, 2560×1440, 3840×2160. Default cell height is 6.6 device
pixels, i.e. 164 rows at 1080p and 327 rows at 4K.

## Known limitations

- Not run inside Wallpaper Engine (see above); no real-time FPS under the actual compositor was measured.
- No GPU/CPU profile of V3 on any GPU; no multi-hour memory soak (only a 60 s scarf stability soak and unit tests).
- Visual validation is done by rendering captures (headless Chrome + SwiftShader) and inspecting them; there are no
  automated image-comparison tests.
- **The protagonist (V4.2) is a painted, layered cut-out, not a photographic character.** It keeps the selected sketch's silhouette and
  gains volume, material variation, a visible Jian and a slim sash, but the face is hidden (hat, back view), the hands are tiny,
  the interior stays a dark grey with a limited tonal range, folds are baked (static) apart from the travelling procedural term, and the
  look is closer to a charcoal/ink illustration than to the references' cinematic volume.
- The silhouette is derived from third-party art (reference 5): see the licence note above before redistributing.
- The sash ribbons are simple cloth strips and the knot is painted, not simulated; the sash is partly hidden by the front grass.
- The wind-swept flare sits to the *left* while the scene wind blows to the *right* (the sketch's shape was kept); in motion the flare
  only sways, it does not stream downwind like the hair.
- The hero grid and the scene grid differ (1.6×): glyph size changes at the figure's window edge (hidden by the dark surroundings in the
  captures, but visible if you look for it). Where the figure crosses very bright backdrop glyphs the window edge can clip a glyph.
- The negative-space falloff also dims the mist near the figure; if you prefer the V4 haze, pass `?clear=0`.
- Visual validation used SwiftShader software rendering; the Wallpaper Engine / RTX 5070 behaviour (including the second glyph pass)
  is unverified, and the motion captures are frames one second apart, not a real-time recording.
- The moon's reflection in the pond is nearly invisible after the black cut, the mountains read mostly as faint silver
  crest lines and mist, and the rock under the figure is barely visible.
- Crimson share is ~30 % of the frame, not the ~12 % of the brief (see Presets).
- Mouse interaction/parallax are off by default and were only smoke-tested.
- Fonts: Cascadia Mono (OFL) is embedded as a data URI so the wallpaper does not depend on installed fonts.
