import { describe, expect, it } from 'vitest';
import {
  CODE_VERSION, DEFAULTS, PALETTES, RANGES, decode, encode, randomParams, rng, sanitize, seedOffsets, type Params,
} from '../../src/params';

const DEFAULT_CODE = 'v2-4207-0-q-8-90-160-60-6-45-60-70-0-0';

describe('rng', () => {
  it('gives the same sequence for the same seed', () => {
    const a = rng(42), b = rng(42);
    for (let i = 0; i < 100; i++) expect(a()).toBe(b());
  });

  it('gives different sequences for different seeds', () => {
    const a = rng(1), b = rng(2);
    const same = Array.from({ length: 20 }, () => a() === b()).filter(Boolean).length;
    expect(same).toBeLessThan(2);
  });

  it('stays in [0, 1) and spreads values evenly', () => {
    const r = rng(7);
    const buckets = new Array(10).fill(0);
    for (let i = 0; i < 10000; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      buckets[Math.floor(v * 10)]++;
    }
    for (const b of buckets) expect(b).toBeGreaterThan(850);
  });

  it('keeps its known output, so the same seed draws the same pattern across versions', () => {
    const r = rng(4207);
    expect([r(), r(), r()].map((v) => v.toFixed(8))).toMatchInlineSnapshot(`
      [
        "0.13735606",
        "0.29776156",
        "0.43846029",
      ]
    `);
  });
});

describe('seedOffsets', () => {
  it('depends only on the seed', () => {
    expect(seedOffsets(123)).toEqual(seedOffsets(123));
    expect(seedOffsets(123)).not.toEqual(seedOffsets(124));
  });

  it('keeps offsets in [0, 100) and the orb seed in [0, 50)', () => {
    for (const seed of [1, 2, 4207, 500000, 999999]) {
      const { offsets, orb } = seedOffsets(seed);
      expect(offsets).toHaveLength(4);
      for (const o of offsets) { expect(o).toBeGreaterThanOrEqual(0); expect(o).toBeLessThan(100); }
      expect(orb).toBeGreaterThanOrEqual(0);
      expect(orb).toBeLessThan(50);
    }
  });
});

describe('DEFAULTS and RANGES', () => {
  it('are already valid', () => {
    expect(sanitize(DEFAULTS)).toEqual(DEFAULTS);
  });

  it('have sensible ranges', () => {
    for (const [key, r] of Object.entries(RANGES)) {
      expect(r.min, key).toBeLessThan(r.max);
      expect(r.step, key).toBeGreaterThan(0);
      expect(r.label.length, key).toBeGreaterThan(0);
      const v = DEFAULTS[key as keyof typeof RANGES];
      expect(v, key).toBeGreaterThanOrEqual(r.min);
      expect(v, key).toBeLessThanOrEqual(r.max);
    }
  });
});

describe('sanitize', () => {
  it('fills missing values from the defaults', () => {
    expect(sanitize({ seed: 99 })).toEqual({ ...DEFAULTS, seed: 99 });
  });

  it('clamps every slider to its range', () => {
    const p = sanitize({ seed: 5_000_000, folds: 1, geo: 3, warp: -1, zoom: 10, swirl: 9, bands: 100, orbs: -5, ink: 2, hue: 7, speed: 99 });
    expect(p).toMatchObject({ seed: 999999, folds: 3, geo: 1, warp: 0, zoom: 3, swirl: 2, bands: 14, orbs: 0, ink: 1, hue: 1, speed: 2 });
  });

  it('rounds to each slider step without float noise', () => {
    const p = sanitize({ warp: 0.7000000001, seed: 12.6, folds: 7.4, zoom: 1.234 });
    expect(p.warp).toBe(0.7);
    expect(p.seed).toBe(13);
    expect(p.folds).toBe(7);
    expect(p.zoom).toBe(1.23);
  });

  it('replaces values that are not numbers with the defaults', () => {
    const p = sanitize({ warp: NaN, zoom: Infinity, swirl: 'x' as unknown as number });
    expect(p.warp).toBe(DEFAULTS.warp);
    expect(p.zoom).toBe(DEFAULTS.zoom);
    expect(p.swirl).toBe(DEFAULTS.swirl);
  });

  it('keeps the palette index inside the palette list and makes quad a boolean', () => {
    expect(sanitize({ palette: -3 }).palette).toBe(0);
    expect(sanitize({ palette: 99 }).palette).toBe(PALETTES.length - 1);
    expect(sanitize({ palette: 2.6 }).palette).toBe(3);
    expect(sanitize({ quad: 0 as unknown as boolean }).quad).toBe(false);
    expect(sanitize({ quad: 1 as unknown as boolean }).quad).toBe(true);
  });
});

describe('randomParams', () => {
  const draws = (() => {
    const r = rng(2026);
    return Array.from({ length: 2000 }, () => randomParams(r));
  })();

  it('is repeatable with a seeded random source', () => {
    expect(randomParams(rng(5))).toEqual(randomParams(rng(5)));
  });

  it('only gives values that are already valid', () => {
    for (const p of draws) expect(sanitize(p)).toEqual(p);
  });

  it('keeps to the sweet spot ranges that look good', () => {
    for (const p of draws) {
      expect(p.seed).toBeGreaterThanOrEqual(1);
      expect(p.seed).toBeLessThanOrEqual(999999);
      expect([4, 6, 8, 10, 12]).toContain(p.folds);
      expect(p.warp).toBeGreaterThanOrEqual(0.6); expect(p.warp).toBeLessThanOrEqual(1.25);
      expect(p.zoom).toBeGreaterThanOrEqual(1.1); expect(p.zoom).toBeLessThanOrEqual(2.3);
      expect(p.swirl).toBeGreaterThanOrEqual(0.2); expect(p.swirl).toBeLessThanOrEqual(1.2);
      expect(p.bands).toBeGreaterThanOrEqual(5); expect(p.bands).toBeLessThanOrEqual(11);
      expect(p.ink).toBeGreaterThanOrEqual(0.35); expect(p.ink).toBeLessThanOrEqual(0.85);
      expect(p.speed).toBeGreaterThanOrEqual(0.45); expect(p.speed).toBeLessThanOrEqual(1);
      expect(p.orbs === 0 || (p.orbs >= 0.25 && p.orbs <= 0.75)).toBe(true);
    }
  });

  it('uses every palette, both mirror styles and the full geometricity range', () => {
    expect(new Set(draws.map((p) => p.palette)).size).toBe(PALETTES.length);
    const quadShare = draws.filter((p) => p.quad).length / draws.length;
    expect(quadShare).toBeGreaterThan(0.5);
    expect(quadShare).toBeLessThan(0.7);
    expect(Math.min(...draws.map((p) => p.geo))).toBeLessThan(0.05);
    expect(Math.max(...draws.map((p) => p.geo))).toBeGreaterThan(0.95);
    const noOrbs = draws.filter((p) => p.orbs === 0).length / draws.length;
    expect(noOrbs).toBeGreaterThan(0.12);
    expect(noOrbs).toBeLessThan(0.28);
  });
});

describe('seed codes', () => {
  it('writes the documented format', () => {
    expect(CODE_VERSION).toBe('v2');
    expect(encode(DEFAULTS)).toBe(DEFAULT_CODE);
    expect(encode({ ...DEFAULTS, quad: false, folds: 12, geo: 0.5 })).toBe('v2-4207-0-k-12-90-160-60-6-45-60-70-0-50');
  });

  it('reads back exactly what it wrote', () => {
    const r = rng(99);
    for (let i = 0; i < 1000; i++) {
      const p = randomParams(r);
      expect(decode(encode(p))).toEqual(p);
    }
  });

  it('reads codes from a URL hash, in any case and with spaces around them', () => {
    expect(decode(`#${DEFAULT_CODE}`)).toEqual(DEFAULTS);
    expect(decode(`  ${DEFAULT_CODE.toUpperCase()}  `)).toEqual(DEFAULTS);
  });

  it('still reads 13-part codes from before the v2 prefix', () => {
    expect(decode('4207-0-q-8-90-160-60-6-45-60-70-0-50')).toEqual({ ...DEFAULTS, geo: 0.5 });
  });

  it('still reads 12-part codes from before geometricity, with geometricity 0', () => {
    expect(decode('4207-3-k-6-90-160-60-6-45-60-70-25')).toEqual({ ...DEFAULTS, palette: 3, quad: false, folds: 6, hue: 0.25, geo: 0 });
  });

  it('clamps out-of-range numbers instead of rejecting the code', () => {
    const p = decode('v2-4207-9-k-99-900-160-60-6-45-60-70-0-0') as Params;
    expect(p.palette).toBe(PALETTES.length - 1);
    expect(p.folds).toBe(16);
    expect(p.warp).toBe(1.5);
  });

  it.each([
    ['empty', ''],
    ['newer version', 'v3-4207-0-q-8-90-160-60-6-45-60-70-0-0'],
    ['v2 with 12 parts', 'v2-4207-0-q-8-90-160-60-6-45-60-70-0'],
    ['v2 with 14 parts', `${DEFAULT_CODE}-1`],
    ['11 parts', '4207-0-q-8-90-160-60-6-45-60-70'],
    ['unknown mirror letter', 'v2-4207-0-x-8-90-160-60-6-45-60-70-0-0'],
    ['empty part', 'v2-4207--q-8-90-160-60-6-45-60-70-0-0'],
    ['decimal', 'v2-4207-0-q-8-90.5-160-60-6-45-60-70-0-0'],
    ['exponent', 'v2-4e3-0-q-8-90-160-60-6-45-60-70-0-0'],
    ['plus sign', 'v2-+4207-0-q-8-90-160-60-6-45-60-70-0-0'],
    ['too many digits', 'v2-12345678-0-q-8-90-160-60-6-45-60-70-0-0'],
    ['letters', 'v2-abc-0-q-8-90-160-60-6-45-60-70-0-0'],
  ])('rejects a code that is %s', (_name, code) => {
    expect(decode(code)).toBeNull();
  });
});
