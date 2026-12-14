import { Fragment, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  List,
  Download,
  Pencil,
  Plus,
  Receipt,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { convertAmount, formatMoney } from '../lib/currency.js';
import {
  formatDailyHeadingDate,
  formatExpenseDate,
  groupExpensesByDate,
  isBudgetEntry,
  isIncomeSplitEntry,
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
    if (isBudgetEntry(expense) || isIncomeSplitEntry(expense)) {
      return `+${formatted}`;
    }
    if (!isSavingsEntry(expense)) return formatted;
    return expense.savings_type === 'withdrawal'
      ? `-${formatted}`
      : `+${formatted}`;
  }

  function getConvertedDisplayAmount(expense) {
    if (
      isIncomeSplitEntry(expense) &&
      expense.saved_currency &&
      expense.budget_currency &&
      expense.saved_currency !== expense.budget_currency
    ) {
      return (
        convertAmount(
          expense.saved_amount,
          expense.saved_currency,
          displayCurrency,
          exchangeRates
        ) +
        convertAmount(
          expense.budget_amount,
          expense.budget_currency,
          displayCurrency,
          exchangeRates
        )
      );
    }
    return convertAmount(
      expense.amount,
      expense.currency,
      displayCurrency,
      exchangeRates
    );
  }

  function renderIncomeSplitMeta(expense) {
    if (!isIncomeSplitEntry(expense)) return null;
    const isExtra = expense.savings_source === 'extra';
    const goalName = expense.savings_goal_id
      ? goalNamesById.get(expense.savings_goal_id)
      : null;

    return (
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center rounded-md bg-teal-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-teal-800 dark:bg-teal-950/70 dark:text-teal-300">
          {t('incomeSplitBadge')}
        </span>
        <span className="tabular-nums inline-flex items-center rounded-md bg-cyan-50 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-800 ring-1 ring-cyan-200/70 dark:bg-cyan-950/60 dark:text-cyan-300 dark:ring-cyan-800/60">
          {t('splitSavedBadge', {
            amount: formatMoney(
              expense.saved_amount,
              expense.saved_currency || expense.currency,
              { preserveDecimals: true }
            ),
          })}
        </span>
        <span className="tabular-nums inline-flex items-center rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 ring-1 ring-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/60">
          {t('splitBudgetBadge', {
            amount: formatMoney(
              expense.budget_amount,
              expense.budget_currency || expense.currency,
              { preserveDecimals: true }
            ),
          })}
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

  function renderBudgetMeta(expense) {
    if (!isBudgetEntry(expense)) return null;
    const sourceBadge =
      expense.budget_source === 'income'
        ? {
            label: t('fromIncomeBadge'),
            cls: 'bg-cyan-50 text-cyan-800 ring-1 ring-cyan-200/70 dark:bg-cyan-950/60 dark:text-cyan-300 dark:ring-cyan-800/60',
          }
        : expense.budget_source === 'savings'
          ? {
              label: t('fromSavingsBadge'),
              cls: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/70 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/60',
            }
          : null;

    return (
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
          {t('budgetTopUpBadge')}
        </span>
        {sourceBadge && (
          <span
            className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${sourceBadge.cls}`}
          >
            {sourceBadge.label}
          </span>
        )}
      </div>
    );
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
        {Number(expense.funded_budget_amount) > 0 && (
          <span className="tabular-nums inline-flex items-center rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 ring-1 ring-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/60">
            {t('fundedBudgetBadge', {
              amount: formatMoney(
                expense.funded_budget_amount,
                expense.funded_budget_currency || expense.currency,
                { preserveDecimals: true }
              ),
            })}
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
    const isBudget = isBudgetEntry(expense);
    const isIncomeSplit = isIncomeSplitEntry(expense);
    const isConfirming = confirmDeleteId === expense.id;
    const isDeleting = isBudget
      ? deletingBudgetId === expense.budget_entry_id
      : isIncomeSplit
        ? deletingIncomeId === expense.income_id
        : deletingId === expense.id;

    if (isBudget && !onEditBudgetEntry && !onDeleteBudgetEntry) {
      return null;
    }
    if (isIncomeSplit && !onEditIncome && !onDeleteIncome) {
      return null;
    }

    if (isConfirming) {
      return (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            disabled={isDeleting}
            onClick={async () => {
              if (isBudget) {
                await onDeleteBudgetEntry?.(expense.budget_entry_id);
              } else if (isIncomeSplit) {
                await onDeleteIncome?.(expense.income);
              } else {
                await onDelete(expense.id);
              }
              setConfirmDeleteId(null);
            }}
            aria-label={
              isBudget
                ? t('confirmDeleteBudgetEntryAria')
                : isIncomeSplit
                  ? t('confirmDeleteIncomeSplitAria')
                  : t('confirmDeleteExpenseAria')
            }
            className="inline-flex h-9 items-center gap-1 rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            {t('deleteBtn')}
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={() => setConfirmDeleteId(null)}
            aria-label={t('cancelDeleteAria')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      );
    }

    return (
      <div className="inline-flex items-center gap-1">
        {((!isBudget && !isIncomeSplit) ||
          (isBudget && onEditBudgetEntry) ||
          (isIncomeSplit && onEditIncome)) && (
          <button
            type="button"
            onClick={() =>
              isBudget
                ? onEditBudgetEntry(expense)
                : isIncomeSplit
                  ? onEditIncome(expense.income)
                  : onEdit(expense)
            }
            aria-label={
              isBudget
                ? t('editBudgetEntryAria')
                : isIncomeSplit
                  ? t('editIncomeSplitAria')
                  : t('editCategoryExpenseAria', { category: tc(expense.category) })
            }
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        {((!isBudget && !isIncomeSplit) ||
          (isBudget && onDeleteBudgetEntry) ||
          (isIncomeSplit && onDeleteIncome)) && (
          <button
            type="button"
            onClick={() => setConfirmDeleteId(expense.id)}
            aria-label={
              isBudget
                ? t('deleteBudgetEntryAria')
                : isIncomeSplit
                  ? t('deleteIncomeSplitAria')
                  : t('deleteCategoryExpenseAria', { category: tc(expense.category) })
            }
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    );
  }

  function renderDaySummaryBadges(group) {
    return (
      <div className="tabular-nums flex flex-wrap items-center gap-2 text-xs">
        {group.budgetCount > 0 && (
          <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            {t('dayBudgetSummary')}: +
            {formatMoney(group.budgetAddedTotal, displayCurrency)}
          </span>
        )}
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
    const converted = getConvertedDisplayAmount(expense);
    const isConverted =
      expense.currency !== displayCurrency ||
      (isIncomeSplitEntry(expense) &&
        expense.saved_currency !== expense.budget_currency);
    const isBudget = isBudgetEntry(expense);
    const isIncomeSplit = isIncomeSplitEntry(expense);
    const isSavings = !isBudget && !isIncomeSplit && isSavingsEntry(expense);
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
              isBudget={isBudget}
              isIncomeSplit={isIncomeSplit}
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
                isBudget || isIncomeSplit
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : isSavings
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

        {(isBudget || isIncomeSplit || isSavings || expense.note) && (
          <div className="mt-2.5 space-y-1.5">
            {renderBudgetMeta(expense)}
            {renderIncomeSplitMeta(expense)}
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
        {!isBudget && !isIncomeSplit && !isSavings && !expense.note && (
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
    const converted = getConvertedDisplayAmount(expense);
    const isConverted =
      expense.currency !== displayCurrency ||
      (isIncomeSplitEntry(expense) &&
        expense.saved_currency !== expense.budget_currency);
    const isBudget = isBudgetEntry(expense);
    const isIncomeSplit = isIncomeSplitEntry(expense);
    const isSavings = !isBudget && !isIncomeSplit && isSavingsEntry(expense);
    const isWithdrawal = isSavings && expense.savings_type === 'withdrawal';

    return (
      <tr
        key={expense.id}
        className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/50"
      >
        <td className="whitespace-nowrap px-3.5 py-3.5 font-medium text-slate-700 lg:px-5 dark:text-slate-300">
          {formatExpenseDate(expense.expense_date, locale)}
        </td>
        <td className="min-w-[140px] max-w-[240px] px-3 py-3.5 lg:px-4">
          <CategoryBadge
            category={expense.category}
            customCategories={customCategories}
            isBudget={isBudget}
            isIncomeSplit={isIncomeSplit}
          />
          {renderBudgetMeta(expense)}
          {renderIncomeSplitMeta(expense)}
          {renderSavingsMeta(expense)}
        </td>
        <td className="max-w-xs px-3 py-3.5 text-slate-600 lg:px-4 dark:text-slate-300">
          <span className="line-clamp-2 break-words">
            {expense.note || (
              <span className="italic text-slate-400 dark:text-slate-500">
                {t('noNote')}
              </span>
            )}
          </span>
        </td>
        <td className="tabular-nums whitespace-nowrap px-3 py-3.5 text-right font-medium text-slate-600 lg:px-4 dark:text-slate-400">
          {formatDisplayAmount(expense, expense.amount, expense.currency, {
            preserveDecimals: true,
          })}
        </td>
        <td
          className={`tabular-nums whitespace-nowrap px-3 py-3.5 text-right font-bold lg:px-4 ${
            isBudget || isIncomeSplit
              ? 'text-emerald-700 dark:text-emerald-400'
              : isSavings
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
        <td className="whitespace-nowrap px-3.5 py-3.5 text-right lg:px-5">
          {renderActionButtons(expense)}
        </td>
      </tr>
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
                <th className="px-3.5 py-3.5 lg:px-5">{t('dateCol')}</th>
                <th className="px-3 py-3.5 lg:px-4">{t('categoryCol')}</th>
                <th className="px-3 py-3.5 lg:px-4">{t('noteCol')}</th>
                <th className="px-3 py-3.5 text-right lg:px-4">
                  {t('originalCol')}
                </th>
                <th className="px-3 py-3.5 text-right lg:px-4">
                  {t('inCurrencyCol', { currency: displayCurrency })}
                </th>
                <th className="px-3.5 py-3.5 text-right lg:px-5">
                  {t('actionsCol')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
              {viewMode === 'grouped'
                ? groupedDays.map((group) => (
                    <Fragment key={group.date}>
                      <tr className="bg-slate-50/90 dark:bg-slate-800/50">
                        <td colSpan={6} className="px-3.5 py-2 lg:px-5">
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
