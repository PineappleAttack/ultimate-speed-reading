<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import AppHeader from '@/components/layout/AppHeader.vue';
import AppFooter from '@/components/layout/AppFooter.vue';
import UpdatePrompt from '@/components/common/UpdatePrompt.vue';

const route = useRoute();
const bare = computed(() => route.meta.bare);
const main = ref(null);
const announcement = ref('');

// The skip link must not touch the hash (hash router), so focus the content by hand.
function skipToMain() { main.value?.focus(); }

// After each navigation: set a page title, tell screen readers, and move focus to the heading.
// Route components load lazily, so wait for the heading to exist (up to ~1 s).
async function afterNavigation(tries = 0) {
  await nextTick();
  const h1 = document.querySelector('#main h1');
  if (!h1 && tries < 10) { setTimeout(() => afterNavigation(tries + 1), 100); return; }
  const title = h1?.textContent?.trim() || '';
  document.title = title ? `${title} · Ultimate Speed Reading` : 'Ultimate Speed Reading';
  announcement.value = title;
  if (h1 && route.name !== 'exercise') { h1.setAttribute('tabindex', '-1'); h1.focus(); }
}
watch(() => route.fullPath, () => afterNavigation(), { flush: 'post' });
</script>

<template>
  <a class="skip sr-only" href="#main" @click.prevent="skipToMain">{{ $t('nav.skip') }}</a>
  <p class="sr-only" role="status" aria-live="polite">{{ announcement }}</p>
  <AppHeader v-if="!bare" />
  <div id="main" ref="main" tabindex="-1">
    <RouterView />
  </div>
  <AppFooter v-if="!bare" />
  <div v-if="!bare" class="nav-spacer" aria-hidden="true"></div>
  <UpdatePrompt v-if="!bare" />
</template>

<style>
.skip:focus { position: fixed; top: 8px; left: 8px; width: auto; height: auto; clip: auto; background: var(--c-surface); padding: 8px 12px; z-index: 100; }
@media (max-width: 40rem) { .nav-spacer { height: calc(60px + env(safe-area-inset-bottom)); } }
#main:focus, #main h1:focus, #main h1:focus-visible { outline: none; box-shadow: none; }
</style>
