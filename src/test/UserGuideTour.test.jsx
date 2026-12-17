import { useState } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UserGuideTour } from '../components/UserGuideTour.jsx';
import { I18nProvider } from '../lib/I18nContext.jsx';
import { LANGUAGE_STORAGE_KEY } from '../lib/i18n.js';
import { USER_GUIDE_STORAGE_KEY, USER_GUIDE_STEPS } from '../lib/userGuide.js';

const authMockState = {
  session: {
    user: { id: 'guide-user-1', email: 'guide@example.com' },
  },
};

function makeEmptyChain() {
  const chain = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    order: vi.fn(() => chain),
    range: vi.fn(() => chain),
    single: vi.fn(async () => ({ data: null, error: null })),
    maybeSingle: vi.fn(async () => ({ data: null, error: null })),
    then: (resolve, reject) =>
      Promise.resolve({ data: [], error: null }).then(resolve, reject),
  };
  return chain;
}

vi.mock('../lib/supabaseClient.js', () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({
        data: { session: authMockState.session },
        error: null,
      })),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
      signOut: vi.fn(async () => ({ error: null })),
    },
    from: vi.fn(() => makeEmptyChain()),
  },
}));

import App from '../App.jsx';

describe('User Guide interactive spotlight tour', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.lang = 'en';
    authMockState.session = {
      user: { id: 'guide-user-1', email: 'guide@example.com' },
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('auto-opens once for a first-time signed-in user, persists dismissal on Skip, and can be replayed from menus', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);

    const dialog = await screen.findByRole('dialog', {
      name: /welcome to expense tracker/i,
    });
    expect(within(dialog).getByText(/step 1 of 10/i)).toBeInTheDocument();

    // Skip dismisses the guide and persists the seen flag
    await user.click(within(dialog).getByRole('button', { name: /^skip$/i }));
    await waitFor(() => {
      expect(screen.queryByTestId('user-guide-overlay')).not.toBeInTheDocument();
    });
    expect(window.localStorage.getItem(USER_GUIDE_STORAGE_KEY)).toBe('1');

    // Re-mounting should NOT auto-open the guide again
    unmount();
    render(<App />);
    await screen.findByRole('button', { name: /account menu/i });
    expect(screen.queryByTestId('user-guide-overlay')).not.toBeInTheDocument();

    // Reopen from Desktop Account menu
    await user.click(screen.getByRole('button', { name: /account menu/i }));
    const accountMenu = screen.getByRole('menu', { name: /account menu/i });
    await user.click(
      within(accountMenu).getByRole('menuitem', { name: /user guide/i })
    );
    expect(
      await screen.findByRole('dialog', { name: /welcome to expense tracker/i })
    ).toBeInTheDocument();

    // Dismiss via Escape
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByTestId('user-guide-overlay')).not.toBeInTheDocument();
    });

    // Reopen from Mobile / Tools menu
    await user.click(screen.getByRole('button', { name: /open menu/i }));
    const toolsMenu = screen.getByRole('menu', { name: /workspace tools/i });
    await user.click(
      within(toolsMenu).getByRole('menuitem', { name: /user guide/i })
    );
    expect(
      await screen.findByRole('dialog', { name: /welcome to expense tracker/i })
    ).toBeInTheDocument();
  });

  it('walks through every step, switches mobile/tablet tabs automatically, highlights visible targets, and supports all 3 languages', async () => {
    const user = userEvent.setup();
    const onSelectTab = vi.fn();
    const onClose = vi.fn();

    function TourHarness() {
      const [activeTab, setActiveTab] = useState('expenses');
      return (
        <I18nProvider>
          <div>
            <button data-tour="add-expense-desktop" type="button">
              Add
            </button>
            <div data-tour="summary-cards">Summary</div>
            <div data-tour="filter-bar">Filter</div>
            <div data-tour="income-section">Income</div>
            <div data-tour="budget-section">Budget</div>
            <div data-tour="savings-section">Savings</div>
            <div data-tour="gold-section">Gold</div>
            <div data-tour="analytics-section">Analytics</div>
            <div data-tour="header-tools-desktop">Tools</div>
            <UserGuideTour
              isOpen
              activeTab={activeTab}
              onSelectTab={(nextTab) => {
                onSelectTab(nextTab);
                setActiveTab(nextTab);
              }}
              onClose={onClose}
            />
          </div>
        </I18nProvider>
      );
    }

    const origGetRect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function mockRect() {
      if (this.hasAttribute?.('data-tour')) {
        return {
          top: 120,
          left: 40,
          right: 340,
          bottom: 200,
          width: 300,
          height: 80,
          x: 40,
          y: 120,
          toJSON: () => ({}),
        };
      }
      return origGetRect.call(this);
    };

    try {
      render(<TourHarness />);

      // Step 1: Welcome (centered, no spotlight cutout)
      const dialog = screen.getByRole('dialog');
      expect(within(dialog).getByText(/step 1 of 10/i)).toBeInTheDocument();
      expect(
        screen.queryByTestId('user-guide-spotlight')
      ).not.toBeInTheDocument();

      // Step 2: Add Expense -> renders spotlight cutout
      await user.click(within(dialog).getByRole('button', { name: /next/i }));
      expect(within(dialog).getByText(/step 2 of 10/i)).toBeInTheDocument();
      expect(screen.getByTestId('user-guide-spotlight')).toBeInTheDocument();

      // Back button returns to Step 1
      await user.click(within(dialog).getByRole('button', { name: /back/i }));
      expect(within(dialog).getByText(/step 1 of 10/i)).toBeInTheDocument();

      // Step forward through all remaining steps and check tab switching
      for (let i = 1; i < USER_GUIDE_STEPS.length; i += 1) {
        await user.click(within(dialog).getByRole('button', { name: /next/i }));
        expect(
          within(dialog).getByText(
            new RegExp(`step ${i + 1} of ${USER_GUIDE_STEPS.length}`, 'i')
          )
        ).toBeInTheDocument();
      }

      expect(onSelectTab).toHaveBeenCalledWith('budget');
      expect(onSelectTab).toHaveBeenCalledWith('savings');
      expect(onSelectTab).toHaveBeenCalledWith('analytics');
      expect(onSelectTab).toHaveBeenCalledWith('expenses');

      // Last step shows Finish and invokes onClose
      await user.click(within(dialog).getByRole('button', { name: /finish/i }));
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      HTMLElement.prototype.getBoundingClientRect = origGetRect;
    }

    // Verify Burmese & Chinese localization
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'my');
    const { unmount: unmountMy } = render(
      <I18nProvider>
        <UserGuideTour
          isOpen
          activeTab="expenses"
          onSelectTab={vi.fn()}
          onClose={vi.fn()}
        />
      </I18nProvider>
    );
    expect(
      screen.getByRole('heading', { name: /Expense Tracker မှ ကြိုဆိုပါတယ်/i })
    ).toBeInTheDocument();
    unmountMy();

    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'zh');
    render(
      <I18nProvider>
        <UserGuideTour
          isOpen
          activeTab="expenses"
          onSelectTab={vi.fn()}
          onClose={vi.fn()}
        />
      </I18nProvider>
    );
    expect(
      screen.getByRole('heading', { name: /欢迎使用 Expense Tracker/i })
    ).toBeInTheDocument();
  });
});
