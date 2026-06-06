import fs from "node:fs";
import path from "node:path";
import {
  CONTEXT_CATALOG_TYPE,
  EVENT_AREA_CATALOG_TYPE,
  EVENT_ITEM_TYPE_PREFIX,
  type CatalogType,
} from "./healthRecordService.js";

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

type ValueOption = {
  value: number;
  unit: string;
};

type EventAreaItemConfig = {
  key: string;
  label: string;
  values?: ValueOption[];
};

type EventAreaConfig = {
  key?: string;
  label?: string;
  items?: EventAreaItemConfig[];
};

type ContextConfig = {
  key: string;
  label: string;
};

type CatalogConfig = {
  eventAreas?: EventAreaConfig[] | Record<string, EventAreaConfig>;
  contexts?: ContextConfig[];
  medications?: Array<{ key: string; label: string; doses?: ValueOption[] }>;
  caffeine?: Array<{ key: string; label: string; values?: ValueOption[]; defaultAmount?: number; unit?: string }>;
};

const FALLBACK_CATALOG_ITEMS: DefaultCatalogItem[] = [
  {
    type: EVENT_AREA_CATALOG_TYPE,
    key: "medikament",
    label: "Medikament",
  },
  {
    type: toEventItemType("medikament"),
    key: "ramipril",
    label: "Ramipril",
    metadata: {
      values: [
        { value: 2.5, unit: "mg" },
        { value: 5, unit: "mg" },
      ],
    },
  },
  {
    type: toEventItemType("medikament"),
    key: "metoprolol",
    label: "Metoprolol",
    metadata: {
      values: [
        { value: 25, unit: "mg" },
        { value: 50, unit: "mg" },
      ],
    },
  },
  {
    type: EVENT_AREA_CATALOG_TYPE,
    key: "koffein",
    label: "Koffein",
  },
  {
    type: toEventItemType("koffein"),
    key: "espresso",
    label: "Espresso",
    metadata: {
      values: [
        { value: 1, unit: "Tasse" },
        { value: 2, unit: "Tassen" },
      ],
    },
  },
  {
    type: toEventItemType("koffein"),
    key: "filterkaffee",
    label: "Filterkaffee",
    metadata: {
      values: [
        { value: 1, unit: "Tasse" },
        { value: 2, unit: "Tassen" },
      ],
    },
  },
  {
    type: CONTEXT_CATALOG_TYPE,
    key: "resting",
    label: "In Ruhe",
  },
  {
    type: CONTEXT_CATALOG_TYPE,
    key: "working",
    label: "Bei der Arbeit",
  },
  {
    type: CONTEXT_CATALOG_TYPE,
    key: "standing",
    label: "Stehend",
  },
  {
    type: CONTEXT_CATALOG_TYPE,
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
    type: "koffein",
    payload: { itemKey: "espresso", value: 2, unit: "Tassen" },
    notes: "Doppelter Espresso im Buero",
  },
  {
    externalRef: "sample-event-002",
    hoursAgo: 38,
    type: "medikament",
    payload: { itemKey: "ramipril", value: 5, unit: "mg" },
    notes: "Regulaere morgendliche Einnahme",
  },
  {
    externalRef: "sample-event-003",
    hoursAgo: 14,
    type: "koffein",
    payload: { itemKey: "filterkaffee", value: 1, unit: "Tasse" },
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
  const areas = parseEventAreas(config);

  for (const area of areas) {
    const areaKey = normalizeKey(area.key ?? area.label ?? "");
    const areaLabel = (area.label ?? area.key ?? "").trim();
    if (!areaKey || !areaLabel) {
      continue;
    }

    items.push({
      type: EVENT_AREA_CATALOG_TYPE,
      key: areaKey,
      label: areaLabel,
    });

    for (const areaItem of area.items ?? []) {
      const itemKey = normalizeKey(areaItem.key);
      const itemLabel = areaItem.label.trim();
      if (!itemKey || !itemLabel) {
        continue;
      }

      const values = sanitizeValueOptions(areaItem.values);
      items.push({
        type: toEventItemType(areaKey),
        key: itemKey,
        label: itemLabel,
        metadata: values.length ? { values } : undefined,
      });
    }
  }

  for (const context of config.contexts ?? []) {
    const contextKey = normalizeKey(context.key);
    const contextLabel = context.label.trim();
    if (!contextKey || !contextLabel) {
      continue;
    }
    items.push({
      type: CONTEXT_CATALOG_TYPE,
      key: contextKey,
      label: contextLabel,
    });
  }

  return items;
}

function parseEventAreas(config: CatalogConfig): EventAreaConfig[] {
  if (Array.isArray(config.eventAreas)) {
    return config.eventAreas;
  }

  if (config.eventAreas && typeof config.eventAreas === "object") {
    return Object.entries(config.eventAreas).map(([key, value]) => ({
      key,
      label: value.label ?? key,
      items: value.items ?? [],
    }));
  }

  const dynamicTopLevelAreas = Object.entries(config as Record<string, unknown>)
    .filter(([key]) => !["eventAreas", "contexts", "medications", "caffeine"].includes(key))
    .flatMap(([key, value]) => {
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        return [];
      }
      const area = value as { label?: unknown; items?: unknown };
      if (!Array.isArray(area.items)) {
        return [];
      }
      return [
        {
          key,
          label: typeof area.label === "string" ? area.label : key,
          items: area.items as EventAreaItemConfig[],
        },
      ];
    });
  if (dynamicTopLevelAreas.length) {
    return dynamicTopLevelAreas;
  }

  const legacyAreas: EventAreaConfig[] = [];
  if (config.medications?.length) {
    legacyAreas.push({
      key: "medikament",
      label: "Medikament",
      items: config.medications.map((item) => ({
        key: item.key,
        label: item.label,
        values: item.doses,
      })),
    });
  }
  if (config.caffeine?.length) {
    legacyAreas.push({
      key: "koffein",
      label: "Koffein",
      items: config.caffeine.map((item) => ({
        key: item.key,
        label: item.label,
        values:
          item.values ??
          (item.defaultAmount && item.unit
            ? [
                { value: item.defaultAmount, unit: item.unit },
                { value: item.defaultAmount * 2, unit: `${item.unit} x2` },
              ]
            : undefined),
      })),
    });
  }

  return legacyAreas;
}

function sanitizeValueOptions(values: ValueOption[] | undefined): ValueOption[] {
  if (!values) {
    return [];
  }

  return values
    .map((entry) => {
      if (!entry || typeof entry !== "object") {
        return null;
      }
      if (!Number.isFinite(entry.value) || entry.value <= 0) {
        return null;
      }
      const unit = entry.unit?.trim();
      if (!unit) {
        return null;
      }
      return {
        value: Number(entry.value),
        unit,
      };
    })
    .filter((entry): entry is ValueOption => entry !== null);
}

function normalizeKey(value: string): string {
  const normalized = value
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
  return normalized;
}

function toEventItemType(areaKey: string): string {
  return `${EVENT_ITEM_TYPE_PREFIX}${normalizeKey(areaKey)}`;
}

export function hoursAgo(baseDate: Date, hours: number): Date {
  return new Date(baseDate.getTime() - hours * 60 * 60 * 1000);
}
