import type { CatalogType } from "../repositories/catalogRepository.js";
import {
  getDefaultCatalogItems,
  SAMPLE_EVENT_TEMPLATES,
  SAMPLE_READING_TEMPLATES,
  hoursAgo,
} from "./seedData.js";

export interface SeedUser {
  id: string;
  username: string;
}

export interface SeedDatabaseClient {
  user: {
    upsert(args: {
      where: { username: string };
      create: { username: string; passwordHash: string };
      update: { passwordHash: string };
    }): Promise<SeedUser>;
  };
  catalogItem: {
    upsert(args: {
      where: { userId_type_key: { userId: string; type: CatalogType; key: string } };
      create: {
        userId: string;
        type: CatalogType;
        key: string;
        label: string;
        metadata: Record<string, unknown> | null;
        isActive: boolean;
      };
      update: {
        label: string;
        metadata: Record<string, unknown> | null;
        isActive: boolean;
      };
    }): Promise<{ id: string }>;
  };
  bloodPressureReading: {
    upsert(args: {
      where: { externalRef: string };
      create: {
        userId: string;
        systolic: number;
        diastolic: number;
        pulse: number;
        measuredAt: Date;
        source: "MANUAL";
        contexts: string[];
        notes: string;
        externalRef: string;
      };
      update: {
        systolic: number;
        diastolic: number;
        pulse: number;
        measuredAt: Date;
        source: "MANUAL";
        contexts: string[];
        notes: string;
      };
    }): Promise<{ id: string }>;
  };
  healthEvent: {
    upsert(args: {
      where: { externalRef: string };
      create: {
        userId: string;
        type: string;
        occurredAt: Date;
        payload: Record<string, unknown>;
        notes: string;
        externalRef: string;
      };
      update: {
        type: string;
        occurredAt: Date;
        payload: Record<string, unknown>;
        notes: string;
      };
    }): Promise<{ id: string }>;
  };
}

export interface RequiredSeedInput {
  username: string;
  passwordHash: string;
  catalogConfigPath?: string;
}

export interface SampleSeedInput {
  userId: string;
  enabled: boolean;
  now?: Date;
}

export interface SeedSummary {
  userId: string;
  username: string;
  requiredCatalogItems: number;
  sampleReadings: number;
  sampleEvents: number;
  sampleEnabled: boolean;
}

export async function seedRequiredData(
  db: SeedDatabaseClient,
  input: RequiredSeedInput,
): Promise<SeedSummary> {
  const user = await db.user.upsert({
    where: { username: input.username },
    create: {
      username: input.username,
      passwordHash: input.passwordHash,
    },
    update: {
      passwordHash: input.passwordHash,
    },
  });

  const defaultCatalogItems = getDefaultCatalogItems(input.catalogConfigPath);
  let requiredCatalogItems = 0;
  for (const item of defaultCatalogItems) {
    await db.catalogItem.upsert({
      where: {
        userId_type_key: {
          userId: user.id,
          type: item.type,
          key: item.key,
        },
      },
      create: {
        userId: user.id,
        type: item.type,
        key: item.key,
        label: item.label,
        metadata: item.metadata ?? null,
        isActive: true,
      },
      update: {
        label: item.label,
        metadata: item.metadata ?? null,
        isActive: true,
      },
    });
    requiredCatalogItems += 1;
  }

  return {
    userId: user.id,
    username: user.username,
    requiredCatalogItems,
    sampleReadings: 0,
    sampleEvents: 0,
    sampleEnabled: false,
  };
}

export async function seedSampleData(
  db: SeedDatabaseClient,
  input: SampleSeedInput,
): Promise<{ sampleReadings: number; sampleEvents: number }> {
  if (!input.enabled) {
    return {
      sampleReadings: 0,
      sampleEvents: 0,
    };
  }

  const now = input.now ?? new Date();
  let sampleReadings = 0;
  let sampleEvents = 0;

  for (const reading of SAMPLE_READING_TEMPLATES) {
    await db.bloodPressureReading.upsert({
      where: { externalRef: reading.externalRef },
      create: {
        userId: input.userId,
        systolic: reading.systolic,
        diastolic: reading.diastolic,
        pulse: reading.pulse,
        measuredAt: hoursAgo(now, reading.hoursAgo),
        source: "MANUAL",
        contexts: reading.contexts,
        notes: reading.notes,
        externalRef: reading.externalRef,
      },
      update: {
        systolic: reading.systolic,
        diastolic: reading.diastolic,
        pulse: reading.pulse,
        measuredAt: hoursAgo(now, reading.hoursAgo),
        source: "MANUAL",
        contexts: reading.contexts,
        notes: reading.notes,
      },
    });
    sampleReadings += 1;
  }

  for (const event of SAMPLE_EVENT_TEMPLATES) {
    await db.healthEvent.upsert({
      where: { externalRef: event.externalRef },
      create: {
        userId: input.userId,
        type: event.type,
        occurredAt: hoursAgo(now, event.hoursAgo),
        payload: event.payload,
        notes: event.notes,
        externalRef: event.externalRef,
      },
      update: {
        type: event.type,
        occurredAt: hoursAgo(now, event.hoursAgo),
        payload: event.payload,
        notes: event.notes,
      },
    });
    sampleEvents += 1;
  }

  return {
    sampleReadings,
    sampleEvents,
  };
}
