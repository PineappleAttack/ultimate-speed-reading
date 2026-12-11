<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import AppHeader from '@/components/layout/AppHeader.vue';
import AppFooter from '@/components/layout/AppFooter.vue';

const route = useRoute();
const bare = computed(() => route.meta.bare);
</script>

<template>
  <a class="skip sr-only" href="#main">{{ $t('nav.skip') }}</a>
  <AppHeader v-if="!bare" />
  <div id="main">
    <RouterView />
  </div>
  <AppFooter v-if="!bare" />
</template>

<style>
.skip:focus { position: fixed; top: 8px; left: 8px; width: auto; height: auto; clip: auto; background: var(--c-surface); padding: 8px 12px; z-index: 100; }
</style>
