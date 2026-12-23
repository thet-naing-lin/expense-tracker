import { trackEvent } from './usageTracker.js';

const listeners = new Set();
let state = { needRefresh: false, applyUpdate: null };

function emit() {
  for (const listener of listeners) {
    listener(state);
  }
}

/**
 * Notify the UI that a new service worker is waiting to activate.
 */
export function notifyPwaUpdateAvailable(applyUpdate) {
  state = {
    needRefresh: true,
    applyUpdate: typeof applyUpdate === 'function' ? applyUpdate : null,
  };
  emit();
}

/**
 * Dismiss the update banner without reloading.
 * The waiting service worker will still activate cleanly on the next full restart.
 */
export function dismissPwaUpdate() {
  state = { ...state, needRefresh: false };
  emit();
}

/**
 * Trigger the waiting service worker to skip waiting and reload the page.
 */
export function applyPwaUpdate() {
  trackEvent('pwa-update-applied', 'PWA Update Applied');
  const fn = state.applyUpdate;
  state = { ...state, needRefresh: false };
  emit();
  fn?.();
}

/**
 * Subscribe to PWA update availability state changes.
 */
export function subscribePwaUpdate(listener) {
  listeners.add(listener);
  listener(state);
  return () => {
    listeners.delete(listener);
  };
}
