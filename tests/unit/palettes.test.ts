import { describe, expect, it } from 'vitest';
import { PALETTES } from '../../src/params';

// Mark asked for colours kept to blue, green and purple, with no yellow or orange (Dec 21).
describe('palettes', () => {
  it('has six palettes with distinct names', () => {
    expect(PALETTES).toHaveLength(6);
    expect(new Set(PALETTES.map((p) => p.name)).size).toBe(PALETTES.length);
  });

  it.each(PALETTES.map((p) => [p.name, p] as const))('%s keeps hues between green and purple', (_n, p) => {
    const [lo, hi] = p.hue;
    expect(lo).toBeLessThan(hi);
    expect(lo).toBeGreaterThanOrEqual(115); // no yellow or orange below green
    expect(hi).toBeLessThanOrEqual(290);    // purple, not pink or red
    expect(hi - lo).toBeGreaterThanOrEqual(90); // wide enough for many distinct colours
  });

  it.each(PALETTES.map((p) => [p.name, p] as const))('%s keeps saturation and brightness in range', (_n, p) => {
    expect(p.sat[0] + p.sat[1]).toBeLessThanOrEqual(1.0001);
    expect(p.sat[0] - p.sat[1]).toBeGreaterThanOrEqual(0.6); // stays vivid
    expect(p.val[0] + p.val[1]).toBeLessThanOrEqual(1.0001);
    expect(p.val[0] - p.val[1]).toBeGreaterThanOrEqual(0.5);
  });

  it.each(PALETTES.map((p) => [p.name, p] as const))('%s has unequal cycle rates and a dark cool background', (_n, p) => {
    expect(new Set(p.freq).size).toBe(3);
    for (const f of p.freq) expect(f).toBeGreaterThan(0);
    for (const c of p.bg) { expect(c).toBeGreaterThanOrEqual(0); expect(c).toBeLessThan(0.25); }
    // Blue at least matches red in the background, so it never reads warm.
    expect(p.bg[2]).toBeGreaterThanOrEqual(p.bg[0]);
  });
});
