import { useCallback } from 'react';
import { normalizeCustomCategories } from '../../lib/expenseService.js';
import { normalizeGoldSettings, sortGoldTransactionsNewestFirst } from '../../lib/gold.js';
import {
  enqueueOutboxOp,
  getOutboxOps,
  removeOutboxOp,
  saveCachedSnapshot,
} from '../../lib/offlineDb.js';
import {
  createDefaultSettingsSnapshot,
  flushOutbox,
  isNavigatorOnline,
} from '../../lib/syncEngine.js';
import {
  sortExpensesNewestFirst,
  sortIncomesNewestFirst,
} from '../../lib/workspaceUtils.js';

function isNonRetryableSchemaOrValidationError(error) {
  const code = String(error?.code || '');
  const msg = String(error?.message || '').toLowerCase();
  return (
    code === '23514' ||
    code === '22P02' ||
    code === '42703' ||
    code === '42P01' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('schema.sql')
  );
}

/**
 * Provides optimistic offline-first writes (`commitHybridWrite`), settings
 * snapshot building (`buildNextSettings`), and settings persistence (`persistSettings`).
 */
export function useHybridWrite({
  activeUserIdRef,
  activeUserEmailRef,
  sessionRef,
  snapshotRef,
  lastSyncedSettingsRef,
  applySnapshotToState,
  loadAccountData,
  setPendingSyncCount,
  setSyncReauthRequired,
  displayCurrency,
  exchangeRates,
  monthlySavingsGoal,
  monthlySavingsGoalCurrency,
  monthlySpendingBudget,
  monthlySpendingBudgetCurrency,
  spendingBudgetConfig,
  spendingBudgetEntries,
  customCategories,
  goldSettings,
}) {
  const commitHybridWrite = useCallback(
    async ({ nextSnapshot, ops, fromServerSettings = false }) => {
      const currentUserId = activeUserIdRef.current;
      const currentUserEmail = activeUserEmailRef.current;
      const currentSession = sessionRef.current;

      if (!currentUserId) {
        return { synced: false, conflicts: [] };
      }

      const normalizedSnapshot = {
        ...nextSnapshot,
        userId: currentUserId,
        email: currentUserEmail,
        expenses: sortExpensesNewestFirst(nextSnapshot.expenses || []),
        incomes: sortIncomesNewestFirst(nextSnapshot.incomes || []),
      };

      applySnapshotToState(normalizedSnapshot, { fromServer: false });
      await saveCachedSnapshot(currentUserId, normalizedSnapshot);

      const enqueuedIds = [];
      for (const op of ops) {
        const savedOp = await enqueueOutboxOp(currentUserId, op);
        if (savedOp?.opId) {
          enqueuedIds.push(savedOp.opId);
        }
      }

      const pendingOps = await getOutboxOps(currentUserId);
      setPendingSyncCount(pendingOps.length);

      if (!isNavigatorOnline() || !currentSession?.user?.id) {
        return { synced: false, conflicts: [] };
      }

      const pushResult = await flushOutbox(currentUserId);
      const remainingAfter = await getOutboxOps(currentUserId);
      setPendingSyncCount(remainingAfter.length);

      if (pushResult.status === 'synced') {
        setSyncReauthRequired(false);
        if (pushResult.conflicts.length > 0) {
          await loadAccountData(currentUserId, { silent: true });
          return { synced: true, conflicts: pushResult.conflicts };
        }

        let reconciledExpenses = normalizedSnapshot.expenses;
        let reconciledIncomes = normalizedSnapshot.incomes;
        let reconciledGoals = normalizedSnapshot.savingsGoals;
        let reconciledGold = normalizedSnapshot.goldTransactions || [];
        for (const item of pushResult.updatedRecords || []) {
          if (item.entity === 'expense') {
            reconciledExpenses = reconciledExpenses.map((e) =>
              e.id === item.record.id ? item.record : e
            );
          } else if (item.entity === 'income') {
            reconciledIncomes = reconciledIncomes.map((i) =>
              i.id === item.record.id ? item.record : i
            );
          } else if (item.entity === 'savings_goal') {
            reconciledGoals = reconciledGoals.map((g) =>
              g.id === item.record.id ? item.record : g
            );
          } else if (item.entity === 'gold_transaction') {
            reconciledGold = reconciledGold.map((g) =>
              g.id === item.record.id ? item.record : g
            );
          }
        }

        const syncedSnapshot = {
          ...normalizedSnapshot,
          expenses: sortExpensesNewestFirst(reconciledExpenses),
          incomes: sortIncomesNewestFirst(reconciledIncomes),
          savingsGoals: reconciledGoals,
          goldTransactions: sortGoldTransactionsNewestFirst(reconciledGold),
          settings: pushResult.updatedSettings || normalizedSnapshot.settings,
          lastSyncedAt: new Date().toISOString(),
        };
        applySnapshotToState(syncedSnapshot, {
          fromServer: Boolean(fromServerSettings || pushResult.updatedSettings),
        });
        await saveCachedSnapshot(currentUserId, syncedSnapshot);
        return { synced: true, conflicts: [] };
      }

      if (pushResult.status === 'auth_required') {
        setSyncReauthRequired(true);
        return { synced: false, conflicts: [] };
      }

      if (pushResult.status === 'offline') {
        return { synced: false, conflicts: [] };
      }

      if (
        pushResult.error &&
        isNonRetryableSchemaOrValidationError(pushResult.error)
      ) {
        if (
          !pushResult.failedOpId ||
          enqueuedIds.includes(pushResult.failedOpId)
        ) {
          for (const id of enqueuedIds) {
            await removeOutboxOp(id);
          }
          await loadAccountData(currentUserId, { silent: true });
          throw pushResult.error;
        }
        return { synced: false, conflicts: [] };
      }

      return { synced: false, conflicts: [] };
    },
    [
      activeUserEmailRef,
      activeUserIdRef,
      applySnapshotToState,
      lastSyncedSettingsRef,
      loadAccountData,
      sessionRef,
      setPendingSyncCount,
      setSyncReauthRequired,
      snapshotRef,
    ]
  );

  const buildNextSettings = useCallback(
    (overrides) => {
      const current =
        snapshotRef.current.settings || createDefaultSettingsSnapshot();
      const next = {
        ...current,
        display_currency: displayCurrency,
        exchange_rates: exchangeRates,
        monthly_savings_goal: monthlySavingsGoal,
        monthly_savings_goal_currency: monthlySavingsGoalCurrency,
        monthly_spending_budget: monthlySpendingBudget,
        monthly_spending_budget_currency: monthlySpendingBudgetCurrency,
        spending_budget_config: spendingBudgetConfig,
        spending_budget_entries: spendingBudgetEntries,
        custom_categories: customCategories,
        gold_settings: goldSettings,
        ...overrides,
        updated_at: new Date().toISOString(),
      };
      if (overrides?.custom_categories !== undefined) {
        next.custom_categories = normalizeCustomCategories(
          overrides.custom_categories
        );
      }
      if (overrides?.gold_settings !== undefined) {
        next.gold_settings = normalizeGoldSettings(overrides.gold_settings);
      }
      return next;
    },
    [
      displayCurrency,
      exchangeRates,
      monthlySavingsGoal,
      monthlySavingsGoalCurrency,
      monthlySpendingBudget,
      monthlySpendingBudgetCurrency,
      spendingBudgetConfig,
      spendingBudgetEntries,
      customCategories,
      goldSettings,
      snapshotRef,
    ]
  );

  const persistSettings = useCallback(
    async (overrides, changedKeys = null) => {
      const baseSettings =
        lastSyncedSettingsRef.current || snapshotRef.current.settings;
      const nextSettings = buildNextSettings(overrides);
      const nextSnapshot = {
        ...snapshotRef.current,
        settings: nextSettings,
      };
      const keys = changedKeys || Object.keys(overrides || {});

      const result = await commitHybridWrite({
        nextSnapshot,
        ops: [
          {
            entity: 'user_settings',
            action: 'upsert',
            payload: nextSettings,
            baseData: baseSettings,
            changedKeys: keys,
            clientUpdatedAt: nextSettings.updated_at,
          },
        ],
        fromServerSettings: true,
      });

      return {
        saved: snapshotRef.current.settings || nextSettings,
        ...result,
      };
    },
    [buildNextSettings, commitHybridWrite, lastSyncedSettingsRef, snapshotRef]
  );

  return {
    commitHybridWrite,
    buildNextSettings,
    persistSettings,
  };
}
