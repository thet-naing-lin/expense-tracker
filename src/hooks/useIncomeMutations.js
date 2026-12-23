import { useState } from 'react';
import {
  sanitizeExpensePayload,
  sanitizeIncomePayload,
} from '../lib/expenseService.js';
import { resolveTargetBudgetCycleForDate } from '../lib/expenses.js';
import { generateUuid } from '../lib/offlineDb.js';
import { trackEvent } from '../lib/usageTracker.js';
import {
  computeUpdatedBudgetSettings,
  getBudgetEntriesForTopUp,
  sortExpensesNewestFirst,
  sortIncomesNewestFirst,
} from '../lib/workspaceUtils.js';
import { notifyMutationOutcome } from './mutationHelpers.js';

export function useIncomeMutations({
  workspace,
  t,
  showToast,
  showConflictToast,
  todayDate,
  editingIncome,
  setIncomeModalOpen,
  setEditingIncome,
}) {
  const {
    isDemoMode,
    activeUserId,
    expenses,
    setExpenses,
    setIncomes,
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

  const [savingIncome, setSavingIncome] = useState(false);
  const [deletingIncomeId, setDeletingIncomeId] = useState(null);

  async function handleSaveIncome(payload) {
    setSavingIncome(true);
    try {
      const cleanIncome = sanitizeIncomePayload(payload);
      const now = new Date().toISOString();
      const savingsNote = (
        cleanIncome.note
          ? `${cleanIncome.source}: ${cleanIncome.note}`
          : `${cleanIncome.source} (savings split)`
      ).slice(0, 500);
      const budgetNote = (
        cleanIncome.note
          ? `${cleanIncome.source}: ${cleanIncome.note}`
          : `${cleanIncome.source} (spending split)`
      ).slice(0, 200);

      // 1. Linked Savings deposit
      const prevLinkedExpenseId =
        editingIncome?.linked_savings_expense_id || null;
      const existingExpenses = isDemoMode
        ? expenses
        : snapshotRef.current.expenses;
      const existingLinkedExpense = prevLinkedExpenseId
        ? existingExpenses.find((exp) => exp.id === prevLinkedExpenseId)
        : null;
      const hasPrevExpense = Boolean(existingLinkedExpense);
      let nextLinkedExpenseId = hasPrevExpense ? prevLinkedExpenseId : null;
      let nextExpenses = [...existingExpenses];
      const queuedOps = [];

      if (cleanIncome.saved_amount > 0) {
        const savingsPayload = sanitizeExpensePayload({
          amount: cleanIncome.saved_amount,
          currency: cleanIncome.currency,
          category: 'Savings',
          expense_date: cleanIncome.income_date,
          note: savingsNote,
          savings_type: 'deposit',
          savings_source: cleanIncome.savings_source,
          savings_goal_id: cleanIncome.savings_goal_id || null,
        });

        if (hasPrevExpense) {
          const updatedExp = {
            ...existingLinkedExpense,
            ...savingsPayload,
            updated_at: now,
          };
          nextExpenses = nextExpenses.map((exp) =>
            exp.id === prevLinkedExpenseId ? updatedExp : exp
          );
          if (!isDemoMode) {
            queuedOps.push({
              entity: 'expense',
              action: 'update',
              recordId: prevLinkedExpenseId,
              payload: savingsPayload,
              baseUpdatedAt: existingLinkedExpense.updated_at || null,
              clientUpdatedAt: now,
            });
          }
        } else {
          const newExpenseId = isDemoMode
            ? `demo-exp-${Date.now()}`
            : generateUuid();
          nextLinkedExpenseId = newExpenseId;
          const createdExp = {
            id: newExpenseId,
            user_id: isDemoMode ? 'demo-user' : activeUserId,
            ...savingsPayload,
            created_at: now,
            updated_at: now,
          };
          nextExpenses = [createdExp, ...nextExpenses];
          if (!isDemoMode) {
            queuedOps.push({
              entity: 'expense',
              action: 'create',
              recordId: newExpenseId,
              payload: savingsPayload,
              clientUpdatedAt: now,
            });
          }
        }
      } else if (hasPrevExpense) {
        nextExpenses = nextExpenses.filter(
          (exp) => exp.id !== prevLinkedExpenseId
        );
        nextLinkedExpenseId = null;
        if (!isDemoMode) {
          queuedOps.push({
            entity: 'expense',
            action: 'delete',
            recordId: prevLinkedExpenseId,
          });
        }
      }

      // 2. Linked Spending Budget entry
      const prevBudgetEntryId = editingIncome?.linked_budget_entry_id || null;
      const existingBudgetEntries = getBudgetEntriesForTopUp({
        isDemoMode,
        spendingBudgetEntries,
        snapshotSettings: snapshotRef.current.settings,
        spendingBudgetConfig,
        monthlySpendingBudget,
        monthlySpendingBudgetCurrency,
        displayCurrency,
        todayDate,
        shouldMaterializeLegacy: cleanIncome.spending_amount > 0,
      });
      const hasPrevBudgetEntry = Boolean(
        prevBudgetEntryId &&
          existingBudgetEntries.some((entry) => entry.id === prevBudgetEntryId)
      );
      let nextLinkedBudgetEntryId = hasPrevBudgetEntry
        ? prevBudgetEntryId
        : null;
      let nextBudgetEntries = existingBudgetEntries;
      let budgetChanged = false;

      if (cleanIncome.spending_amount > 0) {
        const targetCycle = resolveTargetBudgetCycleForDate(
          spendingBudgetConfig,
          cleanIncome.income_date,
          todayDate
        );
        if (hasPrevBudgetEntry) {
          nextBudgetEntries = existingBudgetEntries.map((entry) => {
            if (entry.id !== prevBudgetEntryId) return entry;
            const { cycle_id: _prevCycleId, ...rest } = entry;
            const movedCycle =
              (entry.cycle_id || null) !== (targetCycle.cycleId || null);
            return {
              ...rest,
              amount: cleanIncome.spending_amount,
              currency: cleanIncome.currency,
              entry_date: cleanIncome.income_date,
              note: budgetNote,
              ...(targetCycle.cycleId
                ? { cycle_id: targetCycle.cycleId }
                : {}),
              ...(movedCycle && targetCycle.closedAt
                ? { created_at: targetCycle.closedAt }
                : {}),
            };
          });
          budgetChanged = true;
        } else {
          nextLinkedBudgetEntryId = isDemoMode
            ? `budget-inc-${Date.now()}`
            : `budget-inc-${generateUuid()}`;
          nextBudgetEntries = [
            ...existingBudgetEntries,
            {
              id: nextLinkedBudgetEntryId,
              amount: cleanIncome.spending_amount,
              currency: cleanIncome.currency,
              entry_date: cleanIncome.income_date,
              note: budgetNote,
              created_at: targetCycle.closedAt || now,
              ...(targetCycle.cycleId
                ? { cycle_id: targetCycle.cycleId }
                : {}),
            },
          ];
          budgetChanged = true;
        }
      } else if (hasPrevBudgetEntry) {
        nextBudgetEntries = existingBudgetEntries.filter(
          (entry) => entry.id !== prevBudgetEntryId
        );
        nextLinkedBudgetEntryId = null;
        budgetChanged = true;
      }

      const budgetSettingsOverrides = budgetChanged
        ? computeUpdatedBudgetSettings({
            nextEntries: nextBudgetEntries,
            spendingBudgetConfig,
            todayDate,
            displayCurrency,
            exchangeRates,
          })
        : null;

      // 3. Final income record
      const finalIncomePayload = {
        ...cleanIncome,
        linked_savings_expense_id: nextLinkedExpenseId,
        linked_budget_entry_id: nextLinkedBudgetEntryId,
      };

      if (isDemoMode) {
        setExpenses(sortExpensesNewestFirst(nextExpenses));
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
        if (editingIncome) {
          setIncomes((prev) =>
            sortIncomesNewestFirst(
              prev.map((inc) =>
                inc.id === editingIncome.id
                  ? { ...inc, ...finalIncomePayload }
                  : inc
              )
            )
          );
        } else {
          setIncomes((prev) =>
            sortIncomesNewestFirst([
              {
                id: `demo-income-${Date.now()}`,
                user_id: 'demo-user',
                ...finalIncomePayload,
                created_at: now,
              },
              ...prev,
            ])
          );
        }
        const hasSplit =
          cleanIncome.saved_amount > 0 || cleanIncome.spending_amount > 0;
        trackEvent(
          editingIncome
            ? 'income/updated'
            : hasSplit
              ? 'income/created-split'
              : 'income/created',
          editingIncome ? 'Income Updated' : 'Income Created'
        );
        showToast(
          editingIncome
            ? t('toastIncomeUpdated')
            : hasSplit
              ? t('toastIncomeRecordedSplit')
              : t('toastIncomeRecorded')
        );
        setIncomeModalOpen(false);
        setEditingIncome(null);
        return;
      }

      const incomeId = editingIncome ? editingIncome.id : generateUuid();
      const nextIncomeRecord = editingIncome
        ? { ...editingIncome, ...finalIncomePayload, updated_at: now }
        : {
            id: incomeId,
            user_id: activeUserId,
            ...finalIncomePayload,
            created_at: now,
            updated_at: now,
          };

      const nextIncomes = editingIncome
        ? snapshotRef.current.incomes.map((inc) =>
            inc.id === incomeId ? nextIncomeRecord : inc
          )
        : [nextIncomeRecord, ...snapshotRef.current.incomes];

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

      queuedOps.push({
        entity: 'income',
        action: editingIncome ? 'update' : 'create',
        recordId: incomeId,
        payload: finalIncomePayload,
        baseUpdatedAt: editingIncome?.updated_at || null,
        clientUpdatedAt: now,
      });

      const { synced, conflicts } = await commitHybridWrite({
        nextSnapshot: {
          ...snapshotRef.current,
          expenses: nextExpenses,
          incomes: nextIncomes,
          settings: nextSettings,
        },
        ops: queuedOps,
        fromServerSettings: Boolean(budgetSettingsOverrides),
      });

      const hasSplit =
        cleanIncome.saved_amount > 0 || cleanIncome.spending_amount > 0;
      trackEvent(
        editingIncome
          ? 'income/updated'
          : hasSplit
            ? 'income/created-split'
            : 'income/created',
        editingIncome ? 'Income Updated' : 'Income Created'
      );
      notifyMutationOutcome({
        synced,
        conflicts,
        successMessage: editingIncome
          ? t('toastIncomeUpdated')
          : hasSplit
            ? t('toastIncomeRecordedSplit')
            : t('toastIncomeRecorded'),
        t,
        showToast,
        showConflictToast,
      });
      setIncomeModalOpen(false);
      setEditingIncome(null);
    } finally {
      setSavingIncome(false);
    }
  }

  async function handleDeleteIncome(income) {
    setDeletingIncomeId(income.id);
    try {
      if (isDemoMode) {
        setIncomes((prev) => prev.filter((item) => item.id !== income.id));
        if (
          income.linked_savings_expense_id &&
          expenses.some((exp) => exp.id === income.linked_savings_expense_id)
        ) {
          setExpenses((prev) =>
            prev.filter((exp) => exp.id !== income.linked_savings_expense_id)
          );
        }
        if (
          income.linked_budget_entry_id &&
          spendingBudgetEntries.some(
            (entry) => entry.id === income.linked_budget_entry_id
          )
        ) {
          const nextEntries = spendingBudgetEntries.filter(
            (entry) => entry.id !== income.linked_budget_entry_id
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
        trackEvent('income/deleted', 'Income Deleted');
        showToast(t('toastIncomeDeleted'));
        return;
      }

      const queuedOps = [
        {
          entity: 'income',
          action: 'delete',
          recordId: income.id,
        },
      ];

      const nextIncomes = snapshotRef.current.incomes.filter(
        (item) => item.id !== income.id
      );
      let nextExpenses = snapshotRef.current.expenses;
      if (
        income.linked_savings_expense_id &&
        nextExpenses.some((exp) => exp.id === income.linked_savings_expense_id)
      ) {
        nextExpenses = nextExpenses.filter(
          (exp) => exp.id !== income.linked_savings_expense_id
        );
        queuedOps.push({
          entity: 'expense',
          action: 'delete',
          recordId: income.linked_savings_expense_id,
        });
      }

      let nextSettings = snapshotRef.current.settings;
      const existingEntries =
        nextSettings?.spending_budget_entries || spendingBudgetEntries;
      let budgetUpdated = false;
      if (
        income.linked_budget_entry_id &&
        existingEntries.some(
          (entry) => entry.id === income.linked_budget_entry_id
        )
      ) {
        const nextEntries = existingEntries.filter(
          (entry) => entry.id !== income.linked_budget_entry_id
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
          incomes: nextIncomes,
          expenses: nextExpenses,
          settings: nextSettings,
        },
        ops: queuedOps,
        fromServerSettings: budgetUpdated,
      });

      trackEvent('income/deleted', 'Income Deleted');
      notifyMutationOutcome({
        synced,
        successMessage: t('toastIncomeDeleted'),
        t,
        showToast,
      });
    } catch (err) {
      showToast(err?.message || t('errDeleteIncome'), 'error');
    } finally {
      setDeletingIncomeId(null);
    }
  }

  return {
    savingIncome,
    deletingIncomeId,
    handleSaveIncome,
    handleDeleteIncome,
  };
}
