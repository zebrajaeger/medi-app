import { describe, expect, it } from "vitest";
import {
  LlmProviderConfigError,
  LlmProviderDisabledError,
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
});
