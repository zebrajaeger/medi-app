export type ReadingSource = "MANUAL" | "OCR" | "IMPORT";

export interface BloodPressureReadingRecord {
  id: string;
  userId: string;
  systolic: number;
  diastolic: number;
  pulse: number;
  measuredAt: Date;
  source: ReadingSource;
  contexts: unknown;
  notes: string | null;
  externalRef: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface HealthEventRecord {
  id: string;
  userId: string;
  type: string;
  occurredAt: Date;
  payload: unknown;
  notes: string | null;
  externalRef: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReadingInput {
  userId: string;
  systolic: number;
  diastolic: number;
  pulse: number;
  measuredAt: Date;
  source?: ReadingSource;
  contexts?: unknown;
  notes?: string;
  externalRef?: string;
}

export interface EventInput {
  userId: string;
  type: string;
  occurredAt: Date;
  payload?: unknown;
  notes?: string;
  externalRef?: string;
}

export interface ReadingStore {
  create(args: {
    data: Omit<BloodPressureReadingRecord, "id" | "createdAt" | "updatedAt">;
  }): Promise<BloodPressureReadingRecord>;
  upsert(args: {
    where: { externalRef: string };
    create: Omit<BloodPressureReadingRecord, "id" | "createdAt" | "updatedAt">;
    update: Partial<Omit<BloodPressureReadingRecord, "id" | "userId" | "externalRef" | "createdAt" | "updatedAt">>;
  }): Promise<BloodPressureReadingRecord>;
  findMany(args: {
    where: {
      userId: string;
      measuredAt?: {
        gte?: Date;
        lte?: Date;
      };
    };
  }): Promise<BloodPressureReadingRecord[]>;
}

export interface EventStore {
  create(args: { data: Omit<HealthEventRecord, "id" | "createdAt" | "updatedAt"> }): Promise<HealthEventRecord>;
  upsert(args: {
    where: { externalRef: string };
    create: Omit<HealthEventRecord, "id" | "createdAt" | "updatedAt">;
    update: Partial<Omit<HealthEventRecord, "id" | "userId" | "externalRef" | "createdAt" | "updatedAt">>;
  }): Promise<HealthEventRecord>;
  findMany(args: {
    where: {
      userId: string;
      occurredAt?: {
        gte?: Date;
        lte?: Date;
      };
    };
  }): Promise<HealthEventRecord[]>;
}

export class HealthRepository {
  public constructor(
    private readonly readingStore: ReadingStore,
    private readonly eventStore: EventStore,
  ) {}

  public async createReading(input: ReadingInput): Promise<BloodPressureReadingRecord> {
    return this.readingStore.create({
      data: {
        userId: input.userId,
        systolic: input.systolic,
        diastolic: input.diastolic,
        pulse: input.pulse,
        measuredAt: input.measuredAt,
        source: input.source ?? "MANUAL",
        contexts: input.contexts ?? null,
        notes: input.notes ?? null,
        externalRef: input.externalRef ?? null,
      },
    });
  }

  public async upsertReadingByExternalRef(input: ReadingInput & { externalRef: string }): Promise<BloodPressureReadingRecord> {
    return this.readingStore.upsert({
      where: {
        externalRef: input.externalRef,
      },
      create: {
        userId: input.userId,
        systolic: input.systolic,
        diastolic: input.diastolic,
        pulse: input.pulse,
        measuredAt: input.measuredAt,
        source: input.source ?? "MANUAL",
        contexts: input.contexts ?? null,
        notes: input.notes ?? null,
        externalRef: input.externalRef,
      },
      update: {
        systolic: input.systolic,
        diastolic: input.diastolic,
        pulse: input.pulse,
        measuredAt: input.measuredAt,
        source: input.source ?? "MANUAL",
        contexts: input.contexts ?? null,
        notes: input.notes ?? null,
      },
    });
  }

  public async listReadings(
    userId: string,
    range?: { from?: Date; to?: Date },
  ): Promise<BloodPressureReadingRecord[]> {
    return this.readingStore.findMany({
      where: {
        userId,
        measuredAt: range
          ? {
              ...(range.from ? { gte: range.from } : {}),
              ...(range.to ? { lte: range.to } : {}),
            }
          : undefined,
      },
    });
  }

  public async createEvent(input: EventInput): Promise<HealthEventRecord> {
    return this.eventStore.create({
      data: {
        userId: input.userId,
        type: input.type,
        occurredAt: input.occurredAt,
        payload: input.payload ?? null,
        notes: input.notes ?? null,
        externalRef: input.externalRef ?? null,
      },
    });
  }

  public async upsertEventByExternalRef(input: EventInput & { externalRef: string }): Promise<HealthEventRecord> {
    return this.eventStore.upsert({
      where: {
        externalRef: input.externalRef,
      },
      create: {
        userId: input.userId,
        type: input.type,
        occurredAt: input.occurredAt,
        payload: input.payload ?? null,
        notes: input.notes ?? null,
        externalRef: input.externalRef,
      },
      update: {
        type: input.type,
        occurredAt: input.occurredAt,
        payload: input.payload ?? null,
        notes: input.notes ?? null,
      },
    });
  }

  public async listEvents(
    userId: string,
    range?: { from?: Date; to?: Date },
  ): Promise<HealthEventRecord[]> {
    return this.eventStore.findMany({
      where: {
        userId,
        occurredAt: range
          ? {
              ...(range.from ? { gte: range.from } : {}),
              ...(range.to ? { lte: range.to } : {}),
            }
          : undefined,
      },
    });
  }
}

