import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockState = vi.hoisted(() => ({
  isSupabaseConfigured: true,
  insert: vi.fn(),
  from: vi.fn(),
}));

vi.mock('../lib/supabaseClient.js', () => ({
  get isSupabaseConfigured() {
    return mockState.isSupabaseConfigured;
  },
  get supabase() {
    return mockState.isSupabaseConfigured ? { from: mockState.from } : null;
  },
}));

import {
  __resetAnalyticsForTests,
  initAnalytics,
  isTrackingDisabled,
  trackEvent,
  trackPageview,
} from '../lib/usageTracker.js';

describe('analytics (Supabase usage_events)', () => {
  const originalLocation = window.location;
  const originalReferrer = Object.getOwnPropertyDescriptor(document, 'referrer');

  function setLocation(url) {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: new URL(url),
    });
  }

  function setReferrer(value) {
    Object.defineProperty(document, 'referrer', {
      configurable: true,
      value,
    });
  }

  beforeEach(() => {
    __resetAnalyticsForTests();
    window.localStorage.clear();
    window.sessionStorage.clear();
    mockState.isSupabaseConfigured = true;
    mockState.insert.mockReset().mockResolvedValue({ error: null });
    mockState.from.mockReset().mockReturnValue({ insert: mockState.insert });
    vi.stubEnv('DEV', false);
    setLocation('https://expensetracker.example.com/');
    setReferrer('https://l.facebook.com/l.php?u=secret');
    document.documentElement.lang = 'my';
    vi.spyOn(window.history, 'replaceState').mockImplementation(() => {});
  });

  afterEach(() => {
    __resetAnalyticsForTests();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
    if (originalReferrer) {
      Object.defineProperty(document, 'referrer', originalReferrer);
    }
  });

  it('stays disabled when Supabase is not configured', () => {
    mockState.isSupabaseConfigured = false;
    expect(initAnalytics()).toBe(false);
    expect(isTrackingDisabled()).toBe(true);
    trackPageview('/tab/expenses', 'Tab: expenses');
    expect(mockState.from).not.toHaveBeenCalled();
  });

  it('stays disabled in dev mode and on localhost', () => {
    vi.stubEnv('DEV', true);
    expect(initAnalytics()).toBe(false);
    expect(isTrackingDisabled()).toBe(true);

    vi.stubEnv('DEV', false);
    setLocation('http://localhost:5173/');
    expect(initAnalytics()).toBe(false);
    expect(isTrackingDisabled()).toBe(true);
  });

  it('honors skipgc opt-out flag in localStorage', () => {
    window.localStorage.setItem('skipgc', 't');
    expect(initAnalytics()).toBe(false);
    expect(isTrackingDisabled()).toBe(true);
    trackEvent('expense/created', 'Expense Created');
    expect(mockState.from).not.toHaveBeenCalled();
  });

  it('toggles skipgc via ?notrack=1 and ?notrack=0 query params', () => {
    setLocation('https://expensetracker.example.com/?notrack=1');
    expect(initAnalytics()).toBe(false);
    expect(window.localStorage.getItem('skipgc')).toBe('t');
    expect(window.history.replaceState).toHaveBeenCalled();

    __resetAnalyticsForTests();
    setLocation('https://expensetracker.example.com/?notrack=0');
    expect(initAnalytics()).toBe(true);
    expect(window.localStorage.getItem('skipgc')).toBeNull();
  });

  it('inserts sanitized pageviews and events with hostname-only referrer and reuses session_id', () => {
    expect(initAnalytics()).toBe(true);

    trackPageview('/tab/expenses', 'Tab: expenses');
    trackPageview('/tab/expenses', 'Tab: expenses'); // deduped
    trackEvent('Export CSV!', 'Export CSV');

    expect(mockState.from).toHaveBeenCalledTimes(2);
    expect(mockState.from).toHaveBeenCalledWith('usage_events');

    const firstRow = mockState.insert.mock.calls[0][0];
    const secondRow = mockState.insert.mock.calls[1][0];

    expect(firstRow).toMatchObject({
      event_type: 'pageview',
      path: '/tab/expenses',
      title: 'Tab: expenses',
      is_demo: false,
      locale: 'my',
      referrer_host: 'l.facebook.com',
    });
    expect(firstRow.session_id).toMatch(/^[a-zA-Z0-9-]{8,64}$/);
    expect(secondRow).toMatchObject({
      event_type: 'event',
      path: 'event/export-csv-',
      title: 'Export CSV',
      is_demo: false,
      session_id: firstRow.session_id,
    });
  });

  it('marks demo paths and subsequent demo events with is_demo=true', () => {
    initAnalytics();
    trackPageview('/demo/tab/budget', 'Demo - Tab: budget');
    trackEvent('budget/set', 'Budget: set');

    expect(mockState.insert.mock.calls[0][0].is_demo).toBe(true);
    expect(mockState.insert.mock.calls[1][0].is_demo).toBe(true);
  });

  it('drops same-origin referrers and handles offline gracefully', () => {
    setReferrer('https://expensetracker.example.com/some-page');
    initAnalytics();
    trackPageview('/auth', 'Sign In');
    expect(mockState.insert.mock.calls[0][0].referrer_host).toBeNull();

    const onLineDescriptor = Object.getOwnPropertyDescriptor(
      navigator,
      'onLine'
    );
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: false,
    });
    trackEvent('theme/dark', 'Theme: dark');
    expect(mockState.insert).toHaveBeenCalledTimes(1);

    if (onLineDescriptor) {
      Object.defineProperty(navigator, 'onLine', onLineDescriptor);
    } else {
      Object.defineProperty(navigator, 'onLine', {
        configurable: true,
        value: true,
      });
    }
  });

  it('stops sending for the session when usage_events table does not exist yet', async () => {
    mockState.insert.mockResolvedValueOnce({ error: { code: '42P01' } });
    initAnalytics();

    trackPageview('/auth', 'Sign In');
    await Promise.resolve();
    await Promise.resolve();

    trackEvent('demo-entered', 'Entered Demo Mode');
    expect(mockState.insert).toHaveBeenCalledTimes(1);
  });
});
