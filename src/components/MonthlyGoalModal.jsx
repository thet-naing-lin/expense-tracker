import { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { CURRENCY_LIST } from '../lib/constants.js';
import { convertAmount, formatMoney } from '../lib/currency.js';
import { useI18n } from '../lib/I18nContext.jsx';

export function MonthlyGoalModal({
  isOpen,
  monthlyGoal,
  monthlyGoalCurrency,
  displayCurrency,
  exchangeRates,
  onClose,
  onSave,
  saving,
}) {
  const { t } = useI18n();
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState(displayCurrency || 'USD');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setAmount(monthlyGoal > 0 ? String(monthlyGoal) : '');
    setCurrency(monthlyGoalCurrency || displayCurrency || 'USD');
  }, [isOpen, monthlyGoal, monthlyGoalCurrency, displayCurrency]);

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

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      setError(t('monthlyGoalInvalidError'));
      return;
    }

    try {
      await onSave({
        monthly_savings_goal: numericAmount,
        monthly_savings_goal_currency: currency,
      });
    } catch (err) {
      setError(err?.message || 'Failed to save monthly goal.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4 dark:bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="monthly-goal-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="w-full rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-md sm:rounded-2xl sm:p-6 dark:border dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-1 flex items-center justify-between">
          <h2
            id="monthly-goal-modal-title"
            className="text-lg font-bold text-slate-900 dark:text-slate-100"
          >
            {t('monthlySavingsGoalTitle')}
          </h2>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close monthly goal modal"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
          {t('monthlyGoalSubtitle')}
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
                htmlFor="monthly-goal-amount"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                {t('monthlyTargetLabel')}
              </label>
              <input
                id="monthly-goal-amount"
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={t('monthlyTargetPlaceholder')}
                className="tabular-nums h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
              />
            </div>

            <div>
              <label
                htmlFor="monthly-goal-currency"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                {t('currencyLabel')}
              </label>
              <select
                id="monthly-goal-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="h-11 w-full cursor-pointer rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-semibold text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
              >
                {CURRENCY_LIST.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.code}
                  </option>
                ))}
              </select>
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
            <button
              type="submit"
              disabled={saving}
              className="flex h-11 flex-[1.4] items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{t('saveMonthlyGoalBtn')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
