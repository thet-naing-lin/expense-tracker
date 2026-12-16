/**
 * Dispatches conflict, offline-queued, or success toast feedback after a hybrid mutation.
 */
export function notifyMutationOutcome({
  synced,
  conflicts = [],
  successMessage,
  offlineMessage,
  t,
  showToast,
  showConflictToast,
}) {
  if (Array.isArray(conflicts) && conflicts.length > 0 && showConflictToast) {
    showConflictToast(conflicts);
    return;
  }
  if (!synced) {
    showToast(offlineMessage ?? t('toastSavedOffline'));
    return;
  }
  showToast(successMessage);
}
