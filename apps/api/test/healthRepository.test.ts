import { describe, expect, it } from "vitest";
import {
  HealthRepository,
  type BloodPressureReadingRecord,
  type EventStore,
  type HealthEventRecord,
  type ReadingStore,
} from "../src/repositories/healthRepository.js";

function createReadingStore(): ReadingStore {
  const records: BloodPressureReadingRecord[] = [];

  return {
    async create(args) {
      const now = new Date();
      const created: BloodPressureReadingRecord = {
        id: `reading-${records.length + 1}`,
        ...args.data,
        createdAt: now,
        updatedAt: now,
      };
      records.push(created);
      return created;
    },
    async upsert(args) {
      const idx = records.findIndex((item) => item.externalRef === args.where.externalRef);
      if (idx >= 0) {
        const updated = {
          ...records[idx],
          ...args.update,
          updatedAt: new Date(),
        };
        records[idx] = updated;
        return updated;
      }

      const now = new Date();
      const created: BloodPressureReadingRecord = {
        id: `reading-${records.length + 1}`,
        ...args.create,
        createdAt: now,
        updatedAt: now,
      };
      records.push(created);
      return created;
    },
    async findMany(args) {
      return records.filter((item) => {
        if (item.userId !== args.where.userId) {
          return false;
        }
        if (!args.where.measuredAt) {
          return true;
        }
        const gteOk = args.where.measuredAt.gte ? item.measuredAt >= args.where.measuredAt.gte : true;
        const lteOk = args.where.measuredAt.lte ? item.measuredAt <= args.where.measuredAt.lte : true;
        return gteOk && lteOk;
      });
    },
  };
}

function createEventStore(): EventStore {
  const records: HealthEventRecord[] = [];

  return {
    async create(args) {
      const now = new Date();
      const created: HealthEventRecord = {
        id: `event-${records.length + 1}`,
        ...args.data,
        createdAt: now,
        updatedAt: now,
      };
      records.push(created);
      return created;
    },
    async upsert(args) {
      const idx = records.findIndex((item) => item.externalRef === args.where.externalRef);
      if (idx >= 0) {
        const updated = {
          ...records[idx],
          ...args.update,
          updatedAt: new Date(),
        };
        records[idx] = updated;
        return updated;
      }

      const now = new Date();
      const created: HealthEventRecord = {
        id: `event-${records.length + 1}`,
        ...args.create,
        createdAt: now,
        updatedAt: now,
      };
      records.push(created);
      return created;
    },
    async findMany(args) {
      return records.filter((item) => {
        if (item.userId !== args.where.userId) {
          return false;
        }
        if (!args.where.occurredAt) {
          return true;
        }
        const gteOk = args.where.occurredAt.gte ? item.occurredAt >= args.where.occurredAt.gte : true;
        const lteOk = args.where.occurredAt.lte ? item.occurredAt <= args.where.occurredAt.lte : true;
        return gteOk && lteOk;
      });
    },
  };
}

describe("HealthRepository", () => {
  it("creates and filters readings", async () => {
    const now = new Date("2026-06-05T12:00:00.000Z");
    const repository = new HealthRepository(createReadingStore(), createEventStore());

    await repository.createReading({
      userId: "user-1",
      systolic: 130,
      diastolic: 82,
      pulse: 70,
      measuredAt: new Date("2026-06-04T12:00:00.000Z"),
      contexts: ["resting"],
    });

    await repository.upsertReadingByExternalRef({
      userId: "user-1",
      externalRef: "sample-reading",
      systolic: 145,
      diastolic: 90,
      pulse: 85,
      measuredAt: now,
      contexts: ["working"],
      notes: "Stress",
    });

    const filtered = await repository.listReadings("user-1", {
      from: new Date("2026-06-05T00:00:00.000Z"),
      to: new Date("2026-06-05T23:59:59.000Z"),
    });

    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.systolic).toBe(145);
  });

  it("creates and filters events", async () => {
    const repository = new HealthRepository(createReadingStore(), createEventStore());

    await repository.createEvent({
      userId: "user-1",
      type: "caffeine-intake",
      occurredAt: new Date("2026-06-05T09:00:00.000Z"),
      payload: { kind: "espresso", amount: 1 },
    });

    await repository.upsertEventByExternalRef({
      userId: "user-1",
      externalRef: "event-2",
      type: "medication-intake",
      occurredAt: new Date("2026-06-05T11:00:00.000Z"),
      payload: { medication: "ramipril", dose: 5 },
    });

    const events = await repository.listEvents("user-1", {
      from: new Date("2026-06-05T10:00:00.000Z"),
    });

    expect(events).toHaveLength(1);
    expect(events[0]?.type).toBe("medication-intake");
  });
});

