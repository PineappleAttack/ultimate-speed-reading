import { onMounted, onBeforeUnmount } from 'vue';

/**
 * Register key handlers for the lifetime of a component.
 * Keys are matched on `event.key`. Typing in inputs is ignored.
 * @param {Record<string, (e:KeyboardEvent)=>void>} map
 */
export function useKeyboard(map) {
  const handler = (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const fn = map[e.key];
    if (fn) fn(e);
  };
  onMounted(() => window.addEventListener('keydown', handler));
  onBeforeUnmount(() => window.removeEventListener('keydown', handler));
}
