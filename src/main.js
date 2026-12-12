import { createApp, watch } from 'vue';
import { createPinia } from 'pinia';
import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import '@fontsource/literata/latin-400.css';
import '@fontsource/literata/latin-400-italic.css';
import '@fontsource/literata/latin-600.css';
import './styles/main.scss';
import App from './App.vue';
import { router } from './router/index.js';
import { i18n } from './i18n/index.js';
import { useSettingsStore } from './stores/settings.js';
import { useProgressStore } from './stores/progress.js';
import { initRefreshRate } from './core/useRefreshRate.js';
import { notifyWeeklyTest } from './core/notify.js';
import { dayKey } from './stores/progress.js';

const app = createApp(App);
const pinia = createPinia();
app.use(pinia).use(router).use(i18n);

const settingsStore = useSettingsStore();
settingsStore.apply();
i18n.global.locale.value = settingsStore.language;
document.documentElement.lang = settingsStore.language;
watch(() => settingsStore.language, (lang) => {
  i18n.global.locale.value = lang;
  document.documentElement.lang = lang;
});
const progress = useProgressStore();
progress.load().then(() => {
  const settings = useSettingsStore();
  const today = dayKey(Date.now());
  const shown = notifyWeeklyTest({
    enabled: settings.notifyWeekly, due: progress.weeklyTestDue && progress.results.length > 0,
    lastDay: settings.lastNotifyDay, today,
    title: i18n.global.t('app.name'), body: i18n.global.t('notify.weekly'),
  });
  if (shown) settings.lastNotifyDay = today;
});
initRefreshRate();

app.mount('#app');
