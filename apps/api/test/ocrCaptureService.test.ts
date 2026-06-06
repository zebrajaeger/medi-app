import { access, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import type { LlmProviderServiceContract } from "../src/services/llmProviderService.js";
import {
  OcrCaptureService,
  OcrCaptureUpstreamError,
  OcrCaptureValidationError,
} from "../src/services/ocrCaptureService.js";

const SAMPLE_IMAGE_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO6b2X8AAAAASUVORK5CYII=";

function createLlmStub(visionText: string): LlmProviderServiceContract {
  return {
    getStatus() {
      return {
        provider: "openai-compatible",
        enabled: true,
        configured: true,
        textModel: "stub-text",
        visionModel: "stub-vision",
        timeoutMs: 15000,
        maxRetries: 1,
        issues: [],
        providerCount: 1,
        providers: [
          {
            name: "primary",
            source: "primary",
            apiBaseUrl: "https://stub.example/v1",
            textModel: "stub-text",
            visionModel: "stub-vision",
            configuredForText: true,
            configuredForVision: true,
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
        text: "OK",
        model: "stub-text",
        providerName: "primary",
        latencyMs: 10,
        attempts: 1,
      };
    },
    async requestVision() {
      return {
        text: visionText,
        model: "stub-vision",
        providerName: "primary",
        latencyMs: 10,
        attempts: 1,
      };
    },
  };
}

describe("OcrCaptureService", () => {
  it("rejects invalid image payloads", async () => {
    const service = OcrCaptureService.fromEnvironment(
      {
        LLM_ENABLED: "true",
      },
      createLlmStub('{"systolic":130,"diastolic":85,"pulse":72}'),
    );

    await expect(
      service.analyzeReadingImage("user-1", {
        imageDataUrl: "not-a-data-url",
      }),
    ).rejects.toThrow(OcrCaptureValidationError);
  });

  it("returns candidates and saves image test data when requested", async () => {
    const targetDirectory = path.join(tmpdir(), `medi-ocr-${Date.now()}`);
    const service = OcrCaptureService.fromEnvironment(
      {
        LLM_ENABLED: "true",
        OCR_SAVE_TEST_IMAGES: "false",
        OCR_TEST_IMAGE_STORAGE_DIR: targetDirectory,
        OCR_MAX_IMAGE_BYTES: "2000000",
      },
      createLlmStub(
        JSON.stringify({
          systolic: 131,
          diastolic: 84,
          pulse: 71,
          confidence: 0.91,
          ambiguities: ["Spiegelung am Displayrand"],
          qualityWarnings: [],
          rawText: "131 84 71",
        }),
      ),
    );

    try {
      const result = await service.analyzeReadingImage("user-1", {
        imageDataUrl: SAMPLE_IMAGE_DATA_URL,
        saveTestImage: true,
      });

      expect(result.confirmationRequired).toBe(true);
      expect(result.reading).toMatchObject({
        systolic: 131,
        diastolic: 84,
        pulse: 71,
        confidence: 0.91,
      });
      expect(result.savedImage).not.toBeNull();
      const savedImage = result.savedImage!;
      const imagePath = path.resolve(process.cwd(), savedImage.relativeDirectory, savedImage.fileName);
      const metadataPath = path.resolve(
        process.cwd(),
        savedImage.relativeDirectory,
        savedImage.metadataFileName,
      );
      await access(imagePath);
      await access(metadataPath);
    } finally {
      await rm(targetDirectory, { recursive: true, force: true });
    }
  });

  it("throws upstream error when provider response cannot be parsed", async () => {
    const service = OcrCaptureService.fromEnvironment(
      {
        LLM_ENABLED: "true",
      },
      createLlmStub("kein json"),
    );

    await expect(
      service.analyzeReadingImage("user-1", {
        imageDataUrl: SAMPLE_IMAGE_DATA_URL,
      }),
    ).rejects.toThrow(OcrCaptureUpstreamError);
  });

  it("removes diagnostic wording from OCR response texts", async () => {
    const service = OcrCaptureService.fromEnvironment(
      {
        LLM_ENABLED: "true",
      },
      createLlmStub(
        JSON.stringify({
          systolic: 128,
          diastolic: 83,
          pulse: 70,
          confidence: 0.87,
          ambiguities: ["Muster wirkt wie Hypertonie."],
          qualityWarnings: ["Bitte sofort zum Arzt gehen."],
          rawText: "diagnosis: hypertension",
        }),
      ),
    );

    const result = await service.analyzeReadingImage("user-1", {
      imageDataUrl: SAMPLE_IMAGE_DATA_URL,
    });

    expect(result.reading).toMatchObject({
      systolic: 128,
      diastolic: 83,
      pulse: 70,
      confidence: 0.87,
      ambiguities: [],
      qualityWarnings: [],
      rawText: null,
    });
  });
});
