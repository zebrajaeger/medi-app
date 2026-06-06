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
    type: string;
    key: string;
    label: string;
    metadata?: Record<string, unknown>;
    isActive: boolean;
  }> = [
    {
      id: "c1",
      userId: "user-1",
      type: "EVENT_AREA",
      key: "medikament",
      label: "Medikament",
      isActive: true,
    },
    {
      id: "c2",
      userId: "user-1",
      type: "EVENT_ITEM:medikament",
      key: "ramipril",
      label: "Ramipril",
      metadata: {
        values: [
          { value: 2.5, unit: "mg" },
          { value: 5, unit: "mg" },
        ],
      },
      isActive: true,
    },
    {
      id: "c3",
      userId: "user-1",
      type: "EVENT_AREA",
      key: "koffein",
      label: "Koffein",
      isActive: true,
    },
    {
      id: "c4",
      userId: "user-1",
      type: "EVENT_ITEM:koffein",
      key: "espresso",
      label: "Espresso",
      metadata: {
        values: [
          { value: 1, unit: "Tasse" },
          { value: 2, unit: "Tassen" },
        ],
      },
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
    async upsertByExternalRef(args: {
      externalRef: string;
      create: Omit<ReadingRecord, "id"> & { externalRef: string };
      update: Omit<ReadingRecord, "id" | "userId" | "externalRef">;
    }) {
      const existingIndex = readings.findIndex((item) => item.externalRef === args.externalRef);
      if (existingIndex >= 0) {
        const existing = readings[existingIndex]!;
        const updated: ReadingRecord = {
          ...existing,
          ...args.update,
        };
        readings[existingIndex] = updated;
        return updated;
      }

      const created: ReadingRecord = {
        id: `reading-${readings.length + 1}`,
        ...args.create,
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
    async upsertByExternalRef(args: {
      externalRef: string;
      create: Omit<EventRecord, "id"> & { externalRef: string };
      update: Omit<EventRecord, "id" | "userId" | "externalRef">;
    }) {
      const existingIndex = events.findIndex((item) => item.externalRef === args.externalRef);
      if (existingIndex >= 0) {
        const existing = events[existingIndex]!;
        const updated: EventRecord = {
          ...existing,
          ...args.update,
        };
        events[existingIndex] = updated;
        return updated;
      }

      const created: EventRecord = {
        id: `event-${events.length + 1}`,
        ...args.create,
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
        type: string;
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
        type: string;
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
        type?: string;
      };
      orderBy: { createdAt: "asc" | "desc" };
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

  it("upserts readings by externalRef for duplicate-safe sync retries", async () => {
    const service = createInMemoryHealthService();

    await service.createReading("user-1", {
      systolic: 130,
      diastolic: 84,
      pulse: 72,
      measuredAt: "2026-06-05T10:15:00.000Z",
      source: "MANUAL",
      externalRef: "reading-sync-1",
    });

    await service.createReading("user-1", {
      systolic: 144,
      diastolic: 92,
      pulse: 81,
      measuredAt: "2026-06-05T10:45:00.000Z",
      source: "MANUAL",
      externalRef: "reading-sync-1",
    });

    const readings = (await service.listReadings("user-1")) as Array<{
      id: string;
      systolic: number;
      diastolic: number;
      pulse: number;
      externalRef: string | null;
    }>;

    expect(readings).toHaveLength(1);
    expect(readings[0]?.externalRef).toBe("reading-sync-1");
    expect(readings[0]?.systolic).toBe(144);
    expect(readings[0]?.diastolic).toBe(92);
    expect(readings[0]?.pulse).toBe(81);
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
        type: "koffein",
        occurredAt: "not-a-date",
        payload: { itemKey: "espresso", value: 1, unit: "Tasse" },
      }),
    ).rejects.toThrow(HealthValidationError);

    const catalog = (await service.listCatalogItems("user-1", "EVENT_AREA")) as Array<{
      key: string;
    }>;

    expect(catalog).toHaveLength(2);
    expect(catalog[0]?.key).toBe("medikament");
  });

  it("upserts events by externalRef for duplicate-safe sync retries", async () => {
    const service = createInMemoryHealthService();

    await service.createEvent("user-1", {
      type: "koffein",
      occurredAt: "2026-06-05T10:15:00.000Z",
      payload: { itemKey: "espresso", value: 1, unit: "Tasse" },
      externalRef: "event-sync-1",
    });

    await service.createEvent("user-1", {
      type: "koffein",
      occurredAt: "2026-06-05T11:15:00.000Z",
      payload: { itemKey: "espresso", value: 2, unit: "Tassen" },
      externalRef: "event-sync-1",
    });

    const events = (await service.listEvents("user-1")) as Array<{
      type: string;
      payload: { itemKey?: string; value?: number; unit?: string } | null;
      externalRef: string | null;
    }>;

    expect(events).toHaveLength(1);
    expect(events[0]?.externalRef).toBe("event-sync-1");
    expect(events[0]?.type).toBe("koffein");
    expect(events[0]?.payload?.itemKey).toBe("espresso");
    expect(events[0]?.payload?.value).toBe(2);
    expect(events[0]?.payload?.unit).toBe("Tassen");
  });

  it("enforces catalog consistency for generic events and supports catalog management", async () => {
    const service = createInMemoryHealthService();

    await expect(
      service.createEvent("user-1", {
        type: "medikament",
        occurredAt: "2026-06-05T10:15:00.000Z",
        payload: { itemKey: "unknown-med", value: 5, unit: "mg" },
      }),
    ).rejects.toThrow(HealthValidationError);

    await expect(
      service.createEvent("user-1", {
        type: "medikament",
        occurredAt: "2026-06-05T10:15:00.000Z",
        payload: { itemKey: "ramipril", value: 7, unit: "mg" },
      }),
    ).rejects.toThrow(HealthValidationError);

    const createdCatalog = (await service.createCatalogItem("user-1", {
      type: "EVENT_AREA",
      key: "sport",
      label: "Sport",
    })) as { id: string };

    const updated = await service.updateCatalogItem("user-1", createdCatalog.id, {
      label: "Amlodipine 5mg",
    });
    expect(updated).toBe(true);

    const deleted = await service.deleteCatalogItem("user-1", createdCatalog.id);
    expect(deleted).toBe(true);
  });

  it("returns period-based analytics with summary values", async () => {
    const service = createInMemoryHealthService();
    const now = Date.now();
    const withinDay = new Date(now - 60 * 60 * 1000).toISOString();
    const olderThanWeek = new Date(now - 10 * 24 * 60 * 60 * 1000).toISOString();

    await service.createReading("user-1", {
      systolic: 150,
      diastolic: 95,
      pulse: 78,
      measuredAt: withinDay,
      source: "MANUAL",
    });
    await service.createReading("user-1", {
      systolic: 122,
      diastolic: 79,
      pulse: 68,
      measuredAt: olderThanWeek,
      source: "MANUAL",
    });

    await service.createEvent("user-1", {
      type: "medikament",
      occurredAt: withinDay,
      payload: { itemKey: "ramipril", value: 5, unit: "mg" },
    });
    await service.createEvent("user-1", {
      type: "koffein",
      occurredAt: olderThanWeek,
      payload: { itemKey: "espresso", value: 1, unit: "Tasse" },
    });

    const dayAnalytics = await service.getAnalytics("user-1", { period: "day" });
    expect(dayAnalytics.readings).toHaveLength(1);
    expect(dayAnalytics.events).toHaveLength(1);
    expect(dayAnalytics.summary.readingCount).toBe(1);
    expect(dayAnalytics.summary.eventCount).toBe(1);
    expect(dayAnalytics.summary.highReadings).toBe(1);
    expect(dayAnalytics.summary.avgSystolic).toBe(150);
    expect(dayAnalytics.summary.avgDiastolic).toBe(95);
    expect(dayAnalytics.summary.avgPulse).toBe(78);
    expect(dayAnalytics.summary.minSystolic).toBe(150);
    expect(dayAnalytics.summary.maxSystolic).toBe(150);
  });

  it("returns empty analytics summary when no readings are present", async () => {
    const service = createInMemoryHealthService();

    const analytics = await service.getAnalytics("user-1", { period: "week" });
    expect(analytics.readings).toHaveLength(0);
    expect(analytics.events).toHaveLength(0);
    expect(analytics.summary.readingCount).toBe(0);
    expect(analytics.summary.eventCount).toBe(0);
    expect(analytics.summary.highReadings).toBe(0);
    expect(analytics.summary.avgSystolic).toBeNull();
    expect(analytics.summary.avgDiastolic).toBeNull();
    expect(analytics.summary.avgPulse).toBeNull();
    expect(analytics.summary.minSystolic).toBeNull();
    expect(analytics.summary.maxSystolic).toBeNull();
  });

  it("applies the week boundary inclusively at the range start", async () => {
    const service = createInMemoryHealthService();
    const weekStart = new Date();
    weekStart.setHours(0, 0, 0, 0);
    weekStart.setDate(weekStart.getDate() - 6);
    const justBeforeWeekStart = new Date(weekStart.getTime() - 1);

    await service.createReading("user-1", {
      systolic: 130,
      diastolic: 80,
      pulse: 70,
      measuredAt: weekStart.toISOString(),
      source: "MANUAL",
    });
    await service.createReading("user-1", {
      systolic: 111,
      diastolic: 71,
      pulse: 61,
      measuredAt: justBeforeWeekStart.toISOString(),
      source: "MANUAL",
    });

    await service.createEvent("user-1", {
      type: "medikament",
      occurredAt: weekStart.toISOString(),
      payload: { itemKey: "ramipril", value: 5, unit: "mg" },
    });
    await service.createEvent("user-1", {
      type: "koffein",
      occurredAt: justBeforeWeekStart.toISOString(),
      payload: { itemKey: "espresso", value: 1, unit: "Tasse" },
    });

    const weekAnalytics = await service.getAnalytics("user-1", { period: "week" });
    expect(weekAnalytics.readings).toHaveLength(1);
    expect(weekAnalytics.events).toHaveLength(1);

    const weekReading = weekAnalytics.readings[0] as { systolic: number };
    const weekEvent = weekAnalytics.events[0] as { type: string };
    expect(weekReading.systolic).toBe(130);
    expect(weekEvent.type).toBe("medikament");
  });

  it("calculates all-time summary averages, min and max across multiple values", async () => {
    const service = createInMemoryHealthService();

    await service.createReading("user-1", {
      systolic: 120,
      diastolic: 75,
      pulse: 60,
      measuredAt: "2026-05-01T08:00:00.000Z",
      source: "MANUAL",
    });
    await service.createReading("user-1", {
      systolic: 150,
      diastolic: 95,
      pulse: 90,
      measuredAt: "2026-05-02T08:00:00.000Z",
      source: "MANUAL",
    });

    const allAnalytics = await service.getAnalytics("user-1", { period: "all" });
    expect(allAnalytics.summary.readingCount).toBe(2);
    expect(allAnalytics.summary.avgSystolic).toBe(135);
    expect(allAnalytics.summary.avgDiastolic).toBe(85);
    expect(allAnalytics.summary.avgPulse).toBe(75);
    expect(allAnalytics.summary.minSystolic).toBe(120);
    expect(allAnalytics.summary.maxSystolic).toBe(150);
    expect(allAnalytics.summary.highReadings).toBe(1);
  });
});
