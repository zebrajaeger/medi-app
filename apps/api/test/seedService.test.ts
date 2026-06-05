import { describe, expect, it } from "vitest";
import {
  seedRequiredData,
  seedSampleData,
  type SeedDatabaseClient,
} from "../src/services/seedService.js";
import {
  SAMPLE_EVENT_TEMPLATES,
  SAMPLE_READING_TEMPLATES,
  getDefaultCatalogItems,
} from "../src/services/seedData.js";

function createSeedDb(): SeedDatabaseClient {
  let user = {
    id: "user-1",
    username: "owner",
    passwordHash: "hash",
  };

  const catalogMap = new Map<string, { id: string }>();
  const readingMap = new Map<string, { id: string }>();
  const eventMap = new Map<string, { id: string }>();

  return {
    user: {
      async upsert(args) {
        user = {
          ...user,
          username: args.where.username,
          passwordHash: args.update.passwordHash,
        };
        return {
          id: user.id,
          username: user.username,
        };
      },
    },
    catalogItem: {
      async upsert(args) {
        const key = `${args.where.userId_type_key.userId}:${args.where.userId_type_key.type}:${args.where.userId_type_key.key}`;
        const existing = catalogMap.get(key);
        if (existing) {
          return existing;
        }
        const created = { id: `catalog-${catalogMap.size + 1}` };
        catalogMap.set(key, created);
        return created;
      },
    },
    bloodPressureReading: {
      async upsert(args) {
        const existing = readingMap.get(args.where.externalRef);
        if (existing) {
          return existing;
        }
        const created = { id: `reading-${readingMap.size + 1}` };
        readingMap.set(args.where.externalRef, created);
        return created;
      },
    },
    healthEvent: {
      async upsert(args) {
        const existing = eventMap.get(args.where.externalRef);
        if (existing) {
          return existing;
        }
        const created = { id: `event-${eventMap.size + 1}` };
        eventMap.set(args.where.externalRef, created);
        return created;
      },
    },
  };
}

describe("seedService", () => {
  it("seeds required user and default catalog items", async () => {
    const db = createSeedDb();
    const expectedCatalogItems = getDefaultCatalogItems();
    const result = await seedRequiredData(db, {
      username: "owner",
      passwordHash: "hashed-password",
    });

    expect(result.username).toBe("owner");
    expect(result.requiredCatalogItems).toBe(expectedCatalogItems.length);
    expect(result.sampleEnabled).toBe(false);
  });

  it("skips sample data when disabled", async () => {
    const db = createSeedDb();
    const required = await seedRequiredData(db, {
      username: "owner",
      passwordHash: "hashed-password",
    });

    const sample = await seedSampleData(db, {
      userId: required.userId,
      enabled: false,
    });

    expect(sample.sampleReadings).toBe(0);
    expect(sample.sampleEvents).toBe(0);
  });

  it("seeds sample readings and events when enabled", async () => {
    const db = createSeedDb();
    const required = await seedRequiredData(db, {
      username: "owner",
      passwordHash: "hashed-password",
    });

    const sample = await seedSampleData(db, {
      userId: required.userId,
      enabled: true,
      now: new Date("2026-06-05T12:00:00.000Z"),
    });

    expect(sample.sampleReadings).toBe(SAMPLE_READING_TEMPLATES.length);
    expect(sample.sampleEvents).toBe(SAMPLE_EVENT_TEMPLATES.length);
  });
});
