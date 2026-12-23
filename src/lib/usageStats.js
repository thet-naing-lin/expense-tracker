import { isSupabaseConfigured, supabase } from './supabaseClient.js';

const MAX_ROWS = 5000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Ask Supabase whether the current authenticated user is the analytics admin.
 * Fails closed to false when unconfigured, unauthenticated, offline, or missing RPC.
 */
export async function checkIsAnalyticsAdmin() {
  if (!isSupabaseConfigured || !supabase) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }

  try {
    const { data, error } = await supabase.rpc('is_usage_analytics_admin');
    if (error) return false;
    return data === true;
  } catch {
    return false;
  }
}

export function getRangeStartDate(range, now = new Date()) {
  if (range === '7d') {
    const d = new Date(now.getTime() - 6 * DAY_MS);
    d.setHours(0, 0, 0, 0);
    return d;
  }
  if (range === '30d') {
    const d = new Date(now.getTime() - 29 * DAY_MS);
    d.setHours(0, 0, 0, 0);
    return d;
  }
  return null;
}

/**
 * Fetch anonymous usage events for the authenticated admin account.
 */
export async function fetchUsageEvents({ range = '30d' } = {}) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }

  let query = supabase
    .from('usage_events')
    .select(
      'event_type, path, title, session_id, is_demo, locale, viewport_width, referrer_host, created_at'
    )
    .order('created_at', { ascending: false })
    .limit(MAX_ROWS);

  const startDate = getRangeStartDate(range);
  if (startDate) {
    query = query.gte('created_at', startDate.toISOString());
  }

  const { data, error } = await query;
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

function toDayKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDayLabel(dayKey) {
  const [, m, d] = dayKey.split('-');
  return `${Number(m)}/${Number(d)}`;
}

function classifyDevice(width) {
  if (!Number.isFinite(width) || width <= 0) return 'Unknown';
  if (width < 768) return 'Mobile';
  if (width < 1280) return 'Tablet';
  return 'Desktop';
}

function rankByMap(map, limit = 12) {
  return Array.from(map.values())
    .map((entry) => ({
      ...entry,
      sessions: entry.sessionSet.size,
      sessionSet: undefined,
    }))
    .sort((a, b) => b.count - a.count || b.sessions - a.sessions)
    .slice(0, limit);
}

function rankSessionsByMap(map, limit = 10) {
  return Array.from(map.entries())
    .map(([label, sessionSet]) => ({
      label,
      sessions: sessionSet.size,
    }))
    .sort((a, b) => b.sessions - a.sessions || a.label.localeCompare(b.label))
    .slice(0, limit);
}

/**
 * Pure aggregator converting raw usage_events rows into dashboard datasets.
 */
export function summarizeUsageEvents(
  rows,
  { range = '30d', includeDemo = false, now = new Date() } = {}
) {
  const list = Array.isArray(rows) ? rows : [];
  let demoEvents = 0;
  let realEvents = 0;

  for (const row of list) {
    if (row?.is_demo) demoEvents += 1;
    else realEvents += 1;
  }

  const filtered = includeDemo ? list : list.filter((row) => !row?.is_demo);

  const sessionIds = new Set();
  let pageviews = 0;
  let events = 0;

  const dailyMap = new Map();
  const pagesMap = new Map();
  const eventsMap = new Map();
  const languageMap = new Map();
  const deviceMap = new Map();
  const referrerMap = new Map();

  // Pre-seed date buckets for fixed ranges so the chart shows quiet days clearly.
  const startDate = getRangeStartDate(range, now);
  if (startDate) {
    const cursor = new Date(startDate);
    const todayEnd = new Date(now);
    todayEnd.setHours(23, 59, 59, 999);
    while (cursor <= todayEnd) {
      const key = toDayKey(cursor);
      dailyMap.set(key, {
        day: key,
        label: formatDayLabel(key),
        sessionSet: new Set(),
        pageviews: 0,
        events: 0,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
  }

  for (const row of filtered) {
    if (!row || !row.created_at) continue;
    const sid = row.session_id || 'unknown';
    sessionIds.add(sid);

    const parsedDate = new Date(row.created_at);
    if (!Number.isNaN(parsedDate.getTime())) {
      const key = toDayKey(parsedDate);
      if (!dailyMap.has(key)) {
        dailyMap.set(key, {
          day: key,
          label: formatDayLabel(key),
          sessionSet: new Set(),
          pageviews: 0,
          events: 0,
        });
      }
      const bucket = dailyMap.get(key);
      bucket.sessionSet.add(sid);
      if (row.event_type === 'pageview') bucket.pageviews += 1;
      else bucket.events += 1;
    }

    if (row.event_type === 'pageview') {
      pageviews += 1;
      const pageKey = row.path || '/';
      if (!pagesMap.has(pageKey)) {
        pagesMap.set(pageKey, {
          path: pageKey,
          title: row.title || pageKey,
          count: 0,
          sessionSet: new Set(),
        });
      }
      const pageEntry = pagesMap.get(pageKey);
      pageEntry.count += 1;
      pageEntry.sessionSet.add(sid);

      const lang = (row.locale || 'unknown').toLowerCase();
      if (!languageMap.has(lang)) languageMap.set(lang, new Set());
      languageMap.get(lang).add(sid);

      const device = classifyDevice(Number(row.viewport_width));
      if (!deviceMap.has(device)) deviceMap.set(device, new Set());
      deviceMap.get(device).add(sid);

      if (row.referrer_host) {
        if (!referrerMap.has(row.referrer_host)) {
          referrerMap.set(row.referrer_host, new Set());
        }
        referrerMap.get(row.referrer_host).add(sid);
      }
    } else {
      events += 1;
      const eventKey = row.path || 'event/unknown';
      if (!eventsMap.has(eventKey)) {
        eventsMap.set(eventKey, {
          path: eventKey,
          title: row.title || eventKey.replace(/^event\//, ''),
          count: 0,
          sessionSet: new Set(),
        });
      }
      const eventEntry = eventsMap.get(eventKey);
      eventEntry.count += 1;
      eventEntry.sessionSet.add(sid);
    }
  }

  const daily = Array.from(dailyMap.values())
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((bucket) => ({
      day: bucket.day,
      label: bucket.label,
      sessions: bucket.sessionSet.size,
      pageviews: bucket.pageviews,
      events: bucket.events,
    }));

  return {
    totals: {
      sessions: sessionIds.size,
      pageviews,
      events,
      demoEvents,
      realEvents,
      truncated: list.length >= MAX_ROWS,
    },
    daily,
    pages: rankByMap(pagesMap, 12),
    events: rankByMap(eventsMap, 15),
    languages: rankSessionsByMap(languageMap, 8),
    devices: rankSessionsByMap(deviceMap, 4),
    referrers: rankSessionsByMap(referrerMap, 8),
  };
}
