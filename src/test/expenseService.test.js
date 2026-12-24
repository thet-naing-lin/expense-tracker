import { describe, expect, it, vi } from 'vitest';
import {
  clearAllUserData,
  createExpense,
  createGoldTransaction,
  createIncome,
  createSavingsGoal,
  deleteCurrentUserAccount,
  deleteExpense,
  deleteGoldTransaction,
  deleteIncome,
  deleteSavingsGoal,
  fetchExpenses,
  fetchGoldTransactions,
  fetchIncomes,
  fetchSavingsGoals,
  fetchUserSettings,
  isMissingGoldSchemaError,
  isMissingIncomeSchemaError,
  isMissingSavingsSchemaError,
  normalizeBudgetConfig,
  normalizeBudgetEntries,
  normalizeCustomCategories,
  renameCategoryInExpenses,
  sanitizeIncomePayload,
  saveUserSettings,
  updateExpense,
  updateGoldTransaction,
  updateIncome,
  updateSavingsGoal,
  validateCustomCategoryInput,
} from '../lib/expenseService.js';

function createQueryChain(result) {
  const chain = {
    select: vi.fn(() => chain),
    insert: vi.fn(() => chain),
    update: vi.fn(() => chain),
    delete: vi.fn(() => chain),
    upsert: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    order: vi.fn(() => chain),
    range: vi.fn(() => chain),
    single: vi.fn(async () => result),
    maybeSingle: vi.fn(async () => result),
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return chain;
}

describe('expenseService Supabase layer', () => {
  it('fetches expenses scoped to user_id and coerces numeric amounts', async () => {
    const chain = createQueryChain({
      data: [
        {
          id: 'exp-1',
          user_id: 'user-1',
          amount: '45000.0000',
          currency: 'MMK',
          category: 'Food',
          expense_date: '2026-12-03',
          note: 'Lunch',
          savings_goal_id: null,
          savings_type: 'deposit',
        },
      ],
      error: null,
    });
    const mockClient = { from: vi.fn(() => chain) };

    const result = await fetchExpenses('user-1', mockClient);
    expect(mockClient.from).toHaveBeenCalledWith('expenses');
    expect(chain.eq).toHaveBeenCalledWith('user_id', 'user-1');
    expect(chain.range).toHaveBeenCalledWith(0, 999);
    expect(result.schemaNeedsUpdate).toBe(false);
    expect(result.rows[0].amount).toBe(45000);
  });

  it('pages fetchExpenses beyond 1000 rows using range chunks', async () => {
    const makeRow = (n) => ({
      id: `exp-${n}`,
      user_id: 'user-1',
      amount: '10',
      currency: 'USD',
      category: 'Food',
      expense_date: '2026-12-03',
      note: '',
      savings_goal_id: null,
      savings_type: 'deposit',
    });
    const page1 = Array.from({ length: 1000 }, (_, i) => makeRow(i));
    const page2 = [makeRow(1000), makeRow(1001)];
    const rangeMock = vi
      .fn()
      .mockResolvedValueOnce({ data: page1, error: null })
      .mockResolvedValueOnce({ data: page2, error: null });

    const chain = {
      select: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      order: vi.fn(() => chain),
      range: rangeMock,
    };
    const mockClient = { from: vi.fn(() => chain) };

    const result = await fetchExpenses('user-1', mockClient);
    expect(rangeMock).toHaveBeenNthCalledWith(1, 0, 999);
    expect(rangeMock).toHaveBeenNthCalledWith(2, 1000, 1999);
    expect(result.rows).toHaveLength(1002);
  });

  it('creates, updates, and deletes expenses scoped to user_id', async () => {
    const createdRow = {
      id: 'exp-2',
      user_id: 'user-1',
      amount: '12.5000',
      currency: 'USD',
      category: 'Transport',
      expense_date: '2026-12-03',
      note: 'Taxi',
      savings_goal_id: null,
      savings_type: 'deposit',
    };
    const createChain = createQueryChain({ data: createdRow, error: null });
    const mockCreateClient = { from: vi.fn(() => createChain) };

    const created = await createExpense(
      'user-1',
      {
        amount: 12.5,
        currency: 'USD',
        category: 'Transport',
        expense_date: '2026-12-03',
        note: 'Taxi',
      },
      mockCreateClient
    );
    expect(created.amount).toBe(12.5);
    expect(createChain.insert).toHaveBeenCalledWith([
      {
        amount: 12.5,
        currency: 'USD',
        category: 'Transport',
        expense_date: '2026-12-03',
        note: 'Taxi',
        savings_goal_id: null,
        savings_type: 'deposit',
        savings_source: 'monthly',
        user_id: 'user-1',
      },
    ]);

    const updateChain = createQueryChain({
      data: { ...createdRow, note: 'Airport taxi' },
      error: null,
    });
    const mockUpdateClient = { from: vi.fn(() => updateChain) };
    const updated = await updateExpense(
      'user-1',
      'exp-2',
      {
        amount: 12.5,
        currency: 'USD',
        category: 'Transport',
        expense_date: '2026-12-03',
        note: 'Airport taxi',
      },
      mockUpdateClient
    );
    expect(updated.note).toBe('Airport taxi');
    expect(updateChain.eq).toHaveBeenCalledWith('id', 'exp-2');
    expect(updateChain.eq).toHaveBeenCalledWith('user_id', 'user-1');

    const deleteChain = createQueryChain({ error: null });
    const mockDeleteClient = { from: vi.fn(() => deleteChain) };
    await deleteExpense('user-1', 'exp-2', mockDeleteClient);
    expect(deleteChain.eq).toHaveBeenCalledWith('id', 'exp-2');
    expect(deleteChain.eq).toHaveBeenCalledWith('user_id', 'user-1');

    // Persists extra savings_source and falls back cleanly if column is missing
    const extraRow = {
      id: 'exp-3',
      user_id: 'user-1',
      amount: '100.0000',
      currency: 'USD',
      category: 'Savings',
      expense_date: '2026-12-03',
      note: 'Pocket money',
      savings_goal_id: null,
      savings_type: 'deposit',
      savings_source: 'extra',
    };
    const extraChain = createQueryChain({ data: extraRow, error: null });
    const extraCreated = await createExpense(
      'user-1',
      {
        amount: 100,
        currency: 'USD',
        category: 'Savings',
        expense_date: '2026-12-03',
        note: 'Pocket money',
        savings_type: 'deposit',
        savings_source: 'extra',
      },
      { from: vi.fn(() => extraChain) }
    );
    expect(extraCreated.savings_source).toBe('extra');
    expect(extraChain.insert).toHaveBeenCalledWith([
      expect.objectContaining({ savings_source: 'extra' }),
    ]);

    const missingColChain = createQueryChain({
      data: null,
      error: { code: '42703', message: 'column expenses.savings_source does not exist' },
    });
    const legacySuccessChain = createQueryChain({
      data: {
        id: 'exp-4',
        user_id: 'user-1',
        amount: '50',
        currency: 'USD',
        category: 'Savings',
        expense_date: '2026-12-03',
        note: 'Gift',
        savings_goal_id: null,
        savings_type: 'deposit',
      },
      error: null,
    });
    let fallbackCall = 0;
    const fallbackResult = await createExpense(
      'user-1',
      {
        amount: 50,
        currency: 'USD',
        category: 'Savings',
        expense_date: '2026-12-03',
        note: 'Gift',
        savings_type: 'deposit',
        savings_source: 'extra',
      },
      {
        from: vi.fn(() => {
          fallbackCall += 1;
          return fallbackCall === 1 ? missingColChain : legacySuccessChain;
        }),
      }
    );
    expect(fallbackResult.savings_source).toBe('extra');
  });

  it('auto-provisions default user_settings and saves monthly savings goals & rates', async () => {
    const selectChain = createQueryChain({ data: null, error: null });
    const upsertChain = createQueryChain({
      data: {
        user_id: 'user-1',
        display_currency: 'MMK',
        exchange_rates: { USD: 1, MMK: 4800, THB: 34.5, SGD: 1.34, TWD: 32.5 },
        monthly_savings_goal: '500000.0000',
        monthly_savings_goal_currency: 'MMK',
        monthly_spending_budget: '600000.0000',
        monthly_spending_budget_currency: 'MMK',
        spending_budget_config: {
          period_type: 'weekly',
          start_date: '2026-12-01',
          end_date: null,
        },
        spending_budget_entries: [
          {
            id: 'b1',
            amount: 300000,
            currency: 'MMK',
            entry_date: '2026-12-01',
            note: 'Week 1-2',
          },
        ],
        updated_at: '2026-12-03T10:00:00Z',
      },
      error: null,
    });

    let calls = 0;
    const mockClient = {
      from: vi.fn(() => {
        calls += 1;
        return calls === 1 ? selectChain : upsertChain;
      }),
    };

    const settings = await fetchUserSettings('user-1', mockClient);
    expect(settings.display_currency).toBe('MMK');
    expect(settings.exchange_rates.MMK).toBe(4800);
    expect(settings.monthly_savings_goal).toBe(500000);
    expect(settings.monthly_savings_goal_currency).toBe('MMK');
    expect(settings.monthly_spending_budget).toBe(600000);
    expect(settings.monthly_spending_budget_currency).toBe('MMK');
    expect(settings.spending_budget_config.period_type).toBe('weekly');
    expect(settings.spending_budget_entries).toHaveLength(1);

    expect(
      normalizeBudgetConfig({ period_type: 'biweekly', start_date: '2026-12-01' })
    ).toEqual({ period_type: 'custom', start_date: '2026-12-01', end_date: null });

    expect(
      normalizeBudgetConfig({ period_type: 'invalid', start_date: 'bad' })
    ).toEqual({ period_type: 'monthly', start_date: null, end_date: null });

    expect(
      normalizeBudgetConfig({
        period_type: 'ongoing',
        start_date: '2026-12-11',
        cycle_id: 'cycle-2',
        started_at: '2026-12-11T12:00:00.000Z',
        history: [
          {
            id: 'cycle-1',
            period_type: 'ongoing',
            start_date: '2026-12-05',
            end_date: '2026-12-11',
            closed_reason: 'used_up',
          },
          {
            id: 'bad-cycle',
            period_type: 'ongoing',
            start_date: '2026-12-10',
            end_date: '2026-12-05',
          },
        ],
      })
    ).toEqual({
      period_type: 'ongoing',
      start_date: '2026-12-11',
      end_date: null,
      cycle_id: 'cycle-2',
      started_at: '2026-12-11T12:00:00.000Z',
      history: [
        {
          id: 'cycle-1',
          period_type: 'ongoing',
          start_date: '2026-12-05',
          end_date: '2026-12-11',
          closed_reason: 'used_up',
        },
      ],
    });
    expect(
      normalizeBudgetEntries([
        { id: 'b2', amount: -5, currency: 'MMK', entry_date: '2026-12-01' },
        { id: 'budget-sav-exp-1', amount: '-10000', currency: 'MMK', entry_date: '2026-12-02', note: 'To savings' },
        { id: 'b1', amount: '300000', currency: 'MMK', entry_date: '2026-12-01', note: ' Start ' },
      ])
    ).toEqual([
      {
        id: 'b1',
        amount: 300000,
        currency: 'MMK',
        entry_date: '2026-12-01',
        note: 'Start',
        created_at: null,
      },
      {
        id: 'budget-sav-exp-1',
        amount: -10000,
        currency: 'MMK',
        entry_date: '2026-12-02',
        note: 'To savings',
        created_at: null,
      },
    ]);

    const saved = await saveUserSettings(
      'user-1',
      {
        display_currency: 'SGD',
        exchange_rates: { USD: 5, MMK: 5000, THB: 35, SGD: 1.35, TWD: 32 },
        monthly_savings_goal: 300,
        monthly_savings_goal_currency: 'USD',
        monthly_spending_budget: 600000,
        monthly_spending_budget_currency: 'MMK',
      },
      { from: vi.fn(() => upsertChain) }
    );
    expect(upsertChain.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'user-1',
        display_currency: 'SGD',
        exchange_rates: { USD: 1, MMK: 5000, THB: 35, SGD: 1.35, TWD: 32 },
        monthly_savings_goal: 300,
        monthly_savings_goal_currency: 'USD',
        monthly_spending_budget: 600000,
        monthly_spending_budget_currency: 'MMK',
      }),
      { onConflict: 'user_id' }
    );
    expect(saved.exchange_rates.USD).toBe(1);
  });

  it('supports full CRUD for savings_goals scoped to user_id', async () => {
    const goalRow = {
      id: 'goal-1',
      user_id: 'user-1',
      name: 'Emergency Fund',
      target_amount: '1000.0000',
      currency: 'USD',
      color: '#06b6d4',
    };

    const fetchChain = createQueryChain({ data: [goalRow], error: null });
    const fetched = await fetchSavingsGoals('user-1', {
      from: vi.fn(() => fetchChain),
    });
    expect(fetched.goals[0].target_amount).toBe(1000);
    expect(fetchChain.eq).toHaveBeenCalledWith('user_id', 'user-1');

    const createChain = createQueryChain({ data: goalRow, error: null });
    const created = await createSavingsGoal(
      'user-1',
      { name: 'Emergency Fund', target_amount: 1000, currency: 'USD' },
      { from: vi.fn(() => createChain) }
    );
    expect(created.name).toBe('Emergency Fund');

    const updateChain = createQueryChain({
      data: { ...goalRow, name: 'Rainy Day' },
      error: null,
    });
    const updated = await updateSavingsGoal(
      'user-1',
      'goal-1',
      { name: 'Rainy Day', target_amount: 1200, currency: 'USD' },
      { from: vi.fn(() => updateChain) }
    );
    expect(updated.name).toBe('Rainy Day');

    const deleteChain = createQueryChain({ error: null });
    await deleteSavingsGoal('user-1', 'goal-1', {
      from: vi.fn(() => deleteChain),
    });
    expect(deleteChain.eq).toHaveBeenCalledWith('id', 'goal-1');
    expect(deleteChain.eq).toHaveBeenCalledWith('user_id', 'user-1');
  });

  it('validates, normalizes, saves, and renames custom categories', async () => {
    expect(
      normalizeCustomCategories([
        { name: 'Food', color: '#ec4899', icon: 'Tag' }, // built-in conflict ignored
        { name: 'Coffee', color: '#ec4899', icon: 'Coffee' },
        { name: 'coffee', color: '#000000', icon: 'Tag' }, // duplicate ignored
      ])
    ).toEqual([{ name: 'Coffee', color: '#ec4899', icon: 'Coffee' }]);

    expect(() =>
      validateCustomCategoryInput(
        { name: 'Savings', color: '#ec4899', icon: 'Tag' },
        []
      )
    ).toThrow(/built-in/i);

    expect(() =>
      validateCustomCategoryInput(
        { name: 'coffee', color: '#ec4899', icon: 'Tag' },
        [{ name: 'Coffee', color: '#ec4899', icon: 'Coffee' }]
      )
    ).toThrow(/already exists/i);

    const renameChain = createQueryChain({ error: null });
    await renameCategoryInExpenses('user-1', 'Coffee', 'Cafe', {
      from: vi.fn(() => renameChain),
    });
    expect(renameChain.update).toHaveBeenCalledWith({ category: 'Cafe' });
    expect(renameChain.eq).toHaveBeenCalledWith('user_id', 'user-1');
    expect(renameChain.eq).toHaveBeenCalledWith('category', 'Coffee');
  });

  it('validates income splits, supports incomes CRUD, and falls back gracefully if incomes table is missing', async () => {
    expect(() =>
      sanitizeIncomePayload({
        amount: 40000,
        currency: 'MMK',
        source: 'Pocket Money',
        income_date: '2026-12-07',
        saved_amount: 25000,
        spending_amount: 20000,
      })
    ).toThrow(/exceed total income/i);

    const clean = sanitizeIncomePayload({
      amount: 40000,
      currency: 'MMK',
      source: 'Pocket Money',
      income_date: '2026-12-07',
      saved_amount: 0,
      spending_amount: 20000,
      savings_goal_id: 'goal-1',
    });
    expect(clean.savings_goal_id).toBeNull();
    expect(clean.savings_source).toBe('extra');

    const missingChain = createQueryChain({
      data: null,
      error: { code: '42P01', message: 'relation "public.incomes" does not exist' },
    });
    const missingResult = await fetchIncomes('user-1', {
      from: vi.fn(() => missingChain),
    });
    expect(missingResult).toEqual({ rows: [], schemaNeedsUpdate: true });

    const incomeRow = {
      id: 'inc-1',
      user_id: 'user-1',
      amount: '40000.0000',
      currency: 'MMK',
      source: 'Pocket Money',
      income_date: '2026-12-07',
      note: '',
      saved_amount: '20000.0000',
      spending_amount: '20000.0000',
      savings_source: 'extra',
      savings_goal_id: null,
      linked_savings_expense_id: 'exp-1',
      linked_budget_entry_id: 'budget-inc-1',
    };

    const createChain = createQueryChain({ data: incomeRow, error: null });
    const created = await createIncome(
      'user-1',
      {
        amount: 40000,
        currency: 'MMK',
        source: 'Pocket Money',
        income_date: '2026-12-07',
        saved_amount: 20000,
        spending_amount: 20000,
      },
      { from: vi.fn(() => createChain) }
    );
    expect(created.amount).toBe(40000);
    expect(created.saved_amount).toBe(20000);

    const updateChain = createQueryChain({
      data: { ...incomeRow, amount: '50000.0000' },
      error: null,
    });
    const updated = await updateIncome(
      'user-1',
      'inc-1',
      {
        amount: 50000,
        currency: 'MMK',
        source: 'Pocket Money',
        income_date: '2026-12-07',
        saved_amount: 20000,
        spending_amount: 20000,
      },
      { from: vi.fn(() => updateChain) }
    );
    expect(updated.amount).toBe(50000);

    const deleteChain = createQueryChain({ error: null });
    await deleteIncome('user-1', 'inc-1', { from: vi.fn(() => deleteChain) });
    expect(deleteChain.eq).toHaveBeenCalledWith('id', 'inc-1');
    expect(deleteChain.eq).toHaveBeenCalledWith('user_id', 'user-1');
  });

  it('clears all user data in FK-safe order and invokes delete-account Edge Function', async () => {
    const callOrder = [];
    const mockClient = {
      from: vi.fn((table) => {
        callOrder.push(table);
        return createQueryChain({ error: null });
      }),
      functions: {
        invoke: vi.fn(async () => ({ data: { success: true }, error: null })),
      },
    };

    await clearAllUserData('user-1', { includeSettings: false }, mockClient);
    expect(callOrder).toEqual([
      'gold_transactions',
      'incomes',
      'expenses',
      'savings_goals',
    ]);

    callOrder.length = 0;
    await clearAllUserData('user-1', { includeSettings: true }, mockClient);
    expect(callOrder).toEqual([
      'gold_transactions',
      'incomes',
      'expenses',
      'savings_goals',
      'user_settings',
    ]);

    const res = await deleteCurrentUserAccount(mockClient);
    expect(res).toEqual({ success: true });
    expect(mockClient.functions.invoke).toHaveBeenCalledWith('delete-account', {
      method: 'POST',
    });

    const missingFnClient = {
      functions: {
        invoke: vi.fn(async () => ({
          data: null,
          error: { name: 'FunctionsFetchError', message: 'Failed to send a request' },
        })),
      },
    };
    await expect(deleteCurrentUserAccount(missingFnClient)).rejects.toThrow(
      /delete-account/i
    );
  });

  it('requires both a missing-schema code and matching token in schema predicates', () => {
    expect(
      isMissingIncomeSchemaError({
        code: '42P01',
        message: 'relation "public.incomes" does not exist',
      })
    ).toBe(true);
    expect(
      isMissingIncomeSchemaError({
        code: 'PGRST205',
        message: "Could not find the table 'public.incomes' in the schema cache",
      })
    ).toBe(true);
    expect(
      isMissingIncomeSchemaError({
        code: '23503',
        message: 'insert or update on table "incomes" violates foreign key constraint',
      })
    ).toBe(false);
    expect(
      isMissingIncomeSchemaError({
        code: '42703',
        message: 'column "unrelated_col" does not exist',
      })
    ).toBe(false);

    expect(
      isMissingGoldSchemaError({
        code: 'PGRST204',
        message: "Could not find the 'gold_settings' column of 'user_settings' in the schema cache",
      })
    ).toBe(true);
    expect(
      isMissingGoldSchemaError({
        code: '42703',
        message: 'column user_settings.client_updated_at does not exist',
      })
    ).toBe(false);
    expect(
      isMissingGoldSchemaError({
        code: '42501',
        message: 'new row violates row-level security policy for table "gold_transactions"',
      })
    ).toBe(false);

    expect(
      isMissingSavingsSchemaError({
        code: '42703',
        message: 'column expenses.savings_source does not exist',
      })
    ).toBe(true);
    expect(
      isMissingSavingsSchemaError({
        code: '23503',
        message: 'insert or update on table "expenses" violates foreign key constraint "expenses_savings_goal_id_fkey"',
      })
    ).toBe(false);
    expect(
      isMissingSavingsSchemaError({
        code: '42703',
        message: 'column expenses.client_updated_at does not exist',
      })
    ).toBe(false);
  });

  it('preserves 23503, 23514, and 42501 Postgres error codes on incomes and gold_transactions', async () => {
    const incomePayload = {
      amount: 1000,
      currency: 'USD',
      source: 'Salary',
      income_date: '2026-12-10',
    };
    const goldPayload = {
      tx_type: 'buy',
      weight_yway: 16,
      purity: '16ပဲရည် (24K)',
      total_amount: 500000,
      making_fee: 0,
      currency: 'MMK',
      funding_source: 'gold_only',
      tx_date: '2026-12-10',
    };

    for (const [code, message] of [
      ['23503', 'insert or update on table "incomes" violates foreign key constraint "incomes_savings_goal_id_fkey"'],
      ['23514', 'new row for relation "incomes" violates check constraint "incomes_amount_check"'],
      ['42501', 'new row violates row-level security policy for table "incomes"'],
    ]) {
      const errObj = { code, message };
      const client = { from: vi.fn(() => createQueryChain({ data: null, error: errObj })) };
      await expect(createIncome('user-1', incomePayload, client)).rejects.toMatchObject({
        code,
        message,
      });
      await expect(updateIncome('user-1', 'inc-1', incomePayload, client)).rejects.toMatchObject({
        code,
        message,
      });
      await expect(deleteIncome('user-1', 'inc-1', client)).rejects.toMatchObject({
        code,
        message,
      });
    }

    for (const [code, message] of [
      ['23503', 'insert or update on table "gold_transactions" violates foreign key constraint "gold_transactions_linked_expense_id_fkey"'],
      ['23514', 'new row for relation "gold_transactions" violates check constraint "gold_transactions_weight_check"'],
      ['42501', 'new row violates row-level security policy for table "gold_transactions"'],
    ]) {
      const errObj = { code, message };
      const client = { from: vi.fn(() => createQueryChain({ data: null, error: errObj })) };
      await expect(createGoldTransaction('user-1', goldPayload, client)).rejects.toMatchObject({
        code,
        message,
      });
      await expect(
        updateGoldTransaction('user-1', 'gold-1', goldPayload, client)
      ).rejects.toMatchObject({
        code,
        message,
      });
      await expect(deleteGoldTransaction('user-1', 'gold-1', client)).rejects.toMatchObject({
        code,
        message,
      });
    }
  });

  it('surfaces non-schema errors in fetchers and clearAllUserData instead of swallowing them', async () => {
    const rlsIncomeErr = {
      code: '42501',
      message: 'permission denied for table incomes',
    };
    await expect(
      fetchIncomes('user-1', {
        from: vi.fn(() => createQueryChain({ data: null, error: rlsIncomeErr })),
      })
    ).rejects.toMatchObject(rlsIncomeErr);

    const rlsGoldErr = {
      code: '42501',
      message: 'permission denied for table gold_transactions',
    };
    await expect(
      fetchGoldTransactions('user-1', {
        from: vi.fn(() => createQueryChain({ data: null, error: rlsGoldErr })),
      })
    ).rejects.toMatchObject(rlsGoldErr);

    const rlsGoalsErr = {
      code: '42501',
      message: 'permission denied for table savings_goals',
    };
    await expect(
      fetchSavingsGoals('user-1', {
        from: vi.fn(() => createQueryChain({ data: null, error: rlsGoalsErr })),
      })
    ).rejects.toMatchObject(rlsGoalsErr);

    // clearAllUserData should still ignore genuinely missing optional tables (42P01)
    const missingTablesClient = {
      from: vi.fn((table) => {
        if (table === 'expenses') return createQueryChain({ error: null });
        return createQueryChain({
          error: { code: '42P01', message: `relation "public.${table}" does not exist` },
        });
      }),
    };
    await expect(
      clearAllUserData('user-1', { includeSettings: false }, missingTablesClient)
    ).resolves.toBeUndefined();

    // But clearAllUserData must throw on RLS / FK failures for any table
    for (const [failingTable, errObj] of [
      ['gold_transactions', { code: '42501', message: 'permission denied for table gold_transactions' }],
      ['incomes', { code: '42501', message: 'permission denied for table incomes' }],
      ['savings_goals', { code: '23503', message: 'update or delete on table "savings_goals" violates foreign key constraint' }],
    ]) {
      const failingClient = {
        from: vi.fn((table) =>
          createQueryChain({ error: table === failingTable ? errObj : null })
        ),
      };
      await expect(
        clearAllUserData('user-1', { includeSettings: false }, failingClient)
      ).rejects.toMatchObject(errObj);
    }
  });
});
