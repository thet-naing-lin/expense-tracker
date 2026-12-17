import { formatMoney } from '../lib/currency.js';
import { formatExpenseDate } from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';

/**
 * Three-card budget summary row showing total budget, spend, and remaining allowance.
 */
export function BudgetSummaryStrip({ breakdown, displayCurrency }) {
  const { t, locale } = useI18n();
  const {
    totalDays = 1,
    rangeLabel,
    entriesInPeriod = [],
    totalBudget,
    totalSpent,
    remaining,
    overAmount,
    percentUsed,
    isOverBudget,
    isNearLimit,
    isOpenEnded,
    isArchived = false,
    daysRemaining,
    dailyAllowance,
    daysElapsed,
    avgDailySpend,
    estimatedDaysLeft,
    estimatedRunOutDate,
  } = breakdown;

  let remainingMeta;
  if (isArchived) {
    remainingMeta = t('archivedCycleMeta', {
      days: totalDays,
      avg: formatMoney(avgDailySpend, displayCurrency),
    });
  } else if (isOpenEnded) {
    if (isOverBudget) {
      remainingMeta = t('ongoingOverMeta', { days: daysElapsed });
    } else if (estimatedDaysLeft !== null) {
      remainingMeta = t('estimatedRunOutMeta', {
        days: estimatedDaysLeft,
        date: formatExpenseDate(estimatedRunOutDate, locale),
        avg: formatMoney(avgDailySpend, displayCurrency),
      });
    } else {
      remainingMeta = t('ongoingNoSpendMeta', { days: daysElapsed });
    }
  } else if (!isOverBudget && daysRemaining > 0) {
    remainingMeta = t('dailyAllowanceMeta', {
      amount: formatMoney(dailyAllowance, displayCurrency),
      days: daysRemaining,
    });
  } else {
    remainingMeta = rangeLabel;
  }

  return (
    <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
      <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {t('budgetTotalLabel')}
        </p>
        <p className="tabular-nums mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">
          {formatMoney(totalBudget, displayCurrency)}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {t('budgetAdditionsCount', { count: entriesInPeriod.length })}
        </p>
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {t('budgetSpentLabel')}
        </p>
        <p className="tabular-nums mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">
          {formatMoney(totalSpent, displayCurrency)}
        </p>
        <p className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
          {percentUsed.toFixed(1)}%
        </p>
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {isOverBudget
            ? t('budgetOverBy', { amount: '' }).trim()
            : t('budgetRemainingLabel')}
        </p>
        <p
          className={`tabular-nums mt-0.5 text-lg font-bold ${
            isOverBudget
              ? 'text-rose-600 dark:text-rose-400'
              : isNearLimit
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400'
          }`}
        >
          {formatMoney(
            isOverBudget ? overAmount : remaining,
            displayCurrency
          )}
        </p>
        <p className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
          {remainingMeta}
        </p>
      </div>
    </div>
  );
}
