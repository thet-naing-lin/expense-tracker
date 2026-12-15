import {
  DEFAULT_DISPLAY_CURRENCY,
  DEFAULT_EXCHANGE_RATES,
} from './constants.js';
import {
  createExpense,
  createGoldTransaction,
  createIncome,
  createSavingsGoal,
  DEFAULT_BUDGET_CONFIG,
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
} from './expenseService.js';
import { DEFAULT_GOLD_SETTINGS } from './gold.js';
import {
  clearOutboxOpInFlight,
  getCachedSnapshot,
  getOutboxOps,
  markOutboxOpAttempt,
  markOutboxOpInFlight,
  removeOutboxOpIfUnchanged,
  saveCachedSnapshot,
} from './offlineDb.js';
import { supabase } from './supabaseClient.js';

const inFlightSyncs = new Map();
const inFlightFlushes = new Map();

export function isNavigatorOnline() {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

export function isNetworkError(error) {
  if (!isNavigatorOnline()) return true;
  if (!error) return false;
  const message = String(error?.message || '').toLowerCase();
  const name = String(error?.name || '').toLowerCase();
  return (
    name === 'authretryablefetcherror' ||
    error?.status === 0 ||
    message.includes('failed to fetch') ||
    message.includes('networkerror') ||
    message.includes('network request failed') ||
    message.includes('load failed') ||
    message.includes('err_internet_disconnected') ||
    message.includes('fetch') && name === 'typeerror'
  );
}

export function isAuthError(error) {
  if (!error) return false;
  const status = Number(error?.status);
  const code = String(error?.code || '');
  const message = String(error?.message || '').toLowerCase();
  return (
    status === 401 ||
    status === 403 ||
    code === 'PGRST301' ||
    message.includes('jwt') ||
    message.includes('not authenticated') ||
    message.includes('invalid refresh token')
  );
}

function isNotFoundError(error) {
  const code = String(error?.code || '');
  const message = String(error?.message || '').toLowerCase();
  return (
    code === 'PGRST116' ||
    error?.status === 406 ||
    message.includes('0 rows')
  );
}

function isDuplicateKeyError(error) {
  return String(error?.code || '') === '23505';
}

function isForeignKeyError(error) {
  return String(error?.code || '') === '23503';
}

function toTimestampMs(value) {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((item, idx) => deepEqual(item, b[idx]));
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    return keysA.every(
      (k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k])
    );
  }
  return false;
}

function mergeArrayByKey({
  baseList = [],
  localList = [],
  remoteList = [],
  getKey,
  localNewerThanRemote,
}) {
  const baseMap = new Map(baseList.map((item) => [getKey(item), item]));
  const localMap = new Map(localList.map((item) => [getKey(item), item]));
  const remoteMap = new Map(remoteList.map((item) => [getKey(item), item]));

  const allKeys = [];
  const seen = new Set();
  for (const item of [...remoteList, ...localList]) {
    const k = getKey(item);
    if (!seen.has(k)) {
      seen.add(k);
      allKeys.push(k);
    }
  }

  const merged = [];
  let hadConflict = false;

  for (const key of allKeys) {
    const inBase = baseMap.has(key);
    const inLocal = localMap.has(key);
    const inRemote = remoteMap.has(key);
    const baseItem = baseMap.get(key);
    const localItem = localMap.get(key);
    const remoteItem = remoteMap.get(key);

    if (inLocal && inRemote) {
      if (!inBase) {
        if (!deepEqual(localItem, remoteItem)) {
          hadConflict = true;
        }
        merged.push(localNewerThanRemote ? localItem : remoteItem);
      } else {
        const localChanged = !deepEqual(localItem, baseItem);
        const remoteChanged = !deepEqual(remoteItem, baseItem);
        if (localChanged && remoteChanged) {
          if (!deepEqual(localItem, remoteItem)) {
            hadConflict = true;
          }
          merged.push(localNewerThanRemote ? localItem : remoteItem);
        } else if (localChanged) {
          merged.push(localItem);
        } else {
          merged.push(remoteItem);
        }
      }
    } else if (inLocal && !inRemote) {
      if (!inBase) {
        // Added locally while offline
        merged.push(localItem);
      } else {
        // Deleted remotely; keep only if edited locally and local is newer
        const localChanged = !deepEqual(localItem, baseItem);
        if (localChanged && localNewerThanRemote) {
          hadConflict = true;
          merged.push(localItem);
        }
      }
    } else if (!inLocal && inRemote) {
      if (!inBase) {
        // Added on another device
        merged.push(remoteItem);
      } else {
        // Deleted locally; keep remote only if remote edited it newer
        const remoteChanged = !deepEqual(remoteItem, baseItem);
        if (remoteChanged && !localNewerThanRemote) {
          hadConflict = true;
          merged.push(remoteItem);
        }
      }
    }
  }

  return { merged, hadConflict };
}

/**
 * 3-way merge for user_settings so changes on different devices (e.g. Device A adds a custom
 * category while Device B adds a budget top-up or changes currency) merge without wiping each other.
 */
export function mergeUserSettings({
  baseSettings,
  localSettings,
  remoteSettings,
  changedKeys = null,
  clientUpdatedAt = null,
}) {
  if (!remoteSettings) {
    return { merged: localSettings, conflicts: [] };
  }

  const base = baseSettings || remoteSettings;
  const remoteServerMs = toTimestampMs(remoteSettings.updated_at);
  const remoteEditMs = toTimestampMs(
    remoteSettings.client_updated_at || remoteSettings.updated_at
  );
  const baseMs = toTimestampMs(baseSettings?.updated_at);
  const localMs = toTimestampMs(clientUpdatedAt);
  const remoteChangedSinceBase = !baseSettings || remoteServerMs > baseMs;
  const localNewerThanRemote = !remoteChangedSinceBase || localMs >= remoteEditMs;

  const scalarFields = [
    'display_currency',
    'exchange_rates',
    'monthly_savings_goal',
    'monthly_savings_goal_currency',
    'monthly_spending_budget',
    'monthly_spending_budget_currency',
    'spending_budget_config',
    'gold_settings',
  ];

  const merged = { ...remoteSettings };
  const conflicts = [];
  const changedKeySet = Array.isArray(changedKeys) ? new Set(changedKeys) : null;

  for (const field of scalarFields) {
    const localVal = localSettings?.[field];
    const remoteVal = remoteSettings?.[field];
    const baseVal = base?.[field];

    const localTouched =
      changedKeySet?.has(field) ||
      (!baseSettings ? localVal !== undefined : !deepEqual(localVal, baseVal));
    const remoteTouched =
      remoteChangedSinceBase && !deepEqual(remoteVal, baseVal);

    if (localTouched && !remoteTouched) {
      merged[field] = localVal;
    } else if (localTouched && remoteTouched) {
      if (!deepEqual(localVal, remoteVal)) {
        conflicts.push({
          entity: 'user_settings',
          field,
          resolution: localNewerThanRemote ? 'local_wins' : 'remote_wins',
        });
      }
      merged[field] = localNewerThanRemote ? localVal : remoteVal;
    } else {
      merged[field] = remoteVal;
    }
  }

  const categoriesMerge = mergeArrayByKey({
    baseList: base?.custom_categories || [],
    localList: localSettings?.custom_categories || [],
    remoteList: remoteSettings?.custom_categories || [],
    getKey: (item) => String(item?.name || '').trim().toLowerCase(),
    localNewerThanRemote,
  });
  merged.custom_categories = categoriesMerge.merged;
  if (categoriesMerge.hadConflict) {
    conflicts.push({
      entity: 'user_settings',
      field: 'custom_categories',
      resolution: localNewerThanRemote ? 'merged_local_wins' : 'merged_remote_wins',
    });
  }

  const budgetEntriesMerge = mergeArrayByKey({
    baseList: base?.spending_budget_entries || [],
    localList: localSettings?.spending_budget_entries || [],
    remoteList: remoteSettings?.spending_budget_entries || [],
    getKey: (item) => String(item?.id || ''),
    localNewerThanRemote,
  });
  merged.spending_budget_entries = budgetEntriesMerge.merged;
  if (budgetEntriesMerge.hadConflict) {
    conflicts.push({
      entity: 'user_settings',
      field: 'spending_budget_entries',
      resolution: localNewerThanRemote ? 'merged_local_wins' : 'merged_remote_wins',
    });
  }

  const baseHistory = Array.isArray(base?.spending_budget_config?.history)
    ? base.spending_budget_config.history
    : [];
  const localHistory = Array.isArray(localSettings?.spending_budget_config?.history)
    ? localSettings.spending_budget_config.history
    : [];
  const remoteHistory = Array.isArray(remoteSettings?.spending_budget_config?.history)
    ? remoteSettings.spending_budget_config.history
    : [];
  if (baseHistory.length > 0 || localHistory.length > 0 || remoteHistory.length > 0) {
    const historyMerge = mergeArrayByKey({
      baseList: baseHistory,
      localList: localHistory,
      remoteList: remoteHistory,
      getKey: (item) => String(item?.id || ''),
      localNewerThanRemote,
    });
    const nextCfg = { ...(merged.spending_budget_config || { period_type: 'monthly', start_date: null, end_date: null }) };
    if (historyMerge.merged.length > 0) {
      nextCfg.history = historyMerge.merged;
    } else {
      delete nextCfg.history;
    }
    merged.spending_budget_config = nextCfg;
  }

  return { merged, conflicts };
}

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

async function createWithRecovery(handlers, userId, recordId, payload, clientUpdatedAt, client) {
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

/**
 * Overlay any still-pending outbox operations onto a snapshot so unsynced local changes
 * are never lost or overwritten in React state or IndexedDB.
 */
export function overlayPendingOpsOnSnapshot(snapshot, pendingOps = []) {
  if (!pendingOps.length) return snapshot;

  let expenses = [...(snapshot.expenses || [])];
  let incomes = [...(snapshot.incomes || [])];
  let savingsGoals = [...(snapshot.savingsGoals || [])];
  let goldTransactions = [...(snapshot.goldTransactions || [])];
  let settings = snapshot.settings ? { ...snapshot.settings } : null;

  for (const op of pendingOps) {
    if (op.entity === 'expense') {
      if (op.action === 'create') {
        const exists = expenses.some((e) => e.id === op.recordId);
        if (!exists) {
          expenses.unshift({
            id: op.recordId,
            user_id: op.userId,
            ...op.payload,
            created_at: op.createdAt,
            updated_at: op.clientUpdatedAt,
          });
        }
      } else if (op.action === 'update') {
        expenses = expenses.map((e) =>
          e.id === op.recordId
            ? { ...e, ...op.payload, updated_at: op.clientUpdatedAt }
            : e
        );
      } else if (op.action === 'delete') {
        expenses = expenses.filter((e) => e.id !== op.recordId);
      }
    } else if (op.entity === 'income') {
      if (op.action === 'create') {
        const exists = incomes.some((i) => i.id === op.recordId);
        if (!exists) {
          incomes.unshift({
            id: op.recordId,
            user_id: op.userId,
            ...op.payload,
            created_at: op.createdAt,
            updated_at: op.clientUpdatedAt,
          });
        }
      } else if (op.action === 'update') {
        incomes = incomes.map((i) =>
          i.id === op.recordId
            ? { ...i, ...op.payload, updated_at: op.clientUpdatedAt }
            : i
        );
      } else if (op.action === 'delete') {
        incomes = incomes.filter((i) => i.id !== op.recordId);
      }
    } else if (op.entity === 'savings_goal') {
      if (op.action === 'create') {
        const exists = savingsGoals.some((g) => g.id === op.recordId);
        if (!exists) {
          savingsGoals.push({
            id: op.recordId,
            user_id: op.userId,
            ...op.payload,
            created_at: op.createdAt,
            updated_at: op.clientUpdatedAt,
          });
        }
      } else if (op.action === 'update') {
        savingsGoals = savingsGoals.map((g) =>
          g.id === op.recordId
            ? { ...g, ...op.payload, updated_at: op.clientUpdatedAt }
            : g
        );
      } else if (op.action === 'delete') {
        savingsGoals = savingsGoals.filter((g) => g.id !== op.recordId);
      }
    } else if (op.entity === 'gold_transaction') {
      if (op.action === 'create') {
        const exists = goldTransactions.some((g) => g.id === op.recordId);
        if (!exists) {
          goldTransactions.unshift({
            id: op.recordId,
            user_id: op.userId,
            ...op.payload,
            created_at: op.createdAt,
            updated_at: op.clientUpdatedAt,
          });
        }
      } else if (op.action === 'update') {
        goldTransactions = goldTransactions.map((g) =>
          g.id === op.recordId
            ? { ...g, ...op.payload, updated_at: op.clientUpdatedAt }
            : g
        );
      } else if (op.action === 'delete') {
        goldTransactions = goldTransactions.filter((g) => g.id !== op.recordId);
      }
    } else if (op.entity === 'category_rename') {
      const { oldName, newName } = op.payload || {};
      if (oldName && newName) {
        expenses = expenses.map((e) =>
          e.category === oldName ? { ...e, category: newName } : e
        );
      }
    } else if (op.entity === 'user_settings' && op.payload) {
      const { merged } = mergeUserSettings({
        baseSettings: op.baseData,
        localSettings: op.payload,
        remoteSettings: settings || op.payload,
        changedKeys: op.changedKeys,
        clientUpdatedAt: op.clientUpdatedAt,
      });
      settings = merged;
    }
  }

  return {
    ...snapshot,
    expenses,
    incomes,
    savingsGoals,
    goldTransactions,
    settings,
  };
}

export function createDefaultSettingsSnapshot() {
  return {
    display_currency: DEFAULT_DISPLAY_CURRENCY,
    exchange_rates: DEFAULT_EXCHANGE_RATES,
    monthly_savings_goal: 0,
    monthly_savings_goal_currency: DEFAULT_DISPLAY_CURRENCY,
    monthly_spending_budget: 0,
    monthly_spending_budget_currency: DEFAULT_DISPLAY_CURRENCY,
    spending_budget_config: DEFAULT_BUDGET_CONFIG,
    spending_budget_entries: [],
    custom_categories: [],
    gold_settings: DEFAULT_GOLD_SETTINGS,
    updated_at: null,
  };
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

      const ops = await getOutboxOps(userId);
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
