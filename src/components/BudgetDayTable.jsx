import { ChevronDown, ChevronUp, Pencil, Plus } from 'lucide-react';
import { formatMoney } from '../lib/currency.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { Tooltip } from './Tooltip.jsx';
import { BudgetInlineDayEditor } from './BudgetInlineDayEditor.jsx';

/**
 * Day-by-day budget table with expandable inline budget editor rows and show-all toggle.
 */
export function BudgetDayTable({
  totalDaysCount,
  visibleDays,
  canToggleDays,
  showAllDays,
  onToggleShowAllDays,
  editingDayDate,
  editingEntryId,
  draftAmount,
  draftCurrency,
  draftNote,
  inlineError,
  savingBudget,
  displayCurrency,
  canEdit,
  onOpenDayEditor,
  onCloseDayEditor,
  onChangeAmount,
  onChangeCurrency,
  onChangeNote,
  onSubmitEntry,
  onDeleteEntry,
  onSelectDay,
}) {
  const { t } = useI18n();

  return (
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
              {canEdit && (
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
                <BudgetDayRow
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
                  canEdit={canEdit}
                  t={t}
                  onOpenDayEditor={onOpenDayEditor}
                  onCloseDayEditor={onCloseDayEditor}
                  onChangeAmount={onChangeAmount}
                  onChangeCurrency={onChangeCurrency}
                  onChangeNote={onChangeNote}
                  onSubmitEntry={(e) => onSubmitEntry(e, day.date)}
                  onDeleteEntry={onDeleteEntry}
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
          onClick={onToggleShowAllDays}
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
              <span>{t('showAllPeriodDays', { count: totalDaysCount })}</span>
            </>
          )}
        </button>
      )}
    </div>
  );
}

function BudgetDayRow({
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
              <Tooltip content={t('viewDayExpensesLabel', { date: day.shortLabel })}>
                <button
                  type="button"
                  onClick={() => onSelectDay(day.date)}
                  aria-label={t('viewDayExpensesLabel', { date: day.shortLabel })}
                  className="-mx-1.5 inline-flex min-h-8 cursor-pointer items-center rounded-md px-1.5 py-1 text-left whitespace-nowrap font-semibold text-slate-800 underline-offset-2 transition hover:text-emerald-700 hover:underline sm:-mx-1 sm:min-h-0 sm:px-1 sm:py-0.5 dark:text-slate-200 dark:hover:text-emerald-400"
                >
                  {day.shortLabel}
                </button>
              </Tooltip>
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
            {day.addedBudget < 0 && (
              <span className="tabular-nums whitespace-nowrap rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                {t('budgetDecreasedBadge', {
                  amount: formatMoney(Math.abs(day.addedBudget), displayCurrency),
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
            <Tooltip
              content={
                hasEntries
                  ? t('editDayBudgetLabel', { date: day.shortLabel })
                  : t('addDayBudgetLabel', { date: day.shortLabel })
              }
            >
              <button
                type="button"
                onClick={() => onOpenDayEditor(day)}
                aria-expanded={isEditingDay}
                aria-label={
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
            </Tooltip>
          </td>
        )}
      </tr>

      {isEditingDay && (
        <BudgetInlineDayEditor
          day={day}
          colSpan={canEdit ? 5 : 4}
          editingEntryId={editingEntryId}
          draftAmount={draftAmount}
          draftCurrency={draftCurrency}
          draftNote={draftNote}
          inlineError={inlineError}
          savingBudget={savingBudget}
          displayCurrency={displayCurrency}
          onOpenDayEditor={onOpenDayEditor}
          onCloseDayEditor={onCloseDayEditor}
          onChangeAmount={onChangeAmount}
          onChangeCurrency={onChangeCurrency}
          onChangeNote={onChangeNote}
          onSubmitEntry={onSubmitEntry}
          onDeleteEntry={onDeleteEntry}
        />
      )}
    </>
  );
}
