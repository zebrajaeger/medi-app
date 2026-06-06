import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  LlmProviderConfigError,
  LlmProviderDisabledError,
  LlmProviderService,
  LlmProviderUpstreamError,
  LlmProviderValidationError,
  type LlmProviderServiceContract,
} from "./llmProviderService.js";

const DEFAULT_MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const DEFAULT_STORAGE_DIRECTORY = path.resolve(
  process.cwd(),
  "apps",
  "api",
  "storage",
  "ocr-test-images",
);

const OCR_SYSTEM_PROMPT = [
  "Du extrahierst Messwerte aus Fotos eines Blutdruckmessgeraets.",
  "Gib ausschliesslich JSON ohne Markdown zurueck.",
  "Schema:",
  "{",
  '  "systolic": number | null,',
  '  "diastolic": number | null,',
  '  "pulse": number | null,',
  '  "confidence": number | null,',
  '  "ambiguities": string[],',
  '  "qualityWarnings": string[],',
  '  "rawText": string | null',
  "}",
  "Keine medizinischen Aussagen, nur technische Extraktion.",
].join("\n");

const OCR_USER_PROMPT =
  "Extrahiere systolisch, diastolisch und puls aus dem Bild. Nutze null, wenn unsicher.";
const DIAGNOSTIC_LANGUAGE_PATTERN =
  /\b(diagnos(e|is|tisch)|therapie|behandlung|behandeln|arzt|aerzt|notfall|hyperton\w*|hypoton\w*|bluthochdruck|krankheit|diagnosis|treatment|medical|disease)\b/iu;

interface ParsedImageData {
  dataUrl: string;
  mimeType: string;
  bytes: Buffer;
}

interface OcrCaptureServiceConfig {
  saveTestImagesByDefault: boolean;
  storageDirectory: string;
  maxImageBytes: number;
}

export interface OcrAnalyzeReadingInput {
  imageDataUrl?: string;
  saveTestImage?: boolean;
}

export interface OcrSavedImageInfo {
  fileName: string;
  metadataFileName: string;
  relativeDirectory: string;
  byteSize: number;
  mimeType: string;
  createdAt: string;
}

export interface OcrReadingCandidates {
  systolic: number | null;
  diastolic: number | null;
  pulse: number | null;
  confidence: number | null;
  ambiguities: string[];
  qualityWarnings: string[];
  rawText: string | null;
}

export interface OcrAnalyzeReadingResult {
  confirmationRequired: true;
  reading: OcrReadingCandidates;
  llm: {
    model: string;
    providerName: string;
    latencyMs: number;
    attempts: number;
  };
  savedImage: OcrSavedImageInfo | null;
}

export interface OcrCaptureServiceContract {
  analyzeReadingImage(userId: string, input: OcrAnalyzeReadingInput): Promise<OcrAnalyzeReadingResult>;
}

export class OcrCaptureValidationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "OcrCaptureValidationError";
  }
}

export class OcrCaptureUpstreamError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "OcrCaptureUpstreamError";
  }
}

export class OcrCaptureService implements OcrCaptureServiceContract {
  public static fromEnvironment(
    env: NodeJS.ProcessEnv = process.env,
    llmProviderService: LlmProviderServiceContract = LlmProviderService.fromEnvironment(env),
  ): OcrCaptureService {
    const storageDirectory = normalizeStorageDirectory(env.OCR_TEST_IMAGE_STORAGE_DIR);
    const maxImageBytes = toIntegerInRange(
      env.OCR_MAX_IMAGE_BYTES,
      DEFAULT_MAX_IMAGE_BYTES,
      200_000,
      20 * 1024 * 1024,
    );
    const saveTestImagesByDefault = toBoolean(env.OCR_SAVE_TEST_IMAGES);

    return new OcrCaptureService(
      {
        saveTestImagesByDefault,
        storageDirectory,
        maxImageBytes,
      },
      llmProviderService,
    );
  }

  public constructor(
    private readonly config: OcrCaptureServiceConfig,
    private readonly llmProviderService: LlmProviderServiceContract,
  ) {}

  public async analyzeReadingImage(
    userId: string,
    input: OcrAnalyzeReadingInput,
  ): Promise<OcrAnalyzeReadingResult> {
    const normalizedUserId = normalizeUserId(userId);
    const image = parseImageDataUrl(input.imageDataUrl, this.config.maxImageBytes);
    const shouldSaveImage =
      input.saveTestImage === undefined ? this.config.saveTestImagesByDefault : input.saveTestImage;

    let llmResult;
    try {
      llmResult = await this.llmProviderService.requestVision(OCR_USER_PROMPT, image.dataUrl, {
        systemPrompt: OCR_SYSTEM_PROMPT,
      });
    } catch (error) {
      if (
        error instanceof LlmProviderDisabledError ||
        error instanceof LlmProviderConfigError ||
        error instanceof LlmProviderValidationError ||
        error instanceof LlmProviderUpstreamError
      ) {
        throw error;
      }
      throw new OcrCaptureUpstreamError("OCR-Auswertung war nicht erfolgreich.");
    }

    const candidates = parseOcrCandidates(llmResult.text);
    const savedImage = shouldSaveImage
      ? await this.saveTestImage(normalizedUserId, image, candidates, llmResult)
      : null;

    return {
      confirmationRequired: true,
      reading: candidates,
      llm: {
        model: llmResult.model,
        providerName: llmResult.providerName,
        latencyMs: llmResult.latencyMs,
        attempts: llmResult.attempts,
      },
      savedImage,
    };
  }

  private async saveTestImage(
    userId: string,
    image: ParsedImageData,
    candidates: OcrReadingCandidates,
    llmResult: {
      model: string;
      providerName: string;
      latencyMs: number;
      attempts: number;
    },
  ): Promise<OcrSavedImageInfo> {
    const now = new Date();
    const stamp = now.toISOString().replace(/[:.]/g, "-");
    const extension = extensionForMime(image.mimeType);
    const baseName = `${stamp}_${userId}_${randomUUID().slice(0, 8)}`;
    const fileName = `${baseName}.${extension}`;
    const metadataFileName = `${baseName}.json`;
    const fullFilePath = path.join(this.config.storageDirectory, fileName);
    const metadataPath = path.join(this.config.storageDirectory, metadataFileName);

    await mkdir(this.config.storageDirectory, { recursive: true });
    await writeFile(fullFilePath, image.bytes);
    await writeFile(
      metadataPath,
      JSON.stringify(
        {
          createdAt: now.toISOString(),
          userId,
          mimeType: image.mimeType,
          byteSize: image.bytes.length,
          llm: llmResult,
          candidates,
        },
        null,
        2,
      ),
      "utf8",
    );

    return {
      fileName,
      metadataFileName,
      relativeDirectory: toPosixPath(path.relative(process.cwd(), this.config.storageDirectory)),
      byteSize: image.bytes.length,
      mimeType: image.mimeType,
      createdAt: now.toISOString(),
    };
  }
}

function parseImageDataUrl(input: string | undefined, maxImageBytes: number): ParsedImageData {
  if (typeof input !== "string") {
    throw new OcrCaptureValidationError("Bilddaten fehlen.");
  }
  const trimmed = input.trim();
  if (!trimmed) {
    throw new OcrCaptureValidationError("Bilddaten fehlen.");
  }

  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/u.exec(trimmed);
  if (!match) {
    throw new OcrCaptureValidationError("Bild muss als base64 Data-URL uebergeben werden.");
  }

  const mimeType = match[1].toLowerCase();
  if (!isSupportedMimeType(mimeType)) {
    throw new OcrCaptureValidationError("Bildformat wird nicht unterstuetzt.");
  }

  const bytes = Buffer.from(match[2], "base64");
  if (!bytes.length) {
    throw new OcrCaptureValidationError("Bild ist leer.");
  }
  if (bytes.length > maxImageBytes) {
    throw new OcrCaptureValidationError(
      `Bild ist zu gross (maximal ${Math.floor(maxImageBytes / (1024 * 1024))} MB).`,
    );
  }

  return {
    dataUrl: trimmed,
    mimeType,
    bytes,
  };
}

function parseOcrCandidates(providerText: string): OcrReadingCandidates {
  const payload = parseProviderJson(providerText);
  const payloadRecord = asRecord(payload);
  const readingRecord = asOptionalRecord(payloadRecord.reading) ?? payloadRecord;

  const qualityWarnings = normalizeStringArray(readingRecord.qualityWarnings ?? payloadRecord.qualityWarnings);

  const systolic = normalizeMeasurement(
    readingRecord.systolic ?? payloadRecord.systolic,
    "Systolisch",
    60,
    280,
    qualityWarnings,
  );
  const diastolic = normalizeMeasurement(
    readingRecord.diastolic ?? payloadRecord.diastolic,
    "Diastolisch",
    40,
    180,
    qualityWarnings,
  );
  const pulse = normalizeMeasurement(
    readingRecord.pulse ?? payloadRecord.pulse,
    "Puls",
    30,
    240,
    qualityWarnings,
  );

  const confidence = normalizeConfidence(readingRecord.confidence ?? payloadRecord.confidence);
  const ambiguities = removeDiagnosticLanguageFromArray(
    normalizeStringArray(readingRecord.ambiguities ?? payloadRecord.ambiguities),
  );
  const rawText = removeDiagnosticLanguageFromOptionalString(
    normalizeOptionalString(readingRecord.rawText ?? payloadRecord.rawText),
  );
  const sanitizedQualityWarnings = removeDiagnosticLanguageFromArray(qualityWarnings);

  if (systolic === null && diastolic === null && pulse === null && sanitizedQualityWarnings.length === 0) {
    sanitizedQualityWarnings.push("Keine zuverlaessigen Messwerte erkannt.");
  }

  return {
    systolic,
    diastolic,
    pulse,
    confidence,
    ambiguities,
    qualityWarnings: sanitizedQualityWarnings,
    rawText,
  };
}

function parseProviderJson(providerText: string): unknown {
  if (typeof providerText !== "string" || providerText.trim().length === 0) {
    throw new OcrCaptureUpstreamError("OCR-Antwort ist leer.");
  }
  const trimmed = providerText.trim();

  try {
    return JSON.parse(trimmed);
  } catch {
    // keep trying below
  }

  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    const jsonSlice = trimmed.slice(firstBrace, lastBrace + 1);
    try {
      return JSON.parse(jsonSlice);
    } catch {
      // keep failing below
    }
  }

  throw new OcrCaptureUpstreamError("OCR-Antwort konnte nicht als JSON gelesen werden.");
}

function normalizeMeasurement(
  input: unknown,
  label: string,
  min: number,
  max: number,
  qualityWarnings: string[],
): number | null {
  const numeric = normalizeNumber(input);
  if (numeric === null) {
    return null;
  }
  const rounded = Math.round(numeric);
  if (rounded < min || rounded > max) {
    qualityWarnings.push(`${label} ausserhalb plausibler Grenzen.`);
    return null;
  }
  return rounded;
}

function normalizeConfidence(input: unknown): number | null {
  const numeric = normalizeNumber(input);
  if (numeric === null) {
    return null;
  }
  if (numeric < 0) {
    return 0;
  }
  if (numeric > 1) {
    return 1;
  }
  return Math.round(numeric * 100) / 100;
}

function normalizeNumber(input: unknown): number | null {
  if (typeof input === "number" && Number.isFinite(input)) {
    return input;
  }
  if (typeof input === "string") {
    const trimmed = input.trim().replace(",", ".");
    if (!trimmed) {
      return null;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

function normalizeOptionalString(input: unknown): string | null {
  if (typeof input !== "string") {
    return null;
  }
  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }
  return trimmed.slice(0, 500);
}

function normalizeStringArray(input: unknown): string[] {
  if (!Array.isArray(input)) {
    return [];
  }
  return input
    .map((entry) => {
      if (typeof entry !== "string") {
        return null;
      }
      const trimmed = entry.trim();
      if (!trimmed) {
        return null;
      }
      return trimmed.slice(0, 250);
    })
    .filter((entry): entry is string => entry !== null);
}

function removeDiagnosticLanguageFromArray(values: string[]): string[] {
  return values.filter((value) => !containsDiagnosticLanguage(value));
}

function removeDiagnosticLanguageFromOptionalString(value: string | null): string | null {
  if (value === null) {
    return null;
  }
  return containsDiagnosticLanguage(value) ? null : value;
}

function containsDiagnosticLanguage(value: string): boolean {
  return DIAGNOSTIC_LANGUAGE_PATTERN.test(value);
}

function normalizeUserId(userId: string): string {
  if (typeof userId !== "string" || !userId.trim()) {
    throw new OcrCaptureValidationError("Ungueltiger Benutzerkontext.");
  }
  return userId.trim().replace(/[^a-zA-Z0-9_-]/g, "_");
}

function asRecord(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new OcrCaptureUpstreamError("OCR-Antwort hat kein gueltiges JSON-Objekt.");
  }
  return input as Record<string, unknown>;
}

function asOptionalRecord(input: unknown): Record<string, unknown> | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return null;
  }
  return input as Record<string, unknown>;
}

function toBoolean(value: string | undefined): boolean {
  if (!value) {
    return false;
  }
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes" || normalized === "on";
}

function toIntegerInRange(
  value: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (!value) {
    return fallback;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  const rounded = Math.floor(parsed);
  if (rounded < min) {
    return min;
  }
  if (rounded > max) {
    return max;
  }
  return rounded;
}

function normalizeStorageDirectory(input: string | undefined): string {
  if (typeof input !== "string" || !input.trim()) {
    return DEFAULT_STORAGE_DIRECTORY;
  }
  return path.resolve(input.trim());
}

function isSupportedMimeType(mimeType: string): boolean {
  return (
    mimeType === "image/jpeg" ||
    mimeType === "image/jpg" ||
    mimeType === "image/png" ||
    mimeType === "image/webp" ||
    mimeType === "image/heic" ||
    mimeType === "image/heif"
  );
}

function extensionForMime(mimeType: string): string {
  if (mimeType === "image/jpeg" || mimeType === "image/jpg") {
    return "jpg";
  }
  if (mimeType === "image/png") {
    return "png";
  }
  if (mimeType === "image/webp") {
    return "webp";
  }
  if (mimeType === "image/heic") {
    return "heic";
  }
  if (mimeType === "image/heif") {
    return "heif";
  }
  return "bin";
}

function toPosixPath(value: string): string {
  if (!value) {
    return ".";
  }
  return value.replace(/\\/g, "/");
}
