import { FRAG, VERT } from './shader';
import { PALETTES, seedOffsets, type Params } from './params';

// Every numeric uniform eases toward its target, so changing a seed value morphs the pattern instead of cutting.
interface State {
  seed: number[]; orb: number; folds: number; geo: number; warp: number; zoom: number; swirl: number;
  bands: number; orbs: number; ink: number; hue: number; speed: number;
  palA: number[]; palB: number[]; palC: number[]; palD: number[]; bg: number[];
}

function stateFrom(p: Params): State {
  const pal = PALETTES[p.palette];
  const so = seedOffsets(p.seed);
  return {
    seed: [...so.offsets], orb: so.orb, folds: p.folds, geo: p.geo, warp: p.warp, zoom: p.zoom, swirl: p.swirl,
    bands: p.bands, orbs: p.orbs, ink: p.ink, hue: p.hue, speed: p.speed,
    palA: [pal.hue[0] / 360, pal.hue[1] / 360, pal.sat[0]], palB: [pal.sat[1], pal.val[0], pal.val[1]],
    palC: [...pal.freq], palD: [...pal.phase], bg: [...pal.bg],
  };
}

function ease(cur: State, tgt: State, k: number) {
  for (const key of Object.keys(cur) as (keyof State)[]) {
    const c = cur[key];
    const t = tgt[key];
    if (Array.isArray(c)) {
      const ta = t as number[];
      for (let i = 0; i < c.length; i++) c[i] += (ta[i] - c[i]) * k;
    } else {
      (cur[key] as number) = c + ((t as number) - c) * k;
    }
  }
}

export class Renderer {
  private gl: WebGLRenderingContext;
  private prog: WebGLProgram;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private cur: State;
  private tgt: State;
  private quad: boolean;
  private last_p: Params;
  // Crossfade: the old pattern stays on screen and the new one fades in over it.
  private prev: State | null = null;
  private prevQuad = true;
  private fade = 1;
  private static FADE_SECONDS = 1.6;
  private time = 0;
  private last = 0;
  private scale = 1;
  private slowFrames = 0;
  private fastFrames = 0;
  paused = false;

  constructor(private canvas: HTMLCanvasElement, initial: Params) {
    const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false, powerPreference: 'default' });
    if (!gl) throw new Error('WebGL is not available in this browser.');
    this.gl = gl;
    this.prog = this.build();
    this.cur = stateFrom(initial);
    this.tgt = stateFrom(initial);
    this.quad = initial.quad;
    this.last_p = initial;
    this.time = (initial.seed % 1000) * 0.37;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(this.prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['uRes', 'uTime', 'uSeed', 'uOrbSeed', 'uFolds', 'uGeo', 'uQuad', 'uWarp', 'uZoom', 'uSwirl', 'uBands', 'uOrbs', 'uInk', 'uHue', 'uPalA', 'uPalB', 'uPalC', 'uPalD', 'uBg']) {
      this.u[n] = gl.getUniformLocation(this.prog, n);
    }
  }

  private build(): WebGLProgram {
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader error');
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link error');
    gl.useProgram(p);
    return p;
  }

  /**
   * Set new seed values. A new seed, palette, mirror style or fold count crossfades from the
   * old pattern to the new one, because morphing noise offsets shows rapid incoherent shapes.
   * Other slider changes morph smoothly. instant=true jumps straight to the new pattern.
   */
  set(p: Params, instant = false) {
    const old = this.last_p;
    this.last_p = p;
    const next = stateFrom(p);
    if (instant) {
      this.cur = next; this.tgt = stateFrom(p); this.quad = p.quad; this.prev = null; this.fade = 1;
      return;
    }
    const structural = p.seed !== old.seed || p.palette !== old.palette || p.quad !== old.quad || (!p.quad && p.folds !== old.folds);
    if (structural) {
      // If a fade is less than half done, keep the old pattern underneath and swap only the incoming one.
      if (!this.prev || this.fade >= 0.5) { this.prev = this.cur; this.prevQuad = this.quad; this.fade = 0; }
      this.cur = next;
      this.tgt = stateFrom(p);
      this.quad = p.quad;
      return;
    }
    this.tgt = next;
  }

  private resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5) * this.scale;
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  /** Lowers internal resolution on slow GPUs, raises it again when there is headroom. */
  private adapt(dt: number) {
    if (dt > 0.028) { this.slowFrames++; this.fastFrames = 0; } else if (dt < 0.014) { this.fastFrames++; this.slowFrames = 0; }
    if (this.slowFrames > 20 && this.scale > 0.5) { this.scale = Math.max(0.5, this.scale - 0.15); this.slowFrames = 0; }
    if (this.fastFrames > 120 && this.scale < 1) { this.scale = Math.min(1, this.scale + 0.1); this.fastFrames = 0; }
  }

  frame(now: number) {
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.1) : 0.016;
    this.last = now;
    this.adapt(dt);
    ease(this.cur, this.tgt, 1 - Math.exp(-dt * 3));
    if (!this.paused) this.time += dt * this.cur.speed;
    if (this.prev) {
      this.fade += dt / Renderer.FADE_SECONDS;
      if (this.fade >= 1) { this.fade = 1; this.prev = null; }
    }
    this.draw();
  }

  draw() {
    this.resize();
    const gl = this.gl;
    const w = this.canvas.width, h = this.canvas.height;
    if (this.prev) {
      const f = this.fade;
      const a = f * f * (3 - 2 * f); // smoothstep
      this.render(this.prev, this.prevQuad, this.time, w, h);
      gl.enable(gl.BLEND);
      gl.blendColor(0, 0, 0, a);
      gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
      this.render(this.cur, this.quad, this.time, w, h);
      gl.disable(gl.BLEND);
    } else {
      this.render(this.cur, this.quad, this.time, w, h);
    }
  }

  /** For tests: show a crossfade at a given progress (0..1). */
  setFade(f: number) { this.fade = f; }

  private render(c: State, quad: boolean, time: number, w: number, h: number) {
    const gl = this.gl;
    const u = this.u;
    gl.viewport(0, 0, w, h);
    gl.uniform2f(u.uRes, w, h);
    gl.uniform1f(u.uTime, time);
    gl.uniform4f(u.uSeed, c.seed[0], c.seed[1], c.seed[2], c.seed[3]);
    gl.uniform1f(u.uOrbSeed, c.orb);
    gl.uniform1f(u.uFolds, c.folds);
    gl.uniform1f(u.uQuad, quad ? 1 : 0);
    gl.uniform1f(u.uGeo, c.geo);
    gl.uniform1f(u.uWarp, c.warp);
    gl.uniform1f(u.uZoom, c.zoom);
    gl.uniform1f(u.uSwirl, c.swirl);
    gl.uniform1f(u.uBands, c.bands);
    gl.uniform1f(u.uOrbs, c.orbs);
    gl.uniform1f(u.uInk, c.ink);
    gl.uniform1f(u.uHue, c.hue);
    gl.uniform3fv(u.uPalA, c.palA);
    gl.uniform3fv(u.uPalB, c.palB);
    gl.uniform3fv(u.uPalC, c.palC);
    gl.uniform3fv(u.uPalD, c.palD);
    gl.uniform3fv(u.uBg, c.bg);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /**
   * Renders a candidate at 48x48 and measures it, so Randomize can skip results that are
   * mostly dark, washed out or nearly one colour. Higher is better; below 0 means reject.
   */
  score(p: Params): number {
    const N = 48;
    const gl = this.gl;
    const st = stateFrom(p);
    const px = new Uint8Array(N * N * 4);
    let total = 0;
    for (const t of [3, 17]) {
      this.render(st, p.quad, t, N, N);
      gl.readPixels(0, 0, N, N, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let dark = 0, sat = 0, bright = 0;
      const bins = new Array(12).fill(0);
      for (let i = 0; i < px.length; i += 4) {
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
      const n = N * N;
      const lit = n - dark;
      const darkFrac = dark / n;
      const meanSat = lit ? sat / lit : 0;
      const hues = bins.filter((c) => c > n * 0.04).length;
      if (darkFrac > 0.5 || darkFrac < 0.03 || meanSat < 0.45 || bright / n > 0.08 || hues < 3) return -1;
      total += meanSat + hues * 0.1 - Math.abs(darkFrac - 0.22);
    }
    this.draw();
    return total;
  }

  /** Renders one frame at full resolution and returns it as a PNG data URL. */
  snapshot(): string {
    const prev = this.scale;
    this.scale = 1;
    this.draw();
    const url = this.canvas.toDataURL('image/png');
    this.scale = prev;
    return url;
  }

  /** For tests and stills: set animation time directly. */
  setTime(t: number) { this.time = t; }
}
