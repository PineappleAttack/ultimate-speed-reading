<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import BaseButton from '@/components/common/BaseButton.vue';
import BaseCard from '@/components/common/BaseCard.vue';
import BaseToggle from '@/components/common/BaseToggle.vue';
import { useSettingsStore } from '@/stores/settings.js';
import { requestPersistence } from '@/core/storage.js';

const router = useRouter();
const s = useSettingsStore();
const step = ref(0);
const steps = ['welcome', 'how', 'health', 'storage'];

async function next() {
  if (steps[step.value] === 'storage') {
    s.persistGranted = await requestPersistence();
    s.onboardingDone = true;
    s.firstRunAt = Date.now();
    router.replace('/exercise/reading-normal');
    return;
  }
  step.value += 1;
}
</script>

<template>
  <main class="page">
    <BaseCard class="stack onb">
      <p class="muted num">{{ $t('onboarding.step', { n: step + 1, total: steps.length }) }}</p>
      <template v-if="steps[step] === 'welcome'">
        <h1>{{ $t('onboarding.welcomeTitle') }}</h1>
        <p>{{ $t('onboarding.welcomeText') }}</p>
      </template>
      <template v-else-if="steps[step] === 'how'">
        <h1>{{ $t('onboarding.howTitle') }}</h1>
        <p>{{ $t('onboarding.howText') }}</p>
        <ul class="list">
          <li>{{ $t('onboarding.how1') }}</li>
          <li>{{ $t('onboarding.how2') }}</li>
          <li>{{ $t('onboarding.how3') }}</li>
        </ul>
      </template>
      <template v-else-if="steps[step] === 'health'">
        <h1>{{ $t('onboarding.healthTitle') }}</h1>
        <p>{{ $t('onboarding.healthText') }}</p>
        <BaseToggle v-model="s.photosensitivityAccepted" :label="$t('onboarding.photoOptIn')" />
        <p class="muted">{{ $t('onboarding.photoNote') }}</p>
      </template>
      <template v-else>
        <h1>{{ $t('onboarding.storageTitle') }}</h1>
        <p>{{ $t('onboarding.storageText') }}</p>
        <p>{{ $t('onboarding.baselineText') }}</p>
      </template>
      <div class="row">
        <BaseButton @click="next">{{ steps[step] === 'storage' ? $t('onboarding.startTest') : $t('onboarding.next') }}</BaseButton>
        <BaseButton v-if="step > 0" variant="ghost" @click="step -= 1">{{ $t('exercise.back') }}</BaseButton>
      </div>
    </BaseCard>
  </main>
</template>

<style scoped lang="scss">
.onb { max-width: 36rem; margin: var(--space-8) auto; }
.list { padding-left: 1.2em; li { margin-bottom: var(--space-2); } }
</style>
