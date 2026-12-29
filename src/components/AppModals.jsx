import { Suspense, lazy } from 'react';
import { CurrencySettingsModal } from './CurrencySettingsModal.jsx';
import { ExpenseModal } from './ExpenseModal.jsx';
import { MonthlyGoalModal } from './MonthlyGoalModal.jsx';
import { SavingsGoalModal } from './SavingsGoalModal.jsx';

function lazyNamed(loader, exportName) {
  return lazy(() =>
    loader().then((mod) => ({ default: mod[exportName] }))
  );
}

const CategoriesModal = lazyNamed(
  () => import('./CategoriesModal.jsx'),
  'CategoriesModal'
);
const MonthlyBudgetModal = lazyNamed(
  () => import('./MonthlyBudgetModal.jsx'),
  'MonthlyBudgetModal'
);
const EndBudgetCycleModal = lazyNamed(
  () => import('./EndBudgetCycleModal.jsx'),
  'EndBudgetCycleModal'
);
const ExportModal = lazyNamed(
  () => import('./ExportModal.jsx'),
  'ExportModal'
);
const IncomeModal = lazyNamed(
  () => import('./IncomeModal.jsx'),
  'IncomeModal'
);
const GoldTransactionModal = lazyNamed(
  () => import('./GoldTransactionModal.jsx'),
  'GoldTransactionModal'
);
const GoldSettingsModal = lazyNamed(
  () => import('./GoldSettingsModal.jsx'),
  'GoldSettingsModal'
);
const AccountDataModal = lazyNamed(
  () => import('./AccountDataModal.jsx'),
  'AccountDataModal'
);
const PreferencesModal = lazyNamed(
  () => import('./PreferencesModal.jsx'),
  'PreferencesModal'
);
const UsageAnalyticsModal = lazyNamed(
  () => import('./UsageStatsModal.jsx'),
  'UsageAnalyticsModal'
);

/**
 * Renders all eager and lazy-loaded workspace modals with preserved Suspense
 * chunk boundaries.
 */
export function AppModals({
  modals,
  workspace,
  derived,
  mutations,
  userEmail,
  theme = 'light',
  isAnalyticsAdmin = false,
  uiPreferences = null,
  moduleRecordCounts = {},
  onSetModePreset,
  onToggleModule,
  showToast,
}) {
  const {
    expenseModalOpen,
    setExpenseModalOpen,
    editingExpense,
    setEditingExpense,
    presetExpenseDraft,
    setPresetExpenseDraft,
    selectedCategoryOverride,
    setSelectedCategoryOverride,
    categoriesModalOpen,
    setCategoriesModalOpen,
    categoriesOpenedFromExpense,
    setCategoriesOpenedFromExpense,
    goalModalOpen,
    setGoalModalOpen,
    editingGoal,
    setEditingGoal,
    monthlyGoalModalOpen,
    setMonthlyGoalModalOpen,
    monthlyBudgetModalOpen,
    setMonthlyBudgetModalOpen,
    endCycleModalOpen,
    setEndCycleModalOpen,
    monthlyBudgetInitialMode,
    monthlyBudgetPresetDate,
    setMonthlyBudgetPresetDate,
    monthlyBudgetWeekRange,
    setMonthlyBudgetWeekRange,
    monthlyBudgetInitialEntryId,
    setMonthlyBudgetInitialEntryId,
    currencyModalOpen,
    setCurrencyModalOpen,
    exportModalOpen,
    setExportModalOpen,
    exportModalTab,
    accountModalOpen,
    setAccountModalOpen,
    preferencesModalOpen,
    setPreferencesModalOpen,
    analyticsModalOpen,
    setAnalyticsModalOpen,
    incomeModalOpen,
    setIncomeModalOpen,
    editingIncome,
    setEditingIncome,
    goldTxModalOpen,
    setGoldTxModalOpen,
    goldTxInitialType,
    editingGoldTx,
    setEditingGoldTx,
    goldSettingsModalOpen,
    setGoldSettingsModalOpen,
    handleOpenIncomeModal,
  } = modals;

  const {
    isDemoMode,
    isOnline,
    expenses,
    savingsGoals,
    goldTransactions,
    customCategories,
    goldSettings,
    displayCurrency,
    exchangeRates,
    monthlySavingsGoal,
    monthlySavingsGoalCurrency,
    spendingBudgetConfig,
  } = workspace;

  const {
    goalsSummary,
    reconciledBudgetEntries,
    budgetBreakdown,
    filteredExpenses,
    reconciledIncomes,
    workspaceSettings,
    goldPortfolio,
  } = derived;

  const {
    savingExpense,
    handleSaveExpense,
    savingCategories,
    handleSaveCustomCategories,
    savingGoal,
    handleSaveGoal,
    savingMonthlyGoal,
    handleSaveMonthlyGoal,
    savingMonthlyBudget,
    handleSaveMonthlyBudget,
    handleEndBudgetCycle,
    savingRates,
    handleSaveExchangeRates,
    importingData,
    handleImportData,
    savingIncome,
    handleSaveIncome,
    savingGoldTx,
    handleSaveGoldTx,
    savingGoldSettings,
    handleSaveGoldSettings,
    changingPassword,
    clearingData,
    deletingAccount,
    handleChangePassword,
    handleClearData,
    handleRestoreDemoData,
    handleDeleteAccount,
  } = mutations;

  const modules = uiPreferences?.modules || null;
  const workspaceMode = uiPreferences?.mode || 'simple';

  return (
    <>
      {expenseModalOpen && (
        <ExpenseModal
          isOpen={expenseModalOpen}
          editingExpense={editingExpense}
          presetDraft={presetExpenseDraft}
          savingsGoals={savingsGoals}
          goalsSummary={goalsSummary}
          budgetBreakdown={budgetBreakdown}
          budgetEntries={reconciledBudgetEntries}
          incomes={reconciledIncomes}
          expenses={expenses}
          customCategories={customCategories}
          selectedCategoryOverride={selectedCategoryOverride}
          modules={modules}
          onOpenManageCategories={() => {
            setCategoriesOpenedFromExpense(true);
            setCategoriesModalOpen(true);
          }}
          onSwitchToIncome={() => {
            setExpenseModalOpen(false);
            setEditingExpense(null);
            setPresetExpenseDraft(null);
            setSelectedCategoryOverride(null);
            handleOpenIncomeModal();
          }}
          defaultCurrency={displayCurrency}
          displayCurrency={displayCurrency}
          exchangeRates={exchangeRates}
          onClose={() => {
            if (!savingExpense) {
              setExpenseModalOpen(false);
              setEditingExpense(null);
              setPresetExpenseDraft(null);
              setSelectedCategoryOverride(null);
            }
          }}
          onSubmit={handleSaveExpense}
          saving={savingExpense}
        />
      )}

      <Suspense fallback={null}>
        {categoriesModalOpen && (
          <CategoriesModal
            isOpen={categoriesModalOpen}
            customCategories={customCategories}
            expenses={expenses}
            onClose={() => {
              if (!savingCategories) {
                setCategoriesModalOpen(false);
                setCategoriesOpenedFromExpense(false);
              }
            }}
            onSaveCategories={handleSaveCustomCategories}
            onCreatedCategory={(newCatName) => {
              if (categoriesOpenedFromExpense) {
                setSelectedCategoryOverride(newCatName);
                setCategoriesModalOpen(false);
                setCategoriesOpenedFromExpense(false);
              }
            }}
            saving={savingCategories}
          />
        )}
      </Suspense>

      {goalModalOpen && (
        <SavingsGoalModal
          isOpen={goalModalOpen}
          editingGoal={editingGoal}
          defaultCurrency={displayCurrency}
          onClose={() => {
            if (!savingGoal) {
              setGoalModalOpen(false);
              setEditingGoal(null);
            }
          }}
          onSubmit={handleSaveGoal}
          saving={savingGoal}
        />
      )}

      {monthlyGoalModalOpen && (
        <MonthlyGoalModal
          isOpen={monthlyGoalModalOpen}
          monthlyGoal={monthlySavingsGoal}
          monthlyGoalCurrency={monthlySavingsGoalCurrency}
          displayCurrency={displayCurrency}
          exchangeRates={exchangeRates}
          onClose={() => {
            if (!savingMonthlyGoal) setMonthlyGoalModalOpen(false);
          }}
          onSave={handleSaveMonthlyGoal}
          saving={savingMonthlyGoal}
        />
      )}

      <Suspense fallback={null}>
        {monthlyBudgetModalOpen && (
          <MonthlyBudgetModal
            isOpen={monthlyBudgetModalOpen}
            initialMode={monthlyBudgetInitialMode}
            initialPresetDate={monthlyBudgetPresetDate}
            initialWeekRange={monthlyBudgetWeekRange}
            initialEntryId={monthlyBudgetInitialEntryId}
            budgetConfig={spendingBudgetConfig}
            budgetEntries={reconciledBudgetEntries}
            budgetBreakdown={budgetBreakdown}
            displayCurrency={displayCurrency}
            exchangeRates={exchangeRates}
            advancedBudgetEnabled={modules ? Boolean(modules.advancedBudget) : true}
            onClose={() => {
              if (!savingMonthlyBudget) {
                setMonthlyBudgetModalOpen(false);
                setMonthlyBudgetPresetDate(null);
                setMonthlyBudgetWeekRange(null);
                setMonthlyBudgetInitialEntryId(null);
              }
            }}
            onSave={handleSaveMonthlyBudget}
            onRequestEndCycle={() => setEndCycleModalOpen(true)}
            saving={savingMonthlyBudget}
          />
        )}

        {endCycleModalOpen && (
          <EndBudgetCycleModal
            isOpen={endCycleModalOpen}
            budgetBreakdown={budgetBreakdown}
            budgetConfig={spendingBudgetConfig}
            savingsGoals={savingsGoals}
            savingsPotsEnabled={modules ? Boolean(modules.savingsPots) : true}
            displayCurrency={displayCurrency}
            exchangeRates={exchangeRates}
            saving={savingMonthlyBudget}
            onClose={() => {
              if (!savingMonthlyBudget) setEndCycleModalOpen(false);
            }}
            onConfirm={handleEndBudgetCycle}
          />
        )}
      </Suspense>

      {currencyModalOpen && (
        <CurrencySettingsModal
          isOpen={currencyModalOpen}
          exchangeRates={exchangeRates}
          displayCurrency={displayCurrency}
          onClose={() => {
            if (!savingRates) setCurrencyModalOpen(false);
          }}
          onSave={handleSaveExchangeRates}
          saving={savingRates}
        />
      )}

      <Suspense fallback={null}>
        {exportModalOpen && (
          <ExportModal
            isOpen={exportModalOpen}
            initialTab={exportModalTab}
            filteredExpenses={filteredExpenses}
            allExpenses={expenses}
            savingsGoals={savingsGoals}
            incomes={reconciledIncomes}
            goldTransactions={goldTransactions}
            budgetEntries={reconciledBudgetEntries}
            workspaceSettings={workspaceSettings}
            displayCurrency={displayCurrency}
            exchangeRates={exchangeRates}
            onClose={() => {
              if (!importingData) setExportModalOpen(false);
            }}
            onExported={(msg) => showToast(msg)}
            onImportData={handleImportData}
            importing={importingData}
          />
        )}

        {incomeModalOpen && (
          <IncomeModal
            isOpen={incomeModalOpen}
            editingIncome={editingIncome}
            savingsGoals={savingsGoals}
            defaultCurrency={displayCurrency}
            displayCurrency={displayCurrency}
            exchangeRates={exchangeRates}
            onClose={() => {
              if (!savingIncome) {
                setIncomeModalOpen(false);
                setEditingIncome(null);
              }
            }}
            onSubmit={handleSaveIncome}
            saving={savingIncome}
          />
        )}

        {goldTxModalOpen && (
          <GoldTransactionModal
            isOpen={goldTxModalOpen}
            initialTxType={goldTxInitialType}
            editingTx={editingGoldTx}
            savingsGoals={savingsGoals}
            goldPortfolio={goldPortfolio}
            goldSettings={goldSettings}
            displayCurrency={displayCurrency}
            onClose={() => {
              if (!savingGoldTx) {
                setGoldTxModalOpen(false);
                setEditingGoldTx(null);
              }
            }}
            onSubmit={handleSaveGoldTx}
            saving={savingGoldTx}
          />
        )}

        {goldSettingsModalOpen && (
          <GoldSettingsModal
            isOpen={goldSettingsModalOpen}
            goldSettings={goldSettings}
            knownPurities={goldPortfolio.knownPurities}
            onClose={() => {
              if (!savingGoldSettings) setGoldSettingsModalOpen(false);
            }}
            onSave={handleSaveGoldSettings}
            saving={savingGoldSettings}
          />
        )}

        {accountModalOpen && (
          <AccountDataModal
            isOpen={accountModalOpen}
            userEmail={userEmail}
            isDemoMode={isDemoMode}
            isOnline={isOnline}
            allExpenses={expenses}
            savingsGoals={savingsGoals}
            incomes={reconciledIncomes}
            goldTransactions={goldTransactions}
            workspaceSettings={workspaceSettings}
            displayCurrency={displayCurrency}
            exchangeRates={exchangeRates}
            onClose={() => {
              if (!changingPassword && !clearingData && !deletingAccount) {
                setAccountModalOpen(false);
              }
            }}
            onBackupExported={(msg) => showToast(msg)}
            onChangePassword={handleChangePassword}
            onClearData={handleClearData}
            onRestoreDemo={handleRestoreDemoData}
            onDeleteAccount={handleDeleteAccount}
            changingPassword={changingPassword}
            clearing={clearingData}
            deleting={deletingAccount}
          />
        )}

        {preferencesModalOpen && (
          <PreferencesModal
            isOpen={preferencesModalOpen}
            workspaceMode={workspaceMode}
            modules={modules || undefined}
            recordCounts={moduleRecordCounts}
            onSetModePreset={onSetModePreset}
            onToggleModule={onToggleModule}
            onClose={() => setPreferencesModalOpen(false)}
          />
        )}

        {isAnalyticsAdmin && analyticsModalOpen && (
          <UsageAnalyticsModal
            isOpen={analyticsModalOpen}
            isDark={theme === 'dark'}
            onClose={() => setAnalyticsModalOpen(false)}
          />
        )}
      </Suspense>
    </>
  );
}
