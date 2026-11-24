# Where Winds Meet — Echoes of the Wind (风之回响)

Animated ASCII wallpaper for **Wallpaper Engine**: a small Wuxia swordsman in a conical bamboo hat stands in a wide,
mostly empty, misty landscape — a giant pale sun (or moon), a red maple, layered ink-wash ridges, a red grass field —
with a crimson scarf, sash and hair in the wind. Everything is drawn by code. **No PNG/JPG/3D models/videos are used**:
the backdrop is one procedural shader, the figure is built from Bézier regions → signed-distance fields → a lit volume,
and everything is converted to glyphs on the GPU, with a Verlet/PBD scarf, shared wind, fog, grass and red leaves.

TypeScript + Three.js (WebGL2/GLSL) + Vite. Original fan work; no assets from the game are used.

![preview](captures/preview.jpg)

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

## Presets

| Preset | Look |
|---|---|
| **Original** (default) | *Sun & Red Maple*: giant pale sun, red maple at the left, misty ridges, red field, swordsman at the right. |
| Moon & Cliff (`wuxia`) | A giant moon over still water, a maple on the cliff, the swordsman on a rock, a long moon road. |
| Crimson Wind | A low red sun over an endless red field; strong wind, streaming cloth, drifting red leaves. |
| Silent Warrior | Stillness: almost no wind or particles, quiet fog, a mostly empty frame. |

The three compositions are painted by `src/environment/ScenePainter.ts` (anchored to screen fractions, so they hold on
16:9, 21:9 and 32:9); the *Scene* property picks one independently of the preset.

Presets change the *look* only; FPS cap, quality, position, scale and interaction are never overwritten.
(In Wallpaper Engine the sliders do not move when a preset is picked; on start-up, sliders still at their default value
do not override the chosen preset.)

## Settings

Defined once in `src/config/Settings.ts` (`SCHEMA`) and used by the runtime, the dev panel, URL parameters, Wallpaper
Engine properties and the tests: FPS limit (display rate/24/30/60/90/120/144), quality (low/medium/high/ultra), power
saving, character size (cell height in px), character set (detailed/classic/minimal), brightness, contrast, gamma,
crimson intensity, scarf colour, light and shadow intensity, wind/gust strength, animation speed, particles, fog,
vegetation (red field), mountains (ridges), architecture (maple / rocks), sun/moon, scene composition, figure scale, position X/Y,
mouse interaction (wind) and parallax.

Hidden dev panel: press **F2** (or Ctrl+Shift+D) in a browser; settings persist in `localStorage`. Nothing is drawn on
screen otherwise (no UI, no FPS text).

## Develop

```powershell
npm install
npm run dev          # http://127.0.0.1:5173
npm test             # 44 unit tests (vitest)
npm run build        # typecheck + production build + Wallpaper Engine package
```

URL parameters (dev): any settings key (`?fog=0.5&quality=low&preset=wuxia&charSize=8`), aliases `mnt arch grass part b c g`,
and debug hooks `rows ss fhz msaa raw t crop only key rim amb reset`. `window.__ww` exposes `bench()`, `benchStages()`,
`scarfSheet()`, `scarfSoak()`, `resources()` and the engine.

## Architecture

```
src/
  engine/Engine.ts          runtime: renderer, layers, loop, FPS limit, pause, settings application
  config/                   Settings (schema/defaults/validation), Presets
  character/                StandingFigure (the swordsman) + anatomy (legacy kneeling figure), shapes, sdf, FigureRenderer, Scarf
  physics/                  Cloth (PBD ribbon), WindField (shared wind)
  ascii/                    GlyphAtlas (3×4 coverage vectors), AsciiPass (cell match, hysteresis, depth composite, display)
  environment/, particles/  ScenePainter (sky, sun/moon, ridges, maple, field, water, fog), foreground grass, red leaves/dust
  integrations/WallpaperEngine.ts   property listener
  ui/DevPanel.ts, debug/DebugTools.ts
scripts/package-we.mjs      dist → release/… + project.json generated from the schema
tests/                      physics, config/presets/WE batches, anatomy/shapes
```

Rendering: five independent ASCII layers (painted backdrop, figure, scarf, front grass, particles) are each converted to
glyph cells by matching a 12-region luminance vector against every glyph of the atlas (shape matching, not a 1-D
brightness ramp) with temporal hysteresis, then composited by depth (front-most layer with enough ink wins the cell; the
figure/scarf layers *occlude*, i.e. a dark silhouette erases the backdrop glyph instead of letting it show through).
Slow layers are re-converted at their own rate (figure 24 Hz, backdrop 12 Hz, grass 30 Hz, particles 40 Hz on *High*).

Why it no longer looks like scan lines (the first version did): (1) flat tones are not matched to bar/bracket glyphs but
use bucketed halftone — the glyphs of each ink level are picked by a per-cell hash from the whole alphabet (letters,
digits, symbols) so the ink's vertical position varies and no row pattern forms; (2) the threshold noise is a static
interleaved-gradient noise (an 8×8 Bayer matrix correlated with the character rows and printed visible bands);
(3) the font is stretched vertically by ~16 % so ink fills the row instead of leaving ~40 % empty between rows;
(4) the painter pre-compensates the glyph pass gamma so mid-greys keep their separation.

## Performance — what was actually measured

Measured in the Claude desktop browser pane on an **Intel UHD 770 integrated GPU** (ANGLE/D3D11), 1920×1080, *High*
quality, GPU-inclusive frame time (1-pixel readback sync), 60–90 frames per point:

| Rows | Cells | Frame time (iGPU) |
|---|---|---|
| 112 | 42.9 k | 31.6 ms |
| 160 (default at 1080p) | 87.5 k | 38.4 ms |
| 220 | 165 k | 51.4 ms |

Before the per-layer update rates the same points measured 42.3 / 49.1 / 70.0 ms. **I did not measure on the target
machine (RTX 5070); do not read these numbers as its performance.** An iGPU is far slower, but I cannot quantify the
difference. Scarf physics alone (CPU, Node) ran 3 600 frames of two ribbons in ≈ 7.8 s including diagnostics.
If a machine is slow: *Quality: Low/Medium*, *Power saving*, a larger *Character size*, or a lower FPS limit.

Resolutions reviewed visually (full-resolution captures in `captures/`): 1920×1080, 2560×1440, 3440×1440 ultrawide,
3840×2160. Default cell height is 6.6 device pixels, i.e. 164 rows at 1080p and 327 rows at 4K.

## Known limitations

- Not run inside Wallpaper Engine (see above); the pane here also throttles `requestAnimationFrame` while hidden, so
  real-time FPS under the actual compositor was not measured.
- No GPU/CPU profile on a discrete GPU; no multi-hour memory soak (only a 60 s scarf stability soak and unit tests).
- The shader/atlas pipeline is verified visually and by running it, not by automated image tests (no headless GL here).
- The swordsman is a stylised silhouette with 40 regions (the old kneeling figure had >100): it reads as a Wuxia
  swordsman from afar, but detail (hands, folds, face under the hat) is intentionally minimal.
- Mouse interaction/parallax are off by default and were only smoke-tested.
- Fonts: Cascadia Mono (OFL) is embedded as a data URI so the wallpaper does not depend on installed fonts.
