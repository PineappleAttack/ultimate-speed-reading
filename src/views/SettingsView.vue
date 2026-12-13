<script setup>
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseCard from '@/components/common/BaseCard.vue';
import BaseButton from '@/components/common/BaseButton.vue';
import BaseToggle from '@/components/common/BaseToggle.vue';
import { EYE_SPEED_KEYS } from '@/core/eyeSpeed.js';
import { useSettingsStore } from '@/stores/settings.js';
import { useProgressStore } from '@/stores/progress.js';
import { useHelperStore } from '@/stores/helper.js';
import { MODES } from '@/core/helper/readerModel.js';
import { validateImport } from '@/core/storage.js';
import { downloadJson } from '@/core/exportFile.js';
import { notificationsSupported, requestNotifications } from '@/core/notify.js';

const s = useSettingsStore();
const progress = useProgressStore();
const helper = useHelperStore();
const includeTexts = ref(false);
const textsDeleted = ref(false);
const importPreview = ref(null);
const importData = ref(null);
const importError = ref('');
const importDone = ref(false);
const { t } = useI18n();
const confirmWipe = ref(false);

// Settings is one long page, so offer jump chips. Buttons, not #links: the hash belongs to the router.
const JUMPS = [
  { id: 'sec-display', key: 'settings.display' },
  { id: 'sec-training', key: 'settings.training' },
  { id: 'sec-helper', key: 'settings.jumpHelper' },
  { id: 'sec-data', key: 'settings.data' },
];
function jump(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const calm = document.documentElement.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  el.querySelector('h2')?.setAttribute('tabindex', '-1');
  el.querySelector('h2')?.focus({ preventScroll: true });
}

async function doExport() {
  if (!helper.loaded) await helper.load();
  const data = await progress.exportData();
  if (includeTexts.value) data.texts = await helper.exportTexts();
  downloadJson(data);
}

async function pickFile(e) {
  importPreview.value = null; importError.value = ''; importDone.value = false;
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const json = JSON.parse(await file.text());
    const v = validateImport(json);
    if (!v.ok) { importError.value = v.error; return; }
    importData.value = json; importPreview.value = v.preview;
  } catch {
    importError.value = t('settings.invalidJson');
  }
}
async function confirmImport() {
  try {
    await progress.importData(importData.value);
    if (importData.value.texts?.length) { if (!helper.loaded) await helper.load(); await helper.importTexts(importData.value.texts); }
    importPreview.value = null;
    importDone.value = true;
  } catch {
    importError.value = t('settings.importFailed');
  }
}
const notifySupported = notificationsSupported();
async function toggleNotify(on) {
  s.notifyWeekly = on && (await requestNotifications());
}
async function toggleNotifyDaily(on) {
  s.notifyDaily = on && (await requestNotifications());
}

async function wipe() {
  await progress.wipe(); await helper.clearAll(); s.reset(); confirmWipe.value = false;
}
async function deleteTexts() {
  await helper.clearAll(); textsDeleted.value = true;
}
</script>

<template>
  <main class="page stack">
    <h1>{{ $t('settings.title') }}</h1>
    <nav class="jump row" :aria-label="$t('settings.jumpLabel')">
      <button v-for="j in JUMPS" :key="j.id" type="button" class="chip" @click="jump(j.id)">{{ $t(j.key) }}</button>
    </nav>
    <BaseCard id="sec-display" class="stack">
      <h2>{{ $t('settings.display') }}</h2>
      <label class="field">{{ $t('settings.language') }}
        <select v-model="s.language">
          <option value="de">Deutsch</option>
          <option value="en">English</option>
        </select>
      </label>
      <p class="muted">{{ $t('settings.languageNote') }}</p>
      <label class="field">{{ $t('settings.theme') }}
        <select v-model="s.theme">
          <option value="auto">{{ $t('settings.themeAuto') }}</option>
          <option value="light">{{ $t('settings.themeLight') }}</option>
          <option value="dark">{{ $t('settings.themeDark') }}</option>
          <option value="sepia">{{ $t('settings.themeSepia') }}</option>
          <option value="contrast">{{ $t('settings.themeContrast') }}</option>
        </select>
      </label>
      <label class="field">{{ $t('settings.motion') }}
        <select v-model="s.motion">
          <option value="auto">{{ $t('settings.motionAuto') }}</option>
          <option value="reduce">{{ $t('settings.motionReduce') }}</option>
        </select>
      </label>
      <p class="muted">{{ $t('settings.motionNote') }}</p>
      <label class="field">{{ $t('settings.eyeSpeed') }}
        <select v-model="s.eyeSpeed">
          <option v-for="k in EYE_SPEED_KEYS" :key="k" :value="k">{{ $t(`eyeSpeed.${k}`) }}</option>
        </select>
      </label>
      <p class="muted">{{ $t('eyeSpeed.settingsNote') }}</p>
      <label class="field">{{ $t('settings.font') }}
        <select v-model="s.readerFont">
          <option value="serif">{{ $t('settings.fontSerif') }}</option>
          <option value="sans">{{ $t('settings.fontSans') }}</option>
        </select>
      </label>
      <label class="field">{{ $t('settings.fontSize') }}: {{ s.fontSize }} px
        <input v-model.number="s.fontSize" type="range" min="14" max="32" step="1">
      </label>
      <label class="field">{{ $t('settings.lineHeight') }}: {{ s.lineHeight }}
        <input v-model.number="s.lineHeight" type="range" min="1.3" max="2.2" step="0.1">
      </label>
      <label class="field">{{ $t('settings.columnWidth') }}: {{ s.columnWidth }} rem
        <input v-model.number="s.columnWidth" type="range" min="20" max="60" step="2">
      </label>
      <div class="preview reading-text" :lang="s.language"><p>{{ $t('settings.preview') }}</p></div>
    </BaseCard>
    <BaseCard id="sec-training" class="stack">
      <h2>{{ $t('settings.training') }}</h2>
      <BaseToggle v-model="s.sound" :label="$t('settings.sound')" />
      <label v-if="s.sound" class="field">{{ $t('settings.volume') }}: {{ Math.round(s.volume * 100) }} %
        <input v-model.number="s.volume" type="range" min="0.1" max="1" step="0.1">
      </label>
      <BaseToggle v-model="s.photosensitivityAccepted" :label="$t('settings.photosensitivity')" />
      <template v-if="notifySupported">
        <BaseToggle :model-value="s.notifyWeekly" :label="$t('settings.notify')" @update:model-value="toggleNotify" />
        <p class="muted">{{ $t('settings.notifyNote') }}</p>
      </template>
      <label class="field">{{ $t('settings.dailyGoal') }}: {{ s.dailyGoalMin }} min
        <input v-model.number="s.dailyGoalMin" type="range" min="5" max="60" step="5">
      </label>
      <BaseToggle v-model="s.dailyReminder" :label="$t('settings.dailyReminder')" />
      <template v-if="s.dailyReminder">
        <label class="field">{{ $t('settings.reminderTime') }}
          <input v-model="s.reminderTime" type="time" required>
        </label>
        <BaseToggle v-if="notifySupported" :model-value="s.notifyDaily" :label="$t('settings.notifyDaily')" @update:model-value="toggleNotifyDaily" />
        <p class="muted">{{ $t('settings.dailyReminderNote') }}</p>
      </template>
      <p class="muted">{{ $t('settings.a11yLinks') }}</p>
    </BaseCard>
    <BaseCard id="sec-helper" class="stack">
      <h2>{{ $t('helper.settings.title') }}</h2>
      <label class="field">{{ $t('helper.settings.mode') }}
        <select v-model="s.helperMode">
          <option v-for="m in MODES" :key="m" :value="m">{{ $t(`helper.mode.${m}`) }}</option>
        </select>
      </label>
      <BaseToggle v-model="s.helperRamp" :label="$t('helper.settings.ramp')" />
      <label class="field">{{ s.helperBreakMin ? $t('helper.settings.breakMin', { n: s.helperBreakMin }) : $t('helper.settings.breakOff') }}
        <input v-model.number="s.helperBreakMin" type="range" min="0" max="60" step="5">
      </label>
    </BaseCard>
    <BaseCard id="sec-data" class="stack">
      <h2>{{ $t('settings.data') }}</h2>
      <p>{{ $t('settings.dataText') }}</p>
      <BaseToggle v-model="includeTexts" :label="$t('helper.settings.includeTexts')" />
      <div class="row">
        <BaseButton variant="secondary" @click="doExport">{{ $t('settings.export') }}</BaseButton>
        <label class="file">{{ $t('settings.import') }}<input type="file" accept="application/json" @change="pickFile"></label>
      </div>
      <p v-if="importError" role="alert" class="bad">{{ importError }}</p>
      <p v-if="importDone" role="status" class="muted">{{ $t('settings.importDone') }}</p>
      <div v-if="importPreview" class="stack" role="status">
        <p>{{ $t('settings.importPreview', { n: importPreview.results }) }} <template v-if="importPreview.texts">{{ $t('settings.importPreviewTexts', { n: importPreview.texts }) }}</template></p>
        <BaseButton @click="confirmImport">{{ $t('settings.importConfirm') }}</BaseButton>
      </div>
      <div class="row">
        <BaseButton variant="danger" @click="deleteTexts">{{ $t('helper.settings.deleteTexts') }}</BaseButton>
        <span v-if="textsDeleted" role="status" class="muted">{{ $t('helper.settings.textsDeleted') }}</span>
      </div>
      <div v-if="!confirmWipe"><BaseButton variant="danger" @click="confirmWipe = true">{{ $t('settings.wipe') }}</BaseButton></div>
      <div v-else class="stack" role="alertdialog" :aria-label="$t('settings.wipe')">
        <p class="bad">{{ $t('settings.wipeWarning') }}</p>
        <div class="row">
          <BaseButton variant="danger" @click="wipe">{{ $t('settings.wipeConfirm') }}</BaseButton>
          <BaseButton variant="secondary" @click="confirmWipe = false">{{ $t('settings.cancel') }}</BaseButton>
        </div>
      </div>
    </BaseCard>
  </main>
</template>

<style scoped lang="scss">
.field { display: grid; gap: var(--space-2); font-weight: 700; select, input { font: inherit; min-height: 44px; } input[type='range'] { accent-color: var(--c-accent); } select { padding: 0 var(--space-3); border-radius: var(--radius-sm); background: var(--c-surface); color: var(--c-ink); border: 2px solid var(--c-line); } }
.preview { border: 1px dashed var(--c-line); padding: var(--space-4); border-radius: var(--radius-md); }
.file { cursor: pointer; border: 2px solid var(--c-ink); border-radius: var(--radius-pill); min-height: 44px; display: inline-flex; align-items: center; padding: 0 var(--space-5); font-weight: 700; input { position: absolute; opacity: 0; width: 1px; height: 1px; } &:focus-within { box-shadow: var(--focus); } }
.jump { gap: var(--space-2); }
.chip { font: 700 var(--fs-sm) / 1 var(--font-ui); min-height: 44px; padding: 0 var(--space-4); border-radius: var(--radius-pill); border: 2px solid var(--c-line); background: var(--c-surface); color: var(--c-ink); cursor: pointer; &:hover { border-color: var(--c-ink); } }
section[id^='sec-'] { scroll-margin-top: var(--space-4); }
section[id^='sec-'] h2:focus, section[id^='sec-'] h2:focus-visible { outline: none; box-shadow: none; }
.bad { color: var(--c-bad); font-weight: 700; }
</style>
