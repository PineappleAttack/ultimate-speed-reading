import { createApp } from 'vue';
import { createPinia } from 'pinia';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import '@fontsource/literata/400.css';
import '@fontsource/literata/400-italic.css';
import '@fontsource/literata/600.css';
import './styles/main.scss';
import App from './App.vue';
import { router } from './router/index.js';
import { i18n } from './i18n/index.js';
import { useSettingsStore } from './stores/settings.js';
import { useProgressStore } from './stores/progress.js';
import { initRefreshRate } from './core/useRefreshRate.js';

const app = createApp(App);
const pinia = createPinia();
app.use(pinia).use(router).use(i18n);

useSettingsStore().apply();
useProgressStore().load();
initRefreshRate();

app.mount('#app');
