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
import {
  LlmProviderDisabledError,
  type LlmProviderServiceContract,
} from "../src/services/llmProviderService.js";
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
          readings: [
            {
              id: "r1",
              systolic: 121,
              diastolic: 79,
              pulse: 68,
              measuredAt: "2026-06-02T07:00:00.000Z",
            },
            {
              id: "r2",
              systolic: 123,
              diastolic: 81,
              pulse: 69,
              measuredAt: "2026-06-03T07:00:00.000Z",
            },
            {
              id: "r3",
              systolic: 141,
              diastolic: 90,
              pulse: 78,
              measuredAt: "2026-06-03T08:30:00.000Z",
            },
            {
              id: "r4",
              systolic: 119,
              diastolic: 77,
              pulse: 67,
              measuredAt: "2026-06-04T07:00:00.000Z",
            },
            {
              id: "r5",
              systolic: 139,
              diastolic: 88,
              pulse: 77,
              measuredAt: "2026-06-04T08:20:00.000Z",
            },
          ],
          events: [
            {
              id: "e1",
              type: "koffein",
              occurredAt: "2026-06-03T08:00:00.000Z",
              payload: {
                itemKey: "espresso",
                value: 2,
                unit: "Tassen",
              },
            },
            {
              id: "e2",
              type: "koffein",
              occurredAt: "2026-06-04T08:00:00.000Z",
              payload: {
                itemKey: "espresso",
                value: 2,
                unit: "Tassen",
              },
            },
          ],
          summary: {
            period,
            periodStart: null,
            periodEnd: "2026-06-06T12:00:00.000Z",
            readingCount: 5,
            eventCount: 2,
            highReadings: 2,
            avgSystolic: 128.6,
            avgDiastolic: 83,
            avgPulse: 71.8,
            minSystolic: 119,
            maxSystolic: 141,
          },
        };
      },
    };

    const llmServiceStub: LlmProviderServiceContract = {
      getStatus() {
        return {
          provider: "openai-compatible",
          enabled: true,
          configured: true,
          textModel: "test-model",
          visionModel: null,
          timeoutMs: 15000,
          maxRetries: 0,
          issues: [],
          providerCount: 1,
          providers: [
            {
              name: "primary",
              source: "primary",
              apiBaseUrl: "https://example.test/v1",
              textModel: "test-model",
              visionModel: null,
              configuredForText: true,
              configuredForVision: false,
              issues: [],
            },
          ],
        };
      },
      async listModels() {
        return [];
      },
      async requestText() {
        return {
          text: "Neutral zusammengefasst.",
          model: "test-model",
          providerName: "primary",
          latencyMs: 10,
          attempts: 1,
        };
      },
      async requestVision() {
        return {
          text: "",
          model: "vision-model",
          providerName: "primary",
          latencyMs: 10,
          attempts: 1,
        };
      },
    };

    const app = buildApp({
      logger: false,
      authService,
      healthRecordService: healthServiceStub,
      llmProviderService: llmServiceStub,
    });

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

    const insightsResponse = await app.inject({
      method: "GET",
      url: "/api/analytics/insights?period=month",
      headers: {
        cookie: cookieHeader ?? "",
      },
    });
    expect(insightsResponse.statusCode).toBe(200);
    expect(insightsResponse.json()).toMatchObject({
      period: "month",
      candidates: [
        {
          eventType: "koffein",
          itemKey: "espresso",
          transparency: {
            eventCount: 2,
          },
        },
      ],
    });

    const insightId = insightsResponse.json().candidates?.[0]?.id;
    expect(typeof insightId).toBe("string");

    const explanationResponse = await app.inject({
      method: "POST",
      url: "/api/analytics/insights/explanations",
      headers: {
        cookie: cookieHeader ?? "",
      },
      payload: {
        period: "month",
        insightId,
      },
    });
    expect(explanationResponse.statusCode).toBe(200);
    expect(explanationResponse.json()).toMatchObject({
      available: true,
      explanation: {
        text: "Neutral zusammengefasst.",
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

    const invalidExplainResponse = await app.inject({
      method: "POST",
      url: "/api/analytics/insights/explanations",
      headers: {
        cookie: cookieHeader ?? "",
      },
      payload: {
        period: "year",
        insightId: "missing",
      },
    });
    expect(invalidExplainResponse.statusCode).toBe(400);
    expect(invalidExplainResponse.json()).toMatchObject({
      message: "Invalid analytics period",
    });

    await app.close();
  });

  it("returns structured fallback when LLM explanations are disabled or unavailable", async () => {
    const passwordHash = await hashPassword("correct-password");
    const authService = new AuthService(
      createInMemoryAuthRepository({
        id: "user-2",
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
          from: "2026-06-01T00:00:00.000Z",
          to: "2026-06-07T00:00:00.000Z",
          readings: [
            { id: "r1", systolic: 120, diastolic: 80, pulse: 70, measuredAt: "2026-06-02T08:00:00.000Z" },
            { id: "r2", systolic: 122, diastolic: 81, pulse: 69, measuredAt: "2026-06-02T09:00:00.000Z" },
            { id: "r3", systolic: 140, diastolic: 89, pulse: 78, measuredAt: "2026-06-02T10:00:00.000Z" },
          ],
          events: [
            {
              id: "e1",
              type: "koffein",
              occurredAt: "2026-06-02T08:30:00.000Z",
              payload: { itemKey: "espresso", value: 1, unit: "Tasse" },
            },
          ],
          summary: {
            period: "week",
            periodStart: "2026-06-01T00:00:00.000Z",
            periodEnd: "2026-06-07T00:00:00.000Z",
            readingCount: 3,
            eventCount: 1,
            highReadings: 1,
            avgSystolic: 127.3,
            avgDiastolic: 83.3,
            avgPulse: 72.3,
            minSystolic: 120,
            maxSystolic: 140,
          },
        };
      },
    };

    const llmServiceStub: LlmProviderServiceContract = {
      getStatus() {
        return {
          provider: "openai-compatible",
          enabled: false,
          configured: false,
          textModel: null,
          visionModel: null,
          timeoutMs: 15000,
          maxRetries: 0,
          issues: ["LLM deaktiviert"],
          providerCount: 0,
          providers: [],
        };
      },
      async listModels() {
        return [];
      },
      async requestText() {
        throw new LlmProviderDisabledError("LLM deaktiviert");
      },
      async requestVision() {
        throw new LlmProviderDisabledError("LLM deaktiviert");
      },
    };

    const app = buildApp({
      logger: false,
      authService,
      healthRecordService: healthServiceStub,
      llmProviderService: llmServiceStub,
    });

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

    const insightsResponse = await app.inject({
      method: "GET",
      url: "/api/analytics/insights?period=week",
      headers: {
        cookie: cookieHeader ?? "",
      },
    });
    const insightId = insightsResponse.json().candidates?.[0]?.id;
    expect(typeof insightId).toBe("string");

    const explanationResponse = await app.inject({
      method: "POST",
      url: "/api/analytics/insights/explanations",
      headers: {
        cookie: cookieHeader ?? "",
      },
      payload: {
        period: "week",
        insightId,
      },
    });

    expect(explanationResponse.statusCode).toBe(200);
    expect(explanationResponse.json()).toMatchObject({
      available: false,
      explanation: null,
    });

    await app.close();
  });
});
