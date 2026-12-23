import { expect, test } from '@playwright/test';
import { openApp } from './helpers';

const CODE = 'v2-4207-0-q-8-90-160-60-6-45-60-70-0-0';

test('the seed screen opens, changes the pattern live and closes', async ({ page }) => {
  const problems = await openApp(page, CODE);
  const panel = page.locator('#seeds'); // aria-hidden while closed, so not found by role then
  await page.keyboard.press('s');
  await expect(panel).toHaveClass(/open/);
  await expect(panel).toBeInViewport();

  const geo = page.locator('#s-geo');
  await geo.focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  await expect(geo).toHaveValue('0.05');
  await expect(page.locator('#s-geo').locator('xpath=..').locator('output')).toHaveText('0.05');
  expect(await page.evaluate(() => window.__psy.code())).toBe('v2-4207-0-q-8-90-160-60-6-45-60-70-0-5');
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#v2-4207-0-q-8-90-160-60-6-45-60-70-0-5');

  await expect(page.locator('#s-folds')).toBeDisabled();
  await page.getByRole('radio', { name: 'Kaleidoscope' }).click();
  await expect(page.locator('#s-folds')).toBeEnabled();

  await page.locator('#palette').selectOption({ label: 'Blacklight' });
  expect((await page.evaluate(() => window.__psy.code())).split('-')[2]).toBe('3');

  await page.locator('#code').fill('v2-777-2-k-12-80-150-50-7-30-50-60-10-90');
  await page.locator('#code').press('Enter');
  await expect(page.locator('#codeMsg')).toHaveText('Code applied.');
  await expect(page.locator('#seedNum')).toHaveValue('777');

  await page.getByRole('button', { name: 'Reset' }).click();
  expect(await page.evaluate(() => window.__psy.code())).toBe(CODE);

  await page.keyboard.press('Escape');
  await expect(panel).not.toHaveClass(/open/);
  await expect(panel).not.toBeInViewport();
  expect(problems).toEqual([]);
});

test('the closed seed screen is out of the Tab order', async ({ page }) => {
  await openApp(page, CODE);
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    const inPanel = await page.evaluate(() => !!document.activeElement?.closest('#seeds'));
    expect(inPanel).toBe(false);
  }
});

test('H hides and shows the controls', async ({ page }) => {
  await openApp(page, CODE);
  await page.keyboard.press('h');
  await expect(page.locator('.toolbar')).toHaveCSS('opacity', '0');
  await page.keyboard.press('h');
  await expect(page.locator('.toolbar')).toHaveCSS('opacity', '1');
});

test('on a phone the seed screen opens as a bottom sheet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await openApp(page, CODE);
  await page.getByRole('button', { name: 'Adjust seeds' }).click();
  // Waits for the slide-up transition to end at the bottom of the screen.
  await expect.poll(async () => {
    const box = (await page.locator('#seeds').boundingBox())!;
    return [box.width, Math.round(box.y + box.height)];
  }).toEqual([390, 760]);
});

test('Space and Enter press a control reached with the keyboard, and do not pause', async ({ page }) => {
  const problems = await openApp(page, CODE);
  await page.keyboard.press('s');
  await expect(page.locator('#seedNum')).toBeFocused();
  // Seed, new seed, palette, then the two mirror style buttons.
  for (let i = 0; i < 4; i++) await page.keyboard.press('Tab');
  const radial = page.getByRole('radio', { name: 'Kaleidoscope' });
  await expect(radial).toBeFocused();
  await page.keyboard.press(' ');
  await expect(radial).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('radio', { name: 'Quad mirror' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible(); // still playing
  expect(problems).toEqual([]);
});

test('Space still pauses after a button was clicked with the mouse', async ({ page }) => {
  await openApp(page, CODE);
  await page.getByRole('button', { name: 'Randomize' }).click();
  const code = await page.evaluate(() => window.__psy.code());
  await page.keyboard.press(' ');
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
  expect(await page.evaluate(() => window.__psy.code())).toBe(code); // and did not randomize again
});
