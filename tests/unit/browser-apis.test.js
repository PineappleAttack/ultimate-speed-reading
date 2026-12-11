import { describe, it, expect, vi, afterEach } from 'vitest';
import { measureRefreshRate, initRefreshRate, getRefreshRate } from '@/core/useRefreshRate.js';
import { unlockAudio, beep } from '@/core/useAudio.js';
import { loadPool } from '@/core/content.js';
import { requestPersistence, removeKey, saveJson, loadJson } from '@/core/storage.js';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('refresh rate measurement', () => {
  it('measures 120 Hz from frame timestamps', async () => {
    let t = 0;
    vi.stubGlobal('requestAnimationFrame', (cb) => { t += 1000 / 120; setTimeout(() => cb(t), 0); });
    expect(await measureRefreshRate(10)).toBe(120);
    expect(await initRefreshRate()).toBe(120);
    expect(getRefreshRate()).toBe(120);
  });
  it('falls back to 60 Hz without rAF', async () => {
    vi.stubGlobal('requestAnimationFrame', undefined);
    expect(await measureRefreshRate()).toBe(60);
  });
});

describe('audio', () => {
  it('stays silent without Web Audio', () => {
    expect(() => beep()).not.toThrow();
  });
  it('creates the context on demand and plays a tone', () => {
    const osc = { frequency: {}, connect: vi.fn(() => ({ connect: vi.fn() })), start: vi.fn(), stop: vi.fn() };
    const gain = { gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn(() => ({})) };
    osc.connect = vi.fn(() => gain);
    class Ctx {
      constructor() { this.currentTime = 0; this.state = 'suspended'; this.destination = {}; this.resume = vi.fn(); }
      createOscillator() { return osc; }
      createGain() { return gain; }
    }
    vi.stubGlobal('AudioContext', Ctx);
    window.AudioContext = Ctx;
    expect(unlockAudio()).toBeInstanceOf(Ctx);
    expect(unlockAudio()).toBeInstanceOf(Ctx);
    beep(440, 50);
    expect(osc.start).toHaveBeenCalled();
    delete window.AudioContext;
  });
});

describe('content loading', () => {
  it('loads files listed in the index and caches them', async () => {
    const fetchMock = vi.fn(async (url) => ({
      ok: true,
      json: async () => (url.endsWith('index.json') ? { baseline: ['a.json'], wordlists: 'wordlists.json' } : { id: url }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const pool = await loadPool('baseline', 'xx');
    expect(pool).toHaveLength(1);
    await loadPool('baseline', 'xx');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await loadPool('wordlists', 'xx')).toEqual({ id: expect.stringContaining('wordlists.json') });
  });
  it('throws a readable error on failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false })));
    await expect(loadPool('baseline', 'yy')).rejects.toThrow();
  });
});

describe('storage helpers', () => {
  it('requests persistence and survives missing APIs', async () => {
    vi.stubGlobal('navigator', { storage: { persist: async () => true } });
    expect(await requestPersistence()).toBe(true);
    vi.stubGlobal('navigator', {});
    expect(await requestPersistence()).toBe(false);
    vi.stubGlobal('navigator', { storage: { persist: async () => { throw new Error('x'); } } });
    expect(await requestPersistence()).toBe(false);
  });
  it('falls back to memory when localStorage throws', () => {
    const real = window.localStorage;
    const boom = () => { throw new Error('blocked'); };
    Object.defineProperty(window, 'localStorage', { configurable: true, value: { getItem: boom, setItem: boom, removeItem: boom } });
    saveJson('mem', { a: 5 });
    expect(loadJson('mem', { a: 1 })).toEqual({ a: 5 });
    removeKey('mem');
    expect(loadJson('mem', { a: 1 })).toEqual({ a: 1 });
    Object.defineProperty(window, 'localStorage', { configurable: true, value: real });
  });
});
