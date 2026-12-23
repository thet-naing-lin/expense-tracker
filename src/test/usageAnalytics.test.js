import { describe, expect, it, vi } from 'vitest';

const mockState = vi.hoisted(() => ({
  isSupabaseConfigured: true,
  rpc: vi.fn(),
}));

vi.mock('../lib/supabaseClient.js', () => ({
  get isSupabaseConfigured() {
    return mockState.isSupabaseConfigured;
  },
  get supabase() {
    return mockState.isSupabaseConfigured ? { rpc: mockState.rpc } : null;
  },
}));

import {
  checkIsAnalyticsAdmin,
  getRangeStartDate,
  summarizeUsageEvents,
} from '../lib/usageAnalytics.js';

describe('usageAnalytics helper', () => {
  it('checks admin access safely via Supabase RPC', async () => {
    mockState.isSupabaseConfigured = true;
    mockState.rpc.mockResolvedValueOnce({ data: true, error: null });
    expect(await checkIsAnalyticsAdmin()).toBe(true);
    expect(mockState.rpc).toHaveBeenCalledWith('is_usage_analytics_admin');

    mockState.rpc.mockResolvedValueOnce({ data: false, error: null });
    expect(await checkIsAnalyticsAdmin()).toBe(false);

    mockState.rpc.mockResolvedValueOnce({ data: null, error: { code: '42883' } });
    expect(await checkIsAnalyticsAdmin()).toBe(false);

    mockState.isSupabaseConfigured = false;
    expect(await checkIsAnalyticsAdmin()).toBe(false);
  });

  it('computes start dates for 7d, 30d, and all ranges', () => {
    const now = new Date('2026-12-23T12:00:00Z');
    const start7 = getRangeStartDate('7d', now);
    const start30 = getRangeStartDate('30d', now);
    expect(start7).toBeInstanceOf(Date);
    expect(start30).toBeInstanceOf(Date);
    expect(start30.getTime()).toBeLessThan(start7.getTime());
    expect(getRangeStartDate('all', now)).toBeNull();
  });

  it('summarizes sessions, pageviews, events, devices, languages, and demo filtering', () => {
    const now = new Date('2026-12-23T12:00:00Z');
    const rows = [
      {
        event_type: 'pageview',
        path: '/tab/expenses',
        title: 'Tab: expenses',
        session_id: 'sess-1111',
        is_demo: false,
        locale: 'my',
        viewport_width: 390,
        referrer_host: 'l.facebook.com',
        created_at: '2026-12-23T08:00:00Z',
      },
      {
        event_type: 'event',
        path: 'event/expense/created',
        title: 'Expense Created',
        session_id: 'sess-1111',
        is_demo: false,
        locale: 'my',
        viewport_width: 390,
        referrer_host: null,
        created_at: '2026-12-23T08:05:00Z',
      },
      {
        event_type: 'pageview',
        path: '/tab/budget',
        title: 'Tab: budget',
        session_id: 'sess-2222',
        is_demo: false,
        locale: 'en',
        viewport_width: 1440,
        referrer_host: null,
        created_at: '2026-12-22T10:00:00Z',
      },
      {
        event_type: 'pageview',
        path: '/demo/tab/expenses',
        title: 'Demo - Tab: expenses',
        session_id: 'sess-demo',
        is_demo: true,
        locale: 'en',
        viewport_width: 900,
        referrer_host: null,
        created_at: '2026-12-23T09:00:00Z',
      },
    ];

    const realOnly = summarizeUsageEvents(rows, {
      range: '7d',
      includeDemo: false,
      now,
    });
    expect(realOnly.totals).toMatchObject({
      sessions: 2,
      pageviews: 2,
      events: 1,
      demoEvents: 1,
      realEvents: 3,
      truncated: false,
    });
    expect(realOnly.daily).toHaveLength(7);
    expect(realOnly.pages[0]).toMatchObject({
      path: '/tab/expenses',
      count: 1,
      sessions: 1,
    });
    expect(realOnly.events[0]).toMatchObject({
      path: 'event/expense/created',
      count: 1,
      sessions: 1,
    });
    expect(realOnly.devices.map((d) => d.label)).toEqual(['Desktop', 'Mobile']);
    expect(realOnly.languages.map((l) => l.label)).toEqual(['en', 'my']);
    expect(realOnly.referrers).toEqual([
      { label: 'l.facebook.com', sessions: 1 },
    ]);

    const withDemo = summarizeUsageEvents(rows, {
      range: '7d',
      includeDemo: true,
      now,
    });
    expect(withDemo.totals).toMatchObject({
      sessions: 3,
      pageviews: 3,
      events: 1,
    });
  });
});
