import { useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronUp,
  Flag,
  History,
  Pencil,
  Plus,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { CURRENCY_LIST } from '../lib/constants.js';
import { formatMoney } from '../lib/currency.js';
import { generateUuid } from '../lib/offlineDb.js';
import {
  formatExpenseDate,
  sumBudgetEntriesInPeriod,
} from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { CustomSelect } from './CustomSelect.jsx';

export function BudgetBreakdownSection({
  budgetBreakdown,
  budgetConfig,
  budgetEntries = [],
  cycleHistory = [],
  displayCurrency,
  exchangeRates,
  savingBudget = false,
  onOpenBudgetModal,
  onOpenEndCycle,
  onDeleteHistoryCycle,
  onSaveBudgetChange,
  onSelectDay,
}) {
  const { t, tCurrency, locale } = useI18n();
  const [viewMode, setViewMode] = useState('day');
  const [showAllDays, setShowAllDays] = useState(false);
  const [selectedHistoryId, setSelectedHistoryId] = useState(null);

  // Inline day-table editor state
  const [editingDayDate, setEditingDayDate] = useState(null);
  const [editingEntryId, setEditingEntryId] = useState(null);
  const [draftAmount, setDraftAmount] = useState('');
  const [draftCurrency, setDraftCurrency] = useState(displayCurrency || 'USD');
  const [draftNote, setDraftNote] = useState('');
  const [inlineError, setInlineError] = useState('');

  const selectedHistoryEntry = selectedHistoryId
    ? cycleHistory.find((item) => item.id === selectedHistoryId) || null
    : null;
  const isViewingHistory = Boolean(selectedHistoryEntry);
  const displayedBreakdown = selectedHistoryEntry
    ? selectedHistoryEntry.breakdown
    : budgetBreakdown;

  const {
    period,
    periodType,
    isOpenEnded,
    isArchived = false,
    totalDays = 1,
    rangeLabel,
    entriesInPeriod = [],
    hasBudget,
    totalBudget,
    totalSpent,
    remaining,
    overAmount,
    percentUsed,
    isOverBudget,
    isNearLimit,
    daysRemaining,
    dailyAllowance,
    daysElapsed,
    avgDailySpend,
    estimatedDaysLeft,
    estimatedRunOutDate,
    weeks = [],
    days = [],
  } = displayedBreakdown;

  const periodBadgeLabel =
    periodType === 'weekly'
      ? t('periodWeekly')
      : periodType === 'ongoing'
        ? t('periodOngoing')
        : periodType === 'custom'
          ? t('periodCustom')
          : t('periodMonthly');

  const headerRangeLabel = isOpenEnded
    ? t('sinceDateBadge', {
        start: formatExpenseDate(period?.startDate, locale),
      })
    : rangeLabel;

  const compactDays =
    days.length > 14 && !showAllDays
      ? days.filter((d) => !d.isFuture || d.addedBudget > 0 || d.spent > 0)
      : days;
  const baseVisibleDays = compactDays.length > 0 ? compactDays : days.slice(0, 7);
  const visibleDays = [...baseVisibleDays].reverse();
  const canToggleDays =
    (days.length > 14 && visibleDays.length < days.length) || showAllDays;

  function openDayEditor(day, entryToEdit = null) {
    setInlineError('');
    if (editingDayDate === day.date && !entryToEdit && !editingEntryId) {
      setEditingDayDate(null);
      return;
    }
    setEditingDayDate(day.date);
    const targetEntry =
      entryToEdit || (day.entriesAdded?.length === 1 ? day.entriesAdded[0] : null);
    if (targetEntry) {
      setEditingEntryId(targetEntry.id);
      setDraftAmount(String(targetEntry.amount));
      setDraftCurrency(targetEntry.currency || displayCurrency || 'USD');
      setDraftNote(targetEntry.note || '');
    } else {
      setEditingEntryId(null);
      setDraftAmount('');
      setDraftCurrency(displayCurrency || 'USD');
      setDraftNote('');
    }
  }

  function closeDayEditor() {
    setEditingDayDate(null);
    setEditingEntryId(null);
    setDraftAmount('');
    setDraftNote('');
    setInlineError('');
  }

  function getMaterializedBaseEntries() {
    if (budgetEntries.length > 0) return budgetEntries;
    return entriesInPeriod.map((e, idx) => ({
      ...e,
      id:
        e.id === 'legacy-budget'
          ? generateUuid()
          : e.id || generateUuid(),
    }));
  }

  async function persistTableEntries(nextEntries, actionType, keepEditorOpen = false) {
    if (!onSaveBudgetChange) return;
    const activePeriod = budgetBreakdown?.period || period;
    const nextTotal = sumBudgetEntriesInPeriod(
      nextEntries,
      activePeriod.startDate,
      activePeriod.endDate,
      displayCurrency,
      exchangeRates,
      {
        cycleId: budgetConfig?.cycle_id || null,
        startedAt: budgetConfig?.started_at || null,
      }
    );
    await onSaveBudgetChange({
      spending_budget_config: budgetConfig,
      spending_budget_entries: nextEntries,
      monthly_spending_budget: Number(nextTotal.toFixed(4)),
      monthly_spending_budget_currency: displayCurrency,
      actionType,
      keepOpen: true,
    });
    if (!keepEditorOpen) {
      closeDayEditor();
    }
  }

  async function handleSaveInlineEntry(e, dayDate) {
    e.preventDefault();
    setInlineError('');
    const numericAmount = Number(draftAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setInlineError(t('topUpAmountError'));
      return;
    }

    const baseEntries = getMaterializedBaseEntries();
    let nextEntries;
    let actionType;

    if (editingEntryId) {
      const targetId =
        editingEntryId === 'legacy-budget' && baseEntries[0]?.id
          ? baseEntries[0].id
          : editingEntryId;
      nextEntries = baseEntries.map((item) =>
        item.id === targetId
          ? {
              ...item,
              amount: Number(numericAmount.toFixed(4)),
              currency: draftCurrency,
              note: draftNote.trim().slice(0, 200),
            }
          : item
      );
      actionType = 'updateEntry';
    } else {
      const targetCycleId = isViewingHistory
        ? !selectedHistoryEntry.isAutoDerived
          ? selectedHistoryEntry.id || null
          : null
        : budgetConfig?.cycle_id || null;
      const entryCreatedAt =
        isViewingHistory &&
        selectedHistoryEntry?.closedAt &&
        dayDate === selectedHistoryEntry.endDate
          ? selectedHistoryEntry.closedAt
          : new Date().toISOString();

      nextEntries = [
        ...baseEntries,
        {
          id: generateUuid(),
          amount: Number(numericAmount.toFixed(4)),
          currency: draftCurrency,
          entry_date: dayDate,
          note: draftNote.trim().slice(0, 200),
          created_at: entryCreatedAt,
          ...(targetCycleId ? { cycle_id: targetCycleId } : {}),
        },
      ];
      actionType = 'add';
    }

    try {
      await persistTableEntries(nextEntries, actionType, false);
    } catch (err) {
      setInlineError(err?.message || 'Failed to save budget entry.');
    }
  }

  async function handleDeleteInlineEntry(entryId) {
    setInlineError('');
    const baseEntries = getMaterializedBaseEntries();
    const targetId =
      entryId === 'legacy-budget' && baseEntries[0]?.id
        ? baseEntries[0].id
        : entryId;
    const nextEntries = baseEntries.filter((item) => item.id !== targetId);
    try {
      await persistTableEntries(nextEntries, 'deleteEntry', false);
    } catch (err) {
      setInlineError(err?.message || 'Failed to delete budget entry.');
    }
  }

  const canEndActiveCycle =
    !isViewingHistory &&
    hasBudget &&
    Boolean(onOpenEndCycle) &&
    (isOpenEnded || periodType === 'custom' || isOverBudget || remaining <= 0);
  const showUsedUpBanner =
    !isViewingHistory &&
    hasBudget &&
    (isOverBudget || remaining <= 0) &&
    Boolean(onOpenEndCycle);
  const hasHistory = cycleHistory.length > 0;
  const effectiveViewMode =
    viewMode === 'history' && !hasHistory ? 'day' : viewMode;
  const canEditTable = Boolean(onSaveBudgetChange);

  function renderPeriodBadge(type) {
    return type === 'weekly'
      ? t('periodWeekly')
      : type === 'ongoing'
        ? t('periodOngoing')
        : type === 'custom'
          ? t('periodCustom')
          : t('periodMonthly');
  }

  function renderHistoryList() {
    return (
      <div className="mt-2.5 divide-y divide-slate-100 rounded-xl border border-slate-200/80 dark:divide-slate-800 dark:border-slate-800">
        {cycleHistory.map((item) => {
          const b = item.breakdown;
          const over = b.isOverBudget;
          const statusLabel = over
            ? t('budgetOverBy', {
                amount: formatMoney(b.overAmount, displayCurrency),
              })
            : b.remaining === 0 && b.totalBudget > 0
              ? t('historyCycleExactLabel')
              : t('budgetLeft', {
                  amount: formatMoney(b.remaining, displayCurrency),
                });
          const reasonLabel =
            item.closedReason === 'used_up'
              ? t('historyReasonUsedUp')
              : item.closedReason === 'auto'
                ? t('historyReasonAuto')
                : t('historyReasonManual');

          return (
            <div
              key={item.id}
              className="flex flex-col gap-2 px-3.5 py-3 transition hover:bg-slate-50/70 first:rounded-t-xl last:rounded-b-xl sm:flex-row sm:items-center sm:justify-between dark:hover:bg-slate-800/40"
            >
              <button
                type="button"
                onClick={() => {
                  closeDayEditor();
                  setSelectedHistoryId(item.id);
                  setViewMode('day');
                  setShowAllDays(false);
                }}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {renderPeriodBadge(item.periodType)}
                  </span>
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {b.rangeLabel}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    • {t('daysCountLabel', { count: b.totalDays })}
                  </span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                      item.closedReason === 'used_up'
                        ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {reasonLabel}
                  </span>
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                  <span className="tabular-nums">
                    {t('budgetTotalLabel')}:{' '}
                    <strong className="font-semibold text-slate-800 dark:text-slate-200">
                      {formatMoney(b.totalBudget, displayCurrency)}
                    </strong>
                  </span>
                  <span className="tabular-nums">
                    {t('budgetSpentLabel')}:{' '}
                    <strong className="font-semibold text-slate-800 dark:text-slate-200">
                      {formatMoney(b.totalSpent, displayCurrency)}
                    </strong>{' '}
                    ({b.percentUsed.toFixed(0)}%)
                  </span>
                  {b.avgDailySpend > 0 && (
                    <span className="tabular-nums">
                      {t('avgPerDayLabel', {
                        amount: formatMoney(b.avgDailySpend, displayCurrency),
                      })}
                    </span>
                  )}
                </div>
              </button>

              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 sm:justify-end">
                <span
                  className={`tabular-nums rounded-lg px-2.5 py-1 text-xs font-bold ${
                    over
                      ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                      : b.remaining === 0 && b.totalBudget > 0
                        ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                        : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  }`}
                >
                  {statusLabel}
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      closeDayEditor();
                      setSelectedHistoryId(item.id);
                      setViewMode('day');
                      setShowAllDays(false);
                    }}
                    className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:h-8 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {t('viewHistoryCycleBtn')}
                  </button>

                  {!item.isAutoDerived && onDeleteHistoryCycle && (
                    <button
                      type="button"
                      disabled={savingBudget}
                      onClick={() => {
                        if (selectedHistoryId === item.id) {
                          closeDayEditor();
                          setSelectedHistoryId(null);
                        }
                        onDeleteHistoryCycle(item.id);
                      }}
                      aria-label={t('deleteHistoryCycleLabel', {
                        range: b.rangeLabel,
                      })}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 sm:h-8 sm:w-8 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <section
      aria-label={t('budgetBreakdownTitle')}
      className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div className="flex items-start gap-2.5">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              isViewingHistory
                ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
            }`}
          >
            {isViewingHistory ? (
              <History className="h-4.5 w-4.5" aria-hidden="true" />
            ) : (
              <CalendarRange className="h-4.5 w-4.5" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {t('budgetBreakdownTitle')}
            </h2>
            <span
              className={`mt-1 inline-block max-w-full break-words rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                isViewingHistory
                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {isViewingHistory
                ? `${t('pastCycleBadge')} • ${periodBadgeLabel} • ${headerRangeLabel}`
                : `${periodBadgeLabel} • ${headerRangeLabel}`}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          {isViewingHistory ? (
            <button
              type="button"
              onClick={() => {
                closeDayEditor();
                setSelectedHistoryId(null);
                setShowAllDays(false);
              }}
              className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white transition hover:bg-slate-800 sm:h-9 sm:w-auto dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('backToActiveCycleBtn')}</span>
            </button>
          ) : (
            <>
              {canEndActiveCycle && (
                <button
                  type="button"
                  onClick={onOpenEndCycle}
                  className="inline-flex h-10 flex-1 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 sm:h-9 sm:flex-initial dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300 dark:hover:bg-amber-950"
                >
                  <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('endCycleBtn')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenBudgetModal(hasBudget ? 'add' : 'set')}
                className="inline-flex h-10 flex-1 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white transition hover:bg-slate-800 sm:h-9 sm:flex-initial dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('addOrEditBudgetBtn')}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {!hasBudget && !isViewingHistory ? (
        <div className="mt-4 space-y-4">
          <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-4 text-center sm:flex-row sm:text-left dark:border-slate-700 dark:bg-slate-800/40">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {t('noPeriodBudgetHint')}
            </p>
            <button
              type="button"
              onClick={() => onOpenBudgetModal('set')}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('setMonthlyBudget')}</span>
            </button>
          </div>

          {hasHistory && (
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <History className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('pastCyclesTitle', { count: cycleHistory.length })}</span>
              </div>
              {renderHistoryList()}
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t('budgetTotalLabel')}
              </p>
              <p className="tabular-nums mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">
                {formatMoney(totalBudget, displayCurrency)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('budgetAdditionsCount', { count: entriesInPeriod.length })}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t('budgetSpentLabel')}
              </p>
              <p className="tabular-nums mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">
                {formatMoney(totalSpent, displayCurrency)}
              </p>
              <p className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                {percentUsed.toFixed(1)}%
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/40">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {isOverBudget
                  ? t('budgetOverBy', { amount: '' }).trim()
                  : t('budgetRemainingLabel')}
              </p>
              <p
                className={`tabular-nums mt-0.5 text-lg font-bold ${
                  isOverBudget
                    ? 'text-rose-600 dark:text-rose-400'
                    : isNearLimit
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {formatMoney(
                  isOverBudget ? overAmount : remaining,
                  displayCurrency
                )}
              </p>
              <p className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                {isArchived
                  ? t('archivedCycleMeta', {
                      days: totalDays,
                      avg: formatMoney(avgDailySpend, displayCurrency),
                    })
                  : isOpenEnded
                    ? isOverBudget
                      ? t('ongoingOverMeta', { days: daysElapsed })
                      : estimatedDaysLeft !== null
                        ? t('estimatedRunOutMeta', {
                            days: estimatedDaysLeft,
                            date: formatExpenseDate(estimatedRunOutDate, locale),
                            avg: formatMoney(avgDailySpend, displayCurrency),
                          })
                        : t('ongoingNoSpendMeta', { days: daysElapsed })
                    : !isOverBudget && daysRemaining > 0
                      ? t('dailyAllowanceMeta', {
                          amount: formatMoney(dailyAllowance, displayCurrency),
                          days: daysRemaining,
                        })
                      : rangeLabel}
              </p>
            </div>
          </div>

          {showUsedUpBanner && (
            <div className="mt-3 flex flex-col gap-2.5 rounded-xl border border-amber-200/90 bg-amber-50/80 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-amber-800/60 dark:bg-amber-950/35">
              <p className="text-xs font-medium text-amber-900 dark:text-amber-200">
                {isOverBudget
                  ? t('budgetUsedUpOverBanner', {
                      pct: percentUsed.toFixed(1),
                    })
                  : t('budgetUsedUpExactBanner')}
              </p>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenBudgetModal('add')}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100/70 sm:h-8 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200 dark:hover:bg-slate-800"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('budgetModeAdd')}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenEndCycle}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white transition hover:bg-slate-800 sm:h-8 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                >
                  <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('endCycleAndStartNewBtn')}</span>
                </button>
              </div>
            </div>
          )}

          <div className="mt-4 flex sm:justify-end">
            <div
              role="group"
              aria-label={t('budgetBreakdownTitle')}
              className={`grid w-full rounded-xl border border-slate-200 bg-slate-50 p-0.5 sm:inline-flex sm:w-auto dark:border-slate-700 dark:bg-slate-800 ${
                hasHistory ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              <button
                type="button"
                aria-pressed={effectiveViewMode === 'day'}
                onClick={() => setViewMode('day')}
                className={`inline-flex min-h-9 min-w-0 items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-center text-[11px] font-semibold leading-tight transition sm:h-8 sm:min-h-0 sm:gap-1.5 sm:px-2.5 sm:py-0 sm:text-xs ${
                  effectiveViewMode === 'day'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t('dayByDayLabel')}</span>
              </button>
              <button
                type="button"
                aria-pressed={effectiveViewMode === 'week'}
                onClick={() => setViewMode('week')}
                className={`inline-flex min-h-9 min-w-0 items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-center text-[11px] font-semibold leading-tight transition sm:h-8 sm:min-h-0 sm:gap-1.5 sm:px-2.5 sm:py-0 sm:text-xs ${
                  effectiveViewMode === 'week'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t('weekByWeekLabel')}</span>
              </button>
              {hasHistory && (
                <button
                  type="button"
                  aria-pressed={effectiveViewMode === 'history'}
                  onClick={() => setViewMode('history')}
                  className={`inline-flex min-h-9 min-w-0 items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-center text-[11px] font-semibold leading-tight transition sm:h-8 sm:min-h-0 sm:gap-1.5 sm:px-2.5 sm:py-0 sm:text-xs ${
                    effectiveViewMode === 'history'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t('pastCyclesTab', { count: cycleHistory.length })}</span>
                </button>
              )}
            </div>
          </div>

          {effectiveViewMode === 'history' ? (
            renderHistoryList()
          ) : effectiveViewMode === 'week' ? (
            <div
              role="list"
              className="mt-2.5 divide-y divide-slate-100 rounded-xl border border-slate-200/80 dark:divide-slate-800 dark:border-slate-800"
            >
              {weeks.map((week) => {
                const weekOver = week.remainingBalance < 0;
                const weekRemainingLabel = weekOver
                  ? t('budgetOverBy', {
                      amount: formatMoney(
                        Math.abs(week.remainingBalance),
                        displayCurrency
                      ),
                    })
                  : t('budgetLeft', {
                      amount: formatMoney(
                        week.remainingBalance,
                        displayCurrency
                      ),
                    });

                return (
                  <div
                    key={week.weekNumber}
                    role="listitem"
                    className={`px-3.5 py-3 first:rounded-t-xl last:rounded-b-xl ${
                      week.isCurrentWeek
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/20'
                        : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1.5">
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {t('weekNumberLabel', { num: week.weekNumber })}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {week.rangeLabel}
                        </span>
                        {week.isCurrentWeek && (
                          <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300">
                            {t('currentWeekBadge')}
                          </span>
                        )}
                        {week.addedBudget > 0 && (
                          <span className="tabular-nums rounded-md bg-cyan-50 px-2 py-0.5 text-[11px] font-semibold text-cyan-800 dark:bg-cyan-950/70 dark:text-cyan-300">
                            {t('budgetIncreasedBadge', {
                              amount: formatMoney(
                                week.addedBudget,
                                displayCurrency
                              ),
                            })}
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <span
                          className={`hidden tabular-nums text-xs font-bold sm:inline ${
                            weekOver
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {weekRemainingLabel}
                        </span>
                        {!isViewingHistory && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenBudgetModal('add', week.startDate, {
                                startDate: week.startDate,
                                endDate: week.endDate,
                              })
                            }
                            aria-label={t('addDayBudgetLabel', {
                              date: t('weekNumberLabel', { num: week.weekNumber }),
                            })}
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 sm:h-7 sm:text-[11px] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                          >
                            <Plus className="h-3 w-3" aria-hidden="true" />
                            <span>{t('editEntryBtn')}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2 sm:hidden">
                      <span
                        className={`tabular-nums text-xs font-bold ${
                          weekOver
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {weekRemainingLabel}
                      </span>
                      <span className="tabular-nums text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {t('budgetUsedPct', {
                          pct: week.percentUsed.toFixed(0),
                        })}
                      </span>
                    </div>

                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 sm:mt-2 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          weekOver
                            ? 'bg-rose-500'
                            : week.percentUsed >= 80
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                        }`}
                        style={{ width: `${week.clampedPercent}%` }}
                      />
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="tabular-nums">
                        {t('availableBudgetCol')}:{' '}
                        <strong className="font-semibold text-slate-700 dark:text-slate-200">
                          {formatMoney(week.availableBudget, displayCurrency)}
                        </strong>
                      </span>
                      <span className="tabular-nums">
                        {t('spentCol')}:{' '}
                        <strong className="font-semibold text-slate-700 dark:text-slate-200">
                          {week.spent > 0
                            ? `-${formatMoney(week.spent, displayCurrency)}`
                            : formatMoney(0, displayCurrency)}
                        </strong>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-2.5 space-y-2">
              <div className="overflow-hidden rounded-xl border border-slate-200/80 sm:overflow-x-auto dark:border-slate-800">
                <table className="block w-full text-left text-xs sm:table">
                  <thead className="hidden border-b border-slate-100 bg-slate-50/80 text-[10px] font-semibold uppercase tracking-wider text-slate-500 sm:table-header-group sm:text-[11px] dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                    <tr>
                      <th className="px-3 py-2">{t('dateCol')}</th>
                      <th className="px-3 py-2 text-right whitespace-nowrap">
                        {t('availableBudgetCol')}
                      </th>
                      <th className="px-3 py-2 text-right whitespace-nowrap">
                        {t('spentCol')}
                      </th>
                      <th className="px-3 py-2 text-right whitespace-nowrap">
                        {t('remainingCol')}
                      </th>
                      {canEditTable && (
                        <th className="px-3 py-2 text-right">
                          <span className="sr-only sm:not-sr-only">
                            {t('actionsCol')}
                          </span>
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="block divide-y divide-slate-100 sm:table-row-group dark:divide-slate-800">
                    {visibleDays.map((day) => {
                      const dayOver = day.remainingBalance < 0;
                      const isEditingDay = editingDayDate === day.date;
                      const hasEntries = day.entriesAdded.length > 0;

                      return (
                        <FragmentRowGroup
                          key={day.date}
                          day={day}
                          dayOver={dayOver}
                          hasEntries={hasEntries}
                          isEditingDay={isEditingDay}
                          editingEntryId={editingEntryId}
                          draftAmount={draftAmount}
                          draftCurrency={draftCurrency}
                          draftNote={draftNote}
                          inlineError={inlineError}
                          savingBudget={savingBudget}
                          displayCurrency={displayCurrency}
                          canEdit={canEditTable}
                          t={t}
                          tCurrency={tCurrency}
                          onOpenDayEditor={openDayEditor}
                          onCloseDayEditor={closeDayEditor}
                          onChangeAmount={setDraftAmount}
                          onChangeCurrency={setDraftCurrency}
                          onChangeNote={setDraftNote}
                          onSubmitEntry={(e) => handleSaveInlineEntry(e, day.date)}
                          onDeleteEntry={handleDeleteInlineEntry}
                          onSelectDay={onSelectDay}
                        />
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {canToggleDays && (
                <button
                  type="button"
                  onClick={() => setShowAllDays((prev) => !prev)}
                  className="inline-flex w-full items-center justify-center gap-1 rounded-xl py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  {showAllDays ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('showRecentPeriodDays')}</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('showAllPeriodDays', { count: days.length })}</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function FragmentRowGroup({
  day,
  dayOver,
  hasEntries,
  isEditingDay,
  editingEntryId,
  draftAmount,
  draftCurrency,
  draftNote,
  inlineError,
  savingBudget,
  displayCurrency,
  canEdit,
  t,
  tCurrency,
  onOpenDayEditor,
  onCloseDayEditor,
  onChangeAmount,
  onChangeCurrency,
  onChangeNote,
  onSubmitEntry,
  onDeleteEntry,
  onSelectDay,
}) {
  return (
    <>
      <tr
        onClick={
          onSelectDay
            ? (e) => {
                if (e.target.closest('button, a, input, select')) return;
                onSelectDay(day.date);
              }
            : undefined
        }
        className={`grid grid-cols-3 items-center gap-x-2 gap-y-2 px-3 py-2.5 sm:table-row sm:px-0 sm:py-0 ${
          day.isToday
            ? 'bg-emerald-50/50 dark:bg-emerald-950/25'
            : day.isFuture
              ? 'opacity-65'
              : ''
        } ${
          onSelectDay
            ? day.isToday
              ? 'cursor-pointer transition-colors hover:bg-emerald-50/80 dark:hover:bg-emerald-950/40'
              : 'cursor-pointer transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/40'
            : ''
        }`}
      >
        <td
          className={`order-1 flex flex-wrap items-center gap-1.5 sm:order-none sm:table-cell sm:px-3 sm:py-2 ${
            canEdit ? 'col-span-2' : 'col-span-3'
          }`}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {onSelectDay ? (
              <button
                type="button"
                onClick={() => onSelectDay(day.date)}
                aria-label={t('viewDayExpensesLabel', { date: day.shortLabel })}
                title={t('viewDayExpensesLabel', { date: day.shortLabel })}
                className="-mx-1.5 inline-flex min-h-8 cursor-pointer items-center rounded-md px-1.5 py-1 text-left whitespace-nowrap font-semibold text-slate-800 underline-offset-2 transition hover:text-emerald-700 hover:underline sm:-mx-1 sm:min-h-0 sm:px-1 sm:py-0.5 dark:text-slate-200 dark:hover:text-emerald-400"
              >
                {day.shortLabel}
              </button>
            ) : (
              <span className="whitespace-nowrap font-semibold text-slate-800 dark:text-slate-200">
                {day.shortLabel}
              </span>
            )}
            {day.isToday && (
              <span className="whitespace-nowrap rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300">
                {t('todayBadge')}
              </span>
            )}
            {day.addedBudget > 0 && (
              <span className="tabular-nums whitespace-nowrap rounded bg-cyan-50 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-800 dark:bg-cyan-950/70 dark:text-cyan-300">
                {t('budgetIncreasedBadge', {
                  amount: formatMoney(day.addedBudget, displayCurrency),
                })}
              </span>
            )}
          </div>
        </td>
        <td className="tabular-nums order-3 col-span-1 min-w-0 text-[11px] font-medium text-slate-700 sm:order-none sm:table-cell sm:px-3 sm:py-2 sm:text-right sm:text-xs sm:whitespace-nowrap dark:text-slate-300">
          <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-400 sm:hidden dark:text-slate-500">
            {t('availableBudgetCol')}
          </span>
          {formatMoney(day.availableBudget, displayCurrency)}
        </td>
        <td className="tabular-nums order-4 col-span-1 min-w-0 text-center text-[11px] text-slate-600 sm:order-none sm:table-cell sm:px-3 sm:py-2 sm:text-right sm:text-xs sm:whitespace-nowrap dark:text-slate-300">
          <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-400 sm:hidden dark:text-slate-500">
            {t('spentCol')}
          </span>
          {day.spent > 0 ? `-${formatMoney(day.spent, displayCurrency)}` : '—'}
        </td>
        <td
          className={`tabular-nums order-5 col-span-1 min-w-0 text-right text-[11px] font-bold sm:order-none sm:table-cell sm:px-3 sm:py-2 sm:text-xs sm:whitespace-nowrap ${
            dayOver
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-emerald-700 dark:text-emerald-400'
          }`}
        >
          <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wider text-slate-400 sm:hidden dark:text-slate-500">
            {t('remainingCol')}
          </span>
          {formatMoney(day.remainingBalance, displayCurrency)}
        </td>
        {canEdit && (
          <td className="order-2 col-span-1 flex items-center justify-end sm:order-none sm:table-cell sm:px-3 sm:py-2 sm:text-right">
            <button
              type="button"
              onClick={() => onOpenDayEditor(day)}
              aria-expanded={isEditingDay}
              aria-label={
                hasEntries
                  ? t('editDayBudgetLabel', { date: day.shortLabel })
                  : t('addDayBudgetLabel', { date: day.shortLabel })
              }
              title={
                hasEntries
                  ? t('editDayBudgetLabel', { date: day.shortLabel })
                  : t('addDayBudgetLabel', { date: day.shortLabel })
              }
              className={`inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition sm:h-7 sm:min-w-7 ${
                isEditingDay
                  ? 'bg-slate-900 text-white dark:bg-emerald-500 dark:text-slate-950'
                  : hasEntries
                    ? 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                    : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {hasEntries ? (
                <>
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                  <span className="hidden sm:inline">{t('editEntryBtn')}</span>
                </>
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </td>
        )}
      </tr>

      {isEditingDay && (
        <tr className="block bg-slate-50/95 sm:table-row dark:bg-slate-800/60">
          <td colSpan={canEdit ? 5 : 4} className="block px-3 py-3 sm:table-cell">
            <div className="space-y-2.5">
              {day.entriesAdded.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {day.entriesAdded.map((entry) => {
                    const active = editingEntryId === entry.id;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => onOpenDayEditor(day, entry)}
                        className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                          active
                            ? 'bg-slate-900 text-white dark:bg-emerald-500 dark:text-slate-950'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        +{formatMoney(entry.amount, entry.currency, {
                          preserveDecimals: true,
                        })}
                        {entry.note ? ` (${entry.note})` : ''}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => onOpenDayEditor(day, { id: '', amount: '', currency: displayCurrency, note: '' })}
                    className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-white dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-900 dark:hover:text-slate-100"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    <span>{t('addBudgetForDayTitle', { date: day.shortLabel })}</span>
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {editingEntryId
                    ? t('editBudgetEntryTitle')
                    : t('addBudgetForDayTitle', { date: day.shortLabel })}
                </p>
                {editingEntryId && day.entriesAdded.length === 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenDayEditor(day, {
                        id: '',
                        amount: '',
                        currency: displayCurrency,
                        note: '',
                      })
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    <span>{t('addBudgetForDayTitle', { date: day.shortLabel })}</span>
                  </button>
                )}
              </div>

              {inlineError && (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
                >
                  {inlineError}
                </p>
              )}

              <form
                onSubmit={onSubmitEntry}
                className="grid grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap"
              >
                <div className="col-span-1 min-w-0 sm:min-w-[120px] sm:flex-1">
                  <label
                    htmlFor={`inline-budget-amount-${day.date}`}
                    className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    {t('amountLabel')}
                  </label>
                  <input
                    id={`inline-budget-amount-${day.date}`}
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    autoFocus
                    value={draftAmount}
                    onChange={(e) => onChangeAmount(e.target.value)}
                    placeholder={t('topUpAmountPlaceholder')}
                    className="tabular-nums h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-base font-semibold text-slate-900 focus:border-slate-900 focus:outline-none sm:h-9 sm:text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-emerald-500"
                  />
                </div>

                <div className="col-span-1 sm:w-24">
                  <label
                    htmlFor={`inline-budget-currency-${day.date}`}
                    className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    {t('currencyLabel')}
                  </label>
                  <CustomSelect
                    id={`inline-budget-currency-${day.date}`}
                    value={draftCurrency}
                    onChange={onChangeCurrency}
                    variant="field"
                    size="sm"
                    align="right"
                    minMenuWidth={168}
                    className="w-full"
                    options={CURRENCY_LIST.map((item) => ({
                      value: item.code,
                      triggerLabel: item.code,
                      label: item.code,
                      description: tCurrency(item.code, item.name),
                    }))}
                  />
                </div>

                <div className="col-span-2 min-w-0 sm:min-w-[140px] sm:flex-[1.4]">
                  <label
                    htmlFor={`inline-budget-note-${day.date}`}
                    className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    {t('budgetNoteLabel')}
                  </label>
                  <input
                    id={`inline-budget-note-${day.date}`}
                    type="text"
                    maxLength={200}
                    value={draftNote}
                    onChange={(e) => onChangeNote(e.target.value)}
                    placeholder={t('budgetNotePlaceholder')}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none sm:h-9 sm:text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-emerald-500"
                  />
                </div>

                <div className="col-span-2 flex items-center justify-end gap-1.5 sm:col-span-1">
                  <button
                    type="submit"
                    disabled={savingBudget}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 sm:h-9 sm:flex-initial dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('saveEntryBtn')}</span>
                  </button>

                  {editingEntryId && (
                    <button
                      type="button"
                      disabled={savingBudget}
                      onClick={() => onDeleteEntry(editingEntryId)}
                      aria-label={t('deleteBudgetEntryLabel', {
                        note: draftNote || day.shortLabel,
                      })}
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 transition hover:bg-rose-100 disabled:opacity-50 sm:h-9 sm:w-9 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200 dark:hover:bg-rose-900/60"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={savingBudget}
                    onClick={onCloseDayEditor}
                    aria-label={t('cancel')}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-100 sm:h-9 sm:w-9 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </form>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
