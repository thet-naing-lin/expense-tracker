import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App.jsx';
import { CategoryChart } from '../components/CategoryChart.jsx';
import { ExpenseList } from '../components/ExpenseList.jsx';
import { DEFAULT_EXCHANGE_RATES } from '../lib/constants.js';
import { I18nProvider } from '../lib/I18nContext.jsx';
import { LANGUAGE_STORAGE_KEY } from '../lib/i18n.js';
import { THEME_STORAGE_KEY } from '../lib/theme.js';

vi.mock('../lib/supabaseClient.js', () => ({
  isSupabaseConfigured: false,
  supabase: null,
}));

describe('Expense Tracker App integration (Local Demo mode)', () => {
  async function selectDropdownOption(user, trigger, optionName) {
    await user.click(trigger);
    const listbox = await screen.findByRole('listbox');
    await user.click(within(listbox).getByRole('option', { name: optionName }));
  }

  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.documentElement.lang = 'en';
  });

  it('switches UI between English, Burmese, and Chinese and persists preference', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Switch to Burmese on AuthView
    const langSelect = await screen.findByLabelText(/language/i);
    await selectDropdownOption(user, langSelect, /မြန်မာ/i);
    expect(document.documentElement.lang).toBe('my');
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('my');
    expect(
      screen.getByRole('button', { name: /အကောင့်ဝင်ရန်/i })
    ).toBeInTheDocument();

    // Enter Demo mode in Burmese
    await user.click(
      screen.getByRole('button', { name: /စမ်းသပ်စနစ် ကြည့်ရှုရန်/i })
    );
    expect(screen.getByText(/စုစုပေါင်း အသုံးစရိတ်/i)).toBeInTheDocument();
    expect(screen.getByText(/စုငွေစင်တာ/i)).toBeInTheDocument();

    // Switch to Chinese from Header
    const headerLangSelect = screen.getByLabelText(/ဘာသာစကား/i);
    await selectDropdownOption(user, headerLangSelect, /中文/i);
    expect(document.documentElement.lang).toBe('zh');
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('zh');
    expect(screen.getByText(/总支出/i)).toBeInTheDocument();
    expect(screen.getByText(/储蓄中心/i)).toBeInTheDocument();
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

    expect(screen.getByText('Expense Tracker')).toBeInTheDocument();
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
    await selectDropdownOption(user, currencySelect, /^MMK\b/i);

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

  it('creates, edits/renames, logs expenses with, filters, and deletes custom categories', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    // Open Add Expense modal and create a custom category inline via "+ Custom"
    const addButtons = screen.getAllByRole('button', { name: /add expense/i });
    await user.click(addButtons[0]);

    const expenseDialog = screen.getByRole('dialog');
    await user.type(within(expenseDialog).getByLabelText(/amount/i), '45');
    await user.click(
      within(expenseDialog).getByRole('button', { name: /^custom$/i })
    );

    // CategoriesModal opens above ExpenseModal
    const categoriesDialog = screen.getByRole('dialog', {
      name: /custom categories/i,
    });
    await user.type(
      within(categoriesDialog).getByLabelText(/category name/i),
      'Pets'
    );
    await user.click(
      within(categoriesDialog).getByRole('radio', { name: /icon pets/i })
    );
    await user.click(
      within(categoriesDialog).getByRole('button', { name: /add category/i })
    );

    // Creating from ExpenseModal closes CategoriesModal and auto-selects "Pets"
    await waitFor(() => {
      expect(
        within(expenseDialog).getByRole('radio', { name: 'Pets' })
      ).toBeChecked();
    });
    await user.type(within(expenseDialog).getByLabelText(/note/i), 'Cat food');
    await user.click(
      within(expenseDialog).getByRole('button', { name: /save expense/i })
    );

    expect(screen.getAllByText('Cat food').length).toBeGreaterThan(0);

    // Filter by custom category "Pets"
    await selectDropdownOption(
      user,
      screen.getByLabelText(/filter by category/i),
      /^Pets$/i
    );
    expect(screen.getByText(/Showing/i)).toHaveTextContent('Showing 1 expense');

    // Open Categories modal from Header and rename "Pets" -> "Pet Care"
    await user.click(
      screen.getByRole('button', { name: /manage categories/i })
    );
    const manageDialog = screen.getByRole('dialog', {
      name: /custom categories/i,
    });
    await user.click(
      within(manageDialog).getByRole('button', { name: /edit category pets/i })
    );
    const catNameInput = within(manageDialog).getByLabelText(/category name/i);
    await user.clear(catNameInput);
    await user.type(catNameInput, 'Pet Care');
    await user.click(
      within(manageDialog).getByRole('button', {
        name: /save category changes/i,
      })
    );

    expect(within(manageDialog).getByText('Pet Care')).toBeInTheDocument();

    // Remove custom category "Pet Care" (historical expense remains visible)
    await user.click(
      within(manageDialog).getByRole('button', {
        name: /delete category pet care/i,
      })
    );
    await user.click(
      within(manageDialog).getByRole('button', {
        name: /confirm delete category pet care/i,
      })
    );
    expect(
      within(manageDialog).queryByText('Pet Care')
    ).not.toBeInTheDocument();
  });

  it('opens and dismisses the mobile header menu and launches tools from it', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    const brandTitle = screen.getByText('Expense Tracker');
    expect(brandTitle).toHaveClass('truncate');
    expect(screen.getByLabelText(/language/i).closest('.hidden')).toHaveClass(
      'xl:flex'
    );

    const openMenuBtn = screen.getByRole('button', { name: /open menu/i });
    expect(openMenuBtn).toHaveClass('xl:hidden');
    expect(openMenuBtn).toHaveAttribute('aria-expanded', 'false');
    await user.click(openMenuBtn);

    const menu = screen.getByRole('menu');
    expect(menu).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /close menu/i })
    ).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /open menu/i }));
    const reopenedMenu = screen.getByRole('menu');
    await user.click(
      within(reopenedMenu).getByRole('menuitem', {
        name: /currency settings/i,
      })
    );
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('switches language from the mobile header menu', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    await user.click(screen.getByRole('button', { name: /open menu/i }));
    const menu = screen.getByRole('menu');
    await user.click(within(menu).getByText('中文'));

    expect(screen.getByText(/储蓄中心/i)).toBeInTheDocument();
    expect(screen.queryByText(/Savings Hub/i)).not.toBeInTheDocument();
  });

  it('displays day-by-day expenses, groups list by day, and filters by selected day', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    const dailySection = screen.getByRole('region', {
      name: /day-by-day expenses/i,
    });
    expect(dailySection).toBeInTheDocument();
    expect(within(dailySection).getByText(/Avg \/ Active Day/i)).toBeInTheDocument();
    expect(within(dailySection).getByText(/Peak Day/i)).toBeInTheDocument();

    // Expense list starts grouped by day ("By Day" pressed) and toggles to flat "List"
    const byDayBtn = screen.getByRole('button', { name: /^by day$/i });
    const flatListBtn = screen.getByRole('button', { name: /^list$/i });
    expect(byDayBtn).toHaveAttribute('aria-pressed', 'true');
    await user.click(flatListBtn);
    expect(flatListBtn).toHaveAttribute('aria-pressed', 'true');
    await user.click(byDayBtn);
    expect(byDayBtn).toHaveAttribute('aria-pressed', 'true');

    // Click Today's active day row inside Day-by-Day Expenses to drill down to that day
    const todayBadge = within(dailySection).getByText(/^Today$/i, {
      selector: 'span',
    });
    const todayRowButton = todayBadge.closest('button');
    await user.click(todayRowButton);

    expect(
      screen.getAllByText('Shan noodles & iced coffee').length
    ).toBeGreaterThan(0);
    expect(
      screen.queryByText('BTS Skytrain & Grab ride')
    ).not.toBeInTheDocument();

    // Clear day filter via FilterBar chip restores all entries
    await user.click(
      screen.getByRole('button', { name: /clear date filter/i })
    );
    expect(
      screen.getAllByText('BTS Skytrain & Grab ride').length
    ).toBeGreaterThan(0);
  });

  it('closes custom dropdown via Escape inside a modal without dismissing the modal', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    await user.click(screen.getByRole('button', { name: /edit monthly goal/i }));
    const modal = screen.getByRole('dialog');

    const currencyCombobox = within(modal).getByRole('combobox', {
      name: /currency/i,
    });
    await user.click(currencyCombobox);
    const listbox = await screen.findByRole('listbox');
    expect(listbox).toBeInTheDocument();

    // Resizing window while open repositions without throwing Node.contains errors
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });

    // First Escape closes only the dropdown listbox, leaving the modal open
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Selecting option via keyboard arrows + Enter moves USD (index 1) -> MMK (index 0)
    await user.click(currencyCombobox);
    await screen.findByRole('listbox');
    await user.keyboard('{ArrowUp}{Enter}');
    expect(currencyCombobox).toHaveTextContent('MMK');
  });

  it('uses custom calendar popover for expense date selection and Escape dismissal', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    const addButtons = screen.getAllByRole('button', { name: /add expense/i });
    await user.click(addButtons[0]);

    const expenseModal = screen.getByRole('dialog');
    const dateTrigger = within(expenseModal).getByRole('button', {
      name: /^date$/i,
    });
    expect(dateTrigger).toHaveAttribute('aria-haspopup', 'dialog');

    await user.click(dateTrigger);
    const calendarPopover = await screen.findByRole('dialog', {
      name: /select date/i,
    });
    expect(calendarPopover).toBeInTheDocument();

    // First Escape closes only the calendar popover, leaving ExpenseModal open
    await user.keyboard('{Escape}');
    expect(
      screen.queryByRole('dialog', { name: /select date/i })
    ).not.toBeInTheDocument();
    expect(expenseModal).toBeInTheDocument();

    // Navigate to previous month and select day 15
    await user.click(dateTrigger);
    const reopenedCalendar = await screen.findByRole('dialog', {
      name: /select date/i,
    });
    await user.click(
      within(reopenedCalendar).getByRole('button', { name: /previous month/i })
    );
    const day15Cells = within(reopenedCalendar).getAllByRole('gridcell', {
      name: /\b15\b/,
    });
    await user.click(day15Cells[0]);

    expect(
      screen.queryByRole('dialog', { name: /select date/i })
    ).not.toBeInTheDocument();
    expect(dateTrigger).toHaveTextContent(/\b15\b/);

    // Reopen and pick Today shortcut
    await user.click(dateTrigger);
    const calForToday = await screen.findByRole('dialog', {
      name: /select date/i,
    });
    await user.click(within(calForToday).getByRole('button', { name: /^today$/i }));
    expect(
      screen.queryByRole('dialog', { name: /select date/i })
    ).not.toBeInTheDocument();
  });

  it('toggles quick This Month / All Months filter pills cleanly', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    const quickGroup = screen.getByRole('group', {
      name: /quick month filter/i,
    });
    const thisMonthBtn = within(quickGroup).getByRole('button', {
      name: /this month/i,
    });
    const allMonthsBtn = within(quickGroup).getByRole('button', {
      name: /all months/i,
    });

    expect(allMonthsBtn).toHaveAttribute('aria-pressed', 'true');
    expect(thisMonthBtn).toHaveAttribute('aria-pressed', 'false');

    await user.click(thisMonthBtn);
    expect(thisMonthBtn).toHaveAttribute('aria-pressed', 'true');
    expect(allMonthsBtn).toHaveAttribute('aria-pressed', 'false');

    await user.click(allMonthsBtn);
    expect(allMonthsBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('paginates large expense lists while keeping full day groups intact and shows chart range toggle', async () => {
    const user = userEvent.setup();
    const manyExpenses = [
      { id: 'e1', amount: 10, currency: 'USD', category: 'Food', expense_date: '2026-12-04', note: 'Item 1' },
      { id: 'e2', amount: 15, currency: 'USD', category: 'Food', expense_date: '2026-12-03', note: 'Item 2' },
      { id: 'e3', amount: 20, currency: 'USD', category: 'Food', expense_date: '2026-12-03', note: 'Item 3 same day' },
      { id: 'e4', amount: 25, currency: 'USD', category: 'Bills', expense_date: '2026-12-02', note: 'Item 4' },
      { id: 'e5', amount: 30, currency: 'USD', category: 'Health', expense_date: '2026-12-01', note: 'Item 5' },
    ];

    render(
      <I18nProvider>
        <ExpenseList
          expenses={manyExpenses}
          allExpensesCount={manyExpenses.length}
          filterResetKey="ALL"
          pageSize={2}
          displayCurrency="USD"
          exchangeRates={DEFAULT_EXCHANGE_RATES}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
          onOpenAdd={vi.fn()}
          onClearFilters={vi.fn()}
        />
      </I18nProvider>
    );

    // Item 2 & Item 3 share 2026-12-03, so grouped page extends cleanly through Item 3 (3 of 5 shown)
    expect(screen.getAllByText('Item 1').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Item 3 same day').length).toBeGreaterThan(0);
    expect(screen.queryByText('Item 4')).not.toBeInTheDocument();
    expect(screen.getByText('Showing 3 of 5')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /show 2 more/i }));
    expect(screen.getAllByText('Item 4').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Item 5').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Showing \d+ of \d+/)).not.toBeInTheDocument();

    // Multi-month comparison chart shows 6M / 12M / All switcher when > 6 months exist
    const eightMonths = Array.from({ length: 8 }, (_, idx) => ({
      month: `2026-0${idx + 1}`,
      label: `M${idx + 1}`,
      spent: 100 + idx * 10,
      saved: 50,
    }));

    render(
      <I18nProvider>
        <CategoryChart
          breakdown={[]}
          total={0}
          monthlyComparison={eightMonths}
          displayCurrency="USD"
        />
      </I18nProvider>
    );

    await user.click(
      screen.getByRole('button', { name: /savings vs spending chart/i })
    );
    const rangeGroup = screen.getByRole('group', {
      name: /monthly comparison range/i,
    });
    const btn6m = within(rangeGroup).getByRole('button', { name: '6M' });
    const btn12m = within(rangeGroup).getByRole('button', { name: '12M' });
    expect(btn12m).toHaveAttribute('aria-pressed', 'true');
    await user.click(btn6m);
    expect(btn6m).toHaveAttribute('aria-pressed', 'true');
  });

  it('provides mobile bottom tabs and tablet segmented tabs defaulting to Expenses', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole('button', { name: /preview local demo/i }));

    const mobileNav = screen.getByRole('navigation', { name: /mobile navigation/i });
    const tabletNav = screen.getByRole('navigation', { name: /tablet view sections/i });

    expect(
      within(mobileNav).getByRole('button', { name: /expenses/i })
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      within(tabletNav).getByRole('button', { name: /expenses/i })
    ).toHaveAttribute('aria-pressed', 'true');

    // Switch to Analytics via mobile bottom bar and verify both bars stay in sync
    await user.click(within(mobileNav).getByRole('button', { name: /analytics/i }));
    expect(
      within(mobileNav).getByRole('button', { name: /analytics/i })
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      within(tabletNav).getByRole('button', { name: /analytics/i })
    ).toHaveAttribute('aria-pressed', 'true');

    // Switch to All via tablet segmented bar
    await user.click(within(tabletNav).getByRole('button', { name: /^all$/i }));
    expect(
      within(tabletNav).getByRole('button', { name: /^all$/i })
    ).toHaveAttribute('aria-pressed', 'true');
    // Mobile bar treats 'all' as 'expenses'
    expect(
      within(mobileNav).getByRole('button', { name: /expenses/i })
    ).toHaveAttribute('aria-pressed', 'true');

    // Mobile dock Add button opens Add Expense modal
    await user.click(within(mobileNav).getByRole('button', { name: /add expense/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
