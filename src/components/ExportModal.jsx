import { useEffect, useState } from 'react';
import { Download, Upload, X } from 'lucide-react';
import { useI18n } from '../lib/I18nContext.jsx';
import { ModalShell } from './ModalShell.jsx';
import { ExportTabPanel } from './export/ExportTabPanel.jsx';
import { ImportTabPanel } from './export/ImportTabPanel.jsx';

/**
 * Thin tab-switching modal shell for exporting and importing workspace backups.
 */
export function ExportModal({
  isOpen,
  initialTab = 'export',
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
  onImportData,
  importing = false,
}) {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab === 'import' ? 'import' : 'export');
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  return (
    <ModalShell
      isOpen={isOpen}
      labelledBy="export-modal-title"
      onClose={() => {
        if (!importing) onClose();
      }}
      disableBackdropClose={importing}
      maxWidthClass="sm:max-w-lg"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2
          id="export-modal-title"
          className="text-lg font-bold text-slate-900 dark:text-slate-100"
        >
          {t('dataBackupTitle')}
        </h2>
        <button
          type="button"
          onClick={() => {
            if (!importing) onClose();
          }}
          disabled={importing}
          aria-label={t('closeModalAria')}
          className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Mode Switcher Tabs: Export vs Import */}
      <div
        role="tablist"
        aria-label={t('dataBackupTitle')}
        className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'export'}
          onClick={() => setActiveTab('export')}
          disabled={importing}
          className={`flex min-h-[38px] items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold transition sm:text-sm ${
            activeTab === 'export'
              ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t('exportTab')}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'import'}
          onClick={() => setActiveTab('import')}
          disabled={importing}
          className={`flex min-h-[38px] items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold transition sm:text-sm ${
            activeTab === 'import'
              ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t('importTab')}</span>
        </button>
      </div>

      {activeTab === 'export' ? (
        <ExportTabPanel
          filteredExpenses={filteredExpenses}
          allExpenses={allExpenses}
          savingsGoals={savingsGoals}
          incomes={incomes}
          goldTransactions={goldTransactions}
          budgetEntries={budgetEntries}
          workspaceSettings={workspaceSettings}
          displayCurrency={displayCurrency}
          exchangeRates={exchangeRates}
          onClose={onClose}
          onExported={onExported}
        />
      ) : (
        <ImportTabPanel
          allExpenses={allExpenses}
          savingsGoals={savingsGoals}
          incomes={incomes}
          goldTransactions={goldTransactions}
          budgetEntries={budgetEntries}
          displayCurrency={displayCurrency}
          onClose={onClose}
          onImportData={onImportData}
          importing={importing}
        />
      )}
    </ModalShell>
  );
}
