<script setup>
import { computed, ref, onMounted } from 'vue';
import { RouterLink } from 'vue-router';
import { useI18n } from 'vue-i18n';
import BaseCard from '@/components/common/BaseCard.vue';
import { exercises } from '@/exercises/registry.js';
import { useSettingsStore } from '@/stores/settings.js';
import { useProgressStore, EYE_DAILY_LIMIT_MIN } from '@/stores/progress.js';
import { CATEGORIES, buildRows, filterRows } from '@/core/catalogModel.js';

const { t } = useI18n();
const progress = useProgressStore();
const settings = useSettingsStore();

const query = ref('');
const category = ref('all');
const onlyNew = ref(false);
const hideOptional = ref(false);
// category -> user-chosen open state; undefined = default
const openState = ref({});
const phone = ref(false);

onMounted(() => { phone.value = window.matchMedia?.('(max-width: 40rem)').matches ?? false; });

const rows = computed(() => buildRows(exercises, progress.results, progress.levels));
const recommendedId = computed(() => progress.recommended?.id ?? '');
const rowText = (r) => `${t(r.e.titleKey)} ${t(r.e.instructionsKey)}`;

const filtered = computed(() => filterRows(rows.value, {
  query: query.value, category: category.value, onlyNew: onlyNew.value, hideOptional: hideOptional.value,
  recommendedId: recommendedId.value, favorites: settings.favorites, text: rowText,
}));
const filtering = computed(() => !!query.value.trim() || onlyNew.value || hideOptional.value || category.value !== 'all');

const groups = computed(() => CATEGORIES
  .map((c) => ({ c, items: filtered.value.filter((r) => r.e.category === c), total: rows.value.filter((r) => r.e.category === c).length }))
  .filter((g) => g.items.length));

const countAll = computed(() => rows.value.length);
const countOf = (c) => rows.value.filter((r) => r.e.category === c).length;

function isOpen(g) {
  if (filtering.value) return true;
  const s = openState.value[g.c];
  if (s !== undefined) return s;
  if (!phone.value) return true;
  return g.items.some((r) => r.e.id === recommendedId.value) || g.c === groups.value[0]?.c;
}
function onToggle(g, ev) {
  if (filtering.value) return;
  openState.value = { ...openState.value, [g.c]: ev.target.open };
}
function reset() { query.value = ''; category.value = 'all'; onlyNew.value = false; hideOptional.value = false; }

const eyeMin = computed(() => Math.round(progress.todayEyeMinutes * 10) / 10);
const eyeReached = computed(() => progress.todayEyeMinutes >= EYE_DAILY_LIMIT_MIN);
const eyePct = computed(() => Math.min(100, Math.round((progress.todayEyeMinutes / EYE_DAILY_LIMIT_MIN) * 100)));
const mins = (e) => Math.max(1, Math.round(e.estimatedSec / 60));
</script>

<template>
  <main class="page stack catalog">
    <h1>{{ $t('catalog.title') }}</h1>

    <div class="tools stack">
      <label class="search">
        <span class="sr-only">{{ $t('catalog.searchLabel') }}</span>
        <input v-model="query" type="search" :placeholder="$t('catalog.searchPlaceholder')" autocomplete="off" enterkeyhint="search">
      </label>
      <div class="chips" role="group" :aria-label="$t('catalog.filterCategory')">
        <button type="button" class="chip" :aria-pressed="category === 'all'" @click="category = 'all'">
          {{ $t('catalog.all') }} <span class="num count">{{ countAll }}</span>
        </button>
        <button v-for="c in CATEGORIES" :key="c" type="button" class="chip" :aria-pressed="category === c" @click="category = c">
          {{ $t(`category.${c}`) }} <span class="num count">{{ countOf(c) }}</span>
        </button>
      </div>
      <div class="chips" role="group" :aria-label="$t('catalog.filterMore')">
        <button type="button" class="chip" :aria-pressed="onlyNew" @click="onlyNew = !onlyNew">{{ $t('catalog.onlyNew') }}</button>
        <button type="button" class="chip" :aria-pressed="hideOptional" @click="hideOptional = !hideOptional">{{ $t('catalog.hideOptional') }}</button>
      </div>
      <p class="muted sum" role="status" aria-live="polite">{{ $t('catalog.shown', { n: filtered.length, total: countAll }) }}</p>
    </div>

    <BaseCard v-if="!groups.length" class="empty stack">
      <p>{{ $t('catalog.empty') }}</p>
      <button type="button" class="chip" @click="reset">{{ $t('catalog.reset') }}</button>
    </BaseCard>

    <details v-for="g in groups" :key="g.c" class="group" :open="isOpen(g)" @toggle="onToggle(g, $event)">
      <summary>
        <h2>{{ $t(`category.${g.c}`) }}</h2>
        <span class="muted num">{{ g.items.length === g.total ? g.total : `${g.items.length}/${g.total}` }}</span>
        <span class="chev" aria-hidden="true" />
      </summary>

      <div v-if="g.c === 'eye'" class="eyebox" :class="{ reached: eyeReached }" role="note">
        <span>{{ $t(eyeReached ? 'catalog.eyeReached' : 'catalog.eyeToday', { n: eyeMin, max: EYE_DAILY_LIMIT_MIN }) }}</span>
        <span class="bar" aria-hidden="true"><span :style="{ width: eyePct + '%' }" /></span>
      </div>

      <ul class="list">
        <li v-for="r in g.items" :key="r.e.id" class="item" :class="{ rec: r.e.id === recommendedId }">
          <span class="code num" aria-hidden="true">{{ r.e.code }}</span>
          <div class="body">
            <h3>
              <RouterLink :to="`/exercise/${r.e.id}`" class="stretch">{{ $t(r.e.titleKey) }}<span class="sr-only"> ({{ r.e.code }})</span></RouterLink>
            </h3>
            <p class="desc muted">{{ $t(r.e.instructionsKey) }}</p>
            <p class="meta muted num">
              <span>{{ $t('catalog.minutes', { n: mins(r.e) }) }}</span>
              <span v-if="r.level !== null">{{ $t('exercise.level', { n: r.level }) }}</span>
              <span v-if="r.tried && r.lastScore !== null">{{ $t('catalog.lastScore', { n: r.lastScore }) }}</span>
            </p>
            <p class="tags">
              <span v-if="r.e.id === recommendedId" class="tag t-rec">{{ $t('catalog.recommended') }}</span>
              <span v-if="!r.tried" class="tag t-new">{{ $t('catalog.new') }}</span>
              <span v-if="r.optional" class="tag">{{ $t('catalog.optional') }}</span>
              <span v-if="r.e.category === 'eye' && eyeReached" class="tag t-warn">{{ $t('catalog.limitShort') }}</span>
              <span v-if="r.e.flashing" class="tag t-warn">{{ $t('catalog.flashing') }}</span>
            </p>
          </div>
          <button
            type="button" class="fav" :aria-pressed="settings.isFavorite(r.e.id)"
            :aria-label="$t(settings.isFavorite(r.e.id) ? 'catalog.unfavorite' : 'catalog.favorite', { name: $t(r.e.titleKey) })"
            @click="settings.toggleFavorite(r.e.id)"
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.25 4.15 1 5.85L12 16.9l-5.25 2.8 1-5.85L3.5 9.7l5.9-.9z" stroke-linejoin="round" /></svg>
          </button>
        </li>
      </ul>
    </details>

    <p class="muted">{{ $t('catalog.more') }}</p>
  </main>
</template>

<style scoped lang="scss">
.tools { padding-block: var(--space-2); }
@media (min-width: 40.01rem) { .tools { position: sticky; top: 0; z-index: 2; background: var(--c-paper); } }
.tools > * + * { margin-top: var(--space-2); }
.search input {
  width: 100%; box-sizing: border-box; font: inherit; color: var(--c-ink); background: var(--c-surface);
  border: 1px solid var(--c-line); border-radius: var(--radius-md); padding: var(--space-3) var(--space-4); min-height: 44px;
  &:focus-visible { outline: none; box-shadow: var(--focus); }
}
.chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.chip {
  font: inherit; font-size: var(--fs-sm); color: var(--c-ink); background: var(--c-surface); border: 1px solid var(--c-line);
  border-radius: var(--radius-pill); padding: var(--space-2) var(--space-4); min-height: 44px; cursor: pointer;
  &[aria-pressed='true'] { background: var(--c-brand); color: var(--c-brand-ink); border-color: var(--c-brand); font-weight: 700; }
  &:focus-visible { outline: none; box-shadow: var(--focus); }
}
.count { opacity: 0.8; margin-inline-start: var(--space-1); }
.sum { font-size: var(--fs-xs); }
.empty { text-align: center; }

.group { border-top: 1px solid var(--c-line); padding-top: var(--space-2); }
summary {
  display: flex; align-items: center; gap: var(--space-3); cursor: pointer; list-style: none; min-height: 44px;
  &::-webkit-details-marker { display: none; }
  &:focus-visible { outline: none; box-shadow: var(--focus); border-radius: var(--radius-sm); }
  h2 { margin: 0; flex: 1; font-size: var(--fs-lg); }
}
.chev {
  width: 0.6rem; height: 0.6rem; border-right: 2px solid var(--c-ink-soft); border-bottom: 2px solid var(--c-ink-soft);
  transform: rotate(45deg); transition: transform 0.15s; margin-inline-end: var(--space-2);
}
.group[open] .chev { transform: rotate(-135deg); }
@media (prefers-reduced-motion: reduce) { .chev { transition: none; } }
.group[open] > summary { margin-bottom: var(--space-3); }

.eyebox {
  display: flex; flex-direction: column; gap: var(--space-2); font-size: var(--fs-sm); margin-bottom: var(--space-3);
  padding: var(--space-3) var(--space-4); border: 1px solid var(--c-line); border-radius: var(--radius-md); background: var(--c-surface);
  .bar { height: 6px; background: var(--c-line); border-radius: var(--radius-pill); overflow: hidden; > span { display: block; height: 100%; background: var(--c-good); } }
  &.reached { border-color: var(--c-warn); .bar > span { background: var(--c-warn); } span:first-child { color: var(--c-warn); font-weight: 700; } }
}

.list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-3); grid-template-columns: repeat(auto-fill, minmax(19rem, 1fr)); }
.item {
  position: relative; display: flex; gap: var(--space-3); padding: var(--space-3) var(--space-4);
  background: var(--c-surface); border: 1px solid var(--c-line); border-radius: var(--radius-md); box-shadow: var(--c-shadow);
  &:hover { border-color: var(--c-brand); }
  &:focus-within { box-shadow: var(--focus); }
  &.rec { border-color: var(--c-brand); border-width: 2px; }
}
.fav {
  position: relative; z-index: 1; flex: none; align-self: flex-start; display: grid; place-items: center;
  width: 44px; height: 44px; margin: calc(-1 * var(--space-2)) calc(-1 * var(--space-3)) 0 0; padding: 0;
  background: none; border: 0; border-radius: var(--radius-md); cursor: pointer; color: var(--c-ink-soft);
  svg { fill: none; stroke: currentColor; stroke-width: 1.8; }
  &[aria-pressed='true'] { color: var(--c-brand); svg { fill: currentColor; } }
  &:focus-visible { outline: none; box-shadow: var(--focus); }
}
.code {
  flex: none; align-self: flex-start; min-width: 2.4rem; text-align: center; font-weight: 700; font-size: var(--fs-sm);
  padding: var(--space-1) var(--space-2); border-radius: var(--radius-sm); background: var(--c-paper); color: var(--c-ink); border: 1px solid var(--c-line);
}
.body { min-width: 0; h3 { margin: 0; font-size: var(--fs-md); } p { margin: var(--space-1) 0 0; } }
.stretch { color: inherit; text-decoration: none; &::after { content: ''; position: absolute; inset: 0; border-radius: var(--radius-md); } &:focus-visible { outline: none; } }
.desc { font-size: var(--fs-sm); display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.meta { font-size: var(--fs-xs); display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-3); }
.tags { display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-2); &:empty { display: none; } }
.tag {
  font-size: var(--fs-xs); padding: 1px var(--space-2); border-radius: var(--radius-pill); border: 1px solid var(--c-line); color: var(--c-ink-soft); font-weight: 700;
  &.t-rec { background: var(--c-brand); color: var(--c-brand-ink); border-color: var(--c-brand); }
  &.t-new { color: var(--c-good); border-color: var(--c-good); }
  &.t-warn { color: var(--c-warn); border-color: var(--c-warn); }
}
@media (max-width: 40rem) {
  .desc { display: none; }
  .list { grid-template-columns: 1fr; gap: var(--space-2); }
}
</style>
