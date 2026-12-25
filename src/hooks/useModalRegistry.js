import { useCallback, useState } from 'react';

/**
 * Manages modal open/editing state and launch callbacks across the workspace.
 */
export function useModalRegistry({ reconciledIncomes }) {
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [presetExpenseDraft, setPresetExpenseDraft] = useState(null);
  const [selectedCategoryOverride, setSelectedCategoryOverride] = useState(null);

  const [categoriesModalOpen, setCategoriesModalOpen] = useState(false);
  const [categoriesOpenedFromExpense, setCategoriesOpenedFromExpense] =
    useState(false);

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);

  const [monthlyGoalModalOpen, setMonthlyGoalModalOpen] = useState(false);

  const [monthlyBudgetModalOpen, setMonthlyBudgetModalOpen] = useState(false);
  const [endCycleModalOpen, setEndCycleModalOpen] = useState(false);
  const [monthlyBudgetInitialMode, setMonthlyBudgetInitialMode] = useState('set');
  const [monthlyBudgetPresetDate, setMonthlyBudgetPresetDate] = useState(null);
  const [monthlyBudgetWeekRange, setMonthlyBudgetWeekRange] = useState(null);
  const [monthlyBudgetInitialEntryId, setMonthlyBudgetInitialEntryId] =
    useState(null);

  const [currencyModalOpen, setCurrencyModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportModalTab, setExportModalTab] = useState('export');
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [preferencesModalOpen, setPreferencesModalOpen] = useState(false);
  const [analyticsModalOpen, setAnalyticsModalOpen] = useState(false);

  const [incomeModalOpen, setIncomeModalOpen] = useState(false);
  const [editingIncome, setEditingIncome] = useState(null);

  const [goldTxModalOpen, setGoldTxModalOpen] = useState(false);
  const [goldTxInitialType, setGoldTxInitialType] = useState('buy');
  const [editingGoldTx, setEditingGoldTx] = useState(null);
  const [goldSettingsModalOpen, setGoldSettingsModalOpen] = useState(false);

  const handleOpenBuyGold = useCallback(() => {
    setEditingGoldTx(null);
    setGoldTxInitialType('buy');
    setGoldTxModalOpen(true);
  }, []);

  const handleOpenSellGold = useCallback(() => {
    setEditingGoldTx(null);
    setGoldTxInitialType('sell');
    setGoldTxModalOpen(true);
  }, []);

  const handleEditGoldTx = useCallback((tx) => {
    setEditingGoldTx(tx);
    setGoldTxInitialType(tx.tx_type || 'buy');
    setGoldTxModalOpen(true);
  }, []);

  const handleOpenGoldSettings = useCallback(() => {
    setGoldSettingsModalOpen(true);
  }, []);

  const handleOpenBudgetModal = useCallback(
    (
      initialMode = 'set',
      presetDate = null,
      weekRange = null,
      entryId = null
    ) => {
      setMonthlyBudgetInitialMode(initialMode);
      setMonthlyBudgetPresetDate(presetDate);
      setMonthlyBudgetWeekRange(weekRange);
      setMonthlyBudgetInitialEntryId(entryId);
      setMonthlyBudgetModalOpen(true);
    },
    []
  );

  const handleOpenIncomeModal = useCallback(
    (income = null) => {
      if (income && !income.nativeEvent) {
        const reconciled =
          reconciledIncomes.find((item) => item.id === income.id) || income;
        setEditingIncome(reconciled);
      } else {
        setEditingIncome(null);
      }
      setIncomeModalOpen(true);
    },
    [reconciledIncomes]
  );

  const handleEditBudgetEntryFromList = useCallback(
    (budgetListItem) => {
      const entryId = budgetListItem?.budget_entry_id;
      if (!entryId) return;
      if (entryId.startsWith('budget-inc-')) {
        const linkedIncome = reconciledIncomes.find(
          (inc) => inc.linked_budget_entry_id === entryId
        );
        if (linkedIncome) {
          handleOpenIncomeModal(linkedIncome);
          return;
        }
      }
      handleOpenBudgetModal('add', budgetListItem.expense_date, null, entryId);
    },
    [handleOpenBudgetModal, handleOpenIncomeModal, reconciledIncomes]
  );

  const handleOpenAddModal = useCallback((preset = null) => {
    setEditingExpense(null);
    setSelectedCategoryOverride(null);
    setPresetExpenseDraft(preset && !preset.nativeEvent ? preset : null);
    setExpenseModalOpen(true);
  }, []);

  const handleOpenEditModal = useCallback((expense) => {
    setEditingExpense(expense);
    setSelectedCategoryOverride(null);
    setPresetExpenseDraft(null);
    setExpenseModalOpen(true);
  }, []);

  return {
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
    setExportModalTab,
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
    handleOpenBuyGold,
    handleOpenSellGold,
    handleEditGoldTx,
    handleOpenGoldSettings,
    handleOpenBudgetModal,
    handleEditBudgetEntryFromList,
    handleOpenAddModal,
    handleOpenEditModal,
    handleOpenIncomeModal,
  };
}
