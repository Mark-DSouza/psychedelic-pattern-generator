import { BLIT_FRAG, FRAG, VERT } from './shader';
import { PALETTES, seedOffsets, type Params } from './params';
import { candidateScore, frameStats, rejects, type FrameStats } from './quality';
import { AdaptiveResolution } from './resolution';

// Every numeric uniform eases toward its target, so changing a seed value morphs the pattern instead of cutting.
export interface State {
  seed: number[]; orb: number; folds: number; geo: number; warp: number; zoom: number; swirl: number;
  bands: number; orbs: number; ink: number; hue: number; speed: number;
  palA: number[]; palB: number[]; palC: number[]; palD: number[]; bg: number[];
}

export function stateFrom(p: Params): State {
  const pal = PALETTES[p.palette];
  const so = seedOffsets(p.seed);
  return {
    seed: [...so.offsets], orb: so.orb, folds: p.folds, geo: p.geo, warp: p.warp, zoom: p.zoom, swirl: p.swirl,
    bands: p.bands, orbs: p.orbs, ink: p.ink, hue: p.hue, speed: p.speed,
    palA: [pal.hue[0] / 360, pal.hue[1] / 360, pal.sat[0]], palB: [pal.sat[1], pal.val[0], pal.val[1]],
    palC: [...pal.freq], palD: [...pal.phase], bg: [...pal.bg],
  };
}

/** Moves cur toward tgt. Returns true while anything is still visibly moving. */
export function ease(cur: State, tgt: State, k: number): boolean {
  let moving = false;
  for (const key of Object.keys(cur) as (keyof State)[]) {
    const c = cur[key];
    const t = tgt[key];
    if (Array.isArray(c)) {
      const ta = t as number[];
      for (let i = 0; i < c.length; i++) {
        const d = ta[i] - c[i];
        if (Math.abs(d) > 1e-4) moving = true;
        c[i] += d * k;
      }
    } else {
      const d = (t as number) - c;
      if (Math.abs(d) > 1e-4) moving = true;
      (cur[key] as number) = c + d * k;
    }
  }
  return moving;
}

const UNIFORMS = ['uRes', 'uTime', 'uSeed', 'uOrbSeed', 'uFolds', 'uGeo', 'uQuad', 'uWarp', 'uZoom', 'uSwirl', 'uBands', 'uOrbs', 'uInk', 'uHue', 'uPalA', 'uPalB', 'uPalC', 'uPalD', 'uBg'] as const;

export class Renderer {
  private gl: WebGLRenderingContext;
  private prog!: WebGLProgram;
  private blitProg!: WebGLProgram;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private blitAlpha: WebGLUniformLocation | null = null;
  private blitRes: WebGLUniformLocation | null = null;
  private prevTex: WebGLTexture | null = null;
  private cur: State;
  private tgt: State;
  private quad: boolean;
  private last_p: Params;
  // Crossfade: a still of what was on screen fades out over the new, already moving pattern.
  private fading = false;
  private fade = 1;
  private static FADE_SECONDS = 1.6;
  private time = 0;
  private last = 0;
  private res = new AdaptiveResolution();
  private get scale() { return this.res.scale; }
  private set scale(v: number) { this.res.scale = v; }
  private dirty = true;         // something changed that a paused screen still has to show
  private scratch = false;      // a Randomize test render is in the corner of the canvas
  private lastSample = 0;       // when the draw time was last measured (ms)
  private static SAMPLE_MS = 500;
  private lost = false;
  paused = false;
  /** False keeps the internal resolution at full size. Only tests turn this off, for repeatable pictures. */
  adaptive = true;

  constructor(private canvas: HTMLCanvasElement, initial: Params) {
    // No preserveDrawingBuffer: every read of the canvas (PNG export, quality check, fade still)
    // happens right after drawing, and the extra copy each frame costs weak GPUs.
    const gl = canvas.getContext('webgl', { antialias: false, powerPreference: 'default' });
    if (!gl) throw new Error('WebGL is not available in this browser.');
    this.gl = gl;
    this.cur = stateFrom(initial);
    this.tgt = stateFrom(initial);
    this.quad = initial.quad;
    this.last_p = initial;
    this.time = (initial.seed % 1000) * 0.37;
    this.init();

    // Laptops can lose the GPU context after sleep or a driver reset. Ask to get it back, then rebuild.
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      this.fading = false;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.init();
      this.lost = false;
      this.dirty = true;
    });
  }

  /** Creates every GPU resource. Runs at start and again after a lost context comes back. */
  private init() {
    const gl = this.gl;
    this.prog = this.build(VERT, FRAG);
    this.blitProg = this.build(VERT, BLIT_FRAG);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    // Both programs bind aPos to location 0, so one attribute setup serves both.
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.u = {};
    for (const n of UNIFORMS) this.u[n] = gl.getUniformLocation(this.prog, n);
    this.blitAlpha = gl.getUniformLocation(this.blitProg, 'uAlpha');
    this.blitRes = gl.getUniformLocation(this.blitProg, 'uRes');
    gl.useProgram(this.blitProg);
    gl.uniform1i(gl.getUniformLocation(this.blitProg, 'uTex'), 0);
    this.prevTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.prevTex);
    // Canvas sizes are rarely powers of two, which WebGL1 allows only with these settings.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private build(vert: string, frag: string): WebGLProgram {
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) || 'shader error');
      return s;
    };
    const p = gl.createProgram()!;
    const vs = sh(gl.VERTEX_SHADER, vert);
    const fs = sh(gl.FRAGMENT_SHADER, frag);
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) || 'link error');
    // The linked program keeps what it needs, so the shader objects can go.
    gl.detachShader(p, vs);
    gl.detachShader(p, fs);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return p;
  }

  /**
   * Set new seed values. A new seed, palette, mirror style or fold count crossfades from what is
   * on screen to the new pattern, because morphing noise offsets shows rapid incoherent shapes.
   * Other slider changes morph smoothly. instant=true jumps straight to the new pattern.
   */
  set(p: Params, instant = false) {
    const old = this.last_p;
    this.last_p = p;
    this.dirty = true;
    if (instant) {
      this.cur = stateFrom(p); this.tgt = stateFrom(p); this.quad = p.quad; this.fading = false; this.fade = 1;
      return;
    }
    const structural = p.seed !== old.seed || p.palette !== old.palette || p.quad !== old.quad || (!p.quad && p.folds !== old.folds);
    if (structural) {
      // Freeze exactly what the viewer sees now, even mid-fade, and fade that out over the new
      // pattern. Repeated presses therefore always start from the current picture, with no jump.
      // The capture redraws the whole screen, which also covers any Randomize test render.
      if (!this.lost && this.captureScreen()) { this.fading = true; this.fade = 0; }
      this.cur = stateFrom(p);
      this.tgt = stateFrom(p);
      this.quad = p.quad;
    } else {
      this.tgt = stateFrom(p);
    }
    // Never leave a test render in the corner of the screen, even for one frame.
    if (this.scratch) this.draw();
  }

  /** Draws the current frame and copies it into the fade texture. */
  private captureScreen(): boolean {
    const gl = this.gl;
    this.draw();
    gl.bindTexture(gl.TEXTURE_2D, this.prevTex);
    gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB, 0, 0, this.canvas.width, this.canvas.height, 0);
    return gl.getError() === gl.NO_ERROR;
  }

  private targetSize(): [number, number] {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5) * this.scale;
    return [Math.max(1, Math.round(this.canvas.clientWidth * dpr)), Math.max(1, Math.round(this.canvas.clientHeight * dpr))];
  }

  private resize() {
    const [w, h] = this.targetSize();
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  frame(now: number) {
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.1) : 0.016;
    this.last = now;
    if (this.lost) return;
    const moving = ease(this.cur, this.tgt, 1 - Math.exp(-dt * 3));
    if (!this.paused) this.time += dt * this.cur.speed;
    if (this.fading) {
      this.fade += dt / Renderer.FADE_SECONDS;
      if (this.fade >= 1) { this.fade = 1; this.fading = false; this.dirty = true; }
    }
    // Paused and still: the last frame stays on screen, so skip the GPU work entirely.
    if (this.paused && !this.fading && !moving && !this.dirty) {
      const [w, h] = this.targetSize();
      if (this.canvas.width === w && this.canvas.height === h) return;
    }
    // Now and then, time one frame on the GPU to choose the internal resolution.
    if (this.adaptive && !this.fading && now - this.lastSample >= Renderer.SAMPLE_MS) {
      this.lastSample = now;
      this.res.update(this.timedDraw(), now);
    } else {
      this.draw();
    }
    this.dirty = false;
  }

  /**
   * Draws one frame and returns how long the GPU took, in seconds. Reading one pixel waits for
   * the GPU to finish, so the time is the real drawing cost, whatever the screen's frame rate.
   * The first read waits for frames still queued, so they are not counted.
   */
  private timedDraw(): number {
    const gl = this.gl;
    const px = new Uint8Array(4);
    this.resize();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const t0 = performance.now();
    this.draw();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return (performance.now() - t0) / 1000;
  }

  draw() {
    if (this.lost) return;
    this.scratch = false;
    this.resize();
    const gl = this.gl;
    const w = this.canvas.width, h = this.canvas.height;
    this.render(this.cur, this.quad, this.time, w, h);
    if (this.fading) {
      const f = this.fade;
      const a = 1 - f * f * (3 - 2 * f); // smoothstep, as the still's remaining opacity
      gl.useProgram(this.blitProg);
      gl.uniform1f(this.blitAlpha, a);
      gl.uniform2f(this.blitRes, w, h);
      gl.bindTexture(gl.TEXTURE_2D, this.prevTex);
      gl.enable(gl.BLEND);
      // Blend colour only. The canvas alpha must stay 1, or the page shows through mid-fade.
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.BLEND);
    }
  }

  /** For tests: show a crossfade at a given progress (0..1). */
  setFade(f: number) { this.fade = f; this.fading = f < 1; this.dirty = true; }

  private render(c: State, quad: boolean, time: number, w: number, h: number) {
    const gl = this.gl;
    const u = this.u;
    gl.useProgram(this.prog);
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
    if (this.lost) return -1;
    this.resize();
    // The test render goes into the visible canvas, so it must be at least 48x48.
    if (this.canvas.width < N || this.canvas.height < N) return -1;
    const gl = this.gl;
    const st = stateFrom(p);
    const px = new Uint8Array(N * N * 4);
    const frames: FrameStats[] = [];
    for (const t of [3, 17]) {
      this.render(st, p.quad, t, N, N);
      gl.readPixels(0, 0, N, N, gl.RGBA, gl.UNSIGNED_BYTE, px);
      frames.push(frameStats(px, N * N));
      if (rejects(frames[frames.length - 1])) break; // no need to render the second time step
    }
    // The corner is repainted by the next set() or frame, so scoring several candidates in a
    // row costs no full-screen draws in between.
    this.scratch = true;
    this.dirty = true;
    return candidateScore(frames);
  }

  /** Renders one frame at full resolution and returns it as a PNG data URL. */
  snapshot(): string {
    const prev = this.scale;
    this.scale = 1;
    this.draw();
    const url = this.canvas.toDataURL('image/png');
    this.scale = prev;
    this.dirty = true;
    return url;
  }

  /** For tests and stills: set animation time directly. */
  setTime(t: number) { this.time = t; this.dirty = true; }

  /** For tests: current internal resolution scale. */
  get resolutionScale() { return this.scale; }

  /** For tests: keep the internal resolution at full size from now on. */
  fixResolution() { this.adaptive = false; this.scale = 1; this.dirty = true; }
}
