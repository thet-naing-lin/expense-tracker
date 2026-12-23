export const CURRENCY_LIST = [
  { code: 'MMK', name: 'Myanmar Kyat', symbol: 'Ks', decimals: 0 },
  { code: 'USD', name: 'US Dollar', symbol: '$', decimals: 2 },
  { code: 'THB', name: 'Thai Baht', symbol: '฿', decimals: 2 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', decimals: 2 },
  { code: 'TWD', name: 'New Taiwan Dollar', symbol: 'NT$', decimals: 0 },
];

export const CURRENCY_CODES = CURRENCY_LIST.map((c) => c.code);

export const CURRENCY_META = Object.fromEntries(
  CURRENCY_LIST.map((c) => [c.code, c])
);

/**
 * Default exchange rates relative to 1 USD (1 USD = X currency).
 * Users can customize and persist these in Supabase `user_settings`.
 */
export const DEFAULT_EXCHANGE_RATES = {
  USD: 1,
  MMK: 4500,
  THB: 34.5,
  SGD: 1.34,
  TWD: 32.5,
};

export const DEFAULT_DISPLAY_CURRENCY = 'USD';

export const EXPENSE_CATEGORIES = [
  'Food',
  'Transport',
  'Bills',
  'Shopping',
  'Health',
  'Savings',
  'Other',
];

export const SPENDING_CATEGORIES = EXPENSE_CATEGORIES.filter(
  (category) => category !== 'Savings'
);

export const INCOME_SOURCE_PRESETS = [
  'Pocket Money',
  'Salary',
  'Allowance',
  'Freelance',
  'Gift',
  'Bonus',
  'Other',
];

export const INCOME_SOURCE_TRANSLATION_KEYS = {
  'Pocket Money': 'incomeSourcePocketMoney',
  Salary: 'incomeSourceSalary',
  Allowance: 'incomeSourceAllowance',
  Freelance: 'incomeSourceFreelance',
  Gift: 'incomeSourceGift',
  Bonus: 'incomeSourceBonus',
  Other: 'incomeSourceOther',
};

export const SAVINGS_GOAL_COLORS = [
  '#26656a',
  '#2f6f4e',
  '#365f8a',
  '#6e4b7a',
  '#9a6b1a',
  '#b45a28',
];

export const CUSTOM_CATEGORY_COLORS = [
  '#b45a28',
  '#6e4b7a',
  '#26656a',
  '#9a6b1a',
  '#4b5882',
  '#2f6f4e',
  '#b3412f',
  '#365f8a',
];

export const CUSTOM_CATEGORY_ICONS = [
  { key: 'Tag', label: 'Tag' },
  { key: 'Coffee', label: 'Coffee' },
  { key: 'Home', label: 'Home' },
  { key: 'BookOpen', label: 'Study' },
  { key: 'Dumbbell', label: 'Fitness' },
  { key: 'Plane', label: 'Travel' },
  { key: 'Gift', label: 'Gift' },
  { key: 'Gamepad2', label: 'Fun' },
  { key: 'Briefcase', label: 'Work' },
  { key: 'Music', label: 'Media' },
  { key: 'PawPrint', label: 'Pets' },
  { key: 'Sparkles', label: 'Other' },
];

export const BUILTIN_CATEGORY_KEYS = new Set(
  EXPENSE_CATEGORIES.map((c) => c.toLowerCase())
);

/**
 * Resolves metadata (label, color, icon, built-in classes) for built-in or custom categories.
 */
export function getCategoryMeta(categoryName, customCategories = []) {
  if (CATEGORY_META[categoryName]) {
    return { ...CATEGORY_META[categoryName], isCustom: false };
  }

  const lower = String(categoryName || '').trim().toLowerCase();
  const custom = customCategories.find(
    (c) => c?.name?.trim().toLowerCase() === lower
  );

  if (custom) {
    return {
      label: custom.name,
      color: custom.color || CUSTOM_CATEGORY_COLORS[0],
      icon: custom.icon || 'Tag',
      isCustom: true,
    };
  }

  return {
    label: categoryName || 'Other',
    color: '#64748b',
    icon: 'Tag',
    isCustom: true,
  };
}

/**
 * Returns selectable categories for the Expense form: built-ins (with custom ones placed before Other).
 */
export function getSelectableCategories(customCategories = []) {
  const beforeOther = EXPENSE_CATEGORIES.filter((c) => c !== 'Other');
  const customNames = customCategories
    .map((c) => c?.name?.trim())
    .filter(Boolean);
  return [...beforeOther, ...customNames, 'Other'];
}

/**
 * Returns all known category names (built-ins + custom + any legacy category present in expenses).
 */
export function getKnownCategoryNames(customCategories = [], expenses = []) {
  const result = getSelectableCategories(customCategories);
  const seen = new Set(result.map((c) => c.toLowerCase()));

  for (const exp of expenses) {
    const name = exp?.category?.trim();
    if (name && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      result.push(name);
    }
  }

  return result;
}

export const CATEGORY_META = {
  Food: {
    label: 'Food',
    color: '#b45a28',
    bgClass: 'bg-orange-50 dark:bg-orange-950/50',
    textClass: 'text-orange-700 dark:text-orange-300',
    borderClass: 'border-orange-200 dark:border-orange-800/60',
    dotClass: 'bg-orange-500',
  },
  Transport: {
    label: 'Transport',
    color: '#365f8a',
    bgClass: 'bg-blue-50 dark:bg-blue-950/50',
    textClass: 'text-blue-700 dark:text-blue-300',
    borderClass: 'border-blue-200 dark:border-blue-800/60',
    dotClass: 'bg-blue-500',
  },
  Bills: {
    label: 'Bills',
    color: '#b3412f',
    bgClass: 'bg-rose-50 dark:bg-rose-950/50',
    textClass: 'text-rose-700 dark:text-rose-300',
    borderClass: 'border-rose-200 dark:border-rose-800/60',
    dotClass: 'bg-rose-500',
  },
  Shopping: {
    label: 'Shopping',
    color: '#6e4b7a',
    bgClass: 'bg-purple-50 dark:bg-purple-950/50',
    textClass: 'text-purple-700 dark:text-purple-300',
    borderClass: 'border-purple-200 dark:border-purple-800/60',
    dotClass: 'bg-purple-500',
  },
  Health: {
    label: 'Health',
    color: '#2f6f4e',
    bgClass: 'bg-emerald-50 dark:bg-emerald-950/50',
    textClass: 'text-emerald-700 dark:text-emerald-300',
    borderClass: 'border-emerald-200 dark:border-emerald-800/60',
    dotClass: 'bg-emerald-500',
  },
  Savings: {
    label: 'Savings',
    color: '#26656a',
    bgClass: 'bg-cyan-50 dark:bg-cyan-950/50',
    textClass: 'text-cyan-700 dark:text-cyan-300',
    borderClass: 'border-cyan-200 dark:border-cyan-800/60',
    dotClass: 'bg-cyan-500',
  },
  Other: {
    label: 'Other',
    color: '#66625a',
    bgClass: 'bg-slate-100 dark:bg-slate-800',
    textClass: 'text-slate-700 dark:text-slate-300',
    borderClass: 'border-slate-200 dark:border-slate-700',
    dotClass: 'bg-slate-500',
  },
};
