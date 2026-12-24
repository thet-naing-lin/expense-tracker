import { Pencil, Trash2 } from 'lucide-react';
import { formatMoney } from '../../lib/currency.js';
import { formatExpenseDate } from '../../lib/expenses.js';
import { useI18n } from '../../lib/I18nContext.jsx';

/**
 * Scrollable list of budget entries in the active cycle with inline edit and delete actions.
 */
export function BudgetEntriesList({
  entries,
  editingEntryId,
  saving,
  onStartEdit,
  onDeleteEntry,
}) {
  const { t, locale } = useI18n();

  if (!entries || entries.length === 0) return null;

  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {t('recordedBudgetEntriesTitle', {
          count: entries.length,
        })}
      </p>
      <div className="max-h-32 space-y-1.5 overflow-y-auto overscroll-contain">
        {entries.map((entry) => {
          const isEditingThis = editingEntryId === entry.id;
          return (
            <div
              key={entry.id}
              className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs shadow-2xs ${
                isEditingThis
                  ? 'bg-emerald-50 ring-1 ring-emerald-400 dark:bg-emerald-950/50 dark:ring-emerald-600'
                  : 'bg-white dark:bg-slate-900'
              }`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <span className="shrink-0 font-semibold text-slate-700 dark:text-slate-200">
                  {formatExpenseDate(entry.entry_date, locale)}
                </span>
                {entry.note && (
                  <span className="truncate text-slate-500 dark:text-slate-400">
                    • {entry.note}
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <span
                  className={`tabular-nums mr-1 font-bold ${
                    Number(entry.amount) < 0
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {Number(entry.amount) < 0 ? '-' : '+'}
                  {formatMoney(Math.abs(Number(entry.amount)), entry.currency, {
                    preserveDecimals: true,
                  })}
                </span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onStartEdit(entry)}
                  aria-label={t('editDayBudgetLabel', {
                    date: entry.note || entry.entry_date,
                  })}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 sm:h-7 sm:w-7 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onDeleteEntry(entry.id)}
                  aria-label={t('deleteBudgetEntryLabel', {
                    note: entry.note || entry.entry_date,
                  })}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 sm:h-7 sm:w-7 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
