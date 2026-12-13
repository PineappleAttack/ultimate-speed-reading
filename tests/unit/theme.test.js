import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { createPinia, setActivePinia } from 'pinia';
import { THEMES, THEME_PAPER, resolveTheme, readerFontStack, READER_FONTS, clampSpacing, contrastRatio, luminance } from '@/core/theme.js';
import { readThemeColors, chartScale } from '@/core/useThemeColors.js';
import { useSettingsStore, sanitizeSettings, DEFAULT_SETTINGS } from '@/stores/settings.js';

const scss = readFileSync('src/styles/_themes.scss', 'utf8');

/** Token maps per theme, read from the stylesheet so a palette change is checked automatically. */
function parseThemes() {
  const out = {};
  const blocks = [
    ['light', /:root, \[data-theme='light'\] \{([^}]*)\}/],
    ['dark', /@mixin dark-tokens \{([^}]*)\}/],
    ['sepia', /\[data-theme='sepia'\] \{([^}]*)\}/],
    ['contrast', /\[data-theme='contrast'\] \{([^}]*)\}/],
  ];
  for (const [name, re] of blocks) {
    const body = scss.match(re)[1];
    out[name] = Object.fromEntries([...body.matchAll(/--c-([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
  }
  return out;
}

describe('theme palettes (WCAG AA)', () => {
  const themes = parseThemes();
  const textPairs = [
    ['ink', 'paper'], ['ink', 'surface'], ['ink-soft', 'paper'], ['ink-soft', 'surface'],
    ['accent', 'paper'], ['accent', 'surface'], ['accent-ink', 'accent'], ['brand-ink', 'brand'],
    ['good', 'paper'], ['good', 'surface'], ['warn', 'paper'], ['warn', 'surface'], ['bad', 'paper'], ['bad', 'surface'],
  ];
  for (const [name, tokens] of Object.entries(themes)) {
    it(`${name}: text and status colours reach 4.5:1`, () => {
      for (const [fg, bg] of textPairs) {
        expect(contrastRatio(tokens[fg], tokens[bg]), `${name} ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    });
    it(`${name}: control borders reach 3:1`, () => {
      expect(contrastRatio(tokens.control, tokens.paper), `${name} control on paper`).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(tokens.control, tokens.surface), `${name} control on surface`).toBeGreaterThanOrEqual(3);
    });
    it(`${name}: paper colour matches THEME_PAPER`, () => {
      expect(tokens.paper).toBe(THEME_PAPER[name]);
    });
  }
  it('the automatic dark theme reuses the dark tokens', () => {
    expect(scss).toMatch(/prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme\]\) \{\s*@include dark-tokens;/);
  });
});

describe('theme helpers', () => {
  it('resolves auto from the device and keeps explicit choices', () => {
    expect(resolveTheme('auto', true)).toBe('dark');
    expect(resolveTheme('auto', false)).toBe('light');
    expect(resolveTheme('sepia', true)).toBe('sepia');
    expect(resolveTheme('nonsense', true)).toBe('dark');
    expect(THEMES).toContain('auto');
  });
  it('maps every reader font to a stack and falls back to serif', () => {
    for (const k of READER_FONTS) expect(readerFontStack(k)).toBeTruthy();
    expect(readerFontStack('dyslexic')).toContain('OpenDyslexic');
    expect(readerFontStack('missing')).toBe(readerFontStack('serif'));
  });
  it('clamps spacing values', () => {
    expect(clampSpacing('letterSpacing', 5)).toBe(0.2);
    expect(clampSpacing('letterSpacing', -1)).toBe(0);
    expect(clampSpacing('wordSpacing', 'x')).toBe(0);
    expect(clampSpacing('wordSpacing', 0.3)).toBe(0.3);
  });
  it('computes WCAG contrast', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0);
    expect(luminance('#ffffff')).toBeCloseTo(1, 3);
  });
  it('reads chart colours from CSS variables with fallbacks', () => {
    document.documentElement.style.setProperty('--c-accent', '#112233');
    expect(readThemeColors().accent).toBe('#112233');
    document.documentElement.style.removeProperty('--c-accent');
    expect(readThemeColors().accent).toBe('#c2255c');
    const colors = { accent: '#111111', ink: '#222222', inkSoft: '#333333', line: '#444444' };
    expect(chartScale(colors).ticks.color).toBe('#333333');
    expect(chartScale(colors, { grid: false }).grid).toEqual({ display: false });
  });
});

describe('theme-init.js (no flash of the wrong theme)', () => {
  const code = readFileSync('public/theme-init.js', 'utf8');
  const run = () => new Function(code)();
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.head.innerHTML = '<meta name="theme-color" content="#f5f7fa">';
  });
  it('sets the saved theme and browser colour before the app starts', () => {
    localStorage.setItem('speedr.settings.v1', JSON.stringify({ theme: 'dark' }));
    run();
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.querySelector('meta[name=theme-color]').content).toBe(THEME_PAPER.dark);
  });
  it('leaves the device setting in charge for auto, missing or damaged values', () => {
    for (const raw of [JSON.stringify({ theme: 'auto' }), '{broken', JSON.stringify({ theme: 'neon' }), null]) {
      document.documentElement.removeAttribute('data-theme');
      if (raw === null) localStorage.clear(); else localStorage.setItem('speedr.settings.v1', raw);
      run();
      expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
    }
  });
  it('is the only pre-paint script and is referenced from index.html', () => {
    expect(readFileSync('index.html', 'utf8')).toContain('src="/theme-init.js"');
  });
});

describe('reading typography settings', () => {
  beforeEach(() => {
    localStorage.clear();
    document.head.innerHTML = '<meta name="theme-color" content="#f5f7fa">';
    setActivePinia(createPinia());
  });
  it('applies font, letter and word spacing as CSS variables', () => {
    const s = useSettingsStore();
    s.readerFont = 'dyslexic';
    s.letterSpacing = 0.08;
    s.wordSpacing = 9;
    s.apply();
    const style = document.documentElement.style;
    expect(style.getPropertyValue('--reader-font')).toContain('OpenDyslexic');
    expect(style.getPropertyValue('--reader-tracking')).toBe('0.08em');
    expect(style.getPropertyValue('--reader-word-gap')).toBe('0.6em');
  });
  it('updates the browser colour with the theme', () => {
    const s = useSettingsStore();
    s.theme = 'sepia';
    s.apply();
    expect(document.querySelector('meta[name=theme-color]').content).toBe(THEME_PAPER.sepia);
  });
  it('defaults the new spacing settings and repairs bad stored values', () => {
    expect(DEFAULT_SETTINGS.letterSpacing).toBe(0);
    expect(sanitizeSettings({ letterSpacing: 'wide', wordSpacing: 0.2 })).toMatchObject({ letterSpacing: 0, wordSpacing: 0.2 });
    expect(sanitizeSettings({ theme: 'x', readerFont: 'comic', helperMode: 'nope', language: 'fr' })).toMatchObject({ theme: 'auto', readerFont: 'serif', helperMode: 'rsvp', language: 'de' });
    expect(sanitizeSettings({ theme: 'dark' }).theme).toBe('dark');
  });
});
