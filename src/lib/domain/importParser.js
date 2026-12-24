import { CURRENCY_CODES, SAVINGS_GOAL_COLORS } from '../constants.js';
import {
  DEFAULT_GOLD_PURITY,
  GOLD_BUY_FUNDING_SOURCES,
  GOLD_SELL_DESTINATIONS,
} from '../gold.js';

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

function buildGoalFingerprint(goal) {
  return String(goal?.name ?? '').trim().toLowerCase();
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

/**
 * Filters parsed import records against existing state and earlier rows in the
 * same import batch by ID or semantic fingerprint.
 */
function deduplicateImportedItems(
  parsedItems,
  existingItems,
  getFingerprint,
  { getParsedId = (item) => item?.sourceId } = {}
) {
  const existingIds = new Set(
    existingItems.map((item) => item?.id).filter(Boolean)
  );
  const existingFingerprints = new Set(
    existingItems.map((item) => getFingerprint(item)).filter(Boolean)
  );
  const uniqueItems = [];
  let duplicateCount = 0;
  const seenImportFingerprints = new Set();

  for (const item of parsedItems) {
    const id = getParsedId(item);
    const fp = getFingerprint(item);
    const isDuplicate =
      Boolean(id && existingIds.has(id)) ||
      (Boolean(fp) &&
        (existingFingerprints.has(fp) || seenImportFingerprints.has(fp)));

    if (isDuplicate) {
      duplicateCount += 1;
    } else {
      uniqueItems.push(item);
    }
    if (fp) {
      seenImportFingerprints.add(fp);
    }
  }

  return { uniqueItems, duplicateCount };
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
  const rawId = raw?.id ? String(raw.id) : null;
  const amount = parseImportedAmount(raw?.original_amount ?? raw?.amount);
  const isSavingsDeduction =
    Boolean(rawId && rawId.startsWith('budget-sav-')) && amount < 0;
  if (!Number.isFinite(amount) || (amount <= 0 && !isSavingsDeduction)) {
    return { error: 'Budget amount must be positive.' };
  }
  const currency = normalizeImportedCurrency(
    raw?.original_currency ?? raw?.currency,
    defaultCurrency
  );
  return {
    record: {
      id: rawId,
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

  const { uniqueItems: uniqueGoals, duplicateCount: duplicateGoalCount } =
    deduplicateImportedItems(parsedGoals, savingsGoals, buildGoalFingerprint);
  const { uniqueItems: uniqueExpenses, duplicateCount: duplicateExpenseCount } =
    deduplicateImportedItems(
      parsedExpenses,
      existingExpenses,
      buildExpenseFingerprint
    );
  const { uniqueItems: uniqueIncomes, duplicateCount: duplicateIncomeCount } =
    deduplicateImportedItems(
      parsedIncomes,
      existingIncomes,
      buildIncomeFingerprint
    );
  const {
    uniqueItems: uniqueGoldTransactions,
    duplicateCount: duplicateGoldCount,
  } = deduplicateImportedItems(
    parsedGoldTransactions,
    existingGoldTransactions,
    buildGoldFingerprint
  );
  const {
    uniqueItems: uniqueBudgetEntries,
    duplicateCount: duplicateBudgetCount,
  } = deduplicateImportedItems(
    parsedBudgetEntries,
    existingBudgetEntries,
    buildBudgetFingerprint,
    { getParsedId: (entry) => entry?.id }
  );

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
