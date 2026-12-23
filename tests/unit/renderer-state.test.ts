import { describe, expect, it } from 'vitest';
import { DEFAULTS, PALETTES, seedOffsets } from '../../src/params';
import { ease, stateFrom } from '../../src/renderer';

describe('stateFrom', () => {
  it('turns seed values into shader uniforms', () => {
    const p = { ...DEFAULTS, palette: 2, geo: 0.4 };
    const s = stateFrom(p);
    const pal = PALETTES[2];
    expect(s.seed).toEqual(seedOffsets(p.seed).offsets);
    expect(s.orb).toBe(seedOffsets(p.seed).orb);
    expect(s.palA).toEqual([pal.hue[0] / 360, pal.hue[1] / 360, pal.sat[0]]);
    expect(s.palB).toEqual([pal.sat[1], pal.val[0], pal.val[1]]);
    expect(s.palC).toEqual(pal.freq);
    expect(s.bg).toEqual(pal.bg);
    expect(s).toMatchObject({ geo: 0.4, warp: p.warp, zoom: p.zoom, bands: p.bands, speed: p.speed });
  });

  it('copies arrays, so easing never changes a palette', () => {
    const s = stateFrom(DEFAULTS);
    s.bg[0] = 99;
    s.palC[0] = 99;
    expect(PALETTES[0].bg[0]).not.toBe(99);
    expect(PALETTES[0].freq[0]).not.toBe(99);
  });
});

describe('ease', () => {
  it('moves toward the target without overshooting, then reports that it has settled', () => {
    const cur = stateFrom(DEFAULTS);
    const tgt = stateFrom({ ...DEFAULTS, warp: 1.4, zoom: 0.8, palette: 4 });
    let steps = 0;
    let prevGap = Math.abs(tgt.warp - cur.warp);
    while (ease(cur, tgt, 0.05)) {
      const gap = Math.abs(tgt.warp - cur.warp);
      expect(gap).toBeLessThanOrEqual(prevGap);
      expect(cur.warp).toBeLessThanOrEqual(1.4);
      prevGap = gap;
      if (++steps > 1000) throw new Error('never settled');
    }
    expect(cur.warp).toBeCloseTo(1.4, 3);
    expect(cur.zoom).toBeCloseTo(0.8, 3);
    expect(cur.bg[2]).toBeCloseTo(PALETTES[4].bg[2], 3);
  });

  it('reports no movement when already at the target', () => {
    expect(ease(stateFrom(DEFAULTS), stateFrom(DEFAULTS), 0.2)).toBe(false);
  });
});
