import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import Fastify, {
  type FastifyBaseLogger,
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
} from "fastify";
import { prisma } from "./db/prisma.js";
import { PrismaAuthRepository } from "./repositories/authRepository.js";
import { AuthService, SESSION_COOKIE_NAME, type AuthUser } from "./services/authService.js";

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
}

export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const authService = options.authService ?? new AuthService(new PrismaAuthRepository(prisma));
  const app = Fastify({
    logger: options.logger ?? true,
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
    "/api/health/readings",
    {
      preHandler: app.authenticate,
    },
    async () => {
      return {
        items: [],
      };
    },
  );

  app.get(
    "/api/health/events",
    {
      preHandler: app.authenticate,
    },
    async () => {
      return {
        items: [],
      };
    },
  );

  app.get(
    "/api/catalog/items",
    {
      preHandler: app.authenticate,
    },
    async () => {
      return {
        items: [],
      };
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
    async () => {
      return {
        summary: null,
      };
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
    request.log.error({ err: error }, "Unhandled API error");
    reply.status(500).send({
      message: "Internal Server Error",
      requestId: request.id,
    });
  });

  return app;
}
