import { SAVINGS_GOAL_COLORS } from '../constants.js';
import { convertAmount } from '../currency.js';
import { DEFAULT_GOLD_PURITY, normalizeGoldSettings } from '../gold.js';
import { getSavingsSource, isSavingsEntry } from './expenseStats.js';

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Serializes expenses (including Savings deposits/withdrawals) and optional
 * Income, Budget, and Gold Vault ledger rows to RFC 4180 CSV with UTF-8 BOM.
 */
export function buildExpensesCSV(
  expenses,
  displayCurrency,
  exchangeRates,
  savingsGoals = [],
  options = {}
) {
  const goalNames = new Map(savingsGoals.map((g) => [g.id, g.name]));
  const incomes = Array.isArray(options?.incomes) ? options.incomes : [];
  const budgetEntries = Array.isArray(options?.budgetEntries)
    ? options.budgetEntries
    : [];
  const goldTransactions = Array.isArray(options?.goldTransactions)
    ? options.goldTransactions
    : [];
  const includeExtendedColumns =
    Boolean(options?.includeExtendedColumns) ||
    incomes.length > 0 ||
    budgetEntries.length > 0 ||
    goldTransactions.length > 0;

  const baseHeaders = [
    'id',
    'date',
    'category',
    'entry_type',
    'savings_goal',
    'savings_source',
    'original_amount',
    'original_currency',
    'converted_amount',
    'display_currency',
    'note',
    'created_at',
  ];
  const extendedHeaders = [
    'income_source',
    'saved_amount',
    'spending_amount',
    'gold_weight_yway',
    'gold_purity',
    'gold_making_fee',
    'gold_funding_source',
  ];
  const headers = includeExtendedColumns
    ? [...baseHeaders, ...extendedHeaders]
    : baseHeaders;

  const ledgerEntries = [];

  for (const exp of expenses) {
    const converted = convertAmount(
      exp.amount,
      exp.currency,
      displayCurrency,
      exchangeRates
    );
    const entryType = isSavingsEntry(exp)
      ? exp.savings_type === 'withdrawal'
        ? 'withdrawal'
        : 'deposit'
      : 'expense';
    const signedConverted =
      entryType === 'withdrawal' ? -converted : converted;
    const goalName = exp.savings_goal_id
      ? goalNames.get(exp.savings_goal_id) || ''
      : '';
    const savingsSource = isSavingsEntry(exp) ? getSavingsSource(exp) : '';

    const cells = [
      exp.id,
      exp.expense_date,
      exp.category,
      entryType,
      goalName,
      savingsSource,
      Number(exp.amount),
      exp.currency,
      Number(signedConverted.toFixed(4)),
      displayCurrency,
      exp.note || '',
      exp.created_at || '',
    ];
    if (includeExtendedColumns) {
      cells.push('', '', '', '', '', '', '');
    }
    ledgerEntries.push({
      date: exp.expense_date || '',
      createdAt: exp.created_at || '',
      cells,
    });
  }

  for (const inc of incomes) {
    const converted = convertAmount(
      inc.amount,
      inc.currency,
      displayCurrency,
      exchangeRates
    );
    const goalName = inc.savings_goal_id
      ? goalNames.get(inc.savings_goal_id) || ''
      : '';
    ledgerEntries.push({
      date: inc.income_date || '',
      createdAt: inc.created_at || '',
      cells: [
        inc.id,
        inc.income_date,
        'Income',
        'income',
        goalName,
        inc.savings_source || 'extra',
        Number(inc.amount),
        inc.currency,
        Number(converted.toFixed(4)),
        displayCurrency,
        inc.note || '',
        inc.created_at || '',
        inc.source || '',
        Number(inc.saved_amount || 0),
        Number(inc.spending_amount || 0),
        '',
        '',
        '',
        '',
      ],
    });
  }

  for (const entry of budgetEntries) {
    const entryId = String(entry?.id || '');
    const converted = convertAmount(
      entry.amount,
      entry.currency,
      displayCurrency,
      exchangeRates
    );
    ledgerEntries.push({
      date: entry.entry_date || '',
      createdAt: entry.created_at || '',
      cells: [
        entryId,
        entry.entry_date,
        'Budget',
        'budget_topup',
        '',
        '',
        Number(entry.amount),
        entry.currency || displayCurrency,
        Number(converted.toFixed(4)),
        displayCurrency,
        entry.note || '',
        entry.created_at || '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
      ],
    });
  }

  for (const tx of goldTransactions) {
    const converted = convertAmount(
      tx.total_amount,
      tx.currency,
      displayCurrency,
      exchangeRates
    );
    const entryType = tx.tx_type === 'sell' ? 'gold_sell' : 'gold_buy';
    const goalName = tx.savings_goal_id
      ? goalNames.get(tx.savings_goal_id) || ''
      : '';
    ledgerEntries.push({
      date: tx.tx_date || '',
      createdAt: tx.created_at || '',
      cells: [
        tx.id,
        tx.tx_date,
        'Gold',
        entryType,
        goalName,
        '',
        Number(tx.total_amount || 0),
        tx.currency,
        Number(converted.toFixed(4)),
        displayCurrency,
        tx.note || '',
        tx.created_at || '',
        '',
        '',
        '',
        Number(tx.weight_yway || 0),
        tx.purity || '',
        Number(tx.making_fee || 0),
        tx.funding_source || '',
      ],
    });
  }

  if (includeExtendedColumns) {
    ledgerEntries.sort((a, b) => {
      const dateCmp = String(b.date).localeCompare(String(a.date));
      if (dateCmp !== 0) return dateCmp;
      return String(b.createdAt).localeCompare(String(a.createdAt));
    });
  }

  const rows = ledgerEntries.map((entry) =>
    entry.cells.map(escapeCsvCell).join(',')
  );

  return '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
}

/**
 * Serializes full workspace data (expenses, savings, incomes, savings goals,
 * gold vault transactions, exchange rates, and settings) to formatted JSON.
 */
export function buildExpensesJSON(
  expenses,
  displayCurrency,
  exchangeRates,
  savingsGoals = [],
  incomes = [],
  options = {}
) {
  const goalNames = new Map(savingsGoals.map((g) => [g.id, g.name]));
  const goldTransactions = Array.isArray(options?.goldTransactions)
    ? options.goldTransactions
    : [];
  const settings = options?.settings || null;
  const includeFullBackup = Boolean(options?.includeFullBackup);

  const payload = {
    backup_version: 2,
    exported_at: new Date().toISOString(),
    display_currency: displayCurrency,
    exchange_rates: exchangeRates,
    count: expenses.length,
    expenses: expenses.map((exp) => {
      const converted = convertAmount(
        exp.amount,
        exp.currency,
        displayCurrency,
        exchangeRates
      );
      const entryType = isSavingsEntry(exp)
        ? exp.savings_type === 'withdrawal'
          ? 'withdrawal'
          : 'deposit'
        : 'expense';
      const signedConverted =
        entryType === 'withdrawal' ? -converted : converted;

      return {
        id: exp.id,
        date: exp.expense_date,
        category: exp.category,
        entry_type: entryType,
        savings_goal_id: exp.savings_goal_id || null,
        savings_goal_name: exp.savings_goal_id
          ? goalNames.get(exp.savings_goal_id) || null
          : null,
        savings_source: isSavingsEntry(exp) ? getSavingsSource(exp) : null,
        original_amount: Number(exp.amount),
        original_currency: exp.currency,
        converted_amount: Number(signedConverted.toFixed(4)),
        display_currency: displayCurrency,
        note: exp.note || '',
        created_at: exp.created_at || null,
      };
    }),
  };

  if (includeFullBackup || (Array.isArray(incomes) && incomes.length > 0)) {
    payload.incomes_count = incomes.length;
    payload.incomes = incomes.map((inc) => ({
      id: inc.id,
      date: inc.income_date,
      source: inc.source,
      original_amount: Number(inc.amount),
      original_currency: inc.currency,
      converted_amount: Number(
        convertAmount(
          inc.amount,
          inc.currency,
          displayCurrency,
          exchangeRates
        ).toFixed(4)
      ),
      saved_amount: Number(inc.saved_amount || 0),
      spending_amount: Number(inc.spending_amount || 0),
      savings_source: inc.savings_source || 'extra',
      savings_goal_id: inc.savings_goal_id || null,
      savings_goal_name: inc.savings_goal_id
        ? goalNames.get(inc.savings_goal_id) || null
        : null,
      linked_savings_expense_id: inc.linked_savings_expense_id || null,
      linked_budget_entry_id: inc.linked_budget_entry_id || null,
      display_currency: displayCurrency,
      note: inc.note || '',
      created_at: inc.created_at || null,
    }));
  }

  if (
    includeFullBackup ||
    (Array.isArray(savingsGoals) && savingsGoals.length > 0)
  ) {
    payload.savings_goals_count = savingsGoals.length;
    payload.savings_goals = savingsGoals.map((goal) => ({
      id: goal.id,
      name: goal.name,
      target_amount: Number(goal.target_amount),
      currency: goal.currency,
      color: goal.color || SAVINGS_GOAL_COLORS[0],
      created_at: goal.created_at || null,
    }));
  }

  if (includeFullBackup || goldTransactions.length > 0) {
    payload.gold_transactions_count = goldTransactions.length;
    payload.gold_transactions = goldTransactions.map((tx) => ({
      id: tx.id,
      tx_type: tx.tx_type === 'sell' ? 'sell' : 'buy',
      weight_yway: Number(tx.weight_yway || 0),
      purity: tx.purity || DEFAULT_GOLD_PURITY,
      total_amount: Number(tx.total_amount || 0),
      making_fee: Number(tx.making_fee || 0),
      currency: tx.currency,
      funding_source: tx.funding_source,
      savings_goal_id: tx.savings_goal_id || null,
      savings_goal_name: tx.savings_goal_id
        ? goalNames.get(tx.savings_goal_id) || null
        : null,
      linked_expense_id: tx.linked_expense_id || null,
      linked_income_id: tx.linked_income_id || null,
      tx_date: tx.tx_date,
      note: tx.note || '',
      created_at: tx.created_at || null,
    }));
  }

  if (settings && typeof settings === 'object') {
    payload.settings = {
      display_currency: settings.display_currency || displayCurrency,
      exchange_rates: settings.exchange_rates || exchangeRates,
      monthly_savings_goal: Number(settings.monthly_savings_goal ?? 0),
      monthly_savings_goal_currency:
        settings.monthly_savings_goal_currency || displayCurrency,
      monthly_spending_budget: Number(settings.monthly_spending_budget ?? 0),
      monthly_spending_budget_currency:
        settings.monthly_spending_budget_currency || displayCurrency,
      spending_budget_config: settings.spending_budget_config || null,
      spending_budget_entries: Array.isArray(settings.spending_budget_entries)
        ? settings.spending_budget_entries
        : [],
      custom_categories: Array.isArray(settings.custom_categories)
        ? settings.custom_categories
        : [],
      gold_settings: normalizeGoldSettings(settings.gold_settings),
    };
  }

  return JSON.stringify(payload, null, 2);
}

/**
 * Triggers a browser download for CSV/JSON backups.
 */
export function triggerFileDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
