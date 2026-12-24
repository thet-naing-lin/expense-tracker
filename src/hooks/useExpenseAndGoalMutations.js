import { useState } from 'react';
import { convertAmount, formatMoney } from '../lib/currency.js';
import {
  sanitizeExpensePayload,
  sanitizeIncomePayload,
  sanitizeSavingsGoalPayload,
} from '../lib/expenseService.js';
import {
  getIncomeUnallocatedAmount,
  resolveActiveBudgetPeriod,
  resolveTargetBudgetCycleForDate,
  sumBudgetEntriesInPeriod,
} from '../lib/expenses.js';
import { generateUuid } from '../lib/offlineDb.js';
import { trackEvent } from '../lib/usageTracker.js';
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
          trackEvent('savings-goal/updated', 'Savings Goal Updated');
          showToast(t('toastGoalUpdated'));
        } else {
          const created = {
            id: `goal-${Date.now()}`,
            user_id: 'demo-user',
            ...clean,
            created_at: now,
          };
          setSavingsGoals((prev) => [...prev, created]);
          trackEvent('savings-goal/created', 'Savings Goal Created');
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
      trackEvent(
        editingGoal ? 'savings-goal/updated' : 'savings-goal/created',
        editingGoal ? 'Savings Goal Updated' : 'Savings Goal Created'
      );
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
        trackEvent('savings-goal/deleted', 'Savings Goal Deleted');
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

      trackEvent('savings-goal/deleted', 'Savings Goal Deleted');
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
        alsoDeductFromBudget = false,
        depositIncomeMode = 'none',
        depositIncomeSource = '',
        depositIncomeTotalAmount = null,
        depositLinkedIncomeId = null,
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

      const isNewDeposit =
        !editingExpense &&
        clean.category === 'Savings' &&
        clean.savings_type === 'deposit';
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
      const shouldDeductFromBudget =
        isNewDeposit &&
        depositIncomeMode === 'none' &&
        Boolean(alsoDeductFromBudget);
      const shouldAdjustBudget = shouldAddToBudget || shouldDeductFromBudget;

      const goalName = clean.savings_goal_id
        ? savingsGoals.find((g) => g.id === clean.savings_goal_id)?.name || null
        : null;
      const defaultWithdrawalRefNote = goalName
        ? t('fromSavingsGoalNote', { goal: goalName })
        : t('fromSavingsWithdrawalNote');
      const defaultDepositRefNote = goalName
        ? t('toSavingsGoalNote', { goal: goalName })
        : t('toSavingsDepositNote');
      const linkedSpendNote = (clean.note || defaultWithdrawalRefNote).slice(
        0,
        500
      );
      const linkedBudgetNote = (
        clean.note
          ? `${defaultWithdrawalRefNote}: ${clean.note}`
          : defaultWithdrawalRefNote
      ).slice(0, 200);
      const linkedDepositBudgetNote = (
        clean.note
          ? `${defaultDepositRefNote}: ${clean.note}`
          : defaultDepositRefNote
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
        shouldMaterializeLegacy: shouldAdjustBudget,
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
      } else if (shouldDeductFromBudget) {
        const targetCycle = resolveTargetBudgetCycleForDate(
          spendingBudgetConfig,
          clean.expense_date,
          todayDate
        );
        const activePeriod = resolveActiveBudgetPeriod(
          spendingBudgetConfig,
          todayDate,
          existingBudgetEntries
            .filter(
              (item) =>
                !item?.cycle_id ||
                (spendingBudgetConfig?.cycle_id &&
                  item.cycle_id === spendingBudgetConfig.cycle_id)
            )
            .map((item) => item.entry_date)
        );
        const archivedCycle = targetCycle.isArchived
          ? (spendingBudgetConfig?.history || []).find(
              (c) => c.id === targetCycle.cycleId
            )
          : null;
        const cycleStart = archivedCycle?.start_date || activePeriod.startDate;
        const cycleEnd = archivedCycle?.end_date || activePeriod.endDate;
        const currentBudgetTotal = sumBudgetEntriesInPeriod(
          existingBudgetEntries,
          cycleStart,
          cycleEnd,
          displayCurrency,
          exchangeRates,
          {
            cycleId: targetCycle.cycleId,
            startedAt: archivedCycle
              ? archivedCycle.started_at || null
              : spendingBudgetConfig?.started_at || null,
            closedAt: archivedCycle ? archivedCycle.closed_at || null : null,
          }
        );
        const deductInDisplay = convertAmount(
          clean.amount,
          clean.currency,
          displayCurrency,
          exchangeRates
        );
        if (deductInDisplay > currentBudgetTotal + 0.01) {
          throw new Error(
            t('deductExceedsTotalBudgetError', {
              available: formatMoney(
                Math.max(0, currentBudgetTotal),
                displayCurrency
              ),
            })
          );
        }
        const nextBudgetEntries = [
          ...existingBudgetEntries,
          {
            id: `budget-sav-${expenseId}`,
            amount: Number((-clean.amount).toFixed(4)),
            currency: clean.currency,
            entry_date: clean.expense_date,
            note: linkedDepositBudgetNote,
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
          const existingLinkedEntry = existingBudgetEntries.find(
            (entry) => entry.id === linkedBudgetId
          );
          const isLinkedDeduction = Number(existingLinkedEntry?.amount || 0) < 0;
          const keepsLink = isLinkedDeduction
            ? clean.category === 'Savings' && clean.savings_type === 'deposit'
            : clean.category === 'Savings' &&
              clean.savings_type === 'withdrawal';
          const targetCycle = keepsLink
            ? resolveTargetBudgetCycleForDate(
                spendingBudgetConfig,
                clean.expense_date,
                todayDate
              )
            : null;
          const nextBudgetEntries = keepsLink
            ? existingBudgetEntries.map((entry) => {
                if (entry.id !== linkedBudgetId) return entry;
                const { cycle_id: _prevCycleId, ...rest } = entry;
                const movedCycle =
                  (entry.cycle_id || null) !== (targetCycle.cycleId || null);
                return {
                  ...rest,
                  amount: isLinkedDeduction
                    ? Number((-clean.amount).toFixed(4))
                    : clean.amount,
                  currency: clean.currency,
                  entry_date: clean.expense_date,
                  note: isLinkedDeduction
                    ? linkedDepositBudgetNote
                    : linkedBudgetNote,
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

      const existingIncomesList = isDemoMode
        ? incomes
        : snapshotRef.current.incomes || [];
      let depositLinkedIncomeRecord = null;
      let depositLinkedIncomeAction = null;
      let depositLinkedIncomePayload = null;
      let depositLinkedIncomeBaseUpdatedAt = null;

      if (isNewDeposit && depositIncomeMode === 'new_income') {
        const parsedTotal = Number(depositIncomeTotalAmount);
        const incomeTotal =
          Number.isFinite(parsedTotal) && parsedTotal >= clean.amount
            ? parsedTotal
            : clean.amount;
        const cleanIncomePayload = sanitizeIncomePayload({
          amount: incomeTotal,
          currency: clean.currency,
          source: depositIncomeSource || 'Pocket Money',
          income_date: clean.expense_date,
          note: clean.note,
          saved_amount: clean.amount,
          spending_amount: 0,
          savings_source: clean.savings_source,
          savings_goal_id: clean.savings_goal_id || null,
          linked_savings_expense_id: expenseId,
          linked_budget_entry_id: null,
        });
        if (!clean.note) {
          clean.note = `${cleanIncomePayload.source} (savings split)`.slice(
            0,
            500
          );
        }
        const newIncomeId = isDemoMode
          ? `demo-income-${ts}`
          : generateUuid();
        depositLinkedIncomeAction = 'create';
        depositLinkedIncomePayload = cleanIncomePayload;
        depositLinkedIncomeRecord = {
          id: newIncomeId,
          user_id: isDemoMode ? 'demo-user' : activeUserId,
          ...cleanIncomePayload,
          created_at: now,
          updated_at: now,
        };
      } else if (isNewDeposit && depositIncomeMode === 'existing_income') {
        const targetIncome = existingIncomesList.find(
          (inc) => inc.id === depositLinkedIncomeId
        );
        if (!targetIncome) {
          throw new Error(t('depositExistingIncomeRequiredError'));
        }
        if (targetIncome.linked_savings_expense_id) {
          throw new Error(t('depositExistingIncomeRequiredError'));
        }
        if (targetIncome.currency !== clean.currency) {
          throw new Error(t('depositExistingIncomeRequiredError'));
        }
        const availableUnallocated = getIncomeUnallocatedAmount(targetIncome);
        if (clean.amount > availableUnallocated + 0.0001) {
          throw new Error(
            t('depositExceedsIncomeUnallocatedError', {
              available: `${availableUnallocated} ${targetIncome.currency}`,
            })
          );
        }
        const cleanIncomePayload = sanitizeIncomePayload({
          amount: targetIncome.amount,
          currency: targetIncome.currency,
          source: targetIncome.source,
          income_date: targetIncome.income_date,
          note: targetIncome.note,
          saved_amount: clean.amount,
          spending_amount: targetIncome.spending_amount,
          savings_source: clean.savings_source,
          savings_goal_id: clean.savings_goal_id || null,
          linked_savings_expense_id: expenseId,
          linked_budget_entry_id: targetIncome.linked_budget_entry_id || null,
        });
        if (!clean.note) {
          clean.note = (
            targetIncome.note
              ? `${targetIncome.source}: ${targetIncome.note}`
              : `${targetIncome.source} (savings split)`
          ).slice(0, 500);
        }
        depositLinkedIncomeAction = 'update';
        depositLinkedIncomePayload = cleanIncomePayload;
        depositLinkedIncomeBaseUpdatedAt = targetIncome.updated_at || null;
        depositLinkedIncomeRecord = {
          ...targetIncome,
          ...cleanIncomePayload,
          updated_at: now,
        };
      }

      const depositToastKey =
        depositIncomeMode === 'new_income'
          ? isDemoMode
            ? 'toastDepositAndIncomeAdded'
            : 'toastDepositAndIncomeSaved'
          : depositIncomeMode === 'existing_income'
            ? isDemoMode
              ? 'toastDepositLinkedIncomeAdded'
              : 'toastDepositLinkedIncomeSaved'
            : shouldDeductFromBudget
              ? isDemoMode
                ? 'toastDepositAndBudgetDeducted'
                : 'toastDepositAndBudgetDeductedSaved'
              : isDemoMode
                ? 'toastDepositAdded'
                : 'toastDepositSaved';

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
          trackEvent('expense/updated', 'Expense Updated');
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
          if (depositLinkedIncomeRecord) {
            setIncomes((prev) =>
              sortIncomesNewestFirst(
                depositLinkedIncomeAction === 'update'
                  ? prev.map((inc) =>
                      inc.id === depositLinkedIncomeRecord.id
                        ? depositLinkedIncomeRecord
                        : inc
                    )
                  : [depositLinkedIncomeRecord, ...prev]
              )
            );
          }
          trackEvent(
            clean.category === 'Savings'
              ? clean.savings_type === 'withdrawal'
                ? 'savings/withdrawal-created'
                : 'savings/deposit-created'
              : 'expense/created',
            clean.category === 'Savings'
              ? clean.savings_type === 'withdrawal'
                ? 'Savings Withdrawal Created'
                : 'Savings Deposit Created'
              : 'Expense Created'
          );
          showToast(
            clean.category === 'Savings'
              ? clean.savings_type === 'withdrawal'
                ? t(withdrawalToastKey)
                : t(depositToastKey)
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

      let nextIncomesSnapshot = linkedIncomeSync.changed
        ? linkedIncomeSync.nextIncomes
        : snapshotRef.current.incomes;
      if (depositLinkedIncomeRecord && depositLinkedIncomeAction) {
        nextIncomesSnapshot =
          depositLinkedIncomeAction === 'update'
            ? (snapshotRef.current.incomes || []).map((inc) =>
                inc.id === depositLinkedIncomeRecord.id
                  ? depositLinkedIncomeRecord
                  : inc
              )
            : [depositLinkedIncomeRecord, ...(snapshotRef.current.incomes || [])];
        queuedOps.push({
          entity: 'income',
          action: depositLinkedIncomeAction,
          recordId: depositLinkedIncomeRecord.id,
          payload: depositLinkedIncomePayload,
          ...(depositLinkedIncomeAction === 'update'
            ? { baseUpdatedAt: depositLinkedIncomeBaseUpdatedAt }
            : {}),
          clientUpdatedAt: now,
        });
      }

      const { synced, conflicts } = await commitHybridWrite({
        nextSnapshot: {
          ...snapshotRef.current,
          expenses: nextExpenses,
          ...(linkedIncomeSync.changed || depositLinkedIncomeRecord
            ? { incomes: nextIncomesSnapshot }
            : {}),
          settings: nextSettings,
        },
        ops: queuedOps,
        fromServerSettings: Boolean(budgetSettingsOverrides),
      });

      setExpenseModalOpen(false);
      setEditingExpense(null);
      setPresetExpenseDraft(null);
      trackEvent(
        editingExpense
          ? 'expense/updated'
          : clean.category === 'Savings'
            ? clean.savings_type === 'withdrawal'
              ? 'savings/withdrawal-created'
              : 'savings/deposit-created'
            : 'expense/created',
        editingExpense ? 'Expense Updated' : 'Expense Created'
      );

      notifyMutationOutcome({
        synced,
        conflicts,
        successMessage: editingExpense
          ? t('toastEntryUpdated')
          : clean.category === 'Savings'
            ? clean.savings_type === 'withdrawal'
              ? t(withdrawalToastKey)
              : t(depositToastKey)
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
        const now = new Date().toISOString();
        setExpenses((prev) => prev.filter((item) => item.id !== expenseId));
        setIncomes((prev) =>
          prev.map((inc) =>
            inc.linked_savings_expense_id === expenseId
              ? {
                  ...inc,
                  saved_amount: 0,
                  savings_goal_id: null,
                  linked_savings_expense_id: null,
                  updated_at: now,
                }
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
        trackEvent('expense/deleted', 'Expense Deleted');
        return;
      }

      const now = new Date().toISOString();
      const deletedExpense = snapshotRef.current.expenses.find(
        (item) => item.id === expenseId
      );
      const nextExpenses = snapshotRef.current.expenses.filter(
        (item) => item.id !== expenseId
      );
      const queuedOps = [
        {
          entity: 'expense',
          action: 'delete',
          recordId: expenseId,
        },
      ];
      const nextIncomes = snapshotRef.current.incomes.map((inc) => {
        if (inc.linked_savings_expense_id !== expenseId) return inc;
        const resetPayload = sanitizeIncomePayload({
          amount: inc.amount,
          currency: inc.currency,
          source: inc.source,
          income_date: inc.income_date,
          note: inc.note,
          saved_amount: 0,
          spending_amount: inc.spending_amount,
          savings_source: inc.savings_source,
          savings_goal_id: null,
          linked_savings_expense_id: null,
          linked_budget_entry_id: inc.linked_budget_entry_id || null,
        });
        queuedOps.push({
          entity: 'income',
          action: 'update',
          recordId: inc.id,
          payload: resetPayload,
          baseUpdatedAt: inc.updated_at || null,
          clientUpdatedAt: now,
        });
        return {
          ...inc,
          ...resetPayload,
          updated_at: now,
        };
      });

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

      trackEvent('expense/deleted', 'Expense Deleted');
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
