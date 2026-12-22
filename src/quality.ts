// The quality check behind Randomize, kept free of WebGL so it can be unit tested.
// Randomize test-renders a candidate at 48x48 and measures the pixels with these functions.

export interface FrameStats {
  darkFrac: number;   // share of pixels darker than the dark gaps' limit
  meanSat: number;    // mean saturation of the lit pixels
  hues: number;       // number of 30-degree hue bins that each hold over 4% of the pixels
  brightFrac: number; // share of near-white, washed-out pixels
}

/** Measures one RGBA frame of n pixels. */
export function frameStats(px: ArrayLike<number>, n: number): FrameStats {
  let dark = 0, sat = 0, bright = 0;
  const bins = new Array(12).fill(0);
  for (let i = 0; i < n * 4; i += 4) {
    const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    if (l < 0.12) { dark++; continue; }
    if (l > 0.85 && mx - mn < 0.2) bright++;
    const s = mx > 0 ? (mx - mn) / mx : 0;
    sat += s;
    if (s > 0.35) {
      let hh = 0;
      const d = mx - mn;
      if (mx === r) hh = ((g - b) / d) % 6; else if (mx === g) hh = (b - r) / d + 2; else hh = (r - g) / d + 4;
      bins[Math.floor(((hh * 60 + 360) % 360) / 30)]++;
    }
  }
  const lit = n - dark;
  return {
    darkFrac: dark / n,
    meanSat: lit ? sat / lit : 0,
    hues: bins.filter((c) => c > n * 0.04).length,
    brightFrac: bright / n,
  };
}

/** True when a frame is mostly dark, has no dark gaps at all, is washed out, or has under three hues. */
export function rejects(s: FrameStats): boolean {
  return s.darkFrac > 0.5 || s.darkFrac < 0.03 || s.meanSat < 0.45 || s.brightFrac > 0.08 || s.hues < 3;
}

/** Score of one accepted frame. Higher is better: saturated, many hues, about 22% dark. */
export function frameScore(s: FrameStats): number {
  return s.meanSat + s.hues * 0.1 - Math.abs(s.darkFrac - 0.22);
}

/** Combines the frames of one candidate: -1 if any frame is rejected, else the sum of their scores. */
export function candidateScore(frames: FrameStats[]): number {
  let total = 0;
  for (const s of frames) {
    if (rejects(s)) return -1;
    total += frameScore(s);
  }
  return total;
}
