export type LlmRole = "system" | "user" | "assistant";

export interface LlmMessage {
  role: LlmRole;
  content: string;
}

export interface LlmTextResult {
  text: string;
  model: string;
  latencyMs: number;
  attempts: number;
}

export interface LlmProviderStatus {
  provider: "openai-compatible";
  enabled: boolean;
  configured: boolean;
  textModel: string | null;
  visionModel: string | null;
  timeoutMs: number;
  maxRetries: number;
  issues: string[];
}

export interface LlmProviderServiceContract {
  getStatus(): LlmProviderStatus;
  requestText(prompt: string, options?: { systemPrompt?: string }): Promise<LlmTextResult>;
  requestVision(
    prompt: string,
    imageUrl: string,
    options?: { systemPrompt?: string },
  ): Promise<LlmTextResult>;
}

interface LlmProviderConfig {
  enabled: boolean;
  apiBaseUrl: string | null;
  apiKey: string | null;
  textModel: string | null;
  visionModel: string | null;
  timeoutMs: number;
  maxRetries: number;
  issues: string[];
}

type FetchLike = (
  input: string | URL | globalThis.Request,
  init?: RequestInit,
) => Promise<globalThis.Response>;

export class LlmProviderDisabledError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "LlmProviderDisabledError";
  }
}

export class LlmProviderConfigError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "LlmProviderConfigError";
  }
}

export class LlmProviderUpstreamError extends Error {
  public constructor(
    message: string,
    public readonly retryable: boolean,
    public readonly statusCode?: number,
  ) {
    super(message);
    this.name = "LlmProviderUpstreamError";
  }
}

export class LlmProviderValidationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "LlmProviderValidationError";
  }
}

export class LlmProviderService implements LlmProviderServiceContract {
  public static fromEnvironment(
    env: NodeJS.ProcessEnv = process.env,
    fetchFn: FetchLike = fetch,
  ): LlmProviderService {
    const enabled = toBoolean(env.LLM_ENABLED);
    const timeoutMs = toIntegerInRange(env.LLM_TIMEOUT_MS, 15000, 1000, 180000);
    const maxRetries = toIntegerInRange(env.LLM_MAX_RETRIES, 1, 0, 5);

    const config: LlmProviderConfig = {
      enabled,
      apiBaseUrl: normalizeApiBaseUrl(
        env.LLM_API_BASE_URL ?? env.OLLAMA_BASE_URL ?? env.OLLAMA_CLOUD_BASE_URL,
      ),
      apiKey: normalizeSecret(env.LLM_API_KEY ?? env.OLLAMA_CLOUD_KEY ?? env.OLLAMA_API_KEY),
      textModel: normalizeModel(env.LLM_TEXT_MODEL ?? env.OLLAMA_MODEL),
      visionModel: normalizeModel(env.LLM_VISION_MODEL ?? env.OLLAMA_VISION_MODEL ?? env.OLLAMA_MODEL),
      timeoutMs,
      maxRetries,
      issues: [],
    };

    if (config.enabled) {
      if (!config.apiBaseUrl) {
        config.issues.push("LLM_API_BASE_URL fehlt.");
      }
      if (!config.apiKey) {
        config.issues.push("LLM_API_KEY fehlt.");
      }
      if (!config.textModel) {
        config.issues.push("LLM_TEXT_MODEL fehlt.");
      }
    }

    return new LlmProviderService(config, fetchFn);
  }

  public constructor(
    private readonly config: LlmProviderConfig,
    private readonly fetchFn: FetchLike = fetch,
  ) {}

  public getStatus(): LlmProviderStatus {
    return {
      provider: "openai-compatible",
      enabled: this.config.enabled,
      configured: this.config.enabled && this.config.issues.length === 0,
      textModel: this.config.textModel,
      visionModel: this.config.visionModel,
      timeoutMs: this.config.timeoutMs,
      maxRetries: this.config.maxRetries,
      issues: [...this.config.issues],
    };
  }

  public async requestText(
    prompt: string,
    options?: { systemPrompt?: string },
  ): Promise<LlmTextResult> {
    this.ensureReady();

    const normalizedPrompt = normalizePrompt(prompt);
    const messages: LlmMessage[] = [];
    if (options?.systemPrompt?.trim()) {
      messages.push({
        role: "system",
        content: options.systemPrompt.trim(),
      });
    }
    messages.push({
      role: "user",
      content: normalizedPrompt,
    });

    const startedAt = Date.now();
    let attempts = 0;
    const text = await this.executeWithRetry(async () => {
      attempts += 1;
      return this.requestChatCompletion(this.config.textModel!, messages);
    });

    return {
      text,
      model: this.config.textModel!,
      latencyMs: Date.now() - startedAt,
      attempts,
    };
  }

  public async requestVision(
    prompt: string,
    imageUrl: string,
    options?: { systemPrompt?: string },
  ): Promise<LlmTextResult> {
    this.ensureReady();
    if (!this.config.visionModel) {
      throw new LlmProviderConfigError("LLM_VISION_MODEL fehlt.");
    }

    const normalizedPrompt = normalizePrompt(prompt);
    const normalizedImageUrl = normalizeImageUrl(imageUrl);
    const messages: unknown[] = [];
    if (options?.systemPrompt?.trim()) {
      messages.push({
        role: "system",
        content: options.systemPrompt.trim(),
      });
    }
    messages.push({
      role: "user",
      content: [
        {
          type: "text",
          text: normalizedPrompt,
        },
        {
          type: "image_url",
          image_url: {
            url: normalizedImageUrl,
          },
        },
      ],
    });

    const startedAt = Date.now();
    let attempts = 0;
    const text = await this.executeWithRetry(async () => {
      attempts += 1;
      return this.requestChatCompletion(this.config.visionModel!, messages);
    });

    return {
      text,
      model: this.config.visionModel,
      latencyMs: Date.now() - startedAt,
      attempts,
    };
  }

  private ensureReady(): void {
    if (!this.config.enabled) {
      throw new LlmProviderDisabledError("LLM-Funktionen sind deaktiviert.");
    }
    if (this.config.issues.length > 0) {
      throw new LlmProviderConfigError(this.config.issues.join(" "));
    }
  }

  private async executeWithRetry<T>(operation: () => Promise<T>): Promise<T> {
    const maxAttempts = this.config.maxRetries + 1;
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        return await operation();
      } catch (error) {
        lastError = error;
        if (!(error instanceof LlmProviderUpstreamError) || !error.retryable || attempt >= maxAttempts) {
          throw error;
        }
        await delay(attempt * 300);
      }
    }

    throw lastError instanceof Error ? lastError : new Error("LLM request failed");
  }

  private async requestChatCompletion(model: string, messages: unknown[]): Promise<string> {
    const body = {
      model,
      messages,
      temperature: 0,
    };

    const response = await this.fetchWithTimeout(`${this.config.apiBaseUrl!}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.config.apiKey!}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const isRetryable = response.status >= 500 || response.status === 429 || response.status === 408;
      throw new LlmProviderUpstreamError(
        `LLM-Provider antwortete mit Status ${response.status}.`,
        isRetryable,
        response.status,
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new LlmProviderUpstreamError("LLM-Provider lieferte kein gueltiges JSON.", false);
    }

    const text = extractCompletionText(payload);
    if (!text) {
      throw new LlmProviderUpstreamError("LLM-Provider lieferte keinen Textinhalt.", false);
    }
    return text;
  }

  private async fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
    }, this.config.timeoutMs);

    try {
      return await this.fetchFn(url, {
        ...init,
        signal: controller.signal,
      });
    } catch (error) {
      if (isAbortError(error)) {
        throw new LlmProviderUpstreamError(
          `LLM-Provider Timeout nach ${this.config.timeoutMs}ms.`,
          true,
        );
      }
      throw new LlmProviderUpstreamError("LLM-Provider ist derzeit nicht erreichbar.", true);
    } finally {
      clearTimeout(timeout);
    }
  }
}

function normalizePrompt(value: string): string {
  if (typeof value !== "string") {
    throw new LlmProviderValidationError("Prompt muss ein String sein.");
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new LlmProviderValidationError("Prompt darf nicht leer sein.");
  }
  if (trimmed.length > 4000) {
    throw new LlmProviderValidationError("Prompt ist zu lang (maximal 4000 Zeichen).");
  }
  return trimmed;
}

function normalizeImageUrl(value: string): string {
  if (typeof value !== "string") {
    throw new LlmProviderValidationError("Bild-URL muss ein String sein.");
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new LlmProviderValidationError("Bild-URL darf nicht leer sein.");
  }
  if (trimmed.startsWith("data:image/")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("invalid protocol");
    }
    return parsed.toString();
  } catch {
    throw new LlmProviderValidationError("Bild-URL ist ungueltig.");
  }
}

function extractCompletionText(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const choices = "choices" in payload ? payload.choices : null;
  if (!Array.isArray(choices) || choices.length === 0) {
    return null;
  }

  const firstChoice = choices[0];
  if (!firstChoice || typeof firstChoice !== "object" || !("message" in firstChoice)) {
    return null;
  }

  const message = firstChoice.message;
  if (!message || typeof message !== "object" || !("content" in message)) {
    return null;
  }

  const content = message.content;
  if (typeof content === "string") {
    const trimmed = content.trim();
    return trimmed || null;
  }

  if (Array.isArray(content)) {
    const parts = content
      .map((item) => {
        if (!item || typeof item !== "object") {
          return "";
        }
        if ("type" in item && item.type === "text" && "text" in item && typeof item.text === "string") {
          return item.text.trim();
        }
        return "";
      })
      .filter(Boolean);

    if (parts.length > 0) {
      return parts.join("\n");
    }
  }

  return null;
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

function normalizeApiBaseUrl(value: string | undefined): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

function normalizeSecret(value: string | undefined): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed || null;
}

function normalizeModel(value: string | undefined): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed || null;
}

function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  return "name" in error && error.name === "AbortError";
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
