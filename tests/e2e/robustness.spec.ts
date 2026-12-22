import { expect, test } from '@playwright/test';
import { frameDiff, imageStats, openApp, trackLastFrame, waitForStill } from './helpers';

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

test('a paused pattern still updates on screen when a setting changes', async ({ page }) => {
  await openApp(page, CODE);
  await trackLastFrame(page);
  await page.waitForFunction(() => !!window.__lastFrame);
  await page.evaluate(() => window.__psy.pause());
  await waitForStill(page);
  const before = (await page.evaluate(() => window.__lastFrame))!;

  // Not instant: the slider value morphs in over the next frames, which must still be drawn.
  await page.locator('#openSeeds').click();
  await page.locator('#s-warp').evaluate((el: HTMLInputElement) => { el.value = '1.4'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await waitForStill(page);
  const after = (await page.evaluate(() => window.__lastFrame))!;
  expect(frameDiff(before, after)).toBeGreaterThan(3);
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

// Regression: the resolution once went by the time between frames, so a browser that caps the
// frame rate (30 fps in iPhone Low Power Mode) lost resolution however fast it could draw.
test('a 30 fps frame rate cap keeps full resolution when drawing is quick', async ({ page }) => {
  await page.setViewportSize({ width: 240, height: 150 }); // small, so SwiftShader draws it quickly
  await page.addInitScript(() => {
    window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 33);
  });
  await openApp(page, CODE);
  await page.waitForTimeout(5000);
  expect(await page.evaluate(() => window.__psy.scale())).toBe(1);
});

test('slow drawing lowers the resolution, never below half size', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 }); // large, so SwiftShader is slow
  await openApp(page, CODE);
  await expect.poll(() => page.evaluate(() => window.__psy.scale()), { timeout: 20_000 }).toBeLessThan(1);
  const size = await page.locator('#stage').evaluate((c: HTMLCanvasElement) => [c.width, c.height]);
  expect(size[0]).toBeGreaterThanOrEqual(640);
  expect(size[0]).toBeLessThan(1280);
});

test('the page resizes the drawing with the window', async ({ page }) => {
  await openApp(page, CODE);
  await page.evaluate(() => window.__psy.fixResolution());
  await page.setViewportSize({ width: 500, height: 300 });
  await expect.poll(() => page.locator('#stage').evaluate((c: HTMLCanvasElement) => [c.width, c.height])).toEqual([500, 300]);
});
