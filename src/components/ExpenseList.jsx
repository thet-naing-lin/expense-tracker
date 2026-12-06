import { Fragment, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  List,
  Pencil,
  Plus,
  Receipt,
  Trash2,
  X,
} from 'lucide-react';
import { convertAmount, formatMoney } from '../lib/currency.js';
import {
  formatDailyHeadingDate,
  formatExpenseDate,
  groupExpensesByDate,
  isSavingsEntry,
} from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { CategoryBadge, CategoryIconBox } from './CategoryIcon.jsx';

const DEFAULT_LIST_PAGE_SIZE = 25;

export function ExpenseList({
  expenses,
  allExpensesCount,
  filterResetKey = '',
  pageSize = DEFAULT_LIST_PAGE_SIZE,
  savingsGoals = [],
  customCategories = [],
  displayCurrency,
  exchangeRates,
  onEdit,
  onDelete,
  onOpenAdd,
  onClearFilters,
  deletingId,
}) {
  const { t, tc, locale } = useI18n();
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
      <section className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center shadow-xs dark:border-slate-700 dark:bg-slate-900">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
          <Receipt className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          {t('noExpensesYet')}
        </h2>
        <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
          {t('noExpensesYetHint')}
        </p>
        <button
          type="button"
          onClick={onOpenAdd}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('addFirstExpense')}
        </button>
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

  function formatDisplayAmount(
    expense,
    value,
    currency,
    { preserveDecimals = false } = {}
  ) {
    const formatted = formatMoney(value, currency, { preserveDecimals });
    if (!isSavingsEntry(expense)) return formatted;
    return expense.savings_type === 'withdrawal'
      ? `-${formatted}`
      : `+${formatted}`;
  }

  function renderSavingsMeta(expense) {
    if (!isSavingsEntry(expense)) return null;
    const isWithdrawal = expense.savings_type === 'withdrawal';
    const isExtra = expense.savings_source === 'extra';
    const goalName = expense.savings_goal_id
      ? goalNamesById.get(expense.savings_goal_id)
      : null;

    return (
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        <span
          className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
            isWithdrawal
              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
          }`}
        >
          {isWithdrawal ? t('withdrawalBadge') : t('depositBadge')}
        </span>
        {isExtra && (
          <span className="inline-flex items-center rounded-md bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-800 dark:bg-violet-950/70 dark:text-violet-300">
            {t('extraSavingBadge')}
          </span>
        )}
        {goalName && (
          <span
            title={goalName}
            className="inline-flex max-w-full items-center rounded-md bg-cyan-50 px-2 py-0.5 text-[11px] font-medium text-cyan-800 ring-1 ring-cyan-200/70 dark:bg-cyan-950/60 dark:text-cyan-300 dark:ring-cyan-800/60"
          >
            <span className="truncate">→ {goalName}</span>
          </span>
        )}
      </div>
    );
  }

  function renderActionButtons(expense) {
    const isConfirming = confirmDeleteId === expense.id;
    const isDeleting = deletingId === expense.id;

    if (isConfirming) {
      return (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            disabled={isDeleting}
            onClick={async () => {
              await onDelete(expense.id);
              setConfirmDeleteId(null);
            }}
            aria-label="Confirm delete expense"
            className="inline-flex h-9 items-center gap-1 rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            {t('deleteBtn')}
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={() => setConfirmDeleteId(null)}
            aria-label="Cancel delete"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      );
    }

    return (
      <div className="inline-flex items-center gap-1">
        <button
          type="button"
          onClick={() => onEdit(expense)}
          aria-label={`Edit ${expense.category} expense`}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          <Pencil className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setConfirmDeleteId(expense.id)}
          aria-label={`Delete ${expense.category} expense`}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    );
  }

  function renderDaySummaryBadges(group) {
    return (
      <div className="tabular-nums flex flex-wrap items-center gap-2 text-xs">
        {group.savingsCount > 0 && (
          <span className="rounded-md bg-cyan-50 px-2 py-0.5 font-semibold text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300">
            {t('daySavedSummary')}: {group.netSaved >= 0 ? '+' : ''}
            {formatMoney(group.netSaved, displayCurrency)}
          </span>
        )}
        <span className="font-bold text-slate-900 dark:text-slate-100">
          {t('daySpentSummary')}: {formatMoney(group.spentTotal, displayCurrency)}
        </span>
      </div>
    );
  }

  function renderMobileCard(expense) {
    const converted = convertAmount(
      expense.amount,
      expense.currency,
      displayCurrency,
      exchangeRates
    );
    const isConverted = expense.currency !== displayCurrency;
    const isSavings = isSavingsEntry(expense);
    const isWithdrawal = isSavings && expense.savings_type === 'withdrawal';

    return (
      <article
        key={expense.id}
        className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <CategoryIconBox
              category={expense.category}
              customCategories={customCategories}
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                {tc(expense.category)}
              </p>
              <time
                dateTime={expense.expense_date}
                className="block text-xs font-medium text-slate-500 dark:text-slate-400"
              >
                {formatExpenseDate(expense.expense_date, locale)}
              </time>
            </div>
          </div>

          <div className="shrink-0 text-right">
            <p
              className={`tabular-nums text-base font-bold ${
                isSavings
                  ? isWithdrawal
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {isConverted
                ? formatDisplayAmount(expense, converted, displayCurrency)
                : formatDisplayAmount(expense, expense.amount, expense.currency, {
                    preserveDecimals: true,
                  })}
            </p>
            {isConverted && (
              <p className="tabular-nums mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('origPrefix')}{' '}
                {formatDisplayAmount(expense, expense.amount, expense.currency, {
                  preserveDecimals: true,
                })}
              </p>
            )}
          </div>
        </div>

        {(isSavings || expense.note) && (
          <div className="mt-2.5 space-y-1.5">
            {renderSavingsMeta(expense)}
            <p className="break-words text-sm text-slate-600 dark:text-slate-300">
              {expense.note || (
                <span className="italic text-slate-400 dark:text-slate-500">
                  {t('noNote')}
                </span>
              )}
            </p>
          </div>
        )}
        {!isSavings && !expense.note && (
          <p className="mt-2 text-sm italic text-slate-400 dark:text-slate-500">
            {t('noNote')}
          </p>
        )}

        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 dark:border-slate-800">
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {t('savedInCurrency', { currency: expense.currency })}
          </span>
          {renderActionButtons(expense)}
        </div>
      </article>
    );
  }

  function renderDesktopRow(expense) {
    const converted = convertAmount(
      expense.amount,
      expense.currency,
      displayCurrency,
      exchangeRates
    );
    const isConverted = expense.currency !== displayCurrency;
    const isSavings = isSavingsEntry(expense);
    const isWithdrawal = isSavings && expense.savings_type === 'withdrawal';

    return (
      <tr
        key={expense.id}
        className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/50"
      >
        <td className="whitespace-nowrap px-5 py-3.5 font-medium text-slate-700 dark:text-slate-300">
          {formatExpenseDate(expense.expense_date, locale)}
        </td>
        <td className="whitespace-nowrap px-4 py-3.5">
          <CategoryBadge
            category={expense.category}
            customCategories={customCategories}
          />
          {renderSavingsMeta(expense)}
        </td>
        <td className="max-w-xs px-4 py-3.5 text-slate-600 dark:text-slate-300">
          <span className="line-clamp-2 break-words">
            {expense.note || (
              <span className="italic text-slate-400 dark:text-slate-500">
                {t('noNote')}
              </span>
            )}
          </span>
        </td>
        <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-right font-medium text-slate-600 dark:text-slate-400">
          {formatDisplayAmount(expense, expense.amount, expense.currency, {
            preserveDecimals: true,
          })}
        </td>
        <td
          className={`tabular-nums whitespace-nowrap px-4 py-3.5 text-right font-bold ${
            isSavings
              ? isWithdrawal
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400'
              : 'text-slate-900 dark:text-slate-100'
          }`}
        >
          {isConverted
            ? formatDisplayAmount(expense, converted, displayCurrency)
            : formatDisplayAmount(expense, expense.amount, expense.currency, {
                preserveDecimals: true,
              })}
        </td>
        <td className="whitespace-nowrap px-5 py-3.5 text-right">
          {renderActionButtons(expense)}
        </td>
      </tr>
    );
  }

  return (
    <section aria-label="Expense transactions" className="space-y-3">
      {/* View Mode Switcher (Day-grouped vs Flat List) */}
      <div className="flex items-center justify-end">
        <div
          role="group"
          aria-label={t('expenseListViewAria')}
          className="inline-flex rounded-xl border border-slate-200/80 bg-white p-1 shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <button
            type="button"
            onClick={() => setViewMode('grouped')}
            aria-pressed={viewMode === 'grouped'}
            className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition ${
              viewMode === 'grouped'
                ? 'bg-slate-900 text-white shadow-xs dark:bg-emerald-500 dark:text-slate-950'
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
            className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition ${
              viewMode === 'list'
                ? 'bg-slate-900 text-white shadow-xs dark:bg-emerald-500 dark:text-slate-950'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <List className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('flatListLabel')}</span>
          </button>
        </div>
      </div>

      {/* Mobile Cards */}
      <div className="space-y-3 md:hidden">
        {viewMode === 'grouped'
          ? groupedDays.map((group) => (
              <div key={group.date} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                      {formatDailyHeadingDate(group.date, locale)}
                    </span>
                    <span className="text-xs text-slate-400 dark:text-slate-500">
                      ({t('entryCount', { count: group.items.length })})
                    </span>
                  </div>
                  {renderDaySummaryBadges(group)}
                </div>
                <div className="space-y-2">
                  {group.items.map(renderMobileCard)}
                </div>
              </div>
            ))
          : visibleExpenses.map(renderMobileCard)}
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs md:block dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                <th className="px-5 py-3.5">{t('dateCol')}</th>
                <th className="px-4 py-3.5">{t('categoryCol')}</th>
                <th className="px-4 py-3.5">{t('noteCol')}</th>
                <th className="px-4 py-3.5 text-right">{t('originalCol')}</th>
                <th className="px-4 py-3.5 text-right">
                  {t('inCurrencyCol', { currency: displayCurrency })}
                </th>
                <th className="px-5 py-3.5 text-right">{t('actionsCol')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
              {viewMode === 'grouped'
                ? groupedDays.map((group) => (
                    <Fragment key={group.date}>
                      <tr className="bg-slate-50/90 dark:bg-slate-800/50">
                        <td colSpan={6} className="px-5 py-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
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
                      {group.items.map(renderDesktopRow)}
                    </Fragment>
                  ))
                : visibleExpenses.map(renderDesktopRow)}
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
