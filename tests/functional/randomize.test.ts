// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { decode, sanitize } from '../../src/params';
import { $, FakeRenderer, loadApp } from './harness';

vi.mock('../../src/renderer', async () => ({ Renderer: (await import('./harness')).FakeRenderer }));

let r: FakeRenderer;
beforeAll(async () => { r = await loadApp(); });
beforeEach(() => { r.scored = []; r.scoreFn = () => 1; });

describe('Randomize', () => {
  it('starts on a random valid pattern when the address has no code', () => {
    expect(sanitize(r.initial)).toEqual(r.initial);
    expect(decode($<HTMLInputElement>('code').value)).toEqual(r.initial);
  });

  it('applies the first candidate that passes the quality check', () => {
    r.scoreFn = (_p, i) => (i < 3 ? -1 : 0.4);
    $('randomize').click();
    expect(r.scored).toHaveLength(4);
    expect(r.last.p).toEqual(r.scored[3]);
    expect(r.last.instant).toBe(false); // crossfades
  });

  it('tries at most 12 candidates and then keeps the best one', () => {
    r.scoreFn = (_p, i) => (i === 7 ? -0.2 : -1);
    $('randomize').click();
    expect(r.scored).toHaveLength(12);
    expect(r.last.p).toEqual(r.scored[7]);
  });

  it('gives a new pattern on each press', () => {
    $('randomize').click();
    const a = $<HTMLInputElement>('code').value;
    $('randomize').click();
    expect($<HTMLInputElement>('code').value).not.toBe(a);
  });

  it('works from the seed screen button too', () => {
    $('panelRandom').click();
    expect(r.scored).toHaveLength(1);
  });
});
