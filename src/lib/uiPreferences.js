import { DEFAULT_DISPLAY_CURRENCY } from './constants.js';
import { DEFAULT_BUDGET_CONFIG } from './services/sanitizers.js';
import { supabase } from './supabaseClient.js';
import { isNavigatorOnline } from './sync/conflictMerge.js';

export const UI_PREFERENCES_STORAGE_PREFIX = 'ledgerflow-ui-preferences:';
export const DEMO_UI_PREFERENCES_KEY = 'ledgerflow-ui-preferences:__demo__';

export const MODULE_KEYS = [
  'income',
  'gold',
  'advancedBudget',
  'savingsPots',
  'multiCurrency',
];

export const DEFAULT_SIMPLE_MODULES = {
  income: false,
  gold: false,
  advancedBudget: false,
  savingsPots: false,
  multiCurrency: false,
};

export const DEFAULT_ADVANCED_MODULES = {
  income: true,
  gold: true,
  advancedBudget: true,
  savingsPots: true,
  multiCurrency: true,
};

export const DEFAULT_UI_PREFERENCES = {
  mode: 'simple',
  modules: { ...DEFAULT_SIMPLE_MODULES },
};

export const ADVANCED_UI_PREFERENCES = {
  mode: 'advanced',
  modules: { ...DEFAULT_ADVANCED_MODULES },
};

/**
 * Derives the effective workspace mode label from module toggles.
 */
export function deriveModeFromModules(modules = {}) {
  const flags = MODULE_KEYS.map((key) => Boolean(modules[key]));
  if (flags.every(Boolean)) return 'advanced';
  if (flags.every((flag) => !flag)) return 'simple';
  return 'custom';
}

/**
 * Normalizes any raw preference object into a safe `{ mode, modules }` shape.
 */
export function normalizeUiPreferences(raw) {
  if (!raw || typeof raw !== 'object') {
    return {
      mode: DEFAULT_UI_PREFERENCES.mode,
      modules: { ...DEFAULT_SIMPLE_MODULES },
    };
  }

  const rawModules =
    raw.modules && typeof raw.modules === 'object' ? raw.modules : null;

  if (!rawModules) {
    if (raw.mode === 'advanced') {
      return {
        mode: 'advanced',
        modules: { ...DEFAULT_ADVANCED_MODULES },
      };
    }
    return {
      mode: 'simple',
      modules: { ...DEFAULT_SIMPLE_MODULES },
    };
  }

  const modules = {};
  for (const key of MODULE_KEYS) {
    modules[key] = Boolean(rawModules[key]);
  }

  return {
    mode: deriveModeFromModules(modules),
    modules,
  };
}

/**
 * Applies either the 'simple' or 'advanced' preset cleanly.
 */
export function applyModePreset(mode) {
  if (mode === 'advanced') {
    return {
      mode: 'advanced',
      modules: { ...DEFAULT_ADVANCED_MODULES },
    };
  }
  return {
    mode: 'simple',
    modules: { ...DEFAULT_SIMPLE_MODULES },
  };
}

/**
 * Auto-detects which modules an existing user already relies on so nothing
 * disappears when upgrading an account that has no saved preference yet.
 */
export function detectInitialUiPreferences(workspace = {}) {
  const {
    expenses = [],
    incomes = [],
    savingsGoals = [],
    goldTransactions = [],
    goldSettings = null,
    spendingBudgetConfig = null,
    displayCurrency = DEFAULT_DISPLAY_CURRENCY,
  } = workspace;

  const hasIncome = Array.isArray(incomes) && incomes.length > 0;
  const hasGold =
    (Array.isArray(goldTransactions) && goldTransactions.length > 0) ||
    Number(goldSettings?.target_yway || 0) > 0 ||
    Object.keys(goldSettings?.prices_by_purity || {}).length > 0;
  const hasAdvancedBudget = Boolean(
    spendingBudgetConfig &&
      ((spendingBudgetConfig.period_type &&
        spendingBudgetConfig.period_type !==
          DEFAULT_BUDGET_CONFIG.period_type) ||
        (Array.isArray(spendingBudgetConfig.history) &&
          spendingBudgetConfig.history.length > 0))
  );
  const hasSavingsPots =
    (Array.isArray(savingsGoals) && savingsGoals.length > 0) ||
    (Array.isArray(expenses) &&
      expenses.some(
        (e) => e?.category === 'Savings' && e?.savings_source === 'extra'
      ));
  const hasMultiCurrency =
    Array.isArray(expenses) &&
    expenses.some(
      (e) => e?.currency && displayCurrency && e.currency !== displayCurrency
    );

  const modules = {
    income: hasIncome,
    gold: hasGold,
    advancedBudget: hasAdvancedBudget,
    savingsPots: hasSavingsPots,
    multiCurrency: hasMultiCurrency,
  };

  return {
    mode: deriveModeFromModules(modules),
    modules,
  };
}

function getStorageKey(userId, isDemoMode = false) {
  if (isDemoMode) return DEMO_UI_PREFERENCES_KEY;
  if (!userId) return null;
  return `${UI_PREFERENCES_STORAGE_PREFIX}${userId}`;
}

export function readLocalUiPreferences(userId, isDemoMode = false) {
  if (typeof window === 'undefined') return null;
  const key = getStorageKey(userId, isDemoMode);
  if (!key) return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return normalizeUiPreferences(parsed);
  } catch {
    return null;
  }
}

export function writeLocalUiPreferences(
  userId,
  preferences,
  isDemoMode = false
) {
  if (typeof window === 'undefined') return;
  const key = getStorageKey(userId, isDemoMode);
  if (!key) return;
  try {
    const normalized = normalizeUiPreferences(preferences);
    window.localStorage.setItem(key, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function readMetadataUiPreferences(user) {
  const raw = user?.user_metadata?.ui_preferences;
  if (!raw || typeof raw !== 'object') return null;
  return normalizeUiPreferences(raw);
}

export async function persistUiPreferencesToServer(
  user,
  preferences,
  client = supabase
) {
  if (!user?.id) return false;
  if (!isNavigatorOnline() || typeof client?.auth?.updateUser !== 'function') {
    return false;
  }
  try {
    const normalized = normalizeUiPreferences(preferences);
    const { error } = await client.auth.updateUser({
      data: { ui_preferences: normalized },
    });
    return !error;
  } catch {
    return false;
  }
}

/**
 * Counts records tied to each optional module for subtle status badges inside
 * the Mode & Modules preferences modal.
 */
export function getModuleRecordCounts(workspace = {}) {
  const {
    expenses = [],
    incomes = [],
    savingsGoals = [],
    goldTransactions = [],
    spendingBudgetConfig = null,
    displayCurrency = DEFAULT_DISPLAY_CURRENCY,
  } = workspace;

  const foreignCurrencyCount = Array.isArray(expenses)
    ? expenses.filter((e) => e?.currency && e.currency !== displayCurrency)
        .length
    : 0;
  const historyCount = Array.isArray(spendingBudgetConfig?.history)
    ? spendingBudgetConfig.history.length
    : 0;

  return {
    income: Array.isArray(incomes) ? incomes.length : 0,
    gold: Array.isArray(goldTransactions) ? goldTransactions.length : 0,
    advancedBudget: historyCount,
    savingsPots: Array.isArray(savingsGoals) ? savingsGoals.length : 0,
    multiCurrency: foreignCurrencyCount,
  };
}
