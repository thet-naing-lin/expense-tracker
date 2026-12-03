import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App.jsx';
import { THEME_STORAGE_KEY } from '../lib/theme.js';

vi.mock('../lib/supabaseClient.js', () => ({
  isSupabaseConfigured: false,
  supabase: null,
}));

describe('LedgerFlow App integration (Local Demo mode)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('toggles dark and light themes and persists preference', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Toggle dark mode from AuthView
    const toggleBtn = await screen.findByRole('button', {
      name: /switch to dark mode/i,
    });
    await user.click(toggleBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    // Enter Demo mode and toggle back to light mode from Header
    await user.click(screen.getByRole('button', { name: /preview local demo/i }));
    const lightToggle = screen.getByRole('button', {
      name: /switch to light mode/i,
    });
    await user.click(lightToggle);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });
  it('supports expenses, savings goals, deposits/withdrawals, monthly goal, comparison chart, currency switching, and export', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Enter local demo mode
    const demoButton = await screen.findByRole('button', {
      name: /preview local demo/i,
    });
    await user.click(demoButton);

    expect(screen.getByText('LedgerFlow')).toBeInTheDocument();
    expect(screen.getByText(/Total Spent/i)).toBeInTheDocument();
    expect(screen.getByText(/Total Saved/i)).toBeInTheDocument();
    expect(screen.getByText(/This Month's Spending/i)).toBeInTheDocument();
    expect(screen.getByText('Savings Hub')).toBeInTheDocument();

    // Create a new Savings Goal
    await user.click(screen.getByRole('button', { name: /new savings goal/i }));
    const goalDialog = screen.getByRole('dialog');
    await user.type(within(goalDialog).getByLabelText(/goal name/i), 'Laptop Fund');
    await user.type(within(goalDialog).getByLabelText(/target amount/i), '800');
    await user.click(within(goalDialog).getByRole('button', { name: /create goal/i }));

    expect(screen.getByText('Laptop Fund')).toBeInTheDocument();

    // Deposit into Laptop Fund directly from the Savings Goal card
    const laptopHeading = screen.getByText('Laptop Fund');
    const laptopCard = laptopHeading.closest('article');
    await user.click(within(laptopCard).getByRole('button', { name: /deposit/i }));

    const depositDialog = screen.getByRole('dialog');
    expect(
      within(depositDialog).getByRole('heading', { name: /add savings deposit/i })
    ).toBeInTheDocument();
    await user.type(within(depositDialog).getByLabelText(/amount/i), '200');
    await user.type(within(depositDialog).getByLabelText(/note/i), 'Bonus transfer');
    await user.click(
      within(depositDialog).getByRole('button', { name: /save expense/i })
    );

    expect(within(laptopCard).getByText('$200.00')).toBeInTheDocument();

    // Withdraw 50 USD from Laptop Fund
    await user.click(within(laptopCard).getByRole('button', { name: /withdraw/i }));
    const withdrawDialog = screen.getByRole('dialog');
    expect(
      within(withdrawDialog).getByRole('heading', { name: /withdraw from savings/i })
    ).toBeInTheDocument();
    await user.type(within(withdrawDialog).getByLabelText(/amount/i), '50');
    await user.type(within(withdrawDialog).getByLabelText(/note/i), 'Laptop case');
    await user.click(
      within(withdrawDialog).getByRole('button', { name: /save expense/i })
    );

    expect(within(laptopCard).getByText('$150.00')).toBeInTheDocument();

    // Edit Monthly Savings Goal
    await user.click(screen.getByRole('button', { name: /edit monthly goal/i }));
    const monthlyDialog = screen.getByRole('dialog');
    const monthlyInput = within(monthlyDialog).getByLabelText(/monthly target/i);
    await user.clear(monthlyInput);
    await user.type(monthlyInput, '400');
    await user.click(
      within(monthlyDialog).getByRole('button', { name: /save monthly goal/i })
    );
    expect(screen.getByText(/\$400\.00/)).toBeInTheDocument();

    // Switch chart to Savings vs. Spending comparison view
    await user.click(
      screen.getByRole('button', { name: /savings vs spending chart/i })
    );
    expect(
      screen.getByRole('heading', { name: /savings vs\. spending/i })
    ).toBeInTheDocument();

    // Add a regular spending expense
    const addButtons = screen.getAllByRole('button', { name: /add expense/i });
    await user.click(addButtons[0]);

    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/amount/i), '100');
    await user.click(within(dialog).getByRole('radio', { name: 'USD' }));
    await user.click(within(dialog).getByRole('radio', { name: 'Health' }));
    await user.type(within(dialog).getByLabelText(/note/i), 'Dental checkup');
    await user.click(within(dialog).getByRole('button', { name: /save expense/i }));

    expect(screen.getAllByText('Dental checkup').length).toBeGreaterThan(0);

    // Search notes filter & edit
    const searchInput = screen.getByLabelText(/search notes/i);
    await user.type(searchInput, 'Dental checkup');
    expect(screen.getByText(/Showing/i)).toHaveTextContent('Showing 1 expense');

    const editButtons = screen.getAllByRole('button', {
      name: /edit health expense/i,
    });
    await user.click(editButtons[0]);
    const editDialog = screen.getByRole('dialog');
    const noteInput = within(editDialog).getByLabelText(/note/i);
    await user.clear(noteInput);
    await user.type(noteInput, 'Dental checkup follow-up');
    await user.click(
      within(editDialog).getByRole('button', { name: /save changes/i })
    );
    await user.clear(searchInput);
    await user.type(searchInput, 'Dental checkup follow-up');
    expect(
      screen.getAllByText('Dental checkup follow-up').length
    ).toBeGreaterThan(0);

    // Switch global display currency to MMK and customize rate
    const currencySelect = screen.getByLabelText(/display currency/i);
    await user.selectOptions(currencySelect, 'MMK');

    await user.click(screen.getByRole('button', { name: /currency settings/i }));
    const ratesDialog = screen.getByRole('dialog');
    const mmkInput = within(ratesDialog).getByLabelText(/mmk per 1 usd/i);
    await user.clear(mmkInput);
    await user.type(mmkInput, '5000');
    await user.click(within(ratesDialog).getByRole('button', { name: /save rates/i }));

    expect(screen.getAllByText('500,000 MMK').length).toBeGreaterThan(0);

    // Delete the added expense via confirmation
    const deleteButtons = screen.getAllByRole('button', {
      name: /delete health expense/i,
    });
    await user.click(deleteButtons[0]);
    const confirmDelete = screen.getAllByRole('button', {
      name: /confirm delete expense/i,
    })[0];
    await user.click(confirmDelete);

    expect(
      screen.queryByText('Dental checkup follow-up')
    ).not.toBeInTheDocument();

    // Clear filters and open Export modal
    await user.click(screen.getByRole('button', { name: /^clear filters$/i }));
    await user.click(screen.getByRole('button', { name: /export expenses/i }));
    expect(screen.getByText(/Download CSV/i)).toBeInTheDocument();
    expect(screen.getByText(/Download JSON/i)).toBeInTheDocument();
  });
});
