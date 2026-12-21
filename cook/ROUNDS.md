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

## Round 06 (Mark's feedback, Dec 21)
Feedback: "on clicking the randomize button... there are couple of seconds where uncoherent rapidly shifting patterns are shown"; "refine the color palatte a little more towards the blue, green and purple; and less of the yellow and orange".
Changes:
- A new seed, palette, mirror style or fold count now crossfades: the old pattern stays and the new one fades in over 1.6 s. Morphing the noise offsets caused the rapid incoherent shapes. Small slider changes still morph.
- Every palette colour is folded into a cool hue range (green 125° to purple 295°) with a seamless triangle fold, so yellow and orange no longer appear. Renamed three palettes to match.
Result: crossfade frames read as one calm dissolve; six random results all blue, green, teal and purple.
