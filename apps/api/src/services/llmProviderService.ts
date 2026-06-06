export type LlmRole = "system" | "user" | "assistant";

export interface LlmMessage {
  role: LlmRole;
  content: string;
}

export interface LlmTextResult {
  text: string;
  model: string;
  providerName: string;
  latencyMs: number;
  attempts: number;
}

export interface LlmProviderEntryStatus {
  name: string;
  source: "primary" | "secondary";
  apiBaseUrl: string | null;
  textModel: string | null;
  visionModel: string | null;
  configuredForText: boolean;
  configuredForVision: boolean;
  issues: string[];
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
  providerCount: number;
  providers: LlmProviderEntryStatus[];
}

export interface LlmModelResult {
  id: string;
  providerName: string;
  ownedBy: string | null;
}

export interface LlmProviderServiceContract {
  getStatus(): LlmProviderStatus;
  listModels(): Promise<LlmModelResult[]>;
  requestText(prompt: string, options?: { systemPrompt?: string }): Promise<LlmTextResult>;
  requestVision(
    prompt: string,
    imageUrl: string,
    options?: { systemPrompt?: string },
  ): Promise<LlmTextResult>;
}

interface LlmProviderEntryConfig {
  name: string;
  source: "primary" | "secondary";
  apiBaseUrl: string | null;
  apiKey: string | null;
  textModel: string | null;
  visionModel: string | null;
  issues: string[];
}

interface LlmServiceConfig {
  enabled: boolean;
  timeoutMs: number;
  maxRetries: number;
  providers: LlmProviderEntryConfig[];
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

    const primaryBaseUrl = env.LLM_PRIMARY_BASE_URL;
    const primaryApiKey = env.LLM_PRIMARY_API_KEY;
    const primaryTextModel = env.LLM_PRIMARY_TEXT_MODEL;
    const primaryVisionModel = env.LLM_PRIMARY_VISION_MODEL;
    const secondaryBaseUrl = env.LLM_SECONDARY_BASE_URL;
    const secondaryApiKey = env.LLM_SECONDARY_API_KEY;
    const secondaryTextModel = env.LLM_SECONDARY_TEXT_MODEL;
    const secondaryVisionModel = env.LLM_SECONDARY_VISION_MODEL;

    const hasPrimary =
      hasNonEmpty(primaryBaseUrl) ||
      hasNonEmpty(primaryApiKey) ||
      hasNonEmpty(primaryTextModel) ||
      hasNonEmpty(primaryVisionModel);
    const hasSecondary =
      hasNonEmpty(secondaryBaseUrl) ||
      hasNonEmpty(secondaryApiKey) ||
      hasNonEmpty(secondaryTextModel) ||
      hasNonEmpty(secondaryVisionModel);

    const providers: LlmProviderEntryConfig[] = [];
    if (hasPrimary || !hasSecondary) {
      providers.push(
        createProviderEntry({
          name: "primary",
          source: "primary",
          apiBaseUrl: primaryBaseUrl,
          apiKey: primaryApiKey,
          textModel: primaryTextModel,
          visionModel: primaryVisionModel,
        }),
      );
    }
    if (hasSecondary) {
      providers.push(
        createProviderEntry({
          name: "secondary",
          source: "secondary",
          apiBaseUrl: secondaryBaseUrl,
          apiKey: secondaryApiKey,
          textModel: secondaryTextModel,
          visionModel: secondaryVisionModel,
        }),
      );
    }

    const issues: string[] = [];
    if (enabled) {
      const hasTextProvider = providers.some((provider) => isConfiguredForText(provider));
      if (!hasTextProvider) {
        issues.push("Kein LLM-Provider ist fuer Textanfragen vollstaendig konfiguriert.");
      }
    }

    const config: LlmServiceConfig = {
      enabled,
      timeoutMs,
      maxRetries,
      providers,
      issues,
    };

    return new LlmProviderService(config, fetchFn);
  }

  public constructor(
    private readonly config: LlmServiceConfig,
    private readonly fetchFn: FetchLike = fetch,
  ) {}

  public getStatus(): LlmProviderStatus {
    const providers = this.config.providers.map<LlmProviderEntryStatus>((provider) => ({
      name: provider.name,
      source: provider.source,
      apiBaseUrl: provider.apiBaseUrl,
      textModel: provider.textModel,
      visionModel: provider.visionModel,
      configuredForText: isConfiguredForText(provider),
      configuredForVision: isConfiguredForVision(provider),
      issues: [...provider.issues],
    }));
    const firstTextProvider = providers.find((provider) => provider.configuredForText);
    const firstVisionProvider = providers.find((provider) => provider.configuredForVision);

    return {
      provider: "openai-compatible",
      enabled: this.config.enabled,
      configured: this.config.enabled && this.config.issues.length === 0,
      textModel: firstTextProvider?.textModel ?? null,
      visionModel: firstVisionProvider?.visionModel ?? null,
      timeoutMs: this.config.timeoutMs,
      maxRetries: this.config.maxRetries,
      issues: [...this.config.issues],
      providerCount: providers.length,
      providers,
    };
  }

  public async listModels(): Promise<LlmModelResult[]> {
    this.ensureEnabled();
    const providers = this.config.providers.filter(
      (provider) => provider.apiBaseUrl !== null,
    );
    if (!providers.length) {
      throw new LlmProviderConfigError("Kein LLM-Provider mit API-URL konfiguriert.");
    }

    const items: LlmModelResult[] = [];
    let hadUpstreamError = false;
    let hadSuccessfulProvider = false;

    for (const provider of providers) {
      const modelUrls = buildEndpointCandidates(provider.apiBaseUrl!, "/models");
      for (const modelUrl of modelUrls) {
        try {
          const response = await this.fetchWithTimeout(
            provider,
            modelUrl,
            {
              method: "GET",
              headers: buildHeaders(provider),
            },
          );
          if (!response.ok) {
            hadUpstreamError = true;
            continue;
          }

          let payload: unknown;
          try {
            payload = await response.json();
          } catch {
            hadUpstreamError = true;
            continue;
          }

          if (!isModelListPayload(payload)) {
            hadUpstreamError = true;
            continue;
          }

          items.push(...extractModels(payload, provider.name));
          hadSuccessfulProvider = true;
          break;
        } catch {
          hadUpstreamError = true;
          continue;
        }
      }
    }

    if (!hadSuccessfulProvider && hadUpstreamError) {
      throw new LlmProviderUpstreamError("Kein Provider konnte Modelle liefern.", true);
    }

    return items;
  }

  public async requestText(
    prompt: string,
    options?: { systemPrompt?: string },
  ): Promise<LlmTextResult> {
    this.ensureEnabled();
    const providers = this.getConfiguredTextProviders();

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
    let totalAttempts = 0;
    let lastUpstreamError: LlmProviderUpstreamError | null = null;

    for (const provider of providers) {
      try {
        const result = await this.executeWithRetry(
          async () => this.requestChatCompletion(provider, provider.textModel!, messages),
          () => {
            totalAttempts += 1;
          },
        );
        return {
          text: result,
          model: provider.textModel!,
          providerName: provider.name,
          latencyMs: Date.now() - startedAt,
          attempts: totalAttempts,
        };
      } catch (error) {
        if (error instanceof LlmProviderUpstreamError) {
          lastUpstreamError = error;
          continue;
        }
        throw error;
      }
    }

    if (lastUpstreamError) {
      throw lastUpstreamError;
    }
    throw new LlmProviderUpstreamError("Kein Provider lieferte eine Antwort.", true);
  }

  public async requestVision(
    prompt: string,
    imageUrl: string,
    options?: { systemPrompt?: string },
  ): Promise<LlmTextResult> {
    this.ensureEnabled();
    const providers = this.getConfiguredVisionProviders();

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
    let totalAttempts = 0;
    let lastUpstreamError: LlmProviderUpstreamError | null = null;

    for (const provider of providers) {
      try {
        const result = await this.executeWithRetry(
          async () => this.requestChatCompletion(provider, provider.visionModel!, messages),
          () => {
            totalAttempts += 1;
          },
        );
        return {
          text: result,
          model: provider.visionModel!,
          providerName: provider.name,
          latencyMs: Date.now() - startedAt,
          attempts: totalAttempts,
        };
      } catch (error) {
        if (error instanceof LlmProviderUpstreamError) {
          lastUpstreamError = error;
          continue;
        }
        throw error;
      }
    }

    if (lastUpstreamError) {
      throw lastUpstreamError;
    }
    throw new LlmProviderUpstreamError("Kein Provider lieferte eine Vision-Antwort.", true);
  }

  private ensureEnabled(): void {
    if (!this.config.enabled) {
      throw new LlmProviderDisabledError("LLM-Funktionen sind deaktiviert.");
    }
    if (this.config.issues.length > 0) {
      throw new LlmProviderConfigError(this.config.issues.join(" "));
    }
  }

  private getConfiguredTextProviders(): LlmProviderEntryConfig[] {
    const providers = this.config.providers.filter((provider) => isConfiguredForText(provider));
    if (!providers.length) {
      throw new LlmProviderConfigError("Kein LLM-Provider ist fuer Textanfragen konfiguriert.");
    }
    return providers;
  }

  private getConfiguredVisionProviders(): LlmProviderEntryConfig[] {
    const providers = this.config.providers.filter((provider) => isConfiguredForVision(provider));
    if (!providers.length) {
      throw new LlmProviderConfigError("Kein LLM-Provider ist fuer Vision-Anfragen konfiguriert.");
    }
    return providers;
  }

  private async executeWithRetry<T>(
    operation: () => Promise<T>,
    onAttempt?: () => void,
  ): Promise<T> {
    const maxAttempts = this.config.maxRetries + 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      onAttempt?.();
      try {
        return await operation();
      } catch (error) {
        if (!(error instanceof LlmProviderUpstreamError) || !error.retryable || attempt >= maxAttempts) {
          throw error;
        }
        await delay(attempt * 300);
      }
    }

    throw new LlmProviderUpstreamError("LLM request failed after retries.", true);
  }

  private async requestChatCompletion(
    provider: LlmProviderEntryConfig,
    model: string,
    messages: unknown[],
  ): Promise<string> {
    const body = {
      model,
      messages,
      temperature: 0,
    };

    const completionUrls = buildEndpointCandidates(provider.apiBaseUrl!, "/chat/completions");
    let lastError: LlmProviderUpstreamError | null = null;

    for (const completionUrl of completionUrls) {
      const response = await this.fetchWithTimeout(provider, completionUrl, {
        method: "POST",
        headers: buildHeaders(provider),
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const isRetryable = response.status >= 500 || response.status === 429 || response.status === 408;
        lastError = new LlmProviderUpstreamError(
          `LLM-Provider antwortete mit Status ${response.status}.`,
          isRetryable,
          response.status,
        );
        continue;
      }

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        lastError = new LlmProviderUpstreamError("LLM-Provider lieferte kein gueltiges JSON.", false);
        continue;
      }

      const text = extractCompletionText(payload);
      if (!text) {
        lastError = new LlmProviderUpstreamError("LLM-Provider lieferte keinen Textinhalt.", false);
        continue;
      }
      return text;
    }

    if (lastError) {
      throw lastError;
    }
    throw new LlmProviderUpstreamError("LLM-Provider lieferte keine gueltige Completion.", false);
  }

  private async fetchWithTimeout(
    provider: LlmProviderEntryConfig,
    url: string,
    init: RequestInit,
  ): Promise<Response> {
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
          `LLM-Provider '${provider.name}' Timeout nach ${this.config.timeoutMs}ms.`,
          true,
        );
      }
      throw new LlmProviderUpstreamError(
        `LLM-Provider '${provider.name}' ist derzeit nicht erreichbar.`,
        true,
      );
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

function extractModels(payload: unknown, providerName: string): LlmModelResult[] {
  if (!payload || typeof payload !== "object" || !("data" in payload)) {
    return [];
  }
  const data = payload.data;
  if (!Array.isArray(data)) {
    return [];
  }

  return data
    .map((item) => {
      if (!item || typeof item !== "object") {
        return null;
      }
      const id = "id" in item && typeof item.id === "string" ? item.id.trim() : "";
      if (!id) {
        return null;
      }
      const ownedBy =
        "owned_by" in item && typeof item.owned_by === "string" ? item.owned_by : null;
      return {
        id,
        providerName,
        ownedBy,
      } satisfies LlmModelResult;
    })
    .filter((item): item is LlmModelResult => item !== null);
}

function isModelListPayload(payload: unknown): payload is { data: unknown[] } {
  if (!payload || typeof payload !== "object" || !("data" in payload)) {
    return false;
  }
  return Array.isArray(payload.data);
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

function buildEndpointCandidates(apiBaseUrl: string, endpointPath: string): string[] {
  const normalizedBase = apiBaseUrl.replace(/\/$/, "");
  const normalizedPath = endpointPath.startsWith("/") ? endpointPath : `/${endpointPath}`;
  const candidates =
    normalizedBase.endsWith("/v1")
      ? [`${normalizedBase}${normalizedPath}`]
      : [`${normalizedBase}/v1${normalizedPath}`, `${normalizedBase}${normalizedPath}`];
  return Array.from(new Set(candidates));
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

function hasNonEmpty(value: string | undefined): boolean {
  if (typeof value !== "string") {
    return false;
  }
  return value.trim().length > 0;
}

function createProviderEntry(input: {
  name: string;
  source: "primary" | "secondary";
  apiBaseUrl?: string;
  apiKey?: string;
  textModel?: string;
  visionModel?: string;
}): LlmProviderEntryConfig {
  const entry: LlmProviderEntryConfig = {
    name: input.name,
    source: input.source,
    apiBaseUrl: normalizeApiBaseUrl(input.apiBaseUrl),
    apiKey: normalizeSecret(input.apiKey),
    textModel: normalizeModel(input.textModel),
    visionModel: normalizeModel(input.visionModel),
    issues: [],
  };

  if (!entry.apiBaseUrl) {
    entry.issues.push(`${entry.name}: API-Base-URL fehlt oder ist ungueltig.`);
  }
  if (!entry.textModel) {
    entry.issues.push(`${entry.name}: Textmodell fehlt.`);
  }

  return entry;
}

function isConfiguredForText(provider: LlmProviderEntryConfig): boolean {
  return provider.apiBaseUrl !== null && provider.textModel !== null;
}

function isConfiguredForVision(provider: LlmProviderEntryConfig): boolean {
  return provider.apiBaseUrl !== null && provider.visionModel !== null;
}

function buildHeaders(provider: LlmProviderEntryConfig): Record<string, string> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (provider.apiKey) {
    headers.authorization = `Bearer ${provider.apiKey}`;
  }
  return headers;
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
