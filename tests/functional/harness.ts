// Runs the real main.ts in jsdom with a stand-in renderer, so the controls can be tested without a GPU.
// Each test file loads the app once (main.ts adds window listeners when it is imported).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Params } from '../../src/params';

// Kept on globalThis, so the mocked module and the test file see the same list even if
// the module graph is loaded twice.
const g = globalThis as unknown as { __fakeRenderers?: FakeRenderer[] };

export class FakeRenderer {
  static get instances(): FakeRenderer[] { return (g.__fakeRenderers ??= []); }
  static set instances(v: FakeRenderer[]) { g.__fakeRenderers = v; }
  paused = false;
  resolutionScale = 1;
  sets: { p: Params; instant: boolean }[] = [];
  scored: Params[] = [];
  /** Decides the quality score of each Randomize candidate. Default: every candidate passes. */
  scoreFn: (p: Params, i: number) => number = () => 1;
  constructor(public canvas: HTMLCanvasElement, public initial: Params) { FakeRenderer.instances.push(this); }
  set(p: Params, instant = false) { this.sets.push({ p, instant }); }
  score(p: Params) { this.scored.push(p); return this.scoreFn(p, this.scored.length - 1); }
  frame() {}
  draw() {}
  setFade() {}
  setTime() {}
  fixResolution() {}
  snapshot() { return 'data:image/png;base64,AAAA'; }
  get last() { return this.sets[this.sets.length - 1]; }
}

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Puts the app's markup in the page, sets the address, then imports main.ts. */
export async function loadApp(opts: { hash?: string; search?: string } = {}) {
  const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf8');
  const body = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>')).replace(/<script[\s\S]*?<\/script>/g, '');
  document.body.innerHTML = body;
  history.replaceState(null, '', `/${opts.search ?? ''}${opts.hash ? `#${opts.hash}` : ''}`);
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  FakeRenderer.instances = [];
  await import('../../src/main');
  return FakeRenderer.instances[0];
}

/** Sets a range or text input like a user would and fires its events. */
export function setInput(el: HTMLInputElement | HTMLSelectElement, value: string, event: 'input' | 'change' = 'input') {
  el.value = value;
  el.dispatchEvent(new Event(event, { bubbles: true }));
}

export function press(key: string, init: KeyboardEventInit = {}, target: EventTarget = document.body) {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(e);
  return e;
}
