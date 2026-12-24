import { generateUuid } from '../../lib/offlineDb.js';
import {
  addDaysToLocalDate,
  filterBudgetEntriesForCycle,
  getTodayLocalDate,
  resolveActiveBudgetPeriod,
  sumBudgetEntriesInPeriod,
} from '../../lib/expenses.js';

export const PERIOD_OPTIONS = [
  { value: 'monthly', labelKey: 'periodMonthly' },
  { value: 'weekly', labelKey: 'periodWeekly' },
  { value: 'ongoing', labelKey: 'periodOngoing' },
  { value: 'custom', labelKey: 'periodCustom' },
];

/**
 * Derives initial form state for MonthlyBudgetModal when the modal opens.
 */
export function buildMonthlyBudgetFormState({
  initialMode,
  initialPresetDate,
  initialWeekRange,
  initialEntryId,
  budgetConfig,
  budgetEntries,
  budgetBreakdown,
  displayCurrency,
}) {
  const initToday = getTodayLocalDate();
  const rawType = budgetConfig?.period_type || 'monthly';
  const periodType = rawType === 'biweekly' ? 'custom' : rawType;
  const startDate =
    budgetConfig?.start_date ||
    resolveActiveBudgetPeriod({ period_type: periodType }, initToday).startDate;
  const endDate = budgetConfig?.end_date || addDaysToLocalDate(startDate, 13);

  const activeEntries = budgetBreakdown?.entriesInPeriod || [];
  const directEntryToEdit = initialEntryId
    ? activeEntries.find((e) => e.id === initialEntryId) ||
      (Array.isArray(budgetEntries)
        ? budgetEntries.find((e) => e.id === initialEntryId)
        : null)
    : null;
  const weekEntries =
    initialWeekRange?.startDate && initialWeekRange?.endDate
      ? activeEntries.filter(
          (e) =>
            e.entry_date >= initialWeekRange.startDate &&
            e.entry_date <= initialWeekRange.endDate
        )
      : [];
  const weekEntryToEdit =
    directEntryToEdit ||
    (weekEntries.length > 0 ? weekEntries[weekEntries.length - 1] : null);

  if (weekEntryToEdit) {
    return {
      periodType,
      startDate,
      endDate,
      mode: 'add',
      editingEntryId: weekEntryToEdit.id,
      amount: String(weekEntryToEdit.amount),
      currency: weekEntryToEdit.currency || displayCurrency || 'USD',
      entryDate: weekEntryToEdit.entry_date || initToday,
      note: weekEntryToEdit.note || '',
      amountDirty: true,
    };
  }

  const mode =
    initialMode === 'add' && activeEntries.length > 0 ? 'add' : 'set';
  let amount = '';
  let currency = displayCurrency || 'USD';
  if (mode === 'add') {
    currency = activeEntries[0]?.currency || displayCurrency || 'USD';
  } else if (activeEntries.length === 1) {
    amount = String(activeEntries[0].amount);
    currency = activeEntries[0].currency || displayCurrency || 'USD';
  } else if (activeEntries.length > 1) {
    amount = String(Number((budgetBreakdown?.totalBudget || 0).toFixed(2)));
  }

  return {
    periodType,
    startDate,
    endDate,
    mode,
    editingEntryId: null,
    amount,
    currency,
    entryDate: initialPresetDate || initToday,
    note: '',
    amountDirty: false,
  };
}

/**
 * Computes active cycle identifiers, preview date range, and partitioned entries.
 */
export function computeBudgetModalPreview({
  periodType,
  startDate,
  endDate,
  budgetConfig,
  budgetEntries,
  today,
}) {
  const isSameConfiguredCycle =
    periodType === (budgetConfig?.period_type || 'monthly') &&
    (periodType === 'monthly' || startDate === budgetConfig?.start_date);
  const activeCycleId = isSameConfiguredCycle
    ? budgetConfig?.cycle_id || null
    : null;
  const activeStartedAt = isSameConfiguredCycle
    ? budgetConfig?.started_at || null
    : null;

  const entryDates = (Array.isArray(budgetEntries) ? budgetEntries : [])
    .filter((e) => !e?.cycle_id || (activeCycleId && e.cycle_id === activeCycleId))
    .map((e) => e?.entry_date)
    .filter(Boolean);

  const previewPeriod = resolveActiveBudgetPeriod(
    {
      period_type: periodType,
      start_date: startDate,
      end_date: endDate,
    },
    today,
    entryDates
  );

  const entriesInPreviewPeriod = filterBudgetEntriesForCycle(budgetEntries, {
    startDate: previewPeriod.startDate,
    endDate: previewPeriod.endDate,
    cycleId: activeCycleId,
    startedAt: activeStartedAt,
  });
  const previewIds = new Set(entriesInPreviewPeriod.map((e) => e.id));
  const entriesOutsidePeriod = budgetEntries.filter((e) => !previewIds.has(e.id));

  return {
    activeCycleId,
    activeStartedAt,
    previewPeriod,
    entriesInPreviewPeriod,
    entriesOutsidePeriod,
  };
}

/**
 * Builds the persisted spending_budget_config object preserving cycle history when matching.
 */
export function buildBudgetConfig({
  periodType,
  startDate,
  endDate,
  activeCycleId,
  activeStartedAt,
  budgetConfig,
}) {
  const base =
    periodType === 'monthly'
      ? { period_type: 'monthly', start_date: null, end_date: null }
      : periodType === 'custom'
        ? {
            period_type: 'custom',
            start_date: startDate,
            end_date: endDate,
          }
        : { period_type: periodType, start_date: startDate, end_date: null };
  if (activeCycleId) {
    base.cycle_id = activeCycleId;
  }
  if (activeStartedAt) {
    base.started_at = activeStartedAt;
  }
  if (Array.isArray(budgetConfig?.history) && budgetConfig.history.length > 0) {
    base.history = budgetConfig.history;
  }
  return base;
}

/**
 * Materializes legacy single-figure budgets into concrete entry objects when editing entries.
 */
export function materializeBudgetEntries(budgetEntries, budgetBreakdown) {
  if (budgetEntries.length > 0) return budgetEntries;
  const legacyEntries = budgetBreakdown?.entriesInPeriod || [];
  return legacyEntries.map((e) => ({
    ...e,
    id:
      e.id === 'legacy-budget' ? generateUuid() : e.id || generateUuid(),
  }));
}

export function buildClearBudgetPayload({
  nextConfig,
  entriesOutsidePeriod,
  currency,
}) {
  return {
    spending_budget_config: nextConfig,
    spending_budget_entries: entriesOutsidePeriod,
    monthly_spending_budget: 0,
    monthly_spending_budget_currency: currency,
    actionType: 'clear',
  };
}

export function buildDeleteBudgetEntryPayload({
  entryId,
  budgetEntries,
  nextConfig,
  previewPeriod,
  displayCurrency,
  exchangeRates,
  activeCycleId,
  activeStartedAt,
}) {
  const nextEntries = budgetEntries.filter((e) => e.id !== entryId);
  const nextTotal = sumBudgetEntriesInPeriod(
    nextEntries,
    previewPeriod.startDate,
    previewPeriod.endDate,
    displayCurrency,
    exchangeRates,
    { cycleId: activeCycleId, startedAt: activeStartedAt }
  );

  return {
    spending_budget_config: nextConfig,
    spending_budget_entries: nextEntries,
    monthly_spending_budget: Number(nextTotal.toFixed(4)),
    monthly_spending_budget_currency: displayCurrency,
    actionType: 'deleteEntry',
    keepOpen: true,
  };
}

/**
 * Validates the budget modal form and returns either an errorKey or the save payload.
 */
export function buildSubmitBudgetPayload({
  mode,
  periodType,
  startDate,
  endDate,
  numericAmount,
  amountDirty,
  currency,
  entryDate,
  note,
  today,
  editingEntryId,
  initialEntryId,
  budgetConfig,
  budgetEntries,
  budgetBreakdown,
  displayCurrency,
  exchangeRates,
  preview,
}) {
  if (periodType === 'custom' && endDate < startDate) {
    return { errorKey: 'customEndBeforeStartError' };
  }

  const {
    activeCycleId,
    activeStartedAt,
    previewPeriod,
    entriesInPreviewPeriod,
    entriesOutsidePeriod,
  } = preview;

  const nextConfig = buildBudgetConfig({
    periodType,
    startDate,
    endDate,
    activeCycleId,
    activeStartedAt,
    budgetConfig,
  });

  if (mode === 'add') {
    const isEditing = Boolean(editingEntryId);
    const isEditingSavingsDeduction =
      isEditing &&
      String(editingEntryId).startsWith('budget-sav-') &&
      numericAmount < 0;
    if (
      !Number.isFinite(numericAmount) ||
      (numericAmount <= 0 && !isEditingSavingsDeduction)
    ) {
      return { errorKey: 'topUpAmountError' };
    }
    const baseEntries = materializeBudgetEntries(budgetEntries, budgetBreakdown);
    const updatedEntry = {
      id: editingEntryId || generateUuid(),
      amount: Number(numericAmount.toFixed(4)),
      currency,
      entry_date: entryDate || today,
      note: note.trim().slice(0, 200),
      created_at: new Date().toISOString(),
      ...(activeCycleId ? { cycle_id: activeCycleId } : {}),
    };
    const nextEntries = isEditing
      ? baseEntries.map((item) =>
          item.id === editingEntryId ? { ...item, ...updatedEntry } : item
        )
      : [...baseEntries, updatedEntry];
    const nextTotalInDisplay = sumBudgetEntriesInPeriod(
      nextEntries,
      previewPeriod.startDate,
      previewPeriod.endDate,
      displayCurrency,
      exchangeRates,
      { cycleId: activeCycleId, startedAt: activeStartedAt }
    );

    return {
      payload: {
        spending_budget_config: nextConfig,
        spending_budget_entries: nextEntries,
        monthly_spending_budget: Number(nextTotalInDisplay.toFixed(4)),
        monthly_spending_budget_currency: displayCurrency,
        actionType: isEditing ? 'updateEntry' : 'add',
        keepOpen: isEditing && !initialEntryId,
      },
      clearEditing: isEditing,
      errorFallbackKey: 'errSaveBudgetEntry',
    };
  }

  if (!Number.isFinite(numericAmount) || numericAmount < 0) {
    return { errorKey: 'monthlyBudgetInvalidError' };
  }

  // If multiple entries already exist and the user didn't touch the amount (only changed cycle), preserve entries
  if (entriesInPreviewPeriod.length > 1 && !amountDirty) {
    const nextTotalInDisplay = sumBudgetEntriesInPeriod(
      entriesInPreviewPeriod,
      previewPeriod.startDate,
      previewPeriod.endDate,
      displayCurrency,
      exchangeRates,
      { cycleId: activeCycleId, startedAt: activeStartedAt }
    );
    return {
      payload: {
        spending_budget_config: nextConfig,
        spending_budget_entries: budgetEntries,
        monthly_spending_budget: Number(nextTotalInDisplay.toFixed(4)),
        monthly_spending_budget_currency: displayCurrency,
        actionType: 'set',
      },
      clearEditing: false,
      errorFallbackKey: 'errSaveBudget',
    };
  }

  const nextEntries =
    numericAmount === 0
      ? entriesOutsidePeriod
      : [
          ...entriesOutsidePeriod,
          {
            id: generateUuid(),
            amount: Number(numericAmount.toFixed(4)),
            currency,
            entry_date: previewPeriod.startDate,
            note: note.trim().slice(0, 200),
            created_at: new Date().toISOString(),
            ...(activeCycleId ? { cycle_id: activeCycleId } : {}),
          },
        ];

  return {
    payload: {
      spending_budget_config: nextConfig,
      spending_budget_entries: nextEntries,
      monthly_spending_budget: Number(numericAmount.toFixed(4)),
      monthly_spending_budget_currency: currency,
      actionType: numericAmount > 0 ? 'set' : 'clear',
    },
    clearEditing: false,
    errorFallbackKey: 'errSaveBudget',
  };
}
