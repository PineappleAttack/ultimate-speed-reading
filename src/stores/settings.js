import { defineStore } from 'pinia';
import { reactive, watch, toRefs } from 'vue';
import { loadJson, saveJson, SETTINGS_KEY } from '@/core/storage.js';

export const DEFAULT_SETTINGS = {
  theme: 'auto', // auto | light | dark | sepia
  readerFont: 'serif', // serif | sans
  fontSize: 20,
  lineHeight: 1.7,
  columnWidth: 38,
  sound: true,
  dailyGoalMin: 15,
  language: 'de',
  photosensitivityAccepted: false,
  onboardingDone: false,
  persistGranted: false,
  planId: null,
  notifyWeekly: false,
  lastNotifyDay: null,
  lastExportAt: null,
  firstRunAt: null,
};

export const useSettingsStore = defineStore('settings', () => {
  const state = reactive(loadJson(SETTINGS_KEY, DEFAULT_SETTINGS));

  function apply() {
    const root = document.documentElement;
    if (state.theme === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', state.theme);
    root.style.setProperty('--reader-size', `${state.fontSize / 16}rem`);
    root.style.setProperty('--reader-leading', String(state.lineHeight));
    root.style.setProperty('--reader-measure', `${state.columnWidth}rem`);
    root.style.setProperty('--reader-font', state.readerFont === 'serif' ? 'var(--font-read)' : 'var(--font-ui)');
  }

  watch(state, () => { saveJson(SETTINGS_KEY, { ...state }); apply(); }, { deep: true });

  function reset() { Object.assign(state, structuredClone(DEFAULT_SETTINGS)); }
  function snapshot() { return { ...state }; }
  function restore(data) { Object.assign(state, { ...DEFAULT_SETTINGS, ...data }); }

  return { ...toRefs(state), state, apply, reset, snapshot, restore };
});
