import { useEffect, useState } from 'react';
import { Download, FileJson, FileSpreadsheet, X } from 'lucide-react';
import {
  buildExpensesCSV,
  buildExpensesJSON,
  getTodayLocalDate,
  triggerFileDownload,
} from '../lib/expenses.js';
import { useI18n } from '../lib/I18nContext.jsx';
import { useScrollLock } from '../lib/useScrollLock.js';

export function ExportModal({
  isOpen,
  filteredExpenses,
  allExpenses,
  savingsGoals = [],
  incomes = [],
  displayCurrency,
  exchangeRates,
  onClose,
  onExported,
}) {
  const { t } = useI18n();
  useScrollLock(isOpen);
  const [scope, setScope] = useState('filtered');

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const targetExpenses = scope === 'filtered' ? filteredExpenses : allExpenses;
  const dateStamp = getTodayLocalDate();

  function handleExport(format) {
    if (targetExpenses.length === 0) return;

    if (format === 'csv') {
      const csv = buildExpensesCSV(
        targetExpenses,
        displayCurrency,
        exchangeRates,
        savingsGoals
      );
      triggerFileDownload(
        csv,
        `expenses-${scope}-${dateStamp}.csv`,
        'text/csv;charset=utf-8;'
      );
      onExported(t('toastExportedCsv', { count: targetExpenses.length }));
    } else {
      const json = buildExpensesJSON(
        targetExpenses,
        displayCurrency,
        exchangeRates,
        savingsGoals,
        incomes
      );
      triggerFileDownload(
        json,
        `expenses-${scope}-${dateStamp}.json`,
        'application/json;charset=utf-8;'
      );
      onExported(t('toastExportedJson', { count: targetExpenses.length }));
    }
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overscroll-none bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4 dark:bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-md sm:rounded-2xl sm:p-6 dark:border dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-1 flex items-center justify-between">
          <h2
            id="export-modal-title"
            className="text-lg font-bold text-slate-900 dark:text-slate-100"
          >
            {t('exportBackupTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
          {t('exportBackupSubtitle', { currency: displayCurrency })}
        </p>

        <div className="mb-5 space-y-2">
          <span className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            {t('whichRecords')}
          </span>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Export scope">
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
              <p className="text-sm font-semibold">{t('filteredView')}</p>
              <p
                className={`mt-0.5 text-xs ${
                  scope === 'filtered'
                    ? 'text-slate-300 dark:text-slate-800'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {t('recordCount', { count: filteredExpenses.length })}
              </p>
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
              <p className="text-sm font-semibold">{t('allRecords')}</p>
              <p
                className={`mt-0.5 text-xs ${
                  scope === 'all'
                    ? 'text-slate-300 dark:text-slate-800'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {t('recordCount', { count: allExpenses.length })}
              </p>
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={targetExpenses.length === 0}
            onClick={() => handleExport('csv')}
            className="flex h-12 w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-4 text-left transition hover:border-emerald-300 hover:bg-emerald-50/50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/40"
          >
            <div className="flex items-center gap-3">
              <FileSpreadsheet className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t('downloadCsv')}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t('csvSubtitle')}
                </p>
              </div>
            </div>
            <Download className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={targetExpenses.length === 0}
            onClick={() => handleExport('json')}
            className="flex h-12 w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-4 text-left transition hover:border-blue-300 hover:bg-blue-50/50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-blue-700 dark:hover:bg-blue-950/40"
          >
            <div className="flex items-center gap-3">
              <FileJson className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t('downloadJson')}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t('jsonSubtitle')}
                </p>
              </div>
            </div>
            <Download className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
