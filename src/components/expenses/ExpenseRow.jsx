import { Check, Pencil, Trash2, X } from 'lucide-react';
import { convertAmount, formatMoney } from '../../lib/currency.js';
import {
  formatExpenseDate,
  isBudgetEntry,
  isIncomeSplitEntry,
  isSavingsEntry,
} from '../../lib/expenses.js';
import { useI18n } from '../../lib/I18nContext.jsx';
import { CategoryBadge, CategoryIconBox } from '../CategoryIcon.jsx';
import { Tooltip } from '../Tooltip.jsx';

function formatDisplayAmount(
  expense,
  value,
  currency,
  { preserveDecimals = false } = {}
) {
  const isNegativeBudget = isBudgetEntry(expense) && Number(value) < 0;
  const formatted = formatMoney(
    isNegativeBudget ? Math.abs(Number(value)) : value,
    currency,
    { preserveDecimals }
  );
  if (isNegativeBudget) {
    return `-${formatted}`;
  }
  if (isBudgetEntry(expense) || isIncomeSplitEntry(expense)) {
    return `+${formatted}`;
  }
  if (!isSavingsEntry(expense)) return formatted;
  return expense.savings_type === 'withdrawal'
    ? `-${formatted}`
    : `+${formatted}`;
}

function getConvertedDisplayAmount(expense, displayCurrency, exchangeRates) {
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

function deriveRowDisplay(expense, displayCurrency, exchangeRates) {
  const converted = getConvertedDisplayAmount(
    expense,
    displayCurrency,
    exchangeRates
  );
  const isConverted =
    expense.currency !== displayCurrency ||
    (isIncomeSplitEntry(expense) &&
      expense.saved_currency !== expense.budget_currency);
  const isBudget = isBudgetEntry(expense);
  const isIncomeSplit = isIncomeSplitEntry(expense);
  const isSavings = !isBudget && !isIncomeSplit && isSavingsEntry(expense);
  const isWithdrawal = isSavings && expense.savings_type === 'withdrawal';

  const isNegativeBudget = isBudget && Number(expense.amount) < 0;

  const amountColorClass = isBudget
    ? isNegativeBudget
      ? 'text-amber-700 dark:text-amber-400'
      : 'text-emerald-700 dark:text-emerald-400'
    : isIncomeSplit
      ? 'text-emerald-700 dark:text-emerald-400'
      : isSavings
        ? isWithdrawal
          ? 'text-amber-700 dark:text-amber-400'
          : 'text-emerald-700 dark:text-emerald-400'
        : 'text-slate-900 dark:text-slate-100';

  const primaryAmountText = isConverted
    ? formatDisplayAmount(expense, converted, displayCurrency)
    : formatDisplayAmount(expense, expense.amount, expense.currency, {
        preserveDecimals: true,
      });

  const originalAmountText = formatDisplayAmount(
    expense,
    expense.amount,
    expense.currency,
    { preserveDecimals: true }
  );

  return {
    isConverted,
    isBudget,
    isIncomeSplit,
    isSavings,
    amountColorClass,
    primaryAmountText,
    originalAmountText,
  };
}

function BudgetMeta({ expense, t }) {
  if (!isBudgetEntry(expense)) return null;
  const isDeduction = Number(expense.amount) < 0;
  const sourceBadge =
    expense.budget_source === 'income'
      ? {
          label: t('fromIncomeBadge'),
          cls: 'bg-cyan-50 text-cyan-800 ring-1 ring-cyan-200/70 dark:bg-cyan-950/60 dark:text-cyan-300 dark:ring-cyan-800/60',
        }
      : expense.budget_source === 'savings'
        ? {
            label: isDeduction ? t('tabSavings') : t('fromSavingsBadge'),
            cls: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/70 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/60',
          }
        : null;

  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
          isDeduction
            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
        }`}
      >
        {isDeduction ? t('budgetDeductedBadge') : t('budgetTopUpBadge')}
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

function IncomeSplitMeta({ expense, goalNamesById, t }) {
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

function SavingsMeta({ expense, goalNamesById, linkedIncome, t }) {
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
      {!isWithdrawal && linkedIncome && (
        <span
          title={`${t('fromIncomeBadge')} · ${linkedIncome.source}`}
          className="inline-flex max-w-full items-center rounded-md bg-cyan-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-cyan-800 ring-1 ring-cyan-200/70 dark:bg-cyan-950/60 dark:text-cyan-300 dark:ring-cyan-800/60"
        >
          <span className="truncate">
            {t('fromIncomeBadge')} · {linkedIncome.source}
          </span>
        </span>
      )}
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
      {Number(expense.deducted_budget_amount) > 0 && (
        <span className="tabular-nums inline-flex items-center rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200/70 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/60">
          {t('deductedBudgetBadge', {
            amount: formatMoney(
              expense.deducted_budget_amount,
              expense.deducted_budget_currency || expense.currency,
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

function ExpenseMetaBadges({ expense, goalNamesById, linkedIncome, t }) {
  return (
    <>
      <BudgetMeta expense={expense} t={t} />
      <IncomeSplitMeta expense={expense} goalNamesById={goalNamesById} t={t} />
      <SavingsMeta
        expense={expense}
        goalNamesById={goalNamesById}
        linkedIncome={linkedIncome}
        t={t}
      />
    </>
  );
}

function ExpenseActionButtons({
  expense,
  confirmDeleteId,
  onSetConfirmDeleteId,
  deletingId,
  deletingBudgetId,
  deletingIncomeId,
  onEdit,
  onDelete,
  onEditBudgetEntry,
  onDeleteBudgetEntry,
  onEditIncome,
  onDeleteIncome,
}) {
  const { t, tc } = useI18n();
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
            onSetConfirmDeleteId(null);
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
        <Tooltip content={t('cancelDeleteAria')}>
          <button
            type="button"
            disabled={isDeleting}
            onClick={() => onSetConfirmDeleteId(null)}
            aria-label={t('cancelDeleteAria')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </Tooltip>
      </div>
    );
  }

  const editLabel = isBudget
    ? t('editBudgetEntryAria')
    : isIncomeSplit
      ? t('editIncomeSplitAria')
      : t('editCategoryExpenseAria', { category: tc(expense.category) });
  const deleteLabel = isBudget
    ? t('deleteBudgetEntryAria')
    : isIncomeSplit
      ? t('deleteIncomeSplitAria')
      : t('deleteCategoryExpenseAria', {
          category: tc(expense.category),
        });

  return (
    <div className="inline-flex items-center gap-1">
      {((!isBudget && !isIncomeSplit) ||
        (isBudget && onEditBudgetEntry) ||
        (isIncomeSplit && onEditIncome)) && (
        <Tooltip content={editLabel}>
          <button
            type="button"
            onClick={() =>
              isBudget
                ? onEditBudgetEntry(expense)
                : isIncomeSplit
                  ? onEditIncome(expense.income)
                  : onEdit(expense)
            }
            aria-label={editLabel}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </button>
        </Tooltip>
      )}
      {((!isBudget && !isIncomeSplit) ||
        (isBudget && onDeleteBudgetEntry) ||
        (isIncomeSplit && onDeleteIncome)) && (
        <Tooltip content={deleteLabel}>
          <button
            type="button"
            onClick={() => onSetConfirmDeleteId(expense.id)}
            aria-label={deleteLabel}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </Tooltip>
      )}
    </div>
  );
}

/**
 * Mobile card representation of an expense, budget top-up, savings entry, or income split row.
 * Styled to match the flat 4px paper-ledger aesthetic while avoiding horizontal overflow on phones.
 */
export function ExpenseMobileCard({
  expense,
  customCategories,
  goalNamesById,
  linkedIncome = null,
  displayCurrency,
  exchangeRates,
  actionProps,
}) {
  const { t, tc, locale } = useI18n();
  const {
    isConverted,
    isBudget,
    isIncomeSplit,
    isSavings,
    amountColorClass,
    primaryAmountText,
    originalAmountText,
  } = deriveRowDisplay(expense, displayCurrency, exchangeRates);

  return (
    <article className="rounded-[4px] border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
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
              className="block font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400"
            >
              {formatExpenseDate(expense.expense_date, locale)}
            </time>
          </div>
        </div>

        <div className="shrink-0 text-right">
          <p className={`tabular-nums text-sm font-semibold sm:text-base ${amountColorClass}`}>
            {primaryAmountText}
          </p>
          {isConverted && (
            <p className="tabular-nums mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {t('origPrefix')} {originalAmountText}
            </p>
          )}
        </div>
      </div>

      {(isBudget || isIncomeSplit || isSavings || expense.note) && (
        <div className="mt-2.5 space-y-1.5">
          <ExpenseMetaBadges
            expense={expense}
            goalNamesById={goalNamesById}
            linkedIncome={linkedIncome}
            t={t}
          />
          <p className="break-words text-xs text-slate-700 sm:text-sm dark:text-slate-300">
            {expense.note || (
              <span className="italic text-slate-400 dark:text-slate-500">
                {t('noNote')}
              </span>
            )}
          </p>
        </div>
      )}
      {!isBudget && !isIncomeSplit && !isSavings && !expense.note && (
        <p className="mt-2 text-xs italic text-slate-400 sm:text-sm dark:text-slate-500">
          {t('noNote')}
        </p>
      )}

      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 dark:border-slate-800">
        <span className="rounded-[4px] border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
          {t('savedInCurrency', { currency: expense.currency })}
        </span>
        <ExpenseActionButtons expense={expense} {...actionProps} />
      </div>
    </article>
  );
}

/**
 * Desktop table row representation of an expense, budget top-up, savings entry, or income split row.
 */
export function ExpenseDesktopRow({
  expense,
  customCategories,
  goalNamesById,
  linkedIncome = null,
  displayCurrency,
  exchangeRates,
  actionProps,
}) {
  const { t, locale } = useI18n();
  const {
    isBudget,
    isIncomeSplit,
    amountColorClass,
    primaryAmountText,
    originalAmountText,
  } = deriveRowDisplay(expense, displayCurrency, exchangeRates);

  return (
    <tr className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50">
      <td className="whitespace-nowrap px-3.5 py-3 font-mono text-xs font-medium text-slate-700 lg:px-5 dark:text-slate-300">
        {formatExpenseDate(expense.expense_date, locale)}
      </td>
      <td className="min-w-[140px] max-w-[240px] px-3 py-3 lg:px-4">
        <CategoryBadge
          category={expense.category}
          customCategories={customCategories}
          isBudget={isBudget}
          isIncomeSplit={isIncomeSplit}
        />
        <ExpenseMetaBadges
          expense={expense}
          goalNamesById={goalNamesById}
          linkedIncome={linkedIncome}
          t={t}
        />
      </td>
      <td className="max-w-xs px-3 py-3 text-slate-700 lg:px-4 dark:text-slate-300">
        <span className="line-clamp-2 break-words">
          {expense.note || (
            <span className="italic text-slate-400 dark:text-slate-500">
              {t('noNote')}
            </span>
          )}
        </span>
      </td>
      <td className="tabular-nums whitespace-nowrap px-3 py-3 text-right text-xs font-medium text-slate-500 lg:px-4 dark:text-slate-400">
        {originalAmountText}
      </td>
      <td
        className={`tabular-nums whitespace-nowrap px-3 py-3 text-right font-semibold lg:px-4 ${amountColorClass}`}
      >
        {primaryAmountText}
      </td>
      <td className="whitespace-nowrap px-3.5 py-3 text-right lg:px-5">
        <ExpenseActionButtons expense={expense} {...actionProps} />
      </td>
    </tr>
  );
}
