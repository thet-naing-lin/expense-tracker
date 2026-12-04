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
import { supabase } from './supabaseClient.js';

const VALID_CUSTOM_ICON_KEYS = new Set(CUSTOM_CATEGORY_ICONS.map((i) => i.key));

function assertClient(client) {
  if (!client) {
    throw new Error(
      'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.'
    );
  }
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
    message.includes('monthly_savings_goal') ||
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
      buildScopedQuery(
        'id, user_id, amount, currency, category, expense_date, note, savings_goal_id, savings_type, created_at, updated_at'
      )
    );
    return {
      rows: rows.map(normalizeExpenseRow),
      schemaNeedsUpdate: false,
    };
  } catch (error) {
    if (isMissingSavingsSchemaError(error)) {
      const fallbackRows = await fetchPagedExpenses(() =>
        buildScopedQuery(
          'id, user_id, amount, currency, category, expense_date, note, created_at, updated_at'
        )
      );
      return {
        rows: fallbackRows.map(normalizeExpenseRow),
        schemaNeedsUpdate: true,
      };
    }
    throw error;
  }
}

export async function createExpense(userId, payload, client = supabase) {
  assertClient(client);
  const clean = sanitizeExpensePayload(payload);
  const { data, error } = await client
    .from('expenses')
    .insert([{ ...clean, user_id: userId }])
    .select(
      'id, user_id, amount, currency, category, expense_date, note, savings_goal_id, savings_type, created_at, updated_at'
    )
    .single();

  if (error) throw wrapCategoryConstraintError(error);
  return normalizeExpenseRow(data);
}

export async function updateExpense(userId, expenseId, payload, client = supabase) {
  assertClient(client);
  const clean = sanitizeExpensePayload(payload);
  const { data, error } = await client
    .from('expenses')
    .update(clean)
    .eq('id', expenseId)
    .eq('user_id', userId)
    .select(
      'id, user_id, amount, currency, category, expense_date, note, savings_goal_id, savings_type, created_at, updated_at'
    )
    .single();

  if (error) throw wrapCategoryConstraintError(error);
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

export async function fetchSavingsGoals(userId, client = supabase) {
  assertClient(client);
  const { data, error } = await client
    .from('savings_goals')
    .select('id, user_id, name, target_amount, currency, color, created_at, updated_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) {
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

export async function createSavingsGoal(userId, payload, client = supabase) {
  assertClient(client);
  const clean = sanitizeSavingsGoalPayload(payload);
  const { data, error } = await client
    .from('savings_goals')
    .insert([{ ...clean, user_id: userId }])
    .select('id, user_id, name, target_amount, currency, color, created_at, updated_at')
    .single();

  if (error) throw error;
  return { ...data, target_amount: Number(data.target_amount) };
}

export async function updateSavingsGoal(userId, goalId, payload, client = supabase) {
  assertClient(client);
  const clean = sanitizeSavingsGoalPayload(payload);
  const { data, error } = await client
    .from('savings_goals')
    .update(clean)
    .eq('id', goalId)
    .eq('user_id', userId)
    .select('id, user_id, name, target_amount, currency, color, created_at, updated_at')
    .single();

  if (error) throw error;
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

  return {
    display_currency: displayCurrency,
    exchange_rates: normalizeExchangeRates(data?.exchange_rates),
    monthly_savings_goal:
      Number.isFinite(monthlyGoal) && monthlyGoal >= 0 ? monthlyGoal : 0,
    monthly_savings_goal_currency: goalCurrency,
    custom_categories: normalizeCustomCategories(data?.custom_categories),
    updated_at: data?.updated_at || null,
  };
}

export async function fetchUserSettings(userId, client = supabase) {
  assertClient(client);
  const { data, error } = await client
    .from('user_settings')
    .select(
      'user_id, display_currency, exchange_rates, monthly_savings_goal, monthly_savings_goal_currency, custom_categories, updated_at'
    )
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    if (isMissingSavingsSchemaError(error)) {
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
        custom_categories: [],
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
    custom_categories = [],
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
  const safeCustomCategories = normalizeCustomCategories(custom_categories);

  const { data, error } = await client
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

  if (error) {
    if (isMissingSavingsSchemaError(error)) {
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
        custom_categories: safeCustomCategories,
        schemaNeedsUpdate: true,
      };
    }
    throw error;
  }

  return normalizeSettingsRow(data);
}
