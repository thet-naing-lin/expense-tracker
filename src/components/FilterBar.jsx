import { useState } from 'react';
import { RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { EXPENSE_CATEGORIES } from '../lib/constants.js';
import { formatExpenseDate, formatMonthLabel } from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { CustomDatePicker } from './CustomDatePicker.jsx';
import { CustomSelect } from './CustomSelect.jsx';
import { Tooltip } from './Tooltip.jsx';

export function FilterBar({
  availableMonths,
  categories = EXPENSE_CATEGORIES,
  includeBudgetOption = false,
  currentMonth,
  selectedMonth,
  onSelectMonth,
  selectedDate = 'ALL',
  onSelectDate,
  onClearDate,
  selectedCategory,
  onSelectCategory,
  selectedSavingsSource = 'ALL',
  onSelectSavingsSource,
  searchQuery,
  onChangeSearch,
  hasActiveFilters,
  onClearFilters,
  resultCount,
}) {
  const { t, tc, locale } = useI18n();
  const [filtersExpanded, setFiltersExpanded] = useState(false);

  const secondaryFilterCount =
    (selectedDate && selectedDate !== 'ALL' ? 1 : 0) +
    (selectedCategory && selectedCategory !== 'ALL' ? 1 : 0) +
    (selectedCategory === 'Savings' && selectedSavingsSource !== 'ALL' ? 1 : 0);
  const showSecondaryRow = filtersExpanded || secondaryFilterCount > 0;

  return (
    <section
      aria-label={t('filterExpensesAria')}
      className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs sm:p-4 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label={t('searchNotesLabel')}
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder={t('searchNotesPlaceholder')}
            className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pr-9 pl-10 text-base text-slate-900 placeholder:text-slate-400 transition focus:border-slate-900 focus:bg-white focus:outline-none md:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
          />
          {searchQuery && (
            <Tooltip content={t('clearSearchLabel')}>
              <button
                type="button"
                onClick={() => onChangeSearch('')}
                aria-label={t('clearSearchLabel')}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </Tooltip>
          )}
        </div>

        <div className="flex items-center gap-2 lg:shrink-0">
          <div className="min-w-0 flex-1 lg:w-40 lg:flex-none">
            <label htmlFor="filter-month" className="sr-only">
              {t('filterByMonthLabel')}
            </label>
            <CustomSelect
              id="filter-month"
              ariaLabel={t('filterByMonthLabel')}
              value={selectedMonth}
              onChange={onSelectMonth}
              variant="field"
              size="md"
              className="w-full"
              textClassName="font-medium"
              options={[
                { value: 'ALL', label: t('allMonths') },
                ...availableMonths.map((month) => ({
                  value: month,
                  label: formatMonthLabel(month, { locale }),
                })),
              ]}
            />
          </div>

          <button
            type="button"
            onClick={() => setFiltersExpanded((prev) => !prev)}
            aria-expanded={showSecondaryRow}
            className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
              showSecondaryRow
                ? 'border-emerald-600/40 bg-emerald-50 text-emerald-800 dark:border-emerald-500/50 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('filtersToggleBtn')}</span>
            {secondaryFilterCount > 0 && (
              <span className="tabular-nums rounded-[4px] bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white dark:bg-emerald-500 dark:text-slate-950">
                {secondaryFilterCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {showSecondaryRow && (
        <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:flex lg:items-center">
          {onSelectDate && (
            <div className="lg:w-44">
              <label htmlFor="filter-day" className="sr-only">
                {t('filterByDayLabel')}
              </label>
              <CustomDatePicker
                id="filter-day"
                ariaLabel={t('filterByDayLabel')}
                value={selectedDate && selectedDate !== 'ALL' ? selectedDate : ''}
                onChange={(nextDate) => onSelectDate(nextDate || 'ALL')}
                placeholder={t('allDays')}
                allowClear
                clearLabel={t('allDays')}
                defaultViewMonth={selectedMonth !== 'ALL' ? selectedMonth : ''}
                size="md"
                align="left"
                className="w-full"
              />
            </div>
          )}

          <div className="lg:w-44">
            <label htmlFor="filter-category" className="sr-only">
              {t('filterByCategoryLabel')}
            </label>
            <CustomSelect
              id="filter-category"
              ariaLabel={t('filterByCategoryLabel')}
              value={selectedCategory}
              onChange={onSelectCategory}
              variant="field"
              size="md"
              className="w-full"
              textClassName="font-medium"
              options={[
                { value: 'ALL', label: t('allCategories') },
                ...categories.map((category) => ({
                  value: category,
                  label: tc(category),
                })),
                ...(includeBudgetOption && !categories.includes('Budget')
                  ? [{ value: 'Budget', label: tc('Budget') }]
                  : []),
              ]}
            />
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <span className="order-1 font-medium text-slate-600 dark:text-slate-300">
          {t('showingResults', { count: resultCount })}
        </span>

        {currentMonth && (
          <div
            role="group"
            aria-label={t('quickMonthFilterAria')}
            className="order-2 ml-auto inline-flex shrink-0 rounded-lg bg-slate-100 p-0.5 sm:order-3 sm:ml-0 dark:bg-slate-800"
          >
            <Tooltip content={t('tipQuickThisMonth')}>
              <button
                type="button"
                onClick={() => onSelectMonth(currentMonth)}
                aria-pressed={selectedMonth === currentMonth}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  selectedMonth === currentMonth
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {t('thisMonthChip')}
              </button>
            </Tooltip>
            <Tooltip content={t('tipQuickAllMonths')}>
              <button
                type="button"
                onClick={() => onSelectMonth('ALL')}
                aria-pressed={selectedMonth === 'ALL'}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  selectedMonth === 'ALL'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {t('allMonths')}
              </button>
            </Tooltip>
          </div>
        )}

        {((selectedCategory === 'Savings' && onSelectSavingsSource) ||
          (selectedDate && selectedDate !== 'ALL' && onClearDate) ||
          hasActiveFilters) && (
          <div className="order-3 flex w-full flex-wrap items-center justify-between gap-2 sm:order-2 sm:ml-auto sm:w-auto">
            <div className="flex flex-wrap items-center gap-2">
              {selectedCategory === 'Savings' && onSelectSavingsSource && (
                <div
                  role="group"
                  aria-label={t('filterBySavingsSourceLabel')}
                  className="inline-flex rounded-lg bg-cyan-50/90 p-0.5 ring-1 ring-cyan-200/80 dark:bg-cyan-950/50 dark:ring-cyan-800/60"
                >
                  {[
                    {
                      value: 'ALL',
                      label: t('allSavingsSource'),
                      tip: t('tipSavingsFilterAll'),
                    },
                    {
                      value: 'monthly',
                      label: t('monthlySourcePill'),
                      tip: t('tipSavingsFilterMonthly'),
                    },
                    {
                      value: 'extra',
                      label: t('extraSourcePill'),
                      tip: t('tipSavingsFilterExtra'),
                    },
                  ].map((opt) => {
                    const active = selectedSavingsSource === opt.value;
                    return (
                      <Tooltip key={opt.value} content={opt.tip}>
                        <button
                          type="button"
                          onClick={() => onSelectSavingsSource(opt.value)}
                          aria-pressed={active}
                          className={`rounded-[4px] px-2 py-0.5 text-xs font-semibold transition ${
                            active
                              ? opt.value === 'extra'
                                ? 'bg-violet-600 text-white dark:bg-violet-500'
                                : 'bg-cyan-700 text-white dark:bg-cyan-500 dark:text-slate-950'
                              : 'text-cyan-800/80 hover:text-cyan-950 dark:text-cyan-300/80 dark:hover:text-cyan-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      </Tooltip>
                    );
                  })}
                </div>
              )}

              {selectedDate && selectedDate !== 'ALL' && onClearDate && (
                <Tooltip content={t('clearDayFilterLabel')}>
                  <button
                    type="button"
                    onClick={onClearDate}
                    aria-label={t('clearDayFilterLabel')}
                    className="inline-flex items-center gap-1 rounded-[4px] border border-slate-300 bg-slate-100 px-2 py-0.5 font-semibold text-slate-800 transition hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <span>
                      {t('dayFilterChip', {
                        date: formatExpenseDate(selectedDate, locale),
                      })}
                    </span>
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </Tooltip>
              )}
            </div>

            {hasActiveFilters && (
              <Tooltip content={t('tipClearFilters')}>
                <button
                  type="button"
                  onClick={onClearFilters}
                  className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 sm:ml-0 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('clearFilters')}
                </button>
              </Tooltip>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
