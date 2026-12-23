import { expect, test } from '@playwright/test';
import { openApp, startFrameDiffs, stopFrameDiffs } from './helpers';

test('Randomize gives a new pattern and puts its code in the address', async ({ page }) => {
  const problems = await openApp(page, 'v2-4207-0-q-8-90-160-60-6-45-60-70-0-0');
  const before = await page.evaluate(() => window.__psy.code());
  await page.getByRole('button', { name: 'Randomize' }).click();
  const after = await page.evaluate(() => window.__psy.code());
  expect(after).not.toBe(before);
  expect(after).toMatch(/^v2-\d+-\d-[qk](-\d+){10}$/);
  await expect(page.locator('#codeBadge')).toHaveText(`#${after.split('-')[1]}`);
  await expect.poll(() => page.evaluate(() => location.hash)).toBe(`#${after}`);
  expect(problems).toEqual([]);
});

test('Randomize keeps to patterns that pass the quality check', async ({ page }) => {
  await openApp(page);
  const scores: number[] = [];
  for (let i = 0; i < 6; i++) {
    const code = await page.evaluate(() => window.__psy.random());
    scores.push((await page.evaluate((c) => window.__psy.score(c), code))!);
  }
  // Each press tries up to 12 candidates; nearly every press finds one that passes.
  expect(scores.filter((s) => s >= 0).length, `scores: ${scores.join(', ')}`).toBeGreaterThanOrEqual(5);
});

test('Randomize crossfades calmly, even when pressed rapidly', async ({ page }) => {
  const problems = await openApp(page, 'v2-4207-0-q-8-90-160-60-6-45-60-70-0-0');
  await page.waitForTimeout(500);

  // A hard cut between two patterns, for comparison.
  await startFrameDiffs(page);
  await page.waitForTimeout(300);
  await page.evaluate(() => window.__psy.load('v2-900001-3-k-6-110-200-80-9-0-50-60-40-100'));
  await page.waitForTimeout(400);
  const cut = Math.max(...(await stopFrameDiffs(page)));

  await page.waitForTimeout(300);
  await startFrameDiffs(page);
  for (let i = 0; i < 4; i++) { await page.keyboard.press('r'); await page.waitForTimeout(150); }
  await page.waitForTimeout(2200);
  const diffs = await stopFrameDiffs(page);
  expect(diffs.length).toBeGreaterThan(5);
  const worst = Math.max(...diffs);
  expect(worst, `largest frame change ${worst.toFixed(1)} vs hard cut ${cut.toFixed(1)}`).toBeLessThan(cut * 0.6);
  expect(problems).toEqual([]);
});

test('a Randomize press draws the whole screen only once before the fade starts', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 200 });
  await openApp(page, 'v2-4207-0-q-8-90-160-60-6-45-60-70-0-0');
  await page.evaluate(() => { window.__psy.pause(); window.__psy.fixResolution(); });
  await page.waitForTimeout(300);
  const counts = await page.evaluate(() => {
    const d0 = window.__draws, f0 = window.__fullDraws;
    window.__psy.random();
    return { testRenders: window.__draws - d0 - (window.__fullDraws - f0), full: window.__fullDraws - f0 };
  });
  expect(counts.testRenders).toBeGreaterThanOrEqual(1); // at least one 48x48 quality check
  expect(counts.full).toBe(1);                          // only the still the fade starts from
});
