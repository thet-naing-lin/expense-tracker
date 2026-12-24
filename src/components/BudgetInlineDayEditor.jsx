import { Check, Plus, Trash2, X } from 'lucide-react';
import { CURRENCY_LIST } from '../lib/constants.js';
import { formatMoney } from '../lib/currency.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { CustomSelect } from './CustomSelect.jsx';

/**
 * Inline table row editor for adding, updating, or deleting budget entries on a day.
 */
export function BudgetInlineDayEditor({
  day,
  colSpan,
  editingEntryId,
  draftAmount,
  draftCurrency,
  draftNote,
  inlineError,
  savingBudget,
  displayCurrency,
  onOpenDayEditor,
  onCloseDayEditor,
  onChangeAmount,
  onChangeCurrency,
  onChangeNote,
  onSubmitEntry,
  onDeleteEntry,
}) {
  const { t, tCurrency } = useI18n();
  const currencyOptions = CURRENCY_LIST.map((item) => ({
    value: item.code,
    triggerLabel: item.code,
    label: item.code,
    description: tCurrency(item.code, item.name),
  }));

  function handleStartNewEntry() {
    onOpenDayEditor(day, {
      id: '',
      amount: '',
      currency: displayCurrency,
      note: '',
    });
  }

  return (
    <tr className="block bg-slate-50/95 sm:table-row dark:bg-slate-800/60">
      <td colSpan={colSpan} className="block px-3 py-3 sm:table-cell">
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
                    {Number(entry.amount) < 0 ? '-' : '+'}
                    {formatMoney(Math.abs(Number(entry.amount)), entry.currency, {
                      preserveDecimals: true,
                    })}
                    {entry.note ? ` (${entry.note})` : ''}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={handleStartNewEntry}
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
                onClick={handleStartNewEntry}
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
                min={
                  editingEntryId && String(editingEntryId).startsWith('budget-sav-')
                    ? undefined
                    : '0'
                }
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
                options={currencyOptions}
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
  );
}
