import { act, render, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BudgetHistoryList } from '../components/BudgetHistoryList.jsx';
import { EndBudgetCycleModal } from '../components/EndBudgetCycleModal.jsx';
import { useSettingsAndBudgetMutations } from '../hooks/useSettingsAndBudgetMutations.js';
import { I18nProvider } from '../lib/I18nContext.jsx';
import {
  buildBudgetCycleHistory,
  calculatePeriodBudgetBreakdown,
} from '../lib/expenses.js';
import { TRANSLATIONS } from '../lib/i18n.js';
import { normalizeBudgetHistory } from '../lib/services/sanitizers.js';

function createActiveBreakdown({ spent = 120, total = 200 } = {}) {
  return calculatePeriodBudgetBreakdown({
    allExpenses:
      spent > 0
        ? [
            {
              id: 'exp-1',
              amount: spent,
              currency: 'USD',
              category: 'Food',
              expense_date: '2026-12-05',
            },
          ]
        : [],
    budgetConfig: {
      period_type: 'ongoing',
      start_date: '2026-12-01',
      cycle_id: 'cycle-1',
    },
    budgetEntries: [
      {
        id: 'b-1',
        amount: total,
        currency: 'USD',
        entry_date: '2026-12-01',
        note: 'Initial',
        cycle_id: 'cycle-1',
      },
    ],
    displayCurrency: 'USD',
    exchangeRates: { USD: 1, MMK: 4500 },
    today: '2026-12-10',
  });
}

describe('End cycle leftover balance handling', () => {
  it('hides leftover options when there is no remaining balance', () => {
    const breakdown = createActiveBreakdown({ spent: 250, total: 200 });

    render(
      <I18nProvider>
        <EndBudgetCycleModal
          isOpen
          budgetBreakdown={breakdown}
          budgetConfig={{ period_type: 'ongoing', start_date: '2026-12-01' }}
          displayCurrency="USD"
          exchangeRates={{ USD: 1, MMK: 4500 }}
          onClose={vi.fn()}
          onConfirm={vi.fn()}
        />
      </I18nProvider>
    );

    expect(
      screen.queryByRole('radio', { name: /carry over/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('radio', { name: /move to savings/i })
    ).not.toBeInTheDocument();
  });

  it('submits carry_over with extra starting budget preview and savings with selected goal/source', async () => {
    const user = userEvent.setup();
    const breakdown = createActiveBreakdown({ spent: 120, total: 200 });
    const onConfirm = vi.fn().mockResolvedValue(undefined);

    render(
      <I18nProvider>
        <EndBudgetCycleModal
          isOpen
          budgetBreakdown={breakdown}
          budgetConfig={{ period_type: 'ongoing', start_date: '2026-12-01' }}
          savingsGoals={[{ id: 'goal-1', name: 'Emergency Fund', currency: 'USD' }]}
          savingsPotsEnabled
          displayCurrency="USD"
          exchangeRates={{ USD: 1, MMK: 4500 }}
          onClose={vi.fn()}
          onConfirm={onConfirm}
        />
      </I18nProvider>
    );

    // Defaults to "History only"
    expect(
      screen.getByRole('radio', { name: /history only/i })
    ).toHaveAttribute('aria-checked', 'true');

    // Switch to Carry Over and type extra starting budget
    await user.click(screen.getByRole('radio', { name: /carry over/i }));
    const extraInput = screen.getByLabelText(/extra starting budget/i);
    await user.type(extraInput, '50');
    expect(
      screen.getByText(/new cycle total start:\s*\$130\.00/i)
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /end & start new cycle/i })
    );
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm.mock.calls[0][0]).toMatchObject({
      leftoverAction: 'carry_over',
      leftoverAmount: 80,
      leftoverCurrency: 'USD',
      startingAmount: 50,
    });

    // Switch to Move to Savings, pick Monthly source and Emergency Fund goal
    await user.click(screen.getByRole('radio', { name: /move to savings/i }));
    await user.click(screen.getByRole('radio', { name: /^monthly saving$/i }));
    await user.click(
      screen.getByRole('combobox', { name: /destination pot \/ goal/i })
    );
    await user.click(screen.getByRole('option', { name: /emergency fund/i }));

    await user.click(
      screen.getByRole('button', { name: /end & start new cycle/i })
    );
    expect(onConfirm).toHaveBeenCalledTimes(2);
    expect(onConfirm.mock.calls[1][0]).toMatchObject({
      leftoverAction: 'savings',
      leftoverAmount: 80,
      leftoverCurrency: 'USD',
      leftoverSavingsGoalId: 'goal-1',
      leftoverSavingsSource: 'monthly',
    });
  });

  it('normalizes valid leftover metadata and renders history badges', () => {
    const normalized = normalizeBudgetHistory([
      {
        id: 'c1',
        period_type: 'ongoing',
        start_date: '2026-11-01',
        end_date: '2026-11-30',
        closed_reason: 'manual',
        leftover_action: 'carry_over',
        leftover_amount: 80,
        leftover_currency: 'USD',
      },
      {
        id: 'c2',
        period_type: 'monthly',
        start_date: '2026-10-01',
        end_date: '2026-10-31',
        closed_reason: 'manual',
        leftover_action: 'savings',
        leftover_amount: 45,
        leftover_currency: 'MMK',
      },
      {
        id: 'c3',
        period_type: 'monthly',
        start_date: '2026-09-01',
        end_date: '2026-09-30',
        closed_reason: 'manual',
        leftover_action: 'invalid_action',
        leftover_amount: -10,
      },
    ]);

    expect(normalized.find((c) => c.id === 'c1')).toMatchObject({
      leftover_action: 'carry_over',
      leftover_amount: 80,
      leftover_currency: 'USD',
    });
    expect(normalized.find((c) => c.id === 'c2')).toMatchObject({
      leftover_action: 'savings',
      leftover_amount: 45,
      leftover_currency: 'MMK',
    });
    expect(normalized.find((c) => c.id === 'c3')?.leftover_action).toBeUndefined();

    const history = buildBudgetCycleHistory({
      allExpenses: [],
      budgetConfig: {
        period_type: 'ongoing',
        start_date: '2026-12-01',
        history: normalized,
      },
      budgetEntries: [],
      displayCurrency: 'USD',
      today: '2026-12-10',
    });

    render(
      <I18nProvider>
        <BudgetHistoryList
          cycleHistory={history}
          displayCurrency="USD"
          onSelectCycle={vi.fn()}
        />
      </I18nProvider>
    );

    expect(screen.getByText('Carried over')).toBeInTheDocument();
    expect(screen.getByText('Saved')).toBeInTheDocument();
  });

  it('commits carry_over entries and atomic savings deposits in handleEndBudgetCycle', async () => {
    const t = (key, params) => {
      const val = TRANSLATIONS.en[key];
      return typeof val === 'function' ? val(params) : val ?? key;
    };
    const breakdown = createActiveBreakdown({ spent: 120, total: 200 });
    const persistSettings = vi.fn().mockResolvedValue({
      saved: {},
      synced: true,
      conflicts: [],
    });
    const commitHybridWrite = vi.fn().mockResolvedValue({
      synced: true,
      conflicts: [],
    });
    const showToast = vi.fn();
    const setEndCycleModalOpen = vi.fn();

    const baseSettings = {
      display_currency: 'USD',
      spending_budget_config: {
        period_type: 'ongoing',
        start_date: '2026-12-01',
        cycle_id: 'cycle-1',
      },
      spending_budget_entries: breakdown.entriesInPeriod,
      monthly_spending_budget: 200,
      monthly_spending_budget_currency: 'USD',
      updated_at: '2026-12-10T00:00:00.000Z',
    };

    const workspace = {
      isDemoMode: false,
      activeUserId: 'user-1',
      displayCurrency: 'USD',
      setDisplayCurrency: vi.fn(),
      setExchangeRates: vi.fn(),
      exchangeRates: { USD: 1, MMK: 4500 },
      setMonthlySavingsGoal: vi.fn(),
      setMonthlySavingsGoalCurrency: vi.fn(),
      monthlySpendingBudget: 200,
      setMonthlySpendingBudget: vi.fn(),
      monthlySpendingBudgetCurrency: 'USD',
      setMonthlySpendingBudgetCurrency: vi.fn(),
      spendingBudgetConfig: baseSettings.spending_budget_config,
      setSpendingBudgetConfig: vi.fn(),
      spendingBudgetEntries: breakdown.entriesInPeriod,
      setSpendingBudgetEntries: vi.fn(),
      setCustomCategories: vi.fn(),
      setExpenses: vi.fn(),
      snapshotRef: {
        current: {
          expenses: [],
          settings: baseSettings,
        },
      },
      lastSyncedSettingsRef: { current: baseSettings },
      commitHybridWrite,
      buildNextSettings: (overrides) => ({
        ...baseSettings,
        ...overrides,
        updated_at: '2026-12-10T01:00:00.000Z',
      }),
      persistSettings,
    };

    const { result } = renderHook(() =>
      useSettingsAndBudgetMutations({
        workspace,
        t,
        showToast,
        showConflictToast: vi.fn(),
        todayDate: '2026-12-10',
        budgetBreakdown: breakdown,
        selectedCategory: 'All',
        setSelectedCategory: vi.fn(),
        setCurrencyModalOpen: vi.fn(),
        setMonthlyGoalModalOpen: vi.fn(),
        setMonthlyBudgetModalOpen: vi.fn(),
        setMonthlyBudgetPresetDate: vi.fn(),
        setMonthlyBudgetWeekRange: vi.fn(),
        setMonthlyBudgetInitialEntryId: vi.fn(),
        setEndCycleModalOpen,
      })
    );

    // 1. Carry over + extra starting budget
    await act(async () => {
      await result.current.handleEndBudgetCycle({
        closeDate: '2026-12-10',
        nextPeriodType: 'ongoing',
        nextStartDate: '2026-12-11',
        nextEndDate: null,
        sameDayCutoff: false,
        startingAmount: 50,
        startingCurrency: 'USD',
        startingNote: 'Top-up',
        leftoverAction: 'carry_over',
        leftoverAmount: 80,
        leftoverCurrency: 'USD',
        archivedRangeLabel: 'Dec 1 – Dec 10',
      });
    });

    expect(persistSettings).toHaveBeenCalledTimes(1);
    const [carryPayload] = persistSettings.mock.calls[0];
    expect(carryPayload.monthly_spending_budget).toBe(130);
    expect(carryPayload.spending_budget_config.history[0]).toMatchObject({
      id: 'cycle-1',
      leftover_action: 'carry_over',
      leftover_amount: 80,
      leftover_currency: 'USD',
    });
    const newEntries = carryPayload.spending_budget_entries.filter(
      (e) => e.cycle_id === carryPayload.spending_budget_config.cycle_id
    );
    expect(newEntries).toHaveLength(2);
    expect(newEntries[0]).toMatchObject({
      amount: 80,
      currency: 'USD',
      note: 'Carried over from Dec 1 – Dec 10',
    });
    expect(newEntries[1]).toMatchObject({
      amount: 50,
      currency: 'USD',
      note: 'Top-up',
    });
    expect(showToast).toHaveBeenCalledWith(
      'Previous cycle archived and $80.00 carried over to the new cycle.'
    );

    // 2. Move leftover to Savings atomically
    await act(async () => {
      await result.current.handleEndBudgetCycle({
        closeDate: '2026-12-10',
        nextPeriodType: 'ongoing',
        nextStartDate: '2026-12-11',
        nextEndDate: null,
        sameDayCutoff: false,
        startingAmount: 0,
        startingCurrency: 'USD',
        startingNote: '',
        leftoverAction: 'savings',
        leftoverAmount: 80,
        leftoverCurrency: 'USD',
        leftoverSavingsGoalId: 'goal-1',
        leftoverSavingsSource: 'monthly',
        archivedRangeLabel: 'Dec 1 – Dec 10',
      });
    });

    expect(commitHybridWrite).toHaveBeenCalledTimes(1);
    const { ops, nextSnapshot } = commitHybridWrite.mock.calls[0][0];
    expect(ops).toHaveLength(2);
    expect(ops[0]).toMatchObject({
      entity: 'expense',
      action: 'create',
      payload: {
        amount: 80,
        currency: 'USD',
        category: 'Savings',
        expense_date: '2026-12-10',
        savings_type: 'deposit',
        savings_source: 'monthly',
        savings_goal_id: 'goal-1',
        note: 'Leftover budget from Dec 1 – Dec 10',
      },
    });
    expect(ops[1].entity).toBe('user_settings');
    expect(nextSnapshot.settings.spending_budget_config.history[0]).toMatchObject({
      id: 'cycle-1',
      leftover_action: 'savings',
      leftover_amount: 80,
      leftover_currency: 'USD',
    });
    expect(nextSnapshot.settings.monthly_spending_budget).toBe(0);
    expect(showToast).toHaveBeenCalledWith(
      'Previous cycle archived and $80.00 moved to Savings.'
    );
  });
});
