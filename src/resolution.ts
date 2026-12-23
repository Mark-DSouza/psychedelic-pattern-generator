// Adaptive resolution, kept free of WebGL so it can be unit tested.
//
// It goes by how long the GPU takes to draw one frame, which the renderer measures now and then,
// and not by the time between animation frames. The time between frames also grows when the
// browser caps the frame rate (30 fps in iPhone Low Power Mode or a battery saver, a 50 Hz
// screen), and lowering the resolution there only blurs the picture without making it smoother.

export const SLOW_COST = 0.02;    // a smoothed draw time above this (it can't keep 50 fps) lowers the resolution
export const RAISE_COST = 0.012;  // raise only if the larger picture is predicted to draw within this
export const MIN_SCALE = 0.5;
const STEP_DOWN = 0.15;
const STEP_UP = 0.1;

/** Lowers internal resolution on slow GPUs and raises it again when there is headroom. */
export class AdaptiveResolution {
  scale = 1;
  private avgCost = 0;
  private samples = 0;          // samples taken at the current scale
  private warmup = 1;           // the very first draw also compiles the shaders, so it is skipped
  raiseAfter = 3;               // samples needed before a raise; doubles when a raise had to be undone
  private lastRaise = -Infinity;

  /** Feeds one measured draw time (seconds) of a frame at the current scale, at time now (ms). */
  update(cost: number, now: number) {
    if (this.warmup > 0) { this.warmup--; return; }
    if (!Number.isFinite(cost) || cost < 0) return;
    // Smoothed over the last few samples, so one hitch (a tab switch, a busy moment) changes nothing.
    this.avgCost = this.samples === 0 ? cost : this.avgCost + (cost - this.avgCost) * 0.5;
    this.samples++;
    if (this.samples < 2) return;

    if (this.avgCost > SLOW_COST && this.scale > MIN_SCALE) {
      // A drop soon after a raise means the raise was too much: wait longer before the next try.
      if (now - this.lastRaise < 8000) this.raiseAfter = Math.min(this.raiseAfter * 2, 24);
      this.change(Math.max(MIN_SCALE, Math.round((this.scale - STEP_DOWN) * 100) / 100));
      return;
    }
    if (this.scale < 1 && this.samples >= this.raiseAfter) {
      const next = Math.min(1, Math.round((this.scale + STEP_UP) * 100) / 100);
      // Draw time grows with the number of pixels, so with the square of the scale.
      const predicted = this.avgCost * (next / this.scale) ** 2;
      if (predicted < RAISE_COST) {
        this.change(next);
        this.lastRaise = now;
      }
    }
  }

  private change(scale: number) {
    this.scale = scale;
    this.samples = 0;
    this.warmup = 1; // the first frame at a new size also makes a new drawing buffer, so it is skipped
  }
}
