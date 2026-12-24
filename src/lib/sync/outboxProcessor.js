import {
  createExpense,
  createGoldTransaction,
  createIncome,
  createSavingsGoal,
  deleteExpense,
  deleteGoldTransaction,
  deleteIncome,
  deleteSavingsGoal,
  fetchExpenseById,
  fetchExpenses,
  fetchGoldTransactionById,
  fetchGoldTransactions,
  fetchIncomeById,
  fetchIncomes,
  fetchSavingsGoalById,
  fetchSavingsGoals,
  fetchUserSettings,
  renameCategoryInExpenses,
  saveUserSettings,
  updateExpense,
  updateGoldTransaction,
  updateIncome,
  updateSavingsGoal,
} from '../expenseService.js';
import {
  clearOutboxOpInFlight,
  getCachedSnapshot,
  getOutboxOps,
  markOutboxOpAttempt,
  markOutboxOpInFlight,
  removeOutboxOpIfUnchanged,
  saveCachedSnapshot,
} from '../offlineDb.js';
import { supabase } from '../supabaseClient.js';
import {
  createDefaultSettingsSnapshot,
  isAuthError,
  isDuplicateKeyError,
  isForeignKeyError,
  isNavigatorOnline,
  isNetworkError,
  isNotFoundError,
  mergeUserSettings,
  overlayPendingOpsOnSnapshot,
  toTimestampMs,
} from './conflictMerge.js';

const inFlightSyncs = new Map();
const inFlightFlushes = new Map();

function getEntityHandlers(entity) {
  if (entity === 'expense') {
    return {
      fetchById: fetchExpenseById,
      create: createExpense,
      update: updateExpense,
      remove: deleteExpense,
      sanitizeFkErrorPayload: (payload) => ({
        ...payload,
        savings_goal_id: null,
      }),
    };
  }
  if (entity === 'income') {
    return {
      fetchById: fetchIncomeById,
      create: createIncome,
      update: updateIncome,
      remove: deleteIncome,
      sanitizeFkErrorPayload: (payload) => ({
        ...payload,
        savings_goal_id: null,
        linked_savings_expense_id: null,
      }),
    };
  }
  if (entity === 'savings_goal') {
    return {
      fetchById: fetchSavingsGoalById,
      create: createSavingsGoal,
      update: updateSavingsGoal,
      remove: deleteSavingsGoal,
      sanitizeFkErrorPayload: null,
    };
  }
  if (entity === 'gold_transaction') {
    return {
      fetchById: fetchGoldTransactionById,
      create: createGoldTransaction,
      update: updateGoldTransaction,
      remove: deleteGoldTransaction,
      sanitizeFkErrorPayload: (payload) => ({
        ...payload,
        savings_goal_id: null,
        linked_expense_id: null,
        linked_income_id: null,
      }),
    };
  }
  return null;
}

async function createWithRecovery(
  handlers,
  userId,
  recordId,
  payload,
  clientUpdatedAt,
  client
) {
  const createPayload = {
    ...payload,
    ...(recordId ? { id: recordId } : {}),
    ...(clientUpdatedAt ? { client_updated_at: clientUpdatedAt } : {}),
  };
  try {
    return {
      record: await handlers.create(userId, createPayload, client),
      conflict: null,
    };
  } catch (err) {
    if (isForeignKeyError(err) && handlers.sanitizeFkErrorPayload) {
      const cleaned = handlers.sanitizeFkErrorPayload(createPayload);
      const record = await handlers.create(userId, cleaned, client);
      return {
        record,
        conflict: {
          entity: 'foreign_key',
          recordId,
          resolution: 'cleared_deleted_reference',
        },
      };
    }

    if (isDuplicateKeyError(err) && recordId) {
      const remote = await handlers.fetchById(userId, recordId, client);
      if (remote) {
        const remoteEditMs = toTimestampMs(
          remote.client_updated_at || remote.updated_at
        );
        if (toTimestampMs(clientUpdatedAt) > remoteEditMs) {
          const updated = await handlers.update(
            userId,
            recordId,
            {
              ...payload,
              ...(clientUpdatedAt ? { client_updated_at: clientUpdatedAt } : {}),
            },
            client
          );
          return { record: updated, conflict: null };
        }
        return { record: remote, conflict: null };
      }
    }

    throw err;
  }
}

async function updateWithConflictResolution(op, client) {
  const { userId, entity, recordId, payload, baseUpdatedAt, clientUpdatedAt } = op;
  const handlers = getEntityHandlers(entity);
  if (!handlers) return { conflict: null };

  const updatePayload = clientUpdatedAt
    ? { ...payload, client_updated_at: clientUpdatedAt }
    : payload;

  // Check remote state before overwriting if we have a baseUpdatedAt (offline/queued update)
  if (baseUpdatedAt) {
    const remote = await handlers.fetchById(userId, recordId, client);
    if (!remote) {
      // Another device deleted this item while we edited it offline -> restore to prevent silent data loss
      const { record, conflict } = await createWithRecovery(
        handlers,
        userId,
        recordId,
        payload,
        clientUpdatedAt,
        client
      );
      return {
        record,
        conflict: conflict || {
          entity,
          recordId,
          resolution: 'local_restored_after_remote_delete',
        },
      };
    }

    const remoteServerMs = toTimestampMs(remote.updated_at);
    const baseMs = toTimestampMs(baseUpdatedAt);
    if (remoteServerMs > baseMs) {
      const remoteEditMs = toTimestampMs(
        remote.client_updated_at || remote.updated_at
      );
      const localMs = toTimestampMs(clientUpdatedAt);
      if (localMs >= remoteEditMs) {
        // Local edit is newer -> overwrite remote
        const updated = await handlers.update(userId, recordId, updatePayload, client);
        return {
          record: updated,
          conflict: {
            entity,
            recordId,
            resolution: 'local_wins',
          },
        };
      }
      // Remote edit on another device is newer -> keep remote
      return {
        record: remote,
        conflict: {
          entity,
          recordId,
          resolution: 'remote_wins',
        },
      };
    }
  }

  try {
    const updated = await handlers.update(userId, recordId, updatePayload, client);
    return { record: updated, conflict: null };
  } catch (err) {
    if (isNotFoundError(err)) {
      const { record } = await createWithRecovery(
        handlers,
        userId,
        recordId,
        payload,
        clientUpdatedAt,
        client
      );
      return {
        record,
        conflict: {
          entity,
          recordId,
          resolution: 'local_restored_after_remote_delete',
        },
      };
    }
    if (isForeignKeyError(err) && handlers.sanitizeFkErrorPayload) {
      const cleaned = handlers.sanitizeFkErrorPayload(updatePayload);
      const updated = await handlers.update(userId, recordId, cleaned, client);
      return {
        record: updated,
        conflict: {
          entity,
          recordId,
          resolution: 'cleared_deleted_reference',
        },
      };
    }
    throw err;
  }
}

async function processSingleOutboxOp(op, client) {
  if (op.entity === 'category_rename') {
    await renameCategoryInExpenses(
      op.userId,
      op.payload?.oldName,
      op.payload?.newName,
      client
    );
    return { conflict: null };
  }

  if (op.entity === 'user_settings') {
    const remoteSettings = await fetchUserSettings(op.userId, client);
    const { merged, conflicts } = mergeUserSettings({
      baseSettings: op.baseData,
      localSettings: op.payload,
      remoteSettings,
      changedKeys: op.changedKeys,
      clientUpdatedAt: op.clientUpdatedAt,
    });
    const saved = await saveUserSettings(
      op.userId,
      {
        ...merged,
        ...(op.clientUpdatedAt ? { client_updated_at: op.clientUpdatedAt } : {}),
      },
      client
    );
    return {
      settings: saved,
      conflicts,
    };
  }

  const handlers = getEntityHandlers(op.entity);
  if (!handlers) return { conflict: null };

  if (op.action === 'create') {
    return createWithRecovery(
      handlers,
      op.userId,
      op.recordId,
      op.payload,
      op.clientUpdatedAt,
      client
    );
  }

  if (op.action === 'update') {
    return updateWithConflictResolution(op, client);
  }

  if (op.action === 'delete') {
    await handlers.remove(op.userId, op.recordId, client);
    return { conflict: null };
  }

  return { conflict: null };
}

const PARENT_DEPS_BY_ENTITY = {
  expense: [['savings_goal', 'savings_goal_id']],
  income: [
    ['savings_goal', 'savings_goal_id'],
    ['expense', 'linked_savings_expense_id'],
  ],
  gold_transaction: [
    ['savings_goal', 'savings_goal_id'],
    ['expense', 'linked_expense_id'],
    ['income', 'linked_income_id'],
  ],
};

/**
 * Topologically orders queued outbox operations so any create/update referencing
 * a newly created parent record (e.g., an income edited offline to link a new
 * savings expense) runs after that parent create, preventing FK/RLS deadlocks.
 * Preserves FIFO `seq` order for independent ops and falls back to `seq` order
 * if a cycle is ever encountered.
 */
export function sortOutboxOpsForFlush(ops = []) {
  if (!Array.isArray(ops) || ops.length <= 1) return ops;

  const bySeq = [...ops].sort((a, b) => (a.seq || 0) - (b.seq || 0));
  const pendingCreates = new Map();
  for (let i = 0; i < bySeq.length; i += 1) {
    const op = bySeq[i];
    if (op?.action === 'create' && op?.entity && op?.recordId) {
      const key = `${op.entity}:${op.recordId}`;
      if (!pendingCreates.has(key)) {
        pendingCreates.set(key, i);
      }
    }
  }

  if (pendingCreates.size === 0) return bySeq;

  const inDegree = new Array(bySeq.length).fill(0);
  const dependents = Array.from({ length: bySeq.length }, () => []);

  for (let i = 0; i < bySeq.length; i += 1) {
    const op = bySeq[i];
    if (!op || (op.action !== 'create' && op.action !== 'update')) continue;
    const depSpecs = PARENT_DEPS_BY_ENTITY[op.entity];
    if (!depSpecs || !op.payload || typeof op.payload !== 'object') continue;

    const seenParents = new Set();
    for (const [parentEntity, fkField] of depSpecs) {
      const parentId = op.payload[fkField];
      if (!parentId) continue;
      const parentIdx = pendingCreates.get(`${parentEntity}:${parentId}`);
      if (parentIdx === undefined || parentIdx === i || seenParents.has(parentIdx)) {
        continue;
      }
      seenParents.add(parentIdx);
      dependents[parentIdx].push(i);
      inDegree[i] += 1;
    }
  }

  const scheduled = new Array(bySeq.length).fill(false);
  const ordered = [];

  while (ordered.length < bySeq.length) {
    let nextIdx = -1;
    for (let i = 0; i < bySeq.length; i += 1) {
      if (!scheduled[i] && inDegree[i] === 0) {
        nextIdx = i;
        break;
      }
    }
    if (nextIdx === -1) {
      // Defensive cycle breaker: pick the earliest unscheduled op by seq
      for (let i = 0; i < bySeq.length; i += 1) {
        if (!scheduled[i]) {
          nextIdx = i;
          break;
        }
      }
    }
    scheduled[nextIdx] = true;
    ordered.push(bySeq[nextIdx]);
    for (const depIdx of dependents[nextIdx]) {
      inDegree[depIdx] = Math.max(0, inDegree[depIdx] - 1);
    }
  }

  return ordered;
}

export async function flushOutbox(userId, client = supabase) {
  if (!userId || !client) {
    const ops = await getOutboxOps(userId);
    return {
      status: 'offline',
      flushedCount: 0,
      remainingCount: ops.length,
      conflicts: [],
      updatedRecords: [],
      updatedSettings: null,
    };
  }

  if (!isNavigatorOnline()) {
    const ops = await getOutboxOps(userId);
    return {
      status: 'offline',
      flushedCount: 0,
      remainingCount: ops.length,
      conflicts: [],
      updatedRecords: [],
      updatedSettings: null,
    };
  }

  if (inFlightFlushes.has(userId)) {
    return inFlightFlushes.get(userId);
  }

  const runFlush = (async () => {
    const conflicts = [];
    const updatedRecords = [];
    let updatedSettings = null;
    let flushedCount = 0;

    while (true) {
      if (!isNavigatorOnline()) {
        const remaining = await getOutboxOps(userId);
        return {
          status: 'offline',
          flushedCount,
          remainingCount: remaining.length,
          conflicts,
          updatedRecords,
          updatedSettings,
        };
      }

      const ops = sortOutboxOpsForFlush(await getOutboxOps(userId));
      if (ops.length === 0) break;

      for (const op of ops) {
        markOutboxOpInFlight(op.opId);
        try {
          const result = await processSingleOutboxOp(op, client);
          if (result?.conflict) {
            conflicts.push(result.conflict);
          }
          if (Array.isArray(result?.conflicts) && result.conflicts.length > 0) {
            conflicts.push(...result.conflicts);
          }
          if (result?.record) {
            updatedRecords.push({ entity: op.entity, record: result.record });
          }
          if (result?.settings) {
            updatedSettings = result.settings;
          }
          const removed = await removeOutboxOpIfUnchanged(
            op.opId,
            op.revision ?? 1,
            userId
          );
          if (removed) {
            flushedCount += 1;
          }
        } catch (error) {
          await markOutboxOpAttempt(op, error?.message || 'Sync error');
          const remaining = await getOutboxOps(userId);
          if (isAuthError(error)) {
            return {
              status: 'auth_required',
              flushedCount,
              remainingCount: remaining.length,
              conflicts,
              updatedRecords,
              updatedSettings,
              failedOpId: op.opId,
              error,
            };
          }
          if (isNetworkError(error)) {
            return {
              status: 'offline',
              flushedCount,
              remainingCount: remaining.length,
              conflicts,
              updatedRecords,
              updatedSettings,
              failedOpId: op.opId,
              error,
            };
          }
          return {
            status: 'error',
            flushedCount,
            remainingCount: remaining.length,
            conflicts,
            updatedRecords,
            updatedSettings,
            failedOpId: op.opId,
            error,
          };
        } finally {
          clearOutboxOpInFlight(op.opId);
        }
      }
    }

    return {
      status: 'synced',
      flushedCount,
      remainingCount: 0,
      conflicts,
      updatedRecords,
      updatedSettings,
    };
  })();

  inFlightFlushes.set(userId, runFlush);
  try {
    return await runFlush;
  } finally {
    inFlightFlushes.delete(userId);
  }
}

/**
 * Full bidirectional hybrid sync for an account:
 * 1. Push any queued local changes with multi-device conflict resolution.
 * 2. Pull fresh state from Supabase.
 * 3. Overlay any remaining unsynced outbox ops (if push was interrupted).
 * 4. Persist merged snapshot to IndexedDB.
 */
export async function syncAccount(
  userId,
  { email = null, client = supabase, pushOnly = false } = {}
) {
  if (!userId) {
    return {
      status: 'error',
      snapshot: null,
      pendingCount: 0,
      conflicts: [],
    };
  }

  if (inFlightSyncs.has(userId)) {
    return inFlightSyncs.get(userId);
  }

  const run = (async () => {
    const pushResult = await flushOutbox(userId, client);
    const cached = await getCachedSnapshot(userId);

    if (
      pushOnly ||
      pushResult.status === 'offline' ||
      pushResult.status === 'auth_required' ||
      !client ||
      !isNavigatorOnline()
    ) {
      const remainingOps = await getOutboxOps(userId);
      const baseSnapshot = cached || {
        userId,
        email,
        expenses: [],
        incomes: [],
        savingsGoals: [],
        goldTransactions: [],
        settings: createDefaultSettingsSnapshot(),
        schemaNeedsUpdate: false,
        lastSyncedAt: null,
      };
      const overlaid = overlayPendingOpsOnSnapshot(baseSnapshot, remainingOps);
      await saveCachedSnapshot(userId, overlaid);
      return {
        status: pushResult.status,
        snapshot: overlaid,
        pendingCount: remainingOps.length,
        conflicts: pushResult.conflicts,
        error: pushResult.error || null,
      };
    }

    try {
      const [
        fetchedExpenses,
        fetchedSettings,
        fetchedGoals,
        fetchedIncomes,
        fetchedGold,
      ] = await Promise.all([
        fetchExpenses(userId, client),
        fetchUserSettings(userId, client),
        fetchSavingsGoals(userId, client),
        fetchIncomes(userId, client),
        fetchGoldTransactions(userId, client),
      ]);

      const remoteSnapshot = {
        userId,
        email: email || cached?.email || null,
        expenses: fetchedExpenses.rows,
        incomes: fetchedIncomes.rows,
        savingsGoals: fetchedGoals.goals,
        goldTransactions: fetchedGold.rows,
        settings: fetchedSettings,
        schemaNeedsUpdate: Boolean(
          fetchedExpenses.schemaNeedsUpdate ||
            fetchedGoals.schemaNeedsUpdate ||
            fetchedSettings.schemaNeedsUpdate ||
            fetchedIncomes.schemaNeedsUpdate ||
            fetchedGold.schemaNeedsUpdate
        ),
        missingClientTimestamp: Boolean(
          fetchedExpenses.missingClientTimestamp ||
            fetchedGoals.missingClientTimestamp ||
            fetchedSettings.missingClientTimestamp ||
            fetchedIncomes.missingClientTimestamp ||
            fetchedGold.missingClientTimestamp
        ),
        lastSyncedAt: new Date().toISOString(),
      };

      const remainingOps = await getOutboxOps(userId);
      const finalSnapshot = overlayPendingOpsOnSnapshot(
        remoteSnapshot,
        remainingOps
      );
      await saveCachedSnapshot(userId, finalSnapshot);

      return {
        status: pushResult.status === 'error' ? 'partial' : 'synced',
        snapshot: finalSnapshot,
        pendingCount: remainingOps.length,
        conflicts: pushResult.conflicts,
        error: pushResult.error || null,
      };
    } catch (error) {
      const remainingOps = await getOutboxOps(userId);
      const fallbackBase = cached || {
        userId,
        email,
        expenses: [],
        incomes: [],
        savingsGoals: [],
        goldTransactions: [],
        settings: createDefaultSettingsSnapshot(),
        schemaNeedsUpdate: false,
        lastSyncedAt: null,
      };
      const overlaid = overlayPendingOpsOnSnapshot(fallbackBase, remainingOps);
      return {
        status: isAuthError(error)
          ? 'auth_required'
          : isNetworkError(error)
            ? 'offline'
            : 'error',
        snapshot: overlaid,
        pendingCount: remainingOps.length,
        conflicts: pushResult.conflicts,
        error,
      };
    }
  })();

  inFlightSyncs.set(userId, run);
  try {
    return await run;
  } finally {
    inFlightSyncs.delete(userId);
  }
}
