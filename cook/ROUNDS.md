# Cook ledger: psychedelic shape generator

Started: 2026-12-20 22:20 UTC
Gate: stills approved [no] | live generator [built]

## Decisions
- Took the intake defaults, since Mark's message answered the build question and not the rest.
- Vite + TypeScript + one WebGL1 fragment shader, so it runs on weak GPUs and builds to static files.
- "Valid random seed values" = values drawn from narrower sweet-spot ranges, then a 48x48 test render that rejects mostly dark, washed-out or single-hue results (up to 12 tries).

## Round 01
Focus: first working render. Result: rich colour and symmetry, but almost no dark gaps, neighbouring bands too close in hue, two palettes pastel, orbs too large.

## Round 02
Changes: golden-ratio hue step per band, dark gaps from the noise field, stipple dots, sphere-shaded orbs and eyes, reworked palettes.
Result: much closer to the references; still only 2-3 hues per frame, few orbs.

## Round 03
Changes: spatial hue drift, smaller and more numerous orbs, brighter stipple.
Result: hue variety close to R01/R03. Peacock palette washed out.

## Round 04
Nine random results. Most good; a few mostly dark or nearly one colour. Fixed Peacock.

## Round 05
Added the quality check to Randomize. Nine random results, all colourful and balanced.
Found and fixed a bug where the hidden error overlay covered the whole app (CSS display overrode `hidden`). Checked desktop and phone layouts. Slowed colour drift slightly.
