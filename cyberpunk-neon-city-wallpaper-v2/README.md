# Neon Solitude V2 — Cyberpunk ASCII City (霓虹孤影)

> V2 is an independent rebuild. V1 (`../cyberpunk-neon-city-wallpaper`) is untouched and is the backup.

Animated ASCII wallpaper for **Wallpaper Engine**: a hooded mercenary in a dark leather jacket and a technical gas mask leans on a
rooftop rail above a vertical, rain-slick, neon Asian megacity ("the city that never sleeps"). Everything is drawn by code:
the city is a stack of procedural shader layers (sky, five building bands, stage, atmosphere), the protagonist is a layered
sprite **sculpted offline as a signed-distance-field 3D model (numpy) and baked to atlases**, lit at run time by the colours of the city around it, and the whole frame is converted to
coloured glyphs on the GPU. TypeScript + Three.js (WebGL2/GLSL) + Vite. No photo, model or video of the scene is used.

![main](docs/captures_v2/02_main_1080p.png)

## Install in Wallpaper Engine

1. `npm install`, then `npm run build` (Node 20+; developed on Node 24). This also runs the type check and the tests are run with `npm test`.
2. The folder `release/NeonSolitudeV2_CyberpunkASCIICity/` is the wallpaper (`index.html`, `assets/`, `project.json`, `preview.jpg`).
3. Wallpaper Engine → *Open Wallpaper* → *Open from File…* → `release/NeonSolitudeV2_CyberpunkASCIICity/project.json`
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

Studies and captures (V2) are in `docs/captures_v2/`: `01_v1_vs_v2`, `02-04` main at 1080p/1440p/4K, `05/06` presets B and C,
`07` protagonist isolated on black, `08` mask crop, `09` jacket crop, `10/11` traditional and futuristic architecture crops, `12` signs,
`13` hero in scene, `14` compositions A/B/C; `docs/studies/` has the lit 3D previews and the hair-vs-hood comparison. Art direction and the
reasoning: `docs/ART_DIRECTION.md`. The V1 images in `docs/captures/` are kept only for the comparison.

## What is in the frame

- **Sky & smog:** gradient, light dome over the horizon, drifting smog clouds, air-traffic lights with trails.
- **City (5 depth bands):** jittered building lots with stepped crowns, antennas with beacons, slanted roofs and pagoda tiers, lit
  window grids with flicker, LED-screen facades, neon strips, hanging vertical signs using real CJK glyphs (system CJK font when
  present, pseudo-hanzi otherwise), glow halos, depth haze, fog, optional wet-ground mirror. Far bands = soft digital painting, near
  bands = crisp characters.
- **Stage:** rooftop parapet, lantern strings, cables, lamp posts, parked cars and puddles (alley), catwalk + train line (vertical).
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
