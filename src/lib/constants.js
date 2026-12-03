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

export const SAVINGS_GOAL_COLORS = [
  '#06b6d4',
  '#10b981',
  '#3b82f6',
  '#8b5cf6',
  '#f59e0b',
  '#ec4899',
];

export const CATEGORY_META = {
  Food: {
    label: 'Food',
    color: '#f97316',
    bgClass: 'bg-orange-50',
    textClass: 'text-orange-700',
    borderClass: 'border-orange-200',
    dotClass: 'bg-orange-500',
  },
  Transport: {
    label: 'Transport',
    color: '#3b82f6',
    bgClass: 'bg-blue-50',
    textClass: 'text-blue-700',
    borderClass: 'border-blue-200',
    dotClass: 'bg-blue-500',
  },
  Bills: {
    label: 'Bills',
    color: '#ef4444',
    bgClass: 'bg-rose-50',
    textClass: 'text-rose-700',
    borderClass: 'border-rose-200',
    dotClass: 'bg-rose-500',
  },
  Shopping: {
    label: 'Shopping',
    color: '#a855f7',
    bgClass: 'bg-purple-50',
    textClass: 'text-purple-700',
    borderClass: 'border-purple-200',
    dotClass: 'bg-purple-500',
  },
  Health: {
    label: 'Health',
    color: '#10b981',
    bgClass: 'bg-emerald-50',
    textClass: 'text-emerald-700',
    borderClass: 'border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  Savings: {
    label: 'Savings',
    color: '#06b6d4',
    bgClass: 'bg-cyan-50',
    textClass: 'text-cyan-700',
    borderClass: 'border-cyan-200',
    dotClass: 'bg-cyan-500',
  },
  Other: {
    label: 'Other',
    color: '#64748b',
    bgClass: 'bg-slate-100',
    textClass: 'text-slate-700',
    borderClass: 'border-slate-200',
    dotClass: 'bg-slate-500',
  },
};
