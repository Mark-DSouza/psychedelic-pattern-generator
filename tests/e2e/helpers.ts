import { expect, type Page } from '@playwright/test';

export interface Psy {
  set(p: Record<string, unknown>): void;
  load(code: string): boolean;
  code(): string;
  random(): string;
  snap(t: number): void;
  pause(): void;
  scale(): number;
  score(code: string): number | null;
  still(t: number): string;
  fadeStill(a: string, b: string, f: number, t: number): string | null;
  fixResolution(): void;
}
declare global { interface Window { __psy: Psy; __draws: number; __frameDiffs: number[]; __stopDiffs?: () => void } }

/**
 * Opens the app with the ?test hook, counting WebGL draw calls and failing the test on any
 * page error or console error.
 */
export async function openApp(page: Page, hash = '', query = '?test') {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
  await page.addInitScript(() => {
    window.__draws = 0;
    const orig = WebGLRenderingContext.prototype.drawArrays;
    WebGLRenderingContext.prototype.drawArrays = function (...args) { window.__draws++; return orig.apply(this, args); };
  });
  await page.goto(`/${query}${hash ? `#${hash}` : ''}`);
  if (query.includes('test')) await page.waitForFunction(() => !!window.__psy);
  await expect(page.locator('#error')).toBeHidden();
  return problems;
}

/** Mean saturation, share of dark pixels and distinct hues of a PNG data URL, measured in the page. */
export async function imageStats(page: Page, dataUrl: string) {
  return page.evaluate(async (url) => {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 64; c.height = 40;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    let dark = 0, sat = 0;
    const hues = new Set<number>();
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      if (0.299 * r + 0.587 * g + 0.114 * b < 0.12) { dark++; continue; }
      const s = mx ? (mx - mn) / mx : 0;
      sat += s;
      if (s > 0.35) {
        const d = mx - mn;
        let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
        h = (h * 60 + 360) % 360;
        hues.add(Math.floor(h / 30));
      }
    }
    const n = px.length / 4;
    return { width: img.width, height: img.height, darkFrac: dark / n, meanSat: sat / Math.max(1, n - dark), hueBins: hues.size };
  }, dataUrl);
}

/**
 * Starts recording how much the picture changes from one frame to the next (mean absolute
 * difference of a 32x20 copy, 0..255). A hard cut between patterns gives a large jump.
 */
export async function startFrameDiffs(page: Page) {
  await page.evaluate(() => {
    const canvas = document.getElementById('stage') as HTMLCanvasElement;
    const c = document.createElement('canvas');
    c.width = 32; c.height = 20;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    let prev: Uint8ClampedArray | null = null;
    let on = true;
    window.__frameDiffs = [];
    const tick = () => {
      if (!on) return;
      // Runs after the app's own frame callback, so the canvas still holds the frame just drawn.
      ctx.drawImage(canvas, 0, 0, c.width, c.height);
      const px = ctx.getImageData(0, 0, c.width, c.height).data;
      if (prev) {
        let d = 0;
        for (let i = 0; i < px.length; i += 4) d += Math.abs(px[i] - prev[i]) + Math.abs(px[i + 1] - prev[i + 1]) + Math.abs(px[i + 2] - prev[i + 2]);
        window.__frameDiffs.push(d / (px.length / 4) / 3);
      }
      prev = px.slice();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    window.__stopDiffs = () => { on = false; };
  });
}

export async function stopFrameDiffs(page: Page): Promise<number[]> {
  return page.evaluate(() => { window.__stopDiffs?.(); return window.__frameDiffs; });
}
