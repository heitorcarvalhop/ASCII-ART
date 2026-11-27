# Art direction — Neon Solitude V3 (Neo Tokyo)

V3 is cut from V2 and keeps its engine. Only the art and the composition change. Each row is a problem named in the V3 brief and what was done about it
(verifiable in `docs/captures_v3/`).

| Problem | V3 answer | Where |
|---|---|---|
| Hero has little volume | Hero is 16 % larger (`hero.h` 0.62 → 0.72), lit by **located** lights (hot spot with distance falloff, occlusion, cold street bounce) instead of one directional paint | `Protagonist.ts`, `Compositions.ts` |
| Mask looks geometric | Re-sculpted: rubber gasket + raised collar + bayonet lugs on the respirator, stepped filters with a rubber boot, three small LEDs instead of a neon ring, one wrap-around visor with bridge and screws instead of two circles | `tools/character/hero3d.py` |
| Jacket is not Samurai enough / rubbery | Procedural leather **creases** perturb the baked normal (anisotropic folds, dark valleys), sharper glossy highlights, red piping on the yoke seam; the oni patch, collar strip, zips, panels, red cuff bands stay | `Protagonist.ts`, `hero3d.py` |
| Magenta "painted" on the hero | Key colour only where the sign is (falls off), neutral cool ambient, cyan rim from the right; no flat magenta fill | `Protagonist.ts` |
| Isolated buildings | Lot gaps of the mid bands cut from 12–20 % to 3–7 %; a sixth band of low roofs fills the space below the horizon line | `Compositions.ts` |
| Big cyan surface behind the hero | The LED-screen facade is segmented into panels with grout lines and per-panel brightness, glass walls are dimmer, and the sign halo is clamped so it no longer floods the neighbouring facade | `glsl.ts` |
| Horizontal divider | The parapet is now a **sloped wall**: flat under the hero, falling to the left, with a perspective railing; the lower city is visible beyond it | `stage.ts` |
| Empty lower third | Low roofs band, an elevated viaduct with a train every ~52 s, wet-road glints, wall smears of sign colours, cables | `stage.ts`, `Compositions.ts` |
| Shallow architecture | Facade stories on mid/near bands: ledges with shadow, recess shading at the edges, air-conditioners with fans, shopfronts with awnings | `glsl.ts` |
| Rain too big | The rain cycle is now in screen-height units (drop length 0.04–0.11 screen heights; V2 near drops were ~0.7). **Also fixed a V2 bug: drops were moving upwards.** | `glsl.ts` |
| Signs do not light the surroundings | Two-scale halo (tight + wide, radius clamped) on the facade pixels around each sign | `glsl.ts` |
| Animations | Digital ads now alternate campaigns every ~9 s with a fade; viaduct train; existing windows flicker, steam, sign pulses, beacons, wind sway and breathing are kept | `glsl.ts`, `stage.ts` |

## Visor tint study
Cyan, red and magenta were all rendered (`?lens=cyan|red|magenta`, `docs/captures_v3/`). Cyan was kept: it reads as glass against the magenta key light, where red
and magenta merge with the rim/key colours. The tint only changes the reflection colour, the lens itself stays black glass.

## Method (A–F proofs)
A hero isolated · B mask crop · C jacket crop · D architecture crops · E full city · F integrated composition (all in `docs/captures_v3/`).
Approaches discarded: the 3D hair (V2, noodle-like), a full-width glow wash around signs (flooded facades pink; replaced by the clamped two-scale halo).
