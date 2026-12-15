import { openDB } from 'idb';

const DB_NAME = 'expense-tracker-offline';
const DB_VERSION = 1;

const STORE_SNAPSHOTS = 'snapshots';
const STORE_OUTBOX = 'outbox';
const STORE_META = 'meta';

const ACTIVE_SESSION_KEY = 'active_offline_session';

// Fallback in-memory stores for environments without IndexedDB (e.g. Node/jsdom tests)
const memorySnapshots = new Map();
const memoryOutbox = new Map();
const memoryMeta = new Map();

let dbPromise = null;
let memorySeq = 0;
const enqueueQueues = new Map();
const inFlightOpIds = new Set();

function runSerializedForUser(userId, task) {
  if (!userId) return task();
  const prev = enqueueQueues.get(userId) || Promise.resolve();
  const next = prev.then(task, task);
  const tail = next.catch(() => {});
  enqueueQueues.set(userId, tail);
  return next.finally(() => {
    if (enqueueQueues.get(userId) === tail) {
      enqueueQueues.delete(userId);
    }
  });
}

export function markOutboxOpInFlight(opId) {
  if (opId) inFlightOpIds.add(opId);
}

export function clearOutboxOpInFlight(opId) {
  if (opId) inFlightOpIds.delete(opId);
}

export function isOutboxOpInFlight(opId) {
  return Boolean(opId && inFlightOpIds.has(opId));
}

function hasIndexedDb() {
  return typeof globalThis !== 'undefined' && typeof globalThis.indexedDB !== 'undefined';
}

async function getDb() {
  if (!hasIndexedDb()) return null;
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
          db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'userId' });
        }
        if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
          const outboxStore = db.createObjectStore(STORE_OUTBOX, { keyPath: 'opId' });
          outboxStore.createIndex('by_userId', 'userId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'key' });
        }
      },
    }).catch(() => {
      dbPromise = null;
      return null;
    });
  }
  return dbPromise;
}

export function generateUuid() {
  if (typeof globalThis?.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  // RFC4122 v4 fallback for older environments
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function nextSeq() {
  memorySeq += 1;
  return Date.now() * 1000 + (memorySeq % 1000);
}

export async function getCachedSnapshot(userId) {
  if (!userId) return null;
  const db = await getDb();
  if (!db) {
    return memorySnapshots.get(userId) || null;
  }
  return (await db.get(STORE_SNAPSHOTS, userId)) || null;
}

export async function saveCachedSnapshot(userId, snapshot) {
  if (!userId) return null;
  const record = {
    userId,
    email: snapshot.email || null,
    expenses: Array.isArray(snapshot.expenses) ? snapshot.expenses : [],
    incomes: Array.isArray(snapshot.incomes) ? snapshot.incomes : [],
    savingsGoals: Array.isArray(snapshot.savingsGoals) ? snapshot.savingsGoals : [],
    goldTransactions: Array.isArray(snapshot.goldTransactions)
      ? snapshot.goldTransactions
      : [],
    settings: snapshot.settings || null,
    schemaNeedsUpdate: Boolean(snapshot.schemaNeedsUpdate),
    lastSyncedAt: snapshot.lastSyncedAt || null,
    updatedAt: new Date().toISOString(),
  };
  const db = await getDb();
  if (!db) {
    memorySnapshots.set(userId, record);
    return record;
  }
  await db.put(STORE_SNAPSHOTS, record);
  return record;
}

export async function clearCachedSnapshot(userId) {
  if (!userId) return;
  const db = await getDb();
  if (!db) {
    memorySnapshots.delete(userId);
    return;
  }
  await db.delete(STORE_SNAPSHOTS, userId);
}

export async function getOutboxOps(userId) {
  if (!userId) return [];
  const db = await getDb();
  let ops;
  if (!db) {
    ops = Array.from(memoryOutbox.values()).filter((op) => op.userId === userId);
  } else {
    ops = await db.getAllFromIndex(STORE_OUTBOX, 'by_userId', userId);
  }
  return ops.sort((a, b) => (a.seq || 0) - (b.seq || 0));
}

async function putOutboxOp(op) {
  const db = await getDb();
  if (!db) {
    memoryOutbox.set(op.opId, op);
    return op;
  }
  await db.put(STORE_OUTBOX, op);
  return op;
}

async function getOutboxOp(opId) {
  if (!opId) return null;
  const db = await getDb();
  if (!db) {
    return memoryOutbox.get(opId) || null;
  }
  return (await db.get(STORE_OUTBOX, opId)) || null;
}

export async function removeOutboxOp(opId) {
  if (!opId) return;
  const db = await getDb();
  if (!db) {
    memoryOutbox.delete(opId);
    return;
  }
  await db.delete(STORE_OUTBOX, opId);
}

export async function removeOutboxOpIfUnchanged(opId, expectedRevision, userId = null) {
  if (!opId) return false;
  const current = await getOutboxOp(opId);
  if (!current) return false;
  const targetUserId = userId || current.userId;
  return runSerializedForUser(targetUserId, async () => {
    const latest = await getOutboxOp(opId);
    if (!latest) return false;
    if (
      expectedRevision !== undefined &&
      expectedRevision !== null &&
      (latest.revision || 1) !== expectedRevision
    ) {
      return false;
    }
    await removeOutboxOp(opId);
    return true;
  });
}

export async function clearOutboxForUser(userId) {
  const ops = await getOutboxOps(userId);
  await Promise.all(ops.map((op) => removeOutboxOp(op.opId)));
}

/**
 * Enqueue a mutation into the user's offline outbox with safe same-record coalescing.
 * Preserves `baseUpdatedAt` / `baseData` from the earliest un-synced edit so multi-device
 * conflict checks compare against the last known server version.
 */
export async function enqueueOutboxOp(userId, opInput) {
  if (!userId) return null;
  return runSerializedForUser(userId, async () => {
    const now = new Date().toISOString();
    const existingOps = await getOutboxOps(userId);

    // Coalesce user_settings into a single pending non-in-flight op per user, preserving initial baseData
    if (opInput.entity === 'user_settings') {
      const existing = existingOps.find(
        (op) => op.entity === 'user_settings' && !inFlightOpIds.has(op.opId)
      );
      if (existing) {
        const mergedKeys = Array.from(
          new Set([...(existing.changedKeys || []), ...(opInput.changedKeys || [])])
        );
        const updatedOp = {
          ...existing,
          payload: opInput.payload,
          changedKeys: mergedKeys,
          clientUpdatedAt: opInput.clientUpdatedAt || now,
          revision: (existing.revision || 1) + 1,
          lastError: null,
        };
        await putOutboxOp(updatedOp);
        return updatedOp;
      }
    }

    // Update category names inside any pending non-in-flight create/update expense ops when renaming a category
    if (opInput.entity === 'category_rename') {
      const { oldName, newName } = opInput.payload || {};
      for (const op of existingOps) {
        if (
          !inFlightOpIds.has(op.opId) &&
          op.entity === 'expense' &&
          (op.action === 'create' || op.action === 'update') &&
          op.payload?.category === oldName
        ) {
          await putOutboxOp({
            ...op,
            payload: { ...op.payload, category: newName },
            revision: (op.revision || 1) + 1,
          });
        }
      }
    }

    // Coalesce record-level CRUD for non-in-flight ops of expense, income, savings_goal, gold_transaction
    if (
      opInput.recordId &&
      ['expense', 'income', 'savings_goal', 'gold_transaction'].includes(
        opInput.entity
      )
    ) {
      const matching = existingOps.filter(
        (op) =>
          !inFlightOpIds.has(op.opId) &&
          op.entity === opInput.entity &&
          op.recordId === opInput.recordId
      );
      const latest = matching[matching.length - 1];

      if (latest) {
        if (latest.action === 'create' && opInput.action === 'update') {
          const updatedOp = {
            ...latest,
            payload: { ...latest.payload, ...opInput.payload },
            clientUpdatedAt: opInput.clientUpdatedAt || now,
            revision: (latest.revision || 1) + 1,
            lastError: null,
          };
          await putOutboxOp(updatedOp);
          return updatedOp;
        }

        if (latest.action === 'create' && opInput.action === 'delete') {
          // Never reached server — cancel the pending create cleanly
          await removeOutboxOp(latest.opId);
          return null;
        }

        if (latest.action === 'update' && opInput.action === 'update') {
          const updatedOp = {
            ...latest,
            payload: { ...latest.payload, ...opInput.payload },
            clientUpdatedAt: opInput.clientUpdatedAt || now,
            revision: (latest.revision || 1) + 1,
            lastError: null,
          };
          await putOutboxOp(updatedOp);
          return updatedOp;
        }

        if (latest.action === 'update' && opInput.action === 'delete') {
          const updatedOp = {
            ...latest,
            action: 'delete',
            payload: null,
            clientUpdatedAt: opInput.clientUpdatedAt || now,
            revision: (latest.revision || 1) + 1,
            lastError: null,
          };
          await putOutboxOp(updatedOp);
          return updatedOp;
        }

        if (latest.action === 'delete' && opInput.action === 'delete') {
          return latest;
        }
      }
    }

    const newOp = {
      opId: generateUuid(),
      userId,
      entity: opInput.entity,
      action: opInput.action,
      recordId: opInput.recordId || null,
      payload: opInput.payload || null,
      changedKeys: opInput.changedKeys || null,
      baseUpdatedAt: opInput.baseUpdatedAt || null,
      baseData: opInput.baseData || null,
      clientUpdatedAt: opInput.clientUpdatedAt || now,
      createdAt: now,
      seq: nextSeq(),
      revision: 1,
      attempts: 0,
      lastError: null,
    };

    await putOutboxOp(newOp);
    return newOp;
  });
}

export async function markOutboxOpAttempt(op, errorMessage) {
  return runSerializedForUser(op?.userId, async () => {
    const current = (await getOutboxOp(op.opId)) || op;
    const updated = {
      ...current,
      attempts: (current.attempts || 0) + 1,
      lastError: errorMessage || null,
    };
    await putOutboxOp(updated);
    return updated;
  });
}

export async function getSavedOfflineSession() {
  const db = await getDb();
  if (!db) {
    return memoryMeta.get(ACTIVE_SESSION_KEY) || null;
  }
  return (await db.get(STORE_META, ACTIVE_SESSION_KEY)) || null;
}

export async function saveOfflineSession({ userId, email }) {
  if (!userId) return;
  const record = {
    key: ACTIVE_SESSION_KEY,
    userId,
    email: email || null,
    savedAt: new Date().toISOString(),
  };
  const db = await getDb();
  if (!db) {
    memoryMeta.set(ACTIVE_SESSION_KEY, record);
    return;
  }
  await db.put(STORE_META, record);
}

export async function clearOfflineSession() {
  const db = await getDb();
  if (!db) {
    memoryMeta.delete(ACTIVE_SESSION_KEY);
    return;
  }
  await db.delete(STORE_META, ACTIVE_SESSION_KEY);
}

export async function resetOfflineDbForTests() {
  memorySnapshots.clear();
  memoryOutbox.clear();
  memoryMeta.clear();
  enqueueQueues.clear();
  inFlightOpIds.clear();
  memorySeq = 0;
  const db = await getDb();
  if (db) {
    await Promise.all([
      db.clear(STORE_SNAPSHOTS),
      db.clear(STORE_OUTBOX),
      db.clear(STORE_META),
    ]);
  }
}
