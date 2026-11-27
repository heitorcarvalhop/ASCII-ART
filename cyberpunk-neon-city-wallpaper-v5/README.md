# Neon Solitude V5 — Pixel-art architecture (霓虹孤影)

> V5 is an independent project cut from V4 (`../cyberpunk-neon-city-wallpaper-v4`, untouched, the backup). V3, V2, V1 and Crimson Night are untouched too.
> V5 keeps the protagonist, the engine and the ASCII renderer and changes how the city is built: every layer is first painted as procedural **pixel-art architecture** (building types, storeys and bays, component kit, fixed pixel grid, Bayer dither) and only then converted to glyphs in real time. See `docs/ART_DIRECTION_V5.md`, `docs/V5_RESEARCH_NOTES.md` and the captures in `docs/captures_v5/`.

Animated ASCII wallpaper for **Wallpaper Engine**: a hooded mercenary in a dark leather jacket and a technical gas mask leans on a
rooftop rail above a vertical, rain-slick, neon Asian megacity. Everything is drawn by code (TypeScript + Three.js WebGL2/GLSL + Vite);
no photo, model or video of the scene is used. The protagonist is a layered sprite sculpted offline as an SDF 3D model (numpy) and baked to atlases.

![main](docs/captures_v5/06_main_1080p.png)

## Install in Wallpaper Engine

1. `npm install`, then `npm run build` (Node 20+; developed on Node 24). This also runs the type check and the tests are run with `npm test`.
2. The folder `release/NeonSolitudeV5_CyberpunkASCIICity/` is the wallpaper (`index.html`, `assets/`, `project.json`, `preview.jpg`).
3. Wallpaper Engine → *Open Wallpaper* → *Open from File…* → `release/NeonSolitudeV5_CyberpunkASCIICity/project.json`
   (or copy the folder to `…/wallpaper_engine/projects/myprojects/`).
4. Everything is adjustable in the *Properties* panel: preset, FPS limit, quality, character size, rain, steam, fog, signs, windows,
   traffic, reflections, particles, wind, protagonist visibility/scale/position, mouse parallax …

> **Not verified:** Wallpaper Engine itself was not available here. The package was checked as a classic-script page opened from
> `file://` in headless Chromium (software GL, SwiftShader) and as a dev-server page; the property panel, `applyGeneralProperties`
> FPS and pause handling inside Wallpaper Engine are untested, and no real-GPU performance was measured (see *Limitations*).

## Presets

| Preset | Composition | Palette | Mood |
|---|---|---|---|
| **Neon Dusk** (main, default) | A — rooftop balcony | magenta + cyan + violet | wet city, calm, contemplative |
| **Electric Alley** | B — street / alley | electric blue + neon green + hot pink | denser signs, heavier rain, puddle reflections |
| **Sakura Circuit** | C — vertical city | neon pink + purple + soft red | more Asian, petals/particles, drier |

Studies and captures (V3) are in `docs/captures_v4/`; the V2 ones stay in `docs/captures_v2/`. Numbering in `docs/captures_v4/`:: `01_v1_vs_v2`, `02-04` main at 1080p/1440p/4K, `05/06` presets B and C,
`07` protagonist isolated on black, `08` mask crop, `09` jacket crop, `10/11` traditional and futuristic architecture crops, `12` signs,
`13` hero in scene, `14` compositions A/B/C; `docs/studies/` has the lit 3D previews and the hair-vs-hood comparison. Art direction and the
reasoning: `docs/ART_DIRECTION.md`. The V1 images in `docs/captures/` are kept only for the comparison.

## What is in the frame

- **Sky & smog:** gradient, light dome over the horizon, drifting smog clouds, air-traffic lights with trails.
- **City (6 depth bands on the balcony: far2, far1, mid2, mid1, low, near):** jittered building lots with stepped crowns, antennas with beacons, slanted roofs and pagoda tiers, lit
  window grids with flicker, LED-screen facades, neon strips, hanging vertical signs using real CJK glyphs (system CJK font when
  present, pseudo-hanzi otherwise), glow halos, depth haze, fog, optional wet-ground mirror. Far bands = soft digital painting, near
  bands = crisp characters.
- **Stage:** a balcony wall seen in perspective (flat under the figure, falling away to the left with a railing parallel to its top, no full-width divider), an elevated viaduct with an occasional train, rooftop parapet smears, lantern strings, cables, lamp posts, parked cars and puddles (alley), catwalk + train line (vertical).
- **Atmosphere:** ground fog, steam plumes from vents, three bands of rain, sparks.
- **Protagonist:** 9 baked layers (arm_far, pack+katana, jacket, collar, head/hood, hair, gas mask, hose, sleeve) with albedo+AO / normal /
  specular + two emissive channels. Black/charcoal leather; key light (left) and rim light (right) take the palette colours; collar strip, filter
  rings, lens reflections, LEDs and the original oni patch glow. Jacket, collar and hose sway with the wind field; the figure breathes.
- **ASCII conversion:** shape-matching against glyph coverage vectors (12 regions), hysteresis for temporal stability, full-colour
  glyphs (hue of the covered scene), curated glyph allow-list for flat tones, a finer grid for the protagonist.

## Controls (dev)

`npm run dev` serves on <http://localhost:5173>. URL parameters used for the studies: `comp=balcony|alley|vertical`,
`pal=neonDusk|electricAlley|sakuraCircuit`, `t=<seconds>` (frozen time), `isolate=1` (protagonist only), `raw=<layer>` (a layer
before ASCII conversion), `key=`, `rim=`, `amb=` (protagonist light multipliers), `charSize=`, `rows=`. No UI or FPS text is ever drawn on
the wallpaper.

## Limitations (honest list)

- Not run inside Wallpaper Engine; all captures come from headless Chromium with SwiftShader (CPU WebGL). GPU cost and real frame rate were **not
  measured**.
- The protagonist is much better than V1 but still stylised: the jacket reads as smooth, slightly rubbery cloth (no leather creases), the proportions of
  the hood/mask are chunky, and at 4K zoom lit flat surfaces show a visible horizontal row structure (the "scan line" issue is reduced, not eliminated).
- Compositions B and C are kept but are less refined than A: B is blue-heavy, C is busy and its protagonist is small.
- Only composition C has an elevated train; digital ads only flicker/pulse (no real alternating ad content); no dedicated skyline silhouette of
  futuristic megastructures beyond tall asymmetric towers, bridges and pipes.
- Reflections: the parapet wall mirrors sign colours as smears and the coping gets splashes; there is no true planar mirror of the whole city in A.
- CJK signs depend on a system CJK font; without one, pseudo-hanzi shapes are drawn instead.
- The animation recording is a short software-rendered clip, not a real-time capture.

## Licences

See `THIRD_PARTY_LICENSES.md`.

## V3 status and limitations (historical; V4 status below)

Verified here: `npm test` 26/26, `npm run build` OK, the package `release/NeonSolitudeV5_CyberpunkASCIICity/` opened from `file://` in headless Chrome (SwiftShader) and
rendered; captures 1080p/1440p/4K of composition A, 1080p of B and C, isolated hero, crops, a 24-frame stepped time-lapse (`15_animation_stepped_timelapse.mp4`,
frozen-time frames, **not** a real-time recording).

Not verified: Wallpaper Engine itself, any real GPU, frame rate or GPU cost (nothing measured).

Known weaknesses: presets **B and C were not reworked** and got brighter/busier from the shared facade detail (B washes out blue, C is very pink, hero small);
the visor reads as a flat teal bar at 1080p; the hero is still magenta-heavy on lit folds and dark elsewhere; city windows can show through the dimmest parts
of the figure; horizontal row structure of the glyph grid remains on lit flat areas at 4K; the wall under the hero is a large dark rectangle (intentional rest area,
but still a strong horizontal edge on the right); the elevated train was not seen in the captured frames (period ~52 s, off-screen at t=9 s and in the 10 s stepped capture);
digital ads alternate in colour and brightness, not in content; there is no planar reflection of the whole city on the balcony preset.

## V4 status and limitations (honest)

Verified here: `npm test` 28/28 (two of the new tests only check shader source strings, not rendering), `npm run build` OK, the package
`release/NeonSolitudeV5_CyberpunkASCIICity/` opened from `file://` in headless Chrome (SwiftShader) and rendered. Captures: composition A at 1080p/1440p/4K, B and C at 1080p,
isolated hero, crops, a 24-frame stepped time-lapse (`docs/captures_v4/15_animation_stepped_timelapse.mp4`, frozen-time frames, **not** a real-time recording).

Not verified: Wallpaper Engine itself, any real GPU, frame rate or GPU cost (nothing measured).

Known weaknesses:
- The five wall materials read mostly as glyph-density and tint differences between windows; at 1080p they are subtle. Concrete, metal, brick and timber are not clearly told apart from each other.
- The corridor mist is very discreet and is hard to see in stills; it was not isolated in a dedicated study.
- Presets **B and C are still not reworked**. B is better after capping the wall ambient but remains blue and dense; C remains a busy purple wall with a small hero.
- The right-hand near building and its large boards are still the brightest, busiest area next to the hero.
- The foreground wall is textured but remains a large, pinkish dark block with a strong horizontal top edge.
- The jacket has more volume and mid-tones but still reads as smooth, creased leather with cyan sheen on the right side; the oni patch is small.
- Mask lens reflection follows the ad-colour period (~9 s), not the actual billboard pixels.
- Horizontal row structure of the glyph grid is still visible on lit flat areas at 4K.
- Dedicated per-material swatch studies were not produced; no Samurai-jacket reference was consulted this round.


## V5 status and limitations (honest)

**What is new:** pixel-art architecture kit (`src/city/arch.ts`: 5 building types, storey/bay grid, windows with interiors, balconies,
laundry, AC units, pipes, shopfronts, awnings, sign bands, lattice windows, pent roofs, tile roofs, water tanks); fixed pixel grid
and Bayer-dithered light; level of detail by bay size; low traditional shophouses between towers (pagodas only on them); a five-car
elevated train on a girder with piers and catenary, occluded by the nearest buildings and refreshed at 24 Hz; hidden design studies
`?study=A|B|C`; `?lseed=N` to browse arrangements.

**Verified here:** `npm test` (33 tests pass), `npm run build`, the package `release/NeonSolitudeV5_CyberpunkASCIICity/` opened from
`file://` in headless Chromium with software GL (SwiftShader). Captures in `docs/captures_v5/` come from that setup.

**Not verified:** Wallpaper Engine itself (property panel, FPS/pause handling); any real-GPU performance (no frame-rate or GPU-time
figures were measured, so none are claimed — the extra work is more arithmetic per city pixel plus the stage layer at 24 Hz instead of 12);
the four original reference images were not available on disk, so there was no direct comparison with them.

**Known weaknesses:**
* ASCII at 160 rows cannot carry the 300-pixel base art: mid and far layers read as lit blocks and slab lines in the glyph frame; the raw base-art captures show the real detail.
* Tower lots (type 3) still use the V4 facade code; the skyline's tall buildings are the least architectural part.
* The Electric Alley and Sakura Circuit presets get the new architecture but were tuned much less than Neon Dusk (alley walls still read blue-washed).
* The protagonist was not changed in V5.
* The time-lapse (`19_animation_stepped_timelapse.mp4`) is stepped frames captured one by one, not a real-time recording.
