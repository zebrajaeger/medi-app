import { describe, expect, it } from "vitest";
import {
  ReminderSettingsService,
  ReminderValidationError,
  type ReminderSettingsPayload,
} from "../src/services/reminderSettingsService.js";

function createInMemoryReminderService(): ReminderSettingsService {
  const records = new Map<
    string,
    {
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
  >();

  const store = {
    async findByUserId(userId: string) {
      return records.get(userId) ?? null;
    },
    async upsertByUserId(
      userId: string,
      data: {
        enabled: boolean;
        allowedDays: unknown;
        windowStartMinutes: number;
        windowEndMinutes: number;
        frequencyPerDay: number;
        quietHoursEnabled: boolean;
        quietStartMinutes: number | null;
        quietEndMinutes: number | null;
        timezone: string | null;
      },
    ) {
      const saved = {
        userId,
        ...data,
      };
      records.set(userId, saved);
      return saved;
    },
  };

  return new ReminderSettingsService(store);
}

describe("ReminderSettingsService", () => {
  it("returns default settings for users without persisted config", async () => {
    const service = createInMemoryReminderService();

    const settings = await service.getSettings("user-1");

    expect(settings).toMatchObject({
      enabled: false,
      windowStart: "08:00",
      windowEnd: "20:00",
      frequencyPerDay: 2,
      quietHoursEnabled: true,
      quietStart: "22:00",
      quietEnd: "07:00",
    });
    expect(settings.allowedDays).toEqual(["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]);
  });

  it("saves and reloads valid reminder settings", async () => {
    const service = createInMemoryReminderService();
    const input: ReminderSettingsPayload = {
      enabled: true,
      allowedDays: ["WED", "MON", "MON", "FRI"],
      windowStart: "09:00",
      windowEnd: "18:30",
      frequencyPerDay: 3,
      quietHoursEnabled: true,
      quietStart: "22:30",
      quietEnd: "06:30",
      timezone: "Europe/Berlin",
    };

    const saved = await service.saveSettings("user-1", input);
    expect(saved.allowedDays).toEqual(["MON", "WED", "FRI"]);
    expect(saved.frequencyPerDay).toBe(3);

    const reloaded = await service.getSettings("user-1");
    expect(reloaded).toEqual(saved);
  });

  it("rejects invalid reminder settings", async () => {
    const service = createInMemoryReminderService();

    await expect(
      service.saveSettings("user-1", {
        enabled: true,
        allowedDays: [],
        windowStart: "09:00",
        windowEnd: "18:00",
        frequencyPerDay: 2,
        quietHoursEnabled: false,
        quietStart: "22:00",
        quietEnd: "07:00",
        timezone: null,
      }),
    ).rejects.toThrow(ReminderValidationError);

    await expect(
      service.saveSettings("user-1", {
        enabled: true,
        allowedDays: ["MON"],
        windowStart: "18:00",
        windowEnd: "09:00",
        frequencyPerDay: 2,
        quietHoursEnabled: false,
        quietStart: "22:00",
        quietEnd: "07:00",
        timezone: null,
      }),
    ).rejects.toThrow(ReminderValidationError);

    await expect(
      service.saveSettings("user-1", {
        enabled: true,
        allowedDays: ["MON"],
        windowStart: "09:00",
        windowEnd: "18:00",
        frequencyPerDay: 17,
        quietHoursEnabled: false,
        quietStart: "22:00",
        quietEnd: "07:00",
        timezone: null,
      }),
    ).rejects.toThrow(ReminderValidationError);
  });
});
