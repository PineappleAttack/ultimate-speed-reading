import { createRouter, createWebHashHistory, createMemoryHistory } from 'vue-router';
import { useSettingsStore } from '@/stores/settings.js';

const routes = [
  { path: '/', name: 'home', component: () => import('@/views/HomeView.vue') },
  { path: '/onboarding', name: 'onboarding', component: () => import('@/views/OnboardingView.vue'), meta: { bare: true } },
  { path: '/dashboard', redirect: '/' }, // merged into the home page
  { path: '/plan', name: 'plan', component: () => import('@/views/PlanView.vue') },
  { path: '/session', name: 'session', component: () => import('@/views/SessionView.vue'), meta: { bare: true } },
  { path: '/statistics', name: 'statistics', component: () => import('@/views/StatisticsView.vue') },
  { path: '/achievements', name: 'achievements', component: () => import('@/views/AchievementsView.vue') },
  { path: '/catalog', name: 'catalog', component: () => import('@/views/CatalogView.vue') },
  { path: '/exercise/:id', name: 'exercise', component: () => import('@/views/ExerciseView.vue'), meta: { bare: true } },
  { path: '/helper', name: 'helper', component: () => import('@/views/HelperView.vue') },
  { path: '/helper/read/:id', name: 'helper-read', component: () => import('@/views/HelperReadView.vue'), meta: { bare: true } },
  { path: '/settings', name: 'settings', component: () => import('@/views/SettingsView.vue') },
  { path: '/about', name: 'about', component: () => import('@/views/AboutView.vue') },
  { path: '/privacy', name: 'privacy', component: () => import('@/views/PrivacyView.vue') },
  { path: '/imprint', name: 'imprint', component: () => import('@/views/ImprintView.vue') },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

export const router = createRouter({
  // Hash history keeps the app working on any static host and offline.
  // The single-file preview may run in a sandboxed frame that owns the address bar, so it keeps the route in memory.
  history: __SINGLE_FILE__ ? createMemoryHistory() : createWebHashHistory(import.meta.env.BASE_URL),
  routes,
});

router.beforeEach((to) => {
  const settings = useSettingsStore();
  if (!settings.onboardingDone && to.name !== 'onboarding' && to.name !== 'exercise' && !['about', 'privacy', 'imprint'].includes(to.name)) {
    return { name: 'onboarding' };
  }
  if (to.name === 'exercise' && !settings.onboardingDone && to.params.id !== 'reading-normal') {
    return { name: 'onboarding' };
  }
});
