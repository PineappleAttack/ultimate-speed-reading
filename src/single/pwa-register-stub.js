// Stand-in for the PWA service worker registration in the single-file build (no service worker there).
import { ref } from 'vue';

export function useRegisterSW() {
  return { offlineReady: ref(false), needRefresh: ref(false), updateServiceWorker: async () => {} };
}
