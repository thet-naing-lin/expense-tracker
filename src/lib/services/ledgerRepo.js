import { sanitizeGoldTransactionPayload } from '../gold.js';
import { supabase } from '../supabaseClient.js';
import {
  createWithFallback,
  deleteRow,
  fetchById,
  fetchPaged,
  isMissingGoldSchemaError,
  isMissingIncomeSchemaError,
  updateWithFallback,
  wrapGoldSchemaError,
  wrapIncomeSchemaError,
} from './crudHelpers.js';
import {
  normalizeGoldTransactionRow,
  normalizeIncomeRow,
  sanitizeIncomePayload,
} from './sanitizers.js';

const INCOME_COLUMNS_WITH_CLIENT_TS =
  'id, user_id, amount, currency, source, income_date, note, saved_amount, spending_amount, savings_source, savings_goal_id, linked_savings_expense_id, linked_budget_entry_id, client_updated_at, created_at, updated_at';
const INCOME_COLUMNS =
  'id, user_id, amount, currency, source, income_date, note, saved_amount, spending_amount, savings_source, savings_goal_id, linked_savings_expense_id, linked_budget_entry_id, created_at, updated_at';

export async function fetchIncomes(userId, client = supabase) {
  return fetchPaged({
    client,
    table: 'incomes',
    userId,
    columnsWithTs: INCOME_COLUMNS_WITH_CLIENT_TS,
    columnsLegacy: INCOME_COLUMNS,
    orderBy: [
      ['income_date', { ascending: false }],
      ['created_at', { ascending: false }],
      ['id', { ascending: false }],
    ],
    normalizeRow: normalizeIncomeRow,
    isMissingSchemaError: isMissingIncomeSchemaError,
  });
}

export async function fetchIncomeById(userId, incomeId, client = supabase) {
  return fetchById({
    client,
    table: 'incomes',
    userId,
    id: incomeId,
    columnsWithTs: INCOME_COLUMNS_WITH_CLIENT_TS,
    columnsLegacy: INCOME_COLUMNS,
    normalizeRow: normalizeIncomeRow,
    wrapError: wrapIncomeSchemaError,
  });
}

export async function createIncome(userId, payload, client = supabase) {
  return createWithFallback({
    client,
    table: 'incomes',
    userId,
    payload,
    sanitizePayload: sanitizeIncomePayload,
    columnsWithTs: INCOME_COLUMNS_WITH_CLIENT_TS,
    columnsLegacy: INCOME_COLUMNS,
    normalizeRow: normalizeIncomeRow,
    wrapError: wrapIncomeSchemaError,
  });
}

export async function updateIncome(userId, incomeId, payload, client = supabase) {
  return updateWithFallback({
    client,
    table: 'incomes',
    userId,
    id: incomeId,
    payload,
    sanitizePayload: sanitizeIncomePayload,
    columnsWithTs: INCOME_COLUMNS_WITH_CLIENT_TS,
    columnsLegacy: INCOME_COLUMNS,
    normalizeRow: normalizeIncomeRow,
    wrapError: wrapIncomeSchemaError,
  });
}

export async function deleteIncome(userId, incomeId, client = supabase) {
  return deleteRow({
    client,
    table: 'incomes',
    userId,
    id: incomeId,
    wrapError: wrapIncomeSchemaError,
  });
}

const GOLD_COLUMNS_WITH_CLIENT_TS =
  'id, user_id, tx_type, weight_yway, purity, total_amount, making_fee, currency, funding_source, savings_goal_id, linked_expense_id, linked_income_id, tx_date, note, client_updated_at, created_at, updated_at';
const GOLD_COLUMNS =
  'id, user_id, tx_type, weight_yway, purity, total_amount, making_fee, currency, funding_source, savings_goal_id, linked_expense_id, linked_income_id, tx_date, note, created_at, updated_at';

export async function fetchGoldTransactions(userId, client = supabase) {
  return fetchPaged({
    client,
    table: 'gold_transactions',
    userId,
    columnsWithTs: GOLD_COLUMNS_WITH_CLIENT_TS,
    columnsLegacy: GOLD_COLUMNS,
    orderBy: [
      ['tx_date', { ascending: false }],
      ['created_at', { ascending: false }],
      ['id', { ascending: false }],
    ],
    normalizeRow: normalizeGoldTransactionRow,
    isMissingSchemaError: isMissingGoldSchemaError,
  });
}

export async function fetchGoldTransactionById(userId, txId, client = supabase) {
  return fetchById({
    client,
    table: 'gold_transactions',
    userId,
    id: txId,
    columnsWithTs: GOLD_COLUMNS_WITH_CLIENT_TS,
    columnsLegacy: GOLD_COLUMNS,
    normalizeRow: normalizeGoldTransactionRow,
    wrapError: wrapGoldSchemaError,
  });
}

export async function createGoldTransaction(userId, payload, client = supabase) {
  return createWithFallback({
    client,
    table: 'gold_transactions',
    userId,
    payload,
    sanitizePayload: sanitizeGoldTransactionPayload,
    columnsWithTs: GOLD_COLUMNS_WITH_CLIENT_TS,
    columnsLegacy: GOLD_COLUMNS,
    normalizeRow: normalizeGoldTransactionRow,
    wrapError: wrapGoldSchemaError,
  });
}

export async function updateGoldTransaction(userId, txId, payload, client = supabase) {
  return updateWithFallback({
    client,
    table: 'gold_transactions',
    userId,
    id: txId,
    payload,
    sanitizePayload: sanitizeGoldTransactionPayload,
    columnsWithTs: GOLD_COLUMNS_WITH_CLIENT_TS,
    columnsLegacy: GOLD_COLUMNS,
    normalizeRow: normalizeGoldTransactionRow,
    wrapError: wrapGoldSchemaError,
  });
}

export async function deleteGoldTransaction(userId, txId, client = supabase) {
  return deleteRow({
    client,
    table: 'gold_transactions',
    userId,
    id: txId,
    wrapError: wrapGoldSchemaError,
  });
}
