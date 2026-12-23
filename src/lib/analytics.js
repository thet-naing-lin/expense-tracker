const SKIP_STORAGE_KEY = 'skipgc';
const SKIP_VALUE = 't';
const SCRIPT_ID = 'goatcounter-script';
const SCRIPT_SRC = 'https://gc.zgo.at/count.js';
const MAX_QUEUE_SIZE = 30;
const VALID_CODE_RE = /^[a-z0-9-]+$/i;

let initialized = false;
let scriptFailed = false;
let lastTrackedPath = null;
let pendingQueue = [];
let activeCode = '';

function getEnvCode() {
  const raw = import.meta.env?.VITE_GOATCOUNTER_CODE;
  return typeof raw === 'string' ? raw.trim() : '';
}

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

/**
 * Returns true when analytics should not run (missing code, opt-out flag,
 * local development host, or non-browser environment).
 */
export function isTrackingDisabled() {
  if (typeof window === 'undefined') return true;
  if (!activeCode && !VALID_CODE_RE.test(getEnvCode())) return true;
  if (import.meta.env?.DEV) return true;
  if (isLocalHostname(window.location?.hostname)) return true;
  if (readSkipFlag()) return true;
  return false;
}

function sendPayload(payload) {
  try {
    if (typeof window !== 'undefined' && typeof window.goatcounter?.count === 'function') {
      window.goatcounter.count(payload);
      return true;
    }
  } catch {
    // Never let analytics errors affect the app.
  }
  return false;
}

function flushQueue() {
  if (pendingQueue.length === 0) return;
  const batch = pendingQueue;
  pendingQueue = [];
  for (const payload of batch) {
    sendPayload(payload);
  }
}

function dispatch(payload) {
  if (!initialized || scriptFailed || isTrackingDisabled()) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  if (sendPayload(payload)) return;

  if (pendingQueue.length < MAX_QUEUE_SIZE) {
    pendingQueue.push(payload);
  }
}

/**
 * Initialize GoatCounter analytics once on app startup.
 * Safe to call offline, in tests, when blocked by ad blockers, or without a code configured.
 */
export function initAnalytics(options = {}) {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }

  applyUrlOptOutToggle();

  const code = (options.code ?? getEnvCode()).trim();
  if (!VALID_CODE_RE.test(code)) {
    return false;
  }

  activeCode = code;

  if (isTrackingDisabled()) {
    return false;
  }

  if (initialized) {
    return true;
  }

  initialized = true;
  scriptFailed = false;

  // Disable automatic initial pageview so our SPA controls virtual paths cleanly.
  window.goatcounter = {
    ...(window.goatcounter || {}),
    no_onload: true,
    allow_local: false,
  };

  if (!document.getElementById(SCRIPT_ID)) {
    const script = document.createElement('script');
    script.id = SCRIPT_ID;
    script.async = true;
    script.src = SCRIPT_SRC;
    script.setAttribute('data-goatcounter', `https://${code}.goatcounter.com/count`);
    script.onload = () => {
      flushQueue();
    };
    script.onerror = () => {
      scriptFailed = true;
      pendingQueue = [];
    };
    document.head.appendChild(script);
  }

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
  if (!initialized || scriptFailed || isTrackingDisabled()) return;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (normalizedPath === lastTrackedPath) return;
  lastTrackedPath = normalizedPath;

  dispatch({
    path: normalizedPath,
    title: title || normalizedPath,
    event: false,
  });
}

/**
 * Track a privacy-safe custom event (never pass financial amounts, notes, or PII).
 */
export function trackEvent(name, title) {
  if (!name || typeof name !== 'string') return;
  const safeName = name.trim().toLowerCase().replace(/[^a-z0-9:/_-]+/g, '-');
  if (!safeName) return;

  dispatch({
    path: `event/${safeName}`,
    title: title || safeName,
    event: true,
  });
}

/**
 * Test helper to reset module state between unit tests.
 */
export function __resetAnalyticsForTests() {
  initialized = false;
  scriptFailed = false;
  lastTrackedPath = null;
  pendingQueue = [];
  activeCode = '';
}
