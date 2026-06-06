import { describe, expect, it } from "vitest";
import type {
  AuthRepository,
  AuthSessionRecord,
  AuthUserRecord,
} from "../src/repositories/authRepository.js";
import { buildApp } from "../src/app.js";
import { AuthService } from "../src/services/authService.js";
import type { HealthRecordServiceContract } from "../src/services/healthRecordService.js";
import { hashPassword } from "../src/services/passwordService.js";
import type { ReminderSettingsPayload } from "../src/services/reminderSettingsService.js";

function createInMemoryAuthRepository(initialUser: AuthUserRecord): AuthRepository {
  const users = new Map<string, AuthUserRecord>([[initialUser.username, initialUser]]);
  const sessions = new Map<string, AuthSessionRecord>();

  return {
    async findUserByUsername(username) {
      return users.get(username) ?? null;
    },
    async createSession(input) {
      const user = Array.from(users.values()).find((candidate) => candidate.id === input.userId);
      if (!user) {
        throw new Error("Unknown user");
      }

      const created: AuthSessionRecord = {
        id: `session-${sessions.size + 1}`,
        token: input.token,
        userId: input.userId,
        expiresAt: input.expiresAt,
        user: {
          id: user.id,
          username: user.username,
        },
      };

      sessions.set(input.token, created);
      return created;
    },
    async findSessionByToken(token) {
      return sessions.get(token) ?? null;
    },
    async deleteSessionByToken(token) {
      sessions.delete(token);
    },
  };
}

describe("Reminder routes", () => {
  it("supports reminder settings, push status and schedule for authenticated users", async () => {
    const passwordHash = await hashPassword("correct-password");
    const authService = new AuthService(
      createInMemoryAuthRepository({
        id: "user-1",
        username: "owner",
        passwordHash,
      }),
    );

    const healthServiceStub: HealthRecordServiceContract = {
      async listReadings() {
        return [];
      },
      async createReading() {
        return {};
      },
      async updateReading() {
        return true;
      },
      async deleteReading() {
        return true;
      },
      async listEvents() {
        return [];
      },
      async createEvent() {
        return {};
      },
      async updateEvent() {
        return true;
      },
      async deleteEvent() {
        return true;
      },
      async listCatalogItems() {
        return [];
      },
      async createCatalogItem() {
        return {};
      },
      async updateCatalogItem() {
        return true;
      },
      async deleteCatalogItem() {
        return true;
      },
      async getAnalytics() {
        return {
          period: "week",
          from: null,
          to: new Date().toISOString(),
          readings: [],
          events: [],
          summary: {
            period: "week",
            periodStart: null,
            periodEnd: new Date().toISOString(),
            readingCount: 0,
            eventCount: 0,
            highReadings: 0,
            avgSystolic: null,
            avgDiastolic: null,
            avgPulse: null,
            minSystolic: null,
            maxSystolic: null,
          },
        };
      },
    };

    let savedSettings: ReminderSettingsPayload = {
      enabled: false,
      allowedDays: ["MON", "WED", "FRI"],
      windowStart: "08:00",
      windowEnd: "20:00",
      frequencyPerDay: 2,
      quietHoursEnabled: true,
      quietStart: "22:00",
      quietEnd: "07:00",
      timezone: "Europe/Berlin",
    };

    const app = buildApp({
      logger: false,
      authService,
      healthRecordService: healthServiceStub,
      reminderSettingsService: {
        async getSettings() {
          return savedSettings;
        },
        async saveSettings(_userId, input) {
          savedSettings = input;
          return savedSettings;
        },
      },
      reminderPushService: {
        async getStatus() {
          return {
            configured: true,
            vapidPublicKey: "test-public-key",
            activeSubscriptions: 1,
          };
        },
        async upsertSubscription() {
          return {
            configured: true,
            vapidPublicKey: "test-public-key",
            activeSubscriptions: 1,
          };
        },
        async deactivateSubscription() {
          return {
            configured: true,
            vapidPublicKey: "test-public-key",
            activeSubscriptions: 0,
          };
        },
      },
      reminderScheduleService: {
        generateSchedule() {
          return [
            {
              scheduledAt: "2026-06-07T08:30:00.000Z",
              weekday: "SUN",
              localTime: "08:30",
            },
          ];
        },
      },
    });

    const unauthorized = await app.inject({
      method: "GET",
      url: "/api/reminders/settings",
    });
    expect(unauthorized.statusCode).toBe(401);

    const login = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: {
        username: "owner",
        password: "correct-password",
      },
    });
    const sessionCookie = login.headers["set-cookie"];
    const cookieHeader = Array.isArray(sessionCookie) ? sessionCookie[0] : sessionCookie;

    const getSettings = await app.inject({
      method: "GET",
      url: "/api/reminders/settings",
      headers: {
        cookie: cookieHeader ?? "",
      },
    });
    expect(getSettings.statusCode).toBe(200);

    const saveSettings = await app.inject({
      method: "PUT",
      url: "/api/reminders/settings",
      headers: {
        cookie: cookieHeader ?? "",
      },
      payload: {
        ...savedSettings,
        enabled: true,
      },
    });
    expect(saveSettings.statusCode).toBe(200);
    expect(saveSettings.json()).toMatchObject({
      settings: {
        enabled: true,
      },
    });

    const pushStatus = await app.inject({
      method: "GET",
      url: "/api/reminders/push/status",
      headers: {
        cookie: cookieHeader ?? "",
      },
    });
    expect(pushStatus.statusCode).toBe(200);
    expect(pushStatus.json()).toMatchObject({
      configured: true,
      activeSubscriptions: 1,
    });

    const schedule = await app.inject({
      method: "GET",
      url: "/api/reminders/schedule?days=7",
      headers: {
        cookie: cookieHeader ?? "",
      },
    });
    expect(schedule.statusCode).toBe(200);
    expect(schedule.json()).toMatchObject({
      items: [{ localTime: "08:30" }],
    });

    await app.close();
  });
});
