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

type CatalogType = "MEDICATION" | "CAFFEINE" | "EVENT_TYPE" | "CONTEXT";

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
  findMany(args: {
    where: { userId: string; isActive: boolean; type?: CatalogType };
    orderBy: { label: "asc" | "desc" };
  }): Promise<unknown[]>;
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
  listCatalogItems(userId: string, type?: CatalogType): Promise<unknown[]>;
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

    return new HealthRecordService(readingStore, eventStore, prisma.catalogItem);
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
    return this.readingStore.create({
      data: sanitizeReadingCreateInput(userId, input),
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
    return this.eventStore.create({
      data: sanitizeEventCreateInput(userId, input),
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

  public async listCatalogItems(userId: string, type?: CatalogType): Promise<unknown[]> {
    return this.catalogStore.findMany({
      where: {
        userId,
        isActive: true,
        ...(type ? { type } : {}),
      },
      orderBy: {
        label: "asc",
      },
    });
  }
}

function parseDateTime(value: string, fieldName: string): Date {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new HealthValidationError(`Invalid datetime for field '${fieldName}'`);
  }
  return parsed;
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
  const sanitized = value.trim();
  if (!sanitized) {
    throw new HealthValidationError("Event type is required");
  }
  if (sanitized.length > 100) {
    throw new HealthValidationError("Event type is too long");
  }
  return sanitized;
}

function sanitizeOptionalText(value: string | undefined): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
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
