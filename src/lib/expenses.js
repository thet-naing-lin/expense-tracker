import {
  CURRENCY_CODES,
  getCategoryMeta,
  SAVINGS_GOAL_COLORS,
  SPENDING_CATEGORIES,
} from './constants.js';
import { convertAmount } from './currency.js';
import {
  DEFAULT_GOLD_PURITY,
  GOLD_BUY_FUNDING_SOURCES,
  GOLD_SELL_DESTINATIONS,
  normalizeGoldSettings,
} from './gold.js';

/**
 * Returns today's date as YYYY-MM-DD in the user's local timezone.
 */
export function getTodayLocalDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns the current year-month as YYYY-MM in the user's local timezone.
 */
export function getCurrentYearMonth(date = new Date()) {
  return getTodayLocalDate(date).slice(0, 7);
}

/**
 * Formats 'YYYY-MM' into a human-friendly month label like 'December 2026'.
 */
export function formatMonthLabel(yearMonth, { short = false, locale = 'en-US' } = {}) {
  if (!yearMonth || yearMonth === 'ALL') return 'All Months';
  const [year, month] = yearMonth.split('-').map(Number);
  if (!year || !month) return yearMonth;
  const d = new Date(year, month - 1, 1);
  return new Intl.DateTimeFormat(locale, {
    month: short ? 'short' : 'long',
    year: short ? '2-digit' : 'numeric',
  }).format(d);
}

/**
 * Formats 'YYYY-MM-DD' into a clean readable date without UTC timezone shift.
 */
export function formatExpenseDate(dateStr, locale = 'en-US') {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return dateStr;
  const d = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
}

/**
 * Formats 'YYYY-MM-DD' with weekday (e.g., 'Thu, Dec 3, 2026') without UTC shift.
 */
export function formatDailyHeadingDate(dateStr, locale = 'en-US') {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return dateStr;
  const d = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
}

/**
 * Returns sorted (newest-first) unique YYYY-MM values across expenses plus current month.
 */
export function getAvailableMonths(
  expenses,
  currentMonth = getCurrentYearMonth(),
  incomes = [],
  budgetEntries = []
) {
  const months = new Set([currentMonth]);
  for (const exp of expenses) {
    if (exp?.expense_date && exp.expense_date.length >= 7) {
      months.add(exp.expense_date.slice(0, 7));
    }
  }
  for (const inc of incomes) {
    if (inc?.income_date && inc.income_date.length >= 7) {
      months.add(inc.income_date.slice(0, 7));
    }
  }
  for (const entry of budgetEntries) {
    if (entry?.entry_date && entry.entry_date.length >= 7) {
      months.add(entry.entry_date.slice(0, 7));
    }
  }
  return Array.from(months).sort((a, b) => b.localeCompare(a));
}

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
    if (!entry?.id || !entry?.entry_date || !Number.isFinite(amount) || amount <= 0) {
      continue;
    }
    const idStr = String(entry.id);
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
          exp?.savings_type === 'withdrawal' &&
          budgetById.has(`budget-sav-${exp.id}`)
      )
      .map((exp) => exp.id)
  );

  for (const exp of expenseItems) {
    if (
      !exp ||
      combinedItemsByExpenseId.has(exp.id) ||
      exp.category !== 'Savings' ||
      exp.savings_type !== 'withdrawal'
    ) {
      continue;
    }

    let matchedBudget = budgetById.get(`budget-sav-${exp.id}`) || null;
    if (!matchedBudget) {
      matchedBudget =
        budgetItems.find(
          (b) =>
            !consumedBudgetIds.has(b.budget_entry_id) &&
            b.budget_entry_id?.startsWith('budget-sav-') &&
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
      result.push({
        ...exp,
        funded_budget_amount: Number(folded.amount || 0),
        funded_budget_currency: folded.currency || exp.currency,
        linked_budget_entry_id: folded.budget_entry_id,
      });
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
 * Computes monthly spending budget progress in the active display currency.
 */
export function calculateMonthlyBudgetStatus(
  spentInDisplay,
  monthlyBudget,
  monthlyBudgetCurrency,
  displayCurrency,
  exchangeRates
) {
  const numericBudget = Number(monthlyBudget);
  const safeSpent = Math.max(0, Number(spentInDisplay) || 0);

  if (!Number.isFinite(numericBudget) || numericBudget <= 0) {
    return {
      hasBudget: false,
      budgetInDisplay: 0,
      spentInDisplay: safeSpent,
      remaining: 0,
      overAmount: 0,
      percentUsed: 0,
      clampedPercent: 0,
      isOverBudget: false,
      isNearLimit: false,
    };
  }

  const budgetInDisplay = convertAmount(
    numericBudget,
    monthlyBudgetCurrency || displayCurrency,
    displayCurrency,
    exchangeRates
  );
  const percentUsed =
    budgetInDisplay > 0 ? (safeSpent / budgetInDisplay) * 100 : 0;
  const isOverBudget = budgetInDisplay > 0 && safeSpent > budgetInDisplay;
  const remaining = Math.max(0, budgetInDisplay - safeSpent);
  const overAmount = isOverBudget ? safeSpent - budgetInDisplay : 0;

  return {
    hasBudget: budgetInDisplay > 0,
    budgetInDisplay,
    spentInDisplay: safeSpent,
    remaining,
    overAmount,
    percentUsed,
    clampedPercent: Math.max(0, Math.min(100, percentUsed)),
    isOverBudget,
    isNearLimit: !isOverBudget && percentUsed >= 80,
  };
}

/**
 * Adds (or subtracts) calendar days from a YYYY-MM-DD date string in local time.
 */
export function addDaysToLocalDate(dateStr, deltaDays) {
  const [y, m, d] = String(dateStr || '').split('-').map(Number);
  if (!y || !m || !d) return getTodayLocalDate();
  return getTodayLocalDate(new Date(y, m - 1, d + deltaDays));
}

/**
 * Returns whole calendar day difference (endStr - startStr) safe across DST.
 */
export function diffLocalDays(startStr, endStr) {
  const [sy, sm, sd] = String(startStr || '').split('-').map(Number);
  const [ey, em, ed] = String(endStr || '').split('-').map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) return 0;
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const endUtc = Date.UTC(ey, em - 1, ed);
  return Math.round((endUtc - startUtc) / 86400000);
}

/**
 * Formats a short date range such as "Dec 1 – Dec 14".
 */
export function formatDateRangeLabel(startStr, endStr, locale = 'en-US') {
  const fmt = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' });
  const parse = (s) => {
    const [y, m, d] = String(s || '').split('-').map(Number);
    return y && m && d ? new Date(y, m - 1, d) : null;
  };
  const sObj = parse(startStr);
  const eObj = parse(endStr);
  if (!sObj || !eObj) return `${startStr} – ${endStr}`;
  return `${fmt.format(sObj)} – ${fmt.format(eObj)}`;
}

/**
 * Resolves the active budget window { periodType, startDate, endDate, totalDays }
 * for monthly, weekly, ongoing, or custom date-range budgets.
 */
export function resolveActiveBudgetPeriod(
  config,
  today = getTodayLocalDate(),
  extraDates = []
) {
  const periodType = config?.period_type || 'monthly';

  if (periodType === 'ongoing') {
    const startDate =
      typeof config?.start_date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(config.start_date)
        ? config.start_date
        : today;
    let endDate = today >= startDate ? today : startDate;
    for (const d of extraDates) {
      if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && d > endDate) {
        endDate = d;
      }
    }
    const totalDays = Math.max(1, diffLocalDays(startDate, endDate) + 1);
    return {
      periodType: 'ongoing',
      isOpenEnded: true,
      startDate,
      endDate,
      totalDays,
    };
  }

  if (periodType === 'weekly') {
    const cycleLength = 7;
    const anchor =
      typeof config?.start_date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(config.start_date)
        ? config.start_date
        : today;
    const elapsed = diffLocalDays(anchor, today);
    const cycleIndex = elapsed >= 0 ? Math.floor(elapsed / cycleLength) : 0;
    const startDate = addDaysToLocalDate(anchor, cycleIndex * cycleLength);
    const endDate = addDaysToLocalDate(startDate, cycleLength - 1);
    return {
      periodType,
      startDate,
      endDate,
      totalDays: cycleLength,
    };
  }

  if (periodType === 'custom') {
    const startDate =
      typeof config?.start_date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(config.start_date)
        ? config.start_date
        : today;
    const rawEnd =
      typeof config?.end_date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(config.end_date)
        ? config.end_date
        : null;
    const endDate =
      rawEnd && rawEnd >= startDate ? rawEnd : addDaysToLocalDate(startDate, 13);
    const totalDays = Math.max(1, diffLocalDays(startDate, endDate) + 1);
    return {
      periodType: 'custom',
      startDate,
      endDate,
      totalDays,
    };
  }

  // Monthly (default): 1st through last day of today's month
  const [y, m] = today.split('-').map(Number);
  const startDate = `${today.slice(0, 7)}-01`;
  const lastDay = y && m ? new Date(y, m, 0).getDate() : 30;
  const endDate = `${today.slice(0, 7)}-${String(lastDay).padStart(2, '0')}`;
  return {
    periodType: 'monthly',
    startDate,
    endDate,
    totalDays: lastDay,
  };
}

/**
 * Resolves which budget cycle (active cycle or an archived cycle in `history`)
 * should own a budget entry for `entryDate`.
 */
export function resolveTargetBudgetCycleForDate(
  budgetConfig,
  entryDate,
  today = getTodayLocalDate()
) {
  const activePeriod = resolveActiveBudgetPeriod(budgetConfig, today);
  const activeCycleId = budgetConfig?.cycle_id || null;

  if (
    entryDate &&
    ((activePeriod.isOpenEnded && entryDate >= activePeriod.startDate) ||
      (entryDate >= activePeriod.startDate && entryDate <= activePeriod.endDate))
  ) {
    return {
      cycleId: activeCycleId,
      isArchived: false,
      closedAt: null,
    };
  }

  const history = Array.isArray(budgetConfig?.history)
    ? budgetConfig.history
    : [];
  if (entryDate && history.length > 0) {
    const sortedHistory = [...history].sort((a, b) => {
      const endCmp = String(b?.end_date || '').localeCompare(
        String(a?.end_date || '')
      );
      if (endCmp !== 0) return endCmp;
      return String(b?.closed_at || '').localeCompare(
        String(a?.closed_at || '')
      );
    });
    const matched = sortedHistory.find(
      (cycle) =>
        cycle?.id &&
        cycle?.start_date &&
        cycle?.end_date &&
        entryDate >= cycle.start_date &&
        entryDate <= cycle.end_date
    );
    if (matched) {
      return {
        cycleId: matched.id,
        isArchived: true,
        closedAt:
          matched.closed_at && entryDate === matched.end_date
            ? matched.closed_at
            : null,
      };
    }
  }

  return {
    cycleId:
      budgetConfig?.period_type === 'ongoing' ||
      budgetConfig?.period_type === 'custom'
        ? activeCycleId
        : null,
    isArchived: false,
    closedAt: null,
  };
}

/**
 * Re-homes any budget entries that were stamped with the active cycle's `cycle_id`
 * despite having an `entry_date` strictly before the active cycle's `startDate`
 * into the matching archived cycle in `history`.
 */
export function reconcileOrphanedBudgetEntries(
  entries = [],
  budgetConfig,
  today = getTodayLocalDate()
) {
  if (!Array.isArray(entries) || entries.length === 0) return entries;
  const activeCycleId = budgetConfig?.cycle_id || null;
  const history = Array.isArray(budgetConfig?.history)
    ? budgetConfig.history
    : [];
  if (!activeCycleId || history.length === 0) return entries;

  const activePeriod = resolveActiveBudgetPeriod(budgetConfig, today);
  let changed = false;

  const next = entries.map((entry) => {
    if (
      !entry?.entry_date ||
      entry.cycle_id !== activeCycleId ||
      entry.entry_date >= activePeriod.startDate
    ) {
      return entry;
    }
    const target = resolveTargetBudgetCycleForDate(
      budgetConfig,
      entry.entry_date,
      today
    );
    if (
      !target.isArchived ||
      !target.cycleId ||
      target.cycleId === entry.cycle_id
    ) {
      return entry;
    }
    changed = true;
    return {
      ...entry,
      cycle_id: target.cycleId,
      ...(target.closedAt ? { created_at: target.closedAt } : {}),
    };
  });

  return changed ? next : entries;
}

function passesCycleTimestampBounds(
  itemDate,
  createdAt,
  { startDate, endDate, startedAt = null, closedAt = null }
) {
  if (!createdAt) return true;
  const createdMs = Date.parse(createdAt);
  if (!Number.isFinite(createdMs)) return true;

  if (startedAt && itemDate === startDate) {
    const startedMs = Date.parse(startedAt);
    if (
      Number.isFinite(startedMs) &&
      getTodayLocalDate(new Date(startedMs)) === startDate &&
      createdMs < startedMs
    ) {
      return false;
    }
  }

  if (closedAt && itemDate === endDate) {
    const closedMs = Date.parse(closedAt);
    if (
      Number.isFinite(closedMs) &&
      getTodayLocalDate(new Date(closedMs)) === endDate &&
      createdMs > closedMs
    ) {
      return false;
    }
  }

  return true;
}

export function filterBudgetEntriesForCycle(
  entries,
  { startDate, endDate, cycleId = null, startedAt = null, closedAt = null }
) {
  return (Array.isArray(entries) ? entries : []).filter((entry) => {
    if (!entry?.entry_date) return false;
    if (entry.cycle_id) {
      if (!cycleId || entry.cycle_id !== cycleId) return false;
      return entry.entry_date >= startDate && entry.entry_date <= endDate;
    }
    if (entry.entry_date < startDate || entry.entry_date > endDate) {
      return false;
    }
    return passesCycleTimestampBounds(entry.entry_date, entry.created_at, {
      startDate,
      endDate,
      startedAt,
      closedAt,
    });
  });
}

export function filterExpensesForCycle(
  allExpenses,
  { startDate, endDate, startedAt = null, closedAt = null }
) {
  return (Array.isArray(allExpenses) ? allExpenses : []).filter((exp) => {
    if (isSavingsEntry(exp)) return false;
    const dateStr = exp?.expense_date;
    if (!dateStr || dateStr < startDate || dateStr > endDate) return false;
    return passesCycleTimestampBounds(dateStr, exp.created_at, {
      startDate,
      endDate,
      startedAt,
      closedAt,
    });
  });
}

/**
 * Sums budget entries whose entry_date falls inside [startDate, endDate] in displayCurrency.
 */
export function sumBudgetEntriesInPeriod(
  entries,
  startDate,
  endDate,
  displayCurrency,
  exchangeRates,
  options = {}
) {
  const matching = filterBudgetEntriesForCycle(entries, {
    startDate,
    endDate,
    cycleId: options?.cycleId || null,
    startedAt: options?.startedAt || null,
    closedAt: options?.closedAt || null,
  });
  return matching.reduce(
    (acc, item) =>
      acc +
      convertAmount(item.amount, item.currency, displayCurrency, exchangeRates),
    0
  );
}

/**
 * Computes period spending, cumulative budget increases, week-by-week buckets,
 * and day-by-day ledger balances for the active (or archived) budget cycle.
 */
export function calculatePeriodBudgetBreakdown({
  allExpenses = [],
  budgetConfig,
  budgetEntries = [],
  legacyMonthlyBudget = 0,
  legacyMonthlyBudgetCurrency,
  displayCurrency,
  exchangeRates,
  today = getTodayLocalDate(),
  locale = 'en-US',
  cycleOverride = null,
} = {}) {
  const isArchived = Boolean(cycleOverride);
  const activeCycleId = isArchived
    ? cycleOverride?.id || null
    : budgetConfig?.cycle_id || null;
  const startedAt = isArchived
    ? cycleOverride?.started_at || null
    : budgetConfig?.started_at || null;
  const closedAt = isArchived ? cycleOverride?.closed_at || null : null;

  const entryDates = (Array.isArray(budgetEntries) ? budgetEntries : [])
    .filter((e) => !e?.cycle_id || (activeCycleId && e.cycle_id === activeCycleId))
    .map((e) => e?.entry_date)
    .filter(Boolean);

  const period = isArchived
    ? {
        periodType: cycleOverride.period_type || 'ongoing',
        isOpenEnded: false,
        isArchived: true,
        startDate: cycleOverride.start_date,
        endDate: cycleOverride.end_date,
        totalDays: Math.max(
          1,
          diffLocalDays(cycleOverride.start_date, cycleOverride.end_date) + 1
        ),
        cycleId: activeCycleId,
        startedAt,
        closedAt,
        closedReason: cycleOverride.closed_reason || 'manual',
      }
    : {
        ...resolveActiveBudgetPeriod(budgetConfig, today, entryDates),
        isArchived: false,
        cycleId: activeCycleId,
        startedAt,
        closedAt: null,
      };

  const { startDate, endDate, totalDays, periodType, isOpenEnded = false } =
    period;

  const entriesInPeriod = filterBudgetEntriesForCycle(budgetEntries, {
    startDate,
    endDate,
    cycleId: activeCycleId,
    startedAt,
    closedAt,
  });

  // Backward compatibility: if no entries array exists yet, fall back to legacy single amount
  const hasStoredEntries =
    Array.isArray(budgetEntries) && budgetEntries.length > 0;
  const effectiveEntries =
    !isArchived && !hasStoredEntries && Number(legacyMonthlyBudget) > 0
      ? [
          {
            id: 'legacy-budget',
            amount: Number(legacyMonthlyBudget),
            currency: legacyMonthlyBudgetCurrency || displayCurrency,
            entry_date: startDate,
            note: '',
          },
        ]
      : entriesInPeriod;

  const entriesByDay = new Map();
  for (const entry of effectiveEntries) {
    const bucket = entriesByDay.get(entry.entry_date) || [];
    bucket.push(entry);
    entriesByDay.set(entry.entry_date, bucket);
  }

  const spentByDay = new Map();
  const spentCountByDay = new Map();
  let totalSpentCount = 0;

  const cycleExpenses = filterExpensesForCycle(allExpenses, {
    startDate,
    endDate,
    startedAt,
    closedAt,
  });

  for (const exp of cycleExpenses) {
    const dateStr = exp.expense_date;
    const converted = convertAmount(
      exp.amount,
      exp.currency,
      displayCurrency,
      exchangeRates
    );
    spentByDay.set(dateStr, (spentByDay.get(dateStr) || 0) + converted);
    spentCountByDay.set(dateStr, (spentCountByDay.get(dateStr) || 0) + 1);
    totalSpentCount += 1;
  }

  const shortFormatter = new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
  });

  const days = [];
  let runningBudget = 0;
  let runningSpent = 0;

  for (let i = 0; i < totalDays; i += 1) {
    const date = addDaysToLocalDate(startDate, i);
    const dayEntries = entriesByDay.get(date) || [];
    let addedBudget = 0;
    for (const entry of dayEntries) {
      addedBudget += convertAmount(
        entry.amount,
        entry.currency,
        displayCurrency,
        exchangeRates
      );
    }
    const spent = spentByDay.get(date) || 0;
    const spentCount = spentCountByDay.get(date) || 0;

    // Carry forward remaining balance from prior days before today's additions and spending.
    const openingBalance = runningBudget - runningSpent;
    const availableBudget = openingBalance + addedBudget;

    runningBudget += addedBudget;
    runningSpent += spent;

    const [yy, mm, dd] = date.split('-').map(Number);
    const dObj = yy && mm && dd ? new Date(yy, mm - 1, dd) : null;

    days.push({
      date,
      dayIndex: i + 1,
      shortLabel: dObj ? shortFormatter.format(dObj) : date,
      addedBudget,
      entriesAdded: dayEntries,
      openingBalance,
      availableBudget,
      cumulativeBudget: runningBudget,
      spent,
      spentCount,
      cumulativeSpent: runningSpent,
      remainingBalance: availableBudget - spent,
      isToday: date === today,
      isFuture: date > today,
    });
  }

  const weeks = [];
  for (let startIdx = 0; startIdx < days.length; startIdx += 7) {
    const slice = days.slice(startIdx, startIdx + 7);
    const firstDay = slice[0];
    const lastDay = slice[slice.length - 1];
    const addedBudget = slice.reduce((acc, d) => acc + d.addedBudget, 0);
    const spent = slice.reduce((acc, d) => acc + d.spent, 0);
    const spentCount = slice.reduce((acc, d) => acc + d.spentCount, 0);
    const openingBalance = firstDay.openingBalance;
    const availableBudget = openingBalance + addedBudget;
    const cumulativeBudget = lastDay.cumulativeBudget;
    const cumulativeSpent = lastDay.cumulativeSpent;
    const remainingBalance = availableBudget - spent;
    const percentUsed =
      availableBudget > 0
        ? (spent / availableBudget) * 100
        : remainingBalance < 0
          ? 100
          : 0;

    weeks.push({
      weekNumber: weeks.length + 1,
      startDate: firstDay.date,
      endDate: lastDay.date,
      rangeLabel: formatDateRangeLabel(firstDay.date, lastDay.date, locale),
      addedBudget,
      openingBalance,
      availableBudget,
      cumulativeBudget,
      spent,
      spentCount,
      cumulativeSpent,
      remainingBalance,
      percentUsed,
      clampedPercent: Math.max(0, Math.min(100, percentUsed)),
      isCurrentWeek: today >= firstDay.date && today <= lastDay.date,
      isFuture: firstDay.date > today,
    });
  }

  const totalBudget = runningBudget;
  const totalSpent = runningSpent;
  const hasBudget = totalBudget > 0;
  const isOverBudget = hasBudget && totalSpent > totalBudget;
  const isNearLimit =
    hasBudget && !isOverBudget && totalSpent / totalBudget >= 0.8;
  const remaining = Math.max(0, totalBudget - totalSpent);
  const overAmount = isOverBudget ? totalSpent - totalBudget : 0;
  const percentUsed = hasBudget ? (totalSpent / totalBudget) * 100 : 0;

  let daysRemaining = 0;
  if (!isArchived && !isOpenEnded && today <= endDate) {
    const effectiveStart = today >= startDate ? today : startDate;
    daysRemaining = Math.max(1, diffLocalDays(effectiveStart, endDate) + 1);
  }
  const dailyAllowance =
    !isArchived && !isOpenEnded && remaining > 0 && daysRemaining > 0
      ? remaining / daysRemaining
      : 0;

  const daysElapsed = isArchived
    ? totalDays
    : today >= startDate
      ? Math.max(1, diffLocalDays(startDate, today) + 1)
      : 0;
  const avgDailySpend =
    daysElapsed > 0 && totalSpent > 0 ? totalSpent / daysElapsed : 0;
  const estimatedDaysLeft =
    !isArchived && isOpenEnded && avgDailySpend > 0 && remaining > 0
      ? Math.floor(remaining / avgDailySpend)
      : null;
  const estimatedRunOutDate =
    estimatedDaysLeft !== null
      ? addDaysToLocalDate(today, estimatedDaysLeft)
      : null;

  return {
    period,
    periodType,
    isOpenEnded,
    isArchived,
    closedReason: period.closedReason || null,
    totalDays,
    rangeLabel: formatDateRangeLabel(startDate, endDate, locale),
    entriesInPeriod: effectiveEntries,
    hasBudget,
    totalBudget,
    totalSpent,
    totalSpentCount,
    remaining,
    overAmount,
    percentUsed,
    clampedPercent: Math.max(0, Math.min(100, percentUsed)),
    isOverBudget,
    isNearLimit,
    daysRemaining,
    dailyAllowance,
    daysElapsed,
    avgDailySpend,
    estimatedDaysLeft,
    estimatedRunOutDate,
    weeks,
    days,
  };
}

/**
 * Builds newest-first history of explicitly archived cycles plus prior monthly/weekly
 * cycles that had recorded budget entries.
 */
export function buildBudgetCycleHistory({
  allExpenses = [],
  budgetConfig,
  budgetEntries = [],
  displayCurrency,
  exchangeRates,
  today = getTodayLocalDate(),
  locale = 'en-US',
} = {}) {
  const archivedList = Array.isArray(budgetConfig?.history)
    ? budgetConfig.history
    : [];
  const entries = Array.isArray(budgetEntries) ? budgetEntries : [];
  const activePeriod = resolveActiveBudgetPeriod(budgetConfig, today);
  const currentMonth = today.slice(0, 7);

  const cycleDescriptors = archivedList.map((item) => ({
    ...item,
    isAutoDerived: false,
  }));

  const seenRanges = new Set(
    cycleDescriptors.map((c) => `${c.start_date}..${c.end_date}`)
  );

  // Auto-discover prior monthly cycles when currently on monthly (or for untagged pre-active entries)
  const periodType = budgetConfig?.period_type || 'monthly';
  if (periodType === 'monthly') {
    const monthsWithEntries = new Set();
    for (const entry of entries) {
      if (entry?.cycle_id || !entry?.entry_date) continue;
      const ym = entry.entry_date.slice(0, 7);
      if (ym < currentMonth) {
        monthsWithEntries.add(ym);
      }
    }
    for (const ym of monthsWithEntries) {
      const [y, m] = ym.split('-').map(Number);
      const lastDay = y && m ? new Date(y, m, 0).getDate() : 30;
      const startDate = `${ym}-01`;
      const endDate = `${ym}-${String(lastDay).padStart(2, '0')}`;
      const rangeKey = `${startDate}..${endDate}`;
      if (seenRanges.has(rangeKey)) continue;
      seenRanges.add(rangeKey);
      cycleDescriptors.push({
        id: `auto-month-${ym}`,
        period_type: 'monthly',
        start_date: startDate,
        end_date: endDate,
        closed_reason: 'auto',
        isAutoDerived: true,
      });
    }
  } else if (periodType === 'weekly' && budgetConfig?.start_date) {
    const anchor = budgetConfig.start_date;
    const seenWeeks = new Set();
    for (const entry of entries) {
      if (entry?.cycle_id || !entry?.entry_date) continue;
      if (entry.entry_date < anchor || entry.entry_date >= activePeriod.startDate) {
        continue;
      }
      const idx = Math.floor(diffLocalDays(anchor, entry.entry_date) / 7);
      const startDate = addDaysToLocalDate(anchor, idx * 7);
      const endDate = addDaysToLocalDate(startDate, 6);
      const rangeKey = `${startDate}..${endDate}`;
      if (seenRanges.has(rangeKey) || seenWeeks.has(rangeKey)) continue;
      seenWeeks.add(rangeKey);
      cycleDescriptors.push({
        id: `auto-week-${startDate}`,
        period_type: 'weekly',
        start_date: startDate,
        end_date: endDate,
        closed_reason: 'auto',
        isAutoDerived: true,
      });
    }
  }

  const summaries = cycleDescriptors.map((cycle) => {
    const breakdown = calculatePeriodBudgetBreakdown({
      allExpenses,
      budgetConfig,
      budgetEntries: entries,
      displayCurrency,
      exchangeRates,
      today,
      locale,
      cycleOverride: cycle,
    });
    return {
      id: cycle.id,
      periodType: cycle.period_type || 'ongoing',
      startDate: cycle.start_date,
      endDate: cycle.end_date,
      startedAt: cycle.started_at || null,
      closedAt: cycle.closed_at || null,
      closedReason: cycle.closed_reason || 'manual',
      label: cycle.label || '',
      isAutoDerived: Boolean(cycle.isAutoDerived),
      breakdown,
    };
  });

  return summaries.sort((a, b) => {
    const endCmp = b.endDate.localeCompare(a.endDate);
    if (endCmp !== 0) return endCmp;
    return String(b.closedAt || '').localeCompare(String(a.closedAt || ''));
  });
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

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Serializes expenses (including Savings deposits/withdrawals) and optional
 * Income, Budget, and Gold Vault ledger rows to RFC 4180 CSV with UTF-8 BOM.
 */
export function buildExpensesCSV(
  expenses,
  displayCurrency,
  exchangeRates,
  savingsGoals = [],
  options = {}
) {
  const goalNames = new Map(savingsGoals.map((g) => [g.id, g.name]));
  const incomes = Array.isArray(options?.incomes) ? options.incomes : [];
  const budgetEntries = Array.isArray(options?.budgetEntries)
    ? options.budgetEntries
    : [];
  const goldTransactions = Array.isArray(options?.goldTransactions)
    ? options.goldTransactions
    : [];
  const includeExtendedColumns =
    Boolean(options?.includeExtendedColumns) ||
    incomes.length > 0 ||
    budgetEntries.length > 0 ||
    goldTransactions.length > 0;

  const baseHeaders = [
    'id',
    'date',
    'category',
    'entry_type',
    'savings_goal',
    'savings_source',
    'original_amount',
    'original_currency',
    'converted_amount',
    'display_currency',
    'note',
    'created_at',
  ];
  const extendedHeaders = [
    'income_source',
    'saved_amount',
    'spending_amount',
    'gold_weight_yway',
    'gold_purity',
    'gold_making_fee',
    'gold_funding_source',
  ];
  const headers = includeExtendedColumns
    ? [...baseHeaders, ...extendedHeaders]
    : baseHeaders;

  const ledgerEntries = [];

  for (const exp of expenses) {
    const converted = convertAmount(
      exp.amount,
      exp.currency,
      displayCurrency,
      exchangeRates
    );
    const entryType = isSavingsEntry(exp)
      ? exp.savings_type === 'withdrawal'
        ? 'withdrawal'
        : 'deposit'
      : 'expense';
    const signedConverted =
      entryType === 'withdrawal' ? -converted : converted;
    const goalName = exp.savings_goal_id
      ? goalNames.get(exp.savings_goal_id) || ''
      : '';
    const savingsSource = isSavingsEntry(exp) ? getSavingsSource(exp) : '';

    const cells = [
      exp.id,
      exp.expense_date,
      exp.category,
      entryType,
      goalName,
      savingsSource,
      Number(exp.amount),
      exp.currency,
      Number(signedConverted.toFixed(4)),
      displayCurrency,
      exp.note || '',
      exp.created_at || '',
    ];
    if (includeExtendedColumns) {
      cells.push('', '', '', '', '', '', '');
    }
    ledgerEntries.push({
      date: exp.expense_date || '',
      createdAt: exp.created_at || '',
      cells,
    });
  }

  for (const inc of incomes) {
    const converted = convertAmount(
      inc.amount,
      inc.currency,
      displayCurrency,
      exchangeRates
    );
    const goalName = inc.savings_goal_id
      ? goalNames.get(inc.savings_goal_id) || ''
      : '';
    ledgerEntries.push({
      date: inc.income_date || '',
      createdAt: inc.created_at || '',
      cells: [
        inc.id,
        inc.income_date,
        'Income',
        'income',
        goalName,
        inc.savings_source || 'extra',
        Number(inc.amount),
        inc.currency,
        Number(converted.toFixed(4)),
        displayCurrency,
        inc.note || '',
        inc.created_at || '',
        inc.source || '',
        Number(inc.saved_amount || 0),
        Number(inc.spending_amount || 0),
        '',
        '',
        '',
        '',
      ],
    });
  }

  for (const entry of budgetEntries) {
    const entryId = String(entry?.id || '');
    const converted = convertAmount(
      entry.amount,
      entry.currency,
      displayCurrency,
      exchangeRates
    );
    ledgerEntries.push({
      date: entry.entry_date || '',
      createdAt: entry.created_at || '',
      cells: [
        entryId,
        entry.entry_date,
        'Budget',
        'budget_topup',
        '',
        '',
        Number(entry.amount),
        entry.currency || displayCurrency,
        Number(converted.toFixed(4)),
        displayCurrency,
        entry.note || '',
        entry.created_at || '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
      ],
    });
  }

  for (const tx of goldTransactions) {
    const converted = convertAmount(
      tx.total_amount,
      tx.currency,
      displayCurrency,
      exchangeRates
    );
    const entryType = tx.tx_type === 'sell' ? 'gold_sell' : 'gold_buy';
    const goalName = tx.savings_goal_id
      ? goalNames.get(tx.savings_goal_id) || ''
      : '';
    ledgerEntries.push({
      date: tx.tx_date || '',
      createdAt: tx.created_at || '',
      cells: [
        tx.id,
        tx.tx_date,
        'Gold',
        entryType,
        goalName,
        '',
        Number(tx.total_amount || 0),
        tx.currency,
        Number(converted.toFixed(4)),
        displayCurrency,
        tx.note || '',
        tx.created_at || '',
        '',
        '',
        '',
        Number(tx.weight_yway || 0),
        tx.purity || '',
        Number(tx.making_fee || 0),
        tx.funding_source || '',
      ],
    });
  }

  if (includeExtendedColumns) {
    ledgerEntries.sort((a, b) => {
      const dateCmp = String(b.date).localeCompare(String(a.date));
      if (dateCmp !== 0) return dateCmp;
      return String(b.createdAt).localeCompare(String(a.createdAt));
    });
  }

  const rows = ledgerEntries.map((entry) =>
    entry.cells.map(escapeCsvCell).join(',')
  );

  return '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
}

/**
 * Serializes full workspace data (expenses, savings, incomes, savings goals,
 * gold vault transactions, exchange rates, and settings) to formatted JSON.
 */
export function buildExpensesJSON(
  expenses,
  displayCurrency,
  exchangeRates,
  savingsGoals = [],
  incomes = [],
  options = {}
) {
  const goalNames = new Map(savingsGoals.map((g) => [g.id, g.name]));
  const goldTransactions = Array.isArray(options?.goldTransactions)
    ? options.goldTransactions
    : [];
  const settings = options?.settings || null;
  const includeFullBackup = Boolean(options?.includeFullBackup);

  const payload = {
    backup_version: 2,
    exported_at: new Date().toISOString(),
    display_currency: displayCurrency,
    exchange_rates: exchangeRates,
    count: expenses.length,
    expenses: expenses.map((exp) => {
      const converted = convertAmount(
        exp.amount,
        exp.currency,
        displayCurrency,
        exchangeRates
      );
      const entryType = isSavingsEntry(exp)
        ? exp.savings_type === 'withdrawal'
          ? 'withdrawal'
          : 'deposit'
        : 'expense';
      const signedConverted =
        entryType === 'withdrawal' ? -converted : converted;

      return {
        id: exp.id,
        date: exp.expense_date,
        category: exp.category,
        entry_type: entryType,
        savings_goal_id: exp.savings_goal_id || null,
        savings_goal_name: exp.savings_goal_id
          ? goalNames.get(exp.savings_goal_id) || null
          : null,
        savings_source: isSavingsEntry(exp) ? getSavingsSource(exp) : null,
        original_amount: Number(exp.amount),
        original_currency: exp.currency,
        converted_amount: Number(signedConverted.toFixed(4)),
        display_currency: displayCurrency,
        note: exp.note || '',
        created_at: exp.created_at || null,
      };
    }),
  };

  if (includeFullBackup || (Array.isArray(incomes) && incomes.length > 0)) {
    payload.incomes_count = incomes.length;
    payload.incomes = incomes.map((inc) => ({
      id: inc.id,
      date: inc.income_date,
      source: inc.source,
      original_amount: Number(inc.amount),
      original_currency: inc.currency,
      converted_amount: Number(
        convertAmount(
          inc.amount,
          inc.currency,
          displayCurrency,
          exchangeRates
        ).toFixed(4)
      ),
      saved_amount: Number(inc.saved_amount || 0),
      spending_amount: Number(inc.spending_amount || 0),
      savings_source: inc.savings_source || 'extra',
      savings_goal_id: inc.savings_goal_id || null,
      savings_goal_name: inc.savings_goal_id
        ? goalNames.get(inc.savings_goal_id) || null
        : null,
      linked_savings_expense_id: inc.linked_savings_expense_id || null,
      linked_budget_entry_id: inc.linked_budget_entry_id || null,
      display_currency: displayCurrency,
      note: inc.note || '',
      created_at: inc.created_at || null,
    }));
  }

  if (
    includeFullBackup ||
    (Array.isArray(savingsGoals) && savingsGoals.length > 0)
  ) {
    payload.savings_goals_count = savingsGoals.length;
    payload.savings_goals = savingsGoals.map((goal) => ({
      id: goal.id,
      name: goal.name,
      target_amount: Number(goal.target_amount),
      currency: goal.currency,
      color: goal.color || SAVINGS_GOAL_COLORS[0],
      created_at: goal.created_at || null,
    }));
  }

  if (includeFullBackup || goldTransactions.length > 0) {
    payload.gold_transactions_count = goldTransactions.length;
    payload.gold_transactions = goldTransactions.map((tx) => ({
      id: tx.id,
      tx_type: tx.tx_type === 'sell' ? 'sell' : 'buy',
      weight_yway: Number(tx.weight_yway || 0),
      purity: tx.purity || DEFAULT_GOLD_PURITY,
      total_amount: Number(tx.total_amount || 0),
      making_fee: Number(tx.making_fee || 0),
      currency: tx.currency,
      funding_source: tx.funding_source,
      savings_goal_id: tx.savings_goal_id || null,
      savings_goal_name: tx.savings_goal_id
        ? goalNames.get(tx.savings_goal_id) || null
        : null,
      linked_expense_id: tx.linked_expense_id || null,
      linked_income_id: tx.linked_income_id || null,
      tx_date: tx.tx_date,
      note: tx.note || '',
      created_at: tx.created_at || null,
    }));
  }

  if (settings && typeof settings === 'object') {
    payload.settings = {
      display_currency: settings.display_currency || displayCurrency,
      exchange_rates: settings.exchange_rates || exchangeRates,
      monthly_savings_goal: Number(settings.monthly_savings_goal ?? 0),
      monthly_savings_goal_currency:
        settings.monthly_savings_goal_currency || displayCurrency,
      monthly_spending_budget: Number(settings.monthly_spending_budget ?? 0),
      monthly_spending_budget_currency:
        settings.monthly_spending_budget_currency || displayCurrency,
      spending_budget_config: settings.spending_budget_config || null,
      spending_budget_entries: Array.isArray(settings.spending_budget_entries)
        ? settings.spending_budget_entries
        : [],
      custom_categories: Array.isArray(settings.custom_categories)
        ? settings.custom_categories
        : [],
      gold_settings: normalizeGoldSettings(settings.gold_settings),
    };
  }

  return JSON.stringify(payload, null, 2);
}

/**
 * Computes summary metrics for received income & allocations in the active display currency.
 */
export function calculateIncomeStats(
  incomes = [],
  displayCurrency,
  exchangeRates,
  currentMonth = getCurrentYearMonth()
) {
  let allTimeReceived = 0;
  let allTimeSavedSplit = 0;
  let allTimeSpendingSplit = 0;
  let allTimeCount = 0;

  let thisMonthReceived = 0;
  let thisMonthSavedSplit = 0;
  let thisMonthSpendingSplit = 0;
  let thisMonthCount = 0;

  for (const inc of incomes) {
    if (!inc) continue;
    const totalConverted = convertAmount(
      inc.amount,
      inc.currency,
      displayCurrency,
      exchangeRates
    );
    const savedConverted = convertAmount(
      inc.saved_amount || 0,
      inc.currency,
      displayCurrency,
      exchangeRates
    );
    const spendingConverted = convertAmount(
      inc.spending_amount || 0,
      inc.currency,
      displayCurrency,
      exchangeRates
    );

    allTimeReceived += totalConverted;
    allTimeSavedSplit += savedConverted;
    allTimeSpendingSplit += spendingConverted;
    allTimeCount += 1;

    if (inc.income_date && inc.income_date.startsWith(currentMonth)) {
      thisMonthReceived += totalConverted;
      thisMonthSavedSplit += savedConverted;
      thisMonthSpendingSplit += spendingConverted;
      thisMonthCount += 1;
    }
  }

  return {
    allTimeReceived,
    allTimeSavedSplit,
    allTimeSpendingSplit,
    allTimeUnallocated: Math.max(
      0,
      allTimeReceived - allTimeSavedSplit - allTimeSpendingSplit
    ),
    allTimeCount,
    thisMonthReceived,
    thisMonthSavedSplit,
    thisMonthSpendingSplit,
    thisMonthUnallocated: Math.max(
      0,
      thisMonthReceived - thisMonthSavedSplit - thisMonthSpendingSplit
    ),
    thisMonthCount,
  };
}

/**
 * Filters income records by month ('ALL' or 'YYYY-MM') and note/source search.
 */
export function filterIncomes(incomes = [], { month = 'ALL', search = '' } = {}) {
  const q = search.trim().toLowerCase();
  return incomes.filter((inc) => {
    if (month && month !== 'ALL') {
      if (!inc?.income_date || !inc.income_date.startsWith(month)) {
        return false;
      }
    }
    if (q) {
      const sourceText = String(inc?.source || '').toLowerCase();
      const noteText = String(inc?.note || '').toLowerCase();
      if (!sourceText.includes(q) && !noteText.includes(q)) {
        return false;
      }
    }
    return true;
  });
}

/**
 * Reconciles income split metadata (savings goal, savings source, and saved amount)
 * against any linked Savings deposit in `expenses`, ensuring UI and edit modals reflect
 * edits made directly to the linked deposit.
 */
export function reconcileIncomesWithLinkedExpenses(incomes = [], expenses = []) {
  if (!Array.isArray(incomes) || incomes.length === 0) return incomes;
  if (!Array.isArray(expenses) || expenses.length === 0) return incomes;

  const expenseById = new Map(
    expenses.filter((exp) => exp?.id).map((exp) => [exp.id, exp])
  );
  let changed = false;

  const next = incomes.map((inc) => {
    const linkedId = inc?.linked_savings_expense_id;
    if (!linkedId) return inc;
    const linkedExp = expenseById.get(linkedId);
    if (
      !linkedExp ||
      linkedExp.category !== 'Savings' ||
      linkedExp.savings_type === 'withdrawal'
    ) {
      return inc;
    }

    const nextGoalId = linkedExp.savings_goal_id || null;
    const nextSource =
      linkedExp.savings_source === 'monthly' ? 'monthly' : 'extra';
    const linkedAmt = Number(linkedExp.amount || 0);
    const spendingAmt = Number(inc.spending_amount || 0);
    const totalAmt = Number(inc.amount || 0);
    const currentSavedAmt = Number(inc.saved_amount || 0);
    const nextSavedAmt =
      linkedExp.currency === inc.currency &&
      Number.isFinite(linkedAmt) &&
      linkedAmt > 0 &&
      linkedAmt + spendingAmt <= totalAmt + 0.0001
        ? Number(linkedAmt.toFixed(4))
        : currentSavedAmt;

    if (
      (inc.savings_goal_id || null) === nextGoalId &&
      inc.savings_source === nextSource &&
      currentSavedAmt === nextSavedAmt
    ) {
      return inc;
    }

    changed = true;
    return {
      ...inc,
      savings_goal_id: nextGoalId,
      savings_source: nextSource,
      saved_amount: nextSavedAmt,
    };
  });

  return changed ? next : incomes;
}

/**
 * Triggers a browser download for CSV/JSON backups.
 */
export function triggerFileDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Parses RFC 4180 CSV text (including quoted fields, escaped quotes, and UTF-8 BOM)
 * into a 2D array of string cells.
 */
export function parseCsvRows(rawText) {
  const text = String(rawText ?? '').replace(/^\uFEFF/, '');
  const rows = [];
  let currentRow = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentCell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentCell);
      currentCell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(currentCell);
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else if (ch === '\n') {
      currentRow.push(currentCell);
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    rows.push(currentRow);
  }

  return rows.filter((row) => row.some((cell) => cell.trim() !== ''));
}

function normalizeImportedDate(rawDate) {
  const trimmed = String(rawDate ?? '').trim();
  if (!trimmed) return null;
  const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const year = isoMatch[1];
    const month = isoMatch[2].padStart(2, '0');
    const day = isoMatch[3].padStart(2, '0');
    const mNum = Number(month);
    const dNum = Number(day);
    if (mNum >= 1 && mNum <= 12 && dNum >= 1 && dNum <= 31) {
      return `${year}-${month}-${day}`;
    }
  }
  return null;
}

function parseImportedAmount(rawAmount) {
  if (typeof rawAmount === 'number') {
    return Number.isFinite(rawAmount) ? rawAmount : NaN;
  }
  const cleaned = String(rawAmount ?? '')
    .trim()
    .replace(/,/g, '')
    .replace(/^[^0-9.-]+/, '');
  if (!cleaned) return NaN;
  return Number(cleaned);
}

function normalizeImportedCurrency(rawCurrency, fallbackCurrency) {
  const upper = String(rawCurrency ?? '').trim().toUpperCase();
  if (CURRENCY_CODES.includes(upper)) return upper;
  return CURRENCY_CODES.includes(fallbackCurrency) ? fallbackCurrency : 'USD';
}

function resolveImportedGoalId(
  rawGoalId,
  rawGoalName,
  goalsById,
  goalsByLowerName
) {
  if (rawGoalId && goalsById.has(rawGoalId)) {
    return rawGoalId;
  }
  const goalNameKey = String(rawGoalName ?? '').trim().toLowerCase();
  if (goalNameKey && goalsByLowerName.has(goalNameKey)) {
    return goalsByLowerName.get(goalNameKey);
  }
  return null;
}

function buildExpenseFingerprint(exp) {
  const category = String(exp?.category ?? '').trim().toLowerCase();
  const isSavings = category === 'savings';
  const savingsType =
    isSavings && exp?.savings_type === 'withdrawal' ? 'withdrawal' : 'deposit';
  return [
    exp?.expense_date || '',
    category,
    Number(exp?.amount || 0).toFixed(4),
    exp?.currency || '',
    isSavings ? savingsType : 'expense',
    String(exp?.note ?? '').trim().toLowerCase(),
  ].join('|');
}

function buildIncomeFingerprint(inc) {
  return [
    inc?.income_date || '',
    String(inc?.source ?? '').trim().toLowerCase(),
    Number(inc?.amount || 0).toFixed(4),
    inc?.currency || '',
    String(inc?.note ?? '').trim().toLowerCase(),
  ].join('|');
}

function buildGoldFingerprint(tx) {
  return [
    tx?.tx_date || '',
    tx?.tx_type === 'sell' ? 'sell' : 'buy',
    Number(tx?.weight_yway || 0).toFixed(4),
    String(tx?.purity || '').trim().toLowerCase(),
    Number(tx?.total_amount || 0).toFixed(4),
    tx?.currency || '',
    String(tx?.note || '').trim().toLowerCase(),
  ].join('|');
}

function buildBudgetFingerprint(entry) {
  return [
    entry?.entry_date || '',
    Number(entry?.amount || 0).toFixed(4),
    entry?.currency || '',
    String(entry?.note || '').trim().toLowerCase(),
  ].join('|');
}

function normalizeImportedExpenseCandidate(
  raw,
  { defaultCurrency, goalsById, goalsByLowerName }
) {
  const expense_date = normalizeImportedDate(
    raw?.expense_date ?? raw?.date ?? raw?.transaction_date
  );
  if (!expense_date) {
    return { error: 'Invalid or missing date (expected YYYY-MM-DD).' };
  }

  const rawAmount = parseImportedAmount(
    raw?.original_amount ?? raw?.amount ?? raw?.value
  );
  if (!Number.isFinite(rawAmount) || rawAmount === 0) {
    return { error: 'Amount must be a non-zero number.' };
  }

  const category = String(raw?.category ?? '').trim().slice(0, 40) || 'Other';
  const isSavings = category.toLowerCase() === 'savings';
  const normalizedCategory = isSavings ? 'Savings' : category;
  const rawEntryType = String(
    raw?.entry_type ?? raw?.savings_type ?? raw?.type ?? ''
  )
    .trim()
    .toLowerCase();

  if (rawAmount < 0 && !isSavings) {
    return { error: 'Expense amount must be positive.' };
  }

  const amount = Number(Math.abs(rawAmount).toFixed(4));
  const currency = normalizeImportedCurrency(
    raw?.original_currency ?? raw?.currency,
    defaultCurrency
  );
  const note = String(raw?.note ?? raw?.description ?? raw?.memo ?? '')
    .trim()
    .slice(0, 500);

  const savings_type =
    normalizedCategory === 'Savings' &&
    (rawEntryType === 'withdrawal' || rawAmount < 0)
      ? 'withdrawal'
      : 'deposit';
  const savings_source =
    normalizedCategory === 'Savings' &&
    String(raw?.savings_source ?? '').trim().toLowerCase() === 'extra'
      ? 'extra'
      : 'monthly';
  const savings_goal_id =
    normalizedCategory === 'Savings'
      ? resolveImportedGoalId(
          raw?.savings_goal_id,
          raw?.savings_goal_name ?? raw?.savings_goal ?? raw?.goal,
          goalsById,
          goalsByLowerName
        )
      : null;

  const savings_goal_name =
    normalizedCategory === 'Savings'
      ? String(
          raw?.savings_goal_name ?? raw?.savings_goal ?? raw?.goal ?? ''
        ).trim() || null
      : null;

  return {
    record: {
      sourceId: raw?.id ? String(raw.id) : null,
      amount,
      currency,
      category: normalizedCategory,
      expense_date,
      note,
      savings_goal_id,
      savings_goal_name,
      savings_type,
      savings_source,
      created_at: raw?.created_at || null,
    },
  };
}

function normalizeImportedIncomeCandidate(
  raw,
  { defaultCurrency, goalsById, goalsByLowerName }
) {
  const income_date = normalizeImportedDate(raw?.income_date ?? raw?.date);
  if (!income_date) {
    return { error: 'Invalid or missing income date.' };
  }
  const amount = parseImportedAmount(raw?.original_amount ?? raw?.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: 'Income amount must be positive.' };
  }
  const source = String(raw?.income_source ?? raw?.source ?? '')
    .trim()
    .slice(0, 60);
  if (!source) {
    return { error: 'Income source is required.' };
  }
  const currency = normalizeImportedCurrency(
    raw?.original_currency ?? raw?.currency,
    defaultCurrency
  );
  const roundedAmount = Number(amount.toFixed(4));
  const rawSaved = Math.max(0, Number(raw?.saved_amount ?? 0) || 0);
  const rawSpending = Math.max(0, Number(raw?.spending_amount ?? 0) || 0);
  const validSplit = rawSaved + rawSpending <= roundedAmount + 0.0001;
  const saved_amount = validSplit ? Number(rawSaved.toFixed(4)) : 0;
  const spending_amount = validSplit ? Number(rawSpending.toFixed(4)) : 0;
  const savings_source =
    String(raw?.savings_source ?? '').trim().toLowerCase() === 'monthly'
      ? 'monthly'
      : 'extra';
  const savings_goal_name =
    saved_amount > 0
      ? String(raw?.savings_goal_name ?? raw?.savings_goal ?? '').trim() || null
      : null;
  const savings_goal_id =
    saved_amount > 0
      ? resolveImportedGoalId(
          raw?.savings_goal_id,
          savings_goal_name,
          goalsById,
          goalsByLowerName
        )
      : null;

  return {
    record: {
      sourceId: raw?.id ? String(raw.id) : null,
      amount: roundedAmount,
      currency,
      source,
      income_date,
      note: String(raw?.note ?? '').trim().slice(0, 500),
      saved_amount,
      spending_amount,
      savings_source,
      savings_goal_id,
      savings_goal_name,
      linked_savings_expense_id: raw?.linked_savings_expense_id || null,
      linked_budget_entry_id: raw?.linked_budget_entry_id || null,
      created_at: raw?.created_at || null,
    },
  };
}

function normalizeImportedGoalCandidate(raw, { defaultCurrency }) {
  const name = String(raw?.name ?? '').trim().slice(0, 80);
  if (!name) {
    return { error: 'Savings goal name is required.' };
  }
  const target_amount = parseImportedAmount(raw?.target_amount);
  if (!Number.isFinite(target_amount) || target_amount <= 0) {
    return { error: 'Savings goal target amount must be positive.' };
  }
  const currency = normalizeImportedCurrency(raw?.currency, defaultCurrency);
  const color = SAVINGS_GOAL_COLORS.includes(raw?.color)
    ? raw.color
    : SAVINGS_GOAL_COLORS[0];

  return {
    record: {
      sourceId: raw?.id ? String(raw.id) : null,
      name,
      target_amount: Number(target_amount.toFixed(4)),
      currency,
      color,
      created_at: raw?.created_at || null,
    },
  };
}

function normalizeImportedGoldCandidate(
  raw,
  { defaultCurrency, goalsById, goalsByLowerName }
) {
  const rawEntryType = String(raw?.entry_type ?? '').trim().toLowerCase();
  const tx_type =
    raw?.tx_type === 'sell' || rawEntryType === 'gold_sell' ? 'sell' : 'buy';
  const weight_yway = parseImportedAmount(
    raw?.weight_yway ?? raw?.gold_weight_yway
  );
  if (!Number.isFinite(weight_yway) || weight_yway <= 0) {
    return { error: 'Gold weight must be greater than 0.' };
  }
  const tx_date = normalizeImportedDate(raw?.tx_date ?? raw?.date);
  if (!tx_date) {
    return { error: 'Invalid or missing gold transaction date.' };
  }
  const purity =
    String(raw?.purity ?? raw?.gold_purity ?? DEFAULT_GOLD_PURITY)
      .trim()
      .slice(0, 40) || DEFAULT_GOLD_PURITY;
  const totalAmountRaw = parseImportedAmount(
    raw?.total_amount ?? raw?.original_amount ?? 0
  );
  const total_amount =
    Number.isFinite(totalAmountRaw) && totalAmountRaw >= 0
      ? Number(totalAmountRaw.toFixed(4))
      : 0;
  const makingFeeRaw = parseImportedAmount(
    raw?.making_fee ?? raw?.gold_making_fee ?? 0
  );
  const making_fee =
    Number.isFinite(makingFeeRaw) && makingFeeRaw >= 0
      ? Number(makingFeeRaw.toFixed(4))
      : 0;
  const currency = normalizeImportedCurrency(
    raw?.currency ?? raw?.original_currency,
    defaultCurrency || 'MMK'
  );
  const allowedSources =
    tx_type === 'sell' ? GOLD_SELL_DESTINATIONS : GOLD_BUY_FUNDING_SOURCES;
  const rawSource = String(
    raw?.funding_source ?? raw?.gold_funding_source ?? ''
  ).trim();
  const funding_source = allowedSources.includes(rawSource)
    ? rawSource
    : tx_type === 'sell'
      ? 'gold_only'
      : 'monthly_savings';
  const savings_goal_name =
    String(raw?.savings_goal_name ?? raw?.savings_goal ?? '').trim() || null;
  const savings_goal_id =
    funding_source === 'transfer_pot' || funding_source === 'deposit_pot'
      ? resolveImportedGoalId(
          raw?.savings_goal_id,
          savings_goal_name,
          goalsById,
          goalsByLowerName
        )
      : null;

  return {
    record: {
      sourceId: raw?.id ? String(raw.id) : null,
      tx_type,
      weight_yway: Number(weight_yway.toFixed(4)),
      purity,
      total_amount,
      making_fee,
      currency,
      funding_source,
      savings_goal_id,
      savings_goal_name,
      linked_expense_id: raw?.linked_expense_id || null,
      linked_income_id: raw?.linked_income_id || null,
      tx_date,
      note: String(raw?.note ?? '').trim().slice(0, 500),
      created_at: raw?.created_at || null,
    },
  };
}

function normalizeImportedBudgetEntryCandidate(raw, { defaultCurrency }) {
  const entry_date = normalizeImportedDate(raw?.entry_date ?? raw?.date);
  if (!entry_date) {
    return { error: 'Invalid or missing budget entry date.' };
  }
  const amount = parseImportedAmount(raw?.original_amount ?? raw?.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: 'Budget amount must be positive.' };
  }
  const currency = normalizeImportedCurrency(
    raw?.original_currency ?? raw?.currency,
    defaultCurrency
  );
  return {
    record: {
      id: raw?.id ? String(raw.id) : null,
      amount: Number(amount.toFixed(4)),
      currency,
      entry_date,
      note: String(raw?.note ?? '').trim().slice(0, 200),
      created_at: raw?.created_at || null,
      cycle_id: raw?.cycle_id || null,
    },
  };
}

/**
 * Parses an exported JSON backup or CSV spreadsheet into validated workspace
 * candidates (expenses, savings, incomes, goals, gold transactions, budget entries,
 * and settings) and checks for duplicates against existing state.
 */
export function parseImportFileContent(
  text,
  {
    fileName = '',
    defaultCurrency = 'USD',
    savingsGoals = [],
    existingExpenses = [],
    existingIncomes = [],
    existingGoldTransactions = [],
    existingBudgetEntries = [],
  } = {}
) {
  const trimmed = String(text ?? '').replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    throw new Error('The selected file is empty.');
  }

  const lowerName = String(fileName || '').toLowerCase();
  const isJson =
    lowerName.endsWith('.json') ||
    (!lowerName.endsWith('.csv') &&
      (trimmed.startsWith('{') || trimmed.startsWith('[')));

  const parsedExpenses = [];
  const parsedIncomes = [];
  const parsedGoals = [];
  const parsedGoldTransactions = [];
  const parsedBudgetEntries = [];
  const invalidRows = [];
  let parsedSettings = null;

  const goalsById = new Map(savingsGoals.map((g) => [g.id, g.id]));
  const goalsByLowerName = new Map(
    savingsGoals
      .filter((g) => g?.name)
      .map((g) => [g.name.trim().toLowerCase(), g.id])
  );

  if (isJson) {
    let jsonData;
    try {
      jsonData = JSON.parse(trimmed);
    } catch {
      throw new Error('Invalid JSON file. Please choose a valid JSON backup.');
    }

    const hasMigrationSection =
      !Array.isArray(jsonData) &&
      jsonData &&
      typeof jsonData === 'object' &&
      (Array.isArray(jsonData.incomes) ||
        Array.isArray(jsonData.savings_goals) ||
        Array.isArray(jsonData.gold_transactions) ||
        (jsonData.settings && typeof jsonData.settings === 'object'));

    const rawExpenses = Array.isArray(jsonData)
      ? jsonData
      : Array.isArray(jsonData?.expenses)
        ? jsonData.expenses
        : hasMigrationSection
          ? []
          : null;

    if (!rawExpenses) {
      throw new Error(
        'JSON file must contain an "expenses" array or a list of expense records.'
      );
    }

    if (!Array.isArray(jsonData) && Array.isArray(jsonData?.savings_goals)) {
      jsonData.savings_goals.forEach((item, index) => {
        const res = normalizeImportedGoalCandidate(item, { defaultCurrency });
        if (res.error) {
          invalidRows.push({
            rowNumber: `goal #${index + 1}`,
            reason: res.error,
          });
        } else {
          parsedGoals.push(res.record);
          if (res.record.sourceId && !goalsById.has(res.record.sourceId)) {
            goalsById.set(res.record.sourceId, res.record.sourceId);
          }
          const lowerGoal = res.record.name.toLowerCase();
          if (!goalsByLowerName.has(lowerGoal)) {
            goalsByLowerName.set(
              lowerGoal,
              res.record.sourceId || res.record.name
            );
          }
        }
      });
    }

    rawExpenses.forEach((item, index) => {
      const res = normalizeImportedExpenseCandidate(item, {
        defaultCurrency,
        goalsById,
        goalsByLowerName,
      });
      if (res.error) {
        invalidRows.push({ rowNumber: index + 1, reason: res.error });
      } else {
        parsedExpenses.push(res.record);
      }
    });

    if (!Array.isArray(jsonData) && Array.isArray(jsonData?.incomes)) {
      jsonData.incomes.forEach((item, index) => {
        const res = normalizeImportedIncomeCandidate(item, {
          defaultCurrency,
          goalsById,
          goalsByLowerName,
        });
        if (res.error) {
          invalidRows.push({
            rowNumber: `income #${index + 1}`,
            reason: res.error,
          });
        } else {
          parsedIncomes.push(res.record);
        }
      });
    }

    if (
      !Array.isArray(jsonData) &&
      Array.isArray(jsonData?.gold_transactions)
    ) {
      jsonData.gold_transactions.forEach((item, index) => {
        const res = normalizeImportedGoldCandidate(item, {
          defaultCurrency,
          goalsById,
          goalsByLowerName,
        });
        if (res.error) {
          invalidRows.push({
            rowNumber: `gold #${index + 1}`,
            reason: res.error,
          });
        } else {
          parsedGoldTransactions.push(res.record);
        }
      });
    }

    if (
      !Array.isArray(jsonData) &&
      jsonData?.settings &&
      typeof jsonData.settings === 'object'
    ) {
      parsedSettings = {
        ...jsonData.settings,
        exchange_rates:
          jsonData.settings.exchange_rates || jsonData.exchange_rates || null,
        display_currency:
          jsonData.settings.display_currency || jsonData.display_currency || null,
      };
      if (Array.isArray(jsonData.settings.spending_budget_entries)) {
        jsonData.settings.spending_budget_entries.forEach((item, index) => {
          const res = normalizeImportedBudgetEntryCandidate(item, {
            defaultCurrency,
          });
          if (res.error) {
            invalidRows.push({
              rowNumber: `budget #${index + 1}`,
              reason: res.error,
            });
          } else {
            parsedBudgetEntries.push(res.record);
          }
        });
      }
    }
  } else {
    const rows = parseCsvRows(trimmed);
    if (rows.length < 2) {
      throw new Error(
        'CSV file must include a header row and at least one data row.'
      );
    }

    const headers = rows[0].map((h) =>
      String(h ?? '')
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, '_')
    );

    const hasDateCol = headers.some((h) =>
      ['date', 'expense_date', 'transaction_date'].includes(h)
    );
    const hasAmountCol = headers.some((h) =>
      ['original_amount', 'amount', 'value'].includes(h)
    );
    if (!hasDateCol || !hasAmountCol) {
      throw new Error(
        'CSV file must include "date" and "amount" (or "original_amount") columns.'
      );
    }

    for (let i = 1; i < rows.length; i += 1) {
      const row = rows[i];
      const obj = {};
      headers.forEach((header, colIdx) => {
        if (header) {
          obj[header] = row[colIdx] ?? '';
        }
      });

      const entryType = String(obj.entry_type ?? '').trim().toLowerCase();
      const catLower = String(obj.category ?? '').trim().toLowerCase();

      if (
        entryType === 'income' ||
        (catLower === 'income' && (obj.income_source || obj.source))
      ) {
        const res = normalizeImportedIncomeCandidate(obj, {
          defaultCurrency,
          goalsById,
          goalsByLowerName,
        });
        if (res.error) {
          invalidRows.push({ rowNumber: i + 1, reason: res.error });
        } else {
          parsedIncomes.push(res.record);
        }
      } else if (
        entryType === 'gold_buy' ||
        entryType === 'gold_sell' ||
        (catLower === 'gold' && (obj.gold_weight_yway || obj.weight_yway))
      ) {
        const res = normalizeImportedGoldCandidate(obj, {
          defaultCurrency,
          goalsById,
          goalsByLowerName,
        });
        if (res.error) {
          invalidRows.push({ rowNumber: i + 1, reason: res.error });
        } else {
          parsedGoldTransactions.push(res.record);
        }
      } else if (entryType === 'budget_topup' || catLower === 'budget') {
        const res = normalizeImportedBudgetEntryCandidate(obj, {
          defaultCurrency,
        });
        if (res.error) {
          invalidRows.push({ rowNumber: i + 1, reason: res.error });
        } else {
          parsedBudgetEntries.push(res.record);
        }
      } else {
        const res = normalizeImportedExpenseCandidate(obj, {
          defaultCurrency,
          goalsById,
          goalsByLowerName,
        });
        if (res.error) {
          invalidRows.push({ rowNumber: i + 1, reason: res.error });
        } else {
          parsedExpenses.push(res.record);
        }
      }
    }
  }

  const existingGoalIds = new Set(savingsGoals.map((g) => g?.id).filter(Boolean));
  const existingGoalNames = new Set(
    savingsGoals
      .map((g) => String(g?.name ?? '').trim().toLowerCase())
      .filter(Boolean)
  );
  const uniqueGoals = [];
  let duplicateGoalCount = 0;
  const seenImportGoalNames = new Set();

  for (const goal of parsedGoals) {
    const nameKey = goal.name.trim().toLowerCase();
    const isDuplicate =
      (goal.sourceId && existingGoalIds.has(goal.sourceId)) ||
      existingGoalNames.has(nameKey) ||
      seenImportGoalNames.has(nameKey);
    if (isDuplicate) {
      duplicateGoalCount += 1;
    } else {
      uniqueGoals.push(goal);
    }
    seenImportGoalNames.add(nameKey);
  }

  const existingExpIds = new Set(
    existingExpenses.map((e) => e?.id).filter(Boolean)
  );
  const existingExpFingerprints = new Set(
    existingExpenses.map((e) => buildExpenseFingerprint(e))
  );

  const uniqueExpenses = [];
  let duplicateExpenseCount = 0;
  const seenImportExpFp = new Set();

  for (const exp of parsedExpenses) {
    const fp = buildExpenseFingerprint(exp);
    const isDuplicate =
      (exp.sourceId && existingExpIds.has(exp.sourceId)) ||
      existingExpFingerprints.has(fp) ||
      seenImportExpFp.has(fp);

    if (isDuplicate) {
      duplicateExpenseCount += 1;
    } else {
      uniqueExpenses.push(exp);
    }
    seenImportExpFp.add(fp);
  }

  const existingIncIds = new Set(
    existingIncomes.map((i) => i?.id).filter(Boolean)
  );
  const existingIncFingerprints = new Set(
    existingIncomes.map((i) => buildIncomeFingerprint(i))
  );

  const uniqueIncomes = [];
  let duplicateIncomeCount = 0;
  const seenImportIncFp = new Set();

  for (const inc of parsedIncomes) {
    const fp = buildIncomeFingerprint(inc);
    const isDuplicate =
      (inc.sourceId && existingIncIds.has(inc.sourceId)) ||
      existingIncFingerprints.has(fp) ||
      seenImportIncFp.has(fp);

    if (isDuplicate) {
      duplicateIncomeCount += 1;
    } else {
      uniqueIncomes.push(inc);
    }
    seenImportIncFp.add(fp);
  }

  const existingGoldIds = new Set(
    existingGoldTransactions.map((g) => g?.id).filter(Boolean)
  );
  const existingGoldFingerprints = new Set(
    existingGoldTransactions.map((g) => buildGoldFingerprint(g))
  );

  const uniqueGoldTransactions = [];
  let duplicateGoldCount = 0;
  const seenImportGoldFp = new Set();

  for (const tx of parsedGoldTransactions) {
    const fp = buildGoldFingerprint(tx);
    const isDuplicate =
      (tx.sourceId && existingGoldIds.has(tx.sourceId)) ||
      existingGoldFingerprints.has(fp) ||
      seenImportGoldFp.has(fp);

    if (isDuplicate) {
      duplicateGoldCount += 1;
    } else {
      uniqueGoldTransactions.push(tx);
    }
    seenImportGoldFp.add(fp);
  }

  const existingBudgetIds = new Set(
    existingBudgetEntries.map((b) => b?.id).filter(Boolean)
  );
  const existingBudgetFingerprints = new Set(
    existingBudgetEntries.map((b) => buildBudgetFingerprint(b))
  );

  const uniqueBudgetEntries = [];
  let duplicateBudgetCount = 0;
  const seenImportBudgetFp = new Set();

  for (const entry of parsedBudgetEntries) {
    const fp = buildBudgetFingerprint(entry);
    const isDuplicate =
      (entry.id && existingBudgetIds.has(entry.id)) ||
      existingBudgetFingerprints.has(fp) ||
      seenImportBudgetFp.has(fp);

    if (isDuplicate) {
      duplicateBudgetCount += 1;
    } else {
      uniqueBudgetEntries.push(entry);
    }
    seenImportBudgetFp.add(fp);
  }

  return {
    format: isJson ? 'json' : 'csv',
    expenses: parsedExpenses,
    incomes: parsedIncomes,
    savingsGoals: parsedGoals,
    goldTransactions: parsedGoldTransactions,
    budgetEntries: parsedBudgetEntries,
    settings: parsedSettings,
    uniqueExpenses,
    uniqueIncomes,
    uniqueGoals,
    uniqueGoldTransactions,
    uniqueBudgetEntries,
    duplicateExpenseCount,
    duplicateIncomeCount,
    duplicateGoalCount,
    duplicateGoldCount,
    duplicateBudgetCount,
    invalidRows,
  };
}
