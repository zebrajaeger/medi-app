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
import {
  OcrCaptureUpstreamError,
  OcrCaptureValidationError,
  type OcrCaptureServiceContract,
} from "../src/services/ocrCaptureService.js";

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

describe("OCR routes", () => {
  it("returns OCR candidate analysis for authenticated users", async () => {
    const passwordHash = await hashPassword("correct-password");
    const authService = new AuthService(
      createInMemoryAuthRepository({
        id: "user-1",
        username: "owner",
        passwordHash,
      }),
    );

    const ocrService: OcrCaptureServiceContract = {
      async analyzeReadingImage() {
        return {
          confirmationRequired: true,
          reading: {
            systolic: 130,
            diastolic: 85,
            pulse: 72,
            confidence: 0.88,
            ambiguities: [],
            qualityWarnings: [],
            rawText: "130 85 72",
          },
          llm: {
            model: "vision-model",
            providerName: "primary",
            latencyMs: 120,
            attempts: 1,
          },
          savedImage: {
            fileName: "image.jpg",
            metadataFileName: "image.json",
            relativeDirectory: "apps/api/storage/ocr-test-images",
            byteSize: 1024,
            mimeType: "image/jpeg",
            createdAt: new Date().toISOString(),
          },
        };
      },
    };

    const app = buildApp({
      logger: false,
      authService,
      healthRecordService: createHealthServiceStub(),
      ocrCaptureService: ocrService,
    });

    const unauthorized = await app.inject({
      method: "POST",
      url: "/api/ocr/readings/analyze",
      payload: {
        imageDataUrl: "data:image/jpeg;base64,abc",
      },
    });
    expect(unauthorized.statusCode).toBe(401);

    const cookie = await loginAndGetCookie(app);
    const response = await app.inject({
      method: "POST",
      url: "/api/ocr/readings/analyze",
      headers: {
        cookie,
      },
      payload: {
        imageDataUrl: "data:image/jpeg;base64,abc",
        saveTestImage: true,
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      analysis: {
        confirmationRequired: true,
        reading: {
          systolic: 130,
          diastolic: 85,
          pulse: 72,
        },
        llm: {
          providerName: "primary",
        },
      },
    });

    await app.close();
  });

  it("maps OCR validation and upstream errors to API responses", async () => {
    const passwordHash = await hashPassword("correct-password");
    const authService = new AuthService(
      createInMemoryAuthRepository({
        id: "user-1",
        username: "owner",
        passwordHash,
      }),
    );

    let mode: "validation" | "upstream" = "validation";
    const ocrService: OcrCaptureServiceContract = {
      async analyzeReadingImage() {
        if (mode === "validation") {
          throw new OcrCaptureValidationError("Bild ist ungueltig.");
        }
        throw new OcrCaptureUpstreamError("Provider timeout");
      },
    };

    const app = buildApp({
      logger: false,
      authService,
      healthRecordService: createHealthServiceStub(),
      ocrCaptureService: ocrService,
    });

    const cookie = await loginAndGetCookie(app);

    const validationResponse = await app.inject({
      method: "POST",
      url: "/api/ocr/readings/analyze",
      headers: {
        cookie,
      },
      payload: {
        imageDataUrl: "data:image/jpeg;base64,abc",
      },
    });
    expect(validationResponse.statusCode).toBe(400);

    mode = "upstream";
    const upstreamResponse = await app.inject({
      method: "POST",
      url: "/api/ocr/readings/analyze",
      headers: {
        cookie,
      },
      payload: {
        imageDataUrl: "data:image/jpeg;base64,abc",
      },
    });
    expect(upstreamResponse.statusCode).toBe(502);

    await app.close();
  });
});
