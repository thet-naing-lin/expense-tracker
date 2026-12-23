import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetAnalyticsForTests,
  initAnalytics,
  isTrackingDisabled,
  trackEvent,
  trackPageview,
} from '../lib/analytics.js';

describe('analytics (GoatCounter)', () => {
  const originalLocation = window.location;

  function setLocation(url) {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: new URL(url),
    });
  }

  beforeEach(() => {
    __resetAnalyticsForTests();
    window.localStorage.clear();
    document.getElementById('goatcounter-script')?.remove();
    delete window.goatcounter;
    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_GOATCOUNTER_CODE', 'my-ledger');
    setLocation('https://expense-tracker.example.com/');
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
  });

  it('stays disabled when VITE_GOATCOUNTER_CODE is unset', () => {
    vi.stubEnv('VITE_GOATCOUNTER_CODE', '');
    expect(initAnalytics()).toBe(false);
    expect(isTrackingDisabled()).toBe(true);
    expect(document.getElementById('goatcounter-script')).toBeNull();
  });

  it('stays disabled on invalid subdomain codes', () => {
    expect(initAnalytics({ code: 'bad code!' })).toBe(false);
    expect(document.getElementById('goatcounter-script')).toBeNull();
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
    expect(document.getElementById('goatcounter-script')).toBeNull();
  });

  it('toggles skipgc via ?notrack=1 and ?notrack=0 query params', () => {
    setLocation('https://expense-tracker.example.com/?notrack=1');
    expect(initAnalytics()).toBe(false);
    expect(window.localStorage.getItem('skipgc')).toBe('t');
    expect(window.history.replaceState).toHaveBeenCalled();

    __resetAnalyticsForTests();
    setLocation('https://expense-tracker.example.com/?notrack=0');
    expect(initAnalytics()).toBe(true);
    expect(window.localStorage.getItem('skipgc')).toBeNull();
  });

  it('injects GoatCounter script with no_onload and flushes queued events on load', () => {
    expect(initAnalytics()).toBe(true);
    expect(window.goatcounter.no_onload).toBe(true);

    const script = document.getElementById('goatcounter-script');
    expect(script).not.toBeNull();
    expect(script.getAttribute('data-goatcounter')).toBe(
      'https://my-ledger.goatcounter.com/count'
    );
    expect(script.src).toBe('https://gc.zgo.at/count.js');

    trackPageview('/tab/expenses', 'Tab: expenses');
    trackPageview('/tab/expenses', 'Tab: expenses'); // deduped
    trackEvent('expense/created', 'Expense Created');

    const countSpy = vi.fn();
    window.goatcounter.count = countSpy;
    script.onload();

    expect(countSpy).toHaveBeenCalledTimes(2);
    expect(countSpy).toHaveBeenNthCalledWith(1, {
      path: '/tab/expenses',
      title: 'Tab: expenses',
      event: false,
    });
    expect(countSpy).toHaveBeenNthCalledWith(2, {
      path: 'event/expense/created',
      title: 'Expense Created',
      event: true,
    });
  });

  it('drops queued events cleanly if script fails to load (e.g. ad blocker)', () => {
    initAnalytics();
    const script = document.getElementById('goatcounter-script');
    trackEvent('demo-entered', 'Entered Demo Mode');
    script.onerror();

    const countSpy = vi.fn();
    window.goatcounter.count = countSpy;
    trackEvent('theme/dark', 'Theme: dark');
    expect(countSpy).not.toHaveBeenCalled();
  });

  it('sanitizes event names and sends directly when script is loaded', () => {
    initAnalytics();
    const countSpy = vi.fn();
    window.goatcounter.count = countSpy;

    trackEvent('Export CSV!', 'Export CSV');
    expect(countSpy).toHaveBeenCalledWith({
      path: 'event/export-csv-',
      title: 'Export CSV',
      event: true,
    });
  });
});
