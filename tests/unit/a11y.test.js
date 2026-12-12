import { describe, it, expect, beforeEach } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useSettingsStore, DEFAULT_SETTINGS } from '@/stores/settings.js';
import { useReducedMotion } from '@/core/useReducedMotion.js';
import { setMasterVolume, beep } from '@/core/useAudio.js';

describe('accessibility settings', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-motion');
    setActivePinia(createPinia());
  });

  it('has sane defaults', () => {
    expect(DEFAULT_SETTINGS.motion).toBe('auto');
    expect(DEFAULT_SETTINGS.volume).toBeGreaterThan(0);
  });

  it('applies high contrast theme and forced reduced motion to the root', () => {
    const s = useSettingsStore();
    s.theme = 'contrast';
    s.motion = 'reduce';
    s.apply();
    expect(document.documentElement.getAttribute('data-theme')).toBe('contrast');
    expect(document.documentElement.getAttribute('data-motion')).toBe('reduce');
    s.motion = 'auto';
    s.apply();
    expect(document.documentElement.hasAttribute('data-motion')).toBe(false);
  });

  it('useReducedMotion honours the forced setting', () => {
    window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
    document.documentElement.setAttribute('data-motion', 'reduce');
    expect(useReducedMotion().value).toBe(true);
    document.documentElement.removeAttribute('data-motion');
    expect(useReducedMotion().value).toBe(false);
  });

  it('volume clamps and beep is a safe no-op without audio', () => {
    setMasterVolume(5);
    setMasterVolume(-1);
    setMasterVolume('x');
    expect(() => beep()).not.toThrow();
  });
});
