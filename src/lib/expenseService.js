import {
  BUILTIN_CATEGORY_KEYS,
  CURRENCY_CODES,
  CUSTOM_CATEGORY_COLORS,
  CUSTOM_CATEGORY_ICONS,
  DEFAULT_DISPLAY_CURRENCY,
  DEFAULT_EXCHANGE_RATES,
  SAVINGS_GOAL_COLORS,
} from './constants.js';
import { normalizeExchangeRates } from './currency.js';
import {
  DEFAULT_GOLD_SETTINGS,
  normalizeGoldSettings,
  sanitizeGoldTransactionPayload,
} from './gold.js';
import { supabase } from './supabaseClient.js';

const VALID_CUSTOM_ICON_KEYS = new Set(CUSTOM_CATEGORY_ICONS.map((i) => i.key));

function assertClient(client) {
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

function extractClientTimestamp(payload) {
  return typeof payload?.client_updated_at === 'string' &&
    payload.client_updated_at.trim()
    ? payload.client_updated_at.trim()
    : null;
}

export function isMissingIncomeSchemaError(error) {
  const code = String(error?.code || '');
  const message = String(error?.message || '').toLowerCase();
  return (
    code === '42703' ||
    code === '42P01' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    message.includes('incomes')
  );
}

export function isMissingGoldSchemaError(error) {
  const code = String(error?.code || '');
  const message = String(error?.message || '').toLowerCase();
  return (
    code === '42703' ||
    code === '42P01' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    message.includes('gold_transactions') ||
    message.includes('gold_settings')
  );
}

export function isMissingSavingsSchemaError(error) {
  const code = String(error?.code || '');
  const message = String(error?.message || '').toLowerCase();
  return (
    code === '42703' ||
    code === '42P01' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    message.includes('savings_goals') ||
    message.includes('savings_goal_id') ||
    message.includes('savings_type') ||
    message.includes('savings_source') ||
    message.includes('monthly_savings_goal') ||
    message.includes('monthly_spending_budget') ||
    message.includes('spending_budget_config') ||
    message.includes('spending_budget_entries') ||
    message.includes('custom_categories')
  );
}

function wrapCategoryConstraintError(error) {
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

const VALID_BUDGET_PERIOD_TYPES = new Set([
  'monthly',
  'weekly',
  'ongoing',
  'custom',
]);

export const DEFAULT_BUDGET_CONFIG = {
  period_type: 'monthly',
  start_date: null,
  end_date: null,
};

const VALID_CYCLE_CLOSE_REASONS = new Set(['used_up', 'manual', 'switched']);

export function normalizeBudgetHistory(raw) {
  if (!Array.isArray(raw)) return [];
  const result = [];
  const seenIds = new Set();

  for (const item of raw) {
    if (result.length >= 100) break;
    const startDate =
      typeof item?.start_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.start_date)
        ? item.start_date
        : null;
    const endDate =
      typeof item?.end_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.end_date)
        ? item.end_date
        : null;
    if (!startDate || !endDate || endDate < startDate) continue;

    const periodType = VALID_BUDGET_PERIOD_TYPES.has(item?.period_type)
      ? item.period_type
      : 'ongoing';
    const rawId = String(item?.id ?? '').trim();
    const id = rawId && !seenIds.has(rawId) ? rawId : `cycle-${result.length + 1}`;
    seenIds.add(id);

    const closedReason = VALID_CYCLE_CLOSE_REASONS.has(item?.closed_reason)
      ? item.closed_reason
      : 'manual';

    const entry = {
      id,
      period_type: periodType,
      start_date: startDate,
      end_date: endDate,
      closed_reason: closedReason,
    };

    if (typeof item?.started_at === 'string' && item.started_at.trim()) {
      entry.started_at = item.started_at.trim();
    }
    if (typeof item?.closed_at === 'string' && item.closed_at.trim()) {
      entry.closed_at = item.closed_at.trim();
    }
    const label = String(item?.label ?? '').trim().slice(0, 80);
    if (label) {
      entry.label = label;
    }

    result.push(entry);
  }

  return result.sort((a, b) => {
    const endCmp = b.end_date.localeCompare(a.end_date);
    if (endCmp !== 0) return endCmp;
    return String(b.closed_at || '').localeCompare(String(a.closed_at || ''));
  });
}

export function normalizeBudgetConfig(raw) {
  let periodType = VALID_BUDGET_PERIOD_TYPES.has(raw?.period_type)
    ? raw.period_type
    : 'monthly';
  if (raw?.period_type === 'biweekly') {
    periodType = raw?.start_date ? 'custom' : 'monthly';
  }
  const startDate =
    typeof raw?.start_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.start_date)
      ? raw.start_date
      : null;
  const endDate =
    typeof raw?.end_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.end_date)
      ? raw.end_date
      : null;
  const normalized = {
    period_type: periodType,
    start_date: startDate,
    end_date: endDate,
  };
  if (typeof raw?.cycle_id === 'string' && raw.cycle_id.trim()) {
    normalized.cycle_id = raw.cycle_id.trim();
  }
  if (typeof raw?.started_at === 'string' && raw.started_at.trim()) {
    normalized.started_at = raw.started_at.trim();
  }
  const history = normalizeBudgetHistory(raw?.history);
  if (history.length > 0) {
    normalized.history = history;
  }
  return normalized;
}

export function normalizeBudgetEntries(raw) {
  if (!Array.isArray(raw)) return [];
  const result = [];
  const seenIds = new Set();

  for (const item of raw) {
    if (result.length >= 200) break;
    const amount = Number(item?.amount);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const currency = CURRENCY_CODES.includes(item?.currency)
      ? item.currency
      : DEFAULT_DISPLAY_CURRENCY;
    const entryDate =
      typeof item?.entry_date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(item.entry_date)
        ? item.entry_date
        : null;
    if (!entryDate) continue;

    const rawId = String(item?.id ?? '').trim();
    const id = rawId && !seenIds.has(rawId) ? rawId : `budget-${result.length + 1}`;
    seenIds.add(id);

    const normalizedEntry = {
      id,
      amount: Number(amount.toFixed(4)),
      currency,
      entry_date: entryDate,
      note: String(item?.note ?? '').trim().slice(0, 200),
      created_at: item?.created_at || null,
    };
    if (typeof item?.cycle_id === 'string' && item.cycle_id.trim()) {
      normalizedEntry.cycle_id = item.cycle_id.trim();
    }
    result.push(normalizedEntry);
  }

  return result.sort((a, b) => {
    const dCmp = a.entry_date.localeCompare(b.entry_date);
    if (dCmp !== 0) return dCmp;
    return String(a.created_at || '').localeCompare(String(b.created_at || ''));
  });
}

export function normalizeCustomCategories(raw) {
  if (!Array.isArray(raw)) return [];

  const result = [];
  const seen = new Set(BUILTIN_CATEGORY_KEYS);

  for (const item of raw) {
    if (result.length >= 50) break;
    const name = String(item?.name ?? '').trim().slice(0, 40);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;

    seen.add(key);
    const color =
      typeof item?.color === 'string' &&
      /^#[0-9a-f]{3,8}$/i.test(item.color.trim())
        ? item.color.trim()
        : CUSTOM_CATEGORY_COLORS[result.length % CUSTOM_CATEGORY_COLORS.length];
    const icon = VALID_CUSTOM_ICON_KEYS.has(item?.icon) ? item.icon : 'Tag';

    result.push({ name, color, icon });
  }

  return result;
}

export function validateCustomCategoryInput(
  { name, color, icon },
  existingCustomCategories = [],
  editingOldName = null
) {
  const trimmed = String(name ?? '').trim();
  if (!trimmed) {
    throw new Error('Category name is required.');
  }
  if (trimmed.length > 40) {
    throw new Error('Category name must be 40 characters or fewer.');
  }

  const lower = trimmed.toLowerCase();
  if (BUILTIN_CATEGORY_KEYS.has(lower)) {
    throw new Error(`"${trimmed}" is already a built-in category.`);
  }

  const oldLower = editingOldName ? editingOldName.trim().toLowerCase() : null;
  const duplicate = existingCustomCategories.some(
    (c) =>
      c.name.trim().toLowerCase() === lower &&
      c.name.trim().toLowerCase() !== oldLower
  );
  if (duplicate) {
    throw new Error(`Category "${trimmed}" already exists.`);
  }

  const safeColor =
    typeof color === 'string' && /^#[0-9a-f]{3,8}$/i.test(color.trim())
      ? color.trim()
      : CUSTOM_CATEGORY_COLORS[0];
  const safeIcon = VALID_CUSTOM_ICON_KEYS.has(icon) ? icon : 'Tag';

  return { name: trimmed, color: safeColor, icon: safeIcon };
}

export function sanitizeExpensePayload(payload) {
  const amount = Number(payload?.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Amount must be a positive number.');
  }

  const currency = payload?.currency;
  if (!CURRENCY_CODES.includes(currency)) {
    throw new Error('Unsupported currency selected.');
  }

  const category = String(payload?.category ?? '').trim();
  if (!category || category.length > 40) {
    throw new Error('Please choose or enter a category (1–40 characters).');
  }

  const expense_date = (payload?.expense_date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expense_date)) {
    throw new Error('Please provide a valid date (YYYY-MM-DD).');
  }

  const note = String(payload?.note ?? '').trim().slice(0, 500);
  const isSavings = category === 'Savings';
  const savings_type =
    isSavings && payload?.savings_type === 'withdrawal'
      ? 'withdrawal'
      : 'deposit';
  const savings_source =
    isSavings && payload?.savings_source === 'extra' ? 'extra' : 'monthly';
  const savings_goal_id =
    isSavings && payload?.savings_goal_id ? payload.savings_goal_id : null;

  return {
    amount: Number(amount.toFixed(4)),
    currency,
    category,
    expense_date,
    note,
    savings_goal_id,
    savings_type,
    savings_source,
  };
}

export function sanitizeSavingsGoalPayload(payload) {
  const name = String(payload?.name ?? '').trim().slice(0, 80);
  if (!name) {
    throw new Error('Please enter a name for your savings goal.');
  }

  const target_amount = Number(payload?.target_amount);
  if (!Number.isFinite(target_amount) || target_amount <= 0) {
    throw new Error('Target amount must be a positive number.');
  }

  const currency = payload?.currency;
  if (!CURRENCY_CODES.includes(currency)) {
    throw new Error('Unsupported currency selected.');
  }

  const color = SAVINGS_GOAL_COLORS.includes(payload?.color)
    ? payload.color
    : SAVINGS_GOAL_COLORS[0];

  return {
    name,
    target_amount: Number(target_amount.toFixed(4)),
    currency,
    color,
  };
}

function normalizeExpenseRow(row) {
  return {
    ...row,
    amount: Number(row.amount),
    savings_goal_id: row.savings_goal_id || null,
    savings_type:
      row.savings_type === 'withdrawal' ? 'withdrawal' : 'deposit',
    savings_source: row.savings_source === 'extra' ? 'extra' : 'monthly',
  };
}

const EXPENSE_PAGE_SIZE = 1000;

async function fetchPagedExpenses(buildQuery) {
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

    const { data, error } = await query.range(
      from,
      from + EXPENSE_PAGE_SIZE - 1
    );
    if (error) throw error;

    const batch = data || [];
    allRows.push(...batch);
    if (batch.length < EXPENSE_PAGE_SIZE) break;
    from += EXPENSE_PAGE_SIZE;
  }

  return allRows;
}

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
    const rows = await fetchPagedExpenses(() =>
      buildScopedQuery(EXPENSE_COLUMNS_WITH_CLIENT_TS)
    );
    return {
      rows: rows.map(normalizeExpenseRow),
      schemaNeedsUpdate: false,
    };
  } catch (error) {
    if (isMissingClientTimestampError(error)) {
      try {
        const rows = await fetchPagedExpenses(() =>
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
        const legacySavingsRows = await fetchPagedExpenses(() =>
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
        const fallbackRows = await fetchPagedExpenses(() =>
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
  assertClient(client);
  const { error } = await client
    .from('expenses')
    .delete()
    .eq('id', expenseId)
    .eq('user_id', userId);

  if (error) throw error;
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
        goals: (legacy.data || []).map((row) => ({
          ...row,
          target_amount: Number(row.target_amount),
        })),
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
    goals: (data || []).map((row) => ({
      ...row,
      target_amount: Number(row.target_amount),
    })),
    schemaNeedsUpdate: false,
  };
}

export async function fetchSavingsGoalById(userId, goalId, client = supabase) {
  assertClient(client);
  const runSelect = (columns) =>
    client
      .from('savings_goals')
      .select(columns)
      .eq('id', goalId)
      .eq('user_id', userId)
      .maybeSingle();

  const { data, error } = await runSelect(GOAL_COLUMNS_WITH_CLIENT_TS);

  if (error) {
    if (isMissingClientTimestampError(error)) {
      const legacy = await runSelect(GOAL_COLUMNS_LEGACY);
      if (legacy.error) throw legacy.error;
      return legacy.data
        ? { ...legacy.data, target_amount: Number(legacy.data.target_amount) }
        : null;
    }
    throw error;
  }
  return data ? { ...data, target_amount: Number(data.target_amount) } : null;
}

export async function createSavingsGoal(userId, payload, client = supabase) {
  assertClient(client);
  const clean = sanitizeSavingsGoalPayload(payload);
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
    .from('savings_goals')
    .insert([rowToInsert])
    .select(clientUpdatedAt ? GOAL_COLUMNS_WITH_CLIENT_TS : GOAL_COLUMNS_LEGACY)
    .single();

  if (error) {
    if (isMissingClientTimestampError(error)) {
      const { client_updated_at: _omitTs, ...withoutTs } = rowToInsert;
      const retry = await client
        .from('savings_goals')
        .insert([withoutTs])
        .select(GOAL_COLUMNS_LEGACY)
        .single();
      if (retry.error) throw retry.error;
      return {
        ...retry.data,
        target_amount: Number(retry.data.target_amount),
        ...(clientUpdatedAt ? { client_updated_at: clientUpdatedAt } : {}),
      };
    }
    throw error;
  }
  return { ...data, target_amount: Number(data.target_amount) };
}

export async function updateSavingsGoal(userId, goalId, payload, client = supabase) {
  assertClient(client);
  const clean = sanitizeSavingsGoalPayload(payload);
  const clientUpdatedAt = extractClientTimestamp(payload);
  const patch = clientUpdatedAt
    ? { ...clean, client_updated_at: clientUpdatedAt }
    : clean;
  const { data, error } = await client
    .from('savings_goals')
    .update(patch)
    .eq('id', goalId)
    .eq('user_id', userId)
    .select(clientUpdatedAt ? GOAL_COLUMNS_WITH_CLIENT_TS : GOAL_COLUMNS_LEGACY)
    .single();

  if (error) {
    if (isMissingClientTimestampError(error)) {
      const retry = await client
        .from('savings_goals')
        .update(clean)
        .eq('id', goalId)
        .eq('user_id', userId)
        .select(GOAL_COLUMNS_LEGACY)
        .single();
      if (retry.error) throw retry.error;
      return {
        ...retry.data,
        target_amount: Number(retry.data.target_amount),
        ...(clientUpdatedAt ? { client_updated_at: clientUpdatedAt } : {}),
      };
    }
    throw error;
  }
  return { ...data, target_amount: Number(data.target_amount) };
}

export async function deleteSavingsGoal(userId, goalId, client = supabase) {
  assertClient(client);
  const { error } = await client
    .from('savings_goals')
    .delete()
    .eq('id', goalId)
    .eq('user_id', userId);

  if (error) throw error;
}

function normalizeSettingsRow(data) {
  const displayCurrency = CURRENCY_CODES.includes(data?.display_currency)
    ? data.display_currency
    : DEFAULT_DISPLAY_CURRENCY;

  const monthlyGoal = Number(data?.monthly_savings_goal ?? 0);
  const goalCurrency = CURRENCY_CODES.includes(
    data?.monthly_savings_goal_currency
  )
    ? data.monthly_savings_goal_currency
    : displayCurrency;

  const monthlyBudget = Number(data?.monthly_spending_budget ?? 0);
  const budgetCurrency = CURRENCY_CODES.includes(
    data?.monthly_spending_budget_currency
  )
    ? data.monthly_spending_budget_currency
    : displayCurrency;

  return {
    display_currency: displayCurrency,
    exchange_rates: normalizeExchangeRates(data?.exchange_rates),
    monthly_savings_goal:
      Number.isFinite(monthlyGoal) && monthlyGoal >= 0 ? monthlyGoal : 0,
    monthly_savings_goal_currency: goalCurrency,
    monthly_spending_budget:
      Number.isFinite(monthlyBudget) && monthlyBudget >= 0 ? monthlyBudget : 0,
    monthly_spending_budget_currency: budgetCurrency,
    spending_budget_config: normalizeBudgetConfig(data?.spending_budget_config),
    spending_budget_entries: normalizeBudgetEntries(data?.spending_budget_entries),
    custom_categories: normalizeCustomCategories(data?.custom_categories),
    gold_settings: normalizeGoldSettings(data?.gold_settings),
    client_updated_at: data?.client_updated_at || null,
    updated_at: data?.updated_at || null,
  };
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

export function sanitizeIncomePayload(payload) {
  const amount = Number(payload?.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Amount must be a positive number.');
  }

  const currency = payload?.currency;
  if (!CURRENCY_CODES.includes(currency)) {
    throw new Error('Unsupported currency selected.');
  }

  const source = String(payload?.source ?? '').trim().slice(0, 60);
  if (!source) {
    throw new Error('Please enter an income source (e.g., Pocket Money, Salary).');
  }

  const income_date = (payload?.income_date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(income_date)) {
    throw new Error('Please provide a valid date (YYYY-MM-DD).');
  }

  const note = String(payload?.note ?? '').trim().slice(0, 500);
  const rawSaved = Number(payload?.saved_amount ?? 0);
  const rawSpending = Number(payload?.spending_amount ?? 0);
  if (!Number.isFinite(rawSaved) || rawSaved < 0) {
    throw new Error('Saved split amount must be 0 or greater.');
  }
  if (!Number.isFinite(rawSpending) || rawSpending < 0) {
    throw new Error('Spending split amount must be 0 or greater.');
  }

  const roundedAmount = Number(amount.toFixed(4));
  const saved_amount = Number(rawSaved.toFixed(4));
  const spending_amount = Number(rawSpending.toFixed(4));
  if (saved_amount + spending_amount > roundedAmount + 0.0001) {
    throw new Error('Saved and spending splits cannot exceed total income.');
  }

  const savings_source = payload?.savings_source === 'monthly' ? 'monthly' : 'extra';
  const savings_goal_id =
    saved_amount > 0 && payload?.savings_goal_id ? payload.savings_goal_id : null;
  const linked_savings_expense_id = payload?.linked_savings_expense_id || null;
  const linked_budget_entry_id = payload?.linked_budget_entry_id || null;

  return {
    amount: roundedAmount,
    currency,
    source,
    income_date,
    note,
    saved_amount,
    spending_amount,
    savings_source,
    savings_goal_id,
    linked_savings_expense_id,
    linked_budget_entry_id,
  };
}

function normalizeIncomeRow(row) {
  return {
    ...row,
    amount: Number(row.amount),
    saved_amount: Number(row.saved_amount || 0),
    spending_amount: Number(row.spending_amount || 0),
    savings_source: row.savings_source === 'monthly' ? 'monthly' : 'extra',
    savings_goal_id: row.savings_goal_id || null,
    linked_savings_expense_id: row.linked_savings_expense_id || null,
    linked_budget_entry_id: row.linked_budget_entry_id || null,
  };
}

function wrapIncomeSchemaError(error) {
  if (isMissingIncomeSchemaError(error)) {
    return new Error(
      'Income tracking requires running the updated schema.sql in your Supabase SQL Editor first.'
    );
  }
  return error;
}

export async function fetchIncomes(userId, client = supabase) {
  assertClient(client);

  const buildScopedQuery = (columns) =>
    client
      .from('incomes')
      .select(columns)
      .eq('user_id', userId)
      .order('income_date', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });

  try {
    const rows = await fetchPagedExpenses(() =>
      buildScopedQuery(INCOME_COLUMNS_WITH_CLIENT_TS)
    );
    return {
      rows: rows.map(normalizeIncomeRow),
      schemaNeedsUpdate: false,
    };
  } catch (error) {
    if (isMissingClientTimestampError(error)) {
      try {
        const legacyRows = await fetchPagedExpenses(() =>
          buildScopedQuery(INCOME_COLUMNS)
        );
        return {
          rows: legacyRows.map(normalizeIncomeRow),
          schemaNeedsUpdate: true,
          missingClientTimestamp: true,
        };
      } catch (legacyErr) {
        if (isMissingIncomeSchemaError(legacyErr)) {
          return { rows: [], schemaNeedsUpdate: true };
        }
        throw legacyErr;
      }
    }
    if (isMissingIncomeSchemaError(error)) {
      return { rows: [], schemaNeedsUpdate: true };
    }
    throw error;
  }
}

export async function fetchIncomeById(userId, incomeId, client = supabase) {
  assertClient(client);
  const runSelect = (columns) =>
    client
      .from('incomes')
      .select(columns)
      .eq('id', incomeId)
      .eq('user_id', userId)
      .maybeSingle();

  const { data, error } = await runSelect(INCOME_COLUMNS_WITH_CLIENT_TS);

  if (error) {
    if (isMissingClientTimestampError(error)) {
      const legacy = await runSelect(INCOME_COLUMNS);
      if (legacy.error) throw wrapIncomeSchemaError(legacy.error);
      return legacy.data ? normalizeIncomeRow(legacy.data) : null;
    }
    throw wrapIncomeSchemaError(error);
  }
  return data ? normalizeIncomeRow(data) : null;
}

export async function createIncome(userId, payload, client = supabase) {
  assertClient(client);
  const clean = sanitizeIncomePayload(payload);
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
    .from('incomes')
    .insert([rowToInsert])
    .select(clientUpdatedAt ? INCOME_COLUMNS_WITH_CLIENT_TS : INCOME_COLUMNS)
    .single();

  if (error) {
    if (isMissingClientTimestampError(error)) {
      const { client_updated_at: _omitTs, ...withoutTs } = rowToInsert;
      const retry = await client
        .from('incomes')
        .insert([withoutTs])
        .select(INCOME_COLUMNS)
        .single();
      if (retry.error) throw wrapIncomeSchemaError(retry.error);
      return normalizeIncomeRow({
        ...retry.data,
        client_updated_at: clientUpdatedAt,
      });
    }
    throw wrapIncomeSchemaError(error);
  }
  return normalizeIncomeRow(data);
}

export async function updateIncome(userId, incomeId, payload, client = supabase) {
  assertClient(client);
  const clean = sanitizeIncomePayload(payload);
  const clientUpdatedAt = extractClientTimestamp(payload);
  const patch = clientUpdatedAt
    ? { ...clean, client_updated_at: clientUpdatedAt }
    : clean;
  const { data, error } = await client
    .from('incomes')
    .update(patch)
    .eq('id', incomeId)
    .eq('user_id', userId)
    .select(clientUpdatedAt ? INCOME_COLUMNS_WITH_CLIENT_TS : INCOME_COLUMNS)
    .single();

  if (error) {
    if (isMissingClientTimestampError(error)) {
      const retry = await client
        .from('incomes')
        .update(clean)
        .eq('id', incomeId)
        .eq('user_id', userId)
        .select(INCOME_COLUMNS)
        .single();
      if (retry.error) throw wrapIncomeSchemaError(retry.error);
      return normalizeIncomeRow({
        ...retry.data,
        client_updated_at: clientUpdatedAt,
      });
    }
    throw wrapIncomeSchemaError(error);
  }
  return normalizeIncomeRow(data);
}

export async function deleteIncome(userId, incomeId, client = supabase) {
  assertClient(client);
  const { error } = await client
    .from('incomes')
    .delete()
    .eq('id', incomeId)
    .eq('user_id', userId);

  if (error) throw wrapIncomeSchemaError(error);
}

const GOLD_COLUMNS_WITH_CLIENT_TS =
  'id, user_id, tx_type, weight_yway, purity, total_amount, making_fee, currency, funding_source, savings_goal_id, linked_expense_id, linked_income_id, tx_date, note, client_updated_at, created_at, updated_at';
const GOLD_COLUMNS =
  'id, user_id, tx_type, weight_yway, purity, total_amount, making_fee, currency, funding_source, savings_goal_id, linked_expense_id, linked_income_id, tx_date, note, created_at, updated_at';

function normalizeGoldTransactionRow(row) {
  return {
    ...row,
    tx_type: row.tx_type === 'sell' ? 'sell' : 'buy',
    weight_yway: Number(row.weight_yway || 0),
    total_amount: Number(row.total_amount || 0),
    making_fee: Number(row.making_fee || 0),
    savings_goal_id: row.savings_goal_id || null,
    linked_expense_id: row.linked_expense_id || null,
    linked_income_id: row.linked_income_id || null,
  };
}

function wrapGoldSchemaError(error) {
  if (isMissingGoldSchemaError(error)) {
    return new Error(
      'Gold Vault requires running the updated schema.sql in your Supabase SQL Editor first.'
    );
  }
  return error;
}

export async function fetchGoldTransactions(userId, client = supabase) {
  assertClient(client);

  const buildScopedQuery = (columns) =>
    client
      .from('gold_transactions')
      .select(columns)
      .eq('user_id', userId)
      .order('tx_date', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });

  try {
    const rows = await fetchPagedExpenses(() =>
      buildScopedQuery(GOLD_COLUMNS_WITH_CLIENT_TS)
    );
    return {
      rows: rows.map(normalizeGoldTransactionRow),
      schemaNeedsUpdate: false,
    };
  } catch (error) {
    if (isMissingClientTimestampError(error)) {
      try {
        const legacyRows = await fetchPagedExpenses(() =>
          buildScopedQuery(GOLD_COLUMNS)
        );
        return {
          rows: legacyRows.map(normalizeGoldTransactionRow),
          schemaNeedsUpdate: true,
          missingClientTimestamp: true,
        };
      } catch (legacyErr) {
        if (isMissingGoldSchemaError(legacyErr)) {
          return { rows: [], schemaNeedsUpdate: true };
        }
        throw legacyErr;
      }
    }
    if (isMissingGoldSchemaError(error)) {
      return { rows: [], schemaNeedsUpdate: true };
    }
    throw error;
  }
}

export async function fetchGoldTransactionById(userId, txId, client = supabase) {
  assertClient(client);
  const runSelect = (columns) =>
    client
      .from('gold_transactions')
      .select(columns)
      .eq('id', txId)
      .eq('user_id', userId)
      .maybeSingle();

  const { data, error } = await runSelect(GOLD_COLUMNS_WITH_CLIENT_TS);
  if (error) {
    if (isMissingClientTimestampError(error)) {
      const legacy = await runSelect(GOLD_COLUMNS);
      if (legacy.error) throw wrapGoldSchemaError(legacy.error);
      return legacy.data ? normalizeGoldTransactionRow(legacy.data) : null;
    }
    throw wrapGoldSchemaError(error);
  }
  return data ? normalizeGoldTransactionRow(data) : null;
}

export async function createGoldTransaction(userId, payload, client = supabase) {
  assertClient(client);
  const clean = sanitizeGoldTransactionPayload(payload);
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
    .from('gold_transactions')
    .insert([rowToInsert])
    .select(clientUpdatedAt ? GOLD_COLUMNS_WITH_CLIENT_TS : GOLD_COLUMNS)
    .single();

  if (error) {
    if (isMissingClientTimestampError(error)) {
      const { client_updated_at: _omitTs, ...withoutTs } = rowToInsert;
      const retry = await client
        .from('gold_transactions')
        .insert([withoutTs])
        .select(GOLD_COLUMNS)
        .single();
      if (retry.error) throw wrapGoldSchemaError(retry.error);
      return normalizeGoldTransactionRow({
        ...retry.data,
        client_updated_at: clientUpdatedAt,
      });
    }
    throw wrapGoldSchemaError(error);
  }
  return normalizeGoldTransactionRow(data);
}

export async function updateGoldTransaction(userId, txId, payload, client = supabase) {
  assertClient(client);
  const clean = sanitizeGoldTransactionPayload(payload);
  const clientUpdatedAt = extractClientTimestamp(payload);
  const patch = clientUpdatedAt
    ? { ...clean, client_updated_at: clientUpdatedAt }
    : clean;
  const { data, error } = await client
    .from('gold_transactions')
    .update(patch)
    .eq('id', txId)
    .eq('user_id', userId)
    .select(clientUpdatedAt ? GOLD_COLUMNS_WITH_CLIENT_TS : GOLD_COLUMNS)
    .single();

  if (error) {
    if (isMissingClientTimestampError(error)) {
      const retry = await client
        .from('gold_transactions')
        .update(clean)
        .eq('id', txId)
        .eq('user_id', userId)
        .select(GOLD_COLUMNS)
        .single();
      if (retry.error) throw wrapGoldSchemaError(retry.error);
      return normalizeGoldTransactionRow({
        ...retry.data,
        client_updated_at: clientUpdatedAt,
      });
    }
    throw wrapGoldSchemaError(error);
  }
  return normalizeGoldTransactionRow(data);
}

export async function deleteGoldTransaction(userId, txId, client = supabase) {
  assertClient(client);
  const { error } = await client
    .from('gold_transactions')
    .delete()
    .eq('id', txId)
    .eq('user_id', userId);

  if (error) throw wrapGoldSchemaError(error);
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
