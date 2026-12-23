import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileDown,
  Loader2,
} from 'lucide-react';
import { parseImportFileContent } from '../../lib/expenses.js';
import { useI18n } from '../../lib/I18nContext.jsx';

async function readUploadedFileText(file, readErrorMessage) {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error(readErrorMessage));
    reader.readAsText(file);
  });
}

/**
 * Import tab panel with file dropzone, backup preview summary, duplicate strategy, and settings toggle.
 */
export function ImportTabPanel({
  allExpenses,
  savingsGoals = [],
  incomes = [],
  goldTransactions = [],
  budgetEntries = [],
  displayCurrency,
  onClose,
  onImportData,
  importing = false,
}) {
  const { t } = useI18n();
  const [duplicateMode, setDuplicateMode] = useState('skip');
  const [restoreSettings, setRestoreSettings] = useState(true);
  const [dragActive, setDragActive] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [parsedImport, setParsedImport] = useState(null);
  const [importError, setImportError] = useState('');
  const fileInputRef = useRef(null);

  function resetImportSelection() {
    setSelectedFileName('');
    setParsedImport(null);
    setImportError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  async function processFile(file) {
    if (!file) return;
    setImportError('');
    setSelectedFileName(file.name || 'backup');
    try {
      const text = await readUploadedFileText(file, t('errReadFile'));
      const parsed = parseImportFileContent(text, {
        fileName: file.name,
        defaultCurrency: displayCurrency,
        savingsGoals,
        existingExpenses: allExpenses,
        existingIncomes: incomes,
        existingGoldTransactions: goldTransactions,
        existingBudgetEntries: budgetEntries,
      });

      const hasValidContent =
        parsed.expenses.length > 0 ||
        parsed.incomes.length > 0 ||
        parsed.savingsGoals.length > 0 ||
        parsed.goldTransactions.length > 0 ||
        parsed.budgetEntries.length > 0 ||
        Boolean(parsed.settings);

      if (!hasValidContent) {
        setParsedImport(null);
        setImportError(
          parsed.invalidRows[0]?.reason || t('errNoValidImportRecords')
        );
        return;
      }

      setRestoreSettings(Boolean(parsed.settings));
      setParsedImport(parsed);
    } catch (err) {
      setParsedImport(null);
      setImportError(err?.message || t('errParseImportFile'));
    }
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
  }

  function handleDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (importing) return;
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      processFile(file);
    }
  }

  const expensesToImport = parsedImport
    ? duplicateMode === 'skip'
      ? parsedImport.uniqueExpenses
      : parsedImport.expenses
    : [];
  const incomesToImport = parsedImport
    ? duplicateMode === 'skip'
      ? parsedImport.uniqueIncomes
      : parsedImport.incomes
    : [];
  const goalsToImport = parsedImport
    ? duplicateMode === 'skip'
      ? parsedImport.uniqueGoals
      : parsedImport.savingsGoals
    : [];
  const goldToImport = parsedImport
    ? duplicateMode === 'skip'
      ? parsedImport.uniqueGoldTransactions
      : parsedImport.goldTransactions
    : [];
  const budgetEntriesToImport =
    parsedImport &&
    (parsedImport.format === 'csv' || !parsedImport.settings || restoreSettings)
      ? duplicateMode === 'skip'
        ? parsedImport.uniqueBudgetEntries
        : parsedImport.budgetEntries
      : [];

  const totalToImport =
    expensesToImport.length +
    incomesToImport.length +
    goalsToImport.length +
    goldToImport.length +
    budgetEntriesToImport.length;
  const totalDuplicateCount = parsedImport
    ? parsedImport.duplicateExpenseCount +
      parsedImport.duplicateIncomeCount +
      parsedImport.duplicateGoalCount +
      parsedImport.duplicateGoldCount +
      parsedImport.duplicateBudgetCount
    : 0;
  const willRestoreSettings = Boolean(parsedImport?.settings && restoreSettings);

  async function handleConfirmImport() {
    if (
      !onImportData ||
      (totalToImport === 0 && !willRestoreSettings) ||
      importing
    ) {
      return;
    }
    setImportError('');
    try {
      await onImportData({
        expenses: expensesToImport,
        incomes: incomesToImport,
        savingsGoals: goalsToImport,
        goldTransactions: goldToImport,
        budgetEntries: budgetEntriesToImport,
        settings: willRestoreSettings ? parsedImport.settings : null,
      });
      resetImportSelection();
    } catch (err) {
      setImportError(err?.message || t('errImportRecords'));
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {t('importSubtitle')}
      </p>

      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.csv,application/json,text/csv"
        aria-label={t('importChooseFileBtn')}
        data-testid="import-file-input"
        onChange={handleFileChange}
        className="sr-only"
      />

      {!parsedImport ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`rounded-2xl border-2 border-dashed p-5 text-center transition ${
            dragActive
              ? 'border-emerald-500 bg-emerald-50/70 dark:border-emerald-400 dark:bg-emerald-950/30'
              : 'border-slate-300 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-800/40'
          }`}
        >
          <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-slate-600 shadow-xs dark:bg-slate-800 dark:text-slate-300">
            <FileDown className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="hidden text-sm font-semibold text-slate-800 sm:block dark:text-slate-100">
            {t('importDropzoneTitle')}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {t('importSupportedFormats')}
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="mt-4 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 sm:w-auto dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{t('importChooseFileBtn')}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Parsed file preview card */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-800/70">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <CheckCircle2
                  className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {selectedFileName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('importDetectedBadge', {
                      format: parsedImport.format,
                    })}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={resetImportSelection}
                disabled={importing}
                className="shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-200/80 hover:text-slate-900 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                {t('importChangeFileBtn')}
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {parsedImport.expenses.length > 0 && (
                <span className="inline-flex items-center rounded-[4px] bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700">
                  {t('importExpensesFound', {
                    count: parsedImport.expenses.length,
                  })}
                </span>
              )}
              {parsedImport.incomes.length > 0 && (
                <span className="inline-flex items-center rounded-[4px] bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700">
                  {t('importIncomesFound', {
                    count: parsedImport.incomes.length,
                  })}
                </span>
              )}
              {parsedImport.savingsGoals.length > 0 && (
                <span className="inline-flex items-center rounded-[4px] bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700">
                  {t('importGoalsFound', {
                    count: parsedImport.savingsGoals.length,
                  })}
                </span>
              )}
              {parsedImport.goldTransactions.length > 0 && (
                <span className="inline-flex items-center rounded-[4px] bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700">
                  {t('importGoldFound', {
                    count: parsedImport.goldTransactions.length,
                  })}
                </span>
              )}
              {parsedImport.budgetEntries.length > 0 && (
                <span className="inline-flex items-center rounded-[4px] bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700">
                  {t('importBudgetFound', {
                    count: parsedImport.budgetEntries.length,
                  })}
                </span>
              )}
              {parsedImport.settings && (
                <span className="inline-flex items-center rounded-[4px] bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800">
                  {t('importSettingsBadge')}
                </span>
              )}
            </div>
          </div>

          {parsedImport.invalidRows.length > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                {t('importInvalidRowsWarning', {
                  count: parsedImport.invalidRows.length,
                })}
              </span>
            </div>
          )}

          {parsedImport.settings && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200/90 bg-slate-50/80 p-3 text-left dark:border-slate-700/80 dark:bg-slate-800/60">
              <input
                type="checkbox"
                checked={restoreSettings}
                disabled={importing}
                onChange={(e) => setRestoreSettings(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-slate-900 accent-slate-900 dark:border-slate-600 dark:accent-emerald-500"
              />
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                  {t('importRestoreSettingsLabel')}
                </span>
                <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {t('importRestoreSettingsHint')}
                </span>
              </span>
            </label>
          )}

          {/* Duplicate handling mode */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              {t('importDuplicatesLabel')}
            </span>
            <div
              className="grid grid-cols-1 gap-2 sm:grid-cols-2"
              role="radiogroup"
              aria-label={t('importDuplicatesLabel')}
            >
              <button
                type="button"
                role="radio"
                aria-checked={duplicateMode === 'skip'}
                onClick={() => setDuplicateMode('skip')}
                disabled={importing}
                className={`rounded-xl border p-3 text-left transition ${
                  duplicateMode === 'skip'
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <p className="text-sm font-semibold">
                  {t('importSkipDuplicates')}
                </p>
                <p
                  className={`mt-0.5 text-xs ${
                    duplicateMode === 'skip'
                      ? 'text-slate-300 dark:text-slate-800'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {t('importSkipDuplicatesHint', {
                    count: totalDuplicateCount,
                  })}
                </p>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={duplicateMode === 'all'}
                onClick={() => setDuplicateMode('all')}
                disabled={importing}
                className={`rounded-xl border p-3 text-left transition ${
                  duplicateMode === 'all'
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <p className="text-sm font-semibold">
                  {t('importAllOption')}
                </p>
                <p
                  className={`mt-0.5 text-xs ${
                    duplicateMode === 'all'
                      ? 'text-slate-300 dark:text-slate-800'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {t('importAllHint')}
                </p>
              </button>
            </div>
          </div>
        </div>
      )}

      {importError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <span>{importError}</span>
        </div>
      )}

      {parsedImport && (
        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => {
              if (!importing) onClose();
            }}
            disabled={importing}
            className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {t('cancel')}
          </button>
          <button
            type="button"
            onClick={handleConfirmImport}
            disabled={importing || (totalToImport === 0 && !willRestoreSettings)}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            {importing ? (
              <>
                <Loader2
                  className="h-4 w-4 animate-spin"
                  aria-hidden="true"
                />
                <span>{t('importingProgressBtn')}</span>
              </>
            ) : totalToImport === 0 && !willRestoreSettings ? (
              <span>{t('importNothingNewBtn')}</span>
            ) : (
              <>
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>
                  {t('importConfirmBtn', {
                    count: totalToImport > 0 ? totalToImport : 1,
                  })}
                </span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
