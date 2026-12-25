import { Fragment, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  Download,
  Layers,
  List,
  Plus,
  Receipt,
  Wallet,
} from 'lucide-react';
import { formatMoney } from '../lib/currency.js';
import { formatDailyHeadingDate, groupExpensesByDate } from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { ExpenseDesktopRow, ExpenseMobileCard } from './expenses/ExpenseRow.jsx';

const DEFAULT_LIST_PAGE_SIZE = 25;

export function ExpenseList({
  expenses,
  allExpensesCount,
  filterResetKey = '',
  pageSize = DEFAULT_LIST_PAGE_SIZE,
  savingsGoals = [],
  incomes = [],
  customCategories = [],
  displayCurrency,
  exchangeRates,
  hasBudgetEntries = false,
  showBudgetEntries = true,
  selectedCategory = 'ALL',
  onToggleBudgetEntries,
  onEdit,
  onDelete,
  onEditBudgetEntry,
  onDeleteBudgetEntry,
  onEditIncome,
  onDeleteIncome,
  onOpenAdd,
  onOpenImport,
  onClearFilters,
  deletingId,
  deletingBudgetId = null,
  deletingIncomeId = null,
  hasBudget = false,
  workspaceMode = 'simple',
  onOpenCurrencySettings,
  onOpenMonthlyBudget,
  onOpenPreferences,
}) {
  const { t, locale } = useI18n();
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [viewMode, setViewMode] = useState('grouped');
  const [visibleLimit, setVisibleLimit] = useState(pageSize);
  const [prevFilterKey, setPrevFilterKey] = useState(filterResetKey);

  if (filterResetKey !== prevFilterKey) {
    setPrevFilterKey(filterResetKey);
    setVisibleLimit(pageSize);
  }

  const goalNamesById = useMemo(
    () => new Map(savingsGoals.map((goal) => [goal.id, goal.name])),
    [savingsGoals]
  );

  const linkedIncomeByExpenseId = useMemo(() => {
    const map = new Map();
    for (const inc of incomes) {
      if (inc?.linked_savings_expense_id) {
        map.set(inc.linked_savings_expense_id, inc);
      }
    }
    return map;
  }, [incomes]);

  const visibleExpenses = useMemo(() => {
    if (expenses.length <= visibleLimit) return expenses;
    let cutoff = visibleLimit;
    // Keep complete day groups together so displayed daily subtotals stay accurate.
    if (viewMode === 'grouped' && cutoff > 0) {
      const boundaryDate = expenses[cutoff - 1]?.expense_date;
      while (
        cutoff < expenses.length &&
        expenses[cutoff]?.expense_date === boundaryDate
      ) {
        cutoff += 1;
      }
    }
    return expenses.slice(0, cutoff);
  }, [expenses, visibleLimit, viewMode]);

  const groupedDays = useMemo(
    () => groupExpensesByDate(visibleExpenses, displayCurrency, exchangeRates),
    [visibleExpenses, displayCurrency, exchangeRates]
  );

  const remainingCount = Math.max(0, expenses.length - visibleExpenses.length);
  const nextBatchSize = Math.min(pageSize, remainingCount);

  if (allExpensesCount === 0) {
    return (
      <section className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center shadow-xs sm:px-6 sm:py-10 dark:border-slate-700 dark:bg-slate-900">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
          <Receipt className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          {t('noExpensesYet')}
        </h2>
        <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
          {t('noExpensesYetHint')}
        </p>

        <div className="mt-5 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onOpenAdd}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 sm:w-auto dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('addFirstExpense')}
          </button>
          {onOpenImport && (
            <button
              type="button"
              onClick={onOpenImport}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 sm:w-auto dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              {t('importCsvJsonBtn')}
            </button>
          )}
        </div>

        {(onOpenCurrencySettings || onOpenMonthlyBudget || onOpenPreferences) && (
          <div className="mx-auto mt-7 max-w-md rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 text-left dark:border-slate-800 dark:bg-slate-800/40">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('quickStartTitle')}
            </p>
            <ul className="mt-2.5 space-y-2 text-xs">
              {onOpenCurrencySettings && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenCurrencySettings}
                    className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600"
                  >
                    <span className="min-w-0 leading-snug">
                      {t('quickStartStepCurrency', { currency: displayCurrency })}
                    </span>
                    <span className="shrink-0 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      {t('quickStartActionRates')}
                    </span>
                  </button>
                </li>
              )}
              <li>
                <button
                  type="button"
                  onClick={onOpenAdd}
                  className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600"
                >
                  <span className="min-w-0 leading-snug">
                    {t('quickStartStepExpense')}
                  </span>
                  <Plus className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                </button>
              </li>
              {onOpenMonthlyBudget && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenMonthlyBudget}
                    className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600"
                  >
                    <span className="min-w-0 leading-snug">
                      {t('quickStartStepBudget')}
                    </span>
                    {hasBudget ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    ) : (
                      <span className="shrink-0 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        {t('quickStartActionSet')}
                      </span>
                    )}
                  </button>
                </li>
              )}
            </ul>

            {onOpenPreferences && (
              <button
                type="button"
                onClick={onOpenPreferences}
                className="mt-3 inline-flex items-start gap-1.5 text-left text-xs font-medium leading-snug text-cyan-700 underline underline-offset-2 hover:text-cyan-900 sm:items-center dark:text-cyan-400 dark:hover:text-cyan-300"
              >
                <Layers className="mt-0.5 h-3.5 w-3.5 shrink-0 sm:mt-0" aria-hidden="true" />
                <span>
                  {workspaceMode === 'simple'
                    ? t('quickStartCustomizeLink')
                    : t('preferencesTitle')}
                </span>
              </button>
            )}
          </div>
        )}
      </section>
    );
  }

  if (expenses.length === 0) {
    return (
      <section className="rounded-2xl border border-slate-200/90 bg-white px-6 py-12 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          {t('noMatchingExpenses')}
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {t('noMatchingExpensesHint')}
        </p>
        <button
          type="button"
          onClick={onClearFilters}
          className="mt-4 inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          {t('clearAllFilters')}
        </button>
      </section>
    );
  }

  const actionProps = {
    confirmDeleteId,
    onSetConfirmDeleteId: setConfirmDeleteId,
    deletingId,
    deletingBudgetId,
    deletingIncomeId,
    onEdit,
    onDelete,
    onEditBudgetEntry,
    onDeleteBudgetEntry,
    onEditIncome,
    onDeleteIncome,
  };

  function renderDaySummaryBadges(group) {
    return (
      <div className="tabular-nums flex flex-wrap items-center gap-2 text-xs">
        {group.budgetCount > 0 && (
          <span className="rounded-[4px] border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
            {t('dayBudgetSummary')}: +
            {formatMoney(group.budgetAddedTotal, displayCurrency)}
          </span>
        )}
        {group.savingsCount > 0 && (
          <span className="rounded-[4px] border border-cyan-200 bg-cyan-50 px-1.5 py-0.5 font-semibold text-cyan-800 dark:border-cyan-800/70 dark:bg-cyan-950/60 dark:text-cyan-300">
            {t('daySavedSummary')}: {group.netSaved >= 0 ? '+' : ''}
            {formatMoney(group.netSaved, displayCurrency)}
          </span>
        )}
        <span className="font-semibold text-slate-900 dark:text-slate-100">
          {t('daySpentSummary')}: {formatMoney(group.spentTotal, displayCurrency)}
        </span>
      </div>
    );
  }

  const showBudgetToggle =
    hasBudgetEntries &&
    Boolean(onToggleBudgetEntries) &&
    selectedCategory !== 'Budget';

  return (
    <section aria-label={t('expenseTransactionsAria')} className="space-y-3">
      {/* View Mode Switcher (Day-grouped vs Flat List) & Budget Toggle */}
      <div
        className={`flex flex-wrap items-center gap-2 ${
          showBudgetToggle ? 'justify-between' : 'justify-end'
        }`}
      >
        {showBudgetToggle && (
          <button
            type="button"
            onClick={onToggleBudgetEntries}
            aria-pressed={showBudgetEntries}
            aria-label={t('showBudgetEntriesAria')}
            className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold shadow-xs transition ${
              showBudgetEntries
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/70'
                : 'border-slate-200/80 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
            }`}
          >
            <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('showBudgetEntriesToggle')}</span>
          </button>
        )}

        <div
          role="group"
          aria-label={t('expenseListViewAria')}
          className="ml-auto inline-flex rounded-xl border border-slate-200/80 bg-white p-1 shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <button
            type="button"
            onClick={() => setViewMode('grouped')}
            aria-pressed={viewMode === 'grouped'}
            className={`inline-flex h-7 items-center gap-1.5 rounded-[4px] px-2.5 text-xs font-semibold transition ${
              viewMode === 'grouped'
                ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('groupByDayLabel')}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            aria-pressed={viewMode === 'list'}
            className={`inline-flex h-7 items-center gap-1.5 rounded-[4px] px-2.5 text-xs font-semibold transition ${
              viewMode === 'list'
                ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <List className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('flatListLabel')}</span>
          </button>
        </div>
      </div>

      {/* Mobile Cards (matches main branch responsiveness) */}
      <div className="space-y-3 md:hidden">
        {viewMode === 'grouped'
          ? groupedDays.map((group) => (
              <div key={group.date} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                      {formatDailyHeadingDate(group.date, locale)}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      ({t('entryCount', { count: group.items.length })})
                    </span>
                  </div>
                  {renderDaySummaryBadges(group)}
                </div>
                <div className="space-y-2">
                  {group.items.map((expense) => (
                    <ExpenseMobileCard
                      key={expense.id}
                      expense={expense}
                      customCategories={customCategories}
                      goalNamesById={goalNamesById}
                      linkedIncome={linkedIncomeByExpenseId.get(expense.id) || null}
                      displayCurrency={displayCurrency}
                      exchangeRates={exchangeRates}
                      actionProps={actionProps}
                    />
                  ))}
                </div>
              </div>
            ))
          : visibleExpenses.map((expense) => (
              <ExpenseMobileCard
                key={expense.id}
                expense={expense}
                customCategories={customCategories}
                goalNamesById={goalNamesById}
                linkedIncome={linkedIncomeByExpenseId.get(expense.id) || null}
                displayCurrency={displayCurrency}
                exchangeRates={exchangeRates}
                actionProps={actionProps}
              />
            ))}
      </div>

      {/* Desktop Ledger Table */}
      <div className="hidden overflow-hidden rounded-[4px] border border-slate-200 bg-white md:block dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                <th className="px-3.5 py-3 lg:px-5">{t('dateCol')}</th>
                <th className="px-3 py-3 lg:px-4">{t('categoryCol')}</th>
                <th className="px-3 py-3 lg:px-4">{t('noteCol')}</th>
                <th className="px-3 py-3 text-right lg:px-4">
                  {t('originalCol')}
                </th>
                <th className="px-3 py-3 text-right lg:px-4">
                  {t('inCurrencyCol', { currency: displayCurrency })}
                </th>
                <th className="px-3.5 py-3 text-right lg:px-5">
                  {t('actionsCol')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 text-sm dark:divide-slate-800">
              {viewMode === 'grouped'
                ? groupedDays.map((group) => (
                    <Fragment key={group.date}>
                      <tr className="bg-slate-100/80 dark:bg-slate-800/50">
                        <td colSpan={6} className="px-3.5 py-2 lg:px-5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                                {formatDailyHeadingDate(group.date, locale)}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                ({t('entryCount', { count: group.items.length })})
                              </span>
                            </div>
                            {renderDaySummaryBadges(group)}
                          </div>
                        </td>
                      </tr>
                      {group.items.map((expense) => (
                        <ExpenseDesktopRow
                          key={expense.id}
                          expense={expense}
                          customCategories={customCategories}
                          goalNamesById={goalNamesById}
                          linkedIncome={linkedIncomeByExpenseId.get(expense.id) || null}
                          displayCurrency={displayCurrency}
                          exchangeRates={exchangeRates}
                          actionProps={actionProps}
                        />
                      ))}
                    </Fragment>
                  ))
                : visibleExpenses.map((expense) => (
                    <ExpenseDesktopRow
                      key={expense.id}
                      expense={expense}
                      customCategories={customCategories}
                      goalNamesById={goalNamesById}
                      linkedIncome={linkedIncomeByExpenseId.get(expense.id) || null}
                      displayCurrency={displayCurrency}
                      exchangeRates={exchangeRates}
                      actionProps={actionProps}
                    />
                  ))}
            </tbody>
          </table>
        </div>
      </div>

      {remainingCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200/90 bg-white px-4 py-3 text-xs shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <span className="font-medium text-slate-600 dark:text-slate-400">
            {t('showingCountOfTotal', {
              shown: visibleExpenses.length,
              total: expenses.length,
            })}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setVisibleLimit(visibleExpenses.length + pageSize)}
              className="inline-flex h-8 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 font-semibold text-slate-800 transition hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-700"
            >
              {t('showMoreEntries', { count: nextBatchSize })}
            </button>
            <button
              type="button"
              onClick={() => setVisibleLimit(expenses.length)}
              className="inline-flex h-8 items-center rounded-xl px-2.5 font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              {t('showAllEntries', { count: remainingCount })}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
