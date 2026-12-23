import { useCallback, useState } from 'react';
import {
  sanitizeExpensePayload,
  sanitizeIncomePayload,
} from '../lib/expenseService.js';
import {
  formatGoldWeight,
  getGoldTxCashAmount,
  normalizeGoldSettings,
  sanitizeGoldTransactionPayload,
  sortGoldTransactionsNewestFirst,
} from '../lib/gold.js';
import { generateUuid } from '../lib/offlineDb.js';
import { trackEvent } from '../lib/usageTracker.js';
import {
  sortExpensesNewestFirst,
  sortIncomesNewestFirst,
} from '../lib/workspaceUtils.js';
import { notifyMutationOutcome } from './mutationHelpers.js';

export function useGoldMutations({
  workspace,
  t,
  showToast,
  showConflictToast,
  editingGoldTx,
  setGoldTxModalOpen,
  setEditingGoldTx,
  setGoldSettingsModalOpen,
}) {
  const {
    isDemoMode,
    activeUserId,
    expenses,
    setExpenses,
    incomes,
    setIncomes,
    goldTransactions,
    setGoldTransactions,
    setGoldSettings,
    snapshotRef,
    commitHybridWrite,
    persistSettings,
  } = workspace;

  const [savingGoldTx, setSavingGoldTx] = useState(false);
  const [deletingGoldId, setDeletingGoldId] = useState(null);
  const [savingGoldSettings, setSavingGoldSettings] = useState(false);

  async function handleSaveGoldTx(payload) {
    setSavingGoldTx(true);
    try {
      const clean = sanitizeGoldTransactionPayload(payload);
      const now = new Date().toISOString();
      const cashAmount = getGoldTxCashAmount(clean);
      const weightText = formatGoldWeight(clean.weight_yway, {
        kyat: t('goldKyatUnit'),
        pae: t('goldPaeUnit'),
        yway: t('goldYwayUnit'),
      });
      const baseNote =
        clean.tx_type === 'sell'
          ? t('goldLinkedCashNoteSell', {
              weight: weightText,
              purity: clean.purity,
            })
          : t('goldLinkedCashNoteBuy', {
              weight: weightText,
              purity: clean.purity,
            });
      const linkedNote = (
        clean.note ? `${baseNote} — ${clean.note}` : baseNote
      ).slice(0, 500);

      const existingExpenses = isDemoMode
        ? expenses
        : snapshotRef.current.expenses;
      const existingIncomes = isDemoMode
        ? incomes
        : snapshotRef.current.incomes;
      const existingGold = isDemoMode
        ? goldTransactions
        : snapshotRef.current.goldTransactions || [];

      let nextExpenses = [...existingExpenses];
      let nextIncomes = [...existingIncomes];
      const preOps = [];
      const postOps = [];

      const wantsLinkedExpense =
        cashAmount > 0 &&
        ((clean.tx_type === 'buy' &&
          ['monthly_savings', 'extra_savings', 'transfer_pot'].includes(
            clean.funding_source
          )) ||
          (clean.tx_type === 'sell' && clean.funding_source === 'deposit_pot'));

      const wantsLinkedIncome =
        cashAmount > 0 &&
        clean.tx_type === 'sell' &&
        clean.funding_source === 'add_income';

      const prevLinkedExpenseId = editingGoldTx?.linked_expense_id || null;
      const existingLinkedExpense = prevLinkedExpenseId
        ? existingExpenses.find((e) => e.id === prevLinkedExpenseId)
        : null;
      let nextLinkedExpenseId = existingLinkedExpense
        ? prevLinkedExpenseId
        : null;

      if (wantsLinkedExpense) {
        const savingsPayload = sanitizeExpensePayload({
          amount: cashAmount,
          currency: clean.currency,
          category: 'Savings',
          expense_date: clean.tx_date,
          note: linkedNote,
          savings_type:
            clean.funding_source === 'transfer_pot' ? 'withdrawal' : 'deposit',
          savings_source:
            clean.funding_source === 'monthly_savings' ? 'monthly' : 'extra',
          savings_goal_id:
            clean.funding_source === 'transfer_pot' ||
            clean.funding_source === 'deposit_pot'
              ? clean.savings_goal_id || null
              : null,
        });

        if (existingLinkedExpense) {
          const updatedExp = {
            ...existingLinkedExpense,
            ...savingsPayload,
            updated_at: now,
          };
          nextExpenses = nextExpenses.map((e) =>
            e.id === prevLinkedExpenseId ? updatedExp : e
          );
          if (!isDemoMode) {
            preOps.push({
              entity: 'expense',
              action: 'update',
              recordId: prevLinkedExpenseId,
              payload: savingsPayload,
              baseUpdatedAt: existingLinkedExpense.updated_at || null,
              clientUpdatedAt: now,
            });
          }
        } else {
          const newExpId = isDemoMode
            ? `demo-gold-exp-${Date.now()}`
            : generateUuid();
          nextLinkedExpenseId = newExpId;
          nextExpenses = [
            {
              id: newExpId,
              user_id: isDemoMode ? 'demo-user' : activeUserId,
              ...savingsPayload,
              created_at: now,
              updated_at: now,
            },
            ...nextExpenses,
          ];
          if (!isDemoMode) {
            preOps.push({
              entity: 'expense',
              action: 'create',
              recordId: newExpId,
              payload: savingsPayload,
              clientUpdatedAt: now,
            });
          }
        }
      } else if (existingLinkedExpense) {
        nextExpenses = nextExpenses.filter((e) => e.id !== prevLinkedExpenseId);
        nextLinkedExpenseId = null;
        if (!isDemoMode) {
          postOps.push({
            entity: 'expense',
            action: 'delete',
            recordId: prevLinkedExpenseId,
          });
        }
      }

      const prevLinkedIncomeId = editingGoldTx?.linked_income_id || null;
      const existingLinkedIncome = prevLinkedIncomeId
        ? existingIncomes.find((i) => i.id === prevLinkedIncomeId)
        : null;
      let nextLinkedIncomeId = existingLinkedIncome ? prevLinkedIncomeId : null;

      if (wantsLinkedIncome) {
        const incomePayload = sanitizeIncomePayload({
          amount: cashAmount,
          currency: clean.currency,
          source: 'Gold Sale',
          income_date: clean.tx_date,
          note: linkedNote,
          saved_amount: 0,
          spending_amount: 0,
          savings_source: 'extra',
          savings_goal_id: null,
        });

        if (existingLinkedIncome) {
          const updatedInc = {
            ...existingLinkedIncome,
            ...incomePayload,
            updated_at: now,
          };
          nextIncomes = nextIncomes.map((i) =>
            i.id === prevLinkedIncomeId ? updatedInc : i
          );
          if (!isDemoMode) {
            preOps.push({
              entity: 'income',
              action: 'update',
              recordId: prevLinkedIncomeId,
              payload: incomePayload,
              baseUpdatedAt: existingLinkedIncome.updated_at || null,
              clientUpdatedAt: now,
            });
          }
        } else {
          const newIncId = isDemoMode
            ? `demo-gold-inc-${Date.now()}`
            : generateUuid();
          nextLinkedIncomeId = newIncId;
          nextIncomes = [
            {
              id: newIncId,
              user_id: isDemoMode ? 'demo-user' : activeUserId,
              ...incomePayload,
              linked_savings_expense_id: null,
              linked_budget_entry_id: null,
              created_at: now,
              updated_at: now,
            },
            ...nextIncomes,
          ];
          if (!isDemoMode) {
            preOps.push({
              entity: 'income',
              action: 'create',
              recordId: newIncId,
              payload: incomePayload,
              clientUpdatedAt: now,
            });
          }
        }
      } else if (existingLinkedIncome) {
        nextIncomes = nextIncomes.filter((i) => i.id !== prevLinkedIncomeId);
        nextLinkedIncomeId = null;
        if (!isDemoMode) {
          postOps.push({
            entity: 'income',
            action: 'delete',
            recordId: prevLinkedIncomeId,
          });
        }
      }

      const finalGoldPayload = sanitizeGoldTransactionPayload({
        ...clean,
        linked_expense_id: nextLinkedExpenseId,
        linked_income_id: nextLinkedIncomeId,
      });

      const goldId = editingGoldTx
        ? editingGoldTx.id
        : isDemoMode
          ? `demo-gold-${Date.now()}`
          : generateUuid();

      const nextGoldRow = editingGoldTx
        ? { ...editingGoldTx, ...finalGoldPayload, updated_at: now }
        : {
            id: goldId,
            user_id: isDemoMode ? 'demo-user' : activeUserId,
            ...finalGoldPayload,
            created_at: now,
            updated_at: now,
          };

      const nextGoldTransactions = sortGoldTransactionsNewestFirst(
        editingGoldTx
          ? existingGold.map((g) => (g.id === goldId ? nextGoldRow : g))
          : [nextGoldRow, ...existingGold]
      );

      if (isDemoMode) {
        setExpenses(sortExpensesNewestFirst(nextExpenses));
        setIncomes(sortIncomesNewestFirst(nextIncomes));
        setGoldTransactions(nextGoldTransactions);
        setGoldTxModalOpen(false);
        setEditingGoldTx(null);
        trackEvent(
          editingGoldTx ? 'gold/updated' : `gold/${clean.tx_type}-created`,
          editingGoldTx ? 'Gold Transaction Updated' : `Gold ${clean.tx_type}`
        );
        showToast(
          editingGoldTx ? t('toastGoldUpdated') : t('toastGoldCreated')
        );
        return;
      }

      const queuedOps = [
        ...preOps,
        {
          entity: 'gold_transaction',
          action: editingGoldTx ? 'update' : 'create',
          recordId: goldId,
          payload: finalGoldPayload,
          baseUpdatedAt: editingGoldTx?.updated_at || null,
          clientUpdatedAt: now,
        },
        ...postOps,
      ];

      const { synced, conflicts } = await commitHybridWrite({
        nextSnapshot: {
          ...snapshotRef.current,
          expenses: sortExpensesNewestFirst(nextExpenses),
          incomes: sortIncomesNewestFirst(nextIncomes),
          goldTransactions: nextGoldTransactions,
        },
        ops: queuedOps,
      });

      setGoldTxModalOpen(false);
      setEditingGoldTx(null);
      trackEvent(
        editingGoldTx ? 'gold/updated' : `gold/${clean.tx_type}-created`,
        editingGoldTx ? 'Gold Transaction Updated' : `Gold ${clean.tx_type}`
      );
      notifyMutationOutcome({
        synced,
        conflicts,
        successMessage: editingGoldTx
          ? t('toastGoldUpdated')
          : t('toastGoldCreated'),
        t,
        showToast,
        showConflictToast,
      });
    } finally {
      setSavingGoldTx(false);
    }
  }

  const handleDeleteGoldTx = useCallback(
    async (txId) => {
      setDeletingGoldId(txId);
      try {
        const list = isDemoMode
          ? goldTransactions
          : snapshotRef.current.goldTransactions || [];
        const target = list.find((g) => g.id === txId);
        if (!target) return;

        if (isDemoMode) {
          setGoldTransactions((prev) => prev.filter((g) => g.id !== txId));
          if (target.linked_expense_id) {
            setExpenses((prev) =>
              prev.filter((e) => e.id !== target.linked_expense_id)
            );
          }
          if (target.linked_income_id) {
            setIncomes((prev) =>
              prev.filter((i) => i.id !== target.linked_income_id)
            );
          }
          showToast(t('toastGoldDeleted'));
          trackEvent('gold/deleted', 'Gold Transaction Deleted');
          return;
        }

        const queuedOps = [
          {
            entity: 'gold_transaction',
            action: 'delete',
            recordId: txId,
          },
        ];

        let nextExpenses = snapshotRef.current.expenses;
        if (
          target.linked_expense_id &&
          nextExpenses.some((e) => e.id === target.linked_expense_id)
        ) {
          nextExpenses = nextExpenses.filter(
            (e) => e.id !== target.linked_expense_id
          );
          queuedOps.push({
            entity: 'expense',
            action: 'delete',
            recordId: target.linked_expense_id,
          });
        }

        let nextIncomes = snapshotRef.current.incomes;
        if (
          target.linked_income_id &&
          nextIncomes.some((i) => i.id === target.linked_income_id)
        ) {
          nextIncomes = nextIncomes.filter(
            (i) => i.id !== target.linked_income_id
          );
          queuedOps.push({
            entity: 'income',
            action: 'delete',
            recordId: target.linked_income_id,
          });
        }

        const nextGoldTransactions = (
          snapshotRef.current.goldTransactions || []
        ).filter((g) => g.id !== txId);

        const { synced } = await commitHybridWrite({
          nextSnapshot: {
            ...snapshotRef.current,
            expenses: nextExpenses,
            incomes: nextIncomes,
            goldTransactions: nextGoldTransactions,
          },
          ops: queuedOps,
        });

        trackEvent('gold/deleted', 'Gold Transaction Deleted');
        notifyMutationOutcome({
          synced,
          successMessage: t('toastGoldDeleted'),
          t,
          showToast,
        });
      } catch (err) {
        showToast(err?.message || t('errDeleteGoldTx'), 'error');
      } finally {
        setDeletingGoldId(null);
      }
    },
    [isDemoMode, goldTransactions, commitHybridWrite, showToast, t]
  );

  async function handleSaveGoldSettings(nextGoldSettings) {
    setSavingGoldSettings(true);
    try {
      const normalized = normalizeGoldSettings(nextGoldSettings);
      if (isDemoMode) {
        setGoldSettings(normalized);
        setGoldSettingsModalOpen(false);
        trackEvent('gold/settings-saved', 'Gold Settings Saved');
        showToast(t('toastGoldSettingsSaved'));
        return;
      }

      const { synced, conflicts } = await persistSettings(
        { gold_settings: normalized },
        ['gold_settings']
      );
      setGoldSettingsModalOpen(false);
      trackEvent('gold/settings-saved', 'Gold Settings Saved');
      notifyMutationOutcome({
        synced,
        conflicts,
        successMessage: t('toastGoldSettingsSaved'),
        t,
        showToast,
        showConflictToast,
      });
    } finally {
      setSavingGoldSettings(false);
    }
  }

  return {
    savingGoldTx,
    deletingGoldId,
    savingGoldSettings,
    handleSaveGoldTx,
    handleDeleteGoldTx,
    handleSaveGoldSettings,
  };
}
