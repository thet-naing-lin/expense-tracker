import {
  CURRENCY_CODES,
  DEFAULT_DISPLAY_CURRENCY,
  DEFAULT_EXCHANGE_RATES,
} from './constants.js';
import { normalizeExchangeRates } from './currency.js';
import {
  DEFAULT_GOLD_SETTINGS,
  normalizeGoldSettings,
  sanitizeGoldTransactionPayload,
} from './gold.js';
import { supabase } from './supabaseClient.js';
import {
  assertClient,
  createWithFallback,
  deleteRow,
  fetchById,
  fetchPaged,
  fetchPagedRows,
  isMissingClientTimestampError,
  isMissingGoldSchemaError,
  isMissingIncomeSchemaError,
  isMissingSavingsSchemaError,
  updateWithFallback,
  wrapCategoryConstraintError,
  wrapGoldSchemaError,
  wrapIncomeSchemaError,
} from './services/crudHelpers.js';
import {
  DEFAULT_BUDGET_CONFIG,
  extractClientTimestamp,
  normalizeBudgetConfig,
  normalizeBudgetEntries,
  normalizeBudgetHistory,
  normalizeCustomCategories,
  normalizeExpenseRow,
  normalizeGoldTransactionRow,
  normalizeIncomeRow,
  normalizeSavingsGoalRow,
  normalizeSettingsRow,
  sanitizeExpensePayload,
  sanitizeIncomePayload,
  sanitizeSavingsGoalPayload,
  validateCustomCategoryInput,
} from './services/sanitizers.js';

export {
  isMissingClientTimestampError,
  isMissingGoldSchemaError,
  isMissingIncomeSchemaError,
  isMissingSavingsSchemaError,
} from './services/crudHelpers.js';

export {
  DEFAULT_BUDGET_CONFIG,
  normalizeBudgetConfig,
  normalizeBudgetEntries,
  normalizeBudgetHistory,
  normalizeCustomCategories,
  sanitizeExpensePayload,
  sanitizeIncomePayload,
  sanitizeSavingsGoalPayload,
  validateCustomCategoryInput,
} from './services/sanitizers.js';

const EXPENSE_COLUMNS_WITH_CLIENT_TS =
  'id, user_id, amount, currency, category, expense_date, note, savings_goal_id, savings_type, savings_source, client_updated_at, created_at, updated_at';
const EXPENSE_COLUMNS_WITH_SOURCE =
  'id, user_id, amount, currency, category, expense_date, note, savings_goal_id, savings_type, savings_source, created_at, updated_at';
const EXPENSE_COLUMNS_WITH_SAVINGS =
  'id, user_id, amount, currency, category, expense_date, note, savings_goal_id, savings_type, created_at, updated_at';
const EXPENSE_COLUMNS_BASE =
  'id, user_id, amount, currency, category, expense_date, note, created_at, updated_at';

export async function fetchExpenses(userId, client = supabase) {
  assertClient(client);

  const buildScopedQuery = (columns) =>
    client
      .from('expenses')
      .select(columns)
      .eq('user_id', userId)
      .order('expense_date', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });

  try {
    const rows = await fetchPagedRows(() =>
      buildScopedQuery(EXPENSE_COLUMNS_WITH_CLIENT_TS)
    );
    return {
      rows: rows.map(normalizeExpenseRow),
      schemaNeedsUpdate: false,
    };
  } catch (error) {
    if (isMissingClientTimestampError(error)) {
      try {
        const rows = await fetchPagedRows(() =>
          buildScopedQuery(EXPENSE_COLUMNS_WITH_SOURCE)
        );
        return {
          rows: rows.map(normalizeExpenseRow),
          schemaNeedsUpdate: true,
          missingClientTimestamp: true,
        };
      } catch (sourceError) {
        if (!isMissingSavingsSchemaError(sourceError)) throw sourceError;
      }
    }
    if (isMissingSavingsSchemaError(error) || isMissingClientTimestampError(error)) {
      try {
        const legacySavingsRows = await fetchPagedRows(() =>
          buildScopedQuery(EXPENSE_COLUMNS_WITH_SAVINGS)
        );
        return {
          rows: legacySavingsRows.map(normalizeExpenseRow),
          schemaNeedsUpdate: true,
        };
      } catch (legacyError) {
        if (!isMissingSavingsSchemaError(legacyError)) {
          throw legacyError;
        }
        const fallbackRows = await fetchPagedRows(() =>
          buildScopedQuery(EXPENSE_COLUMNS_BASE)
        );
        return {
          rows: fallbackRows.map(normalizeExpenseRow),
          schemaNeedsUpdate: true,
        };
      }
    }
    throw error;
  }
}

export async function fetchExpenseById(userId, expenseId, client = supabase) {
  assertClient(client);
  const runSelect = (columns) =>
    client
      .from('expenses')
      .select(columns)
      .eq('id', expenseId)
      .eq('user_id', userId)
      .maybeSingle();

  const { data, error } = await runSelect(EXPENSE_COLUMNS_WITH_CLIENT_TS);

  if (error) {
    if (isMissingClientTimestampError(error)) {
      const legacy = await runSelect(EXPENSE_COLUMNS_WITH_SOURCE);
      if (!legacy.error) {
        return legacy.data ? normalizeExpenseRow(legacy.data) : null;
      }
      if (!isMissingSavingsSchemaError(legacy.error)) throw legacy.error;
    }
    if (isMissingSavingsSchemaError(error) || isMissingClientTimestampError(error)) {
      const fallback = await runSelect(EXPENSE_COLUMNS_WITH_SAVINGS);
      if (fallback.error) throw fallback.error;
      return fallback.data ? normalizeExpenseRow(fallback.data) : null;
    }
    throw error;
  }
  return data ? normalizeExpenseRow(data) : null;
}

export async function createExpense(userId, payload, client = supabase) {
  assertClient(client);
  const clean = sanitizeExpensePayload(payload);
  const explicitId =
    typeof payload?.id === 'string' && payload.id.trim()
      ? payload.id.trim()
      : null;
  const clientUpdatedAt = extractClientTimestamp(payload);
  const rowToInsert = {
    ...(explicitId ? { id: explicitId } : {}),
    ...clean,
    ...(clientUpdatedAt ? { client_updated_at: clientUpdatedAt } : {}),
    user_id: userId,
  };
  const { data, error } = await client
    .from('expenses')
    .insert([rowToInsert])
    .select(
      clientUpdatedAt
        ? EXPENSE_COLUMNS_WITH_CLIENT_TS
        : EXPENSE_COLUMNS_WITH_SOURCE
    )
    .single();

  if (error) {
    if (isMissingClientTimestampError(error)) {
      const { client_updated_at: _omitTs, ...withoutTs } = rowToInsert;
      const retry = await client
        .from('expenses')
        .insert([withoutTs])
        .select(EXPENSE_COLUMNS_WITH_SOURCE)
        .single();
      if (!retry.error) {
        return normalizeExpenseRow({
          ...retry.data,
          client_updated_at: clientUpdatedAt,
        });
      }
      if (!isMissingSavingsSchemaError(retry.error)) {
        throw wrapCategoryConstraintError(retry.error);
      }
    }
    if (isMissingSavingsSchemaError(error) || isMissingClientTimestampError(error)) {
      const { savings_source: _omit, ...legacyClean } = clean;
      const legacyRow = explicitId
        ? { id: explicitId, ...legacyClean, user_id: userId }
        : { ...legacyClean, user_id: userId };
      const fallback = await client
        .from('expenses')
        .insert([legacyRow])
        .select(EXPENSE_COLUMNS_WITH_SAVINGS)
        .single();
      if (fallback.error) throw wrapCategoryConstraintError(fallback.error);
      return normalizeExpenseRow({
        ...fallback.data,
        savings_source: clean.savings_source,
        ...(clientUpdatedAt ? { client_updated_at: clientUpdatedAt } : {}),
      });
    }
    throw wrapCategoryConstraintError(error);
  }
  return normalizeExpenseRow(data);
}

export async function updateExpense(userId, expenseId, payload, client = supabase) {
  assertClient(client);
  const clean = sanitizeExpensePayload(payload);
  const clientUpdatedAt = extractClientTimestamp(payload);
  const patch = clientUpdatedAt
    ? { ...clean, client_updated_at: clientUpdatedAt }
    : clean;
  const { data, error } = await client
    .from('expenses')
    .update(patch)
    .eq('id', expenseId)
    .eq('user_id', userId)
    .select(
      clientUpdatedAt
        ? EXPENSE_COLUMNS_WITH_CLIENT_TS
        : EXPENSE_COLUMNS_WITH_SOURCE
    )
    .single();

  if (error) {
    if (isMissingClientTimestampError(error)) {
      const retry = await client
        .from('expenses')
        .update(clean)
        .eq('id', expenseId)
        .eq('user_id', userId)
        .select(EXPENSE_COLUMNS_WITH_SOURCE)
        .single();
      if (!retry.error) {
        return normalizeExpenseRow({
          ...retry.data,
          client_updated_at: clientUpdatedAt,
        });
      }
      if (!isMissingSavingsSchemaError(retry.error)) {
        throw wrapCategoryConstraintError(retry.error);
      }
    }
    if (isMissingSavingsSchemaError(error) || isMissingClientTimestampError(error)) {
      const { savings_source: _omit, ...legacyClean } = clean;
      const fallback = await client
        .from('expenses')
        .update(legacyClean)
        .eq('id', expenseId)
        .eq('user_id', userId)
        .select(EXPENSE_COLUMNS_WITH_SAVINGS)
        .single();
      if (fallback.error) throw wrapCategoryConstraintError(fallback.error);
      return normalizeExpenseRow({
        ...fallback.data,
        savings_source: clean.savings_source,
        ...(clientUpdatedAt ? { client_updated_at: clientUpdatedAt } : {}),
      });
    }
    throw wrapCategoryConstraintError(error);
  }
  return normalizeExpenseRow(data);
}

export async function renameCategoryInExpenses(
  userId,
  oldName,
  newName,
  client = supabase
) {
  assertClient(client);
  const { error } = await client
    .from('expenses')
    .update({ category: newName })
    .eq('user_id', userId)
    .eq('category', oldName);

  if (error) throw wrapCategoryConstraintError(error);
}

export async function deleteExpense(userId, expenseId, client = supabase) {
  return deleteRow({ client, table: 'expenses', userId, id: expenseId });
}

const GOAL_COLUMNS_WITH_CLIENT_TS =
  'id, user_id, name, target_amount, currency, color, client_updated_at, created_at, updated_at';
const GOAL_COLUMNS_LEGACY =
  'id, user_id, name, target_amount, currency, color, created_at, updated_at';

export async function fetchSavingsGoals(userId, client = supabase) {
  assertClient(client);
  const runQuery = (columns) =>
    client
      .from('savings_goals')
      .select(columns)
      .eq('user_id', userId)
      .order('created_at', { ascending: true });

  const { data, error } = await runQuery(GOAL_COLUMNS_WITH_CLIENT_TS);

  if (error) {
    if (isMissingClientTimestampError(error)) {
      const legacy = await runQuery(GOAL_COLUMNS_LEGACY);
      if (legacy.error) {
        if (isMissingSavingsSchemaError(legacy.error)) {
          return { goals: [], schemaNeedsUpdate: true };
        }
        throw legacy.error;
      }
      return {
        goals: (legacy.data || []).map(normalizeSavingsGoalRow),
        schemaNeedsUpdate: true,
        missingClientTimestamp: true,
      };
    }
    if (isMissingSavingsSchemaError(error)) {
      return { goals: [], schemaNeedsUpdate: true };
    }
    throw error;
  }

  return {
    goals: (data || []).map(normalizeSavingsGoalRow),
    schemaNeedsUpdate: false,
  };
}

export async function fetchSavingsGoalById(userId, goalId, client = supabase) {
  return fetchById({
    client,
    table: 'savings_goals',
    userId,
    id: goalId,
    columnsWithTs: GOAL_COLUMNS_WITH_CLIENT_TS,
    columnsLegacy: GOAL_COLUMNS_LEGACY,
    normalizeRow: normalizeSavingsGoalRow,
  });
}

export async function createSavingsGoal(userId, payload, client = supabase) {
  return createWithFallback({
    client,
    table: 'savings_goals',
    userId,
    payload,
    sanitizePayload: sanitizeSavingsGoalPayload,
    columnsWithTs: GOAL_COLUMNS_WITH_CLIENT_TS,
    columnsLegacy: GOAL_COLUMNS_LEGACY,
    normalizeRow: normalizeSavingsGoalRow,
  });
}

export async function updateSavingsGoal(userId, goalId, payload, client = supabase) {
  return updateWithFallback({
    client,
    table: 'savings_goals',
    userId,
    id: goalId,
    payload,
    sanitizePayload: sanitizeSavingsGoalPayload,
    columnsWithTs: GOAL_COLUMNS_WITH_CLIENT_TS,
    columnsLegacy: GOAL_COLUMNS_LEGACY,
    normalizeRow: normalizeSavingsGoalRow,
  });
}

export async function deleteSavingsGoal(userId, goalId, client = supabase) {
  return deleteRow({ client, table: 'savings_goals', userId, id: goalId });
}

const SETTINGS_COLUMNS_WITH_CLIENT_TS =
  'user_id, display_currency, exchange_rates, monthly_savings_goal, monthly_savings_goal_currency, monthly_spending_budget, monthly_spending_budget_currency, spending_budget_config, spending_budget_entries, custom_categories, gold_settings, client_updated_at, updated_at';
const SETTINGS_COLUMNS_WITHOUT_GOLD =
  'user_id, display_currency, exchange_rates, monthly_savings_goal, monthly_savings_goal_currency, monthly_spending_budget, monthly_spending_budget_currency, spending_budget_config, spending_budget_entries, custom_categories, client_updated_at, updated_at';
const SETTINGS_COLUMNS_LEGACY =
  'user_id, display_currency, exchange_rates, monthly_savings_goal, monthly_savings_goal_currency, monthly_spending_budget, monthly_spending_budget_currency, spending_budget_config, spending_budget_entries, custom_categories, updated_at';

export async function fetchUserSettings(userId, client = supabase) {
  assertClient(client);
  const { data, error } = await client
    .from('user_settings')
    .select(SETTINGS_COLUMNS_WITH_CLIENT_TS)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    if (isMissingGoldSchemaError(error)) {
      const withoutGold = await client
        .from('user_settings')
        .select(SETTINGS_COLUMNS_WITHOUT_GOLD)
        .eq('user_id', userId)
        .maybeSingle();
      if (!withoutGold.error && withoutGold.data) {
        return {
          ...normalizeSettingsRow(withoutGold.data),
          schemaNeedsUpdate: true,
        };
      }
    }
    if (isMissingClientTimestampError(error)) {
      const withoutClientTs = await client
        .from('user_settings')
        .select(SETTINGS_COLUMNS_LEGACY)
        .eq('user_id', userId)
        .maybeSingle();
      if (!withoutClientTs.error) {
        if (!withoutClientTs.data) {
          return saveUserSettings(
            userId,
            {
              display_currency: DEFAULT_DISPLAY_CURRENCY,
              exchange_rates: DEFAULT_EXCHANGE_RATES,
              monthly_savings_goal: 0,
              monthly_savings_goal_currency: DEFAULT_DISPLAY_CURRENCY,
              monthly_spending_budget: 0,
              monthly_spending_budget_currency: DEFAULT_DISPLAY_CURRENCY,
              spending_budget_config: DEFAULT_BUDGET_CONFIG,
              spending_budget_entries: [],
              custom_categories: [],
              gold_settings: DEFAULT_GOLD_SETTINGS,
            },
            client
          );
        }
        return {
          ...normalizeSettingsRow(withoutClientTs.data),
          schemaNeedsUpdate: true,
          missingClientTimestamp: true,
        };
      }
    }
    if (isMissingSavingsSchemaError(error) || isMissingClientTimestampError(error)) {
      const withLegacyBudgetFallback = await client
        .from('user_settings')
        .select(
          'user_id, display_currency, exchange_rates, monthly_savings_goal, monthly_savings_goal_currency, monthly_spending_budget, monthly_spending_budget_currency, custom_categories, updated_at'
        )
        .eq('user_id', userId)
        .maybeSingle();

      if (!withLegacyBudgetFallback.error) {
        return {
          ...normalizeSettingsRow(withLegacyBudgetFallback.data),
          schemaNeedsUpdate: true,
        };
      }

      const preBudgetFallback = await client
        .from('user_settings')
        .select(
          'user_id, display_currency, exchange_rates, monthly_savings_goal, monthly_savings_goal_currency, custom_categories, updated_at'
        )
        .eq('user_id', userId)
        .maybeSingle();

      if (!preBudgetFallback.error) {
        return {
          ...normalizeSettingsRow(preBudgetFallback.data),
          schemaNeedsUpdate: true,
        };
      }

      const midFallback = await client
        .from('user_settings')
        .select(
          'user_id, display_currency, exchange_rates, monthly_savings_goal, monthly_savings_goal_currency, updated_at'
        )
        .eq('user_id', userId)
        .maybeSingle();

      if (!midFallback.error) {
        return {
          ...normalizeSettingsRow(midFallback.data),
          schemaNeedsUpdate: true,
        };
      }

      const baseFallback = await client
        .from('user_settings')
        .select('user_id, display_currency, exchange_rates, updated_at')
        .eq('user_id', userId)
        .maybeSingle();
      if (baseFallback.error) throw baseFallback.error;
      return {
        ...normalizeSettingsRow(baseFallback.data),
        schemaNeedsUpdate: true,
      };
    }
    throw error;
  }

  if (!data) {
    return saveUserSettings(
      userId,
      {
        display_currency: DEFAULT_DISPLAY_CURRENCY,
        exchange_rates: DEFAULT_EXCHANGE_RATES,
        monthly_savings_goal: 0,
        monthly_savings_goal_currency: DEFAULT_DISPLAY_CURRENCY,
        monthly_spending_budget: 0,
        monthly_spending_budget_currency: DEFAULT_DISPLAY_CURRENCY,
        spending_budget_config: DEFAULT_BUDGET_CONFIG,
        spending_budget_entries: [],
        custom_categories: [],
        gold_settings: DEFAULT_GOLD_SETTINGS,
      },
      client
    );
  }

  return normalizeSettingsRow(data);
}

export async function saveUserSettings(
  userId,
  {
    display_currency,
    exchange_rates,
    monthly_savings_goal = 0,
    monthly_savings_goal_currency,
    monthly_spending_budget = 0,
    monthly_spending_budget_currency,
    spending_budget_config = DEFAULT_BUDGET_CONFIG,
    spending_budget_entries = [],
    custom_categories = [],
    gold_settings = DEFAULT_GOLD_SETTINGS,
    client_updated_at = null,
  },
  client = supabase
) {
  assertClient(client);
  const safeCurrency = CURRENCY_CODES.includes(display_currency)
    ? display_currency
    : DEFAULT_DISPLAY_CURRENCY;
  const safeRates = normalizeExchangeRates(exchange_rates);
  const numericGoal = Number(monthly_savings_goal);
  const safeGoal =
    Number.isFinite(numericGoal) && numericGoal >= 0
      ? Number(numericGoal.toFixed(4))
      : 0;
  const safeGoalCurrency = CURRENCY_CODES.includes(monthly_savings_goal_currency)
    ? monthly_savings_goal_currency
    : safeCurrency;
  const numericBudget = Number(monthly_spending_budget);
  const safeBudget =
    Number.isFinite(numericBudget) && numericBudget >= 0
      ? Number(numericBudget.toFixed(4))
      : 0;
  const safeBudgetCurrency = CURRENCY_CODES.includes(
    monthly_spending_budget_currency
  )
    ? monthly_spending_budget_currency
    : safeCurrency;
  const safeBudgetConfig = normalizeBudgetConfig(spending_budget_config);
  const safeBudgetEntries = normalizeBudgetEntries(spending_budget_entries);
  const safeCustomCategories = normalizeCustomCategories(custom_categories);
  const safeGoldSettings = normalizeGoldSettings(gold_settings);
  const clientUpdatedAt = extractClientTimestamp({ client_updated_at });

  const basePayloadWithoutGold = {
    user_id: userId,
    display_currency: safeCurrency,
    exchange_rates: safeRates,
    monthly_savings_goal: safeGoal,
    monthly_savings_goal_currency: safeGoalCurrency,
    monthly_spending_budget: safeBudget,
    monthly_spending_budget_currency: safeBudgetCurrency,
    spending_budget_config: safeBudgetConfig,
    spending_budget_entries: safeBudgetEntries,
    custom_categories: safeCustomCategories,
  };
  const basePayload = {
    ...basePayloadWithoutGold,
    gold_settings: safeGoldSettings,
  };
  const upsertPayload = clientUpdatedAt
    ? { ...basePayload, client_updated_at: clientUpdatedAt }
    : basePayload;

  const { data, error } = await client
    .from('user_settings')
    .upsert(upsertPayload, { onConflict: 'user_id' })
    .select(
      clientUpdatedAt
        ? SETTINGS_COLUMNS_WITH_CLIENT_TS
        : SETTINGS_COLUMNS_LEGACY
    )
    .single();

  if (error) {
    if (isMissingGoldSchemaError(error)) {
      const payloadWithoutGold = clientUpdatedAt
        ? { ...basePayloadWithoutGold, client_updated_at: clientUpdatedAt }
        : basePayloadWithoutGold;
      const retry = await client
        .from('user_settings')
        .upsert(payloadWithoutGold, { onConflict: 'user_id' })
        .select(
          clientUpdatedAt
            ? SETTINGS_COLUMNS_WITHOUT_GOLD
            : SETTINGS_COLUMNS_LEGACY
        )
        .single();
      if (!retry.error) {
        return {
          ...normalizeSettingsRow(retry.data),
          gold_settings: safeGoldSettings,
          schemaNeedsUpdate: true,
        };
      }
    }
    if (isMissingClientTimestampError(error)) {
      const retry = await client
        .from('user_settings')
        .upsert(basePayloadWithoutGold, { onConflict: 'user_id' })
        .select(SETTINGS_COLUMNS_LEGACY)
        .single();
      if (!retry.error) {
        return {
          ...normalizeSettingsRow({
            ...retry.data,
            client_updated_at: clientUpdatedAt,
          }),
          schemaNeedsUpdate: true,
        };
      }
      if (!isMissingSavingsSchemaError(retry.error)) throw retry.error;
    }
    if (isMissingSavingsSchemaError(error) || isMissingClientTimestampError(error)) {
      const withLegacyBudgetFallback = await client
        .from('user_settings')
        .upsert(
          {
            user_id: userId,
            display_currency: safeCurrency,
            exchange_rates: safeRates,
            monthly_savings_goal: safeGoal,
            monthly_savings_goal_currency: safeGoalCurrency,
            monthly_spending_budget: safeBudget,
            monthly_spending_budget_currency: safeBudgetCurrency,
            custom_categories: safeCustomCategories,
          },
          { onConflict: 'user_id' }
        )
        .select(
          'user_id, display_currency, exchange_rates, monthly_savings_goal, monthly_savings_goal_currency, monthly_spending_budget, monthly_spending_budget_currency, custom_categories, updated_at'
        )
        .single();

      if (!withLegacyBudgetFallback.error) {
        return {
          ...normalizeSettingsRow(withLegacyBudgetFallback.data),
          spending_budget_config: safeBudgetConfig,
          spending_budget_entries: safeBudgetEntries,
          schemaNeedsUpdate: true,
        };
      }

      const preBudgetFallback = await client
        .from('user_settings')
        .upsert(
          {
            user_id: userId,
            display_currency: safeCurrency,
            exchange_rates: safeRates,
            monthly_savings_goal: safeGoal,
            monthly_savings_goal_currency: safeGoalCurrency,
            custom_categories: safeCustomCategories,
          },
          { onConflict: 'user_id' }
        )
        .select(
          'user_id, display_currency, exchange_rates, monthly_savings_goal, monthly_savings_goal_currency, custom_categories, updated_at'
        )
        .single();

      if (!preBudgetFallback.error) {
        return {
          ...normalizeSettingsRow(preBudgetFallback.data),
          monthly_spending_budget: safeBudget,
          monthly_spending_budget_currency: safeBudgetCurrency,
          spending_budget_config: safeBudgetConfig,
          spending_budget_entries: safeBudgetEntries,
          schemaNeedsUpdate: true,
        };
      }

      const midFallback = await client
        .from('user_settings')
        .upsert(
          {
            user_id: userId,
            display_currency: safeCurrency,
            exchange_rates: safeRates,
            monthly_savings_goal: safeGoal,
            monthly_savings_goal_currency: safeGoalCurrency,
          },
          { onConflict: 'user_id' }
        )
        .select(
          'user_id, display_currency, exchange_rates, monthly_savings_goal, monthly_savings_goal_currency, updated_at'
        )
        .single();

      if (!midFallback.error) {
        return {
          ...normalizeSettingsRow(midFallback.data),
          monthly_spending_budget: safeBudget,
          monthly_spending_budget_currency: safeBudgetCurrency,
          spending_budget_config: safeBudgetConfig,
          spending_budget_entries: safeBudgetEntries,
          custom_categories: safeCustomCategories,
          schemaNeedsUpdate: true,
        };
      }

      const baseFallback = await client
        .from('user_settings')
        .upsert(
          {
            user_id: userId,
            display_currency: safeCurrency,
            exchange_rates: safeRates,
          },
          { onConflict: 'user_id' }
        )
        .select('user_id, display_currency, exchange_rates, updated_at')
        .single();
      if (baseFallback.error) throw baseFallback.error;
      return {
        ...normalizeSettingsRow(baseFallback.data),
        monthly_spending_budget: safeBudget,
        monthly_spending_budget_currency: safeBudgetCurrency,
        spending_budget_config: safeBudgetConfig,
        spending_budget_entries: safeBudgetEntries,
        custom_categories: safeCustomCategories,
        schemaNeedsUpdate: true,
      };
    }
    throw error;
  }

  return normalizeSettingsRow(data);
}

const INCOME_COLUMNS_WITH_CLIENT_TS =
  'id, user_id, amount, currency, source, income_date, note, saved_amount, spending_amount, savings_source, savings_goal_id, linked_savings_expense_id, linked_budget_entry_id, client_updated_at, created_at, updated_at';
const INCOME_COLUMNS =
  'id, user_id, amount, currency, source, income_date, note, saved_amount, spending_amount, savings_source, savings_goal_id, linked_savings_expense_id, linked_budget_entry_id, created_at, updated_at';

export async function fetchIncomes(userId, client = supabase) {
  return fetchPaged({
    client,
    table: 'incomes',
    userId,
    columnsWithTs: INCOME_COLUMNS_WITH_CLIENT_TS,
    columnsLegacy: INCOME_COLUMNS,
    orderBy: [
      ['income_date', { ascending: false }],
      ['created_at', { ascending: false }],
      ['id', { ascending: false }],
    ],
    normalizeRow: normalizeIncomeRow,
    isMissingSchemaError: isMissingIncomeSchemaError,
  });
}

export async function fetchIncomeById(userId, incomeId, client = supabase) {
  return fetchById({
    client,
    table: 'incomes',
    userId,
    id: incomeId,
    columnsWithTs: INCOME_COLUMNS_WITH_CLIENT_TS,
    columnsLegacy: INCOME_COLUMNS,
    normalizeRow: normalizeIncomeRow,
    wrapError: wrapIncomeSchemaError,
  });
}

export async function createIncome(userId, payload, client = supabase) {
  return createWithFallback({
    client,
    table: 'incomes',
    userId,
    payload,
    sanitizePayload: sanitizeIncomePayload,
    columnsWithTs: INCOME_COLUMNS_WITH_CLIENT_TS,
    columnsLegacy: INCOME_COLUMNS,
    normalizeRow: normalizeIncomeRow,
    wrapError: wrapIncomeSchemaError,
  });
}

export async function updateIncome(userId, incomeId, payload, client = supabase) {
  return updateWithFallback({
    client,
    table: 'incomes',
    userId,
    id: incomeId,
    payload,
    sanitizePayload: sanitizeIncomePayload,
    columnsWithTs: INCOME_COLUMNS_WITH_CLIENT_TS,
    columnsLegacy: INCOME_COLUMNS,
    normalizeRow: normalizeIncomeRow,
    wrapError: wrapIncomeSchemaError,
  });
}

export async function deleteIncome(userId, incomeId, client = supabase) {
  return deleteRow({
    client,
    table: 'incomes',
    userId,
    id: incomeId,
    wrapError: wrapIncomeSchemaError,
  });
}

const GOLD_COLUMNS_WITH_CLIENT_TS =
  'id, user_id, tx_type, weight_yway, purity, total_amount, making_fee, currency, funding_source, savings_goal_id, linked_expense_id, linked_income_id, tx_date, note, client_updated_at, created_at, updated_at';
const GOLD_COLUMNS =
  'id, user_id, tx_type, weight_yway, purity, total_amount, making_fee, currency, funding_source, savings_goal_id, linked_expense_id, linked_income_id, tx_date, note, created_at, updated_at';

export async function fetchGoldTransactions(userId, client = supabase) {
  return fetchPaged({
    client,
    table: 'gold_transactions',
    userId,
    columnsWithTs: GOLD_COLUMNS_WITH_CLIENT_TS,
    columnsLegacy: GOLD_COLUMNS,
    orderBy: [
      ['tx_date', { ascending: false }],
      ['created_at', { ascending: false }],
      ['id', { ascending: false }],
    ],
    normalizeRow: normalizeGoldTransactionRow,
    isMissingSchemaError: isMissingGoldSchemaError,
  });
}

export async function fetchGoldTransactionById(userId, txId, client = supabase) {
  return fetchById({
    client,
    table: 'gold_transactions',
    userId,
    id: txId,
    columnsWithTs: GOLD_COLUMNS_WITH_CLIENT_TS,
    columnsLegacy: GOLD_COLUMNS,
    normalizeRow: normalizeGoldTransactionRow,
    wrapError: wrapGoldSchemaError,
  });
}

export async function createGoldTransaction(userId, payload, client = supabase) {
  return createWithFallback({
    client,
    table: 'gold_transactions',
    userId,
    payload,
    sanitizePayload: sanitizeGoldTransactionPayload,
    columnsWithTs: GOLD_COLUMNS_WITH_CLIENT_TS,
    columnsLegacy: GOLD_COLUMNS,
    normalizeRow: normalizeGoldTransactionRow,
    wrapError: wrapGoldSchemaError,
  });
}

export async function updateGoldTransaction(userId, txId, payload, client = supabase) {
  return updateWithFallback({
    client,
    table: 'gold_transactions',
    userId,
    id: txId,
    payload,
    sanitizePayload: sanitizeGoldTransactionPayload,
    columnsWithTs: GOLD_COLUMNS_WITH_CLIENT_TS,
    columnsLegacy: GOLD_COLUMNS,
    normalizeRow: normalizeGoldTransactionRow,
    wrapError: wrapGoldSchemaError,
  });
}

export async function deleteGoldTransaction(userId, txId, client = supabase) {
  return deleteRow({
    client,
    table: 'gold_transactions',
    userId,
    id: txId,
    wrapError: wrapGoldSchemaError,
  });
}

/**
 * Deletes all transactional user data in foreign-key-safe child-to-parent order.
 * Optionally removes `user_settings` when `includeSettings` is true.
 */
export async function clearAllUserData(
  userId,
  { includeSettings = false } = {},
  client = supabase
) {
  assertClient(client);
  if (!userId) {
    throw new Error('User ID is required to clear data.');
  }

  const goldRes = await client
    .from('gold_transactions')
    .delete()
    .eq('user_id', userId);
  if (goldRes.error && !isMissingGoldSchemaError(goldRes.error)) {
    throw goldRes.error;
  }

  const incRes = await client.from('incomes').delete().eq('user_id', userId);
  if (incRes.error && !isMissingIncomeSchemaError(incRes.error)) {
    throw incRes.error;
  }

  const expRes = await client.from('expenses').delete().eq('user_id', userId);
  if (expRes.error) {
    throw expRes.error;
  }

  const goalRes = await client
    .from('savings_goals')
    .delete()
    .eq('user_id', userId);
  if (goalRes.error && !isMissingSavingsSchemaError(goalRes.error)) {
    throw goalRes.error;
  }

  if (includeSettings) {
    const settingsRes = await client
      .from('user_settings')
      .delete()
      .eq('user_id', userId);
    if (settingsRes.error) {
      throw settingsRes.error;
    }
  }
}

/**
 * Permanently deletes the currently authenticated Supabase Auth user via the
 * `delete-account` Edge Function (which cascades all user tables).
 */
export async function deleteCurrentUserAccount(client = supabase) {
  assertClient(client);
  if (!client.functions || typeof client.functions.invoke !== 'function') {
    throw new Error(
      'Account deletion requires deploying the Supabase "delete-account" Edge Function.'
    );
  }

  const { data, error } = await client.functions.invoke('delete-account', {
    method: 'POST',
  });

  if (error) {
    let serverMessage = '';
    const status = error?.context?.status;
    if (error?.context && typeof error.context.json === 'function') {
      try {
        const body = await error.context.json();
        if (body?.error) serverMessage = String(body.error);
      } catch {
        // Ignore non-JSON error bodies
      }
    }

    if (
      status === 404 ||
      error?.name === 'FunctionsFetchError' ||
      /not found|failed to send a request/i.test(error?.message || '')
    ) {
      throw new Error(
        'The "delete-account" Supabase Edge Function is not deployed or unreachable. Deploy supabase/functions/delete-account first.'
      );
    }

    throw new Error(
      serverMessage || error?.message || 'Failed to delete account.'
    );
  }

  return data;
}
