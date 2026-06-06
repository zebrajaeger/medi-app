import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import { Prisma } from "@prisma/client";
import Fastify, {
  type FastifyBaseLogger,
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
} from "fastify";
import { prisma } from "./db/prisma.js";
import { PrismaAuthRepository } from "./repositories/authRepository.js";
import { AuthService, SESSION_COOKIE_NAME, type AuthUser } from "./services/authService.js";
import {
  HealthRecordService,
  HealthValidationError,
  type AnalyticsPeriod,
  type HealthRecordServiceContract,
} from "./services/healthRecordService.js";
import {
  ReminderSettingsService,
  ReminderValidationError,
  type ReminderSettingsPayload,
} from "./services/reminderSettingsService.js";
import {
  ReminderPushService,
  ReminderPushValidationError,
  type ReminderPushStatus,
  type ReminderPushSubscriptionInput,
} from "./services/reminderPushService.js";
import {
  ReminderScheduleService,
  type ReminderScheduleItem,
} from "./services/reminderScheduleService.js";
import {
  LlmProviderConfigError,
  LlmProviderDisabledError,
  LlmProviderService,
  LlmProviderUpstreamError,
  LlmProviderValidationError,
  type LlmProviderServiceContract,
} from "./services/llmProviderService.js";
import {
  OcrCaptureService,
  OcrCaptureUpstreamError,
  OcrCaptureValidationError,
  type OcrCaptureServiceContract,
} from "./services/ocrCaptureService.js";
import {
  PatternInsightService,
  type PatternInsightCandidate,
  type PatternInsightSnapshot,
} from "./services/patternInsightService.js";

declare module "fastify" {
  interface FastifyRequest {
    authUser: AuthUser | null;
  }

  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

interface BuildAppOptions {
  logger?: FastifyBaseLogger | boolean;
  authService?: AuthService;
  healthRecordService?: HealthRecordServiceContract;
  reminderSettingsService?: ReminderSettingsServiceContract;
  reminderPushService?: ReminderPushServiceContract;
  reminderScheduleService?: ReminderScheduleServiceContract;
  llmProviderService?: LlmProviderServiceContract;
  ocrCaptureService?: OcrCaptureServiceContract;
  patternInsightService?: PatternInsightServiceContract;
}

interface ReminderSettingsServiceContract {
  getSettings(userId: string): Promise<ReminderSettingsPayload>;
  saveSettings(userId: string, input: ReminderSettingsPayload): Promise<ReminderSettingsPayload>;
}

interface ReminderPushServiceContract {
  getStatus(userId: string): Promise<ReminderPushStatus>;
  upsertSubscription(userId: string, input: ReminderPushSubscriptionInput): Promise<ReminderPushStatus>;
  deactivateSubscription(userId: string, endpoint: string): Promise<ReminderPushStatus>;
}

interface ReminderScheduleServiceContract {
  generateSchedule(
    userId: string,
    settings: ReminderSettingsPayload,
    options?: { days?: number; now?: Date },
  ): ReminderScheduleItem[];
}

interface PatternInsightServiceContract {
  buildSnapshot(input: {
    period: AnalyticsPeriod;
    from: string | null;
    to: string;
    readings: unknown[];
    events: unknown[];
  }): PatternInsightSnapshot;
  findCandidate(snapshot: PatternInsightSnapshot, candidateId: string): PatternInsightCandidate | null;
}

export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const authService = options.authService ?? new AuthService(new PrismaAuthRepository(prisma));
  const healthRecordService = options.healthRecordService ?? HealthRecordService.fromPrisma(prisma);
  const reminderSettingsService =
    options.reminderSettingsService ?? ReminderSettingsService.fromPrisma(prisma);
  const reminderPushService = options.reminderPushService ?? ReminderPushService.fromPrisma(prisma);
  const reminderScheduleService = options.reminderScheduleService ?? new ReminderScheduleService();
  const llmProviderService = options.llmProviderService ?? LlmProviderService.fromEnvironment();
  const ocrCaptureService =
    options.ocrCaptureService ?? OcrCaptureService.fromEnvironment(process.env, llmProviderService);
  const patternInsightService = options.patternInsightService ?? new PatternInsightService();
  const bodyLimit = resolveApiBodyLimit();
  const app = Fastify({
    logger: options.logger ?? true,
    bodyLimit,
  });

  app.decorateRequest("authUser", null);

  void app.register(cors, {
    origin: true,
    credentials: true,
  });
  void app.register(cookie);

  app.decorate("authenticate", async (request: FastifyRequest, reply: FastifyReply) => {
    const sessionToken = request.cookies[SESSION_COOKIE_NAME];
    if (!sessionToken) {
      reply.status(401).send({ message: "Unauthorized" });
      return;
    }

    const user = await authService.validateSession(sessionToken);
    if (!user) {
      reply.status(401).send({ message: "Unauthorized" });
      return;
    }

    request.authUser = user;
  });

  app.get("/health", async () => {
    return {
      status: "ok",
      service: "medi-api",
    };
  });

  app.post<{ Body: { username?: string; password?: string } }>(
    "/auth/login",
    async (request, reply) => {
      const username = request.body?.username?.trim();
      const password = request.body?.password ?? "";

      if (!username || !password) {
        reply.status(400).send({ message: "Username and password are required" });
        return;
      }

      const result = await authService.login(username, password);
      if (!result) {
        reply.status(401).send({ message: "Invalid credentials" });
        return;
      }

      reply.setCookie(SESSION_COOKIE_NAME, result.sessionToken, {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        expires: result.expiresAt,
      });

      reply.send({
        user: result.user,
      });
    },
  );

  app.post("/auth/logout", async (request, reply) => {
    const sessionToken = request.cookies[SESSION_COOKIE_NAME];
    if (sessionToken) {
      await authService.logout(sessionToken);
    }

    reply.clearCookie(SESSION_COOKIE_NAME, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });

    reply.send({ success: true });
  });

  app.get(
    "/auth/me",
    {
      preHandler: app.authenticate,
    },
    async (request) => {
      return {
        user: request.authUser,
      };
    },
  );

  app.get(
    "/api/llm/status",
    {
      preHandler: app.authenticate,
    },
    async (_request, reply) => {
      reply.send(llmProviderService.getStatus());
    },
  );

  app.get(
    "/api/llm/models",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      try {
        const items = await llmProviderService.listModels();
        reply.send({ items });
      } catch (error) {
        if (
          error instanceof LlmProviderDisabledError ||
          error instanceof LlmProviderConfigError ||
          error instanceof LlmProviderValidationError
        ) {
          reply.status(400).send({ message: error.message });
          return;
        }
        if (error instanceof LlmProviderUpstreamError) {
          request.log.warn(
            {
              llmError: {
                message: error.message,
                statusCode: error.statusCode ?? null,
                retryable: error.retryable,
              },
            },
            "LLM model list request failed",
          );
          reply.status(502).send({ message: "LLM-Provider Modellliste nicht erreichbar." });
          return;
        }
        throw error;
      }
    },
  );

  app.post<{
    Body: {
      imageDataUrl?: string;
      saveTestImage?: boolean;
    };
  }>(
    "/api/ocr/readings/analyze",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      try {
        const analysis = await ocrCaptureService.analyzeReadingImage(request.authUser!.id, request.body);
        reply.send({ analysis });
      } catch (error) {
        if (
          error instanceof OcrCaptureValidationError ||
          error instanceof LlmProviderDisabledError ||
          error instanceof LlmProviderConfigError ||
          error instanceof LlmProviderValidationError
        ) {
          reply.status(400).send({ message: error.message });
          return;
        }
        if (error instanceof OcrCaptureUpstreamError || error instanceof LlmProviderUpstreamError) {
          request.log.warn(
            {
              ocrError: {
                message: error.message,
              },
            },
            "OCR reading analysis request failed",
          );
          reply.status(502).send({ message: "OCR-Auswertung derzeit nicht erreichbar." });
          return;
        }
        throw error;
      }
    },
  );

  app.post<{
    Body: {
      prompt?: string;
      systemPrompt?: string;
    };
  }>(
    "/api/llm/smoke",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      try {
        const prompt = request.body?.prompt?.trim() || "Antworte nur mit OK.";
        const systemPrompt = request.body?.systemPrompt?.trim() || undefined;
        const result = await llmProviderService.requestText(prompt, { systemPrompt });
        reply.send({ result });
      } catch (error) {
        if (
          error instanceof LlmProviderDisabledError ||
          error instanceof LlmProviderConfigError ||
          error instanceof LlmProviderValidationError
        ) {
          reply.status(400).send({ message: error.message });
          return;
        }
        if (error instanceof LlmProviderUpstreamError) {
          request.log.warn(
            {
              llmError: {
                message: error.message,
                statusCode: error.statusCode ?? null,
                retryable: error.retryable,
              },
            },
            "LLM upstream request failed",
          );
          reply.status(502).send({ message: "LLM-Provider derzeit nicht erreichbar oder zu langsam." });
          return;
        }
        throw error;
      }
    },
  );

  app.get(
    "/api/health/readings",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      try {
        const query = request.query as { from?: string; to?: string };
        const items = await healthRecordService.listReadings(request.authUser!.id, query);
        reply.send({ items });
      } catch (error) {
        if (error instanceof HealthValidationError) {
          reply.status(400).send({ message: error.message });
          return;
        }
        throw error;
      }
    },
  );

  app.post<{
    Body: {
      systolic: number;
      diastolic: number;
      pulse: number;
      measuredAt: string;
      source?: "MANUAL" | "OCR" | "IMPORT";
      contexts?: string[];
      notes?: string;
      externalRef?: string;
    };
  }>(
    "/api/health/readings",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      try {
        const item = await healthRecordService.createReading(request.authUser!.id, request.body);
        reply.status(201).send({ item });
      } catch (error) {
        if (error instanceof HealthValidationError) {
          reply.status(400).send({ message: error.message });
          return;
        }
        throw error;
      }
    },
  );

  app.patch<{
    Params: { id: string };
    Body: {
      systolic?: number;
      diastolic?: number;
      pulse?: number;
      measuredAt?: string;
      source?: "MANUAL" | "OCR" | "IMPORT";
      contexts?: string[];
      notes?: string | null;
    };
  }>(
    "/api/health/readings/:id",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      try {
        const updated = await healthRecordService.updateReading(
          request.authUser!.id,
          request.params.id,
          request.body,
        );
        if (!updated) {
          reply.status(404).send({ message: "Reading not found" });
          return;
        }
        reply.send({ success: true });
      } catch (error) {
        if (error instanceof HealthValidationError) {
          reply.status(400).send({ message: error.message });
          return;
        }
        throw error;
      }
    },
  );

  app.delete<{ Params: { id: string } }>(
    "/api/health/readings/:id",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      const removed = await healthRecordService.deleteReading(request.authUser!.id, request.params.id);
      if (!removed) {
        reply.status(404).send({ message: "Reading not found" });
        return;
      }
      reply.send({ success: true });
    },
  );

  app.get(
    "/api/health/events",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      try {
        const query = request.query as { from?: string; to?: string; type?: string };
        const items = await healthRecordService.listEvents(request.authUser!.id, query);
        reply.send({ items });
      } catch (error) {
        if (error instanceof HealthValidationError) {
          reply.status(400).send({ message: error.message });
          return;
        }
        throw error;
      }
    },
  );

  app.post<{
    Body: {
      type: string;
      occurredAt: string;
      payload?: Record<string, unknown>;
      notes?: string;
      externalRef?: string;
    };
  }>(
    "/api/health/events",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      try {
        const item = await healthRecordService.createEvent(request.authUser!.id, request.body);
        reply.status(201).send({ item });
      } catch (error) {
        if (error instanceof HealthValidationError) {
          reply.status(400).send({ message: error.message });
          return;
        }
        throw error;
      }
    },
  );

  app.patch<{
    Params: { id: string };
    Body: {
      type?: string;
      occurredAt?: string;
      payload?: Record<string, unknown>;
      notes?: string | null;
    };
  }>(
    "/api/health/events/:id",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      try {
        const updated = await healthRecordService.updateEvent(
          request.authUser!.id,
          request.params.id,
          request.body,
        );
        if (!updated) {
          reply.status(404).send({ message: "Event not found" });
          return;
        }
        reply.send({ success: true });
      } catch (error) {
        if (error instanceof HealthValidationError) {
          reply.status(400).send({ message: error.message });
          return;
        }
        throw error;
      }
    },
  );

  app.delete<{ Params: { id: string } }>(
    "/api/health/events/:id",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      const removed = await healthRecordService.deleteEvent(request.authUser!.id, request.params.id);
      if (!removed) {
        reply.status(404).send({ message: "Event not found" });
        return;
      }
      reply.send({ success: true });
    },
  );

  app.get(
    "/api/catalog/items",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      const query = request.query as {
        type?: string;
        includeInactive?: string;
      };
      const includeInactive = query.includeInactive === "true";
      const items = await healthRecordService.listCatalogItems(
        request.authUser!.id,
        query.type,
        includeInactive,
      );
      reply.send({ items });
    },
  );

  app.post<{
    Body: {
      type: string;
      key: string;
      label: string;
      metadata?: Record<string, unknown>;
    };
  }>(
    "/api/catalog/items",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      try {
        const item = await healthRecordService.createCatalogItem(request.authUser!.id, request.body);
        reply.status(201).send({ item });
      } catch (error) {
        if (error instanceof HealthValidationError) {
          reply.status(400).send({ message: error.message });
          return;
        }
        throw error;
      }
    },
  );

  app.patch<{
    Params: { id: string };
    Body: {
      label?: string;
      metadata?: Record<string, unknown>;
      isActive?: boolean;
    };
  }>(
    "/api/catalog/items/:id",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      try {
        const updated = await healthRecordService.updateCatalogItem(
          request.authUser!.id,
          request.params.id,
          request.body,
        );
        if (!updated) {
          reply.status(404).send({ message: "Catalog item not found" });
          return;
        }
        reply.send({ success: true });
      } catch (error) {
        if (error instanceof HealthValidationError) {
          reply.status(400).send({ message: error.message });
          return;
        }
        throw error;
      }
    },
  );

  app.delete<{ Params: { id: string } }>(
    "/api/catalog/items/:id",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      const removed = await healthRecordService.deleteCatalogItem(request.authUser!.id, request.params.id);
      if (!removed) {
        reply.status(404).send({ message: "Catalog item not found" });
        return;
      }
      reply.send({ success: true });
    },
  );

  app.get(
    "/api/reminders/settings",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      try {
        const settings = await reminderSettingsService.getSettings(request.authUser!.id);
        reply.send({ settings });
      } catch (error) {
        if (error instanceof ReminderValidationError) {
          reply.status(400).send({ message: error.message });
          return;
        }
        throw error;
      }
    },
  );

  app.put<{
    Body: ReminderSettingsPayload;
  }>(
    "/api/reminders/settings",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      try {
        const settings = await reminderSettingsService.saveSettings(request.authUser!.id, request.body);
        reply.send({ settings });
      } catch (error) {
        if (error instanceof ReminderValidationError) {
          reply.status(400).send({ message: error.message });
          return;
        }
        throw error;
      }
    },
  );

  app.get(
    "/api/reminders/push/status",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      try {
        const status = await reminderPushService.getStatus(request.authUser!.id);
        reply.send(status);
      } catch (error) {
        if (error instanceof ReminderPushValidationError) {
          reply.status(400).send({ message: error.message });
          return;
        }
        throw error;
      }
    },
  );

  app.post<{
    Body: ReminderPushSubscriptionInput;
  }>(
    "/api/reminders/push/subscriptions",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      try {
        const status = await reminderPushService.upsertSubscription(request.authUser!.id, request.body);
        reply.send(status);
      } catch (error) {
        if (error instanceof ReminderPushValidationError) {
          reply.status(400).send({ message: error.message });
          return;
        }
        throw error;
      }
    },
  );

  app.post<{
    Body: {
      endpoint: string;
    };
  }>(
    "/api/reminders/push/unsubscribe",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      try {
        const status = await reminderPushService.deactivateSubscription(
          request.authUser!.id,
          request.body.endpoint,
        );
        reply.send(status);
      } catch (error) {
        if (error instanceof ReminderPushValidationError) {
          reply.status(400).send({ message: error.message });
          return;
        }
        throw error;
      }
    },
  );

  app.get(
    "/api/reminders/schedule",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      try {
        const query = request.query as { days?: string };
        const days = query.days ? Number(query.days) : undefined;
        const settings = await reminderSettingsService.getSettings(request.authUser!.id);
        const items = reminderScheduleService.generateSchedule(request.authUser!.id, settings, { days });
        reply.send({ items });
      } catch (error) {
        if (error instanceof ReminderValidationError) {
          reply.status(400).send({ message: error.message });
          return;
        }
        if (error instanceof ReminderPushValidationError) {
          reply.status(400).send({ message: error.message });
          return;
        }
        throw error;
      }
    },
  );

  app.get(
    "/api/sync/status",
    {
      preHandler: app.authenticate,
    },
    async () => {
      return {
        pending: 0,
        failed: 0,
      };
    },
  );

  app.get(
    "/api/analytics/summary",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      try {
        const query = request.query as { period?: string };
        const result = await healthRecordService.getAnalytics(request.authUser!.id, {
          period: query.period,
        });
        reply.send(result);
      } catch (error) {
        if (error instanceof HealthValidationError) {
          reply.status(400).send({ message: error.message });
          return;
        }
        throw error;
      }
    },
  );

  app.get(
    "/api/analytics/insights",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      try {
        const query = request.query as { period?: string };
        const analytics = await healthRecordService.getAnalytics(request.authUser!.id, {
          period: query.period,
        });
        const snapshot = patternInsightService.buildSnapshot({
          period: analytics.period,
          from: analytics.from,
          to: analytics.to,
          readings: analytics.readings,
          events: analytics.events,
        });
        reply.send(snapshot);
      } catch (error) {
        if (error instanceof HealthValidationError) {
          reply.status(400).send({ message: error.message });
          return;
        }
        throw error;
      }
    },
  );

  app.post<{
    Body: {
      period?: string;
      insightId?: string;
    };
  }>(
    "/api/analytics/insights/explanations",
    {
      preHandler: app.authenticate,
    },
    async (request, reply) => {
      const period = typeof request.body?.period === "string" ? request.body.period : undefined;
      const insightId = request.body?.insightId?.trim();
      if (!insightId) {
        reply.status(400).send({ message: "insightId ist erforderlich." });
        return;
      }

      try {
        const analytics = await healthRecordService.getAnalytics(request.authUser!.id, {
          period,
        });
        const snapshot = patternInsightService.buildSnapshot({
          period: analytics.period,
          from: analytics.from,
          to: analytics.to,
          readings: analytics.readings,
          events: analytics.events,
        });
        const candidate = patternInsightService.findCandidate(snapshot, insightId);
        if (!candidate) {
          reply.status(404).send({ message: "Insight nicht gefunden." });
          return;
        }

        const prompt = buildInsightExplanationPrompt(candidate);
        try {
          const result = await llmProviderService.requestText(prompt, {
            systemPrompt:
              "Formuliere neutral auf Deutsch. Keine Diagnose, keine Therapieempfehlung, keine medizinischen Handlungsanweisungen.",
          });
          reply.send({
            available: true,
            candidate,
            explanation: {
              text: result.text,
              providerName: result.providerName,
              model: result.model,
              latencyMs: result.latencyMs,
              attempts: result.attempts,
            },
          });
        } catch (error) {
          if (
            error instanceof LlmProviderDisabledError ||
            error instanceof LlmProviderConfigError ||
            error instanceof LlmProviderValidationError
          ) {
            reply.send({
              available: false,
              candidate,
              reason: error.message,
              explanation: null,
            });
            return;
          }
          if (error instanceof LlmProviderUpstreamError) {
            request.log.warn(
              {
                llmError: {
                  message: error.message,
                  statusCode: error.statusCode ?? null,
                  retryable: error.retryable,
                },
              },
              "LLM insight explanation request failed",
            );
            reply.send({
              available: false,
              candidate,
              reason: "LLM-Provider fuer Erklaerungen derzeit nicht erreichbar.",
              explanation: null,
            });
            return;
          }
          throw error;
        }
      } catch (error) {
        if (error instanceof HealthValidationError) {
          reply.status(400).send({ message: error.message });
          return;
        }
        throw error;
      }
    },
  );

  app.get(
    "/api/export",
    {
      preHandler: app.authenticate,
    },
    async () => {
      return {
        status: "not-implemented",
      };
    },
  );

  app.setErrorHandler((error, request, reply) => {
    if (isDatabaseUnavailableError(error)) {
      reply.status(503).send({
        message: "Datenbank nicht erreichbar. Bitte PostgreSQL starten und erneut versuchen.",
      });
      return;
    }

    request.log.error({ err: error }, "Unhandled API error");
    reply.status(500).send({
      message: "Internal Server Error",
      requestId: request.id,
    });
  });

  return app;
}

function isDatabaseUnavailableError(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientInitializationError) {
    return true;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === "P1001" || error.code === "P1002";
  }

  if (typeof error !== "object" || error === null) {
    return false;
  }

  const message = "message" in error && typeof error.message === "string" ? error.message : "";
  return message.toLowerCase().includes("can't reach database server");
}

function buildInsightExplanationPrompt(candidate: PatternInsightCandidate): string {
  const valueText =
    candidate.value !== null
      ? `${candidate.value}${candidate.unit ? ` ${candidate.unit}` : ""}`
      : "ohne Mengenangabe";
  const limitations = candidate.transparency.limitations.map((item) => `- ${item}`).join("\n");

  return [
    "Fasse folgende Beobachtung in 2-4 neutralen Saetzen zusammen:",
    `Ereignisbereich: ${candidate.eventType}`,
    `Eintrag: ${candidate.itemKey}`,
    `Menge: ${valueText}`,
    `Analysefenster: 0 bis ${candidate.window.endOffsetMinutes} Minuten nach Ereignis`,
    `Systolische Differenz zur Baseline: ${formatDelta(candidate.delta.systolic)} mmHg`,
    `Diastolische Differenz zur Baseline: ${formatDelta(candidate.delta.diastolic)} mmHg`,
    `Puls-Differenz zur Baseline: ${formatDelta(candidate.delta.pulse)} bpm`,
    `Event-Anzahl: ${candidate.transparency.eventCount}`,
    `Passende Messwerte: ${candidate.transparency.sampleCount}`,
    `Baseline-Messwerte: ${candidate.transparency.baselineSampleCount}`,
    `Unsicherheit: ${candidate.transparency.uncertainty}`,
    "Limitations:",
    limitations,
    "Beende mit einem Hinweis, dass dies eine persoenliche Beobachtung und keine medizinische Diagnose ist.",
  ].join("\n");
}

function formatDelta(value: number | null): string {
  if (value === null) {
    return "n/a";
  }
  return value >= 0 ? `+${value.toFixed(1)}` : value.toFixed(1);
}

function resolveApiBodyLimit(): number {
  const defaultLimit = 8 * 1024 * 1024;
  const configured = Number(process.env.API_BODY_LIMIT_BYTES ?? defaultLimit);
  if (!Number.isFinite(configured)) {
    return defaultLimit;
  }
  const rounded = Math.floor(configured);
  if (rounded < 256 * 1024) {
    return 256 * 1024;
  }
  if (rounded > 50 * 1024 * 1024) {
    return 50 * 1024 * 1024;
  }
  return rounded;
}
