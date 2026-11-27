# Art direction — Neon Solitude

**Idea:** a lone, masked rebel looks over a city that never sleeps. Solitude, rebellion, contemplation, decaying futurism.
The city is a protagonist too: dense, vertical, saturated with signage, but arranged so that it stays dark and alive rather
than noisy.

## Visual language

- **Far = digital painting, near = real ASCII.** Distant bands are hazy, low-contrast, small windows (the glyphs melt into
  colour); near bands are crisp with large windows, rim lights and signs.
- **Palette budget (target):** ~45 % black / deep blue, 20 % purple–dark magenta, 15 % cyan–blue neon, 10 % neon pink,
  5 % yellow–orange accents, 5 % white light. Each preset (`src/config/Palettes.ts`) defines sky, glow, body, haze, rim, five
  neon colours, fog, rain and the three protagonist lights.
- **Depth:** haze, fog, parallax, rim lights and update rate all scale with the band's depth.
- **Selective density:** the protagonist is rendered in its own pass with a finer glyph grid (×1.6) and an overlay window.
- **Avoided:** scanline stripes, outlines around everything, uncontrolled noise, a dominant horizontal grid, UI/FPS text.

## Compositions studied (`docs/captures/01_composition_comparison.png`)

| | A — Rooftop balcony | B — Street / alley | C — Vertical city |
|---|---|---|---|
| Idea | figure on a rooftop rail, the city spread behind and below | figure at street level, walls of signs closing in | tiny figure under a wall of towers |
| Hero legibility | **best**: dark sky/glow behind, cyan rim reads | good once a clear corridor was cut behind it | weak: blends into the pink haze |
| City impact | wide skyline, stepped crowns, pagoda tiers | densest, most "signage", but heavy | strongest verticality, but busiest |
| Animation potential | steam, rain, cables, air traffic, reflections | rain + puddles + lantern strings | train line, lanterns |
| Verdict | **chosen as the main composition** (Neon Dusk) | kept as *Electric Alley* | kept as *Sakura Circuit* |

First renders of B and C were far too bright and dense (the near layers filled the frame, no sky, hero lost); they were retuned
(lower window/lit probability, more gaps, higher haze/black cut, clear corridor behind the hero). The retuned parameters are in
`src/city/Compositions.ts`; the pre-retune file is preserved as `docs/discarded/Compositions.pre-retune.ts.txt`.

## Protagonist

Three-quarter back view, head turned to the left, forearm resting on the rail. Studies: `04_protagonist_ascii_isolated.png`,
`05_protagonist_painted_source_lit.png`, `06_gas_mask_study.png`, `07_jacket_study.png`.

- **Gas mask:** wrap-around visor lens with edge light and glint, central respirator plate with grille slots, cheek filter canister with
  a neon ring and ribs, chin port with a ribbed hose down to a chest battery unit, status LEDs, strap.
- **Jacket:** heavy stand-up collar with orange lining, shoulder yoke with neon piping, sleeves with off-white / red / yellow bands,
  back crest (original ring-and-wave symbol), tall pack with vents and LEDs, katana hilt over the shoulder.
- **Discarded:** the first body (v1, `tools/character/paint_hero_v1_discarded.py`) was a column with a tiny head — it read as an
  inflated sausage. v2 widened the shoulders, sloped the upper arm into the forearm on the rail and scaled the head group ×1.32.
- **Legibility in ASCII:** albedo values were lifted (a near-black jacket produces no glyphs), rim light on the silhouette,
  key/ambient gains raised at run time (`Protagonist.setLight`).

## Animation

Neon pulses (emissive parts), flickering windows, drifting fog and smog, steam plumes, rain, air-traffic lights, swaying cables,
jacket / collar / hair / hose reacting to the wind field, breathing. The figure itself stays mostly still.
Frames: `03_animation_frames.png`.

## Open polish (not done)

Huge vertical edge sign with Latin letters, billboard with a silhouette, dark foliage framing, central magenta canyon haze,
reflection of the figure on wet ground in B, a richer lower third in A, a train in A/B.
