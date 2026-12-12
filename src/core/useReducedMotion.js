import { ref, onBeforeUnmount } from 'vue';

/** Reactive `prefers-reduced-motion`. */
export function useReducedMotion() {
  const reduced = ref(false);
  if (typeof window === 'undefined' || !window.matchMedia) return reduced;
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const forced = () => document.documentElement.getAttribute('data-motion') === 'reduce';
  reduced.value = mq.matches || forced();
  const handler = (e) => { reduced.value = e.matches || forced(); };
  mq.addEventListener?.('change', handler);
  try { onBeforeUnmount(() => mq.removeEventListener?.('change', handler)); } catch { /* outside component */ }
  return reduced;
}
