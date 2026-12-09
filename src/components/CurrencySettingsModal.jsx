import { useEffect, useState } from 'react';
import { Loader2, RotateCcw, X } from 'lucide-react';
import {
  CURRENCY_LIST,
  DEFAULT_EXCHANGE_RATES,
} from '../lib/constants.js';
import {
  convertAmount,
  formatMoney,
  validateExchangeRates,
} from '../lib/currency.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { useScrollLock } from '../lib/useScrollLock.js';

export function CurrencySettingsModal({
  isOpen,
  exchangeRates,
  displayCurrency,
  onClose,
  onSave,
  saving,
}) {
  const { t, tCurrency } = useI18n();
  useScrollLock(isOpen);
  const [draftRates, setDraftRates] = useState({});
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setSubmitError('');
    setDraftRates({
      USD: '1',
      MMK: String(exchangeRates.MMK ?? DEFAULT_EXCHANGE_RATES.MMK),
      THB: String(exchangeRates.THB ?? DEFAULT_EXCHANGE_RATES.THB),
      SGD: String(exchangeRates.SGD ?? DEFAULT_EXCHANGE_RATES.SGD),
      TWD: String(exchangeRates.TWD ?? DEFAULT_EXCHANGE_RATES.TWD),
    });
  }, [isOpen, exchangeRates]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !saving) onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, saving, onClose]);

  if (!isOpen) return null;

  function handleResetDefaults() {
    setErrors({});
    setSubmitError('');
    setDraftRates({
      USD: '1',
      MMK: String(DEFAULT_EXCHANGE_RATES.MMK),
      THB: String(DEFAULT_EXCHANGE_RATES.THB),
      SGD: String(DEFAULT_EXCHANGE_RATES.SGD),
      TWD: String(DEFAULT_EXCHANGE_RATES.TWD),
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError('');

    const validation = validateExchangeRates(draftRates);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    const numericRates = {
      USD: 1,
      MMK: Number(draftRates.MMK),
      THB: Number(draftRates.THB),
      SGD: Number(draftRates.SGD),
      TWD: Number(draftRates.TWD),
    };

    try {
      await onSave(numericRates);
    } catch (err) {
      setSubmitError(err?.message || 'Failed to save exchange rates.');
    }
  }

  const previewValid = validateExchangeRates(draftRates).valid;
  const previewRates = previewValid
    ? {
        USD: 1,
        MMK: Number(draftRates.MMK),
        THB: Number(draftRates.THB),
        SGD: Number(draftRates.SGD),
        TWD: Number(draftRates.TWD),
      }
    : exchangeRates;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overscroll-none bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4 dark:bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="currency-settings-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-lg sm:rounded-2xl sm:p-6 dark:border dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-1 flex items-center justify-between">
          <h2
            id="currency-settings-title"
            className="text-lg font-bold text-slate-900 dark:text-slate-100"
          >
            {t('currencySettingsTitle')}
          </h2>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close currency settings"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
          {t('currencySettingsSubtitle')}
        </p>

        {submitError && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
          >
            {submitError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {CURRENCY_LIST.map((item) => {
            const isBase = item.code === 'USD';
            const fieldError = errors[item.code];

            return (
              <div
                key={item.code}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700/80 dark:bg-slate-800/60"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {item.code}
                      </span>
                      <span className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {tCurrency(item.code, item.name)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {isBase
                        ? t('referenceBaseCurrency')
                        : `1 USD = ${draftRates[item.code] || '?'} ${item.code}`}
                    </p>
                  </div>

                  {isBase ? (
                    <span className="rounded-lg bg-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                      {t('baseRateBadge')}
                    </span>
                  ) : (
                    <div className="w-36 shrink-0">
                      <label htmlFor={`rate-${item.code}`} className="sr-only">
                        {item.code} per 1 USD
                      </label>
                      <input
                        id={`rate-${item.code}`}
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0.0001"
                        value={draftRates[item.code] ?? ''}
                        onChange={(e) => {
                          setDraftRates((prev) => ({
                            ...prev,
                            [item.code]: e.target.value,
                          }));
                        }}
                        className={`tabular-nums h-10 w-full rounded-xl border bg-white px-3 text-right text-base font-semibold text-slate-900 focus:outline-none md:text-sm dark:bg-slate-900 dark:text-slate-100 ${
                          fieldError
                            ? 'border-rose-400 focus:border-rose-600'
                            : 'border-slate-200 focus:border-slate-900 dark:border-slate-600 dark:focus:border-emerald-500'
                        }`}
                      />
                    </div>
                  )}
                </div>
                {fieldError && (
                  <p className="mt-1.5 text-right text-xs font-medium text-rose-600 dark:text-rose-400">
                    {fieldError}
                  </p>
                )}
              </div>
            );
          })}

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700/80 dark:bg-slate-800/60">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t('crossRatePreviewTitle', { currency: displayCurrency })}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              {CURRENCY_LIST.filter((c) => c.code !== displayCurrency).map((c) => (
                <div
                  key={c.code}
                  className="tabular-nums flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 dark:bg-slate-900"
                >
                  <span className="font-medium text-slate-500 dark:text-slate-400">
                    1 {c.code}
                  </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    {formatMoney(
                      convertAmount(1, c.code, displayCurrency, previewRates),
                      displayCurrency,
                      { preserveDecimals: true }
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleResetDefaults}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {t('resetDefaults')}
            </button>

            <div className="flex flex-1 justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>{t('saveRates')}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
