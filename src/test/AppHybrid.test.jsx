import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  enqueueOutboxOp,
  resetOfflineDbForTests,
  saveCachedSnapshot,
  saveOfflineSession,
} from '../lib/offlineDb.js';
import { USER_GUIDE_STORAGE_KEY } from '../lib/userGuide.js';

const mockState = {
  onlineSession: {
    user: { id: 'hybrid-user-1', email: 'hybrid@example.com' },
  },
  authChangeCallback: null,
  serverExpenses: [],
  serverIncomes: [],
  serverGoals: [],
  serverGoldTransactions: [],
  serverSettings: null,
  insertErrorByTable: {},
  insertedPayloads: [],
  upsertedSettingsPayloads: [],
  deletedGoldIds: [],
};

function makeChain(table) {
  const ctx = { op: 'select', payload: null, filters: [] };
  const chain = {
    select: vi.fn(() => {
      if (!ctx.op) ctx.op = 'select';
      return chain;
    }),
    insert: vi.fn((rows) => {
      ctx.op = 'insert';
      ctx.payload = rows;
      return chain;
    }),
    update: vi.fn((patch) => {
      ctx.op = 'update';
      ctx.payload = patch;
      return chain;
    }),
    delete: vi.fn(() => {
      ctx.op = 'delete';
      return chain;
    }),
    upsert: vi.fn((row) => {
      ctx.op = 'upsert';
      ctx.payload = row;
      return chain;
    }),
    eq: vi.fn((col, val) => {
      ctx.filters.push([col, val]);
      return chain;
    }),
    order: vi.fn(() => chain),
    range: vi.fn(() => chain),
    single: vi.fn(async () => execute()),
    maybeSingle: vi.fn(async () => execute()),
    then: (resolve, reject) => Promise.resolve(execute()).then(resolve, reject),
  };

  function execute() {
    if (table === 'expenses') {
      if (ctx.op === 'insert') {
        const row = {
          ...ctx.payload[0],
          created_at: '2026-12-07T10:00:00.000Z',
          updated_at: '2026-12-07T10:00:00.000Z',
        };
        mockState.insertedPayloads.push(row);
        mockState.serverExpenses = [row, ...mockState.serverExpenses];
        return { data: row, error: null };
      }
      if (ctx.op === 'update') {
        const matchedIds = [];
        mockState.serverExpenses = mockState.serverExpenses.map((row) => {
          const matches = ctx.filters.every(([col, val]) => row[col] === val);
          if (!matches) return row;
          matchedIds.push(row.id);
          return {
            ...row,
            ...ctx.payload,
            updated_at: '2026-12-08T10:00:00.000Z',
          };
        });
        const updatedRows = mockState.serverExpenses.filter((row) =>
          matchedIds.includes(row.id)
        );
        return {
          data: updatedRows.length === 1 ? updatedRows[0] : updatedRows,
          error: null,
        };
      }
      return { data: mockState.serverExpenses, error: null };
    }
    if (table === 'user_settings') {
      const defaultSettings = {
        user_id: 'hybrid-user-1',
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
        updated_at: '2026-12-07T08:00:00.000Z',
      };
      if (ctx.op === 'upsert') {
        const saved = {
          ...(mockState.serverSettings || defaultSettings),
          ...ctx.payload,
          updated_at: '2026-12-08T10:00:00.000Z',
        };
        mockState.serverSettings = saved;
        mockState.upsertedSettingsPayloads.push(saved);
        return { data: saved, error: null };
      }
      return {
        data: mockState.serverSettings || defaultSettings,
        error: null,
      };
    }
    if (table === 'savings_goals') {
      return { data: mockState.serverGoals, error: null };
    }
    if (table === 'incomes') {
      if (ctx.op === 'insert') {
        if (mockState.insertErrorByTable.incomes) {
          return { data: null, error: mockState.insertErrorByTable.incomes };
        }
        const row = {
          ...ctx.payload[0],
          created_at: '2026-12-07T10:00:00.000Z',
          updated_at: '2026-12-07T10:00:00.000Z',
        };
        mockState.insertedPayloads.push({ table: 'incomes', ...row });
        mockState.serverIncomes = [row, ...mockState.serverIncomes];
        return { data: row, error: null };
      }
      if (ctx.op === 'update') {
        const matchedIds = [];
        mockState.serverIncomes = mockState.serverIncomes.map((row) => {
          const matches = ctx.filters.every(([col, val]) => row[col] === val);
          if (!matches) return row;
          matchedIds.push(row.id);
          return {
            ...row,
            ...ctx.payload,
            updated_at: '2026-12-08T10:00:00.000Z',
          };
        });
        const updatedRows = mockState.serverIncomes.filter((row) =>
          matchedIds.includes(row.id)
        );
        return {
          data: updatedRows.length === 1 ? updatedRows[0] : updatedRows,
          error: null,
        };
      }
      return { data: mockState.serverIncomes, error: null };
    }
    if (table === 'gold_transactions') {
      if (ctx.op === 'delete') {
        const removedIds = [];
        mockState.serverGoldTransactions =
          mockState.serverGoldTransactions.filter((row) => {
            const matches = ctx.filters.every(([col, val]) => row[col] === val);
            if (matches) {
              removedIds.push(row.id);
              return false;
            }
            return true;
          });
        mockState.deletedGoldIds.push(...removedIds);
        return { data: null, error: null };
      }
      return { data: mockState.serverGoldTransactions, error: null };
    }
    return { data: [], error: null };
  }

  return chain;
}

vi.mock('../lib/supabaseClient.js', () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({
        data: { session: mockState.onlineSession },
        error: null,
      })),
      onAuthStateChange: vi.fn((cb) => {
        mockState.authChangeCallback = cb;
        return {
          data: { subscription: { unsubscribe: vi.fn() } },
        };
      }),
      signOut: vi.fn(async () => ({ error: null })),
      resetPasswordForEmail: vi.fn(async () => ({ error: null })),
      updateUser: vi.fn(async () => ({ data: { user: mockState.onlineSession?.user }, error: null })),
    },
    functions: {
      invoke: vi.fn(async () => ({ data: { success: true }, error: null })),
    },
    from: vi.fn((table) => makeChain(table)),
  },
}));

import App from '../App.jsx';

describe('Expense Tracker App hybrid online/offline mode', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    window.localStorage.setItem(USER_GUIDE_STORAGE_KEY, '1');
    await resetOfflineDbForTests();
    mockState.onlineSession = {
      user: { id: 'hybrid-user-1', email: 'hybrid@example.com' },
    };
    mockState.serverExpenses = [
      {
        id: 'srv-exp-1',
        user_id: 'hybrid-user-1',
        amount: '15.0000',
        currency: 'USD',
        category: 'Food',
        expense_date: '2026-12-07',
        note: 'Cloud lunch',
        savings_goal_id: null,
        savings_type: 'deposit',
        savings_source: 'monthly',
        created_at: '2026-12-07T08:00:00.000Z',
        updated_at: '2026-12-07T08:00:00.000Z',
      },
    ];
    mockState.serverIncomes = [];
    mockState.serverGoals = [];
    mockState.serverGoldTransactions = [];
    mockState.serverSettings = null;
    mockState.insertErrorByTable = {};
    mockState.insertedPayloads = [];
    mockState.upsertedSettingsPayloads = [];
    mockState.deletedGoldIds = [];
    Object.defineProperty(globalThis.navigator, 'onLine', {
      configurable: true,
      value: true,
    });
  });

  it('queues edits offline and automatically syncs them when connectivity returns', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Initial online sync loads server expense
    expect((await screen.findAllByText('Cloud lunch')).length).toBeGreaterThan(0);
    expect(screen.queryByTestId('offline-status-badge')).not.toBeInTheDocument();

    // Go offline
    await act(async () => {
      Object.defineProperty(globalThis.navigator, 'onLine', {
        configurable: true,
        value: false,
      });
      window.dispatchEvent(new Event('offline'));
    });

    expect(await screen.findByTestId('offline-status-badge')).toBeInTheDocument();
    expect(
      screen.getByText(/changes are saved on this device/i)
    ).toBeInTheDocument();

    // Add an expense while offline
    await user.click(
      screen.getAllByRole('button', { name: /add expense/i })[0]
    );
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/amount/i), '22');
    await user.type(within(dialog).getByLabelText(/note/i), 'Offline coffee');
    await user.click(within(dialog).getByRole('button', { name: /save expense/i }));

    // Immediately visible in UI & pending count badge updates
    expect((await screen.findAllByText('Offline coffee')).length).toBeGreaterThan(0);
    expect(mockState.insertedPayloads).toHaveLength(0);
    expect(
      within(screen.getByTestId('offline-status-badge')).getByText('1')
    ).toBeInTheDocument();

    // Come back online -> auto-flushes outbox
    await act(async () => {
      Object.defineProperty(globalThis.navigator, 'onLine', {
        configurable: true,
        value: true,
      });
      window.dispatchEvent(new Event('online'));
    });

    await waitFor(() => {
      expect(mockState.insertedPayloads).toHaveLength(1);
    });
    expect(mockState.insertedPayloads[0]).toMatchObject({
      amount: 22,
      note: 'Offline coffee',
      user_id: 'hybrid-user-1',
    });
    await waitFor(() => {
      expect(screen.queryByTestId('offline-status-badge')).not.toBeInTheDocument();
      expect(screen.queryByTestId('pending-sync-badge')).not.toBeInTheDocument();
    });
  });

  it('restores cached workspace when opening the app completely offline', async () => {
    mockState.onlineSession = null;
    Object.defineProperty(globalThis.navigator, 'onLine', {
      configurable: true,
      value: false,
    });

    await saveOfflineSession({
      userId: 'hybrid-user-1',
      email: 'hybrid@example.com',
    });
    await saveCachedSnapshot('hybrid-user-1', {
      email: 'hybrid@example.com',
      expenses: [
        {
          id: 'cached-exp-1',
          user_id: 'hybrid-user-1',
          amount: 42,
          currency: 'USD',
          category: 'Transport',
          expense_date: '2026-12-07',
          note: 'Cached offline taxi',
          savings_goal_id: null,
          savings_type: 'deposit',
          savings_source: 'monthly',
          created_at: '2026-12-07T07:00:00.000Z',
          updated_at: '2026-12-07T07:00:00.000Z',
        },
      ],
      incomes: [],
      savingsGoals: [],
      settings: null,
    });

    render(<App />);

    expect((await screen.findAllByText('Cached offline taxi')).length).toBeGreaterThan(0);
    expect(screen.getByTestId('offline-status-badge')).toBeInTheDocument();
  });

  it('reconciles out-of-sync server income with its linked savings deposit when opening Edit Income', async () => {
    mockState.serverGoals = [
      {
        id: 'goal-macbook',
        user_id: 'hybrid-user-1',
        name: 'Upgrade to Macbook 24 GB / 1 TB',
        target_amount: '4000000.0000',
        currency: 'MMK',
        color: '#06b6d4',
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      },
    ];
    mockState.serverExpenses = [
      {
        id: 'exp-dec7-sav',
        user_id: 'hybrid-user-1',
        amount: '20000.0000',
        currency: 'MMK',
        category: 'Savings',
        expense_date: '2026-12-07',
        note: 'Pocket Money: Counter 40k',
        savings_goal_id: 'goal-macbook',
        savings_type: 'deposit',
        savings_source: 'monthly',
        created_at: '2026-12-07T08:00:00.000Z',
        updated_at: '2026-12-07T09:00:00.000Z',
      },
    ];
    mockState.serverIncomes = [
      {
        id: 'inc-dec7',
        user_id: 'hybrid-user-1',
        amount: '40000.0000',
        currency: 'MMK',
        source: 'Pocket Money',
        income_date: '2026-12-07',
        note: 'Counter 40k',
        saved_amount: '20000.0000',
        spending_amount: '20000.0000',
        savings_source: 'monthly',
        savings_goal_id: null,
        linked_savings_expense_id: 'exp-dec7-sav',
        linked_budget_entry_id: 'budget-inc-dec7',
        created_at: '2026-12-07T08:00:00.000Z',
        updated_at: '2026-12-07T08:00:00.000Z',
      },
    ];

    const user = userEvent.setup();
    render(<App />);

    const incomeSection = await screen.findByRole('region', {
      name: /income & splits/i,
    });
    expect(
      await within(incomeSection).findByText(/→ Upgrade to Macbook 24 GB \/ 1 TB/i)
    ).toBeInTheDocument();

    await user.click(
      within(incomeSection).getByRole('button', {
        name: /edit income pocket money/i,
      })
    );
    const editIncomeDialog = await screen.findByRole('dialog', {
      name: /edit income/i,
    });
    expect(
      within(editIncomeDialog).getByRole('combobox', {
        name: /destination pot \/ goal/i,
      })
    ).toHaveTextContent(/Upgrade to Macbook 24 GB \/ 1 TB \(MMK\)/i);
  });

  it('re-homes orphaned prior-date income budget splits into their matching past budget cycle', async () => {
    mockState.serverExpenses = [];
    mockState.serverSettings = {
      user_id: 'hybrid-user-1',
      display_currency: 'MMK',
      exchange_rates: { USD: 1, MMK: 4500, THB: 34.5, SGD: 1.34, TWD: 32.5 },
      monthly_savings_goal: 0,
      monthly_savings_goal_currency: 'MMK',
      monthly_spending_budget: 0,
      monthly_spending_budget_currency: 'MMK',
      spending_budget_config: {
        period_type: 'ongoing',
        start_date: '2026-12-12',
        end_date: null,
        cycle_id: 'cycle-active',
        history: [
          {
            id: 'cycle-past',
            period_type: 'ongoing',
            start_date: '2026-12-05',
            end_date: '2026-12-12',
            closed_reason: 'used_up',
          },
        ],
      },
      spending_budget_entries: [
        {
          id: 'budget-inc-dec10',
          amount: 10000,
          currency: 'MMK',
          entry_date: '2026-12-10',
          note: 'Pocket Money (spending split)',
          cycle_id: 'cycle-active',
        },
      ],
      custom_categories: [],
      updated_at: '2026-12-12T00:00:00.000Z',
    };

    const user = userEvent.setup();
    render(<App />);

    const breakdownSection = await screen.findByRole('region', {
      name: /week & day budget breakdown/i,
    });

    const viewBtn = await within(breakdownSection).findByRole('button', {
      name: /^view$/i,
    });
    await user.click(viewBtn);

    expect(
      await within(breakdownSection).findByText(/\+10,000 MMK added/i)
    ).toBeInTheDocument();
  });

  it('permanently deletes authenticated account via Edge Function and returns to AuthView', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(
      (await screen.findAllByText('Cloud lunch')).length
    ).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /account menu/i }));
    const accountMenu = screen.getByRole('menu', { name: /account menu/i });
    expect(
      within(accountMenu).getByRole('menuitem', { name: /sign out/i })
    ).toBeInTheDocument();
    await user.click(
      within(accountMenu).getByRole('menuitem', { name: /account & data/i })
    );
    const dialog = await screen.findByRole('dialog');
    const deleteBtn = within(dialog).getByRole('button', {
      name: /delete account permanently/i,
    });
    expect(deleteBtn).toBeDisabled();

    await user.type(
      within(dialog).getByLabelText(/type delete to confirm/i),
      'DELETE'
    );
    expect(deleteBtn).toBeEnabled();
    await user.click(deleteBtn);

    expect(
      await screen.findByText(/Your account and data have been permanently deleted\./i)
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: /sign in/i })
    ).toBeInTheDocument();
  });

  it('supports Forgot Password on login, PASSWORD_RECOVERY reset, and in-app Change Password', async () => {
    mockState.onlineSession = null;
    const { supabase } = await import('../lib/supabaseClient.js');
    const user = userEvent.setup();
    render(<App />);

    // 1. Forgot password flow from AuthView
    const forgotBtn = await screen.findByRole('button', {
      name: /forgot password\?/i,
    });
    await user.click(forgotBtn);
    expect(
      screen.getByRole('heading', { name: /reset password/i })
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText(/email/i), 'hybrid@example.com');
    await user.click(screen.getByRole('button', { name: /send reset link/i }));
    expect(supabase.auth.resetPasswordForEmail).toHaveBeenCalledWith(
      'hybrid@example.com',
      { redirectTo: window.location.origin }
    );
    expect(
      await screen.findByText(/Password reset link sent!/i)
    ).toBeInTheDocument();

    // 2. Simulate returning from reset link (PASSWORD_RECOVERY event)
    await act(async () => {
      mockState.authChangeCallback?.('PASSWORD_RECOVERY', {
        user: { id: 'hybrid-user-1', email: 'hybrid@example.com' },
      });
    });

    expect(
      await screen.findByRole('heading', { name: /set new password/i })
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^new password$/i), 'newpass123');
    await user.type(screen.getByLabelText(/confirm new password/i), 'wrong123');
    await user.click(screen.getByRole('button', { name: /update password/i }));
    expect(
      await screen.findByText(/passwords do not match\./i)
    ).toBeInTheDocument();

    const confirmInput = screen.getByLabelText(/confirm new password/i);
    await user.clear(confirmInput);
    await user.type(confirmInput, 'newpass123');
    await user.click(screen.getByRole('button', { name: /update password/i }));

    expect(supabase.auth.updateUser).toHaveBeenCalledWith({
      password: 'newpass123',
    });
    expect(
      await screen.findByText(/Password updated successfully\./i)
    ).toBeInTheDocument();
    expect(
      (await screen.findAllByText('Cloud lunch')).length
    ).toBeGreaterThan(0);

    // 3. Change Password while signed in via Account Menu -> Account & Data
    await user.click(screen.getByRole('button', { name: /account menu/i }));
    const accountMenu = screen.getByRole('menu', { name: /account menu/i });
    await user.click(
      within(accountMenu).getByRole('menuitem', { name: /account & data/i })
    );
    const dialog = screen.getByRole('dialog');
    await user.type(
      within(dialog).getByLabelText(/^new password$/i),
      'updated456'
    );
    await user.type(
      within(dialog).getByLabelText(/confirm new password/i),
      'updated456'
    );
    await user.click(
      within(dialog).getByRole('button', { name: /update password/i })
    );

    expect(supabase.auth.updateUser).toHaveBeenCalledWith({
      password: 'updated456',
    });
  });

  it('persists custom category renames to both expenses and user_settings.custom_categories across offline/online sync', async () => {
    mockState.serverExpenses = [
      {
        id: 'srv-coffee-1',
        user_id: 'hybrid-user-1',
        amount: '6.5000',
        currency: 'USD',
        category: 'Coffee',
        expense_date: '2026-12-07',
        note: 'Morning pour-over',
        savings_goal_id: null,
        savings_type: 'deposit',
        savings_source: 'monthly',
        created_at: '2026-12-07T08:00:00.000Z',
        updated_at: '2026-12-07T08:00:00.000Z',
      },
    ];
    mockState.serverSettings = {
      user_id: 'hybrid-user-1',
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
      custom_categories: [{ name: 'Coffee', color: '#8b5cf6', icon: 'Coffee' }],
      updated_at: '2026-12-07T08:00:00.000Z',
    };

    const user = userEvent.setup();
    render(<App />);

    expect(
      (await screen.findAllByText('Morning pour-over')).length
    ).toBeGreaterThan(0);

    // 1. Go offline and rename custom category "Coffee" -> "Cafe"
    await act(async () => {
      Object.defineProperty(globalThis.navigator, 'onLine', {
        configurable: true,
        value: false,
      });
      window.dispatchEvent(new Event('offline'));
    });

    await user.click(
      screen.getByRole('button', { name: /manage categories/i })
    );
    const categoriesDialog = await screen.findByRole('dialog', {
      name: /custom categories/i,
    });
    await user.click(
      within(categoriesDialog).getByRole('button', {
        name: /edit category coffee/i,
      })
    );
    const nameInput = within(categoriesDialog).getByLabelText(/category name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Cafe');
    await user.click(
      within(categoriesDialog).getByRole('button', {
        name: /save category changes/i,
      })
    );

    expect(
      await screen.findByText(/saved offline — will sync automatically/i)
    ).toBeInTheDocument();
    expect(
      within(categoriesDialog).getByText('Cafe')
    ).toBeInTheDocument();
    expect(
      within(categoriesDialog).queryByText('Coffee')
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId('offline-status-badge')).getByText('2')
    ).toBeInTheDocument();
    expect(mockState.serverExpenses[0].category).toBe('Coffee');
    expect(mockState.serverSettings.custom_categories).toEqual([
      { name: 'Coffee', color: '#8b5cf6', icon: 'Coffee' },
    ]);

    // 2. Reconnect online -> flushes both category_rename and user_settings upsert
    await act(async () => {
      Object.defineProperty(globalThis.navigator, 'onLine', {
        configurable: true,
        value: true,
      });
      window.dispatchEvent(new Event('online'));
    });

    await waitFor(() => {
      expect(mockState.serverExpenses[0].category).toBe('Cafe');
      expect(mockState.serverSettings.custom_categories).toEqual([
        { name: 'Cafe', color: '#8b5cf6', icon: 'Coffee' },
      ]);
    });
    await waitFor(() => {
      expect(
        screen.queryByTestId('offline-status-badge')
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId('pending-sync-badge')
      ).not.toBeInTheDocument();
    });

    // 3. Rename again while online ("Cafe" -> "Espresso") and verify immediate sync & toast
    await user.click(
      within(categoriesDialog).getByRole('button', {
        name: /edit category cafe/i,
      })
    );
    await user.clear(nameInput);
    await user.type(nameInput, 'Espresso');
    await user.click(
      within(categoriesDialog).getByRole('button', {
        name: /save category changes/i,
      })
    );

    expect(
      await screen.findByText(/custom categories saved & synced\./i)
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(mockState.serverExpenses[0].category).toBe('Espresso');
      expect(mockState.serverSettings.custom_categories).toEqual([
        { name: 'Espresso', color: '#8b5cf6', icon: 'Coffee' },
      ]);
    });
  });

  it('flushes online gold transaction deletion immediately after session resolution', async () => {
    const goldTx = {
      id: 'gold-tx-1',
      user_id: 'hybrid-user-1',
      tx_type: 'buy',
      purity: '24K (999)',
      weight_yway: 128,
      price_per_kyat: 5000000,
      making_fee: 0,
      total_amount: 5000000,
      currency: 'MMK',
      tx_date: '2026-12-07',
      note: '1 Kyat bar',
      funding_source: 'gold_only',
      savings_goal_id: null,
      linked_expense_id: null,
      linked_income_id: null,
      created_at: '2026-12-07T08:00:00.000Z',
      updated_at: '2026-12-07T08:00:00.000Z',
    };

    mockState.onlineSession = null;
    mockState.serverGoldTransactions = [goldTx];
    Object.defineProperty(globalThis.navigator, 'onLine', {
      configurable: true,
      value: false,
    });

    await saveOfflineSession({
      userId: 'hybrid-user-1',
      email: 'hybrid@example.com',
    });
    await saveCachedSnapshot('hybrid-user-1', {
      email: 'hybrid@example.com',
      expenses: [],
      incomes: [],
      savingsGoals: [],
      goldTransactions: [goldTx],
      settings: null,
    });

    const user = userEvent.setup();
    render(<App />);

    const goldSection = await screen.findByRole('region', {
      name: /gold vault/i,
    });
    expect(
      await within(goldSection).findByText(/1 Kyat bar/i)
    ).toBeInTheDocument();
    expect(screen.getByTestId('offline-status-badge')).toBeInTheDocument();

    // Resolve session and come online after cached goldTransactions already rendered
    const resolvedSession = {
      user: { id: 'hybrid-user-1', email: 'hybrid@example.com' },
    };
    mockState.onlineSession = resolvedSession;
    await act(async () => {
      Object.defineProperty(globalThis.navigator, 'onLine', {
        configurable: true,
        value: true,
      });
      mockState.authChangeCallback?.('SIGNED_IN', resolvedSession);
      window.dispatchEvent(new Event('online'));
    });

    await waitFor(() => {
      expect(
        screen.queryByTestId('offline-status-badge')
      ).not.toBeInTheDocument();
    });

    await user.click(
      within(goldSection).getByRole('button', {
        name: /delete gold transaction/i,
      })
    );
    await user.click(
      within(goldSection).getByRole('button', {
        name: /confirm delete gold transaction/i,
      })
    );

    expect(
      await screen.findByText(/gold transaction deleted\./i)
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(mockState.deletedGoldIds).toEqual(['gold-tx-1']);
      expect(mockState.serverGoldTransactions).toHaveLength(0);
    });
    expect(screen.queryByTestId('pending-sync-badge')).not.toBeInTheDocument();
  });

  it('syncs a Savings deposit connected to New Income in FK-safe order (expense before income)', async () => {
    mockState.serverGoals = [
      {
        id: 'goal-1',
        user_id: 'hybrid-user-1',
        name: 'Emergency Fund',
        target_amount: '1000.0000',
        currency: 'USD',
        color: '#06b6d4',
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      },
    ];

    const user = userEvent.setup();
    render(<App />);

    const emergencyHeading = await screen.findByText('Emergency Fund');
    // Enable Income & Splits module first (empty incomes list defaults income module off)
    await user.click(
      await screen.findByRole('button', { name: /^mode \(custom\)$/i })
    );
    const prefsDialog = await screen.findByRole('dialog', {
      name: /mode & modules/i,
    });
    await user.click(
      within(prefsDialog).getByRole('switch', { name: /income & splits/i })
    );
    await user.click(within(prefsDialog).getByRole('button', { name: /done/i }));

    const emergencyCard = emergencyHeading.closest('article');
    await user.click(within(emergencyCard).getByRole('button', { name: /deposit/i }));

    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/^amount$/i), '150');
    await user.click(within(dialog).getByRole('button', { name: /more options/i }));
    await user.click(within(dialog).getByRole('radio', { name: /new income/i }));
    await user.click(within(dialog).getByRole('button', { name: /^bonus$/i }));
    await user.type(within(dialog).getByLabelText(/note/i), 'Year-end save');
    await user.click(within(dialog).getByRole('button', { name: /save expense/i }));

    await waitFor(() => {
      expect(mockState.serverExpenses).toHaveLength(2);
      expect(mockState.serverIncomes).toHaveLength(1);
    });

    const createdExpense = mockState.serverExpenses.find(
      (exp) => exp.category === 'Savings'
    );
    const createdIncome = mockState.serverIncomes[0];
    expect(createdExpense).toBeDefined();
    expect(createdExpense.savings_type).toBe('deposit');
    expect(createdExpense.savings_goal_id).toBe('goal-1');
    expect(createdIncome.source).toBe('Bonus');
    expect(Number(createdIncome.saved_amount)).toBe(150);
    expect(createdIncome.linked_savings_expense_id).toBe(createdExpense.id);
    const expInsertIdx = mockState.insertedPayloads.findIndex(
      (p) => p.id === createdExpense.id
    );
    const incInsertIdx = mockState.insertedPayloads.findIndex(
      (p) => p.table === 'incomes' && p.id === createdIncome.id
    );
    expect(expInsertIdx).toBeGreaterThanOrEqual(0);
    expect(incInsertIdx).toBeGreaterThan(expInsertIdx);
    expect(screen.queryByTestId('pending-sync-badge')).not.toBeInTheDocument();
  });

  it('shows the server error toast instead of silently swallowing partial sync failures', async () => {
    mockState.insertErrorByTable.incomes = {
      code: '42501',
      message: 'new row violates row-level security policy for table "incomes"',
    };

    await enqueueOutboxOp('hybrid-user-1', {
      entity: 'income',
      action: 'create',
      recordId: 'inc-rls-fail',
      payload: {
        amount: 60000,
        currency: 'MMK',
        source: 'Pocket Money',
        income_date: '2026-12-24',
        note: 'Blocked op',
        saved_amount: 0,
        spending_amount: 0,
        savings_source: 'extra',
        savings_goal_id: null,
        linked_savings_expense_id: null,
        linked_budget_entry_id: null,
      },
      clientUpdatedAt: '2026-12-24T09:23:40.000Z',
    });

    const user = userEvent.setup();
    render(<App />);

    // Initial load surfaces the partial sync error toast
    expect(
      await screen.findByText(
        /new row violates row-level security policy for table "incomes"/i
      )
    ).toBeInTheDocument();

    const pendingBadge = await screen.findByTestId('pending-sync-badge');
    await user.click(pendingBadge);

    expect(
      await screen.findByText(
        /new row violates row-level security policy for table "incomes"/i
      )
    ).toBeInTheDocument();
  });
});
