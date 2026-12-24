import { describe, expect, it } from 'vitest';
import {
  buildBudgetCycleHistory,
  buildBudgetListItems,
  buildExpensesCSV,
  buildExpensesJSON,
  calculateDailySpendingSummary,
  calculateDashboardStats,
  calculateIncomeStats,
  calculateMonthlyBudgetStatus,
  calculateMonthlyComparison,
  calculatePeriodBudgetBreakdown,
  calculateSavingsGoalsSummary,
  filterExpenses,
  getAvailableMonths,
  getEligibleIncomesForDeposit,
  getIncomeUnallocatedAmount,
  groupExpensesByDate,
  isBudgetEntry,
  isIncomeSplitEntry,
  mergeExpenseAndBudgetListItems,
  parseCsvRows,
  parseImportFileContent,
  reconcileIncomesWithLinkedExpenses,
  reconcileOrphanedBudgetEntries,
  resolveActiveBudgetPeriod,
  resolveTargetBudgetCycleForDate,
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
  it('filters by month, category, savings source, and case-insensitive note search', () => {
    expect(filterExpenses(sampleExpenses, { month: '2026-12' })).toHaveLength(4);
    expect(filterExpenses(sampleExpenses, { category: 'Bills' })).toHaveLength(1);
    expect(filterExpenses(sampleExpenses, { category: 'Savings' })).toHaveLength(3);
    expect(filterExpenses(sampleExpenses, { search: 'MOHINGA' })).toHaveLength(1);

    const mixed = [
      ...sampleExpenses,
      {
        id: '9',
        amount: 30,
        currency: 'USD',
        category: 'Savings',
        expense_date: '2026-12-03',
        note: 'Bonus gift',
        savings_goal_id: 'goal-1',
        savings_type: 'deposit',
        savings_source: 'extra',
      },
    ];
    expect(
      filterExpenses(mixed, { category: 'Savings', savingsSource: 'monthly' })
    ).toHaveLength(3);
    expect(
      filterExpenses(mixed, { category: 'Savings', savingsSource: 'extra' })
    ).toHaveLength(1);
  });

  it('excludes Savings from Total Spent and computes separate Savings metrics', () => {
    const filtered = filterExpenses(sampleExpenses, { month: '2026-12' });
    const stats = calculateDashboardStats(
      sampleExpenses,
      filtered,
      'USD',
      sampleRates,
      '2026-12',
      [],
      '2026-12-03'
    );

    // Spending in Dec: 9000 MMK (2 USD) + 350 THB (10 USD) = 12 USD
    expect(stats.filteredSpentTotal).toBeCloseTo(12, 6);
    expect(stats.thisMonthSpentTotal).toBeCloseTo(12, 6);
    // Today (2026-12-03): 9000 MMK (2 USD), excluding the 45000 MMK Savings withdrawal on 2026-12-03
    expect(stats.todaySpentTotal).toBeCloseTo(2, 6);
    expect(stats.todaySpentCount).toBe(1);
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
    expect(csv).toContain('entry_type,savings_goal,savings_source');
    expect(csv).toContain('deposit,Emergency Fund,monthly');
    expect(csv).toContain('withdrawal,Emergency Fund,monthly');
    expect(csv).toContain('"Tea house breakfast, mohinga"');
    expect(csv).toContain('"Internet bill ""fiber"""');

    const parsed = JSON.parse(
      buildExpensesJSON(sampleExpenses, 'USD', sampleRates, sampleGoals)
    );
    expect(parsed.count).toBe(6);
    const withdrawalRow = parsed.expenses.find((e) => e.id === '5');
    expect(withdrawalRow.entry_type).toBe('withdrawal');
    expect(withdrawalRow.savings_goal_name).toBe('Emergency Fund');
    expect(withdrawalRow.savings_source).toBe('monthly');
    expect(withdrawalRow.converted_amount).toBeCloseTo(-10, 4);
  });

  it('keeps extra savings separate from monthly savings totals while counting them in total & pot balances', () => {
    const mixedSavings = [
      ...sampleExpenses,
      {
        id: '7',
        amount: 100,
        currency: 'USD',
        category: 'Savings',
        expense_date: '2026-12-03',
        note: 'Pocket money gift',
        savings_goal_id: 'goal-1',
        savings_type: 'deposit',
        savings_source: 'extra',
        created_at: '2026-12-03T11:00:00Z',
      },
      {
        id: '8',
        amount: 20,
        currency: 'USD',
        category: 'Savings',
        expense_date: '2026-12-03',
        note: 'Spent some pocket money savings',
        savings_goal_id: 'goal-1',
        savings_type: 'withdrawal',
        savings_source: 'extra',
        created_at: '2026-12-03T12:00:00Z',
      },
    ];

    const stats = calculateDashboardStats(
      mixedSavings,
      filterExpenses(mixedSavings, { month: '2026-12' }),
      'USD',
      sampleRates,
      '2026-12',
      [],
      '2026-12-03'
    );

    // Monthly saving remains 40 USD (50 deposit - 10 withdrawal)
    expect(stats.thisMonthMonthlyNetSaved).toBeCloseTo(40, 6);
    // Extra saving is +80 USD (100 deposit - 20 withdrawal)
    expect(stats.thisMonthExtraNetSaved).toBeCloseTo(80, 6);
    // Total net saved this month includes both: 40 + 80 = 120 USD
    expect(stats.thisMonthNetSaved).toBeCloseTo(120, 6);
    // Monthly savings rate only reflects disciplined monthly saving: 40 / (12 + 40)
    expect(stats.thisMonthMonthlySavingsRate).toBeCloseTo((40 / 52) * 100, 4);

    // Emergency Fund pot includes both monthly (40) + extra (80) = 120 USD
    const goalsSummary = calculateSavingsGoalsSummary(
      sampleGoals,
      mixedSavings,
      'USD',
      sampleRates
    );
    expect(goalsSummary.goals[0].netSaved).toBeCloseTo(120, 6);
    expect(goalsSummary.goals[0].monthlyNetSaved).toBeCloseTo(40, 6);
    expect(goalsSummary.goals[0].extraNetSaved).toBeCloseTo(80, 6);
    expect(goalsSummary.goals[0].monthlyPercent).toBeCloseTo((40 / 120) * 100, 4);
    expect(goalsSummary.goals[0].extraPercent).toBeCloseTo((80 / 120) * 100, 4);

    const comparison = calculateMonthlyComparison(
      mixedSavings,
      'USD',
      sampleRates
    );
    const decBucket = comparison.find((m) => m.month === '2026-12');
    expect(decBucket.monthlySaved).toBeCloseTo(40, 6);
    expect(decBucket.extraSaved).toBeCloseTo(80, 6);
    expect(decBucket.chartMonthlySaved).toBeCloseTo(40, 6);
    expect(decBucket.chartExtraSaved).toBeCloseTo(80, 6);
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
        savings_source: 'extra',
      })
    ).toEqual({
      amount: 15.5,
      currency: 'USD',
      category: 'Food',
      expense_date: '2026-12-03',
      note: 'Coffee',
      savings_goal_id: null,
      savings_type: 'deposit',
      savings_source: 'monthly',
    });

    expect(
      sanitizeExpensePayload({
        amount: '50',
        currency: 'USD',
        category: 'Savings',
        expense_date: '2026-12-03',
        savings_goal_id: 'goal-1',
        savings_type: 'withdrawal',
        savings_source: 'extra',
      })
    ).toMatchObject({
      category: 'Savings',
      savings_goal_id: 'goal-1',
      savings_type: 'withdrawal',
      savings_source: 'extra',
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

  it('calculates monthly spending budget status across currencies, near-limit, and over-budget states', () => {
    // No budget set
    expect(
      calculateMonthlyBudgetStatus(150, 0, 'USD', 'USD', sampleRates)
    ).toMatchObject({
      hasBudget: false,
      budgetInDisplay: 0,
      remaining: 0,
      overAmount: 0,
      isOverBudget: false,
    });

    // 600,000 MMK budget displayed in MMK with 150,000 MMK spent -> 25% used, 450,000 MMK left
    const underBudget = calculateMonthlyBudgetStatus(
      150000,
      600000,
      'MMK',
      'MMK',
      sampleRates
    );
    expect(underBudget.hasBudget).toBe(true);
    expect(underBudget.budgetInDisplay).toBe(600000);
    expect(underBudget.remaining).toBe(450000);
    expect(underBudget.percentUsed).toBeCloseTo(25, 6);
    expect(underBudget.isNearLimit).toBe(false);
    expect(underBudget.isOverBudget).toBe(false);

    // Near limit (>= 80%): 450,000 MMK budget (100 USD) vs 85 USD spent -> 85%
    const nearLimit = calculateMonthlyBudgetStatus(
      85,
      450000,
      'MMK',
      'USD',
      sampleRates
    );
    expect(nearLimit.budgetInDisplay).toBeCloseTo(100, 6);
    expect(nearLimit.remaining).toBeCloseTo(15, 6);
    expect(nearLimit.percentUsed).toBeCloseTo(85, 6);
    expect(nearLimit.isNearLimit).toBe(true);
    expect(nearLimit.isOverBudget).toBe(false);

    // Over budget: 600,000 MMK budget vs 650,000 MMK spent -> over by 50,000 MMK
    const overBudget = calculateMonthlyBudgetStatus(
      650000,
      600000,
      'MMK',
      'MMK',
      sampleRates
    );
    expect(overBudget.isOverBudget).toBe(true);
    expect(overBudget.overAmount).toBe(50000);
    expect(overBudget.remaining).toBe(0);
    expect(overBudget.clampedPercent).toBe(100);
  });

  it('resolves weekly, monthly, and custom cycles and tracks week/day budget increases', () => {
    const weeklyPeriod = resolveActiveBudgetPeriod(
      { period_type: 'weekly', start_date: '2026-12-01' },
      '2026-12-10'
    );
    expect(weeklyPeriod).toEqual({
      periodType: 'weekly',
      startDate: '2026-12-08',
      endDate: '2026-12-14',
      totalDays: 7,
    });

    const customPeriod = resolveActiveBudgetPeriod(
      {
        period_type: 'custom',
        start_date: '2026-12-01',
        end_date: '2026-12-14',
      },
      '2026-12-08'
    );
    expect(customPeriod).toEqual({
      periodType: 'custom',
      startDate: '2026-12-01',
      endDate: '2026-12-14',
      totalDays: 14,
    });

    // Custom 2-week breakdown with Week 1 initial budget + Week 2 top-up (all in MMK)
    const periodExpenses = [
      {
        id: 'p1',
        amount: 50000,
        currency: 'MMK',
        category: 'Food',
        expense_date: '2026-12-02',
      },
      {
        id: 'p2',
        amount: 100000,
        currency: 'MMK',
        category: 'Shopping',
        expense_date: '2026-12-08',
      },
      {
        id: 'p3',
        amount: 200000,
        currency: 'MMK',
        category: 'Savings',
        expense_date: '2026-12-08',
        savings_type: 'deposit',
      },
    ];
    const budgetEntries = [
      {
        id: 'b1',
        amount: 300000,
        currency: 'MMK',
        entry_date: '2026-12-01',
        note: 'Week 1 start',
      },
      {
        id: 'b2',
        amount: 300000,
        currency: 'MMK',
        entry_date: '2026-12-08',
        note: 'Week 2 top-up',
      },
    ];

    const breakdown = calculatePeriodBudgetBreakdown({
      allExpenses: periodExpenses,
      budgetConfig: {
        period_type: 'custom',
        start_date: '2026-12-01',
        end_date: '2026-12-14',
      },
      budgetEntries,
      displayCurrency: 'MMK',
      exchangeRates: sampleRates,
      today: '2026-12-08',
    });

    expect(breakdown.hasBudget).toBe(true);
    expect(breakdown.totalBudget).toBe(600000);
    expect(breakdown.totalSpent).toBe(150000); // excludes Savings entry p3
    expect(breakdown.remaining).toBe(450000);
    expect(breakdown.daysRemaining).toBe(7); // Dec 8..14 inclusive
    expect(breakdown.dailyAllowance).toBeCloseTo(450000 / 7, 4);

    // Week by Week carries forward remaining balance:
    // Week 1 (300k available - 50k spent = 250k left)
    // Week 2 (250k carryover + 300k added = 550k available - 100k spent = 450k left)
    expect(breakdown.weeks).toHaveLength(2);
    expect(breakdown.weeks[0].addedBudget).toBe(300000);
    expect(breakdown.weeks[0].openingBalance).toBe(0);
    expect(breakdown.weeks[0].availableBudget).toBe(300000);
    expect(breakdown.weeks[0].cumulativeBudget).toBe(300000);
    expect(breakdown.weeks[0].spent).toBe(50000);
    expect(breakdown.weeks[0].remainingBalance).toBe(250000);
    expect(breakdown.weeks[0].percentUsed).toBeCloseTo((50000 / 300000) * 100, 4);

    expect(breakdown.weeks[1].isCurrentWeek).toBe(true);
    expect(breakdown.weeks[1].addedBudget).toBe(300000);
    expect(breakdown.weeks[1].openingBalance).toBe(250000);
    expect(breakdown.weeks[1].availableBudget).toBe(550000);
    expect(breakdown.weeks[1].cumulativeBudget).toBe(600000);
    expect(breakdown.weeks[1].spent).toBe(100000);
    expect(breakdown.weeks[1].remainingBalance).toBe(450000);
    expect(breakdown.weeks[1].percentUsed).toBeCloseTo((100000 / 550000) * 100, 4);

    // Day by Day carries forward remaining balance:
    // Dec 1 (300k available -> 300k left), Dec 2 (300k available - 50k spent -> 250k left),
    // Dec 3 (250k available - 0 -> 250k left), Dec 8 (250k + 300k = 550k available - 100k spent -> 450k left)
    expect(breakdown.days).toHaveLength(14);
    expect(breakdown.days[0].addedBudget).toBe(300000);
    expect(breakdown.days[0].openingBalance).toBe(0);
    expect(breakdown.days[0].availableBudget).toBe(300000);
    expect(breakdown.days[1].openingBalance).toBe(300000);
    expect(breakdown.days[1].availableBudget).toBe(300000);
    expect(breakdown.days[1].remainingBalance).toBe(250000);
    expect(breakdown.days[2].openingBalance).toBe(250000);
    expect(breakdown.days[2].availableBudget).toBe(250000);
    expect(breakdown.days[2].remainingBalance).toBe(250000);
    const dec8 = breakdown.days.find((d) => d.date === '2026-12-08');
    expect(dec8.addedBudget).toBe(300000);
    expect(dec8.openingBalance).toBe(250000);
    expect(dec8.availableBudget).toBe(550000);
    expect(dec8.cumulativeBudget).toBe(600000);
    expect(dec8.spent).toBe(100000);
    expect(dec8.remainingBalance).toBe(450000);
  });

  it('tracks open-ended ongoing budget with no end date and estimates run-out date', () => {
    const ongoingPeriod = resolveActiveBudgetPeriod(
      { period_type: 'ongoing', start_date: '2026-12-01' },
      '2026-12-05'
    );
    expect(ongoingPeriod).toEqual({
      periodType: 'ongoing',
      isOpenEnded: true,
      startDate: '2026-12-01',
      endDate: '2026-12-05',
      totalDays: 5,
    });

    const ongoingBreakdown = calculatePeriodBudgetBreakdown({
      allExpenses: [
        {
          id: 'o1',
          amount: 150000,
          currency: 'MMK',
          category: 'Food',
          expense_date: '2026-12-03',
        },
      ],
      budgetConfig: { period_type: 'ongoing', start_date: '2026-12-01' },
      budgetEntries: [
        {
          id: 'ob1',
          amount: 600000,
          currency: 'MMK',
          entry_date: '2026-12-01',
          note: 'Allowance',
        },
      ],
      displayCurrency: 'MMK',
      exchangeRates: sampleRates,
      today: '2026-12-05',
    });

    expect(ongoingBreakdown.isOpenEnded).toBe(true);
    expect(ongoingBreakdown.totalBudget).toBe(600000);
    expect(ongoingBreakdown.totalSpent).toBe(150000);
    expect(ongoingBreakdown.remaining).toBe(450000);
    expect(ongoingBreakdown.daysElapsed).toBe(5);
    // Avg spend = 150,000 / 5 = 30,000/day; 450,000 / 30,000 = 15 days left -> 2026-12-20
    expect(ongoingBreakdown.avgDailySpend).toBeCloseTo(30000, 4);
    expect(ongoingBreakdown.estimatedDaysLeft).toBe(15);
    expect(ongoingBreakdown.estimatedRunOutDate).toBe('2026-12-20');
  });

  it('isolates same-day ended/restarted cycles by cycle_id and timestamps and builds cycle history', () => {
    const cutoffBefore = '2026-12-11T04:00:00.000Z';
    const closedAt = '2026-12-11T11:30:00.000Z';
    const startedAt = '2026-12-11T11:30:00.001Z';
    const afterStart = '2026-12-11T12:00:00.000Z';

    const budgetConfig = {
      period_type: 'ongoing',
      start_date: '2026-12-11',
      end_date: null,
      cycle_id: 'cycle-2',
      started_at: startedAt,
      history: [
        {
          id: 'cycle-1',
          period_type: 'ongoing',
          start_date: '2026-12-05',
          end_date: '2026-12-11',
          closed_at: closedAt,
          closed_reason: 'used_up',
        },
      ],
    };

    const budgetEntries = [
      {
        id: 'b-old-1',
        amount: 81000,
        currency: 'MMK',
        entry_date: '2026-12-05',
        note: 'Initial',
        cycle_id: 'cycle-1',
      },
      {
        id: 'b-old-2',
        amount: 31000,
        currency: 'MMK',
        entry_date: '2026-12-11',
        note: 'Top-up before end',
        cycle_id: 'cycle-1',
      },
      {
        id: 'b-new-1',
        amount: 50000,
        currency: 'MMK',
        entry_date: '2026-12-11',
        note: 'New cycle start',
        cycle_id: 'cycle-2',
        created_at: startedAt,
      },
    ];

    const allExpenses = [
      {
        id: 'e-old-1',
        amount: 81000,
        currency: 'MMK',
        category: 'Food',
        expense_date: '2026-12-08',
        created_at: '2026-12-08T08:00:00.000Z',
      },
      {
        id: 'e-old-2',
        amount: 41000,
        currency: 'MMK',
        category: 'Shopping',
        expense_date: '2026-12-11',
        created_at: cutoffBefore,
      },
      {
        id: 'e-new-1',
        amount: 10000,
        currency: 'MMK',
        category: 'Food',
        expense_date: '2026-12-11',
        created_at: afterStart,
      },
    ];

    const activeBreakdown = calculatePeriodBudgetBreakdown({
      allExpenses,
      budgetConfig,
      budgetEntries,
      displayCurrency: 'MMK',
      exchangeRates: sampleRates,
      today: '2026-12-11',
    });

    expect(activeBreakdown.totalBudget).toBe(50000);
    expect(activeBreakdown.totalSpent).toBe(10000);
    expect(activeBreakdown.remaining).toBe(40000);

    const history = buildBudgetCycleHistory({
      allExpenses,
      budgetConfig,
      budgetEntries,
      displayCurrency: 'MMK',
      exchangeRates: sampleRates,
      today: '2026-12-15',
    });

    expect(history).toHaveLength(1);
    expect(history[0].id).toBe('cycle-1');
    expect(history[0].closedReason).toBe('used_up');
    expect(history[0].breakdown.isArchived).toBe(true);
    expect(history[0].breakdown.isOpenEnded).toBe(false);
    expect(history[0].breakdown.totalDays).toBe(7);
    expect(history[0].breakdown.daysElapsed).toBe(7);
    expect(history[0].breakdown.totalBudget).toBe(112000);
    expect(history[0].breakdown.totalSpent).toBe(122000);
    expect(history[0].breakdown.overAmount).toBe(10000);
  });

  it('auto-discovers prior monthly cycles with untagged budget entries in history', () => {
    const history = buildBudgetCycleHistory({
      allExpenses: [
        {
          id: 'nov-exp',
          amount: 200,
          currency: 'USD',
          category: 'Food',
          expense_date: '2026-11-10',
        },
      ],
      budgetConfig: { period_type: 'monthly', start_date: null, end_date: null },
      budgetEntries: [
        {
          id: 'nov-b',
          amount: 500,
          currency: 'USD',
          entry_date: '2026-11-01',
          note: 'Nov budget',
        },
        {
          id: 'dec-b',
          amount: 600,
          currency: 'USD',
          entry_date: '2026-12-01',
          note: 'Dec budget',
        },
      ],
      displayCurrency: 'USD',
      exchangeRates: sampleRates,
      today: '2026-12-11',
    });

    expect(history).toHaveLength(1);
    expect(history[0].periodType).toBe('monthly');
    expect(history[0].startDate).toBe('2026-11-01');
    expect(history[0].endDate).toBe('2026-11-30');
    expect(history[0].isAutoDerived).toBe(true);
    expect(history[0].breakdown.totalBudget).toBe(500);
    expect(history[0].breakdown.totalSpent).toBe(200);
    expect(history[0].breakdown.remaining).toBe(300);
  });

  it('computes multi-currency income and split stats, includes income months, and exports incomes in JSON', () => {
    const sampleIncomes = [
      {
        id: 'inc-1',
        amount: 40000,
        currency: 'MMK',
        source: 'Pocket Money',
        income_date: '2026-12-07',
        saved_amount: 20000,
        spending_amount: 20000,
        savings_source: 'extra',
      },
      {
        id: 'inc-2',
        amount: 100,
        currency: 'USD',
        source: 'Freelance',
        income_date: '2026-11-15',
        saved_amount: 30,
        spending_amount: 50,
        savings_source: 'monthly',
      },
    ];

    const stats = calculateIncomeStats(
      sampleIncomes,
      'MMK',
      sampleRates,
      '2026-12'
    );
    expect(stats.thisMonthReceived).toBe(40000);
    expect(stats.thisMonthSavedSplit).toBe(20000);
    expect(stats.thisMonthSpendingSplit).toBe(20000);
    expect(stats.thisMonthUnallocated).toBe(0);
    expect(stats.allTimeReceived).toBe(490000); // 40,000 + 100 * 4500
    expect(stats.allTimeSavedSplit).toBe(155000); // 20,000 + 30 * 4500
    expect(stats.allTimeSpendingSplit).toBe(245000); // 20,000 + 50 * 4500
    expect(stats.allTimeUnallocated).toBe(90000); // 20 * 4500

    expect(getAvailableMonths([], '2026-12', sampleIncomes)).toEqual([
      '2026-12',
      '2026-11',
    ]);

    const json = JSON.parse(
      buildExpensesJSON([], 'MMK', sampleRates, [], sampleIncomes)
    );
    expect(json.incomes_count).toBe(2);
    expect(json.incomes[0].original_amount).toBe(40000);
    expect(json.incomes[0].saved_amount).toBe(20000);
    expect(json.incomes[0].spending_amount).toBe(20000);
  });

  it('caps savings goal dual-bar percentages at netSaved when one source is negative', () => {
    const goals = [
      { id: 'g1', name: 'Emergency', target_amount: 1000, currency: 'USD' },
    ];
    const exps = [
      {
        id: 'e1',
        amount: 300,
        currency: 'USD',
        category: 'Savings',
        savings_type: 'deposit',
        savings_source: 'extra',
        savings_goal_id: 'g1',
      },
      {
        id: 'e2',
        amount: 100,
        currency: 'USD',
        category: 'Savings',
        savings_type: 'withdrawal',
        savings_source: 'monthly',
        savings_goal_id: 'g1',
      },
    ];
    const summary = calculateSavingsGoalsSummary(goals, exps, 'USD', sampleRates);
    expect(summary.goals[0].netSaved).toBeCloseTo(200, 4);
    expect(summary.goals[0].progressPercent).toBeCloseTo(20, 4);
    expect(summary.goals[0].monthlyPercent).toBeCloseTo(0, 4);
    expect(summary.goals[0].extraPercent).toBeCloseTo(20, 4);
  });

  it('projects budget entries into expense list items and groups them without inflating spentTotal', () => {
    const budgetEntries = [
      {
        id: 'budget-1',
        amount: 6000,
        currency: 'MMK',
        entry_date: '2026-12-07',
        note: 'Kpay top-up',
        created_at: '2026-12-07T10:00:00.000Z',
      },
      {
        id: 'budget-inc-1',
        amount: 20000,
        currency: 'MMK',
        entry_date: '2026-12-07',
        note: 'Pocket Money: 40k split',
        created_at: '2026-12-07T09:00:00.000Z',
      },
      {
        id: 'budget-sav-1',
        amount: 5000,
        currency: 'MMK',
        entry_date: '2026-12-09',
        note: 'From Savings',
        created_at: '2026-12-09T09:00:00.000Z',
      },
    ];

    const budgetItems = buildBudgetListItems(budgetEntries);
    expect(budgetItems).toHaveLength(3);
    expect(budgetItems.every((item) => isBudgetEntry(item))).toBe(true);
    expect(budgetItems.map((i) => i.budget_source)).toEqual([
      'manual',
      'income',
      'savings',
    ]);

    const dayExpenses = [
      {
        id: 'exp-1',
        amount: 33000,
        currency: 'MMK',
        category: 'Food',
        expense_date: '2026-12-07',
        created_at: '2026-12-07T11:00:00.000Z',
      },
      {
        id: 'exp-2',
        amount: 20000,
        currency: 'MMK',
        category: 'Savings',
        savings_type: 'deposit',
        expense_date: '2026-12-07',
        created_at: '2026-12-07T08:00:00.000Z',
      },
    ];

    const dec7BudgetOnly = filterExpenses(budgetItems, {
      date: '2026-12-07',
      category: 'Budget',
      search: 'Kpay',
    });
    expect(dec7BudgetOnly).toHaveLength(1);
    expect(dec7BudgetOnly[0].budget_entry_id).toBe('budget-1');

    const merged = mergeExpenseAndBudgetListItems(
      dayExpenses,
      budgetItems.filter((i) => i.expense_date === '2026-12-07')
    );
    expect(merged).toHaveLength(4);
    expect(merged[0].id).toBe('exp-1');
    expect(merged[1].budget_entry_id).toBe('budget-1');

    const groups = groupExpensesByDate(merged, 'MMK', sampleRates);
    expect(groups).toHaveLength(1);
    expect(groups[0].spentTotal).toBe(33000);
    expect(groups[0].netSaved).toBe(20000);
    expect(groups[0].budgetAddedTotal).toBe(26000);
    expect(groups[0].budgetCount).toBe(2);

    expect(getAvailableMonths([], '2026-12', [], budgetEntries)).toEqual([
      '2026-12',
    ]);
  });

  it('combines linked Income split entries and folds Savings withdrawal budget top-ups into one row each', () => {
    const expenses = [
      {
        id: 'exp-food',
        amount: 33000,
        currency: 'MMK',
        category: 'Food',
        expense_date: '2026-12-07',
        created_at: '2026-12-07T11:00:00.000Z',
      },
      {
        id: 'exp-sav-inc',
        amount: 20000,
        currency: 'MMK',
        category: 'Savings',
        savings_type: 'deposit',
        savings_source: 'extra',
        savings_goal_id: 'goal-1',
        note: 'Pocket Money: Counter 40k',
        expense_date: '2026-12-07',
        created_at: '2026-12-07T08:00:00.000Z',
      },
      {
        id: 'exp-other',
        amount: 5000,
        currency: 'MMK',
        category: 'Other',
        note: '1xbet from withdraw',
        expense_date: '2026-12-09',
        created_at: '2026-12-09T10:00:00.000Z',
      },
      {
        id: 'exp-sav-wdr',
        amount: 5000,
        currency: 'MMK',
        category: 'Savings',
        savings_type: 'withdrawal',
        savings_goal_id: 'goal-1',
        note: '1xbet from withdraw',
        expense_date: '2026-12-09',
        created_at: '2026-12-09T09:00:00.000Z',
      },
    ];

    const budgetItems = buildBudgetListItems([
      {
        id: 'budget-manual',
        amount: 6000,
        currency: 'MMK',
        entry_date: '2026-12-07',
        note: 'Kpay 6k',
        created_at: '2026-12-07T10:00:00.000Z',
      },
      {
        id: 'budget-inc-1',
        amount: 20000,
        currency: 'MMK',
        entry_date: '2026-12-07',
        note: 'Pocket Money: Counter 40k',
        created_at: '2026-12-07T08:00:00.000Z',
      },
      {
        id: 'budget-sav-exp-sav-wdr',
        amount: 5000,
        currency: 'MMK',
        entry_date: '2026-12-09',
        note: 'From Savings: 1xbet from withdraw',
        created_at: '2026-12-09T09:00:00.000Z',
      },
    ]);

    const incomes = [
      {
        id: 'inc-1',
        amount: 40000,
        currency: 'MMK',
        source: 'Pocket Money',
        income_date: '2026-12-07',
        note: 'Counter 40k',
        saved_amount: 20000,
        spending_amount: 20000,
        savings_source: 'extra',
        savings_goal_id: 'goal-1',
        linked_savings_expense_id: 'exp-sav-inc',
        linked_budget_entry_id: 'budget-inc-1',
      },
    ];

    const merged = mergeExpenseAndBudgetListItems(expenses, budgetItems, incomes);
    // Dec 9: 2 rows (Other + Savings withdrawal with folded budget); Dec 7: 3 rows (Food + manual 6k + combined Income Split)
    expect(merged).toHaveLength(5);

    const combinedIncome = merged.find((item) => isIncomeSplitEntry(item));
    expect(combinedIncome).toBeDefined();
    expect(combinedIncome.amount).toBe(40000);
    expect(combinedIncome.saved_amount).toBe(20000);
    expect(combinedIncome.budget_amount).toBe(20000);

    const foldedWithdrawal = merged.find((item) => item.id === 'exp-sav-wdr');
    expect(foldedWithdrawal.funded_budget_amount).toBe(5000);

    const groups = groupExpensesByDate(merged, 'MMK', sampleRates);
    expect(groups).toHaveLength(2);
    // Dec 9
    expect(groups[0].items).toHaveLength(2);
    expect(groups[0].spentTotal).toBe(5000);
    expect(groups[0].netSaved).toBe(-5000);
    expect(groups[0].budgetAddedTotal).toBe(5000);
    // Dec 7
    expect(groups[1].items).toHaveLength(3);
    expect(groups[1].spentTotal).toBe(33000);
    expect(groups[1].netSaved).toBe(20000);
    expect(groups[1].budgetAddedTotal).toBe(26000);
  });

  it('folds negative budget-sav deduction entries onto savings deposits and reduces budget without affecting spending', () => {
    const budgetEntries = [
      {
        id: 'b-start',
        amount: 100000,
        currency: 'MMK',
        entry_date: '2026-12-01',
        note: 'Start budget',
        created_at: '2026-12-01T08:00:00.000Z',
      },
      {
        id: 'budget-sav-dep-1',
        amount: -10000,
        currency: 'MMK',
        entry_date: '2026-12-05',
        note: 'To savings deposit',
        created_at: '2026-12-05T10:00:00.000Z',
      },
    ];
    const allExpenses = [
      {
        id: 'dep-1',
        amount: 10000,
        currency: 'MMK',
        category: 'Savings',
        savings_type: 'deposit',
        savings_source: 'monthly',
        expense_date: '2026-12-05',
        note: 'Moved from budget',
        created_at: '2026-12-05T10:00:00.000Z',
      },
    ];

    const breakdown = calculatePeriodBudgetBreakdown({
      allExpenses,
      budgetConfig: { period_type: 'monthly', start_date: null, end_date: null },
      budgetEntries,
      displayCurrency: 'MMK',
      exchangeRates: sampleRates,
      today: '2026-12-10',
    });
    expect(breakdown.totalBudget).toBe(90000);
    expect(breakdown.totalSpent).toBe(0);
    expect(breakdown.remaining).toBe(90000);
    const dec5 = breakdown.days.find((d) => d.date === '2026-12-05');
    expect(dec5.addedBudget).toBe(-10000);
    expect(dec5.availableBudget).toBe(90000);

    const budgetItems = buildBudgetListItems(budgetEntries);
    expect(budgetItems).toHaveLength(2);
    const merged = mergeExpenseAndBudgetListItems(allExpenses, budgetItems, []);
    expect(merged).toHaveLength(2);
    const foldedDeposit = merged.find((item) => item.id === 'dep-1');
    expect(foldedDeposit.deducted_budget_amount).toBe(10000);

    const groups = groupExpensesByDate(merged, 'MMK', sampleRates);
    const dec5Group = groups.find((g) => g.date === '2026-12-05');
    expect(dec5Group.netSaved).toBe(10000);
    expect(dec5Group.spentTotal).toBe(0);
    expect(dec5Group.budgetAddedTotal).toBe(-10000);
  });

  it('reconciles out-of-sync income savings goal, source, and saved amount with linked deposit', () => {
    const incomes = [
      {
        id: 'inc-dec7',
        amount: 40000,
        currency: 'MMK',
        source: 'Pocket Money',
        income_date: '2026-12-07',
        saved_amount: 20000,
        spending_amount: 20000,
        savings_source: 'extra',
        savings_goal_id: null,
        linked_savings_expense_id: 'exp-dec7',
        linked_budget_entry_id: 'budget-inc-dec7',
      },
      {
        id: 'inc-unlinked',
        amount: 100,
        currency: 'USD',
        source: 'Salary',
        income_date: '2026-12-01',
        saved_amount: 50,
        spending_amount: 50,
        savings_source: 'monthly',
        savings_goal_id: null,
        linked_savings_expense_id: null,
      },
    ];
    const expenses = [
      {
        id: 'exp-dec7',
        amount: 20000,
        currency: 'MMK',
        category: 'Savings',
        savings_type: 'deposit',
        savings_source: 'monthly',
        savings_goal_id: 'goal-macbook',
      },
    ];

    const reconciled = reconcileIncomesWithLinkedExpenses(incomes, expenses);
    expect(reconciled[0].savings_goal_id).toBe('goal-macbook');
    expect(reconciled[0].savings_source).toBe('monthly');
    expect(reconciled[0].saved_amount).toBe(20000);
    expect(reconciled[1]).toBe(incomes[1]);
  });

  it('routes past-cycle budget entry dates to archived cycles and reconciles orphaned entries', () => {
    const budgetConfig = {
      period_type: 'ongoing',
      start_date: '2026-12-12',
      end_date: null,
      cycle_id: 'cycle-active',
      history: [
        {
          id: 'cycle-past',
          period_type: 'ongoing',
          start_date: '2026-12-05',
          end_date: '2026-12-12',
          closed_at: '2026-12-12T01:00:00.000Z',
          closed_reason: 'used_up',
        },
      ],
    };

    expect(
      resolveTargetBudgetCycleForDate(budgetConfig, '2026-12-12', '2026-12-12')
    ).toEqual({
      cycleId: 'cycle-active',
      isArchived: false,
      closedAt: null,
    });

    expect(
      resolveTargetBudgetCycleForDate(budgetConfig, '2026-12-10', '2026-12-12')
    ).toEqual({
      cycleId: 'cycle-past',
      isArchived: true,
      closedAt: null,
    });

    expect(
      resolveTargetBudgetCycleForDate(budgetConfig, '2026-12-11', '2026-12-12')
    ).toEqual({
      cycleId: 'cycle-past',
      isArchived: true,
      closedAt: null,
    });

    const orphanedEntries = [
      {
        id: 'budget-inc-dec10',
        amount: 10000,
        currency: 'MMK',
        entry_date: '2026-12-10',
        note: 'Pocket Money (spending split)',
        cycle_id: 'cycle-active',
      },
    ];

    const reconciled = reconcileOrphanedBudgetEntries(
      orphanedEntries,
      budgetConfig,
      '2026-12-12'
    );
    expect(reconciled[0].cycle_id).toBe('cycle-past');

    const history = buildBudgetCycleHistory({
      allExpenses: [],
      budgetConfig,
      budgetEntries: reconciled,
      displayCurrency: 'MMK',
      exchangeRates: sampleRates,
      today: '2026-12-12',
    });
    expect(history[0].breakdown.totalBudget).toBe(10000);
  });

  it('parses exported CSV and JSON files for import with duplicate detection and invalid row reporting', () => {
    const csvContent = buildExpensesCSV(
      [
        {
          id: 'exp-a',
          amount: 12.5,
          currency: 'USD',
          category: 'Food',
          expense_date: '2026-12-10',
          note: 'Lunch, coffee "iced"',
          created_at: '2026-12-10T12:00:00.000Z',
        },
        {
          id: 'exp-b',
          amount: 200,
          currency: 'USD',
          category: 'Savings',
          savings_type: 'deposit',
          savings_source: 'monthly',
          savings_goal_id: 'goal-1',
          expense_date: '2026-12-11',
          note: 'Emergency deposit',
          created_at: '2026-12-11T09:00:00.000Z',
        },
      ],
      'USD',
      sampleRates,
      sampleGoals
    );

    const parsedCsv = parseImportFileContent(csvContent, {
      fileName: 'expenses-all-2026-12-12.csv',
      defaultCurrency: 'USD',
      savingsGoals: sampleGoals,
      existingExpenses: [
        {
          id: 'existing-1',
          amount: 12.5,
          currency: 'USD',
          category: 'Food',
          expense_date: '2026-12-10',
          note: 'Lunch, coffee "iced"',
        },
      ],
    });

    expect(parsedCsv.format).toBe('csv');
    expect(parsedCsv.expenses).toHaveLength(2);
    expect(parsedCsv.duplicateExpenseCount).toBe(1);
    expect(parsedCsv.uniqueExpenses).toHaveLength(1);
    expect(parsedCsv.uniqueExpenses[0]).toMatchObject({
      category: 'Savings',
      amount: 200,
      savings_type: 'deposit',
      savings_goal_id: 'goal-1',
    });

    const jsonContent = buildExpensesJSON(
      [
        {
          id: 'exp-c',
          amount: 4500,
          currency: 'MMK',
          category: 'Transport',
          expense_date: '2026-12-12',
          note: 'Taxi',
        },
      ],
      'MMK',
      sampleRates,
      sampleGoals,
      [
        {
          id: 'inc-1',
          amount: 100,
          currency: 'USD',
          source: 'Freelance',
          income_date: '2026-12-12',
          saved_amount: 30,
          spending_amount: 70,
          savings_source: 'monthly',
          savings_goal_id: 'goal-1',
          note: 'Project payout',
        },
      ]
    );

    const parsedJson = parseImportFileContent(jsonContent, {
      fileName: 'backup.json',
      defaultCurrency: 'USD',
      savingsGoals: sampleGoals,
      existingExpenses: [],
      existingIncomes: [],
    });

    expect(parsedJson.format).toBe('json');
    expect(parsedJson.uniqueExpenses).toHaveLength(1);
    expect(parsedJson.uniqueIncomes).toHaveLength(1);
    expect(parsedJson.uniqueIncomes[0]).toMatchObject({
      source: 'Freelance',
      amount: 100,
      saved_amount: 30,
      spending_amount: 70,
      savings_goal_id: 'goal-1',
    });

    const csvWithInvalid = parseImportFileContent(
      'date,category,amount,currency,note\n2026-12-01,Food,10,USD,Valid\nbad-date,Food,10,USD,Invalid\n2026-12-02,Food,0,USD,Zero',
      { fileName: 'mixed.csv', defaultCurrency: 'USD' }
    );
    expect(csvWithInvalid.expenses).toHaveLength(1);
    expect(csvWithInvalid.invalidRows).toHaveLength(2);
    expect(parseCsvRows('a,"b,c",d\n1,"2""3",4')).toEqual([
      ['a', 'b,c', 'd'],
      ['1', '2"3', '4'],
    ]);
  });

  it('exports and imports extended CSV ledgers and full v2 JSON migration backups', () => {
    const sampleIncomes = [
      {
        id: 'inc-1',
        amount: 200,
        currency: 'USD',
        source: 'Salary',
        income_date: '2026-12-12',
        saved_amount: 50,
        spending_amount: 150,
        savings_source: 'monthly',
        savings_goal_id: 'goal-1',
        linked_savings_expense_id: 'exp-sav-1',
        linked_budget_entry_id: 'budget-inc-inc-1',
        note: 'Dec pay',
      },
    ];
    const sampleGold = [
      {
        id: 'gold-1',
        tx_type: 'buy',
        weight_yway: 32,
        purity: '16ပဲရည် (24K)',
        total_amount: 1500000,
        making_fee: 10000,
        currency: 'MMK',
        funding_source: 'transfer_pot',
        savings_goal_id: 'goal-1',
        linked_expense_id: 'exp-sav-1',
        linked_income_id: null,
        tx_date: '2026-12-12',
        note: 'Quarter kyat bar',
      },
    ];
    const sampleBudgetEntries = [
      {
        id: 'budget-inc-inc-1',
        amount: 150,
        currency: 'USD',
        entry_date: '2026-12-12',
        note: 'Salary spending split',
      },
    ];
    const sampleSettings = {
      display_currency: 'USD',
      exchange_rates: sampleRates,
      monthly_savings_goal: 300,
      monthly_savings_goal_currency: 'USD',
      monthly_spending_budget: 150,
      monthly_spending_budget_currency: 'USD',
      spending_budget_config: {
        period_type: 'monthly',
        start_date: null,
        end_date: null,
      },
      spending_budget_entries: sampleBudgetEntries,
      custom_categories: [{ name: 'Coffee', color: '#ec4899', icon: 'Coffee' }],
      gold_settings: {
        target_yway: 128,
        prices_by_purity: {
          '16ပဲရည် (24K)': { price_per_kyat: 6000000, currency: 'MMK' },
        },
      },
    };

    const fullCsv = buildExpensesCSV(
      [
        {
          id: 'exp-sav-1',
          amount: 50,
          currency: 'USD',
          category: 'Savings',
          savings_type: 'deposit',
          savings_source: 'monthly',
          savings_goal_id: 'goal-1',
          expense_date: '2026-12-12',
          note: 'Salary savings split',
        },
      ],
      'USD',
      sampleRates,
      sampleGoals,
      {
        includeExtendedColumns: true,
        incomes: sampleIncomes,
        budgetEntries: sampleBudgetEntries,
        goldTransactions: sampleGold,
      }
    );

    expect(fullCsv).toContain('income_source,saved_amount,spending_amount,gold_weight_yway');
    expect(fullCsv).toContain(',income,Emergency Fund,monthly,200,USD,');
    expect(fullCsv).toContain(',budget_topup,,,150,USD,');
    expect(fullCsv).toContain(',gold_buy,Emergency Fund,,1500000,MMK,');

    const parsedFullCsv = parseImportFileContent(fullCsv, {
      fileName: 'expenses-all-2026-12-12.csv',
      defaultCurrency: 'USD',
      savingsGoals: sampleGoals,
    });
    expect(parsedFullCsv.uniqueExpenses).toHaveLength(1);
    expect(parsedFullCsv.uniqueIncomes).toHaveLength(1);
    expect(parsedFullCsv.uniqueBudgetEntries).toHaveLength(1);
    expect(parsedFullCsv.uniqueGoldTransactions).toHaveLength(1);
    expect(parsedFullCsv.uniqueGoldTransactions[0]).toMatchObject({
      tx_type: 'buy',
      weight_yway: 32,
      making_fee: 10000,
      funding_source: 'transfer_pot',
      savings_goal_id: 'goal-1',
    });

    const fullJson = buildExpensesJSON(
      [
        {
          id: 'exp-sav-1',
          amount: 50,
          currency: 'USD',
          category: 'Savings',
          savings_type: 'deposit',
          savings_source: 'monthly',
          savings_goal_id: 'goal-1',
          expense_date: '2026-12-12',
          note: 'Salary savings split',
        },
      ],
      'USD',
      sampleRates,
      sampleGoals,
      sampleIncomes,
      {
        includeFullBackup: true,
        goldTransactions: sampleGold,
        settings: sampleSettings,
      }
    );

    const parsedJson = parseImportFileContent(fullJson, {
      fileName: 'migration.json',
      defaultCurrency: 'USD',
      savingsGoals: [],
      existingExpenses: [],
      existingIncomes: [],
      existingGoldTransactions: [],
      existingBudgetEntries: [],
    });

    expect(parsedJson.uniqueGoals).toHaveLength(1);
    expect(parsedJson.uniqueGoals[0]).toMatchObject({
      sourceId: 'goal-1',
      name: 'Emergency Fund',
      target_amount: 450000,
    });
    expect(parsedJson.uniqueExpenses).toHaveLength(1);
    expect(parsedJson.uniqueIncomes).toHaveLength(1);
    expect(parsedJson.uniqueIncomes[0].linked_savings_expense_id).toBe('exp-sav-1');
    expect(parsedJson.uniqueGoldTransactions).toHaveLength(1);
    expect(parsedJson.uniqueBudgetEntries).toHaveLength(1);
    expect(parsedJson.settings.custom_categories).toEqual([
      { name: 'Coffee', color: '#ec4899', icon: 'Coffee' },
    ]);
    expect(parsedJson.settings.gold_settings.target_yway).toBe(128);
  });

  it('identifies unlinked incomes with unallocated balance eligible for savings deposit linking', () => {
    const expenses = [
      {
        id: 'exp-active-dep',
        category: 'Savings',
        savings_type: 'deposit',
        amount: 200,
        currency: 'USD',
      },
    ];
    const incomes = [
      {
        id: 'inc-unallocated',
        amount: 500,
        saved_amount: 0,
        spending_amount: 200,
        currency: 'USD',
        linked_savings_expense_id: null,
      },
      {
        id: 'inc-stale-link',
        amount: 300,
        saved_amount: 0,
        spending_amount: 0,
        currency: 'USD',
        linked_savings_expense_id: 'deleted-exp',
      },
      {
        id: 'inc-active-link',
        amount: 400,
        saved_amount: 200,
        spending_amount: 0,
        currency: 'USD',
        linked_savings_expense_id: 'exp-active-dep',
      },
      {
        id: 'inc-fully-allocated',
        amount: 100,
        saved_amount: 0,
        spending_amount: 100,
        currency: 'USD',
        linked_savings_expense_id: null,
      },
    ];

    expect(getIncomeUnallocatedAmount(incomes[0])).toBe(300);
    expect(getIncomeUnallocatedAmount(incomes[3])).toBe(0);

    const eligible = getEligibleIncomesForDeposit(incomes, expenses);
    expect(eligible.map((inc) => inc.id)).toEqual([
      'inc-unallocated',
      'inc-stale-link',
    ]);
  });
});
