import { useState } from 'react';
import { convertAmount } from '../lib/currency.js';
import { DEFAULT_BUDGET_CONFIG } from '../lib/expenseService.js';
import {
  resolveActiveBudgetPeriod,
  sumBudgetEntriesInPeriod,
} from '../lib/expenses.js';
import { generateUuid } from '../lib/offlineDb.js';
import {
  computeUpdatedBudgetSettings,
  getBudgetEntriesForTopUp,
} from '../lib/workspaceUtils.js';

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
    commitHybridWrite,
    persistSettings,
  } = workspace;

  const [savingRates, setSavingRates] = useState(false);
  const [savingMonthlyGoal, setSavingMonthlyGoal] = useState(false);
  const [savingMonthlyBudget, setSavingMonthlyBudget] = useState(false);
  const [deletingBudgetId, setDeletingBudgetId] = useState(null);
  const [savingCategories, setSavingCategories] = useState(false);

  async function handleChangeDisplayCurrency(nextCurrency) {
    setDisplayCurrency(nextCurrency);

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
      if (conflicts.length > 0) {
        showConflictToast(conflicts);
      } else if (synced) {
        showToast(t('toastCurrencySaved', { currency: saved.display_currency }));
      } else {
        showToast(t('toastSavedOffline'));
      }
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
        showToast(t('toastRatesUpdatedDemo'));
        return;
      }

      const { synced, conflicts } = await persistSettings(
        { exchange_rates: nextRates },
        ['exchange_rates']
      );
      setCurrencyModalOpen(false);
      if (conflicts.length > 0) {
        showConflictToast(conflicts);
      } else {
        showToast(synced ? t('toastRatesSynced') : t('toastSavedOffline'));
      }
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
      if (conflicts.length > 0) {
        showConflictToast(conflicts);
      } else if (!synced) {
        showToast(t('toastSavedOffline'));
      } else {
        showToast(
          saved.monthly_savings_goal > 0
            ? t('toastMonthlyGoalSynced')
            : t('toastMonthlyGoalCleared')
        );
      }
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
        showToast(t(toastKey));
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
      if (conflicts.length > 0) {
        showConflictToast(conflicts);
      } else {
        showToast(synced ? t(toastKey) : t('toastSavedOffline'));
      }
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
  }) {
    const nowMs = Date.now();
    const closedAtIso = new Date(nowMs).toISOString();
    const nextStartedAtIso = sameDayCutoff
      ? new Date(nowMs + 1).toISOString()
      : null;
    const archivedCycleId =
      spendingBudgetConfig?.cycle_id || `cycle-${nowMs}`;
    const newCycleId = `cycle-${nowMs + 2}`;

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
    const archivedRecord = {
      id: archivedCycleId,
      period_type: spendingBudgetConfig?.period_type || 'ongoing',
      start_date: activeStartDate,
      end_date: closeDate >= activeStartDate ? closeDate : activeStartDate,
      closed_reason:
        budgetBreakdown?.isOverBudget || budgetBreakdown?.remaining <= 0
          ? 'used_up'
          : 'manual',
      ...(spendingBudgetConfig?.started_at
        ? { started_at: spendingBudgetConfig.started_at }
        : {}),
      ...(sameDayCutoff ? { closed_at: closedAtIso } : {}),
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

    const nextEntries =
      startingAmount > 0
        ? [
            ...stampedEntries,
            {
              id: isDemoMode
                ? `budget-${nowMs + 3}`
                : `budget-${generateUuid()}`,
              amount: startingAmount,
              currency: startingCurrency || displayCurrency,
              entry_date: nextStartDate,
              note: startingNote || '',
              created_at:
                nextStartedAtIso || new Date(nowMs + 1).toISOString(),
              cycle_id: newCycleId,
            },
          ]
        : stampedEntries;

    const nextTotalInDisplay =
      startingAmount > 0
        ? convertAmount(
            startingAmount,
            startingCurrency || displayCurrency,
            displayCurrency,
            exchangeRates
          )
        : 0;

    await handleSaveMonthlyBudget({
      spending_budget_config: nextConfig,
      spending_budget_entries: nextEntries,
      monthly_spending_budget: Number(nextTotalInDisplay.toFixed(4)),
      monthly_spending_budget_currency: displayCurrency,
      actionType: 'endCycle',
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

        await commitHybridWrite({
          nextSnapshot: {
            ...snapshotRef.current,
            expenses: nextExpenses,
            custom_categories: nextCategories,
          },
          ops: [
            {
              entity: 'category_rename',
              action: 'rename',
              payload: { oldName, newName, nextCategories },
            },
          ],
        });
        showToast(t('toastCategoriesSynced'));
        return;
      }

      const { synced, conflicts } = await persistSettings(
        { custom_categories: nextCategories },
        ['custom_categories']
      );
      if (conflicts.length > 0) {
        showConflictToast(conflicts);
      } else {
        showToast(synced ? t('toastCategoriesSynced') : t('toastSavedOffline'));
      }
    } finally {
      setSavingCategories(false);
    }
  }

  async function handleRenameCategory(oldName, newName) {
    if (isDemoMode) {
      setExpenses((prev) =>
        prev.map((exp) =>
          exp.category === oldName ? { ...exp, category: newName } : exp
        )
      );
      if (selectedCategory === oldName) {
        setSelectedCategory(newName);
      }
      return;
    }

    const nextExpenses = snapshotRef.current.expenses.map((exp) =>
      exp.category === oldName ? { ...exp, category: newName } : exp
    );
    if (selectedCategory === oldName) {
      setSelectedCategory(newName);
    }

    await commitHybridWrite({
      nextSnapshot: {
        ...snapshotRef.current,
        expenses: nextExpenses,
      },
      ops: [
        {
          entity: 'category_rename',
          action: 'rename',
          payload: { oldName, newName },
        },
      ],
    });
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
    handleRenameCategory,
  };
}
