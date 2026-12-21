import { Suspense, lazy, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  PieChart as PieChartIcon,
} from 'lucide-react';
import { formatMoney } from '../lib/currency.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { getChartThemeColors } from '../lib/theme.js';
import { CategoryIcon } from './CategoryIcon.jsx';
import { Tooltip } from './Tooltip.jsx';

const LazyCategoryComparisonChart = lazy(() =>
  import('./CategoryChartVisuals.jsx').then((mod) => ({
    default: mod.CategoryComparisonChart,
  }))
);

const LazyCategoryBreakdownChart = lazy(() =>
  import('./CategoryChartVisuals.jsx').then((mod) => ({
    default: mod.CategoryBreakdownChart,
  }))
);

export function CategoryChart({
  breakdown,
  total,
  monthlyComparison = [],
  customCategories = [],
  displayCurrency,
  isDark = false,
}) {
  const { t, tc, locale } = useI18n();
  const [chartType, setChartType] = useState('pie');
  const [comparisonRange, setComparisonRange] = useState('12M');

  const isComparison = chartType === 'compare';
  const rawComparison =
    comparisonRange === '6M'
      ? monthlyComparison.slice(-6)
      : comparisonRange === '12M'
        ? monthlyComparison.slice(-12)
        : monthlyComparison;
  const visibleComparison = rawComparison.map((item) => ({
    ...item,
    chartMonthlySaved:
      item.chartMonthlySaved ?? Math.max(0, item.monthlySaved ?? item.saved ?? 0),
    chartExtraSaved: item.chartExtraSaved ?? Math.max(0, item.extraSaved ?? 0),
  }));
  const hasAnyExtraSeries = visibleComparison.some(
    (item) => item.chartExtraSaved > 0 || (item.extraSaved ?? 0) !== 0
  );
  const { gridStroke, tickColor } = getChartThemeColors(isDark);

  const localizedBreakdown = breakdown.map((item) => ({
    ...item,
    displayCategory: tc(item.category),
  }));

  return (
    <section
      aria-label={t('spendingBreakdownChartAria')}
      className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {isComparison ? t('savingsVsSpending') : t('spendingBreakdown')}
          </h2>
          <p className="mt-0.5 text-xs leading-snug text-slate-500 dark:text-slate-400">
            {isComparison
              ? t('monthlyComparisonIn', { currency: displayCurrency })
              : t('spendingCategoriesIn', { currency: displayCurrency })}
          </p>
        </div>

        <div
          className="inline-flex shrink-0 rounded-xl bg-slate-100 p-1 dark:bg-slate-800"
          role="group"
          aria-label={t('chartTypeAria')}
        >
          <Tooltip content={t('donutChartLabel')}>
            <button
              type="button"
              onClick={() => setChartType('pie')}
              aria-label={t('donutChartLabel')}
              aria-pressed={chartType === 'pie'}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition ${
                chartType === 'pie'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <PieChartIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip content={t('barChartLabel')}>
            <button
              type="button"
              onClick={() => setChartType('bar')}
              aria-label={t('barChartLabel')}
              aria-pressed={chartType === 'bar'}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition ${
                chartType === 'bar'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip content={t('comparisonChartLabel')}>
            <button
              type="button"
              onClick={() => setChartType('compare')}
              aria-label={t('comparisonChartLabel')}
              aria-pressed={chartType === 'compare'}
              className={`inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold transition ${
                chartType === 'compare'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t('savingsVsSpendTab')}</span>
            </button>
          </Tooltip>
        </div>
      </div>

      {isComparison ? (
        monthlyComparison.length === 0 ? (
          <div className="flex h-52 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 text-center dark:border-slate-700 dark:bg-slate-800/40">
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              {t('noMonthlyHistory')}
            </p>
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
              {t('noMonthlyHistoryHint')}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-900 dark:bg-slate-400" />
                  {t('spendingLegend')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                  {t('monthlySavedLegend')}
                </span>
                {hasAnyExtraSeries && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 dark:bg-emerald-300" />
                    {t('extraSavedLegend')}
                  </span>
                )}
              </div>
              {monthlyComparison.length > 6 && (
                <div
                  role="group"
                  aria-label={t('comparisonRangeAria')}
                  className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold dark:bg-slate-800"
                >
                  {[
                    { key: '6M', label: t('range6m') },
                    { key: '12M', label: t('range12m') },
                    { key: 'ALL', label: t('rangeAll') },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setComparisonRange(opt.key)}
                      aria-pressed={comparisonRange === opt.key}
                      className={`rounded-md px-2 py-1 transition ${
                        comparisonRange === opt.key
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="h-64 w-full min-w-0">
              <Suspense
                fallback={
                  <div
                    className="h-full w-full animate-pulse rounded-xl bg-slate-100/70 dark:bg-slate-800/50"
                    aria-hidden="true"
                  />
                }
              >
                <LazyCategoryComparisonChart
                  visibleComparison={visibleComparison}
                  hasAnyExtraSeries={hasAnyExtraSeries}
                  displayCurrency={displayCurrency}
                  isDark={isDark}
                  gridStroke={gridStroke}
                  tickColor={tickColor}
                  t={t}
                  locale={locale}
                />
              </Suspense>
            </div>
          </div>
        )
      ) : localizedBreakdown.length === 0 ? (
        <div className="flex h-52 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 text-center dark:border-slate-700 dark:bg-slate-800/40">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            {t('noCategoryData')}
          </p>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
            {t('noCategoryDataHint')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="relative h-60 w-full min-w-0 lg:col-span-5">
            <Suspense
              fallback={
                <div
                  className="h-full w-full animate-pulse rounded-xl bg-slate-100/70 dark:bg-slate-800/50"
                  aria-hidden="true"
                />
              }
            >
              <LazyCategoryBreakdownChart
                chartType={chartType}
                localizedBreakdown={localizedBreakdown}
                displayCurrency={displayCurrency}
                isDark={isDark}
                gridStroke={gridStroke}
                tickColor={tickColor}
                t={t}
                tc={tc}
              />
            </Suspense>
            {chartType === 'pie' && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {t('spentLabel')}
                </span>
                <span className="tabular-nums max-w-[96px] truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                  {formatMoney(total, displayCurrency, { compact: true })}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2.5 lg:col-span-7">
            {localizedBreakdown.map((item) => (
              <div key={item.category} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <CategoryIcon
                      category={item.category}
                      customCategories={customCategories}
                      className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400"
                    />
                    <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                      {item.displayCategory}
                    </span>
                    <span className="text-xs text-slate-400 dark:text-slate-500">
                      ({item.count})
                    </span>
                  </div>
                  <div className="tabular-nums flex shrink-0 items-center gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {formatMoney(item.total, displayCurrency)}
                    </span>
                    <span className="w-12 text-right text-xs font-medium text-slate-500 dark:text-slate-400">
                      {item.percentage.toFixed(1)}%
                    </span>
                  </div>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-[4px] bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-[4px] transition-all duration-300"
                    style={{
                      width: `${Math.max(item.percentage, 2)}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
