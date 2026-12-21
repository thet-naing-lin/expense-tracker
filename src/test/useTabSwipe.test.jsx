import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App.jsx';
import { TabletViewTabs } from '../components/NavigationTabs.jsx';
import {
  getTabSwitchDirection,
  mapTabIndexToMobileGridCol,
  MOBILE_TAB_ORDER,
  TABLET_TAB_ORDER,
  useTabSwipe,
} from '../hooks/useTabSwipe.js';
import { I18nProvider } from '../lib/I18nContext.jsx';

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

  const { rootRef, panelRef, slideClassName, swipeHandlers } = useTabSwipe({
    activeTab,
    isTablet,
    enabled,
    swipeEnabled,
    onSelectTab: handleSelect,
  });

  return (
    <div ref={rootRef} data-testid="swipe-root">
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
        ref={panelRef}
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

  it('computes slide direction and maps mobile tab indices across the + slot', () => {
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

    expect(mapTabIndexToMobileGridCol(0)).toBe(0);
    expect(mapTabIndexToMobileGridCol(1)).toBe(1);
    expect(mapTabIndexToMobileGridCol(1.5)).toBe(2);
    expect(mapTabIndexToMobileGridCol(2)).toBe(3);
    expect(mapTabIndexToMobileGridCol(3)).toBe(4);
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

    // Backward back to analytics
    swipe(panel, { startX: 120, endX: 240 });
    expect(panel).toHaveAttribute('data-active-tab', 'analytics');
  });

  it('follows finger drag interactively, rubber-bands at edges, and snaps back below threshold', () => {
    vi.useFakeTimers();
    render(<SwipeHarness initialTab="expenses" isTablet={false} />);
    const root = screen.getByTestId('swipe-root');
    const panel = screen.getByTestId('panel');
    Object.defineProperty(panel, 'offsetWidth', {
      configurable: true,
      value: 400,
    });

    // Edge rubber-band when dragging right on the first tab
    fireEvent.touchStart(panel, { touches: [makeTouch(150, 200)] });
    fireEvent.touchMove(panel, { touches: [makeTouch(250, 200)] });
    expect(root.dataset.tabDragging).toBe('true');
    expect(panel.style.transform).toBe('translate3d(28px, 0, 0)');
    expect(Number(root.style.getPropertyValue('--tab-drag-progress'))).toBeLessThan(0);

    // Release snaps back with smooth transition
    fireEvent.touchEnd(panel, { changedTouches: [makeTouch(250, 200)] });
    expect(root.dataset.tabDragging).toBeUndefined();
    expect(panel.style.transform).toBe('translate3d(0, 0, 0)');
    expect(panel.style.transition).toContain('transform 280ms');

    vi.advanceTimersByTime(300);
    expect(panel.style.transform).toBe('');
    expect(panel.style.transition).toBe('');

    // Drag left 50px (below 22% threshold of 88px) slowly -> follows 1:1 then snaps back
    fireEvent.touchStart(panel, { touches: [makeTouch(260, 200)] });
    vi.advanceTimersByTime(350);
    fireEvent.touchMove(panel, { touches: [makeTouch(210, 200)] });
    expect(root.dataset.tabDragging).toBe('true');
    expect(panel.style.transform).toBe('translate3d(-50px, 0, 0)');
    expect(Number(root.style.getPropertyValue('--tab-drag-progress'))).toBeCloseTo(
      0.125,
      3
    );
    expect(Number(panel.style.opacity)).toBeLessThan(1);

    fireEvent.touchEnd(panel, { changedTouches: [makeTouch(210, 200)] });
    expect(panel).toHaveAttribute('data-active-tab', 'expenses');
    expect(panel.style.transform).toBe('translate3d(0, 0, 0)');
  });

  it('commits slow drags past distance threshold and fast short flicks', async () => {
    vi.useFakeTimers();
    render(<SwipeHarness initialTab="budget" isTablet={false} />);
    const root = screen.getByTestId('swipe-root');
    const panel = screen.getByTestId('panel');
    Object.defineProperty(panel, 'offsetWidth', {
      configurable: true,
      value: 400,
    });

    // Slow drag of 120px (>= 88px threshold) commits from budget -> analytics
    fireEvent.touchStart(panel, { touches: [makeTouch(280, 200)] });
    vi.advanceTimersByTime(700);
    fireEvent.touchMove(panel, { touches: [makeTouch(160, 200)] });
    expect(
      Number(root.style.getPropertyValue('--tab-mobile-drag-col-offset'))
    ).toBeCloseTo(0.6, 2);

    fireEvent.touchEnd(panel, { changedTouches: [makeTouch(160, 200)] });
    expect(panel).toHaveAttribute('data-active-tab', 'analytics');
    expect(panel.style.transform).toBe('');

    // Fast short flick of 44px commits from analytics -> budget
    vi.advanceTimersByTime(50);
    fireEvent.touchStart(panel, { touches: [makeTouch(180, 200)] });
    vi.advanceTimersByTime(40);
    fireEvent.touchEnd(panel, { changedTouches: [makeTouch(224, 200)] });
    expect(panel).toHaveAttribute('data-active-tab', 'budget');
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

  it('ignores short, vertical, multi-touch, and edge swipes', () => {
    vi.useFakeTimers();
    render(<SwipeHarness />);
    const panel = screen.getByTestId('panel');

    // Too short (< 36px flick / < 56px distance)
    swipe(panel, { startX: 200, endX: 170 });
    expect(panel).toHaveAttribute('data-active-tab', 'expenses');

    // Diagonal / vertical dominant
    swipe(panel, { startX: 240, startY: 100, endX: 160, endY: 170 });
    expect(panel).toHaveAttribute('data-active-tab', 'expenses');

    // Vertical lock cancels during move
    swipe(panel, {
      startX: 280,
      startY: 200,
      movePoints: [[275, 225]],
      endX: 140,
      endY: 205,
    });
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

  it('updates sliding indicator index across TabletViewTabs', () => {
    const { rerender } = render(
      <I18nProvider>
        <TabletViewTabs
          activeTab="expenses"
          onSelectTab={vi.fn()}
          expenseCount={4}
        />
      </I18nProvider>
    );
    expect(screen.getByTestId('tablet-tab-indicator')).toHaveAttribute(
      'data-active-index',
      '0'
    );

    rerender(
      <I18nProvider>
        <TabletViewTabs
          activeTab="all"
          onSelectTab={vi.fn()}
          expenseCount={4}
        />
      </I18nProvider>
    );
    expect(screen.getByTestId('tablet-tab-indicator')).toHaveAttribute(
      'data-active-index',
      '4'
    );
  });

  it('switches tabs via drag/swipe on mobile and slides the bottom indicator across the + button', async () => {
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
    const indicator = screen.getByTestId('mobile-tab-indicator');
    const swipePanel = screen.getByTestId('tab-swipe-panel');

    expect(indicator).toHaveAttribute('data-active-col', '0');
    expect(
      within(mobileNav).getByRole('button', { name: /expenses/i })
    ).toHaveAttribute('aria-pressed', 'true');

    // Drag left: Expenses (col 0) -> Budget (col 1)
    swipe(swipePanel, {
      startX: 300,
      movePoints: [[220, 200], [160, 200]],
      endX: 140,
    });
    expect(
      within(mobileNav).getByRole('button', { name: /budget/i })
    ).toHaveAttribute('aria-pressed', 'true');
    expect(indicator).toHaveAttribute('data-active-col', '1');
    expect(swipePanel.className).toMatch(/tab-panel-slide-from-right-[01]/);

    // Wait for rAF indicator handoff release
    await waitFor(() => {
      expect(
        swipePanel.closest('[data-tab-dragging="true"]')
      ).toBeNull();
    });

    // Drag left: Budget (col 1) -> Analytics (col 3, skipping + at col 2)
    swipe(swipePanel, {
      startX: 300,
      movePoints: [[210, 200]],
      endX: 140,
    });
    expect(
      within(mobileNav).getByRole('button', { name: /analytics/i })
    ).toHaveAttribute('aria-pressed', 'true');
    expect(indicator).toHaveAttribute('data-active-col', '3');

    // Swipe right: Analytics (col 3) -> Budget (col 1)
    swipe(swipePanel, { startX: 120, endX: 280 });
    expect(
      within(mobileNav).getByRole('button', { name: /budget/i })
    ).toHaveAttribute('aria-pressed', 'true');
    expect(indicator).toHaveAttribute('data-active-col', '1');
    expect(swipePanel.className).toMatch(/tab-panel-slide-from-left-[01]/);
  });
});
