// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { DEFAULTS, decode, encode } from '../../src/params';
import { $, FakeRenderer, loadApp, press, setInput } from './harness';

vi.mock('../../src/renderer', async () => ({ Renderer: (await import('./harness')).FakeRenderer }));

const SHARED = 'v2-4242-1-k-6-100-150-70-8-50-55-80-20-40';
let r: FakeRenderer;
beforeAll(async () => { vi.useFakeTimers(); r = await loadApp({ hash: SHARED, search: '?test' }); });
afterEach(() => { vi.runOnlyPendingTimers(); });

describe('shared links', () => {
  it('opens the pattern in the address', () => {
    expect(r.initial).toEqual(decode(SHARED));
    expect($<HTMLInputElement>('code').value).toBe(SHARED);
  });

  it('updates the address only after slider changes settle', () => {
    const replace = vi.spyOn(history, 'replaceState');
    const geo = $<HTMLInputElement>('s-geo');
    for (const v of ['0.1', '0.2', '0.3', '0.4', '0.5']) setInput(geo, v);
    expect(replace).not.toHaveBeenCalled();
    vi.advanceTimersByTime(299);
    expect(replace).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(replace).toHaveBeenCalledTimes(1);
    expect(location.hash).toBe(`#${encode({ ...decode(SHARED)!, geo: 0.5 })}`);
  });

  it('follows the address when the hash changes', () => {
    history.replaceState(null, '', `#${encode(DEFAULTS)}`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(r.last.p).toEqual(DEFAULTS);
  });

  it('ignores an invalid hash', () => {
    const before = r.sets.length;
    history.replaceState(null, '', '#nonsense');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(r.sets.length).toBe(before);
  });

  it('keeps working when the browser refuses to change the address', () => {
    vi.spyOn(history, 'replaceState').mockImplementation(() => { throw new Error('SecurityError'); });
    setInput($<HTMLInputElement>('s-warp'), '1.1');
    expect(() => vi.advanceTimersByTime(300)).not.toThrow();
    expect($<HTMLInputElement>('code').value).toContain('-110-');
  });
});

describe('keyboard shortcuts', () => {
  it('R randomizes, but not while held down or with a modifier key', () => {
    r.scored = [];
    press('r');
    expect(r.scored.length).toBe(1);
    press('r', { repeat: true });
    press('r', { ctrlKey: true });
    press('R', { metaKey: true });
    expect(r.scored.length).toBe(1);
  });

  it('ignores shortcuts while typing in a field', () => {
    r.scored = [];
    press('r', {}, $('seedNum'));
    press('s', {}, $('code'));
    expect(r.scored.length).toBe(0);
    expect($('seeds').classList.contains('open')).toBe(false);
  });

  it('Space pauses, S toggles the seed screen, Escape closes it, H hides the controls', () => {
    const e = press(' ');
    expect(e.defaultPrevented).toBe(true);
    expect(r.paused).toBe(true);
    press(' ');
    expect(r.paused).toBe(false);

    press('s');
    expect($('seeds').classList.contains('open')).toBe(true);
    press('Escape');
    expect($('seeds').classList.contains('open')).toBe(false);

    press('h');
    expect(document.body.classList.contains('ui-hidden')).toBe(true);
    press('h');
    expect(document.body.classList.contains('ui-hidden')).toBe(false);
  });
});

describe('keyboard on focused controls', () => {
  it('leaves Space and Enter to a focused button, so they press it instead of pausing', () => {
    const radio = $<HTMLButtonElement>('mirrorQuad');
    radio.focus();
    for (const key of [' ', 'Enter']) {
      const e = press(key, {}, radio);
      expect(e.defaultPrevented).toBe(false);
      expect(r.paused).toBe(false);
    }
    radio.blur();
  });

  it('still takes letter shortcuts while a button has focus', () => {
    r.scored = [];
    const btn = $<HTMLButtonElement>('randomize');
    btn.focus();
    press('r', {}, btn);
    expect(r.scored.length).toBe(1);
    btn.blur();
  });
});

describe('test hook', () => {
  type Hook = { load: (c: string) => boolean; code: () => string; random: () => string };
  const hook = () => (window as unknown as { __psy: Hook }).__psy;

  it('is added with ?test and loads codes instantly', () => {
    expect(hook().load(SHARED)).toBe(true);
    expect(r.last).toEqual({ p: decode(SHARED), instant: true });
    expect(hook().code()).toBe(SHARED);
    expect(hook().load('bad')).toBe(false);
  });
});
