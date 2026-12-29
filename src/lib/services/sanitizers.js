import {
  BUILTIN_CATEGORY_KEYS,
  CURRENCY_CODES,
  CUSTOM_CATEGORY_COLORS,
  CUSTOM_CATEGORY_ICONS,
  DEFAULT_DISPLAY_CURRENCY,
  SAVINGS_GOAL_COLORS,
} from '../constants.js';
import { normalizeExchangeRates } from '../currency.js';
import { normalizeGoldSettings } from '../gold.js';

const VALID_CUSTOM_ICON_KEYS = new Set(CUSTOM_CATEGORY_ICONS.map((i) => i.key));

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
const VALID_LEFTOVER_ACTIONS = new Set(['carry_over', 'savings']);

export function extractClientTimestamp(payload) {
  return typeof payload?.client_updated_at === 'string' &&
    payload.client_updated_at.trim()
    ? payload.client_updated_at.trim()
    : null;
}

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
    if (VALID_LEFTOVER_ACTIONS.has(item?.leftover_action)) {
      entry.leftover_action = item.leftover_action;
      const leftoverAmount = Number(item?.leftover_amount);
      if (Number.isFinite(leftoverAmount) && leftoverAmount > 0) {
        entry.leftover_amount = Number(leftoverAmount.toFixed(4));
      }
      if (CURRENCY_CODES.includes(item?.leftover_currency)) {
        entry.leftover_currency = item.leftover_currency;
      }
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
    const rawId = String(item?.id ?? '').trim();
    const amount = Number(item?.amount);
    const isSavingsDeduction = rawId.startsWith('budget-sav-') && amount < 0;
    if (!Number.isFinite(amount) || (amount <= 0 && !isSavingsDeduction)) continue;
    const currency = CURRENCY_CODES.includes(item?.currency)
      ? item.currency
      : DEFAULT_DISPLAY_CURRENCY;
    const entryDate =
      typeof item?.entry_date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(item.entry_date)
        ? item.entry_date
        : null;
    if (!entryDate) continue;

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

export function normalizeExpenseRow(row) {
  return {
    ...row,
    amount: Number(row.amount),
    savings_goal_id: row.savings_goal_id || null,
    savings_type:
      row.savings_type === 'withdrawal' ? 'withdrawal' : 'deposit',
    savings_source: row.savings_source === 'extra' ? 'extra' : 'monthly',
  };
}

export function normalizeSavingsGoalRow(row) {
  return {
    ...row,
    target_amount: Number(row.target_amount),
  };
}

export function normalizeSettingsRow(data) {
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

export function normalizeIncomeRow(row) {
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

export function normalizeGoldTransactionRow(row) {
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
