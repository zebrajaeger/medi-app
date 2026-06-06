import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  createClientReference,
  getPendingOutboxEntries,
  getOutboxStatusSummary,
  markPendingOutboxEntryFailed,
  queuePendingEvent,
  queuePendingReading,
  removePendingOutboxEntry,
} from "./offline/outbox";

type AuthUser = {
  id: string;
  username: string;
};

type CatalogType = string;
type PageKey = "capture" | "analytics" | "settings";
type CaptureView = "overview" | "reading" | "event";
type AnalyticsPeriod = "day" | "week" | "month" | "all";

type CatalogItem = {
  id: string;
  type: CatalogType;
  key: string;
  label: string;
  metadata: Record<string, unknown> | null;
  isActive: boolean;
};

type ReadingItem = {
  id: string;
  systolic: number;
  diastolic: number;
  pulse: number;
  measuredAt: string;
  contexts: string[] | null;
  source: string;
  notes: string | null;
};

type EventItem = {
  id: string;
  type: string;
  occurredAt: string;
  payload: Record<string, unknown> | null;
  notes: string | null;
};

type ValueOption = {
  value: number;
  unit: string;
};

type ChartPoint = {
  id: string;
  timestamp: number;
  label: string;
  systolic: number;
  diastolic: number;
  pulse: number;
};

type AnalyticsSummaryPayload = {
  period: AnalyticsPeriod;
  periodStart: string | null;
  periodEnd: string;
  readingCount: number;
  eventCount: number;
  highReadings: number;
  avgSystolic: number | null;
  avgDiastolic: number | null;
  avgPulse: number | null;
  minSystolic: number | null;
  maxSystolic: number | null;
};

type AnalyticsSnapshotResponse = {
  period: AnalyticsPeriod;
  from: string | null;
  to: string;
  readings: ReadingItem[];
  events: EventItem[];
  summary: AnalyticsSummaryPayload;
};

type PatternInsightUncertainty = "LOW" | "MEDIUM" | "HIGH";

type PatternInsightCandidate = {
  id: string;
  period: AnalyticsPeriod;
  analysisRange: {
    from: string | null;
    to: string;
  };
  eventType: string;
  itemKey: string;
  value: number | null;
  unit: string | null;
  window: {
    startOffsetMinutes: number;
    endOffsetMinutes: number;
  };
  observation: string;
  baseline: {
    avgSystolic: number | null;
    avgDiastolic: number | null;
    avgPulse: number | null;
  };
  afterEvent: {
    avgSystolic: number | null;
    avgDiastolic: number | null;
    avgPulse: number | null;
  };
  delta: {
    systolic: number | null;
    diastolic: number | null;
    pulse: number | null;
  };
  transparency: {
    eventCount: number;
    sampleCount: number;
    baselineSampleCount: number;
    outlierExcludedCount: number;
    overlapCount: number;
    uncertainty: PatternInsightUncertainty;
    limitations: string[];
  };
};

type PatternInsightSnapshotResponse = {
  period: AnalyticsPeriod;
  from: string | null;
  to: string;
  generatedAt: string;
  disclaimer: string;
  candidates: PatternInsightCandidate[];
};

type PatternInsightExplanationResponse = {
  available: boolean;
  candidate: PatternInsightCandidate;
  explanation: {
    text: string;
    providerName: string;
    model: string;
    latencyMs: number;
    attempts: number;
  } | null;
  reason?: string;
};

type ReminderWeekday = "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN";

type ReminderSettingsPayload = {
  enabled: boolean;
  allowedDays: ReminderWeekday[];
  windowStart: string;
  windowEnd: string;
  frequencyPerDay: number;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
  timezone: string | null;
};

type ReminderSettingsResponse = {
  settings: ReminderSettingsPayload;
};

type ReminderPushStatus = {
  configured: boolean;
  vapidPublicKey: string | null;
  activeSubscriptions: number;
};

type ReminderScheduleItem = {
  scheduledAt: string;
  weekday: ReminderWeekday;
  localTime: string;
};

type ReminderScheduleResponse = {
  items: ReminderScheduleItem[];
};

type OcrReadingAnalysis = {
  confirmationRequired: true;
  reading: {
    systolic: number | null;
    diastolic: number | null;
    pulse: number | null;
    confidence: number | null;
    ambiguities: string[];
    qualityWarnings: string[];
    rawText: string | null;
  };
  llm: {
    model: string;
    providerName: string;
    latencyMs: number;
    attempts: number;
  };
  savedImage: {
    fileName: string;
    metadataFileName: string;
    relativeDirectory: string;
    byteSize: number;
    mimeType: string;
    createdAt: string;
  } | null;
};

type OcrAnalyzeResponse = {
  analysis: OcrReadingAnalysis;
};

type OcrStatusState = "neutral" | "running" | "success" | "error";
type CameraAvailabilityState = "checking" | "available" | "unavailable" | "unknown";
type ReadingValidationResult =
  | {
      isValid: true;
      messages: string[];
      systolic: number;
      diastolic: number;
      pulse: number;
    }
  | {
      isValid: false;
      messages: string[];
    };

type ReminderNotificationState =
  | "checking"
  | "active"
  | "inactive"
  | "permission-required"
  | "denied"
  | "unsupported"
  | "config-missing";

type OutboxSyncStatus = {
  pending: number;
  failed: number;
  synced: number;
  total: number;
  lastSyncAt: string | null;
};

type InstallabilityState =
  | "checking"
  | "installable"
  | "installed"
  | "browser-managed"
  | "unsupported";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
};

function resolveApiBaseUrl(): string {
  const configuredBase = import.meta.env.VITE_API_BASE_URL?.trim();
  const fallbackBase = `http://${window.location.hostname}:3001`;

  if (!configuredBase) {
    return fallbackBase;
  }

  try {
    const parsed = new URL(configuredBase);
    if (
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") &&
      window.location.hostname !== "localhost" &&
      window.location.hostname !== "127.0.0.1"
    ) {
      parsed.hostname = window.location.hostname;
    }
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return configuredBase.replace(/\/+$/u, "");
  }
}

const API_BASE_URL = resolveApiBaseUrl();
const EVENT_AREA_TYPE = "EVENT_AREA";
const CONTEXT_TYPE = "CONTEXT";
const EVENT_ITEM_PREFIX = "EVENT_ITEM:";
const OCR_AUTO_APPLY_CONFIDENCE_THRESHOLD = 0.9;
const READING_LIMITS = {
  systolic: { min: 60, max: 260 },
  diastolic: { min: 40, max: 160 },
  pulse: { min: 30, max: 220 },
} as const;
const ANALYTICS_PERIODS: Array<{ key: AnalyticsPeriod; label: string }> = [
  { key: "day", label: "Tag" },
  { key: "week", label: "Woche" },
  { key: "month", label: "Monat" },
  { key: "all", label: "Alles" },
];
const REMINDER_WEEKDAYS: Array<{ key: ReminderWeekday; label: string }> = [
  { key: "MON", label: "Mo" },
  { key: "TUE", label: "Di" },
  { key: "WED", label: "Mi" },
  { key: "THU", label: "Do" },
  { key: "FRI", label: "Fr" },
  { key: "SAT", label: "Sa" },
  { key: "SUN", label: "So" },
];
const DEFAULT_REMINDER_SETTINGS: ReminderSettingsPayload = {
  enabled: false,
  allowedDays: REMINDER_WEEKDAYS.map((item) => item.key),
  windowStart: "08:00",
  windowEnd: "20:00",
  frequencyPerDay: 2,
  quietHoursEnabled: true,
  quietStart: "22:00",
  quietEnd: "07:00",
  timezone: null,
};
const DEFAULT_REMINDER_PUSH_STATUS: ReminderPushStatus = {
  configured: false,
  vapidPublicKey: null,
  activeSubscriptions: 0,
};

async function fetchCurrentUser(): Promise<AuthUser | null> {
  const response = await fetch(`${API_BASE_URL}/auth/me`, {
    credentials: "include",
  });

  if (!response.ok) {
    return null;
  }

  const payload = (await response.json()) as { user?: AuthUser | null };
  return payload.user ?? null;
}

async function readApiErrorMessage(response: Response): Promise<string | null> {
  try {
    const payload = (await response.json()) as { message?: unknown };
    if (typeof payload.message === "string" && payload.message.trim().length > 0) {
      return payload.message;
    }
  } catch {
    return null;
  }
  return null;
}

function metadataToJsonText(metadata: Record<string, unknown> | null): string {
  if (!metadata) {
    return "";
  }
  return JSON.stringify(metadata, null, 2);
}

function parseMetadataInput(value: string): Record<string, unknown> | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  const parsed = JSON.parse(trimmed) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Metadaten muessen ein JSON-Objekt sein.");
  }
  return parsed as Record<string, unknown>;
}

function getCatalogValueOptions(metadata: Record<string, unknown> | null): ValueOption[] {
  if (!metadata || typeof metadata !== "object") {
    return [];
  }
  const values = (metadata as { values?: unknown }).values;
  if (!Array.isArray(values)) {
    return [];
  }

  return values
    .map((item) => {
      if (!item || typeof item !== "object") {
        return null;
      }
      const value = (item as { value?: unknown }).value;
      const unit = (item as { unit?: unknown }).unit;
      if (typeof value !== "number" || !Number.isFinite(value)) {
        return null;
      }
      if (typeof unit !== "string" || unit.trim().length === 0) {
        return null;
      }
      return { value, unit: unit.trim() };
    })
    .filter((item): item is ValueOption => item !== null);
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const total = values.reduce((sum, value) => sum + value, 0);
  return total / values.length;
}

function formatMetricValue(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "-";
  }
  return value.toFixed(1);
}

function formatSignedMetricValue(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "-";
  }
  const rounded = value.toFixed(1);
  return value > 0 ? `+${rounded}` : rounded;
}

function getUncertaintyLabel(value: PatternInsightUncertainty): string {
  if (value === "LOW") {
    return "Niedrig";
  }
  if (value === "MEDIUM") {
    return "Mittel";
  }
  return "Hoch";
}

function sanitizeShortNumericInput(value: string): string {
  return value.replace(/\D/g, "").slice(0, 3);
}

function validateReadingValues(
  systolicInput: string,
  diastolicInput: string,
  pulseInput: string,
): ReadingValidationResult {
  const messages: string[] = [];

  const parseRequiredNumber = (input: string, label: string): number | null => {
    if (!input.trim()) {
      messages.push(`${label} fehlt.`);
      return null;
    }
    const value = Number(input);
    if (!Number.isFinite(value)) {
      messages.push(`${label} ist keine gueltige Zahl.`);
      return null;
    }
    return value;
  };

  const systolic = parseRequiredNumber(systolicInput, "Systolisch");
  const diastolic = parseRequiredNumber(diastolicInput, "Diastolisch");
  const pulse = parseRequiredNumber(pulseInput, "Puls");

  if (systolic !== null) {
    if (systolic < READING_LIMITS.systolic.min || systolic > READING_LIMITS.systolic.max) {
      messages.push(
        `Systolisch muss zwischen ${READING_LIMITS.systolic.min} und ${READING_LIMITS.systolic.max} liegen.`,
      );
    }
  }
  if (diastolic !== null) {
    if (diastolic < READING_LIMITS.diastolic.min || diastolic > READING_LIMITS.diastolic.max) {
      messages.push(
        `Diastolisch muss zwischen ${READING_LIMITS.diastolic.min} und ${READING_LIMITS.diastolic.max} liegen.`,
      );
    }
  }
  if (pulse !== null) {
    if (pulse < READING_LIMITS.pulse.min || pulse > READING_LIMITS.pulse.max) {
      messages.push(`Puls muss zwischen ${READING_LIMITS.pulse.min} und ${READING_LIMITS.pulse.max} liegen.`);
    }
  }

  if (systolic !== null && diastolic !== null && diastolic >= systolic) {
    messages.push("Diastolisch muss kleiner als Systolisch sein.");
  }

  if (messages.length > 0 || systolic === null || diastolic === null || pulse === null) {
    return {
      isValid: false,
      messages,
    };
  }

  return {
    isValid: true,
    messages: [],
    systolic,
    diastolic,
    pulse,
  };
}

function dataUrlByteSize(dataUrl: string): number {
  const marker = ";base64,";
  const index = dataUrl.indexOf(marker);
  if (index < 0) {
    return 0;
  }
  const base64 = dataUrl.slice(index + marker.length);
  return Math.floor((base64.length * 3) / 4);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }
      reject(new Error("Datei konnte nicht gelesen werden."));
    };
    reader.onerror = () => {
      reject(new Error("Datei konnte nicht gelesen werden."));
    };
    reader.readAsDataURL(file);
  });
}

function loadImageElement(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Bild konnte nicht verarbeitet werden."));
    image.src = dataUrl;
  });
}

async function optimizeImageForOcr(file: File): Promise<string> {
  const originalDataUrl = await readFileAsDataUrl(file);
  if (dataUrlByteSize(originalDataUrl) <= 900_000) {
    return originalDataUrl;
  }

  const image = await loadImageElement(originalDataUrl);
  const maxEdge = 1400;
  const longestEdge = Math.max(image.width, image.height);
  const scale = longestEdge > maxEdge ? maxEdge / longestEdge : 1;
  const targetWidth = Math.max(1, Math.round(image.width * scale));
  const targetHeight = Math.max(1, Math.round(image.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const context = canvas.getContext("2d");
  if (!context) {
    return originalDataUrl;
  }

  context.drawImage(image, 0, 0, targetWidth, targetHeight);
  const optimizedDataUrl = canvas.toDataURL("image/jpeg", 0.82);
  if (!optimizedDataUrl || dataUrlByteSize(optimizedDataUrl) <= 0) {
    return originalDataUrl;
  }
  return optimizedDataUrl;
}

function getLocalNowDateTimeValue(): string {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function toIsoDateTimeValue(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString();
  }
  return parsed.toISOString();
}

function parseIsoDate(value: string): Date | null {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function clamp(value: number, min: number, max: number): number {
  if (value < min) {
    return min;
  }
  if (value > max) {
    return max;
  }
  return value;
}

function detectStandaloneDisplayMode(): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  const mediaQueryStandalone = window.matchMedia("(display-mode: standalone)").matches;
  const navigatorStandalone = (
    window.navigator as Navigator & {
      standalone?: boolean;
    }
  ).standalone;

  return mediaQueryStandalone || navigatorStandalone === true;
}

function getBrowserTimezone(): string | null {
  if (typeof Intl === "undefined") {
    return null;
  }

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (typeof timezone !== "string" || timezone.trim().length === 0) {
    return null;
  }
  return timezone;
}

function supportsWebPushInBrowser(): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  return "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
}

function urlBase64ToArrayBuffer(value: string): ArrayBuffer {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let index = 0; index < rawData.length; ++index) {
    outputArray[index] = rawData.charCodeAt(index);
  }
  return outputArray.buffer.slice(0);
}

function resolveNotificationState(pushStatus: ReminderPushStatus): ReminderNotificationState {
  if (!supportsWebPushInBrowser()) {
    return "unsupported";
  }

  const permission = Notification.permission;
  if (permission === "denied") {
    return "denied";
  }
  if (!pushStatus.configured) {
    return "config-missing";
  }
  if (pushStatus.activeSubscriptions > 0 && permission === "granted") {
    return "active";
  }
  if (permission === "default") {
    return "permission-required";
  }

  return "inactive";
}

function normalizeReminderSettings(
  input: ReminderSettingsPayload | null | undefined,
): ReminderSettingsPayload {
  const normalizedDays = Array.from(
    new Set(
      (input?.allowedDays ?? []).filter((day): day is ReminderWeekday =>
        REMINDER_WEEKDAYS.some((entry) => entry.key === day),
      ),
    ),
  ).sort(
    (a, b) =>
      REMINDER_WEEKDAYS.findIndex((entry) => entry.key === a) -
      REMINDER_WEEKDAYS.findIndex((entry) => entry.key === b),
  );

  return {
    enabled: input?.enabled === true,
    allowedDays: normalizedDays.length ? normalizedDays : [...DEFAULT_REMINDER_SETTINGS.allowedDays],
    windowStart: input?.windowStart ?? DEFAULT_REMINDER_SETTINGS.windowStart,
    windowEnd: input?.windowEnd ?? DEFAULT_REMINDER_SETTINGS.windowEnd,
    frequencyPerDay: clamp(Math.round(input?.frequencyPerDay ?? DEFAULT_REMINDER_SETTINGS.frequencyPerDay), 1, 12),
    quietHoursEnabled: input?.quietHoursEnabled !== false,
    quietStart: input?.quietStart ?? DEFAULT_REMINDER_SETTINGS.quietStart,
    quietEnd: input?.quietEnd ?? DEFAULT_REMINDER_SETTINGS.quietEnd,
    timezone: input?.timezone ?? DEFAULT_REMINDER_SETTINGS.timezone,
  };
}

function getPeriodStart(period: AnalyticsPeriod, now: Date): Date | null {
  if (period === "all") {
    return null;
  }

  const start = new Date(now);
  start.setHours(0, 0, 0, 0);

  if (period === "week") {
    start.setDate(start.getDate() - 6);
  } else if (period === "month") {
    start.setDate(start.getDate() - 29);
  }

  return start;
}

function App(): JSX.Element {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [username, setUsername] = useState("owner");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState<PageKey>("capture");
  const [captureView, setCaptureView] = useState<CaptureView>("overview");
  const [readings, setReadings] = useState<ReadingItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);
  const [readingSystolic, setReadingSystolic] = useState("");
  const [readingDiastolic, setReadingDiastolic] = useState("");
  const [readingPulse, setReadingPulse] = useState("");
  const [readingSource, setReadingSource] = useState<"MANUAL" | "OCR">("MANUAL");
  const [readingMeasuredAt, setReadingMeasuredAt] = useState(getLocalNowDateTimeValue());
  const [readingContextKeys, setReadingContextKeys] = useState<string[]>([]);
  const [readingNotes, setReadingNotes] = useState("");
  const [ocrImageFileName, setOcrImageFileName] = useState("");
  const [ocrImageDataUrl, setOcrImageDataUrl] = useState<string | null>(null);
  const [ocrImagePreviewUrl, setOcrImagePreviewUrl] = useState<string | null>(null);
  const [ocrSaveTestImage, setOcrSaveTestImage] = useState(true);
  const [ocrAnalyzing, setOcrAnalyzing] = useState(false);
  const [ocrAnalysis, setOcrAnalysis] = useState<OcrReadingAnalysis | null>(null);
  const [ocrCandidatesApplied, setOcrCandidatesApplied] = useState(false);
  const [eventAreaKey, setEventAreaKey] = useState("");
  const [eventItemKey, setEventItemKey] = useState("");
  const [eventValue, setEventValue] = useState("1");
  const [eventUnit, setEventUnit] = useState("");
  const [eventOccurredAt, setEventOccurredAt] = useState(getLocalNowDateTimeValue());
  const [analyticsPeriod, setAnalyticsPeriod] = useState<AnalyticsPeriod>("week");
  const [analyticsSnapshot, setAnalyticsSnapshot] = useState<AnalyticsSnapshotResponse | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [insightSnapshot, setInsightSnapshot] = useState<PatternInsightSnapshotResponse | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [selectedInsightId, setSelectedInsightId] = useState<string | null>(null);
  const [insightExplanations, setInsightExplanations] = useState<
    Record<
      string,
      {
        loading: boolean;
        text: string | null;
        reason: string | null;
        providerName?: string;
        model?: string;
      }
    >
  >({});
  const [installabilityState, setInstallabilityState] = useState<InstallabilityState>("checking");
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [pwaUpdateReady, setPwaUpdateReady] = useState(false);
  const [pwaOfflineReady, setPwaOfflineReady] = useState(false);
  const [reminderSettings, setReminderSettings] = useState<ReminderSettingsPayload>(() =>
    normalizeReminderSettings(DEFAULT_REMINDER_SETTINGS),
  );
  const [reminderSaving, setReminderSaving] = useState(false);
  const [reminderPushStatus, setReminderPushStatus] = useState<ReminderPushStatus>(
    DEFAULT_REMINDER_PUSH_STATUS,
  );
  const [reminderSchedulePreview, setReminderSchedulePreview] = useState<ReminderScheduleItem[]>([]);
  const [notificationState, setNotificationState] = useState<ReminderNotificationState>("checking");
  const [pushActionLoading, setPushActionLoading] = useState(false);
  const [outboxStatus, setOutboxStatus] = useState<OutboxSyncStatus>({
    pending: 0,
    failed: 0,
    synced: 0,
    total: 0,
    lastSyncAt: null,
  });
  const [catalogTypeFilter, setCatalogTypeFilter] = useState<CatalogType>(EVENT_AREA_TYPE);
  const [catalogLabelDrafts, setCatalogLabelDrafts] = useState<Record<string, string>>({});
  const [catalogMetadataDrafts, setCatalogMetadataDrafts] = useState<Record<string, string>>({});
  const [newCatalogKey, setNewCatalogKey] = useState("");
  const [newCatalogLabel, setNewCatalogLabel] = useState("");
  const [newCatalogMetadata, setNewCatalogMetadata] = useState("");
  const [ocrStatus, setOcrStatus] = useState<{ state: OcrStatusState; message: string } | null>(null);
  const [cameraAvailability, setCameraAvailability] = useState<CameraAvailabilityState>("checking");
  const cameraFileInputRef = useRef<HTMLInputElement | null>(null);
  const galleryFileInputRef = useRef<HTMLInputElement | null>(null);
  const ocrRequestInFlightRef = useRef(false);
  const cameraCaptureAvailable =
    cameraAvailability === "available" || cameraAvailability === "unknown";
  const cameraAvailabilityHint = useMemo(() => {
    if (cameraAvailability === "unavailable") {
      return "Keine Kamera erkannt. Du kannst weiterhin Dateien auswaehlen.";
    }
    if (cameraAvailability === "unknown") {
      return "Kameraerkennung im HTTP-Kontext eingeschraenkt. Versuch die Aufnahme trotzdem.";
    }
    return null;
  }, [cameraAvailability]);

  const activeCatalogItems = useMemo(
    () => catalogItems.filter((item) => item.isActive),
    [catalogItems],
  );
  const contextOptions = useMemo(
    () => activeCatalogItems.filter((item) => item.type === CONTEXT_TYPE),
    [activeCatalogItems],
  );
  const eventAreas = useMemo(
    () => activeCatalogItems.filter((item) => item.type === EVENT_AREA_TYPE),
    [activeCatalogItems],
  );
  const eventItems = useMemo(
    () => activeCatalogItems.filter((item) => item.type === `${EVENT_ITEM_PREFIX}${eventAreaKey}`),
    [activeCatalogItems, eventAreaKey],
  );
  const selectedEventItem = useMemo(
    () => eventItems.find((item) => item.key === eventItemKey) ?? null,
    [eventItems, eventItemKey],
  );
  const eventValueOptions = useMemo(
    () => getCatalogValueOptions(selectedEventItem?.metadata ?? null),
    [selectedEventItem],
  );
  const catalogTypeOptions = useMemo(() => {
    const baseTypes = [EVENT_AREA_TYPE, CONTEXT_TYPE];
    const dynamicEventItemTypes = eventAreas.map((area) => `${EVENT_ITEM_PREFIX}${area.key}`);
    const existingTypes = catalogItems.map((item) => item.type);
    return Array.from(new Set([...baseTypes, ...dynamicEventItemTypes, ...existingTypes])).sort((a, b) =>
      a.localeCompare(b),
    );
  }, [catalogItems, eventAreas]);
  const filteredCatalogItems = useMemo(() => {
    return catalogItems
      .filter((item) => item.type === catalogTypeFilter)
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [catalogItems, catalogTypeFilter]);

  const fallbackAnalyticsPeriodStart = useMemo(
    () => getPeriodStart(analyticsPeriod, new Date()),
    [analyticsPeriod],
  );
  const analyticsPeriodStart = useMemo(() => {
    const serverStart = analyticsSnapshot?.period === analyticsPeriod ? analyticsSnapshot.from : null;
    if (serverStart) {
      return parseIsoDate(serverStart);
    }
    return fallbackAnalyticsPeriodStart;
  }, [analyticsSnapshot, analyticsPeriod, fallbackAnalyticsPeriodStart]);

  const fallbackAnalyticsReadings = useMemo(() => {
    if (!analyticsPeriodStart) {
      return readings;
    }

    return readings.filter((item) => {
      const measuredAt = parseIsoDate(item.measuredAt);
      return measuredAt ? measuredAt >= analyticsPeriodStart : false;
    });
  }, [readings, analyticsPeriodStart]);
  const analyticsReadings = useMemo(() => {
    if (analyticsSnapshot?.period === analyticsPeriod) {
      return analyticsSnapshot.readings;
    }
    return fallbackAnalyticsReadings;
  }, [analyticsSnapshot, analyticsPeriod, fallbackAnalyticsReadings]);
  const readingValidation = useMemo(
    () => validateReadingValues(readingSystolic, readingDiastolic, readingPulse),
    [readingSystolic, readingDiastolic, readingPulse],
  );
  const hasDetectedOcrValues = useMemo(() => {
    if (!ocrAnalysis) {
      return false;
    }
    const { systolic, diastolic, pulse } = ocrAnalysis.reading;
    return systolic !== null || diastolic !== null || pulse !== null;
  }, [ocrAnalysis]);
  const canApplyOcrCandidates = hasDetectedOcrValues && !ocrCandidatesApplied;
  const readingSubmitDisabled =
    submitting || ocrAnalyzing || (ocrImageDataUrl !== null && !ocrAnalysis) || !readingValidation.isValid;

  useEffect(() => {
    let cancelled = false;

    async function detectCameraAvailability(): Promise<void> {
      if (typeof navigator === "undefined" || typeof window === "undefined" || typeof document === "undefined") {
        if (!cancelled) {
          setCameraAvailability("unavailable");
        }
        return;
      }

      const captureSupported = "capture" in document.createElement("input");
      if (!captureSupported) {
        if (!cancelled) {
          setCameraAvailability("unavailable");
        }
        return;
      }

      if (
        !window.isSecureContext ||
        typeof navigator.mediaDevices === "undefined" ||
        typeof navigator.mediaDevices.enumerateDevices !== "function"
      ) {
        if (!cancelled) {
          setCameraAvailability("unknown");
        }
        return;
      }

      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const hasVideoInput = devices.some((device) => device.kind === "videoinput");
        if (!cancelled) {
          setCameraAvailability(hasVideoInput ? "available" : "unavailable");
        }
      } catch {
        if (!cancelled) {
          setCameraAvailability("unknown");
        }
      }
    }

    void detectCameraAvailability();

    const mediaDevices = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    const supportsDeviceEvents =
      typeof window !== "undefined" &&
      window.isSecureContext &&
      typeof mediaDevices !== "undefined" &&
      typeof mediaDevices.addEventListener === "function" &&
      typeof mediaDevices.removeEventListener === "function";

    if (supportsDeviceEvents) {
      const onDeviceChange = () => {
        void detectCameraAvailability();
      };
      mediaDevices.addEventListener("devicechange", onDeviceChange);
      return () => {
        cancelled = true;
        mediaDevices.removeEventListener("devicechange", onDeviceChange);
      };
    }

    return () => {
      cancelled = true;
    };
  }, []);

  const fallbackAnalyticsEvents = useMemo(() => {
    if (!analyticsPeriodStart) {
      return events;
    }

    return events.filter((item) => {
      const occurredAt = parseIsoDate(item.occurredAt);
      return occurredAt ? occurredAt >= analyticsPeriodStart : false;
    });
  }, [events, analyticsPeriodStart]);
  const analyticsEvents = useMemo(() => {
    if (analyticsSnapshot?.period === analyticsPeriod) {
      return analyticsSnapshot.events;
    }
    return fallbackAnalyticsEvents;
  }, [analyticsSnapshot, analyticsPeriod, fallbackAnalyticsEvents]);

  const areaLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of catalogItems) {
      if (item.type === EVENT_AREA_TYPE) {
        map.set(item.key, item.label);
      }
    }
    return map;
  }, [catalogItems]);
  const itemLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of catalogItems) {
      if (!item.type.startsWith(EVENT_ITEM_PREFIX)) {
        continue;
      }
      const areaKey = item.type.slice(EVENT_ITEM_PREFIX.length);
      map.set(`${areaKey}|${item.key}`, item.label);
    }
    return map;
  }, [catalogItems]);

  const analyticsSummary = useMemo(() => {
    if (analyticsSnapshot?.period !== analyticsPeriod) {
      return null;
    }
    return analyticsSnapshot.summary;
  }, [analyticsSnapshot, analyticsPeriod]);

  const analyticsInsights = useMemo(() => {
    if (insightSnapshot?.period !== analyticsPeriod) {
      return [];
    }
    return insightSnapshot.candidates ?? [];
  }, [insightSnapshot, analyticsPeriod]);

  const selectedInsight = useMemo(() => {
    if (!analyticsInsights.length) {
      return null;
    }
    if (!selectedInsightId) {
      return analyticsInsights[0] ?? null;
    }
    return analyticsInsights.find((item) => item.id === selectedInsightId) ?? analyticsInsights[0] ?? null;
  }, [analyticsInsights, selectedInsightId]);

  const selectedInsightExplanation = selectedInsight ? insightExplanations[selectedInsight.id] ?? null : null;

  useEffect(() => {
    if (!analyticsInsights.length) {
      if (selectedInsightId !== null) {
        setSelectedInsightId(null);
      }
      return;
    }
    if (!selectedInsightId || !analyticsInsights.some((item) => item.id === selectedInsightId)) {
      setSelectedInsightId(analyticsInsights[0]!.id);
    }
  }, [analyticsInsights, selectedInsightId]);

  const readingStats = useMemo(() => {
    if (analyticsSummary) {
      if (analyticsSummary.readingCount === 0) {
        return null;
      }
      return {
        count: analyticsSummary.readingCount,
        avgSystolic: analyticsSummary.avgSystolic ?? 0,
        avgDiastolic: analyticsSummary.avgDiastolic ?? 0,
        avgPulse: analyticsSummary.avgPulse ?? 0,
        maxSystolic: analyticsSummary.maxSystolic ?? 0,
        minSystolic: analyticsSummary.minSystolic ?? 0,
      };
    }

    if (analyticsReadings.length === 0) {
      return null;
    }

    const systolicValues = analyticsReadings.map((item) => item.systolic);
    const diastolicValues = analyticsReadings.map((item) => item.diastolic);
    const pulseValues = analyticsReadings.map((item) => item.pulse);

    return {
      count: analyticsReadings.length,
      avgSystolic: average(systolicValues),
      avgDiastolic: average(diastolicValues),
      avgPulse: average(pulseValues),
      maxSystolic: Math.max(...systolicValues),
      minSystolic: Math.min(...systolicValues),
    };
  }, [analyticsSummary, analyticsReadings]);

  const analyticsHighlights = useMemo(() => {
    if (analyticsSummary) {
      return {
        totalEvents: analyticsSummary.eventCount,
        eventAreasUsed: new Set(analyticsEvents.map((item) => item.type)).size,
        highReadings: analyticsSummary.highReadings,
      };
    }

    const totalEvents = analyticsEvents.length;
    const eventAreasUsed = new Set(analyticsEvents.map((item) => item.type)).size;
    const highReadings = analyticsReadings.filter((item) => item.systolic >= 140 || item.diastolic >= 90).length;
    return { totalEvents, eventAreasUsed, highReadings };
  }, [analyticsSummary, analyticsEvents, analyticsReadings]);

  const readingEventOverlay = useMemo(() => {
    const windowMs = 4 * 60 * 60 * 1000;
    return analyticsReadings
      .slice(0, 8)
      .map((reading) => {
        const readingTime = parseIsoDate(reading.measuredAt);
        if (!readingTime) {
          return null;
        }

        const nearbyEvents = analyticsEvents
          .map((event) => {
            const occurredAt = parseIsoDate(event.occurredAt);
            if (!occurredAt) {
              return null;
            }

            const distance = occurredAt.getTime() - readingTime.getTime();
            if (Math.abs(distance) > windowMs) {
              return null;
            }

            const itemKey = typeof event.payload?.itemKey === "string" ? event.payload.itemKey : "";
            const value = typeof event.payload?.value === "number" ? event.payload.value : null;
            const unit = typeof event.payload?.unit === "string" ? event.payload.unit.trim() : "";
            const areaLabel = areaLabelMap.get(event.type) ?? event.type;
            const itemLabel = itemKey ? itemLabelMap.get(`${event.type}|${itemKey}`) ?? itemKey : "Unbekannt";
            const valueText = value !== null ? `${value}${unit ? ` ${unit}` : ""}` : "";

            return {
              id: event.id,
              label: `${areaLabel}: ${itemLabel}${valueText ? ` (${valueText})` : ""}`,
              minutesOffset: Math.round(distance / 60000),
            };
          })
          .filter((event): event is { id: string; label: string; minutesOffset: number } => event !== null)
          .sort((a, b) => Math.abs(a.minutesOffset) - Math.abs(b.minutesOffset))
          .slice(0, 4);

        if (!nearbyEvents.length) {
          return null;
        }

        return {
          id: reading.id,
          reading,
          nearbyEvents,
        };
      })
      .filter(
        (
          item,
        ): item is {
          id: string;
          reading: ReadingItem;
          nearbyEvents: Array<{ id: string; label: string; minutesOffset: number }>;
        } => item !== null,
      );
  }, [analyticsReadings, analyticsEvents, areaLabelMap, itemLabelMap]);

  const analyticsChart = useMemo(() => {
    if (!analyticsReadings.length) {
      return null;
    }

    const sortedReadings: ChartPoint[] = analyticsReadings
      .map((item) => {
        const measuredAt = parseIsoDate(item.measuredAt);
        if (!measuredAt) {
          return null;
        }
        return {
          id: item.id,
          timestamp: measuredAt.getTime(),
          label: measuredAt.toLocaleString(),
          systolic: item.systolic,
          diastolic: item.diastolic,
          pulse: item.pulse,
        };
      })
      .filter((item): item is ChartPoint => item !== null)
      .sort((a, b) => a.timestamp - b.timestamp);

    if (!sortedReadings.length) {
      return null;
    }

    const chartWidth = 760;
    const chartHeight = 300;
    const paddingLeft = 44;
    const paddingRight = 14;
    const paddingTop = 16;
    const paddingBottom = 44;
    const plotWidth = chartWidth - paddingLeft - paddingRight;
    const plotHeight = chartHeight - paddingTop - paddingBottom;

    const minTimestamp = sortedReadings[0].timestamp;
    const maxTimestamp = sortedReadings[sortedReadings.length - 1].timestamp;
    const timestampRange = Math.max(1, maxTimestamp - minTimestamp);

    const allValues = sortedReadings.flatMap((item) => [item.systolic, item.diastolic, item.pulse]);
    const rawMinValue = Math.min(...allValues);
    const rawMaxValue = Math.max(...allValues);
    const minValue = Math.max(0, Math.floor(rawMinValue / 5) * 5 - 5);
    const maxValue = Math.ceil(rawMaxValue / 5) * 5 + 5;
    const valueRange = Math.max(10, maxValue - minValue);

    const getX = (timestamp: number): number =>
      paddingLeft + ((timestamp - minTimestamp) / timestampRange) * plotWidth;
    const getY = (value: number): number =>
      paddingTop + (1 - (value - minValue) / valueRange) * plotHeight;

    const chartReadings = sortedReadings.map((item) => ({
      ...item,
      x: getX(item.timestamp),
      ySystolic: getY(item.systolic),
      yDiastolic: getY(item.diastolic),
      yPulse: getY(item.pulse),
    }));

    const yTicks = Array.from({ length: 5 }, (_, index) => {
      const ratio = index / 4;
      const value = maxValue - valueRange * ratio;
      return {
        y: getY(value),
        label: Math.round(value).toString(),
      };
    });

    const xTicks = [0, 0.5, 1].map((ratio) => {
      const timestamp = minTimestamp + timestampRange * ratio;
      return {
        x: getX(timestamp),
        label: new Date(timestamp).toLocaleDateString(),
      };
    });

    const buildPolyline = (extractor: (point: (typeof chartReadings)[number]) => number): string =>
      chartReadings.map((point) => `${point.x.toFixed(1)},${extractor(point).toFixed(1)}`).join(" ");

    const chartSeries = [
      { key: "systolic", label: "Syst.", color: "#bb3f3f", points: buildPolyline((point) => point.ySystolic) },
      { key: "diastolic", label: "Diast.", color: "#2e6e6c", points: buildPolyline((point) => point.yDiastolic) },
      { key: "pulse", label: "Puls", color: "#3358b9", points: buildPolyline((point) => point.yPulse) },
    ] as const;

    const eventMarkers = analyticsEvents
      .map((event) => {
        const occurredAt = parseIsoDate(event.occurredAt);
        if (!occurredAt) {
          return null;
        }

        const itemKey = typeof event.payload?.itemKey === "string" ? event.payload.itemKey : "";
        const value = typeof event.payload?.value === "number" ? event.payload.value : null;
        const unit = typeof event.payload?.unit === "string" ? event.payload.unit.trim() : "";
        const areaLabel = areaLabelMap.get(event.type) ?? event.type;
        const itemLabel = itemKey ? itemLabelMap.get(`${event.type}|${itemKey}`) ?? itemKey : "Eintrag";
        const valueText = value !== null ? ` ${value}${unit ? ` ${unit}` : ""}` : "";
        const label = `${areaLabel}: ${itemLabel}${valueText}`;
        const x = clamp(getX(occurredAt.getTime()), paddingLeft, paddingLeft + plotWidth);

        return {
          id: event.id,
          x,
          label,
          timeLabel: occurredAt.toLocaleString(),
        };
      })
      .filter((item): item is { id: string; x: number; label: string; timeLabel: string } => item !== null)
      .sort((a, b) => a.x - b.x)
      .slice(0, 24);

    return {
      chartReadings,
      chartSeries,
      eventMarkers,
      yTicks,
      xTicks,
      minX: paddingLeft,
      maxX: paddingLeft + plotWidth,
      minY: paddingTop,
      maxY: paddingTop + plotHeight,
      viewBox: `0 0 ${chartWidth} ${chartHeight}`,
      firstReadingLabel: chartReadings[0].label,
      lastReadingLabel: chartReadings[chartReadings.length - 1].label,
    };
  }, [analyticsReadings, analyticsEvents, areaLabelMap, itemLabelMap]);

  const statusText = useMemo(() => {
    if (loading) {
      return "Authentifizierung wird geprueft...";
    }
    if (user) {
      return `Angemeldet als ${user.username}`;
    }
    return "Nicht angemeldet";
  }, [loading, user]);

  const installabilityText = useMemo(() => {
    if (installabilityState === "checking") {
      return "Installierbarkeit wird geprueft...";
    }
    if (installabilityState === "installed") {
      return "App ist bereits installiert (Standalone-Modus aktiv).";
    }
    if (installabilityState === "installable") {
      return "App kann jetzt auf diesem Geraet installiert werden.";
    }
    if (installabilityState === "browser-managed") {
      return "Installation ist browserabhaengig. Nutze bei Bedarf die Browser-Funktion 'Zum Startbildschirm'.";
    }
    return "PWA-Installation wird auf diesem Geraet/Browser nicht unterstuetzt.";
  }, [installabilityState]);

  const notificationStatusText = useMemo(() => {
    if (notificationState === "checking") {
      return "Benachrichtigungsstatus wird geprueft...";
    }
    if (notificationState === "active") {
      return "Push-Benachrichtigungen sind aktiv.";
    }
    if (notificationState === "inactive") {
      return "Push ist verfuegbar, aber aktuell nicht aktiviert.";
    }
    if (notificationState === "permission-required") {
      return "Push braucht deine Berechtigung im Browser.";
    }
    if (notificationState === "denied") {
      return "Benachrichtigungen wurden im Browser blockiert.";
    }
    if (notificationState === "config-missing") {
      return "Push ist serverseitig noch nicht konfiguriert (VAPID fehlt).";
    }
    return "Push wird auf diesem Browser/Geraet nicht unterstuetzt.";
  }, [notificationState]);

  function getCatalogLabelDraft(item: CatalogItem): string {
    return catalogLabelDrafts[item.id] ?? item.label;
  }

  function getCatalogMetadataDraft(item: CatalogItem): string {
    return catalogMetadataDrafts[item.id] ?? metadataToJsonText(item.metadata);
  }

  async function refreshOutboxStatus(options?: {
    syncedValue?: number;
    syncedDelta?: number;
    lastSyncAt?: string | null;
  }): Promise<void> {
    const summary = await getOutboxStatusSummary();
    setOutboxStatus((current) => ({
      pending: summary.pending,
      failed: summary.failed,
      total: summary.total,
      synced:
        options?.syncedValue ??
        (typeof options?.syncedDelta === "number" ? current.synced + options.syncedDelta : current.synced),
      lastSyncAt: options?.lastSyncAt ?? current.lastSyncAt,
    }));
  }

  async function syncPendingOutbox(): Promise<{ synced: number; failed: number; attempted: number }> {
    if (!user) {
      return { synced: 0, failed: 0, attempted: 0 };
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return { synced: 0, failed: 0, attempted: 0 };
    }

    const pendingEntries = await getPendingOutboxEntries();
    if (!pendingEntries.length) {
      return { synced: 0, failed: 0, attempted: 0 };
    }

    let synced = 0;
    let failed = 0;

    for (const entry of pendingEntries) {
      const endpoint = entry.type === "reading" ? "/api/health/readings" : "/api/health/events";
      try {
        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
          method: "POST",
          credentials: "include",
          headers: {
            "content-type": "application/json",
          },
          body: JSON.stringify(entry.payload),
        });

        if (!response.ok) {
          failed += 1;
          const apiMessage = await readApiErrorMessage(response);
          await markPendingOutboxEntryFailed(
            entry.id,
            apiMessage ?? `HTTP ${response.status}: Synchronisierung fehlgeschlagen`,
          );
          if (response.status === 401) {
            break;
          }
          continue;
        }

        const removed = await removePendingOutboxEntry(entry.id);
        if (removed) {
          synced += 1;
        } else {
          failed += 1;
          await markPendingOutboxEntryFailed(
            entry.id,
            "Outbox-Eintrag konnte nach erfolgreichem Sync nicht entfernt werden",
          );
        }
      } catch {
        failed += 1;
        await markPendingOutboxEntryFailed(entry.id, "Netzwerkfehler bei der Synchronisierung");
        break;
      }
    }

    return { synced, failed, attempted: pendingEntries.length };
  }

  async function loadAnalyticsData(period: AnalyticsPeriod): Promise<void> {
    if (!user) {
      return;
    }

    setAnalyticsLoading(true);
    setInsightsLoading(true);
    setInsightExplanations({});
    try {
      const [summaryResponse, insightResponse] = await Promise.all([
        fetch(`${API_BASE_URL}/api/analytics/summary?period=${period}`, {
          credentials: "include",
        }),
        fetch(`${API_BASE_URL}/api/analytics/insights?period=${period}`, {
          credentials: "include",
        }),
      ]);

      if (summaryResponse.ok) {
        const summaryPayload = (await summaryResponse.json()) as AnalyticsSnapshotResponse;
        setAnalyticsSnapshot(summaryPayload);
      }

      if (insightResponse.ok) {
        const insightPayload = (await insightResponse.json()) as PatternInsightSnapshotResponse;
        setInsightSnapshot(insightPayload);
      } else {
        setInsightSnapshot(null);
      }
    } finally {
      setAnalyticsLoading(false);
      setInsightsLoading(false);
    }
  }

  async function loadHealthData(): Promise<void> {
    if (!user) {
      return;
    }

    const syncResult = await syncPendingOutbox();
    if (syncResult.attempted > 0) {
      const now = new Date().toISOString();
      await refreshOutboxStatus({
        syncedDelta: syncResult.synced,
        lastSyncAt: now,
      });
    } else {
      await refreshOutboxStatus();
    }

    if (syncResult.synced > 0 && syncResult.failed > 0) {
      setNotice(
        `${syncResult.synced} lokal${
          syncResult.synced === 1 ? "er Eintrag wurde" : "e Eintraege wurden"
        } synchronisiert, ${syncResult.failed} fehlgeschlagen.`,
      );
    } else if (syncResult.synced > 0) {
      setNotice(
        syncResult.synced === 1
          ? "1 lokaler Eintrag wurde synchronisiert."
          : `${syncResult.synced} lokale Eintraege wurden synchronisiert.`,
      );
    } else if (syncResult.failed > 0) {
      setNotice(
        syncResult.failed === 1
          ? "1 lokaler Eintrag konnte nicht synchronisiert werden."
          : `${syncResult.failed} lokale Eintraege konnten nicht synchronisiert werden.`,
      );
    }

    const [readingResponse, eventResponse, catalogResponse, reminderResponse, pushStatusResponse, scheduleResponse] =
      await Promise.all([
      fetch(`${API_BASE_URL}/api/health/readings`, {
        credentials: "include",
      }),
      fetch(`${API_BASE_URL}/api/health/events`, {
        credentials: "include",
      }),
      fetch(`${API_BASE_URL}/api/catalog/items?includeInactive=true`, {
        credentials: "include",
      }),
      fetch(`${API_BASE_URL}/api/reminders/settings`, {
        credentials: "include",
      }),
      fetch(`${API_BASE_URL}/api/reminders/push/status`, {
        credentials: "include",
      }),
      fetch(`${API_BASE_URL}/api/reminders/schedule?days=7`, {
        credentials: "include",
      }),
    ]);

    if (readingResponse.ok) {
      const payload = (await readingResponse.json()) as { items: ReadingItem[] };
      setReadings(payload.items ?? []);
    }
    if (eventResponse.ok) {
      const payload = (await eventResponse.json()) as { items: EventItem[] };
      setEvents(payload.items ?? []);
    }
    if (catalogResponse.ok) {
      const payload = (await catalogResponse.json()) as { items: CatalogItem[] };
      setCatalogItems(payload.items ?? []);
    }
    if (reminderResponse.ok) {
      const payload = (await reminderResponse.json()) as ReminderSettingsResponse;
      setReminderSettings(normalizeReminderSettings(payload.settings));
    }
    if (pushStatusResponse.ok) {
      const payload = (await pushStatusResponse.json()) as ReminderPushStatus;
      setReminderPushStatus(payload);
      setNotificationState(resolveNotificationState(payload));
    } else {
      setReminderPushStatus(DEFAULT_REMINDER_PUSH_STATUS);
      setNotificationState(resolveNotificationState(DEFAULT_REMINDER_PUSH_STATUS));
    }
    if (scheduleResponse.ok) {
      const payload = (await scheduleResponse.json()) as ReminderScheduleResponse;
      setReminderSchedulePreview(payload.items ?? []);
    } else {
      setReminderSchedulePreview([]);
    }

    await loadAnalyticsData(analyticsPeriod);
  }

  async function handleLoadInsightExplanation(candidate: PatternInsightCandidate): Promise<void> {
    const existing = insightExplanations[candidate.id];
    if (existing?.loading) {
      return;
    }

    setInsightExplanations((current) => ({
      ...current,
      [candidate.id]: {
        loading: true,
        text: current[candidate.id]?.text ?? null,
        reason: null,
      },
    }));

    try {
      const response = await fetch(`${API_BASE_URL}/api/analytics/insights/explanations`, {
        method: "POST",
        credentials: "include",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          period: analyticsPeriod,
          insightId: candidate.id,
        }),
      });

      if (!response.ok) {
        const apiMessage = await readApiErrorMessage(response);
        setInsightExplanations((current) => ({
          ...current,
          [candidate.id]: {
            loading: false,
            text: null,
            reason: apiMessage ?? "Erklaerung konnte nicht geladen werden.",
          },
        }));
        return;
      }

      const payload = (await response.json()) as PatternInsightExplanationResponse;
      if (!payload.available || !payload.explanation?.text) {
        setInsightExplanations((current) => ({
          ...current,
          [candidate.id]: {
            loading: false,
            text: null,
            reason: payload.reason ?? "Erklaerung ist derzeit nicht verfuegbar.",
          },
        }));
        return;
      }

      setInsightExplanations((current) => ({
        ...current,
        [candidate.id]: {
          loading: false,
          text: payload.explanation?.text ?? null,
          reason: null,
          providerName: payload.explanation?.providerName,
          model: payload.explanation?.model,
        },
      }));
    } catch {
      setInsightExplanations((current) => ({
        ...current,
        [candidate.id]: {
          loading: false,
          text: null,
          reason: "Erklaerung konnte wegen eines Netzwerkfehlers nicht geladen werden.",
        },
      }));
    }
  }

  useEffect(() => {
    let mounted = true;

    void (async () => {
      try {
        const currentUser = await fetchCurrentUser();
        if (mounted) {
          setUser(currentUser);
        }
      } catch {
        if (mounted) {
          setUser(null);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setAnalyticsSnapshot(null);
      setInsightSnapshot(null);
      setSelectedInsightId(null);
      setInsightExplanations({});
      setReminderSettings(normalizeReminderSettings(DEFAULT_REMINDER_SETTINGS));
      setReminderPushStatus(DEFAULT_REMINDER_PUSH_STATUS);
      setReminderSchedulePreview([]);
      setNotificationState("checking");
      setOutboxStatus({
        pending: 0,
        failed: 0,
        synced: 0,
        total: 0,
        lastSyncAt: null,
      });
      return;
    }
    void loadHealthData();
  }, [user]);

  useEffect(() => {
    if (!user) {
      return;
    }
    void loadAnalyticsData(analyticsPeriod);
  }, [user, analyticsPeriod]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const onOnline = (): void => {
      if (!user) {
        return;
      }
      void loadHealthData();
    };

    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("online", onOnline);
    };
  }, [user, analyticsPeriod]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (!("serviceWorker" in window.navigator)) {
      setInstallabilityState("unsupported");
      return;
    }

    if (detectStandaloneDisplayMode()) {
      setInstallabilityState("installed");
    } else {
      setInstallabilityState("browser-managed");
    }

    const onBeforeInstallPrompt = (event: Event): void => {
      event.preventDefault();
      const promptEvent = event as BeforeInstallPromptEvent;
      setDeferredInstallPrompt(promptEvent);
      setInstallabilityState("installable");
    };

    const onAppInstalled = (): void => {
      setDeferredInstallPrompt(null);
      setInstallabilityState("installed");
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const onUpdateReady = (): void => {
      setPwaUpdateReady(true);
    };
    const onOfflineReady = (): void => {
      setPwaOfflineReady(true);
    };

    window.addEventListener("medi-pwa-update-ready", onUpdateReady);
    window.addEventListener("medi-pwa-offline-ready", onOfflineReady);

    return () => {
      window.removeEventListener("medi-pwa-update-ready", onUpdateReady);
      window.removeEventListener("medi-pwa-offline-ready", onOfflineReady);
    };
  }, []);

  useEffect(() => {
    if (!user) {
      return;
    }
    if (!supportsWebPushInBrowser()) {
      setNotificationState("unsupported");
      return;
    }

    const refresh = (): void => {
      setNotificationState(resolveNotificationState(reminderPushStatus));
    };

    refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [user, reminderPushStatus]);

  useEffect(() => {
    if (!eventAreas.length) {
      return;
    }
    if (!eventAreas.some((item) => item.key === eventAreaKey)) {
      setEventAreaKey(eventAreas[0]!.key);
    }
  }, [eventAreas, eventAreaKey]);

  useEffect(() => {
    if (!eventItems.length) {
      return;
    }
    if (!eventItems.some((item) => item.key === eventItemKey)) {
      setEventItemKey(eventItems[0]!.key);
    }
  }, [eventItems, eventItemKey]);

  useEffect(() => {
    if (!eventValueOptions.length) {
      return;
    }

    const currentValue = Number(eventValue);
    const selectedOption = eventValueOptions.find(
      (option) => option.value === currentValue && option.unit.toLowerCase() === eventUnit.trim().toLowerCase(),
    );
    if (selectedOption) {
      return;
    }

    setEventValue(eventValueOptions[0]!.value.toString());
    setEventUnit(eventValueOptions[0]!.unit);
  }, [eventValueOptions, eventValue, eventUnit]);

  useEffect(() => {
    if (!catalogTypeOptions.length) {
      return;
    }
    if (!catalogTypeOptions.includes(catalogTypeFilter)) {
      setCatalogTypeFilter(catalogTypeOptions[0]!);
    }
  }, [catalogTypeOptions, catalogTypeFilter]);

  useEffect(() => {
    if (!contextOptions.length) {
      return;
    }
    setReadingContextKeys((previous) => {
      const existing = previous.filter((key) => contextOptions.some((item) => item.key === key));
      if (existing.length > 0) {
        return existing;
      }
      const defaults = ["resting", "sitting"].filter((key) =>
        contextOptions.some((item) => item.key === key),
      );
      if (defaults.length > 0) {
        return defaults;
      }
      return [contextOptions[0]!.key];
    });
  }, [contextOptions]);

  async function handleInstallApp(): Promise<void> {
    if (!deferredInstallPrompt) {
      return;
    }

    await deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    setDeferredInstallPrompt(null);
    if (choice.outcome === "accepted") {
      setInstallabilityState("installed");
      return;
    }
    setInstallabilityState("browser-managed");
  }

  function handleReloadForUpdate(): void {
    if (typeof window === "undefined") {
      return;
    }
    window.location.reload();
  }

  function openPage(page: PageKey): void {
    setCurrentPage(page);
    setMenuOpen(false);
  }

  async function handleRunSyncNow(): Promise<void> {
    if (!user) {
      return;
    }

    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const beforeSync = await getOutboxStatusSummary();
      await loadHealthData();
      if (beforeSync.total === 0) {
        setNotice("Keine ausstehenden lokalen Eintraege vorhanden.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  function toggleReminderDay(day: ReminderWeekday): void {
    setReminderSettings((current) => {
      const alreadySelected = current.allowedDays.includes(day);
      if (alreadySelected) {
        return {
          ...current,
          allowedDays: current.allowedDays.filter((item) => item !== day),
        };
      }

      const nextDays = [...current.allowedDays, day].sort(
        (a, b) =>
          REMINDER_WEEKDAYS.findIndex((entry) => entry.key === a) -
          REMINDER_WEEKDAYS.findIndex((entry) => entry.key === b),
      );
      return {
        ...current,
        allowedDays: nextDays,
      };
    });
  }

  async function handleSaveReminderSettings(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setReminderSaving(true);

    const payload: ReminderSettingsPayload = {
      ...reminderSettings,
      frequencyPerDay: clamp(Math.round(reminderSettings.frequencyPerDay), 1, 12),
      timezone: reminderSettings.timezone ?? getBrowserTimezone(),
    };

    try {
      const response = await fetch(`${API_BASE_URL}/api/reminders/settings`, {
        method: "PUT",
        credentials: "include",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const apiMessage = await readApiErrorMessage(response);
        setError(apiMessage ?? "Erinnerungseinstellungen konnten nicht gespeichert werden.");
        return;
      }

      const data = (await response.json()) as ReminderSettingsResponse;
      setReminderSettings(normalizeReminderSettings(data.settings));
      setNotice("Erinnerungseinstellungen gespeichert.");
    } catch {
      setError("Erinnerungseinstellungen konnten nicht gespeichert werden.");
    } finally {
      setReminderSaving(false);
    }
  }

  async function handleEnablePushNotifications(): Promise<void> {
    setPushActionLoading(true);
    setError(null);
    setNotice(null);

    try {
      if (!supportsWebPushInBrowser()) {
        setNotificationState("unsupported");
        setError("Push wird in diesem Browser nicht unterstuetzt.");
        return;
      }

      if (!reminderPushStatus.configured || !reminderPushStatus.vapidPublicKey) {
        setNotificationState("config-missing");
        setError("Push ist serverseitig noch nicht konfiguriert.");
        return;
      }

      let permission = Notification.permission;
      if (permission === "default") {
        permission = await Notification.requestPermission();
      }

      if (permission !== "granted") {
        setNotificationState(permission === "denied" ? "denied" : "permission-required");
        setError("Benachrichtigungsberechtigung wurde nicht erteilt.");
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      const existingSubscription = await registration.pushManager.getSubscription();
      const subscription =
        existingSubscription ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToArrayBuffer(reminderPushStatus.vapidPublicKey),
        }));

      const payload = subscription.toJSON();
      const response = await fetch(`${API_BASE_URL}/api/reminders/push/subscriptions`, {
        method: "POST",
        credentials: "include",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          endpoint: subscription.endpoint,
          expirationTime: payload.expirationTime ?? null,
          keys: {
            p256dh: payload.keys?.p256dh ?? "",
            auth: payload.keys?.auth ?? "",
          },
        }),
      });

      if (!response.ok) {
        const apiMessage = await readApiErrorMessage(response);
        setError(apiMessage ?? "Push-Registrierung ist fehlgeschlagen.");
        return;
      }

      const nextStatus = (await response.json()) as ReminderPushStatus;
      setReminderPushStatus(nextStatus);
      setNotificationState(resolveNotificationState(nextStatus));
      setNotice("Push-Benachrichtigungen aktiviert.");
    } catch {
      setError("Push-Registrierung ist fehlgeschlagen.");
    } finally {
      setPushActionLoading(false);
    }
  }

  async function handleDisablePushNotifications(): Promise<void> {
    setPushActionLoading(true);
    setError(null);
    setNotice(null);

    try {
      if (!supportsWebPushInBrowser()) {
        setNotificationState("unsupported");
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();

      let endpoint = "";
      if (subscription) {
        endpoint = subscription.endpoint;
        await subscription.unsubscribe();
      }

      if (endpoint) {
        const response = await fetch(`${API_BASE_URL}/api/reminders/push/unsubscribe`, {
          method: "POST",
          credentials: "include",
          headers: {
            "content-type": "application/json",
          },
          body: JSON.stringify({ endpoint }),
        });
        if (response.ok) {
          const nextStatus = (await response.json()) as ReminderPushStatus;
          setReminderPushStatus(nextStatus);
          setNotificationState(resolveNotificationState(nextStatus));
        }
      } else {
        const fallbackStatus: ReminderPushStatus = {
          ...reminderPushStatus,
          activeSubscriptions: 0,
        };
        setReminderPushStatus(fallbackStatus);
        setNotificationState(resolveNotificationState(fallbackStatus));
      }

      setNotice("Push-Benachrichtigungen deaktiviert.");
    } catch {
      setError("Push konnte nicht deaktiviert werden.");
    } finally {
      setPushActionLoading(false);
    }
  }

  function handleEventAreaSelection(nextAreaKey: string): void {
    setEventAreaKey(nextAreaKey);
  }

  function handleEventItemSelection(nextItemKey: string): void {
    setEventItemKey(nextItemKey);
    const selected = eventItems.find((item) => item.key === nextItemKey);
    const values = getCatalogValueOptions(selected?.metadata ?? null);
    if (values.length > 0) {
      setEventValue(values[0]!.value.toString());
      setEventUnit(values[0]!.unit);
    }
  }

  function resetOcrDraft(): void {
    if (cameraFileInputRef.current) {
      cameraFileInputRef.current.value = "";
    }
    if (galleryFileInputRef.current) {
      galleryFileInputRef.current.value = "";
    }
    setOcrImageFileName("");
    setOcrImageDataUrl(null);
    setOcrImagePreviewUrl(null);
    setOcrAnalysis(null);
    setOcrCandidatesApplied(false);
    setOcrAnalyzing(false);
    ocrRequestInFlightRef.current = false;
    setOcrStatus(null);
    setReadingSource("MANUAL");
  }

  async function handleSelectOcrImage(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const inputElement = event.target;
    const file = inputElement.files?.[0];
    if (!file) {
      resetOcrDraft();
      inputElement.value = "";
      return;
    }

    if (!file.type.startsWith("image/")) {
      setError("Bitte ein Bild auswaehlen.");
      setOcrStatus({ state: "error", message: "Ungueltige Datei. Bitte ein Bild auswaehlen." });
      resetOcrDraft();
      inputElement.value = "";
      return;
    }

    setError(null);
    setNotice(null);

    try {
      const optimizedDataUrl = await optimizeImageForOcr(file);
      if (dataUrlByteSize(optimizedDataUrl) > 5_500_000) {
        setError("Bild ist zu gross. Bitte ein kleineres Foto aufnehmen.");
        resetOcrDraft();
        return;
      }

      setOcrImageFileName(file.name || "Kameraaufnahme");
      setOcrImageDataUrl(optimizedDataUrl);
      setOcrImagePreviewUrl(optimizedDataUrl);
      setOcrAnalysis(null);
      setNotice("Foto bereit. OCR wird automatisch gestartet.");
      setOcrStatus({ state: "running", message: "Foto bereit. OCR startet automatisch..." });
      void handleAnalyzeReadingPhoto(optimizedDataUrl);
    } catch {
      setError("Foto konnte nicht verarbeitet werden.");
      setOcrStatus({ state: "error", message: "Foto konnte nicht verarbeitet werden." });
      resetOcrDraft();
    } finally {
      inputElement.value = "";
    }
  }

  function handleOpenCameraPicker(): void {
    if (!cameraCaptureAvailable) {
      setOcrStatus({ state: "error", message: "Keine verfuegbare Kamera erkannt." });
      return;
    }
    cameraFileInputRef.current?.click();
  }

  function handleOpenFilePicker(): void {
    galleryFileInputRef.current?.click();
  }

  function applyOcrReadingValues(reading: OcrReadingAnalysis["reading"]): boolean {
    const { systolic, diastolic, pulse } = reading;
    if (systolic === null && diastolic === null && pulse === null) {
      return false;
    }

    if (systolic !== null) {
      setReadingSystolic(String(Math.trunc(systolic)));
    }
    if (diastolic !== null) {
      setReadingDiastolic(String(Math.trunc(diastolic)));
    }
    if (pulse !== null) {
      setReadingPulse(String(Math.trunc(pulse)));
    }

    setReadingSource("OCR");
    return true;
  }

  function shouldAutoApplyOcrValues(reading: OcrReadingAnalysis["reading"]): boolean {
    if (reading.confidence === null || reading.confidence < OCR_AUTO_APPLY_CONFIDENCE_THRESHOLD) {
      return false;
    }
    return reading.systolic !== null || reading.diastolic !== null || reading.pulse !== null;
  }

  async function handleAnalyzeReadingPhoto(imageDataUrlOverride?: string): Promise<void> {
    if (ocrRequestInFlightRef.current) {
      setOcrStatus({ state: "running", message: "OCR laeuft bereits. Bitte kurz warten." });
      return;
    }

    const imageDataUrl = imageDataUrlOverride ?? ocrImageDataUrl;
    if (!imageDataUrl) {
      setError("Bitte zuerst ein Foto auswaehlen.");
      setOcrStatus({ state: "error", message: "Bitte zuerst ein Foto auswaehlen." });
      return;
    }

    ocrRequestInFlightRef.current = true;
    setError(null);
    setNotice(null);
    setOcrAnalyzing(true);
    setOcrStatus({ state: "running", message: "OCR wird ausgefuehrt. Das kann einige Sekunden dauern." });

    try {
      const response = await fetch(`${API_BASE_URL}/api/ocr/readings/analyze`, {
        method: "POST",
        credentials: "include",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          imageDataUrl,
          saveTestImage: ocrSaveTestImage,
        }),
      });

      if (!response.ok) {
        const apiMessage = await readApiErrorMessage(response);
        const message = apiMessage ?? "OCR-Auswertung fehlgeschlagen.";
        setError(message);
        setOcrStatus({ state: "error", message });
        return;
      }

      const payload = (await response.json()) as OcrAnalyzeResponse;
      setOcrAnalysis(payload.analysis);
      setOcrCandidatesApplied(false);
      const autoApplied =
        shouldAutoApplyOcrValues(payload.analysis.reading) &&
        applyOcrReadingValues(payload.analysis.reading);
      const savedImageHint = payload.analysis.savedImage
        ? ` Testbild gespeichert: ${payload.analysis.savedImage.fileName}`
        : "";

      if (autoApplied) {
        setOcrCandidatesApplied(true);
        const message = `OCR abgeschlossen. Werte wurden automatisch uebernommen.${savedImageHint}`;
        setNotice(message);
        setOcrStatus({
          state: "success",
          message,
        });
        return;
      }

      if (payload.analysis.savedImage) {
        setNotice(`OCR abgeschlossen. Bitte Werte pruefen und uebernehmen.${savedImageHint}`);
      } else {
        setNotice("OCR abgeschlossen. Bitte Werte pruefen und uebernehmen.");
      }
      setOcrStatus({ state: "success", message: "OCR abgeschlossen. Bitte Werte pruefen und uebernehmen." });
    } catch {
      setError("OCR-Auswertung fehlgeschlagen.");
      setOcrStatus({ state: "error", message: "OCR-Auswertung fehlgeschlagen." });
    } finally {
      ocrRequestInFlightRef.current = false;
      setOcrAnalyzing(false);
    }
  }

  function handleApplyOcrCandidates(): void {
    if (!ocrAnalysis) {
      return;
    }

    const applied = applyOcrReadingValues(ocrAnalysis.reading);
    if (!applied) {
      setError("Keine auswertbaren OCR-Werte gefunden. Bitte Werte manuell eingeben.");
      return;
    }

    setOcrCandidatesApplied(true);
    setNotice("OCR-Werte uebernommen. Bitte kurz pruefen und dann speichern.");
    setOcrStatus({ state: "success", message: "OCR-Werte uebernommen. Du kannst jetzt speichern." });
  }

  function handleClearOcrPhoto(): void {
    resetOcrDraft();
    setNotice("Foto entfernt.");
    setOcrStatus({ state: "neutral", message: "Foto entfernt." });
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: "POST",
        credentials: "include",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({ username, password }),
      });

      if (!response.ok) {
        const apiMessage = await readApiErrorMessage(response);
        setError(apiMessage ?? "Login fehlgeschlagen. Bitte Zugangsdaten pruefen.");
        return;
      }

      const payload = (await response.json()) as { user: AuthUser };
      setUser(payload.user);
      setCurrentPage("capture");
      setCaptureView("overview");
      setMenuOpen(false);
      setPassword("");
      await loadHealthData();
    } catch {
      setError("API nicht erreichbar. Bitte pruefe, ob der Backend-Service laeuft.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout(): Promise<void> {
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
      setUser(null);
      setReadings([]);
      setEvents([]);
      setCatalogItems([]);
      setAnalyticsSnapshot(null);
      setReminderSettings(normalizeReminderSettings(DEFAULT_REMINDER_SETTINGS));
      setReminderPushStatus(DEFAULT_REMINDER_PUSH_STATUS);
      setReminderSchedulePreview([]);
      setNotificationState("checking");
      setOutboxStatus({
        pending: 0,
        failed: 0,
        synced: 0,
        total: 0,
        lastSyncAt: null,
      });
      resetOcrDraft();
      setCurrentPage("capture");
      setCaptureView("overview");
      setMenuOpen(false);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateReading(): Promise<void> {
    setError(null);
    setNotice(null);

    if (ocrAnalyzing) {
      setError("OCR laeuft noch. Bitte warte kurz.");
      return;
    }

    if (ocrImageDataUrl && !ocrAnalysis) {
      setError("Foto vorhanden. Bitte zuerst OCR ausfuehren oder das Foto entfernen.");
      return;
    }

    const readingValidationNow = validateReadingValues(readingSystolic, readingDiastolic, readingPulse);
    if (!readingValidationNow.isValid) {
      setError(readingValidationNow.messages[0] ?? "Messwerte sind ungueltig.");
      return;
    }

    setSubmitting(true);

    const readingPayload: Record<string, unknown> = {
      systolic: readingValidationNow.systolic,
      diastolic: readingValidationNow.diastolic,
      pulse: readingValidationNow.pulse,
      measuredAt: toIsoDateTimeValue(readingMeasuredAt),
      contexts: readingContextKeys,
      notes: readingNotes || undefined,
      source: readingSource,
      externalRef: createClientReference("reading"),
    };

    const storeReadingOffline = async (): Promise<boolean> => {
      const queued = await queuePendingReading(readingPayload);
      if (!queued) {
        setError("Offline-Speicherung fuer Messwert ist fehlgeschlagen.");
        return false;
      }

      setReadingSystolic("");
      setReadingDiastolic("");
      setReadingPulse("");
      setReadingNotes("");
      resetOcrDraft();
      setCaptureView("overview");
      setNotice("Keine Verbindung: Messwert wurde lokal gespeichert und fuer Sync vorgemerkt.");
      await refreshOutboxStatus();
      return true;
    };

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await storeReadingOffline();
        return;
      }

      const response = await fetch(`${API_BASE_URL}/api/health/readings`, {
        method: "POST",
        credentials: "include",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify(readingPayload),
      });

      if (!response.ok) {
        setError("Messwert konnte nicht gespeichert werden.");
        return;
      }

      setReadingSystolic("");
      setReadingDiastolic("");
      setReadingPulse("");
      setReadingNotes("");
      resetOcrDraft();
      setCaptureView("overview");
      await loadHealthData();
    } catch {
      await storeReadingOffline();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateGenericEvent(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);

    const eventPayload: Record<string, unknown> = {
      type: eventAreaKey,
      occurredAt: toIsoDateTimeValue(eventOccurredAt),
      payload: {
        itemKey: eventItemKey,
        value: Number(eventValue),
        unit: eventUnit,
      },
      notes: "Ereignis ueber App erfasst",
      externalRef: createClientReference("event"),
    };

    const storeEventOffline = async (): Promise<boolean> => {
      const queued = await queuePendingEvent(eventPayload);
      if (!queued) {
        setError("Offline-Speicherung fuer Ereignis ist fehlgeschlagen.");
        return false;
      }

      setCaptureView("overview");
      setNotice("Keine Verbindung: Ereignis wurde lokal gespeichert und fuer Sync vorgemerkt.");
      await refreshOutboxStatus();
      return true;
    };

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await storeEventOffline();
        return;
      }

      const response = await fetch(`${API_BASE_URL}/api/health/events`, {
        method: "POST",
        credentials: "include",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify(eventPayload),
      });

      if (!response.ok) {
        const apiMessage = await readApiErrorMessage(response);
        setError(apiMessage ?? "Ereignis konnte nicht gespeichert werden.");
        return;
      }

      setCaptureView("overview");
      await loadHealthData();
    } catch {
      await storeEventOffline();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveCatalogItem(item: CatalogItem): Promise<void> {
    setSubmitting(true);
    setError(null);
    try {
      const label = getCatalogLabelDraft(item).trim();
      if (!label) {
        setError("Katalogeintrag braucht einen Namen.");
        return;
      }
      const metadata = parseMetadataInput(getCatalogMetadataDraft(item));
      const response = await fetch(`${API_BASE_URL}/api/catalog/items/${item.id}`, {
        method: "PATCH",
        credentials: "include",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          label,
          metadata,
        }),
      });

      if (!response.ok) {
        setError("Katalogeintrag konnte nicht gespeichert werden.");
        return;
      }

      await loadHealthData();
    } catch (cause) {
      if (cause instanceof Error) {
        setError(cause.message);
        return;
      }
      setError("Katalogeintrag konnte nicht gespeichert werden.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateCatalogItem(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const metadata = parseMetadataInput(newCatalogMetadata);
      const response = await fetch(`${API_BASE_URL}/api/catalog/items`, {
        method: "POST",
        credentials: "include",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          type: catalogTypeFilter,
          key: newCatalogKey,
          label: newCatalogLabel,
          metadata,
        }),
      });

      if (!response.ok) {
        setError("Katalogeintrag konnte nicht erstellt werden.");
        return;
      }

      setNewCatalogKey("");
      setNewCatalogLabel("");
      setNewCatalogMetadata("");
      await loadHealthData();
    } catch (cause) {
      if (cause instanceof Error) {
        setError(cause.message);
        return;
      }
      setError("Katalogeintrag konnte nicht erstellt werden.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeactivateCatalogItem(itemId: string): Promise<void> {
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE_URL}/api/catalog/items/${itemId}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!response.ok) {
        setError("Katalogeintrag konnte nicht deaktiviert werden.");
        return;
      }
      await loadHealthData();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReactivateCatalogItem(itemId: string): Promise<void> {
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE_URL}/api/catalog/items/${itemId}`, {
        method: "PATCH",
        credentials: "include",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          isActive: true,
        }),
      });
      if (!response.ok) {
        setError("Katalogeintrag konnte nicht aktiviert werden.");
        return;
      }
      await loadHealthData();
    } finally {
      setSubmitting(false);
    }
  }

  function renderCaptureContent(): JSX.Element {
    if (captureView === "reading") {
      return (
        <section className="page-panel">
          <div className="panel-head">
            <h3>Blutdruck erfassen</h3>
            <button type="button" className="inline-link-button" onClick={() => setCaptureView("overview")}>
              Zur Uebersicht
            </button>
          </div>
          <form
            className="auth-form"
            onSubmit={(event) => {
              event.preventDefault();
            }}
          >
            <label>
              Zeitpunkt
              <div className="datetime-input-row">
                <input
                  type="datetime-local"
                  value={readingMeasuredAt}
                  onChange={(value) => {
                    setReadingMeasuredAt(value.target.value);
                  }}
                />
                <button
                  type="button"
                  className="button-secondary datetime-now-button"
                  onClick={() => {
                    setReadingMeasuredAt(getLocalNowDateTimeValue());
                  }}
                >
                  Jetzt
                </button>
              </div>
            </label>
            <fieldset className="form-chip-fieldset ocr-fieldset">
              <legend>Foto OCR (optional)</legend>
              <p className="muted-text">
                Foto aufnehmen oder Datei waehlen, OCR ausfuehren, Werte pruefen und erst dann speichern.
              </p>
              <div className="ocr-source-row">
                <button
                  type="button"
                  className="button-secondary"
                  disabled={!cameraCaptureAvailable || ocrAnalyzing || submitting}
                  onClick={handleOpenCameraPicker}
                >
                  Foto aufnehmen
                </button>
                <button
                  type="button"
                  className="button-secondary"
                  disabled={ocrAnalyzing || submitting}
                  onClick={handleOpenFilePicker}
                >
                  Datei waehlen
                </button>
              </div>
              {cameraAvailabilityHint ? (
                <p className="muted-text">{cameraAvailabilityHint}</p>
              ) : null}
              <input
                ref={cameraFileInputRef}
                className="ocr-file-input-hidden"
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(event) => {
                  void handleSelectOcrImage(event);
                }}
              />
              <input
                ref={galleryFileInputRef}
                className="ocr-file-input-hidden"
                type="file"
                accept="image/*"
                onChange={(event) => {
                  void handleSelectOcrImage(event);
                }}
              />
              {ocrImagePreviewUrl ? (
                <div className="ocr-preview-block">
                  <img
                    src={ocrImagePreviewUrl}
                    alt="Vorschau Messgeraet"
                    className="ocr-preview-image"
                  />
                  <p className="muted-text">Datei: {ocrImageFileName || "Kameraaufnahme"}</p>
                </div>
              ) : null}
              <label className="checkbox-inline">
                <input
                  type="checkbox"
                  checked={ocrSaveTestImage}
                  onChange={(event) => {
                    setOcrSaveTestImage(event.target.checked);
                  }}
                />
                Foto als Testdaten speichern
              </label>
              <div className="ocr-action-row">
                <button
                  type="button"
                  className="button-secondary"
                  disabled={!ocrImageDataUrl || ocrAnalyzing || submitting}
                  onClick={() => {
                    void handleAnalyzeReadingPhoto();
                  }}
                >
                  {ocrAnalyzing ? "OCR laeuft ..." : "OCR ausfuehren"}
                </button>
                {canApplyOcrCandidates ? (
                  <button
                    type="button"
                    className="button-secondary"
                    onClick={handleApplyOcrCandidates}
                    disabled={submitting}
                  >
                    Werte uebernehmen
                  </button>
                ) : null}
                <button
                  type="button"
                  className="button-secondary"
                  disabled={!ocrImageDataUrl || ocrAnalyzing || submitting}
                  onClick={handleClearOcrPhoto}
                >
                  Foto entfernen
                </button>
              </div>
              {ocrStatus ? (
                <p className={`ocr-status ocr-status-${ocrStatus.state}`} aria-live="polite">
                  {ocrStatus.message}
                </p>
              ) : null}
              {ocrAnalysis ? (
                <div className="ocr-result-grid">
                  <div>
                    <span>Syst.</span>
                    <strong>{ocrAnalysis.reading.systolic ?? "-"}</strong>
                  </div>
                  <div>
                    <span>Diast.</span>
                    <strong>{ocrAnalysis.reading.diastolic ?? "-"}</strong>
                  </div>
                  <div>
                    <span>Puls</span>
                    <strong>{ocrAnalysis.reading.pulse ?? "-"}</strong>
                  </div>
                </div>
              ) : null}
              {ocrAnalysis?.reading.confidence !== null ? (
                <p className="muted-text">
                  Confidence: {Math.round((ocrAnalysis?.reading.confidence ?? 0) * 100)}%
                </p>
              ) : null}
              {ocrAnalysis?.reading.qualityWarnings.length ? (
                <div className="ocr-warning-list">
                  {ocrAnalysis.reading.qualityWarnings.map((warning) => (
                    <p key={warning} className="muted-text">
                      {warning}
                    </p>
                  ))}
                </div>
              ) : null}
              {ocrAnalysis?.savedImage ? (
                <p className="muted-text">Gespeichert: {ocrAnalysis.savedImage.fileName}</p>
              ) : null}
            </fieldset>
            <div className="vitals-grid">
              <label className="vital-field">
                <span className="vital-label" title="Systolisch">
                  Syst.
                </span>
                <input
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={3}
                  value={readingSystolic}
                  onChange={(value) => {
                    setReadingSystolic(sanitizeShortNumericInput(value.target.value));
                  }}
                />
              </label>
              <label className="vital-field">
                <span className="vital-label" title="Diastolisch">
                  Diast.
                </span>
                <input
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={3}
                  value={readingDiastolic}
                  onChange={(value) => {
                    setReadingDiastolic(sanitizeShortNumericInput(value.target.value));
                  }}
                />
              </label>
              <label className="vital-field">
                <span className="vital-label" title="Puls">
                  Puls
                </span>
                <input
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={3}
                  value={readingPulse}
                  onChange={(value) => {
                    setReadingPulse(sanitizeShortNumericInput(value.target.value));
                  }}
                />
              </label>
            </div>
            {!readingValidation.isValid ? (
              <div className="reading-validation-list" aria-live="polite">
                {readingValidation.messages.map((message) => (
                  <p key={message} className="error-text">
                    {message}
                  </p>
                ))}
              </div>
            ) : null}
            <fieldset className="context-fieldset">
              <legend>Kontexte</legend>
              <div className="context-tag-grid">
                {contextOptions.map((option) => {
                  const isActive = readingContextKeys.includes(option.key);
                  return (
                    <button
                      key={option.id}
                      type="button"
                      className={isActive ? "context-tag active" : "context-tag"}
                      aria-pressed={isActive}
                      onClick={() => {
                        setReadingContextKeys((current) => {
                          if (current.includes(option.key)) {
                            return current.filter((entry) => entry !== option.key);
                          }
                          return [...current, option.key];
                        });
                      }}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
              {!contextOptions.length ? <p className="muted-text">Keine Kontexte aktiv.</p> : null}
            </fieldset>
            <label>
              Notiz
              <input
                value={readingNotes}
                onChange={(value) => {
                  setReadingNotes(value.target.value);
                }}
              />
            </label>
            <p className="muted-text">Quelle fuer diesen Messwert: {readingSource === "OCR" ? "OCR" : "MANUELL"}</p>
            <button
              type="button"
              disabled={readingSubmitDisabled}
              onClick={() => {
                void handleCreateReading();
              }}
            >
              Messwert speichern
            </button>
          </form>
        </section>
      );
    }

    if (captureView === "event") {
      return (
        <section className="page-panel">
          <div className="panel-head">
            <h3>Ereignis erfassen</h3>
            <button type="button" className="inline-link-button" onClick={() => setCaptureView("overview")}>
              Zur Uebersicht
            </button>
          </div>
          <form className="auth-form" onSubmit={(event) => void handleCreateGenericEvent(event)}>
            <label>
              Zeitpunkt
              <div className="datetime-input-row">
                <input
                  type="datetime-local"
                  value={eventOccurredAt}
                  onChange={(value) => {
                    setEventOccurredAt(value.target.value);
                  }}
                />
                <button
                  type="button"
                  className="button-secondary datetime-now-button"
                  onClick={() => {
                    setEventOccurredAt(getLocalNowDateTimeValue());
                  }}
                >
                  Jetzt
                </button>
              </div>
            </label>
            <fieldset className="form-chip-fieldset">
              <legend>Bereich</legend>
              <div className="chip-grid medication-chip-grid">
                {eventAreas.map((item) => {
                  const isActive = item.key === eventAreaKey;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={isActive ? "choice-chip active" : "choice-chip"}
                      aria-pressed={isActive}
                      onClick={() => {
                        handleEventAreaSelection(item.key);
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
              {!eventAreas.length ? <p className="muted-text">Keine Bereiche aktiv.</p> : null}
            </fieldset>
            <fieldset className="form-chip-fieldset">
              <legend>Eintrag</legend>
              <div className="chip-grid medication-chip-grid">
                {eventItems.map((item) => {
                  const isActive = item.key === eventItemKey;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={isActive ? "choice-chip active" : "choice-chip"}
                      aria-pressed={isActive}
                      onClick={() => {
                        handleEventItemSelection(item.key);
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
              {!eventItems.length ? <p className="muted-text">Keine Eintraege im Bereich vorhanden.</p> : null}
            </fieldset>
            {eventValueOptions.length > 0 ? (
              <fieldset className="form-chip-fieldset">
                <legend>Wert</legend>
                <div className="chip-grid dose-chip-grid">
                  {eventValueOptions.map((option) => {
                    const isActive =
                      option.value.toString() === eventValue &&
                      option.unit.trim().toLowerCase() === eventUnit.trim().toLowerCase();
                    return (
                      <button
                        key={`${option.value}-${option.unit}`}
                        type="button"
                        className={isActive ? "choice-chip active" : "choice-chip"}
                        aria-pressed={isActive}
                        onClick={() => {
                          setEventValue(option.value.toString());
                          setEventUnit(option.unit);
                        }}
                      >
                        {option.value} {option.unit}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ) : (
              <>
                <label>
                  Wert
                  <input
                    inputMode="numeric"
                    value={eventValue}
                    onChange={(value) => {
                      setEventValue(value.target.value.replace(/[^0-9.]/g, ""));
                    }}
                  />
                </label>
                <label>
                  Einheit
                  <input
                    value={eventUnit}
                    onChange={(value) => {
                      setEventUnit(value.target.value);
                    }}
                  />
                </label>
              </>
            )}
            <button type="submit" disabled={submitting || !eventAreas.length || !eventItems.length}>
              Ereignis speichern
            </button>
          </form>
        </section>
      );
    }

    return (
      <section className="capture-overview">
        <div className="action-tile-grid">
          <button type="button" className="action-tile" onClick={() => setCaptureView("reading")}>
            <strong>Blutdruck</strong>
            <span>Systolisch, diastolisch, puls, kontext</span>
          </button>
          <button type="button" className="action-tile" onClick={() => setCaptureView("event")}>
            <strong>Ereignis</strong>
            <span>Bereich, eintrag und wert aus katalog</span>
          </button>
        </div>

        <div className="simple-grid">
          <section className="page-panel">
            <h3>Letzte Messwerte</h3>
            <ul className="data-list">
              {readings.slice(0, 5).map((item) => (
                <li key={item.id}>
                  {new Date(item.measuredAt).toLocaleString()} - {item.systolic}/{item.diastolic} - P {item.pulse}
                </li>
              ))}
              {!readings.length ? <li>Noch keine Messwerte.</li> : null}
            </ul>
          </section>
          <section className="page-panel">
            <h3>Letzte Ereignisse</h3>
            <ul className="data-list">
              {events.slice(0, 5).map((item) => (
                <li key={item.id}>
                  {new Date(item.occurredAt).toLocaleString()} - {item.type}
                </li>
              ))}
              {!events.length ? <li>Noch keine Ereignisse.</li> : null}
            </ul>
          </section>
        </div>
      </section>
    );
  }

  function renderAnalyticsPage(): JSX.Element {
    const periodEnd = analyticsSummary?.periodEnd ? new Date(analyticsSummary.periodEnd) : new Date();
    const periodInfo =
      analyticsPeriodStart !== null
        ? `Ab ${analyticsPeriodStart.toLocaleDateString()} bis ${periodEnd.toLocaleDateString()}`
        : "Gesamter verfuegbarer Zeitraum";
    const selectedAreaLabel = selectedInsight
      ? areaLabelMap.get(selectedInsight.eventType) ?? selectedInsight.eventType
      : "";
    const selectedItemLabel = selectedInsight
      ? itemLabelMap.get(`${selectedInsight.eventType}|${selectedInsight.itemKey}`) ?? selectedInsight.itemKey
      : "";
    const selectedValueLabel =
      selectedInsight && selectedInsight.value !== null
        ? `${selectedInsight.value}${selectedInsight.unit ? ` ${selectedInsight.unit}` : ""}`
        : "";

    return (
      <section className="analytics-layout">
        <section className="page-panel">
          <h3>Zeitraum</h3>
          <div className="analytics-period-row">
            {ANALYTICS_PERIODS.map((option) => (
              <button
                key={option.key}
                type="button"
                className={analyticsPeriod === option.key ? "type-button active" : "type-button"}
                onClick={() => {
                  setAnalyticsPeriod(option.key);
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
          <p className="muted-text">{periodInfo}</p>
          {analyticsLoading ? <p className="muted-text">Server-Auswertung wird aktualisiert...</p> : null}
        </section>

        <section className="page-panel">
          <h3>Verlauf ueber Zeit</h3>
          {analyticsChart ? (
            <div className="analytics-chart-shell">
              <svg
                className="analytics-chart"
                viewBox={analyticsChart.viewBox}
                role="img"
                aria-label="Zeitverlauf fuer systolisch, diastolisch und puls"
              >
                <g>
                  {analyticsChart.yTicks.map((tick) => (
                    <line
                      key={`y-${tick.label}`}
                      x1={analyticsChart.minX}
                      x2={analyticsChart.maxX}
                      y1={tick.y}
                      y2={tick.y}
                      className="chart-grid-line"
                    />
                  ))}
                  {analyticsChart.yTicks.map((tick) => (
                    <text
                      key={`yl-${tick.label}`}
                      x={analyticsChart.minX - 6}
                      y={tick.y + 4}
                      textAnchor="end"
                      className="chart-axis-label"
                    >
                      {tick.label}
                    </text>
                  ))}
                  {analyticsChart.xTicks.map((tick) => (
                    <text
                      key={`x-${tick.label}-${tick.x}`}
                      x={tick.x}
                      y={analyticsChart.maxY + 20}
                      textAnchor="middle"
                      className="chart-axis-label"
                    >
                      {tick.label}
                    </text>
                  ))}
                  {analyticsChart.chartSeries.map((series) => (
                    <polyline
                      key={series.key}
                      points={series.points}
                      fill="none"
                      stroke={series.color}
                      strokeWidth={2.4}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ))}
                  {analyticsChart.chartReadings.map((point) => (
                    <g key={point.id}>
                      <circle cx={point.x} cy={point.ySystolic} r={2.7} fill="#bb3f3f">
                        <title>{`${point.label} - Syst. ${point.systolic}`}</title>
                      </circle>
                      <circle cx={point.x} cy={point.yDiastolic} r={2.7} fill="#2e6e6c">
                        <title>{`${point.label} - Diast. ${point.diastolic}`}</title>
                      </circle>
                      <circle cx={point.x} cy={point.yPulse} r={2.7} fill="#3358b9">
                        <title>{`${point.label} - Puls ${point.pulse}`}</title>
                      </circle>
                    </g>
                  ))}
                  {analyticsChart.eventMarkers.map((marker) => (
                    <g key={marker.id}>
                      <line
                        x1={marker.x}
                        x2={marker.x}
                        y1={analyticsChart.minY}
                        y2={analyticsChart.maxY}
                        className="chart-event-line"
                      />
                      <circle cx={marker.x} cy={analyticsChart.maxY + 7} r={3.3} className="chart-event-dot">
                        <title>{`${marker.timeLabel} - ${marker.label}`}</title>
                      </circle>
                    </g>
                  ))}
                </g>
              </svg>
              <div className="chart-legend">
                {analyticsChart.chartSeries.map((series) => (
                  <span key={`legend-${series.key}`}>
                    <i style={{ backgroundColor: series.color }} />
                    {series.label}
                  </span>
                ))}
              </div>
              <p className="muted-text">
                {analyticsChart.firstReadingLabel} bis {analyticsChart.lastReadingLabel}
              </p>
              {analyticsChart.eventMarkers.length ? (
                <ul className="chart-event-list">
                  {analyticsChart.eventMarkers.slice(0, 6).map((marker) => (
                    <li key={`list-${marker.id}`}>
                      <strong>{marker.timeLabel}</strong>
                      <span>{marker.label}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted-text">Keine Ereignisse im gewaehlten Zeitraum fuer Marker vorhanden.</p>
              )}
            </div>
          ) : (
            <p className="muted-text">Fuer den Verlauf werden mindestens ein oder mehr Messwerte benoetigt.</p>
          )}
        </section>

        <div className="simple-grid">
          <section className="page-panel">
            <h3>Messwerte kompakt</h3>
            {readingStats ? (
              <dl className="stats-list">
                <div>
                  <dt>Messungen</dt>
                  <dd>{readingStats.count}</dd>
                </div>
                <div>
                  <dt>Durchschnitt</dt>
                  <dd>
                    {readingStats.avgSystolic.toFixed(1)}/{readingStats.avgDiastolic.toFixed(1)}
                  </dd>
                </div>
                <div>
                  <dt>Durchschnitt Puls</dt>
                  <dd>{readingStats.avgPulse.toFixed(1)}</dd>
                </div>
                <div>
                  <dt>Systolisch Min/Max</dt>
                  <dd>
                    {readingStats.minSystolic}/{readingStats.maxSystolic}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="muted-text">Noch keine Messwerte fuer Auswertungen vorhanden.</p>
            )}
          </section>

          <section className="page-panel">
            <h3>Ereignisse kompakt</h3>
            <dl className="stats-list">
              <div>
                <dt>Ereignisse gesamt</dt>
                <dd>{analyticsHighlights.totalEvents}</dd>
              </div>
              <div>
                <dt>Bereiche mit Eintraegen</dt>
                <dd>{analyticsHighlights.eventAreasUsed}</dd>
              </div>
              <div>
                <dt>Erhoehte Werte</dt>
                <dd>{analyticsHighlights.highReadings}</dd>
              </div>
            </dl>
            <p className="muted-text">
              Erhoehte Werte sind aktuell als mindestens 140 systolisch oder mindestens 90 diastolisch definiert.
            </p>
          </section>
        </div>

        <section className="page-panel">
          <h3>Musterbeobachtungen</h3>
          {insightsLoading ? <p className="muted-text">Musteranalyse wird aktualisiert...</p> : null}
          <p className="muted-text">
            {insightSnapshot?.disclaimer ??
              "Musterbeobachtungen sind persoenliche Datenauswertungen und keine medizinische Diagnose."}
          </p>
          {analyticsInsights.length ? (
            <div className="insight-layout">
              <div className="insight-chip-grid">
                {analyticsInsights.map((candidate) => {
                  const areaLabel = areaLabelMap.get(candidate.eventType) ?? candidate.eventType;
                  const itemLabel =
                    itemLabelMap.get(`${candidate.eventType}|${candidate.itemKey}`) ?? candidate.itemKey;
                  const deltaText = `${formatSignedMetricValue(candidate.delta.systolic)} mmHg`;
                  const isSelected = selectedInsight?.id === candidate.id;

                  return (
                    <button
                      key={candidate.id}
                      type="button"
                      className={isSelected ? "insight-chip active" : "insight-chip"}
                      aria-pressed={isSelected}
                      onClick={() => {
                        setSelectedInsightId(candidate.id);
                      }}
                    >
                      <strong>{`${areaLabel}: ${itemLabel}`}</strong>
                      <span>{`Delta Syst. ${deltaText}`}</span>
                    </button>
                  );
                })}
              </div>

              {selectedInsight ? (
                <div className="insight-detail">
                  <h4>{`${selectedAreaLabel}: ${selectedItemLabel}`}</h4>
                  {selectedValueLabel ? <p className="muted-text">{`Menge: ${selectedValueLabel}`}</p> : null}
                  <p>{selectedInsight.observation}</p>

                  <dl className="stats-list insight-stats">
                    <div>
                      <dt>Fenster</dt>
                      <dd>{`+${selectedInsight.window.startOffsetMinutes} bis +${selectedInsight.window.endOffsetMinutes} min`}</dd>
                    </div>
                    <div>
                      <dt>Unsicherheit</dt>
                      <dd>{getUncertaintyLabel(selectedInsight.transparency.uncertainty)}</dd>
                    </div>
                    <div>
                      <dt>Events</dt>
                      <dd>{selectedInsight.transparency.eventCount}</dd>
                    </div>
                    <div>
                      <dt>Samples</dt>
                      <dd>{selectedInsight.transparency.sampleCount}</dd>
                    </div>
                    <div>
                      <dt>Baseline Syst.</dt>
                      <dd>{formatMetricValue(selectedInsight.baseline.avgSystolic)}</dd>
                    </div>
                    <div>
                      <dt>Nach Event Syst.</dt>
                      <dd>{formatMetricValue(selectedInsight.afterEvent.avgSystolic)}</dd>
                    </div>
                  </dl>

                  <p className="muted-text">
                    {`Delta: Syst. ${formatSignedMetricValue(selectedInsight.delta.systolic)} / Diast. ${formatSignedMetricValue(selectedInsight.delta.diastolic)} / Puls ${formatSignedMetricValue(selectedInsight.delta.pulse)}`}
                  </p>

                  <ul className="insight-limitations">
                    {selectedInsight.transparency.limitations.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>

                  <div className="insight-explanation">
                    <button
                      type="button"
                      className="button-secondary"
                      disabled={selectedInsightExplanation?.loading === true}
                      onClick={() => void handleLoadInsightExplanation(selectedInsight)}
                    >
                      {selectedInsightExplanation?.loading ? "Erklaerung laeuft..." : "Erklaerung laden"}
                    </button>
                    {selectedInsightExplanation?.text ? (
                      <p>{selectedInsightExplanation.text}</p>
                    ) : selectedInsightExplanation?.reason ? (
                      <p className="muted-text">{selectedInsightExplanation.reason}</p>
                    ) : (
                      <p className="muted-text">
                        Optional: LLM-Erklaerung fasst diese Beobachtung in Klartext zusammen.
                      </p>
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <p className="muted-text">Noch nicht genug Daten fuer strukturierte Musterbeobachtungen vorhanden.</p>
          )}
        </section>

        <section className="page-panel">
          <h3>Lesung mit nahen Ereignissen</h3>
          {readingEventOverlay.length ? (
            <ul className="overlay-list">
              {readingEventOverlay.map((entry) => (
                <li key={entry.id}>
                  <div className="overlay-reading-head">
                    <strong>
                      {new Date(entry.reading.measuredAt).toLocaleString()} - {entry.reading.systolic}/
                      {entry.reading.diastolic} - P {entry.reading.pulse}
                    </strong>
                  </div>
                  <ul className="overlay-event-list">
                    {entry.nearbyEvents.map((event) => (
                      <li key={event.id}>
                        <span>{event.label}</span>
                        <span>
                          {event.minutesOffset >= 0 ? "+" : ""}
                          {event.minutesOffset} min
                        </span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted-text">
              Keine Lesungen mit Ereignissen innerhalb von plus/minus 4 Stunden im Zeitraum.
            </p>
          )}
        </section>
      </section>
    );
  }

  function renderSettingsPage(): JSX.Element {
    const lastSyncLabel = outboxStatus.lastSyncAt
      ? new Date(outboxStatus.lastSyncAt).toLocaleString()
      : "Noch kein Lauf";

    return (
      <section className="settings-layout">
        <section className="page-panel">
          <h3>App Installation</h3>
          <p className="muted-text">{installabilityText}</p>
          <dl className="stats-list sync-status-list">
            <div>
              <dt>Ausstehend</dt>
              <dd>{outboxStatus.pending}</dd>
            </div>
            <div>
              <dt>Fehlgeschlagen</dt>
              <dd>{outboxStatus.failed}</dd>
            </div>
            <div>
              <dt>Synchronisiert (Session)</dt>
              <dd>{outboxStatus.synced}</dd>
            </div>
            <div>
              <dt>Gesamt Outbox</dt>
              <dd>{outboxStatus.total}</dd>
            </div>
          </dl>
          <p className="muted-text">Letzte Synchronisierung: {lastSyncLabel}</p>
          <div className="pwa-actions">
            {installabilityState === "installable" && deferredInstallPrompt ? (
              <button type="button" onClick={() => void handleInstallApp()}>
                App installieren
              </button>
            ) : null}
            <button
              type="button"
              className="button-secondary"
              disabled={submitting}
              onClick={() => void handleRunSyncNow()}
            >
              Jetzt synchronisieren
            </button>
            {pwaUpdateReady ? (
              <button type="button" className="button-secondary" onClick={handleReloadForUpdate}>
                Update laden
              </button>
            ) : null}
          </div>
          {pwaOfflineReady ? <p className="muted-text">Offline-Grundfunktionen sind bereit.</p> : null}
        </section>

        <section className="page-panel">
          <h3>Erinnerungen</h3>
          <p className="muted-text">{notificationStatusText}</p>
          <div className="pwa-actions">
            <button
              type="button"
              className="button-secondary"
              disabled={pushActionLoading || notificationState === "unsupported"}
              onClick={() => void handleEnablePushNotifications()}
            >
              Push aktivieren
            </button>
            <button
              type="button"
              className="button-secondary"
              disabled={pushActionLoading || reminderPushStatus.activeSubscriptions === 0}
              onClick={() => void handleDisablePushNotifications()}
            >
              Push deaktivieren
            </button>
          </div>

          <form className="auth-form" onSubmit={(event) => void handleSaveReminderSettings(event)}>
            <label className="checkbox-inline">
              <input
                type="checkbox"
                checked={reminderSettings.enabled}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setReminderSettings((current) => ({
                    ...current,
                    enabled: checked,
                  }));
                }}
              />
              Erinnerungen aktivieren
            </label>

            <fieldset className="form-chip-fieldset">
              <legend>Erlaubte Tage</legend>
              <div className="chip-grid reminder-day-grid">
                {REMINDER_WEEKDAYS.map((day) => {
                  const isActive = reminderSettings.allowedDays.includes(day.key);
                  return (
                    <button
                      key={day.key}
                      type="button"
                      className={isActive ? "choice-chip active" : "choice-chip"}
                      aria-pressed={isActive}
                      onClick={() => {
                        toggleReminderDay(day.key);
                      }}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <label>
              Zeitfenster
              <div className="time-range-row">
                <input
                  type="time"
                  value={reminderSettings.windowStart}
                  onChange={(event) => {
                    const value = event.target.value;
                    setReminderSettings((current) => ({
                      ...current,
                      windowStart: value,
                    }));
                  }}
                />
                <span>bis</span>
                <input
                  type="time"
                  value={reminderSettings.windowEnd}
                  onChange={(event) => {
                    const value = event.target.value;
                    setReminderSettings((current) => ({
                      ...current,
                      windowEnd: value,
                    }));
                  }}
                />
              </div>
            </label>

            <label>
              Frequenz pro Tag
              <input
                type="number"
                min={1}
                max={12}
                value={reminderSettings.frequencyPerDay}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  if (!Number.isFinite(next)) {
                    return;
                  }
                  setReminderSettings((current) => ({
                    ...current,
                    frequencyPerDay: clamp(Math.round(next), 1, 12),
                  }));
                }}
              />
            </label>

            <label className="checkbox-inline">
              <input
                type="checkbox"
                checked={reminderSettings.quietHoursEnabled}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setReminderSettings((current) => ({
                    ...current,
                    quietHoursEnabled: checked,
                  }));
                }}
              />
              Ruhezeit beachten
            </label>

            {reminderSettings.quietHoursEnabled ? (
              <label>
                Ruhezeit
                <div className="time-range-row">
                  <input
                    type="time"
                    value={reminderSettings.quietStart}
                    onChange={(event) => {
                      const value = event.target.value;
                      setReminderSettings((current) => ({
                        ...current,
                        quietStart: value,
                      }));
                    }}
                  />
                  <span>bis</span>
                  <input
                    type="time"
                    value={reminderSettings.quietEnd}
                    onChange={(event) => {
                      const value = event.target.value;
                      setReminderSettings((current) => ({
                        ...current,
                        quietEnd: value,
                      }));
                    }}
                  />
                </div>
              </label>
            ) : null}

            <button type="submit" disabled={reminderSaving}>
              Erinnerungseinstellungen speichern
            </button>
          </form>
          <h4 className="subheading">Naechste Erinnerungsfenster</h4>
          {reminderSchedulePreview.length ? (
            <ul className="reminder-preview-list">
              {reminderSchedulePreview.slice(0, 10).map((item) => (
                <li key={`${item.scheduledAt}-${item.localTime}`}>
                  <strong>{item.weekday}</strong>
                  <span>{new Date(item.scheduledAt).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted-text">Aktuell keine geplanten Zeitpunkte.</p>
          )}
          <p className="muted-text">
            Erinnerungspunkte werden spaeter in zufaelligen Zeitpunkten innerhalb des Fensters geplant.
          </p>
        </section>

        <section className="page-panel">
          <h3>Katalogtyp</h3>
          <div className="catalog-type-row">
            {catalogTypeOptions.map((type) => (
              <button
                key={type}
                type="button"
                className={catalogTypeFilter === type ? "type-button active" : "type-button"}
                onClick={() => {
                  setCatalogTypeFilter(type);
                }}
              >
                {type}
              </button>
            ))}
          </div>
        </section>

        <section className="page-panel">
          <h3>Neuer Katalogeintrag</h3>
          <form className="auth-form" onSubmit={(event) => void handleCreateCatalogItem(event)}>
            <label>
              Key
              <input
                value={newCatalogKey}
                onChange={(event) => {
                  setNewCatalogKey(event.target.value);
                }}
                placeholder="z. B. bisoprolol"
              />
            </label>
            <label>
              Label
              <input
                value={newCatalogLabel}
                onChange={(event) => {
                  setNewCatalogLabel(event.target.value);
                }}
                placeholder="z. B. Bisoprolol"
              />
            </label>
            <label>
              Metadaten (JSON)
              <textarea
                rows={3}
                value={newCatalogMetadata}
                onChange={(event) => {
                  setNewCatalogMetadata(event.target.value);
                }}
                placeholder='{"values":[{"value":10,"unit":"mg"}]}'
              />
            </label>
            <button type="submit" disabled={submitting}>
              Eintrag anlegen
            </button>
          </form>
        </section>

        <section className="page-panel">
          <h3>Vorhandene Eintraege</h3>
          <ul className="catalog-list">
            {filteredCatalogItems.map((item) => (
              <li key={item.id} className="catalog-item-row">
                <div className="catalog-item-head">
                  <strong>{item.key}</strong>
                  <span className={item.isActive ? "status-active" : "status-inactive"}>
                    {item.isActive ? "aktiv" : "inaktiv"}
                  </span>
                </div>
                <label>
                  Label
                  <input
                    value={getCatalogLabelDraft(item)}
                    onChange={(event) => {
                      const value = event.target.value;
                      setCatalogLabelDrafts((current) => ({
                        ...current,
                        [item.id]: value,
                      }));
                    }}
                  />
                </label>
                <label>
                  Metadaten (JSON)
                  <textarea
                    rows={3}
                    value={getCatalogMetadataDraft(item)}
                    onChange={(event) => {
                      const value = event.target.value;
                      setCatalogMetadataDrafts((current) => ({
                        ...current,
                        [item.id]: value,
                      }));
                    }}
                  />
                </label>
                <div className="catalog-item-actions">
                  <button type="button" disabled={submitting} onClick={() => void handleSaveCatalogItem(item)}>
                    Speichern
                  </button>
                  {item.isActive ? (
                    <button
                      type="button"
                      className="button-secondary"
                      disabled={submitting}
                      onClick={() => void handleDeactivateCatalogItem(item.id)}
                    >
                      Deaktivieren
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="button-secondary"
                      disabled={submitting}
                      onClick={() => void handleReactivateCatalogItem(item.id)}
                    >
                      Aktivieren
                    </button>
                  )}
                </div>
              </li>
            ))}
            {!filteredCatalogItems.length ? <li>Keine Eintraege vorhanden.</li> : null}
          </ul>
        </section>
      </section>
    );
  }

  return (
    <main className="app-shell">
      <header className="top-bar">
        <div className="brand-block">
          <p className="kicker">Medi App</p>
          <h1>Health Tracker Foundation</h1>
        </div>
        <div className="top-actions">
          <p className="status-badge">{statusText}</p>
          {user ? (
            <button
              type="button"
              className="menu-button"
              onClick={() => {
                setMenuOpen((current) => !current);
              }}
            >
              Menue
            </button>
          ) : null}
        </div>
      </header>

      {!user ? (
        <section className="auth-panel">
          <h2>Login</h2>
          <form className="auth-form" onSubmit={(event) => void handleLogin(event)}>
            <label>
              Benutzername
              <input
                autoComplete="username"
                value={username}
                onChange={(event) => {
                  setUsername(event.target.value);
                }}
              />
            </label>
            <label>
              Passwort
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                }}
              />
            </label>
            <button type="submit" disabled={submitting || loading}>
              Anmelden
            </button>
            {error ? <p className="error-text">{error}</p> : null}
          </form>
        </section>
      ) : (
        <>
          {menuOpen ? (
            <>
              <button
                type="button"
                className="menu-backdrop"
                onClick={() => {
                  setMenuOpen(false);
                }}
                aria-label="Menue schliessen"
              />
              <nav className="menu-panel">
                <h2>Navigation</h2>
                <button type="button" onClick={() => openPage("capture")}>
                  Erfassung
                </button>
                <button type="button" onClick={() => openPage("analytics")}>
                  Auswertung
                </button>
                <button type="button" onClick={() => openPage("settings")}>
                  Einstellungen
                </button>
                <button type="button" className="button-secondary" onClick={() => void handleLogout()}>
                  Abmelden
                </button>
              </nav>
            </>
          ) : null}

          <section className="page-header">
            <h2>
              {currentPage === "capture"
                ? "Erfassung"
                : currentPage === "analytics"
                  ? "Auswertung"
                  : "Einstellungen"}
            </h2>
            {currentPage === "capture" ? (
              <div className="capture-switch-row">
                <button
                  type="button"
                  className={captureView === "overview" ? "tab-button active" : "tab-button"}
                  onClick={() => setCaptureView("overview")}
                >
                  Uebersicht
                </button>
                <button
                  type="button"
                  className={captureView === "reading" ? "tab-button active" : "tab-button"}
                  onClick={() => setCaptureView("reading")}
                >
                  Blutdruck
                </button>
                <button
                  type="button"
                  className={captureView === "event" ? "tab-button active" : "tab-button"}
                  onClick={() => setCaptureView("event")}
                >
                  Ereignis
                </button>
              </div>
            ) : null}
          </section>

          {currentPage === "capture" ? renderCaptureContent() : null}
          {currentPage === "analytics" ? renderAnalyticsPage() : null}
          {currentPage === "settings" ? renderSettingsPage() : null}

          {error ? <p className="error-text global-error">{error}</p> : null}
          {notice ? <p className="notice-text global-notice">{notice}</p> : null}
        </>
      )}
    </main>
  );
}

export default App;
