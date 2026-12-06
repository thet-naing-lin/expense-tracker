import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Layers,
  Pencil,
  PiggyBank,
  Plus,
} from 'lucide-react';
import { formatMoney } from '../lib/currency.js';
import {
  formatExpenseDate,
  formatMonthLabel,
  getTodayLocalDate,
} from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { CategoryBadge } from './CategoryIcon.jsx';

const CARD_BASE_CLASS =
  'w-[76%] min-w-[232px] max-w-[290px] shrink-0 snap-start rounded-2xl border shadow-xs sm:w-[260px]';

export function SummaryCards({
  stats,
  customCategories = [],
  displayCurrency,
  budgetBreakdown,
  onEditMonthlyBudget,
  currentMonth,
  todayDate = getTodayLocalDate(),
  hasActiveFilters,
  compactMobile = false,
}) {
  const { t, locale } = useI18n();
  const scrollRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    // In non-layout test environments (clientWidth === 0), keep right cue visible at start
    if (clientWidth === 0 && scrollWidth === 0) {
      setCanScrollLeft(scrollLeft > 2);
      setCanScrollRight(true);
      return;
    }
    setCanScrollLeft(scrollLeft > 2);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 2);
  }, []);

  useEffect(() => {
    updateScrollState();
    window.addEventListener('resize', updateScrollState);
    let observer = null;
    if (typeof ResizeObserver !== 'undefined' && scrollRef.current) {
      observer = new ResizeObserver(updateScrollState);
      observer.observe(scrollRef.current);
    }
    return () => {
      window.removeEventListener('resize', updateScrollState);
      observer?.disconnect();
    };
  }, [updateScrollState, displayCurrency, budgetBreakdown, stats]);

  function handleScrollBy(direction) {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(240, Math.round((el.clientWidth || 260) * 0.75));
    if (typeof el.scrollBy === 'function') {
      el.scrollBy({ left: direction * step, behavior: 'smooth' });
    } else {
      el.scrollLeft += direction * step;
    }
  }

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
    topCategory,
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

  const cardPadding = compactMobile ? 'p-4 sm:p-5' : 'p-4 sm:p-5';
  const showScrollControls = canScrollLeft || canScrollRight;

  return (
    <section
      aria-label="Spending and savings summary"
      className="space-y-2 overflow-x-clip"
    >
      {showScrollControls && (
        <div className="flex items-center justify-between gap-2 px-0.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <ArrowLeftRight
              className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <span>{t('scrollSummaryHint')}</span>
          </span>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => handleScrollBy(-1)}
              disabled={!canScrollLeft}
              aria-label={t('scrollLeftLabel')}
              title={t('scrollLeftLabel')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:cursor-default disabled:opacity-35 sm:h-7 sm:w-7 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => handleScrollBy(1)}
              disabled={!canScrollRight}
              aria-label={t('scrollRightLabel')}
              title={t('scrollRightLabel')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:cursor-default disabled:opacity-35 sm:h-7 sm:w-7 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div className="relative">
        {canScrollLeft && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 -left-4 z-10 w-8 bg-gradient-to-r from-slate-50 to-transparent sm:left-0 sm:w-10 dark:from-slate-950"
          />
        )}

        {canScrollRight && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 -right-4 z-10 w-10 bg-gradient-to-l from-slate-50 via-slate-50/75 to-transparent sm:right-0 sm:w-12 dark:from-slate-950 dark:via-slate-950/75"
          />
        )}

        <div
          ref={scrollRef}
          onScroll={updateScrollState}
          data-testid="summary-scroll-container"
          className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-4 pb-2 sm:mx-0 sm:gap-4 sm:px-0"
        >
          {/* 1. Today's Spending */}
          <div
            className={`${CARD_BASE_CLASS} ${cardPadding} border-orange-200/80 bg-gradient-to-br from-white to-orange-50/40 dark:border-orange-900/50 dark:from-slate-900 dark:to-orange-950/25`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold uppercase tracking-wider text-orange-800 dark:text-orange-300">
                {t('todaySpendingTitle')}
              </span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-700 dark:bg-orange-950/70 dark:text-orange-300">
                <Clock className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="tabular-nums mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {formatMoney(todaySpentTotal, displayCurrency)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t('todayEntriesSummary', {
                date: formatExpenseDate(todayDate, locale),
                count: todaySpentCount,
              })}
            </p>
          </div>

          {/* 2. Active Period Spending & Budget */}
          <div
            className={`${CARD_BASE_CLASS} ${cardPadding} border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {periodTitle}
              </span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                <Calendar className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="tabular-nums mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {formatMoney(periodSpentTotal, displayCurrency)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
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
              <div className="mt-2.5 border-t border-slate-100 pt-2 dark:border-slate-800">
                <div className="flex items-center justify-between gap-1.5 text-[11px]">
                  <span className="min-w-0 truncate font-medium text-slate-600 dark:text-slate-300">
                    {t('monthlyBudgetLabel')}{' '}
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
                      className="inline-flex h-6 shrink-0 items-center gap-1 rounded-lg bg-slate-100 px-2 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Pencil className="h-2.5 w-2.5" aria-hidden="true" />
                      <span>{t('budgetBtn')}</span>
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

                <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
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
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition hover:border-emerald-300 hover:bg-emerald-100/80 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/70"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('setMonthlyBudget')}</span>
                </button>
              )
            )}
          </div>

          {/* 3. Total / Filtered Saved */}
          <div
            className={`${CARD_BASE_CLASS} ${cardPadding} border-cyan-200/80 bg-gradient-to-br from-white to-cyan-50/40 dark:border-cyan-900/60 dark:from-slate-900 dark:to-cyan-950/30`}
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
            className={`${CARD_BASE_CLASS} ${cardPadding} border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900`}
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

          {/* 5. Top Category */}
          <div
            className={`${CARD_BASE_CLASS} ${cardPadding} border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t('topCategory')}
              </span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400">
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
        </div>
      </div>
    </section>
  );
}
