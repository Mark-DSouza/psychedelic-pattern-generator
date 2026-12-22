import { expect, test } from '@playwright/test';
import { imageStats, openApp } from './helpers';

const CODE = 'v2-4207-0-q-8-90-160-60-6-45-60-70-0-0';
const draws = (page: import('@playwright/test').Page) => page.evaluate(() => window.__draws);

test('pausing stops all drawing, and play starts it again', async ({ page }) => {
  const problems = await openApp(page, CODE);
  await page.waitForTimeout(500);
  await page.keyboard.press(' ');
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
  await page.waitForTimeout(300);
  const paused = await draws(page);
  await page.waitForTimeout(1000);
  expect(await draws(page)).toBe(paused);

  await page.keyboard.press(' ');
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect.poll(() => draws(page)).toBeGreaterThan(paused + 3);
  expect(problems).toEqual([]);
});

test('a paused pattern still updates when a setting changes', async ({ page }) => {
  await openApp(page, CODE);
  await page.evaluate(() => window.__psy.pause());
  await page.waitForTimeout(300);
  const before = await draws(page);
  await page.evaluate(() => window.__psy.set({ warp: 1.2 }));
  await expect.poll(() => draws(page)).toBeGreaterThan(before);
});

test('the pattern comes back after the GPU context is lost and restored', async ({ page }) => {
  const problems = await openApp(page, CODE);
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const gl = (document.getElementById('stage') as HTMLCanvasElement).getContext('webgl')!;
    const ext = gl.getExtension('WEBGL_lose_context')!;
    ext.loseContext();
    (window as unknown as { __ext: WEBGL_lose_context }).__ext = ext;
  });
  await page.waitForTimeout(300);
  // Randomize while the context is gone must not throw.
  await page.keyboard.press('r');
  await page.evaluate(() => (window as unknown as { __ext: WEBGL_lose_context }).__ext.restoreContext());
  await page.waitForTimeout(500);
  const before = await draws(page);
  await expect.poll(() => draws(page)).toBeGreaterThan(before + 3);
  const stats = await imageStats(page, await page.evaluate(() => window.__psy.still(5)));
  expect(stats.meanSat).toBeGreaterThan(0.45);
  expect(stats.hueBins).toBeGreaterThanOrEqual(3);
  expect(problems.filter((p) => !/CONTEXT_LOST_WEBGL/.test(p))).toEqual([]);
});

test('adaptive resolution stays between half and full size', async ({ page }) => {
  await openApp(page, CODE);
  await page.waitForTimeout(3000);
  const scale = await page.evaluate(() => window.__psy.scale());
  expect(scale).toBeGreaterThanOrEqual(0.5);
  expect(scale).toBeLessThanOrEqual(1);
});

test('the page resizes the drawing with the window', async ({ page }) => {
  await openApp(page, CODE);
  await page.evaluate(() => window.__psy.fixResolution());
  await page.setViewportSize({ width: 500, height: 300 });
  await expect.poll(() => page.locator('#stage').evaluate((c: HTMLCanvasElement) => [c.width, c.height])).toEqual([500, 300]);
});
