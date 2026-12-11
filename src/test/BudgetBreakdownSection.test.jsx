import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BudgetBreakdownSection } from '../components/BudgetBreakdownSection.jsx';
import { I18nProvider } from '../lib/I18nContext.jsx';
import { calculatePeriodBudgetBreakdown } from '../lib/expenses.js';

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
});
