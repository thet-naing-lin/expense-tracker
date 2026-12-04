export const LANGUAGE_STORAGE_KEY = 'ledgerflow-language';

export const LANGUAGES = [
  { code: 'en', label: 'EN', nativeName: 'English', locale: 'en-US' },
  { code: 'my', label: 'MY', nativeName: 'မြန်မာ', locale: 'my-MM-u-nu-latn' },
  { code: 'zh', label: 'ZH', nativeName: '中文', locale: 'zh-CN' },
];

export const VALID_LANGUAGE_CODES = new Set(LANGUAGES.map((l) => l.code));

export function getLanguageMeta(code) {
  return LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];
}

export function getInitialLanguage() {
  if (typeof window === 'undefined') return 'en';

  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (VALID_LANGUAGE_CODES.has(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }

  const navLang = String(window.navigator?.language || '').toLowerCase();
  if (navLang.startsWith('my')) return 'my';
  if (navLang.startsWith('zh')) return 'zh';
  return 'en';
}

export function applyLanguage(lang) {
  const safe = VALID_LANGUAGE_CODES.has(lang) ? lang : 'en';
  if (typeof document !== 'undefined') {
    document.documentElement.lang = safe;
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, safe);
    } catch {
      // Ignore storage errors
    }
  }
}

export const CATEGORY_TRANSLATIONS = {
  en: {
    Food: 'Food',
    Transport: 'Transport',
    Bills: 'Bills',
    Shopping: 'Shopping',
    Health: 'Health',
    Savings: 'Savings',
    Other: 'Other',
  },
  my: {
    Food: 'အစားအသောက်',
    Transport: 'သွားလာရေး',
    Bills: 'ဘေလ်များ',
    Shopping: 'ဈေးဝယ်',
    Health: 'ကျန်းမာရေး',
    Savings: 'စုငွေ',
    Other: 'အခြား',
  },
  zh: {
    Food: '餐饮',
    Transport: '交通',
    Bills: '账单',
    Shopping: '购物',
    Health: '医疗健康',
    Savings: '储蓄',
    Other: '其他',
  },
};

export const CURRENCY_NAME_TRANSLATIONS = {
  en: {
    MMK: 'Myanmar Kyat',
    USD: 'US Dollar',
    THB: 'Thai Baht',
    SGD: 'Singapore Dollar',
    TWD: 'New Taiwan Dollar',
  },
  my: {
    MMK: 'မြန်မာကျပ်',
    USD: 'အမေရိကန်ဒေါ်လာ',
    THB: 'ထိုင်းဘတ်',
    SGD: 'စင်ကာပူဒေါ်လာ',
    TWD: 'ထိုင်ဝမ်ဒေါ်လာ',
  },
  zh: {
    MMK: '缅甸元',
    USD: '美元',
    THB: '泰铢',
    SGD: '新加坡元',
    TWD: '新台币',
  },
};

export const TRANSLATIONS = {
  en: {
    appName: 'LedgerFlow',
    appSubtitle: 'Multi-currency personal expense tracker synced across phone & desktop',
    loadingWorkspace: 'Loading your workspace...',
    syncingWorkspace: 'Syncing expenses, savings goals & currency settings...',
    demoBadge: 'Demo',
    demoSessionLabel: 'Local Demo Session (unsynced)',
    demoBanner:
      'Local Demo Mode — sample data only. Add Supabase credentials in .env to sync across devices.',
    exitDemo: 'Exit Demo',
    schemaBannerPrefix: 'Database upgrade needed for latest features:',
    schemaBannerBody:
      'Run the updated schema.sql in your Supabase SQL Editor, then refresh to sync.',
    securedFooter: 'Secured with Supabase Auth & PostgreSQL Row Level Security (RLS).',

    // Auth
    signIn: 'Sign In',
    createAccount: 'Create Account',
    createFreeAccount: 'Create Free Account',
    email: 'Email',
    emailPlaceholder: 'you@example.com',
    password: 'Password',
    passwordPlaceholder: 'At least 6 characters',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    supabaseNotConfigured: 'Supabase credentials not configured yet',
    supabaseSetupHint:
      'Copy .env.example to .env, add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, and run schema.sql in Supabase SQL Editor.',
    previewLocalDemo: 'Preview Local Demo (No Sync)',
    authMissingConfigError: 'Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY first.',
    authInvalidEmail: 'Please enter your email address.',
    authShortPassword: 'Password must be at least 6 characters.',
    authConfirmEmailInfo:
      'Account created! Check your email inbox for a confirmation link before signing in.',

    // Header & toggles
    languageLabel: 'Language',
    displayCurrencyLabel: 'Display currency',
    switchToLightMode: 'Switch to light mode',
    switchToDarkMode: 'Switch to dark mode',
    categoriesBtn: 'Categories',
    manageCategoriesLabel: 'Manage categories',
    ratesBtn: 'Rates',
    currencySettingsLabel: 'Currency settings',
    exportBtn: 'Export',
    exportExpensesLabel: 'Export expenses',
    syncExpensesLabel: 'Sync expenses',
    addExpense: 'Add Expense',
    signOutLabel: 'Sign out',
    exitDemoLabel: 'Exit demo',
    openMenuLabel: 'Open menu',
    closeMenuLabel: 'Close menu',
    toolsSection: 'Workspace Tools',

    // Summary cards
    totalSpent: 'Total Spent',
    filteredSpent: 'Filtered Spent',
    thisMonthSpending: "This Month's Spending",
    totalSaved: 'Total Saved',
    filteredSaved: 'Filtered Saved',
    topCategory: 'Top Category',
    noSpendingYet: 'No spending yet',
    addSpendingHint: 'Add a spending entry to see top categories',
    acrossExpensesExclSavings: ({ count }) =>
      `Across ${count} ${count === 1 ? 'expense' : 'expenses'} (excl. savings)`,
    filteredSpendingSummary: ({ count, allTime }) =>
      `${count} spending • All-time ${allTime}`,
    filteredSavingsSummary: ({ count, allTime }) =>
      `${count} savings • All-time ${allTime}`,
    thisMonthSavedSummary: ({ amount }) => `This month: ${amount}`,
    monthEntriesSummary: ({ month, count }) =>
      `${month} • ${count} ${count === 1 ? 'entry' : 'entries'}`,
    itemCount: ({ count }) => `${count} ${count === 1 ? 'item' : 'items'}`,
    entryCount: ({ count }) => `${count} ${count === 1 ? 'entry' : 'entries'}`,

    // Savings Hub
    savingsHub: 'Savings Hub',
    savingsRateBadge: ({ rate }) => `${rate}% savings rate this month`,
    netSavedMonthLine: ({ month, net, deposits, withdrawals }) =>
      `${month}: Net saved ${net} (Deposits ${deposits} • Withdrawals ${withdrawals})`,
    editMonthlyGoal: 'Edit Monthly Goal',
    setMonthlyGoal: 'Set Monthly Goal',
    newSavingsGoal: 'New Savings Goal',
    monthGoalLabel: ({ month }) => `${month} Goal:`,
    goalReachedPct: ({ pct }) => `Goal reached (${pct}%)`,
    goalProgressToGo: ({ pct, remaining }) => `${pct}% • ${remaining} to go`,
    noMonthlyGoalPrompt:
      'No monthly savings target set yet. Set one to track your monthly progress.',
    setGoalLink: 'Set goal',
    savingsPotsTitle: ({ count }) => `Savings Goals / Pots (${count})`,
    generalUnassigned: 'General unassigned:',
    createFirstSavingsGoal: 'Create your first Savings Goal',
    createFirstSavingsGoalHint:
      'Organize deposits and withdrawals into dedicated pots like Emergency Fund, Travel, or New Gear.',
    createSavingsGoalBtn: 'Create Savings Goal',
    ofTarget: ({ target }) => `of ${target}`,
    targetPrefix: 'Target:',
    targetReached: 'Target reached!',
    amountLeft: ({ amount }) => `${amount} left`,
    deposit: 'Deposit',
    withdraw: 'Withdraw',
    deleteBtn: 'Delete',

    // Charts
    spendingBreakdown: 'Spending Breakdown',
    savingsVsSpending: 'Savings vs. Spending',
    spendingCategoriesIn: ({ currency }) =>
      `Spending categories (excluding Savings) in ${currency}`,
    monthlyComparisonIn: ({ currency }) => `Monthly comparison in ${currency}`,
    donutChartLabel: 'Donut chart',
    barChartLabel: 'Bar chart',
    comparisonChartLabel: 'Savings vs Spending chart',
    savingsVsSpendTab: 'Savings vs. Spend',
    spendingLegend: 'Spending',
    netSavedLegend: 'Net Saved',
    spentLabel: 'Spent',
    savingsRateTooltip: ({ rate }) => `Savings rate: ${rate}%`,
    noMonthlyHistory: 'No monthly history to compare yet',
    noMonthlyHistoryHint:
      'Add spending or savings entries to visualize monthly trends.',
    noCategoryData: 'No spending category data to chart yet',
    noCategoryDataHint:
      'Add spending entries or switch to Savings vs. Spend to see savings trends.',

    // Filters
    searchNotesPlaceholder: 'Search notes (e.g., lunch, taxi, rent)...',
    searchNotesLabel: 'Search notes',
    clearSearchLabel: 'Clear search',
    filterByMonthLabel: 'Filter by month',
    filterByCategoryLabel: 'Filter by category',
    allMonths: 'All Months',
    allCategories: 'All Categories',
    showingResults: ({ count }) =>
      `Showing ${count} ${count === 1 ? 'expense' : 'expenses'}`,
    clearFilters: 'Clear filters',

    // Expense List
    noExpensesYet: 'No expenses recorded yet',
    noExpensesYetHint:
      'Log your first expense or savings entry in MMK, USD, THB, SGD, or TWD and watch your charts update automatically.',
    addFirstExpense: 'Add your first expense',
    noMatchingExpenses: 'No matching expenses',
    noMatchingExpensesHint:
      'Try selecting a different month, category, or search term.',
    clearAllFilters: 'Clear all filters',
    dateCol: 'Date',
    categoryCol: 'Category',
    noteCol: 'Note',
    originalCol: 'Original',
    inCurrencyCol: ({ currency }) => `In ${currency}`,
    actionsCol: 'Actions',
    noNote: 'No note',
    origPrefix: 'Orig:',
    savedInCurrency: ({ currency }) => `Saved in ${currency}`,
    depositBadge: 'Deposit',
    withdrawalBadge: 'Withdrawal',

    // Expense Modal
    editExpenseTitle: 'Edit Expense',
    addSavingsDepositTitle: 'Add Savings Deposit',
    withdrawSavingsTitle: 'Withdraw from Savings',
    addExpenseTitle: 'Add Expense',
    amountLabel: 'Amount',
    dateLabel: 'Date',
    currencyLabel: 'Currency',
    atCurrentRate: 'at your current exchange rate',
    categoryLabel: 'Category',
    manageCustom: 'Manage custom',
    customChip: 'Custom',
    savingsActionLabel: 'Savings Action',
    depositPlus: 'Deposit (+)',
    withdrawMinus: 'Withdraw (-)',
    savingsGoalPotLabel: 'Savings Goal / Pot',
    generalSavingsUnassigned: 'General Savings (Unassigned)',
    noteLabel: 'Note',
    optionalLabel: '(optional)',
    notePlaceholderSavings: 'e.g., Monthly transfer, emergency buffer...',
    notePlaceholderExpense: 'What was this for?',
    cancel: 'Cancel',
    saveChanges: 'Save Changes',
    saveExpense: 'Save Expense',
    invalidAmountError: 'Please enter an amount greater than 0.',
    missingDateError: 'Please select a date.',

    // Categories Modal
    customCategoriesTitle: 'Custom Categories',
    customCategoriesSubtitle:
      'Create personal spending categories synced across your phone and desktop.',
    editingCategoryTitle: ({ name }) => `Editing "${name}"`,
    addNewCategoryTitle: 'Add New Category',
    cancelEdit: 'Cancel edit',
    categoryNameLabel: 'Category Name',
    categoryNamePlaceholder: 'e.g., Coffee, Rent, Pets, Gym',
    colorLabel: 'Color',
    iconLabel: 'Icon',
    saveCategoryChanges: 'Save Category Changes',
    addCategoryBtn: 'Add Category',
    yourCustomCategories: ({ count }) => `Your Custom Categories (${count})`,
    noCustomCategoriesYet:
      'No custom categories yet. Add one above (e.g., Coffee, Rent, Subscriptions).',
    removeBtn: 'Remove',
    builtinCategoriesTitle: 'Built-in Categories',

    // Savings Goal Modal
    editSavingsGoalTitle: 'Edit Savings Goal',
    newSavingsGoalTitle: 'New Savings Goal',
    goalNameLabel: 'Goal Name',
    goalNamePlaceholder: 'e.g., Emergency Fund, Japan Trip',
    targetAmountLabel: 'Target Amount',
    accentColorLabel: 'Accent Color',
    updateGoalBtn: 'Update Goal',
    createGoalBtn: 'Create Goal',
    goalNameRequiredError: 'Please enter a goal name.',
    goalTargetError: 'Please enter a target amount greater than 0.',

    // Monthly Goal Modal
    monthlySavingsGoalTitle: 'Monthly Savings Goal',
    monthlyGoalSubtitle:
      'Track how much you aim to save each month. Synced across your devices.',
    monthlyTargetLabel: 'Monthly Target',
    monthlyTargetPlaceholder: '0 (no goal)',
    inCurrencyText: ({ currency }) => `in ${currency}`,
    saveMonthlyGoalBtn: 'Save Monthly Goal',
    monthlyGoalInvalidError: 'Enter 0 (to clear) or a positive monthly goal.',

    // Currency Settings Modal
    currencySettingsTitle: 'Currency Settings',
    currencySettingsSubtitle:
      'Set custom exchange rates anchored to 1 USD. Saved rates sync across your devices.',
    referenceBaseCurrency: 'Reference base currency',
    baseRateBadge: '1.00 (Base)',
    crossRatePreviewTitle: ({ currency }) =>
      `Quick Cross-Rate Preview (in ${currency})`,
    resetDefaults: 'Reset Defaults',
    saveRates: 'Save Rates',

    // Export Modal
    exportBackupTitle: 'Export Backup',
    exportBackupSubtitle: ({ currency }) =>
      `Includes original amounts, savings goals, and converted equivalents in ${currency}.`,
    whichRecords: 'Which records?',
    filteredView: 'Filtered View',
    allRecords: 'All Records',
    recordCount: ({ count }) =>
      `${count} ${count === 1 ? 'record' : 'records'}`,
    downloadCsv: 'Download CSV',
    csvSubtitle: 'Excel & Google Sheets compatible',
    downloadJson: 'Download JSON',
    jsonSubtitle: 'Full structured data & exchange rates',

    // Toasts
    toastDemoActive: 'Demo mode active — data stays in this browser session.',
    toastCurrencySwitched: ({ currency }) =>
      `Display currency switched to ${currency}`,
    toastCurrencySaved: ({ currency }) =>
      `Display currency set to ${currency}`,
    toastRatesUpdatedDemo: 'Exchange rates updated (Demo Mode).',
    toastRatesSynced: 'Exchange rates saved and synced across devices.',
    toastMonthlyGoalUpdated: 'Monthly savings goal updated.',
    toastMonthlyGoalCleared: 'Monthly savings goal cleared.',
    toastMonthlyGoalSynced: 'Monthly savings goal saved & synced.',
    toastCategoriesUpdated: 'Custom categories updated.',
    toastCategoriesSynced: 'Custom categories saved & synced.',
    toastGoalUpdated: 'Savings goal updated.',
    toastGoalCreated: 'Savings goal created.',
    toastGoalDeleted: 'Savings goal deleted.',
    toastGoalDeletedPreserved:
      'Savings goal deleted (linked entries preserved).',
    toastEntryUpdated: 'Entry updated.',
    toastDepositAdded: 'Savings deposit added.',
    toastWithdrawalAdded: 'Savings withdrawal recorded.',
    toastExpenseAdded: 'Expense added.',
    toastDepositSaved: 'Savings deposit saved.',
    toastWithdrawalSaved: 'Savings withdrawal saved.',
    toastExpenseSaved: 'Expense saved.',
    toastEntryDeleted: 'Entry deleted.',
    toastExportedCsv: ({ count }) => `Exported ${count} records to CSV.`,
    toastExportedJson: ({ count }) => `Exported ${count} records to JSON.`,
  },

  my: {
    appName: 'LedgerFlow',
    appSubtitle: 'ဖုန်းနှင့် ကွန်ပျူတာကြား ချိတ်ဆက်ထားသော ငွေကြေးမျိုးစုံ အသုံးစရိတ် မှတ်တမ်း',
    loadingWorkspace: 'သင့်အချက်အလက်များ ဖွင့်နေပါသည်...',
    syncingWorkspace: 'အသုံးစရိတ်၊ စုငွေနှင့် ငွေလဲနှုန်းများ ချိတ်ဆက်နေပါသည်...',
    demoBadge: 'စမ်းသပ်',
    demoSessionLabel: 'စက်တွင်း စမ်းသပ်စနစ် (Sync မရှိ)',
    demoBanner:
      'စက်တွင်း စမ်းသပ်စနစ် — နမူနာဒေတာသာ ဖြစ်သည်။ စက်ပစ္စည်းများအကြား Sync လုပ်ရန် .env တွင် Supabase key များ ထည့်ပါ။',
    exitDemo: 'စမ်းသပ်စနစ်မှ ထွက်ရန်',
    schemaBannerPrefix: 'လုပ်ဆောင်ချက်အသစ်များအတွက် ဒေတာဘေ့စ် အဆင့်မြှင့်ရန် လိုအပ်သည်:',
    schemaBannerBody:
      'Supabase SQL Editor တွင် နောက်ဆုံးထွက် schema.sql ကို Run ပြီး Refresh နှိပ်ပါ။',
    securedFooter: 'Supabase Auth နှင့် PostgreSQL Row Level Security (RLS) ဖြင့် လုံခြုံစွာ ကာကွယ်ထားသည်။',

    signIn: 'အကောင့်ဝင်ရန်',
    createAccount: 'အကောင့်အသစ်ဖွင့်ရန်',
    createFreeAccount: 'အခမဲ့ အကောင့်ဖွင့်ရန်',
    email: 'အီးမေးလ်',
    emailPlaceholder: 'you@example.com',
    password: 'စကားဝှက်',
    passwordPlaceholder: 'အနည်းဆုံး စာလုံး ၆ လုံး',
    showPassword: 'စကားဝှက် ပြရန်',
    hidePassword: 'စကားဝှက် ဖွက်ရန်',
    supabaseNotConfigured: 'Supabase ချိတ်ဆက်မှု မပြင်ဆင်ရသေးပါ',
    supabaseSetupHint:
      '.env.example ကို .env သို့ ကူးယူ၍ VITE_SUPABASE_URL နှင့် VITE_SUPABASE_ANON_KEY ထည့်ပါ။ ထို့နောက် Supabase SQL Editor တွင် schema.sql ကို Run ပါ။',
    previewLocalDemo: 'စမ်းသပ်စနစ် ကြည့်ရှုရန် (Sync မရှိ)',
    authMissingConfigError: 'VITE_SUPABASE_URL နှင့် VITE_SUPABASE_ANON_KEY ကို ဦးစွာ ထည့်ပါ။',
    authInvalidEmail: 'သင့်အီးမေးလ်လိပ်စာ ထည့်ပါ။',
    authShortPassword: 'စကားဝှက်သည် အနည်းဆုံး စာလုံး ၆ လုံး ရှိရမည်။',
    authConfirmEmailInfo:
      'အကောင့်ဖွင့်ပြီးပါပြီ။ အကောင့်မဝင်မီ သင့်အီးမေးလ်ရှိ အတည်ပြုလင့်ခ်ကို စစ်ဆေးနှိပ်ပါ။',

    languageLabel: 'ဘာသာစကား',
    displayCurrencyLabel: 'ပြသမည့် ငွေကြေး',
    switchToLightMode: 'အလင်းစနစ်သို့ ပြောင်းရန်',
    switchToDarkMode: 'အမှောင်စနစ်သို့ ပြောင်းရန်',
    categoriesBtn: 'အမျိုးအစားများ',
    manageCategoriesLabel: 'အမျိုးအစားများ စီမံရန်',
    ratesBtn: 'ငွေလဲနှုန်း',
    currencySettingsLabel: 'ငွေကြေး ဆက်တင်များ',
    exportBtn: 'ထုတ်ယူရန်',
    exportExpensesLabel: 'အသုံးစရိတ် ထုတ်ယူရန်',
    syncExpensesLabel: 'ဒေတာ Sync လုပ်ရန်',
    addExpense: 'အသုံးစရိတ်ထည့်ရန်',
    signOutLabel: 'အကောင့်ထွက်ရန်',
    exitDemoLabel: 'စမ်းသပ်စနစ်မှ ထွက်ရန်',
    openMenuLabel: 'မီနူး ဖွင့်ရန်',
    closeMenuLabel: 'မီနူး ပိတ်ရန်',
    toolsSection: 'စီမံခန့်ခွဲမှု',

    totalSpent: 'စုစုပေါင်း အသုံးစရိတ်',
    filteredSpent: 'စစ်ထုတ်ထားသော အသုံးစရိတ်',
    thisMonthSpending: 'ယခုလ အသုံးစရိတ်',
    totalSaved: 'စုစုပေါင်း စုငွေ',
    filteredSaved: 'စစ်ထုတ်ထားသော စုငွေ',
    topCategory: 'အများဆုံး အမျိုးအစား',
    noSpendingYet: 'အသုံးစရိတ် မရှိသေးပါ',
    addSpendingHint: 'အများဆုံး အမျိုးအစားကို ကြည့်ရန် အသုံးစရိတ်တစ်ခု ထည့်ပါ',
    acrossExpensesExclSavings: ({ count }) =>
      `အသုံးစရိတ် ${count} ခု (စုငွေ မပါဝင်ပါ)`,
    filteredSpendingSummary: ({ count, allTime }) =>
      `စစ်ထုတ် ${count} ခု • စုစုပေါင်း ${allTime}`,
    filteredSavingsSummary: ({ count, allTime }) =>
      `စုငွေ ${count} ခု • စုစုပေါင်း ${allTime}`,
    thisMonthSavedSummary: ({ amount }) => `ယခုလ: ${amount}`,
    monthEntriesSummary: ({ month, count }) => `${month} • မှတ်တမ်း ${count} ခု`,
    itemCount: ({ count }) => `(${count} ခု)`,
    entryCount: ({ count }) => `${count} ခု`,

    savingsHub: 'စုငွေစင်တာ',
    savingsRateBadge: ({ rate }) => `ယခုလ စုငွေနှုန်း ${rate}%`,
    netSavedMonthLine: ({ month, net, deposits, withdrawals }) =>
      `${month}: အသားတင်စုငွေ ${net} (သွင်းငွေ ${deposits} • ထုတ်ငွေ ${withdrawals})`,
    editMonthlyGoal: 'လစဉ်ပန်းတိုင် ပြင်ရန်',
    setMonthlyGoal: 'လစဉ်ပန်းတိုင် သတ်မှတ်ရန်',
    newSavingsGoal: 'စုငွေပန်းတိုင်အသစ်',
    monthGoalLabel: ({ month }) => `${month} ပန်းတိုင်:`,
    goalReachedPct: ({ pct }) => `ပန်းတိုင်ပြည့်ပြီး (${pct}%)`,
    goalProgressToGo: ({ pct, remaining }) => `${pct}% • ${remaining} လိုသေးသည်`,
    noMonthlyGoalPrompt:
      'လစဉ် စုငွေပန်းတိုင် မသတ်မှတ်ရသေးပါ။ လစဉ်တိုးတက်မှုကို ခြေရာခံရန် သတ်မှတ်ပါ။',
    setGoalLink: 'ပန်းတိုင်သတ်မှတ်ရန်',
    savingsPotsTitle: ({ count }) => `စုငွေပန်းတိုင်များ (${count})`,
    generalUnassigned: 'အထွေထွေ စုငွေ:',
    createFirstSavingsGoal: 'သင်၏ ပထမဆုံး စုငွေပန်းတိုင်ကို ဖန်တီးပါ',
    createFirstSavingsGoalHint:
      'အရေးပေါ်ရန်ပုံငွေ၊ ခရီးသွားစရိတ် စသည့် ရည်ရွယ်ချက်အလိုက် စုငွေအိုးများ ခွဲထားနိုင်ပါသည်။',
    createSavingsGoalBtn: 'စုငွေပန်းတိုင် ဖန်တီးရန်',
    ofTarget: ({ target }) => `/ ${target}`,
    targetPrefix: 'ပန်းတိုင်:',
    targetReached: 'ပန်းတိုင် ပြည့်မြောက်ပြီ!',
    amountLeft: ({ amount }) => `${amount} လိုသေးသည်`,
    deposit: 'ငွေသွင်းရန်',
    withdraw: 'ငွေထုတ်ရန်',
    deleteBtn: 'ဖျက်ရန်',

    spendingBreakdown: 'အသုံးစရိတ် ခွဲခြမ်းစိတ်ဖြာမှု',
    savingsVsSpending: 'စုငွေ နှင့် အသုံးစရိတ်',
    spendingCategoriesIn: ({ currency }) =>
      `အသုံးစရိတ် အမျိုးအစားများ (${currency} ဖြင့်, စုငွေ မပါ)`,
    monthlyComparisonIn: ({ currency }) => `လစဉ်နှိုင်းယှဉ်ချက် (${currency} ဖြင့်)`,
    donutChartLabel: 'ဒိုးနပ်ဂရပ်',
    barChartLabel: 'ဘားဂရပ်',
    comparisonChartLabel: 'စုငွေ နှင့် အသုံးစရိတ် ဂရပ်',
    savingsVsSpendTab: 'စုငွေ နှင့် အသုံး',
    spendingLegend: 'အသုံးစရိတ်',
    netSavedLegend: 'အသားတင်စုငွေ',
    spentLabel: 'သုံးစွဲငွေ',
    savingsRateTooltip: ({ rate }) => `စုငွေနှုန်း: ${rate}%`,
    noMonthlyHistory: 'နှိုင်းယှဉ်ရန် လစဉ်မှတ်တမ်း မရှိသေးပါ',
    noMonthlyHistoryHint:
      'လစဉ်လမ်းကြောင်းကို ကြည့်ရန် အသုံးစရိတ် သို့မဟုတ် စုငွေ မှတ်တမ်းများ ထည့်ပါ။',
    noCategoryData: 'ပြသရန် အသုံးစရိတ် အမျိုးအစား ဒေတာ မရှိသေးပါ',
    noCategoryDataHint:
      'အသုံးစရိတ် ထည့်ပါ သို့မဟုတ် စုငွေ နှင့် အသုံး ဂရပ်သို့ ပြောင်းကြည့်ပါ။',

    searchNotesPlaceholder: 'မှတ်ချက် ရှာရန် (ဥပမာ - ထမင်း၊ ကားခ)...',
    searchNotesLabel: 'မှတ်ချက် ရှာရန်',
    clearSearchLabel: 'ရှာဖွေမှု ဖျက်ရန်',
    filterByMonthLabel: 'လအလိုက် စစ်ထုတ်ရန်',
    filterByCategoryLabel: 'အမျိုးအစားအလိုက် စစ်ထုတ်ရန်',
    allMonths: 'လအားလုံး',
    allCategories: 'အမျိုးအစားအားလုံး',
    showingResults: ({ count }) => `မှတ်တမ်း ${count} ခု ပြသနေသည်`,
    clearFilters: 'စစ်ထုတ်မှု ဖျက်ရန်',

    noExpensesYet: 'အသုံးစရိတ် မှတ်တမ်း မရှိသေးပါ',
    noExpensesYetHint:
      'MMK, USD, THB, SGD, TWD တို့ဖြင့် ပထမဆုံး အသုံးစရိတ် သို့မဟုတ် စုငွေကို ထည့်သွင်းပါ။',
    addFirstExpense: 'ပထမဆုံး အသုံးစရိတ် ထည့်ရန်',
    noMatchingExpenses: 'ကိုက်ညီသော မှတ်တမ်း မရှိပါ',
    noMatchingExpensesHint: 'အခြားလ၊ အမျိုးအစား သို့မဟုတ် စာသားဖြင့် ထပ်မံရှာဖွေပါ။',
    clearAllFilters: 'စစ်ထုတ်မှုအားလုံး ဖျက်ရန်',
    dateCol: 'နေ့စွဲ',
    categoryCol: 'အမျိုးအစား',
    noteCol: 'မှတ်ချက်',
    originalCol: 'မူရင်းငွေ',
    inCurrencyCol: ({ currency }) => `${currency} ဖြင့်`,
    actionsCol: 'လုပ်ဆောင်ချက်',
    noNote: 'မှတ်ချက်မရှိ',
    origPrefix: 'မူရင်း:',
    savedInCurrency: ({ currency }) => `${currency} ဖြင့် သိမ်းထားသည်`,
    depositBadge: 'ငွေသွင်း',
    withdrawalBadge: 'ငွေထုတ်',

    editExpenseTitle: 'မှတ်တမ်း ပြင်ဆင်ရန်',
    addSavingsDepositTitle: 'စုငွေ ထည့်သွင်းရန်',
    withdrawSavingsTitle: 'စုငွေမှ ထုတ်ယူရန်',
    addExpenseTitle: 'အသုံးစရိတ် ထည့်ရန်',
    amountLabel: 'ငွေပမာဏ',
    dateLabel: 'နေ့စွဲ',
    currencyLabel: 'ငွေကြေး',
    atCurrentRate: 'လက်ရှိ ငွေလဲနှုန်းဖြင့်',
    categoryLabel: 'အမျိုးအစား',
    manageCustom: 'စိတ်ကြိုက် စီမံရန်',
    customChip: 'စိတ်ကြိုက်',
    savingsActionLabel: 'စုငွေ လုပ်ဆောင်ချက်',
    depositPlus: 'ငွေသွင်း (+)',
    withdrawMinus: 'ငွေထုတ် (-)',
    savingsGoalPotLabel: 'စုငွေပန်းတိုင်',
    generalSavingsUnassigned: 'အထွေထွေ စုငွေ (ပန်းတိုင်မရွေး)',
    noteLabel: 'မှတ်ချက်',
    optionalLabel: '(မထည့်လည်းရ)',
    notePlaceholderSavings: 'ဥပမာ - လစဉ်စုငွေ၊ အရေးပေါ်ရန်ပုံငွေ...',
    notePlaceholderExpense: 'ဘာအတွက် သုံးခဲ့သလဲ?',
    cancel: 'မလုပ်တော့ပါ',
    saveChanges: 'ပြောင်းလဲမှု သိမ်းရန်',
    saveExpense: 'မှတ်တမ်း သိမ်းရန်',
    invalidAmountError: '၀ ထက်ကြီးသော ငွေပမာဏ ထည့်ပါ။',
    missingDateError: 'နေ့စွဲ ရွေးချယ်ပါ။',

    customCategoriesTitle: 'စိတ်ကြိုက် အမျိုးအစားများ',
    customCategoriesSubtitle:
      'ဖုန်းနှင့် ကွန်ပျူတာကြား Sync ဖြစ်မည့် ကိုယ်ပိုင်အသုံးစရိတ် အမျိုးအစားများ ဖန်တီးပါ။',
    editingCategoryTitle: ({ name }) => `"${name}" ကို ပြင်ဆင်နေသည်`,
    addNewCategoryTitle: 'အမျိုးအစားအသစ် ထည့်ရန်',
    cancelEdit: 'ပြင်ဆင်မှု ဖျက်ရန်',
    categoryNameLabel: 'အမျိုးအစား အမည်',
    categoryNamePlaceholder: 'ဥပမာ - ကော်ဖီ၊ အိမ်လခ၊ အားကစား',
    colorLabel: 'အရောင်',
    iconLabel: 'အိုင်ကွန်',
    saveCategoryChanges: 'အမျိုးအစား ပြောင်းလဲမှု သိမ်းရန်',
    addCategoryBtn: 'အမျိုးအစား ထည့်ရန်',
    yourCustomCategories: ({ count }) => `သင့်စိတ်ကြိုက် အမျိုးအစားများ (${count})`,
    noCustomCategoriesYet:
      'စိတ်ကြိုက် အမျိုးအစား မရှိသေးပါ။ အပေါ်တွင် အသစ်ထည့်နိုင်ပါသည်။',
    removeBtn: 'ဖယ်ရှားရန်',
    builtinCategoriesTitle: 'မူလပါ အမျိုးအစားများ',

    editSavingsGoalTitle: 'စုငွေပန်းတိုင် ပြင်ရန်',
    newSavingsGoalTitle: 'စုငွေပန်းတိုင်အသစ်',
    goalNameLabel: 'ပန်းတိုင် အမည်',
    goalNamePlaceholder: 'ဥပမာ - အရေးပေါ်ရန်ပုံငွေ၊ ခရီးစရိတ်',
    targetAmountLabel: 'ပန်းတိုင် ပမာဏ',
    accentColorLabel: 'အရောင်',
    updateGoalBtn: 'ပန်းတိုင် ပြင်ရန်',
    createGoalBtn: 'ပန်းတိုင် ဖန်တီးရန်',
    goalNameRequiredError: 'ပန်းတိုင် အမည် ထည့်ပါ။',
    goalTargetError: '၀ ထက်ကြီးသော ပန်းတိုင် ပမာဏ ထည့်ပါ။',

    monthlySavingsGoalTitle: 'လစဉ် စုငွေပန်းတိုင်',
    monthlyGoalSubtitle:
      'လစဉ် စုဆောင်းလိုသော ပမာဏကို ခြေရာခံပါ။ စက်ပစ္စည်းအားလုံးတွင် Sync ဖြစ်သည်။',
    monthlyTargetLabel: 'လစဉ် ပန်းတိုင်',
    monthlyTargetPlaceholder: '0 (ပန်းတိုင်မရှိ)',
    inCurrencyText: ({ currency }) => `${currency} ဖြင့်`,
    saveMonthlyGoalBtn: 'လစဉ်ပန်းတိုင် သိမ်းရန်',
    monthlyGoalInvalidError: '0 (ဖျက်ရန်) သို့မဟုတ် အပေါင်းဂဏန်း ထည့်ပါ။',

    currencySettingsTitle: 'ငွေကြေး ဆက်တင်များ',
    currencySettingsSubtitle:
      '1 USD အပေါ် အခြေခံ၍ ငွေလဲနှုန်းများ သတ်မှတ်ပါ။ စက်ပစ္စည်းအားလုံးတွင် Sync ဖြစ်သည်။',
    referenceBaseCurrency: 'အခြေခံ ငွေကြေး',
    baseRateBadge: '1.00 (အခြေခံ)',
    crossRatePreviewTitle: ({ currency }) =>
      `အမြန် ငွေလဲနှုန်း ကြည့်ရှုရန် (${currency} ဖြင့်)`,
    resetDefaults: 'မူလနှုန်း ပြန်ထားရန်',
    saveRates: 'နှုန်းထားများ သိမ်းရန်',

    exportBackupTitle: 'အရန်သိမ်း ထုတ်ယူရန်',
    exportBackupSubtitle: ({ currency }) =>
      `မူရင်းငွေ၊ စုငွေပန်းတိုင်များနှင့် ${currency} ပြောင်းလဲနှုန်းများ ပါဝင်သည်။`,
    whichRecords: 'မည်သည့် မှတ်တမ်းများကို ထုတ်မည်နည်း?',
    filteredView: 'စစ်ထုတ်ထားသည်များ',
    allRecords: 'မှတ်တမ်းအားလုံး',
    recordCount: ({ count }) => `မှတ်တမ်း ${count} ခု`,
    downloadCsv: 'CSV ဒေါင်းလုဒ်လုပ်ရန်',
    csvSubtitle: 'Excel နှင့် Google Sheets တွင် ဖွင့်နိုင်သည်',
    downloadJson: 'JSON ဒေါင်းလုဒ်လုပ်ရန်',
    jsonSubtitle: 'ဒေတာအပြည့်အစုံနှင့် ငွေလဲနှုန်းများ',

    toastDemoActive: 'စမ်းသပ်စနစ် ဖွင့်ထားသည် — ဒေတာများသည် ဤဘရောက်ဇာတွင်သာ ရှိမည်။',
    toastCurrencySwitched: ({ currency }) =>
      `ပြသမည့် ငွေကြေးကို ${currency} သို့ ပြောင်းပြီးပါပြီ`,
    toastCurrencySaved: ({ currency }) =>
      `ပြသမည့် ငွေကြေး ${currency} ကို သိမ်းပြီးပါပြီ`,
    toastRatesUpdatedDemo: 'ငွေလဲနှုန်းများ ပြင်ပြီးပါပြီ (စမ်းသပ်စနစ်)။',
    toastRatesSynced: 'ငွေလဲနှုန်းများ သိမ်းဆည်းပြီး စက်အားလုံးသို့ Sync လုပ်ပြီးပါပြီ။',
    toastMonthlyGoalUpdated: 'လစဉ် စုငွေပန်းတိုင် ပြင်ပြီးပါပြီ။',
    toastMonthlyGoalCleared: 'လစဉ် စုငွေပန်းတိုင် ဖယ်ရှားပြီးပါပြီ။',
    toastMonthlyGoalSynced: 'လစဉ် စုငွေပန်းတိုင် သိမ်းဆည်းပြီး Sync လုပ်ပြီးပါပြီ။',
    toastCategoriesUpdated: 'စိတ်ကြိုက် အမျိုးအစားများ ပြင်ပြီးပါပြီ။',
    toastCategoriesSynced: 'စိတ်ကြိုက် အမျိုးအစားများ သိမ်းဆည်းပြီး Sync လုပ်ပြီးပါပြီ။',
    toastGoalUpdated: 'စုငွေပန်းတိုင် ပြင်ပြီးပါပြီ။',
    toastGoalCreated: 'စုငွေပန်းတိုင် ဖန်တီးပြီးပါပြီ။',
    toastGoalDeleted: 'စုငွေပန်းတိုင် ဖျက်ပြီးပါပြီ။',
    toastGoalDeletedPreserved:
      'စုငွေပန်းတိုင် ဖျက်ပြီးပါပြီ (ချိတ်ဆက်ထားသော မှတ်တမ်းများ ကျန်ရှိသည်)။',
    toastEntryUpdated: 'မှတ်တမ်း ပြင်ဆင်ပြီးပါပြီ။',
    toastDepositAdded: 'စုငွေသွင်းခြင်း ထည့်ပြီးပါပြီ။',
    toastWithdrawalAdded: 'စုငွေထုတ်ခြင်း မှတ်တမ်းတင်ပြီးပါပြီ။',
    toastExpenseAdded: 'အသုံးစရိတ် ထည့်ပြီးပါပြီ။',
    toastDepositSaved: 'စုငွေသွင်းခြင်း သိမ်းပြီးပါပြီ။',
    toastWithdrawalSaved: 'စုငွေထုတ်ခြင်း သိမ်းပြီးပါပြီ။',
    toastExpenseSaved: 'အသုံးစရိတ် သိမ်းပြီးပါပြီ။',
    toastEntryDeleted: 'မှတ်တမ်း ဖျက်ပြီးပါပြီ။',
    toastExportedCsv: ({ count }) => `မှတ်တမ်း ${count} ခုကို CSV သို့ ထုတ်ပြီးပါပြီ။`,
    toastExportedJson: ({ count }) => `မှတ်တမ်း ${count} ခုကို JSON သို့ ထုတ်ပြီးပါပြီ။`,
  },

  zh: {
    appName: 'LedgerFlow',
    appSubtitle: '支持多币种、手机与电脑无缝同步的个人记账应用',
    loadingWorkspace: '正在加载工作区...',
    syncingWorkspace: '正在同步账目、储蓄目标与汇率设置...',
    demoBadge: '演示',
    demoSessionLabel: '本地演示会话（未同步）',
    demoBanner:
      '本地演示模式 — 仅包含示例数据。请在 .env 中配置 Supabase 密钥以跨设备同步。',
    exitDemo: '退出演示',
    schemaBannerPrefix: '需要升级数据库以启用新功能：',
    schemaBannerBody:
      '请在 Supabase SQL Editor 中运行最新的 schema.sql，然后刷新页面同步。',
    securedFooter: '由 Supabase Auth 与 PostgreSQL 行级安全策略 (RLS) 提供保护。',

    signIn: '登录',
    createAccount: '注册账号',
    createFreeAccount: '免费创建账号',
    email: '邮箱',
    emailPlaceholder: 'you@example.com',
    password: '密码',
    passwordPlaceholder: '至少 6 个字符',
    showPassword: '显示密码',
    hidePassword: '隐藏密码',
    supabaseNotConfigured: '尚未配置 Supabase 凭据',
    supabaseSetupHint:
      '请将 .env.example 复制为 .env，填入 VITE_SUPABASE_URL 与 VITE_SUPABASE_ANON_KEY，并在 Supabase SQL Editor 中运行 schema.sql。',
    previewLocalDemo: '本地演示预览（不同步）',
    authMissingConfigError: '请先配置 VITE_SUPABASE_URL 和 VITE_SUPABASE_ANON_KEY。',
    authInvalidEmail: '请输入您的邮箱地址。',
    authShortPassword: '密码至少需要 6 个字符。',
    authConfirmEmailInfo: '账号已创建！请在登录前前往邮箱点击确认链接。',

    languageLabel: '语言',
    displayCurrencyLabel: '显示币种',
    switchToLightMode: '切换到浅色模式',
    switchToDarkMode: '切换到深色模式',
    categoriesBtn: '分类管理',
    manageCategoriesLabel: '管理分类',
    ratesBtn: '汇率',
    currencySettingsLabel: '汇率设置',
    exportBtn: '导出',
    exportExpensesLabel: '导出记录',
    syncExpensesLabel: '同步数据',
    addExpense: '记一笔',
    signOutLabel: '退出登录',
    exitDemoLabel: '退出演示',
    openMenuLabel: '打开菜单',
    closeMenuLabel: '关闭菜单',
    toolsSection: '工具与设置',

    totalSpent: '总支出',
    filteredSpent: '筛选支出',
    thisMonthSpending: '本月支出',
    totalSaved: '累计储蓄',
    filteredSaved: '筛选储蓄',
    topCategory: '最高支出分类',
    noSpendingYet: '暂无支出记录',
    addSpendingHint: '添加一笔支出以查看分类统计',
    acrossExpensesExclSavings: ({ count }) => `共 ${count} 笔支出（不含储蓄）`,
    filteredSpendingSummary: ({ count, allTime }) =>
      `筛选 ${count} 笔 • 累计 ${allTime}`,
    filteredSavingsSummary: ({ count, allTime }) =>
      `筛选 ${count} 笔 • 累计 ${allTime}`,
    thisMonthSavedSummary: ({ amount }) => `本月: ${amount}`,
    monthEntriesSummary: ({ month, count }) => `${month} • ${count} 笔`,
    itemCount: ({ count }) => `${count} 笔`,
    entryCount: ({ count }) => `${count} 笔`,

    savingsHub: '储蓄中心',
    savingsRateBadge: ({ rate }) => `本月储蓄率 ${rate}%`,
    netSavedMonthLine: ({ month, net, deposits, withdrawals }) =>
      `${month}：净储蓄 ${net}（存入 ${deposits} • 取出 ${withdrawals}）`,
    editMonthlyGoal: '编辑月度目标',
    setMonthlyGoal: '设置月度目标',
    newSavingsGoal: '新建储蓄目标',
    monthGoalLabel: ({ month }) => `${month} 目标：`,
    goalReachedPct: ({ pct }) => `已达成目标 (${pct}%)`,
    goalProgressToGo: ({ pct, remaining }) => `${pct}% • 还差 ${remaining}`,
    noMonthlyGoalPrompt: '尚未设置月度储蓄目标，设置后可跟踪每月储蓄进度。',
    setGoalLink: '设置目标',
    savingsPotsTitle: ({ count }) => `储蓄目标 / 存钱罐 (${count})`,
    generalUnassigned: '未分配通用储蓄：',
    createFirstSavingsGoal: '创建您的第一个储蓄目标',
    createFirstSavingsGoalHint:
      '将存入与取出记录按用途分类管理，如应急基金、旅行基金或数码设备。',
    createSavingsGoalBtn: '创建储蓄目标',
    ofTarget: ({ target }) => `/ 目标 ${target}`,
    targetPrefix: '目标:',
    targetReached: '目标已达成！',
    amountLeft: ({ amount }) => `还差 ${amount}`,
    deposit: '存入',
    withdraw: '取出',
    deleteBtn: '删除',

    spendingBreakdown: '支出分类明细',
    savingsVsSpending: '储蓄与支出对比',
    spendingCategoriesIn: ({ currency }) =>
      `各分类支出占比（不含储蓄，单位：${currency}）`,
    monthlyComparisonIn: ({ currency }) => `月度收支对比（单位：${currency}）`,
    donutChartLabel: '环形图',
    barChartLabel: '柱状图',
    comparisonChartLabel: '储蓄与支出对比图',
    savingsVsSpendTab: '储蓄 vs 支出',
    spendingLegend: '支出',
    netSavedLegend: '净储蓄',
    spentLabel: '支出',
    savingsRateTooltip: ({ rate }) => `储蓄率: ${rate}%`,
    noMonthlyHistory: '暂无月度对比数据',
    noMonthlyHistoryHint: '添加支出或储蓄记录后即可查看月度趋势。',
    noCategoryData: '暂无支出分类数据',
    noCategoryDataHint: '添加支出记录或切换到“储蓄 vs 支出”查看储蓄趋势。',

    searchNotesPlaceholder: '搜索备注（如：咖啡、打车、房租）...',
    searchNotesLabel: '搜索备注',
    clearSearchLabel: '清除搜索',
    filterByMonthLabel: '按月份筛选',
    filterByCategoryLabel: '按分类筛选',
    allMonths: '全部月份',
    allCategories: '全部分类',
    showingResults: ({ count }) => `显示 ${count} 条记录`,
    clearFilters: '清除筛选',

    noExpensesYet: '暂无记账记录',
    noExpensesYetHint:
      '使用 MMK、USD、THB、SGD 或 TWD 记录您的第一笔支出或储蓄，图表将自动更新。',
    addFirstExpense: '添加第一笔记录',
    noMatchingExpenses: '没有符合条件的记录',
    noMatchingExpensesHint: '请尝试切换月份、分类或更改搜索关键词。',
    clearAllFilters: '清除全部筛选',
    dateCol: '日期',
    categoryCol: '分类',
    noteCol: '备注',
    originalCol: '原币种金额',
    inCurrencyCol: ({ currency }) => `折合 ${currency}`,
    actionsCol: '操作',
    noNote: '无备注',
    origPrefix: '原金额:',
    savedInCurrency: ({ currency }) => `原币种 ${currency}`,
    depositBadge: '存入',
    withdrawalBadge: '取出',

    editExpenseTitle: '编辑记录',
    addSavingsDepositTitle: '添加储蓄存入',
    withdrawSavingsTitle: '从储蓄取出',
    addExpenseTitle: '记一笔支出',
    amountLabel: '金额',
    dateLabel: '日期',
    currencyLabel: '币种',
    atCurrentRate: '按当前汇率折算',
    categoryLabel: '分类',
    manageCustom: '管理自定义',
    customChip: '自定义',
    savingsActionLabel: '储蓄操作',
    depositPlus: '存入 (+)',
    withdrawMinus: '取出 (-)',
    savingsGoalPotLabel: '关联储蓄目标',
    generalSavingsUnassigned: '通用储蓄（未指定目标）',
    noteLabel: '备注',
    optionalLabel: '（选填）',
    notePlaceholderSavings: '例如：每月定存、应急储备...',
    notePlaceholderExpense: '这笔钱花在哪里？',
    cancel: '取消',
    saveChanges: '保存修改',
    saveExpense: '保存记录',
    invalidAmountError: '请输入大于 0 的金额。',
    missingDateError: '请选择日期。',

    customCategoriesTitle: '自定义分类',
    customCategoriesSubtitle: '创建您的专属支出分类，手机和电脑自动同步。',
    editingCategoryTitle: ({ name }) => `正在编辑“${name}”`,
    addNewCategoryTitle: '添加新分类',
    cancelEdit: '取消编辑',
    categoryNameLabel: '分类名称',
    categoryNamePlaceholder: '例如：咖啡、房租、宠物、健身',
    colorLabel: '颜色',
    iconLabel: '图标',
    saveCategoryChanges: '保存分类修改',
    addCategoryBtn: '添加分类',
    yourCustomCategories: ({ count }) => `我的自定义分类 (${count})`,
    noCustomCategoriesYet: '暂无自定义分类，可在上方添加（如：咖啡、房租、订阅）。',
    removeBtn: '删除',
    builtinCategoriesTitle: '内置分类',

    editSavingsGoalTitle: '编辑储蓄目标',
    newSavingsGoalTitle: '新建储蓄目标',
    goalNameLabel: '目标名称',
    goalNamePlaceholder: '例如：应急基金、日本旅行',
    targetAmountLabel: '目标金额',
    accentColorLabel: '主题颜色',
    updateGoalBtn: '更新目标',
    createGoalBtn: '创建目标',
    goalNameRequiredError: '请输入目标名称。',
    goalTargetError: '请输入大于 0 的目标金额。',

    monthlySavingsGoalTitle: '月度储蓄目标',
    monthlyGoalSubtitle: '跟踪每月计划储蓄金额，支持多设备同步。',
    monthlyTargetLabel: '月度目标',
    monthlyTargetPlaceholder: '0（不设目标）',
    inCurrencyText: ({ currency }) => `（${currency}）`,
    saveMonthlyGoalBtn: '保存月度目标',
    monthlyGoalInvalidError: '请输入 0（清除目标）或大于 0 的金额。',

    currencySettingsTitle: '汇率设置',
    currencySettingsSubtitle:
      '基于 1 USD 设置自定义汇率，保存后将在所有设备同步。',
    referenceBaseCurrency: '基准货币',
    baseRateBadge: '1.00（基准）',
    crossRatePreviewTitle: ({ currency }) => `实时汇率换算预览（${currency}）`,
    resetDefaults: '恢复默认',
    saveRates: '保存汇率',

    exportBackupTitle: '导出备份',
    exportBackupSubtitle: ({ currency }) =>
      `包含原币种金额、储蓄目标以及折合 ${currency} 的金额。`,
    whichRecords: '导出范围？',
    filteredView: '当前筛选结果',
    allRecords: '全部记录',
    recordCount: ({ count }) => `${count} 条记录`,
    downloadCsv: '下载 CSV',
    csvSubtitle: '兼容 Excel 与 Google 表格',
    downloadJson: '下载 JSON',
    jsonSubtitle: '包含完整数据结构与汇率',

    toastDemoActive: '演示模式已开启 — 数据仅保存在当前浏览器会话中。',
    toastCurrencySwitched: ({ currency }) => `显示币种已切换为 ${currency}`,
    toastCurrencySaved: ({ currency }) => `显示币种已设为 ${currency}`,
    toastRatesUpdatedDemo: '汇率已更新（演示模式）。',
    toastRatesSynced: '汇率已保存并跨设备同步。',
    toastMonthlyGoalUpdated: '月度储蓄目标已更新。',
    toastMonthlyGoalCleared: '月度储蓄目标已清除。',
    toastMonthlyGoalSynced: '月度储蓄目标已保存并同步。',
    toastCategoriesUpdated: '自定义分类已更新。',
    toastCategoriesSynced: '自定义分类已保存并同步。',
    toastGoalUpdated: '储蓄目标已更新。',
    toastGoalCreated: '储蓄目标已创建。',
    toastGoalDeleted: '储蓄目标已删除。',
    toastGoalDeletedPreserved: '储蓄目标已删除（关联记录已保留）。',
    toastEntryUpdated: '记录已更新。',
    toastDepositAdded: '储蓄存入已添加。',
    toastWithdrawalAdded: '储蓄取出已记录。',
    toastExpenseAdded: '支出已添加。',
    toastDepositSaved: '储蓄存入已保存。',
    toastWithdrawalSaved: '储蓄取出已保存。',
    toastExpenseSaved: '支出已保存。',
    toastEntryDeleted: '记录已删除。',
    toastExportedCsv: ({ count }) => `已导出 ${count} 条记录为 CSV。`,
    toastExportedJson: ({ count }) => `已导出 ${count} 条记录为 JSON。`,
  },
};
