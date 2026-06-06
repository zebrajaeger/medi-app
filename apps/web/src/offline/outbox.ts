type PendingEntryType = "reading" | "event";

export type PendingOutboxEntry = {
  id: string;
  type: PendingEntryType;
  payload: Record<string, unknown>;
  createdAt: string;
};

const DB_NAME = "medi-app-offline";
const DB_VERSION = 1;
const OUTBOX_STORE = "pending_outbox";

let openDbPromise: Promise<IDBDatabase | null> | null = null;

function supportsIndexedDb(): boolean {
  return typeof window !== "undefined" && "indexedDB" in window;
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
        db.createObjectStore(OUTBOX_STORE, { keyPath: "id" });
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
  const db = await getDatabase();
  if (!db) {
    return 0;
  }

  try {
    const count = await runTransaction(db, "readonly", (store) => store.count());
    return Number.isFinite(count) ? count : 0;
  } catch {
    return 0;
  }
}

export async function getPendingOutboxEntries(): Promise<PendingOutboxEntry[]> {
  const db = await getDatabase();
  if (!db) {
    return [];
  }

  try {
    const entries = await runTransaction(db, "readonly", (store) =>
      store.getAll(),
    ) as PendingOutboxEntry[];

    return entries
      .slice()
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch {
    return [];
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
