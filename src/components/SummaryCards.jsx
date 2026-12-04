import { Award, Calendar, Layers, PiggyBank } from 'lucide-react';
import { formatMoney } from '../lib/currency.js';
import { formatMonthLabel } from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { CategoryBadge } from './CategoryIcon.jsx';

export function SummaryCards({
  stats,
  customCategories = [],
  displayCurrency,
  currentMonth,
  hasActiveFilters,
}) {
  const { t, locale } = useI18n();
  const {
    filteredSpentTotal,
    filteredSpentCount,
    allTimeSpentTotal,
    thisMonthSpentTotal,
    thisMonthSpentCount,
    filteredNetSaved,
    filteredSavingsCount,
    allTimeNetSaved,
    thisMonthNetSaved,
    topCategory,
  } = stats;

  return (
    <section
      aria-label="Spending and savings summary"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 sm:gap-4"
    >
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {hasActiveFilters ? t('filteredSpent') : t('totalSpent')}
          </span>
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <Layers className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>
        <p className="tabular-nums mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {formatMoney(filteredSpentTotal, displayCurrency)}
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {hasActiveFilters
            ? t('filteredSpendingSummary', {
                count: filteredSpentCount,
                allTime: formatMoney(allTimeSpentTotal, displayCurrency),
              })
            : t('acrossExpensesExclSavings', { count: filteredSpentCount })}
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t('thisMonthSpending')}
          </span>
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
            <Calendar className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>
        <p className="tabular-nums mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {formatMoney(thisMonthSpentTotal, displayCurrency)}
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {t('monthEntriesSummary', {
            month: formatMonthLabel(currentMonth, { locale }),
            count: thisMonthSpentCount,
          })}
        </p>
      </div>

      <div className="rounded-2xl border border-cyan-200/80 bg-gradient-to-br from-white to-cyan-50/40 p-4 shadow-xs sm:p-5 dark:border-cyan-900/60 dark:from-slate-900 dark:to-cyan-950/30">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-cyan-800 dark:text-cyan-300">
            {hasActiveFilters ? t('filteredSaved') : t('totalSaved')}
          </span>
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-100 text-cyan-700 dark:bg-cyan-950/70 dark:text-cyan-300">
            <PiggyBank className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>
        <p className="tabular-nums mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {formatMoney(
            hasActiveFilters ? filteredNetSaved : allTimeNetSaved,
            displayCurrency
          )}
        </p>
        <p className="tabular-nums mt-1 text-xs text-slate-500 dark:text-slate-400">
          {hasActiveFilters
            ? t('filteredSavingsSummary', {
                count: filteredSavingsCount,
                allTime: formatMoney(allTimeNetSaved, displayCurrency),
              })
            : t('thisMonthSavedSummary', {
                amount: `${thisMonthNetSaved >= 0 ? '+' : ''}${formatMoney(
                  thisMonthNetSaved,
                  displayCurrency
                )}`,
              })}
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t('topCategory')}
          </span>
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400">
            <Award className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>
        {topCategory ? (
          <>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <CategoryBadge
                category={topCategory.category}
                customCategories={customCategories}
              />
              <span className="tabular-nums text-sm font-bold text-slate-900 dark:text-slate-100">
                {topCategory.percentage.toFixed(1)}%
              </span>
            </div>
            <p className="tabular-nums mt-1.5 text-sm font-semibold text-slate-700 dark:text-slate-300">
              {formatMoney(topCategory.total, displayCurrency)}
              <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">
                ({t('itemCount', { count: topCategory.count })})
              </span>
            </p>
          </>
        ) : (
          <div className="mt-2.5">
            <p className="text-base font-semibold text-slate-400 dark:text-slate-500">
              {t('noSpendingYet')}
            </p>
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
              {t('addSpendingHint')}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
