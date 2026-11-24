# Where Winds Meet — Echoes of the Wind (风之回响)

Animated ASCII wallpaper for **Wallpaper Engine**, "dark wuxia" direction (V3 *Crimson Night*): a black night, a
monumental deep-crimson moon half hidden by a gnarled red tree, ink-wash mountains melting into cold fog, a lone swordsman
in a conical hat on a rock, thousands of dark blades of red grass, a sash and leaves in the wind. Everything is drawn by
code. **No PNG/JPG/3D models/videos are used**: sky, moon, mountains and fog are one procedural shader, the tree is
*grown* (space colonization + thousands of leaves), the grass is thousands of instanced blades, the figure is Bézier
regions → signed-distance fields, and everything is converted to glyphs on the GPU, with a Verlet/PBD sash and a shared
wind field.

TypeScript + Three.js (WebGL2/GLSL) + Vite. Original fan work; no assets from the game are used.

![preview](captures/v3/crimsonNight-1080p.png)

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
npm test             # 59 unit tests (vitest)
npm run build        # typecheck + production build + Wallpaper Engine package
```

URL parameters (dev): any settings key (`?fog=0.5&quality=low&preset=blood-moon&charSize=8`), aliases `mnt arch grass part b c g`,
and debug hooks `rows ss fhz msaa raw t crop only layers key rim amb diag reset`:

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
  character/                StandingFigure (the swordsman) + anatomy (legacy), shapes, sdf, FigureRenderer, Scarf
  physics/                  Cloth (PBD ribbon), WindField (shared wind)
  ascii/                    GlyphAtlas (3×4 coverage vectors), AsciiPass (cell match, hysteresis, depth composite, display)
  environment/              ScenePainter (sky, moon, ridged mountains, rock, pond, fog), Tree (space colonization + leaves),
                            Blades (instanced grass)
  particles/                red leaves (detach from the tree crown) and dust
  debug/                    DebugTools, Diagnostics (glyph atlas / glyph-usage views)
  integrations/WallpaperEngine.ts   property listener
  ui/DevPanel.ts
scripts/package-we.mjs      dist → release/… + project.json generated from the schema
tests/                      physics, config/presets/WE batches, anatomy/shapes, art (tree, blades, palettes)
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

## Performance — what was actually measured

**V3 was not profiled.** The last measurement (V2 pipeline) was in the Claude desktop browser pane on an **Intel UHD 770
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

Resolutions rendered for review (`captures/v3/`): 1920×1080, 2560×1440, 3840×2160. Default cell height is 6.6 device
pixels, i.e. 164 rows at 1080p and 327 rows at 4K.

## Known limitations

- Not run inside Wallpaper Engine (see above); no real-time FPS under the actual compositor was measured.
- No GPU/CPU profile of V3 on any GPU; no multi-hour memory soak (only a 60 s scarf stability soak and unit tests).
- Visual validation is done by rendering captures (headless Chrome + SwiftShader) and inspecting them; there are no
  automated image-comparison tests.
- **The swordsman is still the weakest element**: a 44-region silhouette drawn dark with silver rim light and torn cloak
  tails. From afar it reads as a hat, a long coat and a streaming sash; up close it is an outline sketch with a hollow
  interior, not a rich sprite. A hand-authored high-resolution sprite would be the next step.
- The moon's reflection in the pond is nearly invisible after the black cut, the mountains read mostly as faint silver
  crest lines and mist, and the rock under the figure is barely visible.
- Crimson share is ~30 % of the frame, not the ~12 % of the brief (see Presets).
- Mouse interaction/parallax are off by default and were only smoke-tested.
- Fonts: Cascadia Mono (OFL) is embedded as a data URI so the wallpaper does not depend on installed fonts.
