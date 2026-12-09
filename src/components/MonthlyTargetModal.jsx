import { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { CURRENCY_LIST } from '../lib/constants.js';
import { convertAmount, formatMoney } from '../lib/currency.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { useScrollLock } from '../lib/useScrollLock.js';
import { CustomSelect } from './CustomSelect.jsx';

/**
 * Shared modal dialog for setting a recurring monthly amount + currency target
 * (used for both Monthly Savings Goal and Monthly Spending Budget).
 */
export function MonthlyTargetModal({
  isOpen,
  initialAmount,
  initialCurrency,
  displayCurrency,
  exchangeRates,
  idPrefix,
  title,
  subtitle,
  amountLabel,
  amountPlaceholder,
  saveLabel,
  clearLabel,
  invalidErrorMessage,
  closeAriaLabel,
  fallbackErrorMessage,
  allowClearButton = false,
  onClose,
  onSubmitAmount,
  saving,
}) {
  const { t, tCurrency } = useI18n();
  useScrollLock(isOpen);
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState(displayCurrency || 'USD');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setAmount(initialAmount > 0 ? String(initialAmount) : '');
    setCurrency(initialCurrency || displayCurrency || 'USD');
  }, [isOpen, initialAmount, initialCurrency, displayCurrency]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !saving) onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, saving, onClose]);

  if (!isOpen) return null;

  const numericAmount = amount.trim() === '' ? 0 : Number(amount);
  const showPreview =
    Number.isFinite(numericAmount) &&
    numericAmount > 0 &&
    currency !== displayCurrency;

  async function saveValue(nextAmount) {
    setError('');
    try {
      await onSubmitAmount({ amount: nextAmount, currency });
    } catch (err) {
      setError(err?.message || fallbackErrorMessage);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      setError(invalidErrorMessage);
      return;
    }
    await saveValue(numericAmount);
  }

  const titleId = `${idPrefix}-modal-title`;
  const amountInputId = `${idPrefix}-amount`;
  const currencyInputId = `${idPrefix}-currency`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overscroll-none bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4 dark:bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-md sm:rounded-2xl sm:p-6 dark:border dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-1 flex items-center justify-between">
          <h2
            id={titleId}
            className="text-lg font-bold text-slate-900 dark:text-slate-100"
          >
            {title}
          </h2>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label={closeAriaLabel}
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
          {subtitle}
        </p>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor={amountInputId}
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                {amountLabel}
              </label>
              <input
                id={amountInputId}
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={amountPlaceholder}
                className="tabular-nums h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
              />
            </div>

            <div>
              <label
                htmlFor={currencyInputId}
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                {t('currencyLabel')}
              </label>
              <CustomSelect
                id={currencyInputId}
                value={currency}
                onChange={setCurrency}
                variant="field"
                size="lg"
                align="right"
                minMenuWidth={184}
                className="w-full"
                options={CURRENCY_LIST.map((item) => ({
                  value: item.code,
                  triggerLabel: item.code,
                  label: item.code,
                  description: tCurrency(item.code, item.name),
                }))}
              />
            </div>
          </div>

          {showPreview && (
            <p className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
              ≈{' '}
              <strong className="font-semibold text-slate-700 dark:text-slate-200">
                {formatMoney(
                  convertAmount(
                    numericAmount,
                    currency,
                    displayCurrency,
                    exchangeRates
                  ),
                  displayCurrency
                )}
              </strong>{' '}
              {t('inCurrencyText', { currency: displayCurrency })}
            </p>
          )}

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="h-11 flex-1 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {t('cancel')}
            </button>
            {allowClearButton && initialAmount > 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => saveValue(0)}
                className="h-11 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200 dark:hover:bg-rose-900/50"
              >
                {clearLabel}
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="flex h-11 flex-[1.4] items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{saveLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
