import { useMemo } from 'react';
import { getKnownCategoryNames } from '../lib/constants.js';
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
  mergeExpenseAndBudgetListItems,
  reconcileIncomesWithLinkedExpenses,
  reconcileOrphanedBudgetEntries,
} from '../lib/expenses.js';
import { calculateGoldPortfolio } from '../lib/gold.js';

/**
 * Computes all memoized workspace aggregations, filtered lists, budget cycle
 * breakdowns, and normalized settings snapshots for the dashboard and modals.
 */
export function useWorkspaceDerivedData({
  workspace,
  filters,
  locale,
  currentMonth,
  todayDate,
}) {
  const {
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
  } = workspace;

  const {
    selectedMonth,
    selectedDate,
    selectedCategory,
    searchQuery,
    effectiveDailyMonth,
    effectiveSavingsSource,
    includeBudgetItems,
  } = filters;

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

  return {
    reconciledIncomes,
    reconciledBudgetEntries,
    availableMonths,
    incomeStats,
    dailySummary,
    filteredExpenses,
    budgetListItems,
    expenseListItems,
    stats,
    knownCategories,
    monthlyComparison,
    goalsSummary,
    goldPortfolio,
    budgetBreakdown,
    budgetCycleHistory,
    workspaceSettings,
  };
}
