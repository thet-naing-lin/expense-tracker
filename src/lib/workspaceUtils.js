import { DEFAULT_BUDGET_CONFIG, sanitizeIncomePayload } from './expenseService.js';
import {
  reconcileOrphanedBudgetEntries,
  resolveActiveBudgetPeriod,
  sumBudgetEntriesInPeriod,
} from './expenses.js';

export function sortExpensesNewestFirst(list) {
  return [...list].sort((a, b) => {
    const dateCmp = (b.expense_date || '').localeCompare(a.expense_date || '');
    if (dateCmp !== 0) return dateCmp;
    return (b.created_at || '').localeCompare(a.created_at || '');
  });
}

export function sortIncomesNewestFirst(list) {
  return [...list].sort((a, b) => {
    const dateCmp = (b.income_date || '').localeCompare(a.income_date || '');
    if (dateCmp !== 0) return dateCmp;
    return (b.created_at || '').localeCompare(a.created_at || '');
  });
}

export function syncLinkedIncomesForEditedExpense(
  incomesList,
  expenseId,
  cleanExpense,
  now
) {
  let changed = false;
  const updatedOps = [];
  const nextIncomes = (incomesList || []).map((inc) => {
    if (inc.linked_savings_expense_id !== expenseId) return inc;

    const isDeposit =
      cleanExpense.category === 'Savings' &&
      cleanExpense.savings_type === 'deposit';

    let candidate;
    if (isDeposit) {
      const spendingAmt = Number(inc.spending_amount || 0);
      const totalAmt = Number(inc.amount || 0);
      const nextSavedAmt =
        cleanExpense.currency === inc.currency &&
        cleanExpense.amount + spendingAmt <= totalAmt + 0.0001
          ? Number(cleanExpense.amount.toFixed(4))
          : Number(inc.saved_amount || 0);
      candidate = sanitizeIncomePayload({
        amount: inc.amount,
        currency: inc.currency,
        source: inc.source,
        income_date: inc.income_date,
        note: inc.note,
        saved_amount: nextSavedAmt,
        spending_amount: inc.spending_amount,
        savings_source:
          cleanExpense.savings_source === 'monthly' ? 'monthly' : 'extra',
        savings_goal_id: cleanExpense.savings_goal_id || null,
        linked_savings_expense_id: inc.linked_savings_expense_id,
        linked_budget_entry_id: inc.linked_budget_entry_id,
      });
    } else {
      candidate = sanitizeIncomePayload({
        amount: inc.amount,
        currency: inc.currency,
        source: inc.source,
        income_date: inc.income_date,
        note: inc.note,
        saved_amount: 0,
        spending_amount: inc.spending_amount,
        savings_source: inc.savings_source,
        savings_goal_id: null,
        linked_savings_expense_id: null,
        linked_budget_entry_id: inc.linked_budget_entry_id,
      });
    }

    const didChange =
      Number(inc.saved_amount || 0) !== candidate.saved_amount ||
      inc.savings_source !== candidate.savings_source ||
      (inc.savings_goal_id || null) !== (candidate.savings_goal_id || null) ||
      (inc.linked_savings_expense_id || null) !==
        (candidate.linked_savings_expense_id || null);

    if (!didChange) return inc;

    changed = true;
    updatedOps.push({
      entity: 'income',
      action: 'update',
      recordId: inc.id,
      payload: candidate,
      baseUpdatedAt: inc.updated_at || null,
      clientUpdatedAt: now,
    });

    return {
      ...inc,
      ...candidate,
      updated_at: now,
    };
  });

  return { changed, nextIncomes, updatedOps };
}

export function getBudgetEntriesForTopUp({
  isDemoMode,
  spendingBudgetEntries,
  snapshotSettings,
  spendingBudgetConfig,
  monthlySpendingBudget,
  monthlySpendingBudgetCurrency,
  displayCurrency,
  todayDate,
  shouldMaterializeLegacy = false,
}) {
  const rawEntries = isDemoMode
    ? spendingBudgetEntries
    : snapshotSettings?.spending_budget_entries || spendingBudgetEntries;
  const base = reconcileOrphanedBudgetEntries(
    Array.isArray(rawEntries) ? rawEntries : [],
    spendingBudgetConfig,
    todayDate
  );
  if (!shouldMaterializeLegacy || base.length > 0) {
    return base;
  }
  const legacyAmount = Number(
    isDemoMode
      ? monthlySpendingBudget
      : snapshotSettings?.monthly_spending_budget ?? monthlySpendingBudget
  );
  if (!Number.isFinite(legacyAmount) || legacyAmount <= 0) {
    return base;
  }
  const legacyCurrency = isDemoMode
    ? monthlySpendingBudgetCurrency
    : snapshotSettings?.monthly_spending_budget_currency ??
      monthlySpendingBudgetCurrency;
  const activePeriod = resolveActiveBudgetPeriod(spendingBudgetConfig, todayDate);
  return [
    {
      id: `budget-legacy-${activePeriod.startDate}`,
      amount: Number(legacyAmount.toFixed(4)),
      currency: legacyCurrency || displayCurrency,
      entry_date: activePeriod.startDate,
      note: '',
      created_at: new Date().toISOString(),
    },
  ];
}

export function findLinkedBudgetEntryId(entries, expense, allExpensesList = []) {
  if (!Array.isArray(entries) || !expense?.id) return null;
  const exactId = `budget-sav-${expense.id}`;
  if (entries.some((entry) => entry.id === exactId)) {
    return exactId;
  }
  if (
    expense.category === 'Savings' &&
    expense.savings_type === 'withdrawal'
  ) {
    const ownedBudgetIds = new Set(
      (Array.isArray(allExpensesList) ? allExpensesList : [])
        .filter((item) => item?.id && item.id !== expense.id)
        .map((item) => `budget-sav-${item.id}`)
    );
    const legacyMatch = entries.find(
      (entry) =>
        typeof entry.id === 'string' &&
        entry.id.startsWith('budget-sav-') &&
        !ownedBudgetIds.has(entry.id) &&
        entry.entry_date === expense.expense_date &&
        Number(entry.amount) === Number(expense.amount) &&
        entry.currency === expense.currency
    );
    return legacyMatch?.id || null;
  }
  return null;
}

export function computeUpdatedBudgetSettings({
  nextEntries,
  spendingBudgetConfig = DEFAULT_BUDGET_CONFIG,
  todayDate,
  displayCurrency,
  exchangeRates,
}) {
  const activeCycleId = spendingBudgetConfig?.cycle_id || null;
  const activePeriod = resolveActiveBudgetPeriod(
    spendingBudgetConfig,
    todayDate,
    nextEntries
      .filter((item) => !item?.cycle_id || item.cycle_id === activeCycleId)
      .map((item) => item.entry_date)
  );
  const nextTotal = sumBudgetEntriesInPeriod(
    nextEntries,
    activePeriod.startDate,
    activePeriod.endDate,
    displayCurrency,
    exchangeRates,
    {
      cycleId: activeCycleId,
      startedAt: spendingBudgetConfig?.started_at || null,
    }
  );
  const roundedTotal = Number(nextTotal.toFixed(4));
  return {
    spending_budget_config: spendingBudgetConfig,
    spending_budget_entries: nextEntries,
    monthly_spending_budget: roundedTotal,
    monthly_spending_budget_currency: displayCurrency,
  };
}
