import { getCategoryMeta, SPENDING_CATEGORIES } from '../constants.js';
import { convertAmount } from '../currency.js';
import {
  formatMonthLabel,
  getCurrentYearMonth,
  getTodayLocalDate,
} from './dateUtils.js';

export function isSavingsEntry(expense) {
  return expense?.category === 'Savings';
}

export function isBudgetEntry(entry) {
  return Boolean(entry?.is_budget_entry);
}

export function isIncomeSplitEntry(entry) {
  return Boolean(entry?.is_income_split);
}

/**
 * Projects `spending_budget_entries` into read-only display records for the Expense List
 * without writing duplicate rows into the `expenses` store.
 */
export function buildBudgetListItems(budgetEntries = []) {
  if (!Array.isArray(budgetEntries) || budgetEntries.length === 0) return [];
  const items = [];
  for (const entry of budgetEntries) {
    const amount = Number(entry?.amount);
    const idStr = String(entry?.id || '');
    const isSavingsDeduction = idStr.startsWith('budget-sav-') && amount < 0;
    if (
      !entry?.id ||
      !entry?.entry_date ||
      !Number.isFinite(amount) ||
      (amount <= 0 && !isSavingsDeduction)
    ) {
      continue;
    }
    const budgetSource = idStr.startsWith('budget-inc-')
      ? 'income'
      : idStr.startsWith('budget-sav-')
        ? 'savings'
        : 'manual';
    items.push({
      id: `budget-list-${idStr}`,
      budget_entry_id: idStr,
      is_budget_entry: true,
      budget_source: budgetSource,
      amount,
      currency: entry.currency || 'USD',
      category: 'Budget',
      expense_date: entry.entry_date,
      note: entry.note || '',
      created_at: entry.created_at || entry.entry_date,
      cycle_id: entry.cycle_id || null,
    });
  }
  return items;
}

/**
 * Merges filtered expenses and projected budget entries in newest-first chronological order,
 * combining linked Income splits (Savings deposit + Budget top-up) into one row and folding
 * Savings withdrawal budget top-ups onto their withdrawal row when both halves are visible.
 */
export function mergeExpenseAndBudgetListItems(
  expenseItems = [],
  budgetItems = [],
  incomes = []
) {
  if (!Array.isArray(budgetItems) || budgetItems.length === 0) {
    return expenseItems;
  }

  const budgetById = new Map();
  for (const item of budgetItems) {
    if (item?.budget_entry_id) {
      budgetById.set(item.budget_entry_id, item);
    }
  }

  const expenseById = new Map();
  for (const exp of expenseItems) {
    if (exp?.id) {
      expenseById.set(exp.id, exp);
    }
  }

  const consumedBudgetIds = new Set();
  const combinedItemsByExpenseId = new Map();

  if (Array.isArray(incomes) && incomes.length > 0) {
    for (const income of incomes) {
      const savId = income?.linked_savings_expense_id;
      const budId = income?.linked_budget_entry_id;
      if (!savId || !budId) continue;

      const savExp = expenseById.get(savId);
      const budItem = budgetById.get(budId);
      if (!savExp || !budItem || consumedBudgetIds.has(budId)) continue;
      if ((savExp.expense_date || '') !== (budItem.expense_date || '')) continue;

      consumedBudgetIds.add(budId);
      const sameCurrency = savExp.currency === budItem.currency;
      const combinedCreatedAt =
        (savExp.created_at || '') >= (budItem.created_at || '')
          ? savExp.created_at
          : budItem.created_at;

      combinedItemsByExpenseId.set(savId, {
        id: `income-split-${income.id}`,
        is_income_split: true,
        income_id: income.id,
        income,
        income_source: income.source || '',
        category: 'Income',
        expense_date: savExp.expense_date || income.income_date,
        created_at: combinedCreatedAt || savExp.expense_date,
        note: savExp.note || budItem.note || income.note || '',
        currency: savExp.currency,
        amount: sameCurrency
          ? Number(
              (Number(savExp.amount || 0) + Number(budItem.amount || 0)).toFixed(
                4
              )
            )
          : Number(savExp.amount || 0),
        saved_amount: Number(savExp.amount || 0),
        saved_currency: savExp.currency,
        budget_amount: Number(budItem.amount || 0),
        budget_currency: budItem.currency,
        savings_source:
          savExp.savings_source || income.savings_source || 'extra',
        savings_goal_id:
          savExp.savings_goal_id || income.savings_goal_id || null,
        linked_savings_expense_id: savId,
        linked_budget_entry_id: budId,
      });
    }
  }

  const foldedBudgetByExpenseId = new Map();
  const claimedSavExpenseIds = new Set(
    expenseItems
      .filter(
        (exp) =>
          exp?.category === 'Savings' &&
          budgetById.has(`budget-sav-${exp.id}`)
      )
      .map((exp) => exp.id)
  );

  for (const exp of expenseItems) {
    if (
      !exp ||
      combinedItemsByExpenseId.has(exp.id) ||
      exp.category !== 'Savings'
    ) {
      continue;
    }

    const isWithdrawal = exp.savings_type === 'withdrawal';
    let matchedBudget = budgetById.get(`budget-sav-${exp.id}`) || null;
    if (matchedBudget) {
      const matchesSign = isWithdrawal
        ? matchedBudget.amount > 0
        : matchedBudget.amount < 0;
      if (!matchesSign) {
        matchedBudget = null;
      }
    } else if (isWithdrawal) {
      matchedBudget =
        budgetItems.find(
          (b) =>
            !consumedBudgetIds.has(b.budget_entry_id) &&
            b.budget_entry_id?.startsWith('budget-sav-') &&
            b.amount > 0 &&
            !claimedSavExpenseIds.has(
              b.budget_entry_id.slice('budget-sav-'.length)
            ) &&
            b.expense_date === exp.expense_date &&
            Number(b.amount) === Number(exp.amount) &&
            b.currency === exp.currency
        ) || null;
    }

    if (matchedBudget && !consumedBudgetIds.has(matchedBudget.budget_entry_id)) {
      consumedBudgetIds.add(matchedBudget.budget_entry_id);
      foldedBudgetByExpenseId.set(exp.id, matchedBudget);
    }
  }

  const result = [];
  for (const exp of expenseItems) {
    if (combinedItemsByExpenseId.has(exp.id)) {
      result.push(combinedItemsByExpenseId.get(exp.id));
    } else if (foldedBudgetByExpenseId.has(exp.id)) {
      const folded = foldedBudgetByExpenseId.get(exp.id);
      if (folded.amount < 0) {
        result.push({
          ...exp,
          deducted_budget_amount: Math.abs(Number(folded.amount || 0)),
          deducted_budget_currency: folded.currency || exp.currency,
          linked_budget_entry_id: folded.budget_entry_id,
        });
      } else {
        result.push({
          ...exp,
          funded_budget_amount: Number(folded.amount || 0),
          funded_budget_currency: folded.currency || exp.currency,
          linked_budget_entry_id: folded.budget_entry_id,
        });
      }
    } else {
      result.push(exp);
    }
  }

  for (const bud of budgetItems) {
    if (!consumedBudgetIds.has(bud.budget_entry_id)) {
      result.push(bud);
    }
  }

  return result.sort((a, b) => {
    const dateCmp = (b?.expense_date || '').localeCompare(a?.expense_date || '');
    if (dateCmp !== 0) return dateCmp;
    return (b?.created_at || '').localeCompare(a?.created_at || '');
  });
}

export function getSavingsSource(expense) {
  return expense?.savings_source === 'extra' ? 'extra' : 'monthly';
}

export function getSignedSavingsAmount(expense, displayCurrency, exchangeRates) {
  const converted = convertAmount(
    expense.amount,
    expense.currency,
    displayCurrency,
    exchangeRates
  );
  return expense.savings_type === 'withdrawal' ? -converted : converted;
}

/**
 * Filters expenses by month ('ALL' or 'YYYY-MM'), exact date ('ALL' or 'YYYY-MM-DD'),
 * category ('ALL' or category), and note search.
 */
export function filterExpenses(
  expenses,
  {
    month = 'ALL',
    date = 'ALL',
    category = 'ALL',
    savingsSource = 'ALL',
    search = '',
  } = {}
) {
  const normalizedSearch = search.trim().toLowerCase();

  return expenses.filter((expense) => {
    if (month && month !== 'ALL') {
      if (!expense.expense_date || !expense.expense_date.startsWith(month)) {
        return false;
      }
    }

    if (date && date !== 'ALL') {
      if (expense.expense_date !== date) {
        return false;
      }
    }

    if (category && category !== 'ALL') {
      if (expense.category !== category) {
        return false;
      }
    }

    if (savingsSource && savingsSource !== 'ALL') {
      if (!isSavingsEntry(expense) || getSavingsSource(expense) !== savingsSource) {
        return false;
      }
    }

    if (normalizedSearch) {
      const noteText = (expense.note || '').toLowerCase();
      if (!noteText.includes(normalizedSearch)) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Computes dashboard summary totals, excluding `Savings` transfers from Spending totals
 * and surfacing separate Savings metrics (net saved, deposits, withdrawals, savings rate).
 */
export function calculateDashboardStats(
  allExpenses,
  filteredExpenses,
  displayCurrency,
  exchangeRates,
  currentMonth = getCurrentYearMonth(),
  customCategories = [],
  today = getTodayLocalDate()
) {
  let allTimeSpentTotal = 0;
  let allTimeSpentCount = 0;
  let thisMonthSpentTotal = 0;
  let thisMonthSpentCount = 0;
  let todaySpentTotal = 0;
  let todaySpentCount = 0;

  let allTimeNetSaved = 0;
  let allTimeMonthlyNetSaved = 0;
  let allTimeExtraNetSaved = 0;
  let allTimeSavingsCount = 0;
  let thisMonthNetSaved = 0;
  let thisMonthDeposits = 0;
  let thisMonthWithdrawals = 0;
  let thisMonthMonthlyNetSaved = 0;
  let thisMonthMonthlyDeposits = 0;
  let thisMonthMonthlyWithdrawals = 0;
  let thisMonthExtraNetSaved = 0;
  let thisMonthExtraDeposits = 0;
  let thisMonthExtraWithdrawals = 0;
  let thisMonthSavingsCount = 0;

  for (const exp of allExpenses) {
    const isThisMonth = Boolean(
      exp.expense_date && exp.expense_date.startsWith(currentMonth)
    );
    const converted = convertAmount(
      exp.amount,
      exp.currency,
      displayCurrency,
      exchangeRates
    );

    if (isSavingsEntry(exp)) {
      const isWithdrawal = exp.savings_type === 'withdrawal';
      const isExtra = getSavingsSource(exp) === 'extra';
      const signed = isWithdrawal ? -converted : converted;
      allTimeNetSaved += signed;
      if (isExtra) {
        allTimeExtraNetSaved += signed;
      } else {
        allTimeMonthlyNetSaved += signed;
      }
      allTimeSavingsCount += 1;

      if (isThisMonth) {
        thisMonthNetSaved += signed;
        thisMonthSavingsCount += 1;
        if (isWithdrawal) {
          thisMonthWithdrawals += converted;
          if (isExtra) {
            thisMonthExtraWithdrawals += converted;
            thisMonthExtraNetSaved += signed;
          } else {
            thisMonthMonthlyWithdrawals += converted;
            thisMonthMonthlyNetSaved += signed;
          }
        } else {
          thisMonthDeposits += converted;
          if (isExtra) {
            thisMonthExtraDeposits += converted;
            thisMonthExtraNetSaved += signed;
          } else {
            thisMonthMonthlyDeposits += converted;
            thisMonthMonthlyNetSaved += signed;
          }
        }
      }
    } else {
      allTimeSpentTotal += converted;
      allTimeSpentCount += 1;

      if (isThisMonth) {
        thisMonthSpentTotal += converted;
        thisMonthSpentCount += 1;
      }

      if (exp.expense_date === today) {
        todaySpentTotal += converted;
        todaySpentCount += 1;
      }
    }
  }

  let filteredSpentTotal = 0;
  let filteredSpentCount = 0;
  let filteredNetSaved = 0;
  let filteredSavingsCount = 0;

  const byCategory = new Map();
  for (const cat of SPENDING_CATEGORIES) {
    byCategory.set(cat, { category: cat, total: 0, count: 0 });
  }
  for (const custom of customCategories) {
    if (custom?.name && !byCategory.has(custom.name)) {
      byCategory.set(custom.name, { category: custom.name, total: 0, count: 0 });
    }
  }

  for (const exp of filteredExpenses) {
    const converted = convertAmount(
      exp.amount,
      exp.currency,
      displayCurrency,
      exchangeRates
    );

    if (isSavingsEntry(exp)) {
      const signed = exp.savings_type === 'withdrawal' ? -converted : converted;
      filteredNetSaved += signed;
      filteredSavingsCount += 1;
    } else {
      filteredSpentTotal += converted;
      filteredSpentCount += 1;

      const entry = byCategory.get(exp.category) || {
        category: exp.category,
        total: 0,
        count: 0,
      };
      entry.total += converted;
      entry.count += 1;
      byCategory.set(exp.category, entry);
    }
  }

  const categoryBreakdown = Array.from(byCategory.values())
    .filter((item) => item.count > 0 && item.total > 0)
    .sort((a, b) => b.total - a.total)
    .map((item) => ({
      ...item,
      percentage: filteredSpentTotal > 0 ? (item.total / filteredSpentTotal) * 100 : 0,
      color: getCategoryMeta(item.category, customCategories).color,
    }));

  const topCategory = categoryBreakdown.length > 0 ? categoryBreakdown[0] : null;
  const totalOutflowThisMonth = thisMonthSpentTotal + Math.max(0, thisMonthNetSaved);
  const thisMonthSavingsRate =
    thisMonthNetSaved > 0 && totalOutflowThisMonth > 0
      ? (thisMonthNetSaved / totalOutflowThisMonth) * 100
      : 0;
  const totalMonthlyOutflowThisMonth =
    thisMonthSpentTotal + Math.max(0, thisMonthMonthlyNetSaved);
  const thisMonthMonthlySavingsRate =
    thisMonthMonthlyNetSaved > 0 && totalMonthlyOutflowThisMonth > 0
      ? (thisMonthMonthlyNetSaved / totalMonthlyOutflowThisMonth) * 100
      : 0;

  return {
    filteredSpentTotal,
    filteredSpentCount,
    allTimeSpentTotal,
    allTimeSpentCount,
    thisMonthSpentTotal,
    thisMonthSpentCount,
    todaySpentTotal,
    todaySpentCount,
    allTimeNetSaved,
    allTimeMonthlyNetSaved,
    allTimeExtraNetSaved,
    allTimeSavingsCount,
    filteredNetSaved,
    filteredSavingsCount,
    thisMonthNetSaved,
    thisMonthDeposits,
    thisMonthWithdrawals,
    thisMonthMonthlyNetSaved,
    thisMonthMonthlyDeposits,
    thisMonthMonthlyWithdrawals,
    thisMonthExtraNetSaved,
    thisMonthExtraDeposits,
    thisMonthExtraWithdrawals,
    thisMonthSavingsCount,
    thisMonthSavingsRate,
    thisMonthMonthlySavingsRate,
    categoryBreakdown,
    topCategory,
  };
}

/**
 * Builds chronological monthly Spending vs. Net Savings series for comparison charts.
 */
export function calculateMonthlyComparison(
  allExpenses,
  displayCurrency,
  exchangeRates,
  locale = 'en-US'
) {
  const buckets = new Map();

  for (const exp of allExpenses) {
    if (!exp?.expense_date || exp.expense_date.length < 7) continue;
    const month = exp.expense_date.slice(0, 7);
    if (!buckets.has(month)) {
      buckets.set(month, {
        month,
        label: formatMonthLabel(month, { short: true, locale }),
        spent: 0,
        saved: 0,
        monthlySaved: 0,
        extraSaved: 0,
        deposits: 0,
        withdrawals: 0,
      });
    }

    const bucket = buckets.get(month);
    const converted = convertAmount(
      exp.amount,
      exp.currency,
      displayCurrency,
      exchangeRates
    );

    if (isSavingsEntry(exp)) {
      const signed = exp.savings_type === 'withdrawal' ? -converted : converted;
      if (exp.savings_type === 'withdrawal') {
        bucket.withdrawals += converted;
      } else {
        bucket.deposits += converted;
      }
      bucket.saved += signed;
      if (getSavingsSource(exp) === 'extra') {
        bucket.extraSaved += signed;
      } else {
        bucket.monthlySaved += signed;
      }
    } else {
      bucket.spent += converted;
    }
  }

  return Array.from(buckets.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((bucket) => ({
      ...bucket,
      chartMonthlySaved: Math.max(0, bucket.monthlySaved),
      chartExtraSaved: Math.max(0, bucket.extraSaved),
    }));
}

/**
 * Builds a complete day-by-day calendar series and daily KPIs for a given YYYY-MM month,
 * keeping Savings transfers separate from daily Spending totals.
 */
export function calculateDailySpendingSummary(
  expenses,
  yearMonth,
  displayCurrency,
  exchangeRates,
  { locale = 'en-US', today = getTodayLocalDate() } = {}
) {
  const targetMonth = yearMonth || getCurrentYearMonth();
  const [yearNum, monthNum] = targetMonth.split('-').map(Number);
  const daysInMonth =
    yearNum && monthNum ? new Date(yearNum, monthNum, 0).getDate() : 30;

  const shortFormatter = new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
  });

  const dayMap = new Map();
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dayPadded = String(day).padStart(2, '0');
    const date = `${targetMonth}-${dayPadded}`;
    const dObj = yearNum && monthNum ? new Date(yearNum, monthNum - 1, day) : null;
    dayMap.set(date, {
      date,
      dayNumber: day,
      dayLabel: String(day),
      shortLabel: dObj ? shortFormatter.format(dObj) : date,
      spent: 0,
      spentCount: 0,
      netSaved: 0,
      savingsCount: 0,
      isToday: date === today,
    });
  }

  let todaySpent = 0;
  let todaySpentCount = 0;
  let todayNetSaved = 0;
  let todaySavingsCount = 0;

  for (const exp of expenses) {
    const dateStr = exp?.expense_date;
    if (!dateStr || dateStr.length < 10) continue;

    const converted = convertAmount(
      exp.amount,
      exp.currency,
      displayCurrency,
      exchangeRates
    );
    const isSavings = isSavingsEntry(exp);
    const signedSavings = isSavings
      ? exp.savings_type === 'withdrawal'
        ? -converted
        : converted
      : 0;

    if (dateStr === today) {
      if (isSavings) {
        todayNetSaved += signedSavings;
        todaySavingsCount += 1;
      } else {
        todaySpent += converted;
        todaySpentCount += 1;
      }
    }

    const bucket = dayMap.get(dateStr);
    if (!bucket) continue;

    if (isSavings) {
      bucket.netSaved += signedSavings;
      bucket.savingsCount += 1;
    } else {
      bucket.spent += converted;
      bucket.spentCount += 1;
    }
  }

  const days = Array.from(dayMap.values());
  let totalSpent = 0;
  let activeSpendingDaysCount = 0;
  let highestDay = null;

  for (const d of days) {
    if (d.spentCount > 0) {
      totalSpent += d.spent;
      activeSpendingDaysCount += 1;
      if (!highestDay || d.spent > highestDay.spent) {
        highestDay = d;
      }
    }
  }

  const activeDays = days
    .filter((d) => d.spentCount > 0 || d.savingsCount > 0)
    .sort((a, b) => b.date.localeCompare(a.date));

  return {
    month: targetMonth,
    days,
    activeDays,
    totalSpent,
    activeSpendingDaysCount,
    avgPerActiveDay:
      activeSpendingDaysCount > 0 ? totalSpent / activeSpendingDaysCount : 0,
    highestDay,
    todayDate: today,
    todaySpent,
    todaySpentCount,
    todayNetSaved,
    todaySavingsCount,
  };
}

/**
 * Groups expenses (in display order) by expense_date ('YYYY-MM-DD') with daily totals.
 */
export function groupExpensesByDate(expenses, displayCurrency, exchangeRates) {
  const groups = [];
  const byDate = new Map();

  for (const exp of expenses) {
    const date = exp?.expense_date || 'Unknown';
    let group = byDate.get(date);
    if (!group) {
      group = {
        date,
        items: [],
        spentTotal: 0,
        spentCount: 0,
        netSaved: 0,
        savingsCount: 0,
        budgetAddedTotal: 0,
        budgetCount: 0,
      };
      byDate.set(date, group);
      groups.push(group);
    }

    group.items.push(exp);

    if (isIncomeSplitEntry(exp)) {
      const savedConverted = convertAmount(
        exp.saved_amount,
        exp.saved_currency || exp.currency,
        displayCurrency,
        exchangeRates
      );
      const budgetConverted = convertAmount(
        exp.budget_amount,
        exp.budget_currency || exp.currency,
        displayCurrency,
        exchangeRates
      );
      group.savingsCount += 1;
      group.netSaved += savedConverted;
      group.budgetCount += 1;
      group.budgetAddedTotal += budgetConverted;
      continue;
    }

    const converted = convertAmount(
      exp.amount,
      exp.currency,
      displayCurrency,
      exchangeRates
    );

    if (isBudgetEntry(exp)) {
      group.budgetCount += 1;
      group.budgetAddedTotal += converted;
    } else if (isSavingsEntry(exp)) {
      group.savingsCount += 1;
      group.netSaved +=
        exp.savings_type === 'withdrawal' ? -converted : converted;
      if (Number(exp.funded_budget_amount) > 0) {
        group.budgetCount += 1;
        group.budgetAddedTotal += convertAmount(
          exp.funded_budget_amount,
          exp.funded_budget_currency || exp.currency,
          displayCurrency,
          exchangeRates
        );
      }
      if (Number(exp.deducted_budget_amount) > 0) {
        group.budgetCount += 1;
        group.budgetAddedTotal -= convertAmount(
          exp.deducted_budget_amount,
          exp.deducted_budget_currency || exp.currency,
          displayCurrency,
          exchangeRates
        );
      }
    } else {
      group.spentCount += 1;
      group.spentTotal += converted;
    }
  }

  return groups;
}

/**
 * Computes net balance and progress for each Savings Goal / Pot plus unassigned savings.
 */
export function calculateSavingsGoalsSummary(
  goals,
  allExpenses,
  displayCurrency,
  exchangeRates
) {
  const goalTotals = new Map();
  for (const goal of goals) {
    goalTotals.set(goal.id, {
      depositsTotal: 0,
      withdrawalsTotal: 0,
      netSaved: 0,
      monthlyNetSaved: 0,
      extraNetSaved: 0,
      transactionCount: 0,
    });
  }

  let unassignedNetSaved = 0;
  let unassignedMonthlyNetSaved = 0;
  let unassignedExtraNetSaved = 0;
  let unassignedCount = 0;

  for (const exp of allExpenses) {
    if (!isSavingsEntry(exp)) continue;
    const converted = convertAmount(
      exp.amount,
      exp.currency,
      displayCurrency,
      exchangeRates
    );
    const isWithdrawal = exp.savings_type === 'withdrawal';
    const signed = isWithdrawal ? -converted : converted;
    const isExtra = getSavingsSource(exp) === 'extra';

    if (exp.savings_goal_id && goalTotals.has(exp.savings_goal_id)) {
      const bucket = goalTotals.get(exp.savings_goal_id);
      bucket.transactionCount += 1;
      if (isWithdrawal) {
        bucket.withdrawalsTotal += converted;
      } else {
        bucket.depositsTotal += converted;
      }
      bucket.netSaved += signed;
      if (isExtra) {
        bucket.extraNetSaved += signed;
      } else {
        bucket.monthlyNetSaved += signed;
      }
    } else {
      unassignedCount += 1;
      unassignedNetSaved += signed;
      if (isExtra) {
        unassignedExtraNetSaved += signed;
      } else {
        unassignedMonthlyNetSaved += signed;
      }
    }
  }

  const enrichedGoals = goals.map((goal) => {
    const totals = goalTotals.get(goal.id) || {
      depositsTotal: 0,
      withdrawalsTotal: 0,
      netSaved: 0,
      monthlyNetSaved: 0,
      extraNetSaved: 0,
      transactionCount: 0,
    };
    const targetInDisplay = convertAmount(
      goal.target_amount,
      goal.currency,
      displayCurrency,
      exchangeRates
    );
    const rawPercent =
      targetInDisplay > 0 ? (totals.netSaved / targetInDisplay) * 100 : 0;
    const positiveMonthly = Math.max(0, totals.monthlyNetSaved);
    const positiveExtra = Math.max(0, totals.extraNetSaved);
    const positiveCombined = positiveMonthly + positiveExtra;

    let monthlyPercent = 0;
    let extraPercent = 0;
    if (targetInDisplay > 0 && totals.netSaved > 0 && positiveCombined > 0) {
      const effectiveNet = Math.min(totals.netSaved, targetInDisplay);
      const totalBarPct = (effectiveNet / targetInDisplay) * 100;
      monthlyPercent = (positiveMonthly / positiveCombined) * totalBarPct;
      extraPercent = (positiveExtra / positiveCombined) * totalBarPct;
    }

    return {
      ...goal,
      ...totals,
      targetInDisplay,
      progressPercent: Math.max(0, rawPercent),
      monthlyPercent,
      extraPercent,
      remaining: Math.max(0, targetInDisplay - totals.netSaved),
    };
  });

  return {
    goals: enrichedGoals,
    unassignedNetSaved,
    unassignedMonthlyNetSaved,
    unassignedExtraNetSaved,
    unassignedCount,
  };
}
