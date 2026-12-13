import { ref, onMounted, onBeforeUnmount } from 'vue';

const FALLBACK = { accent: '#c2255c', ink: '#1d2433', inkSoft: '#4a5468', line: '#d9dfe8' };

/** Current theme colours, read from the CSS variables on the root element. */
export function readThemeColors(el = document.documentElement) {
  const style = getComputedStyle(el);
  const get = (name, fallback) => style.getPropertyValue(name).trim() || fallback;
  return {
    accent: get('--c-accent', FALLBACK.accent),
    ink: get('--c-ink', FALLBACK.ink),
    inkSoft: get('--c-ink-soft', FALLBACK.inkSoft),
    line: get('--c-control', FALLBACK.line),
  };
}

/** Chart.js text and grid colours for the current theme (Chart.js defaults are grey and fail contrast in dark mode). */
export function chartScale(colors, { grid = true } = {}) {
  return {
    ticks: { color: colors.inkSoft },
    grid: grid ? { color: `${colors.line}55` } : { display: false },
    border: { color: colors.line },
  };
}

/**
 * Reactive theme colours for canvas charts. They update when the theme is changed in the settings
 * or when the device switches between light and dark.
 */
export function useThemeColors() {
  const colors = ref(readThemeColors());
  const update = () => { colors.value = readThemeColors(); };
  let observer = null;
  let media = null;
  onMounted(() => {
    update();
    observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    media = window.matchMedia?.('(prefers-color-scheme: dark)') ?? null;
    media?.addEventListener?.('change', update);
  });
  onBeforeUnmount(() => {
    observer?.disconnect();
    media?.removeEventListener?.('change', update);
  });
  return colors;
}
