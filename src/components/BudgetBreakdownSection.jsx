import { useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  CalendarRange,
  Flag,
  History,
  Plus,
  TrendingUp,
} from 'lucide-react';
import { generateUuid } from '../lib/offlineDb.js';
import {
  formatExpenseDate,
  sumBudgetEntriesInPeriod,
} from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { BudgetDayTable } from './BudgetDayTable.jsx';
import {
  BudgetHistoryList,
  getPeriodBadgeLabel,
} from './BudgetHistoryList.jsx';
import { BudgetSummaryStrip } from './BudgetSummaryStrip.jsx';
import { BudgetWeekList } from './BudgetWeekList.jsx';
import { Tooltip } from './Tooltip.jsx';

/**
 * Interactive budget breakdown card with day, week, and past-cycle history views
 * plus inline day-level budget editing.
 */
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
  advancedBudgetEnabled = true,
}) {
  const { t, locale } = useI18n();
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
  const [historyError, setHistoryError] = useState('');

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
    rangeLabel,
    entriesInPeriod = [],
    hasBudget,
    remaining,
    percentUsed,
    isOverBudget,
    weeks = [],
    days = [],
  } = displayedBreakdown;

  const periodBadgeLabel = getPeriodBadgeLabel(periodType, t);
  const headerRangeLabel = isOpenEnded
    ? t('sinceDateBadge', {
        start: formatExpenseDate(period?.startDate, locale),
      })
    : rangeLabel;

  const compactDays =
    days.length > 14 && !showAllDays
      ? days.filter((d) => !d.isFuture || d.addedBudget !== 0 || d.spent > 0)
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
    return entriesInPeriod.map((e) => ({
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
    const isEditingSavingsDeduction =
      Boolean(editingEntryId) &&
      String(editingEntryId).startsWith('budget-sav-') &&
      numericAmount < 0;
    if (
      !Number.isFinite(numericAmount) ||
      (numericAmount <= 0 && !isEditingSavingsDeduction)
    ) {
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
      setInlineError(err?.message || t('errSaveBudgetEntry'));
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
      setInlineError(err?.message || t('errDeleteBudgetEntry'));
    }
  }

  function handleSelectHistoryCycle(cycleId) {
    closeDayEditor();
    setHistoryError('');
    setSelectedHistoryId(cycleId);
    setViewMode('day');
    setShowAllDays(false);
  }

  async function handleDeleteCycle(cycleId) {
    setHistoryError('');
    try {
      await onDeleteHistoryCycle?.(cycleId);
      if (selectedHistoryId === cycleId) {
        closeDayEditor();
        setSelectedHistoryId(null);
      }
    } catch (err) {
      setHistoryError(err?.message || t('errDeleteBudgetEntry'));
    }
  }

  const allowCycleControls =
    advancedBudgetEnabled || periodType !== 'monthly';
  const canEndActiveCycle =
    allowCycleControls &&
    !isViewingHistory &&
    hasBudget &&
    Boolean(onOpenEndCycle) &&
    (isOpenEnded || periodType === 'custom' || isOverBudget || remaining <= 0);
  const showUsedUpBanner =
    allowCycleControls &&
    !isViewingHistory &&
    hasBudget &&
    (isOverBudget || remaining <= 0) &&
    Boolean(onOpenEndCycle);
  const hasHistory = cycleHistory.length > 0;
  const effectiveViewMode =
    viewMode === 'history' && !hasHistory ? 'day' : viewMode;
  const canEditTable = Boolean(onSaveBudgetChange);

  return (
    <section
      aria-label={t('budgetBreakdownTitle')}
      className="rounded-[4px] border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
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
              className={`mt-1 inline-block max-w-full break-words rounded-[4px] px-2 py-0.5 text-[11px] font-semibold ${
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
            <Tooltip content={t('tipBackToActiveCycle')}>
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
            </Tooltip>
          ) : (
            <>
              {canEndActiveCycle && (
                <Tooltip content={t('tipEndBudgetCycle')}>
                  <button
                    type="button"
                    onClick={onOpenEndCycle}
                    className="inline-flex h-10 flex-1 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 sm:h-9 sm:flex-initial dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300 dark:hover:bg-amber-950"
                  >
                    <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('endCycleBtn')}</span>
                  </button>
                </Tooltip>
              )}
              <Tooltip content={t('tipAddOrEditBudget')}>
                <button
                  type="button"
                  onClick={() => onOpenBudgetModal(hasBudget ? 'add' : 'set')}
                  className="inline-flex h-10 flex-1 shrink-0 items-center justify-center gap-1.5 rounded-[4px] bg-emerald-600 px-3.5 text-xs font-semibold text-white transition hover:bg-emerald-700 sm:h-9 sm:flex-initial dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('addOrEditBudgetBtn')}</span>
                </button>
              </Tooltip>
            </>
          )}
        </div>
      </div>

      {historyError && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
        >
          {historyError}
        </div>
      )}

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
              <BudgetHistoryList
                cycleHistory={cycleHistory}
                displayCurrency={displayCurrency}
                savingBudget={savingBudget}
                onSelectCycle={handleSelectHistoryCycle}
                onDeleteHistoryCycle={
                  onDeleteHistoryCycle ? handleDeleteCycle : undefined
                }
              />
            </div>
          )}
        </div>
      ) : (
        <>
          <BudgetSummaryStrip
            breakdown={displayedBreakdown}
            displayCurrency={displayCurrency}
          />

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
                <Tooltip content={t('tipAddOrEditBudget')}>
                  <button
                    type="button"
                    onClick={() => onOpenBudgetModal('add')}
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100/70 sm:h-8 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200 dark:hover:bg-slate-800"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('budgetModeAdd')}</span>
                  </button>
                </Tooltip>
                <Tooltip content={t('tipEndBudgetCycle')}>
                  <button
                    type="button"
                    onClick={onOpenEndCycle}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white transition hover:bg-slate-800 sm:h-8 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                  >
                    <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('endCycleAndStartNewBtn')}</span>
                  </button>
                </Tooltip>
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
              <Tooltip content={t('tipBudgetDayView')}>
                <button
                  type="button"
                  aria-pressed={effectiveViewMode === 'day'}
                  onClick={() => {
                    setHistoryError('');
                    setViewMode('day');
                  }}
                  className={`inline-flex min-h-9 min-w-0 items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-center text-[11px] font-semibold leading-tight transition sm:h-8 sm:min-h-0 sm:gap-1.5 sm:px-2.5 sm:py-0 sm:text-xs ${
                    effectiveViewMode === 'day'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t('dayByDayLabel')}</span>
                </button>
              </Tooltip>
              <Tooltip content={t('tipBudgetWeekView')}>
                <button
                  type="button"
                  aria-pressed={effectiveViewMode === 'week'}
                  onClick={() => {
                    setHistoryError('');
                    setViewMode('week');
                  }}
                  className={`inline-flex min-h-9 min-w-0 items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-center text-[11px] font-semibold leading-tight transition sm:h-8 sm:min-h-0 sm:gap-1.5 sm:px-2.5 sm:py-0 sm:text-xs ${
                    effectiveViewMode === 'week'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t('weekByWeekLabel')}</span>
                </button>
              </Tooltip>
              {hasHistory && (
                <Tooltip content={t('tipBudgetHistoryView')}>
                  <button
                    type="button"
                    aria-pressed={effectiveViewMode === 'history'}
                    onClick={() => {
                      setHistoryError('');
                      setViewMode('history');
                    }}
                    className={`inline-flex min-h-9 min-w-0 items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-center text-[11px] font-semibold leading-tight transition sm:h-8 sm:min-h-0 sm:gap-1.5 sm:px-2.5 sm:py-0 sm:text-xs ${
                      effectiveViewMode === 'history'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{t('pastCyclesTab', { count: cycleHistory.length })}</span>
                  </button>
                </Tooltip>
              )}
            </div>
          </div>

          {effectiveViewMode === 'history' ? (
            <BudgetHistoryList
              cycleHistory={cycleHistory}
              displayCurrency={displayCurrency}
              savingBudget={savingBudget}
              onSelectCycle={handleSelectHistoryCycle}
              onDeleteHistoryCycle={
                onDeleteHistoryCycle ? handleDeleteCycle : undefined
              }
            />
          ) : effectiveViewMode === 'week' ? (
            <BudgetWeekList
              weeks={weeks}
              displayCurrency={displayCurrency}
              isViewingHistory={isViewingHistory}
              onOpenBudgetModal={onOpenBudgetModal}
            />
          ) : (
            <BudgetDayTable
              totalDaysCount={days.length}
              visibleDays={visibleDays}
              canToggleDays={canToggleDays}
              showAllDays={showAllDays}
              onToggleShowAllDays={() => setShowAllDays((prev) => !prev)}
              editingDayDate={editingDayDate}
              editingEntryId={editingEntryId}
              draftAmount={draftAmount}
              draftCurrency={draftCurrency}
              draftNote={draftNote}
              inlineError={inlineError}
              savingBudget={savingBudget}
              displayCurrency={displayCurrency}
              canEdit={canEditTable}
              onOpenDayEditor={openDayEditor}
              onCloseDayEditor={closeDayEditor}
              onChangeAmount={setDraftAmount}
              onChangeCurrency={setDraftCurrency}
              onChangeNote={setDraftNote}
              onSubmitEntry={handleSaveInlineEntry}
              onDeleteEntry={handleDeleteInlineEntry}
              onSelectDay={onSelectDay}
            />
          )}
        </>
      )}
    </section>
  );
}
