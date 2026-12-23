import { useState } from 'react';
import { Download, FileJson, FileSpreadsheet } from 'lucide-react';
import {
  buildExpensesCSV,
  buildExpensesJSON,
  getTodayLocalDate,
  triggerFileDownload,
} from '../../lib/expenses.js';
import { trackEvent } from '../../lib/usageTracker.js';
import { useI18n } from '../../lib/I18nContext.jsx';

/**
 * Export tab panel for selecting backup scope and downloading CSV or JSON files.
 */
export function ExportTabPanel({
  filteredExpenses,
  allExpenses,
  savingsGoals = [],
  incomes = [],
  goldTransactions = [],
  budgetEntries = [],
  workspaceSettings = null,
  displayCurrency,
  exchangeRates,
  onClose,
  onExported,
}) {
  const { t } = useI18n();
  const [scope, setScope] = useState('all');
  const [includeExtraCsv, setIncludeExtraCsv] = useState(true);

  const targetExpenses = scope === 'filtered' ? filteredExpenses : allExpenses;
  const dateStamp = getTodayLocalDate();
  const hasExtraExportRecords =
    incomes.length > 0 ||
    goldTransactions.length > 0 ||
    budgetEntries.length > 0;
  const canExportCsv =
    targetExpenses.length > 0 ||
    (scope === 'all' && includeExtraCsv && hasExtraExportRecords);
  const canExportJson =
    targetExpenses.length > 0 ||
    (scope === 'all' &&
      (hasExtraExportRecords ||
        savingsGoals.length > 0 ||
        Boolean(workspaceSettings)));

  function handleExport(format) {
    if (format === 'csv') {
      if (!canExportCsv) return;
      const csvOptions =
        scope === 'all' && includeExtraCsv
          ? {
              includeExtendedColumns: true,
              incomes,
              budgetEntries,
              goldTransactions,
            }
          : {};
      const csv = buildExpensesCSV(
        targetExpenses,
        displayCurrency,
        exchangeRates,
        savingsGoals,
        csvOptions
      );
      const exportedRowCount =
        targetExpenses.length +
        (csvOptions.includeExtendedColumns
          ? incomes.length + budgetEntries.length + goldTransactions.length
          : 0);
      triggerFileDownload(
        csv,
        `expenses-${scope}-${dateStamp}.csv`,
        'text/csv;charset=utf-8;'
      );
      trackEvent(`export/csv-${scope}`, `Export CSV (${scope})`);
      onExported(t('toastExportedCsv', { count: exportedRowCount }));
    } else {
      if (!canExportJson) return;
      const includeFullBackup = scope === 'all';
      const json = buildExpensesJSON(
        targetExpenses,
        displayCurrency,
        exchangeRates,
        savingsGoals,
        incomes,
        includeFullBackup
          ? {
              includeFullBackup: true,
              goldTransactions,
              settings: workspaceSettings,
            }
          : {}
      );
      triggerFileDownload(
        json,
        `expenses-${scope}-${dateStamp}.json`,
        'application/json;charset=utf-8;'
      );
      trackEvent(`export/json-${scope}`, `Export JSON (${scope})`);
      onExported(t('toastExportedJson', { count: targetExpenses.length }));
    }
    onClose();
  }

  return (
    <div>
      <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
        {t('exportBackupSubtitle', { currency: displayCurrency })}
      </p>

      <div className="mb-4 space-y-2">
        <span className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
          {t('whichRecords')}
        </span>
        <div
          className="grid grid-cols-2 gap-2"
          role="radiogroup"
          aria-label={t('exportScopeGroupAria')}
        >
          <button
            type="button"
            role="radio"
            aria-checked={scope === 'filtered'}
            onClick={() => setScope('filtered')}
            className={`rounded-xl border p-3 text-left transition ${
              scope === 'filtered'
                ? 'border-slate-900 bg-slate-900 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <span className="block text-sm font-semibold">
              {t('filteredView')}
            </span>
            <span
              className={`mt-0.5 block text-xs ${
                scope === 'filtered'
                  ? 'text-slate-300 dark:text-slate-800'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {t('recordCount', { count: filteredExpenses.length })}
            </span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={scope === 'all'}
            onClick={() => setScope('all')}
            className={`rounded-xl border p-3 text-left transition ${
              scope === 'all'
                ? 'border-slate-900 bg-slate-900 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <span className="block text-sm font-semibold">
              {t('allRecords')}
            </span>
            <span
              className={`mt-0.5 block text-xs ${
                scope === 'all'
                  ? 'text-slate-300 dark:text-slate-800'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {t('recordCount', { count: allExpenses.length })}
            </span>
          </button>
        </div>
      </div>

      {scope === 'all' && hasExtraExportRecords && (
        <label className="mb-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200/90 bg-slate-50/80 p-3 text-left dark:border-slate-700/80 dark:bg-slate-800/60">
          <input
            type="checkbox"
            checked={includeExtraCsv}
            onChange={(e) => setIncludeExtraCsv(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-slate-900 accent-slate-900 dark:border-slate-600 dark:accent-emerald-500"
          />
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
              {t('includeExtraCsvLabel')}
            </span>
            <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              {t('includeExtraCsvHint')}
            </span>
          </span>
        </label>
      )}

      <div className="space-y-2.5">
        <button
          type="button"
          disabled={!canExportCsv}
          onClick={() => handleExport('csv')}
          className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-left transition hover:border-emerald-300 hover:bg-emerald-50/50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/40"
        >
          <div className="flex min-w-0 items-center gap-3">
            <FileSpreadsheet
              className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t('downloadCsv')}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('csvSubtitle')}
              </p>
            </div>
          </div>
          <Download
            className="h-4 w-4 shrink-0 text-slate-400"
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          disabled={!canExportJson}
          onClick={() => handleExport('json')}
          className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-left transition hover:border-blue-300 hover:bg-blue-50/50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-blue-700 dark:hover:bg-blue-950/40"
        >
          <div className="flex min-w-0 items-center gap-3">
            <FileJson
              className="h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t('downloadJson')}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('jsonSubtitle')}
              </p>
            </div>
          </div>
          <Download
            className="h-4 w-4 shrink-0 text-slate-400"
            aria-hidden="true"
          />
        </button>
      </div>
    </div>
  );
}
