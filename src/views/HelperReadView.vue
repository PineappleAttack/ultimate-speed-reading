<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { useRoute, useRouter, RouterLink } from 'vue-router';
import HelperReader from '@/components/helper/HelperReader.vue';
import { useHelperStore } from '@/stores/helper.js';

const route = useRoute();
const router = useRouter();
const helper = useHelperStore();
const doc = ref(null);
const start = ref(0);
const missing = ref(false);

const id = route.params.id; // the route is already gone when this view unmounts
const SAVE_EVERY_MS = 5000;
let last = null;
let lastSaved = 0;

async function persist(p) {
  lastSaved = Date.now();
  await helper.savePosition(id, { index: p.index, total: p.total, finished: p.finished, wpm: p.wpm, mode: p.mode });
}
/** Position updates arrive with every step, so write at most every few seconds and always on stops. */
function onPosition(p) {
  last = p;
  if (p.stop || p.finished || Date.now() - lastSaved >= SAVE_EVERY_MS) persist(p);
}
function onPause() { if (last) persist(last); }
function onSession(s) {
  helper.addSession({ textId: id, ...s });
}

onMounted(async () => {
  if (!helper.loaded) await helper.load();
  const d = await helper.getDocument(id);
  if (!d) { missing.value = true; return; }
  const p = helper.progress[d.id];
  start.value = p && !p.finished ? p.index ?? 0 : 0;
  doc.value = d;
  window.addEventListener('pagehide', onPause);
});
onBeforeUnmount(() => { window.removeEventListener('pagehide', onPause); onPause(); });
</script>

<template>
  <main v-if="doc">
    <HelperReader :doc="doc" :start-index="start" @position="onPosition" @session="onSession" @exit="router.push({ name: 'helper' })" />
  </main>
  <main v-else-if="missing" class="page stack">
    <h1>{{ $t('helper.notFound') }}</h1>
    <RouterLink to="/helper">{{ $t('helper.back') }}</RouterLink>
  </main>
  <main v-else class="page"><h1 class="sr-only">{{ $t('helper.loading') }}</h1><p class="muted">{{ $t('helper.loading') }}</p></main>
</template>
