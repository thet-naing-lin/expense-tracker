import {
  CURRENCY_CODES,
  CURRENCY_META,
  DEFAULT_EXCHANGE_RATES,
} from './constants.js';

/**
 * Ensures every supported currency has a valid positive finite numeric rate,
 * anchoring USD = 1.
 */
export function normalizeExchangeRates(rawRates) {
  const normalized = { ...DEFAULT_EXCHANGE_RATES };

  if (rawRates && typeof rawRates === 'object') {
    for (const code of CURRENCY_CODES) {
      if (code === 'USD') {
        normalized.USD = 1;
        continue;
      }
      const parsed = Number(rawRates[code]);
      if (Number.isFinite(parsed) && parsed > 0) {
        normalized[code] = parsed;
      }
    }
  }

  normalized.USD = 1;
  return normalized;
}

/**
 * Validates editable exchange rate inputs (1 USD = X currency).
 */
export function validateExchangeRates(rates) {
  const errors = {};

  for (const code of CURRENCY_CODES) {
    if (code === 'USD') continue;
    const raw = rates?.[code];
    const num = Number(raw);
    if (raw === '' || raw === null || raw === undefined || !Number.isFinite(num) || num <= 0) {
      errors[code] = `Enter a positive rate for ${code}`;
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Converts an amount from `fromCurrency` to `toCurrency` via USD base rates.
 * Rates represent `1 USD = rate * currency`.
 */
export function convertAmount(amount, fromCurrency, toCurrency, exchangeRates) {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount)) {
    return 0;
  }

  if (fromCurrency === toCurrency) {
    return numericAmount;
  }

  const rates = normalizeExchangeRates(exchangeRates);
  const fromRate = rates[fromCurrency] || DEFAULT_EXCHANGE_RATES[fromCurrency] || 1;
  const toRate = rates[toCurrency] || DEFAULT_EXCHANGE_RATES[toCurrency] || 1;

  return (numericAmount / fromRate) * toRate;
}

/**
 * Formats an amount cleanly for display without locale ambiguity between $, S$, and NT$.
 */
export function formatMoney(amount, currency = 'USD', options = {}) {
  const { preserveDecimals = false, compact = false } = options;
  const numericAmount = Number(amount);
  const safeAmount = Number.isFinite(numericAmount) ? numericAmount : 0;
  const meta = CURRENCY_META[currency] || CURRENCY_META.USD;

  if (compact && Math.abs(safeAmount) >= 1000) {
    const compactFormatted = new Intl.NumberFormat('en-US', {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(safeAmount);
    return currency === 'MMK'
      ? `${compactFormatted} MMK`
      : `${meta.symbol}${compactFormatted}`;
  }

  let minimumFractionDigits = meta.decimals;
  let maximumFractionDigits = meta.decimals;

  if (preserveDecimals && meta.decimals === 0 && !Number.isInteger(safeAmount)) {
    maximumFractionDigits = 2;
  }

  const formattedNumber = new Intl.NumberFormat('en-US', {
    minimumFractionDigits,
    maximumFractionDigits,
  }).format(Math.abs(safeAmount));

  const sign = safeAmount < 0 ? '-' : '';

  if (currency === 'MMK') {
    return `${sign}${formattedNumber} MMK`;
  }

  return `${sign}${meta.symbol}${formattedNumber}`;
}
