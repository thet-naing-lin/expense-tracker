import { describe, expect, it } from 'vitest';
import {
  buildExpensesCSV,
  buildExpensesJSON,
  calculateDailySpendingSummary,
  calculateDashboardStats,
  calculateMonthlyComparison,
  calculateSavingsGoalsSummary,
  filterExpenses,
  getAvailableMonths,
  groupExpensesByDate,
} from '../lib/expenses.js';
import { sanitizeExpensePayload } from '../lib/expenseService.js';

const sampleRates = {
  USD: 1,
  MMK: 4500,
  THB: 35,
  SGD: 1.35,
  TWD: 32,
};

const sampleGoals = [
  {
    id: 'goal-1',
    name: 'Emergency Fund',
    target_amount: 450000,
    currency: 'MMK', // 100 USD at 4500
    color: '#06b6d4',
  },
];

const sampleExpenses = [
  {
    id: '1',
    amount: 9000,
    currency: 'MMK',
    category: 'Food',
    expense_date: '2026-12-03',
    note: 'Tea house breakfast, mohinga',
    savings_goal_id: null,
    savings_type: 'deposit',
    created_at: '2026-12-03T02:00:00Z',
  },
  {
    id: '2',
    amount: 350,
    currency: 'THB',
    category: 'Transport',
    expense_date: '2026-12-01',
    note: 'Airport rail link',
    savings_goal_id: null,
    savings_type: 'deposit',
    created_at: '2026-12-01T08:00:00Z',
  },
  {
    id: '3',
    amount: 20,
    currency: 'USD',
    category: 'Bills',
    expense_date: '2026-11-15',
    note: 'Internet bill "fiber"',
    savings_goal_id: null,
    savings_type: 'deposit',
    created_at: '2026-11-15T10:00:00Z',
  },
  {
    id: '4',
    amount: 50,
    currency: 'USD',
    category: 'Savings',
    expense_date: '2026-12-02',
    note: 'Monthly emergency deposit',
    savings_goal_id: 'goal-1',
    savings_type: 'deposit',
    created_at: '2026-12-02T09:00:00Z',
  },
  {
    id: '5',
    amount: 45000,
    currency: 'MMK', // 10 USD
    category: 'Savings',
    expense_date: '2026-12-03',
    note: 'Small medical withdrawal',
    savings_goal_id: 'goal-1',
    savings_type: 'withdrawal',
    created_at: '2026-12-03T10:00:00Z',
  },
  {
    id: '6',
    amount: 25,
    currency: 'USD',
    category: 'Savings',
    expense_date: '2026-11-20',
    note: 'General reserve',
    savings_goal_id: null,
    savings_type: 'deposit',
    created_at: '2026-11-20T10:00:00Z',
  },
];

describe('expense & savings utilities', () => {
  it('filters by month, category, and case-insensitive note search', () => {
    expect(filterExpenses(sampleExpenses, { month: '2026-12' })).toHaveLength(4);
    expect(filterExpenses(sampleExpenses, { category: 'Bills' })).toHaveLength(1);
    expect(filterExpenses(sampleExpenses, { category: 'Savings' })).toHaveLength(3);
    expect(filterExpenses(sampleExpenses, { search: 'MOHINGA' })).toHaveLength(1);
  });

  it('excludes Savings from Total Spent and computes separate Savings metrics', () => {
    const filtered = filterExpenses(sampleExpenses, { month: '2026-12' });
    const stats = calculateDashboardStats(
      sampleExpenses,
      filtered,
      'USD',
      sampleRates,
      '2026-12'
    );

    // Spending in Dec: 9000 MMK (2 USD) + 350 THB (10 USD) = 12 USD
    expect(stats.filteredSpentTotal).toBeCloseTo(12, 6);
    expect(stats.thisMonthSpentTotal).toBeCloseTo(12, 6);
    // All-time spending adds Nov Bills 20 USD = 32 USD
    expect(stats.allTimeSpentTotal).toBeCloseTo(32, 6);
    expect(stats.topCategory.category).toBe('Transport');
    expect(stats.categoryBreakdown).toHaveLength(2);

    // Savings in Dec: +50 USD - 10 USD (45000 MMK) = 40 USD net
    expect(stats.thisMonthDeposits).toBeCloseTo(50, 6);
    expect(stats.thisMonthWithdrawals).toBeCloseTo(10, 6);
    expect(stats.thisMonthNetSaved).toBeCloseTo(40, 6);
    expect(stats.filteredNetSaved).toBeCloseTo(40, 6);
    // All-time saved adds Nov 25 USD = 65 USD
    expect(stats.allTimeNetSaved).toBeCloseTo(65, 6);
    // Savings rate: 40 / (12 + 40) = 76.923%
    expect(stats.thisMonthSavingsRate).toBeCloseTo((40 / 52) * 100, 4);
  });

  it('builds chronological monthly comparison for Spending vs. Savings', () => {
    const comparison = calculateMonthlyComparison(
      sampleExpenses,
      'USD',
      sampleRates
    );

    expect(comparison).toHaveLength(2);
    expect(comparison[0].month).toBe('2026-11');
    expect(comparison[0].spent).toBeCloseTo(20, 6);
    expect(comparison[0].saved).toBeCloseTo(25, 6);

    expect(comparison[1].month).toBe('2026-12');
    expect(comparison[1].spent).toBeCloseTo(12, 6);
    expect(comparison[1].saved).toBeCloseTo(40, 6);
  });

  it('calculates Savings Goal pot balances and unassigned savings across currencies', () => {
    const summary = calculateSavingsGoalsSummary(
      sampleGoals,
      sampleExpenses,
      'USD',
      sampleRates
    );

    expect(summary.goals).toHaveLength(1);
    const emergency = summary.goals[0];
    expect(emergency.targetInDisplay).toBeCloseTo(100, 6);
    expect(emergency.netSaved).toBeCloseTo(40, 6);
    expect(emergency.progressPercent).toBeCloseTo(40, 6);
    expect(emergency.remaining).toBeCloseTo(60, 6);
    expect(emergency.transactionCount).toBe(2);

    expect(summary.unassignedCount).toBe(1);
    expect(summary.unassignedNetSaved).toBeCloseTo(25, 6);
  });

  it('collects available months sorted newest first', () => {
    expect(getAvailableMonths(sampleExpenses, '2026-12')).toEqual([
      '2026-12',
      '2026-11',
    ]);
  });

  it('builds UTF-8 BOM CSV & JSON including savings_type and goal name', () => {
    const csv = buildExpensesCSV(
      sampleExpenses,
      'USD',
      sampleRates,
      sampleGoals
    );
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('entry_type,savings_goal');
    expect(csv).toContain('deposit,Emergency Fund');
    expect(csv).toContain('withdrawal,Emergency Fund');
    expect(csv).toContain('"Tea house breakfast, mohinga"');
    expect(csv).toContain('"Internet bill ""fiber"""');

    const parsed = JSON.parse(
      buildExpensesJSON(sampleExpenses, 'USD', sampleRates, sampleGoals)
    );
    expect(parsed.count).toBe(6);
    const withdrawalRow = parsed.expenses.find((e) => e.id === '5');
    expect(withdrawalRow.entry_type).toBe('withdrawal');
    expect(withdrawalRow.savings_goal_name).toBe('Emergency Fund');
    expect(withdrawalRow.converted_amount).toBeCloseTo(-10, 4);
  });

  it('sanitizes expense and savings payloads properly', () => {
    expect(
      sanitizeExpensePayload({
        amount: '15.5',
        currency: 'USD',
        category: 'Food',
        expense_date: '2026-12-03',
        note: '  Coffee  ',
        savings_goal_id: 'goal-1',
        savings_type: 'withdrawal',
      })
    ).toEqual({
      amount: 15.5,
      currency: 'USD',
      category: 'Food',
      expense_date: '2026-12-03',
      note: 'Coffee',
      savings_goal_id: null,
      savings_type: 'deposit',
    });

    expect(
      sanitizeExpensePayload({
        amount: '50',
        currency: 'USD',
        category: 'Savings',
        expense_date: '2026-12-03',
        savings_goal_id: 'goal-1',
        savings_type: 'withdrawal',
      })
    ).toMatchObject({
      category: 'Savings',
      savings_goal_id: 'goal-1',
      savings_type: 'withdrawal',
    });

    expect(
      sanitizeExpensePayload({
        amount: '12',
        currency: 'USD',
        category: 'Coffee',
        expense_date: '2026-12-03',
      })
    ).toMatchObject({
      category: 'Coffee',
    });

    expect(() =>
      sanitizeExpensePayload({
        amount: '12',
        currency: 'USD',
        category: '   ',
        expense_date: '2026-12-03',
      })
    ).toThrow(/category/i);
  });

  it('includes custom categories in Spending Breakdown with custom colors', () => {
    const customCategories = [
      { name: 'Coffee', color: '#ec4899', icon: 'Coffee' },
    ];
    const withCustom = [
      ...sampleExpenses,
      {
        id: '7',
        amount: 8,
        currency: 'USD',
        category: 'Coffee',
        expense_date: '2026-12-03',
        note: 'Pour-over',
        savings_goal_id: null,
        savings_type: 'deposit',
      },
    ];
    const decOnly = filterExpenses(withCustom, { month: '2026-12' });
    const stats = calculateDashboardStats(
      withCustom,
      decOnly,
      'USD',
      sampleRates,
      '2026-12',
      customCategories
    );

    const coffeeSlice = stats.categoryBreakdown.find(
      (item) => item.category === 'Coffee'
    );
    expect(coffeeSlice).toBeDefined();
    expect(coffeeSlice.total).toBeCloseTo(8, 6);
    expect(coffeeSlice.color).toBe('#ec4899');
  });

  it('calculates day-by-day spending series, KPIs, exact date filter, and daily grouping', () => {
    const daily = calculateDailySpendingSummary(
      sampleExpenses,
      '2026-12',
      'USD',
      sampleRates,
      { today: '2026-12-03' }
    );

    // December has 31 days
    expect(daily.days).toHaveLength(31);
    // Dec 1 ($10 THB) + Dec 3 ($2 MMK); Dec 2 only had a $50 Savings deposit
    expect(daily.totalSpent).toBeCloseTo(12, 6);
    expect(daily.activeSpendingDaysCount).toBe(2);
    expect(daily.avgPerActiveDay).toBeCloseTo(6, 6);
    expect(daily.highestDay.date).toBe('2026-12-01');
    expect(daily.highestDay.spent).toBeCloseTo(10, 6);
    expect(daily.todaySpent).toBeCloseTo(2, 6);
    expect(daily.todaySpentCount).toBe(1);

    // Active days ordered newest-first, including Dec 2 savings-only day and Dec 3 net withdrawal
    expect(daily.activeDays.map((d) => d.date)).toEqual([
      '2026-12-03',
      '2026-12-02',
      '2026-12-01',
    ]);
    expect(daily.activeDays[0].netSaved).toBeCloseTo(-10, 6);
    expect(daily.activeDays[1].spent).toBe(0);
    expect(daily.activeDays[1].netSaved).toBeCloseTo(50, 6);

    // Exact date filter + grouping
    const dec3Only = filterExpenses(sampleExpenses, { date: '2026-12-03' });
    expect(dec3Only).toHaveLength(2);
    const grouped = groupExpensesByDate(dec3Only, 'USD', sampleRates);
    expect(grouped).toHaveLength(1);
    expect(grouped[0].spentTotal).toBeCloseTo(2, 6);
    expect(grouped[0].netSaved).toBeCloseTo(-10, 6);
    expect(grouped[0].items).toHaveLength(2);
  });
});
