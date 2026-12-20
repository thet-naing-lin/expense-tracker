import { useEffect, useState } from 'react';
import { Banknote, Loader2, PiggyBank, Split, Wallet, X } from 'lucide-react';
import {
  CURRENCY_LIST,
  CURRENCY_META,
  INCOME_SOURCE_PRESETS,
  INCOME_SOURCE_TRANSLATION_KEYS,
} from '../lib/constants.js';
import { convertAmount, formatMoney } from '../lib/currency.js';
import { getTodayLocalDate } from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { ModalShell } from './ModalShell.jsx';
import { CustomDatePicker } from './CustomDatePicker.jsx';
import { CustomSelect } from './CustomSelect.jsx';
import { Tooltip } from './Tooltip.jsx';

function formatSplitInput(value, currency) {
  if (!Number.isFinite(value) || value <= 0) return '';
  const decimals = CURRENCY_META[currency]?.decimals ?? 2;
  const factor = 10 ** decimals;
  return String(Math.round(value * factor) / factor);
}

function buildIncomeFormState(editingIncome, defaultCurrency) {
  if (editingIncome) {
    return {
      amount: String(editingIncome.amount),
      currency: editingIncome.currency || defaultCurrency || 'USD',
      incomeDate: editingIncome.income_date || getTodayLocalDate(),
      source: editingIncome.source || 'Pocket Money',
      savedAmount:
        editingIncome.saved_amount > 0 ? String(editingIncome.saved_amount) : '',
      spendingAmount:
        editingIncome.spending_amount > 0
          ? String(editingIncome.spending_amount)
          : '',
      savingsSource:
        editingIncome.savings_source === 'monthly' ? 'monthly' : 'extra',
      savingsSourceTouched: true,
      savingsGoalId: editingIncome.savings_goal_id || '',
      note: editingIncome.note || '',
    };
  }
  return {
    amount: '',
    currency: defaultCurrency || 'USD',
    incomeDate: getTodayLocalDate(),
    source: 'Pocket Money',
    savedAmount: '',
    spendingAmount: '',
    savingsSource: 'extra',
    savingsSourceTouched: false,
    savingsGoalId: '',
    note: '',
  };
}

export function IncomeModal({
  isOpen,
  editingIncome,
  savingsGoals = [],
  defaultCurrency,
  displayCurrency,
  exchangeRates,
  onClose,
  onSubmit,
  saving,
}) {
  const { t } = useI18n();
  const initialForm = buildIncomeFormState(editingIncome, defaultCurrency);
  const [amount, setAmount] = useState(initialForm.amount);
  const [currency, setCurrency] = useState(initialForm.currency);
  const [incomeDate, setIncomeDate] = useState(initialForm.incomeDate);
  const [source, setSource] = useState(initialForm.source);
  const [savedAmount, setSavedAmount] = useState(initialForm.savedAmount);
  const [spendingAmount, setSpendingAmount] = useState(initialForm.spendingAmount);
  const [savingsSource, setSavingsSource] = useState(initialForm.savingsSource);
  const [savingsSourceTouched, setSavingsSourceTouched] = useState(
    initialForm.savingsSourceTouched
  );
  const [savingsGoalId, setSavingsGoalId] = useState(initialForm.savingsGoalId);
  const [note, setNote] = useState(initialForm.note);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    const next = buildIncomeFormState(editingIncome, defaultCurrency);
    setAmount(next.amount);
    setCurrency(next.currency);
    setIncomeDate(next.incomeDate);
    setSource(next.source);
    setSavedAmount(next.savedAmount);
    setSpendingAmount(next.spendingAmount);
    setSavingsSource(next.savingsSource);
    setSavingsSourceTouched(next.savingsSourceTouched);
    setSavingsGoalId(next.savingsGoalId);
    setNote(next.note);
  }, [isOpen, editingIncome, defaultCurrency]);

  if (!isOpen) return null;

  const numericAmount = Number(amount);
  const hasValidAmount = Number.isFinite(numericAmount) && numericAmount > 0;
  const numericSaved = savedAmount.trim() === '' ? 0 : Number(savedAmount);
  const numericSpending =
    spendingAmount.trim() === '' ? 0 : Number(spendingAmount);
  const safeSaved =
    Number.isFinite(numericSaved) && numericSaved > 0 ? numericSaved : 0;
  const safeSpending =
    Number.isFinite(numericSpending) && numericSpending > 0
      ? numericSpending
      : 0;
  const splitSum = safeSaved + safeSpending;
  const splitExceeds = hasValidAmount && splitSum > numericAmount + 0.0001;
  const unallocated = hasValidAmount
    ? Math.max(0, numericAmount - splitSum)
    : 0;

  const showConversionPreview =
    hasValidAmount && currency !== displayCurrency;
  const convertedPreview = showConversionPreview
    ? convertAmount(numericAmount, currency, displayCurrency, exchangeRates)
    : 0;

  function handleSelectSourcePreset(preset) {
    setSource(preset);
    if (!savingsSourceTouched) {
      setSavingsSource(
        preset === 'Salary' || preset === 'Freelance' ? 'monthly' : 'extra'
      );
    }
  }

  function applySplitPreset(preset) {
    if (!hasValidAmount) return;
    if (preset === '50-50') {
      const decimals = CURRENCY_META[currency]?.decimals ?? 2;
      const factor = 10 ** decimals;
      const half = Math.floor((numericAmount / 2) * factor) / factor;
      const rest = Number((numericAmount - half).toFixed(decimals));
      setSavedAmount(formatSplitInput(half, currency));
      setSpendingAmount(formatSplitInput(rest, currency));
    } else if (preset === 'save-all') {
      setSavedAmount(formatSplitInput(numericAmount, currency));
      setSpendingAmount('');
    } else if (preset === 'spend-all') {
      setSavedAmount('');
      setSpendingAmount(formatSplitInput(numericAmount, currency));
    } else {
      setSavedAmount('');
      setSpendingAmount('');
    }
  }

  async function handleFormSubmit(e) {
    e.preventDefault();
    setError('');

    if (!hasValidAmount) {
      setError(t('invalidAmountError'));
      return;
    }

    const trimmedSource = source.trim();
    if (!trimmedSource) {
      setError(t('incomeSourceRequiredError'));
      return;
    }

    if (!incomeDate) {
      setError(t('missingDateError'));
      return;
    }

    if (
      !Number.isFinite(numericSaved) ||
      numericSaved < 0 ||
      !Number.isFinite(numericSpending) ||
      numericSpending < 0
    ) {
      setError(t('invalidAmountError'));
      return;
    }

    if (splitExceeds) {
      setError(t('splitExceedsAmountError'));
      return;
    }

    try {
      await onSubmit({
        amount: Number(numericAmount.toFixed(4)),
        currency,
        source: trimmedSource.slice(0, 60),
        income_date: incomeDate,
        note: note.trim().slice(0, 500),
        saved_amount: Number(safeSaved.toFixed(4)),
        spending_amount: Number(safeSpending.toFixed(4)),
        savings_source: savingsSource,
        savings_goal_id: safeSaved > 0 && savingsGoalId ? savingsGoalId : null,
      });
    } catch (err) {
      setError(err?.message || t('errSaveIncome'));
    }
  }

  return (
    <ModalShell
      isOpen={isOpen}
      labelledBy="income-modal-title"
      onClose={onClose}
      disableBackdropClose={saving}
    >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
              <Banknote className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <h2
              id="income-modal-title"
              className="text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              {editingIncome ? t('editIncomeTitle') : t('recordIncomeTitle')}
            </h2>
          </div>
          <Tooltip content={t('closeModalAria')}>
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              aria-label={t('closeModalAria')}
              className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-5 w-5" />
            </button>
          </Tooltip>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleFormSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="income-amount"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                {t('amountLabel')}
              </label>
              <input
                id="income-amount"
                type="number"
                inputMode="decimal"
                step="any"
                min="0.0001"
                required
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="40000"
                className="tabular-nums h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
              />
            </div>

            <div>
              <label
                htmlFor="income-date"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                {t('dateLabel')}
              </label>
              <CustomDatePicker
                id="income-date"
                ariaLabel={t('dateLabel')}
                value={incomeDate}
                onChange={setIncomeDate}
                align="right"
              />
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              {t('currencyLabel')}
            </span>
            <div
              className="grid grid-cols-5 gap-1.5"
              role="radiogroup"
              aria-label={t('incomeCurrencyGroupAria')}
            >
              {CURRENCY_LIST.map((item) => {
                const active = currency === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setCurrency(item.code)}
                    className={`flex h-10 flex-col items-center justify-center rounded-xl border text-xs font-bold transition ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white shadow-xs dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700'
                    }`}
                  >
                    {item.code}
                  </button>
                );
              })}
            </div>
            {showConversionPreview && (
              <p className="tabular-nums mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                ≈{' '}
                <strong className="font-semibold text-slate-700 dark:text-slate-200">
                  {formatMoney(convertedPreview, displayCurrency)}
                </strong>{' '}
                {t('atCurrentRate')}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="income-source"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
            >
              {t('incomeSourceLabel')}
            </label>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {INCOME_SOURCE_PRESETS.map((preset) => {
                const active =
                  source.trim().toLowerCase() === preset.toLowerCase();
                const labelKey = INCOME_SOURCE_TRANSLATION_KEYS[preset];
                const label = labelKey ? t(labelKey) : preset;
                const isMonthlyPreset =
                  preset === 'Salary' || preset === 'Freelance';
                return (
                  <Tooltip
                    key={preset}
                    content={
                      isMonthlyPreset
                        ? t('tipIncomeSourceMonthly')
                        : t('tipIncomeSourceExtra')
                    }
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectSourcePreset(preset)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                        active
                          ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-700'
                      }`}
                    >
                      {label}
                    </button>
                  </Tooltip>
                );
              })}
            </div>
            <input
              id="income-source"
              type="text"
              maxLength={60}
              required
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder={t('incomeSourcePlaceholder')}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-base font-medium text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
            />
          </div>

          {/* Auto-Split Card */}
          <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/25">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-900 dark:text-emerald-300">
                  <Split className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('incomeSplitTitle')}</span>
                </p>
                <p className="mt-0.5 text-[11px] text-emerald-900/75 dark:text-emerald-200/75">
                  {t('incomeSplitSubtitle')}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <Tooltip content={t('tipSplitPreset5050')}>
                <button
                  type="button"
                  disabled={!hasValidAmount}
                  onClick={() => applySplitPreset('50-50')}
                  className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100/70 disabled:cursor-not-allowed disabled:opacity-45 dark:border-emerald-800/70 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-emerald-950/70"
                >
                  {t('splitPreset5050')}
                </button>
              </Tooltip>
              <Tooltip content={t('tipSplitPresetSaveAll')}>
                <button
                  type="button"
                  disabled={!hasValidAmount}
                  onClick={() => applySplitPreset('save-all')}
                  className="rounded-lg border border-cyan-200 bg-white px-2.5 py-1 text-xs font-semibold text-cyan-800 transition hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-cyan-800/70 dark:bg-slate-900 dark:text-cyan-300 dark:hover:bg-cyan-950/70"
                >
                  {t('splitPresetSaveAll')}
                </button>
              </Tooltip>
              <Tooltip content={t('tipSplitPresetSpendAll')}>
                <button
                  type="button"
                  disabled={!hasValidAmount}
                  onClick={() => applySplitPreset('spend-all')}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  {t('splitPresetSpendAll')}
                </button>
              </Tooltip>
              <Tooltip content={t('tipSplitPresetNone')}>
                <button
                  type="button"
                  disabled={!hasValidAmount && !savedAmount && !spendingAmount}
                  onClick={() => applySplitPreset('none')}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-500 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  {t('splitPresetNone')}
                </button>
              </Tooltip>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="income-saved-amount"
                  className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-cyan-900 dark:text-cyan-300"
                >
                  <PiggyBank className="h-3 w-3" aria-hidden="true" />
                  <span>{t('splitSaveAmountLabel')}</span>
                </label>
                <input
                  id="income-saved-amount"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={savedAmount}
                  onChange={(e) => setSavedAmount(e.target.value)}
                  placeholder="0"
                  className="tabular-nums h-10 w-full rounded-xl border border-cyan-200 bg-white px-3 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none md:text-sm dark:border-cyan-800/70 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="income-spending-amount"
                  className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-900 dark:text-emerald-300"
                >
                  <Wallet className="h-3 w-3" aria-hidden="true" />
                  <span>{t('splitSpendAmountLabel')}</span>
                </label>
                <input
                  id="income-spending-amount"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={spendingAmount}
                  onChange={(e) => setSpendingAmount(e.target.value)}
                  placeholder="0"
                  className="tabular-nums h-10 w-full rounded-xl border border-emerald-200 bg-white px-3 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none md:text-sm dark:border-emerald-800/70 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>
            </div>

            {hasValidAmount && (
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
                  splitExceeds
                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-200'
                    : 'bg-white/80 text-slate-700 dark:bg-slate-900/70 dark:text-slate-300'
                }`}
              >
                {splitExceeds ? (
                  <span>{t('splitExceedsAmountError')}</span>
                ) : (
                  <>
                    <span className="tabular-nums">
                      {t('splitUnallocatedLabel')}{' '}
                      <strong className="font-bold text-slate-900 dark:text-slate-100">
                        {formatMoney(unallocated, currency, {
                          preserveDecimals: true,
                        })}
                      </strong>
                    </span>
                    <span className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                      {formatMoney(splitSum, currency, {
                        preserveDecimals: true,
                      })}{' '}
                      /{' '}
                      {formatMoney(numericAmount, currency, {
                        preserveDecimals: true,
                      })}
                    </span>
                  </>
                )}
              </div>
            )}

            {safeSaved > 0 && (
              <div className="space-y-2.5 border-t border-emerald-200/70 pt-2.5 dark:border-emerald-800/60">
                <div>
                  <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-cyan-900 dark:text-cyan-300">
                    {t('savingsSourceLabel')}
                  </span>
                  <div
                    className="grid grid-cols-2 gap-2"
                    role="radiogroup"
                    aria-label={t('savingsSourceLabel')}
                  >
                    <Tooltip content={t('monthlySavingSourceHint')}>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={savingsSource === 'monthly'}
                        onClick={() => {
                          setSavingsSource('monthly');
                          setSavingsSourceTouched(true);
                        }}
                        className={`flex h-9 items-center justify-center rounded-xl border px-2 text-xs font-semibold transition ${
                          savingsSource === 'monthly'
                            ? 'border-cyan-700 bg-cyan-700 text-white shadow-xs dark:border-cyan-500 dark:bg-cyan-500 dark:text-slate-950'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="truncate">
                          {t('monthlySavingSource')}
                        </span>
                      </button>
                    </Tooltip>
                    <Tooltip content={t('extraSavingSourceHint')}>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={savingsSource === 'extra'}
                        onClick={() => {
                          setSavingsSource('extra');
                          setSavingsSourceTouched(true);
                        }}
                        className={`flex h-9 items-center justify-center rounded-xl border px-2 text-xs font-semibold transition ${
                          savingsSource === 'extra'
                            ? 'border-violet-600 bg-violet-600 text-white shadow-xs dark:border-violet-500 dark:bg-violet-500 dark:text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="truncate">{t('extraSavingSource')}</span>
                      </button>
                    </Tooltip>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="income-savings-goal"
                    className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-cyan-900 dark:text-cyan-300"
                  >
                    {t('savingsGoalPotLabel')}
                  </label>
                  <CustomSelect
                    id="income-savings-goal"
                    value={savingsGoalId}
                    onChange={setSavingsGoalId}
                    variant="cyan"
                    size="md"
                    className="w-full"
                    textClassName="font-medium"
                    options={[
                      { value: '', label: t('generalSavingsUnassigned') },
                      ...savingsGoals.map((goal) => ({
                        value: goal.id,
                        label: `${goal.name} (${goal.currency})`,
                      })),
                    ]}
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="income-note"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
            >
              {t('noteLabel')}{' '}
              <span className="font-normal normal-case text-slate-400 dark:text-slate-500">
                {t('optionalLabel')}
              </span>
            </label>
            <textarea
              id="income-note"
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('incomeSourcePlaceholder')}
              className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
            />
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
              disabled={saving || splitExceeds}
              className="flex h-11 flex-[1.5] items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              {saving && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              <span>
                {editingIncome ? t('saveChanges') : t('saveIncomeBtn')}
              </span>
            </button>
          </div>
        </form>
    </ModalShell>
  );
}
