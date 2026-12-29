import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

  afterEach(() => {
    vi.useRealTimers();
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
  it('renders summary cards, savings hub, and opens import/export modal in demo mode', async () => {
    const user = userEvent.setup();
    render(<App />);

    const demoButton = await screen.findByRole('button', {
      name: /preview local demo/i,
    });
    await user.click(demoButton);

    expect(screen.getAllByText('Expense Tracker').length).toBeGreaterThan(0);
    const summarySection = screen.getByRole('region', {
      name: /spending and savings summary/i,
    });
    const scrollContainer = within(summarySection).getByTestId(
      'summary-scroll-container'
    );
    expect(scrollContainer).toHaveClass('overflow-x-auto');
    expect(scrollContainer).toHaveClass('lg:grid-cols-4');
    expect(
      within(summarySection).queryByText(/top category/i)
    ).not.toBeInTheDocument();
    expect(
      within(summarySection).getByText(/swipe or scroll for more/i)
    ).toBeInTheDocument();
    expect(
      within(summarySection).getByRole('button', {
        name: /scroll summary right/i,
      })
    ).toBeInTheDocument();
    expect(
      within(summarySection).queryByText(/today's spending/i)
    ).not.toBeInTheDocument();
    expect(within(summarySection).getByText(/Total Spent/i)).toBeInTheDocument();
    expect(within(summarySection).getByText(/Total Saved/i)).toBeInTheDocument();
    expect(
      within(summarySection).getByText(/This Month's Spending/i)
    ).toBeInTheDocument();
    expect(screen.getByText('Savings Hub')).toBeInTheDocument();

    // Open unified Import / Export modal
    await user.click(
      screen.getByRole('button', { name: /import or export expenses/i })
    );
    expect(await screen.findByText(/Download CSV/i)).toBeInTheDocument();
    expect(screen.getByText(/Download JSON/i)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /import/i })).toBeInTheDocument();
  });

  it('creates a savings goal, records deposits and withdrawals, updates monthly goal, and toggles comparison chart', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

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
    expect(screen.getAllByText(/\$400\.00/).length).toBeGreaterThan(0);

    // Switch to Analytics tab and toggle Savings vs. Spending comparison view
    const sidebar = screen.getByTestId('desktop-sidebar');
    await user.click(within(sidebar).getByRole('button', { name: /^analytics$/i }));
    await user.click(
      await screen.findByRole('button', { name: /savings vs spending chart/i })
    );
    expect(
      screen.getByRole('heading', { name: /savings vs\. spending/i })
    ).toBeInTheDocument();
  });

  it('adds, searches, edits, and deletes a spending expense', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    // Add a regular spending expense
    const addButtons = screen.getAllByRole('button', { name: /add expense/i });
    await user.click(addButtons[0]);

    const dialog = await screen.findByRole('dialog');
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

    // Clear filters restores demo entries
    await user.click(screen.getByRole('button', { name: /^clear filters$/i }));
    expect(
      screen.getAllByText('Shan noodles & iced coffee').length
    ).toBeGreaterThan(0);
  });

  it('switches display currency to MMK and applies customized exchange rate', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    // Switch global display currency to MMK and customize rate (1 USD = 5000 MMK)
    const currencySelect = screen.getByLabelText(/display currency/i);
    await selectDropdownOption(user, currencySelect, /^MMK\b/i);

    await user.click(screen.getByRole('button', { name: /currency settings/i }));
    const ratesDialog = screen.getByRole('dialog');
    const mmkInput = within(ratesDialog).getByLabelText(/mmk per 1 usd/i);
    await user.clear(mmkInput);
    await user.type(mmkInput, '5000');
    await user.click(within(ratesDialog).getByRole('button', { name: /save rates/i }));

    // Demo's $500.00 monthly budget converts to 2,500,000 MMK at 5,000 MMK/USD
    expect(screen.getAllByText('2,500,000 MMK').length).toBeGreaterThan(0);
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
    const categoriesDialog = await screen.findByRole('dialog', {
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
    await user.click(screen.getByRole('button', { name: /^filters/i }));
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

    const brandTitle = screen.getAllByText('Expense Tracker')[0];
    expect(brandTitle).toHaveClass('truncate');
    expect(screen.getByLabelText(/language/i).closest('.hidden')).toHaveClass(
      'lg:flex'
    );

    const openMenuBtn = screen.getByRole('button', { name: /open menu/i });
    expect(openMenuBtn).toHaveClass('lg:hidden');
    expect(openMenuBtn).toHaveAttribute('aria-expanded', 'false');
    await user.click(openMenuBtn);

    const menu = screen.getByRole('menu');
    expect(menu).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /close menu/i })
    ).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    // Clicking the backdrop outside the menu closes it
    await user.click(screen.getByRole('button', { name: /open menu/i }));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    await user.click(screen.getByTestId('mobile-menu-backdrop'));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    // Clicking another header element outside the menu also closes it
    await user.click(screen.getByRole('button', { name: /open menu/i }));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    await user.click(brandTitle);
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

    const sidebar = screen.getByTestId('desktop-sidebar');
    await user.click(within(sidebar).getByRole('button', { name: /^analytics$/i }));
    const dailySection = await screen.findByRole('region', {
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

    // Select a day directly via FilterBar's Day picker and clear via All Days
    await user.click(screen.getByRole('button', { name: /^filters/i }));
    const dayFilterTrigger = screen.getByRole('button', {
      name: /filter by day/i,
    });
    expect(dayFilterTrigger).toHaveTextContent(/all days/i);
    await user.click(dayFilterTrigger);
    const dayDialog = screen.getByRole('dialog', { name: /select date/i });
    await user.click(within(dayDialog).getByRole('button', { name: /^today$/i }));

    expect(
      screen.getAllByText('Shan noodles & iced coffee').length
    ).toBeGreaterThan(0);
    expect(
      screen.queryByText('BTS Skytrain & Grab ride')
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /filter by day/i }));
    const clearDialog = screen.getByRole('dialog', { name: /select date/i });
    await user.click(
      within(clearDialog).getByRole('button', { name: /all days/i })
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

    // Summary uses compact horizontal scroll on Expenses tab and expanded grid (no scroll) on Analytics tab
    const summarySection = screen.getByRole('region', {
      name: /spending and savings summary/i,
    });
    const scrollContainer = within(summarySection).getByTestId(
      'summary-scroll-container'
    );
    expect(scrollContainer).toHaveClass('overflow-x-auto');
    expect(scrollContainer).not.toHaveClass('snap-mandatory');
    expect(scrollContainer).not.toHaveClass('scroll-smooth');
    expect(scrollContainer.firstElementChild).toHaveClass('p-3');
    expect(
      within(summarySection).getByText(/swipe or scroll for more/i)
    ).toBeInTheDocument();

    // Switch to Budget via mobile bottom bar and verify both bars stay in sync
    await user.click(within(mobileNav).getByRole('button', { name: /budget/i }));
    expect(
      within(mobileNav).getByRole('button', { name: /budget/i })
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      within(tabletNav).getByRole('button', { name: /budget/i })
    ).toHaveAttribute('aria-pressed', 'true');

    // Switch to Analytics via mobile bottom bar and verify horizontal scroll turns off + expanded padding
    await user.click(within(mobileNav).getByRole('button', { name: /analytics/i }));
    expect(scrollContainer).not.toHaveClass('overflow-x-auto');
    expect(scrollContainer).toHaveClass('grid-cols-1');
    expect(scrollContainer.firstElementChild).toHaveClass('p-4');
    expect(
      within(summarySection).queryByText(/swipe or scroll for more/i)
    ).not.toBeInTheDocument();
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

    // Mobile dock Add button is centered (3rd of 5 buttons) and opens Add Expense modal
    const mobileButtons = within(mobileNav).getAllByRole('button');
    expect(mobileButtons).toHaveLength(5);
    expect(mobileButtons[2]).toHaveAccessibleName(/add expense/i);
    await user.click(mobileButtons[2]);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('records, updates, edits inline from the budget table, uses Weekly and Ongoing cycles without 2-week option, and clears budget', async () => {
    vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-12-06T12:00:00'));

    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    // Demo starts with $500.00 monthly budget shown on This Month's Spending & Budget Breakdown
    expect(screen.getAllByText('$500.00').length).toBeGreaterThan(0);

    // Edit Spending Budget to 600,000 MMK and confirm 2 Weeks option is removed
    await user.click(
      screen.getByRole('button', { name: /edit monthly budget/i })
    );
    const budgetDialog = await screen.findByRole('dialog', {
      name: /spending budget/i,
    });
    expect(
      within(budgetDialog).queryByRole('radio', { name: /2 weeks/i })
    ).not.toBeInTheDocument();

    const amountInput = within(budgetDialog).getByLabelText(/planned budget/i);
    await user.clear(amountInput);
    await user.type(amountInput, '600000');

    const currencyCombobox = within(budgetDialog).getByRole('combobox', {
      name: /currency/i,
    });
    await selectDropdownOption(user, currencyCombobox, /^MMK\b/i);

    await user.click(
      within(budgetDialog).getByRole('button', { name: /save budget/i })
    );

    // Switch display currency to MMK and confirm 600,000 MMK budget shows
    await selectDropdownOption(
      user,
      screen.getByLabelText(/display currency/i),
      /^MMK\b/i
    );
    expect(screen.getAllByText('600,000 MMK').length).toBeGreaterThan(0);

    // Reopen and switch to Weekly cycle + Add Top-Up (+150,000 MMK -> 750,000 MMK)
    await user.click(
      screen.getByRole('button', { name: /edit monthly budget/i })
    );
    const cycleDialog = screen.getByRole('dialog', {
      name: /spending budget/i,
    });
    await user.click(within(cycleDialog).getByRole('radio', { name: /weekly/i }));
    await user.click(
      within(cycleDialog).getByRole('button', { name: /add top-up/i })
    );
    const topUpInput = within(cycleDialog).getByLabelText(/add amount/i);
    await user.type(topUpInput, '150000');
    await user.type(
      within(cycleDialog).getByLabelText(/note/i),
      'Week boost'
    );
    await user.click(
      within(cycleDialog).getByRole('button', { name: /add to budget/i })
    );

    expect(screen.getByText(/This Week's Spending/i)).toBeInTheDocument();
    expect(screen.getAllByText('750,000 MMK').length).toBeGreaterThan(0);

    // Verify breakdown defaults to Day by Day and edit budget directly inside the budget table
    const breakdownSection = screen.getByRole('region', {
      name: /week & day budget breakdown/i,
    });
    expect(
      within(breakdownSection).getByRole('button', { name: /day by day/i })
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      within(breakdownSection).getByRole('button', { name: /week by week/i })
    ).toHaveAttribute('aria-pressed', 'false');
    const budgetTable = within(breakdownSection).getByRole('table');
    expect(budgetTable).toBeInTheDocument();

    const editDec1Button = within(budgetTable).getByRole('button', {
      name: /edit budget for dec 1/i,
    });
    await user.click(editDec1Button);

    const inlineAmount = within(budgetTable).getByLabelText(/^amount$/i);
    await user.clear(inlineAmount);
    await user.type(inlineAmount, '700000');
    await user.click(
      within(budgetTable).getByRole('button', { name: /^save$/i })
    );

    expect(screen.getAllByText('850,000 MMK').length).toBeGreaterThan(0);

    await user.click(
      within(breakdownSection).getByRole('button', { name: /week by week/i })
    );
    expect(within(breakdownSection).getByText(/Week 1/i)).toBeInTheDocument();

    // Switch to Ongoing (open-ended, no end date) cycle
    await user.click(
      screen.getByRole('button', { name: /edit monthly budget/i })
    );
    const ongoingDialog = screen.getByRole('dialog', {
      name: /spending budget/i,
    });
    await user.click(
      within(ongoingDialog).getByRole('radio', { name: /ongoing/i })
    );
    expect(
      within(ongoingDialog).queryByLabelText(/cycle end/i)
    ).not.toBeInTheDocument();
    expect(
      within(ongoingDialog).getByText(/open-ended from/i)
    ).toBeInTheDocument();
    await user.click(
      within(ongoingDialog).getByRole('button', { name: /save budget/i })
    );
    expect(screen.getByText(/Ongoing Spending/i)).toBeInTheDocument();

    // Add a future-dated Week 2 entry (e.g. 100,000 MMK) and click Week 2's Edit button
    await user.click(
      screen.getByRole('button', { name: /edit monthly budget/i })
    );
    const week2AddDialog = screen.getByRole('dialog', {
      name: /spending budget/i,
    });
    await user.click(
      within(week2AddDialog).getByRole('button', { name: /add top-up/i })
    );
    await user.type(
      within(week2AddDialog).getByLabelText(/add amount/i),
      '100000'
    );
    const dateBtn = within(week2AddDialog).getByRole('button', {
      name: /^date$/i,
    });
    await user.click(dateBtn);
    const calDialog = await screen.findByRole('dialog', {
      name: /select date/i,
    });
    const day25 = within(calDialog).getAllByRole('gridcell', {
      name: /\b25\b/,
    })[0];
    await user.click(day25);
    await user.click(
      within(week2AddDialog).getByRole('button', { name: /add to budget/i })
    );

    const updatedBreakdown = screen.getByRole('region', {
      name: /week & day budget breakdown/i,
    });
    const addedBadge = within(updatedBreakdown).getByText(/\+100,000 MMK added/i);
    const targetWeekRow = addedBadge.closest('[role="listitem"]');
    const week2EditBtn = within(targetWeekRow).getByRole('button', {
      name: /add budget for week/i,
    });
    await user.click(week2EditBtn);
    const weekEditDialog = screen.getByRole('dialog', {
      name: /spending budget/i,
    });
    expect(
      within(weekEditDialog).getByLabelText(/add amount/i)
    ).toHaveValue(100000);
    expect(
      within(weekEditDialog).getByText(/\+100,000 MMK/)
    ).toBeInTheDocument();
    await user.click(
      within(weekEditDialog).getByRole('button', { name: /^cancel$/i })
    );

    // Clear the cycle budget and verify header no longer has a budget button while budget controls still reopen the dialog
    await user.click(
      screen.getByRole('button', { name: /edit monthly budget/i })
    );
    const reopenDialog = screen.getByRole('dialog', {
      name: /spending budget/i,
    });
    await user.click(within(reopenDialog).getByRole('button', { name: /^clear$/i }));

    expect(
      screen.queryByRole('button', { name: /^spending budget$/i })
    ).not.toBeInTheDocument();

    const setBudgetButtons = screen.getAllByRole('button', {
      name: /set monthly budget/i,
    });
    expect(setBudgetButtons.length).toBeGreaterThan(0);

    await user.click(setBudgetButtons[0]);
    expect(
      screen.getByRole('dialog', { name: /spending budget/i })
    ).toBeInTheDocument();
  });

  it('tracks monthly savings separately from other/extra savings in monthly goal progress', async () => {
    vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-12-06T12:00:00'));

    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    const savingsSection = screen.getByRole('region', {
      name: /savings goals and monthly progress/i,
    });

    // Demo starts with $220 monthly saved ($120 Emergency + $100 Trip) + $75 extra saved ($295 total)
    expect(
      within(savingsSection).getByText(/Monthly saved: \$220\.00/i)
    ).toBeInTheDocument();
    expect(
      within(savingsSection).getByText(/\$80\.00 to go/i)
    ).toBeInTheDocument();

    // Deposit $50 as Other / Extra into Emergency Fund
    const emergencyHeading = within(savingsSection).getByText('Emergency Fund');
    const emergencyCard = emergencyHeading.closest('article');
    await user.click(within(emergencyCard).getByRole('button', { name: /deposit/i }));

    const depositDialog = screen.getByRole('dialog');
    await user.type(within(depositDialog).getByLabelText(/amount/i), '50');
    await user.click(
      within(depositDialog).getByRole('radio', { name: /other \/ extra/i })
    );
    await user.type(within(depositDialog).getByLabelText(/note/i), 'Uncle gift');
    await user.click(
      within(depositDialog).getByRole('button', { name: /save expense/i })
    );

    // Monthly goal still needs $80.00 (monthly saved unchanged at $220), while extra increases to $125
    expect(
      within(savingsSection).getByText(/Monthly saved: \$220\.00/i)
    ).toBeInTheDocument();
    expect(
      within(savingsSection).getByText(/\$80\.00 to go/i)
    ).toBeInTheDocument();
    expect(
      within(savingsSection).getByText(/Other \/ Extra: \$125\.00/i)
    ).toBeInTheDocument();
    // Transaction list displays the Extra badge
    expect(screen.getAllByText(/^Extra$/i).length).toBeGreaterThan(0);

    // Dual-color pot breakdown renders on Emergency Fund card
    expect(
      within(emergencyCard).getByText(/Monthly:\s*\$370\b/i)
    ).toBeInTheDocument();
    expect(
      within(emergencyCard).getByText(/Extra:\s*\$125\b/i)
    ).toBeInTheDocument();

    // Monthly Goal History renders across months with active progress format ($220 / $300)
    expect(
      within(savingsSection).getByText(/monthly goal history/i)
    ).toBeInTheDocument();
    expect(
      within(savingsSection).getByText(
        (_content, node) =>
          node?.tagName === 'P' &&
          /\$220\.00\s*\/\s*\$300\.00/i.test(node.textContent || '')
      )
    ).toBeInTheDocument();

    // Lowering Monthly Goal to $200 turns both Nov ($250) and Dec ($220) into a 2-month streak
    await user.click(
      within(savingsSection).getByRole('button', { name: /edit monthly goal/i })
    );
    const goalDialog = screen.getByRole('dialog');
    const targetInput = within(goalDialog).getByLabelText(/monthly target/i);
    await user.clear(targetInput);
    await user.type(targetInput, '200');
    await user.click(
      within(goalDialog).getByRole('button', { name: /save monthly goal/i })
    );
    expect(
      within(savingsSection).getByText(/2-month streak/i)
    ).toBeInTheDocument();
    expect(
      within(savingsSection).getByText(/2\/2 months hit/i)
    ).toBeInTheDocument();

    // Comparison chart shows Monthly Saved & Extra Saved stacked legend
    const sidebar = screen.getByTestId('desktop-sidebar');
    await user.click(within(sidebar).getByRole('button', { name: /^analytics$/i }));
    await user.click(
      await screen.findByRole('button', { name: /savings vs spending chart/i })
    );
    const chartSection = screen.getByRole('region', {
      name: /spending breakdown and savings comparison/i,
    });
    expect(within(chartSection).getByText(/monthly saved/i)).toBeInTheDocument();
    expect(within(chartSection).getByText(/extra saved/i)).toBeInTheDocument();

    // Contextual All / Monthly / Extra filter pills appear when Savings category is selected
    await user.click(screen.getByRole('button', { name: /^filters/i }));
    await selectDropdownOption(
      user,
      screen.getByLabelText(/filter by category/i),
      /^Savings$/i
    );
    const sourceFilterGroup = screen.getByRole('group', {
      name: /filter by saving source/i,
    });
    await user.click(within(sourceFilterGroup).getByRole('button', { name: /^extra$/i }));
    expect(screen.getByText(/Showing/i)).toHaveTextContent('Showing 2 expenses');
    expect(screen.getAllByText('Uncle gift').length).toBeGreaterThan(0);
    expect(screen.queryByText('Trip fund allocation')).not.toBeInTheDocument();
  });

  it('records full income and auto-splits between Savings and Spending Budget, then syncs edits and deletion', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    // Switch display currency to MMK to mirror 40,000 MMK pocket money workflow
    await selectDropdownOption(
      user,
      screen.getByLabelText(/display currency/i),
      /^MMK\b/i
    );

    // Open Add Expense and jump directly via "Received money instead? Record Income"
    const addButtons = screen.getAllByRole('button', { name: /add expense/i });
    await user.click(addButtons[0]);
    const expenseDialog = screen.getByRole('dialog');
    await user.click(
      within(expenseDialog).getByRole('button', {
        name: /received money instead\? record income/i,
      })
    );

    const incomeDialog = await screen.findByRole('dialog', {
      name: /record income/i,
    });
    await user.type(within(incomeDialog).getByLabelText(/^amount$/i), '40000');
    await user.click(
      within(incomeDialog).getByRole('button', { name: /50% \/ 50%/i })
    );
    expect(
      within(incomeDialog).getByLabelText(/save \(savings\)/i)
    ).toHaveValue(20000);
    expect(
      within(incomeDialog).getByLabelText(/set aside \(spending\)/i)
    ).toHaveValue(20000);

    await user.type(
      within(incomeDialog).getByLabelText(/note/i),
      'December pocket money'
    );
    await user.click(
      within(incomeDialog).getByRole('button', { name: /save income/i })
    );

    // Income & Splits lives in the Budget tab (hidden on Expenses, block on Budget, hidden md:block on All)
    const incomeSection = screen.getByRole('region', {
      name: /income & splits/i,
    });
    expect(incomeSection.parentElement).toHaveClass('hidden');
    expect(incomeSection.parentElement).not.toHaveClass('xl:block');

    const mobileNav = screen.getByRole('navigation', {
      name: /mobile navigation/i,
    });
    await user.click(within(mobileNav).getByRole('button', { name: /budget/i }));
    expect(incomeSection.parentElement).toHaveClass('block');
    expect(incomeSection.parentElement).not.toHaveClass('hidden');

    const tabletNav = screen.getByRole('navigation', {
      name: /tablet view sections/i,
    });
    await user.click(within(tabletNav).getByRole('button', { name: /^all$/i }));
    expect(incomeSection.parentElement).toHaveClass('hidden', 'md:block');

    await user.click(within(mobileNav).getByRole('button', { name: /budget/i }));

    expect(
      within(incomeSection).getByText('+40,000 MMK')
    ).toBeInTheDocument();
    expect(
      within(incomeSection).getByText('Saved 20,000 MMK')
    ).toBeInTheDocument();
    expect(
      within(incomeSection).getByText('Spending 20,000 MMK')
    ).toBeInTheDocument();

    // Linked Savings deposit (20,000 MMK) appears in transaction history and Spending Budget increased by 20,000 MMK
    expect(
      screen.getAllByText(/Pocket Money: December pocket money/i).length
    ).toBeGreaterThan(0);
    expect(screen.getAllByText('2,270,000 MMK').length).toBeGreaterThan(0); // $500 (2,250,000 MMK) + 20,000 MMK

    // Edit income to 50,000 MMK (25,000 saved / 25,000 spending) and verify linked budget & record sync
    await user.click(
      within(incomeSection).getByRole('button', {
        name: /edit income pocket money/i,
      })
    );
    const editIncomeDialog = screen.getByRole('dialog', {
      name: /edit income/i,
    });
    const amtInput = within(editIncomeDialog).getByLabelText(/^amount$/i);
    await user.clear(amtInput);
    await user.type(amtInput, '50000');
    await user.click(
      within(editIncomeDialog).getByRole('button', { name: /50% \/ 50%/i })
    );
    await user.click(
      within(editIncomeDialog).getByRole('button', { name: /save changes/i })
    );

    expect(
      within(incomeSection).getByText('+50,000 MMK')
    ).toBeInTheDocument();
    expect(screen.getAllByText('2,275,000 MMK').length).toBeGreaterThan(0); // 2,250,000 + 25,000

    // Delete the income record and confirm linked split entries are cleaned up
    await user.click(
      within(incomeSection).getByRole('button', {
        name: /delete income pocket money/i,
      })
    );
    await user.click(
      within(incomeSection).getByRole('button', {
        name: /confirm delete income pocket money/i,
      })
    );

    expect(
      within(incomeSection).queryByText('+50,000 MMK')
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Pocket Money: December pocket money/i)
    ).not.toBeInTheDocument();
    expect(screen.getAllByText('2,250,000 MMK').length).toBeGreaterThan(0);
  });

  it('records a linked spending expense and budget top-up in one step when withdrawing from savings', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    const summarySection = screen.getByRole('region', {
      name: /spending and savings summary/i,
    });
    const parseUsd = (text) => Number(text.replace(/[^0-9.-]/g, ''));

    const spentCard = within(summarySection)
      .getByText(/Total Spent/i)
      .closest('article');
    const savedCard = within(summarySection)
      .getByText(/Total Saved/i)
      .closest('article');

    const initialSpent = parseUsd(
      within(spentCard).getByText(/^\$/).textContent
    );
    const initialSaved = parseUsd(
      within(savedCard).getByText(/^\$/).textContent
    );

    // Withdraw $50 directly from Emergency Fund card
    const emergencyCard = screen.getByText('Emergency Fund').closest('article');
    await user.click(
      within(emergencyCard).getByRole('button', { name: /withdraw/i })
    );

    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/^amount$/i), '50');
    await user.click(within(dialog).getByRole('radio', { name: 'USD' }));

    // Enable single combined checkbox "Also record as spending & fund budget" -> choose Food
    await user.click(
      within(dialog).getByLabelText(/also record as spending & fund budget/i)
    );
    const spendCatGroup = within(dialog).getByRole('radiogroup', {
      name: /spending category/i,
    });
    await user.click(within(spendCatGroup).getByRole('radio', { name: 'Food' }));
    await user.type(within(dialog).getByLabelText(/note/i), 'Emergency lunch');
    await user.click(
      within(dialog).getByRole('button', { name: /save expense/i })
    );

    // Total Spent increased by $50 and Total Saved decreased by $50
    const updatedSpent = parseUsd(
      within(spentCard).getByText(/^\$/).textContent
    );
    const updatedSaved = parseUsd(
      within(savedCard).getByText(/^\$/).textContent
    );
    expect(updatedSpent).toBeCloseTo(initialSpent + 50, 2);
    expect(updatedSaved).toBeCloseTo(initialSaved - 50, 2);

    // Budget increased from $500.00 to $550.00
    expect(within(summarySection).getByText('$550.00')).toBeInTheDocument();

    // Both the Savings Withdrawal and the Food Expense appear with the note
    expect(
      screen.getAllByText('Emergency lunch').length
    ).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByText(/Withdrawal, expense & budget top-up recorded/i)
    ).toBeInTheDocument();

    // Delete the Savings Withdrawal row and verify the linked budget top-up is removed too
    const deleteSavingsButtons = screen.getAllByRole('button', {
      name: /delete savings expense/i,
    });
    await user.click(deleteSavingsButtons[0]);
    await user.click(
      screen.getAllByRole('button', { name: /confirm delete expense/i })[0]
    );

    const savedAfterDelete = parseUsd(
      within(savedCard).getByText(/^\$/).textContent
    );
    expect(savedAfterDelete).toBeCloseTo(initialSaved, 2);
    expect(within(summarySection).queryByText('$550.00')).not.toBeInTheDocument();
    expect(within(summarySection).getByText('$500.00')).toBeInTheDocument();
  });

  it('prevents withdrawing from empty General Savings and guides user to a funded savings pot', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    const addButtons = screen.getAllByRole('button', { name: /add expense/i });
    await user.click(addButtons[0]);

    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/^amount$/i), '50');
    await user.click(within(dialog).getByRole('radio', { name: 'USD' }));
    await user.click(within(dialog).getByRole('radio', { name: 'Savings' }));
    await user.click(within(dialog).getByRole('radio', { name: /withdraw/i }));

    // General Savings starts with $0.00 in demo; submitting while General Savings is selected should block with a clear hint
    await user.click(
      within(dialog).getByRole('button', { name: /save expense/i })
    );

    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      /General Savings only has \$0\.00 available/i
    );

    // Selecting Emergency Fund ($445.00) lets the withdrawal succeed and deducts from Emergency Fund
    const potCombobox = within(dialog).getByRole('combobox', {
      name: /destination pot \/ goal/i,
    });
    await selectDropdownOption(user, potCombobox, /Emergency Fund/i);
    await user.click(
      within(dialog).getByRole('button', { name: /save expense/i })
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const emergencyCard = screen.getByText('Emergency Fund').closest('article');
    expect(within(emergencyCard).getByText('$395.00')).toBeInTheDocument();
  });

  it('locks background page scrolling while modals or the mobile header menu are open', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );
    expect(document.documentElement.style.overflow).toBe('');

    // Open Add Expense modal -> background scroll locked
    const addButtons = screen.getAllByRole('button', { name: /add expense/i });
    await user.click(addButtons[0]);
    const expenseModal = screen.getByRole('dialog');
    expect(document.documentElement.style.overflow).toBe('hidden');
    expect(document.documentElement.style.overscrollBehavior).toBe('none');
    expect(expenseModal).toHaveClass('overscroll-none');

    // Open stacked Categories modal from inside ExpenseModal -> remains locked
    await user.click(
      within(expenseModal).getByRole('button', { name: /manage/i })
    );
    expect(screen.getAllByRole('dialog')).toHaveLength(2);
    expect(document.documentElement.style.overflow).toBe('hidden');

    // Close Categories modal -> ExpenseModal is still open, so background stays locked
    await user.click(
      screen.getByRole('button', { name: /close categories modal/i })
    );
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(document.documentElement.style.overflow).toBe('hidden');

    // Close ExpenseModal -> background scroll unlocked
    await user.click(
      within(expenseModal).getByRole('button', { name: /close modal/i })
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.documentElement.style.overflow).toBe('');

    // Open mobile header menu -> background scroll locked; close -> unlocked
    await user.click(
      screen.getByRole('button', { name: /open menu/i })
    );
    expect(document.documentElement.style.overflow).toBe('hidden');
    await user.click(screen.getByTestId('mobile-menu-backdrop'));
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('preserves and restores each tab scroll position when switching mobile tabs', async () => {
    const user = userEvent.setup();
    let mockScrollY = 0;
    const origScrollY = Object.getOwnPropertyDescriptor(window, 'scrollY');
    const scrollToSpy = vi
      .spyOn(window, 'scrollTo')
      .mockImplementation((arg1, arg2) => {
        if (typeof arg1 === 'object' && arg1 !== null) {
          mockScrollY = arg1.top ?? 0;
        } else if (typeof arg2 === 'number') {
          mockScrollY = arg2;
        }
      });

    Object.defineProperty(window, 'scrollY', {
      configurable: true,
      get: () => mockScrollY,
    });

    try {
      render(<App />);

      await user.click(
        await screen.findByRole('button', { name: /preview local demo/i })
      );

      const mobileNav = screen.getByRole('navigation', {
        name: /mobile navigation/i,
      });

      // Scroll down on Expenses tab, then switch to Budget
      mockScrollY = 920;
      await user.click(within(mobileNav).getByRole('button', { name: /budget/i }));
      expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 0, behavior: 'auto' });
      expect(mockScrollY).toBe(0);

      // Scroll inside Budget, switch to Savings, then return to Expenses
      mockScrollY = 240;
      await user.click(within(mobileNav).getByRole('button', { name: /savings/i }));
      expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 0, behavior: 'auto' });

      await user.click(within(mobileNav).getByRole('button', { name: /expenses/i }));
      expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 920, behavior: 'auto' });
      expect(mockScrollY).toBe(920);

      // Returning to Budget restores Budget's scroll position (240)
      await user.click(within(mobileNav).getByRole('button', { name: /budget/i }));
      expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 240, behavior: 'auto' });
      expect(mockScrollY).toBe(240);

      // Tapping the already-active tab smoothly scrolls back to top
      await user.click(within(mobileNav).getByRole('button', { name: /budget/i }));
      expect(scrollToSpy).toHaveBeenLastCalledWith({
        top: 0,
        behavior: 'smooth',
      });
    } finally {
      scrollToSpy.mockRestore();
      if (origScrollY) {
        Object.defineProperty(window, 'scrollY', origScrollY);
      } else {
        delete window.scrollY;
      }
    }
  });

  it('ends an over-budget ongoing cycle, starts a fresh cycle, and lets the user inspect past cycle history', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    // Switch to Ongoing cycle with a $10.00 budget so demo expenses exceed it
    await user.click(
      screen.getByRole('button', { name: /edit monthly budget/i })
    );
    const budgetDialog = await screen.findByRole('dialog', {
      name: /spending budget/i,
    });
    await user.click(
      within(budgetDialog).getByRole('radio', { name: /ongoing/i })
    );
    const amountInput = within(budgetDialog).getByLabelText(/planned budget/i);
    await user.clear(amountInput);
    await user.type(amountInput, '10');
    await user.click(
      within(budgetDialog).getByRole('button', { name: /save budget/i })
    );

    const breakdownSection = screen.getByRole('region', {
      name: /week & day budget breakdown/i,
    });
    expect(
      within(breakdownSection).getByText(/add a top-up or end this cycle/i)
    ).toBeInTheDocument();

    // End current cycle and start a new Ongoing cycle today with $250.00
    await user.click(
      within(breakdownSection).getByRole('button', {
        name: /end cycle & start new/i,
      })
    );

    const endDialog = await screen.findByRole('dialog', {
      name: /end cycle & start new/i,
    });
    await user.type(
      within(endDialog).getByLabelText(/starting budget/i),
      '250'
    );
    await user.click(
      within(endDialog).getByRole('button', {
        name: /end & start new cycle/i,
      })
    );

    // Active cycle should now show $250.00 budget and $0.00 spent
    expect(
      within(breakdownSection).getAllByText('$250.00').length
    ).toBeGreaterThan(0);
    expect(within(breakdownSection).getByText('0.0%')).toBeInTheDocument();

    // Open Past Cycles History (1) and inspect the archived cycle
    await user.click(
      within(breakdownSection).getByRole('button', { name: /history \(1\)/i })
    );
    expect(
      within(breakdownSection).getAllByText('$10.00').length
    ).toBeGreaterThan(0);

    await user.click(
      within(breakdownSection).getByRole('button', { name: /^view$/i })
    );
    expect(
      within(breakdownSection).getByText(/past cycle/i)
    ).toBeInTheDocument();

    // Return to Active cycle
    await user.click(
      within(breakdownSection).getByRole('button', { name: /back to active/i })
    );
    expect(
      within(breakdownSection).getAllByText('$250.00').length
    ).toBeGreaterThan(0);

    // Delete archived history cycle
    await user.click(
      within(breakdownSection).getByRole('button', { name: /history \(1\)/i })
    );
    await user.click(
      within(breakdownSection).getByRole('button', {
        name: /remove past cycle/i,
      })
    );
    await user.click(
      within(breakdownSection).getByRole('button', {
        name: /^delete /i,
      })
    );
    expect(
      within(breakdownSection).queryByRole('button', { name: /history/i })
    ).not.toBeInTheDocument();
  });

  it('navigates from a budget day row to that day in the expense table', async () => {
    const user = userEvent.setup();
    const scrollIntoViewSpy = vi.fn();
    const originalScrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoViewSpy;

    try {
      render(<App />);

      await user.click(
        await screen.findByRole('button', { name: /preview local demo/i })
      );

      // Switch to Budget tab on mobile/tablet navigation first
      const mobileNav = screen.getByRole('navigation', {
        name: /mobile navigation/i,
      });
      await user.click(
        within(mobileNav).getByRole('button', { name: /budget/i })
      );
      expect(
        within(mobileNav).getByRole('button', { name: /budget/i })
      ).toHaveAttribute('aria-pressed', 'true');

      // Click the first (most recent / Today) day in the budget breakdown table
      const breakdownSection = screen.getByRole('region', {
        name: /week & day budget breakdown/i,
      });
      const budgetTable = within(breakdownSection).getByRole('table');
      const viewDayButtons = within(budgetTable).getAllByRole('button', {
        name: /view expenses for/i,
      });
      await user.click(viewDayButtons[0]);

      // Switches to Expenses tab, filters expenses to that day, and scrolls to the expense section
      expect(
        within(mobileNav).getByRole('button', { name: /expenses/i })
      ).toHaveAttribute('aria-pressed', 'true');
      expect(
        screen.getByRole('button', { name: /clear date filter/i })
      ).toBeInTheDocument();
      expect(
        screen.getAllByText(/shan noodles & iced coffee/i).length
      ).toBeGreaterThan(0);
      expect(
        screen.queryByText(/bts skytrain & grab ride/i)
      ).not.toBeInTheDocument();
      expect(scrollIntoViewSpy).toHaveBeenCalledWith({
        behavior: 'smooth',
        block: 'start',
      });
    } finally {
      Element.prototype.scrollIntoView = originalScrollIntoView;
    }
  });

  it('shows budget table additions inside the expense list, supports filtering/toggling, and allows editing or deleting them', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    // Switch currency to MMK
    await selectDropdownOption(
      user,
      screen.getByLabelText(/display currency/i),
      /^MMK\b/i
    );

    const summarySection = screen.getByRole('region', {
      name: /spending and savings summary/i,
    });
    const spentCard = within(summarySection)
      .getByText(/Total Spent/i)
      .closest('article');
    const spentBefore = spentCard.textContent;

    // Add a 6,000 MMK budget top-up directly in the Budget Breakdown table
    const breakdownSection = screen.getByRole('region', {
      name: /week & day budget breakdown/i,
    });
    const budgetTable = within(breakdownSection).getByRole('table');
    const addOrEditButtons = within(budgetTable).getAllByRole('button', {
      name: /budget for/i,
    });
    await user.click(addOrEditButtons[0]);

    const inlineAmount = within(budgetTable).getByLabelText(/^amount$/i);
    await user.clear(inlineAmount);
    await user.type(inlineAmount, '6000');
    const inlineNote = within(budgetTable).getByLabelText(/^note$/i);
    await user.clear(inlineNote);
    await user.type(inlineNote, 'Kpay leftover 6000');
    await user.click(within(budgetTable).getByRole('button', { name: /^save$/i }));

    // Budget entry now appears in the Expense list with +6,000 MMK, without changing Total Spent
    const expenseSection = screen.getByRole('region', {
      name: /expense transactions/i,
    });
    expect(
      within(expenseSection).getAllByText('Kpay leftover 6000').length
    ).toBeGreaterThan(0);
    expect(
      within(expenseSection).getAllByText('+6,000 MMK').length
    ).toBeGreaterThan(0);
    expect(spentCard.textContent).toBe(spentBefore);

    // Toggle budget entries off & back on via the ExpenseList Budget toggle button
    const toggleBudgetBtn = within(expenseSection).getByRole('button', {
      name: /show budget additions in list/i,
    });
    expect(toggleBudgetBtn).toHaveAttribute('aria-pressed', 'true');
    await user.click(toggleBudgetBtn);
    expect(toggleBudgetBtn).toHaveAttribute('aria-pressed', 'false');
    expect(
      within(expenseSection).queryByText('Kpay leftover 6000')
    ).not.toBeInTheDocument();

    await user.click(toggleBudgetBtn);
    expect(
      within(expenseSection).getAllByText('Kpay leftover 6000').length
    ).toBeGreaterThan(0);

    // Filter by Budget category
    await user.click(screen.getByRole('button', { name: /^filters/i }));
    await selectDropdownOption(
      user,
      screen.getByLabelText(/filter by category/i),
      /^Budget$/i
    );
    expect(
      within(expenseSection).getAllByText('Kpay leftover 6000').length
    ).toBeGreaterThan(0);

    // Search for the budget note and edit it directly from the Expense list
    await user.type(screen.getByLabelText(/search notes/i), 'Kpay leftover');
    expect(screen.getByText(/Showing/i)).toHaveTextContent('Showing 1 expense');

    const editBudgetBtns = within(expenseSection).getAllByRole('button', {
      name: /edit budget entry/i,
    });
    await user.click(editBudgetBtns[0]);
    const budgetDialog = await screen.findByRole('dialog', {
      name: /spending budget/i,
    });
    const modalAmount = within(budgetDialog).getByLabelText(/add amount/i);
    await user.clear(modalAmount);
    await user.type(modalAmount, '7500');
    await user.click(
      within(budgetDialog).getByRole('button', { name: /^save$/i })
    );

    expect(
      within(expenseSection).getAllByText('+7,500 MMK').length
    ).toBeGreaterThan(0);

    // Delete the budget entry from the Expense list
    const deleteBudgetBtns = within(expenseSection).getAllByRole('button', {
      name: /delete budget entry/i,
    });
    await user.click(deleteBudgetBtns[0]);
    await user.click(
      within(expenseSection).getAllByRole('button', {
        name: /confirm delete budget entry/i,
      })[0]
    );

    expect(
      within(expenseSection).queryByText('Kpay leftover 6000')
    ).not.toBeInTheDocument();
    expect(
      within(expenseSection).queryByText('+7,500 MMK')
    ).not.toBeInTheDocument();
  });

  it('combines linked Income split rows into one row in the expense list and deletes both halves together', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    await selectDropdownOption(
      user,
      screen.getByLabelText(/display currency/i),
      /^MMK\b/i
    );

    await user.click(screen.getByRole('button', { name: /record income/i }));
    const incomeDialog = screen.getByRole('dialog', { name: /record income/i });
    await user.type(within(incomeDialog).getByLabelText(/^amount$/i), '40000');
    await user.click(within(incomeDialog).getByRole('radio', { name: 'MMK' }));
    await user.click(
      within(incomeDialog).getByRole('button', { name: /50% \/ 50%/i })
    );
    await user.type(
      within(incomeDialog).getByLabelText(/note/i),
      'Counter split 40k'
    );
    await user.click(
      within(incomeDialog).getByRole('button', { name: /save income/i })
    );

    const expenseSection = screen.getByRole('region', {
      name: /expense transactions/i,
    });

    // Combined Income Split row shows +40,000 MMK and Saved/Budget badges without duplicate rows
    // (2 matches total = mobile card + desktop table row)
    expect(
      within(expenseSection).getAllByText('Pocket Money: Counter split 40k')
    ).toHaveLength(2);
    expect(
      within(expenseSection).getAllByText('+40,000 MMK').length
    ).toBeGreaterThanOrEqual(2);
    expect(
      within(expenseSection).getAllByText(/Saved: \+20,000 MMK/i).length
    ).toBeGreaterThanOrEqual(2);
    expect(
      within(expenseSection).getAllByText(/Budget: \+20,000 MMK/i).length
    ).toBeGreaterThanOrEqual(2);

    // Filtering by Budget still isolates the +20,000 MMK budget top-up row
    await user.click(screen.getByRole('button', { name: /^filters/i }));
    await selectDropdownOption(
      user,
      screen.getByLabelText(/filter by category/i),
      /^Budget$/i
    );
    expect(
      within(expenseSection).getAllByText('+20,000 MMK').length
    ).toBeGreaterThanOrEqual(2);
    expect(
      within(expenseSection).queryByText('+40,000 MMK')
    ).not.toBeInTheDocument();

    // Reset category filter to ALL and delete the combined Income Split row directly from the Expense list
    await selectDropdownOption(
      user,
      screen.getByLabelText(/filter by category/i),
      /^All Categories$/i
    );
    await user.click(
      within(expenseSection).getAllByRole('button', {
        name: /delete income split/i,
      })[0]
    );
    await user.click(
      within(expenseSection).getAllByRole('button', {
        name: /confirm delete income split/i,
      })[0]
    );

    expect(
      within(expenseSection).queryByText('Pocket Money: Counter split 40k')
    ).not.toBeInTheDocument();
  });

  it('syncs savings goal and source back to Income & Splits when editing a linked savings deposit', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    // Record income split into General Savings (Extra) + Spending Budget
    await user.click(screen.getByRole('button', { name: /record income/i }));
    const incomeDialog = screen.getByRole('dialog', { name: /record income/i });
    await user.type(within(incomeDialog).getByLabelText(/^amount$/i), '400');
    await user.click(
      within(incomeDialog).getByRole('button', { name: /50% \/ 50%/i })
    );
    await user.type(
      within(incomeDialog).getByLabelText(/note/i),
      'Macbook linked deposit'
    );
    await user.click(
      within(incomeDialog).getByRole('button', { name: /save income/i })
    );

    // Filter Transaction History by Savings so the linked deposit appears as an editable deposit entry
    await user.click(screen.getByRole('button', { name: /^filters/i }));
    await selectDropdownOption(
      user,
      screen.getByLabelText(/filter by category/i),
      /^Savings$/i
    );

    const expenseSection = screen.getByRole('region', {
      name: /expense transactions/i,
    });
    expect(
      within(expenseSection).getAllByText('Pocket Money: Macbook linked deposit')
        .length
    ).toBeGreaterThanOrEqual(1);

    await user.click(
      within(expenseSection).getAllByRole('button', {
        name: /edit savings expense/i,
      })[0]
    );

    const editExpenseDialog = screen.getByRole('dialog');
    await user.click(
      within(editExpenseDialog).getByRole('radio', { name: /monthly saving/i })
    );
    await selectDropdownOption(
      user,
      within(editExpenseDialog).getByRole('combobox', {
        name: /destination pot \/ goal/i,
      }),
      /Emergency Fund/i
    );
    await user.click(
      within(editExpenseDialog).getByRole('button', { name: /save changes/i })
    );

    // Income & Splits should reflect the updated goal badge and open Edit Income with Emergency Fund preselected
    const incomeSection = screen.getByRole('region', {
      name: /income & splits/i,
    });
    expect(
      within(incomeSection).getByText(/Saved \$200\.00 → Emergency Fund/i)
    ).toBeInTheDocument();

    await user.click(
      within(incomeSection).getByRole('button', {
        name: /edit income pocket money/i,
      })
    );
    const editIncomeDialog = screen.getByRole('dialog', {
      name: /edit income/i,
    });
    expect(
      within(editIncomeDialog).getByRole('radio', { name: /monthly saving/i })
    ).toHaveAttribute('aria-checked', 'true');
    expect(
      within(editIncomeDialog).getByRole('combobox', {
        name: /destination pot \/ goal/i,
      })
    ).toHaveTextContent(/Emergency Fund/i);
  });

  it('imports CSV and JSON backups from the unified Import / Export modal and mobile menu', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    // Open mobile/tablet/laptop menu and launch Import Data directly to Import tab
    await user.click(screen.getByRole('button', { name: /open menu/i }));
    const menu = screen.getByRole('menu');
    await user.click(
      within(menu).getByRole('menuitem', { name: /import data/i })
    );

    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByRole('tab', { name: /^import$/i })
    ).toHaveAttribute('aria-selected', 'true');

    const csvFile = new File(
      [
        'date,category,amount,currency,note\n2026-12-05,Food,18.5,USD,Imported ramen dinner\n2026-12-06,Transport,5,USD,Imported bus fare',
      ],
      'imported-expenses.csv',
      { type: 'text/csv' }
    );
    const fileInput = within(dialog).getByTestId('import-file-input');
    await user.upload(fileInput, csvFile);

    expect(
      await within(dialog).findByText('imported-expenses.csv')
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/2 expenses/i)).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', { name: /import 2 records/i })
    );

    expect(await screen.findByText(/Imported 2 records/i)).toBeInTheDocument();
    expect(
      screen.getAllByText('Imported ramen dinner').length
    ).toBeGreaterThan(0);
    expect(screen.getAllByText('Imported bus fare').length).toBeGreaterThan(0);

    // Re-importing the exact same CSV defaults to skipping both duplicates
    await user.click(
      screen.getByRole('button', { name: /import or export expenses/i })
    );
    const reopened = screen.getByRole('dialog');
    await user.click(within(reopened).getByRole('tab', { name: /^import$/i }));
    await user.upload(
      within(reopened).getByTestId('import-file-input'),
      csvFile
    );
    expect(
      await within(reopened).findByText(/2 matching records will be skipped/i)
    ).toBeInTheDocument();
    expect(
      within(reopened).getByRole('button', { name: /nothing new to import/i })
    ).toBeDisabled();
  });

  it('migrates full JSON backups including savings goals, gold vault, custom categories, and settings', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    await user.click(
      screen.getByRole('button', { name: /import or export expenses/i })
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('tab', { name: /^import$/i }));

    const migrationPayload = {
      backup_version: 2,
      display_currency: 'USD',
      exchange_rates: { USD: 1, MMK: 4500, THB: 35, SGD: 1.35, TWD: 32 },
      savings_goals: [
        {
          id: 'old-goal-house',
          name: 'House Downpayment',
          target_amount: 5000,
          currency: 'USD',
          color: '#8b5cf6',
        },
      ],
      expenses: [
        {
          id: 'old-exp-sav',
          date: '2026-12-10',
          category: 'Savings',
          entry_type: 'deposit',
          savings_goal_id: 'old-goal-house',
          savings_goal_name: 'House Downpayment',
          savings_source: 'monthly',
          original_amount: 350,
          original_currency: 'USD',
          note: 'Migrated house savings',
        },
      ],
      incomes: [
        {
          id: 'old-inc-1',
          date: '2026-12-10',
          source: 'Year-End Bonus',
          original_amount: 1000,
          original_currency: 'USD',
          saved_amount: 350,
          spending_amount: 650,
          savings_source: 'monthly',
          savings_goal_id: 'old-goal-house',
          savings_goal_name: 'House Downpayment',
          linked_savings_expense_id: 'old-exp-sav',
          note: 'Migrated bonus income',
        },
      ],
      gold_transactions: [
        {
          id: 'old-gold-1',
          tx_type: 'buy',
          weight_yway: 16,
          purity: '16ပဲရည် (24K)',
          total_amount: 720000,
          making_fee: 0,
          currency: 'MMK',
          funding_source: 'gold_only',
          tx_date: '2026-12-11',
          note: 'Migrated 2 pae bar',
        },
      ],
      settings: {
        custom_categories: [
          { name: 'Gym', color: '#14b8a6', icon: 'Dumbbell' },
        ],
        gold_settings: {
          target_yway: 256,
          prices_by_purity: {
            '16ပဲရည် (24K)': { price_per_kyat: 5900000, currency: 'MMK' },
          },
        },
      },
    };

    const jsonFile = new File(
      [JSON.stringify(migrationPayload)],
      'full-account-backup.json',
      { type: 'application/json' }
    );
    await user.upload(within(dialog).getByTestId('import-file-input'), jsonFile);

    expect(
      await within(dialog).findByText('full-account-backup.json')
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/1 goal/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/1 gold tx/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/^Workspace settings$/i)).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', { name: /import 4 records/i })
    );

    expect(await screen.findByText(/Imported 4 records/i)).toBeInTheDocument();
    expect(screen.getByText('House Downpayment')).toBeInTheDocument();
    expect(screen.getAllByText('Year-End Bonus').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Migrated 2 pae bar/i).length).toBeGreaterThan(0);

    // Custom category "Gym" from migrated settings should now appear in filter options
    await user.click(screen.getByRole('button', { name: /^filters/i }));
    await user.click(screen.getByLabelText(/filter by category/i));
    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).getByRole('option', { name: /^Gym$/i })).toBeInTheDocument();
  });

  it('opens Account & Data modal, requires CLEAR confirmation to clear data, and can restore demo data', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    // Open Account & Data via desktop Account menu (👤 ▾)
    const accountMenuBtn = screen.getByRole('button', {
      name: /account menu/i,
    });
    await user.click(accountMenuBtn);
    const desktopMenu = screen.getByRole('menu', { name: /account menu/i });
    expect(
      within(desktopMenu).getByRole('menuitem', { name: /exit demo/i })
    ).toBeInTheDocument();
    await user.click(
      within(desktopMenu).getByRole('menuitem', { name: /account & data/i })
    );
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByRole('heading', { name: /account & data/i })
    ).toBeInTheDocument();
    // Delete Account is hidden in Demo mode
    expect(
      within(dialog).queryByRole('button', { name: /delete account permanently/i })
    ).not.toBeInTheDocument();

    const clearBtn = within(dialog).getByRole('button', {
      name: /^clear data$/i,
    });
    expect(clearBtn).toBeDisabled();

    await user.click(
      within(dialog).getByRole('radio', { name: /full reset/i })
    );
    await user.type(within(dialog).getByLabelText(/type clear to confirm/i), 'CLEAR');
    expect(clearBtn).toBeEnabled();
    await user.click(clearBtn);

    expect(
      await screen.findByText(/All workspace data cleared\./i)
    ).toBeInTheDocument();
    expect(screen.getByText(/no expenses recorded yet/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /import csv \/ json/i })
    ).toBeInTheDocument();

    // Reopen from mobile/tablet menu and restore sample demo data
    await user.click(screen.getByRole('button', { name: /open menu/i }));
    const menu = screen.getByRole('menu');
    await user.click(
      within(menu).getByRole('menuitem', { name: /account & data/i })
    );
    const reopened = screen.getByRole('dialog');
    await user.click(
      within(reopened).getByRole('button', { name: /restore sample demo data/i })
    );

    expect(
      await screen.findByText(/Sample demo data restored\./i)
    ).toBeInTheDocument();
    expect(
      screen.getAllByText('Shan noodles & iced coffee').length
    ).toBeGreaterThan(0);
  });

  it('connects a Savings Hub deposit to a new or existing unallocated income and syncs deletion', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    // 1. Deposit from Savings Hub connected to a New Income (with optional total received > deposit)
    const emergencyHeading = screen.getByText('Emergency Fund');
    const emergencyCard = emergencyHeading.closest('article');
    await user.click(within(emergencyCard).getByRole('button', { name: /deposit/i }));

    const depositDialog = screen.getByRole('dialog');
    await user.type(within(depositDialog).getByLabelText(/^amount$/i), '200');
    await user.click(
      within(depositDialog).getByRole('button', { name: /more options/i })
    );
    await user.click(
      within(depositDialog).getByRole('radio', { name: /new income/i })
    );
    await user.click(
      within(depositDialog).getByRole('button', { name: /^salary$/i })
    );
    await user.type(
      within(depositDialog).getByLabelText(/total received \(optional\)/i),
      '500'
    );
    expect(
      within(depositDialog).getByText(
        /Income \$500\.00 → Saved \$200\.00 · Unallocated \$300\.00/i
      )
    ).toBeInTheDocument();
    await user.type(
      within(depositDialog).getByLabelText(/note/i),
      'December salary deposit'
    );
    await user.click(
      within(depositDialog).getByRole('button', { name: /save expense/i })
    );

    const incomeSection = screen.getByRole('region', {
      name: /income & splits/i,
    });
    expect(
      within(incomeSection).getByText(/Saved \$200\.00 → Emergency Fund/i)
    ).toBeInTheDocument();
    expect(
      within(incomeSection).getByText(/Unallocated \$300\.00/i)
    ).toBeInTheDocument();

    const expenseSection = screen.getByRole('region', {
      name: /expense transactions/i,
    });
    expect(
      within(expenseSection).getAllByText(/From Income · Salary/i).length
    ).toBeGreaterThanOrEqual(1);

    // 2. Record an unallocated income, then link a Savings deposit to that Existing Income
    await user.click(screen.getByRole('button', { name: /record income/i }));
    const incomeDialog = await screen.findByRole('dialog', {
      name: /record income/i,
    });
    await user.type(within(incomeDialog).getByLabelText(/^amount$/i), '600');
    await user.click(
      within(incomeDialog).getByRole('button', { name: /^freelance$/i })
    );
    await user.type(
      within(incomeDialog).getByLabelText(/note/i),
      'Side project payout'
    );
    await user.click(
      within(incomeDialog).getByRole('button', { name: /save income/i })
    );

    const updatedEmergencyCard = screen
      .getByText('Emergency Fund')
      .closest('article');
    await user.click(
      within(updatedEmergencyCard).getByRole('button', { name: /deposit/i })
    );
    const secondDepositDialog = screen.getByRole('dialog');
    await user.click(
      within(secondDepositDialog).getByRole('button', { name: /more options/i })
    );
    await user.click(
      within(secondDepositDialog).getByRole('radio', { name: /existing income/i })
    );
    await selectDropdownOption(
      user,
      within(secondDepositDialog).getByRole('combobox', {
        name: /choose income record/i,
      }),
      /Freelance/i
    );

    // Exceeding unallocated balance is prevented
    await user.type(
      within(secondDepositDialog).getByLabelText(/^amount$/i),
      '700'
    );
    await user.click(
      within(secondDepositDialog).getByRole('button', { name: /save expense/i })
    );
    expect(
      within(secondDepositDialog).getByRole('alert')
    ).toHaveTextContent(/exceeds this income's unallocated balance/i);

    const secondAmountInput = within(secondDepositDialog).getByLabelText(/^amount$/i);
    await user.clear(secondAmountInput);
    await user.type(secondAmountInput, '250');
    await user.type(
      within(secondDepositDialog).getByLabelText(/note/i),
      'Freelance reserve'
    );
    await user.click(
      within(secondDepositDialog).getByRole('button', { name: /save expense/i })
    );

    expect(
      within(incomeSection).getByText(/Saved \$250\.00 → Emergency Fund/i)
    ).toBeInTheDocument();
    expect(
      within(incomeSection).getByText(/Unallocated \$350\.00/i)
    ).toBeInTheDocument();

    // Deleting the linked deposit resets that income's Saved split back to Unallocated
    await user.type(screen.getByLabelText(/search notes/i), 'Freelance reserve');
    await user.click(
      within(expenseSection).getAllByRole('button', {
        name: /delete savings expense/i,
      })[0]
    );
    await user.click(
      within(expenseSection).getAllByRole('button', {
        name: /confirm delete expense/i,
      })[0]
    );
    expect(
      within(incomeSection).queryByText(/Saved \$250\.00 → Emergency Fund/i)
    ).not.toBeInTheDocument();
    expect(
      within(incomeSection).getByText(/Unallocated \$600\.00/i)
    ).toBeInTheDocument();
  });

  it('deducts a standalone savings deposit from the spending budget, syncs edits, and restores on delete', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    // Switch currency to MMK
    const currencySelect = screen.getByRole('combobox', {
      name: /display currency/i,
    });
    await selectDropdownOption(user, currencySelect, /MMK/);

    // Set active spending budget to 100,000 MMK
    const budgetSection = document.querySelector('[data-tour="budget-section"]');
    await user.click(
      screen.getByRole('button', { name: /edit monthly budget/i })
    );
    const budgetModal = await screen.findByRole('dialog', {
      name: /spending budget/i,
    });
    const budgetAmountInput = within(budgetModal).getByLabelText(
      /planned budget/i
    );
    await user.clear(budgetAmountInput);
    await user.type(budgetAmountInput, '100000');
    await selectDropdownOption(
      user,
      within(budgetModal).getByRole('combobox', { name: /currency/i }),
      /^MMK\b/i
    );
    await user.click(
      within(budgetModal).getByRole('button', { name: /save budget/i })
    );
    expect(within(budgetSection).getAllByText(/100,000 MMK/).length).toBeGreaterThan(0);

    // Open Add Expense -> Savings -> Deposit -> Standalone / Cash -> check Deduct from Spending Budget
    const addButtons = screen.getAllByRole('button', { name: /add expense/i });
    await user.click(addButtons[0]);
    const dialog = await screen.findByRole('dialog');

    await user.click(within(dialog).getByRole('radio', { name: 'Savings' }));
    await user.type(within(dialog).getByLabelText(/^amount$/i), '10000');
    await user.type(
      within(dialog).getByLabelText(/note/i),
      'Move budget to savings'
    );

    await user.click(
      within(dialog).getByRole('button', { name: /more options/i })
    );
    const deductCheckbox = within(dialog).getByRole('checkbox', {
      name: /also deduct from spending budget/i,
    });
    await user.click(deductCheckbox);
    expect(
      within(dialog).getByText(/Budget: 100,000 MMK → 90,000 MMK/)
    ).toBeInTheDocument();

    // Prevent deducting more than total budget
    const amountInput = within(dialog).getByLabelText(/^amount$/i);
    await user.clear(amountInput);
    await user.type(amountInput, '120000');
    await user.click(within(dialog).getByRole('button', { name: /save expense/i }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      /cannot deduct more than your spending budget/i
    );

    await user.clear(amountInput);
    await user.type(amountInput, '10000');
    await user.click(within(dialog).getByRole('button', { name: /save expense/i }));

    // Budget drops from 100,000 MMK to 90,000 MMK
    expect(within(budgetSection).getAllByText(/90,000 MMK/).length).toBeGreaterThan(0);
    expect(within(budgetSection).getAllByText(/-10,000 MMK moved/).length).toBeGreaterThan(0);

    // Expense list folds deduction badge onto the savings deposit row
    const expenseSection = screen.getByRole('region', {
      name: /expense transactions/i,
    });
    await user.type(screen.getByLabelText(/search notes/i), 'Move budget to savings');
    expect(
      within(expenseSection).getAllByText(/Budget: -10,000 MMK/).length
    ).toBeGreaterThan(0);

    // Editing the deposit updates the budget deduction (100,000 - 25,000 = 75,000)
    await user.click(
      within(expenseSection).getAllByRole('button', {
        name: /edit savings expense/i,
      })[0]
    );
    const editDialog = await screen.findByRole('dialog');
    expect(
      within(editDialog).getByText(/linked to a spending budget deduction/i)
    ).toBeInTheDocument();
    const editAmountInput = within(editDialog).getByLabelText(/^amount$/i);
    await user.clear(editAmountInput);
    await user.type(editAmountInput, '25000');
    await user.click(
      within(editDialog).getByRole('button', { name: /save changes/i })
    );
    expect(within(budgetSection).getAllByText(/75,000 MMK/).length).toBeGreaterThan(0);

    // Deleting the deposit restores the budget back to 100,000 MMK
    await user.click(
      within(expenseSection).getAllByRole('button', {
        name: /delete savings expense/i,
      })[0]
    );
    await user.click(
      within(expenseSection).getAllByRole('button', {
        name: /confirm delete expense/i,
      })[0]
    );
    expect(within(budgetSection).getAllByText(/100,000 MMK/).length).toBeGreaterThan(0);
  });
});
