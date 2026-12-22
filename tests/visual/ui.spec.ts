import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { openApp } from '../e2e/helpers';

// Screenshots of the controls. The animated canvas is hidden, so only the interface is compared.
// The app uses the system's own fonts, which differ between machines, so these screenshots swap
// in two bundled fonts (Inter and JetBrains Mono) to come out the same everywhere.

const BASE = 'v2-4207-0-q-8-90-160-60-6-45-60-70-0-0';

const font = (pkg: string, file: string) =>
  `url(data:font/woff2;base64,${readFileSync(`node_modules/@fontsource/${pkg}/files/${file}`).toString('base64')}) format('woff2')`;
const FONTS = `
  @font-face { font-family: 'Test Sans'; font-weight: 400; src: ${font('inter', 'inter-latin-400-normal.woff2')}; }
  @font-face { font-family: 'Test Sans'; font-weight: 600; src: ${font('inter', 'inter-latin-600-normal.woff2')}; }
  @font-face { font-family: 'Test Sans'; font-weight: 700; src: ${font('inter', 'inter-latin-700-normal.woff2')}; }
  @font-face { font-family: 'Test Mono'; font-weight: 400; src: ${font('jetbrains-mono', 'jetbrains-mono-latin-400-normal.woff2')}; }
  * { font-family: 'Test Sans' !important; }
  code, output, input[type=text], .brand__code, .field output { font-family: 'Test Mono' !important; }
  #stage { visibility: hidden; }
  * { transition: none !important; }
`;

async function prepare(page: Page) {
  await openApp(page, BASE);
  await page.evaluate(() => window.__psy.pause());
  await page.addStyleTag({ content: FONTS });
  await page.evaluate(() => document.fonts.ready);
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
