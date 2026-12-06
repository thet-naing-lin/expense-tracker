import { Calendar, Clock, Layers, Pencil, PiggyBank, Plus } from 'lucide-react';
import { formatMoney } from '../lib/currency.js';
import {
  formatExpenseDate,
  formatMonthLabel,
  getTodayLocalDate,
} from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';

export function SummaryCards({
  stats,
  displayCurrency,
  budgetBreakdown,
  onEditMonthlyBudget,
  currentMonth,
  todayDate = getTodayLocalDate(),
  hasActiveFilters,
  compactMobile = false,
}) {
  const { t, locale } = useI18n();
  const {
    filteredSpentTotal,
    filteredSpentCount,
    allTimeSpentTotal,
    thisMonthSpentTotal,
    thisMonthSpentCount,
    todaySpentTotal = 0,
    todaySpentCount = 0,
    filteredNetSaved,
    filteredSavingsCount,
    allTimeNetSaved,
    thisMonthNetSaved,
  } = stats;

  const periodType = budgetBreakdown?.periodType || 'monthly';
  const periodSpentTotal =
    periodType === 'monthly'
      ? thisMonthSpentTotal
      : (budgetBreakdown?.totalSpent ?? thisMonthSpentTotal);
  const periodSpentCount =
    periodType === 'monthly'
      ? thisMonthSpentCount
      : (budgetBreakdown?.totalSpentCount ?? thisMonthSpentCount);
  const periodTitle =
    periodType === 'weekly'
      ? t('thisWeekSpending')
      : periodType === 'ongoing'
        ? t('ongoingSpending')
        : periodType === 'custom'
          ? t('periodSpending')
          : t('thisMonthSpending');

  return (
    <section
      aria-label="Spending and savings summary"
      className={`grid gap-3 lg:grid-cols-4 sm:gap-4 ${
        compactMobile ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'
      }`}
    >
      {/* 1. Today's Spending */}
      <div
        className={`rounded-2xl border border-orange-200/80 bg-gradient-to-br from-white to-orange-50/40 shadow-xs sm:p-5 dark:border-orange-900/50 dark:from-slate-900 dark:to-orange-950/25 ${
          compactMobile ? 'p-3.5' : 'p-4'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-semibold uppercase tracking-wider text-orange-800 dark:text-orange-300">
            {t('todaySpendingTitle')}
          </span>
          <span
            className={`h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-700 dark:bg-orange-950/70 dark:text-orange-300 ${
              compactMobile ? 'hidden md:flex' : 'flex'
            }`}
          >
            <Clock className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>
        <p
          className={`tabular-nums font-bold tracking-tight text-slate-900 dark:text-slate-100 ${
            compactMobile ? 'mt-1.5 text-lg sm:mt-2.5 sm:text-2xl' : 'mt-2.5 text-2xl'
          }`}
        >
          {formatMoney(todaySpentTotal, displayCurrency)}
        </p>
        <p
          className={`mt-1 text-xs text-slate-500 dark:text-slate-400 ${
            compactMobile ? 'hidden md:block' : ''
          }`}
        >
          {t('todayEntriesSummary', {
            date: formatExpenseDate(todayDate, locale),
            count: todaySpentCount,
          })}
        </p>
      </div>

      {/* 2. Active Period Spending & Budget */}
      <div
        className={`rounded-2xl border border-slate-200/90 bg-white shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900 ${
          compactMobile ? 'p-3.5' : 'p-4'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {periodTitle}
          </span>
          <span
            className={`h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 ${
              compactMobile ? 'hidden md:flex' : 'flex'
            }`}
          >
            <Calendar className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>
        <p
          className={`tabular-nums font-bold tracking-tight text-slate-900 dark:text-slate-100 ${
            compactMobile ? 'mt-1.5 text-lg sm:mt-2.5 sm:text-2xl' : 'mt-2.5 text-2xl'
          }`}
        >
          {formatMoney(periodSpentTotal, displayCurrency)}
        </p>
        <p
          className={`mt-1 text-xs text-slate-500 dark:text-slate-400 ${
            compactMobile ? 'hidden md:block' : ''
          }`}
        >
          {periodType === 'monthly'
            ? t('monthEntriesSummary', {
                month: formatMonthLabel(currentMonth, { locale }),
                count: periodSpentCount,
              })
            : t('periodEntriesSummary', {
                range:
                  periodType === 'ongoing'
                    ? t('sinceDateBadge', {
                        start: formatExpenseDate(
                          budgetBreakdown?.period?.startDate,
                          locale
                        ),
                      })
                    : budgetBreakdown?.rangeLabel || '',
                count: periodSpentCount,
              })}
        </p>

        {budgetBreakdown?.hasBudget ? (
          <div className="mt-2 border-t border-slate-100 pt-2 dark:border-slate-800">
            <div className="flex items-center justify-between gap-1 text-[11px]">
              <span className="min-w-0 truncate font-medium text-slate-600 dark:text-slate-300">
                <span className={compactMobile ? 'hidden md:inline' : ''}>
                  {t('monthlyBudgetLabel')}{' '}
                </span>
                <strong className="tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {formatMoney(budgetBreakdown.totalBudget, displayCurrency)}
                </strong>
              </span>
              {onEditMonthlyBudget && (
                <button
                  type="button"
                  onClick={onEditMonthlyBudget}
                  aria-label={t('editMonthlyBudget')}
                  title={t('editMonthlyBudget')}
                  className="inline-flex h-6 shrink-0 items-center gap-1 rounded-lg bg-slate-100 px-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-200 sm:px-2 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Pencil className="h-2.5 w-2.5" aria-hidden="true" />
                  <span className={compactMobile ? 'hidden sm:inline' : ''}>
                    {t('budgetBtn')}
                  </span>
                </button>
              )}
            </div>

            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  budgetBreakdown.isOverBudget
                    ? 'bg-rose-500'
                    : budgetBreakdown.isNearLimit
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                }`}
                style={{ width: `${budgetBreakdown.clampedPercent}%` }}
              />
            </div>

            <div className="mt-1 flex items-center justify-between gap-1.5 text-[11px]">
              <span
                className={`tabular-nums truncate font-semibold ${
                  budgetBreakdown.isOverBudget
                    ? 'text-rose-600 dark:text-rose-400'
                    : budgetBreakdown.isNearLimit
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {budgetBreakdown.isOverBudget
                  ? t('budgetOverBy', {
                      amount: formatMoney(
                        budgetBreakdown.overAmount,
                        displayCurrency
                      ),
                    })
                  : t('budgetLeft', {
                      amount: formatMoney(
                        budgetBreakdown.remaining,
                        displayCurrency
                      ),
                    })}
              </span>
              <span className="tabular-nums shrink-0 font-medium text-slate-500 dark:text-slate-400">
                {t('budgetUsedPct', {
                  pct: budgetBreakdown.percentUsed.toFixed(0),
                })}
              </span>
            </div>
          </div>
        ) : (
          onEditMonthlyBudget && (
            <button
              type="button"
              onClick={onEditMonthlyBudget}
              className="mt-2 inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50/70 px-2 py-1 text-[11px] font-semibold text-emerald-700 transition hover:border-emerald-300 hover:bg-emerald-100/80 sm:px-2.5 sm:py-1.5 sm:text-xs dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/70"
            >
              <Plus className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
              <span>{t('setMonthlyBudget')}</span>
            </button>
          )
        )}
      </div>

      {/* 3. Total / Filtered Saved */}
      <div
        className={`rounded-2xl border border-cyan-200/80 bg-gradient-to-br from-white to-cyan-50/40 p-4 shadow-xs sm:p-5 dark:border-cyan-900/60 dark:from-slate-900 dark:to-cyan-950/30 ${
          compactMobile ? 'hidden md:block' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-semibold uppercase tracking-wider text-cyan-800 dark:text-cyan-300">
            {hasActiveFilters ? t('filteredSaved') : t('totalSaved')}
          </span>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-cyan-100 text-cyan-700 dark:bg-cyan-950/70 dark:text-cyan-300">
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

      {/* 4. Total / Filtered Spent */}
      <div
        className={`rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900 ${
          compactMobile ? 'hidden md:block' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {hasActiveFilters ? t('filteredSpent') : t('totalSpent')}
          </span>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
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
    </section>
  );
}
