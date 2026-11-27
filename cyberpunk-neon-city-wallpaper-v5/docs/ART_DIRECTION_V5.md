# Neon Solitude V5 — art direction: pixel-art architecture, then ASCII

V5 changes the *method* of the city. V4 painted lit rectangles with material textures; V5 first builds each layer as a
**procedural pixel-art scene made of architectural components**, and only then lets the unchanged ASCII engine convert it to
real glyphs, in real time. Nothing is pre-rendered, no image or video of the scene is shipped.

Kept from V4 (not touched): protagonist, gas mask, posture, jacket, hero position, balcony perspective, WebGL engine, ASCII
renderer, rain, particles, animated billboards, presets, settings, Wallpaper Engine integration. V4 stays intact in
`../cyberpunk-neon-city-wallpaper-v4` (the backup). Crimson Night, V1, V2 and V3 are untouched too.

## Pipeline

```
procedural layer shader  ->  pixel-art base art (PIX grid, Bayer dither, components)  ->  half-float RT  ->  ASCII shape matching  ->  glyphs
      src/city/arch.ts + glsl.ts                    (?raw=all shows exactly this)             existing AsciiPass
```

* **Fixed world pixel grid** `PIX = 1/300` screen heights: coordinates are snapped before painting, so the base art is real pixel art
  and the glyph matcher sees crisp edges. Signs keep the un-snapped coordinate so CJK lettering stays legible.
* **Bayer 4x4 dither** quantises wall light (neon spill) and the halo of lit windows: gradients become dither steps.
* **Level of detail by bay size in pixels** (`fine`): the glyph grid (160 rows) cannot carry 1-pixel detail, so small bays keep only
  the readable blocks (window, slab, awning, sign band) and large bays add frame, lintel shadow, sill, mullions, furniture,
  curtains, balcony bars, laundry, AC units, pipes.

## Component kit (`src/city/arch.ts`)

Each building lot gets a **type** (`archType`) and is cut into storeys and bays; every bay is assembled from components:

| Type | Who | Wall material | Facade vocabulary |
|---|---|---|---|
| 0 residential | narrow flats | concrete / brick | recessed sash windows, balconies with railing + laundry, AC units with fan grille, pipes with brackets |
| 1 commercial | shops, offices | concrete / plaster | ribbon windows, LED strip on some slabs, big signs (vertical hanging signs from V4) |
| 2 industrial | workshops | corrugated metal | small grated high windows, louvre vents, horizontal pipe run, red hazard lamp, roll-shutter ground floor |
| 3 tower | skyscrapers | glass curtain | V4 facade code (LED screens, neon strips, glass); crowns and antennas |
| 4 traditional shophouse | old buildings between towers | plaster + timber | lattice (shoji) windows, pent roof with tile rows and red lanterns, 1-2 stacked curved tile roofs with upturned eaves on top (pagodas only appear on these, and these lots are low) |

Common to every non-tower lot: floor slab with a lit edge and a contact shadow on the storey below, pilasters (lit left edge),
rain streaks, ground-floor **shopfront** (shelves, goods, counter, silhouettes), striped **scalloped awning** (or the pent roof), a
dark **sign band** with neon pixel lettering, doorways, parapet with coping and cornice shadow, rooftop **water tank on legs**,
stair box with a lit door, antenna with a blinking beacon. Depth changes the unit: distant layers pack smaller storeys, near
layers get big readable bays.

## Elevated rail line (`src/city/stage.ts`, `viaduct`)

Girder with a lattice underside, concrete piers (flared heads, rain stains), catenary poles with arms and a sagging contact wire,
a signal that alternates red/green, rails and sleepers, and a **five-car train**: rounded cars, stripe in the sign colour,
doors, lit windows with passenger silhouettes, bogies, pantograph, headlight wash and red tail lamp. It crosses the lower-middle
of the frame every ~52 s, is drawn *behind the nearest building layer* (the stage-back layer is now composited before the near
band, so the near buildings occlude it) and disappears behind the balcony wall before it reaches the protagonist. The stage layer
is refreshed at 24 Hz (was 12) so the motion is smooth.

## Studies (visual methodology)

Hidden compositions `studyA/B/C` (open with `?study=A|B|C`; not offered in the Wallpaper Engine panel):

* **A** — Asian commercial building with signs and a traditional roof (seed picked by browsing 12 arrangements);
* **B** — set of cyberpunk buildings with detailed facades;
* **C** — small dense interconnected stretch with lighting and fog.

For each: base art before ASCII (`?raw=all`), the ASCII conversion, a magnified crop, and a night-lighting study (neon and signs
nearly off, to show what the lit windows and ambient alone give, versus the full neon version). See `docs/captures_v5/`.

## What did not change / what is still weak (honest)

* The protagonist was **not modified** in V5 (breathing, leather creases, lens reflection, located lights were already in V4); it
  simply sits in a new city and receives its colours from it.
* The tower type (3) still uses the V4 facade code, so the tall skyscrapers are the least "architectural" part of the skyline.
* The ASCII grid (160 rows) cannot carry the 300-px base art: in the ASCII frames mid and far layers read as lit blocks and slab lines,
  not as individual window frames. The raw base-art captures show what the pixel art actually contains.
* The four original reference images were not available on disk; the architecture follows the written brief, not a pixel-by-pixel
  comparison (see `V5_RESEARCH_NOTES.md`).
* Lighting is still per-layer approximation: signs spill light on their own layer's walls (dithered), not across layers.
