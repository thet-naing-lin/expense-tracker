export const USER_GUIDE_STORAGE_KEY = 'ledgerflow-user-guide-seen';

export function hasSeenUserGuide() {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(USER_GUIDE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markUserGuideSeen() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(USER_GUIDE_STORAGE_KEY, '1');
  } catch {
    // Ignore storage errors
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
