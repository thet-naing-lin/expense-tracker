import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App.jsx';
import {
  getTabSwitchDirection,
  MOBILE_TAB_ORDER,
  TABLET_TAB_ORDER,
  useTabSwipe,
} from '../hooks/useTabSwipe.js';

vi.mock('../lib/supabaseClient.js', () => ({
  isSupabaseConfigured: false,
  supabase: null,
}));

function makeTouch(clientX, clientY = 200) {
  return { clientX, clientY };
}

function swipe(el, { startX, startY = 200, endX, endY = 200, movePoints = [] }) {
  fireEvent.touchStart(el, { touches: [makeTouch(startX, startY)] });
  for (const [mx, my] of movePoints) {
    fireEvent.touchMove(el, { touches: [makeTouch(mx, my)] });
  }
  fireEvent.touchEnd(el, { changedTouches: [makeTouch(endX, endY)] });
}

function dispatchAnimationEnd(el) {
  // React falls back to webkitAnimationEnd in jsdom when AnimationEvent is undefined.
  const eventType =
    typeof window !== 'undefined' && 'AnimationEvent' in window
      ? 'animationend'
      : 'webkitAnimationEnd';
  fireEvent(el, new Event(eventType, { bubbles: true }));
}

function SwipeHarness({
  initialTab = 'expenses',
  isTablet = false,
  enabled = true,
  swipeEnabled = enabled,
  onSelectSpy,
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const handleSelect = (nextTab) => {
    onSelectSpy?.(nextTab);
    setActiveTab(nextTab);
  };

  const { slideClassName, swipeHandlers } = useTabSwipe({
    activeTab,
    isTablet,
    enabled,
    swipeEnabled,
    onSelectTab: handleSelect,
  });

  return (
    <div>
      <button type="button" onClick={() => handleSelect('expenses')}>
        go-expenses
      </button>
      <button type="button" onClick={() => handleSelect('budget')}>
        go-budget
      </button>
      <button type="button" onClick={() => handleSelect('analytics')}>
        go-analytics
      </button>
      <button type="button" onClick={() => handleSelect('savings')}>
        go-savings
      </button>
      <button type="button" onClick={() => handleSelect('all')}>
        go-all
      </button>
      <div
        data-testid="panel"
        data-active-tab={activeTab}
        className={slideClassName}
        {...swipeHandlers}
      >
        <span data-testid="child">content</span>
        <input aria-label="note" />
        <div className="recharts-wrapper">
          <div data-testid="chart-inner" />
        </div>
        <div data-swipe-ignore="true">
          <span data-testid="ignored-inner" />
        </div>
        <div data-testid="h-scroll" style={{ overflowX: 'auto' }}>
          <span data-testid="h-scroll-inner" />
        </div>
      </div>
    </div>
  );
}

describe('useTabSwipe', () => {
  const origInnerWidth = window.innerWidth;
  const origMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');

  beforeEach(() => {
    window.localStorage.clear();
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: 390,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: origInnerWidth,
    });
    if (origMatchMedia) {
      Object.defineProperty(window, 'matchMedia', origMatchMedia);
    } else {
      delete window.matchMedia;
    }
  });

  it('computes slide direction for mobile and tablet tab orders', () => {
    expect(getTabSwitchDirection('expenses', 'budget', MOBILE_TAB_ORDER)).toBe(
      'forward'
    );
    expect(getTabSwitchDirection('savings', 'analytics', MOBILE_TAB_ORDER)).toBe(
      'backward'
    );
    expect(getTabSwitchDirection('all', 'budget', MOBILE_TAB_ORDER)).toBe(
      'forward'
    );
    expect(getTabSwitchDirection('all', 'expenses', MOBILE_TAB_ORDER)).toBeNull();
    expect(getTabSwitchDirection('savings', 'all', TABLET_TAB_ORDER)).toBe(
      'forward'
    );
    expect(getTabSwitchDirection('all', 'savings', TABLET_TAB_ORDER)).toBe(
      'backward'
    );
  });

  it('swipes across the 4 mobile tabs and stops at both edges', () => {
    const spy = vi.fn();
    render(<SwipeHarness isTablet={false} onSelectSpy={spy} />);
    const panel = screen.getByTestId('panel');

    // Stop at first tab when swiping right
    swipe(panel, { startX: 100, endX: 220 });
    expect(panel).toHaveAttribute('data-active-tab', 'expenses');
    expect(spy).not.toHaveBeenCalled();

    // Forward through all 4 mobile tabs
    swipe(panel, { startX: 280, endX: 160 });
    expect(panel).toHaveAttribute('data-active-tab', 'budget');

    swipe(panel, { startX: 280, endX: 160 });
    expect(panel).toHaveAttribute('data-active-tab', 'analytics');

    swipe(panel, { startX: 280, endX: 160 });
    expect(panel).toHaveAttribute('data-active-tab', 'savings');

    // Stop at last mobile tab (does not enter `all`)
    swipe(panel, { startX: 280, endX: 160 });
    expect(panel).toHaveAttribute('data-active-tab', 'savings');

    // Backward back to expenses
    swipe(panel, { startX: 120, endX: 240 });
    expect(panel).toHaveAttribute('data-active-tab', 'analytics');
  });

  it('treats `all` on mobile as index 0 when swiping', () => {
    render(<SwipeHarness initialTab="all" isTablet={false} />);
    const panel = screen.getByTestId('panel');

    swipe(panel, { startX: 100, endX: 220 });
    expect(panel).toHaveAttribute('data-active-tab', 'all');

    swipe(panel, { startX: 280, endX: 160 });
    expect(panel).toHaveAttribute('data-active-tab', 'budget');
  });

  it('includes the `all` tab on tablet and stops at both edges', () => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: 900,
    });
    render(<SwipeHarness initialTab="savings" isTablet />);
    const panel = screen.getByTestId('panel');

    swipe(panel, { startX: 500, endX: 360 });
    expect(panel).toHaveAttribute('data-active-tab', 'all');

    swipe(panel, { startX: 500, endX: 360 });
    expect(panel).toHaveAttribute('data-active-tab', 'all');

    swipe(panel, { startX: 300, endX: 440 });
    expect(panel).toHaveAttribute('data-active-tab', 'savings');
  });

  it('applies alternating directional slide classes and clears only on self animationEnd', () => {
    render(<SwipeHarness isTablet />);
    const panel = screen.getByTestId('panel');

    expect(panel.className).toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'go-budget' }));
    expect(panel.className).toMatch(/^tab-panel-slide-from-right-[01]$/);
    const firstClass = panel.className;

    // Bubbled child animationEnd should not clear the panel transition
    dispatchAnimationEnd(screen.getByTestId('child'));
    expect(panel.className).toBe(firstClass);

    // Self animationEnd clears the transition
    dispatchAnimationEnd(panel);
    expect(panel.className).toBe('');

    // Moving forward again alternates slot so CSS replays on rapid clicks
    fireEvent.click(screen.getByRole('button', { name: 'go-analytics' }));
    expect(panel.className).toMatch(/^tab-panel-slide-from-right-[01]$/);
    expect(panel.className).not.toBe(firstClass);

    // Moving backward enters from left
    fireEvent.click(screen.getByRole('button', { name: 'go-expenses' }));
    expect(panel.className).toMatch(/^tab-panel-slide-from-left-[01]$/);
  });

  it('disables swipes and slide classes when enabled is false (desktop)', () => {
    render(<SwipeHarness enabled={false} />);
    const panel = screen.getByTestId('panel');

    swipe(panel, { startX: 280, endX: 160 });
    expect(panel).toHaveAttribute('data-active-tab', 'expenses');

    fireEvent.click(screen.getByRole('button', { name: 'go-budget' }));
    expect(panel.className).toBe('');
  });

  it('ignores short, vertical, slow, multi-touch, and edge swipes', () => {
    vi.useFakeTimers();
    render(<SwipeHarness />);
    const panel = screen.getByTestId('panel');

    // Too short (< 56px)
    swipe(panel, { startX: 200, endX: 155 });
    expect(panel).toHaveAttribute('data-active-tab', 'expenses');

    // Diagonal / vertical dominant
    swipe(panel, { startX: 240, startY: 100, endX: 160, endY: 170 });
    expect(panel).toHaveAttribute('data-active-tab', 'expenses');

    // Vertical drift cancels during move
    swipe(panel, {
      startX: 280,
      startY: 200,
      movePoints: [[275, 225]],
      endX: 140,
      endY: 205,
    });
    expect(panel).toHaveAttribute('data-active-tab', 'expenses');

    // Slow drag (> 600ms)
    fireEvent.touchStart(panel, { touches: [makeTouch(280, 200)] });
    vi.advanceTimersByTime(650);
    fireEvent.touchEnd(panel, { changedTouches: [makeTouch(140, 200)] });
    expect(panel).toHaveAttribute('data-active-tab', 'expenses');

    // Edge guard (within 20px of viewport edge)
    swipe(panel, { startX: 10, endX: 180 });
    expect(panel).toHaveAttribute('data-active-tab', 'expenses');
    swipe(panel, { startX: 380, endX: 200 });
    expect(panel).toHaveAttribute('data-active-tab', 'expenses');

    // Multi-touch
    fireEvent.touchStart(panel, {
      touches: [makeTouch(280, 200), makeTouch(220, 240)],
    });
    fireEvent.touchEnd(panel, { changedTouches: [makeTouch(140, 200)] });
    expect(panel).toHaveAttribute('data-active-tab', 'expenses');
  });

  it('ignores swipes starting on inputs, charts, data-swipe-ignore, and overflowing scrollers', () => {
    render(<SwipeHarness />);
    const panel = screen.getByTestId('panel');

    swipe(screen.getByLabelText('note'), { startX: 280, endX: 140 });
    expect(panel).toHaveAttribute('data-active-tab', 'expenses');

    swipe(screen.getByTestId('chart-inner'), { startX: 280, endX: 140 });
    expect(panel).toHaveAttribute('data-active-tab', 'expenses');

    swipe(screen.getByTestId('ignored-inner'), { startX: 280, endX: 140 });
    expect(panel).toHaveAttribute('data-active-tab', 'expenses');

    const scroller = screen.getByTestId('h-scroll');
    Object.defineProperty(scroller, 'scrollWidth', {
      configurable: true,
      value: 500,
    });
    Object.defineProperty(scroller, 'clientWidth', {
      configurable: true,
      value: 300,
    });
    swipe(screen.getByTestId('h-scroll-inner'), { startX: 280, endX: 140 });
    expect(panel).toHaveAttribute('data-active-tab', 'expenses');

    // When the horizontal scroller does not overflow, swipe still switches tabs
    Object.defineProperty(scroller, 'scrollWidth', {
      configurable: true,
      value: 300,
    });
    swipe(screen.getByTestId('h-scroll-inner'), { startX: 280, endX: 140 });
    expect(panel).toHaveAttribute('data-active-tab', 'budget');
  });

  it('switches tabs via swipe on mobile in the full App workspace', async () => {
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

    const mobileNav = screen.getByRole('navigation', {
      name: /mobile navigation/i,
    });
    const swipePanel = screen.getByTestId('tab-swipe-panel');

    expect(
      within(mobileNav).getByRole('button', { name: /expenses/i })
    ).toHaveAttribute('aria-pressed', 'true');

    // Swipe left: Expenses -> Budget
    swipe(swipePanel, { startX: 300, endX: 140 });
    expect(
      within(mobileNav).getByRole('button', { name: /budget/i })
    ).toHaveAttribute('aria-pressed', 'true');
    expect(swipePanel.className).toMatch(/tab-panel-slide-from-right-[01]/);

    // Swipe right: Budget -> Expenses
    swipe(swipePanel, { startX: 120, endX: 280 });
    expect(
      within(mobileNav).getByRole('button', { name: /expenses/i })
    ).toHaveAttribute('aria-pressed', 'true');
    expect(swipePanel.className).toMatch(/tab-panel-slide-from-left-[01]/);
  });
});
