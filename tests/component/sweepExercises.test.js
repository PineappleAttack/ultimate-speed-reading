import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { i18n } from '@/i18n/index.js';
import LineReturn from '@/exercises/eye/LineReturn.vue';
import JumpTargets from '@/exercises/eye/JumpTargets.vue';
import { buildReturnTrials, buildJumpTargets } from '@/engines/SweepEngine.js';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const mk = (comp, params, seed = 3) => mount(comp, { props: { params, seed }, global: { plugins: [i18n] }, attachTo: document.body });

describe('LineReturn (E20)', () => {
  const params = { trials: 3, lines: 4, widthPct: 80, showMs: 500 };

  it('shows the dot, then the code, then the hidden choices, and scores the answers', async () => {
    const { trials } = buildReturnTrials(3, { trials: 3, lines: 4 });
    const w = mk(LineReturn, params);
    expect(w.find('.lr__dot').exists()).toBe(true);
    expect(w.find('.lr__code').exists()).toBe(false);
    // Choices are hidden and disabled while the code can still be seen.
    expect(w.findAll('.lr__opt').every((b) => b.text() === '···' && b.element.disabled)).toBe(true);

    vi.advanceTimersByTime(trials[0].waitMs);
    await nextTick();
    expect(w.find('.lr__code').text()).toBe(trials[0].code);
    expect(w.find('.lr__dot').exists()).toBe(false);

    vi.advanceTimersByTime(500);
    await nextTick();
    expect(w.find('.lr__code').exists()).toBe(false);
    const opts = w.findAll('.lr__opt');
    expect(opts.map((b) => b.text())).toEqual(trials[0].options);
    await opts[trials[0].options.indexOf(trials[0].code)].trigger('click');

    // Second trial answered wrong with the keyboard, third right.
    vi.advanceTimersByTime(trials[1].waitMs + 500);
    await nextTick();
    const wrong = trials[1].options.findIndex((o) => o !== trials[1].code);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: String(wrong + 1) }));
    vi.advanceTimersByTime(trials[2].waitMs + 500);
    await nextTick();
    await w.findAll('.lr__opt')[trials[2].options.indexOf(trials[2].code)].trigger('click');

    const [res] = w.emitted('finished')[0];
    expect(res).toMatchObject({ correct: 2, trials: 3, widthPct: 80, showMs: 500 });
    expect(res.accuracy).toBeCloseTo(2 / 3);
    w.unmount();
  });

  it('ignores answers before the choices are open and while paused', async () => {
    const { trials } = buildReturnTrials(3, { trials: 3, lines: 4 });
    const w = mk(LineReturn, params);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
    expect(w.emitted('progress')).toBeUndefined();
    vi.advanceTimersByTime(trials[0].waitMs + 500);
    await w.setProps({ paused: true });
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
    expect(w.emitted('progress')).toBeUndefined();
    await w.setProps({ paused: false });
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
    expect(w.emitted('progress')).toHaveLength(1);
    w.unmount();
  });
});

describe('JumpTargets (E21)', () => {
  const params = { targets: 3, sizePx: 40, limitMs: 1000 };

  function stageAt(w) {
    const el = w.find('.jt__stage').element;
    el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 500, right: 1000, bottom: 500 });
    return w.find('.jt__stage');
  }

  it('counts taps on the target as hits, taps beside it and timeouts as misses', async () => {
    const pts = buildJumpTargets(3, { targets: 3 });
    const w = mk(JumpTargets, params);
    const stage = stageAt(w);
    expect(w.find('.jt__target').exists()).toBe(false);
    vi.advanceTimersByTime(800);
    await nextTick();
    expect(w.find('.jt__target').exists()).toBe(true);

    vi.advanceTimersByTime(300);
    await stage.trigger('pointerdown', { clientX: pts[0].x * 1000 + 3, clientY: pts[0].y * 500 + 4 });
    expect(w.find('.jt__target').exists()).toBe(false);

    vi.advanceTimersByTime(400);
    await nextTick();
    await stage.trigger('pointerdown', { clientX: pts[1].x * 1000 + 100, clientY: pts[1].y * 500 });

    vi.advanceTimersByTime(400 + 1000);
    await nextTick();
    const [res] = w.emitted('finished')[0];
    expect(res).toMatchObject({ hits: 1, total: 3, sizePx: 40, limitMs: 1000 });
    expect(res.accuracy).toBeCloseTo(1 / 3);
    expect(res.precision).toBeCloseTo(1 - 5 / 24);
    expect(w.emitted('progress')).toHaveLength(3);
    w.unmount();
  });

  it('lets keyboard users hit the target with Enter, and pauses the clock', async () => {
    const w = mk(JumpTargets, { ...params, targets: 1 });
    stageAt(w);
    vi.advanceTimersByTime(800);
    await nextTick();
    await w.setProps({ paused: true });
    vi.advanceTimersByTime(5000);
    await w.find('.jt__target').trigger('click', { detail: 0 });
    expect(w.emitted('finished')).toBeUndefined();
    await w.find('.jt__target').trigger('click', { detail: 1 });
    await w.setProps({ paused: false });
    await w.find('.jt__target').trigger('click', { detail: 1 });
    expect(w.emitted('finished')).toBeUndefined();
    await w.find('.jt__target').trigger('click', { detail: 0 });
    expect(w.emitted('finished')[0][0]).toMatchObject({ hits: 1, total: 1, precision: 1 });
    w.unmount();
  });
});
