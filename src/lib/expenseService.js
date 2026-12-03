import {
  CURRENCY_CODES,
  DEFAULT_DISPLAY_CURRENCY,
  DEFAULT_EXCHANGE_RATES,
  EXPENSE_CATEGORIES,
  SAVINGS_GOAL_COLORS,
} from './constants.js';
import { normalizeExchangeRates } from './currency.js';
import { supabase } from './supabaseClient.js';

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
    message.includes('monthly_savings_goal')
  );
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

  const category = payload?.category;
  if (!EXPENSE_CATEGORIES.includes(category)) {
    throw new Error('Unsupported category selected.');
  }

  const expense_date = (payload?.expense_date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expense_date)) {
    throw new Error('Please provide a valid date (YYYY-MM-DD).');
  }

  const note = String(payload?.note ?? '').trim().slice(0, 500);
  const isSavings = category === 'Savings';
  const savings_type =
    isSavings && payload?.savings_type === 'withdrawal' ? 'withdrawal' : 'deposit';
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

export async function fetchExpenses(userId, client = supabase) {
  assertClient(client);
  const { data, error } = await client
    .from('expenses')
    .select(
      'id, user_id, amount, currency, category, expense_date, note, savings_goal_id, savings_type, created_at, updated_at'
    )
    .eq('user_id', userId)
    .order('expense_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) {
    // Graceful fallback if user hasn't run the updated schema.sql migration yet
    if (isMissingSavingsSchemaError(error)) {
      const fallback = await client
        .from('expenses')
        .select(
          'id, user_id, amount, currency, category, expense_date, note, created_at, updated_at'
        )
        .eq('user_id', userId)
        .order('expense_date', { ascending: false })
        .order('created_at', { ascending: false });
      if (fallback.error) throw fallback.error;
      return {
        rows: (fallback.data || []).map(normalizeExpenseRow),
        schemaNeedsUpdate: true,
      };
    }
    throw error;
  }

  return {
    rows: (data || []).map(normalizeExpenseRow),
    schemaNeedsUpdate: false,
  };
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

  if (error) throw error;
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

  if (error) throw error;
  return normalizeExpenseRow(data);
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
    updated_at: data?.updated_at || null,
  };
}

export async function fetchUserSettings(userId, client = supabase) {
  assertClient(client);
  const { data, error } = await client
    .from('user_settings')
    .select(
      'user_id, display_currency, exchange_rates, monthly_savings_goal, monthly_savings_goal_currency, updated_at'
    )
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    if (isMissingSavingsSchemaError(error)) {
      const fallback = await client
        .from('user_settings')
        .select('user_id, display_currency, exchange_rates, updated_at')
        .eq('user_id', userId)
        .maybeSingle();
      if (fallback.error) throw fallback.error;
      if (!fallback.data) {
        return {
          ...normalizeSettingsRow(null),
          schemaNeedsUpdate: true,
        };
      }
      return {
        ...normalizeSettingsRow(fallback.data),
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

  const { data, error } = await client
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

  if (error) {
    if (isMissingSavingsSchemaError(error)) {
      const fallback = await client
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
      if (fallback.error) throw fallback.error;
      return normalizeSettingsRow(fallback.data);
    }
    throw error;
  }

  return normalizeSettingsRow(data);
}
