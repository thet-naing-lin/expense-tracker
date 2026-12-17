import { extractClientTimestamp } from './sanitizers.js';

export function assertClient(client) {
  if (!client) {
    throw new Error(
      'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.'
    );
  }
}

export function isMissingClientTimestampError(error) {
  const code = String(error?.code || '');
  const message = String(error?.message || '').toLowerCase();
  return (
    (code === '42703' || code === 'PGRST204') &&
    message.includes('client_updated_at')
  );
}

const MISSING_SCHEMA_CODES = new Set(['42703', '42P01', 'PGRST204', 'PGRST205']);

const INCOME_SCHEMA_TOKENS = [
  'incomes',
  'linked_savings_expense_id',
  'linked_budget_entry_id',
];
const GOLD_SCHEMA_TOKENS = ['gold_transactions', 'gold_settings'];
const SAVINGS_SCHEMA_TOKENS = [
  'savings_goals',
  'savings_goal_id',
  'savings_type',
  'savings_source',
  'monthly_savings_goal',
  'monthly_spending_budget',
  'spending_budget_config',
  'spending_budget_entries',
  'custom_categories',
];

export function isMissingSchemaErrorFor(error, tokens) {
  const code = String(error?.code || '');
  if (!MISSING_SCHEMA_CODES.has(code)) return false;
  const message = String(error?.message || '').toLowerCase();
  return tokens.some((token) => message.includes(token));
}

export function isMissingIncomeSchemaError(error) {
  return isMissingSchemaErrorFor(error, INCOME_SCHEMA_TOKENS);
}

export function isMissingGoldSchemaError(error) {
  return isMissingSchemaErrorFor(error, GOLD_SCHEMA_TOKENS);
}

export function isMissingSavingsSchemaError(error) {
  return isMissingSchemaErrorFor(error, SAVINGS_SCHEMA_TOKENS);
}

export function wrapCategoryConstraintError(error) {
  const msg = String(error?.message || '');
  if (
    String(error?.code || '') === '23514' &&
    msg.toLowerCase().includes('category')
  ) {
    return new Error(
      'Custom categories require running the updated schema.sql in your Supabase SQL Editor first.'
    );
  }
  return error;
}

export function wrapIncomeSchemaError(error) {
  if (isMissingIncomeSchemaError(error)) {
    return new Error(
      'Income tracking requires running the updated schema.sql in your Supabase SQL Editor first.'
    );
  }
  return error;
}

export function wrapGoldSchemaError(error) {
  if (isMissingGoldSchemaError(error)) {
    return new Error(
      'Gold Vault requires running the updated schema.sql in your Supabase SQL Editor first.'
    );
  }
  return error;
}

const DEFAULT_PAGE_SIZE = 1000;

/**
 * Fetches all rows from a Supabase query builder in range chunks so large
 * ledgers are not truncated at PostgREST's default 1000-row limit.
 */
export async function fetchPagedRows(buildQuery, pageSize = DEFAULT_PAGE_SIZE) {
  const allRows = [];
  let from = 0;

  while (true) {
    const query = buildQuery();
    if (typeof query.range !== 'function') {
      const { data, error } = await query;
      if (error) throw error;
      allRows.push(...(data || []));
      break;
    }

    const { data, error } = await query.range(from, from + pageSize - 1);
    if (error) throw error;

    const batch = data || [];
    allRows.push(...batch);
    if (batch.length < pageSize) break;
    from += pageSize;
  }

  return allRows;
}

/**
 * Fetches a user-scoped table with paging and automatic fallback when the
 * `client_updated_at` column or optional table/columns are absent.
 */
export async function fetchPaged({
  client,
  table,
  userId,
  columnsWithTs,
  columnsLegacy,
  orderBy = [],
  normalizeRow,
  isMissingSchemaError,
}) {
  assertClient(client);

  const buildScopedQuery = (columns) => {
    let query = client.from(table).select(columns).eq('user_id', userId);
    for (const [column, options] of orderBy) {
      query = query.order(column, options);
    }
    return query;
  };

  try {
    const rows = await fetchPagedRows(() => buildScopedQuery(columnsWithTs));
    return {
      rows: rows.map(normalizeRow),
      schemaNeedsUpdate: false,
    };
  } catch (error) {
    if (isMissingClientTimestampError(error)) {
      try {
        const legacyRows = await fetchPagedRows(() =>
          buildScopedQuery(columnsLegacy)
        );
        return {
          rows: legacyRows.map(normalizeRow),
          schemaNeedsUpdate: true,
          missingClientTimestamp: true,
        };
      } catch (legacyErr) {
        if (isMissingSchemaError?.(legacyErr)) {
          return { rows: [], schemaNeedsUpdate: true };
        }
        throw legacyErr;
      }
    }
    if (isMissingSchemaError?.(error)) {
      return { rows: [], schemaNeedsUpdate: true };
    }
    throw error;
  }
}

/**
 * Fetches a single user-scoped row by ID with `client_updated_at` column fallback.
 */
export async function fetchById({
  client,
  table,
  userId,
  id,
  columnsWithTs,
  columnsLegacy,
  normalizeRow,
  wrapError = (e) => e,
}) {
  assertClient(client);
  const runSelect = (columns) =>
    client
      .from(table)
      .select(columns)
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();

  const { data, error } = await runSelect(columnsWithTs);
  if (error) {
    if (isMissingClientTimestampError(error)) {
      const legacy = await runSelect(columnsLegacy);
      if (legacy.error) throw wrapError(legacy.error);
      return legacy.data ? normalizeRow(legacy.data) : null;
    }
    throw wrapError(error);
  }
  return data ? normalizeRow(data) : null;
}

/**
 * Inserts a user-scoped row with automatic retry omitting `client_updated_at`
 * when targeting a legacy database schema.
 */
export async function createWithFallback({
  client,
  table,
  userId,
  payload,
  sanitizePayload,
  columnsWithTs,
  columnsLegacy,
  normalizeRow,
  wrapError = (e) => e,
}) {
  assertClient(client);
  const clean = sanitizePayload(payload);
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
    .from(table)
    .insert([rowToInsert])
    .select(clientUpdatedAt ? columnsWithTs : columnsLegacy)
    .single();

  if (error) {
    if (isMissingClientTimestampError(error)) {
      const { client_updated_at: _omitTs, ...withoutTs } = rowToInsert;
      const retry = await client
        .from(table)
        .insert([withoutTs])
        .select(columnsLegacy)
        .single();
      if (retry.error) throw wrapError(retry.error);
      return normalizeRow({
        ...retry.data,
        ...(clientUpdatedAt ? { client_updated_at: clientUpdatedAt } : {}),
      });
    }
    throw wrapError(error);
  }
  return normalizeRow(data);
}

/**
 * Updates a user-scoped row with automatic retry omitting `client_updated_at`
 * when targeting a legacy database schema.
 */
export async function updateWithFallback({
  client,
  table,
  userId,
  id,
  payload,
  sanitizePayload,
  columnsWithTs,
  columnsLegacy,
  normalizeRow,
  wrapError = (e) => e,
}) {
  assertClient(client);
  const clean = sanitizePayload(payload);
  const clientUpdatedAt = extractClientTimestamp(payload);
  const patch = clientUpdatedAt
    ? { ...clean, client_updated_at: clientUpdatedAt }
    : clean;
  const { data, error } = await client
    .from(table)
    .update(patch)
    .eq('id', id)
    .eq('user_id', userId)
    .select(clientUpdatedAt ? columnsWithTs : columnsLegacy)
    .single();

  if (error) {
    if (isMissingClientTimestampError(error)) {
      const retry = await client
        .from(table)
        .update(clean)
        .eq('id', id)
        .eq('user_id', userId)
        .select(columnsLegacy)
        .single();
      if (retry.error) throw wrapError(retry.error);
      return normalizeRow({
        ...retry.data,
        ...(clientUpdatedAt ? { client_updated_at: clientUpdatedAt } : {}),
      });
    }
    throw wrapError(error);
  }
  return normalizeRow(data);
}

/**
 * Deletes a single user-scoped row by ID.
 */
export async function deleteRow({
  client,
  table,
  userId,
  id,
  wrapError = (e) => e,
}) {
  assertClient(client);
  const { error } = await client
    .from(table)
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) throw wrapError(error);
}
