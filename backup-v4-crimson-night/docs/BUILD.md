# Build & Wallpaper Engine notes

## Build

`npm run build` runs `tsc --noEmit`, `vite build` and `scripts/package-we.mjs`.

- Vite emits a single **classic IIFE** script (`format: 'iife'`) because ES modules cannot be loaded from `file://` by
  Chromium. `package-we.mjs` rewrites `<script type="module" crossorigin>` into `<script defer>` and removes
  `crossorigin`/`modulepreload`, and fails the build if a module script is left.
- The Cascadia Mono font is inlined as a data URI (`assetsInlineLimit`) so no separate font file is fetched.
- `package-we.mjs` loads `src/config/Settings.ts` and `Presets.ts` through Vite's SSR loader and writes `project.json`
  `general.properties` from them (slider/bool/combo/color). Property keys equal the Settings keys.
- `captures/preview.jpg` is copied to `preview.jpg`. Regenerate it with the dev server running: open the page, then run in
  the console
  `const e=__ww.engine; e.afterRender=()=>{e.afterRender=undefined; fetch('/__capture?name=preview.jpg',{method:'POST',body:e.canvas.toDataURL('image/jpeg',.92)})}`
  (the `/__capture` endpoint exists only in `vite dev`).

## project.json caveats (unverified in Wallpaper Engine)

Generated fields: `file`, `title`, `type: "web"`, `preview`, `tags`, `contentrating`, `general.properties`. The property
types used are `slider` (min/max/step), `bool`, `combo` (options with label/value) and `color` (`"r g b"` in 0–1).
If Wallpaper Engine rejects a field, edit `scripts/package-we.mjs`. Combo values arrive as strings and are converted by
the schema (`fpsLimit`).

## Wallpaper Engine runtime behaviour

- `wallpaperPropertyListener.applyUserProperties` → `engine.update(patch)`. On start-up WE sends every property; with a
  non-default preset, sliders still equal to the project defaults are ignored so they do not undo the preset
  (`resolveWeBatch`, unit-tested).
- `applyGeneralProperties({fps})` → sets a host FPS ceiling (the lower of it and the user's FPS limit applies).
- `setPaused(true)` stops simulation and rendering; the page also pauses when `document.hidden`.

## Regenerating the protagonist sprite

```powershell
cd tools/character
python export_sprite.py        # paint_warrior.py -> baked atlases + src/character/sprite/warriorData.ts (needs numpy + Pillow)
python paint_warrior.py out    # flat preview of the painting: out/preview_flat.png
```
`experiments/make_alt_a.py` is the local-only experiment "A" (reference-derived); it needs `references/ref5.png`, writes
`experiments/altA.js` and is only reachable in `vite dev` through `?spriteSrc=/tools/character/experiments/altA.js` (the hook is
compiled out of production builds). `references/` and `tools/` are never copied into `release/`.

## Tests

`npm test` — 66 tests (7 new in V4 for the sprite data and the sash pose): noise determinism/range, WindField determinism/bounds, cloth stability (stretch, ground, pinned
root, collider clearance, reproducibility, hitching frame times), scarf soak at strong wind, settings schema/coercion,
presets invariants, WE batch resolution, anatomy region validity, the shape toolkit, the procedural tree (determinism,
branching, pipe-model thickness, asymmetry, tone range), blade grass (counts, variation, depth sort, pond exclusion, ground
profile), the three chromatic palettes, the layered warrior sprite table (order, atlas rects, deformation parameters) and the sash pose (brief colours, darkness, monotonic glyph ramps). WebGL/glyph-atlas code needs a
browser and is not covered by automated tests.
