import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CategoriesModal } from '../components/CategoriesModal.jsx';
import { GoldTransactionModal } from '../components/GoldTransactionModal.jsx';
import { MonthlyBudgetModal } from '../components/MonthlyBudgetModal.jsx';
import { I18nProvider } from '../lib/I18nContext.jsx';

describe('Modal form state preservation across background prop updates', () => {
  it('MonthlyBudgetModal preserves unsaved inputs across background prop updates and preserves add mode on keepOpen edits/deletes', async () => {
    const user = userEvent.setup();
    const initialEntries = [
      {
        id: 'entry-1',
        amount: 200,
        currency: 'USD',
        entry_date: '2026-12-05',
        note: 'Initial budget',
      },
      {
        id: 'entry-2',
        amount: 50,
        currency: 'USD',
        entry_date: '2026-12-06',
        note: 'Bonus top-up',
      },
    ];

    function BudgetHarness() {
      const [isOpen, setIsOpen] = useState(true);
      const [budgetEntries, setBudgetEntries] = useState(initialEntries);
      const [budgetConfig, setBudgetConfig] = useState({
        period_type: 'monthly',
        start_date: null,
        end_date: null,
      });
      const [displayCurrency, setDisplayCurrency] = useState('USD');

      const totalBudget = budgetEntries.reduce(
        (sum, entry) => sum + Number(entry.amount || 0),
        0
      );
      const budgetBreakdown = {
        hasBudget: totalBudget > 0,
        totalBudget,
        entriesInPeriod: budgetEntries,
      };

      return (
        <I18nProvider>
          <button
            type="button"
            onClick={() => {
              setBudgetConfig({
                period_type: 'monthly',
                start_date: null,
                end_date: null,
              });
              setBudgetEntries((prev) => [...prev]);
              setDisplayCurrency('MMK');
            }}
          >
            Trigger background update
          </button>
          <button type="button" onClick={() => setIsOpen((v) => !v)}>
            Toggle modal
          </button>
          <MonthlyBudgetModal
            isOpen={isOpen}
            initialMode="set"
            budgetConfig={budgetConfig}
            budgetEntries={budgetEntries}
            budgetBreakdown={budgetBreakdown}
            displayCurrency={displayCurrency}
            exchangeRates={{ USD: 1, MMK: 4500 }}
            onClose={() => setIsOpen(false)}
            onSave={async (payload) => {
              setBudgetEntries(payload.spending_budget_entries);
              if (!payload.keepOpen) {
                setIsOpen(false);
              }
            }}
          />
        </I18nProvider>
      );
    }

    render(<BudgetHarness />);

    const dialog = screen.getByRole('dialog');
    // Switch from "Set" mode to "Add" mode and type unsaved top-up fields
    const addModeBtn = within(dialog).getByRole('button', {
      name: /add top-up/i,
    });
    await user.click(addModeBtn);
    expect(addModeBtn).toHaveAttribute('aria-pressed', 'true');

    const amountInput = within(dialog).getByLabelText(/add amount/i);
    const noteInput = within(dialog).getByLabelText(/^note/i);
    await user.type(amountInput, '75');
    await user.type(noteInput, 'Unsaved top-up note');

    // Simulate background prop refresh (e.g. sync/midnight/currency update)
    await user.click(
      screen.getByRole('button', { name: /trigger background update/i })
    );

    expect(
      within(dialog).getByRole('button', { name: /add top-up/i })
    ).toHaveAttribute('aria-pressed', 'true');
    expect(within(dialog).getByLabelText(/add amount/i)).toHaveValue(75);
    expect(within(dialog).getByLabelText(/^note/i)).toHaveValue(
      'Unsaved top-up note'
    );

    // Edit an existing recorded entry -> save with keepOpen: true -> must remain in "add" mode
    await user.click(
      within(dialog).getByRole('button', {
        name: /edit budget for initial budget/i,
      })
    );
    const editAmountInput = within(dialog).getByLabelText(/add amount/i);
    await user.clear(editAmountInput);
    await user.type(editAmountInput, '220');
    await user.click(
      within(dialog).getByRole('button', { name: /^save$/i })
    );

    expect(
      within(dialog).getByRole('button', { name: /add top-up/i })
    ).toHaveAttribute('aria-pressed', 'true');
    expect(within(dialog).getByText(/\+\$220\.00/)).toBeInTheDocument();

    // Delete another entry with keepOpen: true -> must remain in "add" mode
    await user.click(
      within(dialog).getByRole('button', {
        name: /remove budget entry bonus top-up/i,
      })
    );
    expect(
      within(dialog).getByRole('button', { name: /add top-up/i })
    ).toHaveAttribute('aria-pressed', 'true');

    // Closing and re-opening re-initializes to initialMode ('set')
    await user.click(screen.getByRole('button', { name: /toggle modal/i }));
    await user.click(screen.getByRole('button', { name: /toggle modal/i }));
    const reopened = screen.getByRole('dialog');
    expect(
      within(reopened).getByRole('button', { name: /set total/i })
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('GoldTransactionModal preserves unsaved weight, price, and note across background prop updates and re-initializes on editingTx id change', async () => {
    const user = userEvent.setup();
    const tx1 = {
      id: 'gold-1',
      tx_type: 'buy',
      purity: '24K (999)',
      weight_yway: 128,
      total_amount: 5000000,
      making_fee: 0,
      currency: 'MMK',
      tx_date: '2026-12-07',
      note: 'Original bar',
      funding_source: 'gold_only',
    };
    const tx2 = {
      id: 'gold-2',
      tx_type: 'sell',
      purity: '22K (916)',
      weight_yway: 64,
      total_amount: 2400000,
      making_fee: 0,
      currency: 'MMK',
      tx_date: '2026-12-08',
      note: 'Second bar',
      funding_source: 'gold_only',
    };

    function GoldHarness() {
      const [editingTx, setEditingTx] = useState(null);
      const [goldPortfolio, setGoldPortfolio] = useState({
        knownPurities: ['24K (999)'],
        purities: [{ purity: '24K (999)', weightYway: 128 }],
      });
      const [goldSettings, setGoldSettings] = useState({
        prices_by_purity: {
          '24K (999)': { currency: 'MMK', price_per_kyat: 5000000 },
        },
      });
      const [savingsGoals, setSavingsGoals] = useState([
        { id: 'g1', name: 'Emergency' },
      ]);

      return (
        <I18nProvider>
          <button
            type="button"
            onClick={() => {
              setGoldPortfolio({
                knownPurities: ['24K (999)', '22K (916)'],
                purities: [{ purity: '24K (999)', weightYway: 256 }],
              });
              setGoldSettings({
                prices_by_purity: {
                  '24K (999)': { currency: 'MMK', price_per_kyat: 6100000 },
                },
              });
              setSavingsGoals([
                { id: 'g1', name: 'Emergency' },
                { id: 'g2', name: 'House' },
              ]);
              setEditingTx((prev) => (prev ? { ...prev } : null));
            }}
          >
            Background gold sync
          </button>
          <button type="button" onClick={() => setEditingTx(tx1)}>
            Load tx1
          </button>
          <button type="button" onClick={() => setEditingTx(tx2)}>
            Load tx2
          </button>
          <GoldTransactionModal
            isOpen
            initialTxType="buy"
            editingTx={editingTx}
            savingsGoals={savingsGoals}
            goldPortfolio={goldPortfolio}
            goldSettings={goldSettings}
            displayCurrency="MMK"
            onClose={vi.fn()}
            onSubmit={vi.fn()}
          />
        </I18nProvider>
      );
    }

    render(<GoldHarness />);
    const dialog = screen.getByRole('dialog');

    const kyatInput = within(dialog).getByLabelText('Kyat');
    const priceInput = within(dialog).getByLabelText(/price per 1 kyat/i);
    const noteInput = within(dialog).getByLabelText(/^note/i);

    await user.type(kyatInput, '2');
    await user.clear(priceInput);
    await user.type(priceInput, '5900000');
    await user.type(noteInput, 'Unsaved gold draft');

    // Background update to goldPortfolio, goldSettings, savingsGoals, and purityChoices
    await user.click(
      screen.getByRole('button', { name: /background gold sync/i })
    );

    expect(within(dialog).getByLabelText('Kyat')).toHaveValue(2);
    expect(within(dialog).getByLabelText(/price per 1 kyat/i)).toHaveValue(
      5900000
    );
    expect(within(dialog).getByLabelText(/^note/i)).toHaveValue(
      'Unsaved gold draft'
    );

    // Switching editingTx to a specific transaction re-initializes
    await user.click(screen.getByRole('button', { name: /load tx1/i }));
    expect(within(dialog).getByLabelText(/^note/i)).toHaveValue('Original bar');

    // Editing note on tx1 survives a same-id reference refresh
    await user.type(within(dialog).getByLabelText(/^note/i), ' edited');
    await user.click(
      screen.getByRole('button', { name: /background gold sync/i })
    );
    expect(within(dialog).getByLabelText(/^note/i)).toHaveValue(
      'Original bar edited'
    );

    // Switching to a different editingTx id re-initializes
    await user.click(screen.getByRole('button', { name: /load tx2/i }));
    expect(within(dialog).getByLabelText(/^note/i)).toHaveValue('Second bar');
  });

  it('CategoriesModal preserves an in-progress edit of one category when deleting another category', async () => {
    const user = userEvent.setup();

    function CategoriesHarness() {
      const [categories, setCategories] = useState([
        { name: 'Coffee', color: '#8b5cf6', icon: 'Coffee' },
        { name: 'Books', color: '#06b6d4', icon: 'BookOpen' },
      ]);

      return (
        <I18nProvider>
          <CategoriesModal
            isOpen
            customCategories={categories}
            expenses={[]}
            onClose={vi.fn()}
            onSaveCategories={async (nextList) => {
              setCategories(nextList);
            }}
          />
        </I18nProvider>
      );
    }

    render(<CategoriesHarness />);
    const dialog = screen.getByRole('dialog', { name: /custom categories/i });

    // Start editing "Coffee" and type a new draft name
    await user.click(
      within(dialog).getByRole('button', { name: /edit category coffee/i })
    );
    const nameInput = within(dialog).getByLabelText(/category name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Morning Brew');

    // Delete "Books" while "Coffee" edit is still in progress
    await user.click(
      within(dialog).getByRole('button', { name: /delete category books/i })
    );
    await user.click(
      within(dialog).getByRole('button', {
        name: /confirm delete category books/i,
      })
    );

    expect(
      within(dialog).queryByText('Books')
    ).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText(/category name/i)).toHaveValue(
      'Morning Brew'
    );
    expect(
      within(dialog).getByText(/editing "coffee"/i)
    ).toBeInTheDocument();
  });
});
