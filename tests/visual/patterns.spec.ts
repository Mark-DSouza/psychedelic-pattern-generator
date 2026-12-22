import { expect, test, type Page } from '@playwright/test';
import { openApp } from '../e2e/helpers';

// Pixel baselines of the shader at fixed seed values and a fixed animation time. A change to the
// shader, palettes or parameter maths shows up here as a diff image in the test report.
// Each still is rendered at full internal resolution through the ?test hook.

test.use({ viewport: { width: 400, height: 250 } });

const BASE = 'v2-4207-0-q-8-90-160-60-6-45-60-70-0-0'; // the defaults
const T = 7.5;                                           // animation time of every still

async function still(page: Page, code: string, t = T): Promise<Buffer> {
  const ok = await page.evaluate((c) => window.__psy.load(c), code);
  expect(ok, `seed code ${code}`).toBe(true);
  const url = await page.evaluate((time) => window.__psy.still(time), t);
  return Buffer.from(url.split(',')[1], 'base64');
}

test.beforeEach(async ({ page }) => {
  await openApp(page, BASE);
  await page.evaluate(() => { window.__psy.pause(); window.__psy.fixResolution(); });
});

const CASES: [name: string, code: string][] = [
  ['defaults', BASE],
  ['geometricity-50', 'v2-4207-0-q-8-90-160-60-6-45-60-70-0-50'],
  ['geometricity-100', 'v2-4207-0-q-8-90-160-60-6-45-60-70-0-100'],
  ['kaleidoscope-6-folds', 'v2-1234-1-k-6-100-150-80-8-40-60-70-0-30'],
  ['kaleidoscope-12-folds-sharp', 'v2-98765-4-k-12-80-200-50-9-30-70-60-15-85'],
  ['no-orbs', 'v2-4207-0-q-8-90-160-60-6-0-60-70-0-0'],
  ['max-orbs', 'v2-4207-0-q-8-90-160-60-6-100-60-70-0-0'],
  ['bands-outlines-hue', 'v2-4207-0-q-8-90-160-60-12-45-100-70-50-0'],
  ['low-warp-high-zoom', 'v2-4207-0-q-8-20-280-20-6-45-60-70-0-0'],
  ...[0, 1, 2, 3, 4, 5].map((i) => [`palette-${i}`, `v2-31337-${i}-q-8-90-160-60-8-40-60-70-0-20`] as [string, string]),
];

for (const [name, code] of CASES) {
  test(`pattern: ${name}`, async ({ page }) => {
    expect(await still(page, code)).toMatchSnapshot(`pattern-${name}.png`);
  });
}

test('pattern: later in the animation', async ({ page }) => {
  expect(await still(page, BASE, 42)).toMatchSnapshot('pattern-defaults-t42.png');
});

test('pattern: halfway through a Randomize crossfade', async ({ page }) => {
  const url = await page.evaluate(([a, b]) => window.__psy.fadeStill(a, b, 0.5, 7.5), [BASE, 'v2-98765-4-k-12-80-200-50-9-30-70-60-15-85']);
  expect(url).not.toBeNull();
  expect(Buffer.from(url!.split(',')[1], 'base64')).toMatchSnapshot('pattern-crossfade-half.png');
});
