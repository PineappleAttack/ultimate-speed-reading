<script setup>
import { ref, nextTick } from 'vue';
import { useRouter } from 'vue-router';
import BaseButton from '@/components/common/BaseButton.vue';
import BaseCard from '@/components/common/BaseCard.vue';
import BaseToggle from '@/components/common/BaseToggle.vue';
import LanguageSwitch from '@/components/common/LanguageSwitch.vue';
import { useSettingsStore } from '@/stores/settings.js';
import { requestPersistence } from '@/core/storage.js';
import { useKeyboard } from '@/core/useKeyboard.js';

const router = useRouter();
const s = useSettingsStore();
const step = ref(0);
const steps = ['welcome', 'how', 'health', 'storage'];
// A short, skippable introduction comes before the setup steps.
const introSteps = ['what', 'train', 'areas', 'next'];
const intro = ref(0);
const inIntro = ref(true);
const card = ref(null);
const areas = ['introAreaHome', 'introAreaPlan', 'introAreaCatalog', 'introAreaStats', 'introAreaHelper', 'introAreaSettings'];

// Move focus to the new heading so keyboard and screen reader users notice the change.
async function focusHeading() {
  await nextTick();
  card.value?.$el?.querySelector('h1')?.focus();
}
function introNext() {
  if (intro.value < introSteps.length - 1) intro.value += 1;
  else inIntro.value = false;
  focusHeading();
}
function introBack() {
  intro.value -= 1;
  focusHeading();
}
function wizardBack() {
  if (step.value > 0) step.value -= 1;
  else { inIntro.value = true; intro.value = introSteps.length - 1; }
  focusHeading();
}
function skipIntro() {
  inIntro.value = false;
  focusHeading();
}

// Escape does what the "Skip intro" button does: it leaves the intro slides for the setup steps.
// The setup steps (health note, storage) are never skipped by a key press, so Escape does nothing there.
useKeyboard({
  Escape: () => { if (inIntro.value) skipIntro(); },
});

async function next() {
  if (steps[step.value] === 'storage') {
    s.persistGranted = await requestPersistence();
    s.onboardingDone = true;
    s.firstRunAt = Date.now();
    router.replace('/exercise/reading-normal');
    return;
  }
  step.value += 1;
  focusHeading();
}
</script>

<template>
  <main class="page">
    <LanguageSwitch class="onb-lang" />
    <BaseCard v-if="inIntro" ref="card" class="stack onb" role="region" :aria-label="$t('onboarding.introLabel')">
      <p class="muted num">{{ $t('onboarding.introStep', { n: intro + 1, total: introSteps.length }) }}</p>
      <template v-if="introSteps[intro] === 'what'">
        <h1 tabindex="-1">{{ $t('onboarding.introWhatTitle') }}</h1>
        <p>{{ $t('onboarding.introWhatText') }}</p>
        <ul class="list">
          <li>{{ $t('onboarding.introWhat1') }}</li>
          <li>{{ $t('onboarding.introWhat2') }}</li>
          <li>{{ $t('onboarding.introWhat3') }}</li>
        </ul>
      </template>
      <template v-else-if="introSteps[intro] === 'train'">
        <h1 tabindex="-1">{{ $t('onboarding.introTrainTitle') }}</h1>
        <p>{{ $t('onboarding.introTrainText') }}</p>
        <ol class="list">
          <li>{{ $t('onboarding.introTrain1') }}</li>
          <li>{{ $t('onboarding.introTrain2') }}</li>
          <li>{{ $t('onboarding.introTrain3') }}</li>
        </ol>
      </template>
      <template v-else-if="introSteps[intro] === 'areas'">
        <h1 tabindex="-1">{{ $t('onboarding.introAreasTitle') }}</h1>
        <p>{{ $t('onboarding.introAreasText') }}</p>
        <ul class="list">
          <li v-for="a in areas" :key="a">{{ $t(`onboarding.${a}`) }}</li>
        </ul>
      </template>
      <template v-else>
        <h1 tabindex="-1">{{ $t('onboarding.introNextTitle') }}</h1>
        <p>{{ $t('onboarding.introNextText') }}</p>
        <ol class="list">
          <li>{{ $t('onboarding.introNext1') }}</li>
          <li>{{ $t('onboarding.introNext2') }}</li>
          <li>{{ $t('onboarding.introNext3') }}</li>
        </ol>
      </template>
      <div class="row">
        <BaseButton @click="introNext">{{ intro === introSteps.length - 1 ? $t('onboarding.toSetup') : $t('onboarding.next') }}</BaseButton>
        <BaseButton v-if="intro > 0" variant="ghost" @click="introBack">{{ $t('exercise.back') }}</BaseButton>
        <BaseButton v-if="intro < introSteps.length - 1" variant="ghost" @click="skipIntro">{{ $t('onboarding.skipIntro') }}</BaseButton>
      </div>
    </BaseCard>
    <BaseCard v-else ref="card" class="stack onb">
      <p class="muted num">{{ $t('onboarding.step', { n: step + 1, total: steps.length }) }}</p>
      <template v-if="steps[step] === 'welcome'">
        <h1 tabindex="-1">{{ $t('onboarding.welcomeTitle') }}</h1>
        <p>{{ $t('onboarding.welcomeText') }}</p>
      </template>
      <template v-else-if="steps[step] === 'how'">
        <h1 tabindex="-1">{{ $t('onboarding.howTitle') }}</h1>
        <p>{{ $t('onboarding.howText') }}</p>
        <ul class="list">
          <li>{{ $t('onboarding.how1') }}</li>
          <li>{{ $t('onboarding.how2') }}</li>
          <li>{{ $t('onboarding.how3') }}</li>
        </ul>
      </template>
      <template v-else-if="steps[step] === 'health'">
        <h1 tabindex="-1">{{ $t('onboarding.healthTitle') }}</h1>
        <p>{{ $t('onboarding.healthText') }}</p>
        <BaseToggle v-model="s.photosensitivityAccepted" :label="$t('onboarding.photoOptIn')" />
        <p class="muted">{{ $t('onboarding.photoNote') }}</p>
      </template>
      <template v-else>
        <h1 tabindex="-1">{{ $t('onboarding.storageTitle') }}</h1>
        <p>{{ $t('onboarding.storageText') }}</p>
        <p>{{ $t('onboarding.baselineText') }}</p>
      </template>
      <div class="row">
        <BaseButton @click="next">{{ steps[step] === 'storage' ? $t('onboarding.startTest') : $t('onboarding.next') }}</BaseButton>
        <BaseButton variant="ghost" @click="wizardBack">{{ $t('exercise.back') }}</BaseButton>
      </div>
    </BaseCard>
  </main>
</template>

<style scoped lang="scss">
.onb { max-width: 36rem; margin: var(--space-8) auto; }
.onb-lang { max-width: 36rem; margin: var(--space-4) auto 0; justify-content: flex-end; }
.list { padding-left: 1.2em; li { margin-bottom: var(--space-2); } }
</style>
