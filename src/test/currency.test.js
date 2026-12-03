import { describe, expect, it } from 'vitest';
import {
  convertAmount,
  formatMoney,
  normalizeExchangeRates,
  validateExchangeRates,
} from '../lib/currency.js';

describe('currency utilities', () => {
  const rates = {
    USD: 1,
    MMK: 4500,
    THB: 35,
    SGD: 1.35,
    TWD: 32,
  };

  it('returns exact amount when source and target currencies match', () => {
    expect(convertAmount(12345.67, 'MMK', 'MMK', rates)).toBe(12345.67);
    expect(convertAmount(99.99, 'USD', 'USD', rates)).toBe(99.99);
  });

  it('converts across currencies using USD base rates', () => {
    expect(convertAmount(4500, 'MMK', 'USD', rates)).toBeCloseTo(1, 6);
    expect(convertAmount(2, 'USD', 'MMK', rates)).toBeCloseTo(9000, 6);
    expect(convertAmount(350, 'THB', 'MMK', rates)).toBeCloseTo(45000, 6);
    expect(convertAmount(1.35, 'SGD', 'TWD', rates)).toBeCloseTo(32, 6);
  });

  it('normalizes invalid or missing rates back to defaults while anchoring USD=1', () => {
    const normalized = normalizeExchangeRates({
      USD: 99,
      MMK: 5000,
      THB: -5,
      SGD: 'abc',
    });

    expect(normalized.USD).toBe(1);
    expect(normalized.MMK).toBe(5000);
    expect(normalized.THB).toBeGreaterThan(0);
    expect(normalized.SGD).toBeGreaterThan(0);
    expect(normalized.TWD).toBeGreaterThan(0);
  });

  it('validates custom exchange rates', () => {
    expect(validateExchangeRates(rates)).toEqual({ valid: true, errors: {} });

    const invalid = validateExchangeRates({
      USD: 1,
      MMK: 0,
      THB: -10,
      SGD: '',
      TWD: 32,
    });
    expect(invalid.valid).toBe(false);
    expect(Object.keys(invalid.errors)).toEqual(['MMK', 'THB', 'SGD']);
  });

  it('formats all supported currencies unambiguously', () => {
    expect(formatMoney(45000, 'MMK')).toBe('45,000 MMK');
    expect(formatMoney(12.5, 'USD')).toBe('$12.50');
    expect(formatMoney(350, 'THB')).toBe('฿350.00');
    expect(formatMoney(18.4, 'SGD')).toBe('S$18.40');
    expect(formatMoney(1200, 'TWD')).toBe('NT$1,200');
    expect(formatMoney(1500.5, 'MMK', { preserveDecimals: true })).toBe(
      '1,500.5 MMK'
    );
  });
});
