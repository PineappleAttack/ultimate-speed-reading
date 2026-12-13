<script setup>
import { nextTick, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import BaseButton from '@/components/common/BaseButton.vue';
import BaseCard from '@/components/common/BaseCard.vue';

const props = defineProps({
  def: { type: Object, required: true },
  level: { type: Number, required: true },
  blocked: { type: String, default: '' },
  reducedMotion: Boolean,
  eyeLimitReached: Boolean,
  eyeMinutes: { type: Number, default: 0 },
});
defineEmits(['start']);

// Enter starts straight away; the focus would otherwise be lost when the previous screen goes away.
const startBtn = ref(null);
function focusStart() { if (!props.blocked) startBtn.value?.$el?.focus({ preventScroll: true }); }
onMounted(focusStart);
// Texts load after the intro is shown and block the button meanwhile; focus it as soon as it is usable.
watch(() => props.blocked, async () => { await nextTick(); focusStart(); });

// After the first-run setup the test replaces the setup page, so there may be nothing to go back to.
const router = useRouter();
function back() {
  if (window.history.state?.back) router.back();
  else router.push('/');
}
</script>

<template>
  <BaseCard class="intro stack">
    <p class="muted">{{ $t(`category.${def.category}`) }} · {{ def.code }}</p>
    <h1>{{ $t(def.titleKey) }}</h1>
    <p>{{ $t(def.instructionsKey) }}</p>
    <p v-if="def.adaptive" class="muted num">{{ $t('exercise.level', { n: level }) }}</p>
    <p class="muted num">{{ $t('exercise.duration', { min: Math.max(1, Math.round(def.estimatedSec / 60)) }) }}</p>
    <slot name="speed" />
    <p v-if="reducedMotion && def.category === 'eye'" class="warn" role="note">{{ $t('exercise.reducedMotionWarning') }}</p>
    <p v-if="def.landscapeHint" class="warn landscape" role="note">{{ $t('exercise.landscapeHint') }}</p>
    <p v-if="eyeLimitReached" class="warn" role="note">{{ $t('exercise.eyeLimit', { n: eyeMinutes }) }}</p>
    <p v-if="blocked" class="warn" role="alert">{{ blocked }}</p>
    <div class="row">
      <BaseButton ref="startBtn" :disabled="!!blocked" @click="$emit('start')">{{ $t('exercise.start') }}</BaseButton>
      <BaseButton variant="ghost" @click="back">{{ $t('exercise.back') }}</BaseButton>
    </div>
  </BaseCard>
</template>

<style scoped lang="scss">
.intro { width: calc(100% - 2 * var(--space-4)); max-width: 40rem; margin: var(--space-8) auto; }
@media (max-width: 40rem) { .intro { margin-top: var(--space-4); } }
.landscape { display: none; }
@media (orientation: portrait) and (max-width: 700px) { .landscape { display: block; } }
.warn { color: var(--c-warn); font-weight: 700; }
</style>
