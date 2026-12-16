import { DEFAULT_EXCHANGE_RATES } from '../lib/constants.js';
import {
  normalizeBudgetConfig,
  normalizeBudgetEntries,
  normalizeCustomCategories,
  sanitizeExpensePayload,
  sanitizeIncomePayload,
  sanitizeSavingsGoalPayload,
} from '../lib/expenseService.js';
import {
  normalizeGoldSettings,
  sanitizeGoldTransactionPayload,
} from '../lib/gold.js';
import { generateUuid } from '../lib/offlineDb.js';
import { computeUpdatedBudgetSettings } from '../lib/workspaceUtils.js';

/**
 * Remaps imported IDs (goals, expenses, budget entries, incomes, gold transactions),
 * resolves foreign-key links, merges settings overrides, and builds queued outbox ops.
 */
export function buildImportExecutionPlan({
  importedExpenses = [],
  importedIncomes = [],
  importedGoals = [],
  importedGold = [],
  importedBudgetEntries = [],
  importedSettings = null,
  isDemoMode = false,
  activeUserId = null,
  existingGoalsList = [],
  currentBudgetEntries = [],
  customCategories = [],
  goldSettings = {},
  displayCurrency = 'USD',
  exchangeRates = DEFAULT_EXCHANGE_RATES,
  spendingBudgetConfig = null,
  todayDate,
  createUuid = generateUuid,
} = {}) {
  const baseMs = Date.now();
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
      : createUuid();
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
    const id = isDemoMode ? `demo-imp-${baseMs}-${idx}` : createUuid();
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
      : `budget-${createUuid()}`;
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
    const id = isDemoMode ? `demo-imp-inc-${baseMs}-${idx}` : createUuid();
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
    const id = isDemoMode ? `demo-imp-gold-${baseMs}-${idx}` : createUuid();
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
    const normalizedMergedEntries = normalizeBudgetEntries(mergedBudgetEntries);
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
        nextSettingsOverrides.spending_budget_config = normalizeBudgetConfig(
          importedSettings.spending_budget_config
        );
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

  return {
    newGoals,
    newExpenses,
    newIncomes,
    newGoldTransactions,
    nextSettingsOverrides,
    // Queue in strict FK parent -> child order
    recordOps: [...goalOps, ...expenseOps, ...incomeOps, ...goldOps],
    toastCount: totalCount > 0 ? totalCount : 1,
  };
}
