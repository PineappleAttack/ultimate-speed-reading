<script setup>
import { RouterLink } from 'vue-router';
import BaseCard from '@/components/common/BaseCard.vue';
import { exercises } from '@/exercises/registry.js';

const cats = ['reading', 'eye', 'memory'];
</script>

<template>
  <main class="page stack">
    <h1>{{ $t('catalog.title') }}</h1>
    <section v-for="c in cats" :key="c" class="stack">
      <h2>{{ $t(`category.${c}`) }}</h2>
      <div class="grid-auto">
        <BaseCard v-for="e in exercises.filter((x) => x.category === c)" :key="e.id">
          <p class="muted">{{ e.code }}</p>
          <h3>{{ $t(e.titleKey) }}</h3>
          <p>{{ $t(e.instructionsKey) }}</p>
          <RouterLink :to="`/exercise/${e.id}`">{{ $t('catalog.open') }}</RouterLink>
        </BaseCard>
      </div>
    </section>
    <p class="muted">{{ $t('catalog.more') }}</p>
  </main>
</template>
