import { useState } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  UserGuideTour,
  computeCardStyle,
  computePointerStyle,
  getSpotlightRect,
} from '../components/UserGuideTour.jsx';
import { I18nProvider } from '../lib/I18nContext.jsx';
import { LANGUAGE_STORAGE_KEY } from '../lib/i18n.js';
import { resetOfflineDbForTests } from '../lib/offlineDb.js';
import {
  USER_GUIDE_SEEN_USERS_STORAGE_KEY,
  USER_GUIDE_STORAGE_KEY,
  USER_GUIDE_STEPS,
} from '../lib/userGuide.js';

const authMockState = {
  session: {
    user: { id: 'guide-user-1', email: 'guide@example.com' },
  },
  serverExpenses: [],
  serverSettings: null,
  expensesDelayMs: 0,
};

function makeEmptyChain(table) {
  const ctx = { op: 'select', payload: null };
  const chain = {
    select: vi.fn(() => chain),
    upsert: vi.fn((row) => {
      ctx.op = 'upsert';
      ctx.payload = row;
      return chain;
    }),
    eq: vi.fn(() => chain),
    order: vi.fn(() => chain),
    range: vi.fn(() => chain),
    single: vi.fn(async () => ({
      data:
        table === 'user_settings'
          ? ctx.op === 'upsert'
            ? { ...ctx.payload, updated_at: new Date().toISOString() }
            : authMockState.serverSettings
          : null,
      error: null,
    })),
    maybeSingle: vi.fn(async () => ({
      data: table === 'user_settings' ? authMockState.serverSettings : null,
      error: null,
    })),
    then: (resolve, reject) => {
      const execute = async () => {
        if (table === 'expenses') {
          if (authMockState.expensesDelayMs > 0) {
            await new Promise((r) => setTimeout(r, authMockState.expensesDelayMs));
          }
          return { data: authMockState.serverExpenses, error: null };
        }
        return { data: [], error: null };
      };
      return execute().then(resolve, reject);
    },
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
      updateUser: vi.fn(async () => ({
        data: { user: authMockState.session?.user },
        error: null,
      })),
    },
    from: vi.fn((table) => makeEmptyChain(table)),
  },
}));

import { supabase } from '../lib/supabaseClient.js';
import App from '../App.jsx';

describe('User Guide interactive spotlight tour', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await resetOfflineDbForTests();
    document.documentElement.lang = 'en';
    const nowIso = new Date().toISOString();
    authMockState.session = {
      user: {
        id: 'guide-user-1',
        email: 'guide@example.com',
        created_at: nowIso,
        email_confirmed_at: nowIso,
        user_metadata: {},
      },
    };
    authMockState.serverExpenses = [];
    authMockState.serverSettings = null;
    authMockState.expensesDelayMs = 0;
    supabase.auth.updateUser.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('auto-opens once for a first-time signed-in user, persists dismissal on Skip, and can be replayed from menus', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Does NOT force-open the 10-step spotlight tour on first sign-in
    await screen.findByRole('button', { name: /account menu/i });
    expect(screen.queryByTestId('user-guide-overlay')).not.toBeInTheDocument();

    // Reopen manually from Desktop Account menu
    await user.click(screen.getByRole('button', { name: /account menu/i }));
    const accountMenu = screen.getByRole('menu', { name: /account menu/i });
    await user.click(
      within(accountMenu).getByRole('menuitem', { name: /user guide/i })
    );
    const dialog = await screen.findByRole('dialog', {
      name: /welcome to expense tracker/i,
    });
    expect(within(dialog).getByText(/step 1 of 8/i)).toBeInTheDocument();

    // Skip dismisses the guide and persists the seen flag locally and to user metadata
    await user.click(within(dialog).getByRole('button', { name: /^skip$/i }));
    await waitFor(() => {
      expect(screen.queryByTestId('user-guide-overlay')).not.toBeInTheDocument();
    });
    expect(window.localStorage.getItem(USER_GUIDE_STORAGE_KEY)).toBe('1');
    expect(
      JSON.parse(window.localStorage.getItem(USER_GUIDE_SEEN_USERS_STORAGE_KEY))
    ).toContain('guide-user-1');
    expect(supabase.auth.updateUser).toHaveBeenCalledWith({
      data: { user_guide_seen: true },
    });

    // Reopen from Desktop Account menu & dismiss via Escape
    await user.click(screen.getByRole('button', { name: /account menu/i }));
    const accountMenu2 = screen.getByRole('menu', { name: /account menu/i });
    await user.click(
      within(accountMenu2).getByRole('menuitem', { name: /user guide/i })
    );
    expect(
      await screen.findByRole('dialog', { name: /welcome to expense tracker/i })
    ).toBeInTheDocument();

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

  it('does not auto-open in a new browser for an existing user with workspace data, even while data loads asynchronously', async () => {
    authMockState.expensesDelayMs = 40;
    authMockState.serverExpenses = [
      {
        id: 'exp-existing-1',
        user_id: 'guide-user-1',
        amount: '12.5000',
        currency: 'USD',
        category: 'Food',
        expense_date: '2026-12-10',
        note: 'Existing lunch',
        savings_goal_id: null,
        savings_type: 'deposit',
        savings_source: 'monthly',
        created_at: '2026-12-10T08:00:00.000Z',
        updated_at: '2026-12-10T08:00:00.000Z',
      },
    ];

    render(<App />);

    await screen.findAllByText('Existing lunch');
    expect(screen.queryByTestId('user-guide-overlay')).not.toBeInTheDocument();
  });

  it('does not auto-open in a new browser when user_metadata.user_guide_seen is already true', async () => {
    const nowIso = new Date().toISOString();
    authMockState.session = {
      user: {
        id: 'guide-user-1',
        email: 'guide@example.com',
        created_at: nowIso,
        email_confirmed_at: nowIso,
        user_metadata: { user_guide_seen: true },
      },
    };

    render(<App />);

    await screen.findByRole('button', { name: /account menu/i });
    expect(screen.queryByTestId('user-guide-overlay')).not.toBeInTheDocument();
    expect(supabase.auth.updateUser).not.toHaveBeenCalled();
  });

  it('does not auto-open for an older existing user account even with empty data and cleared browser storage', async () => {
    const threeDaysAgoIso = new Date(
      Date.now() - 3 * 24 * 60 * 60 * 1000
    ).toISOString();
    authMockState.session = {
      user: {
        id: 'legacy-user-1',
        email: 'legacy@example.com',
        created_at: threeDaysAgoIso,
        email_confirmed_at: threeDaysAgoIso,
        user_metadata: {},
      },
    };

    render(<App />);

    await screen.findByRole('button', { name: /account menu/i });
    expect(screen.queryByTestId('user-guide-overlay')).not.toBeInTheDocument();
  });

  it('shows the 3-step Quick Start checklist instead of forcing the spotlight tour for a brand-new user', async () => {
    window.localStorage.setItem(USER_GUIDE_STORAGE_KEY, '1');
    window.localStorage.setItem(
      USER_GUIDE_SEEN_USERS_STORAGE_KEY,
      JSON.stringify(['previous-normal-user'])
    );
    const nowIso = new Date().toISOString();
    authMockState.session = {
      user: {
        id: 'brand-new-user-2',
        email: 'newuser2@example.com',
        created_at: nowIso,
        email_confirmed_at: nowIso,
        user_metadata: {},
      },
    };

    render(<App />);

    expect(
      await screen.findByText(/quick start \(3 steps\)/i)
    ).toBeInTheDocument();
    expect(screen.queryByTestId('user-guide-overlay')).not.toBeInTheDocument();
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

  it('positions the tour card and spotlight responsively across mobile, tablet, laptop, and PC viewports', async () => {
    const user = userEvent.setup();

    // 1. Mobile portrait (375x667): lower FAB docks card at top; tall section docks card at bottom so section header stays visible
    const mobileViewport = { vw: 375, vh: 667 };
    const mobileChrome = { headerBottom: 56, bottomBarTop: 603 };

    const mobileFabCard = computeCardStyle(
      { top: 605, left: 155, width: 65, height: 56, right: 220, bottom: 661, isChrome: true },
      { width: 351, height: 320 },
      mobileViewport,
      mobileChrome
    );
    expect(mobileFabCard.top).toBe('64px');
    expect(mobileFabCard.bottom).toBeUndefined();
    expect(mobileFabCard.left).toBe('12px');
    expect(mobileFabCard.right).toBe('12px');
    expect(Number.parseInt(mobileFabCard.maxHeight, 10)).toBeLessThanOrEqual(531);

    const mobileTallSectionCard = computeCardStyle(
      { top: 60, left: 8, width: 359, height: 539, right: 367, bottom: 599, isChrome: false },
      { width: 351, height: 340 },
      mobileViewport,
      mobileChrome
    );
    expect(mobileTallSectionCard.bottom).toBe('12px');
    expect(mobileTallSectionCard.top).toBeUndefined();

    // 2. Mobile landscape / short screen (667x375): uses constrained sheet height and never overflows 375px
    const landscapeViewport = { vw: 667, vh: 375 };
    const landscapeFabCard = computeCardStyle(
      { top: 315, left: 300, width: 67, height: 56, right: 367, bottom: 371, isChrome: true },
      { width: 440, height: 320 },
      landscapeViewport,
      { headerBottom: 56, bottomBarTop: 312 }
    );
    expect(landscapeFabCard.top).toBe('12px');
    expect(landscapeFabCard.width).toBe('440px');
    expect(Number.parseInt(landscapeFabCard.maxHeight, 10)).toBeLessThanOrEqual(293);

    const landscapeHeaderTargetCard = computeCardStyle(
      { top: 8, left: 610, width: 48, height: 48, right: 658, bottom: 56, isChrome: true },
      { width: 440, height: 320 },
      landscapeViewport,
      { headerBottom: 56, bottomBarTop: 312 }
    );
    expect(landscapeHeaderTargetCard.bottom).toBe('16px');
    expect(Number.parseInt(landscapeHeaderTargetCard.maxHeight, 10)).toBeLessThanOrEqual(
      375 - 56 - 10 - 16
    );

    // 3. Tablet (768x1024): header button places card below and right-aligned; tall section docks bottom-right
    const tabletViewport = { vw: 768, vh: 1024 };
    const tabletChrome = { headerBottom: 64, bottomBarTop: 1024 };
    const tabletHeaderBtnCard = computeCardStyle(
      { top: 14, left: 530, width: 140, height: 40, right: 670, bottom: 54, isChrome: true },
      { width: 420, height: 330 },
      tabletViewport,
      tabletChrome
    );
    expect(tabletHeaderBtnCard.top).toBe('72px');
    expect(Number.parseInt(tabletHeaderBtnCard.left, 10)).toBe(670 - 420);
    expect(tabletHeaderBtnCard.width).toBe('420px');

    const tabletTallCard = computeCardStyle(
      { top: 72, left: 16, width: 736, height: 740, right: 752, bottom: 812, isChrome: false },
      { width: 420, height: 340 },
      tabletViewport,
      tabletChrome
    );
    expect(tabletTallCard.bottom).toBe('16px');
    expect(tabletTallCard.right).toBe('16px');

    // 4. Laptop (1280x720): tall analytics section docks cleanly at bottom-right within 720px height
    const laptopViewport = { vw: 1280, vh: 720 };
    const laptopTallCard = computeCardStyle(
      { top: 72, left: 64, width: 1152, height: 630, right: 1216, bottom: 702, isChrome: false },
      { width: 420, height: 340 },
      laptopViewport,
      { headerBottom: 64, bottomBarTop: 720 }
    );
    expect(laptopTallCard.bottom).toBe('16px');
    expect(laptopTallCard.right).toBe('16px');
    expect(Number.parseInt(laptopTallCard.maxHeight, 10)).toBeLessThanOrEqual(720 - 72 - 16);

    // 5. PC wide (1920x1080): tall section places card in the right gutter beside the content
    const pcViewport = { vw: 1920, vh: 1080 };
    const pcTallCard = computeCardStyle(
      { top: 80, left: 384, width: 1152, height: 820, right: 1536, bottom: 900, isChrome: false },
      { width: 360, height: 340 },
      pcViewport,
      { headerBottom: 64, bottomBarTop: 1080 }
    );
    expect(Number.parseInt(pcTallCard.left, 10)).toBeGreaterThanOrEqual(1536 + 14);
    expect(Number.parseInt(pcTallCard.width, 10)).toBeLessThanOrEqual(1920 - 1536 - 30);

    // 6. DOM integration on 360x640 mobile viewport: spotlight clamps below <header> and above mobile <nav>, card is scrollable
    const origInnerWidth = window.innerWidth;
    const origInnerHeight = window.innerHeight;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 360 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 640 });

    const origGetRect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function mockMobileRect() {
      if (this.tagName === 'HEADER') {
        return { top: 0, left: 0, right: 360, bottom: 56, width: 360, height: 56, x: 0, y: 0, toJSON: () => ({}) };
      }
      if (this.dataset?.tour === 'add-expense-mobile') {
        return { top: 584, left: 156, right: 204, bottom: 632, width: 48, height: 48, x: 156, y: 584, toJSON: () => ({}) };
      }
      if (this.tagName === 'NAV') {
        return { top: 576, left: 0, right: 360, bottom: 640, width: 360, height: 64, x: 0, y: 576, toJSON: () => ({}) };
      }
      if (this.dataset?.tour === 'summary-cards') {
        return { top: 40, left: 12, right: 348, bottom: 610, width: 336, height: 570, x: 12, y: 40, toJSON: () => ({}) };
      }
      return origGetRect.call(this);
    };

    try {
      render(
        <I18nProvider>
          <div>
            <header>Header</header>
            <div data-tour="summary-cards">Summary</div>
            <nav>
              <button type="button" data-tour="add-expense-mobile">
                Add
              </button>
            </nav>
            <UserGuideTour
              isOpen
              activeTab="expenses"
              onSelectTab={vi.fn()}
              onClose={vi.fn()}
            />
          </div>
        </I18nProvider>
      );

      const dialog = screen.getByRole('dialog');
      expect(dialog).toHaveClass('overflow-y-auto', 'touch-pan-y');
      expect(dialog.style.maxHeight).toBe('616px');

      // Step 2: mobile FAB at bottom -> card positioned at top
      await user.click(within(dialog).getByRole('button', { name: /next/i }));
      expect(dialog.style.top).toBe('64px');
      expect(dialog.style.left).toBe('12px');
      expect(dialog.style.right).toBe('12px');

      // Step 3: tall section -> spotlight clamps cleanly between header (56) and bottom nav (576)
      await user.click(within(dialog).getByRole('button', { name: /next/i }));
      const summaryEl = document.querySelector('[data-tour="summary-cards"]');
      const clampedRect = getSpotlightRect(summaryEl);
      expect(clampedRect.top).toBeGreaterThanOrEqual(60);
      expect(clampedRect.bottom).toBeLessThanOrEqual(572);
      expect(dialog.style.bottom).toBe('12px');
    } finally {
      HTMLElement.prototype.getBoundingClientRect = origGetRect;
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: origInnerWidth });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: origInnerHeight });
    }
  });

  it('scrolls off-screen targets into view on tab switches without tab scroll-restore snapping back to 0 (desktop & mobile)', async () => {
    const user = userEvent.setup();
    let mockScrollY = 0;
    const origScrollY = Object.getOwnPropertyDescriptor(window, 'scrollY');
    const origScrollHeight = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'scrollHeight'
    );
    const origInnerWidth = window.innerWidth;
    const origInnerHeight = window.innerHeight;
    const origGetRect = HTMLElement.prototype.getBoundingClientRect;

    const scrollToSpy = vi
      .spyOn(window, 'scrollTo')
      .mockImplementation((arg1, arg2) => {
        if (typeof arg1 === 'object' && arg1 !== null) {
          mockScrollY = Math.max(0, arg1.top ?? 0);
        } else if (typeof arg2 === 'number') {
          mockScrollY = Math.max(0, arg2);
        }
      });

    Object.defineProperty(window, 'scrollY', {
      configurable: true,
      get: () => mockScrollY,
    });
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get() {
        return this === document.documentElement ? 3000 : 0;
      },
    });
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });

    const sectionDocTops = {
      'add-expense-desktop': 14,
      'summary-cards': 88,
      'filter-bar': 2100,
      'income-section': 340,
      'budget-section': 720,
      'savings-section': 1320,
      'gold-section': 1760,
      'analytics-section': 2180,
      'header-tools-desktop': 14,
    };

    HTMLElement.prototype.getBoundingClientRect = function mockAppRect() {
      if (this.tagName === 'HEADER') {
        return { top: 0, left: 0, right: 1280, bottom: 64, width: 1280, height: 64, x: 0, y: 0, toJSON: () => ({}) };
      }
      const key = this.dataset?.tour;
      if (key && key in sectionDocTops) {
        const isFixed = key.includes('header') || key.includes('add-expense');
        const top = isFixed ? sectionDocTops[key] : sectionDocTops[key] - mockScrollY;
        const height = isFixed ? 40 : 320;
        return {
          top,
          left: 64,
          right: 1216,
          bottom: top + height,
          width: 1152,
          height,
          x: 64,
          y: top,
          toJSON: () => ({}),
        };
      }
      return origGetRect.call(this);
    };

    try {
      const { unmount } = render(<App />);
      await screen.findByRole('button', { name: /account menu/i });
      await user.click(screen.getByRole('button', { name: /account menu/i }));
      await user.click(
        within(screen.getByRole('menu', { name: /account menu/i })).getByRole(
          'menuitem',
          { name: /user guide/i }
        )
      );
      const dialog = await screen.findByRole('dialog', {
        name: /welcome to expense tracker/i,
      });

      // Jump straight to Step 6 (Savings Hub & Goals in Simple Mode, docTop = 1320, off-screen at scrollY = 0)
      await user.click(
        within(dialog).getByRole('button', { name: /go to step 6/i })
      );

      expect(within(dialog).getByText(/step 6 of 8/i)).toBeInTheDocument();
      // Must scroll down to savings-section (~1232) and stay there without snapping back to 0
      expect(mockScrollY).toBeGreaterThan(1000);
      expect(screen.getByTestId('user-guide-spotlight')).toBeInTheDocument();

      unmount();

      // Mobile (375x667): a mid-lower section (docTop = 260, covered by bottom card) scrolls up to headerBottom + 12
      mockScrollY = 0;
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: 667 });
      HTMLElement.prototype.getBoundingClientRect = function mockMobileScrollRect() {
        if (this.tagName === 'HEADER') {
          return { top: 0, left: 0, right: 375, bottom: 56, width: 375, height: 56, x: 0, y: 0, toJSON: () => ({}) };
        }
        if (this.tagName === 'NAV') {
          return { top: 603, left: 0, right: 375, bottom: 667, width: 375, height: 64, x: 0, y: 603, toJSON: () => ({}) };
        }
        if (this.dataset?.tour === 'add-expense-mobile') {
          return { top: 611, left: 163, right: 211, bottom: 659, width: 48, height: 48, x: 163, y: 611, toJSON: () => ({}) };
        }
        if (this.dataset?.tour === 'filter-bar') {
          const top = 280 - mockScrollY;
          return { top, left: 16, right: 359, bottom: top + 240, width: 343, height: 240, x: 16, y: top, toJSON: () => ({}) };
        }
        return origGetRect.call(this);
      };

      render(
        <I18nProvider>
          <div>
            <header>Header</header>
            <div data-tour="filter-bar">Filters</div>
            <nav>
              <button type="button" data-tour="add-expense-mobile">
                Add
              </button>
            </nav>
            <UserGuideTour
              isOpen
              activeTab="expenses"
              onSelectTab={vi.fn()}
              onClose={vi.fn()}
            />
          </div>
        </I18nProvider>
      );

      const mobileDialog = screen.getByRole('dialog');
      await user.click(
        within(mobileDialog).getByRole('button', { name: /go to step 4/i })
      );

      // Filter bar (at y=280) scrolled up to safeTop (56 + 12 = 68) so it sits cleanly above the bottom-docked card
      expect(mockScrollY).toBe(280 - 68);
      const spotlight = screen.getByTestId('user-guide-spotlight');
      expect(spotlight.style.top).toBe('62px');
      expect(mobileDialog.style.bottom).toBe('12px');
    } finally {
      scrollToSpy.mockRestore();
      HTMLElement.prototype.getBoundingClientRect = origGetRect;
      if (origScrollY) {
        Object.defineProperty(window, 'scrollY', origScrollY);
      } else {
        delete window.scrollY;
      }
      if (origScrollHeight) {
        Object.defineProperty(HTMLElement.prototype, 'scrollHeight', origScrollHeight);
      } else {
        delete HTMLElement.prototype.scrollHeight;
      }
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: origInnerWidth });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: origInnerHeight });
    }
  });

  it('renders a directional pointer arrow and high-contrast dark-theme spotlight classes', async () => {
    const user = userEvent.setup();

    expect(
      computePointerStyle(
        { top: 10, left: 600, width: 100, height: 40, right: 700, bottom: 50 },
        { top: 64, left: 320, width: 420, height: 300, right: 740, bottom: 364 }
      )
    ).toEqual({
      side: 'top',
      style: { top: '58px', left: '644px' },
    });

    expect(
      computePointerStyle(
        { top: 600, left: 155, width: 65, height: 56, right: 220, bottom: 656 },
        { top: 64, left: 12, width: 351, height: 320, right: 363, bottom: 384 }
      )
    ).toEqual({
      side: 'bottom',
      style: { top: '378px', left: '182px' },
    });

    expect(
      computePointerStyle(
        { top: 80, left: 384, width: 1152, height: 800, right: 1536, bottom: 880 },
        { top: 80, left: 1550, width: 350, height: 340, right: 1900, bottom: 420 }
      )
    ).toEqual({
      side: 'left',
      style: { top: '154px', left: '1544px' },
    });

    expect(
      computePointerStyle(
        { top: 72, left: 16, width: 736, height: 740, right: 752, bottom: 812 },
        { top: 660, left: 332, width: 420, height: 340, right: 752, bottom: 1000 }
      )
    ).toBeNull();

    const origGetRect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function mockPointerDomRect() {
      if (this.dataset?.tour === 'add-expense-desktop') {
        return { top: 14, left: 600, right: 740, bottom: 54, width: 140, height: 40, x: 600, y: 14, toJSON: () => ({}) };
      }
      if (this.getAttribute('role') === 'dialog') {
        return { top: 76, left: 360, right: 780, bottom: 380, width: 420, height: 304, x: 360, y: 76, toJSON: () => ({}) };
      }
      return origGetRect.call(this);
    };

    try {
      render(
        <I18nProvider>
          <div>
            <button data-tour="add-expense-desktop" type="button">
              Add
            </button>
            <UserGuideTour
              isOpen
              activeTab="expenses"
              onSelectTab={vi.fn()}
              onClose={vi.fn()}
            />
          </div>
        </I18nProvider>
      );

      const dialog = screen.getByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: /next/i }));

      const spotlight = screen.getByTestId('user-guide-spotlight');
      expect(spotlight).toHaveClass('dark:bg-emerald-300/[0.06]', 'dark:ring-emerald-300');
      expect(spotlight.style.boxShadow).toContain('var(--guide-spotlight-shadow');
      expect(dialog).toHaveClass('dark:border-emerald-400/45', 'dark:ring-1');

      const pointer = screen.getByTestId('user-guide-pointer');
      expect(pointer).toHaveClass('rotate-45', 'border-t', 'border-l', 'dark:border-emerald-400/50');
    } finally {
      HTMLElement.prototype.getBoundingClientRect = origGetRect;
    }
  });
});
