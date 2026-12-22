// Adaptive resolution, kept free of WebGL so it can be unit tested.
// Frame times are smoothed, so one hitch (a Randomize check, a tab switch) changes nothing.

export const SLOW_FRAME = 0.024;   // smoothed frame time above this (under ~42 fps) lowers the resolution
export const FAST_FRAME = 0.0185;  // below this (a steady 60 Hz or better) counts as headroom
export const MIN_SCALE = 0.5;

/** Lowers internal resolution on slow GPUs and raises it again when there is headroom. */
export class AdaptiveResolution {
  scale = 1;
  private avgDt = 1 / 60;
  private warmup = 30;          // frames ignored while shaders compile and the page settles
  private goodFrames = 0;
  raiseAfter = 180;             // good frames needed before raising the resolution; doubles if a raise fails
  private lastRaise = -Infinity;

  /** Feeds one frame time (seconds) at time now (ms). */
  update(dt: number, now: number) {
    if (this.warmup > 0) { this.warmup--; return; }
    this.avgDt += (dt - this.avgDt) * 0.05;
    if (this.avgDt > SLOW_FRAME && this.scale > MIN_SCALE) {
      // A drop soon after a raise means the raise was too much: wait longer before the next try.
      if (now - this.lastRaise < 8000) this.raiseAfter = Math.min(this.raiseAfter * 2, 1800);
      this.scale = Math.max(MIN_SCALE, Math.round((this.scale - 0.15) * 100) / 100);
      this.avgDt = 1 / 60;
      this.goodFrames = 0;
      this.warmup = 20;
      return;
    }
    if (this.avgDt < FAST_FRAME) {
      if (++this.goodFrames > this.raiseAfter && this.scale < 1) {
        this.scale = Math.min(1, Math.round((this.scale + 0.1) * 100) / 100);
        this.lastRaise = now;
        this.goodFrames = 0;
        this.warmup = 20;
      }
    } else {
      this.goodFrames = 0;
    }
  }
}
