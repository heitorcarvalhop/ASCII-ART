# Art direction — Neon Solitude V4 (materiality and atmosphere)

V4 is cut from V3 (`../cyberpunk-neon-city-wallpaper-v3`, untouched). Composition, hero pose, mask base, palette, rain, particles, presets,
settings and the Wallpaper Engine integration are preserved. What changed is how surfaces are represented.

| Brief item | V4 answer | Where |
|---|---|---|
| Buildings are black rectangles with small lights | Every building has one **material** picked by hash: board-marked concrete, corrugated metal, glass curtain wall, aged brick, plaster with timber frame. Each has its own pattern (seams, ribs + rivets, mullions + per-pane reflection, running-bond bricks, posts and beams), stains and spec. Detail fades out when a feature is smaller than ~2 pixels (no aliasing) | `glsl.ts` `wallMat` |
| Neon only exists as isolated emission | Signs are light sources: their **spill** is multiplied by the wall albedo (so the texture shows in the sign colour, glossy materials in streaks) and a wide term feeds the mist. Large boards spill proportionally less | `glsl.ts` `signOf`, `cityAt` |
| Signs float in the air | Drop shadow on the wall and two brackets back to the building | `glsl.ts` `signOf` |
| Oriental roofs superficial | Tiles are one glyph cell each (staggered rows, per-tile tone), rafters/brackets under the eaves, roof lit by the haze and sky | `glsl.ts` `roofTier` |
| Empty space between buildings | Corridor mist: multi-scale noise thresholded so most of the frame stays black, denser low, lit by the nearby signs and lanterns | `glsl.ts` end of `cityAt` |
| Foreground slab has no material | Brushed steel over concrete: horizontal brushing, panel seams with bolts, rain stains, a top face with thickness, wet vertical glints, an electrical box with a blinking LED and a conduit; lit by the sign colours (pools + the neon strip), fading with depth | `stage.ts` |
| Hero reads as silhouette + neon outline | Lighter leather albedo so mid-tones exist, quilted yoke, asymmetric diagonal zip, thicker torso/shoulders/sleeves/gloves, broad cool sheen lobe, violet bounce; rim term cut by about 40 % | `hero3d.py`, `Protagonist.ts` |
| Mask lenses | Lens reflection follows a slow ad-colour cycle (period of the billboards, ~9 s, crossfaded); streaks, not a uniform glow | `Protagonist.ts` |
| Billboards compete with the hero | LED screens dimmer for large and near boards; fewer electrical glitches | `glsl.ts` |

## Studies
Isolated studies were taken in the dev page with the same shaders (`?isolate=1`, `?raw=<layer>`): hero (`docs/captures_v4/07`), mask and jacket crops
(`08`, `09`), traditional and futuristic facade crops (`10`, `11`), neon on materials (`12`), lower foreground structure (`13b`). Dedicated per-material
swatch sheets were **not** produced; the materials were judged on the full city.

## Decisions
- Wall brightness is bounded on purpose: a first pass at ~1.5x the final level made the whole city a purple wash and the foreground wall a new focal point (rejected).
- Elevated train kept from V3 (viaduct, ~52 s period); it enriches the lower third but is rarely in frame.
