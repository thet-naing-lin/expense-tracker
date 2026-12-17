import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '../components/ErrorBoundary.jsx';
import { LANGUAGE_STORAGE_KEY, TRANSLATIONS } from '../lib/i18n.js';
import { applyTheme, getChartThemeColors } from '../lib/theme.js';

describe('i18n translation parity and CSS theme/chart tokens', () => {
  afterEach(() => {
    window.localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    document.documentElement.classList.remove('dark');
    document.documentElement.style.removeProperty('--chart-grid-stroke');
    document.documentElement.style.removeProperty('--chart-tick-color');
    document.documentElement.style.removeProperty('--app-surface-bg');
    document.head.querySelectorAll('meta[name="theme-color"]').forEach((el) => {
      el.remove();
    });
  });

  it('keeps identical translation keys across en, my, and zh', () => {
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    const myKeys = Object.keys(TRANSLATIONS.my).sort();
    const zhKeys = Object.keys(TRANSLATIONS.zh).sort();

    expect(myKeys).toEqual(enKeys);
    expect(zhKeys).toEqual(enKeys);

    for (const lang of ['en', 'my', 'zh']) {
      expect(
        TRANSLATIONS[lang].goldInvalidPurityPriceError({ purity: '22K' })
      ).toContain('22K');
    }
  });

  it('renders localized ErrorBoundary fallback strings via getInitialLanguage with English fallback', () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    function Boom() {
      throw new Error('Crash test');
    }

    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'zh');
      const { unmount } = render(
        <ErrorBoundary>
          <Boom />
        </ErrorBoundary>
      );
      expect(screen.getByRole('heading', { name: '出错了' })).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: '重试' })
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: '重新加载页面' })
      ).toBeInTheDocument();
      unmount();

      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'unknown-lang');
      render(
        <ErrorBoundary>
          <Boom />
        </ErrorBoundary>
      );
      expect(
        screen.getByRole('heading', { name: 'Something went wrong' })
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Try again' })
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Reload page' })
      ).toBeInTheDocument();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it('reads chart and theme-color values from CSS custom properties', () => {
    document.documentElement.style.setProperty('--chart-grid-stroke', '#112233');
    document.documentElement.style.setProperty('--chart-tick-color', '#445566');
    expect(getChartThemeColors()).toEqual({
      gridStroke: '#112233',
      tickColor: '#445566',
    });

    const meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    document.head.appendChild(meta);

    document.documentElement.style.setProperty('--app-surface-bg', '#abcdef');
    applyTheme('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(meta.getAttribute('content')).toBe('#abcdef');
  });
});
