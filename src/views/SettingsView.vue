<script setup>
import { ref, watch, nextTick } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseCard from '@/components/common/BaseCard.vue';
import BaseButton from '@/components/common/BaseButton.vue';
import BaseToggle from '@/components/common/BaseToggle.vue';
import { SPACING_LIMITS } from '@/core/theme.js';
import { EYE_SPEED_KEYS } from '@/core/eyeSpeed.js';
import { unlockAudio } from '@/core/useAudio.js';
import { playCue, canVibrate } from '@/core/eyeCues.js';
import { useReducedMotion } from '@/core/useReducedMotion.js';
import { useSettingsStore } from '@/stores/settings.js';
import { useProgressStore } from '@/stores/progress.js';
import { useHelperStore } from '@/stores/helper.js';
import { MODES } from '@/core/helper/readerModel.js';
import { validateImport, diffImport } from '@/core/storage.js';
import { encryptBackup, decryptBackup, isEncryptedBackup, passphraseOk, cryptoAvailable, MIN_PASSPHRASE_LENGTH, BackupCryptoError } from '@/core/backupCrypto.js';
import { downloadJson } from '@/core/exportFile.js';
import { notificationsSupported, requestNotifications } from '@/core/notify.js';

const s = useSettingsStore();
const reducedMotion = useReducedMotion();
const vibrationSupported = canVibrate();
/** Plays one soft cue so the user can check volume and vibration. Runs on a click, so audio may start. */
function testCue() {
  unlockAudio();
  playCue('turnRight', s, { reducedMotion: reducedMotion.value });
}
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
// The confirmation takes the focus (on the safe choice); Escape or Cancel hands it back to the button that opened it.
const wipeBtn = ref(null);
const wipeCancel = ref(null);
watch(confirmWipe, async (open, was) => { await nextTick(); (open ? wipeCancel : (was ? wipeBtn : null))?.value?.$el?.focus(); });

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

/** A real backup stays far below this; a bigger file is refused before it is read into memory. */
const MAX_BACKUP_FILE_BYTES = 100 * 1024 * 1024;
const encrypt = ref(false);
const pass = ref('');
const pass2 = ref('');
const exportError = ref('');
const canEncrypt = cryptoAvailable();
const importMode = ref('merge');
const importDiff = ref(null);
const encryptedFile = ref(null);
const importPass = ref('');
const busy = ref(false);

async function doExport() {
  exportError.value = '';
  if (encrypt.value) {
    if (!passphraseOk(pass.value)) { exportError.value = t('settings.passTooShort', { n: MIN_PASSPHRASE_LENGTH }); return; }
    if (pass.value !== pass2.value) { exportError.value = t('settings.passMismatch'); return; }
  }
  busy.value = true;
  try {
    if (!helper.loaded) await helper.load();
    const data = await progress.exportData();
    if (includeTexts.value) data.texts = await helper.exportTexts();
    if (encrypt.value) downloadJson(await encryptBackup(data, pass.value), new Date(), '.encrypted');
    else downloadJson(data);
    pass.value = ''; pass2.value = '';
  } catch {
    exportError.value = t('settings.exportFailed');
  } finally { busy.value = false; }
}

function resetImport() {
  importPreview.value = null; importData.value = null; importDiff.value = null; encryptedFile.value = null;
  importError.value = ''; importDone.value = false; importPass.value = ''; importMode.value = 'merge';
}
async function showPreview(json) {
  const v = validateImport(json);
  if (!v.ok) { importError.value = t(v.errorKey, v.errorParams ?? {}); return; }
  importData.value = json; importPreview.value = v.preview;
  importDiff.value = diffImport(json, progress.results);
}
async function pickFile(e) {
  resetImport();
  const file = e.target.files?.[0];
  if (!file) return;
  if (file.size > MAX_BACKUP_FILE_BYTES) { importError.value = t('settings.invalidJson'); return; }
  try {
    const json = JSON.parse(await file.text());
    if (isEncryptedBackup(json)) { encryptedFile.value = json; return; }
    await showPreview(json);
  } catch {
    importError.value = t('settings.invalidJson');
  }
}
async function unlock() {
  importError.value = '';
  busy.value = true;
  try {
    const json = await decryptBackup(encryptedFile.value, importPass.value);
    encryptedFile.value = null; importPass.value = '';
    await showPreview(json);
  } catch (err) {
    const code = err instanceof BackupCryptoError ? err.code : 'corrupt';
    importError.value = t(`settings.decrypt.${code}`);
  } finally { busy.value = false; }
}
async function confirmImport() {
  try {
    await progress.importData(importData.value, { replace: importMode.value === 'replace' });
    if (importData.value.texts?.length) { if (!helper.loaded) await helper.load(); await helper.importTexts(importData.value.texts); }
    importPreview.value = null; importDiff.value = null; importData.value = null;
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
          <option value="dyslexic">{{ $t('settings.fontDyslexic') }}</option>
          <option value="system">{{ $t('settings.fontSystem') }}</option>
        </select>
      </label>
      <label class="field">{{ $t('settings.fontSize') }}: {{ s.fontSize }} px
        <input v-model.number="s.fontSize" type="range" min="14" max="32" step="1">
      </label>
      <label class="field">{{ $t('settings.lineHeight') }}: {{ s.lineHeight }}
        <input v-model.number="s.lineHeight" type="range" min="1.3" max="2.2" step="0.1">
      </label>
      <label class="field">{{ $t('settings.letterSpacing') }}: {{ Math.round(s.letterSpacing * 100) }} %
        <input v-model.number="s.letterSpacing" type="range" :min="SPACING_LIMITS.letterSpacing.min" :max="SPACING_LIMITS.letterSpacing.max" :step="SPACING_LIMITS.letterSpacing.step">
      </label>
      <label class="field">{{ $t('settings.wordSpacing') }}: {{ Math.round(s.wordSpacing * 100) }} %
        <input v-model.number="s.wordSpacing" type="range" :min="SPACING_LIMITS.wordSpacing.min" :max="SPACING_LIMITS.wordSpacing.max" :step="SPACING_LIMITS.wordSpacing.step">
      </label>
      <p class="muted">{{ $t('settings.fontNote') }}</p>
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
      <p class="muted" role="status">{{ $t(s.sound ? 'settings.soundOn' : 'settings.soundOff') }}</p>
      <BaseToggle v-model="s.eyeCueSound" :label="$t('settings.eyeCueSound')" @update:model-value="unlockAudio()" />
      <BaseToggle v-if="vibrationSupported" v-model="s.eyeCueHaptic" :label="$t('settings.eyeCueHaptic')" />
      <p class="muted">{{ $t('settings.eyeCueNote') }}</p>
      <p v-if="s.eyeCueHaptic && vibrationSupported && reducedMotion" class="muted" role="note">{{ $t('settings.eyeCueReduced') }}</p>
      <p v-if="!vibrationSupported" class="muted">{{ $t('settings.eyeCueNoVibration') }}</p>
      <BaseButton v-if="s.eyeCueSound || s.eyeCueHaptic" @click="testCue">{{ $t('settings.eyeCueTest') }}</BaseButton>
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
      <template v-if="canEncrypt">
        <BaseToggle v-model="encrypt" :label="$t('settings.encrypt')" />
        <div v-if="encrypt" class="stack">
          <p class="muted">{{ $t('settings.encryptInfo') }}</p>
          <p class="bad" role="note">{{ $t('settings.passWarning') }}</p>
          <label class="field">{{ $t('settings.passphrase') }}
            <input v-model="pass" type="password" autocomplete="new-password" :minlength="MIN_PASSPHRASE_LENGTH">
          </label>
          <label class="field">{{ $t('settings.passphraseRepeat') }}
            <input v-model="pass2" type="password" autocomplete="new-password">
          </label>
        </div>
      </template>
      <div class="row">
        <BaseButton variant="secondary" :disabled="busy" @click="doExport">{{ encrypt ? $t('settings.exportEncrypted') : $t('settings.export') }}</BaseButton>
        <label class="file">{{ $t('settings.import') }}<input type="file" accept="application/json,.json" @change="pickFile"></label>
      </div>
      <p v-if="exportError" role="alert" class="bad">{{ exportError }}</p>
      <p v-if="importError" role="alert" class="bad">{{ importError }}</p>
      <p v-if="importDone" role="status" class="muted">{{ $t('settings.importDone') }}</p>
      <form v-if="encryptedFile" class="stack" @submit.prevent="unlock">
        <p>{{ $t('settings.encryptedFound') }}</p>
        <label class="field">{{ $t('settings.passphrase') }}
          <input v-model="importPass" type="password" autocomplete="current-password" required>
        </label>
        <div><BaseButton type="submit" :disabled="busy">{{ $t('settings.decrypt.action') }}</BaseButton></div>
      </form>
      <div v-if="importPreview" class="stack" role="status">
        <p>{{ $t('settings.importPreview', { n: importPreview.results }) }} <template v-if="importPreview.texts">{{ $t('settings.importPreviewTexts', { n: importPreview.texts }) }}</template></p>
        <p v-if="importDiff">{{ $t('settings.importDiff', { added: importDiff.added, dup: importDiff.duplicates }) }}</p>
        <fieldset class="modes">
          <legend>{{ $t('settings.importMode') }}</legend>
          <label><input v-model="importMode" type="radio" value="merge"> {{ $t('settings.modeMerge') }}</label>
          <label><input v-model="importMode" type="radio" value="replace"> {{ $t('settings.modeReplace') }}</label>
        </fieldset>
        <p v-if="importMode === 'replace' && importDiff" class="bad">{{ $t('settings.replaceWarning', { n: importDiff.current }) }}</p>
        <BaseButton @click="confirmImport">{{ importMode === 'replace' ? $t('settings.importReplaceConfirm') : $t('settings.importConfirm') }}</BaseButton>
      </div>
      <div class="row">
        <BaseButton variant="danger" @click="deleteTexts">{{ $t('helper.settings.deleteTexts') }}</BaseButton>
        <span v-if="textsDeleted" role="status" class="muted">{{ $t('helper.settings.textsDeleted') }}</span>
      </div>
      <div v-if="!confirmWipe"><BaseButton ref="wipeBtn" variant="danger" @click="confirmWipe = true">{{ $t('settings.wipe') }}</BaseButton></div>
      <div v-else class="stack" role="alertdialog" :aria-label="$t('settings.wipe')" @keydown.esc="confirmWipe = false">
        <p class="bad">{{ $t('settings.wipeWarning') }}</p>
        <div class="row">
          <BaseButton variant="danger" @click="wipe">{{ $t('settings.wipeConfirm') }}</BaseButton>
          <BaseButton ref="wipeCancel" variant="secondary" @click="confirmWipe = false">{{ $t('settings.cancel') }}</BaseButton>
        </div>
      </div>
    </BaseCard>
  </main>
</template>

<style scoped lang="scss">
.field { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-2); font-weight: 700; select, input { font: inherit; min-height: 44px; } input[type='range'] { accent-color: var(--c-accent); } select { width: 100%; min-width: 0; padding: 0 var(--space-3); border-radius: var(--radius-sm); background: var(--c-surface); color: var(--c-ink); border: 2px solid var(--c-control); } }
.preview { border: 1px dashed var(--c-line); padding: var(--space-4); border-radius: var(--radius-md); }
.file { cursor: pointer; border: 2px solid var(--c-ink); border-radius: var(--radius-pill); min-height: 44px; display: inline-flex; align-items: center; padding: 0 var(--space-5); font-weight: 700; input { position: absolute; opacity: 0; width: 1px; height: 1px; } &:focus-within { box-shadow: var(--focus); } }
.field input[type='password'] { padding: 0 var(--space-3); border-radius: var(--radius-sm); background: var(--c-surface); color: var(--c-ink); border: 2px solid var(--c-control); }
.modes { border: 2px solid var(--c-control); border-radius: var(--radius-md); display: grid; gap: var(--space-2); label { display: flex; gap: var(--space-2); align-items: center; min-height: 44px; } }
.jump { gap: var(--space-2); }
.chip { font: 700 var(--fs-sm) / 1 var(--font-ui); min-height: 44px; padding: 0 var(--space-4); border-radius: var(--radius-pill); border: 2px solid var(--c-control); background: var(--c-surface); color: var(--c-ink); cursor: pointer; &:hover { border-color: var(--c-ink); } }
section[id^='sec-'] { scroll-margin-top: var(--space-4); }
section[id^='sec-'] h2:focus, section[id^='sec-'] h2:focus-visible { outline: none; box-shadow: none; }
.bad { color: var(--c-bad); font-weight: 700; }
</style>
