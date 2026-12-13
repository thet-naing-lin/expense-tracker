import { DEFAULT_DISPLAY_CURRENCY, DEFAULT_EXCHANGE_RATES } from './constants.js';
import { getCurrentYearMonth, getTodayLocalDate } from './expenses.js';

function daysAgoDate(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return getTodayLocalDate(d);
}

function previousMonthDate(day = 20) {
  const now = new Date();
  const prevMonthLastDay = new Date(now.getFullYear(), now.getMonth(), 0);
  const clampedDay = Math.min(Math.max(1, day), prevMonthLastDay.getDate());
  const d = new Date(
    prevMonthLastDay.getFullYear(),
    prevMonthLastDay.getMonth(),
    clampedDay
  );
  return getTodayLocalDate(d);
}

export function createInitialDemoSavingsGoals() {
  return [
    {
      id: 'goal-emergency',
      user_id: 'demo-user',
      name: 'Emergency Fund',
      target_amount: 1000,
      currency: 'USD',
      color: '#06b6d4',
      created_at: new Date().toISOString(),
    },
    {
      id: 'goal-travel',
      user_id: 'demo-user',
      name: 'Chiang Mai Trip',
      target_amount: 15000,
      currency: 'THB',
      color: '#10b981',
      created_at: new Date().toISOString(),
    },
  ];
}

export function createInitialDemoExpenses() {
  return [
    {
      id: 'demo-1',
      user_id: 'demo-user',
      amount: 18500,
      currency: 'MMK',
      category: 'Food',
      expense_date: daysAgoDate(0),
      note: 'Shan noodles & iced coffee',
      savings_goal_id: null,
      savings_type: 'deposit',
      created_at: new Date().toISOString(),
    },
    {
      id: 'demo-2',
      user_id: 'demo-user',
      amount: 420,
      currency: 'THB',
      category: 'Transport',
      expense_date: daysAgoDate(1),
      note: 'BTS Skytrain & Grab ride',
      savings_goal_id: null,
      savings_type: 'deposit',
      created_at: new Date().toISOString(),
    },
    {
      id: 'demo-3',
      user_id: 'demo-user',
      amount: 14.99,
      currency: 'USD',
      category: 'Bills',
      expense_date: daysAgoDate(2),
      note: 'Cloud storage & mobile plan',
      savings_goal_id: null,
      savings_type: 'deposit',
      created_at: new Date().toISOString(),
    },
    {
      id: 'demo-7',
      user_id: 'demo-user',
      amount: 120,
      currency: 'USD',
      category: 'Savings',
      expense_date: daysAgoDate(2),
      note: 'December emergency savings deposit',
      savings_goal_id: 'goal-emergency',
      savings_type: 'deposit',
      savings_source: 'monthly',
      created_at: new Date().toISOString(),
    },
    {
      id: 'demo-9',
      user_id: 'demo-user',
      amount: 75,
      currency: 'USD',
      category: 'Savings',
      expense_date: daysAgoDate(1),
      note: 'Pocket money gift (extra saving)',
      savings_goal_id: 'goal-emergency',
      savings_type: 'deposit',
      savings_source: 'extra',
      created_at: new Date().toISOString(),
    },
    {
      id: 'demo-8',
      user_id: 'demo-user',
      amount: 3450,
      currency: 'THB',
      category: 'Savings',
      expense_date: daysAgoDate(3),
      note: 'Trip fund allocation',
      savings_goal_id: 'goal-travel',
      savings_type: 'deposit',
      savings_source: 'monthly',
      created_at: new Date().toISOString(),
    },
    {
      id: 'demo-4',
      user_id: 'demo-user',
      amount: 48.5,
      currency: 'SGD',
      category: 'Shopping',
      expense_date: daysAgoDate(5),
      note: 'USB-C travel adapter',
      savings_goal_id: null,
      savings_type: 'deposit',
      created_at: new Date().toISOString(),
    },
    {
      id: 'demo-5',
      user_id: 'demo-user',
      amount: 850,
      currency: 'TWD',
      category: 'Health',
      expense_date: daysAgoDate(8),
      note: 'Pharmacy vitamins',
      savings_goal_id: null,
      savings_type: 'deposit',
      created_at: new Date().toISOString(),
    },
    {
      id: 'demo-6',
      user_id: 'demo-user',
      amount: 250,
      currency: 'USD',
      category: 'Savings',
      expense_date: previousMonthDate(20),
      note: 'Initial emergency reserve',
      savings_goal_id: 'goal-emergency',
      savings_type: 'deposit',
      savings_source: 'monthly',
      created_at: new Date().toISOString(),
    },
  ];
}

export function createInitialDemoSettings() {
  const firstOfMonth = `${getCurrentYearMonth()}-01`;
  return {
    display_currency: DEFAULT_DISPLAY_CURRENCY,
    exchange_rates: { ...DEFAULT_EXCHANGE_RATES },
    monthly_savings_goal: 300,
    monthly_savings_goal_currency: DEFAULT_DISPLAY_CURRENCY,
    monthly_spending_budget: 500,
    monthly_spending_budget_currency: DEFAULT_DISPLAY_CURRENCY,
    spending_budget_config: {
      period_type: 'monthly',
      start_date: null,
      end_date: null,
    },
    spending_budget_entries: [
      {
        id: 'demo-budget-1',
        amount: 500,
        currency: DEFAULT_DISPLAY_CURRENCY,
        entry_date: firstOfMonth,
        note: 'Initial budget',
        created_at: new Date().toISOString(),
      },
    ],
    custom_categories: [
      { name: 'Coffee', color: '#ec4899', icon: 'Coffee' },
    ],
    gold_settings: {
      target_yway: 256, // 2 Kyat goal in demo
      prices_by_purity: {
        '16ပဲရည် (24K)': { price_per_kyat: 5850000, currency: 'MMK' },
      },
    },
    updated_at: new Date().toISOString(),
  };
}

export function createInitialDemoIncomes() {
  return [
    {
      id: 'demo-income-1',
      user_id: 'demo-user',
      amount: 75,
      currency: 'USD',
      source: 'Gift',
      income_date: daysAgoDate(1),
      note: 'Pocket money gift (extra saving)',
      saved_amount: 75,
      spending_amount: 0,
      savings_source: 'extra',
      savings_goal_id: 'goal-emergency',
      linked_savings_expense_id: 'demo-9',
      linked_budget_entry_id: null,
      created_at: new Date().toISOString(),
    },
  ];
}

export function createInitialDemoGoldTransactions() {
  return [
    {
      id: 'demo-gold-1',
      user_id: 'demo-user',
      tx_type: 'buy',
      weight_yway: 32, // 4 Pae
      purity: '16ပဲရည် (24K)',
      total_amount: 1350000,
      making_fee: 0,
      currency: 'MMK',
      funding_source: 'gold_only',
      savings_goal_id: null,
      linked_expense_id: null,
      linked_income_id: null,
      tx_date: daysAgoDate(10),
      note: 'First quarter-kyat gold bar',
      created_at: new Date().toISOString(),
    },
  ];
}
