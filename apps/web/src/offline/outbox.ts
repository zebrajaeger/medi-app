type PendingEntryType = "reading" | "event";
type OutboxSyncState = "pending" | "failed";

export type PendingOutboxEntry = {
  id: string;
  type: PendingEntryType;
  payload: Record<string, unknown>;
  createdAt: string;
  syncState: OutboxSyncState;
  attemptCount: number;
  lastAttemptAt: string | null;
  lastError: string | null;
};

export type OutboxStatusSummary = {
  pending: number;
  failed: number;
  total: number;
};

const DB_NAME = "medi-app-offline";
const DB_VERSION = 2;
const OUTBOX_STORE = "pending_outbox";

let openDbPromise: Promise<IDBDatabase | null> | null = null;

function supportsIndexedDb(): boolean {
  return (
    typeof window !== "undefined" &&
    "indexedDB" in window &&
    typeof window.indexedDB?.open === "function"
  );
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (!supportsIndexedDb()) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(OUTBOX_STORE)) {
        const store = db.createObjectStore(OUTBOX_STORE, { keyPath: "id" });
        store.createIndex("syncState", "syncState", { unique: false });
        return;
      }

      const transaction = request.transaction;
      if (!transaction) {
        return;
      }
      const store = transaction.objectStore(OUTBOX_STORE);
      if (!store.indexNames.contains("syncState")) {
        store.createIndex("syncState", "syncState", { unique: false });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
      };
      resolve(db);
    };

    request.onerror = () => {
      resolve(null);
    };
  });
}

async function getDatabase(): Promise<IDBDatabase | null> {
  if (!openDbPromise) {
    openDbPromise = openDatabase();
  }
  return openDbPromise;
}

function runTransaction<T>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  callback: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(OUTBOX_STORE, mode);
    const store = transaction.objectStore(OUTBOX_STORE);
    const request = callback(store);

    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error("IndexedDB request failed"));
    };
  });
}

function createOutboxId(type: PendingEntryType): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${type}-${crypto.randomUUID()}`;
  }
  return `${type}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function createClientReference(type: PendingEntryType): string {
  return createOutboxId(type);
}

function normalizeOutboxEntry(raw: unknown): PendingOutboxEntry | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const input = raw as Record<string, unknown>;
  const id = typeof input.id === "string" ? input.id.trim() : "";
  const type = input.type;
  const payload = input.payload;
  const createdAt =
    typeof input.createdAt === "string" && input.createdAt.trim().length > 0
      ? input.createdAt
      : new Date().toISOString();
  const syncState = input.syncState === "failed" ? "failed" : "pending";
  const attemptCount =
    typeof input.attemptCount === "number" && Number.isFinite(input.attemptCount) && input.attemptCount >= 0
      ? Math.floor(input.attemptCount)
      : 0;
  const lastAttemptAt =
    typeof input.lastAttemptAt === "string" && input.lastAttemptAt.trim().length > 0
      ? input.lastAttemptAt
      : null;
  const lastError =
    typeof input.lastError === "string" && input.lastError.trim().length > 0
      ? input.lastError
      : null;

  if (!id || (type !== "reading" && type !== "event")) {
    return null;
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }

  return {
    id,
    type,
    payload: payload as Record<string, unknown>,
    createdAt,
    syncState,
    attemptCount,
    lastAttemptAt,
    lastError,
  };
}

async function addPendingEntry(
  type: PendingEntryType,
  payload: Record<string, unknown>,
): Promise<boolean> {
  const db = await getDatabase();
  if (!db) {
    return false;
  }

  const entry: PendingOutboxEntry = {
    id: createOutboxId(type),
    type,
    payload,
    createdAt: new Date().toISOString(),
    syncState: "pending",
    attemptCount: 0,
    lastAttemptAt: null,
    lastError: null,
  };

  try {
    await runTransaction(db, "readwrite", (store) => store.put(entry));
    return true;
  } catch {
    return false;
  }
}

export async function queuePendingReading(payload: Record<string, unknown>): Promise<boolean> {
  return addPendingEntry("reading", payload);
}

export async function queuePendingEvent(payload: Record<string, unknown>): Promise<boolean> {
  return addPendingEntry("event", payload);
}

export async function getPendingOutboxCount(): Promise<number> {
  const summary = await getOutboxStatusSummary();
  return summary.pending;
}

export async function getPendingOutboxEntries(): Promise<PendingOutboxEntry[]> {
  const db = await getDatabase();
  if (!db) {
    return [];
  }

  try {
    const entries = (await runTransaction(db, "readonly", (store) =>
      store.getAll(),
    )) as unknown[];

    return entries
      .map((entry) => normalizeOutboxEntry(entry))
      .filter((entry): entry is PendingOutboxEntry => entry !== null)
      .slice()
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch {
    return [];
  }
}

export async function getOutboxStatusSummary(): Promise<OutboxStatusSummary> {
  const entries = await getPendingOutboxEntries();
  let pending = 0;
  let failed = 0;

  for (const entry of entries) {
    if (entry.syncState === "failed") {
      failed += 1;
      continue;
    }
    pending += 1;
  }

  return {
    pending,
    failed,
    total: entries.length,
  };
}

export async function markPendingOutboxEntryFailed(
  entryId: string,
  errorMessage: string,
): Promise<boolean> {
  const db = await getDatabase();
  if (!db) {
    return false;
  }

  const entries = await getPendingOutboxEntries();
  const existingEntry = entries.find((entry) => entry.id === entryId);
  if (!existingEntry) {
    return false;
  }

  const normalizedError = errorMessage.trim() || "Synchronisierung fehlgeschlagen";
  const updatedEntry: PendingOutboxEntry = {
    ...existingEntry,
    syncState: "failed",
    attemptCount: existingEntry.attemptCount + 1,
    lastAttemptAt: new Date().toISOString(),
    lastError: normalizedError,
  };

  try {
    await runTransaction(db, "readwrite", (store) => store.put(updatedEntry));
    return true;
  } catch {
    return false;
  }
}

export async function removePendingOutboxEntry(entryId: string): Promise<boolean> {
  const db = await getDatabase();
  if (!db) {
    return false;
  }

  try {
    await runTransaction(db, "readwrite", (store) => store.delete(entryId));
    return true;
  } catch {
    return false;
  }
}
