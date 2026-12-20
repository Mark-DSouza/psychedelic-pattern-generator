// The "seed values" that define a pattern, their valid ranges, and how to randomize, share and parse them.

export type Vec3 = [number, number, number];

export interface Palette {
  name: string;
  a: Vec3;
  b: Vec3;
  c: Vec3;
  d: Vec3;
  bg: Vec3;
}

// Cosine palettes tuned for saturated neon on a dark ground, like the references.
export const PALETTES: Palette[] = [
  { name: 'Neon Carnival', a: [0.5, 0.5, 0.5], b: [0.5, 0.5, 0.5], c: [1.0, 1.0, 1.0], d: [0.0, 0.33, 0.67], bg: [0.05, 0.03, 0.22] },
  { name: 'Sunset Acid', a: [0.6, 0.45, 0.5], b: [0.5, 0.5, 0.5], c: [1.0, 1.0, 1.0], d: [0.0, 0.15, 0.4], bg: [0.14, 0.02, 0.2] },
  { name: 'Peacock', a: [0.38, 0.45, 0.55], b: [0.5, 0.5, 0.45], c: [1.0, 1.0, 1.0], d: [0.5, 0.65, 0.8], bg: [0.02, 0.05, 0.2] },
  { name: 'Blacklight', a: [0.55, 0.4, 0.6], b: [0.5, 0.5, 0.45], c: [1.0, 1.0, 1.0], d: [0.8, 0.1, 0.5], bg: [0.05, 0.0, 0.12] },
  { name: 'Candy Lava', a: [0.62, 0.45, 0.5], b: [0.45, 0.5, 0.5], c: [1.0, 1.0, 1.0], d: [0.9, 0.2, 0.45], bg: [0.1, 0.02, 0.16] },
  { name: 'Electric Jungle', a: [0.45, 0.58, 0.45], b: [0.55, 0.45, 0.55], c: [1.0, 1.0, 1.0], d: [0.3, 0.6, 0.9], bg: [0.0, 0.06, 0.12] },
];

export interface Params {
  seed: number;      // integer 1..999999, drives noise layout and orb placement
  palette: number;   // index into PALETTES
  hue: number;       // 0..1 hue rotation
  quad: boolean;     // quad mirror (references) vs radial kaleidoscope
  folds: number;     // 3..16 kaleidoscope segments (radial mode)
  warp: number;      // 0..1.5
  zoom: number;      // 0.6..3
  swirl: number;     // 0..2
  bands: number;     // 2..14
  orbs: number;      // 0..1
  ink: number;       // 0..1
  speed: number;     // 0..2
}

export interface Range { min: number; max: number; step: number; label: string; hint: string }

export const RANGES: Record<'seed' | 'hue' | 'folds' | 'warp' | 'zoom' | 'swirl' | 'bands' | 'orbs' | 'ink' | 'speed', Range> = {
  seed: { min: 1, max: 999999, step: 1, label: 'Seed', hint: 'Shapes and layout' },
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
const round = (v: number, step: number) => Math.round(v / step) * step;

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
    warp: round(lerp(0.6, 1.25, rand()), 0.01),
    zoom: round(lerp(1.1, 2.3, rand()), 0.01),
    swirl: round(lerp(0.2, 1.2, rand()), 0.01),
    bands: Math.round(lerp(4, 9, rand())),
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

// Share code, e.g. "4207-0-q-8-90-160-60-6-45-60-70-0" kept short and human-readable.
export function encode(p: Params): string {
  const pct = (v: number) => Math.round(v * 100);
  return [p.seed, p.palette, p.quad ? 'q' : 'k', p.folds, pct(p.warp), pct(p.zoom), pct(p.swirl), p.bands, pct(p.orbs), pct(p.ink), pct(p.speed), pct(p.hue)].join('-');
}

export function decode(code: string): Params | null {
  const parts = code.trim().replace(/^#/, '').split('-');
  if (parts.length !== 12) return null;
  const n = parts.map((x) => Number(x));
  if (parts[2] !== 'q' && parts[2] !== 'k') return null;
  if (n.some((x, i) => i !== 2 && !Number.isFinite(x))) return null;
  return sanitize({
    seed: n[0], palette: n[1], quad: parts[2] === 'q', folds: n[3],
    warp: n[4] / 100, zoom: n[5] / 100, swirl: n[6] / 100, bands: n[7],
    orbs: n[8] / 100, ink: n[9] / 100, speed: n[10] / 100, hue: n[11] / 100,
  });
}
