# Third-party licenses

| Component | Version | License | Use |
|---|---|---|---|
| [three.js](https://github.com/mrdoob/three.js) | 0.187.0 | MIT | WebGL renderer, shader material, render targets (bundled in the build) |
| [Cascadia Mono](https://github.com/microsoft/cascadia-code) via `@fontsource/cascadia-mono` | 5.3.0 | SIL Open Font License 1.1 | Glyph atlas font, embedded in the bundle as a data URI |
| [Vite](https://vite.dev), TypeScript, Vitest, `@types/three` | see `package.json` | MIT / Apache-2.0 | Build and test tooling (not shipped) |

## Inspiration (no code copied)

- **ASCII Magic** (<https://www.ascii-magic.com>, MIT) — the *Wind Through Grass* idea (a travelling gust field that bends
  every blade of a row) and the *Falling Leaves* idea (analytic sway + wrap-around) inspired the grass layer and leaf
  particles. The implementation here is an original GPU/TypeScript implementation; no ASCII Magic art or code is included.
- ASCII Magic's approach of ink-sorted character ramps with ordered dithering informed the flat-tone halftone (the
  implementation is original: bucketed ramps, hashed glyph choice and gradient-noise thresholds). No code was copied, so
  no MIT notice has to travel with this package; credit is given here because the idea influenced the design.
- `docs/ASCII_MAGIC_RESEARCH.md` records what was actually read on ascii-magic.com / the public repository during V3 (only
  public piece pages and docs; no source file of any piece was opened) and what was not.
- **Space colonization** (Runions, Lane, Prusinkiewicz 2007) and the **pipe model** (Shinozaki 1964) are published
  algorithms; the tree generator is an original implementation.
- The grass reference video supplied for V3 was used only to study blade proportion, density and motion (it is not included
  in, or traced into, the wallpaper).
- The five reference images supplied for the art direction were used only as composition / palette / silhouette guidance
  (they are not included in, or traced into, the wallpaper).
- Shape-matching ASCII rendering (matching a cell's sub-region luminance vector against glyph coverage vectors) is a
  well-known technique; the implementation is original.

## Artwork

All artwork (figure, scarf, environment) is generated procedurally by code in this repository. No image, model or video
asset is used. "Where Winds Meet" belongs to its respective owners; this is an unofficial fan work and uses no assets
from the game.
