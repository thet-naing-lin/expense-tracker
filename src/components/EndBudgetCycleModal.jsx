import { useEffect, useState } from 'react';
import { Flag, Loader2, X } from 'lucide-react';
import { CURRENCY_LIST } from '../lib/constants.js';
import { convertAmount, formatMoney } from '../lib/currency.js';
import {
  addDaysToLocalDate,
  formatDateRangeLabel,
  formatExpenseDate,
  getTodayLocalDate,
} from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { ModalShell } from './ModalShell.jsx';
import { CustomDatePicker } from './CustomDatePicker.jsx';
import { CustomSelect } from './CustomSelect.jsx';

const PERIOD_OPTIONS = [
  { value: 'ongoing', labelKey: 'periodOngoing' },
  { value: 'weekly', labelKey: 'periodWeekly' },
  { value: 'monthly', labelKey: 'periodMonthly' },
  { value: 'custom', labelKey: 'periodCustom' },
];

function buildEndCycleFormState(currentStartDate, currentPeriodType, displayCurrency) {
  const initToday = getTodayLocalDate();
  const defaultClose = initToday >= currentStartDate ? initToday : currentStartDate;
  return {
    closeDate: defaultClose,
    nextPeriodType: currentPeriodType === 'biweekly' ? 'custom' : currentPeriodType,
    startChoice: 'today',
    customStartDate: addDaysToLocalDate(defaultClose, 1),
    nextEndDate: addDaysToLocalDate(defaultClose, 13),
    startingAmount: '',
    startingCurrency: displayCurrency || 'USD',
    startingNote: '',
  };
}

export function EndBudgetCycleModal({
  isOpen,
  budgetBreakdown,
  budgetConfig,
  displayCurrency,
  exchangeRates,
  saving = false,
  onClose,
  onConfirm,
}) {
  const { t, tCurrency, locale } = useI18n();
  const today = getTodayLocalDate();

  const currentStartDate = budgetBreakdown?.period?.startDate || today;
  const currentPeriodType = budgetConfig?.period_type || 'ongoing';
  const initialForm = buildEndCycleFormState(
    currentStartDate,
    currentPeriodType,
    displayCurrency
  );

  const [closeDate, setCloseDate] = useState(initialForm.closeDate);
  const [nextPeriodType, setNextPeriodType] = useState(initialForm.nextPeriodType);
  const [startChoice, setStartChoice] = useState(initialForm.startChoice);
  const [customStartDate, setCustomStartDate] = useState(initialForm.customStartDate);
  const [nextEndDate, setNextEndDate] = useState(initialForm.nextEndDate);
  const [startingAmount, setStartingAmount] = useState(initialForm.startingAmount);
  const [startingCurrency, setStartingCurrency] = useState(
    initialForm.startingCurrency
  );
  const [startingNote, setStartingNote] = useState(initialForm.startingNote);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const next = buildEndCycleFormState(
      currentStartDate,
      currentPeriodType,
      displayCurrency
    );
    setError('');
    setCloseDate(next.closeDate);
    setNextPeriodType(next.nextPeriodType);
    setStartChoice(next.startChoice);
    setCustomStartDate(next.customStartDate);
    setNextEndDate(next.nextEndDate);
    setStartingAmount(next.startingAmount);
    setStartingCurrency(next.startingCurrency);
    setStartingNote(next.startingNote);
  }, [isOpen, currentStartDate, currentPeriodType, displayCurrency]);

  if (!isOpen) return null;

  const tomorrow = addDaysToLocalDate(today, 1);
  const resolvedNextStartDate =
    nextPeriodType === 'monthly'
      ? `${today.slice(0, 7)}-01`
      : startChoice === 'today'
        ? closeDate
        : startChoice === 'tomorrow'
          ? addDaysToLocalDate(closeDate, 1)
          : customStartDate;

  const numericStartingAmount =
    startingAmount.trim() === '' ? 0 : Number(startingAmount);
  const showConvertedPreview =
    Number.isFinite(numericStartingAmount) &&
    numericStartingAmount > 0 &&
    startingCurrency !== displayCurrency;

  const currentRangeLabel = formatDateRangeLabel(
    currentStartDate,
    closeDate >= currentStartDate ? closeDate : currentStartDate,
    locale
  );

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (closeDate < currentStartDate) {
      setError(t('endCycleDateBeforeStartError'));
      return;
    }

    if (
      startingAmount.trim() !== '' &&
      (!Number.isFinite(numericStartingAmount) || numericStartingAmount < 0)
    ) {
      setError(t('monthlyBudgetInvalidError'));
      return;
    }

    if (nextPeriodType === 'custom' && nextEndDate < resolvedNextStartDate) {
      setError(t('customEndBeforeStartError'));
      return;
    }

    try {
      await onConfirm({
        closeDate,
        nextPeriodType,
        nextStartDate: resolvedNextStartDate,
        nextEndDate: nextPeriodType === 'custom' ? nextEndDate : null,
        sameDayCutoff:
          nextPeriodType !== 'monthly' && resolvedNextStartDate === closeDate,
        startingAmount:
          Number.isFinite(numericStartingAmount) && numericStartingAmount > 0
            ? Number(numericStartingAmount.toFixed(4))
            : 0,
        startingCurrency,
        startingNote: startingNote.trim().slice(0, 200),
      });
    } catch (err) {
      setError(err?.message || t('errEndBudgetCycle'));
    }
  }

  return (
    <ModalShell
      isOpen={isOpen}
      labelledBy="end-budget-cycle-title"
      onClose={onClose}
      disableBackdropClose={saving}
    >
        <div className="mb-1 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              <Flag className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2
              id="end-budget-cycle-title"
              className="truncate text-base font-bold text-slate-900 sm:text-lg dark:text-slate-100"
            >
              {t('endCycleModalTitle')}
            </h2>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label={t('cancel')}
            className="shrink-0 rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
          {t('endCycleModalSubtitle')}
        </p>

        {/* Summary of cycle being archived */}
        <div className="mb-4 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
              {currentRangeLabel}
            </span>
            <span className="tabular-nums text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {budgetBreakdown?.percentUsed?.toFixed(1) || '0.0'}%
            </span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-1.5 text-[11px] sm:gap-2 sm:text-xs">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t('budgetTotalLabel')}
              </p>
              <p className="tabular-nums font-bold text-slate-900 dark:text-slate-100">
                {formatMoney(budgetBreakdown?.totalBudget || 0, displayCurrency)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t('budgetSpentLabel')}
              </p>
              <p className="tabular-nums font-bold text-slate-900 dark:text-slate-100">
                {formatMoney(budgetBreakdown?.totalSpent || 0, displayCurrency)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {budgetBreakdown?.isOverBudget
                  ? t('budgetOverBy', { amount: '' }).trim()
                  : t('budgetRemainingLabel')}
              </p>
              <p
                className={`tabular-nums font-bold ${
                  budgetBreakdown?.isOverBudget
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {formatMoney(
                  budgetBreakdown?.isOverBudget
                    ? budgetBreakdown.overAmount
                    : budgetBreakdown?.remaining || 0,
                  displayCurrency
                )}
              </p>
            </div>
          </div>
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
          {/* End Date for archived cycle */}
          <div>
            <label
              htmlFor="end-cycle-close-date"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
            >
              {t('endCycleCloseDateLabel')}
            </label>
            <CustomDatePicker
              id="end-cycle-close-date"
              ariaLabel={t('endCycleCloseDateLabel')}
              value={closeDate}
              onChange={(val) => {
                setCloseDate(val);
                if (startChoice === 'tomorrow') {
                  setCustomStartDate(addDaysToLocalDate(val, 1));
                }
              }}
              align="left"
            />
          </div>

          {/* Next Cycle Type */}
          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              {t('nextCycleTypeLabel')}
            </span>
            <div
              role="radiogroup"
              aria-label={t('nextCycleTypeLabel')}
              className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 sm:grid-cols-4 dark:bg-slate-800"
            >
              {PERIOD_OPTIONS.map((opt) => {
                const active = nextPeriodType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setNextPeriodType(opt.value)}
                    className={`h-9 rounded-lg text-xs font-semibold transition sm:h-8 ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {t(opt.labelKey)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* New Cycle Start Timing */}
          {nextPeriodType !== 'monthly' && (
            <div className="space-y-2.5">
              <span className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                {t('newCycleStartTimingLabel')}
              </span>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                <button
                  type="button"
                  aria-pressed={startChoice === 'today'}
                  onClick={() => setStartChoice('today')}
                  className={`min-h-9 min-w-0 rounded-lg px-1.5 py-1 text-center text-xs font-semibold leading-tight transition sm:min-h-8 sm:px-2 ${
                    startChoice === 'today'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {closeDate === today
                    ? t('startTodayOption')
                    : formatExpenseDate(closeDate, locale)}
                </button>
                <button
                  type="button"
                  aria-pressed={startChoice === 'tomorrow'}
                  onClick={() => setStartChoice('tomorrow')}
                  className={`min-h-9 min-w-0 rounded-lg px-1.5 py-1 text-center text-xs font-semibold leading-tight transition sm:min-h-8 sm:px-2 ${
                    startChoice === 'tomorrow'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {addDaysToLocalDate(closeDate, 1) === tomorrow
                    ? t('startTomorrowOption')
                    : formatExpenseDate(addDaysToLocalDate(closeDate, 1), locale)}
                </button>
                <button
                  type="button"
                  aria-pressed={startChoice === 'custom'}
                  onClick={() => {
                    setStartChoice('custom');
                    setCustomStartDate(addDaysToLocalDate(closeDate, 1));
                  }}
                  className={`min-h-9 min-w-0 rounded-lg px-1.5 py-1 text-center text-xs font-semibold leading-tight transition sm:min-h-8 sm:px-2 ${
                    startChoice === 'custom'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {t('periodCustom')}
                </button>
              </div>

              {(startChoice === 'custom' || nextPeriodType === 'custom') && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {startChoice === 'custom' && (
                    <div>
                      <label
                        htmlFor="next-cycle-start-date"
                        className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                      >
                        {t('cycleStartDateLabel')}
                      </label>
                      <CustomDatePicker
                        id="next-cycle-start-date"
                        ariaLabel={t('cycleStartDateLabel')}
                        value={customStartDate}
                        onChange={setCustomStartDate}
                        align="left"
                      />
                    </div>
                  )}
                  {nextPeriodType === 'custom' && (
                    <div>
                      <label
                        htmlFor="next-cycle-end-date"
                        className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                      >
                        {t('cycleEndDateLabel')}
                      </label>
                      <CustomDatePicker
                        id="next-cycle-end-date"
                        ariaLabel={t('cycleEndDateLabel')}
                        value={nextEndDate}
                        onChange={setNextEndDate}
                        align="right"
                      />
                    </div>
                  )}
                </div>
              )}

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {resolvedNextStartDate === closeDate
                  ? t('sameDayCycleSplitHint', {
                      date: formatExpenseDate(closeDate, locale),
                    })
                  : t('nextDayCycleStartHint', {
                      date: formatExpenseDate(resolvedNextStartDate, locale),
                    })}
              </p>
            </div>
          )}

          {/* Optional Starting Budget for New Cycle */}
          <div className="space-y-2.5 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="new-cycle-starting-amount"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
                >
                  {t('newCycleStartingBudgetLabel')}
                </label>
                <input
                  id="new-cycle-starting-amount"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={startingAmount}
                  onChange={(e) => setStartingAmount(e.target.value)}
                  placeholder={t('newCycleStartingBudgetPlaceholder')}
                  className="tabular-nums h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
                />
              </div>

              <div>
                <label
                  htmlFor="new-cycle-starting-currency"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
                >
                  {t('currencyLabel')}
                </label>
                <CustomSelect
                  id="new-cycle-starting-currency"
                  value={startingCurrency}
                  onChange={setStartingCurrency}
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

            {showConvertedPreview && (
              <p className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                ≈{' '}
                <strong className="font-semibold text-slate-700 dark:text-slate-200">
                  {formatMoney(
                    convertAmount(
                      numericStartingAmount,
                      startingCurrency,
                      displayCurrency,
                      exchangeRates
                    ),
                    displayCurrency
                  )}
                </strong>{' '}
                {t('inCurrencyText', { currency: displayCurrency })}
              </p>
            )}

            <div>
              <label
                htmlFor="new-cycle-starting-note"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
              >
                {t('budgetNoteLabel')}
              </label>
              <input
                id="new-cycle-starting-note"
                type="text"
                maxLength={200}
                value={startingNote}
                onChange={(e) => setStartingNote(e.target.value)}
                placeholder={t('budgetNotePlaceholder')}
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none sm:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-2 sm:flex-nowrap">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="h-11 min-w-[96px] flex-1 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex h-11 min-w-[160px] flex-[1.6] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-slate-900 px-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              {saving && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              <span>{t('confirmEndCycleBtn')}</span>
            </button>
          </div>
        </form>
    </ModalShell>
  );
}
