import { expect, test, type Page } from '@playwright/test';
import { openApp } from '../e2e/helpers';

// Screenshots of the controls. The animated canvas is hidden, so only the interface is compared.

const BASE = 'v2-4207-0-q-8-90-160-60-6-45-60-70-0-0';

async function prepare(page: Page) {
  await openApp(page, BASE);
  await page.evaluate(() => window.__psy.pause());
  await page.addStyleTag({ content: '#stage { visibility: hidden; } * { transition: none !important; }' });
}

test('main screen controls', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 560 });
  await prepare(page);
  await expect(page).toHaveScreenshot('ui-main.png');
});

test('seed screen', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 });
  await prepare(page);
  await page.getByRole('button', { name: 'Adjust seeds' }).click();
  await page.locator('#seedNum').blur();
  await expect(page).toHaveScreenshot('ui-seed-screen.png');
});

test('seed screen on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await prepare(page);
  await page.getByRole('button', { name: 'Adjust seeds' }).click();
  await page.locator('#seedNum').blur();
  await expect(page).toHaveScreenshot('ui-phone-seed-screen.png');
});
