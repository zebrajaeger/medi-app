import { Prisma, type PrismaClient } from "@prisma/client";

export class HealthValidationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "HealthValidationError";
  }
}

export type ReadingSource = "MANUAL" | "OCR" | "IMPORT";

export interface ReadingCreateInput {
  systolic: number;
  diastolic: number;
  pulse: number;
  measuredAt: string;
  source?: ReadingSource;
  contexts?: string[];
  notes?: string;
  externalRef?: string;
}

export interface ReadingUpdateInput {
  systolic?: number;
  diastolic?: number;
  pulse?: number;
  measuredAt?: string;
  source?: ReadingSource;
  contexts?: string[];
  notes?: string | null;
}

export interface EventCreateInput {
  type: string;
  occurredAt: string;
  payload?: Record<string, unknown>;
  notes?: string;
  externalRef?: string;
}

export interface EventUpdateInput {
  type?: string;
  occurredAt?: string;
  payload?: Record<string, unknown>;
  notes?: string | null;
}

export type CatalogType = string;

export const CONTEXT_CATALOG_TYPE = "CONTEXT";
export const EVENT_AREA_CATALOG_TYPE = "EVENT_AREA";
export const EVENT_ITEM_TYPE_PREFIX = "EVENT_ITEM:";

export interface CatalogCreateInput {
  type: CatalogType;
  key: string;
  label: string;
  metadata?: Record<string, unknown>;
}

export interface CatalogUpdateInput {
  label?: string;
  metadata?: Record<string, unknown>;
  isActive?: boolean;
}

export type AnalyticsPeriod = "day" | "week" | "month" | "all";

export interface AnalyticsSummary {
  period: AnalyticsPeriod;
  periodStart: string | null;
  periodEnd: string;
  readingCount: number;
  eventCount: number;
  highReadings: number;
  avgSystolic: number | null;
  avgDiastolic: number | null;
  avgPulse: number | null;
  minSystolic: number | null;
  maxSystolic: number | null;
}

export interface AnalyticsResult {
  period: AnalyticsPeriod;
  from: string | null;
  to: string;
  readings: unknown[];
  events: unknown[];
  summary: AnalyticsSummary;
}

interface ReadingDataStore {
  create(args: {
    data: {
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
  }): Promise<unknown>;
  upsertByExternalRef(args: {
    externalRef: string;
    create: {
      userId: string;
      systolic: number;
      diastolic: number;
      pulse: number;
      measuredAt: Date;
      source: ReadingSource;
      contexts?: string[];
      notes: string | null;
      externalRef: string;
    };
    update: {
      systolic: number;
      diastolic: number;
      pulse: number;
      measuredAt: Date;
      source: ReadingSource;
      contexts?: string[];
      notes: string | null;
    };
  }): Promise<unknown>;
  findMany(args: {
    where: {
      userId: string;
      measuredAt?: {
        gte?: Date;
        lte?: Date;
      };
    };
    orderBy: { measuredAt: "asc" | "desc" };
  }): Promise<unknown[]>;
  updateMany(args: {
    where: { id: string; userId: string };
    data: {
      systolic?: number;
      diastolic?: number;
      pulse?: number;
      measuredAt?: Date;
      source?: ReadingSource;
      contexts?: string[];
      notes?: string | null;
    };
  }): Promise<{ count: number }>;
  deleteMany(args: { where: { id: string; userId: string } }): Promise<{ count: number }>;
}

interface EventDataStore {
  create(args: {
    data: {
      userId: string;
      type: string;
      occurredAt: Date;
      payload?: Record<string, unknown>;
      notes: string | null;
      externalRef: string | null;
    };
  }): Promise<unknown>;
  upsertByExternalRef(args: {
    externalRef: string;
    create: {
      userId: string;
      type: string;
      occurredAt: Date;
      payload?: Record<string, unknown>;
      notes: string | null;
      externalRef: string;
    };
    update: {
      type: string;
      occurredAt: Date;
      payload?: Record<string, unknown>;
      notes: string | null;
    };
  }): Promise<unknown>;
  findMany(args: {
    where: {
      userId: string;
      occurredAt?: {
        gte?: Date;
        lte?: Date;
      };
      type?: string;
    };
    orderBy: { occurredAt: "asc" | "desc" };
  }): Promise<unknown[]>;
  updateMany(args: {
    where: { id: string; userId: string };
    data: {
      type?: string;
      occurredAt?: Date;
      payload?: Record<string, unknown>;
      notes?: string | null;
    };
  }): Promise<{ count: number }>;
  deleteMany(args: { where: { id: string; userId: string } }): Promise<{ count: number }>;
}

interface CatalogDataStore {
  create(args: {
    data: {
      userId: string;
      type: CatalogType;
      key: string;
      label: string;
      metadata?: Record<string, unknown>;
      isActive: boolean;
    };
  }): Promise<unknown>;
  findFirst(args: {
    where: {
      userId: string;
      type: CatalogType;
      key: string;
      isActive?: boolean;
    };
  }): Promise<unknown | null>;
  findMany(args: {
    where: { userId: string; type?: CatalogType; isActive?: boolean };
    orderBy: { createdAt: "asc" | "desc" };
  }): Promise<unknown[]>;
  updateMany(args: {
    where: { id: string; userId: string };
    data: {
      label?: string;
      metadata?: Record<string, unknown>;
      isActive?: boolean;
    };
  }): Promise<{ count: number }>;
}

export interface HealthRecordServiceContract {
  listReadings(userId: string, range?: { from?: string; to?: string }): Promise<unknown[]>;
  createReading(userId: string, input: ReadingCreateInput): Promise<unknown>;
  updateReading(userId: string, readingId: string, input: ReadingUpdateInput): Promise<boolean>;
  deleteReading(userId: string, readingId: string): Promise<boolean>;
  listEvents(
    userId: string,
    query?: { from?: string; to?: string; type?: string },
  ): Promise<unknown[]>;
  createEvent(userId: string, input: EventCreateInput): Promise<unknown>;
  updateEvent(userId: string, eventId: string, input: EventUpdateInput): Promise<boolean>;
  deleteEvent(userId: string, eventId: string): Promise<boolean>;
  listCatalogItems(userId: string, type?: CatalogType, includeInactive?: boolean): Promise<unknown[]>;
  createCatalogItem(userId: string, input: CatalogCreateInput): Promise<unknown>;
  updateCatalogItem(userId: string, catalogId: string, input: CatalogUpdateInput): Promise<boolean>;
  deleteCatalogItem(userId: string, catalogId: string): Promise<boolean>;
  getAnalytics(userId: string, options?: { period?: string }): Promise<AnalyticsResult>;
}

export class HealthRecordService implements HealthRecordServiceContract {
  public constructor(
    private readonly readingStore: ReadingDataStore,
    private readonly eventStore: EventDataStore,
    private readonly catalogStore: CatalogDataStore,
  ) {}

  public static fromPrisma(prisma: PrismaClient): HealthRecordService {
    const readingStore: ReadingDataStore = {
      async create(args) {
        return prisma.bloodPressureReading.create({
          data: {
            ...args.data,
            contexts: args.data.contexts as Prisma.InputJsonValue | undefined,
          },
        });
      },
      async upsertByExternalRef(args) {
        return prisma.bloodPressureReading.upsert({
          where: {
            externalRef: args.externalRef,
          },
          create: {
            ...args.create,
            contexts: args.create.contexts as Prisma.InputJsonValue | undefined,
          },
          update: {
            ...args.update,
            contexts: args.update.contexts as Prisma.InputJsonValue | undefined,
          },
        });
      },
      async findMany(args) {
        return prisma.bloodPressureReading.findMany(args);
      },
      async updateMany(args) {
        return prisma.bloodPressureReading.updateMany({
          ...args,
          data: {
            ...args.data,
            contexts: args.data.contexts as Prisma.InputJsonValue | undefined,
          },
        });
      },
      async deleteMany(args) {
        return prisma.bloodPressureReading.deleteMany(args);
      },
    };

    const eventStore: EventDataStore = {
      async create(args) {
        return prisma.healthEvent.create({
          data: {
            ...args.data,
            payload: args.data.payload as Prisma.InputJsonValue | undefined,
          },
        });
      },
      async upsertByExternalRef(args) {
        return prisma.healthEvent.upsert({
          where: {
            externalRef: args.externalRef,
          },
          create: {
            ...args.create,
            payload: args.create.payload as Prisma.InputJsonValue | undefined,
          },
          update: {
            ...args.update,
            payload: args.update.payload as Prisma.InputJsonValue | undefined,
          },
        });
      },
      async findMany(args) {
        return prisma.healthEvent.findMany(args);
      },
      async updateMany(args) {
        return prisma.healthEvent.updateMany({
          ...args,
          data: {
            ...args.data,
            payload: args.data.payload as Prisma.InputJsonValue | undefined,
          },
        });
      },
      async deleteMany(args) {
        return prisma.healthEvent.deleteMany(args);
      },
    };

    const catalogStore: CatalogDataStore = {
      async create(args) {
        return prisma.catalogItem.create({
          data: {
            ...args.data,
            metadata: args.data.metadata as Prisma.InputJsonValue | undefined,
          },
        });
      },
      async findFirst(args) {
        return prisma.catalogItem.findFirst(args);
      },
      async findMany(args) {
        return prisma.catalogItem.findMany(args);
      },
      async updateMany(args) {
        return prisma.catalogItem.updateMany({
          ...args,
          data: {
            ...args.data,
            metadata: args.data.metadata as Prisma.InputJsonValue | undefined,
          },
        });
      },
    };

    return new HealthRecordService(readingStore, eventStore, catalogStore);
  }

  public async listReadings(userId: string, range?: { from?: string; to?: string }): Promise<unknown[]> {
    return this.readingStore.findMany({
      where: {
        userId,
        measuredAt: range
          ? {
              ...(range.from ? { gte: parseDateTime(range.from, "from") } : {}),
              ...(range.to ? { lte: parseDateTime(range.to, "to") } : {}),
            }
          : undefined,
      },
      orderBy: {
        measuredAt: "desc",
      },
    });
  }

  public async createReading(userId: string, input: ReadingCreateInput): Promise<unknown> {
    const sanitized = sanitizeReadingCreateInput(userId, input);
    if (sanitized.externalRef) {
      return this.readingStore.upsertByExternalRef({
        externalRef: sanitized.externalRef,
        create: {
          ...sanitized,
          externalRef: sanitized.externalRef,
        },
        update: {
          systolic: sanitized.systolic,
          diastolic: sanitized.diastolic,
          pulse: sanitized.pulse,
          measuredAt: sanitized.measuredAt,
          source: sanitized.source,
          contexts: sanitized.contexts,
          notes: sanitized.notes,
        },
      });
    }

    return this.readingStore.create({
      data: sanitized,
    });
  }

  public async updateReading(
    userId: string,
    readingId: string,
    input: ReadingUpdateInput,
  ): Promise<boolean> {
    const result = await this.readingStore.updateMany({
      where: {
        id: readingId,
        userId,
      },
      data: sanitizeReadingUpdateInput(input),
    });

    return result.count > 0;
  }

  public async deleteReading(userId: string, readingId: string): Promise<boolean> {
    const result = await this.readingStore.deleteMany({
      where: {
        id: readingId,
        userId,
      },
    });
    return result.count > 0;
  }

  public async listEvents(
    userId: string,
    query?: { from?: string; to?: string; type?: string },
  ): Promise<unknown[]> {
    return this.eventStore.findMany({
      where: {
        userId,
        ...(query?.type ? { type: query.type } : {}),
        occurredAt: query
          ? {
              ...(query.from ? { gte: parseDateTime(query.from, "from") } : {}),
              ...(query.to ? { lte: parseDateTime(query.to, "to") } : {}),
            }
          : undefined,
      },
      orderBy: {
        occurredAt: "desc",
      },
    });
  }

  public async createEvent(userId: string, input: EventCreateInput): Promise<unknown> {
    const eventAreaKey = sanitizeEventType(input.type);
    await this.assertCatalogKeyExists(userId, EVENT_AREA_CATALOG_TYPE, eventAreaKey);
    await this.assertGenericEventPayload(userId, eventAreaKey, input.payload);
    const sanitized = sanitizeEventCreateInput(userId, input);
    if (sanitized.externalRef) {
      return this.eventStore.upsertByExternalRef({
        externalRef: sanitized.externalRef,
        create: {
          ...sanitized,
          externalRef: sanitized.externalRef,
        },
        update: {
          type: sanitized.type,
          occurredAt: sanitized.occurredAt,
          payload: sanitized.payload,
          notes: sanitized.notes,
        },
      });
    }

    return this.eventStore.create({
      data: sanitized,
    });
  }

  public async updateEvent(userId: string, eventId: string, input: EventUpdateInput): Promise<boolean> {
    const result = await this.eventStore.updateMany({
      where: {
        id: eventId,
        userId,
      },
      data: sanitizeEventUpdateInput(input),
    });

    return result.count > 0;
  }

  public async deleteEvent(userId: string, eventId: string): Promise<boolean> {
    const result = await this.eventStore.deleteMany({
      where: {
        id: eventId,
        userId,
      },
    });

    return result.count > 0;
  }

  public async listCatalogItems(
    userId: string,
    type?: CatalogType,
    includeInactive = false,
  ): Promise<unknown[]> {
    return this.catalogStore.findMany({
      where: {
        userId,
        ...(includeInactive ? {} : { isActive: true }),
        ...(type ? { type } : {}),
      },
      orderBy: {
        createdAt: "asc",
      },
    });
  }

  public async createCatalogItem(userId: string, input: CatalogCreateInput): Promise<unknown> {
    return this.catalogStore.create({
      data: sanitizeCatalogCreateInput(userId, input),
    });
  }

  public async updateCatalogItem(
    userId: string,
    catalogId: string,
    input: CatalogUpdateInput,
  ): Promise<boolean> {
    const result = await this.catalogStore.updateMany({
      where: {
        id: catalogId,
        userId,
      },
      data: sanitizeCatalogUpdateInput(input),
    });
    return result.count > 0;
  }

  public async deleteCatalogItem(userId: string, catalogId: string): Promise<boolean> {
    const result = await this.catalogStore.updateMany({
      where: {
        id: catalogId,
        userId,
      },
      data: {
        isActive: false,
      },
    });
    return result.count > 0;
  }

  public async getAnalytics(
    userId: string,
    options?: { period?: string },
  ): Promise<AnalyticsResult> {
    const period = parseAnalyticsPeriod(options?.period);
    const range = resolveAnalyticsRange(period, new Date());
    const rangeWhere = range.from
      ? {
          gte: range.from,
          lte: range.to,
        }
      : {
          lte: range.to,
        };

    const [readings, events] = await Promise.all([
      this.readingStore.findMany({
        where: {
          userId,
          measuredAt: rangeWhere,
        },
        orderBy: {
          measuredAt: "desc",
        },
      }),
      this.eventStore.findMany({
        where: {
          userId,
          occurredAt: rangeWhere,
        },
        orderBy: {
          occurredAt: "desc",
        },
      }),
    ]);

    const readingMetrics = readings.map((item) => ({
      systolic: getNumericField(item, "systolic"),
      diastolic: getNumericField(item, "diastolic"),
      pulse: getNumericField(item, "pulse"),
    }));
    const systolicValues = readingMetrics.map((item) => item.systolic);
    const diastolicValues = readingMetrics.map((item) => item.diastolic);
    const pulseValues = readingMetrics.map((item) => item.pulse);
    const highReadings = readingMetrics.filter(
      (item) => item.systolic >= 140 || item.diastolic >= 90,
    ).length;

    return {
      period,
      from: range.from?.toISOString() ?? null,
      to: range.to.toISOString(),
      readings,
      events,
      summary: {
        period,
        periodStart: range.from?.toISOString() ?? null,
        periodEnd: range.to.toISOString(),
        readingCount: readings.length,
        eventCount: events.length,
        highReadings,
        avgSystolic: average(systolicValues),
        avgDiastolic: average(diastolicValues),
        avgPulse: average(pulseValues),
        minSystolic: systolicValues.length ? Math.min(...systolicValues) : null,
        maxSystolic: systolicValues.length ? Math.max(...systolicValues) : null,
      },
    };
  }

  private async assertCatalogKeyExists(
    userId: string,
    type: string,
    keyValue: unknown,
  ): Promise<{ metadata?: unknown }> {
    if (typeof keyValue !== "string" || keyValue.trim().length === 0) {
      throw new HealthValidationError(`Missing catalog key for ${type.toLowerCase()}`);
    }

    const key = keyValue.trim();
    const existing = await this.catalogStore.findFirst({
      where: {
        userId,
        type,
        key,
        isActive: true,
      },
    });

    if (!existing) {
      throw new HealthValidationError(`Unknown catalog key '${key}' for ${type.toLowerCase()}`);
    }

    return existing as { metadata?: unknown };
  }

  private async assertGenericEventPayload(
    userId: string,
    eventAreaKey: string,
    payload: Record<string, unknown> | undefined,
  ): Promise<void> {
    if (!payload) {
      throw new HealthValidationError("Event payload is required");
    }

    const itemKeyValue = payload.itemKey;
    if (typeof itemKeyValue !== "string" || itemKeyValue.trim().length === 0) {
      throw new HealthValidationError("Event payload field 'itemKey' is required");
    }
    const itemKey = sanitizeCatalogKey(itemKeyValue);
    const catalogItem = await this.assertCatalogKeyExists(
      userId,
      toEventItemCatalogType(eventAreaKey),
      itemKey,
    );

    const value = payload.value;
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
      throw new HealthValidationError("Event payload field 'value' must be a positive number");
    }

    const unit = payload.unit;
    if (typeof unit !== "string" || unit.trim().length === 0) {
      throw new HealthValidationError("Event payload field 'unit' is required");
    }

    const allowedValues = parseAllowedEventValues(catalogItem.metadata);
    if (!allowedValues.length) {
      return;
    }

    const hasMatch = allowedValues.some(
      (option) => option.value === value && option.unit.toLowerCase() === unit.trim().toLowerCase(),
    );
    if (!hasMatch) {
      throw new HealthValidationError("Event value is not in configured options");
    }
  }
}

function parseDateTime(value: string, fieldName: string): Date {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new HealthValidationError(`Invalid datetime for field '${fieldName}'`);
  }
  return parsed;
}

function parseAnalyticsPeriod(value: string | undefined): AnalyticsPeriod {
  if (!value) {
    return "week";
  }

  if (value === "day" || value === "week" || value === "month" || value === "all") {
    return value;
  }

  throw new HealthValidationError("Invalid analytics period");
}

function resolveAnalyticsRange(
  period: AnalyticsPeriod,
  now: Date,
): { from: Date | null; to: Date } {
  const end = new Date(now);
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);

  if (period === "day") {
    return { from: start, to: end };
  }

  if (period === "week") {
    start.setDate(start.getDate() - 6);
    return { from: start, to: end };
  }

  if (period === "month") {
    start.setDate(start.getDate() - 29);
    return { from: start, to: end };
  }

  return { from: null, to: end };
}

function getNumericField(source: unknown, key: "systolic" | "diastolic" | "pulse"): number {
  if (!source || typeof source !== "object") {
    return 0;
  }
  const value = (source as Record<string, unknown>)[key];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function average(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  const total = values.reduce((sum, value) => sum + value, 0);
  return total / values.length;
}

function parseReadingSource(source?: string): ReadingSource {
  if (!source) {
    return "MANUAL";
  }
  if (source === "MANUAL" || source === "OCR" || source === "IMPORT") {
    return source;
  }
  throw new HealthValidationError("Invalid reading source");
}

function ensureNumericRange(value: number, min: number, max: number, fieldName: string): void {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new HealthValidationError(`${fieldName} must be between ${min} and ${max}`);
  }
}

function sanitizeContexts(value: string[] | undefined): string[] | null {
  if (!value) {
    return null;
  }

  const sanitized = value
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  return sanitized.length > 0 ? sanitized : null;
}

function sanitizeReadingCreateInput(
  userId: string,
  input: ReadingCreateInput,
): {
  userId: string;
  systolic: number;
  diastolic: number;
  pulse: number;
  measuredAt: Date;
  source: ReadingSource;
  contexts?: string[];
  notes: string | null;
  externalRef: string | null;
} {
  ensureNumericRange(input.systolic, 70, 260, "systolic");
  ensureNumericRange(input.diastolic, 40, 160, "diastolic");
  ensureNumericRange(input.pulse, 30, 220, "pulse");

  return {
    userId,
    systolic: input.systolic,
    diastolic: input.diastolic,
    pulse: input.pulse,
    measuredAt: parseDateTime(input.measuredAt, "measuredAt"),
    source: parseReadingSource(input.source),
    contexts: sanitizeContexts(input.contexts) ?? undefined,
    notes: sanitizeOptionalText(input.notes),
    externalRef: sanitizeOptionalText(input.externalRef),
  };
}

function sanitizeReadingUpdateInput(input: ReadingUpdateInput): {
  systolic?: number;
  diastolic?: number;
  pulse?: number;
  measuredAt?: Date;
  source?: ReadingSource;
  contexts?: string[];
  notes?: string | null;
} {
  const updates: {
    systolic?: number;
    diastolic?: number;
    pulse?: number;
    measuredAt?: Date;
    source?: ReadingSource;
    contexts?: string[];
    notes?: string | null;
  } = {};

  if (input.systolic !== undefined) {
    ensureNumericRange(input.systolic, 70, 260, "systolic");
    updates.systolic = input.systolic;
  }
  if (input.diastolic !== undefined) {
    ensureNumericRange(input.diastolic, 40, 160, "diastolic");
    updates.diastolic = input.diastolic;
  }
  if (input.pulse !== undefined) {
    ensureNumericRange(input.pulse, 30, 220, "pulse");
    updates.pulse = input.pulse;
  }
  if (input.measuredAt !== undefined) {
    updates.measuredAt = parseDateTime(input.measuredAt, "measuredAt");
  }
  if (input.source !== undefined) {
    updates.source = parseReadingSource(input.source);
  }
  if (input.contexts !== undefined) {
    updates.contexts = sanitizeContexts(input.contexts) ?? undefined;
  }
  if (input.notes !== undefined) {
    updates.notes = sanitizeOptionalText(input.notes ?? undefined);
  }

  if (Object.keys(updates).length === 0) {
    throw new HealthValidationError("At least one field must be provided for reading update");
  }

  return updates;
}

function sanitizeEventType(value: string): string {
  return sanitizeCatalogKey(value);
}

function sanitizeOptionalText(value: string | undefined): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function sanitizeCatalogType(value: string): CatalogType {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new HealthValidationError("Catalog type is required");
  }

  const upper = trimmed.toUpperCase();
  if (upper === CONTEXT_CATALOG_TYPE || upper === EVENT_AREA_CATALOG_TYPE) {
    return upper;
  }

  if (upper.startsWith(EVENT_ITEM_TYPE_PREFIX)) {
    const areaKey = trimmed.slice(EVENT_ITEM_TYPE_PREFIX.length);
    return toEventItemCatalogType(areaKey);
  }

  if (!/^[A-Z0-9_:-]{2,80}$/.test(upper)) {
    throw new HealthValidationError("Invalid catalog type");
  }
  return upper;
}

function sanitizeCatalogKey(value: string): string {
  const key = value.trim().toLowerCase();
  if (!key) {
    throw new HealthValidationError("Catalog key is required");
  }
  if (!/^[a-z0-9-]+$/.test(key)) {
    throw new HealthValidationError("Catalog key must match [a-z0-9-]+");
  }
  return key;
}

function toEventItemCatalogType(eventAreaKey: string): string {
  return `${EVENT_ITEM_TYPE_PREFIX}${sanitizeCatalogKey(eventAreaKey)}`;
}

function sanitizeCatalogCreateInput(
  userId: string,
  input: CatalogCreateInput,
): {
  userId: string;
  type: CatalogType;
  key: string;
  label: string;
  metadata?: Record<string, unknown>;
  isActive: boolean;
} {
  const label = input.label.trim();
  if (!label) {
    throw new HealthValidationError("Catalog label is required");
  }

  return {
    userId,
    type: sanitizeCatalogType(input.type),
    key: sanitizeCatalogKey(input.key),
    label,
    metadata: input.metadata,
    isActive: true,
  };
}

function sanitizeCatalogUpdateInput(input: CatalogUpdateInput): {
  label?: string;
  metadata?: Record<string, unknown>;
  isActive?: boolean;
} {
  const updates: {
    label?: string;
    metadata?: Record<string, unknown>;
    isActive?: boolean;
  } = {};

  if (input.label !== undefined) {
    const label = input.label.trim();
    if (!label) {
      throw new HealthValidationError("Catalog label cannot be empty");
    }
    updates.label = label;
  }

  if (input.metadata !== undefined) {
    updates.metadata = input.metadata;
  }

  if (input.isActive !== undefined) {
    updates.isActive = input.isActive;
  }

  if (Object.keys(updates).length === 0) {
    throw new HealthValidationError("At least one catalog field is required for update");
  }

  return updates;
}

function sanitizeEventCreateInput(
  userId: string,
  input: EventCreateInput,
): {
  userId: string;
  type: string;
  occurredAt: Date;
  payload?: Record<string, unknown>;
  notes: string | null;
  externalRef: string | null;
} {
  return {
    userId,
    type: sanitizeEventType(input.type),
    occurredAt: parseDateTime(input.occurredAt, "occurredAt"),
    payload: input.payload ?? undefined,
    notes: sanitizeOptionalText(input.notes),
    externalRef: sanitizeOptionalText(input.externalRef),
  };
}

function sanitizeEventUpdateInput(input: EventUpdateInput): {
  type?: string;
  occurredAt?: Date;
  payload?: Record<string, unknown>;
  notes?: string | null;
} {
  const updates: {
    type?: string;
    occurredAt?: Date;
    payload?: Record<string, unknown>;
    notes?: string | null;
  } = {};

  if (input.type !== undefined) {
    updates.type = sanitizeEventType(input.type);
  }
  if (input.occurredAt !== undefined) {
    updates.occurredAt = parseDateTime(input.occurredAt, "occurredAt");
  }
  if (input.payload !== undefined) {
    updates.payload = input.payload;
  }
  if (input.notes !== undefined) {
    updates.notes = sanitizeOptionalText(input.notes ?? undefined);
  }

  if (Object.keys(updates).length === 0) {
    throw new HealthValidationError("At least one field must be provided for event update");
  }

  return updates;
}

function parseAllowedEventValues(metadata: unknown): Array<{ value: number; unit: string }> {
  if (!metadata || typeof metadata !== "object") {
    return [];
  }

  const values = (metadata as { values?: unknown }).values;
  if (!Array.isArray(values)) {
    return [];
  }

  return values
    .map((entry) => {
      if (!entry || typeof entry !== "object") {
        return null;
      }
      const value = (entry as { value?: unknown }).value;
      const unit = (entry as { unit?: unknown }).unit;
      if (typeof value !== "number" || !Number.isFinite(value)) {
        return null;
      }
      if (typeof unit !== "string" || unit.trim().length === 0) {
        return null;
      }
      return { value, unit: unit.trim() };
    })
    .filter((entry): entry is { value: number; unit: string } => entry !== null);
}
