import { convertAmount } from '../currency.js';
import { getCurrentYearMonth } from './dateUtils.js';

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

export function getIncomeUnallocatedAmount(income) {
  if (!income) return 0;
  const total = Number(income.amount || 0);
  const saved = Number(income.saved_amount || 0);
  const spending = Number(income.spending_amount || 0);
  if (!Number.isFinite(total)) return 0;
  return Math.max(0, Number((total - saved - spending).toFixed(4)));
}

/**
 * Returns unlinked income records that still have unallocated funds available to back a savings deposit.
 */
export function getEligibleIncomesForDeposit(incomes = [], expenses = null) {
  if (!Array.isArray(incomes) || incomes.length === 0) return [];
  const activeDepositIds = Array.isArray(expenses)
    ? new Set(
        expenses
          .filter(
            (exp) =>
              exp?.id &&
              exp.category === 'Savings' &&
              exp.savings_type !== 'withdrawal'
          )
          .map((exp) => exp.id)
      )
    : null;

  return incomes.filter((inc) => {
    if (!inc?.id) return false;
    const hasActiveLink = Boolean(inc.linked_savings_expense_id) && (
      activeDepositIds === null || activeDepositIds.has(inc.linked_savings_expense_id)
    );
    if (hasActiveLink) return false;
    if (Number(inc.saved_amount || 0) > 0.0001) return false;
    return getIncomeUnallocatedAmount(inc) > 0.0001;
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
