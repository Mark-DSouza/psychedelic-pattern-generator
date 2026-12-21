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
uniform vec3  uPalA;
uniform vec3  uPalB;
uniform vec3  uPalC;
uniform vec3  uPalD;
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

vec3 rgb2hsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-10)), d / (q.x + 1e-10), q.x);
}

vec3 hsv2rgb(vec3 c) {
  vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
  return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
}

// Cool hue range: every palette colour is folded into green -> teal -> blue -> purple,
// so yellow and orange never appear. The fold is a triangle wave, so it has no seam.
const float HUE_LO = 125.0 / 360.0;
const float HUE_HI = 295.0 / 360.0;

vec3 pal(float t) {
  vec3 c = clamp(uPalA + uPalB * cos(TAU * (uPalC * t + uPalD + uHue)), 0.0, 1.0);
  vec3 hsv = rgb2hsv(c);
  float tri = 1.0 - abs(2.0 * hsv.x - 1.0);
  hsv.x = mix(HUE_LO, HUE_HI, tri);
  return hsv2rgb(hsv);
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
  p = rot(uSwirl * sin(r * 3.2 - t * 0.35) * 0.9) * p;

  p *= uZoom;

  // Domain warping (Inigo Quilez style), each layer drifting at its own speed
  vec2 q = vec2(
    fbm(p + uSeed.xy + vec2(0.0, t * 0.07)),
    fbm(p + uSeed.zw + vec2(t * -0.05, 1.3))
  );
  vec2 s = vec2(
    fbm(p + uWarp * 2.2 * q + vec2(1.7, 9.2) + t * 0.09),
    fbm(p + uWarp * 2.2 * q + vec2(8.3, 2.8) - t * 0.08)
  );
  float v = fbm(p + uWarp * 2.6 * s - t * 0.03);

  // Colour bands with shading inside each band and ink outlines between them
  float field = v * 1.35 + 0.35 * length(q) + 0.25 * s.x;
  float b = field * uBands - t * 0.07;
  float band = floor(b);
  float f = fract(b);

  // Golden-ratio steps give neighbouring bands clearly different hues, like the refs
  float ci = band * 0.618 + field * 0.3 + 0.35 * q.y + 0.18 * length(uv);
  vec3 col = pal(ci);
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
  float bgMask = smoothstep(0.43, 0.37, v + 0.03 * sin(t * 0.3));
  vec3 bg = uBg * (0.6 + 0.8 * fbm(p * 3.0 + t * 0.05));
  // Tiny stippled dots scattered in the dark areas
  vec2 dg = p * 14.0 + q * 3.0;
  vec2 dl = fract(dg) - 0.5;
  float dh = hash12(floor(dg) + uOrbSeed);
  float spk = smoothstep(0.12, 0.06, length(dl)) * step(0.62, dh);
  bg += pal(dh * 5.0) * spk * 1.2;
  // Glowing rim where colour meets the dark
  float rimBg = smoothstep(0.37, 0.43, v) * smoothstep(0.49, 0.43, v);
  col = mix(col, bg, bgMask);
  col += pal(ci + 0.25) * 0.35 * rimBg * bgMask;

  // Orbs and eyes on a warped grid
  if (uOrbs > 0.01) {
    float k = 4.8;
    vec2 gp = p * k + q * 1.5 + vec2(uOrbSeed, uOrbSeed * 0.7);
    vec2 cell = floor(gp);
    vec2 lp = fract(gp) - 0.5;
    float h = hash12(cell + uOrbSeed);
    if (h < uOrbs * 0.7) {
      float h2 = hash12(cell * 1.7 + 3.1);
      vec2 off = (vec2(hash12(cell + 7.0), hash12(cell + 13.0)) - 0.5) * 0.4;
      off += 0.05 * vec2(sin(t * 0.8 + h * 20.0), cos(t * 0.7 + h2 * 20.0));
      float rad = 0.09 + 0.2 * h2 * h2;
      rad *= 0.92 + 0.08 * sin(t * 1.3 + h * 30.0);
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
