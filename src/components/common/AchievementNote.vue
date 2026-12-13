<script setup>
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import BaseButton from '@/components/common/BaseButton.vue';
import { useProgressStore } from '@/stores/progress.js';

const SHOWN = 3;
const progress = useProgressStore();
const pending = computed(() => progress.pendingAchievementList);
const shown = computed(() => pending.value.slice(0, SHOWN));
const more = computed(() => Math.max(0, pending.value.length - SHOWN));
</script>

<template>
  <aside v-if="pending.length" class="note" role="status" data-test="achievement-note">
    <p class="note__title">{{ $t('ach.note.title', {}, pending.length) }}</p>
    <ul class="note__list">
      <li v-for="a in shown" :key="a.id">{{ $t(a.titleKey, a.params, a.params.n ?? 1) }}</li>
    </ul>
    <p v-if="more" class="muted note__more">{{ $t('ach.note.more', { n: more }) }}</p>
    <div class="note__actions">
      <RouterLink class="note__link" to="/achievements" @click="progress.acknowledgeAchievements()">{{ $t('ach.note.view') }}</RouterLink>
      <BaseButton variant="ghost" @click="progress.acknowledgeAchievements()">{{ $t('ach.note.dismiss') }}</BaseButton>
    </div>
  </aside>
</template>

<style scoped lang="scss">
.note { border: 2px solid var(--c-brand); border-radius: var(--radius-md); padding: var(--space-4); background: var(--c-surface); }
.note__title { margin: 0 0 var(--space-2); font-weight: 700; }
.note__list { margin: 0; padding-left: var(--space-5); }
.note__more { margin: var(--space-2) 0 0; }
.note__actions { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; margin-top: var(--space-3); }
.note__link { display: inline-flex; align-items: center; min-height: 44px; font-weight: 700; }
</style>
