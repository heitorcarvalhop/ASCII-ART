# V6 — research notes (what was actually consulted)

Only sources that were really opened during V6 work are listed.

## ASCII Magic — https://www.ascii-magic.com/ascii and /ascii/docs (read 2026-11-27, via a web-fetch subagent)

* A library of 734 pre-authored animated pieces, "a function from time to a frame of text"; the image/video converter is described as a separate,
  non-open product. No detail about glyph selection, contrast, edge handling or temporal stability for converted images.
* The docs say each cell's darkness comes from the ink of its glyph and the brightness of its colour, with the look's characters sorted by ink
  and the closest one drawn (a sort-by-ink lookup, not shape matching); the `dither` look is an 8×8 Bayer pattern; `dots` is a halftone.
* Licence: MIT ("Everything here is MIT licensed"; two photo pieces keep the Unsplash licence). The repository linked from the docs
  (`github.com/kailashsr338/ascii-magic-art`) was **not** opened. Nothing was copied or bundled.
* What it confirmed (design idea only): ink-sorted lookup is the common baseline, which is what V6's "classic ramp" comparison reproduces; V6 does not use its code.

## Alex Harri — "ASCII characters are not pixels" — https://alexharri.com/blog/ascii-rendering (Jan 2026; read 2026-11-27)

* Describes shape vectors from overlapping sampling circles per cell (6 staggered circles in the final version), normalised per component across all glyphs,
  nearest-neighbour lookup (k-d tree and caching for speed), *global* contrast enhancement (normalise, raise to an exponent) and *directional* contrast
  enhancement using external sampling circles that reach neighbouring cells, a GPU pipeline; no dithering and no temporal-stability technique.
* No licence is stated on the page and no code repository for the renderer is linked. **Nothing was copied.**
* Relation to this project: V5/V6 already use a 12-region (3×4) shape vector with per-region normalisation, a global contrast stretch around the cell mean
  (`uContrast`) and hysteresis against the previous frame. The post's *directional* contrast (external samples) is not implemented in V6; it is the most
  promising next step for crisp facade edges (listed as open).

## A third source (open-source implementation)

The subagent could not run a web search (its tool only fetches URLs), so no third write-up was read. No other open-source ASCII renderer was consulted
or reused in V6. This is a gap relative to the brief.

## Reference images

The user's original reference images are not on disk in this environment; V6 was judged against the written brief and against the V5 frames, not
pixel by pixel against the references.

## Techniques adopted (own implementation)

* Energy-preserving tone (ink × colour gain ≈ source luminance), area prefilter with mip LOD, per-layer exposure share (`tx`), sky/mist localisation,
  cluster rooflines, slab breaking, landmark signs. All written from scratch for this project; no third-party code is bundled in V6.
