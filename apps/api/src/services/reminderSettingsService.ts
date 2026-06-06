import { Prisma, type PrismaClient } from "@prisma/client";

export class ReminderValidationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "ReminderValidationError";
  }
}

export type ReminderWeekday = "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN";

export interface ReminderSettingsPayload {
  enabled: boolean;
  allowedDays: ReminderWeekday[];
  windowStart: string;
  windowEnd: string;
  frequencyPerDay: number;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
  timezone: string | null;
}

interface ReminderSettingsRecord {
  userId: string;
  enabled: boolean;
  allowedDays: unknown;
  windowStartMinutes: number;
  windowEndMinutes: number;
  frequencyPerDay: number;
  quietHoursEnabled: boolean;
  quietStartMinutes: number | null;
  quietEndMinutes: number | null;
  timezone: string | null;
}

interface ReminderSettingsStore {
  findByUserId(userId: string): Promise<ReminderSettingsRecord | null>;
  upsertByUserId(
    userId: string,
    data: Omit<ReminderSettingsRecord, "userId">,
  ): Promise<ReminderSettingsRecord>;
}

const REMINDER_WEEKDAYS: ReminderWeekday[] = [
  "MON",
  "TUE",
  "WED",
  "THU",
  "FRI",
  "SAT",
  "SUN",
];

const DEFAULT_REMINDER_SETTINGS: ReminderSettingsPayload = {
  enabled: false,
  allowedDays: [...REMINDER_WEEKDAYS],
  windowStart: "08:00",
  windowEnd: "20:00",
  frequencyPerDay: 2,
  quietHoursEnabled: true,
  quietStart: "22:00",
  quietEnd: "07:00",
  timezone: null,
};

export class ReminderSettingsService {
  public constructor(private readonly store: ReminderSettingsStore) {}

  public static fromPrisma(prisma: PrismaClient): ReminderSettingsService {
    const store: ReminderSettingsStore = {
      async findByUserId(userId) {
        const record = await prisma.reminderSettings.findUnique({
          where: { userId },
        });
        if (!record) {
          return null;
        }
        return {
          userId: record.userId,
          enabled: record.enabled,
          allowedDays: record.allowedDays,
          windowStartMinutes: record.windowStartMinutes,
          windowEndMinutes: record.windowEndMinutes,
          frequencyPerDay: record.frequencyPerDay,
          quietHoursEnabled: record.quietHoursEnabled,
          quietStartMinutes: record.quietStartMinutes,
          quietEndMinutes: record.quietEndMinutes,
          timezone: record.timezone,
        };
      },
      async upsertByUserId(userId, data) {
        const record = await prisma.reminderSettings.upsert({
          where: { userId },
          create: {
            userId,
            enabled: data.enabled,
            allowedDays: data.allowedDays as Prisma.InputJsonValue,
            windowStartMinutes: data.windowStartMinutes,
            windowEndMinutes: data.windowEndMinutes,
            frequencyPerDay: data.frequencyPerDay,
            quietHoursEnabled: data.quietHoursEnabled,
            quietStartMinutes: data.quietStartMinutes,
            quietEndMinutes: data.quietEndMinutes,
            timezone: data.timezone,
          },
          update: {
            enabled: data.enabled,
            allowedDays: data.allowedDays as Prisma.InputJsonValue,
            windowStartMinutes: data.windowStartMinutes,
            windowEndMinutes: data.windowEndMinutes,
            frequencyPerDay: data.frequencyPerDay,
            quietHoursEnabled: data.quietHoursEnabled,
            quietStartMinutes: data.quietStartMinutes,
            quietEndMinutes: data.quietEndMinutes,
            timezone: data.timezone,
          },
        });

        return {
          userId: record.userId,
          enabled: record.enabled,
          allowedDays: record.allowedDays,
          windowStartMinutes: record.windowStartMinutes,
          windowEndMinutes: record.windowEndMinutes,
          frequencyPerDay: record.frequencyPerDay,
          quietHoursEnabled: record.quietHoursEnabled,
          quietStartMinutes: record.quietStartMinutes,
          quietEndMinutes: record.quietEndMinutes,
          timezone: record.timezone,
        };
      },
    };

    return new ReminderSettingsService(store);
  }

  public async getSettings(userId: string): Promise<ReminderSettingsPayload> {
    const record = await this.store.findByUserId(userId);
    if (!record) {
      return { ...DEFAULT_REMINDER_SETTINGS };
    }

    return toReminderPayload(record);
  }

  public async saveSettings(
    userId: string,
    input: ReminderSettingsPayload,
  ): Promise<ReminderSettingsPayload> {
    const sanitized = sanitizeReminderInput(input);
    const saved = await this.store.upsertByUserId(userId, sanitized);
    return toReminderPayload(saved);
  }
}

function toReminderPayload(record: ReminderSettingsRecord): ReminderSettingsPayload {
  const days = normalizeAllowedDays(record.allowedDays);

  return {
    enabled: record.enabled,
    allowedDays: days.length ? days : [...REMINDER_WEEKDAYS],
    windowStart: minutesToTime(record.windowStartMinutes),
    windowEnd: minutesToTime(record.windowEndMinutes),
    frequencyPerDay: clampFrequency(record.frequencyPerDay),
    quietHoursEnabled: record.quietHoursEnabled,
    quietStart: minutesToTime(record.quietStartMinutes ?? timeToMinutes(DEFAULT_REMINDER_SETTINGS.quietStart)),
    quietEnd: minutesToTime(record.quietEndMinutes ?? timeToMinutes(DEFAULT_REMINDER_SETTINGS.quietEnd)),
    timezone: sanitizeTimezone(record.timezone),
  };
}

function sanitizeReminderInput(
  input: ReminderSettingsPayload,
): Omit<ReminderSettingsRecord, "userId"> {
  const allowedDays = normalizeAllowedDays(input.allowedDays);
  const enabled = input.enabled === true;
  const windowStartMinutes = timeToMinutes(input.windowStart);
  const windowEndMinutes = timeToMinutes(input.windowEnd);
  const frequencyPerDay = parseFrequency(input.frequencyPerDay);
  const quietHoursEnabled = input.quietHoursEnabled === true;
  const quietStartMinutes = timeToMinutes(input.quietStart);
  const quietEndMinutes = timeToMinutes(input.quietEnd);
  const timezone = sanitizeTimezone(input.timezone);

  if (enabled && allowedDays.length === 0) {
    throw new ReminderValidationError("Mindestens ein Erinnerungstag muss aktiv sein.");
  }
  if (windowStartMinutes >= windowEndMinutes) {
    throw new ReminderValidationError("Zeitfenster muss innerhalb eines Tages liegen (Start vor Ende).");
  }
  if (quietHoursEnabled && quietStartMinutes === quietEndMinutes) {
    throw new ReminderValidationError("Ruhezeit braucht unterschiedliche Start- und Endzeit.");
  }

  return {
    enabled,
    allowedDays,
    windowStartMinutes,
    windowEndMinutes,
    frequencyPerDay,
    quietHoursEnabled,
    quietStartMinutes,
    quietEndMinutes,
    timezone,
  };
}

function normalizeAllowedDays(input: unknown): ReminderWeekday[] {
  if (!Array.isArray(input)) {
    return [];
  }

  const unique: ReminderWeekday[] = [];
  for (const rawDay of input) {
    if (typeof rawDay !== "string") {
      continue;
    }

    const day = rawDay.toUpperCase();
    if (!isReminderWeekday(day)) {
      continue;
    }
    if (!unique.includes(day)) {
      unique.push(day);
    }
  }

  return unique.sort((a, b) => REMINDER_WEEKDAYS.indexOf(a) - REMINDER_WEEKDAYS.indexOf(b));
}

function isReminderWeekday(value: string): value is ReminderWeekday {
  return REMINDER_WEEKDAYS.includes(value as ReminderWeekday);
}

function timeToMinutes(value: string): number {
  if (typeof value !== "string") {
    throw new ReminderValidationError("Zeitformat ist ungueltig.");
  }

  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) {
    throw new ReminderValidationError("Zeitformat muss HH:MM sein.");
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours * 60 + minutes;
}

function minutesToTime(value: number): string {
  const safe = Math.max(0, Math.min(23 * 60 + 59, Math.floor(value)));
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`;
}

function clampFrequency(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_REMINDER_SETTINGS.frequencyPerDay;
  }

  const rounded = Math.floor(value);
  if (rounded < 1) {
    return 1;
  }
  if (rounded > 12) {
    return 12;
  }
  return rounded;
}

function parseFrequency(value: number): number {
  if (!Number.isFinite(value)) {
    throw new ReminderValidationError("Frequenz muss zwischen 1 und 12 pro Tag liegen.");
  }

  const rounded = Math.floor(value);
  if (rounded < 1 || rounded > 12) {
    throw new ReminderValidationError("Frequenz muss zwischen 1 und 12 pro Tag liegen.");
  }
  return rounded;
}

function sanitizeTimezone(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.length > 120) {
    throw new ReminderValidationError("Zeitzone ist zu lang.");
  }
  return trimmed;
}
