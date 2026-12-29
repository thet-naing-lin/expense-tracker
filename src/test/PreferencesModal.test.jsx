import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DesktopSidebar } from '../components/DesktopSidebar.jsx';
import { ExpenseModal } from '../components/ExpenseModal.jsx';
import { PreferencesModal } from '../components/PreferencesModal.jsx';
import { I18nProvider } from '../lib/I18nContext.jsx';
import {
  DEFAULT_ADVANCED_MODULES,
  DEFAULT_SIMPLE_MODULES,
} from '../lib/uiPreferences.js';
import { getVisibleUserGuideSteps } from '../lib/userGuide.js';

function renderWithI18n(ui) {
  return render(<I18nProvider>{ui}</I18nProvider>);
}

describe('Simple / Advanced Mode & Modules UI', () => {
  it('renders PreferencesModal presets, record badges, and module switches', async () => {
    const user = userEvent.setup();
    const onSetModePreset = vi.fn();
    const onToggleModule = vi.fn();
    const onClose = vi.fn();

    renderWithI18n(
      <PreferencesModal
        isOpen
        workspaceMode="custom"
        modules={{ ...DEFAULT_SIMPLE_MODULES, gold: true }}
        recordCounts={{ income: 2, gold: 4, savingsPots: 0, advancedBudget: 0, multiCurrency: 0 }}
        onSetModePreset={onSetModePreset}
        onToggleModule={onToggleModule}
        onClose={onClose}
      />
    );

    expect(screen.getByText('Custom')).toBeInTheDocument();
    expect(screen.getByText('4 saved')).toBeInTheDocument();
    expect(screen.getByText('2 saved')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /Simple/i }));
    expect(onSetModePreset).toHaveBeenCalledWith('simple');

    await user.click(screen.getByRole('radio', { name: /Advanced/i }));
    expect(onSetModePreset).toHaveBeenCalledWith('advanced');

    await user.click(screen.getByRole('switch', { name: 'Gold Vault' }));
    expect(onToggleModule).toHaveBeenCalledWith('gold');

    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('hides Income and Gold views in DesktopSidebar when modules are disabled', () => {
    const noop = () => {};
    const { rerender } = renderWithI18n(
      <DesktopSidebar
        activeTab="expenses"
        onSelectTab={noop}
        modules={DEFAULT_SIMPLE_MODULES}
        workspaceMode="simple"
        userEmail="user@example.com"
        onOpenCategories={noop}
        onOpenCurrencySettings={noop}
        onOpenExport={noop}
        onOpenPreferences={noop}
        onSignOut={noop}
      />
    );

    expect(screen.queryByRole('button', { name: /Income & Splits/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Gold Vault/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Mode \(Simple\)/i })).toBeInTheDocument();

    rerender(
      <I18nProvider>
        <DesktopSidebar
          activeTab="expenses"
          onSelectTab={noop}
          modules={DEFAULT_ADVANCED_MODULES}
          workspaceMode="advanced"
          userEmail="user@example.com"
          onOpenCategories={noop}
          onOpenCurrencySettings={noop}
          onOpenExport={noop}
          onOpenPreferences={noop}
          onSignOut={noop}
        />
      </I18nProvider>
    );

    expect(screen.getByRole('button', { name: /Income & Splits/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Gold Vault/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Mode \(Advanced\)/i })).toBeInTheDocument();
  });

  it('filters User Guide steps according to enabled modules', () => {
    const simpleSteps = getVisibleUserGuideSteps(DEFAULT_SIMPLE_MODULES);
    const advancedSteps = getVisibleUserGuideSteps(DEFAULT_ADVANCED_MODULES);

    expect(simpleSteps.some((s) => s.id === 'income')).toBe(false);
    expect(simpleSteps.some((s) => s.id === 'gold')).toBe(false);
    expect(advancedSteps.some((s) => s.id === 'income')).toBe(true);
    expect(advancedSteps.some((s) => s.id === 'gold')).toBe(true);
    expect(simpleSteps.length).toBeLessThan(advancedSteps.length);
  });

  it('shows single-option savings controls directly without a More options wrapper', () => {
    const noop = () => {};
    const { rerender } = renderWithI18n(
      <ExpenseModal
        isOpen
        presetDraft={{ category: 'Savings', savings_type: 'deposit' }}
        modules={{
          ...DEFAULT_SIMPLE_MODULES,
          savingsPots: true,
          income: false,
        }}
        defaultCurrency="MMK"
        displayCurrency="MMK"
        exchangeRates={{ USD: 1, MMK: 4500 }}
        onClose={noop}
        onSubmit={noop}
        saving={false}
      />
    );

    expect(
      screen.queryByRole('button', { name: /more options/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('radio', { name: /standalone \/ cash/i })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: /also deduct from spending budget/i })
    ).toBeInTheDocument();

    // Withdrawal also has a single follow-up option -> show directly
    rerender(
      <I18nProvider>
        <ExpenseModal
          isOpen
          presetDraft={{ category: 'Savings', savings_type: 'withdrawal' }}
          modules={{
            ...DEFAULT_SIMPLE_MODULES,
            savingsPots: true,
            income: true,
          }}
          defaultCurrency="MMK"
          displayCurrency="MMK"
          exchangeRates={{ USD: 1, MMK: 4500 }}
          onClose={noop}
          onSubmit={noop}
          saving={false}
        />
      </I18nProvider>
    );

    expect(
      screen.queryByRole('button', { name: /more options/i })
    ).not.toBeInTheDocument();
    expect(
      screen.getByLabelText(/also record as spending & fund budget/i)
    ).toBeInTheDocument();
  });

  it('keeps Simple Mode savings UI consistent when toggling Deposit -> Withdraw -> Deposit with a single funded pot', async () => {
    const user = userEvent.setup();
    const noop = () => {};
    renderWithI18n(
      <ExpenseModal
        isOpen
        presetDraft={null}
        savingsGoals={[
          { id: 'pot-mac', name: 'MacBook', currency: 'MMK', target_amount: 1000000 },
        ]}
        goalsSummary={{
          unassignedNetSaved: 0,
          goals: [{ id: 'pot-mac', name: 'MacBook', netSaved: 288000 }],
        }}
        modules={DEFAULT_SIMPLE_MODULES}
        defaultCurrency="MMK"
        displayCurrency="MMK"
        exchangeRates={{ USD: 1, MMK: 4500 }}
        onClose={noop}
        onSubmit={noop}
        saving={false}
      />
    );

    // Pick Savings category -> Simple Mode hides pot, source, and cross-link fields
    await user.click(screen.getByRole('radio', { name: /savings/i }));
    expect(screen.queryByText(/saving source/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/destination pot \/ goal/i)).not.toBeInTheDocument();

    // Toggle Withdraw (-) then back to Deposit (+)
    await user.click(screen.getByRole('radio', { name: /withdraw/i }));
    expect(screen.queryByText(/saving source/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/destination pot \/ goal/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /deposit/i }));
    expect(screen.queryByText(/saving source/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/destination pot \/ goal/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('checkbox', { name: /also deduct from spending budget/i })
    ).not.toBeInTheDocument();
  });
});
