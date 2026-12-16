import {
  DEFAULT_DISPLAY_CURRENCY,
  DEFAULT_EXCHANGE_RATES,
} from '../constants.js';
import { DEFAULT_BUDGET_CONFIG } from '../expenseService.js';
import { DEFAULT_GOLD_SETTINGS } from '../gold.js';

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
    (message.includes('fetch') && name === 'typeerror')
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

export function isNotFoundError(error) {
  const code = String(error?.code || '');
  const message = String(error?.message || '').toLowerCase();
  return (
    code === 'PGRST116' ||
    error?.status === 406 ||
    message.includes('0 rows')
  );
}

export function isDuplicateKeyError(error) {
  return String(error?.code || '') === '23505';
}

export function isForeignKeyError(error) {
  return String(error?.code || '') === '23503';
}

export function toTimestampMs(value) {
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
    const nextCfg = {
      ...(merged.spending_budget_config || {
        period_type: 'monthly',
        start_date: null,
        end_date: null,
      }),
    };
    if (historyMerge.merged.length > 0) {
      nextCfg.history = historyMerge.merged;
    } else {
      delete nextCfg.history;
    }
    merged.spending_budget_config = nextCfg;
  }

  return { merged, conflicts };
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
