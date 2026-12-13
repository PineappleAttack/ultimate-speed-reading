<script setup>
import { computed, onBeforeUnmount } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseCard from '@/components/common/BaseCard.vue';
import { useProgressStore } from '@/stores/progress.js';

const { t, locale } = useI18n();
const progress = useProgressStore();

const earned = computed(() => progress.achievements.filter((a) => a.earnedAt !== null).sort((a, b) => b.earnedAt - a.earnedAt));
const open = computed(() => progress.achievements.filter((a) => a.earnedAt === null));
const total = computed(() => progress.achievements.length);
const title = (a) => t(a.titleKey, a.params, a.params.n ?? 1);
const desc = (a) => t(a.descKey, a.params, a.params.n ?? 1);
const dateOf = (ts) => new Date(ts).toLocaleDateString(locale.value, { dateStyle: 'medium' });

// Looking at the page is enough to take the news in.
onBeforeUnmount(() => progress.acknowledgeAchievements());
</script>

<template>
  <main class="page stack">
    <h1>{{ $t('ach.title') }}</h1>
    <p class="muted">{{ $t('ach.intro') }}</p>
    <p class="num" data-test="summary">{{ $t('ach.summary', { n: earned.length, total }) }}</p>
    <BaseCard>
      <h2>{{ $t('ach.earnedTitle') }}</h2>
      <p v-if="earned.length === 0" class="muted">{{ $t('ach.noneYet') }}</p>
      <ul v-else class="list" data-test="earned">
        <li v-for="a in earned" :key="a.id">
          <strong>{{ title(a) }}</strong>
          <span>{{ desc(a) }}</span>
          <span class="muted">{{ $t('ach.earnedOn', { date: dateOf(a.earnedAt) }) }}</span>
        </li>
      </ul>
    </BaseCard>
    <BaseCard>
      <h2>{{ $t('ach.openTitle') }}</h2>
      <p v-if="open.length === 0" class="muted">{{ $t('ach.allDone') }}</p>
      <ul v-else class="list list--open" data-test="open">
        <li v-for="a in open" :key="a.id">
          <strong>{{ title(a) }}</strong>
          <span>{{ desc(a) }}</span>
        </li>
      </ul>
    </BaseCard>
  </main>
</template>

<style scoped lang="scss">
.list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-3); li { display: grid; gap: var(--space-1); padding-bottom: var(--space-3); border-bottom: 1px solid var(--c-line); } }
.list--open strong { color: var(--c-ink-soft); }
</style>
