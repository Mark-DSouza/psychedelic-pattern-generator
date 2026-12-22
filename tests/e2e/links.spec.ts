import { expect, test } from '@playwright/test';
import { openApp } from './helpers';

test('a shared link opens the same pattern', async ({ page }) => {
  const code = 'v2-4242-1-k-6-100-150-70-8-50-55-80-20-40';
  const problems = await openApp(page, code);
  expect(await page.evaluate(() => window.__psy.code())).toBe(code);
  await page.getByRole('button', { name: 'Adjust seeds' }).click();
  await expect(page.locator('#code')).toHaveValue(code);
  await expect(page.locator('#seedNum')).toHaveValue('4242');
  await expect(page.locator('#s-folds')).toHaveValue('6');
  await expect(page.locator('#s-geo')).toHaveValue('0.4');
  await expect(page.getByRole('radio', { name: 'Kaleidoscope' })).toHaveAttribute('aria-checked', 'true');
  expect(problems).toEqual([]);
});

test('links from before geometricity still open, and the address moves to the v2 code', async ({ page }) => {
  const problems = await openApp(page, '4207-3-k-6-90-160-60-6-45-60-70-25');
  const code = await page.evaluate(() => window.__psy.code());
  expect(code).toBe('v2-4207-3-k-6-90-160-60-6-45-60-70-25-0');
  await expect.poll(() => page.evaluate(() => location.hash)).toBe(`#${code}`);
  expect(problems).toEqual([]);
});

test('links with a 13-part code from before the v2 prefix still open', async ({ page }) => {
  await openApp(page, '4207-0-q-8-90-160-60-6-45-60-70-0-50');
  expect(await page.evaluate(() => window.__psy.code())).toBe('v2-4207-0-q-8-90-160-60-6-45-60-70-0-50');
});

test('a broken link falls back to a random pattern', async ({ page }) => {
  const problems = await openApp(page, 'v2-this-is-not-valid');
  expect(await page.evaluate(() => window.__psy.code())).toMatch(/^v2-\d+/);
  await expect.poll(() => page.evaluate(() => window.__draws)).toBeGreaterThan(3);
  expect(problems).toEqual([]);
});

test('changing the address loads the new pattern', async ({ page }) => {
  await openApp(page, 'v2-4207-0-q-8-90-160-60-6-45-60-70-0-0');
  const code = 'v2-555-5-k-10-80-140-50-7-30-50-60-10-90';
  await page.evaluate((c) => { location.hash = c; }, code);
  await expect.poll(() => page.evaluate(() => window.__psy.code())).toBe(code);
});
