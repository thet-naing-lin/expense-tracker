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
import { DEFAULT_BUDGET_CONFIG } from '../lib/expenseService.js';
import { trackEvent } from '../lib/usageTracker.js';
import { getCurrentYearMonth } from '../lib/expenses.js';
import {
  DEFAULT_GOLD_SETTINGS,
  normalizeGoldSettings,
  sortGoldTransactionsNewestFirst,
} from '../lib/gold.js';
import {
  clearOfflineSession,
  getCachedSnapshot,
  getOutboxOps,
} from '../lib/offlineDb.js';
import { supabase } from '../lib/supabaseClient.js';
import {
  createDefaultSettingsSnapshot,
  isNavigatorOnline,
  isNetworkError,
  overlayPendingOpsOnSnapshot,
  syncAccount,
} from '../lib/syncEngine.js';
import {
  sortExpensesNewestFirst,
  sortIncomesNewestFirst,
} from '../lib/workspaceUtils.js';
import { useAuthSession, useConnectivitySync } from './sync/useAuthSession.js';
import { useHybridWrite } from './sync/useHybridWrite.js';

export function useAuthAndSync({
  t,
  showToast,
  showConflictToast,
  onEnterDemoReset,
  onSignOutReset,
}) {
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [syncReauthRequired, setSyncReauthRequired] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);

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
  const [accountDataReadyUserId, setAccountDataReadyUserId] = useState(null);

  const resetAccountState = useCallback(() => {
    setAccountDataReadyUserId(null);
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

  const {
    authLoading,
    session,
    setSession,
    offlineSession,
    setOfflineSession,
    isOnline,
    setIsOnline,
    passwordRecoveryMode,
    setPasswordRecoveryMode,
  } = useAuthSession({
    t,
    showToast,
    resetAccountState,
    setSyncReauthRequired,
  });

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

      let syncSucceeded = false;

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
        } else if (result.status === 'synced' || result.status === 'partial') {
          syncSucceeded = true;
          if (result.status === 'synced') {
            setSyncReauthRequired(false);
            if (result.conflicts?.length > 0) {
              showConflictToast(result.conflicts);
            } else if (notifyOfflineSynced && pendingBefore.length > 0) {
              showToast(
                t('toastOfflineChangesSynced', { count: pendingBefore.length })
              );
            }
          } else if (!silent) {
            showToast(result.error?.message || t('errSyncExpenses'), 'error');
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
        if (
          activeUserIdRef.current === userId &&
          (syncSucceeded || Boolean(cached))
        ) {
          setAccountDataReadyUserId(userId);
        }
      }
    },
    [activeUserEmail, applySnapshotToState, showConflictToast, showToast, t]
  );

  useEffect(() => {
    if (!activeUserId || isDemoMode) return;
    loadAccountData(activeUserId);
  }, [activeUserId, isDemoMode, loadAccountData]);

  useConnectivitySync({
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
  });

  const { commitHybridWrite, buildNextSettings, persistSettings } =
    useHybridWrite({
      activeUserIdRef,
      activeUserEmailRef,
      sessionRef,
      snapshotRef,
      lastSyncedSettingsRef,
      applySnapshotToState,
      loadAccountData,
      setPendingSyncCount,
      setSyncReauthRequired,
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
    });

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
    trackEvent('demo-entered', 'Entered Demo Mode');
    showToast(t('toastDemoActive'));
  }

  async function handleSignOut() {
    if (isDemoMode) {
      trackEvent('demo-exited', 'Exited Demo Mode');
      setIsDemoMode(false);
      resetAccountState();
      onSignOutReset?.(getCurrentYearMonth());
      return;
    }

    trackEvent('sign-out', 'Signed Out');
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
    accountDataReadyUserId,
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
