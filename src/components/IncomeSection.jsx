import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  Banknote,
  Check,
  ChevronDown,
  ChevronUp,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { convertAmount, formatMoney } from '../lib/currency.js';
import { formatExpenseDate } from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { Tooltip } from './Tooltip.jsx';

const COMPACT_INCOME_LIMIT = 3;

export function IncomeSection({
  incomes = [],
  incomeStats,
  savingsGoals = [],
  displayCurrency,
  exchangeRates,
  onOpenRecordIncome,
  onEditIncome,
  onDeleteIncome,
  deletingIncomeId,
}) {
  const { t, locale } = useI18n();
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [showAll, setShowAll] = useState(false);

  const goalNamesById = useMemo(
    () => new Map(savingsGoals.map((g) => [g.id, g.name])),
    [savingsGoals]
  );

  const visibleIncomes = showAll
    ? incomes
    : incomes.slice(0, COMPACT_INCOME_LIMIT);
  const hasMore = incomes.length > COMPACT_INCOME_LIMIT;

  return (
    <section
      aria-label={t('incomeSectionTitle')}
      className="treasury-card rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div className="flex items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
            <Banknote className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t('incomeSectionTitle')}
              </h2>
              {incomes.length > 0 && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {t('incomeHistoryCount', { count: incomes.length })}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {t('incomeSectionSubtitle')}
            </p>
          </div>
        </div>

        <Tooltip content={t('tipRecordIncome')}>
          <button
            type="button"
            onClick={onOpenRecordIncome}
            className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white transition hover:bg-emerald-700 sm:h-9 sm:w-auto dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('recordIncome')}</span>
          </button>
        </Tooltip>
      </div>

      {incomes.length === 0 ? (
        <div className="mt-4 flex flex-col items-center justify-between gap-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-4 text-center sm:flex-row sm:text-left dark:border-slate-700 dark:bg-slate-800/40">
          <div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              {t('noIncomeYet')}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {t('noIncomeYetHint')}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenRecordIncome}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950"
          >
            <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('recordIncome')}</span>
          </button>
        </div>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            <div className="min-w-0 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
              <p className="text-[10px] font-semibold uppercase leading-tight tracking-wider text-slate-500 sm:text-[11px] dark:text-slate-400">
                {t('incomeThisMonthLabel')}
              </p>
              <p className="tabular-nums mt-0.5 break-words text-sm font-bold text-emerald-700 min-[380px]:text-base sm:text-lg dark:text-emerald-400">
                {formatMoney(incomeStats.thisMonthReceived, displayCurrency)}
              </p>
            </div>

            <div className="min-w-0 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
              <p className="text-[10px] font-semibold uppercase leading-tight tracking-wider text-slate-500 sm:text-[11px] dark:text-slate-400">
                {t('incomeAllTimeLabel')}
              </p>
              <p className="tabular-nums mt-0.5 break-words text-sm font-bold text-slate-900 min-[380px]:text-base sm:text-lg dark:text-slate-100">
                {formatMoney(incomeStats.allTimeReceived, displayCurrency)}
              </p>
            </div>

            <div className="min-w-0 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
              <p className="text-[10px] font-semibold uppercase leading-tight tracking-wider text-slate-500 sm:text-[11px] dark:text-slate-400">
                {t('incomeSavedSplitLabel')}
              </p>
              <p className="tabular-nums mt-0.5 break-words text-sm font-bold text-cyan-700 min-[380px]:text-base sm:text-lg dark:text-cyan-300">
                {formatMoney(incomeStats.thisMonthSavedSplit, displayCurrency)}
              </p>
            </div>

            <div className="min-w-0 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
              <p className="text-[10px] font-semibold uppercase leading-tight tracking-wider text-slate-500 sm:text-[11px] dark:text-slate-400">
                {t('incomeBudgetSplitLabel')}
              </p>
              <p className="tabular-nums mt-0.5 break-words text-sm font-bold text-slate-900 min-[380px]:text-base sm:text-lg dark:text-slate-100">
                {formatMoney(
                  incomeStats.thisMonthSpendingSplit,
                  displayCurrency
                )}
              </p>
            </div>
          </div>

          <div className="mt-3.5 divide-y divide-slate-100 rounded-xl border border-slate-200/80 dark:divide-slate-800 dark:border-slate-800">
            {visibleIncomes.map((inc) => {
              const isConverted = inc.currency !== displayCurrency;
              const convertedTotal = convertAmount(
                inc.amount,
                inc.currency,
                displayCurrency,
                exchangeRates
              );
              const savedAmt = Number(inc.saved_amount || 0);
              const spendingAmt = Number(inc.spending_amount || 0);
              const unallocatedAmt = Math.max(
                0,
                Number(inc.amount) - savedAmt - spendingAmt
              );
              const goalName = inc.savings_goal_id
                ? goalNamesById.get(inc.savings_goal_id)
                : null;
              const isConfirming = confirmDeleteId === inc.id;
              const isDeleting = deletingIncomeId === inc.id;

              return (
                <article
                  key={inc.id}
                  className="flex flex-col gap-2.5 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <ArrowDownLeft className="h-3 w-3" aria-hidden="true" />
                        <span>{inc.source}</span>
                      </span>
                      <time
                        dateTime={inc.income_date}
                        className="text-xs font-medium text-slate-500 dark:text-slate-400"
                      >
                        {formatExpenseDate(inc.income_date, locale)}
                      </time>
                    </div>

                    {inc.note && (
                      <p className="break-words text-xs text-slate-600 dark:text-slate-300">
                        {inc.note}
                      </p>
                    )}

                    {(savedAmt > 0 || spendingAmt > 0 || unallocatedAmt > 0.0001) && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {savedAmt > 0 && (
                          <span className="tabular-nums inline-flex items-center rounded-md bg-cyan-50 px-2 py-0.5 text-[11px] font-semibold text-cyan-800 ring-1 ring-cyan-200/70 dark:bg-cyan-950/60 dark:text-cyan-300 dark:ring-cyan-800/60">
                            {t('incomeBadgeSaved', {
                              amount: formatMoney(savedAmt, inc.currency, {
                                preserveDecimals: true,
                              }),
                            })}
                            {goalName ? ` → ${goalName}` : ''}
                          </span>
                        )}
                        {spendingAmt > 0 && (
                          <span className="tabular-nums inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/60">
                            {t('incomeBadgeBudget', {
                              amount: formatMoney(spendingAmt, inc.currency, {
                                preserveDecimals: true,
                              }),
                            })}
                          </span>
                        )}
                        {unallocatedAmt > 0.0001 && (
                          <span className="tabular-nums inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {t('incomeBadgeUnallocated', {
                              amount: formatMoney(
                                unallocatedAmt,
                                inc.currency,
                                { preserveDecimals: true }
                              ),
                            })}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <div className="text-left sm:text-right">
                      <p className="tabular-nums text-sm font-bold text-emerald-700 sm:text-base dark:text-emerald-400">
                        +
                        {isConverted
                          ? formatMoney(convertedTotal, displayCurrency)
                          : formatMoney(inc.amount, inc.currency, {
                              preserveDecimals: true,
                            })}
                      </p>
                      {isConverted && (
                        <p className="tabular-nums text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {t('origPrefix')}{' '}
                          {formatMoney(inc.amount, inc.currency, {
                            preserveDecimals: true,
                          })}
                        </p>
                      )}
                    </div>

                    {isConfirming ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={async () => {
                            await onDeleteIncome(inc);
                            setConfirmDeleteId(null);
                          }}
                          aria-label={t('confirmDeleteIncomeAria', { source: inc.source })}
                          className="inline-flex h-9 items-center gap-1 rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50 sm:h-8 sm:px-2"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t('deleteBtn')}</span>
                        </button>
                        <Tooltip content={t('cancelDeleteAria')}>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteId(null)}
                            aria-label={t('cancelDeleteAria')}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 sm:h-8 sm:w-8 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </Tooltip>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1">
                        <Tooltip content={t('editIncomeAria', { source: inc.source })}>
                          <button
                            type="button"
                            onClick={() => onEditIncome(inc)}
                            aria-label={t('editIncomeAria', { source: inc.source })}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 sm:h-8 sm:w-8 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </Tooltip>
                        <Tooltip content={t('deleteIncomeAria', { source: inc.source })}>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(inc.id)}
                            aria-label={t('deleteIncomeAria', { source: inc.source })}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 sm:h-8 sm:w-8 dark:text-slate-400 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </Tooltip>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {hasMore && (
            <div className="mt-2.5 flex justify-center">
              <button
                type="button"
                onClick={() => setShowAll((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                {showAll ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('showFewerDays')}</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('showAllEntries', { count: incomes.length })}</span>
                  </>
                )}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
