import {
  DEFAULT_DISPLAY_CURRENCY,
  DEFAULT_EXCHANGE_RATES,
} from './constants.js';
import { DEFAULT_BUDGET_CONFIG } from './services/sanitizers.js';
import { supabase } from './supabaseClient.js';
import { isNavigatorOnline } from './sync/conflictMerge.js';

export const USER_GUIDE_STORAGE_KEY = 'ledgerflow-user-guide-seen';
export const USER_GUIDE_SEEN_USERS_STORAGE_KEY =
  'ledgerflow-user-guide-seen-users';
export const NEW_USER_MAX_AGE_MS = 24 * 60 * 60 * 1000;

function readSeenUserIds() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(USER_GUIDE_SEEN_USERS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id) => typeof id === 'string' && id.length > 0)
      : null;
  } catch {
    return null;
  }
}

export function hasSeenUserGuide(userId = null) {
  if (typeof window === 'undefined') return true;
  try {
    const seenUserIds = readSeenUserIds();
    if (seenUserIds) {
      if (userId) {
        return seenUserIds.includes(userId);
      }
      return (
        seenUserIds.length > 0 ||
        window.localStorage.getItem(USER_GUIDE_STORAGE_KEY) === '1'
      );
    }
    return window.localStorage.getItem(USER_GUIDE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markUserGuideSeen(userId = null) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(USER_GUIDE_STORAGE_KEY, '1');
    if (userId) {
      const seenUserIds = readSeenUserIds() || [];
      if (!seenUserIds.includes(userId)) {
        seenUserIds.push(userId);
        window.localStorage.setItem(
          USER_GUIDE_SEEN_USERS_STORAGE_KEY,
          JSON.stringify(seenUserIds)
        );
      }
    }
  } catch {
    // Ignore storage errors
  }
}

export function hasUserGuideSeenMetadata(user) {
  return Boolean(user?.user_metadata?.user_guide_seen);
}

export function isNewAuthUser(user, nowMs = Date.now()) {
  if (!user) return false;
  const candidateTimestamps = [
    user.created_at,
    user.email_confirmed_at,
    user.confirmed_at,
  ]
    .map((value) => (typeof value === 'string' ? Date.parse(value) : NaN))
    .filter((ms) => Number.isFinite(ms));

  if (candidateTimestamps.length === 0) {
    return true;
  }

  const latestAnchorMs = Math.max(...candidateTimestamps);
  return nowMs - latestAnchorMs <= NEW_USER_MAX_AGE_MS;
}

export function hasExistingWorkspaceActivity(workspace = {}) {
  const {
    expenses = [],
    incomes = [],
    savingsGoals = [],
    goldTransactions = [],
    customCategories = [],
    spendingBudgetEntries = [],
    monthlySavingsGoal = 0,
    monthlySavingsGoalCurrency,
    monthlySpendingBudget = 0,
    monthlySpendingBudgetCurrency,
    spendingBudgetConfig,
    goldSettings,
    displayCurrency,
    exchangeRates,
  } = workspace;

  if (
    expenses.length > 0 ||
    incomes.length > 0 ||
    savingsGoals.length > 0 ||
    goldTransactions.length > 0 ||
    customCategories.length > 0 ||
    spendingBudgetEntries.length > 0
  ) {
    return true;
  }

  if (
    Number(monthlySavingsGoal) > 0 ||
    Number(monthlySpendingBudget) > 0 ||
    Number(goldSettings?.target_yway) > 0 ||
    Object.keys(goldSettings?.prices_by_purity || {}).length > 0
  ) {
    return true;
  }

  if (
    spendingBudgetConfig &&
    (spendingBudgetConfig.start_date ||
      spendingBudgetConfig.end_date ||
      spendingBudgetConfig.cycle_id ||
      spendingBudgetConfig.started_at ||
      (Array.isArray(spendingBudgetConfig.history) &&
        spendingBudgetConfig.history.length > 0) ||
      (spendingBudgetConfig.period_type &&
        spendingBudgetConfig.period_type !== DEFAULT_BUDGET_CONFIG.period_type))
  ) {
    return true;
  }

  if (
    (displayCurrency && displayCurrency !== DEFAULT_DISPLAY_CURRENCY) ||
    (monthlySavingsGoalCurrency &&
      monthlySavingsGoalCurrency !== DEFAULT_DISPLAY_CURRENCY) ||
    (monthlySpendingBudgetCurrency &&
      monthlySpendingBudgetCurrency !== DEFAULT_DISPLAY_CURRENCY)
  ) {
    return true;
  }

  if (exchangeRates) {
    for (const [code, defaultRate] of Object.entries(DEFAULT_EXCHANGE_RATES)) {
      if (
        exchangeRates[code] !== undefined &&
        Number(exchangeRates[code]) !== defaultRate
      ) {
        return true;
      }
    }
  }

  return false;
}

export function shouldAutoShowUserGuide({
  userId,
  user,
  workspaceActivity,
  nowMs = Date.now(),
}) {
  if (!userId || !user) return false;
  if (hasSeenUserGuide(userId)) return false;
  if (hasUserGuideSeenMetadata(user)) return false;
  if (hasExistingWorkspaceActivity(workspaceActivity)) return false;
  if (!isNewAuthUser(user, nowMs)) return false;
  return true;
}

export async function persistUserGuideSeenToServer(user, client = supabase) {
  if (!user?.id || hasUserGuideSeenMetadata(user)) return false;
  if (!isNavigatorOnline() || typeof client?.auth?.updateUser !== 'function') {
    return false;
  }
  try {
    const { error } = await client.auth.updateUser({
      data: { user_guide_seen: true },
    });
    return !error;
  } catch {
    return false;
  }
}

export const USER_GUIDE_STEPS = [
  {
    id: 'welcome',
    tab: 'expenses',
    targetSelectors: [],
    iconName: 'sparkles',
    titleKey: 'guideWelcomeTitle',
    descKey: 'guideWelcomeDesc',
    tipKey: 'guideWelcomeTip',
  },
  {
    id: 'addExpense',
    tab: 'expenses',
    targetSelectors: [
      '[data-tour="add-expense-desktop"]',
      '[data-tour="add-expense-mobile"]',
    ],
    iconName: 'plus',
    titleKey: 'guideAddExpenseTitle',
    descKey: 'guideAddExpenseDesc',
    tipKey: 'guideAddExpenseTip',
  },
  {
    id: 'summary',
    tab: 'expenses',
    targetSelectors: ['[data-tour="summary-cards"]'],
    iconName: 'wallet',
    titleKey: 'guideSummaryTitle',
    descKey: 'guideSummaryDesc',
    tipKey: 'guideSummaryTip',
  },
  {
    id: 'filters',
    tab: 'expenses',
    targetSelectors: ['[data-tour="filter-bar"]'],
    iconName: 'search',
    titleKey: 'guideFiltersTitle',
    descKey: 'guideFiltersDesc',
    tipKey: 'guideFiltersTip',
  },
  {
    id: 'income',
    tab: 'budget',
    desktopTab: 'income',
    requiredModule: 'income',
    targetSelectors: ['[data-tour="income-section"]'],
    iconName: 'banknote',
    titleKey: 'guideIncomeTitle',
    descKey: 'guideIncomeDesc',
    tipKey: 'guideIncomeTip',
  },
  {
    id: 'budget',
    tab: 'budget',
    targetSelectors: ['[data-tour="budget-section"]'],
    iconName: 'target',
    titleKey: 'guideBudgetTitle',
    descKey: 'guideBudgetDesc',
    tipKey: 'guideBudgetTip',
  },
  {
    id: 'savings',
    tab: 'savings',
    targetSelectors: ['[data-tour="savings-section"]'],
    iconName: 'piggyBank',
    titleKey: 'guideSavingsTitle',
    descKey: 'guideSavingsDesc',
    tipKey: 'guideSavingsTip',
  },
  {
    id: 'gold',
    tab: 'savings',
    desktopTab: 'gold',
    requiredModule: 'gold',
    targetSelectors: ['[data-tour="gold-section"]'],
    iconName: 'coins',
    titleKey: 'guideGoldTitle',
    descKey: 'guideGoldDesc',
    tipKey: 'guideGoldTip',
  },
  {
    id: 'analytics',
    tab: 'analytics',
    targetSelectors: ['[data-tour="analytics-section"]'],
    iconName: 'barChart',
    titleKey: 'guideAnalyticsTitle',
    descKey: 'guideAnalyticsDesc',
    tipKey: 'guideAnalyticsTip',
  },
  {
    id: 'tools',
    tab: 'expenses',
    targetSelectors: [
      '[data-tour="header-tools-desktop"]',
      '[data-tour="header-menu-mobile"]',
      '[data-tour="header-currency"]',
    ],
    iconName: 'sliders',
    titleKey: 'guideToolsTitle',
    descKey: 'guideToolsDesc',
    tipKey: 'guideToolsTip',
  },
];

/**
 * Returns only the User Guide steps relevant to the user's enabled modules.
 */
export function getVisibleUserGuideSteps(modules = null) {
  if (!modules) return USER_GUIDE_STEPS;
  return USER_GUIDE_STEPS.filter((step) => {
    if (!step.requiredModule) return true;
    return Boolean(modules[step.requiredModule]);
  });
}
