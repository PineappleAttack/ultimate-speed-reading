<script setup>
import BaseButton from '@/components/common/BaseButton.vue';
import { useProgressStore } from '@/stores/progress.js';
import { downloadJson } from '@/core/exportFile.js';

const progress = useProgressStore();
async function save() { downloadJson(await progress.exportData()); }
</script>

<template>
  <aside v-if="progress.backupDue" class="backup" role="note">
    <p>{{ $t('backup.text') }}</p>
    <BaseButton variant="secondary" @click="save">{{ $t('backup.action') }}</BaseButton>
  </aside>
</template>

<style scoped lang="scss">
.backup { border: 2px solid var(--c-warn); border-radius: var(--radius-md); padding: var(--space-4); display: flex; gap: var(--space-4); align-items: center; flex-wrap: wrap; p { margin: 0; flex: 1; min-width: 14rem; } }
</style>
