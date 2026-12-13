<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useProgressStore } from '@/stores/progress.js';
import { useSettingsStore } from '@/stores/settings.js';
import { dailyReminderDue } from '@/core/progressStats.js';

const progress = useProgressStore();
const settings = useSettingsStore();
const now = ref(Date.now());
let timer = null;
onMounted(() => { timer = setInterval(() => { now.value = Date.now(); }, 30000); });
onBeforeUnmount(() => clearInterval(timer));

const due = computed(() => dailyReminderDue({
  enabled: settings.dailyReminder, time: settings.reminderTime,
  minutes: progress.todayMinutes, goalMin: settings.dailyGoalMin, now: now.value,
}));
const left = computed(() => Math.max(1, Math.ceil(settings.dailyGoalMin - progress.todayMinutes)));
const atRisk = computed(() => progress.streak > 0 && progress.todayMinutes <= 0);
</script>

<template>
  <aside v-if="due" class="reminder" role="note">
    <p>{{ $t('reminder.text', { n: left }) }}</p>
    <p v-if="atRisk" class="muted">{{ $t('reminder.streakRisk', { n: progress.streak }, progress.streak) }}</p>
  </aside>
</template>

<style scoped lang="scss">
.reminder { border: 2px solid var(--c-accent); border-radius: var(--radius-md); padding: var(--space-4); p { margin: 0; } }
</style>
