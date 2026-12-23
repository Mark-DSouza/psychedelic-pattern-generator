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
declare global { interface Window { __psy: Psy; __draws: number; __fullDraws: number; __frameDiffs: number[]; __stopDiffs?: () => void; __lastFrame?: number[] } }

/**
 * Opens the app with the ?test hook, counting WebGL draw calls (all of them, and those that cover
 * more than the 48x48 Randomize test render) and failing the test on any page error or console error.
 */
export async function openApp(page: Page, hash = '', query = '?test') {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
  await page.addInitScript(() => {
    window.__draws = 0;
    window.__fullDraws = 0;
    let width = 0;
    const origViewport = WebGLRenderingContext.prototype.viewport;
    WebGLRenderingContext.prototype.viewport = function (...args) { width = args[2]; return origViewport.apply(this, args); };
    const orig = WebGLRenderingContext.prototype.drawArrays;
    WebGLRenderingContext.prototype.drawArrays = function (...args) {
      window.__draws++;
      if (width > 48) window.__fullDraws++;
      return orig.apply(this, args);
    };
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

/**
 * Keeps a 32x20 copy of the last frame the app drew in window.__lastFrame, read right after each
 * frame that drew something (the canvas is only readable then).
 */
export async function trackLastFrame(page: Page) {
  await page.evaluate(() => {
    const canvas = document.getElementById('stage') as HTMLCanvasElement;
    const c = document.createElement('canvas');
    c.width = 32; c.height = 20;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    let seen = window.__draws;
    const tick = () => {
      if (window.__draws !== seen) {
        seen = window.__draws;
        ctx.drawImage(canvas, 0, 0, c.width, c.height);
        window.__lastFrame = Array.from(ctx.getImageData(0, 0, c.width, c.height).data);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/** Mean absolute difference (0..255) between two frames kept by trackLastFrame. */
export function frameDiff(a: number[], b: number[]) {
  let d = 0;
  for (let i = 0; i < a.length; i += 4) d += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
  return d / (a.length / 4) / 3;
}

/** Waits until the app has stopped drawing (as it does when paused and settled). */
export async function waitForStill(page: Page) {
  let last = -1;
  await expect.poll(async () => {
    const now = await page.evaluate(() => window.__draws);
    const still = now === last;
    last = now;
    return still;
  }, { intervals: [400], timeout: 15_000 }).toBe(true);
}
