import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExpenseModal } from '../components/ExpenseModal.jsx';
import { Tooltip } from '../components/Tooltip.jsx';
import { I18nProvider } from '../lib/I18nContext.jsx';

describe('Tooltip component', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows on hover after delay, links aria-describedby, and hides on mouse leave', () => {
    vi.useFakeTimers();

    render(
      <Tooltip content="Adds money to savings" delay={200}>
        <button type="button">Deposit (+)</button>
      </Tooltip>
    );

    const btn = screen.getByRole('button', { name: 'Deposit (+)' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    fireEvent.mouseEnter(btn);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(200);
    });

    const tooltip = screen.getByRole('tooltip');
    expect(tooltip).toHaveTextContent('Adds money to savings');
    expect(btn).toHaveAttribute('aria-describedby', tooltip.id);

    fireEvent.mouseLeave(btn);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    expect(btn).not.toHaveAttribute('aria-describedby');
  });

  it('shows immediately on keyboard focus, merges existing aria-describedby, and hides on Escape or blur', async () => {
    const user = userEvent.setup();
    render(
      <>
        <span id="existing-desc">Helper</span>
        <Tooltip content="Withdraw from savings">
          <button type="button" aria-describedby="existing-desc">
            Withdraw (-)
          </button>
        </Tooltip>
      </>
    );

    const btn = screen.getByRole('button', { name: 'Withdraw (-)' });
    await user.tab();
    expect(btn).toHaveFocus();

    const tooltip = screen.getByRole('tooltip');
    expect(tooltip).toHaveTextContent('Withdraw from savings');
    expect(btn.getAttribute('aria-describedby')).toContain('existing-desc');
    expect(btn.getAttribute('aria-describedby')).toContain(tooltip.id);

    const escapeSpy = vi.fn();
    window.addEventListener('keydown', escapeSpy);
    await user.keyboard('{Escape}');
    window.removeEventListener('keydown', escapeSpy);
    expect(escapeSpy).toHaveBeenCalledTimes(1);
    expect(escapeSpy.mock.calls[0][0].defaultPrevented).toBe(false);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    await user.tab({ shift: true });
    await user.tab();
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.blur(btn);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('hides tooltip on pointer down and preserves child onClick handler', () => {
    vi.useFakeTimers();
    const onClick = vi.fn();

    render(
      <Tooltip content="Record new income" delay={100}>
        <button type="button" onClick={onClick}>
          New Income
        </button>
      </Tooltip>
    );

    const btn = screen.getByRole('button', { name: 'New Income' });
    fireEvent.mouseEnter(btn);
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.getByRole('tooltip')).toBeInTheDocument();

    fireEvent.pointerDown(btn);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders child directly without tooltip when disabled or content is empty', () => {
    const { rerender } = render(
      <Tooltip content="Hidden tip" disabled>
        <button type="button">Action</button>
      </Tooltip>
    );

    const btn = screen.getByRole('button', { name: 'Action' });
    fireEvent.focus(btn);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    rerender(
      <Tooltip content="">
        <button type="button">Action</button>
      </Tooltip>
    );
    fireEvent.focus(btn);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('shows hover tips on Savings modal buttons while preserving inline helper text', async () => {
    const user = userEvent.setup();

    render(
      <I18nProvider>
        <ExpenseModal
          isOpen
          presetDraft={{ category: 'Savings', savings_type: 'deposit' }}
          defaultCurrency="MMK"
          displayCurrency="MMK"
          exchangeRates={{ USD: 1, MMK: 4500 }}
          onClose={vi.fn()}
          onSubmit={vi.fn()}
          saving={false}
        />
      </I18nProvider>
    );

    // Inline helper text remains visible beneath active options
    expect(
      screen.getByText('Counts toward your monthly savings goal & savings rate.')
    ).toBeInTheDocument();

    // Expand advanced options to access income/budget cross-link controls
    await user.click(screen.getByRole('button', { name: /more options/i }));
    expect(
      screen.getByText(
        'Moves existing cash into savings without changing Income totals.'
      )
    ).toBeInTheDocument();

    // Hovering unselected options reveals their tooltips
    await user.hover(screen.getByRole('radio', { name: /withdraw/i }));
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      /Take money out of this savings pot/i
    );

    await user.unhover(screen.getByRole('radio', { name: /withdraw/i }));
    await user.hover(screen.getByRole('radio', { name: 'New Income' }));
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      /Also records a connected entry in Income & Splits/i
    );

    await user.unhover(screen.getByRole('radio', { name: 'New Income' }));
    await user.hover(screen.getByRole('radio', { name: 'Other / Extra' }));
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      /excluded from this month's goal progress/i
    );
  });
});
