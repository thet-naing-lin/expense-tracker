import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  Loader2,
  RefreshCw,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { BudgetBreakdownSection } from './components/BudgetBreakdownSection.jsx';
import { CategoryChart } from './components/CategoryChart.jsx';
import { CurrencySettingsModal } from './components/CurrencySettingsModal.jsx';
import { DailyExpensesSection } from './components/DailyExpensesSection.jsx';
import { ExpenseList } from './components/ExpenseList.jsx';
import { ExpenseModal } from './components/ExpenseModal.jsx';
import { FilterBar } from './components/FilterBar.jsx';
import { GoldVaultSection } from './components/GoldVaultSection.jsx';
import { Header } from './components/Header.jsx';
import { IncomeSection } from './components/IncomeSection.jsx';
import { MonthlyGoalModal } from './components/MonthlyGoalModal.jsx';
import {
  MobileBottomBar,
  TabletViewTabs,
} from './components/NavigationTabs.jsx';
import { SavingsGoalModal } from './components/SavingsGoalModal.jsx';
import { SavingsSection } from './components/SavingsSection.jsx';
import { StatusBanner } from './components/StatusBanner.jsx';
import { SummaryCards } from './components/SummaryCards.jsx';
import { ToastProvider, useToast } from './components/Toast.jsx';

function lazyNamed(loader, exportName) {
  return lazy(() =>
    loader().then((mod) => ({ default: mod[exportName] }))
  );
}

const AuthView = lazyNamed(
  () => import('./components/AuthView.jsx'),
  'AuthView'
);
const CategoriesModal = lazyNamed(
  () => import('./components/CategoriesModal.jsx'),
  'CategoriesModal'
);
const MonthlyBudgetModal = lazyNamed(
  () => import('./components/MonthlyBudgetModal.jsx'),
  'MonthlyBudgetModal'
);
const EndBudgetCycleModal = lazyNamed(
  () => import('./components/EndBudgetCycleModal.jsx'),
  'EndBudgetCycleModal'
);
const ExportModal = lazyNamed(
  () => import('./components/ExportModal.jsx'),
  'ExportModal'
);
const IncomeModal = lazyNamed(
  () => import('./components/IncomeModal.jsx'),
  'IncomeModal'
);
const GoldTransactionModal = lazyNamed(
  () => import('./components/GoldTransactionModal.jsx'),
  'GoldTransactionModal'
);
const GoldSettingsModal = lazyNamed(
  () => import('./components/GoldSettingsModal.jsx'),
  'GoldSettingsModal'
);
const AccountDataModal = lazyNamed(
  () => import('./components/AccountDataModal.jsx'),
  'AccountDataModal'
);
import { useAccountAndImportMutations } from './hooks/useAccountAndImportMutations.js';
import { useAuthAndSync } from './hooks/useAuthAndSync.js';
import { useExpenseAndGoalMutations } from './hooks/useExpenseAndGoalMutations.js';
import { useGoldMutations } from './hooks/useGoldMutations.js';
import { useIncomeMutations } from './hooks/useIncomeMutations.js';
import { useSettingsAndBudgetMutations } from './hooks/useSettingsAndBudgetMutations.js';
import { getKnownCategoryNames } from './lib/constants.js';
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
} from './lib/expenses.js';
import { calculateGoldPortfolio } from './lib/gold.js';
import { I18nProvider, useI18n } from './lib/I18nContext.jsx';
import { isSupabaseConfigured } from './lib/supabaseClient.js';
import { applyTheme, getInitialTheme } from './lib/theme.js';

function useAnalyticsViewportMatch() {
  const getFlags = () => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return { isMd: true, isXl: true };
    }
    return {
      isMd: window.matchMedia('(min-width: 768px)').matches,
      isXl: window.matchMedia('(min-width: 1280px)').matches,
    };
  };

  const [flags, setFlags] = useState(getFlags);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return undefined;
    }
    const mdQuery = window.matchMedia('(min-width: 768px)');
    const xlQuery = window.matchMedia('(min-width: 1280px)');
    const update = () =>
      setFlags({ isMd: mdQuery.matches, isXl: xlQuery.matches });
    update();
    mdQuery.addEventListener?.('change', update);
    xlQuery.addEventListener?.('change', update);
    return () => {
      mdQuery.removeEventListener?.('change', update);
      xlQuery.removeEventListener?.('change', update);
    };
  }, []);

  return flags;
}

function AppContent() {
  const { t, locale } = useI18n();
  const showToast = useToast();
  const { isMd: isMdViewport, isXl: isXlViewport } =
    useAnalyticsViewportMatch();
  const [theme, setTheme] = useState(getInitialTheme);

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

  const [categoriesModalOpen, setCategoriesModalOpen] = useState(false);
  const [categoriesOpenedFromExpense, setCategoriesOpenedFromExpense] =
    useState(false);

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);

  const [monthlyGoalModalOpen, setMonthlyGoalModalOpen] = useState(false);

  const [monthlyBudgetModalOpen, setMonthlyBudgetModalOpen] = useState(false);
  const [endCycleModalOpen, setEndCycleModalOpen] = useState(false);
  const [monthlyBudgetInitialMode, setMonthlyBudgetInitialMode] = useState('set');
  const [monthlyBudgetPresetDate, setMonthlyBudgetPresetDate] = useState(null);
  const [monthlyBudgetWeekRange, setMonthlyBudgetWeekRange] = useState(null);
  const [monthlyBudgetInitialEntryId, setMonthlyBudgetInitialEntryId] =
    useState(null);

  const [currencyModalOpen, setCurrencyModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportModalTab, setExportModalTab] = useState('export');
  const [accountModalOpen, setAccountModalOpen] = useState(false);

  const [incomeModalOpen, setIncomeModalOpen] = useState(false);
  const [editingIncome, setEditingIncome] = useState(null);

  const [goldTxModalOpen, setGoldTxModalOpen] = useState(false);
  const [goldTxInitialType, setGoldTxInitialType] = useState('buy');
  const [editingGoldTx, setEditingGoldTx] = useState(null);
  const [goldSettingsModalOpen, setGoldSettingsModalOpen] = useState(false);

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

  const resetFilters = useCallback((nextDailyMonth = null) => {
    setSelectedMonth('ALL');
    setSelectedDate('ALL');
    if (nextDailyMonth) {
      setDailyMonth(nextDailyMonth);
    }
    setSelectedCategory('ALL');
    setSelectedSavingsSource('ALL');
    setSearchQuery('');
  }, []);

  const handleEnterDemoReset = useCallback((month) => {
    setSelectedDate('ALL');
    setDailyMonth(month);
  }, []);

  const workspace = useAuthAndSync({
    t,
    showToast,
    showConflictToast,
    onEnterDemoReset: handleEnterDemoReset,
    onSignOutReset: resetFilters,
  });

  const {
    authLoading,
    isOnline,
    pendingSyncCount,
    syncReauthRequired,
    isDemoMode,
    passwordRecoveryMode,
    setPasswordRecoveryMode,
    dataLoading,
    isRefreshing,
    activeUserId,
    activeUserEmail,
    expenses,
    incomes,
    savingsGoals,
    goldTransactions,
    customCategories,
    goldSettings,
    displayCurrency,
    exchangeRates,
    monthlySavingsGoal,
    monthlySavingsGoalCurrency,
    monthlySpendingBudget,
    monthlySpendingBudgetCurrency,
    spendingBudgetConfig,
    spendingBudgetEntries,
    schemaNeedsUpdate,
    missingClientTimestamp,
    loadAccountData,
    handleEnterDemo,
    handleSignOut,
    handleReauthenticate,
  } = workspace;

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

  const workspaceSettings = useMemo(
    () => ({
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
    }),
    [
      displayCurrency,
      exchangeRates,
      monthlySavingsGoal,
      monthlySavingsGoalCurrency,
      monthlySpendingBudget,
      monthlySpendingBudgetCurrency,
      spendingBudgetConfig,
      reconciledBudgetEntries,
      customCategories,
      goldSettings,
    ]
  );

  const shouldMountCharts =
    activeTab === 'analytics' ||
    isXlViewport ||
    (activeTab === 'all' && isMdViewport);

  const {
    savingRates,
    savingMonthlyGoal,
    savingMonthlyBudget,
    deletingBudgetId,
    savingCategories,
    handleChangeDisplayCurrency,
    handleSaveExchangeRates,
    handleSaveMonthlyGoal,
    handleSaveMonthlyBudget,
    handleEndBudgetCycle,
    handleDeleteHistoryCycle,
    handleDeleteBudgetEntryFromList,
    handleSaveCustomCategories,
  } = useSettingsAndBudgetMutations({
    workspace,
    t,
    showToast,
    showConflictToast,
    todayDate,
    budgetBreakdown,
    selectedCategory,
    setSelectedCategory,
    setCurrencyModalOpen,
    setMonthlyGoalModalOpen,
    setMonthlyBudgetModalOpen,
    setMonthlyBudgetPresetDate,
    setMonthlyBudgetWeekRange,
    setMonthlyBudgetInitialEntryId,
    setEndCycleModalOpen,
  });

  const {
    savingGoal,
    deletingGoalId,
    savingExpense,
    deletingId,
    handleSaveGoal,
    handleDeleteGoal,
    handleSaveExpense,
    handleDeleteExpense,
  } = useExpenseAndGoalMutations({
    workspace,
    t,
    showToast,
    showConflictToast,
    todayDate,
    editingGoal,
    setGoalModalOpen,
    setEditingGoal,
    editingExpense,
    setExpenseModalOpen,
    setEditingExpense,
    setPresetExpenseDraft,
  });

  const {
    savingIncome,
    deletingIncomeId,
    handleSaveIncome,
    handleDeleteIncome,
  } = useIncomeMutations({
    workspace,
    t,
    showToast,
    showConflictToast,
    todayDate,
    editingIncome,
    setIncomeModalOpen,
    setEditingIncome,
  });

  const {
    savingGoldTx,
    deletingGoldId,
    savingGoldSettings,
    handleSaveGoldTx,
    handleDeleteGoldTx,
    handleSaveGoldSettings,
  } = useGoldMutations({
    workspace,
    t,
    showToast,
    showConflictToast,
    editingGoldTx,
    setGoldTxModalOpen,
    setEditingGoldTx,
    setGoldSettingsModalOpen,
  });

  const {
    importingData,
    clearingData,
    changingPassword,
    deletingAccount,
    handleImportData,
    handleClearData,
    handleRestoreDemoData,
    handleChangePassword,
    handleDeleteAccount,
  } = useAccountAndImportMutations({
    workspace,
    t,
    showToast,
    todayDate,
    setExportModalOpen,
    setAccountModalOpen,
    onResetFilters: resetFilters,
  });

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

  function handleClearFilters() {
    resetFilters();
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
      <Suspense fallback={null}>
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
      </Suspense>
    );
  }

  const userEmail = activeUserEmail;

  return (
    <div className="min-h-dvh bg-slate-50 pb-28 md:pb-12 dark:bg-slate-950">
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
                  ? 'block'
                  : activeTab === 'all'
                    ? 'hidden md:block'
                    : 'hidden xl:block'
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
            </div>

            <div
              className={
                activeTab === 'savings'
                  ? 'block'
                  : activeTab === 'all'
                    ? 'hidden md:block'
                    : 'hidden xl:block'
              }
            >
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
              {shouldMountCharts && (
                <>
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
                </>
              )}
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

      <MobileBottomBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenAdd={() => handleOpenAddModal()}
      />

      {expenseModalOpen && (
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
      )}

      <Suspense fallback={null}>
        {categoriesModalOpen && (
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
            onCreatedCategory={(newCatName) => {
              if (categoriesOpenedFromExpense) {
                setSelectedCategoryOverride(newCatName);
                setCategoriesModalOpen(false);
                setCategoriesOpenedFromExpense(false);
              }
            }}
            saving={savingCategories}
          />
        )}
      </Suspense>

      {goalModalOpen && (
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
      )}

      {monthlyGoalModalOpen && (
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
      )}

      <Suspense fallback={null}>
        {monthlyBudgetModalOpen && (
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
        )}

        {endCycleModalOpen && (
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
        )}
      </Suspense>

      {currencyModalOpen && (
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
      )}

      <Suspense fallback={null}>
        {exportModalOpen && (
          <ExportModal
            isOpen={exportModalOpen}
            initialTab={exportModalTab}
            filteredExpenses={filteredExpenses}
            allExpenses={expenses}
            savingsGoals={savingsGoals}
            incomes={reconciledIncomes}
            goldTransactions={goldTransactions}
            budgetEntries={reconciledBudgetEntries}
            workspaceSettings={workspaceSettings}
            displayCurrency={displayCurrency}
            exchangeRates={exchangeRates}
            onClose={() => {
              if (!importingData) setExportModalOpen(false);
            }}
            onExported={(msg) => showToast(msg)}
            onImportData={handleImportData}
            importing={importingData}
          />
        )}

        {incomeModalOpen && (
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
        )}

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

        {accountModalOpen && (
          <AccountDataModal
            isOpen={accountModalOpen}
            userEmail={userEmail}
            isDemoMode={isDemoMode}
            isOnline={isOnline}
            allExpenses={expenses}
            savingsGoals={savingsGoals}
            incomes={reconciledIncomes}
            goldTransactions={goldTransactions}
            workspaceSettings={workspaceSettings}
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
        )}
      </Suspense>
    </div>
  );
}

export function App() {
  return (
    <I18nProvider>
      <ToastProvider>
        <AppContent />
      </ToastProvider>
    </I18nProvider>
  );
}

export default App;
