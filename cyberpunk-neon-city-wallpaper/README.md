# Neon Solitude — Cyberpunk ASCII City (霓虹孤影)

Animated ASCII wallpaper for **Wallpaper Engine**: a solitary figure in a heavy urban jacket and a technical gas mask leans on a
rooftop rail above a vertical, rain-slick, neon Asian megacity ("the city that never sleeps"). Everything is drawn by code:
the city is a stack of procedural shader layers (sky, five building bands, stage, atmosphere), the protagonist is a layered
sprite painted offline by code and lit at run time by the colours of the city around it, and the whole frame is converted to
coloured glyphs on the GPU. TypeScript + Three.js (WebGL2/GLSL) + Vite. No photo, model or video of the scene is used.

![main](docs/captures/08_main_1080p.png)

## Install in Wallpaper Engine

1. `npm install`, then `npm run build` (Node 20+; developed on Node 24). This also runs the type check and the tests are run with `npm test`.
2. The folder `release/NeonSolitude_CyberpunkASCIICity/` is the wallpaper (`index.html`, `assets/`, `project.json`, `preview.jpg`).
3. Wallpaper Engine → *Open Wallpaper* → *Open from File…* → `release/NeonSolitude_CyberpunkASCIICity/project.json`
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

Studies: `docs/captures/01_composition_comparison.png` (A/B/C), `02_preset_palette_comparison.png`, `03_animation_frames.png`,
`04…07` (protagonist, gas-mask and jacket studies), `08…10` (1080p / 1440p / 4K). Art direction and the reasoning behind the
choices: `docs/ART_DIRECTION.md`.

## What is in the frame

- **Sky & smog:** gradient, light dome over the horizon, drifting smog clouds, air-traffic lights with trails.
- **City (5 depth bands):** jittered building lots with stepped crowns, antennas with beacons, slanted roofs and pagoda tiers, lit
  window grids with flicker, LED-screen facades, neon strips, hanging vertical signs using real CJK glyphs (system CJK font when
  present, pseudo-hanzi otherwise), glow halos, depth haze, fog, optional wet-ground mirror. Far bands = soft digital painting, near
  bands = crisp characters.
- **Stage:** rooftop parapet, lantern strings, cables, lamp posts, parked cars and puddles (alley), catwalk + train line (vertical).
- **Atmosphere:** ground fog, steam plumes from vents, three bands of rain, sparks.
- **Protagonist:** 12 painted layers (pack, katana, jacket, collar, hair, head, gas mask, hose, chest unit, sleeve, forearm) with
  albedo / normal / specular / two emissive channels. Key light (left) and rim light (right) take the palette colours; mask visor,
  filter ring and crest glow in them. Jacket, collar, hair and hose sway with the wind field; the figure breathes.
- **ASCII conversion:** shape-matching against glyph coverage vectors (12 regions), hysteresis for temporal stability, full-colour
  glyphs (hue of the covered scene), curated glyph allow-list for flat tones, a finer grid for the protagonist.

## Controls (dev)

`npm run dev` serves on <http://localhost:5173>. URL parameters used for the studies: `comp=balcony|alley|vertical`,
`pal=neonDusk|electricAlley|sakuraCircuit`, `t=<seconds>` (frozen time), `isolate=1` (protagonist only), `raw=<layer>` (a layer
before ASCII conversion), `key=`, `rim=`, `amb=` (protagonist light multipliers), `charSize=`, `rows=`. No UI or FPS text is ever drawn on
the wallpaper.

## Limitations (honest list)

- Not run inside Wallpaper Engine; all captures come from headless Chromium with SwiftShader (CPU WebGL). Frame rate and GPU
  cost on a real GPU were **not measured**; quality tiers and an FPS cap exist but are untuned for real hardware.
- The protagonist is stylised and still has a slightly "inflated" 3D-toy quality in the painted source; in ASCII the silhouette,
  mask visor, filter ring, katana hilt and backpack read, but the jacket interior is mostly dark with edge light.
- Compositions B and C are playable and kept, but A is the polished one: in C the protagonist is small and tends to blend into the
  pink haze behind it.
- The lower third of A (wet street reflection) is sparse; the planned edge sign, billboard silhouette and foliage framing are not done.
- CJK signs depend on a system CJK font; without one, pseudo-hanzi shapes are drawn instead.
- The 4K capture was made in software and is large; real-time 4K cost is unknown.

## Licences

See `THIRD_PARTY_LICENSES.md`.
