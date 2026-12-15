// Offline support and updates (T9.1). The service worker keeps the app usable without a network.
import { registerSW } from 'virtual:pwa-register';
import { signal } from '@preact/signals';

const update = signal<(() => void) | null>(null);

/** Set once a new version is downloaded. Calling it reloads the page, so pick a quiet moment. */
export const pendingUpdate = update;

export function registerOfflineSupport(): void {
  const applyUpdate = registerSW({
    onNeedRefresh: () => {
      update.value = () => void applyUpdate(true);
    },
  });
}
