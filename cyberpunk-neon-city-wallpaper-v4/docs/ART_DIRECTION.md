# Art direction — Neon Solitude V2 (reconstruction)

V1 (`../cyberpunk-neon-city-wallpaper`, untouched) is the backup. V2 is an independent project that rebuilds the protagonist, the
architecture, the signs, the lighting and the rain around one idea: **a cinematic digital painting that happens to be made of
characters**, not a vector illustration with an ASCII filter.

## What was wrong in V1 and what V2 does about it

| V1 problem | V2 answer |
|---|---|
| Character = flat vector shapes with neon outlines | Character is a **sculpted volume**: an offline signed-distance-field model (`tools/character/hero3d.py`, `sdf3d.py`) sphere-traced and baked into albedo+AO / normal / spec+emissive atlases, lit at run time by the palette lights. Shape comes from shading, not outlines. |
| Geometric gas mask | Shell, two side filter canisters with ribbed rings, central respirator, corrugated hose, goggles with domed lenses, bolts, indicator lights, strap; lenses reflect the city (animated). |
| Jacket not Samurai-like | Tall structured collar with a light strip, bulky shoulders, heavy sleeves with bands, centre zip, panel seams, original oni-mask patch on the sleeve (no official logo), backpack + katana. Black/charcoal albedo; colour only from key/rim light and a few emissives. |
| Artificial hair | Both studied (`docs/studies/hero_hair_lit.png`, `hero_hood_lit.png`). The 3D hair read as a pile of noodles; the **hood** reads as clothing, adds silhouette and mystery → hood chosen. |
| Buildings = rectangles with coloured windows | Chinese pagoda tiers with curved eaves and lanterns, domes, setbacks, sky-bridges, balcony lanterns, pipes, slanted roofs, antennas (`glsl.ts`: `roofTier`, `pagodaOver`, `bridgeOver`). |
| Meaningless sign glyphs | Signs spell real words from a fixed list (夜市, 電脳, 未来, 龍, 新世界, 深夜, ホテル, ラーメン, 酒場 …), original fictional strings only (`SignAtlas.ts`). |
| Flat luminous blocks, huge pink fields | Palette moved to the brief's anchors (#030509 … #DCECF2), sky/glow/haze darkened, a clear dark corridor behind the hero in the mid layers. |
| Incoherent reflections / empty lower third | The parapet face became a wet-concrete surface with vertical smears that use the same colours as the signs above and fade downwards, plus a puddle line at the slab. |
| Rain as uniform streaks | Four depth layers (length, brightness, speed, slant and density differ), wind-dependent slant, head-first streaks, ripples and spray on the coping. |

## Process for the protagonist (isolated on black first)

Approaches compared: (1) high-density ASCII sprite drawn directly; (2) reference-segmented base (rejected: no permitted external
reference, and the user's images are inspiration only); (3) layered 2D illustration (`paint_hero.py`, kept for the record: it gave the
"inflated plastic" look); (4) **hybrid: procedural 3D sculpt baked to layered atlases, lit at run time and converted to glyphs on the GPU**.
(4) won because the ASCII shape-matching pass responds to *shading gradients*; shading from real normals gives the glyph density
variation that outlines cannot. It stays real ASCII (the atlases are never displayed). Layers stay independently animatable:
`arm_far, pack, jacket, collar, head, hair, mask, hose, sleeve` with rigid / hanging / streamer / bell deformation modes.

Lighting response of the sprite (`Protagonist.ts`): tight diffuse falloff so the leather has a real shadow side, a cool light from the right,
a glossy key highlight, rim light on the silhouette, emissive masks for the collar strip, filter rings, lens reflections and LEDs.

## Composition

Natural three-quarter pose leaning on the parapet, mask visible, hero in the right third (`hero.x = 0.74`), monumental city behind, mid layers
cleared behind the figure so the silhouette reads against a dark, hazy skyline. Presets B (alley) and C (vertical) are kept but are
**less refined** than A.

## Depth planes

sky → far skyline (`far2`) → hazy distant city (`far1`) → mid buildings (`mid2`, `mid1`) → near signs/structures (`near`) → stage (parapet, poles,
cables) → protagonist (own finer glyph grid) → atmosphere (fog, steam, rain, sparks). Each band has its own haze, window size, rim light,
update rate, glyph threshold and parallax.

## Known gaps (see README → Limitations)

Elevated train only in composition C; digital-ad alternation limited to the sign flicker; the jacket reads as smooth rubbery cloth rather than
creased leather; no Wallpaper Engine run.
