import Fastify, { type FastifyBaseLogger, type FastifyInstance } from "fastify";

export function buildApp(logger?: FastifyBaseLogger | boolean): FastifyInstance {
  const app = Fastify({
    logger: logger ?? true,
  });

  app.get("/health", async () => {
    return {
      status: "ok",
      service: "medi-api",
    };
  });

  app.setErrorHandler((error, request, reply) => {
    request.log.error({ err: error }, "Unhandled API error");
    reply.status(500).send({
      message: "Internal Server Error",
      requestId: request.id,
    });
  });

  return app;
}
