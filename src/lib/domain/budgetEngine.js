import { convertAmount } from '../currency.js';
import {
  addDaysToLocalDate,
  diffLocalDays,
  formatDateRangeLabel,
  getTodayLocalDate,
} from './dateUtils.js';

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
    if (exp?.category === 'Savings') return false;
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
      leftoverAction: cycle.leftover_action || null,
      leftoverAmount:
        Number.isFinite(Number(cycle.leftover_amount)) &&
        Number(cycle.leftover_amount) > 0
          ? Number(cycle.leftover_amount)
          : null,
      leftoverCurrency: cycle.leftover_currency || null,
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
