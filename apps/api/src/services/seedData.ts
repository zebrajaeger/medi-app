import fs from "node:fs";
import path from "node:path";
import type { CatalogType } from "./healthRecordService.js";

export interface DefaultCatalogItem {
  type: CatalogType;
  key: string;
  label: string;
  metadata?: Record<string, unknown>;
}

export interface SampleReadingTemplate {
  externalRef: string;
  hoursAgo: number;
  systolic: number;
  diastolic: number;
  pulse: number;
  contexts: string[];
  notes: string;
}

export interface SampleEventTemplate {
  externalRef: string;
  hoursAgo: number;
  type: string;
  payload: Record<string, unknown>;
  notes: string;
}

type CatalogConfig = {
  medications?: Array<{ key: string; label: string; doses?: Array<{ value: number; unit: string }> }>;
  caffeine?: Array<{
    key: string;
    label: string;
    defaultAmount?: number;
    amounts?: number[];
    unit?: string;
    caffeineMg?: number;
  }>;
  eventTypes?: Array<{ key: string; label: string }>;
  contexts?: Array<{ key: string; label: string }>;
};

const FALLBACK_CATALOG_ITEMS: DefaultCatalogItem[] = [
  {
    type: "MEDICATION",
    key: "ramipril",
    label: "Ramipril",
    metadata: { doses: [{ value: 2.5, unit: "mg" }, { value: 5, unit: "mg" }] },
  },
  {
    type: "MEDICATION",
    key: "metoprolol",
    label: "Metoprolol",
    metadata: { doses: [{ value: 25, unit: "mg" }, { value: 50, unit: "mg" }] },
  },
  {
    type: "CAFFEINE",
    key: "espresso",
    label: "Espresso",
    metadata: { defaultAmount: 1, amounts: [1, 2, 3], unit: "shot", caffeineMg: 63 },
  },
  {
    type: "CAFFEINE",
    key: "coffee-cup",
    label: "Tasse Kaffee",
    metadata: { defaultAmount: 1, amounts: [1, 2, 3], unit: "cup", caffeineMg: 95 },
  },
  {
    type: "EVENT_TYPE",
    key: "medication-intake",
    label: "Medikament eingenommen",
  },
  {
    type: "EVENT_TYPE",
    key: "caffeine-intake",
    label: "Koffein eingenommen",
  },
  {
    type: "CONTEXT",
    key: "resting",
    label: "In Ruhe",
  },
  {
    type: "CONTEXT",
    key: "working",
    label: "Bei der Arbeit",
  },
  {
    type: "CONTEXT",
    key: "standing",
    label: "Stehend",
  },
  {
    type: "CONTEXT",
    key: "sitting",
    label: "Sitzend",
  },
];

export const SAMPLE_READING_TEMPLATES: SampleReadingTemplate[] = [
  {
    externalRef: "sample-reading-001",
    hoursAgo: 72,
    systolic: 132,
    diastolic: 84,
    pulse: 76,
    contexts: ["resting", "sitting"],
    notes: "Morgens vor dem Kaffee",
  },
  {
    externalRef: "sample-reading-002",
    hoursAgo: 60,
    systolic: 146,
    diastolic: 91,
    pulse: 82,
    contexts: ["working", "standing"],
    notes: "Nach stressigem Meeting",
  },
  {
    externalRef: "sample-reading-003",
    hoursAgo: 36,
    systolic: 128,
    diastolic: 80,
    pulse: 70,
    contexts: ["resting", "sitting"],
    notes: "Nach Medikamenteneinnahme",
  },
  {
    externalRef: "sample-reading-004",
    hoursAgo: 12,
    systolic: 150,
    diastolic: 94,
    pulse: 88,
    contexts: ["working", "standing"],
    notes: "Direkt nach doppeltem Espresso",
  },
];

export const SAMPLE_EVENT_TEMPLATES: SampleEventTemplate[] = [
  {
    externalRef: "sample-event-001",
    hoursAgo: 61,
    type: "caffeine-intake",
    payload: { caffeineType: "espresso", amount: 2, unit: "shot" },
    notes: "Doppelter Espresso im Buero",
  },
  {
    externalRef: "sample-event-002",
    hoursAgo: 38,
    type: "medication-intake",
    payload: { medication: "ramipril", dose: 5, unit: "mg" },
    notes: "Regulaere morgendliche Einnahme",
  },
  {
    externalRef: "sample-event-003",
    hoursAgo: 14,
    type: "caffeine-intake",
    payload: { caffeineType: "coffee-cup", amount: 1, unit: "cup" },
    notes: "Nachmittagstasse Kaffee",
  },
];

export function getDefaultCatalogItems(configPath?: string): DefaultCatalogItem[] {
  const resolvedPath = resolveCatalogConfigPath(configPath);
  if (!resolvedPath || !fs.existsSync(resolvedPath)) {
    return FALLBACK_CATALOG_ITEMS;
  }

  try {
    const fileContent = fs.readFileSync(resolvedPath, "utf8");
    const parsed = JSON.parse(fileContent) as CatalogConfig;
    const converted = convertCatalogConfig(parsed);
    return converted.length > 0 ? converted : FALLBACK_CATALOG_ITEMS;
  } catch {
    return FALLBACK_CATALOG_ITEMS;
  }
}

function resolveCatalogConfigPath(configPath?: string): string | null {
  const providedPath = configPath ?? process.env.CATALOG_CONFIG_PATH;
  if (providedPath) {
    return path.resolve(process.cwd(), providedPath);
  }

  const candidates = [
    path.resolve(process.cwd(), "config/catalog.defaults.json"),
    path.resolve(process.cwd(), "../config/catalog.defaults.json"),
    path.resolve(process.cwd(), "../../config/catalog.defaults.json"),
  ];

  const existing = candidates.find((candidate) => fs.existsSync(candidate));
  return existing ?? candidates[0] ?? null;
}

function convertCatalogConfig(config: CatalogConfig): DefaultCatalogItem[] {
  const items: DefaultCatalogItem[] = [];

  for (const medication of config.medications ?? []) {
    items.push({
      type: "MEDICATION",
      key: medication.key,
      label: medication.label,
      metadata: medication.doses ? { doses: medication.doses } : undefined,
    });
  }

  for (const caffeine of config.caffeine ?? []) {
    const amounts = Array.isArray(caffeine.amounts)
      ? caffeine.amounts.filter((value) => Number.isFinite(value) && value > 0)
      : [];
    items.push({
      type: "CAFFEINE",
      key: caffeine.key,
      label: caffeine.label,
      metadata:
        caffeine.defaultAmount || caffeine.unit || caffeine.caffeineMg || amounts.length
          ? {
              defaultAmount: caffeine.defaultAmount,
              amounts: amounts.length ? amounts : undefined,
              unit: caffeine.unit,
              caffeineMg: caffeine.caffeineMg,
            }
          : undefined,
    });
  }

  for (const eventType of config.eventTypes ?? []) {
    items.push({
      type: "EVENT_TYPE",
      key: eventType.key,
      label: eventType.label,
    });
  }

  for (const context of config.contexts ?? []) {
    items.push({
      type: "CONTEXT",
      key: context.key,
      label: context.label,
    });
  }

  return items.filter((item) => item.key.trim().length > 0 && item.label.trim().length > 0);
}

export function hoursAgo(baseDate: Date, hours: number): Date {
  return new Date(baseDate.getTime() - hours * 60 * 60 * 1000);
}
