import { expect, test } from '@playwright/test';
import { imageStats, openApp } from './helpers';

const CODE = 'v2-4207-0-q-8-90-160-60-6-45-60-70-0-0';

test('loads without errors and draws a colourful pattern with WebGL', async ({ page }) => {
  const problems = await openApp(page, CODE);
  const canvas = page.locator('#stage');
  await expect(canvas).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__draws)).toBeGreaterThan(5);

  const size = await canvas.evaluate((c: HTMLCanvasElement) => ({ w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight }));
  expect(size.cw).toBe(640);
  expect(size.ch).toBe(400);
  expect(size.w).toBeGreaterThanOrEqual(320); // adaptive resolution never goes below half size
  expect(size.w).toBeLessThanOrEqual(640);

  const stats = await imageStats(page, await page.evaluate(() => window.__psy.still(5)));
  expect(stats).toMatchObject({ width: 640, height: 400 });
  expect(stats.darkFrac).toBeGreaterThan(0.02);
  expect(stats.darkFrac).toBeLessThan(0.6);
  expect(stats.meanSat).toBeGreaterThan(0.45);
  expect(stats.hueBins).toBeGreaterThanOrEqual(3);
  expect(problems).toEqual([]);
});

test('shows the controls and the seed code', async ({ page }) => {
  const problems = await openApp(page, CODE);
  await expect(page.getByRole('button', { name: 'Randomize' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Adjust seeds' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save PNG' })).toBeVisible();
  await expect(page.locator('#codeBadge')).toHaveText('#4207');
  expect(problems).toEqual([]);
});

test('works without the test hook', async ({ page }) => {
  const problems = await openApp(page, CODE, '');
  await expect.poll(() => page.evaluate(() => window.__draws)).toBeGreaterThan(5);
  expect(await page.evaluate(() => 'window.__psy' in window && !!window.__psy)).toBe(false);
  expect(problems).toEqual([]);
});

test('saves a PNG of the pattern', async ({ page }) => {
  await openApp(page, CODE);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save PNG' }).click()]);
  expect(download.suggestedFilename()).toBe(`psychedelic-${CODE}.png`);
});
