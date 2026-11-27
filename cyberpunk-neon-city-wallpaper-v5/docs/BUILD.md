# Build & Wallpaper Engine notes

## Build

`npm run build` runs `tsc --noEmit`, `vite build` and `scripts/package-we.mjs`.

- Vite emits a single **classic IIFE** script (`format: 'iife'`) because ES modules cannot be loaded from `file://` by
  Chromium. `package-we.mjs` rewrites `<script type="module" crossorigin>` into `<script defer>` and removes
  `crossorigin`/`modulepreload`, and fails the build if a module script is left.
- The Cascadia Mono font is inlined as a data URI (`assetsInlineLimit`) so no separate font file is fetched.
- `package-we.mjs` loads `src/config/Settings.ts` and `Presets.ts` through Vite's SSR loader and writes `project.json`
  `general.properties` from them (slider/bool/combo/color). Property keys equal the Settings keys. Output folder:
  `release/NeonSolitudeV2_CyberpunkASCIICity/`.
- `captures/preview.jpg` is copied to `preview.jpg` (currently a 1280x720 resample of `docs/captures_v2/02_main_1080p.png`).
- The dev server also has a capture endpoint (`POST /__capture?name=…`, dev only).

## Capture workflow used for the studies

Dev server (`npx vite --port 5199 --strictPort`) + headless Chrome with SwiftShader:
`chrome --headless=new --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --window-size=1920,1080
--virtual-time-budget=6000 --screenshot=out.png "http://127.0.0.1:5199/index.html?t=3&comp=balcony"`.
A capture takes 6–10 s in software. `t=` freezes time so frames are reproducible. See README for the URL parameters.

## project.json caveats (unverified in Wallpaper Engine)

Generated fields: `file`, `title`, `type: "web"`, `preview`, `tags`, `contentrating`, `general.properties` (29 properties). Types
used: `slider` (min/max/step), `bool`, `combo` (options with label/value) and `color`. If Wallpaper Engine rejects a field,
edit `scripts/package-we.mjs`. Combo values arrive as strings and are converted by the schema (`fpsLimit`).

## Wallpaper Engine runtime behaviour

- `wallpaperPropertyListener.applyUserProperties` → `engine.update(patch)`. On start-up WE sends every property; with a
  non-default preset, sliders still equal to the project defaults are ignored so they do not undo the preset
  (`resolveWeBatch`, unit-tested).
- `applyGeneralProperties({fps})` → host FPS ceiling (the lower of it and the user's FPS limit applies).
- `setPaused(true)` stops simulation and rendering; the page also pauses when `document.hidden`.

## Regenerating the protagonist sprite

```powershell
cd tools/character
python hero3d.py out/preview.png hood 0.7     # lit preview of the SDF model (hood | hair), needs numpy + Pillow
python export_hero.py ../../src/character/sprite/heroData.ts   # bake atlases A/B/C + layer table
```

`sdf3d.py` is a small signed-distance-field sculpting kit (primitives, smooth unions, cloth folds, orthographic sphere tracing, normals, AO and
material bake). `hero3d.py` builds the protagonist (hood, goggles, gas mask, filters, hose, jacket, collar, sleeves, backpack, katana, oni patch).
`paint_hero.py` / `paint_hero_v1_discarded.py` are the earlier 2D attempts, kept for the record. The generated `heroData.ts` (~1.3 MB of base64 PNG
atlases) is committed.

## Tests

`npm test` — 24 tests (V1's 21 + 3 V2 checks: palette anchors, real sign words, hero corridor): settings schema/coercion, WE colour conversion, preset invariants (three presets, own composition/palette,
no change to performance/layout settings), palette and composition parameter sanity (five layers, haze and parallax increase
with depth, hero inside the frame), protagonist sprite table (layer order, atlas rectangles, deformation modes) and Wallpaper
Engine batch resolution. WebGL/glyph-atlas/shader code needs a browser and is validated visually through the captures, not by
automated tests.
