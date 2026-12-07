import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Loader2, Sparkles } from 'lucide-react';
import { AuthView } from './components/AuthView.jsx';
import { BudgetBreakdownSection } from './components/BudgetBreakdownSection.jsx';
import { CategoriesModal } from './components/CategoriesModal.jsx';
import { CategoryChart } from './components/CategoryChart.jsx';
import { CurrencySettingsModal } from './components/CurrencySettingsModal.jsx';
import { DailyExpensesSection } from './components/DailyExpensesSection.jsx';
import { ExpenseList } from './components/ExpenseList.jsx';
import { ExpenseModal } from './components/ExpenseModal.jsx';
import { ExportModal } from './components/ExportModal.jsx';
import { FilterBar } from './components/FilterBar.jsx';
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
import { SummaryCards } from './components/SummaryCards.jsx';
import { Toast } from './components/Toast.jsx';
import {
  DEFAULT_DISPLAY_CURRENCY,
  DEFAULT_EXCHANGE_RATES,
  getKnownCategoryNames,
} from './lib/constants.js';
import {
  createInitialDemoExpenses,
  createInitialDemoIncomes,
  createInitialDemoSavingsGoals,
  createInitialDemoSettings,
} from './lib/demoData.js';
import {
  createExpense,
  createIncome,
  createSavingsGoal,
  DEFAULT_BUDGET_CONFIG,
  deleteExpense,
  deleteIncome,
  deleteSavingsGoal,
  fetchExpenses,
  fetchIncomes,
  fetchSavingsGoals,
  fetchUserSettings,
  renameCategoryInExpenses,
  saveUserSettings,
  updateExpense,
  updateIncome,
  updateSavingsGoal,
} from './lib/expenseService.js';
import {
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
  resolveActiveBudgetPeriod,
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

function AppContent() {
  const { t, locale } = useI18n();
  const [theme, setTheme] = useState(getInitialTheme);
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);
  const [session, setSession] = useState(null);
  const [isDemoMode, setIsDemoMode] = useState(false);

  const [expenses, setExpenses] = useState([]);
  const [incomes, setIncomes] = useState([]);
  const [savingsGoals, setSavingsGoals] = useState([]);
  const [customCategories, setCustomCategories] = useState([]);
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

  const [dataLoading, setDataLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [selectedMonth, setSelectedMonth] = useState('ALL');
  const [selectedDate, setSelectedDate] = useState('ALL');
  const [dailyMonth, setDailyMonth] = useState(() => getCurrentYearMonth());
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedSavingsSource, setSelectedSavingsSource] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('expenses');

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
  const [monthlyBudgetInitialMode, setMonthlyBudgetInitialMode] = useState('set');
  const [monthlyBudgetPresetDate, setMonthlyBudgetPresetDate] = useState(null);
  const [monthlyBudgetWeekRange, setMonthlyBudgetWeekRange] = useState(null);
  const [savingMonthlyBudget, setSavingMonthlyBudget] = useState(false);

  const [currencyModalOpen, setCurrencyModalOpen] = useState(false);
  const [savingRates, setSavingRates] = useState(false);

  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [incomeModalOpen, setIncomeModalOpen] = useState(false);
  const [editingIncome, setEditingIncome] = useState(null);
  const [savingIncome, setSavingIncome] = useState(false);
  const [deletingIncomeId, setDeletingIncomeId] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
  }, []);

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

  // Listen to Supabase auth state
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthLoading(false);
      return undefined;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!mounted) return;
        if (error) {
          showToast(error.message, 'error');
        }
        setSession(data?.session ?? null);
        setAuthLoading(false);
      })
      .catch((err) => {
        if (!mounted) return;
        showToast(err?.message || 'Unable to verify session.', 'error');
        setAuthLoading(false);
      });

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        if (!mounted) return;
        setSession(nextSession ?? null);
        if (!nextSession) {
          setExpenses([]);
          setIncomes([]);
          setSavingsGoals([]);
          setCustomCategories([]);
          setDisplayCurrency(DEFAULT_DISPLAY_CURRENCY);
          setExchangeRates(DEFAULT_EXCHANGE_RATES);
          setMonthlySavingsGoal(0);
          setMonthlySavingsGoalCurrency(DEFAULT_DISPLAY_CURRENCY);
          setMonthlySpendingBudget(0);
          setMonthlySpendingBudgetCurrency(DEFAULT_DISPLAY_CURRENCY);
          setSpendingBudgetConfig(DEFAULT_BUDGET_CONFIG);
          setSpendingBudgetEntries([]);
          setSchemaNeedsUpdate(false);
        }
      }
    );

    return () => {
      mounted = false;
      authListener?.subscription?.unsubscribe();
    };
  }, [showToast]);

  const loadAccountData = useCallback(
    async (userId, { silent = false } = {}) => {
      if (!userId) return;
      if (silent) {
        setIsRefreshing(true);
      } else {
        setDataLoading(true);
      }
      try {
        const [fetchedExpenses, fetchedSettings, fetchedGoals, fetchedIncomes] =
          await Promise.all([
            fetchExpenses(userId),
            fetchUserSettings(userId),
            fetchSavingsGoals(userId),
            fetchIncomes(userId),
          ]);

        setExpenses(sortExpensesNewestFirst(fetchedExpenses.rows));
        setIncomes(sortIncomesNewestFirst(fetchedIncomes.rows));
        setSavingsGoals(fetchedGoals.goals);
        setCustomCategories(fetchedSettings.custom_categories || []);
        setDisplayCurrency(fetchedSettings.display_currency);
        setExchangeRates(fetchedSettings.exchange_rates);
        setMonthlySavingsGoal(fetchedSettings.monthly_savings_goal ?? 0);
        setMonthlySavingsGoalCurrency(
          fetchedSettings.monthly_savings_goal_currency ||
            fetchedSettings.display_currency
        );
        setMonthlySpendingBudget(fetchedSettings.monthly_spending_budget ?? 0);
        setMonthlySpendingBudgetCurrency(
          fetchedSettings.monthly_spending_budget_currency ||
            fetchedSettings.display_currency
        );
        setSpendingBudgetConfig(
          fetchedSettings.spending_budget_config || DEFAULT_BUDGET_CONFIG
        );
        setSpendingBudgetEntries(fetchedSettings.spending_budget_entries || []);
        setSchemaNeedsUpdate(
          Boolean(
            fetchedExpenses.schemaNeedsUpdate ||
              fetchedGoals.schemaNeedsUpdate ||
              fetchedSettings.schemaNeedsUpdate ||
              fetchedIncomes.schemaNeedsUpdate
          )
        );
      } catch (err) {
        showToast(err?.message || 'Failed to sync your expenses.', 'error');
      } finally {
        setDataLoading(false);
        setIsRefreshing(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId || isDemoMode) return;
    loadAccountData(userId);
  }, [session?.user?.id, isDemoMode, loadAccountData]);

  // Sync automatically when switching back to phone or desktop tab
  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId || isDemoMode) return undefined;

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        loadAccountData(userId, { silent: true });
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () =>
      document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [session?.user?.id, isDemoMode, loadAccountData]);

  function handleEnterDemo() {
    const demoSettings = createInitialDemoSettings();
    setIsDemoMode(true);
    setExpenses(sortExpensesNewestFirst(createInitialDemoExpenses()));
    setIncomes(sortIncomesNewestFirst(createInitialDemoIncomes()));
    setSavingsGoals(createInitialDemoSavingsGoals());
    setCustomCategories(demoSettings.custom_categories || []);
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
      setExpenses([]);
      setIncomes([]);
      setSavingsGoals([]);
      setCustomCategories([]);
      setDisplayCurrency(DEFAULT_DISPLAY_CURRENCY);
      setExchangeRates(DEFAULT_EXCHANGE_RATES);
      setMonthlySavingsGoal(0);
      setMonthlySavingsGoalCurrency(DEFAULT_DISPLAY_CURRENCY);
      setMonthlySpendingBudget(0);
      setMonthlySpendingBudgetCurrency(DEFAULT_DISPLAY_CURRENCY);
      setSpendingBudgetConfig(DEFAULT_BUDGET_CONFIG);
      setSpendingBudgetEntries([]);
      setSelectedMonth('ALL');
      setSelectedDate('ALL');
      setDailyMonth(getCurrentYearMonth());
      setSelectedCategory('ALL');
      setSelectedSavingsSource('ALL');
      setSearchQuery('');
      return;
    }

    if (supabase) {
      const { error } = await supabase.auth.signOut();
      if (error) {
        showToast(error.message, 'error');
      }
    }
  }

  async function persistSettings(overrides) {
    const payload = {
      display_currency: displayCurrency,
      exchange_rates: exchangeRates,
      monthly_savings_goal: monthlySavingsGoal,
      monthly_savings_goal_currency: monthlySavingsGoalCurrency,
      monthly_spending_budget: monthlySpendingBudget,
      monthly_spending_budget_currency: monthlySpendingBudgetCurrency,
      spending_budget_config: spendingBudgetConfig,
      spending_budget_entries: spendingBudgetEntries,
      custom_categories: customCategories,
      ...overrides,
    };
    const userId = session?.user?.id;
    return saveUserSettings(userId, payload);
  }

  async function handleChangeDisplayCurrency(nextCurrency) {
    const previousCurrency = displayCurrency;
    setDisplayCurrency(nextCurrency);

    if (isDemoMode) {
      showToast(t('toastCurrencySwitched', { currency: nextCurrency }));
      return;
    }

    if (!session?.user?.id) return;

    try {
      const saved = await persistSettings({ display_currency: nextCurrency });
      setDisplayCurrency(saved.display_currency);
      setExchangeRates(saved.exchange_rates);
      setMonthlySavingsGoal(saved.monthly_savings_goal);
      setMonthlySavingsGoalCurrency(saved.monthly_savings_goal_currency);
      setMonthlySpendingBudget(saved.monthly_spending_budget);
      setMonthlySpendingBudgetCurrency(saved.monthly_spending_budget_currency);
      setSpendingBudgetConfig(
        saved.spending_budget_config || DEFAULT_BUDGET_CONFIG
      );
      setSpendingBudgetEntries(saved.spending_budget_entries || []);
      showToast(t('toastCurrencySaved', { currency: saved.display_currency }));
    } catch (err) {
      setDisplayCurrency(previousCurrency);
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

      const saved = await persistSettings({ exchange_rates: nextRates });
      setExchangeRates(saved.exchange_rates);
      setCurrencyModalOpen(false);
      showToast(t('toastRatesSynced'));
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

      const saved = await persistSettings({
        monthly_savings_goal,
        monthly_savings_goal_currency,
      });
      setMonthlySavingsGoal(saved.monthly_savings_goal);
      setMonthlySavingsGoalCurrency(saved.monthly_savings_goal_currency);
      setMonthlyGoalModalOpen(false);
      showToast(
        saved.monthly_savings_goal > 0
          ? t('toastMonthlyGoalSynced')
          : t('toastMonthlyGoalCleared')
      );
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
        if (!keepOpen) setMonthlyBudgetModalOpen(false);
        showToast(t(toastKey));
        return;
      }

      const saved = await persistSettings({
        spending_budget_config: nextConfig,
        spending_budget_entries: nextEntries,
        monthly_spending_budget,
        monthly_spending_budget_currency,
      });
      setSpendingBudgetConfig(
        saved.spending_budget_config || DEFAULT_BUDGET_CONFIG
      );
      setSpendingBudgetEntries(saved.spending_budget_entries || []);
      setMonthlySpendingBudget(saved.monthly_spending_budget);
      setMonthlySpendingBudgetCurrency(saved.monthly_spending_budget_currency);
      if (saved.schemaNeedsUpdate) {
        setSchemaNeedsUpdate(true);
      }
      if (!keepOpen) setMonthlyBudgetModalOpen(false);
      showToast(t(toastKey));
    } finally {
      setSavingMonthlyBudget(false);
    }
  }

  async function handleSaveCustomCategories(nextCategories) {
    setSavingCategories(true);
    try {
      if (isDemoMode) {
        setCustomCategories(nextCategories);
        showToast(t('toastCategoriesUpdated'));
        return;
      }

      const saved = await persistSettings({ custom_categories: nextCategories });
      setCustomCategories(saved.custom_categories);
      if (saved.schemaNeedsUpdate) {
        setSchemaNeedsUpdate(true);
      }
      showToast(t('toastCategoriesSynced'));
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

    const userId = session?.user?.id;
    await renameCategoryInExpenses(userId, oldName, newName);
    setExpenses((prev) =>
      prev.map((exp) =>
        exp.category === oldName ? { ...exp, category: newName } : exp
      )
    );
    if (selectedCategory === oldName) {
      setSelectedCategory(newName);
    }
  }

  async function handleSaveGoal(payload) {
    setSavingGoal(true);
    try {
      if (isDemoMode) {
        if (editingGoal) {
          setSavingsGoals((prev) =>
            prev.map((g) => (g.id === editingGoal.id ? { ...g, ...payload } : g))
          );
          showToast(t('toastGoalUpdated'));
        } else {
          const created = {
            id: `goal-${Date.now()}`,
            user_id: 'demo-user',
            ...payload,
            created_at: new Date().toISOString(),
          };
          setSavingsGoals((prev) => [...prev, created]);
          showToast(t('toastGoalCreated'));
        }
        setGoalModalOpen(false);
        setEditingGoal(null);
        return;
      }

      const userId = session?.user?.id;
      if (editingGoal) {
        const updated = await updateSavingsGoal(userId, editingGoal.id, payload);
        setSavingsGoals((prev) =>
          prev.map((g) => (g.id === updated.id ? updated : g))
        );
        showToast(t('toastGoalUpdated'));
      } else {
        const created = await createSavingsGoal(userId, payload);
        setSavingsGoals((prev) => [...prev, created]);
        showToast(t('toastGoalCreated'));
      }
      setGoalModalOpen(false);
      setEditingGoal(null);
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
        showToast(t('toastGoalDeleted'));
        return;
      }

      const userId = session?.user?.id;
      await deleteSavingsGoal(userId, goalId);
      setSavingsGoals((prev) => prev.filter((g) => g.id !== goalId));
      setExpenses((prev) =>
        prev.map((e) =>
          e.savings_goal_id === goalId ? { ...e, savings_goal_id: null } : e
        )
      );
      showToast(t('toastGoalDeletedPreserved'));
    } catch (err) {
      showToast(err?.message || 'Failed to delete savings goal.', 'error');
    } finally {
      setDeletingGoalId(null);
    }
  }

  async function handleSaveExpense(payload) {
    setSavingExpense(true);
    try {
      if (isDemoMode) {
        if (editingExpense) {
          setExpenses((prev) =>
            sortExpensesNewestFirst(
              prev.map((item) =>
                item.id === editingExpense.id ? { ...item, ...payload } : item
              )
            )
          );
          showToast(t('toastEntryUpdated'));
        } else {
          const created = {
            id: `demo-${Date.now()}`,
            user_id: 'demo-user',
            ...payload,
            created_at: new Date().toISOString(),
          };
          setExpenses((prev) => sortExpensesNewestFirst([created, ...prev]));
          showToast(
            payload.category === 'Savings'
              ? payload.savings_type === 'withdrawal'
                ? t('toastWithdrawalAdded')
                : t('toastDepositAdded')
              : t('toastExpenseAdded')
          );
        }
        setExpenseModalOpen(false);
        setEditingExpense(null);
        setPresetExpenseDraft(null);
        return;
      }

      const userId = session?.user?.id;
      if (editingExpense) {
        const updated = await updateExpense(userId, editingExpense.id, payload);
        setExpenses((prev) =>
          sortExpensesNewestFirst(
            prev.map((item) => (item.id === updated.id ? updated : item))
          )
        );
        showToast(t('toastEntryUpdated'));
      } else {
        const created = await createExpense(userId, payload);
        setExpenses((prev) => sortExpensesNewestFirst([created, ...prev]));
        showToast(
          payload.category === 'Savings'
            ? payload.savings_type === 'withdrawal'
              ? t('toastWithdrawalSaved')
              : t('toastDepositSaved')
            : t('toastExpenseSaved')
        );
      }

      setExpenseModalOpen(false);
      setEditingExpense(null);
      setPresetExpenseDraft(null);
    } finally {
      setSavingExpense(false);
    }
  }

  async function handleDeleteExpense(expenseId) {
    setDeletingId(expenseId);
    try {
      if (isDemoMode) {
        setExpenses((prev) => prev.filter((item) => item.id !== expenseId));
        setIncomes((prev) =>
          prev.map((inc) =>
            inc.linked_savings_expense_id === expenseId
              ? { ...inc, linked_savings_expense_id: null }
              : inc
          )
        );
        showToast(t('toastEntryDeleted'));
        return;
      }

      const userId = session?.user?.id;
      await deleteExpense(userId, expenseId);
      setExpenses((prev) => prev.filter((item) => item.id !== expenseId));
      setIncomes((prev) =>
        prev.map((inc) =>
          inc.linked_savings_expense_id === expenseId
            ? { ...inc, linked_savings_expense_id: null }
            : inc
        )
      );
      showToast(t('toastEntryDeleted'));
    } catch (err) {
      showToast(err?.message || 'Failed to delete entry.', 'error');
    } finally {
      setDeletingId(null);
    }
  }

  async function applyBudgetEntriesUpdate(nextEntries) {
    const activePeriod = resolveActiveBudgetPeriod(
      spendingBudgetConfig,
      todayDate,
      nextEntries.map((item) => item.entry_date)
    );
    const nextTotal = sumBudgetEntriesInPeriod(
      nextEntries,
      activePeriod.startDate,
      activePeriod.endDate,
      displayCurrency,
      exchangeRates
    );
    const roundedTotal = Number(nextTotal.toFixed(4));

    if (isDemoMode) {
      setSpendingBudgetEntries(nextEntries);
      setMonthlySpendingBudget(roundedTotal);
      setMonthlySpendingBudgetCurrency(displayCurrency);
      return;
    }

    const savedSettings = await persistSettings({
      spending_budget_config: spendingBudgetConfig,
      spending_budget_entries: nextEntries,
      monthly_spending_budget: roundedTotal,
      monthly_spending_budget_currency: displayCurrency,
    });
    setSpendingBudgetConfig(
      savedSettings.spending_budget_config || DEFAULT_BUDGET_CONFIG
    );
    setSpendingBudgetEntries(savedSettings.spending_budget_entries || []);
    setMonthlySpendingBudget(savedSettings.monthly_spending_budget);
    setMonthlySpendingBudgetCurrency(
      savedSettings.monthly_spending_budget_currency
    );
    if (savedSettings.schemaNeedsUpdate) {
      setSchemaNeedsUpdate(true);
    }
  }

  async function handleSaveIncome(payload) {
    setSavingIncome(true);
    try {
      const userId = session?.user?.id;
      const savingsNote = (
        payload.note
          ? `${payload.source}: ${payload.note}`
          : `${payload.source} (savings split)`
      ).slice(0, 500);
      const budgetNote = (
        payload.note
          ? `${payload.source}: ${payload.note}`
          : `${payload.source} (spending split)`
      ).slice(0, 200);

      // On create in Supabase, persist the income row first so a missing-table schema error
      // fails cleanly before creating any linked savings deposit or budget entry.
      let baseIncome = editingIncome;
      if (!editingIncome) {
        if (isDemoMode) {
          baseIncome = {
            id: `demo-income-${Date.now()}`,
            user_id: 'demo-user',
            ...payload,
            linked_savings_expense_id: null,
            linked_budget_entry_id: null,
            created_at: new Date().toISOString(),
          };
        } else {
          baseIncome = await createIncome(userId, {
            ...payload,
            linked_savings_expense_id: null,
            linked_budget_entry_id: null,
          });
        }
      }

      // 1. Sync linked Savings deposit
      const prevLinkedExpenseId =
        editingIncome?.linked_savings_expense_id || null;
      const hasPrevExpense = Boolean(
        prevLinkedExpenseId &&
          expenses.some((exp) => exp.id === prevLinkedExpenseId)
      );
      let nextLinkedExpenseId = hasPrevExpense ? prevLinkedExpenseId : null;

      if (payload.saved_amount > 0) {
        const savingsPayload = {
          amount: payload.saved_amount,
          currency: payload.currency,
          category: 'Savings',
          expense_date: payload.income_date,
          note: savingsNote,
          savings_type: 'deposit',
          savings_source: payload.savings_source,
          savings_goal_id: payload.savings_goal_id || null,
        };

        if (isDemoMode) {
          if (hasPrevExpense) {
            setExpenses((prev) =>
              sortExpensesNewestFirst(
                prev.map((exp) =>
                  exp.id === prevLinkedExpenseId
                    ? { ...exp, ...savingsPayload }
                    : exp
                )
              )
            );
          } else {
            const createdExp = {
              id: `demo-exp-${Date.now()}`,
              user_id: 'demo-user',
              ...savingsPayload,
              created_at: new Date().toISOString(),
            };
            nextLinkedExpenseId = createdExp.id;
            setExpenses((prev) => sortExpensesNewestFirst([createdExp, ...prev]));
          }
        } else if (hasPrevExpense) {
          const updatedExp = await updateExpense(
            userId,
            prevLinkedExpenseId,
            savingsPayload
          );
          setExpenses((prev) =>
            sortExpensesNewestFirst(
              prev.map((exp) => (exp.id === updatedExp.id ? updatedExp : exp))
            )
          );
        } else {
          const createdExp = await createExpense(userId, savingsPayload);
          nextLinkedExpenseId = createdExp.id;
          setExpenses((prev) => sortExpensesNewestFirst([createdExp, ...prev]));
        }
      } else if (hasPrevExpense) {
        if (!isDemoMode) {
          await deleteExpense(userId, prevLinkedExpenseId);
        }
        setExpenses((prev) =>
          prev.filter((exp) => exp.id !== prevLinkedExpenseId)
        );
        nextLinkedExpenseId = null;
      }

      // 2. Sync linked Spending Budget entry
      const prevBudgetEntryId = editingIncome?.linked_budget_entry_id || null;
      const hasPrevBudgetEntry = Boolean(
        prevBudgetEntryId &&
          spendingBudgetEntries.some((entry) => entry.id === prevBudgetEntryId)
      );
      let nextLinkedBudgetEntryId = hasPrevBudgetEntry
        ? prevBudgetEntryId
        : null;
      let nextBudgetEntries = spendingBudgetEntries;
      let budgetChanged = false;

      if (payload.spending_amount > 0) {
        if (hasPrevBudgetEntry) {
          nextBudgetEntries = spendingBudgetEntries.map((entry) =>
            entry.id === prevBudgetEntryId
              ? {
                  ...entry,
                  amount: payload.spending_amount,
                  currency: payload.currency,
                  entry_date: payload.income_date,
                  note: budgetNote,
                }
              : entry
          );
          budgetChanged = true;
        } else {
          nextLinkedBudgetEntryId = `budget-inc-${Date.now()}`;
          nextBudgetEntries = [
            ...spendingBudgetEntries,
            {
              id: nextLinkedBudgetEntryId,
              amount: payload.spending_amount,
              currency: payload.currency,
              entry_date: payload.income_date,
              note: budgetNote,
              created_at: new Date().toISOString(),
            },
          ];
          budgetChanged = true;
        }
      } else if (hasPrevBudgetEntry) {
        nextBudgetEntries = spendingBudgetEntries.filter(
          (entry) => entry.id !== prevBudgetEntryId
        );
        nextLinkedBudgetEntryId = null;
        budgetChanged = true;
      }

      if (budgetChanged) {
        await applyBudgetEntriesUpdate(nextBudgetEntries);
      }

      // 3. Persist final income record with linked IDs
      const finalIncomePayload = {
        ...payload,
        linked_savings_expense_id: nextLinkedExpenseId,
        linked_budget_entry_id: nextLinkedBudgetEntryId,
      };

      if (isDemoMode) {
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
              { ...baseIncome, ...finalIncomePayload },
              ...prev,
            ])
          );
        }
      } else if (editingIncome) {
        const updatedIncome = await updateIncome(
          userId,
          editingIncome.id,
          finalIncomePayload
        );
        setIncomes((prev) =>
          sortIncomesNewestFirst(
            prev.map((inc) => (inc.id === updatedIncome.id ? updatedIncome : inc))
          )
        );
      } else {
        const syncedIncome =
          nextLinkedExpenseId || nextLinkedBudgetEntryId
            ? await updateIncome(userId, baseIncome.id, finalIncomePayload)
            : baseIncome;
        setIncomes((prev) => sortIncomesNewestFirst([syncedIncome, ...prev]));
      }

      const hasSplit = payload.saved_amount > 0 || payload.spending_amount > 0;
      showToast(
        editingIncome
          ? t('toastIncomeUpdated')
          : hasSplit
            ? t('toastIncomeRecordedSplit')
            : t('toastIncomeRecorded')
      );
      setIncomeModalOpen(false);
      setEditingIncome(null);
    } finally {
      setSavingIncome(false);
    }
  }

  async function handleDeleteIncome(income) {
    setDeletingIncomeId(income.id);
    try {
      const userId = session?.user?.id;
      if (!isDemoMode) {
        await deleteIncome(userId, income.id);
      }
      setIncomes((prev) => prev.filter((item) => item.id !== income.id));

      if (
        income.linked_savings_expense_id &&
        expenses.some((exp) => exp.id === income.linked_savings_expense_id)
      ) {
        if (!isDemoMode) {
          await deleteExpense(userId, income.linked_savings_expense_id);
        }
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
        await applyBudgetEntriesUpdate(nextEntries);
      }

      showToast(t('toastIncomeDeleted'));
    } catch (err) {
      showToast(err?.message || 'Failed to delete income record.', 'error');
    } finally {
      setDeletingIncomeId(null);
    }
  }

  const currentMonth = getCurrentYearMonth();
  const todayDate = getTodayLocalDate();

  const availableMonths = useMemo(
    () => getAvailableMonths(expenses, currentMonth, incomes),
    [expenses, currentMonth, incomes]
  );

  const incomeStats = useMemo(
    () =>
      calculateIncomeStats(incomes, displayCurrency, exchangeRates, currentMonth),
    [incomes, displayCurrency, exchangeRates, currentMonth]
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

  const budgetBreakdown = useMemo(
    () =>
      calculatePeriodBudgetBreakdown({
        allExpenses: expenses,
        budgetConfig: spendingBudgetConfig,
        budgetEntries: spendingBudgetEntries,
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
      spendingBudgetEntries,
      monthlySpendingBudget,
      monthlySpendingBudgetCurrency,
      displayCurrency,
      exchangeRates,
      todayDate,
      locale,
    ]
  );

  function handleOpenBudgetModal(
    initialMode = 'set',
    presetDate = null,
    weekRange = null
  ) {
    setMonthlyBudgetInitialMode(initialMode);
    setMonthlyBudgetPresetDate(presetDate);
    setMonthlyBudgetWeekRange(weekRange);
    setMonthlyBudgetModalOpen(true);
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
    setEditingIncome(income && !income.nativeEvent ? income : null);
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

  if (!session && !isDemoMode) {
    return (
      <>
        <Toast toast={toast} onDismiss={() => setToast(null)} />
        <AuthView
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onEnterDemo={!isSupabaseConfigured ? handleEnterDemo : undefined}
        />
      </>
    );
  }

  const userEmail = isDemoMode
    ? t('demoSessionLabel')
    : session?.user?.email || 'Authenticated User';

  return (
    <div className="min-h-dvh bg-slate-50 pb-28 md:pb-12 dark:bg-slate-950">
      <Toast toast={toast} onDismiss={() => setToast(null)} />

      <Header
        userEmail={userEmail}
        isDemoMode={isDemoMode}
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
        onOpenExport={() => setExportModalOpen(true)}
        onOpenAddExpense={() => handleOpenAddModal()}
        onRefresh={() => loadAccountData(session?.user?.id, { silent: true })}
        isRefreshing={isRefreshing}
        onSignOut={handleSignOut}
      />

      <main className="mx-auto max-w-6xl space-y-5 px-4 pt-5 sm:px-6 sm:pt-6">
        {isDemoMode && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-100">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Sparkles className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              {t('demoBanner')}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="font-semibold underline underline-offset-2 hover:text-amber-700 dark:hover:text-amber-300"
            >
              {t('exitDemo')}
            </button>
          </div>
        )}

        {schemaNeedsUpdate && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-100">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <p>
              <strong>{t('schemaBannerPrefix')}</strong> {t('schemaBannerBody')}
            </p>
          </div>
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
              onSelectTab={(nextTab) => {
                setActiveTab(nextTab);
                if (typeof window !== 'undefined' && window.scrollY > 80) {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }
              }}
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
                incomes={incomes}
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
                budgetEntries={spendingBudgetEntries}
                displayCurrency={displayCurrency}
                exchangeRates={exchangeRates}
                savingBudget={savingMonthlyBudget}
                onOpenBudgetModal={handleOpenBudgetModal}
                onSaveBudgetChange={handleSaveMonthlyBudget}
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
              className={
                activeTab === 'expenses' || activeTab === 'all'
                  ? 'space-y-5'
                  : 'hidden space-y-5 xl:block'
              }
            >
              <FilterBar
                availableMonths={availableMonths}
                categories={knownCategories}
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
                resultCount={filteredExpenses.length}
              />

              <ExpenseList
                expenses={filteredExpenses}
                allExpensesCount={expenses.length}
                filterResetKey={`${selectedMonth}|${selectedDate}|${selectedCategory}|${effectiveSavingsSource}|${searchQuery}`}
                savingsGoals={savingsGoals}
                customCategories={customCategories}
                displayCurrency={displayCurrency}
                exchangeRates={exchangeRates}
                onEdit={handleOpenEditModal}
                onDelete={handleDeleteExpense}
                onOpenAdd={() => handleOpenAddModal()}
                onClearFilters={handleClearFilters}
                deletingId={deletingId}
              />
            </div>
          </>
        )}
      </main>

      {/* Mobile bottom navigation dock + Add Expense button */}
      <MobileBottomBar
        activeTab={activeTab}
        onSelectTab={(nextTab) => {
          setActiveTab(nextTab);
          if (typeof window !== 'undefined' && window.scrollY > 80) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }}
        onOpenAdd={() => handleOpenAddModal()}
      />

      <ExpenseModal
        isOpen={expenseModalOpen}
        editingExpense={editingExpense}
        presetDraft={presetExpenseDraft}
        savingsGoals={savingsGoals}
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
        budgetConfig={spendingBudgetConfig}
        budgetEntries={spendingBudgetEntries}
        budgetBreakdown={budgetBreakdown}
        displayCurrency={displayCurrency}
        exchangeRates={exchangeRates}
        onClose={() => {
          if (!savingMonthlyBudget) {
            setMonthlyBudgetModalOpen(false);
            setMonthlyBudgetPresetDate(null);
            setMonthlyBudgetWeekRange(null);
          }
        }}
        onSave={handleSaveMonthlyBudget}
        saving={savingMonthlyBudget}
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
        filteredExpenses={filteredExpenses}
        allExpenses={expenses}
        savingsGoals={savingsGoals}
        incomes={incomes}
        displayCurrency={displayCurrency}
        exchangeRates={exchangeRates}
        onClose={() => setExportModalOpen(false)}
        onExported={(msg) => showToast(msg)}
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
