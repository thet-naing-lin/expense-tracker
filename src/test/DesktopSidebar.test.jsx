import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App.jsx';
import { SIDEBAR_COLLAPSED_STORAGE_KEY } from '../components/DesktopSidebar.jsx';
import {
  buildTabHash,
  parseTabFromHash,
} from '../hooks/useWorkspaceFilters.js';

vi.mock('../lib/supabaseClient.js', () => ({
  isSupabaseConfigured: false,
  supabase: null,
}));

describe('DesktopSidebar and URL hash tab sync', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${window.location.search}`
    );
  });

  it('strictly parses #/<tab> hashes and ignores Supabase recovery/OAuth tokens', () => {
    expect(parseTabFromHash('#/expenses')).toBe('expenses');
    expect(parseTabFromHash('#/income')).toBe('income');
    expect(parseTabFromHash('#/INCOME/')).toBe('income');
    expect(parseTabFromHash('#/budget')).toBe('budget');
    expect(parseTabFromHash('#/analytics')).toBe('analytics');
    expect(parseTabFromHash('#/savings')).toBe('savings');
    expect(parseTabFromHash('#/gold')).toBe('gold');
    expect(parseTabFromHash('#/GOLD/')).toBe('gold');
    expect(parseTabFromHash('#/all')).toBe('all');

    expect(parseTabFromHash('')).toBeNull();
    expect(parseTabFromHash('#')).toBeNull();
    expect(parseTabFromHash('#/unknown')).toBeNull();
    expect(
      parseTabFromHash('#access_token=abc&refresh_token=xyz&type=recovery')
    ).toBeNull();

    expect(buildTabHash('income')).toBe('#/income');
    expect(buildTabHash('gold')).toBe('#/gold');
    expect(buildTabHash('all')).toBe('#/all');
    expect(buildTabHash('invalid')).toBe('#/expenses');
  });

  it('renders dedicated Gold Vault view, separates it from Savings on desktop, and syncs URL hash', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    const sidebar = screen.getByTestId('desktop-sidebar');
    const viewsNav = within(sidebar).getByRole('navigation', { name: /views/i });

    // Primary Add Expense button is in the header on tablet/laptop/PC, not the sidebar
    const header = document.querySelector('header');
    const headerAddBtn = within(header).getByRole('button', {
      name: /add expense/i,
    });
    expect(headerAddBtn).toHaveAttribute('data-tour', 'add-expense-desktop');
    expect(headerAddBtn).toHaveClass('md:inline-flex');
    expect(headerAddBtn).not.toHaveClass('lg:hidden');
    expect(
      within(sidebar).queryByRole('button', { name: /add expense/i })
    ).not.toBeInTheDocument();

    expect(
      within(viewsNav).getByRole('button', { name: /expenses/i })
    ).toHaveAttribute('aria-current', 'page');

    const savingsSection = document.querySelector('[data-tour="savings-section"]');
    const goldSection = document.querySelector('[data-tour="gold-section"]');

    // Switch to Savings: on lg+, Gold Vault stays hidden via lg:hidden
    await user.click(
      within(viewsNav).getByRole('button', { name: /^savings$/i })
    );
    expect(window.location.hash).toBe('#/savings');
    expect(savingsSection).toHaveClass('block');
    expect(savingsSection).not.toHaveClass('hidden');
    expect(goldSection).toHaveClass('block', 'lg:hidden');

    // Switch to Gold Vault: only Gold Vault displays, header title updates, hash updates
    await user.click(
      within(viewsNav).getByRole('button', { name: /gold vault/i })
    );
    expect(window.location.hash).toBe('#/gold');
    expect(
      within(viewsNav).getByRole('button', { name: /gold vault/i })
    ).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('heading', { level: 1, name: /gold vault/i })).toBeInTheDocument();
    expect(goldSection).toHaveClass('block');
    expect(goldSection).not.toHaveClass('lg:hidden');
    expect(savingsSection).toHaveClass('hidden');

    // Responding to browser back/forward hashchange restores the view
    act(() => {
      window.history.replaceState(null, '', '#/budget');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(
      within(viewsNav).getByRole('button', { name: /^budget$/i })
    ).toHaveAttribute('aria-current', 'page');

    const incomeSection = document.querySelector('[data-tour="income-section"]');
    const budgetSection = document.querySelector('[data-tour="budget-section"]');
    expect(incomeSection).toHaveClass('block', 'lg:hidden');
    expect(budgetSection).toHaveClass('block');
    expect(budgetSection).not.toHaveClass('lg:hidden');

    // Switch to Income & Splits: only Income & Splits displays, header title updates, hash updates
    await user.click(
      within(viewsNav).getByRole('button', { name: /income & splits/i })
    );
    expect(window.location.hash).toBe('#/income');
    expect(
      within(viewsNav).getByRole('button', { name: /income & splits/i })
    ).toHaveAttribute('aria-current', 'page');
    expect(
      screen.getByRole('heading', { level: 1, name: /income & splits/i })
    ).toBeInTheDocument();
    expect(incomeSection).toHaveClass('block');
    expect(incomeSection).not.toHaveClass('lg:hidden');
    expect(budgetSection).toHaveClass('hidden');
  });

  it('initializes active view from URL hash on reload and persists sidebar collapse state', async () => {
    window.history.replaceState(null, '', '#/gold');
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    const sidebar = screen.getByTestId('desktop-sidebar');
    expect(
      within(sidebar).getByRole('button', { name: /gold vault/i })
    ).toHaveAttribute('aria-current', 'page');

    // Collapse to icon rail and persist preference
    const collapseBtn = within(sidebar).getByRole('button', {
      name: /collapse sidebar/i,
    });
    await user.click(collapseBtn);

    expect(sidebar).toHaveAttribute('data-collapsed', 'true');
    expect(window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY)).toBe('1');
    expect(
      within(sidebar).getByRole('button', { name: /expand sidebar/i })
    ).toHaveAttribute('aria-expanded', 'false');

    // Expand again
    await user.click(
      within(sidebar).getByRole('button', { name: /expand sidebar/i })
    );
    expect(sidebar).toHaveAttribute('data-collapsed', 'false');
    expect(window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY)).toBe('0');

    // Switch to All (One Page) view in sidebar: shows all sections stacked
    const viewsNav = within(sidebar).getByRole('navigation', { name: /views/i });
    const incomeSection = document.querySelector('[data-tour="income-section"]');
    const budgetSection = document.querySelector('[data-tour="budget-section"]');
    const savingsSection = document.querySelector('[data-tour="savings-section"]');
    const goldSection = document.querySelector('[data-tour="gold-section"]');

    await user.click(within(viewsNav).getByRole('button', { name: /^all$/i }));
    expect(window.location.hash).toBe('#/all');
    expect(
      within(viewsNav).getByRole('button', { name: /^all$/i })
    ).toHaveAttribute('aria-current', 'page');
    expect(
      screen.getByRole('heading', { level: 1, name: /^all$/i })
    ).toBeInTheDocument();
    expect(incomeSection).toHaveClass('hidden', 'md:block');
    expect(budgetSection).toHaveClass('hidden', 'md:block');
    expect(savingsSection).toHaveClass('hidden', 'md:block');
    expect(goldSection).toHaveClass('hidden', 'md:block');
  });
});
