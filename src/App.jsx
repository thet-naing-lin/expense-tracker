import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Loader2, Plus, Sparkles } from 'lucide-react';
import { AuthView } from './components/AuthView.jsx';
import { CategoryChart } from './components/CategoryChart.jsx';
import { CurrencySettingsModal } from './components/CurrencySettingsModal.jsx';
import { ExpenseList } from './components/ExpenseList.jsx';
import { ExpenseModal } from './components/ExpenseModal.jsx';
import { ExportModal } from './components/ExportModal.jsx';
import { FilterBar } from './components/FilterBar.jsx';
import { Header } from './components/Header.jsx';
import { MonthlyGoalModal } from './components/MonthlyGoalModal.jsx';
import { SavingsGoalModal } from './components/SavingsGoalModal.jsx';
import { SavingsSection } from './components/SavingsSection.jsx';
import { SummaryCards } from './components/SummaryCards.jsx';
import { Toast } from './components/Toast.jsx';
import {
  DEFAULT_DISPLAY_CURRENCY,
  DEFAULT_EXCHANGE_RATES,
} from './lib/constants.js';
import {
  createInitialDemoExpenses,
  createInitialDemoSavingsGoals,
  createInitialDemoSettings,
} from './lib/demoData.js';
import {
  createExpense,
  createSavingsGoal,
  deleteExpense,
  deleteSavingsGoal,
  fetchExpenses,
  fetchSavingsGoals,
  fetchUserSettings,
  saveUserSettings,
  updateExpense,
  updateSavingsGoal,
} from './lib/expenseService.js';
import {
  calculateDashboardStats,
  calculateMonthlyComparison,
  calculateSavingsGoalsSummary,
  filterExpenses,
  getAvailableMonths,
  getCurrentYearMonth,
} from './lib/expenses.js';
import { isSupabaseConfigured, supabase } from './lib/supabaseClient.js';
import { applyTheme, getInitialTheme } from './lib/theme.js';

function sortExpensesNewestFirst(list) {
  return [...list].sort((a, b) => {
    const dateCmp = (b.expense_date || '').localeCompare(a.expense_date || '');
    if (dateCmp !== 0) return dateCmp;
    return (b.created_at || '').localeCompare(a.created_at || '');
  });
}

export function App() {
  const [theme, setTheme] = useState(getInitialTheme);
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);
  const [session, setSession] = useState(null);
  const [isDemoMode, setIsDemoMode] = useState(false);

  const [expenses, setExpenses] = useState([]);
  const [savingsGoals, setSavingsGoals] = useState([]);
  const [displayCurrency, setDisplayCurrency] = useState(DEFAULT_DISPLAY_CURRENCY);
  const [exchangeRates, setExchangeRates] = useState(DEFAULT_EXCHANGE_RATES);
  const [monthlySavingsGoal, setMonthlySavingsGoal] = useState(0);
  const [monthlySavingsGoalCurrency, setMonthlySavingsGoalCurrency] = useState(
    DEFAULT_DISPLAY_CURRENCY
  );
  const [schemaNeedsUpdate, setSchemaNeedsUpdate] = useState(false);

  const [dataLoading, setDataLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [selectedMonth, setSelectedMonth] = useState('ALL');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [presetExpenseDraft, setPresetExpenseDraft] = useState(null);
  const [savingExpense, setSavingExpense] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [savingGoal, setSavingGoal] = useState(false);
  const [deletingGoalId, setDeletingGoalId] = useState(null);

  const [monthlyGoalModalOpen, setMonthlyGoalModalOpen] = useState(false);
  const [savingMonthlyGoal, setSavingMonthlyGoal] = useState(false);

  const [currencyModalOpen, setCurrencyModalOpen] = useState(false);
  const [savingRates, setSavingRates] = useState(false);

  const [exportModalOpen, setExportModalOpen] = useState(false);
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
          setSavingsGoals([]);
          setDisplayCurrency(DEFAULT_DISPLAY_CURRENCY);
          setExchangeRates(DEFAULT_EXCHANGE_RATES);
          setMonthlySavingsGoal(0);
          setMonthlySavingsGoalCurrency(DEFAULT_DISPLAY_CURRENCY);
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
        const [fetchedExpenses, fetchedSettings, fetchedGoals] =
          await Promise.all([
            fetchExpenses(userId),
            fetchUserSettings(userId),
            fetchSavingsGoals(userId),
          ]);

        setExpenses(sortExpensesNewestFirst(fetchedExpenses.rows));
        setSavingsGoals(fetchedGoals.goals);
        setDisplayCurrency(fetchedSettings.display_currency);
        setExchangeRates(fetchedSettings.exchange_rates);
        setMonthlySavingsGoal(fetchedSettings.monthly_savings_goal ?? 0);
        setMonthlySavingsGoalCurrency(
          fetchedSettings.monthly_savings_goal_currency ||
            fetchedSettings.display_currency
        );
        setSchemaNeedsUpdate(
          Boolean(
            fetchedExpenses.schemaNeedsUpdate ||
              fetchedGoals.schemaNeedsUpdate ||
              fetchedSettings.schemaNeedsUpdate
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
    setSavingsGoals(createInitialDemoSavingsGoals());
    setDisplayCurrency(demoSettings.display_currency);
    setExchangeRates(demoSettings.exchange_rates);
    setMonthlySavingsGoal(demoSettings.monthly_savings_goal);
    setMonthlySavingsGoalCurrency(demoSettings.monthly_savings_goal_currency);
    setSchemaNeedsUpdate(false);
    showToast('Demo mode active — data stays in this browser session.');
  }

  async function handleSignOut() {
    if (isDemoMode) {
      setIsDemoMode(false);
      setExpenses([]);
      setSavingsGoals([]);
      setDisplayCurrency(DEFAULT_DISPLAY_CURRENCY);
      setExchangeRates(DEFAULT_EXCHANGE_RATES);
      setMonthlySavingsGoal(0);
      setMonthlySavingsGoalCurrency(DEFAULT_DISPLAY_CURRENCY);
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
      ...overrides,
    };
    const userId = session?.user?.id;
    return saveUserSettings(userId, payload);
  }

  async function handleChangeDisplayCurrency(nextCurrency) {
    const previousCurrency = displayCurrency;
    setDisplayCurrency(nextCurrency);

    if (isDemoMode) {
      showToast(`Display currency switched to ${nextCurrency}`);
      return;
    }

    if (!session?.user?.id) return;

    try {
      const saved = await persistSettings({ display_currency: nextCurrency });
      setDisplayCurrency(saved.display_currency);
      setExchangeRates(saved.exchange_rates);
      setMonthlySavingsGoal(saved.monthly_savings_goal);
      setMonthlySavingsGoalCurrency(saved.monthly_savings_goal_currency);
      showToast(`Display currency set to ${saved.display_currency}`);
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
        showToast('Exchange rates updated (Demo Mode).');
        return;
      }

      const saved = await persistSettings({ exchange_rates: nextRates });
      setExchangeRates(saved.exchange_rates);
      setCurrencyModalOpen(false);
      showToast('Exchange rates saved and synced across devices.');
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
            ? 'Monthly savings goal updated.'
            : 'Monthly savings goal cleared.'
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
          ? 'Monthly savings goal saved & synced.'
          : 'Monthly savings goal cleared.'
      );
    } finally {
      setSavingMonthlyGoal(false);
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
          showToast('Savings goal updated.');
        } else {
          const created = {
            id: `goal-${Date.now()}`,
            user_id: 'demo-user',
            ...payload,
            created_at: new Date().toISOString(),
          };
          setSavingsGoals((prev) => [...prev, created]);
          showToast('Savings goal created.');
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
        showToast('Savings goal updated.');
      } else {
        const created = await createSavingsGoal(userId, payload);
        setSavingsGoals((prev) => [...prev, created]);
        showToast('Savings goal created.');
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
        showToast('Savings goal deleted.');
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
      showToast('Savings goal deleted (linked entries preserved).');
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
          showToast('Entry updated.');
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
                ? 'Savings withdrawal recorded.'
                : 'Savings deposit added.'
              : 'Expense added.'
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
        showToast('Entry updated.');
      } else {
        const created = await createExpense(userId, payload);
        setExpenses((prev) => sortExpensesNewestFirst([created, ...prev]));
        showToast(
          payload.category === 'Savings'
            ? payload.savings_type === 'withdrawal'
              ? 'Savings withdrawal saved.'
              : 'Savings deposit saved.'
            : 'Expense saved.'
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
        showToast('Entry deleted.');
        return;
      }

      const userId = session?.user?.id;
      await deleteExpense(userId, expenseId);
      setExpenses((prev) => prev.filter((item) => item.id !== expenseId));
      showToast('Entry deleted.');
    } catch (err) {
      showToast(err?.message || 'Failed to delete entry.', 'error');
    } finally {
      setDeletingId(null);
    }
  }

  const currentMonth = getCurrentYearMonth();

  const availableMonths = useMemo(
    () => getAvailableMonths(expenses, currentMonth),
    [expenses, currentMonth]
  );

  const filteredExpenses = useMemo(
    () =>
      filterExpenses(expenses, {
        month: selectedMonth,
        category: selectedCategory,
        search: searchQuery,
      }),
    [expenses, selectedMonth, selectedCategory, searchQuery]
  );

  const hasActiveFilters =
    selectedMonth !== 'ALL' ||
    selectedCategory !== 'ALL' ||
    searchQuery.trim() !== '';

  const stats = useMemo(
    () =>
      calculateDashboardStats(
        expenses,
        filteredExpenses,
        displayCurrency,
        exchangeRates,
        currentMonth
      ),
    [expenses, filteredExpenses, displayCurrency, exchangeRates, currentMonth]
  );

  const monthlyComparison = useMemo(
    () => calculateMonthlyComparison(expenses, displayCurrency, exchangeRates),
    [expenses, displayCurrency, exchangeRates]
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

  function handleClearFilters() {
    setSelectedMonth('ALL');
    setSelectedCategory('ALL');
    setSearchQuery('');
  }

  function handleOpenAddModal(preset = null) {
    setEditingExpense(null);
    setPresetExpenseDraft(preset && !preset.nativeEvent ? preset : null);
    setExpenseModalOpen(true);
  }

  function handleOpenEditModal(expense) {
    setEditingExpense(expense);
    setPresetExpenseDraft(null);
    setExpenseModalOpen(true);
  }

  if (authLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex items-center gap-2.5 text-sm font-medium text-slate-600 dark:text-slate-300">
          <Loader2 className="h-5 w-5 animate-spin text-slate-900 dark:text-emerald-400" />
          <span>Loading your workspace...</span>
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
    ? 'Local Demo Session (unsynced)'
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
              Local Demo Mode — sample data only. Add Supabase credentials in{' '}
              <code className="rounded bg-amber-100 px-1 py-0.5 dark:bg-amber-900/60">.env</code> to sync across devices.
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="font-semibold underline underline-offset-2 hover:text-amber-700 dark:hover:text-amber-300"
            >
              Exit Demo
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
              <strong>Database upgrade needed for Savings Goals:</strong> Run the updated{' '}
              <code className="rounded bg-amber-100 px-1 py-0.5 dark:bg-amber-900/60">schema.sql</code> in your
              Supabase SQL Editor, then click refresh to sync Savings Goals and Monthly Targets.
            </p>
          </div>
        )}

        {dataLoading ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-20 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2.5 text-sm font-medium text-slate-600 dark:text-slate-300">
              <Loader2 className="h-5 w-5 animate-spin text-slate-900 dark:text-emerald-400" />
              <span>Syncing expenses, savings goals &amp; currency settings...</span>
            </div>
          </div>
        ) : (
          <>
            <SummaryCards
              stats={stats}
              displayCurrency={displayCurrency}
              currentMonth={currentMonth}
              hasActiveFilters={hasActiveFilters}
            />

            <SavingsSection
              stats={stats}
              goalsSummary={goalsSummary}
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

            <CategoryChart
              breakdown={stats.categoryBreakdown}
              total={stats.filteredSpentTotal}
              monthlyComparison={monthlyComparison}
              displayCurrency={displayCurrency}
              isDark={theme === 'dark'}
            />

            <FilterBar
              availableMonths={availableMonths}
              selectedMonth={selectedMonth}
              onSelectMonth={setSelectedMonth}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              searchQuery={searchQuery}
              onChangeSearch={setSearchQuery}
              hasActiveFilters={hasActiveFilters}
              onClearFilters={handleClearFilters}
              resultCount={filteredExpenses.length}
            />

            <ExpenseList
              expenses={filteredExpenses}
              allExpensesCount={expenses.length}
              savingsGoals={savingsGoals}
              displayCurrency={displayCurrency}
              exchangeRates={exchangeRates}
              onEdit={handleOpenEditModal}
              onDelete={handleDeleteExpense}
              onOpenAdd={() => handleOpenAddModal()}
              onClearFilters={handleClearFilters}
              deletingId={deletingId}
            />
          </>
        )}
      </main>

      {/* Mobile thumb-reachable floating Add Expense button */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-5 z-20 flex justify-center px-4 md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <button
          type="button"
          onClick={() => handleOpenAddModal()}
          className="pointer-events-auto inline-flex min-h-[52px] items-center gap-2 rounded-full bg-slate-900 px-6 text-sm font-semibold text-white shadow-xl shadow-slate-900/25 transition active:scale-95 hover:bg-slate-800 dark:bg-emerald-500 dark:text-slate-950 dark:shadow-emerald-950/50 dark:hover:bg-emerald-400"
        >
          <Plus className="h-5 w-5 text-emerald-400 dark:text-slate-950" aria-hidden="true" />
          <span>Add Expense</span>
        </button>
      </div>

      <ExpenseModal
        isOpen={expenseModalOpen}
        editingExpense={editingExpense}
        presetDraft={presetExpenseDraft}
        savingsGoals={savingsGoals}
        defaultCurrency={displayCurrency}
        displayCurrency={displayCurrency}
        exchangeRates={exchangeRates}
        onClose={() => {
          if (!savingExpense) {
            setExpenseModalOpen(false);
            setEditingExpense(null);
            setPresetExpenseDraft(null);
          }
        }}
        onSubmit={handleSaveExpense}
        saving={savingExpense}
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
        displayCurrency={displayCurrency}
        exchangeRates={exchangeRates}
        onClose={() => setExportModalOpen(false)}
        onExported={(msg) => showToast(msg)}
      />
    </div>
  );
}

export default App;
