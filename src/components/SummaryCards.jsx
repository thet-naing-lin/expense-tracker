import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Layers,
  Pencil,
  PiggyBank,
  Plus,
  Target,
} from 'lucide-react';
import { formatMoney } from '../lib/currency.js';
import { formatExpenseDate, formatMonthLabel } from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { Tooltip } from './Tooltip.jsx';

const CARD_COMPACT_SCROLL_CLASS =
  'treasury-card rounded-2xl border p-3 sm:p-3.5 lg:p-5 w-[72%] min-w-[214px] max-w-[264px] shrink-0 sm:w-[244px] lg:w-auto lg:min-w-0 lg:max-w-none lg:shrink';
const CARD_EXPANDED_CLASS = 'treasury-card rounded-2xl border p-4 sm:p-5';

export function SummaryCards({
  stats,
  displayCurrency,
  budgetBreakdown,
  onEditMonthlyBudget,
  currentMonth,
  hasActiveFilters,
  horizontalMobile = true,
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
    if (!horizontalMobile) return undefined;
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
  }, [
    horizontalMobile,
    updateScrollState,
    displayCurrency,
    budgetBreakdown,
    stats,
  ]);

  function handleScrollBy(direction) {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(240, Math.round((el.clientWidth || 270) * 0.75));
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
    filteredNetSaved,
    filteredSavingsCount,
    allTimeNetSaved,
    thisMonthNetSaved,
    thisMonthMonthlyNetSaved = thisMonthNetSaved,
    thisMonthExtraNetSaved = 0,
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
          : t('monthlyBudgetCardTitle');

  const cardClass = horizontalMobile
    ? CARD_COMPACT_SCROLL_CLASS
    : CARD_EXPANDED_CLASS;
  const titleSizeClass = horizontalMobile ? 'text-[11px] lg:text-xs' : 'text-xs';
  const iconBadgeSizeClass = horizontalMobile
    ? 'h-6 w-6 rounded-lg lg:h-8 lg:w-8 lg:rounded-xl'
    : 'h-8 w-8 rounded-xl';
  const iconSizeClass = horizontalMobile ? 'h-3.5 w-3.5 lg:h-4 lg:w-4' : 'h-4 w-4';
  const amountSizeClass = horizontalMobile
    ? 'mt-1.5 text-lg sm:text-xl lg:mt-2.5 lg:text-2xl'
    : 'mt-2.5 text-2xl';
  const subtitleVisibilityClass = horizontalMobile ? 'hidden lg:block' : '';
  const showScrollControls = horizontalMobile && (canScrollLeft || canScrollRight);

  return (
    <section
      aria-label={t('spendingSavingsSummaryAria')}
      className={horizontalMobile ? 'space-y-1.5 overflow-x-clip lg:space-y-2' : undefined}
    >
      {showScrollControls && (
        <div className="flex items-center justify-between gap-2 px-0.5 lg:hidden">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <ArrowLeftRight
              className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <span>{t('scrollSummaryHint')}</span>
          </span>

          <div className="flex shrink-0 items-center gap-1">
            <Tooltip content={t('scrollLeftLabel')}>
              <button
                type="button"
                onClick={() => handleScrollBy(-1)}
                disabled={!canScrollLeft}
                aria-label={t('scrollLeftLabel')}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:cursor-default disabled:opacity-35 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </Tooltip>
            <Tooltip content={t('scrollRightLabel')}>
              <button
                type="button"
                onClick={() => handleScrollBy(1)}
                disabled={!canScrollRight}
                aria-label={t('scrollRightLabel')}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:cursor-default disabled:opacity-35 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </Tooltip>
          </div>
        </div>
      )}

      <div className="relative">
        {horizontalMobile && canScrollLeft && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 -left-4 z-10 w-4 bg-gradient-to-r from-slate-50 to-transparent sm:left-0 sm:w-5 lg:hidden dark:from-slate-950"
          />
        )}

        {horizontalMobile && canScrollRight && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 -right-4 z-10 w-6 bg-gradient-to-l from-slate-50/90 to-transparent sm:right-0 sm:w-8 lg:hidden dark:from-slate-950/90"
          />
        )}

        <div
          ref={scrollRef}
          onScroll={horizontalMobile ? updateScrollState : undefined}
          data-testid="summary-scroll-container"
          className={
            horizontalMobile
              ? '-mx-4 flex touch-pan-x gap-2.5 overflow-x-auto overscroll-x-contain px-4 pb-1.5 sm:mx-0 sm:gap-3 sm:px-0 lg:grid lg:grid-cols-4 lg:gap-4 lg:overflow-visible lg:pb-0'
              : 'grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4'
          }
        >
          {/* 1. This Month's Spending */}
          <article
            className={`${cardClass} border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`truncate font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 ${titleSizeClass}`}
              >
                {t('thisMonthSpending')}
              </span>
              <span
                className={`flex shrink-0 items-center justify-center bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 ${iconBadgeSizeClass}`}
              >
                <Calendar className={iconSizeClass} aria-hidden="true" />
              </span>
            </div>
            <p
              className={`tabular-nums font-bold tracking-tight text-slate-900 dark:text-slate-100 ${amountSizeClass}`}
            >
              {formatMoney(thisMonthSpentTotal, displayCurrency)}
            </p>
            <p
              className={`mt-1 text-xs text-slate-500 dark:text-slate-400 ${subtitleVisibilityClass}`}
            >
              {t('monthEntriesSummary', {
                month: formatMonthLabel(currentMonth, { locale }),
                count: thisMonthSpentCount,
              })}
            </p>
          </article>

          {/* 2. Active Period Spending & Budget */}
          <article
            className={`${cardClass} border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`truncate font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 ${titleSizeClass}`}
              >
                {periodTitle}
              </span>
              <span
                className={`flex shrink-0 items-center justify-center bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 ${iconBadgeSizeClass}`}
              >
                <Target className={iconSizeClass} aria-hidden="true" />
              </span>
            </div>
            <p
              className={`tabular-nums font-bold tracking-tight text-slate-900 dark:text-slate-100 ${amountSizeClass}`}
            >
              {formatMoney(periodSpentTotal, displayCurrency)}
            </p>
            <p
              className={`mt-1 text-xs text-slate-500 dark:text-slate-400 ${subtitleVisibilityClass}`}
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
              <div
                className={`border-t border-slate-100 dark:border-slate-800 ${
                  horizontalMobile
                    ? 'mt-1.5 pt-1.5 lg:mt-2.5 lg:pt-2'
                    : 'mt-2.5 pt-2'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 text-[11px]">
                  <span className="min-w-0 truncate font-medium text-slate-600 dark:text-slate-300">
                    <span className={horizontalMobile ? 'hidden lg:inline' : ''}>
                      {t('monthlyBudgetLabel')}{' '}
                    </span>
                    <strong className="tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {formatMoney(budgetBreakdown.totalBudget, displayCurrency)}
                    </strong>
                  </span>
                  {onEditMonthlyBudget && (
                    <Tooltip content={t('editMonthlyBudget')}>
                      <button
                        type="button"
                        onClick={onEditMonthlyBudget}
                        aria-label={t('editMonthlyBudget')}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 ${
                          horizontalMobile ? 'h-5 px-1.5 lg:h-6 lg:px-2' : 'h-6 px-2'
                        }`}
                      >
                        <Pencil className="h-2.5 w-2.5" aria-hidden="true" />
                        <span className={horizontalMobile ? 'hidden lg:inline' : ''}>
                          {t('budgetBtn')}
                        </span>
                      </button>
                    </Tooltip>
                  )}
                </div>

                <div
                  className={`h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 ${
                    horizontalMobile ? 'mt-1 lg:mt-1.5' : 'mt-1.5'
                  }`}
                >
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

                <div
                  className={`flex items-center justify-between gap-1.5 text-[11px] ${
                    horizontalMobile ? 'mt-0.5 lg:mt-1' : 'mt-1'
                  }`}
                >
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
                  className={`inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50/70 font-semibold text-emerald-700 transition hover:border-emerald-300 hover:bg-emerald-100/80 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/70 ${
                    horizontalMobile
                      ? 'mt-1.5 px-2 py-1 text-[11px] lg:mt-2.5 lg:gap-1.5 lg:px-2.5 lg:py-1.5 lg:text-xs'
                      : 'mt-2.5 gap-1.5 px-2.5 py-1.5 text-xs'
                  }`}
                >
                  <Plus
                    className={
                      horizontalMobile ? 'h-3 w-3 lg:h-3.5 lg:w-3.5' : 'h-3.5 w-3.5'
                    }
                    aria-hidden="true"
                  />
                  <span>{t('setMonthlyBudget')}</span>
                </button>
              )
            )}
          </article>

          {/* 3. Total / Filtered Saved */}
          <article
            className={`${cardClass} border-teal-200/80 bg-gradient-to-br from-white via-white to-teal-50/70 dark:border-teal-800/60 dark:from-slate-900 dark:via-slate-900 dark:to-teal-950/35`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`truncate font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-300 ${titleSizeClass}`}
              >
                {hasActiveFilters ? t('filteredSaved') : t('totalSaved')}
              </span>
              <span
                className={`flex shrink-0 items-center justify-center bg-teal-100/90 text-teal-700 dark:bg-teal-950/80 dark:text-teal-300 ${iconBadgeSizeClass}`}
              >
                <PiggyBank className={iconSizeClass} aria-hidden="true" />
              </span>
            </div>
            <p
              className={`tabular-nums font-bold tracking-tight text-slate-900 dark:text-slate-100 ${amountSizeClass}`}
            >
              {formatMoney(
                hasActiveFilters ? filteredNetSaved : allTimeNetSaved,
                displayCurrency
              )}
            </p>
            <p
              className={`tabular-nums mt-1 text-xs text-slate-500 dark:text-slate-400 ${subtitleVisibilityClass}`}
            >
              {hasActiveFilters
                ? t('filteredSavingsSummary', {
                    count: filteredSavingsCount,
                    allTime: formatMoney(allTimeNetSaved, displayCurrency),
                  })
                : thisMonthExtraNetSaved !== 0
                  ? t('thisMonthSavedSplitSummary', {
                      total: `${thisMonthNetSaved >= 0 ? '+' : ''}${formatMoney(
                        thisMonthNetSaved,
                        displayCurrency
                      )}`,
                      monthly: formatMoney(thisMonthMonthlyNetSaved, displayCurrency),
                      extra: formatMoney(thisMonthExtraNetSaved, displayCurrency),
                    })
                  : t('thisMonthSavedSummary', {
                      amount: `${thisMonthNetSaved >= 0 ? '+' : ''}${formatMoney(
                        thisMonthNetSaved,
                        displayCurrency
                      )}`,
                    })}
            </p>
          </article>

          {/* 4. Total / Filtered Spent */}
          <article
            className={`${cardClass} border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`truncate font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 ${titleSizeClass}`}
              >
                {hasActiveFilters ? t('filteredSpent') : t('totalSpent')}
              </span>
              <span
                className={`flex shrink-0 items-center justify-center bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 ${iconBadgeSizeClass}`}
              >
                <Layers className={iconSizeClass} aria-hidden="true" />
              </span>
            </div>
            <p
              className={`tabular-nums font-bold tracking-tight text-slate-900 dark:text-slate-100 ${amountSizeClass}`}
            >
              {formatMoney(filteredSpentTotal, displayCurrency)}
            </p>
            <p
              className={`mt-1 text-xs text-slate-500 dark:text-slate-400 ${subtitleVisibilityClass}`}
            >
              {hasActiveFilters
                ? t('filteredSpendingSummary', {
                    count: filteredSpentCount,
                    allTime: formatMoney(allTimeSpentTotal, displayCurrency),
                  })
                : t('acrossExpensesExclSavings', { count: filteredSpentCount })}
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}
