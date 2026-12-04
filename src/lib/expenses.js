import { getCategoryMeta, SPENDING_CATEGORIES } from './constants.js';
import { convertAmount } from './currency.js';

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
export function getAvailableMonths(expenses, currentMonth = getCurrentYearMonth()) {
  const months = new Set([currentMonth]);
  for (const exp of expenses) {
    if (exp?.expense_date && exp.expense_date.length >= 7) {
      months.add(exp.expense_date.slice(0, 7));
    }
  }
  return Array.from(months).sort((a, b) => b.localeCompare(a));
}

export function isSavingsEntry(expense) {
  return expense?.category === 'Savings';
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
  { month = 'ALL', date = 'ALL', category = 'ALL', search = '' } = {}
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
  customCategories = []
) {
  let allTimeSpentTotal = 0;
  let allTimeSpentCount = 0;
  let thisMonthSpentTotal = 0;
  let thisMonthSpentCount = 0;

  let allTimeNetSaved = 0;
  let allTimeSavingsCount = 0;
  let thisMonthNetSaved = 0;
  let thisMonthDeposits = 0;
  let thisMonthWithdrawals = 0;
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
      const signed = isWithdrawal ? -converted : converted;
      allTimeNetSaved += signed;
      allTimeSavingsCount += 1;

      if (isThisMonth) {
        thisMonthNetSaved += signed;
        thisMonthSavingsCount += 1;
        if (isWithdrawal) {
          thisMonthWithdrawals += converted;
        } else {
          thisMonthDeposits += converted;
        }
      }
    } else {
      allTimeSpentTotal += converted;
      allTimeSpentCount += 1;

      if (isThisMonth) {
        thisMonthSpentTotal += converted;
        thisMonthSpentCount += 1;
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

  return {
    filteredSpentTotal,
    filteredSpentCount,
    allTimeSpentTotal,
    allTimeSpentCount,
    thisMonthSpentTotal,
    thisMonthSpentCount,
    allTimeNetSaved,
    allTimeSavingsCount,
    filteredNetSaved,
    filteredSavingsCount,
    thisMonthNetSaved,
    thisMonthDeposits,
    thisMonthWithdrawals,
    thisMonthSavingsCount,
    thisMonthSavingsRate,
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
      if (exp.savings_type === 'withdrawal') {
        bucket.withdrawals += converted;
        bucket.saved -= converted;
      } else {
        bucket.deposits += converted;
        bucket.saved += converted;
      }
    } else {
      bucket.spent += converted;
    }
  }

  return Array.from(buckets.values()).sort((a, b) =>
    a.month.localeCompare(b.month)
  );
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
      };
      byDate.set(date, group);
      groups.push(group);
    }

    group.items.push(exp);
    const converted = convertAmount(
      exp.amount,
      exp.currency,
      displayCurrency,
      exchangeRates
    );

    if (isSavingsEntry(exp)) {
      group.savingsCount += 1;
      group.netSaved +=
        exp.savings_type === 'withdrawal' ? -converted : converted;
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
      transactionCount: 0,
    });
  }

  let unassignedNetSaved = 0;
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

    if (exp.savings_goal_id && goalTotals.has(exp.savings_goal_id)) {
      const bucket = goalTotals.get(exp.savings_goal_id);
      bucket.transactionCount += 1;
      if (isWithdrawal) {
        bucket.withdrawalsTotal += converted;
        bucket.netSaved -= converted;
      } else {
        bucket.depositsTotal += converted;
        bucket.netSaved += converted;
      }
    } else {
      unassignedCount += 1;
      unassignedNetSaved += isWithdrawal ? -converted : converted;
    }
  }

  const enrichedGoals = goals.map((goal) => {
    const totals = goalTotals.get(goal.id) || {
      depositsTotal: 0,
      withdrawalsTotal: 0,
      netSaved: 0,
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

    return {
      ...goal,
      ...totals,
      targetInDisplay,
      progressPercent: Math.max(0, rawPercent),
      remaining: Math.max(0, targetInDisplay - totals.netSaved),
    };
  });

  return {
    goals: enrichedGoals,
    unassignedNetSaved,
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
 * Serializes expenses to RFC 4180 CSV with UTF-8 BOM for clean spreadsheet compatibility
 * (including Burmese, Thai, and Chinese Unicode characters in notes).
 */
export function buildExpensesCSV(
  expenses,
  displayCurrency,
  exchangeRates,
  savingsGoals = []
) {
  const goalNames = new Map(savingsGoals.map((g) => [g.id, g.name]));
  const headers = [
    'id',
    'date',
    'category',
    'entry_type',
    'savings_goal',
    'original_amount',
    'original_currency',
    'converted_amount',
    'display_currency',
    'note',
    'created_at',
  ];

  const rows = expenses.map((exp) => {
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

    return [
      exp.id,
      exp.expense_date,
      exp.category,
      entryType,
      goalName,
      Number(exp.amount),
      exp.currency,
      Number(signedConverted.toFixed(4)),
      displayCurrency,
      exp.note || '',
      exp.created_at || '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
}

/**
 * Serializes expenses, savings goal references, and exchange rates to formatted JSON.
 */
export function buildExpensesJSON(
  expenses,
  displayCurrency,
  exchangeRates,
  savingsGoals = []
) {
  const goalNames = new Map(savingsGoals.map((g) => [g.id, g.name]));
  const payload = {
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
        original_amount: Number(exp.amount),
        original_currency: exp.currency,
        converted_amount: Number(signedConverted.toFixed(4)),
        display_currency: displayCurrency,
        note: exp.note || '',
        created_at: exp.created_at || null,
      };
    }),
  };

  return JSON.stringify(payload, null, 2);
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
