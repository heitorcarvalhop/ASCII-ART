# Neon Solitude V6 — urban atmosphere and ASCII fidelity

V6 is **not** another rebuild. V5 already had the architecture; the brief was to find out *why* the base art did not survive the ASCII
conversion, and to fix causes instead of adding elements. V5 stays untouched in `../cyberpunk-neon-city-wallpaper-v5` (the backup).
Crimson Night, V1–V4 are untouched too. Protagonist silhouette, posture, mask, sword, position, balcony perspective, train, rain,
particles, WebGL engine, settings and Wallpaper Engine integration are kept.

## 1. Diagnosis (same frame, three stages)

Frame: balcony composition, `t = 9`, Neon Dusk palette, 1920×1080 (V5 code). Captured with the dev server and headless Chromium (SwiftShader).

* **A — base art before ASCII:** `?raw=all&layers=sky,city` (pixel-art city + sky only).
* **B — base art with lighting/atmosphere:** `?raw=all` (rain, fog, stage, particles included).
* **C — final ASCII.**

Measured on three facade regions (luminance, 0–1; 1 cell row = 6.75 px):

| Region | mean A → C | std A → C | cell-row CV A → C |
|---|---|---|---|
| left tower | 0.21 → 0.06 | 0.08 → 0.11 | 0.20 → 0.64 |
| mid blocks | 0.45 → 0.08 | 0.12 → 0.15 | 0.16 → 0.52 |
| far right | 0.34 → 0.04 | 0.06 → 0.10 | 0.05 → 1.18 |

In the sky region the mean fell from 0.18 to 0.03. The row profile of the ASCII frame in the mid blocks was *negatively* correlated with the
base art (−0.26): the rows did not carry the art's information, they carried the renderer's quantisation.

What the side-by-side crops (`docs/captures_v6/`) show, and what causes were found:

1. **Tone crush (renderer).** The V5 cell shader used the luminance twice: glyph ink ∝ L^1.3 (gamma) and glyph colour gain ∝ L^0.62, so the emitted
   energy followed ≈ L^1.9. Mid-tones (a lit concrete wall, a hazy far tower) fell to sparse dots or nothing, slab bands (slightly brighter) became
   dense `W$` rows — a bimodal "dense row / empty row" image. This produced the *horizontal lines* and killed material and depth information.
2. **Slab bars (base art).** Every storey had a continuous, full-width bright slab with a uniform shadow under it. At 1 px of base art ≈ 0.5 cell, a
   regular ruler of bars beats against the character grid. This one is the art's fault, not the renderer's.
3. **Uniform veil vs. absolute black (art + cut).** Sky clouds and per-layer mist covered the whole upper screen at ≈0.18 luminance. V5's crush hid
   it by accident; once tone is preserved it becomes a uniform fog lid.
4. **Silhouettes too narrow (art).** Far towers were 5–7 % of the screen height wide, isolated, with independent heights: needles, not mass.
5. **Not the cause:** the glyph atlas metrics (glyphs are stretched to fill the row, cell aspect 0.52), UV/filtering of the display pass (`textureGrad`
   on a mipmapped atlas; no seams were found), the 12-sample layout (4 taps per region already cover the region at 1080p), hysteresis, dither (0).

## 2. Renderer changes (`src/ascii/AsciiPass.ts`)

* **Energy-preserving tone** (`tone`): the glyph colour carries a gentle brightness level (`gain = mix(0.5, 1, smoothstep(0.04, 0.6, L))`), the ink density
  carries what is left (`(L / gain)^0.75`), so ink × colour ≈ source luminance. Per-layer gains from V5 were tuned to offset the crush; in V6 only 35 % of
  them stays as exposure.
* **Area prefilter** (`pre`): the scene targets are mipmapped and each of the 12 regions is sampled at the LOD that matches its footprint. At 1080p this changes little (V5
  already covered the region); at 1440p/4K it removes under-sampling of 1-pixel art.
* The hero pass keeps the V5 mapping (`v6 = false`) so the protagonist does not change.
* Dev switches: `?amode=pre:0,tone:0` is the V5 mapping; `sel:1|2|3` = shape-only / ramp-only / classic ramp (the comparison below).

### Glyph-selection comparison (same frame, final V6 art; frame mean luminance, higher = more tone kept)

| Method | Frame mean | Observation |
|---|---|---|
| V5 mapping (shape + hashed ramp, V5 tone) | 0.062 | facades mostly sparse dots + dense slab rows, sky and haze lost |
| **V6 (area prefilter + energy tone)** | 0.070 | facade mass, haze and material tone come back while the sky stays black |
| shape-only (no flat-tone ramp) | 0.131 | all tone kept, but one glyph repeated everywhere and regular row moiré: the flat-tone ramp exists for a reason |
| ramp-only | 0.059 | no edges, no structure |
| classic brightness ramp (no hash) | 0.060 | visible horizontal runs of the same glyph |

In an earlier run on the V5 art (to isolate the renderer) the prefilter alone gave 0.061 vs 0.062, energy tone alone 0.077, both 0.075: at 1080p the prefilter is
almost neutral; the energy tone does the work. The means are a coarse proxy, the crops in `docs/captures_v6/05_glyph_algorithms.png` are the real comparison.

## 3. Base-art changes

* Slabs: brightness varies per bay and they break in short stretches; the contact shadow varies too (`arch.ts`).
* Skyline: far2/far1/mid2 lots are 1.5–2.1× wider, with no empty lots; far lots come in clusters of ~3 that share a roofline level, so the skyline is made of
  stepped blocks. Pagodas, antennas, the bridges between towers, and the V5 architecture kit are kept.
* Sky: darkened above the skyline (`× mix(1, 0.14, smoothstep(0.3, 0.92, y))`), the sky layer has a high black cut; the clouds and light pollution live low around the horizon.
* Mist: patchy and pooled low (smaller height scale, sharper threshold) instead of a lid.
* Signs: hierarchy — ~16 % of the boards on near and mid layers are *landmark* signs: 1.55× larger, double frame, one of six signature words
  (夜市, 新世界, 龍, ラーメン, 電脳街, 大酒店), wider light spill. All words come from the real-word list in `SignAtlas.ts`; no random glyphs.
* Train: dark couplers between cars, window light glinting on the rail/deck below.
* Protagonist (runtime shader only, no re-bake): billboard-colour bounce on the leather from the street side, narrow dark seams on the deepest folds, a thin amber second reflection on the lenses.

## 4. Colour directions (same composition, all predominantly dark)

| Preset | Idea |
|---|---|
| **Neon Noir** (main) | deep black, magenta + cyan, small warm highlights |
| Kowloon Midnight | night blue, violet atmosphere, red commercial lighting, amber windows |
| Tokyo After Hours | deep blue, neon pink, cyan, strong Japanese signs |

Neon Noir is the main preset because it keeps the largest areas of absolute black, the cleanest silhouettes and the best contrast with the protagonist's cyan/magenta
edge lights — not because it is the brightest (it is the darkest). Tokyo After Hours has the most atmospheric depth but washes the left towers in blue; Kowloon
Midnight has the most atmosphere but the least separation between layers. V5 looks remain as presets (`Neon Dusk`, `Electric Alley`, `Sakura Circuit`).

## 5. What is still weak (honest)

* At 160 character rows a 300-px base art still cannot show individual window frames of mid/far buildings; they read as lit blocks.
* The skyline in the dark Neon Noir look reads mostly through its glow and lit windows; the far silhouettes are weak.
* CJK boards are only legible when ≥ ~10 cells wide; small boards are colour blobs. Where no system CJK font exists, the pseudo-hanzi fallback is used.
* Facade light from signs is still per layer (not across layers); occlusion shadows between signs and walls are approximate.
* Not tested in Wallpaper Engine nor on a real GPU; no performance numbers were measured. The original reference images were not on disk.
