import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  enqueueOutboxOp,
  getCachedSnapshot,
  getOutboxOps,
  resetOfflineDbForTests,
  saveCachedSnapshot,
} from '../lib/offlineDb.js';
import {
  flushOutbox,
  mergeUserSettings,
  overlayPendingOpsOnSnapshot,
  syncAccount,
} from '../lib/syncEngine.js';
import { sortOutboxOpsForFlush } from '../lib/sync/outboxProcessor.js';

function createQueryChain(handlers = {}) {
  const state = {
    op: null,
    payload: null,
    filters: {},
  };
  const chain = {
    select: vi.fn(() => {
      if (!state.op) state.op = 'select';
      return chain;
    }),
    insert: vi.fn((rows) => {
      state.op = 'insert';
      state.payload = rows;
      return chain;
    }),
    update: vi.fn((patch) => {
      state.op = 'update';
      state.payload = patch;
      return chain;
    }),
    delete: vi.fn(() => {
      state.op = 'delete';
      return chain;
    }),
    upsert: vi.fn((row) => {
      state.op = 'upsert';
      state.payload = row;
      return chain;
    }),
    eq: vi.fn((col, val) => {
      state.filters[col] = val;
      return chain;
    }),
    order: vi.fn(() => chain),
    range: vi.fn(() => chain),
    single: vi.fn(async () => handlers.execute(state)),
    maybeSingle: vi.fn(async () => handlers.execute(state)),
    then: (resolve, reject) =>
      Promise.resolve(handlers.execute(state)).then(resolve, reject),
  };
  return chain;
}

describe('Offline outbox & multi-device conflict resolution', () => {
  beforeEach(async () => {
    await resetOfflineDbForTests();
    vi.restoreAllMocks();
    Object.defineProperty(globalThis.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
  });

  it('coalesces create+update, create+delete, update+update, and category_rename in outbox', async () => {
    await enqueueOutboxOp('u1', {
      entity: 'expense',
      action: 'create',
      recordId: 'exp-1',
      payload: {
        amount: 10,
        currency: 'USD',
        category: 'Cafe',
        expense_date: '2026-12-07',
        note: 'Latte',
      },
      clientUpdatedAt: '2026-12-07T10:00:00.000Z',
    });

    await enqueueOutboxOp('u1', {
      entity: 'expense',
      action: 'update',
      recordId: 'exp-1',
      payload: {
        amount: 12,
        currency: 'USD',
        category: 'Cafe',
        expense_date: '2026-12-07',
        note: 'Large Latte',
      },
      clientUpdatedAt: '2026-12-07T10:01:00.000Z',
    });

    await enqueueOutboxOp('u1', {
      entity: 'category_rename',
      action: 'rename',
      payload: { oldName: 'Cafe', newName: 'Coffee' },
    });

    let ops = await getOutboxOps('u1');
    expect(ops).toHaveLength(2);
    expect(ops[0].action).toBe('create');
    expect(ops[0].payload.amount).toBe(12);
    expect(ops[0].payload.category).toBe('Coffee');

    // Deleting an unsynced create cancels it completely
    await enqueueOutboxOp('u1', {
      entity: 'expense',
      action: 'delete',
      recordId: 'exp-1',
    });

    ops = await getOutboxOps('u1');
    expect(ops).toHaveLength(1);
    expect(ops[0].entity).toBe('category_rename');

    // Multiple updates on an existing server record preserve earliest baseUpdatedAt
    await enqueueOutboxOp('u1', {
      entity: 'expense',
      action: 'update',
      recordId: 'exp-server',
      payload: { note: 'First edit' },
      baseUpdatedAt: '2026-12-07T08:00:00.000Z',
      clientUpdatedAt: '2026-12-07T10:05:00.000Z',
    });
    await enqueueOutboxOp('u1', {
      entity: 'expense',
      action: 'update',
      recordId: 'exp-server',
      payload: { note: 'Second edit' },
      baseUpdatedAt: '2026-12-07T10:05:00.000Z',
      clientUpdatedAt: '2026-12-07T10:06:00.000Z',
    });

    ops = await getOutboxOps('u1');
    const serverEdit = ops.find((o) => o.recordId === 'exp-server');
    expect(serverEdit.baseUpdatedAt).toBe('2026-12-07T08:00:00.000Z');
    expect(serverEdit.payload.note).toBe('Second edit');
  });

  it('3-way merges user_settings across devices without losing categories or budget entries', () => {
    const baseSettings = {
      display_currency: 'USD',
      exchange_rates: { USD: 1, MMK: 4500, THB: 34.5, SGD: 1.34, TWD: 32.5 },
      monthly_savings_goal: 200,
      monthly_savings_goal_currency: 'USD',
      monthly_spending_budget: 500,
      monthly_spending_budget_currency: 'USD',
      spending_budget_config: { period_type: 'monthly', start_date: null, end_date: null },
      spending_budget_entries: [
        { id: 'b1', amount: 500, currency: 'USD', entry_date: '2026-12-01', note: 'Base' },
      ],
      custom_categories: [{ name: 'Gym', color: '#10b981', icon: 'Heart' }],
      updated_at: '2026-12-07T08:00:00.000Z',
    };

    // Device A offline: adds "Coffee" category & budget entry b2, switches currency to SGD
    const localSettings = {
      ...baseSettings,
      display_currency: 'SGD',
      spending_budget_entries: [
        ...baseSettings.spending_budget_entries,
        { id: 'b2', amount: 50, currency: 'USD', entry_date: '2026-12-05', note: 'Device A top-up' },
      ],
      custom_categories: [
        ...baseSettings.custom_categories,
        { name: 'Coffee', color: '#f59e0b', icon: 'Coffee' },
      ],
      updated_at: '2026-12-07T09:00:00.000Z',
    };

    // Device B online earlier: adds "Books" category & budget entry b3, changes monthly goal to 400
    const remoteSettings = {
      ...baseSettings,
      monthly_savings_goal: 400,
      spending_budget_entries: [
        ...baseSettings.spending_budget_entries,
        { id: 'b3', amount: 100, currency: 'USD', entry_date: '2026-12-06', note: 'Device B top-up' },
      ],
      custom_categories: [
        ...baseSettings.custom_categories,
        { name: 'Books', color: '#6366f1', icon: 'BookOpen' },
      ],
      updated_at: '2026-12-07T10:00:00.000Z',
    };

    const { merged, conflicts } = mergeUserSettings({
      baseSettings,
      localSettings,
      remoteSettings,
      changedKeys: ['display_currency', 'custom_categories', 'spending_budget_entries'],
      clientUpdatedAt: '2026-12-07T09:00:00.000Z',
    });

    expect(conflicts).toHaveLength(0);
    expect(merged.display_currency).toBe('SGD');
    expect(merged.monthly_savings_goal).toBe(400);
    expect(merged.custom_categories.map((c) => c.name)).toEqual([
      'Gym',
      'Books',
      'Coffee',
    ]);
    expect(merged.spending_budget_entries.map((e) => e.id)).toEqual([
      'b1',
      'b3',
      'b2',
    ]);
  });

  it('merges spending_budget_config.history arrays across devices without losing archived cycles', () => {
    const baseSettings = {
      display_currency: 'MMK',
      exchange_rates: { USD: 1, MMK: 4500, THB: 34.5, SGD: 1.34, TWD: 32.5 },
      monthly_savings_goal: 0,
      monthly_savings_goal_currency: 'MMK',
      monthly_spending_budget: 100000,
      monthly_spending_budget_currency: 'MMK',
      spending_budget_config: {
        period_type: 'ongoing',
        start_date: '2026-12-01',
        end_date: null,
        history: [
          {
            id: 'cycle-0',
            period_type: 'ongoing',
            start_date: '2026-11-20',
            end_date: '2026-11-30',
            closed_reason: 'used_up',
          },
        ],
      },
      spending_budget_entries: [],
      custom_categories: [],
      updated_at: '2026-12-07T08:00:00.000Z',
    };

    const localSettings = {
      ...baseSettings,
      spending_budget_config: {
        ...baseSettings.spending_budget_config,
        history: [
          ...baseSettings.spending_budget_config.history,
          {
            id: 'cycle-local',
            period_type: 'ongoing',
            start_date: '2026-12-01',
            end_date: '2026-12-05',
            closed_reason: 'manual',
          },
        ],
      },
    };

    const remoteSettings = {
      ...baseSettings,
      spending_budget_config: {
        ...baseSettings.spending_budget_config,
        history: [
          ...baseSettings.spending_budget_config.history,
          {
            id: 'cycle-remote',
            period_type: 'ongoing',
            start_date: '2026-12-06',
            end_date: '2026-12-10',
            closed_reason: 'used_up',
          },
        ],
      },
      updated_at: '2026-12-10T10:00:00.000Z',
    };

    const { merged } = mergeUserSettings({
      baseSettings,
      localSettings,
      remoteSettings,
      changedKeys: ['spending_budget_config'],
      clientUpdatedAt: '2026-12-11T09:00:00.000Z',
    });

    expect(merged.spending_budget_config.history.map((c) => c.id)).toEqual([
      'cycle-0',
      'cycle-remote',
      'cycle-local',
    ]);
  });

  it('resolves edit-vs-edit multi-device conflicts using Last-Write-Wins', async () => {
    // Case 1: Remote is newer -> remote wins, update is skipped
    await enqueueOutboxOp('u1', {
      entity: 'expense',
      action: 'update',
      recordId: 'exp-conflict',
      payload: {
        amount: 25,
        currency: 'USD',
        category: 'Food',
        expense_date: '2026-12-07',
        note: 'Older offline edit',
      },
      baseUpdatedAt: '2026-12-07T08:00:00.000Z',
      clientUpdatedAt: '2026-12-07T09:00:00.000Z',
    });

    const updateSpy = vi.fn();
    const mockClientRemoteWins = {
      from: vi.fn(() =>
        createQueryChain({
          execute: (state) => {
            if (state.op === 'select') {
              return {
                data: {
                  id: 'exp-conflict',
                  user_id: 'u1',
                  amount: '30',
                  currency: 'USD',
                  category: 'Food',
                  expense_date: '2026-12-07',
                  note: 'Newer laptop edit',
                  savings_goal_id: null,
                  savings_type: 'deposit',
                  savings_source: 'monthly',
                  updated_at: '2026-12-07T10:00:00.000Z',
                },
                error: null,
              };
            }
            if (state.op === 'update') {
              updateSpy(state.payload);
              return {
                data: {
                  id: state.filters.id || 'exp-conflict-2',
                  user_id: 'u1',
                  ...state.payload,
                  updated_at: '2026-12-07T11:00:00.000Z',
                },
                error: null,
              };
            }
            return { data: null, error: null };
          },
        })
      ),
    };

    const res1 = await flushOutbox('u1', mockClientRemoteWins);
    expect(res1.status).toBe('synced');
    expect(res1.conflicts).toEqual([
      { entity: 'expense', recordId: 'exp-conflict', resolution: 'remote_wins' },
    ]);
    expect(updateSpy).not.toHaveBeenCalled();

    // Case 2: Local is newer -> local wins, pushes update
    await enqueueOutboxOp('u1', {
      entity: 'expense',
      action: 'update',
      recordId: 'exp-conflict-2',
      payload: {
        amount: 45,
        currency: 'USD',
        category: 'Food',
        expense_date: '2026-12-07',
        note: 'Newer phone edit',
      },
      baseUpdatedAt: '2026-12-07T08:00:00.000Z',
      clientUpdatedAt: '2026-12-07T11:00:00.000Z',
    });

    const res2 = await flushOutbox('u1', mockClientRemoteWins);
    expect(res2.status).toBe('synced');
    expect(res2.conflicts).toEqual([
      { entity: 'expense', recordId: 'exp-conflict-2', resolution: 'local_wins' },
    ]);
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 45, note: 'Newer phone edit' })
    );
  });

  it('applies Last-Edit-Wins via client_updated_at even when earlier-editing device syncs first', async () => {
    // Device A edited offline at 09:00 and came online first at 10:00 (server updated_at = 10:00, client_updated_at = 09:00).
    // Device B edited offline at 09:30 (truly LAST edit) and came online second at 10:05.
    await enqueueOutboxOp('u1', {
      entity: 'expense',
      action: 'update',
      recordId: 'exp-true-lww',
      payload: {
        amount: 99,
        currency: 'USD',
        category: 'Food',
        expense_date: '2026-12-07',
        note: 'Device B edited later at 09:30',
      },
      baseUpdatedAt: '2026-12-07T08:00:00.000Z',
      clientUpdatedAt: '2026-12-07T09:30:00.000Z',
    });

    const updateSpy = vi.fn();
    const mockClient = {
      from: vi.fn(() =>
        createQueryChain({
          execute: (state) => {
            if (state.op === 'select') {
              return {
                data: {
                  id: 'exp-true-lww',
                  user_id: 'u1',
                  amount: '50',
                  currency: 'USD',
                  category: 'Food',
                  expense_date: '2026-12-07',
                  note: 'Device A edited at 09:00 but synced at 10:00',
                  savings_goal_id: null,
                  savings_type: 'deposit',
                  savings_source: 'monthly',
                  client_updated_at: '2026-12-07T09:00:00.000Z',
                  updated_at: '2026-12-07T10:00:00.000Z',
                },
                error: null,
              };
            }
            if (state.op === 'update') {
              updateSpy(state.payload);
              return {
                data: {
                  id: 'exp-true-lww',
                  user_id: 'u1',
                  ...state.payload,
                  updated_at: '2026-12-07T10:05:00.000Z',
                },
                error: null,
              };
            }
            return { data: null, error: null };
          },
        })
      ),
    };

    const res = await flushOutbox('u1', mockClient);
    expect(res.status).toBe('synced');
    expect(res.conflicts).toEqual([
      { entity: 'expense', recordId: 'exp-true-lww', resolution: 'local_wins' },
    ]);
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 99,
        note: 'Device B edited later at 09:30',
        client_updated_at: '2026-12-07T09:30:00.000Z',
      })
    );
  });

  it('restores an offline-edited item if another device deleted it while offline', async () => {
    await enqueueOutboxOp('u1', {
      entity: 'expense',
      action: 'update',
      recordId: 'exp-deleted-remotely',
      payload: {
        amount: 19,
        currency: 'USD',
        category: 'Transport',
        expense_date: '2026-12-07',
        note: 'Restored ride',
      },
      baseUpdatedAt: '2026-12-07T08:00:00.000Z',
      clientUpdatedAt: '2026-12-07T09:30:00.000Z',
    });

    const insertSpy = vi.fn();
    const mockClient = {
      from: vi.fn(() =>
        createQueryChain({
          execute: (state) => {
            if (state.op === 'select') {
              return { data: null, error: null };
            }
            if (state.op === 'insert') {
              insertSpy(state.payload);
              return {
                data: {
                  ...state.payload[0],
                  created_at: '2026-12-07T09:30:00.000Z',
                  updated_at: '2026-12-07T09:30:00.000Z',
                },
                error: null,
              };
            }
            return { data: null, error: null };
          },
        })
      ),
    };

    const res = await flushOutbox('u1', mockClient);
    expect(res.status).toBe('synced');
    expect(res.conflicts).toEqual([
      {
        entity: 'expense',
        recordId: 'exp-deleted-remotely',
        resolution: 'local_restored_after_remote_delete',
      },
    ]);
    expect(insertSpy).toHaveBeenCalledWith([
      expect.objectContaining({
        id: 'exp-deleted-remotely',
        user_id: 'u1',
        amount: 19,
      }),
    ]);
  });

  it('keeps offline changes overlaid when offline and syncs cleanly when back online', async () => {
    await saveCachedSnapshot('u1', {
      email: 'user@example.com',
      expenses: [
        {
          id: 'exp-existing',
          user_id: 'u1',
          amount: 10,
          currency: 'USD',
          category: 'Food',
          expense_date: '2026-12-06',
          note: 'Lunch',
          savings_goal_id: null,
          savings_type: 'deposit',
          savings_source: 'monthly',
          created_at: '2026-12-06T12:00:00.000Z',
          updated_at: '2026-12-06T12:00:00.000Z',
        },
      ],
      incomes: [],
      savingsGoals: [],
      settings: null,
    });

    await enqueueOutboxOp('u1', {
      entity: 'expense',
      action: 'create',
      recordId: 'exp-offline-1',
      payload: {
        amount: 15,
        currency: 'USD',
        category: 'Shopping',
        expense_date: '2026-12-07',
        note: 'Offline item',
        savings_goal_id: null,
        savings_type: 'deposit',
        savings_source: 'monthly',
      },
      clientUpdatedAt: '2026-12-07T10:00:00.000Z',
    });

    Object.defineProperty(globalThis.navigator, 'onLine', {
      configurable: true,
      value: false,
    });

    const offlineSync = await syncAccount('u1', { email: 'user@example.com' });
    expect(offlineSync.status).toBe('offline');
    expect(offlineSync.pendingCount).toBe(1);
    expect(offlineSync.snapshot.expenses.map((e) => e.id)).toEqual([
      'exp-offline-1',
      'exp-existing',
    ]);

    // Also verify overlay helper preserves pending deletes
    const overlaidDelete = overlayPendingOpsOnSnapshot(offlineSync.snapshot, [
      { entity: 'expense', action: 'delete', recordId: 'exp-existing' },
    ]);
    expect(overlaidDelete.expenses.map((e) => e.id)).toEqual(['exp-offline-1']);

    // Now come back online and sync
    Object.defineProperty(globalThis.navigator, 'onLine', {
      configurable: true,
      value: true,
    });

    const serverExpenses = [
      {
        id: 'exp-existing',
        user_id: 'u1',
        amount: '10',
        currency: 'USD',
        category: 'Food',
        expense_date: '2026-12-06',
        note: 'Lunch',
        savings_goal_id: null,
        savings_type: 'deposit',
        savings_source: 'monthly',
        created_at: '2026-12-06T12:00:00.000Z',
        updated_at: '2026-12-06T12:00:00.000Z',
      },
    ];

    const mockOnlineClient = {
      from: vi.fn((table) =>
        createQueryChain({
          execute: (state) => {
            if (table === 'expenses' && state.op === 'insert') {
              const row = {
                ...state.payload[0],
                created_at: '2026-12-07T10:00:00.000Z',
                updated_at: '2026-12-07T10:00:00.000Z',
              };
              serverExpenses.unshift(row);
              return { data: row, error: null };
            }
            if (table === 'expenses' && state.op === 'select') {
              return { data: serverExpenses, error: null };
            }
            if (table === 'user_settings') {
              return {
                data: {
                  user_id: 'u1',
                  display_currency: 'USD',
                  exchange_rates: { USD: 1, MMK: 4500, THB: 34.5, SGD: 1.34, TWD: 32.5 },
                  monthly_savings_goal: 0,
                  monthly_savings_goal_currency: 'USD',
                  monthly_spending_budget: 0,
                  monthly_spending_budget_currency: 'USD',
                  spending_budget_config: {
                    period_type: 'monthly',
                    start_date: null,
                    end_date: null,
                  },
                  spending_budget_entries: [],
                  custom_categories: [],
                  updated_at: '2026-12-07T10:00:00.000Z',
                },
                error: null,
              };
            }
            return { data: [], error: null };
          },
        })
      ),
    };

    const onlineSync = await syncAccount('u1', {
      email: 'user@example.com',
      client: mockOnlineClient,
    });
    expect(onlineSync.status).toBe('synced');
    expect(onlineSync.pendingCount).toBe(0);
    expect(onlineSync.snapshot.expenses.map((e) => e.id)).toEqual([
      'exp-offline-1',
      'exp-existing',
    ]);
    const cached = await getCachedSnapshot('u1');
    expect(cached.expenses).toHaveLength(2);
    expect(await getOutboxOps('u1')).toHaveLength(0);
  });

  it('flags missingClientTimestamp when Supabase does not have client_updated_at yet', async () => {
    const mockLegacyClient = {
      from: vi.fn((table) =>
        createQueryChain({
          execute: (state) => {
            if (table === 'expenses' && state.op === 'select') {
              // First call selects client_updated_at -> simulate missing column
              if (!mockLegacyClient._didFailOnce) {
                mockLegacyClient._didFailOnce = true;
                return {
                  data: null,
                  error: {
                    code: '42703',
                    message: 'column expenses.client_updated_at does not exist',
                  },
                };
              }
              return { data: [], error: null };
            }
            if (table === 'user_settings') {
              return {
                data: {
                  user_id: 'u1',
                  display_currency: 'USD',
                  exchange_rates: { USD: 1, MMK: 4500, THB: 34.5, SGD: 1.34, TWD: 32.5 },
                  monthly_savings_goal: 0,
                  monthly_savings_goal_currency: 'USD',
                  monthly_spending_budget: 0,
                  monthly_spending_budget_currency: 'USD',
                  spending_budget_config: {
                    period_type: 'monthly',
                    start_date: null,
                    end_date: null,
                  },
                  spending_budget_entries: [],
                  custom_categories: [],
                  updated_at: '2026-12-07T10:00:00.000Z',
                },
                error: null,
              };
            }
            return { data: [], error: null };
          },
        })
      ),
    };

    const res = await syncAccount('u1', {
      email: 'user@example.com',
      client: mockLegacyClient,
    });
    expect(res.status).toBe('synced');
    expect(res.snapshot.schemaNeedsUpdate).toBe(true);
    expect(res.snapshot.missingClientTimestamp).toBe(true);
  });

  it('queues gold_transaction offline and flushes to Supabase on reconnect', async () => {
    await saveCachedSnapshot('u1', {
      userId: 'u1',
      email: 'user@example.com',
      expenses: [],
      incomes: [],
      savingsGoals: [],
      goldTransactions: [],
      settings: {
        display_currency: 'MMK',
        exchange_rates: { USD: 1, MMK: 4500, THB: 34.5, SGD: 1.34, TWD: 32.5 },
        monthly_savings_goal: 0,
        monthly_savings_goal_currency: 'MMK',
        monthly_spending_budget: 0,
        monthly_spending_budget_currency: 'MMK',
        spending_budget_config: { period_type: 'monthly', start_date: null, end_date: null },
        spending_budget_entries: [],
        custom_categories: [],
        gold_settings: { target_yway: 128, prices_by_purity: {} },
      },
    });

    await enqueueOutboxOp('u1', {
      entity: 'gold_transaction',
      action: 'create',
      recordId: 'gold-off-1',
      payload: {
        tx_type: 'buy',
        weight_yway: 32,
        purity: '16ပဲရည် (24K)',
        total_amount: 1450000,
        making_fee: 0,
        currency: 'MMK',
        funding_source: 'gold_only',
        savings_goal_id: null,
        linked_expense_id: null,
        linked_income_id: null,
        tx_date: '2026-12-12',
        note: 'Offline gold buy',
      },
      clientUpdatedAt: '2026-12-12T10:00:00.000Z',
    });

    Object.defineProperty(globalThis.navigator, 'onLine', {
      configurable: true,
      value: false,
    });
    const offlineRes = await syncAccount('u1', { email: 'user@example.com' });
    expect(offlineRes.status).toBe('offline');
    expect(offlineRes.snapshot.goldTransactions).toHaveLength(1);

    Object.defineProperty(globalThis.navigator, 'onLine', {
      configurable: true,
      value: true,
    });

    const serverGold = [];
    const mockOnlineClient = {
      from: vi.fn((table) =>
        createQueryChain({
          execute: (state) => {
            if (table === 'gold_transactions' && state.op === 'insert') {
              const row = {
                ...state.payload[0],
                created_at: '2026-12-12T10:00:00.000Z',
                updated_at: '2026-12-12T10:00:00.000Z',
              };
              serverGold.unshift(row);
              return { data: row, error: null };
            }
            if (table === 'gold_transactions' && state.op === 'select') {
              return { data: serverGold, error: null };
            }
            if (table === 'user_settings') {
              return {
                data: {
                  user_id: 'u1',
                  display_currency: 'MMK',
                  exchange_rates: { USD: 1, MMK: 4500, THB: 34.5, SGD: 1.34, TWD: 32.5 },
                  monthly_savings_goal: 0,
                  monthly_savings_goal_currency: 'MMK',
                  monthly_spending_budget: 0,
                  monthly_spending_budget_currency: 'MMK',
                  spending_budget_config: { period_type: 'monthly', start_date: null, end_date: null },
                  spending_budget_entries: [],
                  custom_categories: [],
                  gold_settings: { target_yway: 128, prices_by_purity: {} },
                  updated_at: '2026-12-12T10:00:00.000Z',
                },
                error: null,
              };
            }
            return { data: [], error: null };
          },
        })
      ),
    };

    const onlineRes = await syncAccount('u1', {
      email: 'user@example.com',
      client: mockOnlineClient,
    });
    expect(onlineRes.status).toBe('synced');
    expect(onlineRes.pendingCount).toBe(0);
    expect(onlineRes.snapshot.goldTransactions).toHaveLength(1);
    expect(onlineRes.snapshot.goldTransactions[0].weight_yway).toBe(32);
  });

  it('recovers from 23503 FK errors on income and gold_transaction ops by clearing stale references', async () => {
    await enqueueOutboxOp('u1', {
      entity: 'income',
      action: 'create',
      recordId: 'inc-fk-1',
      payload: {
        amount: 50000,
        currency: 'MMK',
        source: 'Salary',
        income_date: '2026-12-12',
        note: 'With deleted goal',
        saved_amount: 20000,
        spending_amount: 30000,
        savings_source: 'extra',
        savings_goal_id: 'deleted-goal-1',
        linked_savings_expense_id: 'deleted-exp-1',
        linked_budget_entry_id: 'budget-inc-fk-1',
      },
      clientUpdatedAt: '2026-12-12T10:00:00.000Z',
    });

    await enqueueOutboxOp('u1', {
      entity: 'gold_transaction',
      action: 'create',
      recordId: 'gold-fk-1',
      payload: {
        tx_type: 'buy',
        weight_yway: 16,
        purity: '16ပဲရည် (24K)',
        total_amount: 725000,
        making_fee: 0,
        currency: 'MMK',
        funding_source: 'savings',
        savings_goal_id: 'deleted-goal-1',
        linked_expense_id: 'deleted-exp-1',
        linked_income_id: 'deleted-inc-1',
        tx_date: '2026-12-12',
        note: 'With deleted links',
      },
      clientUpdatedAt: '2026-12-12T10:01:00.000Z',
    });

    await enqueueOutboxOp('u1', {
      entity: 'gold_transaction',
      action: 'update',
      recordId: 'gold-fk-2',
      payload: {
        tx_type: 'sell',
        weight_yway: 8,
        purity: '16ပဲရည် (24K)',
        total_amount: 360000,
        making_fee: 0,
        currency: 'MMK',
        funding_source: 'gold_only',
        savings_goal_id: 'deleted-goal-2',
        linked_expense_id: 'deleted-exp-2',
        linked_income_id: 'deleted-inc-2',
        tx_date: '2026-12-12',
        note: 'Update with deleted links',
      },
      clientUpdatedAt: '2026-12-12T10:02:00.000Z',
    });

    const incomeInserts = [];
    const goldInserts = [];
    const goldUpdates = [];

    const mockFkClient = {
      from: vi.fn((table) =>
        createQueryChain({
          execute: (state) => {
            if (table === 'incomes' && state.op === 'insert') {
              const row = state.payload[0];
              incomeInserts.push(row);
              if (row.savings_goal_id || row.linked_savings_expense_id) {
                return {
                  data: null,
                  error: {
                    code: '23503',
                    message:
                      'insert or update on table "incomes" violates foreign key constraint "incomes_savings_goal_id_fkey"',
                  },
                };
              }
              return {
                data: {
                  ...row,
                  created_at: '2026-12-12T10:00:00.000Z',
                  updated_at: '2026-12-12T10:00:00.000Z',
                },
                error: null,
              };
            }
            if (table === 'gold_transactions' && state.op === 'insert') {
              const row = state.payload[0];
              goldInserts.push(row);
              if (
                row.savings_goal_id ||
                row.linked_expense_id ||
                row.linked_income_id
              ) {
                return {
                  data: null,
                  error: {
                    code: '23503',
                    message:
                      'insert or update on table "gold_transactions" violates foreign key constraint "gold_transactions_linked_expense_id_fkey"',
                  },
                };
              }
              return {
                data: {
                  ...row,
                  created_at: '2026-12-12T10:01:00.000Z',
                  updated_at: '2026-12-12T10:01:00.000Z',
                },
                error: null,
              };
            }
            if (table === 'gold_transactions' && state.op === 'update') {
              goldUpdates.push(state.payload);
              if (
                state.payload.savings_goal_id ||
                state.payload.linked_expense_id ||
                state.payload.linked_income_id
              ) {
                return {
                  data: null,
                  error: {
                    code: '23503',
                    message:
                      'insert or update on table "gold_transactions" violates foreign key constraint "gold_transactions_linked_income_id_fkey"',
                  },
                };
              }
              return {
                data: {
                  id: state.filters.id,
                  user_id: 'u1',
                  ...state.payload,
                  created_at: '2026-12-12T10:02:00.000Z',
                  updated_at: '2026-12-12T10:02:00.000Z',
                },
                error: null,
              };
            }
            return { data: null, error: null };
          },
        })
      ),
    };

    const res = await flushOutbox('u1', mockFkClient);
    expect(res.status).toBe('synced');
    expect(res.flushedCount).toBe(3);
    expect(res.remainingCount).toBe(0);
    expect(res.conflicts).toEqual([
      {
        entity: 'foreign_key',
        recordId: 'inc-fk-1',
        resolution: 'cleared_deleted_reference',
      },
      {
        entity: 'foreign_key',
        recordId: 'gold-fk-1',
        resolution: 'cleared_deleted_reference',
      },
      {
        entity: 'gold_transaction',
        recordId: 'gold-fk-2',
        resolution: 'cleared_deleted_reference',
      },
    ]);

    expect(incomeInserts).toHaveLength(2);
    expect(incomeInserts[1].savings_goal_id).toBeNull();
    expect(incomeInserts[1].linked_savings_expense_id).toBeNull();

    expect(goldInserts).toHaveLength(2);
    expect(goldInserts[1].savings_goal_id).toBeNull();
    expect(goldInserts[1].linked_expense_id).toBeNull();
    expect(goldInserts[1].linked_income_id).toBeNull();

    expect(goldUpdates).toHaveLength(2);
    expect(goldUpdates[1].savings_goal_id).toBeNull();
    expect(goldUpdates[1].linked_expense_id).toBeNull();
    expect(goldUpdates[1].linked_income_id).toBeNull();
  });

  it('serializes concurrent enqueueOutboxOp calls per userId without clobbering coalescing', async () => {
    await Promise.all([
      enqueueOutboxOp('u1', {
        entity: 'expense',
        action: 'create',
        recordId: 'exp-concurrent',
        payload: {
          amount: 10,
          currency: 'USD',
          category: 'Food',
          expense_date: '2026-12-12',
          note: 'First',
        },
        clientUpdatedAt: '2026-12-12T10:00:00.000Z',
      }),
      enqueueOutboxOp('u1', {
        entity: 'expense',
        action: 'update',
        recordId: 'exp-concurrent',
        payload: { amount: 20, note: 'Second' },
        clientUpdatedAt: '2026-12-12T10:00:01.000Z',
      }),
      enqueueOutboxOp('u1', {
        entity: 'expense',
        action: 'update',
        recordId: 'exp-concurrent',
        payload: { amount: 30, note: 'Third' },
        clientUpdatedAt: '2026-12-12T10:00:02.000Z',
      }),
    ]);

    const ops = await getOutboxOps('u1');
    expect(ops).toHaveLength(1);
    expect(ops[0].action).toBe('create');
    expect(ops[0].payload.amount).toBe(30);
    expect(ops[0].payload.note).toBe('Third');
    expect(ops[0].revision).toBe(3);
  });

  it('does not lose an edit or delete enqueued while flushOutbox is awaiting a slow Supabase create', async () => {
    // 1. Edit enqueued mid-flight during slow create
    await enqueueOutboxOp('u1', {
      entity: 'expense',
      action: 'create',
      recordId: 'exp-race-edit',
      payload: {
        amount: 15,
        currency: 'USD',
        category: 'Food',
        expense_date: '2026-12-12',
        note: 'Initial offline',
      },
      clientUpdatedAt: '2026-12-12T10:00:00.000Z',
    });

    let resolveSlowInsert;
    let insertStartedResolve;
    const insertStarted = new Promise((r) => {
      insertStartedResolve = r;
    });
    const serverRows = new Map();

    const mockEditClient = {
      from: vi.fn(() =>
        createQueryChain({
          execute: async (state) => {
            if (state.op === 'insert') {
              insertStartedResolve();
              await new Promise((r) => {
                resolveSlowInsert = r;
              });
              const row = {
                ...state.payload[0],
                created_at: '2026-12-12T10:00:00.000Z',
                updated_at: '2026-12-12T10:00:00.000Z',
              };
              serverRows.set(row.id, row);
              return { data: row, error: null };
            }
            if (state.op === 'update') {
              const existing = serverRows.get(state.filters.id) || {};
              const updated = {
                ...existing,
                ...state.payload,
                id: state.filters.id,
                user_id: 'u1',
                updated_at: '2026-12-12T10:01:00.000Z',
              };
              serverRows.set(updated.id, updated);
              return { data: updated, error: null };
            }
            return { data: null, error: null };
          },
        })
      ),
    };

    const flushPromise = flushOutbox('u1', mockEditClient);
    await insertStarted;

    // Enqueue edit while the create request is still awaiting Supabase
    await enqueueOutboxOp('u1', {
      entity: 'expense',
      action: 'update',
      recordId: 'exp-race-edit',
      payload: {
        amount: 42,
        currency: 'USD',
        category: 'Food',
        expense_date: '2026-12-12',
        note: 'Edited mid-flight',
      },
      clientUpdatedAt: '2026-12-12T10:01:00.000Z',
    });

    // Both the in-flight create and the new update must exist separately
    expect(await getOutboxOps('u1')).toHaveLength(2);

    resolveSlowInsert();
    const editFlushRes = await flushPromise;

    expect(editFlushRes.status).toBe('synced');
    expect(editFlushRes.flushedCount).toBe(2);
    expect(editFlushRes.remainingCount).toBe(0);
    expect(await getOutboxOps('u1')).toHaveLength(0);
    expect(serverRows.get('exp-race-edit')).toMatchObject({
      amount: 42,
      note: 'Edited mid-flight',
    });

    // 2. Delete enqueued mid-flight during slow create
    await enqueueOutboxOp('u1', {
      entity: 'expense',
      action: 'create',
      recordId: 'exp-race-delete',
      payload: {
        amount: 99,
        currency: 'USD',
        category: 'Shopping',
        expense_date: '2026-12-12',
        note: 'Delete me mid-flight',
      },
      clientUpdatedAt: '2026-12-12T10:02:00.000Z',
    });

    let resolveSlowDelInsert;
    let delInsertStartedResolve;
    const delInsertStarted = new Promise((r) => {
      delInsertStartedResolve = r;
    });
    const deleteServerRows = new Map();

    const mockDeleteClient = {
      from: vi.fn(() =>
        createQueryChain({
          execute: async (state) => {
            if (state.op === 'insert') {
              delInsertStartedResolve();
              await new Promise((r) => {
                resolveSlowDelInsert = r;
              });
              const row = {
                ...state.payload[0],
                created_at: '2026-12-12T10:02:00.000Z',
                updated_at: '2026-12-12T10:02:00.000Z',
              };
              deleteServerRows.set(row.id, row);
              return { data: row, error: null };
            }
            if (state.op === 'delete') {
              deleteServerRows.delete(state.filters.id);
              return { data: null, error: null };
            }
            return { data: null, error: null };
          },
        })
      ),
    };

    const delFlushPromise = flushOutbox('u1', mockDeleteClient);
    await delInsertStarted;

    await enqueueOutboxOp('u1', {
      entity: 'expense',
      action: 'delete',
      recordId: 'exp-race-delete',
      clientUpdatedAt: '2026-12-12T10:03:00.000Z',
    });

    expect(await getOutboxOps('u1')).toHaveLength(2);

    resolveSlowDelInsert();
    const delFlushRes = await delFlushPromise;

    expect(delFlushRes.status).toBe('synced');
    expect(delFlushRes.flushedCount).toBe(2);
    expect(delFlushRes.remainingCount).toBe(0);
    expect(await getOutboxOps('u1')).toHaveLength(0);
    expect(deleteServerRows.has('exp-race-delete')).toBe(false);
  });

  it('does not drop a newer user_settings upsert enqueued while flushOutbox is awaiting a slow save', async () => {
    const baseSettings = {
      display_currency: 'USD',
      exchange_rates: { USD: 1, MMK: 4500, THB: 34.5, SGD: 1.34, TWD: 32.5 },
      monthly_savings_goal: 0,
      monthly_savings_goal_currency: 'USD',
      monthly_spending_budget: 0,
      monthly_spending_budget_currency: 'USD',
      spending_budget_config: { period_type: 'monthly', start_date: null, end_date: null },
      spending_budget_entries: [],
      custom_categories: [],
      gold_settings: { target_yway: 128, prices_by_purity: {} },
      updated_at: '2026-12-12T09:00:00.000Z',
    };

    await enqueueOutboxOp('u1', {
      entity: 'user_settings',
      action: 'upsert',
      payload: {
        ...baseSettings,
        display_currency: 'SGD',
        updated_at: '2026-12-12T10:00:00.000Z',
      },
      baseData: baseSettings,
      changedKeys: ['display_currency'],
      clientUpdatedAt: '2026-12-12T10:00:00.000Z',
    });

    let remoteSettings = { ...baseSettings };
    let upsertCount = 0;
    let firstUpsertStartedResolve;
    const firstUpsertStarted = new Promise((r) => {
      firstUpsertStartedResolve = r;
    });
    let resolveFirstUpsert;

    const mockSettingsClient = {
      from: vi.fn(() =>
        createQueryChain({
          execute: async (state) => {
            if (state.op === 'select') {
              return { data: remoteSettings, error: null };
            }
            if (state.op === 'upsert') {
              upsertCount += 1;
              if (upsertCount === 1) {
                firstUpsertStartedResolve();
                await new Promise((r) => {
                  resolveFirstUpsert = r;
                });
              }
              remoteSettings = {
                ...state.payload,
                updated_at:
                  upsertCount === 1
                    ? '2026-12-12T10:00:05.000Z'
                    : '2026-12-12T10:05:05.000Z',
              };
              return { data: remoteSettings, error: null };
            }
            return { data: null, error: null };
          },
        })
      ),
    };

    const flushPromise = flushOutbox('u1', mockSettingsClient);
    await firstUpsertStarted;

    // Enqueue newer settings change while the first upsert is still in flight
    await enqueueOutboxOp('u1', {
      entity: 'user_settings',
      action: 'upsert',
      payload: {
        ...baseSettings,
        display_currency: 'MMK',
        updated_at: '2026-12-12T10:05:00.000Z',
      },
      baseData: baseSettings,
      changedKeys: ['display_currency'],
      clientUpdatedAt: '2026-12-12T10:05:00.000Z',
    });

    expect(await getOutboxOps('u1')).toHaveLength(2);

    resolveFirstUpsert();
    const res = await flushPromise;

    expect(res.status).toBe('synced');
    expect(res.flushedCount).toBe(2);
    expect(res.remainingCount).toBe(0);
    expect(upsertCount).toBe(2);
    expect(res.updatedSettings.display_currency).toBe('MMK');
    expect(remoteSettings.display_currency).toBe('MMK');
    expect(await getOutboxOps('u1')).toHaveLength(0);
  });

  it('orders parent creates before child creates when an offline income is edited to link a new expense', async () => {
    // 1. User creates an income offline WITHOUT a savings split (gets earlier seq)
    await enqueueOutboxOp('u1', {
      entity: 'income',
      action: 'create',
      recordId: 'inc-offline-link',
      payload: {
        amount: 60000,
        currency: 'MMK',
        source: 'Pocket Money',
        income_date: '2026-12-24',
        note: 'Initial offline income',
        saved_amount: 0,
        spending_amount: 0,
        savings_source: 'extra',
        savings_goal_id: null,
        linked_savings_expense_id: null,
        linked_budget_entry_id: null,
      },
      clientUpdatedAt: '2026-12-24T09:23:40.000Z',
    });

    // 2. Later offline, user edits that income to add a 60k savings split:
    //    new expense create gets a LATER seq, then income update coalesces into the OLD income create
    await enqueueOutboxOp('u1', {
      entity: 'expense',
      action: 'create',
      recordId: 'exp-linked-sav',
      payload: {
        amount: 60000,
        currency: 'MMK',
        category: 'Savings',
        expense_date: '2026-12-24',
        note: 'Pocket Money: Initial offline income',
        savings_type: 'deposit',
        savings_source: 'extra',
        savings_goal_id: null,
      },
      clientUpdatedAt: '2026-12-24T09:26:24.000Z',
    });
    await enqueueOutboxOp('u1', {
      entity: 'income',
      action: 'update',
      recordId: 'inc-offline-link',
      payload: {
        amount: 60000,
        currency: 'MMK',
        source: 'Pocket Money',
        income_date: '2026-12-24',
        note: 'Initial offline income',
        saved_amount: 60000,
        spending_amount: 0,
        savings_source: 'extra',
        savings_goal_id: null,
        linked_savings_expense_id: 'exp-linked-sav',
        linked_budget_entry_id: null,
      },
      clientUpdatedAt: '2026-12-24T09:29:11.000Z',
    });

    // Raw seq order still has income before expense (the exact deadlock condition)
    const rawOps = await getOutboxOps('u1');
    expect(rawOps.map((o) => o.entity)).toEqual(['income', 'expense']);

    const serverExpenses = new Set();
    const insertOrder = [];
    const mockRlsClient = {
      from: vi.fn((table) =>
        createQueryChain({
          execute: (state) => {
            if (table === 'expenses' && state.op === 'insert') {
              const row = state.payload[0];
              insertOrder.push(`expense:${row.id}`);
              serverExpenses.add(row.id);
              return {
                data: {
                  ...row,
                  created_at: '2026-12-24T09:26:24.000Z',
                  updated_at: '2026-12-24T09:26:24.000Z',
                },
                error: null,
              };
            }
            if (table === 'incomes' && state.op === 'insert') {
              const row = state.payload[0];
              if (
                row.linked_savings_expense_id &&
                !serverExpenses.has(row.linked_savings_expense_id)
              ) {
                return {
                  data: null,
                  error: {
                    code: '42501',
                    message:
                      'new row violates row-level security policy for table "incomes"',
                  },
                };
              }
              insertOrder.push(`income:${row.id}`);
              return {
                data: {
                  ...row,
                  created_at: '2026-12-24T09:29:11.000Z',
                  updated_at: '2026-12-24T09:29:11.000Z',
                },
                error: null,
              };
            }
            return { data: null, error: null };
          },
        })
      ),
    };

    const res = await flushOutbox('u1', mockRlsClient);
    expect(res.status).toBe('synced');
    expect(res.flushedCount).toBe(2);
    expect(res.remainingCount).toBe(0);
    expect(insertOrder).toEqual([
      'expense:exp-linked-sav',
      'income:inc-offline-link',
    ]);
    expect(await getOutboxOps('u1')).toHaveLength(0);
  });

  it('sorts multi-level FK chains parent-first and reports failedOpId on error', async () => {
    const ordered = sortOutboxOpsForFlush([
      {
        opId: 'op-gold',
        entity: 'gold_transaction',
        action: 'create',
        recordId: 'g1',
        seq: 1,
        payload: {
          savings_goal_id: 'goal-1',
          linked_expense_id: 'exp-1',
          linked_income_id: 'inc-1',
        },
      },
      {
        opId: 'op-inc',
        entity: 'income',
        action: 'create',
        recordId: 'inc-1',
        seq: 2,
        payload: { savings_goal_id: 'goal-1', linked_savings_expense_id: 'exp-1' },
      },
      {
        opId: 'op-exp',
        entity: 'expense',
        action: 'create',
        recordId: 'exp-1',
        seq: 3,
        payload: { savings_goal_id: 'goal-1' },
      },
      {
        opId: 'op-goal',
        entity: 'savings_goal',
        action: 'create',
        recordId: 'goal-1',
        seq: 4,
        payload: { name: 'MacBook' },
      },
      {
        opId: 'op-other',
        entity: 'expense',
        action: 'create',
        recordId: 'exp-other',
        seq: 5,
        payload: { savings_goal_id: null },
      },
    ]);

    expect(ordered.map((o) => o.opId)).toEqual([
      'op-goal',
      'op-exp',
      'op-inc',
      'op-gold',
      'op-other',
    ]);

    const failingOp = await enqueueOutboxOp('u1', {
      entity: 'expense',
      action: 'create',
      recordId: 'exp-fail-id',
      payload: {
        amount: 10,
        currency: 'USD',
        category: 'Food',
        expense_date: '2026-12-24',
        note: 'Boom',
      },
      clientUpdatedAt: '2026-12-24T10:00:00.000Z',
    });

    const mockErrClient = {
      from: vi.fn(() =>
        createQueryChain({
          execute: () => ({
            data: null,
            error: {
              code: '42501',
              message: 'new row violates row-level security policy for table "expenses"',
            },
          }),
        })
      ),
    };

    const failRes = await flushOutbox('u1', mockErrClient);
    expect(failRes.status).toBe('error');
    expect(failRes.failedOpId).toBe(failingOp.opId);
  });
});
