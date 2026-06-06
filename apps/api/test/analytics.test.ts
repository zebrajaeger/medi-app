import { describe, expect, it } from "vitest";
import type {
  AuthRepository,
  AuthSessionRecord,
  AuthUserRecord,
} from "../src/repositories/authRepository.js";
import { buildApp } from "../src/app.js";
import { AuthService } from "../src/services/authService.js";
import {
  HealthValidationError,
  type HealthRecordServiceContract,
} from "../src/services/healthRecordService.js";
import { hashPassword } from "../src/services/passwordService.js";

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

describe("Analytics routes", () => {
  it("returns period-based analytics data for authenticated users", async () => {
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
      async getAnalytics(_userId, options) {
        if (options?.period === "year") {
          throw new HealthValidationError("Invalid analytics period");
        }
        const period = options?.period === "month" ? "month" : "week";
        return {
          period,
          from: null,
          to: "2026-06-06T12:00:00.000Z",
          readings: [],
          events: [],
          summary: {
            period,
            periodStart: null,
            periodEnd: "2026-06-06T12:00:00.000Z",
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

    const app = buildApp({ logger: false, authService, healthRecordService: healthServiceStub });

    const unauthorized = await app.inject({
      method: "GET",
      url: "/api/analytics/summary?period=month",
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
    expect(login.statusCode).toBe(200);
    const sessionCookie = login.headers["set-cookie"];
    const cookieHeader = Array.isArray(sessionCookie) ? sessionCookie[0] : sessionCookie;

    const response = await app.inject({
      method: "GET",
      url: "/api/analytics/summary?period=month",
      headers: {
        cookie: cookieHeader ?? "",
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      period: "month",
      summary: {
        period: "month",
      },
    });

    const invalidResponse = await app.inject({
      method: "GET",
      url: "/api/analytics/summary?period=year",
      headers: {
        cookie: cookieHeader ?? "",
      },
    });
    expect(invalidResponse.statusCode).toBe(400);
    expect(invalidResponse.json()).toMatchObject({
      message: "Invalid analytics period",
    });

    await app.close();
  });
});
