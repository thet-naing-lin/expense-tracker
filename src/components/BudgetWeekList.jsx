import { Plus } from 'lucide-react';
import { formatMoney } from '../lib/currency.js';
import { useI18n } from '../lib/I18nContext.jsx';

/**
 * Week-by-week breakdown list showing available budget, spend, progress bar, and quick add.
 */
export function BudgetWeekList({
  weeks = [],
  displayCurrency,
  isViewingHistory = false,
  onOpenBudgetModal,
}) {
  const { t } = useI18n();

  return (
    <div
      role="list"
      className="mt-2.5 divide-y divide-slate-100 rounded-xl border border-slate-200/80 dark:divide-slate-800 dark:border-slate-800"
    >
      {weeks.map((week) => {
        const weekOver = week.remainingBalance < 0;
        const weekRemainingLabel = weekOver
          ? t('budgetOverBy', {
              amount: formatMoney(
                Math.abs(week.remainingBalance),
                displayCurrency
              ),
            })
          : t('budgetLeft', {
              amount: formatMoney(week.remainingBalance, displayCurrency),
            });

        return (
          <div
            key={week.weekNumber}
            role="listitem"
            className={`px-3.5 py-3 first:rounded-t-xl last:rounded-b-xl ${
              week.isCurrentWeek
                ? 'bg-emerald-50/40 dark:bg-emerald-950/20'
                : ''
            }`}
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1.5">
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t('weekNumberLabel', { num: week.weekNumber })}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {week.rangeLabel}
                </span>
                {week.isCurrentWeek && (
                  <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300">
                    {t('currentWeekBadge')}
                  </span>
                )}
                {week.addedBudget > 0 && (
                  <span className="tabular-nums rounded-md bg-cyan-50 px-2 py-0.5 text-[11px] font-semibold text-cyan-800 dark:bg-cyan-950/70 dark:text-cyan-300">
                    {t('budgetIncreasedBadge', {
                      amount: formatMoney(week.addedBudget, displayCurrency),
                    })}
                  </span>
                )}
                {week.addedBudget < 0 && (
                  <span className="tabular-nums rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                    {t('budgetDecreasedBadge', {
                      amount: formatMoney(
                        Math.abs(week.addedBudget),
                        displayCurrency
                      ),
                    })}
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2.5">
                <span
                  className={`hidden tabular-nums text-xs font-bold sm:inline ${
                    weekOver
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {weekRemainingLabel}
                </span>
                {!isViewingHistory && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenBudgetModal('add', week.startDate, {
                        startDate: week.startDate,
                        endDate: week.endDate,
                      })
                    }
                    aria-label={t('addDayBudgetLabel', {
                      date: t('weekNumberLabel', { num: week.weekNumber }),
                    })}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 sm:h-7 sm:text-[11px] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    <span>{t('editEntryBtn')}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="mt-2 flex items-center justify-between gap-2 sm:hidden">
              <span
                className={`tabular-nums text-xs font-bold ${
                  weekOver
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {weekRemainingLabel}
              </span>
              <span className="tabular-nums text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {t('budgetUsedPct', {
                  pct: week.percentUsed.toFixed(0),
                })}
              </span>
            </div>

            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-[4px] bg-slate-100 sm:mt-2 dark:bg-slate-800">
              <div
                className={`h-full rounded-[4px] transition-all duration-300 ${
                  weekOver
                    ? 'bg-rose-600'
                    : week.percentUsed >= 80
                      ? 'bg-amber-500'
                      : 'bg-emerald-600'
                }`}
                style={{ width: `${week.clampedPercent}%` }}
              />
            </div>

            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="tabular-nums">
                {t('availableBudgetCol')}:{' '}
                <strong className="font-semibold text-slate-700 dark:text-slate-200">
                  {formatMoney(week.availableBudget, displayCurrency)}
                </strong>
              </span>
              <span className="tabular-nums">
                {t('spentCol')}:{' '}
                <strong className="font-semibold text-slate-700 dark:text-slate-200">
                  {week.spent > 0
                    ? `-${formatMoney(week.spent, displayCurrency)}`
                    : formatMoney(0, displayCurrency)}
                </strong>
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
