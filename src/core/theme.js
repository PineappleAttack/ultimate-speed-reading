/**
 * Theme and reading-typography helpers: pure functions, so settings and tests share one source of truth.
 * Colour values for the themes themselves live in `src/styles/_themes.scss`.
 */

export const THEMES = ['auto', 'light', 'dark', 'sepia', 'contrast'];

/** Paper colour per resolved theme. Also used for the browser UI colour; keep in sync with `public/theme-init.js`. */
export const THEME_PAPER = {
  light: '#f5f7fa',
  dark: '#121620',
  sepia: '#f1e8d4',
  contrast: '#ffffff',
};

/** Theme that is actually shown: `auto` follows the device setting. */
export function resolveTheme(theme, prefersDark) {
  if (theme === 'auto' || !THEMES.includes(theme)) return prefersDark ? 'dark' : 'light';
  return theme;
}

export const READER_FONTS = ['serif', 'sans', 'dyslexic', 'system'];

/** CSS font stacks for the reading text. The dyslexia-friendly faces fall back to local fonts while loading or when missing. */
const FONT_STACKS = {
  serif: 'var(--font-read)',
  sans: 'var(--font-ui)',
  dyslexic: "'OpenDyslexic', 'Atkinson Hyperlegible', 'Comic Sans MS', 'Trebuchet MS', sans-serif",
  system: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
};

export function readerFontStack(key) {
  return FONT_STACKS[key] ?? FONT_STACKS.serif;
}

export const SPACING_LIMITS = {
  letterSpacing: { min: 0, max: 0.2, step: 0.01 }, // em
  wordSpacing: { min: 0, max: 0.6, step: 0.05 }, // em
};

/** Clamp a spacing value into its range, falling back to 0 for anything that is not a number. */
export function clampSpacing(kind, value) {
  const { min, max } = SPACING_LIMITS[kind];
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

/** Relative luminance of a `#rrggbb` colour (WCAG 2.x). */
export function luminance(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** WCAG contrast ratio between two `#rrggbb` colours, from 1 to 21. */
export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
