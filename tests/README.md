# Tests

Every pull request and every push to `main` runs these on GitHub Actions (`.github/workflows/ci.yml`),
in two jobs: **Build and unit tests** and **Browser tests**.

GitHub only blocks a merge on them once a branch rule asks for it. To set that up: **Settings >
Branches > Add branch ruleset** (or **Add rule**) for `main`, turn on **Require status checks to pass**,
and add both job names. Until then a failing job is a warning, not a block.

On CI a failed browser test runs once more, so the report can show whether it is flaky, but a test
that only passes on that second try still fails the job.

| Kind | Where | Runs in | Checks |
|---|---|---|---|
| Unit | `tests/unit/` | Vitest, Node | Seed codes (format, round trips, old codes, rejects), `sanitize`, `randomParams` sweet spots, the seeded random generator, palettes stay blue, green and purple, the Randomize quality check, adaptive resolution (by GPU draw time, so a 30 fps cap or a 50 Hz screen keeps full resolution), uniform easing |
| Functional | `tests/functional/` | Vitest, jsdom | The real `main.ts` with a stand-in renderer: every control, Randomize choosing candidates, share links, the debounced address bar, keyboard shortcuts, Space and Enter on focused buttons |
| End-to-end | `tests/e2e/` | Playwright, Chromium with SwiftShader | The built app in a browser: draws a colourful pattern, Randomize and its calm crossfade (one full-screen draw per press), links old and new, the seed screen and keyboard use of its buttons, pause stops drawing but still shows changes, lost GPU context comes back, resolution under a 30 fps cap and on slow drawing, phone layout, PNG export, and a frame-cost benchmark |
| Visual | `tests/visual/` | Playwright, Chromium with SwiftShader | Pixel baselines in `tests/visual/__screenshots__/`: 17 pattern stills at fixed seed codes and a fixed animation time, plus 3 screenshots of the controls (desktop, seed screen, phone) |

## Run them

```bash
npm ci
npx playwright install --with-deps chromium   # once, for the browser tests
npm run typecheck
npm test               # unit and functional
npm run test:e2e       # builds, serves on port 4173, runs the browser tests
npm run test:visual
npm run test:all       # everything
```

The browser tests use SwiftShader, a software WebGL renderer, so they need no GPU and give the same
pictures on any machine. On a machine where Playwright can't download Chromium, point
`PW_CHROMIUM_PATH` at another Chromium build.

## Visual baselines

The pattern stills come out the same on any machine with SwiftShader: the baselines made with
Chromium 158 on one machine match Chromium 161 on GitHub's runners. The interface screenshots swap
the system fonts for two bundled fonts (Inter and JetBrains Mono) so they match too. CI is still
the reference, so check visual changes there.

When a change is meant to change the look:

1. Push it. The **Browser tests** job fails and uploads two artifacts: `playwright-report`, the
   failing run's report with each changed picture beside its baseline and a diff image, and
   `visual-baselines`, the full set re-rendered on CI.
2. Look at the diffs. If the new look is right, replace `tests/visual/__screenshots__/` with the
   `visual-baselines` artifact and commit it.

After this is on `main`, **Actions > CI > Run workflow** with "update snapshots" ticked renders new
baselines for any branch without running the other tests.

Tolerances are in `playwright.config.ts`. A pattern pixel counts as changed past about 4 levels of
brightness, and up to 0.2% of pixels may change. SwiftShader has given identical pixels on every
machine tried so far, so that only leaves room for rare rounding. A one-pixel seam along both
mirror lines changes about 0.65% of pixels and a 6 degree palette hue shift about 16%, so both fail.

## Frame cost benchmark

`tests/e2e/perf.spec.ts` records the median time to draw one 640x400 frame for four patterns. It
never fails on speed, since CI machines vary. The numbers are in the **Browser tests** job summary
and in `test-results/perf.json`, for comparing a shader change against the run before it.
