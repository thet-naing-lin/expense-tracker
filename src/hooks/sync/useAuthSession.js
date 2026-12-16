import { useEffect, useState } from 'react';
import {
  clearOfflineSession,
  getSavedOfflineSession,
  saveOfflineSession,
} from '../../lib/offlineDb.js';
import { isSupabaseConfigured, supabase } from '../../lib/supabaseClient.js';
import {
  isNavigatorOnline,
  isNetworkError,
} from '../../lib/syncEngine.js';

/**
 * Manages Supabase authentication state, offline session persistence,
 * and browser online/offline status.
 */
export function useAuthSession({
  t,
  showToast,
  resetAccountState,
  setSyncReauthRequired,
}) {
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);
  const [session, setSession] = useState(null);
  const [offlineSession, setOfflineSession] = useState(null);
  const [isOnline, setIsOnline] = useState(() => isNavigatorOnline());
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState(false);

  // Track browser online / offline status
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    function handleOnline() {
      setIsOnline(true);
    }

    function handleOffline() {
      setIsOnline(false);
    }

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Listen to Supabase auth state (with offline session fallback when cached)
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthLoading(false);
      return undefined;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(async ({ data, error }) => {
        if (!mounted) return;
        const activeSession = data?.session ?? null;
        if (activeSession?.user?.id) {
          setSession(activeSession);
          setOfflineSession(null);
          await saveOfflineSession({
            userId: activeSession.user.id,
            email: activeSession.user.email,
          });
        } else {
          const savedOffline = await getSavedOfflineSession();
          if (!mounted) return;
          if (
            savedOffline?.userId &&
            (!isNavigatorOnline() || isNetworkError(error))
          ) {
            setOfflineSession(savedOffline);
          } else if (error) {
            showToast(error.message, 'error');
          }
          setSession(null);
        }
        setAuthLoading(false);
      })
      .catch(async (err) => {
        if (!mounted) return;
        const savedOffline = await getSavedOfflineSession();
        if (!mounted) return;
        if (
          savedOffline?.userId &&
          (!isNavigatorOnline() || isNetworkError(err))
        ) {
          setOfflineSession(savedOffline);
        } else {
          showToast(err?.message || t('errVerifySession'), 'error');
        }
        setAuthLoading(false);
      });

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (event, nextSession) => {
        if (!mounted) return;
        setSession(nextSession ?? null);
        if (event === 'PASSWORD_RECOVERY') {
          setPasswordRecoveryMode(true);
        }
        if (nextSession?.user?.id) {
          setOfflineSession(null);
          setSyncReauthRequired(false);
          saveOfflineSession({
            userId: nextSession.user.id,
            email: nextSession.user.email,
          });
        } else if (event === 'SIGNED_OUT') {
          setPasswordRecoveryMode(false);
          setOfflineSession(null);
          clearOfflineSession();
          resetAccountState();
        }
      }
    );

    return () => {
      mounted = false;
      authListener?.subscription?.unsubscribe();
    };
  }, [showToast, resetAccountState, setSyncReauthRequired, t]);

  return {
    authLoading,
    session,
    setSession,
    offlineSession,
    setOfflineSession,
    isOnline,
    setIsOnline,
    passwordRecoveryMode,
    setPasswordRecoveryMode,
  };
}

/**
 * Triggers silent account sync when connectivity returns, the tab regains focus,
 * or queued outbox operations remain pending while online.
 */
export function useConnectivitySync({
  activeUserId,
  session,
  isDemoMode,
  isOnline,
  pendingSyncCount,
  syncReauthRequired,
  setIsOnline,
  setSession,
  setOfflineSession,
  loadAccountData,
  showToast,
  t,
}) {
  // Auto-sync when connectivity returns or when switching back to phone/desktop tab
  useEffect(() => {
    if (!activeUserId || isDemoMode) return undefined;

    async function handleReconnect() {
      setIsOnline(isNavigatorOnline());
      if (!session && supabase) {
        try {
          const { data } = await supabase.auth.getSession();
          if (data?.session) {
            setSession(data.session);
            setOfflineSession(null);
          }
        } catch {
          // Ignore refresh error; syncAccount handles auth_required cleanly
        }
      }
      loadAccountData(activeUserId, {
        silent: true,
        notifyOfflineSynced: true,
      });
    }

    function handleResume() {
      const online = isNavigatorOnline();
      setIsOnline(online);
      if (online) {
        handleReconnect();
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        handleResume();
      }
    }

    function handleWentOffline() {
      setIsOnline(false);
      showToast(t('toastNowOffline'));
    }

    window.addEventListener('online', handleReconnect);
    window.addEventListener('offline', handleWentOffline);
    window.addEventListener('focus', handleResume);
    window.addEventListener('pageshow', handleResume);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('online', handleReconnect);
      window.removeEventListener('offline', handleWentOffline);
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('pageshow', handleResume);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [
    activeUserId,
    session,
    isDemoMode,
    loadAccountData,
    setIsOnline,
    setOfflineSession,
    setSession,
    showToast,
    t,
  ]);

  // Retry pending outbox automatically if mobile connectivity settled slowly after 'online'
  useEffect(() => {
    if (
      !activeUserId ||
      isDemoMode ||
      !isOnline ||
      pendingSyncCount === 0 ||
      syncReauthRequired
    ) {
      return undefined;
    }

    const timer = setTimeout(() => {
      loadAccountData(activeUserId, {
        silent: true,
        notifyOfflineSynced: true,
      });
    }, 1500);

    return () => clearTimeout(timer);
  }, [
    activeUserId,
    isDemoMode,
    isOnline,
    pendingSyncCount,
    syncReauthRequired,
    loadAccountData,
  ]);
}
