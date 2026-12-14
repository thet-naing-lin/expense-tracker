export const THEME_STORAGE_KEY = 'ledgerflow-theme';

export function getInitialTheme() {
  if (typeof window === 'undefined') return 'light';

  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions)
  }

  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }

  return 'light';
}

export function getCssThemeToken(tokenName, fallback = '') {
  if (
    typeof document !== 'undefined' &&
    typeof window !== 'undefined' &&
    typeof window.getComputedStyle === 'function'
  ) {
    const value = window
      .getComputedStyle(document.documentElement)
      .getPropertyValue(tokenName)
      .trim();
    if (value) return value;
  }
  return fallback;
}

export function getChartThemeColors() {
  return {
    gridStroke: getCssThemeToken(
      '--chart-grid-stroke',
      'var(--chart-grid-stroke)'
    ),
    tickColor: getCssThemeToken(
      '--chart-tick-color',
      'var(--chart-tick-color)'
    ),
  };
}

export function applyTheme(theme) {
  const isDark = theme === 'dark';

  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', isDark);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      const surfaceBg = getCssThemeToken('--app-surface-bg');
      if (surfaceBg) {
        meta.setAttribute('content', surfaceBg);
      }
    }
  }

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }
}
