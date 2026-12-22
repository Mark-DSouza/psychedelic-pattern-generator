// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULTS, PALETTES, RANGES, decode, encode } from '../../src/params';
import { $, FakeRenderer, loadApp, setInput } from './harness';

vi.mock('../../src/renderer', async () => ({ Renderer: (await import('./harness')).FakeRenderer }));

let r: FakeRenderer;
const code = () => $<HTMLInputElement>('code').value;
const slider = (key: string) => $<HTMLInputElement>(`s-${key}`);
const output = (key: string) => slider(key).closest('.field')!.querySelector('output')!.textContent;

beforeAll(async () => { r = await loadApp({ hash: encode(DEFAULTS) }); });
beforeEach(() => { $('reset').click(); });

describe('seed screen', () => {
  it('builds a slider for every setting, with its range and label', () => {
    const keys = ['geo', 'folds', 'warp', 'zoom', 'swirl', 'bands', 'orbs', 'ink', 'hue', 'speed'] as const;
    expect($('sliders').querySelectorAll('input[type=range]')).toHaveLength(keys.length);
    for (const key of keys) {
      const el = slider(key);
      expect(el.min).toBe(String(RANGES[key].min));
      expect(el.max).toBe(String(RANGES[key].max));
      expect(el.step).toBe(String(RANGES[key].step));
      expect(el.closest('.field')!.textContent).toContain(RANGES[key].label);
    }
  });

  it('lists every palette by name', () => {
    const names = [...$<HTMLSelectElement>('palette').options].map((o) => o.textContent);
    expect(names).toEqual(PALETTES.map((p) => p.name));
  });

  it('shows the current values', () => {
    expect($<HTMLInputElement>('seedNum').value).toBe(String(DEFAULTS.seed));
    expect(slider('warp').value).toBe(String(DEFAULTS.warp));
    expect(output('warp')).toBe('0.90');
    expect(output('bands')).toBe('6');
    expect(code()).toBe(encode(DEFAULTS));
    expect($('codeBadge').textContent).toBe(`#${DEFAULTS.seed}`);
  });

  it('applies a slider change, updating its readout and the seed code', () => {
    setInput(slider('geo'), '0.75');
    expect(r.last.p.geo).toBe(0.75);
    expect(r.last.instant).toBe(false); // morphs, does not cut
    expect(output('geo')).toBe('0.75');
    expect(decode(code())!.geo).toBe(0.75);
  });

  it('applies the seed number, palette and dice', () => {
    setInput($<HTMLInputElement>('seedNum'), '31337', 'change');
    expect(r.last.p.seed).toBe(31337);
    expect($('codeBadge').textContent).toBe('#31337');

    setInput($<HTMLSelectElement>('palette'), '4', 'change');
    expect(r.last.p.palette).toBe(4);

    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    $('seedDice').click();
    expect(r.last.p.seed).toBe(500000);
    expect(r.last.p.palette).toBe(4); // only the seed changes
  });

  it('clamps a seed typed outside the range', () => {
    setInput($<HTMLInputElement>('seedNum'), '-50', 'change');
    expect(r.last.p.seed).toBe(1);
    expect($<HTMLInputElement>('seedNum').value).toBe('1');
  });

  it('switches mirror style, enabling folds only for the kaleidoscope', () => {
    expect($('mirrorQuad').getAttribute('aria-checked')).toBe('true');
    expect(slider('folds').disabled).toBe(true);
    expect(slider('folds').closest('.field')!.classList.contains('disabled')).toBe(true);

    $('mirrorRadial').click();
    expect(r.last.p.quad).toBe(false);
    expect($('mirrorRadial').getAttribute('aria-checked')).toBe('true');
    expect($('mirrorQuad').getAttribute('aria-checked')).toBe('false');
    expect(slider('folds').disabled).toBe(false);
    expect(code()).toContain('-k-');
  });

  it('loads a pasted seed code', () => {
    const pasted = 'v2-777-2-k-12-80-150-50-7-30-50-60-10-90';
    setInput($<HTMLInputElement>('code'), pasted, 'change');
    expect(r.last.p).toEqual(decode(pasted));
    expect($('codeMsg').textContent).toBe('Code applied.');
    expect(slider('folds').value).toBe('12');
  });

  it('explains an invalid seed code and keeps the current pattern', () => {
    const before = r.sets.length;
    setInput($<HTMLInputElement>('code'), 'not-a-code', 'change');
    expect(r.sets.length).toBe(before);
    expect($('codeMsg').textContent).toContain('not valid');
    expect($('codeMsg').textContent).toContain(encode(DEFAULTS));
  });

  it('copies a share link, or asks to copy by hand when the clipboard is blocked', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    $('copyCode').click();
    await vi.waitFor(() => expect($('codeMsg').textContent).toBe('Link copied.'));
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`#${encode(DEFAULTS)}$`)));

    writeText.mockRejectedValue(new Error('blocked'));
    $('copyCode').click();
    await vi.waitFor(() => expect($('codeMsg').textContent).toBe('Select the code and copy it.'));
  });

  it('resets to the defaults', () => {
    setInput(slider('zoom'), '2.5');
    $('reset').click();
    expect(r.last.p).toEqual(DEFAULTS);
    expect(slider('zoom').value).toBe(String(DEFAULTS.zoom));
  });
});

describe('panel and main screen', () => {
  it('opens and closes the seed screen, keeping it out of reach while closed', () => {
    const panel = $('seeds');
    expect(panel.classList.contains('open')).toBe(false);
    expect(panel.hasAttribute('inert')).toBe(true); // closed in the page's own markup
    $('openSeeds').click();
    expect(panel.classList.contains('open')).toBe(true);
    expect(panel.getAttribute('aria-hidden')).toBe('false');
    expect(panel.inert).toBe(false);
    $('closeSeeds').click();
    expect(panel.classList.contains('open')).toBe(false);
    expect(panel.getAttribute('aria-hidden')).toBe('true');
    expect(panel.inert).toBe(true);
  });

  it('pauses and plays, updating the button label', () => {
    $('pause').click();
    expect(r.paused).toBe(true);
    expect($('pause').getAttribute('aria-label')).toBe('Play');
    $('pause').click();
    expect(r.paused).toBe(false);
    expect($('pause').getAttribute('aria-label')).toBe('Pause');
  });

  it('saves a PNG named after the seed code', () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    $('save').click();
    const a = click.mock.contexts[0] as HTMLAnchorElement;
    expect(a.download).toBe(`psychedelic-${encode(DEFAULTS)}.png`);
    expect(a.href).toMatch(/^data:image\/png/);
  });

  it('does not add the test hook without ?test', () => {
    expect((window as unknown as { __psy?: unknown }).__psy).toBeUndefined();
  });
});
