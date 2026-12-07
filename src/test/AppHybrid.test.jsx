import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  resetOfflineDbForTests,
  saveCachedSnapshot,
  saveOfflineSession,
} from '../lib/offlineDb.js';

const mockState = {
  onlineSession: {
    user: { id: 'hybrid-user-1', email: 'hybrid@example.com' },
  },
  serverExpenses: [],
  insertedPayloads: [],
};

function makeChain(table) {
  const ctx = { op: 'select', payload: null };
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
    eq: vi.fn(() => chain),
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
      return { data: mockState.serverExpenses, error: null };
    }
    if (table === 'user_settings') {
      return {
        data: {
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
        },
        error: null,
      };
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
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
      signOut: vi.fn(async () => ({ error: null })),
    },
    from: vi.fn((table) => makeChain(table)),
  },
}));

import App from '../App.jsx';

describe('Expense Tracker App hybrid online/offline mode', () => {
  beforeEach(async () => {
    window.localStorage.clear();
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
    mockState.insertedPayloads = [];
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
});
