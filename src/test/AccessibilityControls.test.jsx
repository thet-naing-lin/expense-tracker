import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CustomDatePicker } from '../components/CustomDatePicker.jsx';
import { CustomSelect } from '../components/CustomSelect.jsx';
import { GoldSettingsModal } from '../components/GoldSettingsModal.jsx';
import { GoldTransactionModal } from '../components/GoldTransactionModal.jsx';
import { DesktopAccountMenu } from '../components/header/DesktopAccountMenu.jsx';
import { Header } from '../components/Header.jsx';
import { I18nProvider } from '../lib/I18nContext.jsx';

describe('Task 3 keyboard and ARIA accessibility controls', () => {
  it('exposes option ids, aria-activedescendant, focus-visible ring, and scrollIntoView on CustomSelect', async () => {
    const user = userEvent.setup();
    const scrollIntoViewMock = vi.fn();
    const origScrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoViewMock;

    try {
      function SelectHarness() {
        const [val, setVal] = useState('USD');
        return (
          <CustomSelect
            id="test-currency"
            ariaLabel="Currency"
            value={val}
            onChange={setVal}
            options={[
              { value: 'MMK', label: 'MMK' },
              { value: 'USD', label: 'USD' },
              { value: 'THB', label: 'THB' },
            ]}
          />
        );
      }

      render(<SelectHarness />);
      const combobox = screen.getByRole('combobox', { name: 'Currency' });
      expect(combobox).toHaveClass('focus-visible:ring-2');
      expect(combobox).not.toHaveAttribute('aria-activedescendant');

      combobox.focus();
      await user.keyboard('{ArrowDown}');

      const listbox = await screen.findByRole('listbox', { name: 'Currency' });
      const options = within(listbox).getAllByRole('option');
      expect(options[0]).toHaveAttribute('id', 'test-currency-listbox-option-0');
      expect(options[1]).toHaveAttribute('id', 'test-currency-listbox-option-1');
      expect(combobox).toHaveAttribute(
        'aria-activedescendant',
        'test-currency-listbox-option-1'
      );
      expect(scrollIntoViewMock).toHaveBeenCalled();

      await user.keyboard('{ArrowDown}');
      expect(combobox).toHaveAttribute(
        'aria-activedescendant',
        'test-currency-listbox-option-2'
      );

      await user.keyboard('{Enter}');
      expect(combobox).toHaveTextContent('THB');
      expect(combobox).toHaveFocus();
    } finally {
      Element.prototype.scrollIntoView = origScrollIntoView;
    }
  });

  it('renders ARIA grid rows and supports arrow-key date navigation in CustomDatePicker', async () => {
    const user = userEvent.setup();

    function DateHarness() {
      const [date, setDate] = useState('2026-12-10');
      return (
        <I18nProvider>
          <CustomDatePicker
            id="test-date"
            ariaLabel="Date"
            value={date}
            onChange={setDate}
          />
        </I18nProvider>
      );
    }

    render(<DateHarness />);
    const trigger = screen.getByRole('button', { name: 'Date' });
    expect(trigger).toHaveClass('focus-visible:ring-2');

    await user.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: /select date/i });
    const grid = within(dialog).getByRole('grid');
    const rows = within(grid).getAllByRole('row');
    expect(rows.length).toBeGreaterThanOrEqual(4);

    // Opening moves focus to the selected date (Dec 10)
    const dec10 = within(grid).getByRole('gridcell', { name: /Dec 10, 2026/i });
    expect(dec10).toHaveFocus();

    // ArrowRight -> Dec 11; ArrowDown -> Dec 18
    await user.keyboard('{ArrowRight}');
    expect(
      within(grid).getByRole('gridcell', { name: /Dec 11, 2026/i })
    ).toHaveFocus();

    await user.keyboard('{ArrowDown}');
    expect(
      within(grid).getByRole('gridcell', { name: /Dec 18, 2026/i })
    ).toHaveFocus();

    // Enter selects Dec 18 and restores focus to trigger
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveTextContent(/Dec 18, 2026/i);
    expect(trigger).toHaveFocus();
  });

  it('provides accessible Date label, funding source radiogroup, and role="alert" errors in Gold modals', async () => {
    const user = userEvent.setup();
    const onSaveTx = vi.fn();
    const onSaveSettings = vi.fn().mockRejectedValue(new Error('Save failed'));

    const { unmount } = render(
      <I18nProvider>
        <GoldTransactionModal
          isOpen
          initialTxType="buy"
          goldPortfolio={{
            totalYway: 32,
            byPurity: { '16ပဲရည် (24K)': { netYway: 32 } },
          }}
          goldSettings={{
            target_yway: 256,
            prices_by_purity: {
              '16ပဲရည် (24K)': { price_per_kyat: 5850000, currency: 'MMK' },
            },
          }}
          savingsGoals={[]}
          displayCurrency="MMK"
          exchangeRates={{ USD: 1, MMK: 4500, THB: 34.5, SGD: 1.34, TWD: 32.5 }}
          onClose={vi.fn()}
          onSave={onSaveTx}
          saving={false}
        />
      </I18nProvider>
    );

    const dateBtn = screen.getByLabelText(/^Date$/i);
    expect(dateBtn).toHaveAttribute('id', 'gold-tx-date-picker');

    const fundingGroup = screen.getByRole('radiogroup', {
      name: /funding source/i,
    });
    const radios = within(fundingGroup).getAllByRole('radio');
    expect(radios.length).toBeGreaterThanOrEqual(2);
    expect(radios[0]).toHaveAttribute('aria-checked', 'true');

    // Custom purity input has an accessible label and focus-visible ring
    const purityCombo = screen.getByRole('combobox', { name: /purity/i });
    await user.click(purityCombo);
    const purityListbox = await screen.findByRole('listbox');
    await user.click(
      within(purityListbox).getByRole('option', { name: /custom purity/i })
    );
    const customPurityInput = screen.getByLabelText(/custom purity name/i);
    expect(customPurityInput).toBeInTheDocument();
    expect(customPurityInput).toHaveClass('focus-visible:ring-2');

    // Submitting without weight/amount displays role="alert"
    await user.click(screen.getByRole('button', { name: /save gold entry/i }));
    expect(screen.getByRole('alert')).toBeInTheDocument();

    unmount();

    // Verify GoldSettingsModal add-custom-purity input label, focus ring, and error alert
    render(
      <I18nProvider>
        <GoldSettingsModal
          isOpen
          goldPortfolio={{ totalYway: 0, byPurity: {} }}
          goldSettings={{ target_yway: 0, prices_by_purity: {} }}
          displayCurrency="MMK"
          onClose={vi.fn()}
          onSave={onSaveSettings}
          saving={false}
        />
      </I18nProvider>
    );
    const addPurityInput = screen.getByLabelText(/add custom purity name/i);
    expect(addPurityInput).toBeInTheDocument();
    expect(addPurityInput).toHaveClass('focus-visible:ring-2');

    await user.click(
      screen.getByRole('button', { name: /save gold settings/i })
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Save failed');
  });

  it('supports arrow-key menu navigation and Escape focus restoration in Header menus', async () => {
    const user = userEvent.setup();

    render(
      <I18nProvider>
        <DesktopAccountMenu
          userEmail="user@example.com"
          isDemoMode
          variant="sidebar"
          onOpenAccount={vi.fn()}
          onSignOut={vi.fn()}
        />
        <Header
          userEmail="user@example.com"
          isDemoMode
          displayCurrency="USD"
          onChangeDisplayCurrency={vi.fn()}
          onOpenCategories={vi.fn()}
          onOpenCurrencySettings={vi.fn()}
          onOpenExport={vi.fn()}
          onOpenImport={vi.fn()}
          onOpenAccount={vi.fn()}
          onOpenAddExpense={vi.fn()}
          onSignOut={vi.fn()}
        />
      </I18nProvider>
    );

    // Desktop Account Menu
    const accountTrigger = screen.getByRole('button', { name: /account menu/i });
    accountTrigger.focus();
    await user.keyboard('{ArrowDown}');

    const accountMenu = screen.getByRole('menu', { name: /account menu/i });
    const accountItems = within(accountMenu).getAllByRole('menuitem');
    expect(accountItems[0]).toHaveFocus();

    await user.keyboard('{ArrowDown}');
    expect(accountItems[1]).toHaveFocus();

    await user.keyboard('{Home}');
    expect(accountItems[0]).toHaveFocus();

    await user.keyboard('{End}');
    expect(accountItems[1]).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu', { name: /account menu/i })).not.toBeInTheDocument();
    expect(accountTrigger).toHaveFocus();

    // Mobile/Tablet Tools Menu (includes menuitemradio language buttons + menuitem actions)
    const toolsTrigger = screen.getByRole('button', { name: /open menu/i });
    toolsTrigger.focus();
    await user.keyboard('{ArrowUp}');

    const toolsMenu = screen.getByRole('menu', { name: /workspace tools/i });
    const langRadios = within(toolsMenu).getAllByRole('menuitemradio');
    const toolItems = within(toolsMenu).getAllByRole('menuitem');
    expect(langRadios).toHaveLength(3);
    expect(langRadios[0]).toHaveAttribute('aria-checked', 'true');
    expect(toolItems[toolItems.length - 1]).toHaveFocus();

    // ArrowDown from last menuitem wraps to first language menuitemradio
    await user.keyboard('{ArrowDown}');
    expect(langRadios[0]).toHaveFocus();

    // ArrowRight navigates across language menuitemradios; ArrowDown advances through menu
    await user.keyboard('{ArrowRight}');
    expect(langRadios[1]).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(langRadios[2]).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(toolItems[0]).toHaveFocus();

    // Shift+Tab / Tab wrap inside the menu rather than escaping behind the backdrop
    await user.keyboard('{Home}');
    expect(langRadios[0]).toHaveFocus();
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(toolItems[toolItems.length - 1]).toHaveFocus();
    await user.keyboard('{Tab}');
    expect(langRadios[0]).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(toolsTrigger).toHaveFocus();
  });
});
