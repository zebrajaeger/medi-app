import { describe, expect, it } from "vitest";
import {
  LlmProviderConfigError,
  LlmProviderDisabledError,
  LlmProviderUpstreamError,
  LlmProviderService,
} from "../src/services/llmProviderService.js";

describe("LlmProviderService", () => {
  it("returns disabled status and blocks requests when LLM is disabled", async () => {
    const service = LlmProviderService.fromEnvironment({
      LLM_ENABLED: "false",
    });

    expect(service.getStatus()).toMatchObject({
      enabled: false,
      configured: false,
    });

    await expect(service.requestText("Hallo")).rejects.toThrow(LlmProviderDisabledError);
  });

  it("reports config issues when enabled but required values are missing", async () => {
    const service = LlmProviderService.fromEnvironment({
      LLM_ENABLED: "true",
      LLM_API_BASE_URL: "https://example.com/v1",
    });

    const status = service.getStatus();
    expect(status.enabled).toBe(true);
    expect(status.configured).toBe(false);
    expect(status.issues.length > 0).toBe(true);

    await expect(service.requestText("Hallo")).rejects.toThrow(LlmProviderConfigError);
  });

  it("retries once for retryable upstream errors and returns completion text", async () => {
    let calls = 0;
    const service = LlmProviderService.fromEnvironment(
      {
        LLM_ENABLED: "true",
        LLM_API_BASE_URL: "https://example.com/v1",
        LLM_API_KEY: "test-key",
        LLM_TEXT_MODEL: "test-model",
        LLM_TIMEOUT_MS: "5000",
        LLM_MAX_RETRIES: "1",
      },
      async () => {
        calls += 1;
        if (calls === 1) {
          return new Response(JSON.stringify({ error: "temporary" }), { status: 503 });
        }
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: "OK",
                },
              },
            ],
          }),
          { status: 200 },
        );
      },
    );

    const result = await service.requestText("Sag OK.");
    expect(calls).toBe(2);
    expect(result).toMatchObject({
      text: "OK",
      model: "test-model",
      providerName: "primary",
      attempts: 2,
    });
  });

  it("accepts Ollama fallback environment variables", () => {
    const service = LlmProviderService.fromEnvironment({
      LLM_ENABLED: "true",
      OLLAMA_BASE_URL: "https://ollama.example/v1",
      OLLAMA_CLOUD_KEY: "ollama-key",
      OLLAMA_MODEL: "llama3.1",
    });

    expect(service.getStatus()).toMatchObject({
      enabled: true,
      configured: true,
      textModel: "llama3.1",
      visionModel: "llama3.1",
    });
  });

  it("falls back to secondary provider when primary is unavailable", async () => {
    let firstProviderCalls = 0;
    let secondProviderCalls = 0;

    const service = LlmProviderService.fromEnvironment(
      {
        LLM_ENABLED: "true",
        LLM_API_BASE_URL: "https://primary.example/v1",
        LLM_TEXT_MODEL: "primary-model",
        OLLAMA_BASE_URL: "https://fallback.example/v1",
        OLLAMA_MODEL: "fallback-model",
        LLM_MAX_RETRIES: "0",
      },
      async (url) => {
        const requestUrl = typeof url === "string" ? url : url.toString();
        if (requestUrl.startsWith("https://primary.example/")) {
          firstProviderCalls += 1;
          throw new Error("primary unreachable");
        }

        secondProviderCalls += 1;
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: "FALLBACK_OK",
                },
              },
            ],
          }),
          { status: 200 },
        );
      },
    );

    const result = await service.requestText("Sag FALLBACK_OK.");

    expect(firstProviderCalls).toBe(1);
    expect(secondProviderCalls).toBe(1);
    expect(result).toMatchObject({
      text: "FALLBACK_OK",
      model: "fallback-model",
      providerName: "ollama",
    });
  });

  it("aggregates model lists from all reachable providers", async () => {
    const service = LlmProviderService.fromEnvironment(
      {
        LLM_ENABLED: "true",
        LLM_API_BASE_URL: "https://primary.example/v1",
        LLM_TEXT_MODEL: "primary-model",
        OLLAMA_BASE_URL: "https://fallback.example/v1",
        OLLAMA_MODEL: "fallback-model",
      },
      async (url) => {
        const requestUrl = typeof url === "string" ? url : url.toString();
        if (requestUrl === "https://primary.example/v1/models") {
          return new Response(
            JSON.stringify({
              data: [{ id: "primary-model", owned_by: "owner-primary" }],
            }),
            { status: 200 },
          );
        }
        if (requestUrl === "https://fallback.example/v1/models") {
          return new Response(
            JSON.stringify({
              data: [{ id: "fallback-model", owned_by: "owner-fallback" }],
            }),
            { status: 200 },
          );
        }
        return new Response("not found", { status: 404 });
      },
    );

    const models = await service.listModels();

    expect(models).toEqual([
      {
        id: "primary-model",
        providerName: "primary",
        ownedBy: "owner-primary",
      },
      {
        id: "fallback-model",
        providerName: "ollama",
        ownedBy: "owner-fallback",
      },
    ]);
  });

  it("throws upstream error when no provider can deliver models", async () => {
    const service = LlmProviderService.fromEnvironment(
      {
        LLM_ENABLED: "true",
        LLM_API_BASE_URL: "https://primary.example/v1",
        LLM_TEXT_MODEL: "primary-model",
      },
      async () => new Response("upstream error", { status: 503 }),
    );

    await expect(service.listModels()).rejects.toThrow(LlmProviderUpstreamError);
  });
});
