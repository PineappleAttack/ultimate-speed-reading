<script setup>
import { ref, computed, onMounted, watch, nextTick } from 'vue';
import { useRouter, RouterLink } from 'vue-router';
import { useI18n } from 'vue-i18n';
import BaseCard from '@/components/common/BaseCard.vue';
import BaseButton from '@/components/common/BaseButton.vue';
import { useHelperStore } from '@/stores/helper.js';
import { useSettingsStore } from '@/stores/settings.js';
import { buildDocument, readTextFile, readBinaryFile, decodeBytes, ImportError, ENCODINGS, MAX_CHARS, MAX_FILE_BYTES, MIN_WORDS } from '@/core/helper/importText.js';
import { countWords } from '@/core/text.js';
import { FILTER_FROM, filterLibrary, resumeEntry } from '@/core/helper/library.js';

const router = useRouter();
const { t } = useI18n();
const helper = useHelperStore();
const s = useSettingsStore();

const title = ref('');
const pasted = ref('');
const file = ref(null); // txt: { name, buffer, encoding, text }, epub: { name, kind:'epub', title, author, chapters, text }, pdf/html: { name, kind, title, author, text, pages? }
const reading = ref(-1); // epub/pdf progress in percent, -1 = idle
const readingKind = ref(''); // 'epub' | 'pdf' while reading
const error = ref('');
const busy = ref(false);
const dragging = ref(false);
const deleting = ref(null);
// The delete question takes the focus on the safe choice; Escape closes it.
watch(deleting, async (id) => { if (id) { await nextTick(); document.querySelector('[data-delete-cancel]')?.focus(); } });
const renaming = ref(null);
const renameValue = ref('');

onMounted(() => { if (!helper.loaded) helper.load(); });

const draftText = computed(() => (file.value ? file.value.text : pasted.value));
const draftWords = computed(() => (draftText.value ? countWords(draftText.value) : 0));
const canSave = computed(() => !busy.value && draftWords.value >= MIN_WORDS);
const preview = computed(() => (file.value ? file.value.text.slice(0, 400) : ''));

function message(e) {
  if (e instanceof ImportError) {
    const max = e.code === 'fileTooBig' ? Math.round(MAX_FILE_BYTES / 1048576) : e.code === 'unzippedTooBig' ? Math.round(e.detail.max / 1048576) : e.code === 'pdfTooManyPages' ? e.detail.max.toLocaleString(s.language === 'en' ? 'en-US' : 'de-DE') : e.code === 'tooLong' ? MAX_CHARS.toLocaleString(s.language === 'en' ? 'en-US' : 'de-DE') : e.code === 'libraryFull' ? e.detail.max : MIN_WORDS;
    return t(`helper.error.${e.code}`, { n: max });
  }
  if (e?.name === 'QuotaExceededError') return t('helper.error.quota');
  return t('helper.error.generic');
}

async function loadFile(f) {
  error.value = '';
  if (!f) return;
  const kind = /\.epub$/i.test(f.name) ? 'epub' : /\.pdf$/i.test(f.name) ? 'pdf' : /\.x?html?$/i.test(f.name) ? 'html' : null;
  if (!kind && !/\.txt$/i.test(f.name) && f.type && !f.type.startsWith('text/')) { error.value = t('helper.error.type'); return; }
  if (kind === 'epub') { await loadEpub(f); return; }
  if (kind === 'pdf') { await loadPdf(f); return; }
  try {
    const r = await readTextFile(f);
    if (kind === 'html') {
      const { parseHtmlPage } = await import('@/core/helper/htmlText.js');
      const page = parseHtmlPage(r.text);
      file.value = { name: f.name, kind: 'html', title: page.title, text: page.text };
      if (!title.value) title.value = page.title || f.name.replace(/\.[^.]+$/, '');
      return;
    }
    file.value = { name: f.name, buffer: r.buffer, encoding: r.encoding, text: r.text };
    if (!title.value) title.value = f.name.replace(/\.[^.]+$/, '');
  } catch (e) { error.value = message(e); }
}
/** The epub reader (and its zip library) is only loaded when someone picks a book. */
async function loadEpub(f) {
  try {
    reading.value = 0; readingKind.value = 'epub';
    const buffer = await readBinaryFile(f);
    const { parseEpub } = await import('@/core/helper/epub.js');
    const book = await parseEpub(buffer, { onProgress: (x) => { reading.value = Math.round(x * 100); } });
    file.value = { name: f.name, kind: 'epub', title: book.title, author: book.author, chapters: book.chapters, text: book.chapters.map((c) => c.text).join('\n\n') };
    if (!title.value) title.value = book.title || f.name.replace(/\.[^.]+$/, '');
  } catch (e) { error.value = message(e); } finally { reading.value = -1; }
}
let pdfAbort = null; // cancels the running PDF import
/** Same for pdf.js, which is large: it is only loaded when someone picks a PDF. */
async function loadPdf(f) {
  try {
    reading.value = 0; readingKind.value = 'pdf';
    const buffer = await readBinaryFile(f);
    const { parsePdfInWorker } = await import('@/core/helper/pdfClient.js');
    pdfAbort = new AbortController();
    const pdf = await parsePdfInWorker(buffer, { signal: pdfAbort.signal, onProgress: (x) => { reading.value = Math.round(x * 100); } });
    file.value = { name: f.name, kind: 'pdf', title: pdf.title, author: pdf.author, pages: pdf.pages, text: pdf.text };
    if (!title.value) title.value = pdf.title || f.name.replace(/\.[^.]+$/, '');
  } catch (e) { if (e?.name !== 'AbortError') error.value = message(e); } finally { reading.value = -1; pdfAbort = null; }
}
const cancelPdf = () => { pdfAbort?.abort(); };
const onPick = (e) => { loadFile(e.target.files?.[0]); e.target.value = ''; };
const onDrop = (e) => { dragging.value = false; loadFile(e.dataTransfer?.files?.[0]); };

function changeEncoding(e) {
  const enc = e.target.value;
  const r = decodeBytes(file.value.buffer, enc);
  file.value = { ...file.value, encoding: r.encoding, text: r.text };
}
function dropFile() { file.value = null; error.value = ''; }

async function save() {
  error.value = '';
  busy.value = true;
  try {
    const doc = buildDocument({
      title: title.value, source: file.value ? (file.value.kind ?? 'txt') : 'paste', fileName: file.value?.name,
      ...(file.value?.kind === 'epub' ? { chapters: file.value.chapters, author: file.value.author } : { text: draftText.value, author: file.value?.author }),
    });
    await helper.addDocument(doc);
    await helper.savePosition(doc.id, { index: 0, finished: false, total: doc.wordCount });
    pasted.value = ''; title.value = ''; file.value = null;
    router.push({ name: 'helper-read', params: { id: doc.id } });
  } catch (e) {
    error.value = message(e);
  } finally { busy.value = false; }
}

const query = ref('');
const showFilter = computed(() => helper.entries.length >= FILTER_FROM);
const shown = computed(() => filterLibrary(helper.entries, query.value));
const resume = computed(() => resumeEntry(helper.entries));
const fmt = (ts) => new Date(ts).toLocaleDateString(s.language === 'en' ? 'en-US' : 'de-DE');
const sizeMb = computed(() => (helper.totalChars / 1e6).toFixed(1));

function startRename(tx) { renaming.value = tx.id; renameValue.value = tx.title; }
async function doRename() { await helper.rename(renaming.value, renameValue.value); renaming.value = null; }
async function doDelete(id) { await helper.remove(id); deleting.value = null; }
</script>

<template>
  <main class="page stack">
    <h1>{{ $t('helper.title') }}</h1>
    <p>{{ $t('helper.intro') }}</p>
    <p class="muted links">{{ $t('helper.privacy') }} <RouterLink to="/privacy">{{ $t('helper.privacyLink') }}</RouterLink></p>
    <p v-if="!helper.persistent" class="bad" role="status">{{ $t('helper.memoryOnly') }}</p>
    <p v-if="helper.storageWarning" class="bad" role="status">{{ $t('helper.storageWarning', { n: sizeMb }) }}</p>

    <BaseCard class="stack">
      <h2>{{ $t('helper.add') }}</h2>
      <label class="field">{{ $t('helper.titleField') }}
        <input v-model="title" type="text" maxlength="120" :placeholder="$t('helper.titlePlaceholder')">
      </label>

      <template v-if="!file">
        <label class="field">{{ $t('helper.pasteField') }}
          <textarea v-model="pasted" rows="8" :placeholder="$t('helper.pastePlaceholder')" />
        </label>
        <div v-if="reading >= 0" class="reading">
          <p role="status" class="muted num">{{ $t(readingKind === 'pdf' ? 'helper.readingPdf' : 'helper.reading', { n: reading }) }}</p>
          <progress class="bar reading__bar" max="100" :value="reading" :aria-label="$t(readingKind === 'pdf' ? 'helper.readingPdf' : 'helper.reading', { n: reading })" />
          <BaseButton v-if="readingKind === 'pdf'" variant="secondary" @click="cancelPdf">{{ $t('helper.cancelReading') }}</BaseButton>
        </div>
        <div
          class="drop" :class="{ 'drop--on': dragging }"
          @dragover.prevent="dragging = true" @dragleave="dragging = false" @drop.prevent="onDrop"
        >
          <label class="file">{{ $t('helper.chooseFile') }}<input type="file" accept=".txt,.epub,.pdf,.html,.htm,text/plain,application/epub+zip,application/pdf,text/html" @change="onPick"></label>
          <span class="muted">{{ $t('helper.dropHint') }}</span>
        </div>
        <details class="web">
          <summary>{{ $t('helper.webTitle') }}</summary>
          <p class="muted">{{ $t('helper.webHelp') }}</p>
        </details>
      </template>
      <div v-else class="stack">
        <p><strong>{{ file.name }}</strong> · <span class="num">{{ draftWords.toLocaleString(s.language === 'en' ? 'en-US' : 'de-DE') }}</span> {{ $t('helper.words') }}</p>
        <p class="preview muted" lang="de">{{ preview }}…</p>
        <template v-if="file.kind === 'epub'">
          <p class="muted">{{ $t('helper.epubInfo', { n: file.chapters.length }) }}</p>
        </template>
        <p v-else-if="file.kind === 'pdf'" class="muted">{{ $t('helper.pdfInfo', { n: file.pages }) }}</p>
        <p v-else-if="file.kind === 'html'" class="muted">{{ $t('helper.htmlInfo') }}</p>
        <template v-else>
          <label class="field">{{ $t('helper.encoding') }}
            <select :value="file.encoding" @change="changeEncoding">
              <option v-for="enc in ENCODINGS" :key="enc" :value="enc">{{ enc }}</option>
            </select>
          </label>
          <p class="muted">{{ $t('helper.encodingHint') }}</p>
        </template>
        <BaseButton variant="ghost" @click="dropFile">{{ $t('helper.removeFile') }}</BaseButton>
      </div>

      <p v-if="draftWords" class="muted num">{{ draftWords.toLocaleString(s.language === 'en' ? 'en-US' : 'de-DE') }} {{ $t('helper.words') }}</p>
      <p v-if="error" class="bad" role="alert">{{ error }}</p>
      <div class="row"><BaseButton :disabled="!canSave" @click="save">{{ $t('helper.saveRead') }}</BaseButton></div>
    </BaseCard>

    <section v-if="resume" class="stack" :aria-label="$t('helper.resumeTitle')">
      <BaseCard class="stack resume">
        <h2>{{ $t('helper.resumeTitle') }}</h2>
        <p><strong>{{ resume.title }}</strong> · <span class="num">{{ $t('helper.progress', { n: resume.percent }) }}</span></p>
        <div class="row"><RouterLink class="btn-link" :to="{ name: 'helper-read', params: { id: resume.id } }">{{ $t('helper.continue') }}</RouterLink></div>
      </BaseCard>
    </section>

    <section class="stack" :aria-label="$t('helper.library')">
      <h2>{{ $t('helper.library') }}</h2>
      <p v-if="!helper.entries.length" class="muted">{{ $t('helper.empty') }}</p>
      <label v-if="showFilter" class="field">{{ $t('helper.filter') }}
        <input v-model="query" type="search" :placeholder="$t('helper.filterPlaceholder')">
      </label>
      <p v-if="showFilter" class="muted num" role="status">{{ $t('helper.shown', { n: shown.length, total: helper.entries.length }) }}</p>
      <BaseCard v-for="tx in shown" :key="tx.id" class="stack text">
        <template v-if="renaming === tx.id">
          <label class="field">{{ $t('helper.titleField') }}<input v-model="renameValue" type="text" maxlength="120" @keydown.enter="doRename"></label>
          <div class="row"><BaseButton @click="doRename">{{ $t('helper.save') }}</BaseButton><BaseButton variant="secondary" @click="renaming = null">{{ $t('settings.cancel') }}</BaseButton></div>
        </template>
        <template v-else>
          <h3>{{ tx.title }}</h3>
          <p class="muted num">
            {{ $t(`helper.sourceType.${tx.source}`) }} · {{ tx.wordCount.toLocaleString(s.language === 'en' ? 'en-US' : 'de-DE') }} {{ $t('helper.words') }} · {{ $t('helper.added', { date: fmt(tx.addedAt) }) }}<template v-if="tx.lastReadAt"> · {{ $t('helper.lastRead', { date: fmt(tx.lastReadAt) }) }}</template>
          </p>
          <p class="num">
            <progress class="bar" max="100" :value="tx.percent" :aria-label="$t('helper.progressOf', { title: tx.title })">{{ tx.percent }} %</progress>
            {{ tx.finished ? $t('helper.completed') : $t('helper.progress', { n: tx.percent }) }}
          </p>
          <div class="row">
            <RouterLink class="btn-link" :to="{ name: 'helper-read', params: { id: tx.id } }">{{ tx.resumable ? $t('helper.continue') : $t('helper.read') }}</RouterLink>
            <BaseButton variant="secondary" @click="startRename(tx)">{{ $t('helper.rename') }}</BaseButton>
            <BaseButton v-if="deleting !== tx.id" variant="ghost" @click="deleting = tx.id">{{ $t('helper.delete') }}</BaseButton>
          </div>
          <div v-if="deleting === tx.id" class="row" role="alertdialog" :aria-label="$t('helper.delete')" @keydown.esc="deleting = null">
            <span class="bad">{{ $t('helper.deleteWarning') }}</span>
            <BaseButton @click="doDelete(tx.id)">{{ $t('helper.deleteConfirm') }}</BaseButton>
            <BaseButton variant="secondary" data-delete-cancel @click="deleting = null">{{ $t('settings.cancel') }}</BaseButton>
          </div>
        </template>
      </BaseCard>
    </section>
  </main>
</template>

<style scoped lang="scss">
.field { display: grid; gap: var(--space-2); font-weight: 700; input, select, textarea { font: inherit; font-weight: 400; min-height: 44px; padding: var(--space-2) var(--space-3); border-radius: var(--radius-sm); background: var(--c-surface); color: var(--c-ink); border: 2px solid var(--c-control); } textarea { resize: vertical; } }
.web { summary { cursor: pointer; } }
.drop { display: flex; gap: var(--space-4); align-items: center; flex-wrap: wrap; border: 2px dashed var(--c-line); border-radius: var(--radius-md); padding: var(--space-4); &--on { border-color: var(--c-accent); } }
.file { display: inline-flex; align-items: center; min-height: 44px; padding: 0 var(--space-5); border-radius: var(--radius-pill); border: 2px solid var(--c-ink); font-weight: 700; cursor: pointer; input { position: absolute; opacity: 0; width: 1px; height: 1px; } &:focus-within { box-shadow: var(--focus); } }
.preview { white-space: pre-wrap; max-height: 8rem; overflow: hidden; }
.text h3 { margin: 0; }
.reading { display: grid; gap: var(--space-2); justify-items: start; p { margin: 0; } }
.reading__bar { width: 100%; max-width: 24rem; margin: 0; }
.bar { width: min(100%, 16rem); height: 0.75rem; vertical-align: middle; margin-inline-end: var(--space-2); accent-color: var(--c-accent); }
.btn-link { display: inline-flex; align-items: center; min-height: 44px; padding: 0 var(--space-5); border-radius: var(--radius-pill); background: var(--c-accent); color: var(--c-accent-ink); font-weight: 700; text-decoration: none; &:focus-visible { box-shadow: var(--focus); } }
</style>
