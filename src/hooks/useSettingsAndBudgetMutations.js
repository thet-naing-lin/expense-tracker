import { useState } from 'react';
import { convertAmount, formatMoney } from '../lib/currency.js';
import {
  DEFAULT_BUDGET_CONFIG,
  sanitizeExpensePayload,
} from '../lib/expenseService.js';
import {
  resolveActiveBudgetPeriod,
  sumBudgetEntriesInPeriod,
} from '../lib/expenses.js';
import { generateUuid } from '../lib/offlineDb.js';
import { trackEvent } from '../lib/usageTracker.js';
import {
  computeUpdatedBudgetSettings,
  getBudgetEntriesForTopUp,
  sortExpensesNewestFirst,
} from '../lib/workspaceUtils.js';
import { notifyMutationOutcome } from './mutationHelpers.js';

export function useSettingsAndBudgetMutations({
  workspace,
  t,
  showToast,
  showConflictToast,
  todayDate,
  budgetBreakdown,
  selectedCategory,
  setSelectedCategory,
  setCurrencyModalOpen,
  setMonthlyGoalModalOpen,
  setMonthlyBudgetModalOpen,
  setMonthlyBudgetPresetDate,
  setMonthlyBudgetWeekRange,
  setMonthlyBudgetInitialEntryId,
  setEndCycleModalOpen,
}) {
  const {
    isDemoMode,
    activeUserId,
    displayCurrency,
    setDisplayCurrency,
    setExchangeRates,
    exchangeRates,
    setMonthlySavingsGoal,
    setMonthlySavingsGoalCurrency,
    monthlySpendingBudget,
    setMonthlySpendingBudget,
    monthlySpendingBudgetCurrency,
    setMonthlySpendingBudgetCurrency,
    spendingBudgetConfig,
    setSpendingBudgetConfig,
    spendingBudgetEntries,
    setSpendingBudgetEntries,
    setCustomCategories,
    setExpenses,
    snapshotRef,
    lastSyncedSettingsRef,
    commitHybridWrite,
    buildNextSettings,
    persistSettings,
  } = workspace;

  const [savingRates, setSavingRates] = useState(false);
  const [savingMonthlyGoal, setSavingMonthlyGoal] = useState(false);
  const [savingMonthlyBudget, setSavingMonthlyBudget] = useState(false);
  const [deletingBudgetId, setDeletingBudgetId] = useState(null);
  const [savingCategories, setSavingCategories] = useState(false);

  async function handleChangeDisplayCurrency(nextCurrency) {
    setDisplayCurrency(nextCurrency);
    trackEvent(`currency/${nextCurrency}`, `Currency: ${nextCurrency}`);

    if (isDemoMode) {
      showToast(t('toastCurrencySwitched', { currency: nextCurrency }));
      return;
    }

    if (!activeUserId) return;

    try {
      const { saved, synced, conflicts } = await persistSettings(
        { display_currency: nextCurrency },
        ['display_currency']
      );
      notifyMutationOutcome({
        synced,
        conflicts,
        successMessage: t('toastCurrencySaved', {
          currency: saved.display_currency,
        }),
        t,
        showToast,
        showConflictToast,
      });
    } catch (err) {
      showToast(
        err?.message || t('errSaveDisplayCurrency'),
        'error'
      );
    }
  }

  async function handleSaveExchangeRates(nextRates) {
    setSavingRates(true);
    try {
      if (isDemoMode) {
        setExchangeRates(nextRates);
        setCurrencyModalOpen(false);
        trackEvent('settings/exchange-rates-saved', 'Exchange Rates Saved');
        showToast(t('toastRatesUpdatedDemo'));
        return;
      }

      const { synced, conflicts } = await persistSettings(
        { exchange_rates: nextRates },
        ['exchange_rates']
      );
      setCurrencyModalOpen(false);
      trackEvent('settings/exchange-rates-saved', 'Exchange Rates Saved');
      notifyMutationOutcome({
        synced,
        conflicts,
        successMessage: t('toastRatesSynced'),
        t,
        showToast,
        showConflictToast,
      });
    } finally {
      setSavingRates(false);
    }
  }

  async function handleSaveMonthlyGoal({
    monthly_savings_goal,
    monthly_savings_goal_currency,
  }) {
    setSavingMonthlyGoal(true);
    try {
      if (isDemoMode) {
        setMonthlySavingsGoal(monthly_savings_goal);
        setMonthlySavingsGoalCurrency(monthly_savings_goal_currency);
        setMonthlyGoalModalOpen(false);
        trackEvent('settings/monthly-goal-saved', 'Monthly Goal Saved');
        showToast(
          monthly_savings_goal > 0
            ? t('toastMonthlyGoalUpdated')
            : t('toastMonthlyGoalCleared')
        );
        return;
      }

      const { saved, synced, conflicts } = await persistSettings(
        {
          monthly_savings_goal,
          monthly_savings_goal_currency,
        },
        ['monthly_savings_goal', 'monthly_savings_goal_currency']
      );
      setMonthlyGoalModalOpen(false);
      trackEvent('settings/monthly-goal-saved', 'Monthly Goal Saved');
      notifyMutationOutcome({
        synced,
        conflicts,
        successMessage:
          saved.monthly_savings_goal > 0
            ? t('toastMonthlyGoalSynced')
            : t('toastMonthlyGoalCleared'),
        t,
        showToast,
        showConflictToast,
      });
    } finally {
      setSavingMonthlyGoal(false);
    }
  }

  async function handleSaveMonthlyBudget({
    spending_budget_config,
    spending_budget_entries,
    monthly_spending_budget,
    monthly_spending_budget_currency,
    actionType = 'set',
    keepOpen = false,
    customToastMessage = null,
  }) {
    setSavingMonthlyBudget(true);
    try {
      const nextConfig = spending_budget_config || DEFAULT_BUDGET_CONFIG;
      const nextEntries = Array.isArray(spending_budget_entries)
        ? spending_budget_entries
        : [];

      const toastKey =
        actionType === 'add'
          ? 'toastBudgetTopUpAdded'
          : actionType === 'updateEntry'
            ? 'toastBudgetEntryUpdated'
            : actionType === 'deleteEntry'
              ? 'toastBudgetEntryDeleted'
              : actionType === 'endCycle'
                ? 'toastCycleEndedStartedNew'
                : actionType === 'deleteHistory'
                  ? 'toastHistoryCycleRemoved'
                  : actionType === 'clear' || monthly_spending_budget <= 0
                    ? 'toastMonthlyBudgetCleared'
                    : isDemoMode
                      ? 'toastMonthlyBudgetUpdated'
                      : 'toastMonthlyBudgetSynced';

      if (isDemoMode) {
        setSpendingBudgetConfig(nextConfig);
        setSpendingBudgetEntries(nextEntries);
        setMonthlySpendingBudget(monthly_spending_budget);
        setMonthlySpendingBudgetCurrency(monthly_spending_budget_currency);
        if (!keepOpen) {
          setMonthlyBudgetModalOpen(false);
          setMonthlyBudgetPresetDate(null);
          setMonthlyBudgetWeekRange(null);
          setMonthlyBudgetInitialEntryId(null);
        }
        trackEvent(`budget/${actionType}`, `Budget: ${actionType}`);
        showToast(customToastMessage || t(toastKey));
        return;
      }

      const { synced, conflicts } = await persistSettings(
        {
          spending_budget_config: nextConfig,
          spending_budget_entries: nextEntries,
          monthly_spending_budget,
          monthly_spending_budget_currency,
        },
        [
          'spending_budget_config',
          'spending_budget_entries',
          'monthly_spending_budget',
          'monthly_spending_budget_currency',
        ]
      );
      if (!keepOpen) {
        setMonthlyBudgetModalOpen(false);
        setMonthlyBudgetPresetDate(null);
        setMonthlyBudgetWeekRange(null);
        setMonthlyBudgetInitialEntryId(null);
      }
      trackEvent(`budget/${actionType}`, `Budget: ${actionType}`);
      notifyMutationOutcome({
        synced,
        conflicts,
        successMessage: customToastMessage || t(toastKey),
        t,
        showToast,
        showConflictToast,
      });
    } finally {
      setSavingMonthlyBudget(false);
    }
  }

  async function handleEndBudgetCycle({
    closeDate,
    nextPeriodType,
    nextStartDate,
    nextEndDate,
    sameDayCutoff,
    startingAmount,
    startingCurrency,
    startingNote,
    leftoverAction = 'keep',
    leftoverAmount = 0,
    leftoverCurrency,
    leftoverSavingsGoalId = null,
    leftoverSavingsSource = 'extra',
    archivedRangeLabel = '',
  }) {
    const nowMs = Date.now();
    const closedAtIso = new Date(nowMs).toISOString();
    const nextStartedAtIso = sameDayCutoff
      ? new Date(nowMs + 1).toISOString()
      : null;
    const archivedCycleId =
      spendingBudgetConfig?.cycle_id || `cycle-${nowMs}`;
    const newCycleId = `cycle-${nowMs + 2}`;

    const numericLeftover = Number(leftoverAmount);
    const effectiveLeftoverAmount =
      (leftoverAction === 'carry_over' || leftoverAction === 'savings') &&
      Number.isFinite(numericLeftover) &&
      numericLeftover > 0
        ? Number(numericLeftover.toFixed(4))
        : 0;
    const effectiveLeftoverAction =
      effectiveLeftoverAmount > 0 ? leftoverAction : 'keep';
    const effectiveLeftoverCurrency = leftoverCurrency || displayCurrency;

    const hadLegacyOnly =
      spendingBudgetEntries.length === 0 && budgetBreakdown?.totalBudget > 0;
    const baseEntries = getBudgetEntriesForTopUp({
      isDemoMode,
      spendingBudgetEntries,
      snapshotSettings: snapshotRef.current.settings,
      spendingBudgetConfig,
      monthlySpendingBudget,
      monthlySpendingBudgetCurrency,
      displayCurrency,
      todayDate,
      shouldMaterializeLegacy: hadLegacyOnly,
    });
    const closingIds = new Set(
      (budgetBreakdown?.entriesInPeriod || [])
        .filter((e) => e.id !== 'legacy-budget')
        .map((e) => e.id)
    );

    const stampedEntries = baseEntries.map((entry, idx) => {
      const matchesLegacy = hadLegacyOnly && idx === 0;
      if (closingIds.has(entry.id) || matchesLegacy) {
        return { ...entry, cycle_id: archivedCycleId };
      }
      return entry;
    });

    const activeStartDate = budgetBreakdown?.period?.startDate || closeDate;
    const archivedEndDate =
      closeDate >= activeStartDate ? closeDate : activeStartDate;
    const rangeLabel =
      archivedRangeLabel ||
      budgetBreakdown?.rangeLabel ||
      `${activeStartDate} – ${archivedEndDate}`;

    const archivedRecord = {
      id: archivedCycleId,
      period_type: spendingBudgetConfig?.period_type || 'ongoing',
      start_date: activeStartDate,
      end_date: archivedEndDate,
      closed_reason:
        budgetBreakdown?.isOverBudget || budgetBreakdown?.remaining <= 0
          ? 'used_up'
          : 'manual',
      ...(spendingBudgetConfig?.started_at
        ? { started_at: spendingBudgetConfig.started_at }
        : {}),
      ...(sameDayCutoff ? { closed_at: closedAtIso } : {}),
      ...(effectiveLeftoverAction !== 'keep'
        ? {
            leftover_action: effectiveLeftoverAction,
            leftover_amount: effectiveLeftoverAmount,
            leftover_currency: effectiveLeftoverCurrency,
          }
        : {}),
    };

    const existingHistory = Array.isArray(spendingBudgetConfig?.history)
      ? spendingBudgetConfig.history
      : [];
    const nextHistory = [
      archivedRecord,
      ...existingHistory.filter((item) => item.id !== archivedCycleId),
    ].slice(0, 100);

    const nextConfig = {
      period_type: nextPeriodType,
      start_date: nextPeriodType === 'monthly' ? null : nextStartDate,
      end_date: nextPeriodType === 'custom' ? nextEndDate : null,
      cycle_id: newCycleId,
      ...(nextStartedAtIso ? { started_at: nextStartedAtIso } : {}),
      history: nextHistory,
    };

    const newCycleEntries = [];
    if (effectiveLeftoverAction === 'carry_over') {
      newCycleEntries.push({
        id: isDemoMode
          ? `budget-${nowMs + 3}`
          : `budget-${generateUuid()}`,
        amount: effectiveLeftoverAmount,
        currency: effectiveLeftoverCurrency,
        entry_date: nextStartDate,
        note: t('leftoverCarriedOverNote', { range: rangeLabel }).slice(0, 200),
        created_at: nextStartedAtIso || new Date(nowMs + 1).toISOString(),
        cycle_id: newCycleId,
      });
    }
    if (startingAmount > 0) {
      newCycleEntries.push({
        id: isDemoMode
          ? `budget-${nowMs + 4}`
          : `budget-${generateUuid()}`,
        amount: startingAmount,
        currency: startingCurrency || displayCurrency,
        entry_date: nextStartDate,
        note: startingNote || '',
        created_at: new Date(nowMs + 2).toISOString(),
        cycle_id: newCycleId,
      });
    }

    const nextEntries = [...stampedEntries, ...newCycleEntries];

    const carryOverInDisplay =
      effectiveLeftoverAction === 'carry_over'
        ? convertAmount(
            effectiveLeftoverAmount,
            effectiveLeftoverCurrency,
            displayCurrency,
            exchangeRates
          )
        : 0;
    const startingInDisplay =
      startingAmount > 0
        ? convertAmount(
            startingAmount,
            startingCurrency || displayCurrency,
            displayCurrency,
            exchangeRates
          )
        : 0;
    const nextTotalInDisplay = Number(
      (carryOverInDisplay + startingInDisplay).toFixed(4)
    );

    const formattedLeftover = formatMoney(
      effectiveLeftoverAmount,
      effectiveLeftoverCurrency
    );
    const successMessage =
      effectiveLeftoverAction === 'carry_over'
        ? t('toastCycleEndedCarriedOver', { amount: formattedLeftover })
        : effectiveLeftoverAction === 'savings'
          ? t('toastCycleEndedMovedToSavings', { amount: formattedLeftover })
          : t('toastCycleEndedStartedNew');

    if (effectiveLeftoverAction === 'savings') {
      const savingsPayload = sanitizeExpensePayload({
        amount: effectiveLeftoverAmount,
        currency: effectiveLeftoverCurrency,
        category: 'Savings',
        expense_date: archivedEndDate,
        note: t('leftoverMovedToSavingsNote', { range: rangeLabel }).slice(
          0,
          500
        ),
        savings_type: 'deposit',
        savings_source:
          leftoverSavingsSource === 'monthly' ? 'monthly' : 'extra',
        savings_goal_id: leftoverSavingsGoalId || null,
      });

      setSavingMonthlyBudget(true);
      try {
        if (isDemoMode) {
          const createdSavings = {
            id: `demo-sav-${nowMs + 5}`,
            user_id: 'demo-user',
            ...savingsPayload,
            created_at: closedAtIso,
          };
          setExpenses((prev) =>
            sortExpensesNewestFirst([createdSavings, ...prev])
          );
          setSpendingBudgetConfig(nextConfig);
          setSpendingBudgetEntries(nextEntries);
          setMonthlySpendingBudget(nextTotalInDisplay);
          setMonthlySpendingBudgetCurrency(displayCurrency);
          setMonthlyBudgetModalOpen(false);
          setMonthlyBudgetPresetDate(null);
          setMonthlyBudgetWeekRange(null);
          setMonthlyBudgetInitialEntryId(null);
          trackEvent('budget/endCycle', 'Budget: endCycle');
          showToast(successMessage);
        } else {
          const savingsId = generateUuid();
          const createdSavings = {
            id: savingsId,
            user_id: activeUserId,
            ...savingsPayload,
            created_at: closedAtIso,
            updated_at: closedAtIso,
          };
          const baseSettings =
            lastSyncedSettingsRef.current || snapshotRef.current.settings;
          const nextSettings = buildNextSettings({
            spending_budget_config: nextConfig,
            spending_budget_entries: nextEntries,
            monthly_spending_budget: nextTotalInDisplay,
            monthly_spending_budget_currency: displayCurrency,
          });
          const nextExpenses = sortExpensesNewestFirst([
            createdSavings,
            ...snapshotRef.current.expenses,
          ]);

          const { synced, conflicts } = await commitHybridWrite({
            nextSnapshot: {
              ...snapshotRef.current,
              expenses: nextExpenses,
              settings: nextSettings,
            },
            ops: [
              {
                entity: 'expense',
                action: 'create',
                recordId: savingsId,
                payload: savingsPayload,
                baseUpdatedAt: null,
                clientUpdatedAt: closedAtIso,
              },
              {
                entity: 'user_settings',
                action: 'upsert',
                payload: nextSettings,
                baseData: baseSettings,
                changedKeys: [
                  'spending_budget_config',
                  'spending_budget_entries',
                  'monthly_spending_budget',
                  'monthly_spending_budget_currency',
                ],
                clientUpdatedAt: nextSettings.updated_at,
              },
            ],
            fromServerSettings: true,
          });
          setMonthlyBudgetModalOpen(false);
          setMonthlyBudgetPresetDate(null);
          setMonthlyBudgetWeekRange(null);
          setMonthlyBudgetInitialEntryId(null);
          trackEvent('budget/endCycle', 'Budget: endCycle');
          notifyMutationOutcome({
            synced,
            conflicts,
            successMessage,
            t,
            showToast,
            showConflictToast,
          });
        }
        setEndCycleModalOpen(false);
        return;
      } finally {
        setSavingMonthlyBudget(false);
      }
    }

    await handleSaveMonthlyBudget({
      spending_budget_config: nextConfig,
      spending_budget_entries: nextEntries,
      monthly_spending_budget: nextTotalInDisplay,
      monthly_spending_budget_currency: displayCurrency,
      actionType: 'endCycle',
      customToastMessage:
        effectiveLeftoverAction === 'carry_over' ? successMessage : null,
    });
    setEndCycleModalOpen(false);
  }

  async function handleDeleteHistoryCycle(historyId) {
    const existingHistory = Array.isArray(spendingBudgetConfig?.history)
      ? spendingBudgetConfig.history
      : [];
    const nextHistory = existingHistory.filter((item) => item.id !== historyId);
    const nextConfig = { ...spendingBudgetConfig };
    if (nextHistory.length > 0) {
      nextConfig.history = nextHistory;
    } else {
      delete nextConfig.history;
    }

    const nextEntries = spendingBudgetEntries.filter(
      (entry) => entry.cycle_id !== historyId
    );
    const activeCycleId = nextConfig.cycle_id || null;
    const activePeriod = resolveActiveBudgetPeriod(
      nextConfig,
      todayDate,
      nextEntries
        .filter((e) => !e?.cycle_id || e.cycle_id === activeCycleId)
        .map((e) => e.entry_date)
    );
    const nextTotal = sumBudgetEntriesInPeriod(
      nextEntries,
      activePeriod.startDate,
      activePeriod.endDate,
      displayCurrency,
      exchangeRates,
      {
        cycleId: activeCycleId,
        startedAt: nextConfig.started_at || null,
      }
    );

    await handleSaveMonthlyBudget({
      spending_budget_config: nextConfig,
      spending_budget_entries: nextEntries,
      monthly_spending_budget: Number(nextTotal.toFixed(4)),
      monthly_spending_budget_currency: displayCurrency,
      actionType: 'deleteHistory',
      keepOpen: true,
    });
  }

  async function handleDeleteBudgetEntryFromList(budgetEntryId) {
    if (!budgetEntryId) return;
    setDeletingBudgetId(budgetEntryId);
    try {
      const existingEntries = isDemoMode
        ? spendingBudgetEntries
        : snapshotRef.current.settings?.spending_budget_entries ||
          spendingBudgetEntries;
      const nextEntries = existingEntries.filter(
        (entry) => entry.id !== budgetEntryId
      );
      const budgetOverrides = computeUpdatedBudgetSettings({
        nextEntries,
        spendingBudgetConfig,
        todayDate,
        displayCurrency,
        exchangeRates,
      });
      await handleSaveMonthlyBudget({
        ...budgetOverrides,
        actionType: 'deleteEntry',
        keepOpen: true,
      });
    } finally {
      setDeletingBudgetId(null);
    }
  }

  async function handleSaveCustomCategories(nextCategories, renameInfo) {
    setSavingCategories(true);
    try {
      const oldName = renameInfo?.oldName;
      const newName = renameInfo?.newName;

      if (isDemoMode) {
        setCustomCategories(nextCategories);
        if (oldName && newName) {
          setExpenses((prev) =>
            prev.map((exp) =>
              exp.category === oldName ? { ...exp, category: newName } : exp
            )
          );
          if (selectedCategory === oldName) {
            setSelectedCategory(newName);
          }
        }
        trackEvent('settings/categories-saved', 'Custom Categories Saved');
        showToast(t('toastCategoriesUpdated'));
        return;
      }

      if (oldName && newName) {
        const nextExpenses = snapshotRef.current.expenses.map((exp) =>
          exp.category === oldName ? { ...exp, category: newName } : exp
        );
        if (selectedCategory === oldName) {
          setSelectedCategory(newName);
        }

        const baseSettings =
          lastSyncedSettingsRef.current || snapshotRef.current.settings;
        const nextSettings = buildNextSettings({
          custom_categories: nextCategories,
        });

        const { synced, conflicts } = await commitHybridWrite({
          nextSnapshot: {
            ...snapshotRef.current,
            expenses: nextExpenses,
            settings: nextSettings,
          },
          ops: [
            {
              entity: 'category_rename',
              action: 'rename',
              payload: { oldName, newName },
            },
            {
              entity: 'user_settings',
              action: 'upsert',
              payload: nextSettings,
              baseData: baseSettings,
              changedKeys: ['custom_categories'],
              clientUpdatedAt: nextSettings.updated_at,
            },
          ],
          fromServerSettings: true,
        });
        trackEvent('settings/categories-saved', 'Custom Categories Saved');
        notifyMutationOutcome({
          synced,
          conflicts,
          successMessage: t('toastCategoriesSynced'),
          t,
          showToast,
          showConflictToast,
        });
        return;
      }

      const { synced, conflicts } = await persistSettings(
        { custom_categories: nextCategories },
        ['custom_categories']
      );
      trackEvent('settings/categories-saved', 'Custom Categories Saved');
      notifyMutationOutcome({
        synced,
        conflicts,
        successMessage: t('toastCategoriesSynced'),
        t,
        showToast,
        showConflictToast,
      });
    } finally {
      setSavingCategories(false);
    }
  }

  return {
    savingRates,
    savingMonthlyGoal,
    savingMonthlyBudget,
    deletingBudgetId,
    savingCategories,
    handleChangeDisplayCurrency,
    handleSaveExchangeRates,
    handleSaveMonthlyGoal,
    handleSaveMonthlyBudget,
    handleEndBudgetCycle,
    handleDeleteHistoryCycle,
    handleDeleteBudgetEntryFromList,
    handleSaveCustomCategories,
  };
}
