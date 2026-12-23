import { useState } from 'react';
import {
  DEFAULT_DISPLAY_CURRENCY,
  DEFAULT_EXCHANGE_RATES,
} from '../lib/constants.js';
import {
  createInitialDemoExpenses,
  createInitialDemoGoldTransactions,
  createInitialDemoIncomes,
  createInitialDemoSavingsGoals,
  createInitialDemoSettings,
} from '../lib/demoData.js';
import {
  clearAllUserData,
  DEFAULT_BUDGET_CONFIG,
  deleteCurrentUserAccount,
  saveUserSettings,
} from '../lib/expenseService.js';
import { getCurrentYearMonth } from '../lib/expenses.js';
import {
  DEFAULT_GOLD_SETTINGS,
  normalizeGoldSettings,
  sortGoldTransactionsNewestFirst,
} from '../lib/gold.js';
import {
  clearCachedSnapshot,
  clearOfflineSession,
  clearOutboxForUser,
  saveCachedSnapshot,
} from '../lib/offlineDb.js';
import { supabase } from '../lib/supabaseClient.js';
import {
  createDefaultSettingsSnapshot,
  isNavigatorOnline,
} from '../lib/syncEngine.js';
import {
  sortExpensesNewestFirst,
  sortIncomesNewestFirst,
} from '../lib/workspaceUtils.js';
import { buildImportExecutionPlan } from './importExecutor.js';
import { notifyMutationOutcome } from './mutationHelpers.js';
import { trackEvent } from '../lib/usageTracker.js';

export function useAccountAndImportMutations({
  workspace,
  t,
  showToast,
  todayDate,
  setExportModalOpen,
  setAccountModalOpen,
  onResetFilters,
}) {
  const {
    isDemoMode,
    session,
    setSession,
    setOfflineSession,
    activeUserId,
    activeUserEmail,
    setPendingSyncCount,
    setExpenses,
    setIncomes,
    savingsGoals,
    setSavingsGoals,
    setGoldTransactions,
    customCategories,
    setCustomCategories,
    goldSettings,
    setGoldSettings,
    displayCurrency,
    setDisplayCurrency,
    exchangeRates,
    setExchangeRates,
    setMonthlySavingsGoal,
    setMonthlySavingsGoalCurrency,
    setMonthlySpendingBudget,
    setMonthlySpendingBudgetCurrency,
    spendingBudgetConfig,
    setSpendingBudgetConfig,
    spendingBudgetEntries,
    setSpendingBudgetEntries,
    snapshotRef,
    lastSyncedSettingsRef,
    resetAccountState,
    applySnapshotToState,
    commitHybridWrite,
    buildNextSettings,
  } = workspace;

  const [importingData, setImportingData] = useState(false);
  const [clearingData, setClearingData] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  async function handleImportData({
    expenses: importedExpenses = [],
    incomes: importedIncomes = [],
    savingsGoals: importedGoals = [],
    goldTransactions: importedGold = [],
    budgetEntries: importedBudgetEntries = [],
    settings: importedSettings = null,
  } = {}) {
    if (
      importedExpenses.length === 0 &&
      importedIncomes.length === 0 &&
      importedGoals.length === 0 &&
      importedGold.length === 0 &&
      importedBudgetEntries.length === 0 &&
      !importedSettings
    ) {
      return;
    }

    setImportingData(true);
    try {
      const existingGoalsList = isDemoMode
        ? savingsGoals
        : snapshotRef.current.savingsGoals;
      const currentBudgetEntries = isDemoMode
        ? spendingBudgetEntries
        : snapshotRef.current.settings?.spending_budget_entries ||
          spendingBudgetEntries;

      const {
        newGoals,
        newExpenses,
        newIncomes,
        newGoldTransactions,
        nextSettingsOverrides,
        recordOps,
        toastCount,
      } = buildImportExecutionPlan({
        importedExpenses,
        importedIncomes,
        importedGoals,
        importedGold,
        importedBudgetEntries,
        importedSettings,
        isDemoMode,
        activeUserId,
        existingGoalsList,
        currentBudgetEntries,
        customCategories,
        goldSettings,
        displayCurrency,
        exchangeRates,
        spendingBudgetConfig,
        todayDate,
      });

      if (isDemoMode) {
        if (newGoals.length > 0) {
          setSavingsGoals((prev) => [...prev, ...newGoals]);
        }
        if (newExpenses.length > 0) {
          setExpenses((prev) => sortExpensesNewestFirst([...newExpenses, ...prev]));
        }
        if (newIncomes.length > 0) {
          setIncomes((prev) => sortIncomesNewestFirst([...newIncomes, ...prev]));
        }
        if (newGoldTransactions.length > 0) {
          setGoldTransactions((prev) =>
            sortGoldTransactionsNewestFirst([...newGoldTransactions, ...prev])
          );
        }
        if (nextSettingsOverrides) {
          if (nextSettingsOverrides.display_currency) {
            setDisplayCurrency(nextSettingsOverrides.display_currency);
          }
          if (nextSettingsOverrides.exchange_rates) {
            setExchangeRates(nextSettingsOverrides.exchange_rates);
          }
          if (nextSettingsOverrides.monthly_savings_goal !== undefined) {
            setMonthlySavingsGoal(nextSettingsOverrides.monthly_savings_goal);
          }
          if (nextSettingsOverrides.monthly_savings_goal_currency) {
            setMonthlySavingsGoalCurrency(
              nextSettingsOverrides.monthly_savings_goal_currency
            );
          }
          if (nextSettingsOverrides.custom_categories) {
            setCustomCategories(nextSettingsOverrides.custom_categories);
          }
          if (nextSettingsOverrides.gold_settings) {
            setGoldSettings(nextSettingsOverrides.gold_settings);
          }
          if (nextSettingsOverrides.spending_budget_config) {
            setSpendingBudgetConfig(
              nextSettingsOverrides.spending_budget_config
            );
          }
          if (nextSettingsOverrides.spending_budget_entries) {
            setSpendingBudgetEntries(
              nextSettingsOverrides.spending_budget_entries
            );
          }
          if (nextSettingsOverrides.monthly_spending_budget !== undefined) {
            setMonthlySpendingBudget(
              nextSettingsOverrides.monthly_spending_budget
            );
          }
          if (nextSettingsOverrides.monthly_spending_budget_currency) {
            setMonthlySpendingBudgetCurrency(
              nextSettingsOverrides.monthly_spending_budget_currency
            );
          }
        }
        setExportModalOpen(false);
        trackEvent('data/imported', 'Data Imported');
        showToast(t('toastImportedRecords', { count: toastCount }));
        return;
      }

      const ops = [...recordOps];
      let nextSettings = snapshotRef.current.settings;
      if (nextSettingsOverrides) {
        nextSettings = buildNextSettings(nextSettingsOverrides);
        ops.push({
          entity: 'user_settings',
          action: 'upsert',
          payload: nextSettings,
          baseData:
            lastSyncedSettingsRef.current || snapshotRef.current.settings,
          changedKeys: Object.keys(nextSettingsOverrides),
          clientUpdatedAt: nextSettings.updated_at,
        });
      }

      const nextGoals = [...snapshotRef.current.savingsGoals, ...newGoals];
      const nextExpenses = [...newExpenses, ...snapshotRef.current.expenses];
      const nextIncomes = [...newIncomes, ...snapshotRef.current.incomes];
      const nextGold = [
        ...newGoldTransactions,
        ...(snapshotRef.current.goldTransactions || []),
      ];

      const { synced } = await commitHybridWrite({
        nextSnapshot: {
          ...snapshotRef.current,
          savingsGoals: nextGoals,
          expenses: nextExpenses,
          incomes: nextIncomes,
          goldTransactions: nextGold,
          settings: nextSettings,
        },
        ops,
        fromServerSettings: Boolean(nextSettingsOverrides),
      });

      setExportModalOpen(false);
      trackEvent('data/imported', 'Data Imported');
      notifyMutationOutcome({
        synced,
        successMessage: t('toastImportedRecords', { count: toastCount }),
        offlineMessage: t('toastImportedOffline', { count: toastCount }),
        t,
        showToast,
      });
    } finally {
      setImportingData(false);
    }
  }

  async function handleClearData({ includeSettings = false } = {}) {
    setClearingData(true);
    try {
      if (isDemoMode) {
        setExpenses([]);
        setIncomes([]);
        setSavingsGoals([]);
        setGoldTransactions([]);
        setSpendingBudgetEntries([]);
        setMonthlySpendingBudget(0);
        if (includeSettings) {
          setCustomCategories([]);
          setGoldSettings(DEFAULT_GOLD_SETTINGS);
          setDisplayCurrency(DEFAULT_DISPLAY_CURRENCY);
          setExchangeRates(DEFAULT_EXCHANGE_RATES);
          setMonthlySavingsGoal(0);
          setMonthlySavingsGoalCurrency(DEFAULT_DISPLAY_CURRENCY);
          setMonthlySpendingBudgetCurrency(DEFAULT_DISPLAY_CURRENCY);
          setSpendingBudgetConfig(DEFAULT_BUDGET_CONFIG);
        }
        onResetFilters?.();
        setAccountModalOpen(false);
        trackEvent('data/cleared', 'Data Cleared');
        showToast(t('toastDataCleared'));
        return;
      }

      if (!isNavigatorOnline() || !session?.user?.id) {
        throw new Error(t('offlineDangerDisabledHint'));
      }

      await clearAllUserData(activeUserId, { includeSettings });

      let nextSettings;
      if (includeSettings) {
        nextSettings = createDefaultSettingsSnapshot();
      } else {
        const preservedSettings = buildNextSettings({
          spending_budget_entries: [],
          monthly_spending_budget: 0,
          spending_budget_config: {
            ...spendingBudgetConfig,
            history: [],
          },
        });
        const saved = await saveUserSettings(activeUserId, preservedSettings);
        nextSettings = saved?.settings || preservedSettings;
      }

      await clearOutboxForUser(activeUserId);
      setPendingSyncCount(0);

      const nextSnapshot = {
        userId: activeUserId,
        email: activeUserEmail,
        expenses: [],
        incomes: [],
        savingsGoals: [],
        goldTransactions: [],
        settings: nextSettings,
        schemaNeedsUpdate: snapshotRef.current.schemaNeedsUpdate,
        missingClientTimestamp: snapshotRef.current.missingClientTimestamp,
        lastSyncedAt: new Date().toISOString(),
      };

      applySnapshotToState(nextSnapshot, { fromServer: true });
      await saveCachedSnapshot(activeUserId, nextSnapshot);
      onResetFilters?.();
      setAccountModalOpen(false);
      trackEvent('data/cleared', 'Data Cleared');
      showToast(t('toastDataCleared'));
    } finally {
      setClearingData(false);
    }
  }

  function handleRestoreDemoData() {
    if (!isDemoMode) return;
    const demoSettings = createInitialDemoSettings();
    setExpenses(sortExpensesNewestFirst(createInitialDemoExpenses()));
    setIncomes(sortIncomesNewestFirst(createInitialDemoIncomes()));
    setSavingsGoals(createInitialDemoSavingsGoals());
    setGoldTransactions(
      sortGoldTransactionsNewestFirst(createInitialDemoGoldTransactions())
    );
    setCustomCategories(demoSettings.custom_categories || []);
    setGoldSettings(normalizeGoldSettings(demoSettings.gold_settings));
    setDisplayCurrency(demoSettings.display_currency);
    setExchangeRates(demoSettings.exchange_rates);
    setMonthlySavingsGoal(demoSettings.monthly_savings_goal);
    setMonthlySavingsGoalCurrency(demoSettings.monthly_savings_goal_currency);
    setMonthlySpendingBudget(demoSettings.monthly_spending_budget ?? 0);
    setMonthlySpendingBudgetCurrency(
      demoSettings.monthly_spending_budget_currency ||
        demoSettings.display_currency
    );
    setSpendingBudgetConfig(
      demoSettings.spending_budget_config || DEFAULT_BUDGET_CONFIG
    );
    setSpendingBudgetEntries(demoSettings.spending_budget_entries || []);
    onResetFilters?.(getCurrentYearMonth());
    setAccountModalOpen(false);
    trackEvent('demo/restored', 'Demo Data Restored');
    showToast(t('toastDemoRestored'));
  }

  async function handleChangePassword(newPassword) {
    if (isDemoMode || !supabase) return;
    if (!isNavigatorOnline() || !session?.user?.id) {
      throw new Error(t('offlineDangerDisabledHint'));
    }

    setChangingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) throw error;
      showToast(t('toastPasswordUpdated'));
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleDeleteAccount() {
    if (isDemoMode) return;
    if (!isNavigatorOnline() || !session?.user?.id) {
      throw new Error(t('offlineDangerDisabledHint'));
    }

    const deletingUserId = activeUserId;
    setDeletingAccount(true);
    try {
      await deleteCurrentUserAccount();

      if (deletingUserId) {
        await clearOutboxForUser(deletingUserId);
        await clearCachedSnapshot(deletingUserId);
      }
      await clearOfflineSession();
      if (supabase) {
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      }

      setAccountModalOpen(false);
      setOfflineSession(null);
      setSession(null);
      resetAccountState();
      onResetFilters?.();
      trackEvent('account/deleted', 'Account Deleted');
      showToast(t('toastAccountDeleted'));
    } finally {
      setDeletingAccount(false);
    }
  }

  return {
    importingData,
    clearingData,
    changingPassword,
    deletingAccount,
    handleImportData,
    handleClearData,
    handleRestoreDemoData,
    handleChangePassword,
    handleDeleteAccount,
  };
}
