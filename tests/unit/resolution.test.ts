import { describe, expect, it } from 'vitest';
import { AdaptiveResolution, MIN_SCALE } from '../../src/resolution';

/** A resolution controller with its own clock (ms). */
function sim() {
  const r = new AdaptiveResolution();
  let now = 0;
  const frames = (dt: number, count: number) => {
    for (let i = 0; i < count; i++) { now += dt * 1000; r.update(dt, now); }
  };
  /** Feeds frames of dt until the scale changes. Returns how many frames that took. */
  const untilChange = (dt: number, max = 10000) => {
    const start = r.scale;
    for (let i = 1; i <= max; i++) {
      now += dt * 1000;
      r.update(dt, now);
      if (r.scale !== start) return i;
    }
    throw new Error(`scale stayed at ${start} for ${max} frames of ${dt}s`);
  };
  return { r, frames, untilChange, wait: (ms: number) => { now += ms; } };
}

const SLOW = 0.05;    // 20 fps
const HZ60 = 1 / 60;

describe('AdaptiveResolution', () => {
  it('keeps full resolution at a steady 60 fps', () => {
    const { r, frames } = sim();
    frames(HZ60, 5000);
    expect(r.scale).toBe(1);
  });

  it('ignores slow frames while the page warms up', () => {
    const { r, frames } = sim();
    frames(0.1, 30);
    expect(r.scale).toBe(1);
  });

  it('ignores a single hitch', () => {
    const { r, frames } = sim();
    frames(HZ60, 100);
    frames(0.1, 1);
    frames(HZ60, 1000);
    expect(r.scale).toBe(1);
  });

  it('lowers resolution in steps of 0.15 on a slow GPU, never below the minimum', () => {
    const { r, untilChange, frames } = sim();
    const first = untilChange(SLOW);
    expect(first).toBeGreaterThan(30); // after warm-up, and only once the smoothed time is slow
    expect(first).toBeLessThan(45);
    expect(r.scale).toBe(0.85);
    untilChange(SLOW);
    expect(r.scale).toBe(0.7);
    frames(SLOW, 2000);
    expect(r.scale).toBe(MIN_SCALE);
  });

  // Regression: on a 60 Hz screen the resolution once never came back after a drop.
  it('raises resolution in steps of 0.1 once a 60 Hz screen has headroom', () => {
    const { r, untilChange } = sim();
    untilChange(SLOW);
    expect(r.scale).toBe(0.85);
    const wait = untilChange(HZ60);
    expect(r.scale).toBe(0.95);
    expect(wait).toBeGreaterThan(r.raiseAfter);
    untilChange(HZ60);
    expect(r.scale).toBe(1);
  });

  it('waits twice as long before the next raise when a raise had to be undone', () => {
    const { r, untilChange } = sim();
    untilChange(SLOW);            // 0.85
    untilChange(HZ60);            // raised to 0.95
    expect(r.raiseAfter).toBe(180);
    untilChange(SLOW);            // dropped again within 8 s of the raise
    expect(r.scale).toBe(0.8);
    expect(r.raiseAfter).toBe(360);
  });

  it('does not wait longer when a drop comes long after the last raise', () => {
    const { r, untilChange, wait } = sim();
    untilChange(SLOW);
    untilChange(HZ60);
    wait(20000);
    untilChange(SLOW);
    expect(r.raiseAfter).toBe(180);
  });

  // Regression: the wait once doubled on every drop, not only after a failed raise.
  it('does not wait longer after drops that did not follow a raise', () => {
    const { r, frames } = sim();
    frames(SLOW, 500);
    expect(r.scale).toBe(MIN_SCALE);
    expect(r.raiseAfter).toBe(180);
  });

  it('caps the wait between raises at 1800 good frames', () => {
    const { r, untilChange } = sim();
    untilChange(SLOW);
    for (let i = 0; i < 8; i++) {
      untilChange(HZ60);
      untilChange(SLOW);
    }
    expect(r.raiseAfter).toBe(1800);
  });
});
