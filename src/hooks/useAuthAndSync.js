import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_DISPLAY_CURRENCY,
  DEFAULT_EXCHANGE_RATES,
} from '../lib/constants.js';
import {
  createInitialDemoExpenses,
  createInitialDemoGoldTransactions,
  createInitialDemoIncomes,
  createInitialDemoSavingsGoals,
  createInitialDemoSettings,
} from '../lib/demoData.js';
import {
  DEFAULT_BUDGET_CONFIG,
  normalizeCustomCategories,
} from '../lib/expenseService.js';
import { getCurrentYearMonth } from '../lib/expenses.js';
import {
  DEFAULT_GOLD_SETTINGS,
  normalizeGoldSettings,
  sortGoldTransactionsNewestFirst,
} from '../lib/gold.js';
import {
  clearOfflineSession,
  enqueueOutboxOp,
  getCachedSnapshot,
  getOutboxOps,
  getSavedOfflineSession,
  removeOutboxOp,
  saveCachedSnapshot,
  saveOfflineSession,
} from '../lib/offlineDb.js';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient.js';
import {
  createDefaultSettingsSnapshot,
  flushOutbox,
  isNavigatorOnline,
  isNetworkError,
  overlayPendingOpsOnSnapshot,
  syncAccount,
} from '../lib/syncEngine.js';
import {
  sortExpensesNewestFirst,
  sortIncomesNewestFirst,
} from '../lib/workspaceUtils.js';

function isNonRetryableSchemaOrValidationError(error) {
  const code = String(error?.code || '');
  const msg = String(error?.message || '').toLowerCase();
  return (
    code === '23514' ||
    code === '22P02' ||
    code === '42703' ||
    code === '42P01' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('schema.sql')
  );
}

export function useAuthAndSync({
  t,
  showToast,
  showConflictToast,
  onEnterDemoReset,
  onSignOutReset,
}) {
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);
  const [session, setSession] = useState(null);
  const [offlineSession, setOfflineSession] = useState(null);
  const [isOnline, setIsOnline] = useState(() => isNavigatorOnline());
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [syncReauthRequired, setSyncReauthRequired] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState(false);

  const [expenses, setExpenses] = useState([]);
  const [incomes, setIncomes] = useState([]);
  const [savingsGoals, setSavingsGoals] = useState([]);
  const [goldTransactions, setGoldTransactions] = useState([]);
  const [customCategories, setCustomCategories] = useState([]);
  const [goldSettings, setGoldSettings] = useState(DEFAULT_GOLD_SETTINGS);
  const [displayCurrency, setDisplayCurrency] = useState(DEFAULT_DISPLAY_CURRENCY);
  const [exchangeRates, setExchangeRates] = useState(DEFAULT_EXCHANGE_RATES);
  const [monthlySavingsGoal, setMonthlySavingsGoal] = useState(0);
  const [monthlySavingsGoalCurrency, setMonthlySavingsGoalCurrency] = useState(
    DEFAULT_DISPLAY_CURRENCY
  );
  const [monthlySpendingBudget, setMonthlySpendingBudget] = useState(0);
  const [monthlySpendingBudgetCurrency, setMonthlySpendingBudgetCurrency] =
    useState(DEFAULT_DISPLAY_CURRENCY);
  const [spendingBudgetConfig, setSpendingBudgetConfig] = useState(
    DEFAULT_BUDGET_CONFIG
  );
  const [spendingBudgetEntries, setSpendingBudgetEntries] = useState([]);
  const [schemaNeedsUpdate, setSchemaNeedsUpdate] = useState(false);
  const [missingClientTimestamp, setMissingClientTimestamp] = useState(false);

  const snapshotRef = useRef({
    expenses: [],
    incomes: [],
    savingsGoals: [],
    goldTransactions: [],
    settings: createDefaultSettingsSnapshot(),
    schemaNeedsUpdate: false,
    missingClientTimestamp: false,
    lastSyncedAt: null,
  });
  const lastSyncedSettingsRef = useRef(createDefaultSettingsSnapshot());

  const [dataLoading, setDataLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const activeUserId = session?.user?.id || offlineSession?.userId || null;
  const activeUserEmail = isDemoMode
    ? t('demoSessionLabel')
    : session?.user?.email || offlineSession?.email || t('authenticatedUserLabel');

  const sessionRef = useRef(session);
  sessionRef.current = session;
  const activeUserIdRef = useRef(activeUserId);
  activeUserIdRef.current = activeUserId;
  const activeUserEmailRef = useRef(activeUserEmail);
  activeUserEmailRef.current = activeUserEmail;

  const resetAccountState = useCallback(() => {
    setExpenses([]);
    setIncomes([]);
    setSavingsGoals([]);
    setGoldTransactions([]);
    setCustomCategories([]);
    setGoldSettings(DEFAULT_GOLD_SETTINGS);
    setDisplayCurrency(DEFAULT_DISPLAY_CURRENCY);
    setExchangeRates(DEFAULT_EXCHANGE_RATES);
    setMonthlySavingsGoal(0);
    setMonthlySavingsGoalCurrency(DEFAULT_DISPLAY_CURRENCY);
    setMonthlySpendingBudget(0);
    setMonthlySpendingBudgetCurrency(DEFAULT_DISPLAY_CURRENCY);
    setSpendingBudgetConfig(DEFAULT_BUDGET_CONFIG);
    setSpendingBudgetEntries([]);
    setSchemaNeedsUpdate(false);
    setMissingClientTimestamp(false);
    setPendingSyncCount(0);
    setSyncReauthRequired(false);
    const emptySettings = createDefaultSettingsSnapshot();
    snapshotRef.current = {
      expenses: [],
      incomes: [],
      savingsGoals: [],
      goldTransactions: [],
      settings: emptySettings,
      schemaNeedsUpdate: false,
      missingClientTimestamp: false,
      lastSyncedAt: null,
    };
    lastSyncedSettingsRef.current = emptySettings;
  }, []);

  const applySnapshotToState = useCallback(
    (snapshot, { fromServer = false } = {}) => {
      if (!snapshot) return;
      const nextExpenses = sortExpensesNewestFirst(snapshot.expenses || []);
      const nextIncomes = sortIncomesNewestFirst(snapshot.incomes || []);
      const nextGoals = snapshot.savingsGoals || [];
      const nextGoldTransactions = sortGoldTransactionsNewestFirst(
        snapshot.goldTransactions || []
      );
      const nextSettings = snapshot.settings || createDefaultSettingsSnapshot();
      const nextDisplayCurrency =
        nextSettings.display_currency || DEFAULT_DISPLAY_CURRENCY;

      setExpenses(nextExpenses);
      setIncomes(nextIncomes);
      setSavingsGoals(nextGoals);
      setGoldTransactions(nextGoldTransactions);
      setCustomCategories(nextSettings.custom_categories || []);
      setGoldSettings(normalizeGoldSettings(nextSettings.gold_settings));
      setDisplayCurrency(nextDisplayCurrency);
      setExchangeRates(nextSettings.exchange_rates || DEFAULT_EXCHANGE_RATES);
      setMonthlySavingsGoal(nextSettings.monthly_savings_goal ?? 0);
      setMonthlySavingsGoalCurrency(
        nextSettings.monthly_savings_goal_currency || nextDisplayCurrency
      );
      setMonthlySpendingBudget(nextSettings.monthly_spending_budget ?? 0);
      setMonthlySpendingBudgetCurrency(
        nextSettings.monthly_spending_budget_currency || nextDisplayCurrency
      );
      setSpendingBudgetConfig(
        nextSettings.spending_budget_config || DEFAULT_BUDGET_CONFIG
      );
      setSpendingBudgetEntries(nextSettings.spending_budget_entries || []);
      setSchemaNeedsUpdate(Boolean(snapshot.schemaNeedsUpdate));
      setMissingClientTimestamp(Boolean(snapshot.missingClientTimestamp));

      snapshotRef.current = {
        expenses: nextExpenses,
        incomes: nextIncomes,
        savingsGoals: nextGoals,
        goldTransactions: nextGoldTransactions,
        settings: nextSettings,
        schemaNeedsUpdate: Boolean(snapshot.schemaNeedsUpdate),
        missingClientTimestamp: Boolean(snapshot.missingClientTimestamp),
        lastSyncedAt: snapshot.lastSyncedAt || snapshotRef.current.lastSyncedAt,
      };
      if (fromServer) {
        lastSyncedSettingsRef.current = nextSettings;
      }
    },
    []
  );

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
  }, [showToast, resetAccountState, t]);

  const loadAccountData = useCallback(
    async (
      userId,
      { silent = false, notifyOfflineSynced = false } = {}
    ) => {
      if (!userId) return;

      const cached = await getCachedSnapshot(userId);
      const pendingBefore = await getOutboxOps(userId);
      setPendingSyncCount(pendingBefore.length);

      if (cached) {
        if (cached.settings && !lastSyncedSettingsRef.current?.updated_at) {
          lastSyncedSettingsRef.current = cached.settings;
        }
        const overlaid = overlayPendingOpsOnSnapshot(cached, pendingBefore);
        applySnapshotToState(overlaid, {
          fromServer: pendingBefore.length === 0,
        });
        setDataLoading(false);
        setIsRefreshing(true);
      } else if (silent) {
        setIsRefreshing(true);
      } else {
        setDataLoading(true);
      }

      try {
        const result = await syncAccount(userId, {
          email: activeUserEmail,
        });

        if (result.snapshot) {
          applySnapshotToState(result.snapshot, {
            fromServer: result.status === 'synced',
          });
        }
        setPendingSyncCount(result.pendingCount ?? 0);

        if (result.status === 'auth_required') {
          setSyncReauthRequired(true);
        } else if (result.status === 'synced') {
          setSyncReauthRequired(false);
          if (result.conflicts?.length > 0) {
            showConflictToast(result.conflicts);
          } else if (notifyOfflineSynced && pendingBefore.length > 0) {
            showToast(
              t('toastOfflineChangesSynced', { count: pendingBefore.length })
            );
          }
        } else if (result.status === 'error' && !silent) {
          showToast(
            result.error?.message || t('errSyncExpenses'),
            'error'
          );
        }
      } catch (err) {
        if (!cached) {
          showToast(err?.message || t('errSyncExpenses'), 'error');
        }
      } finally {
        setDataLoading(false);
        setIsRefreshing(false);
      }
    },
    [activeUserEmail, applySnapshotToState, showConflictToast, showToast, t]
  );

  useEffect(() => {
    if (!activeUserId || isDemoMode) return;
    loadAccountData(activeUserId);
  }, [activeUserId, isDemoMode, loadAccountData]);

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
  }, [activeUserId, session, isDemoMode, loadAccountData, showToast, t]);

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

  function handleEnterDemo() {
    const demoSettings = createInitialDemoSettings();
    setIsDemoMode(true);
    setExpenses(sortExpensesNewestFirst(createInitialDemoExpenses()));
    setIncomes(sortIncomesNewestFirst(createInitialDemoIncomes()));
    setSavingsGoals(createInitialDemoSavingsGoals());
    setGoldTransactions(
      sortGoldTransactionsNewestFirst(createInitialDemoGoldTransactions())
    );
    setCustomCategories(demoSettings.custom_categories || []);
    setGoldSettings(normalizeGoldSettings(demoSettings.gold_settings));
    setDisplayCurrency(demoSettings.display_currency);
    setExchangeRates(demoSettings.exchange_rates);
    setMonthlySavingsGoal(demoSettings.monthly_savings_goal);
    setMonthlySavingsGoalCurrency(demoSettings.monthly_savings_goal_currency);
    setMonthlySpendingBudget(demoSettings.monthly_spending_budget ?? 0);
    setMonthlySpendingBudgetCurrency(
      demoSettings.monthly_spending_budget_currency ||
        demoSettings.display_currency
    );
    setSpendingBudgetConfig(
      demoSettings.spending_budget_config || DEFAULT_BUDGET_CONFIG
    );
    setSpendingBudgetEntries(demoSettings.spending_budget_entries || []);
    onEnterDemoReset?.(getCurrentYearMonth());
    setSchemaNeedsUpdate(false);
    showToast(t('toastDemoActive'));
  }

  async function handleSignOut() {
    if (isDemoMode) {
      setIsDemoMode(false);
      resetAccountState();
      onSignOutReset?.(getCurrentYearMonth());
      return;
    }

    setOfflineSession(null);
    await clearOfflineSession();
    if (supabase && isNavigatorOnline()) {
      const { error } = await supabase.auth.signOut();
      if (error && !isNetworkError(error)) {
        showToast(error.message, 'error');
      }
    }
    setSession(null);
    resetAccountState();
  }

  async function handleReauthenticate() {
    // Keep IndexedDB snapshot and pending outbox intact while returning to AuthView
    setOfflineSession(null);
    setSession(null);
    setSyncReauthRequired(false);
  }

  const commitHybridWrite = useCallback(
    async ({ nextSnapshot, ops, fromServerSettings = false }) => {
      const currentUserId = activeUserIdRef.current;
      const currentUserEmail = activeUserEmailRef.current;
      const currentSession = sessionRef.current;

      if (!currentUserId) {
        return { synced: false, conflicts: [] };
      }

      const normalizedSnapshot = {
        ...nextSnapshot,
        userId: currentUserId,
        email: currentUserEmail,
        expenses: sortExpensesNewestFirst(nextSnapshot.expenses || []),
        incomes: sortIncomesNewestFirst(nextSnapshot.incomes || []),
      };

      applySnapshotToState(normalizedSnapshot, { fromServer: false });
      await saveCachedSnapshot(currentUserId, normalizedSnapshot);

      const enqueuedIds = [];
      for (const op of ops) {
        const savedOp = await enqueueOutboxOp(currentUserId, op);
        if (savedOp?.opId) {
          enqueuedIds.push(savedOp.opId);
        }
      }

      const pendingOps = await getOutboxOps(currentUserId);
      setPendingSyncCount(pendingOps.length);

      if (!isNavigatorOnline() || !currentSession?.user?.id) {
        return { synced: false, conflicts: [] };
      }

      const pushResult = await flushOutbox(currentUserId);
      const remainingAfter = await getOutboxOps(currentUserId);
      setPendingSyncCount(remainingAfter.length);

      if (pushResult.status === 'synced') {
        setSyncReauthRequired(false);
        if (pushResult.conflicts.length > 0) {
          await loadAccountData(currentUserId, { silent: true });
          return { synced: true, conflicts: pushResult.conflicts };
        }

        let reconciledExpenses = normalizedSnapshot.expenses;
        let reconciledIncomes = normalizedSnapshot.incomes;
        let reconciledGoals = normalizedSnapshot.savingsGoals;
        let reconciledGold = normalizedSnapshot.goldTransactions || [];
        for (const item of pushResult.updatedRecords || []) {
          if (item.entity === 'expense') {
            reconciledExpenses = reconciledExpenses.map((e) =>
              e.id === item.record.id ? item.record : e
            );
          } else if (item.entity === 'income') {
            reconciledIncomes = reconciledIncomes.map((i) =>
              i.id === item.record.id ? item.record : i
            );
          } else if (item.entity === 'savings_goal') {
            reconciledGoals = reconciledGoals.map((g) =>
              g.id === item.record.id ? item.record : g
            );
          } else if (item.entity === 'gold_transaction') {
            reconciledGold = reconciledGold.map((g) =>
              g.id === item.record.id ? item.record : g
            );
          }
        }

        const syncedSnapshot = {
          ...normalizedSnapshot,
          expenses: sortExpensesNewestFirst(reconciledExpenses),
          incomes: sortIncomesNewestFirst(reconciledIncomes),
          savingsGoals: reconciledGoals,
          goldTransactions: sortGoldTransactionsNewestFirst(reconciledGold),
          settings: pushResult.updatedSettings || normalizedSnapshot.settings,
          lastSyncedAt: new Date().toISOString(),
        };
        applySnapshotToState(syncedSnapshot, {
          fromServer: Boolean(fromServerSettings || pushResult.updatedSettings),
        });
        await saveCachedSnapshot(currentUserId, syncedSnapshot);
        return { synced: true, conflicts: [] };
      }

      if (pushResult.status === 'auth_required') {
        setSyncReauthRequired(true);
        return { synced: false, conflicts: [] };
      }

      if (pushResult.status === 'offline') {
        return { synced: false, conflicts: [] };
      }

      if (
        pushResult.error &&
        isNonRetryableSchemaOrValidationError(pushResult.error)
      ) {
        for (const id of enqueuedIds) {
          await removeOutboxOp(id);
        }
        await loadAccountData(currentUserId, { silent: true });
        throw pushResult.error;
      }

      return { synced: false, conflicts: [] };
    },
    [applySnapshotToState, loadAccountData]
  );

  const buildNextSettings = useCallback(
    (overrides) => {
      const current =
        snapshotRef.current.settings || createDefaultSettingsSnapshot();
      const next = {
        ...current,
        display_currency: displayCurrency,
        exchange_rates: exchangeRates,
        monthly_savings_goal: monthlySavingsGoal,
        monthly_savings_goal_currency: monthlySavingsGoalCurrency,
        monthly_spending_budget: monthlySpendingBudget,
        monthly_spending_budget_currency: monthlySpendingBudgetCurrency,
        spending_budget_config: spendingBudgetConfig,
        spending_budget_entries: spendingBudgetEntries,
        custom_categories: customCategories,
        gold_settings: goldSettings,
        ...overrides,
        updated_at: new Date().toISOString(),
      };
      if (overrides?.custom_categories !== undefined) {
        next.custom_categories = normalizeCustomCategories(
          overrides.custom_categories
        );
      }
      if (overrides?.gold_settings !== undefined) {
        next.gold_settings = normalizeGoldSettings(overrides.gold_settings);
      }
      return next;
    },
    [
      displayCurrency,
      exchangeRates,
      monthlySavingsGoal,
      monthlySavingsGoalCurrency,
      monthlySpendingBudget,
      monthlySpendingBudgetCurrency,
      spendingBudgetConfig,
      spendingBudgetEntries,
      customCategories,
      goldSettings,
    ]
  );

  const persistSettings = useCallback(
    async (overrides, changedKeys = null) => {
      const baseSettings =
        lastSyncedSettingsRef.current || snapshotRef.current.settings;
      const nextSettings = buildNextSettings(overrides);
      const nextSnapshot = {
        ...snapshotRef.current,
        settings: nextSettings,
      };
      const keys = changedKeys || Object.keys(overrides || {});

      const result = await commitHybridWrite({
        nextSnapshot,
        ops: [
          {
            entity: 'user_settings',
            action: 'upsert',
            payload: nextSettings,
            baseData: baseSettings,
            changedKeys: keys,
            clientUpdatedAt: nextSettings.updated_at,
          },
        ],
        fromServerSettings: true,
      });

      return {
        saved: snapshotRef.current.settings || nextSettings,
        ...result,
      };
    },
    [buildNextSettings, commitHybridWrite]
  );

  return {
    authLoading,
    session,
    setSession,
    setOfflineSession,
    isOnline,
    pendingSyncCount,
    setPendingSyncCount,
    syncReauthRequired,
    isDemoMode,
    passwordRecoveryMode,
    setPasswordRecoveryMode,
    dataLoading,
    isRefreshing,
    activeUserId,
    activeUserEmail,
    expenses,
    setExpenses,
    incomes,
    setIncomes,
    savingsGoals,
    setSavingsGoals,
    goldTransactions,
    setGoldTransactions,
    customCategories,
    setCustomCategories,
    goldSettings,
    setGoldSettings,
    displayCurrency,
    setDisplayCurrency,
    exchangeRates,
    setExchangeRates,
    monthlySavingsGoal,
    setMonthlySavingsGoal,
    monthlySavingsGoalCurrency,
    setMonthlySavingsGoalCurrency,
    monthlySpendingBudget,
    setMonthlySpendingBudget,
    monthlySpendingBudgetCurrency,
    setMonthlySpendingBudgetCurrency,
    spendingBudgetConfig,
    setSpendingBudgetConfig,
    spendingBudgetEntries,
    setSpendingBudgetEntries,
    schemaNeedsUpdate,
    missingClientTimestamp,
    snapshotRef,
    lastSyncedSettingsRef,
    resetAccountState,
    applySnapshotToState,
    loadAccountData,
    commitHybridWrite,
    buildNextSettings,
    persistSettings,
    handleEnterDemo,
    handleSignOut,
    handleReauthenticate,
  };
}
