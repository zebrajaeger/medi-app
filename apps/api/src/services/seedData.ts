import type { CatalogType } from "../repositories/catalogRepository.js";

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

export const DEFAULT_CATALOG_ITEMS: DefaultCatalogItem[] = [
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
    metadata: { defaultAmount: 1, unit: "shot", caffeineMg: 63 },
  },
  {
    type: "CAFFEINE",
    key: "coffee-cup",
    label: "Tasse Kaffee",
    metadata: { defaultAmount: 1, unit: "cup", caffeineMg: 95 },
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
    notes: "Doppelter Espresso im Büro",
  },
  {
    externalRef: "sample-event-002",
    hoursAgo: 38,
    type: "medication-intake",
    payload: { medication: "ramipril", dose: 5, unit: "mg" },
    notes: "Reguläre morgendliche Einnahme",
  },
  {
    externalRef: "sample-event-003",
    hoursAgo: 14,
    type: "caffeine-intake",
    payload: { caffeineType: "coffee-cup", amount: 1, unit: "cup" },
    notes: "Nachmittagstasse Kaffee",
  },
];

export function hoursAgo(baseDate: Date, hours: number): Date {
  return new Date(baseDate.getTime() - hours * 60 * 60 * 1000);
}

