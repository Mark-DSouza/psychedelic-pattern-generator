import { describe, expect, it } from 'vitest';
import { AdaptiveResolution, MIN_SCALE, RAISE_COST, SLOW_COST } from '../../src/resolution';

/**
 * A resolution controller fed with GPU draw times, 500 ms apart. `full` is the draw time
 * (seconds) of a full-size frame; like a real GPU, the time shrinks with the number of pixels.
 */
function sim() {
  const r = new AdaptiveResolution();
  let now = 0;
  const gpu = (full: number, count: number) => {
    for (let i = 0; i < count; i++) { now += 500; r.update(full * r.scale * r.scale, now); }
  };
  /** Feeds samples until the scale changes. Returns how many samples that took. */
  const untilChange = (full: number, max = 200) => {
    const start = r.scale;
    for (let i = 1; i <= max; i++) {
      now += 500;
      r.update(full * r.scale * r.scale, now);
      if (r.scale !== start) return i;
    }
    throw new Error(`scale stayed at ${start} for ${max} samples of a ${full}s GPU`);
  };
  return { r, gpu, untilChange, wait: (ms: number) => { now += ms; } };
}

const FAST = 0.004;   // a GPU that draws a full frame in 4 ms
const SLOW = 0.05;    // one that needs 50 ms (20 fps)

describe('AdaptiveResolution', () => {
  it('keeps full resolution on a fast GPU', () => {
    const { r, gpu } = sim();
    gpu(FAST, 500);
    expect(r.scale).toBe(1);
  });

  // Regression: the resolution once went by the time between frames, so a browser capped at
  // 30 fps (iPhone Low Power Mode) or a 50 Hz screen lost resolution whatever the GPU. Draw time
  // doesn't change with a frame rate cap, so these keep full resolution.
  it('keeps full resolution when the frame rate is capped but drawing is quick', () => {
    const { r, gpu } = sim();
    gpu(0.006, 500); // 6 ms per frame, though frames come only every 33 ms
    expect(r.scale).toBe(1);
  });

  it('ignores the first sample, which includes compiling the shaders', () => {
    const { r } = sim();
    r.update(0.5, 500);
    r.update(FAST, 1000);
    r.update(FAST, 1500);
    expect(r.scale).toBe(1);
  });

  it('ignores a single slow sample', () => {
    const { r, gpu } = sim();
    gpu(FAST, 10);
    r.update(SLOW_COST * 1.5, 99999);
    gpu(FAST, 10);
    expect(r.scale).toBe(1);
  });

  it('ignores samples that are not real times', () => {
    const { r } = sim();
    for (const v of [NaN, Infinity, -1, NaN, Infinity]) r.update(v, 1);
    expect(r.scale).toBe(1);
  });

  it('lowers resolution in steps of 0.15 on a slow GPU, never below the minimum', () => {
    const { r, untilChange, gpu } = sim();
    expect(untilChange(SLOW)).toBe(3); // the warm-up sample, then two slow ones
    expect(r.scale).toBe(0.85);
    untilChange(SLOW);
    expect(r.scale).toBe(0.7);
    gpu(SLOW * 4, 100);
    expect(r.scale).toBe(MIN_SCALE);
  });

  it('settles where the picture can still be drawn in time, without going back and forth', () => {
    const { r, gpu } = sim();
    gpu(0.03, 50); // 30 ms at full size: too slow at 1 and 0.85 (21.7 ms), fine at 0.7 (14.7 ms)
    expect(r.scale).toBe(0.7);
    let changes = 0;
    for (let i = 0; i < 200; i++) { const s = r.scale; gpu(0.03, 1); if (r.scale !== s) changes++; }
    expect(changes).toBe(0);
  });

  // Regression: the resolution once never came back after a drop on a 60 Hz screen.
  it('raises resolution in steps of 0.1 once the GPU has headroom', () => {
    const { r, untilChange } = sim();
    untilChange(SLOW);
    expect(r.scale).toBe(0.85);
    const wait = untilChange(FAST);
    expect(r.scale).toBe(0.95);
    expect(wait).toBeGreaterThan(r.raiseAfter); // the warm-up sample, then raiseAfter samples
    untilChange(FAST);
    expect(r.scale).toBe(1);
  });

  it('raises only when the bigger picture is predicted to draw in time', () => {
    const { r, untilChange, gpu } = sim();
    untilChange(SLOW);                              // 0.85
    const full = (RAISE_COST * 1.05) / 0.95 ** 2;   // at 0.95 this GPU would just miss the limit
    gpu(full, 100);
    expect(r.scale).toBe(0.85);
  });

  it('waits twice as long before the next raise when a raise had to be undone', () => {
    const { r, untilChange } = sim();
    untilChange(SLOW);            // 0.85
    untilChange(FAST);            // raised to 0.95
    expect(r.raiseAfter).toBe(3);
    untilChange(SLOW);            // dropped again within 8 s of the raise
    expect(r.scale).toBe(0.8);
    expect(r.raiseAfter).toBe(6);
  });

  it('does not wait longer when a drop comes long after the last raise', () => {
    const { r, untilChange, wait } = sim();
    untilChange(SLOW);
    untilChange(FAST);
    wait(20000);
    untilChange(SLOW);
    expect(r.raiseAfter).toBe(3);
  });

  // Regression: the wait once doubled on every drop, not only after a failed raise.
  it('does not wait longer after drops that did not follow a raise', () => {
    const { r, gpu } = sim();
    gpu(SLOW * 4, 100);
    expect(r.scale).toBe(MIN_SCALE);
    expect(r.raiseAfter).toBe(3);
  });

  it('caps the wait between raises', () => {
    const { r, untilChange } = sim();
    untilChange(SLOW);
    for (let i = 0; i < 8; i++) {
      untilChange(FAST);
      untilChange(SLOW * 4); // slow even at a lower scale, so every raise is undone
    }
    expect(r.raiseAfter).toBe(24);
  });

  it('drops when drawing is slower than the limit, and not when it is just inside it', () => {
    const a = sim();
    a.gpu(SLOW_COST * 0.95, 50);
    expect(a.r.scale).toBe(1);
    const b = sim();
    b.gpu(SLOW_COST * 1.1, 3);
    expect(b.r.scale).toBe(0.85);
  });
});
