# V5 — research notes (what was actually consulted)

This file lists only sources that were really opened during V5 work, and what each one did (or did not) contribute.

## ASCII Magic — https://www.ascii-magic.com/ascii (re-read for V5)

* Read on 2026-11-27 (HTTP 200). The page is mostly a **catalogue**: it advertises 734 animated ASCII pieces, "Look" modes
  (Original, Halftone dots, Dense ASCII, Numbers, Binary, Letters, Blocks ░▒▓█, Squares, Lines, Dither ▚▞), shaded rotating
  solids, hand-built animated scenes (coasts, peaks, cities at night) and exports (GIF / MP4 / WebM / PNG wallpapers).
* It states an MIT licence for the pieces and links to docs (`/ascii/docs`) and a GitHub repository. The licence page and
  the repository were **not** opened, and no code was copied or ported.
* The page says nothing detailed about edge handling, colour handling or layered composition, so it gave **no new technique**.
  What it confirms, as a design idea only: character *sets* chosen per look (blocks for solid areas, dots for halftone,
  lines for structure) — which V5 already does with its allow-listed glyph atlas and per-layer thresholds.
* Nothing from it is bundled in V5; `THIRD_PARTY_LICENSES.md` is unchanged for this source.

## Reference images from the brief

The four pixel-art cyberpunk reference images the user supplied earlier in the project are **not available on disk in this
session** (a search of the project and the user profile found no image files). V5's architecture therefore follows the
**written** description of them in the brief (vertical city with traditional Asian buildings, an elevated train, dense
overlapping buildings, shop signs) and general knowledge of the pixel-art cyberpunk genre — it was **not** compared pixel by
pixel with the original images. Say so when judging the "compare with references" requirement.

## Other open-source procedural city / pixel-art libraries

None were consulted or reused in V5. The architecture kit (`src/city/arch.ts`) is written from scratch for this project:
building types, storey/bay grid, component functions, fixed pixel grid and Bayer dither.

## Techniques adopted (own implementation, standard in the field)

* **Fixed world pixel grid** (`PIX = 1/300` screen heights): the layer shader snaps coordinates before painting, so the base art
  is genuinely pixel art and the ASCII shape-matching sees crisp edges.
* **Ordered (Bayer 4×4) dither** for wall light and window halos: gradients become pixel-art dither instead of smooth ramps.
* **Component kit per bay** (slab, window, balcony, AC, pipe, shopfront, awning, sign band, parapet, rooftop furniture).
* **Level of detail by bay size in pixels**, so that distant layers show simple readable blocks instead of 1-pixel noise that the
  glyph grid would turn into mush.
