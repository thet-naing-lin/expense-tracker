import { isSupabaseConfigured, supabase } from './supabaseClient.js';

const SKIP_STORAGE_KEY = 'skipgc';
const SKIP_VALUE = 't';
const SESSION_STORAGE_KEY = 'ledgerflow-analytics-sid';
const TABLE_NAME = 'usage_events';
const MAX_PATH_LEN = 120;
const MAX_TITLE_LEN = 120;
const MAX_LOCALE_LEN = 16;
const MAX_REFERRER_LEN = 120;
const MAX_VIEWPORT_WIDTH = 16384;

let initialized = false;
let tableMissing = false;
let lastTrackedPath = null;
let cachedSessionId = null;

function readSkipFlag() {
  try {
    return window.localStorage.getItem(SKIP_STORAGE_KEY) === SKIP_VALUE;
  } catch {
    return false;
  }
}

function applyUrlOptOutToggle() {
  try {
    const url = new URL(window.location.href);
    const param = url.searchParams.get('notrack');
    if (param === '1' || param === 'true') {
      window.localStorage.setItem(SKIP_STORAGE_KEY, SKIP_VALUE);
      url.searchParams.delete('notrack');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    } else if (param === '0' || param === 'false') {
      window.localStorage.removeItem(SKIP_STORAGE_KEY);
      url.searchParams.delete('notrack');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  } catch {
    // Ignore URL/storage errors in restricted contexts.
  }
}

function isLocalHostname(hostname) {
  if (!hostname) return false;
  const lower = hostname.toLowerCase();
  return (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '[::1]' ||
    lower === '::1' ||
    lower.endsWith('.local')
  );
}

function generateSessionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function getSessionId() {
  if (cachedSessionId) return cachedSessionId;
  try {
    const existing = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9-]{8,64}$/.test(existing)) {
      cachedSessionId = existing;
      return cachedSessionId;
    }
    const created = generateSessionId();
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, created);
    cachedSessionId = created;
    return cachedSessionId;
  } catch {
    cachedSessionId = generateSessionId();
    return cachedSessionId;
  }
}

function getReferrerHost() {
  try {
    const raw = document.referrer;
    if (!raw) return null;
    const refUrl = new URL(raw);
    if (refUrl.hostname === window.location.hostname) return null;
    return refUrl.hostname.slice(0, MAX_REFERRER_LEN) || null;
  } catch {
    return null;
  }
}

function getLocale() {
  try {
    const raw = document.documentElement?.lang || navigator.language || '';
    const cleaned = raw.trim().slice(0, MAX_LOCALE_LEN);
    return cleaned || null;
  } catch {
    return null;
  }
}

function getViewportWidth() {
  try {
    const width = Math.round(Number(window.innerWidth));
    if (!Number.isFinite(width) || width < 0) return null;
    return Math.min(width, MAX_VIEWPORT_WIDTH);
  } catch {
    return null;
  }
}

function sanitizePath(raw, { leadingSlash = true } = {}) {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9/_:-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/\/{2,}/g, '/');
  if (!cleaned) return '';
  const withPrefix = leadingSlash && !cleaned.startsWith('/') ? `/${cleaned}` : cleaned;
  return withPrefix.slice(0, MAX_PATH_LEN);
}

function sanitizeTitle(raw, fallback) {
  const value = typeof raw === 'string' && raw.trim() ? raw.trim() : fallback;
  return value ? value.slice(0, MAX_TITLE_LEN) : null;
}

/**
 * Returns true when analytics should not run (Supabase unconfigured, opt-out flag,
 * local development host, or non-browser environment).
 */
export function isTrackingDisabled() {
  if (typeof window === 'undefined') return true;
  if (!isSupabaseConfigured || !supabase) return true;
  if (import.meta.env?.DEV) return true;
  if (isLocalHostname(window.location?.hostname)) return true;
  if (readSkipFlag()) return true;
  return false;
}

function isMissingTableError(error) {
  const code = error?.code;
  return code === '42P01' || code === 'PGRST205';
}

function sendRow(row) {
  if (!initialized || tableMissing || isTrackingDisabled()) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  try {
    const promise = supabase.from(TABLE_NAME).insert(row);
    if (promise && typeof promise.then === 'function') {
      promise
        .then((result) => {
          if (result?.error && isMissingTableError(result.error)) {
            tableMissing = true;
          }
        })
        .catch(() => {
          // Never let analytics errors disrupt the app.
        });
    }
  } catch {
    // Never let analytics errors disrupt the app.
  }
}

/**
 * Initialize first-party Supabase usage analytics once on app startup.
 * Safe to call offline, in tests, or before the usage_events table exists.
 */
export function initAnalytics() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }

  applyUrlOptOutToggle();

  if (isTrackingDisabled()) {
    return false;
  }

  if (initialized) {
    return true;
  }

  initialized = true;
  tableMissing = false;

  window.addEventListener('appinstalled', () => {
    trackEvent('pwa-installed', 'PWA Installed');
  });

  return true;
}

/**
 * Track a virtual SPA pageview (deduplicates consecutive identical paths).
 */
export function trackPageview(path, title) {
  if (!path || typeof path !== 'string') return;
  if (!initialized || tableMissing || isTrackingDisabled()) return;

  const normalizedPath = sanitizePath(path, { leadingSlash: true });
  if (!normalizedPath || normalizedPath === lastTrackedPath) return;
  lastTrackedPath = normalizedPath;

  sendRow({
    event_type: 'pageview',
    path: normalizedPath,
    title: sanitizeTitle(title, normalizedPath),
    session_id: getSessionId(),
    is_demo: normalizedPath.startsWith('/demo/'),
    locale: getLocale(),
    viewport_width: getViewportWidth(),
    referrer_host: getReferrerHost(),
  });
}

/**
 * Track a privacy-safe custom event (never pass financial amounts, notes, or PII).
 */
export function trackEvent(name, title) {
  if (!name || typeof name !== 'string') return;
  if (!initialized || tableMissing || isTrackingDisabled()) return;

  const safeName = sanitizePath(name, { leadingSlash: false }).replace(/^\/+/, '');
  if (!safeName) return;
  const eventPath = `event/${safeName}`.slice(0, MAX_PATH_LEN);

  sendRow({
    event_type: 'event',
    path: eventPath,
    title: sanitizeTitle(title, safeName),
    session_id: getSessionId(),
    is_demo: Boolean(lastTrackedPath?.startsWith('/demo/')),
    locale: getLocale(),
    viewport_width: getViewportWidth(),
    referrer_host: getReferrerHost(),
  });
}

/**
 * Test helper to reset module state between unit tests.
 */
export function __resetAnalyticsForTests() {
  initialized = false;
  tableMissing = false;
  lastTrackedPath = null;
  cachedSessionId = null;
}
