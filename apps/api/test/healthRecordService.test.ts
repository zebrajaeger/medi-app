import { describe, expect, it } from "vitest";
import {
  HealthRecordService,
  HealthValidationError,
  type ReadingSource,
} from "../src/services/healthRecordService.js";

type ReadingRecord = {
  id: string;
  userId: string;
  systolic: number;
  diastolic: number;
  pulse: number;
  measuredAt: Date;
  source: ReadingSource;
  contexts?: string[];
  notes: string | null;
  externalRef: string | null;
};

type EventRecord = {
  id: string;
  userId: string;
  type: string;
  occurredAt: Date;
  payload?: Record<string, unknown>;
  notes: string | null;
  externalRef: string | null;
};

function createInMemoryHealthService(): HealthRecordService {
  const readings: ReadingRecord[] = [];
  const events: EventRecord[] = [];
  const catalogItems: Array<{
    id: string;
    userId: string;
    type: "MEDICATION" | "CAFFEINE" | "EVENT_TYPE" | "CONTEXT";
    key: string;
    label: string;
    metadata?: Record<string, unknown>;
    isActive: boolean;
  }> = [
    {
      id: "c1",
      userId: "user-1",
      type: "MEDICATION",
      key: "ramipril",
      label: "Ramipril",
      metadata: {
        doses: [
          { value: 2.5, unit: "mg" },
          { value: 5, unit: "mg" },
        ],
      },
      isActive: true,
    },
    {
      id: "c2",
      userId: "user-1",
      type: "CAFFEINE",
      key: "espresso",
      label: "Espresso",
      isActive: true,
    },
    {
      id: "c3",
      userId: "user-1",
      type: "EVENT_TYPE",
      key: "medication-intake",
      label: "Medikament eingenommen",
      isActive: true,
    },
    {
      id: "c4",
      userId: "user-1",
      type: "EVENT_TYPE",
      key: "caffeine-intake",
      label: "Koffein eingenommen",
      isActive: true,
    },
  ];

  const readingStore = {
    async create(args: { data: Omit<ReadingRecord, "id"> }) {
      const created = {
        id: `reading-${readings.length + 1}`,
        ...args.data,
      };
      readings.push(created);
      return created;
    },
    async findMany(args: {
      where: { userId: string; measuredAt?: { gte?: Date; lte?: Date } };
      orderBy: { measuredAt: "asc" | "desc" };
    }) {
      const filtered = readings.filter((item) => {
        if (item.userId !== args.where.userId) {
          return false;
        }
        if (!args.where.measuredAt) {
          return true;
        }
        const lowerOk = args.where.measuredAt.gte ? item.measuredAt >= args.where.measuredAt.gte : true;
        const upperOk = args.where.measuredAt.lte ? item.measuredAt <= args.where.measuredAt.lte : true;
        return lowerOk && upperOk;
      });

      return filtered.sort((a, b) => {
        return args.orderBy.measuredAt === "asc"
          ? a.measuredAt.getTime() - b.measuredAt.getTime()
          : b.measuredAt.getTime() - a.measuredAt.getTime();
      });
    },
    async updateMany(args: {
      where: { id: string; userId: string };
      data: Partial<Omit<ReadingRecord, "id" | "userId" | "externalRef">>;
    }) {
      const idx = readings.findIndex(
        (item) => item.id === args.where.id && item.userId === args.where.userId,
      );
      if (idx < 0) {
        return { count: 0 };
      }
      readings[idx] = {
        ...readings[idx],
        ...args.data,
      };
      return { count: 1 };
    },
    async deleteMany(args: { where: { id: string; userId: string } }) {
      const before = readings.length;
      const kept = readings.filter(
        (item) => !(item.id === args.where.id && item.userId === args.where.userId),
      );
      readings.length = 0;
      readings.push(...kept);
      return { count: before - kept.length };
    },
  };

  const eventStore = {
    async create(args: { data: Omit<EventRecord, "id"> }) {
      const created = {
        id: `event-${events.length + 1}`,
        ...args.data,
      };
      events.push(created);
      return created;
    },
    async findMany(args: {
      where: { userId: string; occurredAt?: { gte?: Date; lte?: Date }; type?: string };
      orderBy: { occurredAt: "asc" | "desc" };
    }) {
      const filtered = events.filter((item) => {
        if (item.userId !== args.where.userId) {
          return false;
        }
        if (args.where.type && item.type !== args.where.type) {
          return false;
        }
        if (!args.where.occurredAt) {
          return true;
        }
        const lowerOk = args.where.occurredAt.gte ? item.occurredAt >= args.where.occurredAt.gte : true;
        const upperOk = args.where.occurredAt.lte ? item.occurredAt <= args.where.occurredAt.lte : true;
        return lowerOk && upperOk;
      });

      return filtered.sort((a, b) => {
        return args.orderBy.occurredAt === "asc"
          ? a.occurredAt.getTime() - b.occurredAt.getTime()
          : b.occurredAt.getTime() - a.occurredAt.getTime();
      });
    },
    async updateMany(args: {
      where: { id: string; userId: string };
      data: Partial<Omit<EventRecord, "id" | "userId" | "externalRef">>;
    }) {
      const idx = events.findIndex((item) => item.id === args.where.id && item.userId === args.where.userId);
      if (idx < 0) {
        return { count: 0 };
      }
      events[idx] = {
        ...events[idx],
        ...args.data,
      };
      return { count: 1 };
    },
    async deleteMany(args: { where: { id: string; userId: string } }) {
      const before = events.length;
      const kept = events.filter(
        (item) => !(item.id === args.where.id && item.userId === args.where.userId),
      );
      events.length = 0;
      events.push(...kept);
      return { count: before - kept.length };
    },
  };

  const catalogStore = {
    async create(args: {
      data: {
        userId: string;
        type: "MEDICATION" | "CAFFEINE" | "EVENT_TYPE" | "CONTEXT";
        key: string;
        label: string;
        metadata?: Record<string, unknown>;
        isActive: boolean;
      };
    }) {
      const created = {
        id: `catalog-${catalogItems.length + 1}`,
        ...args.data,
      };
      catalogItems.push(created);
      return created;
    },
    async findFirst(args: {
      where: {
        userId: string;
        type: "MEDICATION" | "CAFFEINE" | "EVENT_TYPE" | "CONTEXT";
        key: string;
        isActive?: boolean;
      };
    }) {
      return (
        catalogItems.find(
          (item) =>
            item.userId === args.where.userId &&
            item.type === args.where.type &&
            item.key === args.where.key &&
            (args.where.isActive === undefined || item.isActive === args.where.isActive),
        ) ?? null
      );
    },
    async findMany(args: {
      where: {
        userId: string;
        isActive?: boolean;
        type?: "MEDICATION" | "CAFFEINE" | "EVENT_TYPE" | "CONTEXT";
      };
      orderBy: { label: "asc" | "desc" };
    }) {
      return catalogItems.filter((item) => {
        if (item.userId !== args.where.userId) {
          return false;
        }
        if (args.where.isActive !== undefined && item.isActive !== args.where.isActive) {
          return false;
        }
        if (args.where.type && item.type !== args.where.type) {
          return false;
        }
        return true;
      });
    },
    async updateMany(args: {
      where: { id: string; userId: string };
      data: {
        label?: string;
        metadata?: Record<string, unknown>;
        isActive?: boolean;
      };
    }) {
      const idx = catalogItems.findIndex(
        (item) => item.id === args.where.id && item.userId === args.where.userId,
      );
      if (idx < 0) {
        return { count: 0 };
      }
      catalogItems[idx] = {
        ...catalogItems[idx],
        ...args.data,
      };
      return { count: 1 };
    },
  };

  return new HealthRecordService(readingStore, eventStore, catalogStore);
}

describe("HealthRecordService", () => {
  it("creates valid reading and preserves measuredAt timestamp", async () => {
    const service = createInMemoryHealthService();
    const measuredAt = "2026-06-05T10:15:00.000Z";

    const created = (await service.createReading("user-1", {
      systolic: 132,
      diastolic: 84,
      pulse: 72,
      measuredAt,
      contexts: ["resting"],
      source: "MANUAL",
    })) as { measuredAt: Date };

    expect(created.measuredAt.toISOString()).toBe(measuredAt);

    const listed = (await service.listReadings("user-1")) as Array<{ measuredAt: Date }>;
    expect(listed).toHaveLength(1);
    expect(listed[0]?.measuredAt.toISOString()).toBe(measuredAt);
  });

  it("rejects invalid measurement values", async () => {
    const service = createInMemoryHealthService();

    await expect(
      service.createReading("user-1", {
        systolic: 20,
        diastolic: 80,
        pulse: 70,
        measuredAt: "2026-06-05T10:15:00.000Z",
      }),
    ).rejects.toThrow(HealthValidationError);
  });

  it("enforces ownership for update and delete", async () => {
    const service = createInMemoryHealthService();

    const created = (await service.createReading("user-1", {
      systolic: 132,
      diastolic: 84,
      pulse: 72,
      measuredAt: "2026-06-05T10:15:00.000Z",
      source: "MANUAL",
    })) as { id: string };

    const updatedAsOtherUser = await service.updateReading("user-2", created.id, {
      notes: "unauthorized",
    });
    const deletedAsOtherUser = await service.deleteReading("user-2", created.id);

    expect(updatedAsOtherUser).toBe(false);
    expect(deletedAsOtherUser).toBe(false);
  });

  it("validates event time and returns filtered catalog entries", async () => {
    const service = createInMemoryHealthService();

    await expect(
      service.createEvent("user-1", {
        type: "caffeine-intake",
        occurredAt: "not-a-date",
        payload: { caffeineType: "espresso", amount: 1 },
      }),
    ).rejects.toThrow(HealthValidationError);

    const catalog = (await service.listCatalogItems("user-1", "MEDICATION")) as Array<{
      key: string;
    }>;

    expect(catalog).toHaveLength(1);
    expect(catalog[0]?.key).toBe("ramipril");
  });

  it("enforces catalog consistency for medication and supports catalog management", async () => {
    const service = createInMemoryHealthService();

    await expect(
      service.createEvent("user-1", {
        type: "medication-intake",
        occurredAt: "2026-06-05T10:15:00.000Z",
        payload: { medication: "unknown-med", dose: 5, unit: "mg" },
      }),
    ).rejects.toThrow(HealthValidationError);

    await expect(
      service.createEvent("user-1", {
        type: "medication-intake",
        occurredAt: "2026-06-05T10:15:00.000Z",
        payload: { medication: "ramipril", dose: 7, unit: "mg" },
      }),
    ).rejects.toThrow(HealthValidationError);

    const createdCatalog = (await service.createCatalogItem("user-1", {
      type: "MEDICATION",
      key: "amlodipine",
      label: "Amlodipine",
    })) as { id: string };

    const updated = await service.updateCatalogItem("user-1", createdCatalog.id, {
      label: "Amlodipine 5mg",
    });
    expect(updated).toBe(true);

    const deleted = await service.deleteCatalogItem("user-1", createdCatalog.id);
    expect(deleted).toBe(true);
  });
});
