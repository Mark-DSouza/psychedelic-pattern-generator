// The "seed values" that define a pattern, their valid ranges, and how to randomize, share and parse them.

export type Vec3 = [number, number, number];

export interface Palette {
  name: string;
  hue: [number, number];   // hue range in degrees, kept between green (~115) and purple (~300)
  sat: [number, number];   // saturation base and swing
  val: [number, number];   // brightness base and swing
  freq: Vec3;              // hue, saturation and brightness cycle rates (unequal on purpose)
  phase: Vec3;
  bg: Vec3;
}

// Cool palettes: blue, green and purple, with many distinct colours from varied saturation and brightness.
export const PALETTES: Palette[] = [
  { name: 'Aurora', hue: [118, 288], sat: [0.86, 0.14], val: [0.8, 0.2], freq: [1.0, 0.73, 0.57], phase: [0.0, 0.2, 0.5], bg: [0.05, 0.03, 0.22] },
  { name: 'Deep Lagoon', hue: [150, 285], sat: [0.86, 0.14], val: [0.76, 0.24], freq: [1.3, 0.81, 0.61], phase: [0.1, 0.4, 0.7], bg: [0.01, 0.06, 0.18] },
  { name: 'Peacock', hue: [130, 288], sat: [0.86, 0.14], val: [0.8, 0.2], freq: [0.9, 1.1, 0.67], phase: [0.3, 0.6, 0.1], bg: [0.02, 0.05, 0.2] },
  { name: 'Blacklight', hue: [190, 288], sat: [0.86, 0.14], val: [0.8, 0.2], freq: [1.1, 0.7, 0.53], phase: [0.5, 0.1, 0.3], bg: [0.05, 0.0, 0.12] },
  { name: 'Ultraviolet', hue: [165, 288], sat: [0.86, 0.14], val: [0.78, 0.22], freq: [1.2, 0.59, 0.77], phase: [0.7, 0.3, 0.9], bg: [0.08, 0.02, 0.18] },
  { name: 'Electric Jungle', hue: [115, 255], sat: [0.86, 0.14], val: [0.78, 0.22], freq: [1.0, 0.9, 0.62], phase: [0.2, 0.8, 0.4], bg: [0.0, 0.06, 0.12] },
];

export interface Params {
  seed: number;      // integer 1..999999, drives noise layout and orb placement
  palette: number;   // index into PALETTES
  hue: number;       // 0..1 hue rotation
  quad: boolean;     // quad mirror (references) vs radial kaleidoscope
  folds: number;     // 3..16 kaleidoscope segments (radial mode)
  geo: number;       // 0..1 geometricity: diffuse, curvy, sharp
  warp: number;      // 0..1.5
  zoom: number;      // 0.6..3
  swirl: number;     // 0..2
  bands: number;     // 2..14
  orbs: number;      // 0..1
  ink: number;       // 0..1
  speed: number;     // 0..2
}

export interface Range { min: number; max: number; step: number; label: string; hint: string }

export const RANGES: Record<'seed' | 'geo' | 'hue' | 'folds' | 'warp' | 'zoom' | 'swirl' | 'bands' | 'orbs' | 'ink' | 'speed', Range> = {
  seed: { min: 1, max: 999999, step: 1, label: 'Seed', hint: 'Shapes and layout' },
  geo: { min: 0, max: 1, step: 0.01, label: 'Geometricity', hint: 'Diffuse, curvy or sharp' },
  hue: { min: 0, max: 1, step: 0.01, label: 'Hue shift', hint: 'Rotates every colour' },
  folds: { min: 3, max: 16, step: 1, label: 'Folds', hint: 'Kaleidoscope segments' },
  warp: { min: 0, max: 1.5, step: 0.01, label: 'Warp', hint: 'How liquid the shapes are' },
  zoom: { min: 0.6, max: 3, step: 0.01, label: 'Zoom', hint: 'Size of the shapes' },
  swirl: { min: 0, max: 2, step: 0.01, label: 'Swirl', hint: 'Twist around the centre' },
  bands: { min: 2, max: 14, step: 1, label: 'Bands', hint: 'Number of colour stripes' },
  orbs: { min: 0, max: 1, step: 0.01, label: 'Orbs', hint: 'Glowing eyes and bubbles' },
  ink: { min: 0, max: 1, step: 0.01, label: 'Outlines', hint: 'Dark lines between colours' },
  speed: { min: 0, max: 2, step: 0.01, label: 'Speed', hint: 'Animation speed' },
};

export const DEFAULTS: Params = {
  seed: 4207,
  palette: 0,
  hue: 0,
  quad: true,
  folds: 8,
  geo: 0,
  warp: 0.9,
  zoom: 1.6,
  swirl: 0.6,
  bands: 6,
  orbs: 0.45,
  ink: 0.6,
  speed: 0.7,
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
// Divide by 1/step rather than multiply by step, so 0.7 comes back as 0.7 and not 0.7000000000000001.
const round = (v: number, step: number) => Math.round(v / step) / Math.round(1 / step);

/** mulberry32: small fast deterministic PRNG */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Noise offsets for the shader, derived only from the seed. */
export function seedOffsets(seed: number): { offsets: [number, number, number, number]; orb: number } {
  const r = rng(seed * 9301 + 49297);
  return { offsets: [r() * 100, r() * 100, r() * 100, r() * 100], orb: r() * 50 };
}

/**
 * Random values inside "sweet spot" ranges, narrower than the slider ranges,
 * so every randomized result looks good. Comes from Math.random so each press differs.
 */
export function randomParams(rand: () => number = Math.random): Params {
  const quad = rand() < 0.6;
  const foldChoices = [4, 6, 6, 8, 8, 10, 12];
  return {
    seed: 1 + Math.floor(rand() * 999999),
    palette: Math.floor(rand() * PALETTES.length),
    hue: round(rand(), 0.01),
    quad,
    folds: foldChoices[Math.floor(rand() * foldChoices.length)],
    geo: round(rand(), 0.01),
    warp: round(lerp(0.6, 1.25, rand()), 0.01),
    zoom: round(lerp(1.1, 2.3, rand()), 0.01),
    swirl: round(lerp(0.2, 1.2, rand()), 0.01),
    bands: Math.round(lerp(5, 11, rand())),
    orbs: round(rand() < 0.2 ? 0 : lerp(0.25, 0.75, rand()), 0.01),
    ink: round(lerp(0.35, 0.85, rand()), 0.01),
    speed: round(lerp(0.45, 1.0, rand()), 0.01),
  };
}

export function sanitize(p: Partial<Params>): Params {
  const out: Params = { ...DEFAULTS, ...p };
  for (const k of Object.keys(RANGES) as (keyof typeof RANGES)[]) {
    const r = RANGES[k];
    const v = Number(out[k]);
    out[k] = Number.isFinite(v) ? clamp(round(v, r.step), r.min, r.max) : DEFAULTS[k];
  }
  out.palette = clamp(Math.round(Number(out.palette)) || 0, 0, PALETTES.length - 1);
  out.quad = Boolean(out.quad);
  return out;
}

// Share code, e.g. "v2-4207-0-q-8-90-160-60-6-45-60-70-0-50", kept short and human-readable.
// The "v2" prefix marks this layout, so a future change to the format can still read today's codes.
// Older codes without a prefix keep loading: 13 parts (with geometricity) load exactly, and
// 12-part codes from before geometricity load with geometricity 0. Their palette slot is kept,
// though the colours in each slot were changed to the cool range since those codes were made.
export const CODE_VERSION = 'v2';

export function encode(p: Params): string {
  const pct = (v: number) => Math.round(v * 100);
  return [CODE_VERSION, p.seed, p.palette, p.quad ? 'q' : 'k', p.folds, pct(p.warp), pct(p.zoom), pct(p.swirl), p.bands, pct(p.orbs), pct(p.ink), pct(p.speed), pct(p.hue), pct(p.geo)].join('-');
}

export function decode(code: string): Params | null {
  let parts = code.trim().replace(/^#/, '').toLowerCase().split('-');
  if (parts[0] === CODE_VERSION) {
    parts = parts.slice(1);
    if (parts.length !== 13) return null;
  } else if (/^v\d+$/.test(parts[0])) {
    return null; // a newer format than this version understands
  } else if (parts.length !== 12 && parts.length !== 13) {
    return null; // 12 = codes made before geometricity
  }
  if (parts[2] !== 'q' && parts[2] !== 'k') return null;
  // Every other part must be a plain whole number: no empty parts, signs, decimals or exponents.
  if (parts.some((x, i) => i !== 2 && !/^\d{1,7}$/.test(x))) return null;
  const n = parts.map((x) => Number(x));
  return sanitize({
    seed: n[0], palette: n[1], quad: parts[2] === 'q', folds: n[3],
    warp: n[4] / 100, zoom: n[5] / 100, swirl: n[6] / 100, bands: n[7],
    orbs: n[8] / 100, ink: n[9] / 100, speed: n[10] / 100, hue: n[11] / 100, geo: (n[12] ?? 0) / 100,
  });
}
