import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BudgetBreakdownSection } from '../components/BudgetBreakdownSection.jsx';
import { I18nProvider } from '../lib/I18nContext.jsx';
import {
  buildBudgetCycleHistory,
  calculatePeriodBudgetBreakdown,
} from '../lib/expenses.js';

function createSampleBreakdown() {
  return calculatePeriodBudgetBreakdown({
    expenses: [
      {
        id: 'e1',
        amount: 20,
        currency: 'USD',
        category: 'Food',
        date: '2026-12-05',
      },
      {
        id: 'e2',
        amount: 15,
        currency: 'USD',
        category: 'Transport',
        date: '2026-12-10',
      },
    ],
    budgetEntries: [
      {
        id: 'b1',
        amount: 500,
        currency: 'USD',
        entry_date: '2026-12-01',
        note: 'Monthly',
      },
    ],
    budgetConfig: {
      period_type: 'monthly',
      start_day: 1,
    },
    displayCurrency: 'USD',
    today: '2026-12-11',
  });
}

describe('BudgetBreakdownSection', () => {
  it('renders day-by-day rows in descending chronological order', async () => {
    const user = userEvent.setup();
    const breakdown = createSampleBreakdown();

    render(
      <I18nProvider>
        <BudgetBreakdownSection
          budgetBreakdown={breakdown}
          budgetConfig={{ period_type: 'monthly', start_day: 1 }}
          budgetEntries={breakdown.entriesInPeriod}
          displayCurrency="USD"
          onOpenBudgetModal={vi.fn()}
          onSaveBudgetChange={vi.fn()}
        />
      </I18nProvider>
    );

    const table = screen.getByRole('table');
    const getRowDateLabels = () =>
      within(table)
        .getAllByRole('row')
        .slice(1) // skip thead row
        .map(
          (row) => row.querySelector('td div > button, td div > span')?.textContent
        );

    // Compact view (days up to today: Dec 11 down to Dec 1)
    const compactLabels = getRowDateLabels();
    expect(compactLabels[0]).toBe(breakdown.days[10].shortLabel); // Dec 11 (Today)
    expect(compactLabels[compactLabels.length - 1]).toBe(
      breakdown.days[0].shortLabel
    ); // Dec 1
    expect(compactLabels).toEqual(
      breakdown.days
        .slice(0, 11)
        .map((d) => d.shortLabel)
        .reverse()
    );

    // Expand to show all 31 days (Dec 31 down to Dec 1)
    await user.click(
      screen.getByRole('button', { name: /show all 31 days/i })
    );
    const allLabels = getRowDateLabels();
    expect(allLabels).toEqual(
      breakdown.days.map((d) => d.shortLabel).reverse()
    );
  });

  it('calls onSelectDay when clicking a day label or row, without triggering on the edit button', async () => {
    const user = userEvent.setup();
    const breakdown = createSampleBreakdown();
    const onSelectDay = vi.fn();

    render(
      <I18nProvider>
        <BudgetBreakdownSection
          budgetBreakdown={breakdown}
          budgetConfig={{ period_type: 'monthly', start_day: 1 }}
          budgetEntries={breakdown.entriesInPeriod}
          displayCurrency="USD"
          onOpenBudgetModal={vi.fn()}
          onSaveBudgetChange={vi.fn()}
          onSelectDay={onSelectDay}
        />
      </I18nProvider>
    );

    const dec5 = breakdown.days.find((d) => d.date === '2026-12-05');
    const dec5Button = screen.getByRole('button', {
      name: new RegExp(`view expenses for ${dec5.shortLabel}`, 'i'),
    });

    await user.click(dec5Button);
    expect(onSelectDay).toHaveBeenCalledTimes(1);
    expect(onSelectDay).toHaveBeenCalledWith('2026-12-05');

    // Clicking another cell in the Dec 5 row also selects that day
    const dec5Row = dec5Button.closest('tr');
    const cells = dec5Row.querySelectorAll('td');
    await user.click(cells[2]); // Spent column
    expect(onSelectDay).toHaveBeenCalledTimes(2);
    expect(onSelectDay).toHaveBeenLastCalledWith('2026-12-05');

    // Clicking the row's add/edit budget button should NOT trigger onSelectDay
    const addBtn = within(dec5Row).getByRole('button', {
      name: new RegExp(`add budget for ${dec5.shortLabel}`, 'i'),
    });
    await user.click(addBtn);
    expect(onSelectDay).toHaveBeenCalledTimes(2);
  });

  it('allows editing and adding budget entries inside a past cycle without corrupting the active cycle total', async () => {
    const user = userEvent.setup();
    const budgetConfig = {
      period_type: 'ongoing',
      start_date: '2026-12-12',
      cycle_id: 'cycle-active',
      started_at: '2026-12-12T10:00:00.001Z',
      history: [
        {
          id: 'cycle-past',
          period_type: 'ongoing',
          start_date: '2026-12-05',
          end_date: '2026-12-12',
          closed_at: '2026-12-12T10:00:00.000Z',
          closed_reason: 'used_up',
        },
      ],
    };
    const budgetEntries = [
      {
        id: 'b-past-1',
        amount: 81000,
        currency: 'MMK',
        entry_date: '2026-12-05',
        note: 'Past initial',
        cycle_id: 'cycle-past',
      },
      {
        id: 'b-active-1',
        amount: 50000,
        currency: 'MMK',
        entry_date: '2026-12-12',
        note: 'Active start',
        cycle_id: 'cycle-active',
        created_at: '2026-12-12T10:00:00.001Z',
      },
    ];

    const breakdown = calculatePeriodBudgetBreakdown({
      allExpenses: [],
      budgetConfig,
      budgetEntries,
      displayCurrency: 'MMK',
      today: '2026-12-12',
    });
    const history = buildBudgetCycleHistory({
      allExpenses: [],
      budgetConfig,
      budgetEntries,
      displayCurrency: 'MMK',
      today: '2026-12-12',
    });
    const onSaveBudgetChange = vi.fn().mockResolvedValue(undefined);

    render(
      <I18nProvider>
        <BudgetBreakdownSection
          budgetBreakdown={breakdown}
          budgetConfig={budgetConfig}
          budgetEntries={budgetEntries}
          cycleHistory={history}
          displayCurrency="MMK"
          onOpenBudgetModal={vi.fn()}
          onSaveBudgetChange={onSaveBudgetChange}
        />
      </I18nProvider>
    );

    // Switch to History and open the Past Cycle
    await user.click(screen.getByRole('button', { name: /history \(1\)/i }));
    await user.click(screen.getByRole('button', { name: /^view$/i }));

    // Actions column + Edit button for Dec 5 and Add button for Dec 7 appear in Past Cycle view
    const table = screen.getByRole('table');
    await user.click(
      within(table).getByRole('button', { name: /edit budget for dec 5/i })
    );
    const amountInput = within(table).getByLabelText(/^amount$/i);
    await user.clear(amountInput);
    await user.type(amountInput, '85000');
    await user.click(within(table).getByRole('button', { name: /^save$/i }));

    expect(onSaveBudgetChange).toHaveBeenCalledTimes(1);
    const editCall = onSaveBudgetChange.mock.calls[0][0];
    expect(editCall.monthly_spending_budget).toBe(50000); // Active cycle total preserved
    expect(
      editCall.spending_budget_entries.find((e) => e.id === 'b-past-1').amount
    ).toBe(85000);

    // Add a new budget entry on Dec 7 inside the Past Cycle
    await user.click(
      within(table).getByRole('button', { name: /add budget for dec 7/i })
    );
    await user.type(within(table).getByLabelText(/^amount$/i), '6000');
    await user.type(within(table).getByLabelText(/^note$/i), 'Kpay 6000');
    await user.click(within(table).getByRole('button', { name: /^save$/i }));

    expect(onSaveBudgetChange).toHaveBeenCalledTimes(2);
    const addCall = onSaveBudgetChange.mock.calls[1][0];
    expect(addCall.monthly_spending_budget).toBe(50000); // Active cycle total still preserved
    const added = addCall.spending_budget_entries.find(
      (e) => e.note === 'Kpay 6000'
    );
    expect(added).toBeDefined();
    expect(added.entry_date).toBe('2026-12-07');
    expect(added.cycle_id).toBe('cycle-past');
  });

  it('requires two-step confirmation to delete a past cycle and surfaces deletion errors cleanly', async () => {
    const user = userEvent.setup();
    const budgetConfig = {
      period_type: 'ongoing',
      start_date: '2026-12-12',
      cycle_id: 'cycle-active',
      started_at: '2026-12-12T10:00:00.001Z',
      history: [
        {
          id: 'cycle-past',
          period_type: 'ongoing',
          start_date: '2026-12-05',
          end_date: '2026-12-12',
          closed_at: '2026-12-12T10:00:00.000Z',
          closed_reason: 'used_up',
        },
      ],
    };
    const budgetEntries = [
      {
        id: 'b-past-1',
        amount: 81000,
        currency: 'MMK',
        entry_date: '2026-12-05',
        note: 'Past initial',
        cycle_id: 'cycle-past',
      },
      {
        id: 'b-active-1',
        amount: 50000,
        currency: 'MMK',
        entry_date: '2026-12-12',
        note: 'Active start',
        cycle_id: 'cycle-active',
        created_at: '2026-12-12T10:00:00.001Z',
      },
    ];
    const breakdown = calculatePeriodBudgetBreakdown({
      allExpenses: [],
      budgetConfig,
      budgetEntries,
      displayCurrency: 'MMK',
      today: '2026-12-12',
    });
    const history = buildBudgetCycleHistory({
      allExpenses: [],
      budgetConfig,
      budgetEntries,
      displayCurrency: 'MMK',
      today: '2026-12-12',
    });

    const onDeleteHistoryCycle = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network error deleting cycle'))
      .mockResolvedValueOnce(undefined);

    render(
      <I18nProvider>
        <BudgetBreakdownSection
          budgetBreakdown={breakdown}
          budgetConfig={budgetConfig}
          budgetEntries={budgetEntries}
          cycleHistory={history}
          displayCurrency="MMK"
          onOpenBudgetModal={vi.fn()}
          onDeleteHistoryCycle={onDeleteHistoryCycle}
          onSaveBudgetChange={vi.fn()}
        />
      </I18nProvider>
    );

    await user.click(screen.getByRole('button', { name: /history \(1\)/i }));

    // 1. First click shows confirmation without calling onDeleteHistoryCycle, and cancel dismisses it
    await user.click(
      screen.getByRole('button', { name: /remove past cycle/i })
    );
    expect(onDeleteHistoryCycle).not.toHaveBeenCalled();

    const cancelBtn = screen.getByRole('button', { name: /cancel delete/i });
    expect(cancelBtn).toBeInTheDocument();
    await user.click(cancelBtn);
    expect(onDeleteHistoryCycle).not.toHaveBeenCalled();
    expect(
      screen.queryByRole('button', { name: /cancel delete/i })
    ).not.toBeInTheDocument();

    // 2. Confirming when delete rejects surfaces the error alert cleanly
    await user.click(
      screen.getByRole('button', { name: /remove past cycle/i })
    );
    await user.click(screen.getByRole('button', { name: /^delete /i }));

    expect(onDeleteHistoryCycle).toHaveBeenCalledTimes(1);
    expect(onDeleteHistoryCycle).toHaveBeenCalledWith('cycle-past');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Network error deleting cycle'
    );

    // 3. Retrying confirmation when delete resolves clears the error alert
    await user.click(
      screen.getByRole('button', { name: /remove past cycle/i })
    );
    await user.click(screen.getByRole('button', { name: /^delete /i }));

    expect(onDeleteHistoryCycle).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
