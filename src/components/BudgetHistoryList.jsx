import { useState } from 'react';
import { Check, Trash2, X } from 'lucide-react';
import { formatMoney } from '../lib/currency.js';
import { useI18n } from '../lib/I18nContext.jsx';

const PERIOD_BADGE_KEYS = {
  weekly: 'periodWeekly',
  ongoing: 'periodOngoing',
  custom: 'periodCustom',
  monthly: 'periodMonthly',
};

/**
 * Resolve the localized badge label for a budget period type.
 */
export function getPeriodBadgeLabel(type, t) {
  return t(PERIOD_BADGE_KEYS[type] || 'periodMonthly');
}

/**
 * List of archived or past budget cycles with quick inspect and delete actions.
 */
export function BudgetHistoryList({
  cycleHistory = [],
  displayCurrency,
  savingBudget = false,
  onSelectCycle,
  onDeleteHistoryCycle,
}) {
  const { t } = useI18n();
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  return (
    <div className="mt-2.5 divide-y divide-slate-100 rounded-xl border border-slate-200/80 dark:divide-slate-800 dark:border-slate-800">
      {cycleHistory.map((item) => {
        const b = item.breakdown;
        const over = b.isOverBudget;
        const isConfirming = confirmDeleteId === item.id;
        const statusLabel = over
          ? t('budgetOverBy', {
              amount: formatMoney(b.overAmount, displayCurrency),
            })
          : b.remaining === 0 && b.totalBudget > 0
            ? t('historyCycleExactLabel')
            : t('budgetLeft', {
                amount: formatMoney(b.remaining, displayCurrency),
              });
        const reasonLabel =
          item.closedReason === 'used_up'
            ? t('historyReasonUsedUp')
            : item.closedReason === 'auto'
              ? t('historyReasonAuto')
              : t('historyReasonManual');

        return (
          <div
            key={item.id}
            className="flex flex-col gap-2 px-3.5 py-3 transition hover:bg-slate-50/70 first:rounded-t-xl last:rounded-b-xl sm:flex-row sm:items-center sm:justify-between dark:hover:bg-slate-800/40"
          >
            <button
              type="button"
              onClick={() => onSelectCycle(item.id)}
              className="min-w-0 flex-1 text-left"
            >
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {getPeriodBadgeLabel(item.periodType, t)}
                </span>
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {b.rangeLabel}
                </span>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  • {t('daysCountLabel', { count: b.totalDays })}
                </span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                    item.closedReason === 'used_up'
                      ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {reasonLabel}
                </span>
                {item.leftoverAction === 'carry_over' && (
                  <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                    {t('historyLeftoverCarriedOver')}
                  </span>
                )}
                {item.leftoverAction === 'savings' && (
                  <span className="rounded-md bg-cyan-50 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300">
                    {t('historyLeftoverMovedToSavings')}
                  </span>
                )}
              </span>

              <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                <span className="tabular-nums">
                  {t('budgetTotalLabel')}:{' '}
                  <strong className="font-semibold text-slate-800 dark:text-slate-200">
                    {formatMoney(b.totalBudget, displayCurrency)}
                  </strong>
                </span>
                <span className="tabular-nums">
                  {t('budgetSpentLabel')}:{' '}
                  <strong className="font-semibold text-slate-800 dark:text-slate-200">
                    {formatMoney(b.totalSpent, displayCurrency)}
                  </strong>{' '}
                  ({b.percentUsed.toFixed(0)}%)
                </span>
                {b.avgDailySpend > 0 && (
                  <span className="tabular-nums">
                    {t('avgPerDayLabel', {
                      amount: formatMoney(b.avgDailySpend, displayCurrency),
                    })}
                  </span>
                )}
              </span>
            </button>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 sm:justify-end">
              <span
                className={`tabular-nums rounded-lg px-2.5 py-1 text-xs font-bold ${
                  over
                    ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                    : b.remaining === 0 && b.totalBudget > 0
                      ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                      : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                }`}
              >
                {statusLabel}
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onSelectCycle(item.id)}
                  className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:h-8 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {t('viewHistoryCycleBtn')}
                </button>

                {!item.isAutoDerived &&
                  onDeleteHistoryCycle &&
                  (isConfirming ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={savingBudget}
                        onClick={async () => {
                          try {
                            await onDeleteHistoryCycle(item.id);
                          } finally {
                            setConfirmDeleteId(null);
                          }
                        }}
                        aria-label={`${t('deleteBtn')} ${b.rangeLabel}`}
                        className="inline-flex h-9 items-center gap-1 rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50 sm:h-8 sm:px-2"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('deleteBtn')}</span>
                      </button>
                      <button
                        type="button"
                        disabled={savingBudget}
                        onClick={() => setConfirmDeleteId(null)}
                        aria-label={t('cancelDeleteAria')}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 sm:h-8 sm:w-8 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={savingBudget}
                      onClick={() => setConfirmDeleteId(item.id)}
                      aria-label={t('deleteHistoryCycleLabel', {
                        range: b.rangeLabel,
                      })}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 sm:h-8 sm:w-8 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ))}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
