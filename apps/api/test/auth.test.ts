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

describe("Authentication routes", () => {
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

  it("allows valid login and rejects invalid credentials", async () => {
    const passwordHash = await hashPassword("correct-password");
    const authService = new AuthService(
      createInMemoryAuthRepository({
        id: "user-1",
        username: "owner",
        passwordHash,
      }),
    );

    const app = buildApp({ logger: false, authService, healthRecordService: healthServiceStub });

    const failed = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: {
        username: "owner",
        password: "wrong-password",
      },
    });

    expect(failed.statusCode).toBe(401);

    const success = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: {
        username: "owner",
        password: "correct-password",
      },
    });

    expect(success.statusCode).toBe(200);
    expect(success.headers["set-cookie"]).toBeDefined();
    expect(success.json()).toMatchObject({
      user: {
        id: "user-1",
        username: "owner",
      },
    });

    await app.close();
  });

  it("protects health endpoints and allows logout", async () => {
    const passwordHash = await hashPassword("correct-password");
    const authService = new AuthService(
      createInMemoryAuthRepository({
        id: "user-1",
        username: "owner",
        passwordHash,
      }),
    );

    const app = buildApp({ logger: false, authService, healthRecordService: healthServiceStub });

    const unauthorized = await app.inject({
      method: "GET",
      url: "/api/health/readings",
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
    expect(sessionCookie).toBeDefined();
    const cookieHeader = Array.isArray(sessionCookie) ? sessionCookie[0] : sessionCookie;
    expect(cookieHeader).toBeDefined();

    const authorized = await app.inject({
      method: "GET",
      url: "/api/health/readings",
      headers: {
        cookie: cookieHeader ?? "",
      },
    });
    expect(authorized.statusCode).toBe(200);

    const logout = await app.inject({
      method: "POST",
      url: "/auth/logout",
      headers: {
        cookie: cookieHeader ?? "",
      },
    });
    expect(logout.statusCode).toBe(200);

    const rejectedAfterLogout = await app.inject({
      method: "GET",
      url: "/api/health/readings",
      headers: {
        cookie: cookieHeader ?? "",
      },
    });
    expect(rejectedAfterLogout.statusCode).toBe(401);

    await app.close();
  });

  it("returns a clear message when the database is unavailable", async () => {
    const failingRepository: AuthRepository = {
      async findUserByUsername() {
        throw new Error("Can't reach database server at `localhost:5432`");
      },
      async createSession() {
        throw new Error("not used");
      },
      async findSessionByToken() {
        throw new Error("not used");
      },
      async deleteSessionByToken() {
        throw new Error("not used");
      },
    };

    const app = buildApp({
      logger: false,
      authService: new AuthService(failingRepository),
      healthRecordService: healthServiceStub,
    });

    const response = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: {
        username: "owner",
        password: "change-me",
      },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({
      message: "Datenbank nicht erreichbar. Bitte PostgreSQL starten und erneut versuchen.",
    });

    await app.close();
  });
});
