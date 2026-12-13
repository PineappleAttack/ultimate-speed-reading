import { defineStore } from 'pinia';
import { reactive, watch, toRefs } from 'vue';
import { setMasterVolume } from '@/core/useAudio.js';
import { THEMES, READER_FONTS, THEME_PAPER, resolveTheme, readerFontStack, clampSpacing } from '@/core/theme.js';
import { loadJson, saveJson, SETTINGS_KEY } from '@/core/storage.js';

export const DEFAULT_SETTINGS = {
  theme: 'auto', // auto | light | dark | sepia | contrast
  readerFont: 'serif', // serif | sans | dyslexic | system
  fontSize: 20,
  lineHeight: 1.7,
  letterSpacing: 0, // em, extra space between letters in reading text
  wordSpacing: 0, // em, extra space between words in reading text
  columnWidth: 38,
  sound: true,
  volume: 0.6,
  eyeCueSound: false, // soft tones in the eye comfort breaks (also needs `sound`)
  eyeCueHaptic: false, // short vibration pulses in the eye comfort breaks, where supported
  motion: 'auto', // auto | reduce
  eyeSpeed: 'normal', // slow | normal | fast: pace of eye exercises with motion or timing
  dailyGoalMin: 15,
  language: 'de',
  photosensitivityAccepted: false,
  onboardingDone: false,
  persistGranted: false,
  planId: null,
  favorites: [], // exercise ids pinned to the top of their category
  notifyWeekly: false,
  lastNotifyDay: null,
  dailyReminder: false, // in-app prompt when today's goal is still open
  reminderTime: '18:00',
  notifyDaily: false, // optional browser notification for the same reminder
  lastDailyNotifyDay: null,
  lastExportAt: null,
  firstRunAt: null,
  // Lesehelfer (reading helper)
  helperMode: 'rsvp', // plain | rsvp | chunks | pacer | highlight | column
  helperWpm: { plain: 250, rsvp: 250, chunks: 300, pacer: 250, highlight: 250, column: 250 },
  helperChunk: 3, // words per chunk in chunk mode (2 to 4)
  helperHighlight: 2, // words highlighted at once (1 to 3)
  helperRamp: true, // start 20 % slower and reach the target within 30 s
  helperBreakMin: 20, // break reminder in minutes, 0 = off
  helperNoteSeen: false,
};

// First run: use the browser language when it is English, otherwise German.
export function detectLanguage(nav = typeof navigator === 'undefined' ? null : navigator) {
  const list = nav?.languages?.length ? nav.languages : [nav?.language];
  const first = String(list[0] || '').toLowerCase();
  return first.startsWith('en') ? 'en' : 'de';
}

/**
 * Keep only stored values that have the same type as the default (null defaults accept anything).
 * Protects against a hand-edited or damaged localStorage value, e.g. a string for `fontSize`.
 */
const ENUMS = {
  theme: THEMES,
  readerFont: READER_FONTS,
  motion: ['auto', 'reduce'],
  eyeSpeed: ['slow', 'normal', 'fast'],
  language: ['de', 'en'],
  helperMode: ['plain', 'rsvp', 'chunks', 'pacer', 'highlight', 'column'],
};

export function sanitizeSettings(stored, defaults = DEFAULT_SETTINGS) {
  const out = { ...stored };
  for (const [k, allowed] of Object.entries(ENUMS)) if (k in defaults && !allowed.includes(out[k])) out[k] = defaults[k];
  for (const [k, d] of Object.entries(defaults)) {
    const v = out[k];
    const same = d === null || (Array.isArray(d) ? Array.isArray(v) && v.every((x) => typeof x === 'string') : typeof v === typeof d && (typeof d !== 'number' || Number.isFinite(v)) && (typeof d !== 'object' || (v !== null && !Array.isArray(v))));
    if (!same) out[k] = structuredClone(d);
  }
  return out;
}

export const useSettingsStore = defineStore('settings', () => {
  const state = reactive(sanitizeSettings(loadJson(SETTINGS_KEY, { ...DEFAULT_SETTINGS, language: detectLanguage() })));

  function apply() {
    const root = document.documentElement;
    if (state.theme === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', state.theme);
    if (state.motion === 'reduce') root.setAttribute('data-motion', 'reduce');
    else root.removeAttribute('data-motion');
    setMasterVolume(state.volume);
    root.style.setProperty('--reader-size', `${state.fontSize / 16}rem`);
    root.style.setProperty('--reader-leading', String(state.lineHeight));
    root.style.setProperty('--reader-measure', `${state.columnWidth}rem`);
    root.style.setProperty('--reader-font', readerFontStack(state.readerFont));
    root.style.setProperty('--reader-tracking', `${clampSpacing('letterSpacing', state.letterSpacing)}em`);
    root.style.setProperty('--reader-word-gap', `${clampSpacing('wordSpacing', state.wordSpacing)}em`);
    applyBrowserColor();
  }

  /** Tell the browser UI (address bar on phones) the paper colour of the theme that is shown. */
  function applyBrowserColor() {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    const prefersDark = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)')?.matches;
    meta.setAttribute('content', THEME_PAPER[resolveTheme(state.theme, prefersDark)]);
  }
  if (typeof window !== 'undefined') window.matchMedia?.('(prefers-color-scheme: dark)')?.addEventListener?.('change', applyBrowserColor);

  watch(state, () => { saveJson(SETTINGS_KEY, { ...state }); apply(); }, { deep: true });

  function isFavorite(id) { return state.favorites.includes(id); }
  function toggleFavorite(id) {
    state.favorites = isFavorite(id) ? state.favorites.filter((x) => x !== id) : [...state.favorites, id];
  }

  function reset() { Object.assign(state, structuredClone(DEFAULT_SETTINGS)); }
  function snapshot() { return { ...state }; }
  function restore(data) { Object.assign(state, { ...DEFAULT_SETTINGS, ...data }); }

  return { ...toRefs(state), state, isFavorite, toggleFavorite, apply, reset, snapshot, restore };
});
