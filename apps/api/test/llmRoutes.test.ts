import { describe, expect, it } from "vitest";
import type {
  AuthRepository,
  AuthSessionRecord,
  AuthUserRecord,
} from "../src/repositories/authRepository.js";
import { buildApp } from "../src/app.js";
import { AuthService } from "../src/services/authService.js";
import type { HealthRecordServiceContract } from "../src/services/healthRecordService.js";
import {
  LlmProviderConfigError,
  LlmProviderUpstreamError,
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

function createHealthServiceStub(): HealthRecordServiceContract {
  return {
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
}

async function loginAndGetCookie(app: ReturnType<typeof buildApp>): Promise<string> {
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
  return cookieHeader ?? "";
}

describe("LLM routes", () => {
  it("returns LLM status and smoke-test result for authenticated users", async () => {
    const passwordHash = await hashPassword("correct-password");
    const authService = new AuthService(
      createInMemoryAuthRepository({
        id: "user-1",
        username: "owner",
        passwordHash,
      }),
    );

    const llmService: LlmProviderServiceContract = {
      getStatus() {
        return {
          provider: "openai-compatible",
          enabled: true,
          configured: true,
          textModel: "gpt-test",
          visionModel: "vision-test",
          timeoutMs: 15000,
          maxRetries: 1,
          issues: [],
          providerCount: 1,
          providers: [
            {
              name: "primary",
              source: "primary",
              apiBaseUrl: "https://example.com/v1",
              textModel: "gpt-test",
              visionModel: "vision-test",
              configuredForText: true,
              configuredForVision: true,
              issues: [],
            },
          ],
        };
      },
      async listModels() {
        return [
          {
            id: "gpt-test",
            providerName: "primary",
            ownedBy: "organization_owner",
          },
        ];
      },
      async requestText() {
        return {
          text: "OK",
          model: "gpt-test",
          providerName: "primary",
          latencyMs: 123,
          attempts: 1,
        };
      },
      async requestVision() {
        return {
          text: "VISION_OK",
          model: "vision-test",
          providerName: "primary",
          latencyMs: 123,
          attempts: 1,
        };
      },
    };

    const app = buildApp({
      logger: false,
      authService,
      healthRecordService: createHealthServiceStub(),
      llmProviderService: llmService,
    });

    const unauthorized = await app.inject({
      method: "GET",
      url: "/api/llm/status",
    });
    expect(unauthorized.statusCode).toBe(401);

    const cookie = await loginAndGetCookie(app);

    const statusResponse = await app.inject({
      method: "GET",
      url: "/api/llm/status",
      headers: {
        cookie,
      },
    });
    expect(statusResponse.statusCode).toBe(200);
    expect(statusResponse.json()).toMatchObject({
      enabled: true,
      configured: true,
      textModel: "gpt-test",
    });

    const modelsResponse = await app.inject({
      method: "GET",
      url: "/api/llm/models",
      headers: {
        cookie,
      },
    });
    expect(modelsResponse.statusCode).toBe(200);
    expect(modelsResponse.json()).toMatchObject({
      items: [{ id: "gpt-test", providerName: "primary" }],
    });

    const smokeResponse = await app.inject({
      method: "POST",
      url: "/api/llm/smoke",
      headers: {
        cookie,
      },
      payload: {
        prompt: "Sag OK",
      },
    });
    expect(smokeResponse.statusCode).toBe(200);
    expect(smokeResponse.json()).toMatchObject({
      result: {
        text: "OK",
      },
    });

    await app.close();
  });

  it("maps LLM provider errors to API responses", async () => {
    const passwordHash = await hashPassword("correct-password");
    const authService = new AuthService(
      createInMemoryAuthRepository({
        id: "user-1",
        username: "owner",
        passwordHash,
      }),
    );

    let mode: "config" | "upstream" = "config";
    const llmService: LlmProviderServiceContract = {
      getStatus() {
        return {
          provider: "openai-compatible",
          enabled: true,
          configured: false,
          textModel: null,
          visionModel: null,
          timeoutMs: 15000,
          maxRetries: 1,
          issues: ["LLM_PRIMARY_TEXT_MODEL fehlt."],
          providerCount: 0,
          providers: [],
        };
      },
      async listModels() {
        if (mode === "config") {
          throw new LlmProviderConfigError("LLM_PRIMARY_TEXT_MODEL fehlt.");
        }
        throw new LlmProviderUpstreamError("Timeout", true);
      },
      async requestText() {
        if (mode === "config") {
          throw new LlmProviderConfigError("LLM_PRIMARY_TEXT_MODEL fehlt.");
        }
        throw new LlmProviderUpstreamError("Timeout", true);
      },
      async requestVision() {
        throw new LlmProviderConfigError("LLM_PRIMARY_VISION_MODEL fehlt.");
      },
    };

    const app = buildApp({
      logger: false,
      authService,
      healthRecordService: createHealthServiceStub(),
      llmProviderService: llmService,
    });

    const cookie = await loginAndGetCookie(app);

    const configErrorResponse = await app.inject({
      method: "POST",
      url: "/api/llm/smoke",
      headers: {
        cookie,
      },
      payload: {
        prompt: "Hallo",
      },
    });
    expect(configErrorResponse.statusCode).toBe(400);

    const modelsConfigErrorResponse = await app.inject({
      method: "GET",
      url: "/api/llm/models",
      headers: {
        cookie,
      },
    });
    expect(modelsConfigErrorResponse.statusCode).toBe(400);

    mode = "upstream";
    const upstreamErrorResponse = await app.inject({
      method: "POST",
      url: "/api/llm/smoke",
      headers: {
        cookie,
      },
      payload: {
        prompt: "Hallo",
      },
    });
    expect(upstreamErrorResponse.statusCode).toBe(502);

    const modelsUpstreamErrorResponse = await app.inject({
      method: "GET",
      url: "/api/llm/models",
      headers: {
        cookie,
      },
    });
    expect(modelsUpstreamErrorResponse.statusCode).toBe(502);

    await app.close();
  });
});
