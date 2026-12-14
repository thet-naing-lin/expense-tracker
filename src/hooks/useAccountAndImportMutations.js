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
  normalizeBudgetConfig,
  normalizeBudgetEntries,
  normalizeCustomCategories,
  sanitizeExpensePayload,
  sanitizeIncomePayload,
  sanitizeSavingsGoalPayload,
  saveUserSettings,
} from '../lib/expenseService.js';
import { getCurrentYearMonth } from '../lib/expenses.js';
import {
  DEFAULT_GOLD_SETTINGS,
  normalizeGoldSettings,
  sanitizeGoldTransactionPayload,
  sortGoldTransactionsNewestFirst,
} from '../lib/gold.js';
import {
  clearCachedSnapshot,
  clearOfflineSession,
  clearOutboxForUser,
  generateUuid,
  saveCachedSnapshot,
} from '../lib/offlineDb.js';
import { supabase } from '../lib/supabaseClient.js';
import {
  createDefaultSettingsSnapshot,
  isNavigatorOnline,
} from '../lib/syncEngine.js';
import {
  computeUpdatedBudgetSettings,
  sortExpensesNewestFirst,
  sortIncomesNewestFirst,
} from '../lib/workspaceUtils.js';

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
      const baseMs = Date.now();
      const existingGoalsList = isDemoMode
        ? savingsGoals
        : snapshotRef.current.savingsGoals;

      const goalIdMap = new Map();
      const goalNameMap = new Map();
      for (const g of existingGoalsList) {
        if (g?.id) goalIdMap.set(g.id, g.id);
        if (g?.name && g?.id) {
          goalNameMap.set(g.name.trim().toLowerCase(), g.id);
        }
      }

      const newGoals = [];
      const goalOps = [];
      importedGoals.forEach((raw, idx) => {
        const clean = sanitizeSavingsGoalPayload(raw);
        const lowerName = clean.name.trim().toLowerCase();
        if (raw?.sourceId && goalIdMap.has(raw.sourceId)) {
          goalNameMap.set(lowerName, goalIdMap.get(raw.sourceId));
          return;
        }
        if (goalNameMap.has(lowerName)) {
          if (raw?.sourceId) {
            goalIdMap.set(raw.sourceId, goalNameMap.get(lowerName));
          }
          return;
        }

        const nowIso = raw?.created_at || new Date(baseMs + idx).toISOString();
        const id = isDemoMode
          ? `demo-imp-goal-${baseMs}-${idx}`
          : generateUuid();
        const record = {
          id,
          user_id: isDemoMode ? 'demo-user' : activeUserId,
          ...clean,
          created_at: nowIso,
          updated_at: nowIso,
        };
        newGoals.push(record);
        if (raw?.sourceId) goalIdMap.set(raw.sourceId, id);
        goalNameMap.set(lowerName, id);
        if (!isDemoMode) {
          goalOps.push({
            entity: 'savings_goal',
            action: 'create',
            recordId: id,
            payload: clean,
            clientUpdatedAt: nowIso,
          });
        }
      });

      const resolveTargetGoalId = (raw) => {
        if (raw?.savings_goal_id && goalIdMap.has(raw.savings_goal_id)) {
          return goalIdMap.get(raw.savings_goal_id);
        }
        const nameKey = String(raw?.savings_goal_name ?? '')
          .trim()
          .toLowerCase();
        if (nameKey && goalNameMap.has(nameKey)) {
          return goalNameMap.get(nameKey);
        }
        return null;
      };

      const expenseIdMap = new Map();
      const newExpenses = [];
      const expenseOps = [];
      importedExpenses.forEach((raw, idx) => {
        const mappedGoalId = resolveTargetGoalId(raw);
        const clean = sanitizeExpensePayload({
          ...raw,
          savings_goal_id: mappedGoalId,
        });
        const nowIso =
          raw?.created_at ||
          new Date(baseMs + importedGoals.length + idx).toISOString();
        const id = isDemoMode
          ? `demo-imp-${baseMs}-${idx}`
          : generateUuid();
        if (raw?.sourceId) {
          expenseIdMap.set(raw.sourceId, id);
        }
        const record = {
          id,
          user_id: isDemoMode ? 'demo-user' : activeUserId,
          ...clean,
          created_at: nowIso,
          updated_at: nowIso,
        };
        newExpenses.push(record);
        if (!isDemoMode) {
          expenseOps.push({
            entity: 'expense',
            action: 'create',
            recordId: id,
            payload: clean,
            clientUpdatedAt: nowIso,
          });
        }
      });

      const budgetIdMap = new Map();
      const currentBudgetEntries = isDemoMode
        ? spendingBudgetEntries
        : snapshotRef.current.settings?.spending_budget_entries ||
          spendingBudgetEntries;
      const existingBudgetIds = new Set(
        currentBudgetEntries.map((entry) => entry?.id).filter(Boolean)
      );
      const mergedBudgetEntries = [...currentBudgetEntries];
      let budgetEntriesAdded = 0;

      const remapBudgetEntryId = (rawId, idx) => {
        if (typeof rawId === 'string') {
          if (rawId.startsWith('budget-sav-')) {
            const oldExpId = rawId.slice('budget-sav-'.length);
            if (expenseIdMap.has(oldExpId)) {
              return `budget-sav-${expenseIdMap.get(oldExpId)}`;
            }
          }
          if (rawId && !existingBudgetIds.has(rawId)) {
            return rawId;
          }
        }
        return isDemoMode
          ? `budget-imp-${baseMs}-${idx}`
          : `budget-${generateUuid()}`;
      };

      importedBudgetEntries.forEach((raw, idx) => {
        const nextId = remapBudgetEntryId(raw?.id, idx);
        if (raw?.id) {
          budgetIdMap.set(raw.id, nextId);
        }
        if (!existingBudgetIds.has(nextId)) {
          existingBudgetIds.add(nextId);
          mergedBudgetEntries.push({
            id: nextId,
            amount: Number(raw.amount),
            currency: raw.currency || displayCurrency,
            entry_date: raw.entry_date,
            note: raw.note || '',
            created_at:
              raw.created_at ||
              new Date(
                baseMs + importedGoals.length + importedExpenses.length + idx
              ).toISOString(),
            ...(raw.cycle_id ? { cycle_id: raw.cycle_id } : {}),
          });
          budgetEntriesAdded += 1;
        }
      });

      const incomeIdMap = new Map();
      const newIncomes = [];
      const incomeOps = [];
      importedIncomes.forEach((raw, idx) => {
        const mappedGoalId = resolveTargetGoalId(raw);
        const mappedLinkedSavId =
          raw?.linked_savings_expense_id &&
          expenseIdMap.has(raw.linked_savings_expense_id)
            ? expenseIdMap.get(raw.linked_savings_expense_id)
            : null;
        let mappedLinkedBudgetId = null;
        if (raw?.linked_budget_entry_id) {
          if (budgetIdMap.has(raw.linked_budget_entry_id)) {
            mappedLinkedBudgetId = budgetIdMap.get(raw.linked_budget_entry_id);
          } else if (
            typeof raw.linked_budget_entry_id === 'string' &&
            existingBudgetIds.has(raw.linked_budget_entry_id)
          ) {
            mappedLinkedBudgetId = raw.linked_budget_entry_id;
          }
        }

        const clean = sanitizeIncomePayload({
          ...raw,
          savings_goal_id: mappedGoalId,
          linked_savings_expense_id: mappedLinkedSavId,
          linked_budget_entry_id: mappedLinkedBudgetId,
        });
        const nowIso =
          raw?.created_at ||
          new Date(
            baseMs +
              importedGoals.length +
              importedExpenses.length +
              importedBudgetEntries.length +
              idx
          ).toISOString();
        const id = isDemoMode
          ? `demo-imp-inc-${baseMs}-${idx}`
          : generateUuid();
        if (raw?.sourceId) {
          incomeIdMap.set(raw.sourceId, id);
        }
        const record = {
          id,
          user_id: isDemoMode ? 'demo-user' : activeUserId,
          ...clean,
          created_at: nowIso,
          updated_at: nowIso,
        };
        newIncomes.push(record);
        if (!isDemoMode) {
          incomeOps.push({
            entity: 'income',
            action: 'create',
            recordId: id,
            payload: clean,
            clientUpdatedAt: nowIso,
          });
        }
      });

      // Fix budget-inc-<incomeId> IDs if any imported income had a linked budget entry
      newIncomes.forEach((inc) => {
        if (!inc.linked_budget_entry_id) return;
        const idx = mergedBudgetEntries.findIndex(
          (entry) => entry.id === inc.linked_budget_entry_id
        );
        if (idx >= 0 && mergedBudgetEntries[idx].id.startsWith('budget-inc-')) {
          const desiredId = `budget-inc-${inc.id}`;
          if (!existingBudgetIds.has(desiredId)) {
            existingBudgetIds.add(desiredId);
            mergedBudgetEntries[idx] = {
              ...mergedBudgetEntries[idx],
              id: desiredId,
            };
            inc.linked_budget_entry_id = desiredId;
          }
        }
      });

      const newGoldTransactions = [];
      const goldOps = [];
      importedGold.forEach((raw, idx) => {
        const mappedGoalId = resolveTargetGoalId(raw);
        const mappedLinkedExpId =
          raw?.linked_expense_id && expenseIdMap.has(raw.linked_expense_id)
            ? expenseIdMap.get(raw.linked_expense_id)
            : null;
        const mappedLinkedIncId =
          raw?.linked_income_id && incomeIdMap.has(raw.linked_income_id)
            ? incomeIdMap.get(raw.linked_income_id)
            : null;

        const clean = sanitizeGoldTransactionPayload({
          ...raw,
          savings_goal_id: mappedGoalId,
          linked_expense_id: mappedLinkedExpId,
          linked_income_id: mappedLinkedIncId,
        });
        const nowIso =
          raw?.created_at ||
          new Date(
            baseMs +
              importedGoals.length +
              importedExpenses.length +
              importedBudgetEntries.length +
              importedIncomes.length +
              idx
          ).toISOString();
        const id = isDemoMode
          ? `demo-imp-gold-${baseMs}-${idx}`
          : generateUuid();
        const record = {
          id,
          user_id: isDemoMode ? 'demo-user' : activeUserId,
          ...clean,
          created_at: nowIso,
          updated_at: nowIso,
        };
        newGoldTransactions.push(record);
        if (!isDemoMode) {
          goldOps.push({
            entity: 'gold_transaction',
            action: 'create',
            recordId: id,
            payload: clean,
            clientUpdatedAt: nowIso,
          });
        }
      });

      // Merge settings if restoring JSON workspace settings or if budget entries were imported
      let nextSettingsOverrides = null;
      const shouldUpdateSettings =
        Boolean(importedSettings) || budgetEntriesAdded > 0;
      if (shouldUpdateSettings) {
        const normalizedMergedEntries = normalizeBudgetEntries(
          mergedBudgetEntries
        );
        const budgetSummary =
          normalizedMergedEntries.length > 0
            ? computeUpdatedBudgetSettings({
                nextEntries: normalizedMergedEntries,
                spendingBudgetConfig,
                todayDate,
                displayCurrency,
                exchangeRates,
              })
            : null;

        nextSettingsOverrides = {};
        if (importedSettings) {
          if (importedSettings.display_currency) {
            nextSettingsOverrides.display_currency =
              importedSettings.display_currency;
          }
          if (
            importedSettings.exchange_rates &&
            typeof importedSettings.exchange_rates === 'object'
          ) {
            nextSettingsOverrides.exchange_rates = {
              ...DEFAULT_EXCHANGE_RATES,
              ...exchangeRates,
              ...importedSettings.exchange_rates,
              USD: 1,
            };
          }
          if (Number(importedSettings.monthly_savings_goal) >= 0) {
            nextSettingsOverrides.monthly_savings_goal = Number(
              importedSettings.monthly_savings_goal
            );
            nextSettingsOverrides.monthly_savings_goal_currency =
              importedSettings.monthly_savings_goal_currency ||
              importedSettings.display_currency ||
              displayCurrency;
          }
          if (Array.isArray(importedSettings.custom_categories)) {
            nextSettingsOverrides.custom_categories = normalizeCustomCategories([
              ...customCategories,
              ...importedSettings.custom_categories,
            ]);
          }
          if (importedSettings.gold_settings) {
            const importedGoldSettings = normalizeGoldSettings(
              importedSettings.gold_settings
            );
            nextSettingsOverrides.gold_settings = normalizeGoldSettings({
              target_yway:
                importedGoldSettings.target_yway > 0
                  ? importedGoldSettings.target_yway
                  : goldSettings.target_yway,
              prices_by_purity: {
                ...(goldSettings?.prices_by_purity || {}),
                ...(importedGoldSettings.prices_by_purity || {}),
              },
            });
          }
          if (importedSettings.spending_budget_config) {
            nextSettingsOverrides.spending_budget_config =
              normalizeBudgetConfig(importedSettings.spending_budget_config);
          }
          if (
            !budgetSummary &&
            Number(importedSettings.monthly_spending_budget) > 0
          ) {
            nextSettingsOverrides.monthly_spending_budget = Number(
              importedSettings.monthly_spending_budget
            );
            nextSettingsOverrides.monthly_spending_budget_currency =
              importedSettings.monthly_spending_budget_currency ||
              importedSettings.display_currency ||
              displayCurrency;
          }
        }

        if (budgetSummary) {
          nextSettingsOverrides.spending_budget_entries =
            budgetSummary.spending_budget_entries;
          nextSettingsOverrides.monthly_spending_budget =
            budgetSummary.monthly_spending_budget;
          nextSettingsOverrides.monthly_spending_budget_currency =
            budgetSummary.monthly_spending_budget_currency;
        }
      }

      const totalCount =
        newGoals.length +
        newExpenses.length +
        newIncomes.length +
        newGoldTransactions.length +
        budgetEntriesAdded;
      const toastCount = totalCount > 0 ? totalCount : 1;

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
        showToast(t('toastImportedRecords', { count: toastCount }));
        return;
      }

      // Queue in strict FK parent -> child order
      const ops = [...goalOps, ...expenseOps, ...incomeOps, ...goldOps];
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
      showToast(
        synced
          ? t('toastImportedRecords', { count: toastCount })
          : t('toastImportedOffline', { count: toastCount })
      );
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
