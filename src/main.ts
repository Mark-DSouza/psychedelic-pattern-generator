import './style.css';
import { Renderer } from './renderer';
import { DEFAULTS, PALETTES, RANGES, decode, encode, randomParams, sanitize, type Params } from './params';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const canvas = $<HTMLCanvasElement>('stage');
const panel = $<HTMLElement>('seeds');
const codeInput = $<HTMLInputElement>('code');
const codeBadge = $<HTMLElement>('codeBadge');
const codeMsg = $<HTMLElement>('codeMsg');
const seedNum = $<HTMLInputElement>('seedNum');
const paletteSel = $<HTMLSelectElement>('palette');
const mirrorQuad = $<HTMLButtonElement>('mirrorQuad');
const mirrorRadial = $<HTMLButtonElement>('mirrorRadial');
const pauseBtn = $<HTMLButtonElement>('pause');

let params: Params = decode(location.hash) ?? randomParams();

let renderer: Renderer;
try {
  renderer = new Renderer(canvas, params);
} catch (e) {
  const err = $<HTMLElement>('error');
  err.hidden = false;
  err.textContent = `Sorry, this needs WebGL. ${(e as Error).message}`;
  throw e;
}

// ---- Seed panel ---------------------------------------------------------

for (const [i, p] of PALETTES.entries()) {
  const o = document.createElement('option');
  o.value = String(i);
  o.textContent = p.name;
  paletteSel.append(o);
}

type SliderKey = Exclude<keyof typeof RANGES, 'seed'>;
const SLIDERS: SliderKey[] = ['geo', 'folds', 'warp', 'zoom', 'swirl', 'bands', 'orbs', 'ink', 'hue', 'speed'];
const sliderEls = new Map<SliderKey, { input: HTMLInputElement; out: HTMLOutputElement; field: HTMLElement }>();
const sliderHost = $<HTMLElement>('sliders');

for (const key of SLIDERS) {
  const r = RANGES[key];
  const field = document.createElement('div');
  field.className = 'field';
  const id = `s-${key}`;
  field.innerHTML = `<label for="${id}"><span>${r.label} <small>${r.hint}</small></span><output></output></label>`;
  const input = document.createElement('input');
  Object.assign(input, { type: 'range', id, min: String(r.min), max: String(r.max), step: String(r.step) });
  field.append(input);
  sliderHost.append(field);
  const out = field.querySelector('output') as HTMLOutputElement;
  sliderEls.set(key, { input, out, field });
  input.addEventListener('input', () => apply({ ...params, [key]: Number(input.value) }));
}

const fmt = (key: SliderKey, v: number) => (RANGES[key].step >= 1 ? String(v) : v.toFixed(2));

function syncUI() {
  seedNum.value = String(params.seed);
  paletteSel.value = String(params.palette);
  mirrorQuad.setAttribute('aria-checked', String(params.quad));
  mirrorRadial.setAttribute('aria-checked', String(!params.quad));
  for (const [key, el] of sliderEls) {
    el.input.value = String(params[key]);
    el.out.textContent = fmt(key, params[key]);
  }
  sliderEls.get('folds')!.field.classList.toggle('disabled', params.quad);
  sliderEls.get('folds')!.input.disabled = params.quad;
  const code = encode(params);
  if (document.activeElement !== codeInput) codeInput.value = code;
  codeBadge.textContent = `#${params.seed}`;
  scheduleUrlUpdate(code);
}

// Dragging a slider fires many input events, and Safari throws once a page calls replaceState more
// than 100 times in 30 seconds. So the address bar follows the code a moment after changes settle.
let urlTimer = 0;
function scheduleUrlUpdate(code: string) {
  clearTimeout(urlTimer);
  urlTimer = window.setTimeout(() => {
    try { history.replaceState(null, '', `#${code}`); } catch { /* the code is still shown in the seed screen */ }
  }, 300);
}

function apply(next: Partial<Params>, instant = false) {
  params = sanitize({ ...params, ...next });
  renderer.set(params, instant);
  syncUI();
}

/** Picks random seed values, keeping only ones that render as a colourful, balanced pattern. */
function randomize() {
  let best: Params | null = null;
  let bestScore = -Infinity;
  for (let i = 0; i < 12; i++) {
    const cand = randomParams();
    const sc = renderer.score(cand);
    if (sc > bestScore) { best = cand; bestScore = sc; }
    if (sc >= 0) break;
  }
  apply(best!);
}

seedNum.addEventListener('change', () => apply({ seed: Number(seedNum.value) }));
$('seedDice').addEventListener('click', () => apply({ seed: 1 + Math.floor(Math.random() * 999999) }));
paletteSel.addEventListener('change', () => apply({ palette: Number(paletteSel.value) }));
mirrorQuad.addEventListener('click', () => apply({ quad: true }));
mirrorRadial.addEventListener('click', () => apply({ quad: false }));

codeInput.addEventListener('change', () => {
  const p = decode(codeInput.value);
  if (p) { apply(p); codeMsg.textContent = 'Code applied.'; }
  else codeMsg.textContent = 'That code is not valid. It should look like ' + encode(DEFAULTS);
});
$('copyCode').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}#${encode(params)}`;
  try { await navigator.clipboard.writeText(url); codeMsg.textContent = 'Link copied.'; }
  catch { codeInput.select(); codeMsg.textContent = 'Select the code and copy it.'; }
});

$('panelRandom').addEventListener('click', randomize);
$('reset').addEventListener('click', () => apply(DEFAULTS));

// ---- Main screen --------------------------------------------------------

function setPanel(open: boolean) {
  panel.classList.toggle('open', open);
  panel.setAttribute('aria-hidden', String(!open));
  // inert keeps the closed, off-screen panel out of the Tab order and away from screen readers.
  panel.inert = !open;
  if (open && matchMedia('(pointer: fine)').matches) seedNum.focus({ preventScroll: true });
}

$('randomize').addEventListener('click', randomize);
$('openSeeds').addEventListener('click', () => setPanel(!panel.classList.contains('open')));
$('closeSeeds').addEventListener('click', () => setPanel(false));

function togglePause() {
  renderer.paused = !renderer.paused;
  pauseBtn.setAttribute('aria-label', renderer.paused ? 'Play' : 'Pause');
  pauseBtn.title = renderer.paused ? 'Play (Space)' : 'Pause (Space)';
  pauseBtn.innerHTML = renderer.paused
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>';
}
pauseBtn.addEventListener('click', togglePause);

function savePng() {
  const a = document.createElement('a');
  a.href = renderer.snapshot();
  a.download = `psychedelic-${encode(params)}.png`;
  a.click();
}
$('save').addEventListener('click', savePng);
// Embedded viewers (sandboxed iframes) block downloads, so hide Save PNG there.
let framed = true;
try { framed = window.self !== window.top; } catch { /* cross-origin parent */ }
if (framed) $('save').hidden = true;

// Whether the element that has focus got it from a click or tap rather than from the keyboard.
let lastPointerDown = -Infinity;
let focusFromPointer = false;
window.addEventListener('pointerdown', () => { lastPointerDown = performance.now(); }, true);
window.addEventListener('focusin', () => { focusFromPointer = performance.now() - lastPointerDown < 1000; }, true);

window.addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement;
  // e.repeat: holding a key down must not fire Randomize (and its quality checks) dozens of times.
  if (t.matches('input, select, textarea') || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  const k = e.key.toLowerCase();
  // Space and Enter press a button or link reached with the keyboard, so keyboard users can use
  // every control. A button clicked with the mouse or a finger keeps focus too, and there Space
  // still pauses, as it does everywhere else.
  if ((k === ' ' || k === 'enter') && !focusFromPointer && t.closest('button, a[href], [role="button"], [role="radio"]')) return;
  if (k === 'r') randomize();
  else if (k === ' ') { e.preventDefault(); togglePause(); }
  else if (k === 's') setPanel(!panel.classList.contains('open'));
  else if (k === 'p' && !framed) savePng();
  else if (k === 'h') document.body.classList.toggle('ui-hidden');
  else if (k === 'escape') setPanel(false);
});

window.addEventListener('hashchange', () => {
  const p = decode(location.hash);
  if (p && encode(p) !== encode(params)) apply(p);
});

// Test hook for automated stills and checks. Only added when the page is opened with ?test.
if (new URLSearchParams(location.search).has('test')) (window as unknown as { __psy: unknown }).__psy = {
  set: (p: Partial<Params>) => apply(p, true),
  fade: (a: string, b: string, f: number, t: number) => {
    const pa = decode(a), pb = decode(b);
    if (!pa || !pb) return false;
    apply(pa, true); apply(pb); renderer.setFade(f); renderer.setTime(t); renderer.draw(); return true;
  },
  random: () => { randomize(); return encode(params); },
  load: (code: string) => { const p = decode(code); if (p) apply(p, true); return !!p; },
  snap: (t: number) => { renderer.set(params, true); renderer.setTime(t); renderer.draw(); },
  pause: () => { if (!renderer.paused) togglePause(); },
  scale: () => renderer.resolutionScale,
  // For visual tests: a full-resolution PNG (data URL) of the current settings at animation time t.
  fixResolution: () => renderer.fixResolution(),
  still: (t: number) => { renderer.set(params, true); renderer.setTime(t); return renderer.snapshot(); },
  // For visual tests: a full-resolution PNG of a crossfade from code a to code b at progress f.
  fadeStill: (a: string, b: string, f: number, t: number) => {
    const pa = decode(a), pb = decode(b);
    if (!pa || !pb) return null;
    apply(pa, true); renderer.setTime(t); apply(pb); renderer.setFade(f); renderer.setTime(t); return renderer.snapshot();
  },
  score: (code: string) => { const p = decode(code); return p ? renderer.score(p) : null; },
  code: () => encode(params),
};

syncUI();
renderer.set(params, true);
const loop = (now: number) => { renderer.frame(now); requestAnimationFrame(loop); };
requestAnimationFrame(loop);
