import { describe, expect, it } from "vitest";
import { ReminderScheduleService } from "../src/services/reminderScheduleService.js";
import type { ReminderSettingsPayload } from "../src/services/reminderSettingsService.js";

describe("ReminderScheduleService", () => {
  it("generates deterministic randomized schedule within configured window", () => {
    const service = new ReminderScheduleService();
    const settings: ReminderSettingsPayload = {
      enabled: true,
      allowedDays: ["MON", "TUE", "WED", "THU", "FRI"],
      windowStart: "08:00",
      windowEnd: "10:00",
      frequencyPerDay: 2,
      quietHoursEnabled: false,
      quietStart: "22:00",
      quietEnd: "07:00",
      timezone: "Europe/Berlin",
    };

    const now = new Date("2026-06-01T00:00:00.000Z"); // Monday
    const first = service.generateSchedule("user-1", settings, { days: 2, now });
    const second = service.generateSchedule("user-1", settings, { days: 2, now });

    expect(first).toEqual(second);
    expect(first.length).toBe(4);
    for (const item of first) {
      expect(item.localTime >= "08:00").toBe(true);
      expect(item.localTime < "10:00").toBe(true);
    }
  });

  it("returns empty schedule when reminders are disabled", () => {
    const service = new ReminderScheduleService();
    const items = service.generateSchedule(
      "user-1",
      {
        enabled: false,
        allowedDays: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"],
        windowStart: "08:00",
        windowEnd: "20:00",
        frequencyPerDay: 2,
        quietHoursEnabled: true,
        quietStart: "22:00",
        quietEnd: "07:00",
        timezone: null,
      },
      { days: 7, now: new Date("2026-06-01T00:00:00.000Z") },
    );

    expect(items).toEqual([]);
  });
});
