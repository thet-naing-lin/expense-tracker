import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App.jsx';
import { I18nProvider, useI18n } from '../lib/I18nContext.jsx';

vi.mock('../lib/supabaseClient.js', () => ({
  isSupabaseConfigured: false,
  supabase: null,
}));

describe('Task 5 memoization and lazy chart mounting', () => {
  const origMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');

  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    if (origMatchMedia) {
      Object.defineProperty(window, 'matchMedia', origMatchMedia);
    } else {
      delete window.matchMedia;
    }
  });

  it('memoizes I18nProvider context value across parent re-renders until language changes', async () => {
    const user = userEvent.setup();
    const seenValues = [];

    function Consumer() {
      const ctx = useI18n();
      seenValues.push(ctx);
      return (
        <button type="button" onClick={() => ctx.setLanguage('my')}>
          {ctx.language}
        </button>
      );
    }

    function Harness() {
      const [count, setCount] = useState(0);
      return (
        <I18nProvider>
          <button type="button" onClick={() => setCount((c) => c + 1)}>
            Rerender ({count})
          </button>
          <Consumer />
        </I18nProvider>
      );
    }

    render(<Harness />);
    expect(seenValues).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: /rerender/i }));
    expect(seenValues.length).toBeGreaterThanOrEqual(2);
    expect(seenValues[seenValues.length - 1]).toBe(seenValues[0]);
    expect(seenValues[seenValues.length - 1].t).toBe(seenValues[0].t);

    await user.click(screen.getByRole('button', { name: 'en' }));
    const afterLangChange = seenValues[seenValues.length - 1];
    expect(afterLangChange).not.toBe(seenValues[0]);
    expect(afterLangChange.language).toBe('my');
  });

  it('defers mounting chart sections on mobile Expenses tab until switching to Analytics tab', async () => {
    const user = userEvent.setup();

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn((query) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    render(<App />);
    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    // On mobile (< 768px) starting on Expenses tab, chart sections stay unmounted
    expect(
      screen.queryByRole('region', {
        name: /spending breakdown and savings comparison/i,
      })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: /day-by-day expenses/i })
    ).not.toBeInTheDocument();

    // Switching to Analytics mounts both chart sections
    const mobileNav = screen.getByRole('navigation', {
      name: /mobile navigation/i,
    });
    await user.click(within(mobileNav).getByRole('button', { name: /analytics/i }));

    expect(
      await screen.findByRole('region', {
        name: /spending breakdown and savings comparison/i,
      })
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('region', { name: /day-by-day expenses/i })
    ).toBeInTheDocument();
  });

  it('lazy-loads heavy modals on demand when opened from the workspace', async () => {
    const user = userEvent.setup();

    render(<App />);
    await user.click(
      await screen.findByRole('button', { name: /preview local demo/i })
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Open lazy-loaded ExportModal
    await user.click(
      screen.getByRole('button', { name: /import or export expenses/i })
    );
    const exportDialog = await screen.findByRole('dialog');
    expect(
      within(exportDialog).getByRole('heading', {
        name: /import & export/i,
      })
    ).toBeInTheDocument();
    await user.click(within(exportDialog).getByRole('button', { name: /close/i }));

    // Open lazy-loaded MonthlyBudgetModal
    await user.click(
      screen.getByRole('button', { name: /edit monthly budget/i })
    );
    const budgetDialog = await screen.findByRole('dialog', {
      name: /spending budget/i,
    });
    expect(
      within(budgetDialog).getByLabelText(/planned budget/i)
    ).toHaveValue(500);
  });
});
