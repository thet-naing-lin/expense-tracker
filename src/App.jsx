import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Loader2, RefreshCw, Sparkles, WifiOff } from 'lucide-react';
import { AccountDataModal } from './components/AccountDataModal.jsx';
import { AuthView } from './components/AuthView.jsx';
import { BudgetBreakdownSection } from './components/BudgetBreakdownSection.jsx';
import { CategoriesModal } from './components/CategoriesModal.jsx';
import { CategoryChart } from './components/CategoryChart.jsx';
import { CurrencySettingsModal } from './components/CurrencySettingsModal.jsx';
import { DailyExpensesSection } from './components/DailyExpensesSection.jsx';
import { EndBudgetCycleModal } from './components/EndBudgetCycleModal.jsx';
import { ExpenseList } from './components/ExpenseList.jsx';
import { ExpenseModal } from './components/ExpenseModal.jsx';
import { ExportModal } from './components/ExportModal.jsx';
import { FilterBar } from './components/FilterBar.jsx';
import { GoldSettingsModal } from './components/GoldSettingsModal.jsx';
import { GoldTransactionModal } from './components/GoldTransactionModal.jsx';
import { GoldVaultSection } from './components/GoldVaultSection.jsx';
import { Header } from './components/Header.jsx';
import { IncomeModal } from './components/IncomeModal.jsx';
import { IncomeSection } from './components/IncomeSection.jsx';
import { MonthlyBudgetModal } from './components/MonthlyBudgetModal.jsx';
import { MonthlyGoalModal } from './components/MonthlyGoalModal.jsx';
import {
  MobileBottomBar,
  TabletViewTabs,
} from './components/NavigationTabs.jsx';
import { SavingsGoalModal } from './components/SavingsGoalModal.jsx';
import { SavingsSection } from './components/SavingsSection.jsx';
import { StatusBanner } from './components/StatusBanner.jsx';
import { SummaryCards } from './components/SummaryCards.jsx';
import { Toast } from './components/Toast.jsx';
import {
  DEFAULT_DISPLAY_CURRENCY,
  DEFAULT_EXCHANGE_RATES,
  getKnownCategoryNames,
} from './lib/constants.js';
import { convertAmount } from './lib/currency.js';
import {
  createInitialDemoExpenses,
  createInitialDemoGoldTransactions,
  createInitialDemoIncomes,
  createInitialDemoSavingsGoals,
  createInitialDemoSettings,
} from './lib/demoData.js';
import {
  calculateGoldPortfolio,
  DEFAULT_GOLD_SETTINGS,
  formatGoldWeight,
  getGoldTxCashAmount,
  normalizeGoldSettings,
  sanitizeGoldTransactionPayload,
  sortGoldTransactionsNewestFirst,
} from './lib/gold.js';
import {
  clearAllUserData,
  DEFAULT_BUDGET_CONFIG,
  deleteCurrentUserAccount,
  normalizeBudgetConfig,
  normalizeBudgetEntries,
  normalizeCustomCategories,
  sanitizeExpensePayload,
  sanitizeIncomePayload,
  sanitizeSavingsGoalPayload,
  saveUserSettings,
} from './lib/expenseService.js';
import {
  clearCachedSnapshot,
  clearOfflineSession,
  clearOutboxForUser,
  enqueueOutboxOp,
  generateUuid,
  getCachedSnapshot,
  getOutboxOps,
  getSavedOfflineSession,
  removeOutboxOp,
  saveCachedSnapshot,
  saveOfflineSession,
} from './lib/offlineDb.js';
import {
  createDefaultSettingsSnapshot,
  flushOutbox,
  isNavigatorOnline,
  isNetworkError,
  overlayPendingOpsOnSnapshot,
  syncAccount,
} from './lib/syncEngine.js';
import {
  buildBudgetCycleHistory,
  buildBudgetListItems,
  calculateDailySpendingSummary,
  calculateDashboardStats,
  calculateIncomeStats,
  calculateMonthlyComparison,
  calculatePeriodBudgetBreakdown,
  calculateSavingsGoalsSummary,
  filterExpenses,
  getAvailableMonths,
  getCurrentYearMonth,
  getTodayLocalDate,
  mergeExpenseAndBudgetListItems,
  reconcileIncomesWithLinkedExpenses,
  reconcileOrphanedBudgetEntries,
  resolveActiveBudgetPeriod,
  resolveTargetBudgetCycleForDate,
  sumBudgetEntriesInPeriod,
} from './lib/expenses.js';
import { I18nProvider, useI18n } from './lib/I18nContext.jsx';
import { isSupabaseConfigured, supabase } from './lib/supabaseClient.js';
import { applyTheme, getInitialTheme } from './lib/theme.js';

function sortExpensesNewestFirst(list) {
  return [...list].sort((a, b) => {
    const dateCmp = (b.expense_date || '').localeCompare(a.expense_date || '');
    if (dateCmp !== 0) return dateCmp;
    return (b.created_at || '').localeCompare(a.created_at || '');
  });
}

function sortIncomesNewestFirst(list) {
  return [...list].sort((a, b) => {
    const dateCmp = (b.income_date || '').localeCompare(a.income_date || '');
    if (dateCmp !== 0) return dateCmp;
    return (b.created_at || '').localeCompare(a.created_at || '');
  });
}

function syncLinkedIncomesForEditedExpense(
  incomesList,
  expenseId,
  cleanExpense,
  now
) {
  let changed = false;
  const updatedOps = [];
  const nextIncomes = (incomesList || []).map((inc) => {
    if (inc.linked_savings_expense_id !== expenseId) return inc;

    const isDeposit =
      cleanExpense.category === 'Savings' &&
      cleanExpense.savings_type === 'deposit';

    let candidate;
    if (isDeposit) {
      const spendingAmt = Number(inc.spending_amount || 0);
      const totalAmt = Number(inc.amount || 0);
      const nextSavedAmt =
        cleanExpense.currency === inc.currency &&
        cleanExpense.amount + spendingAmt <= totalAmt + 0.0001
          ? Number(cleanExpense.amount.toFixed(4))
          : Number(inc.saved_amount || 0);
      candidate = sanitizeIncomePayload({
        amount: inc.amount,
        currency: inc.currency,
        source: inc.source,
        income_date: inc.income_date,
        note: inc.note,
        saved_amount: nextSavedAmt,
        spending_amount: inc.spending_amount,
        savings_source:
          cleanExpense.savings_source === 'monthly' ? 'monthly' : 'extra',
        savings_goal_id: cleanExpense.savings_goal_id || null,
        linked_savings_expense_id: inc.linked_savings_expense_id,
        linked_budget_entry_id: inc.linked_budget_entry_id,
      });
    } else {
      candidate = sanitizeIncomePayload({
        amount: inc.amount,
        currency: inc.currency,
        source: inc.source,
        income_date: inc.income_date,
        note: inc.note,
        saved_amount: 0,
        spending_amount: inc.spending_amount,
        savings_source: inc.savings_source,
        savings_goal_id: null,
        linked_savings_expense_id: null,
        linked_budget_entry_id: inc.linked_budget_entry_id,
      });
    }

    const didChange =
      Number(inc.saved_amount || 0) !== candidate.saved_amount ||
      inc.savings_source !== candidate.savings_source ||
      (inc.savings_goal_id || null) !== (candidate.savings_goal_id || null) ||
      (inc.linked_savings_expense_id || null) !==
        (candidate.linked_savings_expense_id || null);

    if (!didChange) return inc;

    changed = true;
    updatedOps.push({
      entity: 'income',
      action: 'update',
      recordId: inc.id,
      payload: candidate,
      baseUpdatedAt: inc.updated_at || null,
      clientUpdatedAt: now,
    });

    return {
      ...inc,
      ...candidate,
      updated_at: now,
    };
  });

  return { changed, nextIncomes, updatedOps };
}

function AppContent() {
  const { t, locale } = useI18n();
  const [theme, setTheme] = useState(getInitialTheme);
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);
  const [session, setSession] = useState(null);
  const [offlineSession, setOfflineSession] = useState(null);
  const [isOnline, setIsOnline] = useState(() => isNavigatorOnline());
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

  const [selectedMonth, setSelectedMonth] = useState('ALL');
  const [selectedDate, setSelectedDate] = useState('ALL');
  const [dailyMonth, setDailyMonth] = useState(() => getCurrentYearMonth());
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedSavingsSource, setSelectedSavingsSource] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showBudgetInList, setShowBudgetInList] = useState(true);
  const [activeTab, setActiveTab] = useState('expenses');
  const [expenseScrollRequest, setExpenseScrollRequest] = useState(0);
  const tabScrollPositionsRef = useRef({});
  const pendingTabScrollRef = useRef(null);
  const expenseSectionRef = useRef(null);

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [presetExpenseDraft, setPresetExpenseDraft] = useState(null);
  const [selectedCategoryOverride, setSelectedCategoryOverride] = useState(null);
  const [savingExpense, setSavingExpense] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [categoriesModalOpen, setCategoriesModalOpen] = useState(false);
  const [categoriesOpenedFromExpense, setCategoriesOpenedFromExpense] =
    useState(false);
  const [savingCategories, setSavingCategories] = useState(false);

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [savingGoal, setSavingGoal] = useState(false);
  const [deletingGoalId, setDeletingGoalId] = useState(null);

  const [monthlyGoalModalOpen, setMonthlyGoalModalOpen] = useState(false);
  const [savingMonthlyGoal, setSavingMonthlyGoal] = useState(false);

  const [monthlyBudgetModalOpen, setMonthlyBudgetModalOpen] = useState(false);
  const [endCycleModalOpen, setEndCycleModalOpen] = useState(false);
  const [monthlyBudgetInitialMode, setMonthlyBudgetInitialMode] = useState('set');
  const [monthlyBudgetPresetDate, setMonthlyBudgetPresetDate] = useState(null);
  const [monthlyBudgetWeekRange, setMonthlyBudgetWeekRange] = useState(null);
  const [monthlyBudgetInitialEntryId, setMonthlyBudgetInitialEntryId] =
    useState(null);
  const [savingMonthlyBudget, setSavingMonthlyBudget] = useState(false);
  const [deletingBudgetId, setDeletingBudgetId] = useState(null);

  const [currencyModalOpen, setCurrencyModalOpen] = useState(false);
  const [savingRates, setSavingRates] = useState(false);

  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportModalTab, setExportModalTab] = useState('export');
  const [importingData, setImportingData] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState(false);
  const [clearingData, setClearingData] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [incomeModalOpen, setIncomeModalOpen] = useState(false);
  const [editingIncome, setEditingIncome] = useState(null);
  const [savingIncome, setSavingIncome] = useState(false);
  const [deletingIncomeId, setDeletingIncomeId] = useState(null);

  const [goldTxModalOpen, setGoldTxModalOpen] = useState(false);
  const [goldTxInitialType, setGoldTxInitialType] = useState('buy');
  const [editingGoldTx, setEditingGoldTx] = useState(null);
  const [savingGoldTx, setSavingGoldTx] = useState(false);
  const [deletingGoldId, setDeletingGoldId] = useState(null);
  const [goldSettingsModalOpen, setGoldSettingsModalOpen] = useState(false);
  const [savingGoldSettings, setSavingGoldSettings] = useState(false);

  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
  }, []);

  const showConflictToast = useCallback(
    (conflicts) => {
      if (!Array.isArray(conflicts) || conflicts.length === 0) return;
      if (conflicts.length === 1) {
        const res = conflicts[0]?.resolution;
        if (res === 'remote_wins' || res === 'merged_remote_wins') {
          showToast(t('toastSyncConflictRemoteWon'));
          return;
        }
        if (res === 'local_wins' || res === 'merged_local_wins') {
          showToast(t('toastSyncConflictLocalWon'));
          return;
        }
      }
      showToast(t('toastSyncConflictsResolved', { count: conflicts.length }));
    },
    [showToast, t]
  );

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const activeUserId = session?.user?.id || offlineSession?.userId || null;
  const activeUserEmail = isDemoMode
    ? t('demoSessionLabel')
    : session?.user?.email || offlineSession?.email || 'Authenticated User';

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
          if (savedOffline?.userId && (!isNavigatorOnline() || isNetworkError(error))) {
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
        if (savedOffline?.userId && (!isNavigatorOnline() || isNetworkError(err))) {
          setOfflineSession(savedOffline);
        } else {
          showToast(err?.message || 'Unable to verify session.', 'error');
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
  }, [showToast, resetAccountState]);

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
            result.error?.message || 'Failed to sync your expenses.',
            'error'
          );
        }
      } catch (err) {
        if (!cached) {
          showToast(err?.message || 'Failed to sync your expenses.', 'error');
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
    setSelectedDate('ALL');
    setDailyMonth(getCurrentYearMonth());
    setSchemaNeedsUpdate(false);
    showToast(t('toastDemoActive'));
  }

  async function handleSignOut() {
    if (isDemoMode) {
      setIsDemoMode(false);
      resetAccountState();
      setSelectedMonth('ALL');
      setSelectedDate('ALL');
      setDailyMonth(getCurrentYearMonth());
      setSelectedCategory('ALL');
      setSelectedSavingsSource('ALL');
      setSearchQuery('');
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

  async function commitHybridWrite({
    nextSnapshot,
    ops,
    fromServerSettings = false,
  }) {
    if (!activeUserId) {
      return { synced: false, conflicts: [] };
    }

    const normalizedSnapshot = {
      ...nextSnapshot,
      userId: activeUserId,
      email: activeUserEmail,
      expenses: sortExpensesNewestFirst(nextSnapshot.expenses || []),
      incomes: sortIncomesNewestFirst(nextSnapshot.incomes || []),
    };

    applySnapshotToState(normalizedSnapshot, { fromServer: false });
    await saveCachedSnapshot(activeUserId, normalizedSnapshot);

    const enqueuedIds = [];
    for (const op of ops) {
      const savedOp = await enqueueOutboxOp(activeUserId, op);
      if (savedOp?.opId) {
        enqueuedIds.push(savedOp.opId);
      }
    }

    const pendingOps = await getOutboxOps(activeUserId);
    setPendingSyncCount(pendingOps.length);

    if (!isNavigatorOnline() || !session?.user?.id) {
      return { synced: false, conflicts: [] };
    }

    const pushResult = await flushOutbox(activeUserId);
    const remainingAfter = await getOutboxOps(activeUserId);
    setPendingSyncCount(remainingAfter.length);

    if (pushResult.status === 'synced') {
      setSyncReauthRequired(false);
      if (pushResult.conflicts.length > 0) {
        await loadAccountData(activeUserId, { silent: true });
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
      await saveCachedSnapshot(activeUserId, syncedSnapshot);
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
      await loadAccountData(activeUserId, { silent: true });
      throw pushResult.error;
    }

    return { synced: false, conflicts: [] };
  }

  function buildNextSettings(overrides) {
    const current = snapshotRef.current.settings || createDefaultSettingsSnapshot();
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
      next.custom_categories = normalizeCustomCategories(overrides.custom_categories);
    }
    if (overrides?.gold_settings !== undefined) {
      next.gold_settings = normalizeGoldSettings(overrides.gold_settings);
    }
    return next;
  }

  async function persistSettings(overrides, changedKeys = null) {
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
  }

  async function handleChangeDisplayCurrency(nextCurrency) {
    setDisplayCurrency(nextCurrency);

    if (isDemoMode) {
      showToast(t('toastCurrencySwitched', { currency: nextCurrency }));
      return;
    }

    if (!activeUserId) return;

    try {
      const { saved, synced, conflicts } = await persistSettings(
        { display_currency: nextCurrency },
        ['display_currency']
      );
      if (conflicts.length > 0) {
        showConflictToast(conflicts);
      } else if (synced) {
        showToast(t('toastCurrencySaved', { currency: saved.display_currency }));
      } else {
        showToast(t('toastSavedOffline'));
      }
    } catch (err) {
      showToast(
        err?.message || 'Could not save display currency preference.',
        'error'
      );
    }
  }

  async function handleSaveExchangeRates(nextRates) {
    setSavingRates(true);
    try {
      if (isDemoMode) {
        setExchangeRates(nextRates);
        setCurrencyModalOpen(false);
        showToast(t('toastRatesUpdatedDemo'));
        return;
      }

      const { synced, conflicts } = await persistSettings(
        { exchange_rates: nextRates },
        ['exchange_rates']
      );
      setCurrencyModalOpen(false);
      if (conflicts.length > 0) {
        showConflictToast(conflicts);
      } else {
        showToast(synced ? t('toastRatesSynced') : t('toastSavedOffline'));
      }
    } finally {
      setSavingRates(false);
    }
  }

  async function handleSaveMonthlyGoal({
    monthly_savings_goal,
    monthly_savings_goal_currency,
  }) {
    setSavingMonthlyGoal(true);
    try {
      if (isDemoMode) {
        setMonthlySavingsGoal(monthly_savings_goal);
        setMonthlySavingsGoalCurrency(monthly_savings_goal_currency);
        setMonthlyGoalModalOpen(false);
        showToast(
          monthly_savings_goal > 0
            ? t('toastMonthlyGoalUpdated')
            : t('toastMonthlyGoalCleared')
        );
        return;
      }

      const { saved, synced, conflicts } = await persistSettings(
        {
          monthly_savings_goal,
          monthly_savings_goal_currency,
        },
        ['monthly_savings_goal', 'monthly_savings_goal_currency']
      );
      setMonthlyGoalModalOpen(false);
      if (conflicts.length > 0) {
        showConflictToast(conflicts);
      } else if (!synced) {
        showToast(t('toastSavedOffline'));
      } else {
        showToast(
          saved.monthly_savings_goal > 0
            ? t('toastMonthlyGoalSynced')
            : t('toastMonthlyGoalCleared')
        );
      }
    } finally {
      setSavingMonthlyGoal(false);
    }
  }

  async function handleSaveMonthlyBudget({
    spending_budget_config,
    spending_budget_entries,
    monthly_spending_budget,
    monthly_spending_budget_currency,
    actionType = 'set',
    keepOpen = false,
  }) {
    setSavingMonthlyBudget(true);
    try {
      const nextConfig = spending_budget_config || DEFAULT_BUDGET_CONFIG;
      const nextEntries = Array.isArray(spending_budget_entries)
        ? spending_budget_entries
        : [];

      const toastKey =
        actionType === 'add'
          ? 'toastBudgetTopUpAdded'
          : actionType === 'updateEntry'
            ? 'toastBudgetEntryUpdated'
            : actionType === 'deleteEntry'
              ? 'toastBudgetEntryDeleted'
              : actionType === 'endCycle'
                ? 'toastCycleEndedStartedNew'
                : actionType === 'deleteHistory'
                  ? 'toastHistoryCycleRemoved'
                  : actionType === 'clear' || monthly_spending_budget <= 0
                    ? 'toastMonthlyBudgetCleared'
                    : isDemoMode
                      ? 'toastMonthlyBudgetUpdated'
                      : 'toastMonthlyBudgetSynced';

      if (isDemoMode) {
        setSpendingBudgetConfig(nextConfig);
        setSpendingBudgetEntries(nextEntries);
        setMonthlySpendingBudget(monthly_spending_budget);
        setMonthlySpendingBudgetCurrency(monthly_spending_budget_currency);
        if (!keepOpen) {
          setMonthlyBudgetModalOpen(false);
          setMonthlyBudgetPresetDate(null);
          setMonthlyBudgetWeekRange(null);
          setMonthlyBudgetInitialEntryId(null);
        }
        showToast(t(toastKey));
        return;
      }

      const { synced, conflicts } = await persistSettings(
        {
          spending_budget_config: nextConfig,
          spending_budget_entries: nextEntries,
          monthly_spending_budget,
          monthly_spending_budget_currency,
        },
        [
          'spending_budget_config',
          'spending_budget_entries',
          'monthly_spending_budget',
          'monthly_spending_budget_currency',
        ]
      );
      if (!keepOpen) {
        setMonthlyBudgetModalOpen(false);
        setMonthlyBudgetPresetDate(null);
        setMonthlyBudgetWeekRange(null);
        setMonthlyBudgetInitialEntryId(null);
      }
      if (conflicts.length > 0) {
        showConflictToast(conflicts);
      } else {
        showToast(synced ? t(toastKey) : t('toastSavedOffline'));
      }
    } finally {
      setSavingMonthlyBudget(false);
    }
  }

  async function handleEndBudgetCycle({
    closeDate,
    nextPeriodType,
    nextStartDate,
    nextEndDate,
    sameDayCutoff,
    startingAmount,
    startingCurrency,
    startingNote,
  }) {
    const nowMs = Date.now();
    const closedAtIso = new Date(nowMs).toISOString();
    const nextStartedAtIso = sameDayCutoff
      ? new Date(nowMs + 1).toISOString()
      : null;
    const archivedCycleId =
      spendingBudgetConfig?.cycle_id || `cycle-${nowMs}`;
    const newCycleId = `cycle-${nowMs + 2}`;

    const hadLegacyOnly =
      spendingBudgetEntries.length === 0 && budgetBreakdown?.totalBudget > 0;
    const baseEntries = getBudgetEntriesForTopUp(hadLegacyOnly);
    const closingIds = new Set(
      (budgetBreakdown?.entriesInPeriod || [])
        .filter((e) => e.id !== 'legacy-budget')
        .map((e) => e.id)
    );

    const stampedEntries = baseEntries.map((entry, idx) => {
      const matchesLegacy = hadLegacyOnly && idx === 0;
      if (closingIds.has(entry.id) || matchesLegacy) {
        return { ...entry, cycle_id: archivedCycleId };
      }
      return entry;
    });

    const activeStartDate = budgetBreakdown?.period?.startDate || closeDate;
    const archivedRecord = {
      id: archivedCycleId,
      period_type: spendingBudgetConfig?.period_type || 'ongoing',
      start_date: activeStartDate,
      end_date: closeDate >= activeStartDate ? closeDate : activeStartDate,
      closed_reason:
        budgetBreakdown?.isOverBudget || budgetBreakdown?.remaining <= 0
          ? 'used_up'
          : 'manual',
      ...(spendingBudgetConfig?.started_at
        ? { started_at: spendingBudgetConfig.started_at }
        : {}),
      ...(sameDayCutoff ? { closed_at: closedAtIso } : {}),
    };

    const existingHistory = Array.isArray(spendingBudgetConfig?.history)
      ? spendingBudgetConfig.history
      : [];
    const nextHistory = [
      archivedRecord,
      ...existingHistory.filter((item) => item.id !== archivedCycleId),
    ].slice(0, 100);

    const nextConfig = {
      period_type: nextPeriodType,
      start_date: nextPeriodType === 'monthly' ? null : nextStartDate,
      end_date: nextPeriodType === 'custom' ? nextEndDate : null,
      cycle_id: newCycleId,
      ...(nextStartedAtIso ? { started_at: nextStartedAtIso } : {}),
      history: nextHistory,
    };

    const nextEntries =
      startingAmount > 0
        ? [
            ...stampedEntries,
            {
              id: isDemoMode
                ? `budget-${nowMs + 3}`
                : `budget-${generateUuid()}`,
              amount: startingAmount,
              currency: startingCurrency || displayCurrency,
              entry_date: nextStartDate,
              note: startingNote || '',
              created_at: nextStartedAtIso || new Date(nowMs + 1).toISOString(),
              cycle_id: newCycleId,
            },
          ]
        : stampedEntries;

    const nextTotalInDisplay =
      startingAmount > 0
        ? convertAmount(
            startingAmount,
            startingCurrency || displayCurrency,
            displayCurrency,
            exchangeRates
          )
        : 0;

    await handleSaveMonthlyBudget({
      spending_budget_config: nextConfig,
      spending_budget_entries: nextEntries,
      monthly_spending_budget: Number(nextTotalInDisplay.toFixed(4)),
      monthly_spending_budget_currency: displayCurrency,
      actionType: 'endCycle',
    });
    setEndCycleModalOpen(false);
  }

  async function handleDeleteHistoryCycle(historyId) {
    const existingHistory = Array.isArray(spendingBudgetConfig?.history)
      ? spendingBudgetConfig.history
      : [];
    const nextHistory = existingHistory.filter((item) => item.id !== historyId);
    const nextConfig = { ...spendingBudgetConfig };
    if (nextHistory.length > 0) {
      nextConfig.history = nextHistory;
    } else {
      delete nextConfig.history;
    }

    const nextEntries = spendingBudgetEntries.filter(
      (entry) => entry.cycle_id !== historyId
    );
    const activeCycleId = nextConfig.cycle_id || null;
    const activePeriod = resolveActiveBudgetPeriod(
      nextConfig,
      todayDate,
      nextEntries
        .filter((e) => !e?.cycle_id || e.cycle_id === activeCycleId)
        .map((e) => e.entry_date)
    );
    const nextTotal = sumBudgetEntriesInPeriod(
      nextEntries,
      activePeriod.startDate,
      activePeriod.endDate,
      displayCurrency,
      exchangeRates,
      {
        cycleId: activeCycleId,
        startedAt: nextConfig.started_at || null,
      }
    );

    await handleSaveMonthlyBudget({
      spending_budget_config: nextConfig,
      spending_budget_entries: nextEntries,
      monthly_spending_budget: Number(nextTotal.toFixed(4)),
      monthly_spending_budget_currency: displayCurrency,
      actionType: 'deleteHistory',
      keepOpen: true,
    });
  }

  async function handleSaveCustomCategories(nextCategories, renameInfo) {
    setSavingCategories(true);
    try {
      const oldName = renameInfo?.oldName;
      const newName = renameInfo?.newName;

      if (isDemoMode) {
        setCustomCategories(nextCategories);
        if (oldName && newName) {
          setExpenses((prev) =>
            prev.map((exp) =>
              exp.category === oldName ? { ...exp, category: newName } : exp
            )
          );
          if (selectedCategory === oldName) {
            setSelectedCategory(newName);
          }
        }
        showToast(t('toastCategoriesUpdated'));
        return;
      }

      if (oldName && newName) {
        const nextExpenses = snapshotRef.current.expenses.map((exp) =>
          exp.category === oldName ? { ...exp, category: newName } : exp
        );
        if (selectedCategory === oldName) {
          setSelectedCategory(newName);
        }

        await commitHybridWrite({
          nextSnapshot: {
            ...snapshotRef.current,
            expenses: nextExpenses,
            custom_categories: nextCategories,
          },
          ops: [
            {
              entity: 'category_rename',
              action: 'rename',
              payload: { oldName, newName, nextCategories },
            },
          ],
        });
        showToast(t('toastCategoriesSynced'));
        return;
      }

      const { synced, conflicts } = await persistSettings(
        { custom_categories: nextCategories },
        ['custom_categories']
      );
      if (conflicts.length > 0) {
        showConflictToast(conflicts);
      } else {
        showToast(synced ? t('toastCategoriesSynced') : t('toastSavedOffline'));
      }
    } finally {
      setSavingCategories(false);
    }
  }

  async function handleRenameCategory(oldName, newName) {
    if (isDemoMode) {
      setExpenses((prev) =>
        prev.map((exp) =>
          exp.category === oldName ? { ...exp, category: newName } : exp
        )
      );
      if (selectedCategory === oldName) {
        setSelectedCategory(newName);
      }
      return;
    }

    const nextExpenses = snapshotRef.current.expenses.map((exp) =>
      exp.category === oldName ? { ...exp, category: newName } : exp
    );
    if (selectedCategory === oldName) {
      setSelectedCategory(newName);
    }

    await commitHybridWrite({
      nextSnapshot: {
        ...snapshotRef.current,
        expenses: nextExpenses,
      },
      ops: [
        {
          entity: 'category_rename',
          action: 'rename',
          payload: { oldName, newName },
        },
      ],
    });
  }

  async function handleSaveGoal(payload) {
    setSavingGoal(true);
    try {
      const clean = sanitizeSavingsGoalPayload(payload);
      const now = new Date().toISOString();

      if (isDemoMode) {
        if (editingGoal) {
          setSavingsGoals((prev) =>
            prev.map((g) => (g.id === editingGoal.id ? { ...g, ...clean } : g))
          );
          showToast(t('toastGoalUpdated'));
        } else {
          const created = {
            id: `goal-${Date.now()}`,
            user_id: 'demo-user',
            ...clean,
            created_at: now,
          };
          setSavingsGoals((prev) => [...prev, created]);
          showToast(t('toastGoalCreated'));
        }
        setGoalModalOpen(false);
        setEditingGoal(null);
        return;
      }

      const goalId = editingGoal ? editingGoal.id : generateUuid();
      const nextGoal = editingGoal
        ? { ...editingGoal, ...clean, updated_at: now }
        : {
            id: goalId,
            user_id: activeUserId,
            ...clean,
            created_at: now,
            updated_at: now,
          };

      const nextGoals = editingGoal
        ? snapshotRef.current.savingsGoals.map((g) =>
            g.id === goalId ? nextGoal : g
          )
        : [...snapshotRef.current.savingsGoals, nextGoal];

      const { synced, conflicts } = await commitHybridWrite({
        nextSnapshot: {
          ...snapshotRef.current,
          savingsGoals: nextGoals,
        },
        ops: [
          {
            entity: 'savings_goal',
            action: editingGoal ? 'update' : 'create',
            recordId: goalId,
            payload: clean,
            baseUpdatedAt: editingGoal?.updated_at || null,
            clientUpdatedAt: now,
          },
        ],
      });

      setGoalModalOpen(false);
      setEditingGoal(null);
      if (conflicts.length > 0) {
        showConflictToast(conflicts);
      } else if (!synced) {
        showToast(t('toastSavedOffline'));
      } else {
        showToast(editingGoal ? t('toastGoalUpdated') : t('toastGoalCreated'));
      }
    } finally {
      setSavingGoal(false);
    }
  }

  async function handleDeleteGoal(goalId) {
    setDeletingGoalId(goalId);
    try {
      if (isDemoMode) {
        setSavingsGoals((prev) => prev.filter((g) => g.id !== goalId));
        setExpenses((prev) =>
          prev.map((e) =>
            e.savings_goal_id === goalId ? { ...e, savings_goal_id: null } : e
          )
        );
        setIncomes((prev) =>
          prev.map((inc) =>
            inc.savings_goal_id === goalId
              ? { ...inc, savings_goal_id: null }
              : inc
          )
        );
        setGoldTransactions((prev) =>
          prev.map((g) =>
            g.savings_goal_id === goalId ? { ...g, savings_goal_id: null } : g
          )
        );
        showToast(t('toastGoalDeleted'));
        return;
      }

      const nextGoals = snapshotRef.current.savingsGoals.filter(
        (g) => g.id !== goalId
      );
      const nextExpenses = snapshotRef.current.expenses.map((e) =>
        e.savings_goal_id === goalId ? { ...e, savings_goal_id: null } : e
      );
      const nextIncomes = snapshotRef.current.incomes.map((inc) =>
        inc.savings_goal_id === goalId
          ? { ...inc, savings_goal_id: null }
          : inc
      );
      const nextGoldTransactions = (
        snapshotRef.current.goldTransactions || []
      ).map((g) =>
        g.savings_goal_id === goalId ? { ...g, savings_goal_id: null } : g
      );

      const { synced } = await commitHybridWrite({
        nextSnapshot: {
          ...snapshotRef.current,
          savingsGoals: nextGoals,
          expenses: nextExpenses,
          incomes: nextIncomes,
          goldTransactions: nextGoldTransactions,
        },
        ops: [
          {
            entity: 'savings_goal',
            action: 'delete',
            recordId: goalId,
          },
        ],
      });

      showToast(synced ? t('toastGoalDeletedPreserved') : t('toastSavedOffline'));
    } catch (err) {
      showToast(err?.message || 'Failed to delete savings goal.', 'error');
    } finally {
      setDeletingGoalId(null);
    }
  }

  function getBudgetEntriesForTopUp(shouldMaterializeLegacy = false) {
    const rawEntries = isDemoMode
      ? spendingBudgetEntries
      : snapshotRef.current.settings?.spending_budget_entries ||
        spendingBudgetEntries;
    const base = reconcileOrphanedBudgetEntries(
      Array.isArray(rawEntries) ? rawEntries : [],
      spendingBudgetConfig,
      todayDate
    );
    if (!shouldMaterializeLegacy || base.length > 0) {
      return base;
    }
    const legacyAmount = Number(
      isDemoMode
        ? monthlySpendingBudget
        : snapshotRef.current.settings?.monthly_spending_budget ??
          monthlySpendingBudget
    );
    if (!Number.isFinite(legacyAmount) || legacyAmount <= 0) {
      return base;
    }
    const legacyCurrency = isDemoMode
      ? monthlySpendingBudgetCurrency
      : snapshotRef.current.settings?.monthly_spending_budget_currency ??
        monthlySpendingBudgetCurrency;
    const activePeriod = resolveActiveBudgetPeriod(spendingBudgetConfig, todayDate);
    return [
      {
        id: `budget-legacy-${activePeriod.startDate}`,
        amount: Number(legacyAmount.toFixed(4)),
        currency: legacyCurrency || displayCurrency,
        entry_date: activePeriod.startDate,
        note: '',
        created_at: new Date().toISOString(),
      },
    ];
  }

  function findLinkedBudgetEntryId(entries, expense, allExpensesList = []) {
    if (!Array.isArray(entries) || !expense?.id) return null;
    const exactId = `budget-sav-${expense.id}`;
    if (entries.some((entry) => entry.id === exactId)) {
      return exactId;
    }
    if (
      expense.category === 'Savings' &&
      expense.savings_type === 'withdrawal'
    ) {
      const ownedBudgetIds = new Set(
        (Array.isArray(allExpensesList) ? allExpensesList : [])
          .filter((item) => item?.id && item.id !== expense.id)
          .map((item) => `budget-sav-${item.id}`)
      );
      const legacyMatch = entries.find(
        (entry) =>
          typeof entry.id === 'string' &&
          entry.id.startsWith('budget-sav-') &&
          !ownedBudgetIds.has(entry.id) &&
          entry.entry_date === expense.expense_date &&
          Number(entry.amount) === Number(expense.amount) &&
          entry.currency === expense.currency
      );
      return legacyMatch?.id || null;
    }
    return null;
  }

  async function handleSaveExpense(payload) {
    setSavingExpense(true);
    try {
      const {
        alsoRecordExpense = false,
        withdrawalExpenseCategory = null,
        alsoAddToBudget = false,
        ...rawExpensePayload
      } = payload || {};
      const clean = sanitizeExpensePayload(rawExpensePayload);
      const ts = Date.now();
      const now = new Date(ts).toISOString();
      const expenseId = editingExpense
        ? editingExpense.id
        : isDemoMode
          ? `demo-${ts}`
          : generateUuid();

      const isNewWithdrawal =
        !editingExpense &&
        clean.category === 'Savings' &&
        clean.savings_type === 'withdrawal';
      const shouldRecordLinkedSpend =
        isNewWithdrawal &&
        Boolean(alsoRecordExpense) &&
        Boolean(withdrawalExpenseCategory) &&
        withdrawalExpenseCategory !== 'Savings';
      const shouldAddToBudget = isNewWithdrawal && Boolean(alsoAddToBudget);

      const goalName = clean.savings_goal_id
        ? savingsGoals.find((g) => g.id === clean.savings_goal_id)?.name || null
        : null;
      const defaultWithdrawalRefNote = goalName
        ? t('fromSavingsGoalNote', { goal: goalName })
        : t('fromSavingsWithdrawalNote');
      const linkedSpendNote = (clean.note || defaultWithdrawalRefNote).slice(
        0,
        500
      );
      const linkedBudgetNote = (
        clean.note
          ? `${defaultWithdrawalRefNote}: ${clean.note}`
          : defaultWithdrawalRefNote
      ).slice(0, 200);

      const linkedSpendPayload = shouldRecordLinkedSpend
        ? sanitizeExpensePayload({
            amount: clean.amount,
            currency: clean.currency,
            category: withdrawalExpenseCategory,
            expense_date: clean.expense_date,
            note: linkedSpendNote,
          })
        : null;

      const existingBudgetEntries = getBudgetEntriesForTopUp(shouldAddToBudget);
      let budgetSettingsOverrides = null;

      if (shouldAddToBudget) {
        const targetCycle = resolveTargetBudgetCycleForDate(
          spendingBudgetConfig,
          clean.expense_date,
          todayDate
        );
        const nextBudgetEntries = [
          ...existingBudgetEntries,
          {
            id: `budget-sav-${expenseId}`,
            amount: clean.amount,
            currency: clean.currency,
            entry_date: clean.expense_date,
            note: linkedBudgetNote,
            created_at: targetCycle.closedAt || now,
            ...(targetCycle.cycleId ? { cycle_id: targetCycle.cycleId } : {}),
          },
        ];
        budgetSettingsOverrides = computeUpdatedBudgetSettings(nextBudgetEntries);
      } else if (editingExpense) {
        const allExpensesList = isDemoMode
          ? expenses
          : snapshotRef.current.expenses;
        const linkedBudgetId = findLinkedBudgetEntryId(
          existingBudgetEntries,
          editingExpense,
          allExpensesList
        );
        if (linkedBudgetId) {
          const keepsWithdrawal =
            clean.category === 'Savings' && clean.savings_type === 'withdrawal';
          const targetCycle = keepsWithdrawal
            ? resolveTargetBudgetCycleForDate(
                spendingBudgetConfig,
                clean.expense_date,
                todayDate
              )
            : null;
          const nextBudgetEntries = keepsWithdrawal
            ? existingBudgetEntries.map((entry) => {
                if (entry.id !== linkedBudgetId) return entry;
                const { cycle_id: _prevCycleId, ...rest } = entry;
                const movedCycle =
                  (entry.cycle_id || null) !== (targetCycle.cycleId || null);
                return {
                  ...rest,
                  amount: clean.amount,
                  currency: clean.currency,
                  entry_date: clean.expense_date,
                  note: linkedBudgetNote,
                  ...(targetCycle.cycleId
                    ? { cycle_id: targetCycle.cycleId }
                    : {}),
                  ...(movedCycle && targetCycle.closedAt
                    ? { created_at: targetCycle.closedAt }
                    : {}),
                };
              })
            : existingBudgetEntries.filter(
                (entry) => entry.id !== linkedBudgetId
              );
          budgetSettingsOverrides =
            computeUpdatedBudgetSettings(nextBudgetEntries);
        }
      }

      const withdrawalToastKey =
        shouldRecordLinkedSpend && shouldAddToBudget
          ? 'toastWithdrawalExpenseBudgetAdded'
          : shouldRecordLinkedSpend
            ? 'toastWithdrawalAndExpenseAdded'
            : shouldAddToBudget
              ? 'toastWithdrawalAndBudgetAdded'
              : isDemoMode
                ? 'toastWithdrawalAdded'
                : 'toastWithdrawalSaved';

      if (isDemoMode) {
        if (editingExpense) {
          setExpenses((prev) =>
            sortExpensesNewestFirst(
              prev.map((item) =>
                item.id === editingExpense.id ? { ...item, ...clean } : item
              )
            )
          );
          const { changed: incomeChanged, nextIncomes } =
            syncLinkedIncomesForEditedExpense(
              incomes,
              editingExpense.id,
              clean,
              now
            );
          if (incomeChanged) {
            setIncomes(sortIncomesNewestFirst(nextIncomes));
          }
          showToast(t('toastEntryUpdated'));
        } else {
          const created = {
            id: expenseId,
            user_id: 'demo-user',
            ...clean,
            created_at: now,
          };
          const additions = [created];
          if (linkedSpendPayload) {
            additions.unshift({
              id: `demo-spend-${ts}`,
              user_id: 'demo-user',
              ...linkedSpendPayload,
              created_at: new Date(ts + 1).toISOString(),
            });
          }
          setExpenses((prev) => sortExpensesNewestFirst([...additions, ...prev]));
          showToast(
            clean.category === 'Savings'
              ? clean.savings_type === 'withdrawal'
                ? t(withdrawalToastKey)
                : t('toastDepositAdded')
              : t('toastExpenseAdded')
          );
        }
        if (budgetSettingsOverrides) {
          setSpendingBudgetEntries(
            budgetSettingsOverrides.spending_budget_entries
          );
          setMonthlySpendingBudget(
            budgetSettingsOverrides.monthly_spending_budget
          );
          setMonthlySpendingBudgetCurrency(
            budgetSettingsOverrides.monthly_spending_budget_currency
          );
        }
        setExpenseModalOpen(false);
        setEditingExpense(null);
        setPresetExpenseDraft(null);
        return;
      }

      const nextExpense = editingExpense
        ? { ...editingExpense, ...clean, updated_at: now }
        : {
            id: expenseId,
            user_id: activeUserId,
            ...clean,
            created_at: now,
            updated_at: now,
          };

      const queuedOps = [
        {
          entity: 'expense',
          action: editingExpense ? 'update' : 'create',
          recordId: expenseId,
          payload: clean,
          baseUpdatedAt: editingExpense?.updated_at || null,
          clientUpdatedAt: now,
        },
      ];

      let nextExpenses = editingExpense
        ? snapshotRef.current.expenses.map((item) =>
            item.id === expenseId ? nextExpense : item
          )
        : [nextExpense, ...snapshotRef.current.expenses];

      if (linkedSpendPayload) {
        const spendId = generateUuid();
        const spendTime = new Date(ts + 1).toISOString();
        const createdSpend = {
          id: spendId,
          user_id: activeUserId,
          ...linkedSpendPayload,
          created_at: spendTime,
          updated_at: spendTime,
        };
        nextExpenses = [createdSpend, ...nextExpenses];
        queuedOps.push({
          entity: 'expense',
          action: 'create',
          recordId: spendId,
          payload: linkedSpendPayload,
          baseUpdatedAt: null,
          clientUpdatedAt: spendTime,
        });
      }

      let nextSettings = snapshotRef.current.settings;
      if (budgetSettingsOverrides) {
        nextSettings = buildNextSettings(budgetSettingsOverrides);
        queuedOps.push({
          entity: 'user_settings',
          action: 'upsert',
          payload: nextSettings,
          baseData: lastSyncedSettingsRef.current || snapshotRef.current.settings,
          changedKeys: [
            'spending_budget_config',
            'spending_budget_entries',
            'monthly_spending_budget',
            'monthly_spending_budget_currency',
          ],
          clientUpdatedAt: nextSettings.updated_at,
        });
      }

      const linkedIncomeSync = editingExpense
        ? syncLinkedIncomesForEditedExpense(
            snapshotRef.current.incomes || [],
            expenseId,
            clean,
            now
          )
        : {
            changed: false,
            nextIncomes: snapshotRef.current.incomes,
            updatedOps: [],
          };

      if (linkedIncomeSync.updatedOps.length > 0) {
        queuedOps.push(...linkedIncomeSync.updatedOps);
      }

      const { synced, conflicts } = await commitHybridWrite({
        nextSnapshot: {
          ...snapshotRef.current,
          expenses: nextExpenses,
          ...(linkedIncomeSync.changed
            ? { incomes: linkedIncomeSync.nextIncomes }
            : {}),
          settings: nextSettings,
        },
        ops: queuedOps,
        fromServerSettings: Boolean(budgetSettingsOverrides),
      });

      setExpenseModalOpen(false);
      setEditingExpense(null);
      setPresetExpenseDraft(null);

      if (conflicts.length > 0) {
        showConflictToast(conflicts);
      } else if (!synced) {
        showToast(t('toastSavedOffline'));
      } else if (editingExpense) {
        showToast(t('toastEntryUpdated'));
      } else {
        showToast(
          clean.category === 'Savings'
            ? clean.savings_type === 'withdrawal'
              ? t(withdrawalToastKey)
              : t('toastDepositSaved')
            : t('toastExpenseSaved')
        );
      }
    } finally {
      setSavingExpense(false);
    }
  }

  async function handleDeleteExpense(expenseId) {
    setDeletingId(expenseId);
    try {
      if (isDemoMode) {
        const deletedExpense = expenses.find((item) => item.id === expenseId);
        setExpenses((prev) => prev.filter((item) => item.id !== expenseId));
        setIncomes((prev) =>
          prev.map((inc) =>
            inc.linked_savings_expense_id === expenseId
              ? { ...inc, linked_savings_expense_id: null }
              : inc
          )
        );
        const linkedBudgetId = findLinkedBudgetEntryId(
          spendingBudgetEntries,
          deletedExpense || { id: expenseId },
          expenses
        );
        if (linkedBudgetId) {
          const nextEntries = spendingBudgetEntries.filter(
            (entry) => entry.id !== linkedBudgetId
          );
          const budgetOverrides = computeUpdatedBudgetSettings(nextEntries);
          setSpendingBudgetEntries(budgetOverrides.spending_budget_entries);
          setMonthlySpendingBudget(budgetOverrides.monthly_spending_budget);
          setMonthlySpendingBudgetCurrency(
            budgetOverrides.monthly_spending_budget_currency
          );
        }
        showToast(t('toastEntryDeleted'));
        return;
      }

      const deletedExpense = snapshotRef.current.expenses.find(
        (item) => item.id === expenseId
      );
      const nextExpenses = snapshotRef.current.expenses.filter(
        (item) => item.id !== expenseId
      );
      const nextIncomes = snapshotRef.current.incomes.map((inc) =>
        inc.linked_savings_expense_id === expenseId
          ? { ...inc, linked_savings_expense_id: null }
          : inc
      );

      const queuedOps = [
        {
          entity: 'expense',
          action: 'delete',
          recordId: expenseId,
        },
      ];

      let nextSettings = snapshotRef.current.settings;
      const existingEntries =
        nextSettings?.spending_budget_entries || spendingBudgetEntries;
      const linkedBudgetId = findLinkedBudgetEntryId(
        existingEntries,
        deletedExpense || { id: expenseId },
        snapshotRef.current.expenses
      );
      let budgetUpdated = false;
      if (linkedBudgetId) {
        const nextEntries = existingEntries.filter(
          (entry) => entry.id !== linkedBudgetId
        );
        const budgetOverrides = computeUpdatedBudgetSettings(nextEntries);
        nextSettings = buildNextSettings(budgetOverrides);
        budgetUpdated = true;
        queuedOps.push({
          entity: 'user_settings',
          action: 'upsert',
          payload: nextSettings,
          baseData: lastSyncedSettingsRef.current || snapshotRef.current.settings,
          changedKeys: [
            'spending_budget_config',
            'spending_budget_entries',
            'monthly_spending_budget',
            'monthly_spending_budget_currency',
          ],
          clientUpdatedAt: nextSettings.updated_at,
        });
      }

      const { synced } = await commitHybridWrite({
        nextSnapshot: {
          ...snapshotRef.current,
          expenses: nextExpenses,
          incomes: nextIncomes,
          settings: nextSettings,
        },
        ops: queuedOps,
        fromServerSettings: budgetUpdated,
      });

      showToast(synced ? t('toastEntryDeleted') : t('toastSavedOffline'));
    } catch (err) {
      showToast(err?.message || 'Failed to delete entry.', 'error');
    } finally {
      setDeletingId(null);
    }
  }

  function computeUpdatedBudgetSettings(nextEntries) {
    const activeCycleId = spendingBudgetConfig?.cycle_id || null;
    const activePeriod = resolveActiveBudgetPeriod(
      spendingBudgetConfig,
      todayDate,
      nextEntries
        .filter((item) => !item?.cycle_id || item.cycle_id === activeCycleId)
        .map((item) => item.entry_date)
    );
    const nextTotal = sumBudgetEntriesInPeriod(
      nextEntries,
      activePeriod.startDate,
      activePeriod.endDate,
      displayCurrency,
      exchangeRates,
      {
        cycleId: activeCycleId,
        startedAt: spendingBudgetConfig?.started_at || null,
      }
    );
    const roundedTotal = Number(nextTotal.toFixed(4));
    return {
      spending_budget_config: spendingBudgetConfig,
      spending_budget_entries: nextEntries,
      monthly_spending_budget: roundedTotal,
      monthly_spending_budget_currency: displayCurrency,
    };
  }

  async function handleSaveIncome(payload) {
    setSavingIncome(true);
    try {
      const cleanIncome = sanitizeIncomePayload(payload);
      const now = new Date().toISOString();
      const savingsNote = (
        cleanIncome.note
          ? `${cleanIncome.source}: ${cleanIncome.note}`
          : `${cleanIncome.source} (savings split)`
      ).slice(0, 500);
      const budgetNote = (
        cleanIncome.note
          ? `${cleanIncome.source}: ${cleanIncome.note}`
          : `${cleanIncome.source} (spending split)`
      ).slice(0, 200);

      // 1. Linked Savings deposit
      const prevLinkedExpenseId =
        editingIncome?.linked_savings_expense_id || null;
      const existingExpenses = isDemoMode
        ? expenses
        : snapshotRef.current.expenses;
      const existingLinkedExpense = prevLinkedExpenseId
        ? existingExpenses.find((exp) => exp.id === prevLinkedExpenseId)
        : null;
      const hasPrevExpense = Boolean(existingLinkedExpense);
      let nextLinkedExpenseId = hasPrevExpense ? prevLinkedExpenseId : null;
      let nextExpenses = [...existingExpenses];
      const queuedOps = [];

      if (cleanIncome.saved_amount > 0) {
        const savingsPayload = sanitizeExpensePayload({
          amount: cleanIncome.saved_amount,
          currency: cleanIncome.currency,
          category: 'Savings',
          expense_date: cleanIncome.income_date,
          note: savingsNote,
          savings_type: 'deposit',
          savings_source: cleanIncome.savings_source,
          savings_goal_id: cleanIncome.savings_goal_id || null,
        });

        if (hasPrevExpense) {
          const updatedExp = {
            ...existingLinkedExpense,
            ...savingsPayload,
            updated_at: now,
          };
          nextExpenses = nextExpenses.map((exp) =>
            exp.id === prevLinkedExpenseId ? updatedExp : exp
          );
          if (!isDemoMode) {
            queuedOps.push({
              entity: 'expense',
              action: 'update',
              recordId: prevLinkedExpenseId,
              payload: savingsPayload,
              baseUpdatedAt: existingLinkedExpense.updated_at || null,
              clientUpdatedAt: now,
            });
          }
        } else {
          const newExpenseId = isDemoMode
            ? `demo-exp-${Date.now()}`
            : generateUuid();
          nextLinkedExpenseId = newExpenseId;
          const createdExp = {
            id: newExpenseId,
            user_id: isDemoMode ? 'demo-user' : activeUserId,
            ...savingsPayload,
            created_at: now,
            updated_at: now,
          };
          nextExpenses = [createdExp, ...nextExpenses];
          if (!isDemoMode) {
            queuedOps.push({
              entity: 'expense',
              action: 'create',
              recordId: newExpenseId,
              payload: savingsPayload,
              clientUpdatedAt: now,
            });
          }
        }
      } else if (hasPrevExpense) {
        nextExpenses = nextExpenses.filter(
          (exp) => exp.id !== prevLinkedExpenseId
        );
        nextLinkedExpenseId = null;
        if (!isDemoMode) {
          queuedOps.push({
            entity: 'expense',
            action: 'delete',
            recordId: prevLinkedExpenseId,
          });
        }
      }

      // 2. Linked Spending Budget entry
      const prevBudgetEntryId = editingIncome?.linked_budget_entry_id || null;
      const existingBudgetEntries = getBudgetEntriesForTopUp(
        cleanIncome.spending_amount > 0
      );
      const hasPrevBudgetEntry = Boolean(
        prevBudgetEntryId &&
          existingBudgetEntries.some((entry) => entry.id === prevBudgetEntryId)
      );
      let nextLinkedBudgetEntryId = hasPrevBudgetEntry
        ? prevBudgetEntryId
        : null;
      let nextBudgetEntries = existingBudgetEntries;
      let budgetChanged = false;

      if (cleanIncome.spending_amount > 0) {
        const targetCycle = resolveTargetBudgetCycleForDate(
          spendingBudgetConfig,
          cleanIncome.income_date,
          todayDate
        );
        if (hasPrevBudgetEntry) {
          nextBudgetEntries = existingBudgetEntries.map((entry) => {
            if (entry.id !== prevBudgetEntryId) return entry;
            const { cycle_id: _prevCycleId, ...rest } = entry;
            const movedCycle =
              (entry.cycle_id || null) !== (targetCycle.cycleId || null);
            return {
              ...rest,
              amount: cleanIncome.spending_amount,
              currency: cleanIncome.currency,
              entry_date: cleanIncome.income_date,
              note: budgetNote,
              ...(targetCycle.cycleId
                ? { cycle_id: targetCycle.cycleId }
                : {}),
              ...(movedCycle && targetCycle.closedAt
                ? { created_at: targetCycle.closedAt }
                : {}),
            };
          });
          budgetChanged = true;
        } else {
          nextLinkedBudgetEntryId = isDemoMode
            ? `budget-inc-${Date.now()}`
            : `budget-inc-${generateUuid()}`;
          nextBudgetEntries = [
            ...existingBudgetEntries,
            {
              id: nextLinkedBudgetEntryId,
              amount: cleanIncome.spending_amount,
              currency: cleanIncome.currency,
              entry_date: cleanIncome.income_date,
              note: budgetNote,
              created_at: targetCycle.closedAt || now,
              ...(targetCycle.cycleId
                ? { cycle_id: targetCycle.cycleId }
                : {}),
            },
          ];
          budgetChanged = true;
        }
      } else if (hasPrevBudgetEntry) {
        nextBudgetEntries = existingBudgetEntries.filter(
          (entry) => entry.id !== prevBudgetEntryId
        );
        nextLinkedBudgetEntryId = null;
        budgetChanged = true;
      }

      const budgetSettingsOverrides = budgetChanged
        ? computeUpdatedBudgetSettings(nextBudgetEntries)
        : null;

      // 3. Final income record
      const finalIncomePayload = {
        ...cleanIncome,
        linked_savings_expense_id: nextLinkedExpenseId,
        linked_budget_entry_id: nextLinkedBudgetEntryId,
      };

      if (isDemoMode) {
        setExpenses(sortExpensesNewestFirst(nextExpenses));
        if (budgetSettingsOverrides) {
          setSpendingBudgetEntries(
            budgetSettingsOverrides.spending_budget_entries
          );
          setMonthlySpendingBudget(
            budgetSettingsOverrides.monthly_spending_budget
          );
          setMonthlySpendingBudgetCurrency(
            budgetSettingsOverrides.monthly_spending_budget_currency
          );
        }
        if (editingIncome) {
          setIncomes((prev) =>
            sortIncomesNewestFirst(
              prev.map((inc) =>
                inc.id === editingIncome.id
                  ? { ...inc, ...finalIncomePayload }
                  : inc
              )
            )
          );
        } else {
          setIncomes((prev) =>
            sortIncomesNewestFirst([
              {
                id: `demo-income-${Date.now()}`,
                user_id: 'demo-user',
                ...finalIncomePayload,
                created_at: now,
              },
              ...prev,
            ])
          );
        }
        const hasSplit =
          cleanIncome.saved_amount > 0 || cleanIncome.spending_amount > 0;
        showToast(
          editingIncome
            ? t('toastIncomeUpdated')
            : hasSplit
              ? t('toastIncomeRecordedSplit')
              : t('toastIncomeRecorded')
        );
        setIncomeModalOpen(false);
        setEditingIncome(null);
        return;
      }

      const incomeId = editingIncome ? editingIncome.id : generateUuid();
      const nextIncomeRecord = editingIncome
        ? { ...editingIncome, ...finalIncomePayload, updated_at: now }
        : {
            id: incomeId,
            user_id: activeUserId,
            ...finalIncomePayload,
            created_at: now,
            updated_at: now,
          };

      const nextIncomes = editingIncome
        ? snapshotRef.current.incomes.map((inc) =>
            inc.id === incomeId ? nextIncomeRecord : inc
          )
        : [nextIncomeRecord, ...snapshotRef.current.incomes];

      let nextSettings = snapshotRef.current.settings;
      if (budgetSettingsOverrides) {
        nextSettings = buildNextSettings(budgetSettingsOverrides);
        queuedOps.push({
          entity: 'user_settings',
          action: 'upsert',
          payload: nextSettings,
          baseData: lastSyncedSettingsRef.current || snapshotRef.current.settings,
          changedKeys: [
            'spending_budget_config',
            'spending_budget_entries',
            'monthly_spending_budget',
            'monthly_spending_budget_currency',
          ],
          clientUpdatedAt: nextSettings.updated_at,
        });
      }

      queuedOps.push({
        entity: 'income',
        action: editingIncome ? 'update' : 'create',
        recordId: incomeId,
        payload: finalIncomePayload,
        baseUpdatedAt: editingIncome?.updated_at || null,
        clientUpdatedAt: now,
      });

      const { synced, conflicts } = await commitHybridWrite({
        nextSnapshot: {
          ...snapshotRef.current,
          expenses: nextExpenses,
          incomes: nextIncomes,
          settings: nextSettings,
        },
        ops: queuedOps,
        fromServerSettings: Boolean(budgetSettingsOverrides),
      });

      const hasSplit =
        cleanIncome.saved_amount > 0 || cleanIncome.spending_amount > 0;
      if (conflicts.length > 0) {
        showConflictToast(conflicts);
      } else if (!synced) {
        showToast(t('toastSavedOffline'));
      } else {
        showToast(
          editingIncome
            ? t('toastIncomeUpdated')
            : hasSplit
              ? t('toastIncomeRecordedSplit')
              : t('toastIncomeRecorded')
        );
      }
      setIncomeModalOpen(false);
      setEditingIncome(null);
    } finally {
      setSavingIncome(false);
    }
  }

  async function handleDeleteIncome(income) {
    setDeletingIncomeId(income.id);
    try {
      if (isDemoMode) {
        setIncomes((prev) => prev.filter((item) => item.id !== income.id));
        if (
          income.linked_savings_expense_id &&
          expenses.some((exp) => exp.id === income.linked_savings_expense_id)
        ) {
          setExpenses((prev) =>
            prev.filter((exp) => exp.id !== income.linked_savings_expense_id)
          );
        }
        if (
          income.linked_budget_entry_id &&
          spendingBudgetEntries.some(
            (entry) => entry.id === income.linked_budget_entry_id
          )
        ) {
          const nextEntries = spendingBudgetEntries.filter(
            (entry) => entry.id !== income.linked_budget_entry_id
          );
          const budgetOverrides = computeUpdatedBudgetSettings(nextEntries);
          setSpendingBudgetEntries(budgetOverrides.spending_budget_entries);
          setMonthlySpendingBudget(budgetOverrides.monthly_spending_budget);
          setMonthlySpendingBudgetCurrency(
            budgetOverrides.monthly_spending_budget_currency
          );
        }
        showToast(t('toastIncomeDeleted'));
        return;
      }

      const queuedOps = [
        {
          entity: 'income',
          action: 'delete',
          recordId: income.id,
        },
      ];

      const nextIncomes = snapshotRef.current.incomes.filter(
        (item) => item.id !== income.id
      );
      let nextExpenses = snapshotRef.current.expenses;
      if (
        income.linked_savings_expense_id &&
        nextExpenses.some((exp) => exp.id === income.linked_savings_expense_id)
      ) {
        nextExpenses = nextExpenses.filter(
          (exp) => exp.id !== income.linked_savings_expense_id
        );
        queuedOps.push({
          entity: 'expense',
          action: 'delete',
          recordId: income.linked_savings_expense_id,
        });
      }

      let nextSettings = snapshotRef.current.settings;
      const existingEntries =
        nextSettings?.spending_budget_entries || spendingBudgetEntries;
      let budgetUpdated = false;
      if (
        income.linked_budget_entry_id &&
        existingEntries.some(
          (entry) => entry.id === income.linked_budget_entry_id
        )
      ) {
        const nextEntries = existingEntries.filter(
          (entry) => entry.id !== income.linked_budget_entry_id
        );
        const budgetOverrides = computeUpdatedBudgetSettings(nextEntries);
        nextSettings = buildNextSettings(budgetOverrides);
        budgetUpdated = true;
        queuedOps.push({
          entity: 'user_settings',
          action: 'upsert',
          payload: nextSettings,
          baseData: lastSyncedSettingsRef.current || snapshotRef.current.settings,
          changedKeys: [
            'spending_budget_config',
            'spending_budget_entries',
            'monthly_spending_budget',
            'monthly_spending_budget_currency',
          ],
          clientUpdatedAt: nextSettings.updated_at,
        });
      }

      const { synced } = await commitHybridWrite({
        nextSnapshot: {
          ...snapshotRef.current,
          incomes: nextIncomes,
          expenses: nextExpenses,
          settings: nextSettings,
        },
        ops: queuedOps,
        fromServerSettings: budgetUpdated,
      });

      showToast(synced ? t('toastIncomeDeleted') : t('toastSavedOffline'));
    } catch (err) {
      showToast(err?.message || 'Failed to delete income record.', 'error');
    } finally {
      setDeletingIncomeId(null);
    }
  }

  async function handleImportData({
    expenses: importedExpenses = [],
    incomes: importedIncomes = [],
    savingsGoals: importedGoals = [],
    goldTransactions: importedGold = [],
    budgetEntries: importedBudgetEntries = [],
    settings: importedSettings = null,
  } = {}) {
    if (
      importedExpenses.length === 0 &&
      importedIncomes.length === 0 &&
      importedGoals.length === 0 &&
      importedGold.length === 0 &&
      importedBudgetEntries.length === 0 &&
      !importedSettings
    ) {
      return;
    }

    setImportingData(true);
    try {
      const baseMs = Date.now();
      const existingGoalsList = isDemoMode
        ? savingsGoals
        : snapshotRef.current.savingsGoals;

      const goalIdMap = new Map();
      const goalNameMap = new Map();
      for (const g of existingGoalsList) {
        if (g?.id) goalIdMap.set(g.id, g.id);
        if (g?.name && g?.id) {
          goalNameMap.set(g.name.trim().toLowerCase(), g.id);
        }
      }

      const newGoals = [];
      const goalOps = [];
      importedGoals.forEach((raw, idx) => {
        const clean = sanitizeSavingsGoalPayload(raw);
        const lowerName = clean.name.trim().toLowerCase();
        if (raw?.sourceId && goalIdMap.has(raw.sourceId)) {
          goalNameMap.set(lowerName, goalIdMap.get(raw.sourceId));
          return;
        }
        if (goalNameMap.has(lowerName)) {
          if (raw?.sourceId) {
            goalIdMap.set(raw.sourceId, goalNameMap.get(lowerName));
          }
          return;
        }

        const nowIso = raw?.created_at || new Date(baseMs + idx).toISOString();
        const id = isDemoMode
          ? `demo-imp-goal-${baseMs}-${idx}`
          : generateUuid();
        const record = {
          id,
          user_id: isDemoMode ? 'demo-user' : activeUserId,
          ...clean,
          created_at: nowIso,
          updated_at: nowIso,
        };
        newGoals.push(record);
        if (raw?.sourceId) goalIdMap.set(raw.sourceId, id);
        goalNameMap.set(lowerName, id);
        if (!isDemoMode) {
          goalOps.push({
            entity: 'savings_goal',
            action: 'create',
            recordId: id,
            payload: clean,
            clientUpdatedAt: nowIso,
          });
        }
      });

      const resolveTargetGoalId = (raw) => {
        if (raw?.savings_goal_id && goalIdMap.has(raw.savings_goal_id)) {
          return goalIdMap.get(raw.savings_goal_id);
        }
        const nameKey = String(raw?.savings_goal_name ?? '')
          .trim()
          .toLowerCase();
        if (nameKey && goalNameMap.has(nameKey)) {
          return goalNameMap.get(nameKey);
        }
        return null;
      };

      const expenseIdMap = new Map();
      const newExpenses = [];
      const expenseOps = [];
      importedExpenses.forEach((raw, idx) => {
        const mappedGoalId = resolveTargetGoalId(raw);
        const clean = sanitizeExpensePayload({
          ...raw,
          savings_goal_id: mappedGoalId,
        });
        const nowIso =
          raw?.created_at ||
          new Date(baseMs + importedGoals.length + idx).toISOString();
        const id = isDemoMode
          ? `demo-imp-${baseMs}-${idx}`
          : generateUuid();
        if (raw?.sourceId) {
          expenseIdMap.set(raw.sourceId, id);
        }
        const record = {
          id,
          user_id: isDemoMode ? 'demo-user' : activeUserId,
          ...clean,
          created_at: nowIso,
          updated_at: nowIso,
        };
        newExpenses.push(record);
        if (!isDemoMode) {
          expenseOps.push({
            entity: 'expense',
            action: 'create',
            recordId: id,
            payload: clean,
            clientUpdatedAt: nowIso,
          });
        }
      });

      const budgetIdMap = new Map();
      const currentBudgetEntries = isDemoMode
        ? spendingBudgetEntries
        : snapshotRef.current.settings?.spending_budget_entries ||
          spendingBudgetEntries;
      const existingBudgetIds = new Set(
        currentBudgetEntries.map((entry) => entry?.id).filter(Boolean)
      );
      const mergedBudgetEntries = [...currentBudgetEntries];
      let budgetEntriesAdded = 0;

      const remapBudgetEntryId = (rawId, idx) => {
        if (typeof rawId === 'string') {
          if (rawId.startsWith('budget-sav-')) {
            const oldExpId = rawId.slice('budget-sav-'.length);
            if (expenseIdMap.has(oldExpId)) {
              return `budget-sav-${expenseIdMap.get(oldExpId)}`;
            }
          }
          if (rawId && !existingBudgetIds.has(rawId)) {
            return rawId;
          }
        }
        return isDemoMode
          ? `budget-imp-${baseMs}-${idx}`
          : `budget-${generateUuid()}`;
      };

      importedBudgetEntries.forEach((raw, idx) => {
        const nextId = remapBudgetEntryId(raw?.id, idx);
        if (raw?.id) {
          budgetIdMap.set(raw.id, nextId);
        }
        if (!existingBudgetIds.has(nextId)) {
          existingBudgetIds.add(nextId);
          mergedBudgetEntries.push({
            id: nextId,
            amount: Number(raw.amount),
            currency: raw.currency || displayCurrency,
            entry_date: raw.entry_date,
            note: raw.note || '',
            created_at:
              raw.created_at ||
              new Date(
                baseMs + importedGoals.length + importedExpenses.length + idx
              ).toISOString(),
            ...(raw.cycle_id ? { cycle_id: raw.cycle_id } : {}),
          });
          budgetEntriesAdded += 1;
        }
      });

      const incomeIdMap = new Map();
      const newIncomes = [];
      const incomeOps = [];
      importedIncomes.forEach((raw, idx) => {
        const mappedGoalId = resolveTargetGoalId(raw);
        const mappedLinkedSavId =
          raw?.linked_savings_expense_id &&
          expenseIdMap.has(raw.linked_savings_expense_id)
            ? expenseIdMap.get(raw.linked_savings_expense_id)
            : null;
        let mappedLinkedBudgetId = null;
        if (raw?.linked_budget_entry_id) {
          if (budgetIdMap.has(raw.linked_budget_entry_id)) {
            mappedLinkedBudgetId = budgetIdMap.get(raw.linked_budget_entry_id);
          } else if (
            typeof raw.linked_budget_entry_id === 'string' &&
            existingBudgetIds.has(raw.linked_budget_entry_id)
          ) {
            mappedLinkedBudgetId = raw.linked_budget_entry_id;
          }
        }

        const clean = sanitizeIncomePayload({
          ...raw,
          savings_goal_id: mappedGoalId,
          linked_savings_expense_id: mappedLinkedSavId,
          linked_budget_entry_id: mappedLinkedBudgetId,
        });
        const nowIso =
          raw?.created_at ||
          new Date(
            baseMs +
              importedGoals.length +
              importedExpenses.length +
              importedBudgetEntries.length +
              idx
          ).toISOString();
        const id = isDemoMode
          ? `demo-imp-inc-${baseMs}-${idx}`
          : generateUuid();
        if (raw?.sourceId) {
          incomeIdMap.set(raw.sourceId, id);
        }
        const record = {
          id,
          user_id: isDemoMode ? 'demo-user' : activeUserId,
          ...clean,
          created_at: nowIso,
          updated_at: nowIso,
        };
        newIncomes.push(record);
        if (!isDemoMode) {
          incomeOps.push({
            entity: 'income',
            action: 'create',
            recordId: id,
            payload: clean,
            clientUpdatedAt: nowIso,
          });
        }
      });

      // Fix budget-inc-<incomeId> IDs if any imported income had a linked budget entry
      newIncomes.forEach((inc) => {
        if (!inc.linked_budget_entry_id) return;
        const idx = mergedBudgetEntries.findIndex(
          (entry) => entry.id === inc.linked_budget_entry_id
        );
        if (idx >= 0 && mergedBudgetEntries[idx].id.startsWith('budget-inc-')) {
          const desiredId = `budget-inc-${inc.id}`;
          if (!existingBudgetIds.has(desiredId)) {
            existingBudgetIds.add(desiredId);
            mergedBudgetEntries[idx] = {
              ...mergedBudgetEntries[idx],
              id: desiredId,
            };
            inc.linked_budget_entry_id = desiredId;
          }
        }
      });

      const newGoldTransactions = [];
      const goldOps = [];
      importedGold.forEach((raw, idx) => {
        const mappedGoalId = resolveTargetGoalId(raw);
        const mappedLinkedExpId =
          raw?.linked_expense_id && expenseIdMap.has(raw.linked_expense_id)
            ? expenseIdMap.get(raw.linked_expense_id)
            : null;
        const mappedLinkedIncId =
          raw?.linked_income_id && incomeIdMap.has(raw.linked_income_id)
            ? incomeIdMap.get(raw.linked_income_id)
            : null;

        const clean = sanitizeGoldTransactionPayload({
          ...raw,
          savings_goal_id: mappedGoalId,
          linked_expense_id: mappedLinkedExpId,
          linked_income_id: mappedLinkedIncId,
        });
        const nowIso =
          raw?.created_at ||
          new Date(
            baseMs +
              importedGoals.length +
              importedExpenses.length +
              importedBudgetEntries.length +
              importedIncomes.length +
              idx
          ).toISOString();
        const id = isDemoMode
          ? `demo-imp-gold-${baseMs}-${idx}`
          : generateUuid();
        const record = {
          id,
          user_id: isDemoMode ? 'demo-user' : activeUserId,
          ...clean,
          created_at: nowIso,
          updated_at: nowIso,
        };
        newGoldTransactions.push(record);
        if (!isDemoMode) {
          goldOps.push({
            entity: 'gold_transaction',
            action: 'create',
            recordId: id,
            payload: clean,
            clientUpdatedAt: nowIso,
          });
        }
      });

      // Merge settings if restoring JSON workspace settings or if budget entries were imported
      let nextSettingsOverrides = null;
      const shouldUpdateSettings =
        Boolean(importedSettings) || budgetEntriesAdded > 0;
      if (shouldUpdateSettings) {
        const normalizedMergedEntries = normalizeBudgetEntries(
          mergedBudgetEntries
        );
        const budgetSummary =
          normalizedMergedEntries.length > 0
            ? computeUpdatedBudgetSettings(normalizedMergedEntries)
            : null;

        nextSettingsOverrides = {};
        if (importedSettings) {
          if (importedSettings.display_currency) {
            nextSettingsOverrides.display_currency =
              importedSettings.display_currency;
          }
          if (
            importedSettings.exchange_rates &&
            typeof importedSettings.exchange_rates === 'object'
          ) {
            nextSettingsOverrides.exchange_rates = {
              ...DEFAULT_EXCHANGE_RATES,
              ...exchangeRates,
              ...importedSettings.exchange_rates,
              USD: 1,
            };
          }
          if (Number(importedSettings.monthly_savings_goal) >= 0) {
            nextSettingsOverrides.monthly_savings_goal = Number(
              importedSettings.monthly_savings_goal
            );
            nextSettingsOverrides.monthly_savings_goal_currency =
              importedSettings.monthly_savings_goal_currency ||
              importedSettings.display_currency ||
              displayCurrency;
          }
          if (Array.isArray(importedSettings.custom_categories)) {
            nextSettingsOverrides.custom_categories = normalizeCustomCategories([
              ...customCategories,
              ...importedSettings.custom_categories,
            ]);
          }
          if (importedSettings.gold_settings) {
            const importedGoldSettings = normalizeGoldSettings(
              importedSettings.gold_settings
            );
            nextSettingsOverrides.gold_settings = normalizeGoldSettings({
              target_yway:
                importedGoldSettings.target_yway > 0
                  ? importedGoldSettings.target_yway
                  : goldSettings.target_yway,
              prices_by_purity: {
                ...(goldSettings?.prices_by_purity || {}),
                ...(importedGoldSettings.prices_by_purity || {}),
              },
            });
          }
          if (importedSettings.spending_budget_config) {
            nextSettingsOverrides.spending_budget_config =
              normalizeBudgetConfig(importedSettings.spending_budget_config);
          }
          if (
            !budgetSummary &&
            Number(importedSettings.monthly_spending_budget) > 0
          ) {
            nextSettingsOverrides.monthly_spending_budget = Number(
              importedSettings.monthly_spending_budget
            );
            nextSettingsOverrides.monthly_spending_budget_currency =
              importedSettings.monthly_spending_budget_currency ||
              importedSettings.display_currency ||
              displayCurrency;
          }
        }

        if (budgetSummary) {
          nextSettingsOverrides.spending_budget_entries =
            budgetSummary.spending_budget_entries;
          nextSettingsOverrides.monthly_spending_budget =
            budgetSummary.monthly_spending_budget;
          nextSettingsOverrides.monthly_spending_budget_currency =
            budgetSummary.monthly_spending_budget_currency;
        }
      }

      const totalCount =
        newGoals.length +
        newExpenses.length +
        newIncomes.length +
        newGoldTransactions.length +
        budgetEntriesAdded;
      const toastCount = totalCount > 0 ? totalCount : 1;

      if (isDemoMode) {
        if (newGoals.length > 0) {
          setSavingsGoals((prev) => [...prev, ...newGoals]);
        }
        if (newExpenses.length > 0) {
          setExpenses((prev) => sortExpensesNewestFirst([...newExpenses, ...prev]));
        }
        if (newIncomes.length > 0) {
          setIncomes((prev) => sortIncomesNewestFirst([...newIncomes, ...prev]));
        }
        if (newGoldTransactions.length > 0) {
          setGoldTransactions((prev) =>
            sortGoldTransactionsNewestFirst([...newGoldTransactions, ...prev])
          );
        }
        if (nextSettingsOverrides) {
          if (nextSettingsOverrides.display_currency) {
            setDisplayCurrency(nextSettingsOverrides.display_currency);
          }
          if (nextSettingsOverrides.exchange_rates) {
            setExchangeRates(nextSettingsOverrides.exchange_rates);
          }
          if (nextSettingsOverrides.monthly_savings_goal !== undefined) {
            setMonthlySavingsGoal(nextSettingsOverrides.monthly_savings_goal);
          }
          if (nextSettingsOverrides.monthly_savings_goal_currency) {
            setMonthlySavingsGoalCurrency(
              nextSettingsOverrides.monthly_savings_goal_currency
            );
          }
          if (nextSettingsOverrides.custom_categories) {
            setCustomCategories(nextSettingsOverrides.custom_categories);
          }
          if (nextSettingsOverrides.gold_settings) {
            setGoldSettings(nextSettingsOverrides.gold_settings);
          }
          if (nextSettingsOverrides.spending_budget_config) {
            setSpendingBudgetConfig(
              nextSettingsOverrides.spending_budget_config
            );
          }
          if (nextSettingsOverrides.spending_budget_entries) {
            setSpendingBudgetEntries(
              nextSettingsOverrides.spending_budget_entries
            );
          }
          if (nextSettingsOverrides.monthly_spending_budget !== undefined) {
            setMonthlySpendingBudget(
              nextSettingsOverrides.monthly_spending_budget
            );
          }
          if (nextSettingsOverrides.monthly_spending_budget_currency) {
            setMonthlySpendingBudgetCurrency(
              nextSettingsOverrides.monthly_spending_budget_currency
            );
          }
        }
        setExportModalOpen(false);
        showToast(t('toastImportedRecords', { count: toastCount }));
        return;
      }

      // Queue in strict FK parent -> child order
      const ops = [...goalOps, ...expenseOps, ...incomeOps, ...goldOps];
      let nextSettings = snapshotRef.current.settings;
      if (nextSettingsOverrides) {
        nextSettings = buildNextSettings(nextSettingsOverrides);
        ops.push({
          entity: 'user_settings',
          action: 'upsert',
          payload: nextSettings,
          baseData:
            lastSyncedSettingsRef.current || snapshotRef.current.settings,
          changedKeys: Object.keys(nextSettingsOverrides),
          clientUpdatedAt: nextSettings.updated_at,
        });
      }

      const nextGoals = [...snapshotRef.current.savingsGoals, ...newGoals];
      const nextExpenses = [...newExpenses, ...snapshotRef.current.expenses];
      const nextIncomes = [...newIncomes, ...snapshotRef.current.incomes];
      const nextGold = [
        ...newGoldTransactions,
        ...(snapshotRef.current.goldTransactions || []),
      ];

      const { synced } = await commitHybridWrite({
        nextSnapshot: {
          ...snapshotRef.current,
          savingsGoals: nextGoals,
          expenses: nextExpenses,
          incomes: nextIncomes,
          goldTransactions: nextGold,
          settings: nextSettings,
        },
        ops,
        fromServerSettings: Boolean(nextSettingsOverrides),
      });

      setExportModalOpen(false);
      showToast(
        synced
          ? t('toastImportedRecords', { count: toastCount })
          : t('toastImportedOffline', { count: toastCount })
      );
    } finally {
      setImportingData(false);
    }
  }

  async function handleClearData({ includeSettings = false } = {}) {
    setClearingData(true);
    try {
      if (isDemoMode) {
        setExpenses([]);
        setIncomes([]);
        setSavingsGoals([]);
        setGoldTransactions([]);
        setSpendingBudgetEntries([]);
        setMonthlySpendingBudget(0);
        if (includeSettings) {
          setCustomCategories([]);
          setGoldSettings(DEFAULT_GOLD_SETTINGS);
          setDisplayCurrency(DEFAULT_DISPLAY_CURRENCY);
          setExchangeRates(DEFAULT_EXCHANGE_RATES);
          setMonthlySavingsGoal(0);
          setMonthlySavingsGoalCurrency(DEFAULT_DISPLAY_CURRENCY);
          setMonthlySpendingBudgetCurrency(DEFAULT_DISPLAY_CURRENCY);
          setSpendingBudgetConfig(DEFAULT_BUDGET_CONFIG);
        }
        setSelectedMonth('ALL');
        setSelectedDate('ALL');
        setSelectedCategory('ALL');
        setSelectedSavingsSource('ALL');
        setSearchQuery('');
        setAccountModalOpen(false);
        showToast(t('toastDataCleared'));
        return;
      }

      if (!isNavigatorOnline() || !session?.user?.id) {
        throw new Error(t('offlineDangerDisabledHint'));
      }

      await clearAllUserData(activeUserId, { includeSettings });

      let nextSettings;
      if (includeSettings) {
        nextSettings = createDefaultSettingsSnapshot();
      } else {
        const preservedSettings = buildNextSettings({
          spending_budget_entries: [],
          monthly_spending_budget: 0,
          spending_budget_config: {
            ...spendingBudgetConfig,
            history: [],
          },
        });
        const saved = await saveUserSettings(activeUserId, preservedSettings);
        nextSettings = saved?.settings || preservedSettings;
      }

      await clearOutboxForUser(activeUserId);
      setPendingSyncCount(0);

      const nextSnapshot = {
        userId: activeUserId,
        email: activeUserEmail,
        expenses: [],
        incomes: [],
        savingsGoals: [],
        goldTransactions: [],
        settings: nextSettings,
        schemaNeedsUpdate: snapshotRef.current.schemaNeedsUpdate,
        missingClientTimestamp: snapshotRef.current.missingClientTimestamp,
        lastSyncedAt: new Date().toISOString(),
      };

      applySnapshotToState(nextSnapshot, { fromServer: true });
      await saveCachedSnapshot(activeUserId, nextSnapshot);
      setSelectedMonth('ALL');
      setSelectedDate('ALL');
      setSelectedCategory('ALL');
      setSelectedSavingsSource('ALL');
      setSearchQuery('');
      setAccountModalOpen(false);
      showToast(t('toastDataCleared'));
    } finally {
      setClearingData(false);
    }
  }

  function handleRestoreDemoData() {
    if (!isDemoMode) return;
    const demoSettings = createInitialDemoSettings();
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
    setSelectedMonth('ALL');
    setSelectedDate('ALL');
    setDailyMonth(getCurrentYearMonth());
    setSelectedCategory('ALL');
    setSelectedSavingsSource('ALL');
    setSearchQuery('');
    setAccountModalOpen(false);
    showToast(t('toastDemoRestored'));
  }

  async function handleChangePassword(newPassword) {
    if (isDemoMode || !supabase) return;
    if (!isNavigatorOnline() || !session?.user?.id) {
      throw new Error(t('offlineDangerDisabledHint'));
    }

    setChangingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) throw error;
      showToast(t('toastPasswordUpdated'));
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleDeleteAccount() {
    if (isDemoMode) return;
    if (!isNavigatorOnline() || !session?.user?.id) {
      throw new Error(t('offlineDangerDisabledHint'));
    }

    const deletingUserId = activeUserId;
    setDeletingAccount(true);
    try {
      await deleteCurrentUserAccount();

      if (deletingUserId) {
        await clearOutboxForUser(deletingUserId);
        await clearCachedSnapshot(deletingUserId);
      }
      await clearOfflineSession();
      if (supabase) {
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      }

      setAccountModalOpen(false);
      setOfflineSession(null);
      setSession(null);
      resetAccountState();
      setSelectedMonth('ALL');
      setSelectedDate('ALL');
      setSelectedCategory('ALL');
      setSelectedSavingsSource('ALL');
      setSearchQuery('');
      showToast(t('toastAccountDeleted'));
    } finally {
      setDeletingAccount(false);
    }
  }

  const handleOpenBuyGold = useCallback(() => {
    setEditingGoldTx(null);
    setGoldTxInitialType('buy');
    setGoldTxModalOpen(true);
  }, []);

  const handleOpenSellGold = useCallback(() => {
    setEditingGoldTx(null);
    setGoldTxInitialType('sell');
    setGoldTxModalOpen(true);
  }, []);

  const handleEditGoldTx = useCallback((tx) => {
    setEditingGoldTx(tx);
    setGoldTxInitialType(tx.tx_type || 'buy');
    setGoldTxModalOpen(true);
  }, []);

  const handleOpenGoldSettings = useCallback(() => {
    setGoldSettingsModalOpen(true);
  }, []);

  async function handleSaveGoldTx(payload) {
    setSavingGoldTx(true);
    try {
      const clean = sanitizeGoldTransactionPayload(payload);
      const now = new Date().toISOString();
      const cashAmount = getGoldTxCashAmount(clean);
      const weightText = formatGoldWeight(clean.weight_yway, {
        kyat: t('goldKyatUnit'),
        pae: t('goldPaeUnit'),
        yway: t('goldYwayUnit'),
      });
      const baseNote =
        clean.tx_type === 'sell'
          ? t('goldLinkedCashNoteSell', {
              weight: weightText,
              purity: clean.purity,
            })
          : t('goldLinkedCashNoteBuy', {
              weight: weightText,
              purity: clean.purity,
            });
      const linkedNote = (
        clean.note ? `${baseNote} — ${clean.note}` : baseNote
      ).slice(0, 500);

      const existingExpenses = isDemoMode
        ? expenses
        : snapshotRef.current.expenses;
      const existingIncomes = isDemoMode
        ? incomes
        : snapshotRef.current.incomes;
      const existingGold = isDemoMode
        ? goldTransactions
        : snapshotRef.current.goldTransactions || [];

      let nextExpenses = [...existingExpenses];
      let nextIncomes = [...existingIncomes];
      const preOps = [];
      const postOps = [];

      const wantsLinkedExpense =
        cashAmount > 0 &&
        ((clean.tx_type === 'buy' &&
          ['monthly_savings', 'extra_savings', 'transfer_pot'].includes(
            clean.funding_source
          )) ||
          (clean.tx_type === 'sell' && clean.funding_source === 'deposit_pot'));

      const wantsLinkedIncome =
        cashAmount > 0 &&
        clean.tx_type === 'sell' &&
        clean.funding_source === 'add_income';

      const prevLinkedExpenseId = editingGoldTx?.linked_expense_id || null;
      const existingLinkedExpense = prevLinkedExpenseId
        ? existingExpenses.find((e) => e.id === prevLinkedExpenseId)
        : null;
      let nextLinkedExpenseId = existingLinkedExpense ? prevLinkedExpenseId : null;

      if (wantsLinkedExpense) {
        const savingsPayload = sanitizeExpensePayload({
          amount: cashAmount,
          currency: clean.currency,
          category: 'Savings',
          expense_date: clean.tx_date,
          note: linkedNote,
          savings_type:
            clean.funding_source === 'transfer_pot' ? 'withdrawal' : 'deposit',
          savings_source:
            clean.funding_source === 'monthly_savings' ? 'monthly' : 'extra',
          savings_goal_id:
            clean.funding_source === 'transfer_pot' ||
            clean.funding_source === 'deposit_pot'
              ? clean.savings_goal_id || null
              : null,
        });

        if (existingLinkedExpense) {
          const updatedExp = {
            ...existingLinkedExpense,
            ...savingsPayload,
            updated_at: now,
          };
          nextExpenses = nextExpenses.map((e) =>
            e.id === prevLinkedExpenseId ? updatedExp : e
          );
          if (!isDemoMode) {
            preOps.push({
              entity: 'expense',
              action: 'update',
              recordId: prevLinkedExpenseId,
              payload: savingsPayload,
              baseUpdatedAt: existingLinkedExpense.updated_at || null,
              clientUpdatedAt: now,
            });
          }
        } else {
          const newExpId = isDemoMode
            ? `demo-gold-exp-${Date.now()}`
            : generateUuid();
          nextLinkedExpenseId = newExpId;
          nextExpenses = [
            {
              id: newExpId,
              user_id: isDemoMode ? 'demo-user' : activeUserId,
              ...savingsPayload,
              created_at: now,
              updated_at: now,
            },
            ...nextExpenses,
          ];
          if (!isDemoMode) {
            preOps.push({
              entity: 'expense',
              action: 'create',
              recordId: newExpId,
              payload: savingsPayload,
              clientUpdatedAt: now,
            });
          }
        }
      } else if (existingLinkedExpense) {
        nextExpenses = nextExpenses.filter((e) => e.id !== prevLinkedExpenseId);
        nextLinkedExpenseId = null;
        if (!isDemoMode) {
          postOps.push({
            entity: 'expense',
            action: 'delete',
            recordId: prevLinkedExpenseId,
          });
        }
      }

      const prevLinkedIncomeId = editingGoldTx?.linked_income_id || null;
      const existingLinkedIncome = prevLinkedIncomeId
        ? existingIncomes.find((i) => i.id === prevLinkedIncomeId)
        : null;
      let nextLinkedIncomeId = existingLinkedIncome ? prevLinkedIncomeId : null;

      if (wantsLinkedIncome) {
        const incomePayload = sanitizeIncomePayload({
          amount: cashAmount,
          currency: clean.currency,
          source: 'Gold Sale',
          income_date: clean.tx_date,
          note: linkedNote,
          saved_amount: 0,
          spending_amount: 0,
          savings_source: 'extra',
          savings_goal_id: null,
        });

        if (existingLinkedIncome) {
          const updatedInc = {
            ...existingLinkedIncome,
            ...incomePayload,
            updated_at: now,
          };
          nextIncomes = nextIncomes.map((i) =>
            i.id === prevLinkedIncomeId ? updatedInc : i
          );
          if (!isDemoMode) {
            preOps.push({
              entity: 'income',
              action: 'update',
              recordId: prevLinkedIncomeId,
              payload: incomePayload,
              baseUpdatedAt: existingLinkedIncome.updated_at || null,
              clientUpdatedAt: now,
            });
          }
        } else {
          const newIncId = isDemoMode
            ? `demo-gold-inc-${Date.now()}`
            : generateUuid();
          nextLinkedIncomeId = newIncId;
          nextIncomes = [
            {
              id: newIncId,
              user_id: isDemoMode ? 'demo-user' : activeUserId,
              ...incomePayload,
              linked_savings_expense_id: null,
              linked_budget_entry_id: null,
              created_at: now,
              updated_at: now,
            },
            ...nextIncomes,
          ];
          if (!isDemoMode) {
            preOps.push({
              entity: 'income',
              action: 'create',
              recordId: newIncId,
              payload: incomePayload,
              clientUpdatedAt: now,
            });
          }
        }
      } else if (existingLinkedIncome) {
        nextIncomes = nextIncomes.filter((i) => i.id !== prevLinkedIncomeId);
        nextLinkedIncomeId = null;
        if (!isDemoMode) {
          postOps.push({
            entity: 'income',
            action: 'delete',
            recordId: prevLinkedIncomeId,
          });
        }
      }

      const finalGoldPayload = sanitizeGoldTransactionPayload({
        ...clean,
        linked_expense_id: nextLinkedExpenseId,
        linked_income_id: nextLinkedIncomeId,
      });

      const goldId = editingGoldTx
        ? editingGoldTx.id
        : isDemoMode
          ? `demo-gold-${Date.now()}`
          : generateUuid();

      const nextGoldRow = editingGoldTx
        ? { ...editingGoldTx, ...finalGoldPayload, updated_at: now }
        : {
            id: goldId,
            user_id: isDemoMode ? 'demo-user' : activeUserId,
            ...finalGoldPayload,
            created_at: now,
            updated_at: now,
          };

      const nextGoldTransactions = sortGoldTransactionsNewestFirst(
        editingGoldTx
          ? existingGold.map((g) => (g.id === goldId ? nextGoldRow : g))
          : [nextGoldRow, ...existingGold]
      );

      if (isDemoMode) {
        setExpenses(sortExpensesNewestFirst(nextExpenses));
        setIncomes(sortIncomesNewestFirst(nextIncomes));
        setGoldTransactions(nextGoldTransactions);
        setGoldTxModalOpen(false);
        setEditingGoldTx(null);
        showToast(
          editingGoldTx ? t('toastGoldUpdated') : t('toastGoldCreated')
        );
        return;
      }

      const queuedOps = [
        ...preOps,
        {
          entity: 'gold_transaction',
          action: editingGoldTx ? 'update' : 'create',
          recordId: goldId,
          payload: finalGoldPayload,
          baseUpdatedAt: editingGoldTx?.updated_at || null,
          clientUpdatedAt: now,
        },
        ...postOps,
      ];

      const { synced, conflicts } = await commitHybridWrite({
        nextSnapshot: {
          ...snapshotRef.current,
          expenses: sortExpensesNewestFirst(nextExpenses),
          incomes: sortIncomesNewestFirst(nextIncomes),
          goldTransactions: nextGoldTransactions,
        },
        ops: queuedOps,
      });

      setGoldTxModalOpen(false);
      setEditingGoldTx(null);
      if (conflicts.length > 0) {
        showConflictToast(conflicts);
      } else if (!synced) {
        showToast(t('toastSavedOffline'));
      } else {
        showToast(
          editingGoldTx ? t('toastGoldUpdated') : t('toastGoldCreated')
        );
      }
    } finally {
      setSavingGoldTx(false);
    }
  }

  const handleDeleteGoldTx = useCallback(
    async (txId) => {
      setDeletingGoldId(txId);
      try {
        const list = isDemoMode
          ? goldTransactions
          : snapshotRef.current.goldTransactions || [];
        const target = list.find((g) => g.id === txId);
        if (!target) return;

        if (isDemoMode) {
          setGoldTransactions((prev) => prev.filter((g) => g.id !== txId));
          if (target.linked_expense_id) {
            setExpenses((prev) =>
              prev.filter((e) => e.id !== target.linked_expense_id)
            );
          }
          if (target.linked_income_id) {
            setIncomes((prev) =>
              prev.filter((i) => i.id !== target.linked_income_id)
            );
          }
          showToast(t('toastGoldDeleted'));
          return;
        }

        const queuedOps = [
          {
            entity: 'gold_transaction',
            action: 'delete',
            recordId: txId,
          },
        ];

        let nextExpenses = snapshotRef.current.expenses;
        if (
          target.linked_expense_id &&
          nextExpenses.some((e) => e.id === target.linked_expense_id)
        ) {
          nextExpenses = nextExpenses.filter(
            (e) => e.id !== target.linked_expense_id
          );
          queuedOps.push({
            entity: 'expense',
            action: 'delete',
            recordId: target.linked_expense_id,
          });
        }

        let nextIncomes = snapshotRef.current.incomes;
        if (
          target.linked_income_id &&
          nextIncomes.some((i) => i.id === target.linked_income_id)
        ) {
          nextIncomes = nextIncomes.filter(
            (i) => i.id !== target.linked_income_id
          );
          queuedOps.push({
            entity: 'income',
            action: 'delete',
            recordId: target.linked_income_id,
          });
        }

        const nextGoldTransactions = (
          snapshotRef.current.goldTransactions || []
        ).filter((g) => g.id !== txId);

        const { synced } = await commitHybridWrite({
          nextSnapshot: {
            ...snapshotRef.current,
            expenses: nextExpenses,
            incomes: nextIncomes,
            goldTransactions: nextGoldTransactions,
          },
          ops: queuedOps,
        });

        showToast(synced ? t('toastGoldDeleted') : t('toastSavedOffline'));
      } catch (err) {
        showToast(err?.message || 'Failed to delete gold transaction.', 'error');
      } finally {
        setDeletingGoldId(null);
      }
    },
    [isDemoMode, goldTransactions, showToast, t]
  );

  async function handleSaveGoldSettings(nextGoldSettings) {
    setSavingGoldSettings(true);
    try {
      const normalized = normalizeGoldSettings(nextGoldSettings);
      if (isDemoMode) {
        setGoldSettings(normalized);
        setGoldSettingsModalOpen(false);
        showToast(t('toastGoldSettingsSaved'));
        return;
      }

      const { synced, conflicts } = await persistSettings(
        { gold_settings: normalized },
        ['gold_settings']
      );
      setGoldSettingsModalOpen(false);
      if (conflicts.length > 0) {
        showConflictToast(conflicts);
      } else {
        showToast(synced ? t('toastGoldSettingsSaved') : t('toastSavedOffline'));
      }
    } finally {
      setSavingGoldSettings(false);
    }
  }

  const currentMonth = getCurrentYearMonth();
  const todayDate = getTodayLocalDate();

  const reconciledIncomes = useMemo(
    () => reconcileIncomesWithLinkedExpenses(incomes, expenses),
    [incomes, expenses]
  );

  const reconciledBudgetEntries = useMemo(
    () =>
      reconcileOrphanedBudgetEntries(
        spendingBudgetEntries,
        spendingBudgetConfig,
        todayDate
      ),
    [spendingBudgetEntries, spendingBudgetConfig, todayDate]
  );

  const availableMonths = useMemo(
    () =>
      getAvailableMonths(
        expenses,
        currentMonth,
        reconciledIncomes,
        reconciledBudgetEntries
      ),
    [expenses, currentMonth, reconciledIncomes, reconciledBudgetEntries]
  );

  const incomeStats = useMemo(
    () =>
      calculateIncomeStats(
        reconciledIncomes,
        displayCurrency,
        exchangeRates,
        currentMonth
      ),
    [reconciledIncomes, displayCurrency, exchangeRates, currentMonth]
  );

  const effectiveDailyMonth =
    selectedMonth !== 'ALL' ? selectedMonth : dailyMonth;

  const effectiveSavingsSource =
    selectedCategory === 'Savings' ? selectedSavingsSource : 'ALL';

  const dailyScopedExpenses = useMemo(
    () =>
      filterExpenses(expenses, {
        category: selectedCategory,
        savingsSource: effectiveSavingsSource,
        search: searchQuery,
      }),
    [expenses, selectedCategory, effectiveSavingsSource, searchQuery]
  );

  const dailySummary = useMemo(
    () =>
      calculateDailySpendingSummary(
        dailyScopedExpenses,
        effectiveDailyMonth,
        displayCurrency,
        exchangeRates,
        { locale, today: todayDate }
      ),
    [
      dailyScopedExpenses,
      effectiveDailyMonth,
      displayCurrency,
      exchangeRates,
      locale,
      todayDate,
    ]
  );

  const filteredExpenses = useMemo(
    () =>
      filterExpenses(expenses, {
        month: selectedMonth,
        date: selectedDate,
        category: selectedCategory,
        savingsSource: effectiveSavingsSource,
        search: searchQuery,
      }),
    [
      expenses,
      selectedMonth,
      selectedDate,
      selectedCategory,
      effectiveSavingsSource,
      searchQuery,
    ]
  );

  const budgetListItems = useMemo(
    () => buildBudgetListItems(reconciledBudgetEntries),
    [reconciledBudgetEntries]
  );

  const includeBudgetItems =
    selectedCategory === 'Budget' ||
    (selectedCategory === 'ALL' && showBudgetInList);

  const filteredBudgetListItems = useMemo(() => {
    if (!includeBudgetItems || budgetListItems.length === 0) return [];
    return filterExpenses(budgetListItems, {
      month: selectedMonth,
      date: selectedDate,
      category: selectedCategory,
      savingsSource: effectiveSavingsSource,
      search: searchQuery,
    });
  }, [
    includeBudgetItems,
    budgetListItems,
    selectedMonth,
    selectedDate,
    selectedCategory,
    effectiveSavingsSource,
    searchQuery,
  ]);

  const expenseListItems = useMemo(
    () =>
      mergeExpenseAndBudgetListItems(
        filteredExpenses,
        filteredBudgetListItems,
        reconciledIncomes
      ),
    [filteredExpenses, filteredBudgetListItems, reconciledIncomes]
  );

  const hasActiveFilters =
    selectedMonth !== 'ALL' ||
    selectedDate !== 'ALL' ||
    selectedCategory !== 'ALL' ||
    effectiveSavingsSource !== 'ALL' ||
    searchQuery.trim() !== '';

  const stats = useMemo(
    () =>
      calculateDashboardStats(
        expenses,
        filteredExpenses,
        displayCurrency,
        exchangeRates,
        currentMonth,
        customCategories,
        todayDate
      ),
    [
      expenses,
      filteredExpenses,
      displayCurrency,
      exchangeRates,
      currentMonth,
      customCategories,
      todayDate,
    ]
  );

  const knownCategories = useMemo(
    () => getKnownCategoryNames(customCategories, expenses),
    [customCategories, expenses]
  );

  const monthlyComparison = useMemo(
    () =>
      calculateMonthlyComparison(
        expenses,
        displayCurrency,
        exchangeRates,
        locale
      ),
    [expenses, displayCurrency, exchangeRates, locale]
  );

  const goalsSummary = useMemo(
    () =>
      calculateSavingsGoalsSummary(
        savingsGoals,
        expenses,
        displayCurrency,
        exchangeRates
      ),
    [savingsGoals, expenses, displayCurrency, exchangeRates]
  );

  const goldPortfolio = useMemo(
    () =>
      calculateGoldPortfolio(
        goldTransactions,
        goldSettings,
        displayCurrency,
        exchangeRates
      ),
    [goldTransactions, goldSettings, displayCurrency, exchangeRates]
  );

  const budgetBreakdown = useMemo(
    () =>
      calculatePeriodBudgetBreakdown({
        allExpenses: expenses,
        budgetConfig: spendingBudgetConfig,
        budgetEntries: reconciledBudgetEntries,
        legacyMonthlyBudget: monthlySpendingBudget,
        legacyMonthlyBudgetCurrency: monthlySpendingBudgetCurrency,
        displayCurrency,
        exchangeRates,
        today: todayDate,
        locale,
      }),
    [
      expenses,
      spendingBudgetConfig,
      reconciledBudgetEntries,
      monthlySpendingBudget,
      monthlySpendingBudgetCurrency,
      displayCurrency,
      exchangeRates,
      todayDate,
      locale,
    ]
  );

  const budgetCycleHistory = useMemo(
    () =>
      buildBudgetCycleHistory({
        allExpenses: expenses,
        budgetConfig: spendingBudgetConfig,
        budgetEntries: reconciledBudgetEntries,
        displayCurrency,
        exchangeRates,
        today: todayDate,
        locale,
      }),
    [
      expenses,
      spendingBudgetConfig,
      reconciledBudgetEntries,
      displayCurrency,
      exchangeRates,
      todayDate,
      locale,
    ]
  );

  useLayoutEffect(() => {
    if (pendingTabScrollRef.current === null) return;
    const targetY = pendingTabScrollRef.current;
    pendingTabScrollRef.current = null;
    if (typeof window !== 'undefined' && window.scrollY !== targetY) {
      window.scrollTo({ top: targetY, behavior: 'auto' });
    }
  }, [activeTab]);

  useLayoutEffect(() => {
    if (expenseScrollRequest === 0) return;
    const el = expenseSectionRef.current;
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [expenseScrollRequest]);

  function handleSelectTab(nextTab) {
    if (typeof window === 'undefined') {
      setActiveTab(nextTab);
      return;
    }

    if (nextTab === activeTab) {
      tabScrollPositionsRef.current[activeTab] = 0;
      if (window.scrollY > 0) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    tabScrollPositionsRef.current[activeTab] = window.scrollY;
    pendingTabScrollRef.current = tabScrollPositionsRef.current[nextTab] ?? 0;
    setActiveTab(nextTab);
  }

  function handleNavigateToExpenseDay(date) {
    if (!date) return;
    const targetMonth = date.slice(0, 7);
    if (selectedMonth !== 'ALL' && selectedMonth !== targetMonth) {
      setSelectedMonth(availableMonths.includes(targetMonth) ? targetMonth : 'ALL');
    }
    if (availableMonths.includes(targetMonth)) {
      setDailyMonth(targetMonth);
    }
    setSelectedDate(date);
    setSelectedCategory('ALL');
    setSelectedSavingsSource('ALL');
    setSearchQuery('');
    if (activeTab !== 'expenses' && activeTab !== 'all') {
      if (typeof window !== 'undefined') {
        tabScrollPositionsRef.current[activeTab] = window.scrollY;
      }
      pendingTabScrollRef.current = null;
      setActiveTab('expenses');
    }
    setExpenseScrollRequest((prev) => prev + 1);
  }

  function handleOpenBudgetModal(
    initialMode = 'set',
    presetDate = null,
    weekRange = null,
    entryId = null
  ) {
    setMonthlyBudgetInitialMode(initialMode);
    setMonthlyBudgetPresetDate(presetDate);
    setMonthlyBudgetWeekRange(weekRange);
    setMonthlyBudgetInitialEntryId(entryId);
    setMonthlyBudgetModalOpen(true);
  }

  function handleEditBudgetEntryFromList(budgetListItem) {
    const entryId = budgetListItem?.budget_entry_id;
    if (!entryId) return;
    if (entryId.startsWith('budget-inc-')) {
      const linkedIncome = reconciledIncomes.find(
        (inc) => inc.linked_budget_entry_id === entryId
      );
      if (linkedIncome) {
        handleOpenIncomeModal(linkedIncome);
        return;
      }
    }
    handleOpenBudgetModal('add', budgetListItem.expense_date, null, entryId);
  }

  async function handleDeleteBudgetEntryFromList(budgetEntryId) {
    if (!budgetEntryId) return;
    setDeletingBudgetId(budgetEntryId);
    try {
      const existingEntries = isDemoMode
        ? spendingBudgetEntries
        : snapshotRef.current.settings?.spending_budget_entries ||
          spendingBudgetEntries;
      const nextEntries = existingEntries.filter(
        (entry) => entry.id !== budgetEntryId
      );
      const budgetOverrides = computeUpdatedBudgetSettings(nextEntries);
      await handleSaveMonthlyBudget({
        ...budgetOverrides,
        actionType: 'deleteEntry',
        keepOpen: true,
      });
    } finally {
      setDeletingBudgetId(null);
    }
  }

  function handleClearFilters() {
    setSelectedMonth('ALL');
    setSelectedDate('ALL');
    setSelectedCategory('ALL');
    setSelectedSavingsSource('ALL');
    setSearchQuery('');
  }

  function handleOpenAddModal(preset = null) {
    setEditingExpense(null);
    setSelectedCategoryOverride(null);
    setPresetExpenseDraft(preset && !preset.nativeEvent ? preset : null);
    setExpenseModalOpen(true);
  }

  function handleOpenEditModal(expense) {
    setEditingExpense(expense);
    setSelectedCategoryOverride(null);
    setPresetExpenseDraft(null);
    setExpenseModalOpen(true);
  }

  function handleOpenIncomeModal(income = null) {
    if (income && !income.nativeEvent) {
      const reconciled =
        reconciledIncomes.find((item) => item.id === income.id) || income;
      setEditingIncome(reconciled);
    } else {
      setEditingIncome(null);
    }
    setIncomeModalOpen(true);
  }

  if (authLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-2.5 text-center text-sm font-medium text-slate-600 sm:flex-row sm:text-left dark:text-slate-300">
          <Loader2
            className="h-5 w-5 shrink-0 animate-spin text-slate-900 dark:text-emerald-400"
            aria-hidden="true"
          />
          <span className="max-w-xs sm:max-w-none">{t('loadingWorkspace')}</span>
        </div>
      </div>
    );
  }

  if ((!activeUserId && !isDemoMode) || passwordRecoveryMode) {
    return (
      <>
        <Toast toast={toast} onDismiss={() => setToast(null)} />
        <AuthView
          theme={theme}
          recoveryMode={passwordRecoveryMode}
          onPasswordRecovered={() => {
            setPasswordRecoveryMode(false);
            showToast(t('toastPasswordUpdated'));
          }}
          onToggleTheme={handleToggleTheme}
          onEnterDemo={!isSupabaseConfigured ? handleEnterDemo : undefined}
        />
      </>
    );
  }

  const userEmail = activeUserEmail;

  return (
    <div className="min-h-dvh bg-slate-50 pb-28 md:pb-12 dark:bg-slate-950">
      <Toast toast={toast} onDismiss={() => setToast(null)} />

      <Header
        userEmail={userEmail}
        isDemoMode={isDemoMode}
        isOnline={isOnline}
        pendingSyncCount={pendingSyncCount}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        displayCurrency={displayCurrency}
        currencyDisabled={dataLoading}
        onChangeDisplayCurrency={handleChangeDisplayCurrency}
        onOpenCategories={() => {
          setCategoriesOpenedFromExpense(false);
          setCategoriesModalOpen(true);
        }}
        onOpenCurrencySettings={() => setCurrencyModalOpen(true)}
        onOpenExport={() => {
          setExportModalTab('export');
          setExportModalOpen(true);
        }}
        onOpenImport={() => {
          setExportModalTab('import');
          setExportModalOpen(true);
        }}
        onOpenAccount={() => setAccountModalOpen(true)}
        onOpenAddExpense={() => handleOpenAddModal()}
        onRefresh={() => loadAccountData(activeUserId, { silent: true })}
        isRefreshing={isRefreshing}
        onSignOut={handleSignOut}
      />

      <main className="mx-auto max-w-6xl space-y-5 px-4 pt-5 sm:px-6 sm:pt-6">
        {!isDemoMode && !isOnline && (
          <StatusBanner
            tone="amber"
            icon={WifiOff}
            action={
              pendingSyncCount > 0 && (
                <span className="inline-flex w-fit shrink-0 items-center self-start rounded-full bg-amber-200/80 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums sm:self-center dark:bg-amber-900/70">
                  {t('syncPendingBadge', { count: pendingSyncCount })}
                </span>
              )
            }
          >
            {t('offlineBanner')}
          </StatusBanner>
        )}

        {!isDemoMode && isOnline && syncReauthRequired && (
          <StatusBanner
            tone="rose"
            icon={RefreshCw}
            action={
              <button
                type="button"
                onClick={handleReauthenticate}
                className="inline-flex min-h-[36px] w-full shrink-0 items-center justify-center rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700 sm:min-h-0 sm:w-auto sm:rounded-lg sm:px-3 dark:bg-rose-500 dark:text-slate-950 dark:hover:bg-rose-400"
              >
                {t('reauthSignInBtn')}
              </button>
            }
          >
            {t('reauthBanner')}
          </StatusBanner>
        )}

        {isDemoMode && (
          <StatusBanner
            tone="amber"
            icon={Sparkles}
            action={
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex w-fit shrink-0 items-center self-start rounded-lg bg-amber-200/70 px-2.5 py-1 font-semibold text-amber-950 transition hover:bg-amber-200 sm:self-center sm:bg-transparent sm:p-0 sm:underline sm:underline-offset-2 sm:hover:bg-transparent sm:hover:text-amber-700 dark:bg-amber-900/60 dark:text-amber-100 dark:hover:bg-amber-900 sm:dark:bg-transparent sm:dark:hover:text-amber-300"
              >
                {t('exitDemo')}
              </button>
            }
          >
            {t('demoBanner')}
          </StatusBanner>
        )}

        {schemaNeedsUpdate && (
          <StatusBanner tone="amber" icon={AlertTriangle} boldMessage={false}>
            <strong>{t('schemaBannerPrefix')}</strong>{' '}
            {missingClientTimestamp
              ? t('schemaClientTimestampBanner')
              : t('schemaBannerBody')}
          </StatusBanner>
        )}

        {dataLoading ? (
          <div className="space-y-4">
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200/90 bg-white px-5 py-8 text-center shadow-xs sm:flex-row sm:px-6 sm:py-12 sm:text-left md:py-14 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800">
                <Loader2
                  className="h-5 w-5 animate-spin text-slate-900 dark:text-emerald-400"
                  aria-hidden="true"
                />
              </div>
              <span className="max-w-xs text-sm font-medium leading-relaxed text-slate-600 sm:max-w-md md:max-w-none dark:text-slate-300">
                {t('syncingWorkspace')}
              </span>
            </div>

            <div
              aria-hidden="true"
              className="-mx-4 flex gap-2.5 overflow-hidden px-4 sm:mx-0 sm:gap-3 sm:px-0 lg:grid lg:grid-cols-4 lg:gap-4"
            >
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="w-[72%] min-w-[210px] max-w-[260px] shrink-0 rounded-2xl border border-slate-200/70 bg-white p-3 sm:w-[240px] sm:p-3.5 lg:w-auto lg:min-w-0 lg:max-w-none lg:shrink lg:p-5 dark:border-slate-800/80 dark:bg-slate-900/70"
                >
                  <div className="h-3 w-20 animate-pulse rounded-md bg-slate-200/80 dark:bg-slate-800" />
                  <div className="mt-2 h-6 w-24 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            <TabletViewTabs
              activeTab={activeTab}
              onSelectTab={handleSelectTab}
              expenseCount={filteredExpenses.length}
            />

            <div
              className={
                activeTab === 'expenses' ||
                activeTab === 'analytics' ||
                activeTab === 'all'
                  ? 'block'
                  : 'hidden xl:block'
              }
            >
              <SummaryCards
                stats={stats}
                displayCurrency={displayCurrency}
                budgetBreakdown={budgetBreakdown}
                onEditMonthlyBudget={() => handleOpenBudgetModal('set')}
                currentMonth={currentMonth}
                hasActiveFilters={hasActiveFilters}
                horizontalMobile={activeTab !== 'analytics'}
              />
            </div>

            <div
              className={
                activeTab === 'budget'
                  ? 'block'
                  : activeTab === 'all'
                    ? 'hidden md:block'
                    : 'hidden xl:block'
              }
            >
              <IncomeSection
                incomes={reconciledIncomes}
                incomeStats={incomeStats}
                savingsGoals={savingsGoals}
                displayCurrency={displayCurrency}
                exchangeRates={exchangeRates}
                onOpenRecordIncome={() => handleOpenIncomeModal()}
                onEditIncome={handleOpenIncomeModal}
                onDeleteIncome={handleDeleteIncome}
                deletingIncomeId={deletingIncomeId}
              />
            </div>

            <div
              className={
                activeTab === 'budget'
                  ? 'block'
                  : activeTab === 'all'
                    ? 'hidden md:block'
                    : 'hidden xl:block'
              }
            >
              <BudgetBreakdownSection
                budgetBreakdown={budgetBreakdown}
                budgetConfig={spendingBudgetConfig}
                budgetEntries={reconciledBudgetEntries}
                cycleHistory={budgetCycleHistory}
                displayCurrency={displayCurrency}
                exchangeRates={exchangeRates}
                savingBudget={savingMonthlyBudget}
                onOpenBudgetModal={handleOpenBudgetModal}
                onOpenEndCycle={() => setEndCycleModalOpen(true)}
                onDeleteHistoryCycle={handleDeleteHistoryCycle}
                onSaveBudgetChange={handleSaveMonthlyBudget}
                onSelectDay={handleNavigateToExpenseDay}
              />
            </div>

            <div
              className={
                activeTab === 'savings'
                  ? 'space-y-5'
                  : activeTab === 'all'
                    ? 'hidden space-y-5 md:block'
                    : 'hidden space-y-5 xl:block'
              }
            >
              <SavingsSection
                stats={stats}
                goalsSummary={goalsSummary}
                monthlyComparison={monthlyComparison}
                monthlyGoal={monthlySavingsGoal}
                monthlyGoalCurrency={monthlySavingsGoalCurrency}
                displayCurrency={displayCurrency}
                exchangeRates={exchangeRates}
                currentMonth={currentMonth}
                onEditMonthlyGoal={() => setMonthlyGoalModalOpen(true)}
                onOpenNewGoal={() => {
                  setEditingGoal(null);
                  setGoalModalOpen(true);
                }}
                onEditGoal={(goal) => {
                  setEditingGoal(goal);
                  setGoalModalOpen(true);
                }}
                onDeleteGoal={handleDeleteGoal}
                onDepositToGoal={(goal) =>
                  handleOpenAddModal({
                    category: 'Savings',
                    savings_type: 'deposit',
                    savings_goal_id: goal.id,
                    currency: goal.currency,
                  })
                }
                onWithdrawFromGoal={(goal) =>
                  handleOpenAddModal({
                    category: 'Savings',
                    savings_type: 'withdrawal',
                    savings_goal_id: goal.id,
                    currency: goal.currency,
                  })
                }
                deletingGoalId={deletingGoalId}
              />

              <GoldVaultSection
                goldTransactions={goldTransactions}
                portfolio={goldPortfolio}
                savingsGoals={savingsGoals}
                displayCurrency={displayCurrency}
                onOpenBuyGold={handleOpenBuyGold}
                onOpenSellGold={handleOpenSellGold}
                onEditGoldTx={handleEditGoldTx}
                onDeleteGoldTx={handleDeleteGoldTx}
                onOpenGoldSettings={handleOpenGoldSettings}
                deletingGoldId={deletingGoldId}
              />
            </div>

            <div
              className={
                activeTab === 'analytics'
                  ? 'space-y-5'
                  : activeTab === 'all'
                    ? 'hidden space-y-5 md:block'
                    : 'hidden space-y-5 xl:block'
              }
            >
              <CategoryChart
                breakdown={stats.categoryBreakdown}
                total={stats.filteredSpentTotal}
                monthlyComparison={monthlyComparison}
                customCategories={customCategories}
                displayCurrency={displayCurrency}
                isDark={theme === 'dark'}
              />

              <DailyExpensesSection
                dailySummary={dailySummary}
                availableMonths={availableMonths}
                selectedDailyMonth={effectiveDailyMonth}
                onChangeDailyMonth={(nextMonth) => {
                  setDailyMonth(nextMonth);
                  if (
                    selectedDate !== 'ALL' &&
                    !selectedDate.startsWith(nextMonth)
                  ) {
                    setSelectedDate('ALL');
                  }
                }}
                monthLockedByFilter={selectedMonth !== 'ALL'}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                displayCurrency={displayCurrency}
                isDark={theme === 'dark'}
              />
            </div>

            <div
              ref={expenseSectionRef}
              className={
                activeTab === 'expenses' || activeTab === 'all'
                  ? 'scroll-mt-20 space-y-5'
                  : 'hidden scroll-mt-20 space-y-5 xl:block'
              }
            >
              <FilterBar
                availableMonths={availableMonths}
                categories={knownCategories}
                includeBudgetOption={budgetListItems.length > 0}
                currentMonth={currentMonth}
                selectedMonth={selectedMonth}
                onSelectMonth={(nextMonth) => {
                  setSelectedMonth(nextMonth);
                  if (nextMonth !== 'ALL') {
                    setDailyMonth(nextMonth);
                    if (
                      selectedDate !== 'ALL' &&
                      !selectedDate.startsWith(nextMonth)
                    ) {
                      setSelectedDate('ALL');
                    }
                  }
                }}
                selectedDate={selectedDate}
                onSelectDate={(nextDate) => {
                  if (!nextDate || nextDate === 'ALL') {
                    setSelectedDate('ALL');
                    return;
                  }
                  const targetMonth = nextDate.slice(0, 7);
                  if (selectedMonth !== 'ALL' && selectedMonth !== targetMonth) {
                    setSelectedMonth(
                      availableMonths.includes(targetMonth) ? targetMonth : 'ALL'
                    );
                  }
                  if (availableMonths.includes(targetMonth)) {
                    setDailyMonth(targetMonth);
                  }
                  setSelectedDate(nextDate);
                }}
                onClearDate={() => setSelectedDate('ALL')}
                selectedCategory={selectedCategory}
                onSelectCategory={(nextCategory) => {
                  setSelectedCategory(nextCategory);
                  if (nextCategory !== 'Savings') {
                    setSelectedSavingsSource('ALL');
                  }
                }}
                selectedSavingsSource={selectedSavingsSource}
                onSelectSavingsSource={setSelectedSavingsSource}
                searchQuery={searchQuery}
                onChangeSearch={setSearchQuery}
                hasActiveFilters={hasActiveFilters}
                onClearFilters={handleClearFilters}
                resultCount={expenseListItems.length}
              />

              <ExpenseList
                expenses={expenseListItems}
                allExpensesCount={
                  expenses.length +
                  (includeBudgetItems ? budgetListItems.length : 0)
                }
                filterResetKey={`${selectedMonth}|${selectedDate}|${selectedCategory}|${effectiveSavingsSource}|${searchQuery}|${showBudgetInList}`}
                savingsGoals={savingsGoals}
                customCategories={customCategories}
                displayCurrency={displayCurrency}
                exchangeRates={exchangeRates}
                hasBudgetEntries={budgetListItems.length > 0}
                showBudgetEntries={showBudgetInList}
                selectedCategory={selectedCategory}
                onToggleBudgetEntries={() =>
                  setShowBudgetInList((prev) => !prev)
                }
                onEdit={handleOpenEditModal}
                onDelete={handleDeleteExpense}
                onEditBudgetEntry={handleEditBudgetEntryFromList}
                onDeleteBudgetEntry={handleDeleteBudgetEntryFromList}
                onEditIncome={handleOpenIncomeModal}
                onDeleteIncome={handleDeleteIncome}
                onOpenAdd={() => handleOpenAddModal()}
                onOpenImport={() => {
                  setExportModalTab('import');
                  setExportModalOpen(true);
                }}
                onClearFilters={handleClearFilters}
                deletingId={deletingId}
                deletingBudgetId={deletingBudgetId}
                deletingIncomeId={deletingIncomeId}
              />
            </div>
          </>
        )}
      </main>

      {/* Mobile bottom navigation dock + Add Expense button */}
      <MobileBottomBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenAdd={() => handleOpenAddModal()}
      />

      <ExpenseModal
        isOpen={expenseModalOpen}
        editingExpense={editingExpense}
        presetDraft={presetExpenseDraft}
        savingsGoals={savingsGoals}
        goalsSummary={goalsSummary}
        customCategories={customCategories}
        selectedCategoryOverride={selectedCategoryOverride}
        onOpenManageCategories={() => {
          setCategoriesOpenedFromExpense(true);
          setCategoriesModalOpen(true);
        }}
        onSwitchToIncome={() => {
          setExpenseModalOpen(false);
          setEditingExpense(null);
          setPresetExpenseDraft(null);
          setSelectedCategoryOverride(null);
          handleOpenIncomeModal();
        }}
        defaultCurrency={displayCurrency}
        displayCurrency={displayCurrency}
        exchangeRates={exchangeRates}
        onClose={() => {
          if (!savingExpense) {
            setExpenseModalOpen(false);
            setEditingExpense(null);
            setPresetExpenseDraft(null);
            setSelectedCategoryOverride(null);
          }
        }}
        onSubmit={handleSaveExpense}
        saving={savingExpense}
      />

      <CategoriesModal
        isOpen={categoriesModalOpen}
        customCategories={customCategories}
        expenses={expenses}
        onClose={() => {
          if (!savingCategories) {
            setCategoriesModalOpen(false);
            setCategoriesOpenedFromExpense(false);
          }
        }}
        onSaveCategories={handleSaveCustomCategories}
        onRenameCategory={handleRenameCategory}
        onCreatedCategory={(newCatName) => {
          if (categoriesOpenedFromExpense) {
            setSelectedCategoryOverride(newCatName);
            setCategoriesModalOpen(false);
            setCategoriesOpenedFromExpense(false);
          }
        }}
        saving={savingCategories}
      />

      <SavingsGoalModal
        isOpen={goalModalOpen}
        editingGoal={editingGoal}
        defaultCurrency={displayCurrency}
        onClose={() => {
          if (!savingGoal) {
            setGoalModalOpen(false);
            setEditingGoal(null);
          }
        }}
        onSubmit={handleSaveGoal}
        saving={savingGoal}
      />

      <MonthlyGoalModal
        isOpen={monthlyGoalModalOpen}
        monthlyGoal={monthlySavingsGoal}
        monthlyGoalCurrency={monthlySavingsGoalCurrency}
        displayCurrency={displayCurrency}
        exchangeRates={exchangeRates}
        onClose={() => {
          if (!savingMonthlyGoal) setMonthlyGoalModalOpen(false);
        }}
        onSave={handleSaveMonthlyGoal}
        saving={savingMonthlyGoal}
      />

      <MonthlyBudgetModal
        isOpen={monthlyBudgetModalOpen}
        initialMode={monthlyBudgetInitialMode}
        initialPresetDate={monthlyBudgetPresetDate}
        initialWeekRange={monthlyBudgetWeekRange}
        initialEntryId={monthlyBudgetInitialEntryId}
        budgetConfig={spendingBudgetConfig}
        budgetEntries={reconciledBudgetEntries}
        budgetBreakdown={budgetBreakdown}
        displayCurrency={displayCurrency}
        exchangeRates={exchangeRates}
        onClose={() => {
          if (!savingMonthlyBudget) {
            setMonthlyBudgetModalOpen(false);
            setMonthlyBudgetPresetDate(null);
            setMonthlyBudgetWeekRange(null);
            setMonthlyBudgetInitialEntryId(null);
          }
        }}
        onSave={handleSaveMonthlyBudget}
        onRequestEndCycle={() => setEndCycleModalOpen(true)}
        saving={savingMonthlyBudget}
      />

      <EndBudgetCycleModal
        isOpen={endCycleModalOpen}
        budgetBreakdown={budgetBreakdown}
        budgetConfig={spendingBudgetConfig}
        displayCurrency={displayCurrency}
        exchangeRates={exchangeRates}
        saving={savingMonthlyBudget}
        onClose={() => {
          if (!savingMonthlyBudget) setEndCycleModalOpen(false);
        }}
        onConfirm={handleEndBudgetCycle}
      />

      <CurrencySettingsModal
        isOpen={currencyModalOpen}
        exchangeRates={exchangeRates}
        displayCurrency={displayCurrency}
        onClose={() => {
          if (!savingRates) setCurrencyModalOpen(false);
        }}
        onSave={handleSaveExchangeRates}
        saving={savingRates}
      />

      <ExportModal
        isOpen={exportModalOpen}
        initialTab={exportModalTab}
        filteredExpenses={filteredExpenses}
        allExpenses={expenses}
        savingsGoals={savingsGoals}
        incomes={reconciledIncomes}
        goldTransactions={goldTransactions}
        budgetEntries={reconciledBudgetEntries}
        workspaceSettings={{
          display_currency: displayCurrency,
          exchange_rates: exchangeRates,
          monthly_savings_goal: monthlySavingsGoal,
          monthly_savings_goal_currency: monthlySavingsGoalCurrency,
          monthly_spending_budget: monthlySpendingBudget,
          monthly_spending_budget_currency: monthlySpendingBudgetCurrency,
          spending_budget_config: spendingBudgetConfig,
          spending_budget_entries: reconciledBudgetEntries,
          custom_categories: customCategories,
          gold_settings: goldSettings,
        }}
        displayCurrency={displayCurrency}
        exchangeRates={exchangeRates}
        onClose={() => {
          if (!importingData) setExportModalOpen(false);
        }}
        onExported={(msg) => showToast(msg)}
        onImportData={handleImportData}
        importing={importingData}
      />

      <IncomeModal
        isOpen={incomeModalOpen}
        editingIncome={editingIncome}
        savingsGoals={savingsGoals}
        defaultCurrency={displayCurrency}
        displayCurrency={displayCurrency}
        exchangeRates={exchangeRates}
        onClose={() => {
          if (!savingIncome) {
            setIncomeModalOpen(false);
            setEditingIncome(null);
          }
        }}
        onSubmit={handleSaveIncome}
        saving={savingIncome}
      />

      {goldTxModalOpen && (
        <GoldTransactionModal
          isOpen={goldTxModalOpen}
          initialTxType={goldTxInitialType}
          editingTx={editingGoldTx}
          savingsGoals={savingsGoals}
          goldPortfolio={goldPortfolio}
          goldSettings={goldSettings}
          displayCurrency={displayCurrency}
          onClose={() => {
            if (!savingGoldTx) {
              setGoldTxModalOpen(false);
              setEditingGoldTx(null);
            }
          }}
          onSubmit={handleSaveGoldTx}
          saving={savingGoldTx}
        />
      )}

      {goldSettingsModalOpen && (
        <GoldSettingsModal
          isOpen={goldSettingsModalOpen}
          goldSettings={goldSettings}
          knownPurities={goldPortfolio.knownPurities}
          onClose={() => {
            if (!savingGoldSettings) setGoldSettingsModalOpen(false);
          }}
          onSave={handleSaveGoldSettings}
          saving={savingGoldSettings}
        />
      )}

      <AccountDataModal
        isOpen={accountModalOpen}
        userEmail={userEmail}
        isDemoMode={isDemoMode}
        isOnline={isOnline}
        allExpenses={expenses}
        savingsGoals={savingsGoals}
        incomes={reconciledIncomes}
        goldTransactions={goldTransactions}
        workspaceSettings={{
          display_currency: displayCurrency,
          exchange_rates: exchangeRates,
          monthly_savings_goal: monthlySavingsGoal,
          monthly_savings_goal_currency: monthlySavingsGoalCurrency,
          monthly_spending_budget: monthlySpendingBudget,
          monthly_spending_budget_currency: monthlySpendingBudgetCurrency,
          spending_budget_config: spendingBudgetConfig,
          spending_budget_entries: reconciledBudgetEntries,
          custom_categories: customCategories,
          gold_settings: goldSettings,
        }}
        displayCurrency={displayCurrency}
        exchangeRates={exchangeRates}
        onClose={() => {
          if (!changingPassword && !clearingData && !deletingAccount) {
            setAccountModalOpen(false);
          }
        }}
        onBackupExported={(msg) => showToast(msg)}
        onChangePassword={handleChangePassword}
        onClearData={handleClearData}
        onRestoreDemo={handleRestoreDemoData}
        onDeleteAccount={handleDeleteAccount}
        changingPassword={changingPassword}
        clearing={clearingData}
        deleting={deletingAccount}
      />
    </div>
  );
}

export function App() {
  return (
    <I18nProvider>
      <AppContent />
    </I18nProvider>
  );
}

export default App;
