import { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { CURRENCY_LIST, SAVINGS_GOAL_COLORS } from '../lib/constants.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { useScrollLock } from '../lib/useScrollLock.js';
import { CustomSelect } from './CustomSelect.jsx';

export function SavingsGoalModal({
  isOpen,
  editingGoal,
  defaultCurrency,
  onClose,
  onSubmit,
  saving,
}) {
  const { t, tCurrency } = useI18n();
  useScrollLock(isOpen);
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currency, setCurrency] = useState(defaultCurrency || 'USD');
  const [color, setColor] = useState(SAVINGS_GOAL_COLORS[0]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (editingGoal) {
      setName(editingGoal.name || '');
      setTargetAmount(String(editingGoal.target_amount));
      setCurrency(editingGoal.currency || defaultCurrency || 'USD');
      setColor(editingGoal.color || SAVINGS_GOAL_COLORS[0]);
    } else {
      setName('');
      setTargetAmount('');
      setCurrency(defaultCurrency || 'USD');
      setColor(SAVINGS_GOAL_COLORS[0]);
    }
  }, [isOpen, editingGoal, defaultCurrency]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !saving) onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, saving, onClose]);

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    const trimmedName = name.trim();
    const numericTarget = Number(targetAmount);

    if (!trimmedName) {
      setError(t('goalNameRequiredError'));
      return;
    }

    if (!Number.isFinite(numericTarget) || numericTarget <= 0) {
      setError(t('goalTargetError'));
      return;
    }

    try {
      await onSubmit({
        name: trimmedName,
        target_amount: numericTarget,
        currency,
        color,
      });
    } catch (err) {
      setError(err?.message || 'Failed to save goal.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overscroll-none bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4 dark:bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="savings-goal-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-md sm:rounded-2xl sm:p-6 dark:border dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <h2
            id="savings-goal-modal-title"
            className="text-lg font-bold text-slate-900 dark:text-slate-100"
          >
            {editingGoal ? t('editSavingsGoalTitle') : t('newSavingsGoalTitle')}
          </h2>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close savings goal modal"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="goal-name"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
            >
              {t('goalNameLabel')}
            </label>
            <input
              id="goal-name"
              type="text"
              maxLength={80}
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('goalNamePlaceholder')}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-base font-medium text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="goal-target"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                {t('targetAmountLabel')}
              </label>
              <input
                id="goal-target"
                type="number"
                inputMode="decimal"
                step="any"
                min="0.0001"
                required
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                placeholder="1000"
                className="tabular-nums h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
              />
            </div>

            <div>
              <label
                htmlFor="goal-currency"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                {t('currencyLabel')}
              </label>
              <CustomSelect
                id="goal-currency"
                value={currency}
                onChange={setCurrency}
                variant="field"
                size="lg"
                align="right"
                minMenuWidth={200}
                className="w-full"
                options={CURRENCY_LIST.map((item) => ({
                  value: item.code,
                  triggerLabel: `${item.code} — ${tCurrency(item.code, item.name)}`,
                  label: item.code,
                  description: tCurrency(item.code, item.name),
                }))}
              />
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              {t('accentColorLabel')}
            </span>
            <div className="flex items-center gap-2.5" role="radiogroup" aria-label="Goal color">
              {SAVINGS_GOAL_COLORS.map((swatch) => {
                const active = color === swatch;
                return (
                  <button
                    key={swatch}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={`Color ${swatch}`}
                    onClick={() => setColor(swatch)}
                    className={`h-8 w-8 rounded-full transition ${
                      active
                        ? 'ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-slate-900'
                        : 'opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: swatch }}
                  />
                );
              })}
            </div>
          </div>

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
              <span>{editingGoal ? t('updateGoalBtn') : t('createGoalBtn')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
