import { describe, expect, it } from 'vitest';
import { candidateScore, frameScore, frameStats, rejects, type FrameStats } from '../../src/quality';

const N = 48 * 48;

/** Builds an RGBA frame from [share, [r, g, b]] pairs (shares add up to 1). */
function frame(parts: [number, [number, number, number]][]): Uint8Array {
  const px = new Uint8Array(N * 4);
  let i = 0;
  for (const [share, rgb] of parts) {
    const count = Math.round(share * N);
    for (let k = 0; k < count && i < N; k++, i++) px.set([...rgb, 255], i * 4);
  }
  return px;
}

const DARK: [number, number, number] = [10, 5, 30];
const TEAL: [number, number, number] = [0, 200, 180];
const BLUE: [number, number, number] = [30, 60, 255];
const VIOLET: [number, number, number] = [150, 40, 255];
const GREEN: [number, number, number] = [40, 230, 60];
const good = () => frame([[0.22, DARK], [0.2, TEAL], [0.2, BLUE], [0.2, VIOLET], [0.18, GREEN]]);

describe('frameStats', () => {
  it('measures a balanced frame', () => {
    const s = frameStats(good(), N);
    expect(s.darkFrac).toBeCloseTo(0.22, 2);
    expect(s.hues).toBe(4);
    expect(s.meanSat).toBeGreaterThan(0.8);
    expect(s.brightFrac).toBe(0);
  });

  it('puts red, green and blue in different hue bins', () => {
    const s = frameStats(frame([[1 / 3, [255, 0, 0]], [1 / 3, [0, 255, 0]], [1 / 3, [80, 80, 255]]]), N);
    expect(s.hues).toBe(3);
  });

  it('counts near-white pixels as washed out', () => {
    const s = frameStats(frame([[0.5, [240, 240, 250]], [0.5, BLUE]]), N);
    expect(s.brightFrac).toBeCloseTo(0.5, 2);
  });
});

describe('rejects', () => {
  it('accepts a colourful, balanced frame', () => {
    expect(rejects(frameStats(good(), N))).toBe(false);
  });

  it.each([
    ['mostly dark', frame([[0.6, DARK], [0.14, TEAL], [0.13, BLUE], [0.13, VIOLET]])],
    ['without any dark gaps', frame([[0.34, TEAL], [0.33, BLUE], [0.33, VIOLET]])],
    ['nearly one colour', frame([[0.25, DARK], [0.75, BLUE]])],
    ['washed out', frame([[0.2, DARK], [0.3, [220, 225, 235]], [0.2, TEAL], [0.15, BLUE], [0.15, VIOLET]])],
    ['grey', frame([[0.2, DARK], [0.8, [120, 120, 130]]])],
  ])('rejects a frame that is %s', (_name, px) => {
    expect(rejects(frameStats(px, N))).toBe(true);
  });
});

describe('scores', () => {
  const base: FrameStats = { darkFrac: 0.22, meanSat: 0.8, hues: 4, brightFrac: 0 };

  it('prefers more saturation, more hues and about 22% dark', () => {
    expect(frameScore(base)).toBeCloseTo(1.2, 6);
    expect(frameScore({ ...base, meanSat: 0.9 })).toBeGreaterThan(frameScore(base));
    expect(frameScore({ ...base, hues: 5 })).toBeGreaterThan(frameScore(base));
    expect(frameScore({ ...base, darkFrac: 0.4 })).toBeLessThan(frameScore(base));
    expect(frameScore({ ...base, darkFrac: 0.05 })).toBeLessThan(frameScore(base));
  });

  it('adds up the frames of a candidate, and gives -1 if any frame is rejected', () => {
    expect(candidateScore([base, base])).toBeCloseTo(2.4, 6);
    expect(candidateScore([base, { ...base, hues: 2 }])).toBe(-1);
    expect(candidateScore([{ ...base, darkFrac: 0.9 }, base])).toBe(-1);
  });
});
