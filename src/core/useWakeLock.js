import { ref } from 'vue';

/** Keeps the screen on while an exercise runs. Silent fallback when unsupported. */
export function useWakeLock() {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const active = ref(false);
  let sentinel = null;

  async function request() {
    if (!supported) return false;
    try {
      sentinel = await navigator.wakeLock.request('screen');
      active.value = true;
      sentinel.addEventListener('release', () => { active.value = false; });
      return true;
    } catch {
      return false;
    }
  }
  async function release() {
    try { await sentinel?.release(); } catch { /* already released */ }
    sentinel = null;
    active.value = false;
  }
  return { supported, active, request, release };
}
