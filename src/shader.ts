// Vertex + fragment shaders for the pattern. WebGL1 (GLSL ES 1.00) so it runs on weak/older GPUs.

export const VERT = /* glsl */ `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

export const FRAG = /* glsl */ `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2  uRes;
uniform float uTime;
uniform vec4  uSeed;     // noise offsets derived from the seed
uniform float uOrbSeed;  // orb placement offset derived from the seed
uniform float uFolds;    // kaleidoscope segments
uniform float uQuad;     // 1 = quad mirror (like the references), 0 = radial kaleidoscope
uniform float uWarp;     // domain warp strength
uniform float uZoom;     // pattern scale
uniform float uSwirl;    // radial twist
uniform float uBands;    // number of colour bands
uniform float uOrbs;     // orb / eye density 0..1
uniform float uInk;      // dark outline strength 0..1
uniform float uHue;      // hue rotation 0..1
uniform float uGeo;      // geometricity: 0 diffuse noise, 0.5 sinusoidal curves, 1 sharp triangular facets
// Palette, built in HSV so hue, saturation and brightness vary independently (more distinct colours):
uniform vec3  uPalA;     // hue low, hue high (0..1, inside the cool range), saturation base
uniform vec3  uPalB;     // saturation swing, brightness base, brightness swing
uniform vec3  uPalC;     // hue, saturation and brightness frequencies (deliberately unequal)
uniform vec3  uPalD;     // hue, saturation and brightness phases
uniform vec3  uBg;       // deep background colour

const float TAU = 6.28318530718;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = m * p * 2.03 + 17.1;
    a *= 0.5;
  }
  return v;
}

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

vec3 hsv2rgb(vec3 c) {
  vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
  return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
}

float tri1(float x) { return abs(fract(x) - 0.5) * 2.0; }

// Colours stay in the cool range (green, teal, blue, purple). Hue sweeps that range with a
// seamless triangle wave, while saturation and brightness cycle at other rates, so neighbouring
// bands get clearly different colours: mint, emerald, teal, cyan, azure, indigo, violet, lavender.
vec3 pal(float t) {
  float th = tri1(uPalC.x * t + uPalD.x + uHue);
  th = th * th * (3.0 - 2.0 * th); // spend less of the sweep on the wide blue middle, more on green and purple
  float h = mix(uPalA.x, uPalA.y, th);
  float sat = clamp(uPalA.z + uPalB.x * cos(TAU * (uPalC.y * t + uPalD.y)), 0.0, 1.0);
  float val = clamp(uPalB.y + uPalB.z * cos(TAU * (uPalC.z * t + uPalD.z)), 0.0, 1.0);
  return hsv2rgb(vec3(h, sat, val));
}

vec2 kaleido(vec2 p, float n) {
  float r = length(p);
  float a = atan(p.y, p.x);
  float seg = TAU / n;
  a = mod(a, seg);
  a = abs(a - 0.5 * seg);
  return r * vec2(cos(a), sin(a));
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
  float t = uTime;

  // Slow breathing zoom
  uv *= 1.0 + 0.06 * sin(t * 0.21);

  vec2 p = uQuad > 0.5 ? abs(uv) : kaleido(uv, uFolds);

  // Radial twist, animated
  float r = length(uv);
  p = rot(uSwirl * (1.0 - 0.85 * uGeo) * sin(r * 3.2 - t * 0.35) * 0.9) * p;

  p *= uZoom;

  // Weights of the three fields. smoothstep gives exact 0 and 1 at its ends, so a field whose
  // weight is 0 is skipped below with no visible change. The branches depend only on a uniform,
  // so every pixel takes the same path, which is cheap even on weak GPUs.
  float wk = 1.0 - smoothstep(0.0, 0.6, uGeo); // how much noise still bends the shapes
  float gLo = smoothstep(0.0, 0.5, uGeo);
  float gHi = smoothstep(0.5, 1.0, uGeo);

  // Domain warping (Inigo Quilez style), each layer drifting at its own speed.
  // q is always needed (colour, orbs, dots); s and vD only while the diffuse look still shows.
  vec2 q = vec2(
    fbm(p + uSeed.xy + vec2(0.0, t * 0.07)),
    fbm(p + uSeed.zw + vec2(t * -0.05, 1.3))
  );
  vec2 s = vec2(0.5);
  float vD = 0.5;
  if (wk > 0.0 || gLo < 1.0) {
    s = vec2(
      fbm(p + uWarp * 2.2 * q + vec2(1.7, 9.2) + t * 0.09),
      fbm(p + uWarp * 2.2 * q + vec2(8.3, 2.8) - t * 0.08)
    );
    vD = fbm(p + uWarp * 2.6 * s - t * 0.03);
  }

  // Seed-driven phases and frequencies for the curvy and geometric fields
  float ph1 = fract(uSeed.x * 0.173) * TAU;
  float ph2 = fract(uSeed.y * 0.137) * TAU;

  // Medium geometricity: smooth sinusoidal curves
  float vS = 0.5;
  if (gLo > 0.0 && gHi < 1.0) {
    vec2 ps = p + 0.6 * wk * (q - 0.5);
    float fA = 2.2 + 1.4 * fract(uSeed.z * 0.11);
    float fB = 1.8 + 1.4 * fract(uSeed.w * 0.19);
    vS = 0.5 + 0.17 * (
        sin(ps.x * fA + 1.6 * sin(ps.y * fB + t * 0.35 + ph1))
      + sin(ps.y * fA * 0.9 + 1.6 * sin(ps.x * fB * 1.1 - t * 0.3 + ph2))
      + sin(length(ps) * fA * 1.3 - t * 0.4 + ph1));
  }

  // High geometricity: folded space (kaleidoscopic IFS) cut by straight lines in three
  // directions 120 degrees apart, which gives sharp triangular facets
  float vG = 0.5;
  if (gHi > 0.0) {
    vec2 k = p * 1.1;
    float ka = 0.5 + 0.4 * fract(uSeed.z * 0.07);
    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      k = abs(k) - vec2(0.45 + 0.15 * sin(ph1 + fi), 0.3 + 0.1 * cos(ph2 + fi) + 0.05 * sin(t * 0.15));
      k = rot(ka + 0.04 * sin(t * 0.1 + fi)) * k;
    }
    float gf = 1.6 + 0.8 * fract(uSeed.w * 0.07);
    vG = (tri1(k.x * gf + t * 0.04)
        + tri1(dot(k, vec2(-0.5, 0.8660254)) * gf - t * 0.03)
        + tri1(dot(k, vec2(-0.5, -0.8660254)) * gf)) / 3.0;
  }
  float v = mix(mix(vD, vS, gLo), vG, gHi);
  // The curvy and geometric fields spread wider than the noise, so damp them for the dark-gap mask
  float vm = mix(v, 0.5 + (v - 0.5) * 0.55, gLo);

  // Colour bands with shading inside each band and ink outlines between them
  float field = v * 1.35 + wk * (0.35 * length(q) + 0.25 * s.x) + (1.0 - wk) * 0.45;
  float b = field * uBands - t * 0.07;
  float band = floor(b);
  float f = fract(b);

  // Golden-ratio steps give neighbouring bands clearly different hues, like the refs
  float ci = band * 0.618 + field * 0.3 + 0.35 * q.y + 0.18 * length(uv);
  // Each band also sweeps through neighbouring hues across its width, so more colours show at once
  vec3 col = pal(ci + f * 0.22);
  // Airbrushed shading: bright core fading darker to the band edges
  float shade = smoothstep(0.0, 0.5, f) * smoothstep(1.0, 0.55, f);
  col *= 0.4 + 0.68 * shade;
  // Fine contour lines inside each band for detail density
  float fine = abs(fract(b * 3.0) - 0.5);
  col *= 1.0 - 0.22 * uInk * smoothstep(0.06, 0.0, abs(fine - 0.46));
  // Thin highlight stroke
  col += 0.22 * pal(ci + 0.5) * smoothstep(0.05, 0.0, abs(f - 0.7));

  float edgeW = 0.035 + 0.05 * uInk;
  float ink = smoothstep(0.0, edgeW, f) * smoothstep(1.0, 1.0 - edgeW, f);
  col *= mix(1.0, ink, uInk);

  // Deep background in the low parts of the field, like the dark navy gaps in the refs
  float bgMask = smoothstep(0.43, 0.37, vm + 0.03 * sin(t * 0.3));
  // Only the dark gaps (about a fifth of the screen) pay for the background noise and dots.
  if (bgMask > 0.0) {
    vec3 bg = uBg * (0.6 + 0.8 * fbm(p * 3.0 + t * 0.05));
    // Tiny stippled dots scattered in the dark areas
    vec2 dg = p * 14.0 + q * 3.0;
    vec2 dl = fract(dg) - 0.5;
    float dh = hash12(floor(dg) + uOrbSeed);
    float spk = smoothstep(0.12, 0.06, length(dl)) * step(0.62, dh);
    bg += pal(dh * 5.0) * spk * 1.2;
    // Glowing rim where colour meets the dark
    float rimBg = smoothstep(0.37, 0.43, vm) * smoothstep(0.49, 0.43, vm);
    col = mix(col, bg, bgMask);
    col += pal(ci + 0.25) * 0.35 * rimBg * bgMask;
  }

  // Orbs and eyes on a warped grid
  if (uOrbs > 0.01) {
    vec2 gp = p * 4.8 + q * 1.5 + vec2(uOrbSeed, uOrbSeed * 0.7);
    vec2 cell = floor(gp);
    vec2 lp = fract(gp) - 0.5;
    float h = hash12(cell + uOrbSeed);
    if (h < uOrbs * 0.7) {
      float h2 = hash12(cell * 1.7 + 3.1);
      // Each orb and its shadow (1.6 radii) must stay inside its own cell (half-width 0.5), or the
      // cell edge cuts them off in a straight line. Big orbs sit near the centre, small ones roam.
      float radMax = 0.09 + 0.18 * h2 * h2;               // at most 0.27
      float room = max(0.0, 0.45 - 1.6 * radMax);          // 0.45 leaves room for the 0.05 wobble
      vec2 off = (vec2(hash12(cell + 7.0), hash12(cell + 13.0)) - 0.5) * 2.0 * room;
      off += 0.05 * vec2(sin(t * 0.8 + h * 20.0), cos(t * 0.7 + h2 * 20.0));
      float rad = radMax * (0.92 + 0.08 * sin(t * 1.3 + h * 30.0));
      vec2 dv = (lp - off) / rad;
      float d = length(dv);
      float disc = smoothstep(1.0, 0.9, d);
      vec3 base = pal(h * 7.0 + 0.33);
      // Sphere shading lit from the top left
      float z = sqrt(max(0.0, 1.0 - d * d));
      float lam = clamp(dot(normalize(vec3(dv, z)), normalize(vec3(-0.5, 0.6, 0.65))), 0.0, 1.0);
      vec3 oc = base * (0.25 + 0.95 * lam);
      oc += 0.55 * pow(lam, 18.0);
      // Some orbs are eyes: rings and a pupil
      if (h2 > 0.62) {
        float rings = 0.5 + 0.5 * cos(d * 16.0 - t * 1.5);
        oc = mix(oc, pal(h * 7.0 + 0.8) * (0.5 + 0.6 * rings), smoothstep(0.75, 0.65, d));
        oc = mix(oc, uBg * 0.25, smoothstep(0.3, 0.24, d));
        oc += 0.5 * smoothstep(0.12, 0.0, length(dv - vec2(-0.25, 0.25)));
      }
      float rim = smoothstep(0.14, 0.0, abs(d - 1.0));
      col *= 1.0 - 0.45 * smoothstep(1.6, 1.0, d) * (1.0 - disc); // soft shadow
      col = mix(col, oc, disc);
      col = mix(col, col * (1.0 - uInk * 0.7), rim * disc);
    }
  }

  // Saturation push and vignette
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l), col, 1.25);
  col *= 1.0 - 0.35 * smoothstep(0.55, 1.1, length(uv));
  col = clamp(col, 0.0, 1.0);
  col = pow(col, vec3(0.95));

  gl_FragColor = vec4(col, 1.0);
}
`;

// Fades the still of the previous pattern out over the new one during a crossfade.
export const BLIT_FRAG = /* glsl */ `
precision mediump float;
uniform sampler2D uTex;
uniform vec2 uRes;
uniform float uAlpha;
void main() { gl_FragColor = vec4(texture2D(uTex, gl_FragCoord.xy / uRes).rgb, uAlpha); }
`;
