import { CURRENCY_CODES, SAVINGS_GOAL_COLORS } from './constants.js';
import { convertAmount } from './currency.js';
import {
  DEFAULT_GOLD_PURITY,
  GOLD_BUY_FUNDING_SOURCES,
  GOLD_SELL_DESTINATIONS,
  normalizeGoldSettings,
} from './gold.js';
import { getSavingsSource, isSavingsEntry } from './domain/expenseStats.js';

export {
  addDaysToLocalDate,
  diffLocalDays,
  formatDailyHeadingDate,
  formatDateRangeLabel,
  formatExpenseDate,
  formatMonthLabel,
  getAvailableMonths,
  getCurrentYearMonth,
  getTodayLocalDate,
} from './domain/dateUtils.js';

export {
  calculateIncomeStats,
  filterIncomes,
  reconcileIncomesWithLinkedExpenses,
} from './domain/incomeUtils.js';

export {
  buildBudgetCycleHistory,
  calculateMonthlyBudgetStatus,
  calculatePeriodBudgetBreakdown,
  filterBudgetEntriesForCycle,
  filterExpensesForCycle,
  reconcileOrphanedBudgetEntries,
  resolveActiveBudgetPeriod,
  resolveTargetBudgetCycleForDate,
  sumBudgetEntriesInPeriod,
} from './domain/budgetEngine.js';

export {
  buildBudgetListItems,
  calculateDailySpendingSummary,
  calculateDashboardStats,
  calculateMonthlyComparison,
  calculateSavingsGoalsSummary,
  filterExpenses,
  getSavingsSource,
  getSignedSavingsAmount,
  groupExpensesByDate,
  isBudgetEntry,
  isIncomeSplitEntry,
  isSavingsEntry,
  mergeExpenseAndBudgetListItems,
} from './domain/expenseStats.js';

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

/**
 * Parses RFC 4180 CSV text (including quoted fields, escaped quotes, and UTF-8 BOM)
 * into a 2D array of string cells.
 */
export function parseCsvRows(rawText) {
  const text = String(rawText ?? '').replace(/^\uFEFF/, '');
  const rows = [];
  let currentRow = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentCell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentCell);
      currentCell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(currentCell);
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else if (ch === '\n') {
      currentRow.push(currentCell);
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    rows.push(currentRow);
  }

  return rows.filter((row) => row.some((cell) => cell.trim() !== ''));
}

function normalizeImportedDate(rawDate) {
  const trimmed = String(rawDate ?? '').trim();
  if (!trimmed) return null;
  const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const year = isoMatch[1];
    const month = isoMatch[2].padStart(2, '0');
    const day = isoMatch[3].padStart(2, '0');
    const mNum = Number(month);
    const dNum = Number(day);
    if (mNum >= 1 && mNum <= 12 && dNum >= 1 && dNum <= 31) {
      return `${year}-${month}-${day}`;
    }
  }
  return null;
}

function parseImportedAmount(rawAmount) {
  if (typeof rawAmount === 'number') {
    return Number.isFinite(rawAmount) ? rawAmount : NaN;
  }
  const cleaned = String(rawAmount ?? '')
    .trim()
    .replace(/,/g, '')
    .replace(/^[^0-9.-]+/, '');
  if (!cleaned) return NaN;
  return Number(cleaned);
}

function normalizeImportedCurrency(rawCurrency, fallbackCurrency) {
  const upper = String(rawCurrency ?? '').trim().toUpperCase();
  if (CURRENCY_CODES.includes(upper)) return upper;
  return CURRENCY_CODES.includes(fallbackCurrency) ? fallbackCurrency : 'USD';
}

function resolveImportedGoalId(
  rawGoalId,
  rawGoalName,
  goalsById,
  goalsByLowerName
) {
  if (rawGoalId && goalsById.has(rawGoalId)) {
    return rawGoalId;
  }
  const goalNameKey = String(rawGoalName ?? '').trim().toLowerCase();
  if (goalNameKey && goalsByLowerName.has(goalNameKey)) {
    return goalsByLowerName.get(goalNameKey);
  }
  return null;
}

function buildExpenseFingerprint(exp) {
  const category = String(exp?.category ?? '').trim().toLowerCase();
  const isSavings = category === 'savings';
  const savingsType =
    isSavings && exp?.savings_type === 'withdrawal' ? 'withdrawal' : 'deposit';
  return [
    exp?.expense_date || '',
    category,
    Number(exp?.amount || 0).toFixed(4),
    exp?.currency || '',
    isSavings ? savingsType : 'expense',
    String(exp?.note ?? '').trim().toLowerCase(),
  ].join('|');
}

function buildIncomeFingerprint(inc) {
  return [
    inc?.income_date || '',
    String(inc?.source ?? '').trim().toLowerCase(),
    Number(inc?.amount || 0).toFixed(4),
    inc?.currency || '',
    String(inc?.note ?? '').trim().toLowerCase(),
  ].join('|');
}

function buildGoldFingerprint(tx) {
  return [
    tx?.tx_date || '',
    tx?.tx_type === 'sell' ? 'sell' : 'buy',
    Number(tx?.weight_yway || 0).toFixed(4),
    String(tx?.purity || '').trim().toLowerCase(),
    Number(tx?.total_amount || 0).toFixed(4),
    tx?.currency || '',
    String(tx?.note || '').trim().toLowerCase(),
  ].join('|');
}

function buildBudgetFingerprint(entry) {
  return [
    entry?.entry_date || '',
    Number(entry?.amount || 0).toFixed(4),
    entry?.currency || '',
    String(entry?.note || '').trim().toLowerCase(),
  ].join('|');
}

function normalizeImportedExpenseCandidate(
  raw,
  { defaultCurrency, goalsById, goalsByLowerName }
) {
  const expense_date = normalizeImportedDate(
    raw?.expense_date ?? raw?.date ?? raw?.transaction_date
  );
  if (!expense_date) {
    return { error: 'Invalid or missing date (expected YYYY-MM-DD).' };
  }

  const rawAmount = parseImportedAmount(
    raw?.original_amount ?? raw?.amount ?? raw?.value
  );
  if (!Number.isFinite(rawAmount) || rawAmount === 0) {
    return { error: 'Amount must be a non-zero number.' };
  }

  const category = String(raw?.category ?? '').trim().slice(0, 40) || 'Other';
  const isSavings = category.toLowerCase() === 'savings';
  const normalizedCategory = isSavings ? 'Savings' : category;
  const rawEntryType = String(
    raw?.entry_type ?? raw?.savings_type ?? raw?.type ?? ''
  )
    .trim()
    .toLowerCase();

  if (rawAmount < 0 && !isSavings) {
    return { error: 'Expense amount must be positive.' };
  }

  const amount = Number(Math.abs(rawAmount).toFixed(4));
  const currency = normalizeImportedCurrency(
    raw?.original_currency ?? raw?.currency,
    defaultCurrency
  );
  const note = String(raw?.note ?? raw?.description ?? raw?.memo ?? '')
    .trim()
    .slice(0, 500);

  const savings_type =
    normalizedCategory === 'Savings' &&
    (rawEntryType === 'withdrawal' || rawAmount < 0)
      ? 'withdrawal'
      : 'deposit';
  const savings_source =
    normalizedCategory === 'Savings' &&
    String(raw?.savings_source ?? '').trim().toLowerCase() === 'extra'
      ? 'extra'
      : 'monthly';
  const savings_goal_id =
    normalizedCategory === 'Savings'
      ? resolveImportedGoalId(
          raw?.savings_goal_id,
          raw?.savings_goal_name ?? raw?.savings_goal ?? raw?.goal,
          goalsById,
          goalsByLowerName
        )
      : null;

  const savings_goal_name =
    normalizedCategory === 'Savings'
      ? String(
          raw?.savings_goal_name ?? raw?.savings_goal ?? raw?.goal ?? ''
        ).trim() || null
      : null;

  return {
    record: {
      sourceId: raw?.id ? String(raw.id) : null,
      amount,
      currency,
      category: normalizedCategory,
      expense_date,
      note,
      savings_goal_id,
      savings_goal_name,
      savings_type,
      savings_source,
      created_at: raw?.created_at || null,
    },
  };
}

function normalizeImportedIncomeCandidate(
  raw,
  { defaultCurrency, goalsById, goalsByLowerName }
) {
  const income_date = normalizeImportedDate(raw?.income_date ?? raw?.date);
  if (!income_date) {
    return { error: 'Invalid or missing income date.' };
  }
  const amount = parseImportedAmount(raw?.original_amount ?? raw?.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: 'Income amount must be positive.' };
  }
  const source = String(raw?.income_source ?? raw?.source ?? '')
    .trim()
    .slice(0, 60);
  if (!source) {
    return { error: 'Income source is required.' };
  }
  const currency = normalizeImportedCurrency(
    raw?.original_currency ?? raw?.currency,
    defaultCurrency
  );
  const roundedAmount = Number(amount.toFixed(4));
  const rawSaved = Math.max(0, Number(raw?.saved_amount ?? 0) || 0);
  const rawSpending = Math.max(0, Number(raw?.spending_amount ?? 0) || 0);
  const validSplit = rawSaved + rawSpending <= roundedAmount + 0.0001;
  const saved_amount = validSplit ? Number(rawSaved.toFixed(4)) : 0;
  const spending_amount = validSplit ? Number(rawSpending.toFixed(4)) : 0;
  const savings_source =
    String(raw?.savings_source ?? '').trim().toLowerCase() === 'monthly'
      ? 'monthly'
      : 'extra';
  const savings_goal_name =
    saved_amount > 0
      ? String(raw?.savings_goal_name ?? raw?.savings_goal ?? '').trim() || null
      : null;
  const savings_goal_id =
    saved_amount > 0
      ? resolveImportedGoalId(
          raw?.savings_goal_id,
          savings_goal_name,
          goalsById,
          goalsByLowerName
        )
      : null;

  return {
    record: {
      sourceId: raw?.id ? String(raw.id) : null,
      amount: roundedAmount,
      currency,
      source,
      income_date,
      note: String(raw?.note ?? '').trim().slice(0, 500),
      saved_amount,
      spending_amount,
      savings_source,
      savings_goal_id,
      savings_goal_name,
      linked_savings_expense_id: raw?.linked_savings_expense_id || null,
      linked_budget_entry_id: raw?.linked_budget_entry_id || null,
      created_at: raw?.created_at || null,
    },
  };
}

function normalizeImportedGoalCandidate(raw, { defaultCurrency }) {
  const name = String(raw?.name ?? '').trim().slice(0, 80);
  if (!name) {
    return { error: 'Savings goal name is required.' };
  }
  const target_amount = parseImportedAmount(raw?.target_amount);
  if (!Number.isFinite(target_amount) || target_amount <= 0) {
    return { error: 'Savings goal target amount must be positive.' };
  }
  const currency = normalizeImportedCurrency(raw?.currency, defaultCurrency);
  const color = SAVINGS_GOAL_COLORS.includes(raw?.color)
    ? raw.color
    : SAVINGS_GOAL_COLORS[0];

  return {
    record: {
      sourceId: raw?.id ? String(raw.id) : null,
      name,
      target_amount: Number(target_amount.toFixed(4)),
      currency,
      color,
      created_at: raw?.created_at || null,
    },
  };
}

function normalizeImportedGoldCandidate(
  raw,
  { defaultCurrency, goalsById, goalsByLowerName }
) {
  const rawEntryType = String(raw?.entry_type ?? '').trim().toLowerCase();
  const tx_type =
    raw?.tx_type === 'sell' || rawEntryType === 'gold_sell' ? 'sell' : 'buy';
  const weight_yway = parseImportedAmount(
    raw?.weight_yway ?? raw?.gold_weight_yway
  );
  if (!Number.isFinite(weight_yway) || weight_yway <= 0) {
    return { error: 'Gold weight must be greater than 0.' };
  }
  const tx_date = normalizeImportedDate(raw?.tx_date ?? raw?.date);
  if (!tx_date) {
    return { error: 'Invalid or missing gold transaction date.' };
  }
  const purity =
    String(raw?.purity ?? raw?.gold_purity ?? DEFAULT_GOLD_PURITY)
      .trim()
      .slice(0, 40) || DEFAULT_GOLD_PURITY;
  const totalAmountRaw = parseImportedAmount(
    raw?.total_amount ?? raw?.original_amount ?? 0
  );
  const total_amount =
    Number.isFinite(totalAmountRaw) && totalAmountRaw >= 0
      ? Number(totalAmountRaw.toFixed(4))
      : 0;
  const makingFeeRaw = parseImportedAmount(
    raw?.making_fee ?? raw?.gold_making_fee ?? 0
  );
  const making_fee =
    Number.isFinite(makingFeeRaw) && makingFeeRaw >= 0
      ? Number(makingFeeRaw.toFixed(4))
      : 0;
  const currency = normalizeImportedCurrency(
    raw?.currency ?? raw?.original_currency,
    defaultCurrency || 'MMK'
  );
  const allowedSources =
    tx_type === 'sell' ? GOLD_SELL_DESTINATIONS : GOLD_BUY_FUNDING_SOURCES;
  const rawSource = String(
    raw?.funding_source ?? raw?.gold_funding_source ?? ''
  ).trim();
  const funding_source = allowedSources.includes(rawSource)
    ? rawSource
    : tx_type === 'sell'
      ? 'gold_only'
      : 'monthly_savings';
  const savings_goal_name =
    String(raw?.savings_goal_name ?? raw?.savings_goal ?? '').trim() || null;
  const savings_goal_id =
    funding_source === 'transfer_pot' || funding_source === 'deposit_pot'
      ? resolveImportedGoalId(
          raw?.savings_goal_id,
          savings_goal_name,
          goalsById,
          goalsByLowerName
        )
      : null;

  return {
    record: {
      sourceId: raw?.id ? String(raw.id) : null,
      tx_type,
      weight_yway: Number(weight_yway.toFixed(4)),
      purity,
      total_amount,
      making_fee,
      currency,
      funding_source,
      savings_goal_id,
      savings_goal_name,
      linked_expense_id: raw?.linked_expense_id || null,
      linked_income_id: raw?.linked_income_id || null,
      tx_date,
      note: String(raw?.note ?? '').trim().slice(0, 500),
      created_at: raw?.created_at || null,
    },
  };
}

function normalizeImportedBudgetEntryCandidate(raw, { defaultCurrency }) {
  const entry_date = normalizeImportedDate(raw?.entry_date ?? raw?.date);
  if (!entry_date) {
    return { error: 'Invalid or missing budget entry date.' };
  }
  const amount = parseImportedAmount(raw?.original_amount ?? raw?.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: 'Budget amount must be positive.' };
  }
  const currency = normalizeImportedCurrency(
    raw?.original_currency ?? raw?.currency,
    defaultCurrency
  );
  return {
    record: {
      id: raw?.id ? String(raw.id) : null,
      amount: Number(amount.toFixed(4)),
      currency,
      entry_date,
      note: String(raw?.note ?? '').trim().slice(0, 200),
      created_at: raw?.created_at || null,
      cycle_id: raw?.cycle_id || null,
    },
  };
}

/**
 * Parses an exported JSON backup or CSV spreadsheet into validated workspace
 * candidates (expenses, savings, incomes, goals, gold transactions, budget entries,
 * and settings) and checks for duplicates against existing state.
 */
export function parseImportFileContent(
  text,
  {
    fileName = '',
    defaultCurrency = 'USD',
    savingsGoals = [],
    existingExpenses = [],
    existingIncomes = [],
    existingGoldTransactions = [],
    existingBudgetEntries = [],
  } = {}
) {
  const trimmed = String(text ?? '').replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    throw new Error('The selected file is empty.');
  }

  const lowerName = String(fileName || '').toLowerCase();
  const isJson =
    lowerName.endsWith('.json') ||
    (!lowerName.endsWith('.csv') &&
      (trimmed.startsWith('{') || trimmed.startsWith('[')));

  const parsedExpenses = [];
  const parsedIncomes = [];
  const parsedGoals = [];
  const parsedGoldTransactions = [];
  const parsedBudgetEntries = [];
  const invalidRows = [];
  let parsedSettings = null;

  const goalsById = new Map(savingsGoals.map((g) => [g.id, g.id]));
  const goalsByLowerName = new Map(
    savingsGoals
      .filter((g) => g?.name)
      .map((g) => [g.name.trim().toLowerCase(), g.id])
  );

  if (isJson) {
    let jsonData;
    try {
      jsonData = JSON.parse(trimmed);
    } catch {
      throw new Error('Invalid JSON file. Please choose a valid JSON backup.');
    }

    const hasMigrationSection =
      !Array.isArray(jsonData) &&
      jsonData &&
      typeof jsonData === 'object' &&
      (Array.isArray(jsonData.incomes) ||
        Array.isArray(jsonData.savings_goals) ||
        Array.isArray(jsonData.gold_transactions) ||
        (jsonData.settings && typeof jsonData.settings === 'object'));

    const rawExpenses = Array.isArray(jsonData)
      ? jsonData
      : Array.isArray(jsonData?.expenses)
        ? jsonData.expenses
        : hasMigrationSection
          ? []
          : null;

    if (!rawExpenses) {
      throw new Error(
        'JSON file must contain an "expenses" array or a list of expense records.'
      );
    }

    if (!Array.isArray(jsonData) && Array.isArray(jsonData?.savings_goals)) {
      jsonData.savings_goals.forEach((item, index) => {
        const res = normalizeImportedGoalCandidate(item, { defaultCurrency });
        if (res.error) {
          invalidRows.push({
            rowNumber: `goal #${index + 1}`,
            reason: res.error,
          });
        } else {
          parsedGoals.push(res.record);
          if (res.record.sourceId && !goalsById.has(res.record.sourceId)) {
            goalsById.set(res.record.sourceId, res.record.sourceId);
          }
          const lowerGoal = res.record.name.toLowerCase();
          if (!goalsByLowerName.has(lowerGoal)) {
            goalsByLowerName.set(
              lowerGoal,
              res.record.sourceId || res.record.name
            );
          }
        }
      });
    }

    rawExpenses.forEach((item, index) => {
      const res = normalizeImportedExpenseCandidate(item, {
        defaultCurrency,
        goalsById,
        goalsByLowerName,
      });
      if (res.error) {
        invalidRows.push({ rowNumber: index + 1, reason: res.error });
      } else {
        parsedExpenses.push(res.record);
      }
    });

    if (!Array.isArray(jsonData) && Array.isArray(jsonData?.incomes)) {
      jsonData.incomes.forEach((item, index) => {
        const res = normalizeImportedIncomeCandidate(item, {
          defaultCurrency,
          goalsById,
          goalsByLowerName,
        });
        if (res.error) {
          invalidRows.push({
            rowNumber: `income #${index + 1}`,
            reason: res.error,
          });
        } else {
          parsedIncomes.push(res.record);
        }
      });
    }

    if (
      !Array.isArray(jsonData) &&
      Array.isArray(jsonData?.gold_transactions)
    ) {
      jsonData.gold_transactions.forEach((item, index) => {
        const res = normalizeImportedGoldCandidate(item, {
          defaultCurrency,
          goalsById,
          goalsByLowerName,
        });
        if (res.error) {
          invalidRows.push({
            rowNumber: `gold #${index + 1}`,
            reason: res.error,
          });
        } else {
          parsedGoldTransactions.push(res.record);
        }
      });
    }

    if (
      !Array.isArray(jsonData) &&
      jsonData?.settings &&
      typeof jsonData.settings === 'object'
    ) {
      parsedSettings = {
        ...jsonData.settings,
        exchange_rates:
          jsonData.settings.exchange_rates || jsonData.exchange_rates || null,
        display_currency:
          jsonData.settings.display_currency || jsonData.display_currency || null,
      };
      if (Array.isArray(jsonData.settings.spending_budget_entries)) {
        jsonData.settings.spending_budget_entries.forEach((item, index) => {
          const res = normalizeImportedBudgetEntryCandidate(item, {
            defaultCurrency,
          });
          if (res.error) {
            invalidRows.push({
              rowNumber: `budget #${index + 1}`,
              reason: res.error,
            });
          } else {
            parsedBudgetEntries.push(res.record);
          }
        });
      }
    }
  } else {
    const rows = parseCsvRows(trimmed);
    if (rows.length < 2) {
      throw new Error(
        'CSV file must include a header row and at least one data row.'
      );
    }

    const headers = rows[0].map((h) =>
      String(h ?? '')
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, '_')
    );

    const hasDateCol = headers.some((h) =>
      ['date', 'expense_date', 'transaction_date'].includes(h)
    );
    const hasAmountCol = headers.some((h) =>
      ['original_amount', 'amount', 'value'].includes(h)
    );
    if (!hasDateCol || !hasAmountCol) {
      throw new Error(
        'CSV file must include "date" and "amount" (or "original_amount") columns.'
      );
    }

    for (let i = 1; i < rows.length; i += 1) {
      const row = rows[i];
      const obj = {};
      headers.forEach((header, colIdx) => {
        if (header) {
          obj[header] = row[colIdx] ?? '';
        }
      });

      const entryType = String(obj.entry_type ?? '').trim().toLowerCase();
      const catLower = String(obj.category ?? '').trim().toLowerCase();

      if (
        entryType === 'income' ||
        (catLower === 'income' && (obj.income_source || obj.source))
      ) {
        const res = normalizeImportedIncomeCandidate(obj, {
          defaultCurrency,
          goalsById,
          goalsByLowerName,
        });
        if (res.error) {
          invalidRows.push({ rowNumber: i + 1, reason: res.error });
        } else {
          parsedIncomes.push(res.record);
        }
      } else if (
        entryType === 'gold_buy' ||
        entryType === 'gold_sell' ||
        (catLower === 'gold' && (obj.gold_weight_yway || obj.weight_yway))
      ) {
        const res = normalizeImportedGoldCandidate(obj, {
          defaultCurrency,
          goalsById,
          goalsByLowerName,
        });
        if (res.error) {
          invalidRows.push({ rowNumber: i + 1, reason: res.error });
        } else {
          parsedGoldTransactions.push(res.record);
        }
      } else if (entryType === 'budget_topup' || catLower === 'budget') {
        const res = normalizeImportedBudgetEntryCandidate(obj, {
          defaultCurrency,
        });
        if (res.error) {
          invalidRows.push({ rowNumber: i + 1, reason: res.error });
        } else {
          parsedBudgetEntries.push(res.record);
        }
      } else {
        const res = normalizeImportedExpenseCandidate(obj, {
          defaultCurrency,
          goalsById,
          goalsByLowerName,
        });
        if (res.error) {
          invalidRows.push({ rowNumber: i + 1, reason: res.error });
        } else {
          parsedExpenses.push(res.record);
        }
      }
    }
  }

  const existingGoalIds = new Set(savingsGoals.map((g) => g?.id).filter(Boolean));
  const existingGoalNames = new Set(
    savingsGoals
      .map((g) => String(g?.name ?? '').trim().toLowerCase())
      .filter(Boolean)
  );
  const uniqueGoals = [];
  let duplicateGoalCount = 0;
  const seenImportGoalNames = new Set();

  for (const goal of parsedGoals) {
    const nameKey = goal.name.trim().toLowerCase();
    const isDuplicate =
      (goal.sourceId && existingGoalIds.has(goal.sourceId)) ||
      existingGoalNames.has(nameKey) ||
      seenImportGoalNames.has(nameKey);
    if (isDuplicate) {
      duplicateGoalCount += 1;
    } else {
      uniqueGoals.push(goal);
    }
    seenImportGoalNames.add(nameKey);
  }

  const existingExpIds = new Set(
    existingExpenses.map((e) => e?.id).filter(Boolean)
  );
  const existingExpFingerprints = new Set(
    existingExpenses.map((e) => buildExpenseFingerprint(e))
  );

  const uniqueExpenses = [];
  let duplicateExpenseCount = 0;
  const seenImportExpFp = new Set();

  for (const exp of parsedExpenses) {
    const fp = buildExpenseFingerprint(exp);
    const isDuplicate =
      (exp.sourceId && existingExpIds.has(exp.sourceId)) ||
      existingExpFingerprints.has(fp) ||
      seenImportExpFp.has(fp);

    if (isDuplicate) {
      duplicateExpenseCount += 1;
    } else {
      uniqueExpenses.push(exp);
    }
    seenImportExpFp.add(fp);
  }

  const existingIncIds = new Set(
    existingIncomes.map((i) => i?.id).filter(Boolean)
  );
  const existingIncFingerprints = new Set(
    existingIncomes.map((i) => buildIncomeFingerprint(i))
  );

  const uniqueIncomes = [];
  let duplicateIncomeCount = 0;
  const seenImportIncFp = new Set();

  for (const inc of parsedIncomes) {
    const fp = buildIncomeFingerprint(inc);
    const isDuplicate =
      (inc.sourceId && existingIncIds.has(inc.sourceId)) ||
      existingIncFingerprints.has(fp) ||
      seenImportIncFp.has(fp);

    if (isDuplicate) {
      duplicateIncomeCount += 1;
    } else {
      uniqueIncomes.push(inc);
    }
    seenImportIncFp.add(fp);
  }

  const existingGoldIds = new Set(
    existingGoldTransactions.map((g) => g?.id).filter(Boolean)
  );
  const existingGoldFingerprints = new Set(
    existingGoldTransactions.map((g) => buildGoldFingerprint(g))
  );

  const uniqueGoldTransactions = [];
  let duplicateGoldCount = 0;
  const seenImportGoldFp = new Set();

  for (const tx of parsedGoldTransactions) {
    const fp = buildGoldFingerprint(tx);
    const isDuplicate =
      (tx.sourceId && existingGoldIds.has(tx.sourceId)) ||
      existingGoldFingerprints.has(fp) ||
      seenImportGoldFp.has(fp);

    if (isDuplicate) {
      duplicateGoldCount += 1;
    } else {
      uniqueGoldTransactions.push(tx);
    }
    seenImportGoldFp.add(fp);
  }

  const existingBudgetIds = new Set(
    existingBudgetEntries.map((b) => b?.id).filter(Boolean)
  );
  const existingBudgetFingerprints = new Set(
    existingBudgetEntries.map((b) => buildBudgetFingerprint(b))
  );

  const uniqueBudgetEntries = [];
  let duplicateBudgetCount = 0;
  const seenImportBudgetFp = new Set();

  for (const entry of parsedBudgetEntries) {
    const fp = buildBudgetFingerprint(entry);
    const isDuplicate =
      (entry.id && existingBudgetIds.has(entry.id)) ||
      existingBudgetFingerprints.has(fp) ||
      seenImportBudgetFp.has(fp);

    if (isDuplicate) {
      duplicateBudgetCount += 1;
    } else {
      uniqueBudgetEntries.push(entry);
    }
    seenImportBudgetFp.add(fp);
  }

  return {
    format: isJson ? 'json' : 'csv',
    expenses: parsedExpenses,
    incomes: parsedIncomes,
    savingsGoals: parsedGoals,
    goldTransactions: parsedGoldTransactions,
    budgetEntries: parsedBudgetEntries,
    settings: parsedSettings,
    uniqueExpenses,
    uniqueIncomes,
    uniqueGoals,
    uniqueGoldTransactions,
    uniqueBudgetEntries,
    duplicateExpenseCount,
    duplicateIncomeCount,
    duplicateGoalCount,
    duplicateGoldCount,
    duplicateBudgetCount,
    invalidRows,
  };
}
