import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_UI_PREFERENCES,
  applyModePreset,
  detectInitialUiPreferences,
  deriveModeFromModules,
  normalizeUiPreferences,
  persistUiPreferencesToServer,
  readLocalUiPreferences,
  readMetadataUiPreferences,
  writeLocalUiPreferences,
} from '../lib/uiPreferences.js';
import { trackEvent } from '../lib/usageTracker.js';

/**
 * Manages workspace experience mode (Simple / Advanced / Custom) and individual
 * module toggles with zero-migration persistence in localStorage + Supabase
 * Auth `user_metadata`.
 */
export function useUiPreferences({
  activeUserId,
  isDemoMode,
  authLoading,
  dataLoading,
  accountDataReadyUserId,
  user,
  workspaceActivity,
}) {
  const [preferences, setPreferences] = useState(DEFAULT_UI_PREFERENCES);
  const [preferencesReady, setPreferencesReady] = useState(false);
  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;
  const initializedKeyRef = useRef(null);

  const scopeKey = isDemoMode
    ? '__demo__'
    : activeUserId
      ? `user:${activeUserId}`
      : null;

  useEffect(() => {
    if (!scopeKey) {
      initializedKeyRef.current = null;
      setPreferences(DEFAULT_UI_PREFERENCES);
      setPreferencesReady(false);
      return;
    }

    if (authLoading || dataLoading) return;
    if (!isDemoMode && accountDataReadyUserId !== activeUserId) return;
    if (initializedKeyRef.current === scopeKey) return;
    initializedKeyRef.current = scopeKey;

    if (isDemoMode) {
      const localDemo = readLocalUiPreferences(null, true);
      setPreferences(localDemo || applyModePreset('advanced'));
      setPreferencesReady(true);
      return;
    }

    const fromMeta = readMetadataUiPreferences(user);
    const fromLocal = readLocalUiPreferences(activeUserId, false);
    if (fromMeta) {
      setPreferences(fromMeta);
      writeLocalUiPreferences(activeUserId, fromMeta, false);
      setPreferencesReady(true);
      return;
    }
    if (fromLocal) {
      setPreferences(fromLocal);
      setPreferencesReady(true);
      return;
    }

    const detected = detectInitialUiPreferences(workspaceActivity);
    setPreferences(detected);
    writeLocalUiPreferences(activeUserId, detected, false);
    setPreferencesReady(true);
  }, [
    scopeKey,
    isDemoMode,
    activeUserId,
    authLoading,
    dataLoading,
    accountDataReadyUserId,
    user,
    workspaceActivity,
  ]);

  const commitPreferences = useCallback(
    (nextRaw) => {
      const normalized = normalizeUiPreferences(nextRaw);
      setPreferences(normalized);
      writeLocalUiPreferences(activeUserId, normalized, isDemoMode);
      if (!isDemoMode && user?.id) {
        persistUiPreferencesToServer(user, normalized);
      }
      return normalized;
    },
    [activeUserId, isDemoMode, user]
  );

  const handleSetModePreset = useCallback(
    (mode) => {
      const next = applyModePreset(mode);
      commitPreferences(next);
      trackEvent(`preferences/mode-${next.mode}`, `Mode: ${next.mode}`);
    },
    [commitPreferences]
  );

  const handleToggleModule = useCallback(
    (moduleKey) => {
      const prev = preferencesRef.current;
      const nextModules = {
        ...prev.modules,
        [moduleKey]: !prev.modules[moduleKey],
      };
      const next = {
        mode: deriveModeFromModules(nextModules),
        modules: nextModules,
      };
      preferencesRef.current = next;
      commitPreferences(next);
      trackEvent(
        `preferences/module-${moduleKey}-${nextModules[moduleKey] ? 'on' : 'off'}`,
        `Module ${moduleKey}: ${nextModules[moduleKey] ? 'on' : 'off'}`
      );
    },
    [commitPreferences]
  );

  return {
    uiPreferences: preferences,
    workspaceMode: preferences.mode,
    modules: preferences.modules,
    preferencesReady,
    setModePreset: handleSetModePreset,
    toggleModule: handleToggleModule,
  };
}
