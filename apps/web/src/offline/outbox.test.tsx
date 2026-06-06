import { indexedDB as fakeIndexedDB } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const DB_NAME = "medi-app-offline";

async function deleteOutboxDatabase(): Promise<void> {
  if (!("indexedDB" in window) || typeof window.indexedDB?.deleteDatabase !== "function") {
    return;
  }

  await new Promise<void>((resolve) => {
    const request = window.indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

describe("offline outbox", () => {
  beforeEach(async () => {
    vi.resetModules();
    Object.defineProperty(window, "indexedDB", {
      configurable: true,
      writable: true,
      value: fakeIndexedDB,
    });
    await deleteOutboxDatabase();
  });

  afterEach(async () => {
    await deleteOutboxDatabase();
    vi.restoreAllMocks();
  });

  it("queues reading and event entries and reports pending summary", async () => {
    const outbox = await import("./outbox");

    const queuedReading = await outbox.queuePendingReading({ externalRef: "reading-1" });
    const queuedEvent = await outbox.queuePendingEvent({ externalRef: "event-1" });

    expect(queuedReading).toBe(true);
    expect(queuedEvent).toBe(true);

    const entries = await outbox.getPendingOutboxEntries();
    expect(entries).toHaveLength(2);
    expect(entries.map((entry) => entry.type).sort()).toEqual(["event", "reading"]);

    const summary = await outbox.getOutboxStatusSummary();
    expect(summary).toEqual({
      pending: 2,
      failed: 0,
      total: 2,
    });
    expect(await outbox.getPendingOutboxCount()).toBe(2);
  });

  it("marks entries as failed and updates counters", async () => {
    const outbox = await import("./outbox");
    await outbox.queuePendingReading({ externalRef: "reading-fail" });

    const [entry] = await outbox.getPendingOutboxEntries();
    expect(entry).toBeDefined();

    const marked = await outbox.markPendingOutboxEntryFailed(entry!.id, "netzwerkfehler");
    expect(marked).toBe(true);

    const updatedEntries = await outbox.getPendingOutboxEntries();
    const updatedEntry = updatedEntries.find((candidate) => candidate.id === entry!.id);
    expect(updatedEntry).toMatchObject({
      syncState: "failed",
      attemptCount: 1,
      lastError: "netzwerkfehler",
    });
    expect(updatedEntry?.lastAttemptAt).not.toBeNull();

    const summary = await outbox.getOutboxStatusSummary();
    expect(summary).toEqual({
      pending: 0,
      failed: 1,
      total: 1,
    });
  });

  it("removes synced entries from outbox", async () => {
    const outbox = await import("./outbox");
    await outbox.queuePendingEvent({ externalRef: "event-remove" });

    const [entry] = await outbox.getPendingOutboxEntries();
    expect(entry).toBeDefined();

    const removed = await outbox.removePendingOutboxEntry(entry!.id);
    expect(removed).toBe(true);

    expect(await outbox.getPendingOutboxEntries()).toEqual([]);
    expect(await outbox.getOutboxStatusSummary()).toEqual({
      pending: 0,
      failed: 0,
      total: 0,
    });
  });

  it("falls back gracefully when indexedDB is unavailable", async () => {
    vi.resetModules();
    Reflect.deleteProperty(window, "indexedDB");

    const outbox = await import("./outbox");

    expect(await outbox.queuePendingReading({ externalRef: "offline" })).toBe(false);
    expect(await outbox.queuePendingEvent({ externalRef: "offline-event" })).toBe(false);
    expect(await outbox.getPendingOutboxEntries()).toEqual([]);
    expect(await outbox.getOutboxStatusSummary()).toEqual({
      pending: 0,
      failed: 0,
      total: 0,
    });
  });
});
