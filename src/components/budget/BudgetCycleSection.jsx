import { Flag } from 'lucide-react';
import { formatExpenseDate } from '../../lib/expenses.js';
import { useI18n } from '../../lib/I18nContext.jsx';
import { CustomDatePicker } from '../CustomDatePicker.jsx';
import { PERIOD_OPTIONS } from './budgetModalForm.js';

/**
 * Budget cycle period selector, custom date pickers, active range hint, and end-cycle trigger.
 */
export function BudgetCycleSection({
  periodType,
  startDate,
  endDate,
  previewPeriod,
  hasBudget,
  saving,
  onSelectPeriod,
  onStartDateChange,
  onEndDateChange,
  onEndCycleClick,
}) {
  const { t, locale } = useI18n();

  return (
    <div>
      <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
        {t('budgetPeriodLabel')}
      </span>
      <div
        role="radiogroup"
        aria-label={t('budgetPeriodLabel')}
        className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 sm:grid-cols-4 dark:bg-slate-800"
      >
        {PERIOD_OPTIONS.map((opt) => {
          const active = periodType === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onSelectPeriod(opt.value)}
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

      {periodType !== 'monthly' && (
        <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="budget-cycle-start"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              {t('cycleStartDateLabel')}
            </label>
            <CustomDatePicker
              id="budget-cycle-start"
              ariaLabel={t('cycleStartDateLabel')}
              value={startDate}
              onChange={onStartDateChange}
              align="left"
            />
          </div>
          {periodType === 'custom' && (
            <div>
              <label
                htmlFor="budget-cycle-end"
                className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                {t('cycleEndDateLabel')}
              </label>
              <CustomDatePicker
                id="budget-cycle-end"
                ariaLabel={t('cycleEndDateLabel')}
                value={endDate}
                onChange={onEndDateChange}
                align="right"
              />
            </div>
          )}
        </div>
      )}

      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {periodType === 'ongoing'
            ? t('ongoingCycleHint', {
                start: formatExpenseDate(previewPeriod.startDate, locale),
                days: previewPeriod.totalDays,
              })
            : t('activeCycleRange', {
                start: formatExpenseDate(previewPeriod.startDate, locale),
                end: formatExpenseDate(previewPeriod.endDate, locale),
                days: previewPeriod.totalDays,
              })}
        </p>
        {onEndCycleClick && hasBudget && (
          <button
            type="button"
            disabled={saving}
            onClick={onEndCycleClick}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-amber-700 transition hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/50"
          >
            <Flag className="h-3 w-3" aria-hidden="true" />
            <span>{t('endCycleAndStartNewBtn')}</span>
          </button>
        )}
      </div>
    </div>
  );
}
