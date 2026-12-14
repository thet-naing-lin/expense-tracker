import { afterEach, describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../lib/i18n.js';
import { applyTheme, getChartThemeColors } from '../lib/theme.js';

describe('i18n translation parity and CSS theme/chart tokens', () => {
  afterEach(() => {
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
