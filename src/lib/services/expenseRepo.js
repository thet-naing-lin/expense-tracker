import { supabase } from '../supabaseClient.js';
import {
  assertClient,
  createWithFallback,
  deleteRow,
  fetchById,
  fetchPagedRows,
  isMissingClientTimestampError,
  isMissingSavingsSchemaError,
  updateWithFallback,
  wrapCategoryConstraintError,
} from './crudHelpers.js';
import {
  extractClientTimestamp,
  normalizeExpenseRow,
  normalizeSavingsGoalRow,
  sanitizeExpensePayload,
  sanitizeSavingsGoalPayload,
} from './sanitizers.js';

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
