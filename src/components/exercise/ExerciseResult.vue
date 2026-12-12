<script setup>
import BaseButton from '@/components/common/BaseButton.vue';
import BaseCard from '@/components/common/BaseCard.vue';

defineProps({
  def: { type: Object, required: true },
  result: { type: Object, required: true },
  lines: { type: Array, default: () => [] }, // [{ label, value }]
  best: { type: Number, default: 0 },
  previous: { type: Number, default: null },
  levelChange: { type: Number, default: 0 },
  nextTo: { type: String, default: '' },
  nextLabel: { type: String, default: '' },
  saved: { type: Boolean, default: true },
});
defineEmits(['again']);
</script>

<template>
  <BaseCard class="res stack" aria-live="polite">
    <h1>{{ $t(def.titleKey) }}</h1>
    <p v-if="def.scored" class="res__score num">
      <span class="res__big">{{ result.progressScore }}</span><span class="muted"> / 100</span>
    </p>
    <p v-if="def.adaptive || def.id === 'reading-normal'" class="res__verdict" :class="result.passed ? 'ok' : 'miss'">
      <span aria-hidden="true">{{ result.passed ? '✓' : '–' }}</span>
      {{ $t(result.passed ? 'result.passed' : 'result.notPassed') }}
    </p>
    <p v-if="levelChange > 0" class="ok">{{ $t('result.levelUp') }}</p>
    <p v-if="levelChange < 0" class="miss">{{ $t('result.levelDown') }}</p>
    <p v-if="result.repeated" class="muted">{{ $t('result.repeated') }}</p>
    <dl class="res__lines">
      <div v-for="l in lines" :key="l.label">
        <dt>{{ l.label }}</dt><dd class="num">{{ l.value }}</dd>
      </div>
    </dl>
    <p v-if="def.scored" class="muted num">
      {{ $t('result.best', { n: Math.max(best, result.progressScore) }) }}
      <template v-if="previous !== null"> · {{ $t('result.previous', { n: previous }) }}</template>
    </p>
    <p v-if="!saved" class="muted">{{ $t('result.notSaved') }}</p>
    <slot />
    <p v-if="def.category === 'eye'" class="muted">{{ $t('result.eyeTip') }}</p>
    <div class="row" data-test="result-actions">
      <BaseButton @click="$emit('again')">{{ $t('result.again') }}</BaseButton>
      <BaseButton variant="secondary" @click="$router.push(nextTo || '/')">{{ nextLabel || $t('result.next') }}</BaseButton>
      <BaseButton v-if="!nextLabel" variant="ghost" @click="$router.push('/catalog')">{{ $t('home.moreExercises') }}</BaseButton>
    </div>
  </BaseCard>
</template>

<style scoped lang="scss">
.res { width: calc(100% - 2 * var(--space-4)); max-width: 40rem; margin: var(--space-8) auto; }
@media (max-width: 40rem) { .res { margin-top: var(--space-4); } .res__big { font-size: 3.5rem; } }
.res__big { font: 700 4.5rem / 1 var(--font-ui); }
.res__score { margin: 0; }
.res__verdict { font-weight: 700; margin: 0; }
.ok { color: var(--c-good); font-weight: 700; }
.miss { color: var(--c-warn); font-weight: 700; }
.res__lines { margin: 0; div { display: flex; justify-content: space-between; gap: var(--space-4); padding: var(--space-2) 0; border-bottom: 1px solid var(--c-line); } dt { color: var(--c-ink-soft); } dd { margin: 0; font-weight: 700; } }
</style>
