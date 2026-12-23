# Psychedelic Shape Generator

A browser app that draws a slowly moving, mirror-symmetric neon pattern in the style of the images in `references/`. Everything is drawn live by one WebGL fragment shader, with no image assets.

## Use it

- **Randomize** (or press `R`) picks new seed values and crossfades calmly to the new pattern. It test-renders each candidate at low resolution and keeps only ones that come out colourful and balanced (not mostly dark, washed out, or one colour).
- **Adjust seeds** (or `S`) opens the seed screen: seed number, palette, mirror style (quad mirror like the references, or kaleidoscope), geometricity (low: diffuse liquid shapes, middle: sinusoidal curves, high: sharp triangular kaleidoscope facets), folds, warp, zoom, swirl, colour bands, orbs, outlines, hue shift and speed. Changes morph smoothly instead of cutting.
- **Seed code**: every setting is packed into a short code like `v2-4207-0-q-8-90-160-60-6-45-60-70-0-50`. It is kept in the page URL, so a link always reopens the same pattern. Paste a code into the seed screen to load it. Older codes without the `v2-` prefix still load.
- `Space` pauses, `P` saves a PNG, `H` hides the controls.
- Open the page with `?test` to get the `window.__psy` hook used for automated stills and checks.

## Run it

```bash
npm install
npm run dev      # local dev server
npm run build    # static build in dist/, works from any folder
npm test         # unit and functional tests
npm run test:all # type check, unit, functional, end-to-end and visual tests
```

See [tests/README.md](tests/README.md) for what each test suite covers and how to update the visual baselines.

## Deploy

Every merge to `main` publishes the site to https://psychedelic.markdsouza434.dev through GitHub Pages. The **Deploy to GitHub Pages** job in `.github/workflows/ci.yml` runs only after **Build and unit tests** and **Browser tests** pass, and it publishes the exact build those tests checked. Pull requests run the tests but never deploy.

One-time setup (repository settings and DNS):

1. **Settings > Pages > Build and deployment > Source:** GitHub Actions.
2. **Settings > Pages > Custom domain:** `psychedelic.markdsouza434.dev` (add it here before the DNS record).
3. DNS for `markdsouza434.dev`: a `CNAME` record with name `psychedelic` and target `mark-dsouza.github.io`.
4. Once GitHub has issued the certificate, tick **Enforce HTTPS** on the same Pages screen.

The build uses a relative base path (`vite.config.ts`), so it works at the domain root with no changes.

## How it works

- `src/shader.ts`: the pattern. Mirror or kaleidoscope fold, an animated radial twist, three layers of domain-warped noise, colour bands from cosine palettes built in HSV within a cool blue, green and purple range, with hue, saturation and brightness cycling at different rates for many distinct colours with ink outlines and airbrush shading, dark gaps with stippled dots, and shaded orbs and eyes.
- `src/params.ts`: the seed values, their ranges, palettes, the random "sweet spot" ranges and the seed code format.
- `src/renderer.ts`: WebGL setup and recovery after a lost GPU context, smooth morphing between settings, crossfades from a still of the screen, the low-resolution quality check, and PNG export. While paused it draws nothing.
- `src/quality.ts`: how the quality check scores a test render (dark share, saturation, number of hues).
- `src/resolution.ts`: adaptive resolution for weak GPUs.
- `src/main.ts`: the main screen and the seed screen.

`cook/` holds the brief and round log from building it with the cook skill.
