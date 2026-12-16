import {
  CURRENCY_CODES,
  DEFAULT_DISPLAY_CURRENCY,
  DEFAULT_EXCHANGE_RATES,
} from '../constants.js';
import { normalizeExchangeRates } from '../currency.js';
import { DEFAULT_GOLD_SETTINGS, normalizeGoldSettings } from '../gold.js';
import { supabase } from '../supabaseClient.js';
import {
  assertClient,
  isMissingClientTimestampError,
  isMissingGoldSchemaError,
  isMissingIncomeSchemaError,
  isMissingSavingsSchemaError,
} from './crudHelpers.js';
import {
  DEFAULT_BUDGET_CONFIG,
  extractClientTimestamp,
  normalizeBudgetConfig,
  normalizeBudgetEntries,
  normalizeCustomCategories,
  normalizeSettingsRow,
} from './sanitizers.js';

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
