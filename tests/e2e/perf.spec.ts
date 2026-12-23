import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { openApp } from './helpers';

// A frame-cost benchmark. It does not fail on speed, since CI machines vary; it records the
// median time to draw one full-resolution frame so changes to the shader can be compared.
// The numbers go into test-results/perf.json and the CI job summary.

const CASES: [string, string][] = [
  ['geometricity 0 (diffuse)', 'v2-4207-0-q-8-90-160-60-6-45-60-70-0-0'],
  ['geometricity 0.5 (curvy)', 'v2-4207-0-q-8-90-160-60-6-45-60-70-0-50'],
  ['geometricity 1 (sharp)', 'v2-4207-0-q-8-90-160-60-6-45-60-70-0-100'],
  ['kaleidoscope, many orbs', 'v2-98765-4-k-12-80-200-50-9-100-70-60-15-30'],
];

test('frame cost benchmark (report only)', async ({ page }, info) => {
  await openApp(page, CASES[0][1]);
  await page.evaluate(() => { window.__psy.pause(); window.__psy.fixResolution(); });
  const results: Record<string, number> = {};
  for (const [name, code] of CASES) {
    const ms = await page.evaluate((c) => {
      window.__psy.load(c);
      const gl = (document.getElementById('stage') as HTMLCanvasElement).getContext('webgl')!;
      const px = new Uint8Array(4);
      const times: number[] = [];
      for (let i = 0; i < 7; i++) {
        const t0 = performance.now();
        window.__psy.snap(3 + i);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // waits for the GPU to finish
        times.push(performance.now() - t0);
      }
      times.sort((a, b) => a - b);
      return times[3];
    }, code);
    results[name] = Math.round(ms * 10) / 10;
    expect(ms).toBeGreaterThan(0);
  }
  mkdirSync('test-results', { recursive: true });
  writeFileSync('test-results/perf.json', JSON.stringify({ viewport: '640x400', renderer: 'SwiftShader', medianMsPerFrame: results }, null, 2));
  info.annotations.push({ type: 'perf', description: JSON.stringify(results) });
  console.log('Median ms per 640x400 frame (SwiftShader):', results);
});
