import { useState } from 'react';
import {
  sanitizeExpensePayload,
  sanitizeSavingsGoalPayload,
} from '../lib/expenseService.js';
import { resolveTargetBudgetCycleForDate } from '../lib/expenses.js';
import { generateUuid } from '../lib/offlineDb.js';
import {
  computeUpdatedBudgetSettings,
  findLinkedBudgetEntryId,
  getBudgetEntriesForTopUp,
  sortExpensesNewestFirst,
  sortIncomesNewestFirst,
  syncLinkedIncomesForEditedExpense,
} from '../lib/workspaceUtils.js';
import { notifyMutationOutcome } from './mutationHelpers.js';

export function useExpenseAndGoalMutations({
  workspace,
  t,
  showToast,
  showConflictToast,
  todayDate,
  editingGoal,
  setGoalModalOpen,
  setEditingGoal,
  editingExpense,
  setExpenseModalOpen,
  setEditingExpense,
  setPresetExpenseDraft,
}) {
  const {
    isDemoMode,
    activeUserId,
    expenses,
    setExpenses,
    incomes,
    setIncomes,
    savingsGoals,
    setSavingsGoals,
    setGoldTransactions,
    displayCurrency,
    exchangeRates,
    monthlySpendingBudget,
    setMonthlySpendingBudget,
    monthlySpendingBudgetCurrency,
    setMonthlySpendingBudgetCurrency,
    spendingBudgetConfig,
    spendingBudgetEntries,
    setSpendingBudgetEntries,
    snapshotRef,
    lastSyncedSettingsRef,
    commitHybridWrite,
    buildNextSettings,
  } = workspace;

  const [savingGoal, setSavingGoal] = useState(false);
  const [deletingGoalId, setDeletingGoalId] = useState(null);
  const [savingExpense, setSavingExpense] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  async function handleSaveGoal(payload) {
    setSavingGoal(true);
    try {
      const clean = sanitizeSavingsGoalPayload(payload);
      const now = new Date().toISOString();

      if (isDemoMode) {
        if (editingGoal) {
          setSavingsGoals((prev) =>
            prev.map((g) => (g.id === editingGoal.id ? { ...g, ...clean } : g))
          );
          showToast(t('toastGoalUpdated'));
        } else {
          const created = {
            id: `goal-${Date.now()}`,
            user_id: 'demo-user',
            ...clean,
            created_at: now,
          };
          setSavingsGoals((prev) => [...prev, created]);
          showToast(t('toastGoalCreated'));
        }
        setGoalModalOpen(false);
        setEditingGoal(null);
        return;
      }

      const goalId = editingGoal ? editingGoal.id : generateUuid();
      const nextGoal = editingGoal
        ? { ...editingGoal, ...clean, updated_at: now }
        : {
            id: goalId,
            user_id: activeUserId,
            ...clean,
            created_at: now,
            updated_at: now,
          };

      const nextGoals = editingGoal
        ? snapshotRef.current.savingsGoals.map((g) =>
            g.id === goalId ? nextGoal : g
          )
        : [...snapshotRef.current.savingsGoals, nextGoal];

      const { synced, conflicts } = await commitHybridWrite({
        nextSnapshot: {
          ...snapshotRef.current,
          savingsGoals: nextGoals,
        },
        ops: [
          {
            entity: 'savings_goal',
            action: editingGoal ? 'update' : 'create',
            recordId: goalId,
            payload: clean,
            baseUpdatedAt: editingGoal?.updated_at || null,
            clientUpdatedAt: now,
          },
        ],
      });

      setGoalModalOpen(false);
      setEditingGoal(null);
      notifyMutationOutcome({
        synced,
        conflicts,
        successMessage: editingGoal
          ? t('toastGoalUpdated')
          : t('toastGoalCreated'),
        t,
        showToast,
        showConflictToast,
      });
    } finally {
      setSavingGoal(false);
    }
  }

  async function handleDeleteGoal(goalId) {
    setDeletingGoalId(goalId);
    try {
      if (isDemoMode) {
        setSavingsGoals((prev) => prev.filter((g) => g.id !== goalId));
        setExpenses((prev) =>
          prev.map((e) =>
            e.savings_goal_id === goalId ? { ...e, savings_goal_id: null } : e
          )
        );
        setIncomes((prev) =>
          prev.map((inc) =>
            inc.savings_goal_id === goalId
              ? { ...inc, savings_goal_id: null }
              : inc
          )
        );
        setGoldTransactions((prev) =>
          prev.map((g) =>
            g.savings_goal_id === goalId ? { ...g, savings_goal_id: null } : g
          )
        );
        showToast(t('toastGoalDeleted'));
        return;
      }

      const nextGoals = snapshotRef.current.savingsGoals.filter(
        (g) => g.id !== goalId
      );
      const nextExpenses = snapshotRef.current.expenses.map((e) =>
        e.savings_goal_id === goalId ? { ...e, savings_goal_id: null } : e
      );
      const nextIncomes = snapshotRef.current.incomes.map((inc) =>
        inc.savings_goal_id === goalId
          ? { ...inc, savings_goal_id: null }
          : inc
      );
      const nextGoldTransactions = (
        snapshotRef.current.goldTransactions || []
      ).map((g) =>
        g.savings_goal_id === goalId ? { ...g, savings_goal_id: null } : g
      );

      const { synced } = await commitHybridWrite({
        nextSnapshot: {
          ...snapshotRef.current,
          savingsGoals: nextGoals,
          expenses: nextExpenses,
          incomes: nextIncomes,
          goldTransactions: nextGoldTransactions,
        },
        ops: [
          {
            entity: 'savings_goal',
            action: 'delete',
            recordId: goalId,
          },
        ],
      });

      notifyMutationOutcome({
        synced,
        successMessage: t('toastGoalDeletedPreserved'),
        t,
        showToast,
      });
    } catch (err) {
      showToast(err?.message || t('errDeleteGoal'), 'error');
    } finally {
      setDeletingGoalId(null);
    }
  }

  async function handleSaveExpense(payload) {
    setSavingExpense(true);
    try {
      const {
        alsoRecordExpense = false,
        withdrawalExpenseCategory = null,
        alsoAddToBudget = false,
        ...rawExpensePayload
      } = payload || {};
      const clean = sanitizeExpensePayload(rawExpensePayload);
      const ts = Date.now();
      const now = new Date(ts).toISOString();
      const expenseId = editingExpense
        ? editingExpense.id
        : isDemoMode
          ? `demo-${ts}`
          : generateUuid();

      const isNewWithdrawal =
        !editingExpense &&
        clean.category === 'Savings' &&
        clean.savings_type === 'withdrawal';
      const shouldRecordLinkedSpend =
        isNewWithdrawal &&
        Boolean(alsoRecordExpense) &&
        Boolean(withdrawalExpenseCategory) &&
        withdrawalExpenseCategory !== 'Savings';
      const shouldAddToBudget = isNewWithdrawal && Boolean(alsoAddToBudget);

      const goalName = clean.savings_goal_id
        ? savingsGoals.find((g) => g.id === clean.savings_goal_id)?.name || null
        : null;
      const defaultWithdrawalRefNote = goalName
        ? t('fromSavingsGoalNote', { goal: goalName })
        : t('fromSavingsWithdrawalNote');
      const linkedSpendNote = (clean.note || defaultWithdrawalRefNote).slice(
        0,
        500
      );
      const linkedBudgetNote = (
        clean.note
          ? `${defaultWithdrawalRefNote}: ${clean.note}`
          : defaultWithdrawalRefNote
      ).slice(0, 200);

      const linkedSpendPayload = shouldRecordLinkedSpend
        ? sanitizeExpensePayload({
            amount: clean.amount,
            currency: clean.currency,
            category: withdrawalExpenseCategory,
            expense_date: clean.expense_date,
            note: linkedSpendNote,
          })
        : null;

      const existingBudgetEntries = getBudgetEntriesForTopUp({
        isDemoMode,
        spendingBudgetEntries,
        snapshotSettings: snapshotRef.current.settings,
        spendingBudgetConfig,
        monthlySpendingBudget,
        monthlySpendingBudgetCurrency,
        displayCurrency,
        todayDate,
        shouldMaterializeLegacy: shouldAddToBudget,
      });
      let budgetSettingsOverrides = null;

      if (shouldAddToBudget) {
        const targetCycle = resolveTargetBudgetCycleForDate(
          spendingBudgetConfig,
          clean.expense_date,
          todayDate
        );
        const nextBudgetEntries = [
          ...existingBudgetEntries,
          {
            id: `budget-sav-${expenseId}`,
            amount: clean.amount,
            currency: clean.currency,
            entry_date: clean.expense_date,
            note: linkedBudgetNote,
            created_at: targetCycle.closedAt || now,
            ...(targetCycle.cycleId ? { cycle_id: targetCycle.cycleId } : {}),
          },
        ];
        budgetSettingsOverrides = computeUpdatedBudgetSettings({
          nextEntries: nextBudgetEntries,
          spendingBudgetConfig,
          todayDate,
          displayCurrency,
          exchangeRates,
        });
      } else if (editingExpense) {
        const allExpensesList = isDemoMode
          ? expenses
          : snapshotRef.current.expenses;
        const linkedBudgetId = findLinkedBudgetEntryId(
          existingBudgetEntries,
          editingExpense,
          allExpensesList
        );
        if (linkedBudgetId) {
          const keepsWithdrawal =
            clean.category === 'Savings' && clean.savings_type === 'withdrawal';
          const targetCycle = keepsWithdrawal
            ? resolveTargetBudgetCycleForDate(
                spendingBudgetConfig,
                clean.expense_date,
                todayDate
              )
            : null;
          const nextBudgetEntries = keepsWithdrawal
            ? existingBudgetEntries.map((entry) => {
                if (entry.id !== linkedBudgetId) return entry;
                const { cycle_id: _prevCycleId, ...rest } = entry;
                const movedCycle =
                  (entry.cycle_id || null) !== (targetCycle.cycleId || null);
                return {
                  ...rest,
                  amount: clean.amount,
                  currency: clean.currency,
                  entry_date: clean.expense_date,
                  note: linkedBudgetNote,
                  ...(targetCycle.cycleId
                    ? { cycle_id: targetCycle.cycleId }
                    : {}),
                  ...(movedCycle && targetCycle.closedAt
                    ? { created_at: targetCycle.closedAt }
                    : {}),
                };
              })
            : existingBudgetEntries.filter(
                (entry) => entry.id !== linkedBudgetId
              );
          budgetSettingsOverrides = computeUpdatedBudgetSettings({
            nextEntries: nextBudgetEntries,
            spendingBudgetConfig,
            todayDate,
            displayCurrency,
            exchangeRates,
          });
        }
      }

      const withdrawalToastKey =
        shouldRecordLinkedSpend && shouldAddToBudget
          ? 'toastWithdrawalExpenseBudgetAdded'
          : shouldRecordLinkedSpend
            ? 'toastWithdrawalAndExpenseAdded'
            : shouldAddToBudget
              ? 'toastWithdrawalAndBudgetAdded'
              : isDemoMode
                ? 'toastWithdrawalAdded'
                : 'toastWithdrawalSaved';

      if (isDemoMode) {
        if (editingExpense) {
          setExpenses((prev) =>
            sortExpensesNewestFirst(
              prev.map((item) =>
                item.id === editingExpense.id ? { ...item, ...clean } : item
              )
            )
          );
          const { changed: incomeChanged, nextIncomes } =
            syncLinkedIncomesForEditedExpense(
              incomes,
              editingExpense.id,
              clean,
              now
            );
          if (incomeChanged) {
            setIncomes(sortIncomesNewestFirst(nextIncomes));
          }
          showToast(t('toastEntryUpdated'));
        } else {
          const created = {
            id: expenseId,
            user_id: 'demo-user',
            ...clean,
            created_at: now,
          };
          const additions = [created];
          if (linkedSpendPayload) {
            additions.unshift({
              id: `demo-spend-${ts}`,
              user_id: 'demo-user',
              ...linkedSpendPayload,
              created_at: new Date(ts + 1).toISOString(),
            });
          }
          setExpenses((prev) => sortExpensesNewestFirst([...additions, ...prev]));
          showToast(
            clean.category === 'Savings'
              ? clean.savings_type === 'withdrawal'
                ? t(withdrawalToastKey)
                : t('toastDepositAdded')
              : t('toastExpenseAdded')
          );
        }
        if (budgetSettingsOverrides) {
          setSpendingBudgetEntries(
            budgetSettingsOverrides.spending_budget_entries
          );
          setMonthlySpendingBudget(
            budgetSettingsOverrides.monthly_spending_budget
          );
          setMonthlySpendingBudgetCurrency(
            budgetSettingsOverrides.monthly_spending_budget_currency
          );
        }
        setExpenseModalOpen(false);
        setEditingExpense(null);
        setPresetExpenseDraft(null);
        return;
      }

      const nextExpense = editingExpense
        ? { ...editingExpense, ...clean, updated_at: now }
        : {
            id: expenseId,
            user_id: activeUserId,
            ...clean,
            created_at: now,
            updated_at: now,
          };

      const queuedOps = [
        {
          entity: 'expense',
          action: editingExpense ? 'update' : 'create',
          recordId: expenseId,
          payload: clean,
          baseUpdatedAt: editingExpense?.updated_at || null,
          clientUpdatedAt: now,
        },
      ];

      let nextExpenses = editingExpense
        ? snapshotRef.current.expenses.map((item) =>
            item.id === expenseId ? nextExpense : item
          )
        : [nextExpense, ...snapshotRef.current.expenses];

      if (linkedSpendPayload) {
        const spendId = generateUuid();
        const spendTime = new Date(ts + 1).toISOString();
        const createdSpend = {
          id: spendId,
          user_id: activeUserId,
          ...linkedSpendPayload,
          created_at: spendTime,
          updated_at: spendTime,
        };
        nextExpenses = [createdSpend, ...nextExpenses];
        queuedOps.push({
          entity: 'expense',
          action: 'create',
          recordId: spendId,
          payload: linkedSpendPayload,
          baseUpdatedAt: null,
          clientUpdatedAt: spendTime,
        });
      }

      let nextSettings = snapshotRef.current.settings;
      if (budgetSettingsOverrides) {
        nextSettings = buildNextSettings(budgetSettingsOverrides);
        queuedOps.push({
          entity: 'user_settings',
          action: 'upsert',
          payload: nextSettings,
          baseData:
            lastSyncedSettingsRef.current || snapshotRef.current.settings,
          changedKeys: [
            'spending_budget_config',
            'spending_budget_entries',
            'monthly_spending_budget',
            'monthly_spending_budget_currency',
          ],
          clientUpdatedAt: nextSettings.updated_at,
        });
      }

      const linkedIncomeSync = editingExpense
        ? syncLinkedIncomesForEditedExpense(
            snapshotRef.current.incomes || [],
            expenseId,
            clean,
            now
          )
        : {
            changed: false,
            nextIncomes: snapshotRef.current.incomes,
            updatedOps: [],
          };

      if (linkedIncomeSync.updatedOps.length > 0) {
        queuedOps.push(...linkedIncomeSync.updatedOps);
      }

      const { synced, conflicts } = await commitHybridWrite({
        nextSnapshot: {
          ...snapshotRef.current,
          expenses: nextExpenses,
          ...(linkedIncomeSync.changed
            ? { incomes: linkedIncomeSync.nextIncomes }
            : {}),
          settings: nextSettings,
        },
        ops: queuedOps,
        fromServerSettings: Boolean(budgetSettingsOverrides),
      });

      setExpenseModalOpen(false);
      setEditingExpense(null);
      setPresetExpenseDraft(null);

      notifyMutationOutcome({
        synced,
        conflicts,
        successMessage: editingExpense
          ? t('toastEntryUpdated')
          : clean.category === 'Savings'
            ? clean.savings_type === 'withdrawal'
              ? t(withdrawalToastKey)
              : t('toastDepositSaved')
            : t('toastExpenseSaved'),
        t,
        showToast,
        showConflictToast,
      });
    } finally {
      setSavingExpense(false);
    }
  }

  async function handleDeleteExpense(expenseId) {
    setDeletingId(expenseId);
    try {
      if (isDemoMode) {
        const deletedExpense = expenses.find((item) => item.id === expenseId);
        setExpenses((prev) => prev.filter((item) => item.id !== expenseId));
        setIncomes((prev) =>
          prev.map((inc) =>
            inc.linked_savings_expense_id === expenseId
              ? { ...inc, linked_savings_expense_id: null }
              : inc
          )
        );
        const linkedBudgetId = findLinkedBudgetEntryId(
          spendingBudgetEntries,
          deletedExpense || { id: expenseId },
          expenses
        );
        if (linkedBudgetId) {
          const nextEntries = spendingBudgetEntries.filter(
            (entry) => entry.id !== linkedBudgetId
          );
          const budgetOverrides = computeUpdatedBudgetSettings({
            nextEntries,
            spendingBudgetConfig,
            todayDate,
            displayCurrency,
            exchangeRates,
          });
          setSpendingBudgetEntries(budgetOverrides.spending_budget_entries);
          setMonthlySpendingBudget(budgetOverrides.monthly_spending_budget);
          setMonthlySpendingBudgetCurrency(
            budgetOverrides.monthly_spending_budget_currency
          );
        }
        showToast(t('toastEntryDeleted'));
        return;
      }

      const deletedExpense = snapshotRef.current.expenses.find(
        (item) => item.id === expenseId
      );
      const nextExpenses = snapshotRef.current.expenses.filter(
        (item) => item.id !== expenseId
      );
      const nextIncomes = snapshotRef.current.incomes.map((inc) =>
        inc.linked_savings_expense_id === expenseId
          ? { ...inc, linked_savings_expense_id: null }
          : inc
      );

      const queuedOps = [
        {
          entity: 'expense',
          action: 'delete',
          recordId: expenseId,
        },
      ];

      let nextSettings = snapshotRef.current.settings;
      const existingEntries =
        nextSettings?.spending_budget_entries || spendingBudgetEntries;
      const linkedBudgetId = findLinkedBudgetEntryId(
        existingEntries,
        deletedExpense || { id: expenseId },
        snapshotRef.current.expenses
      );
      let budgetUpdated = false;
      if (linkedBudgetId) {
        const nextEntries = existingEntries.filter(
          (entry) => entry.id !== linkedBudgetId
        );
        const budgetOverrides = computeUpdatedBudgetSettings({
          nextEntries,
          spendingBudgetConfig,
          todayDate,
          displayCurrency,
          exchangeRates,
        });
        nextSettings = buildNextSettings(budgetOverrides);
        budgetUpdated = true;
        queuedOps.push({
          entity: 'user_settings',
          action: 'upsert',
          payload: nextSettings,
          baseData:
            lastSyncedSettingsRef.current || snapshotRef.current.settings,
          changedKeys: [
            'spending_budget_config',
            'spending_budget_entries',
            'monthly_spending_budget',
            'monthly_spending_budget_currency',
          ],
          clientUpdatedAt: nextSettings.updated_at,
        });
      }

      const { synced } = await commitHybridWrite({
        nextSnapshot: {
          ...snapshotRef.current,
          expenses: nextExpenses,
          incomes: nextIncomes,
          settings: nextSettings,
        },
        ops: queuedOps,
        fromServerSettings: budgetUpdated,
      });

      notifyMutationOutcome({
        synced,
        successMessage: t('toastEntryDeleted'),
        t,
        showToast,
      });
    } catch (err) {
      showToast(err?.message || t('errDeleteEntry'), 'error');
    } finally {
      setDeletingId(null);
    }
  }

  return {
    savingGoal,
    deletingGoalId,
    savingExpense,
    deletingId,
    handleSaveGoal,
    handleDeleteGoal,
    handleSaveExpense,
    handleDeleteExpense,
  };
}
