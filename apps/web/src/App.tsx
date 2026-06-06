import { FormEvent, useEffect, useMemo, useState } from "react";

type AuthUser = {
  id: string;
  username: string;
};

type CatalogType = "MEDICATION" | "CAFFEINE" | "EVENT_TYPE" | "CONTEXT";
type PageKey = "capture" | "analytics" | "settings";
type CaptureView = "overview" | "reading" | "medication" | "caffeine";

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

type MedicationDoseOption = {
  value: number;
  unit: string;
};

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3001";
const CATALOG_TYPES: CatalogType[] = ["MEDICATION", "CAFFEINE", "EVENT_TYPE", "CONTEXT"];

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

function getMedicationDoseOptions(metadata: Record<string, unknown> | null): MedicationDoseOption[] {
  if (!metadata || typeof metadata !== "object") {
    return [];
  }
  const doses = (metadata as { doses?: unknown }).doses;
  if (!Array.isArray(doses)) {
    return [];
  }

  return doses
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
    .filter((item): item is MedicationDoseOption => item !== null);
}

function getCaffeineDefaults(
  metadata: Record<string, unknown> | null,
): {
  amount: number;
  unit: string;
} | null {
  if (!metadata || typeof metadata !== "object") {
    return null;
  }

  const amount = (metadata as { defaultAmount?: unknown }).defaultAmount;
  const unit = (metadata as { unit?: unknown }).unit;
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
    return null;
  }
  if (typeof unit !== "string" || unit.trim().length === 0) {
    return null;
  }
  return { amount, unit: unit.trim() };
}

function getCaffeineAmountOptions(metadata: Record<string, unknown> | null): number[] {
  if (!metadata || typeof metadata !== "object") {
    return [];
  }

  const rawAmounts = (metadata as { amounts?: unknown }).amounts;
  const configured = Array.isArray(rawAmounts)
    ? rawAmounts
        .filter((item): item is number => typeof item === "number" && Number.isFinite(item) && item > 0)
        .map((item) => Number(item.toFixed(3)))
    : [];

  const defaultAmount = (metadata as { defaultAmount?: unknown }).defaultAmount;
  const fallback =
    typeof defaultAmount === "number" && Number.isFinite(defaultAmount) && defaultAmount > 0
      ? [defaultAmount, defaultAmount * 2, defaultAmount * 3].map((value) => Number(value.toFixed(3)))
      : [];

  const source = configured.length ? configured : fallback;
  return Array.from(new Set(source));
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const total = values.reduce((sum, value) => sum + value, 0);
  return total / values.length;
}

function sanitizeShortNumericInput(value: string): string {
  return value.replace(/\D/g, "").slice(0, 3);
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

function App(): JSX.Element {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [username, setUsername] = useState("owner");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState<PageKey>("capture");
  const [captureView, setCaptureView] = useState<CaptureView>("overview");
  const [readings, setReadings] = useState<ReadingItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);
  const [readingSystolic, setReadingSystolic] = useState("130");
  const [readingDiastolic, setReadingDiastolic] = useState("85");
  const [readingPulse, setReadingPulse] = useState("72");
  const [readingMeasuredAt, setReadingMeasuredAt] = useState(getLocalNowDateTimeValue());
  const [readingContextKeys, setReadingContextKeys] = useState<string[]>([]);
  const [readingNotes, setReadingNotes] = useState("");
  const [medicationKey, setMedicationKey] = useState("");
  const [medicationDose, setMedicationDose] = useState("5");
  const [medicationUnit, setMedicationUnit] = useState("mg");
  const [medicationOccurredAt, setMedicationOccurredAt] = useState(getLocalNowDateTimeValue());
  const [caffeineKey, setCaffeineKey] = useState("");
  const [caffeineAmount, setCaffeineAmount] = useState("1");
  const [caffeineUnit, setCaffeineUnit] = useState("serving");
  const [caffeineOccurredAt, setCaffeineOccurredAt] = useState(getLocalNowDateTimeValue());
  const [catalogTypeFilter, setCatalogTypeFilter] = useState<CatalogType>("MEDICATION");
  const [catalogLabelDrafts, setCatalogLabelDrafts] = useState<Record<string, string>>({});
  const [catalogMetadataDrafts, setCatalogMetadataDrafts] = useState<Record<string, string>>({});
  const [newCatalogKey, setNewCatalogKey] = useState("");
  const [newCatalogLabel, setNewCatalogLabel] = useState("");
  const [newCatalogMetadata, setNewCatalogMetadata] = useState("");

  const activeCatalogItems = useMemo(
    () => catalogItems.filter((item) => item.isActive),
    [catalogItems],
  );
  const medications = useMemo(
    () => activeCatalogItems.filter((item) => item.type === "MEDICATION"),
    [activeCatalogItems],
  );
  const caffeineOptions = useMemo(
    () => activeCatalogItems.filter((item) => item.type === "CAFFEINE"),
    [activeCatalogItems],
  );
  const eventTypes = useMemo(
    () => activeCatalogItems.filter((item) => item.type === "EVENT_TYPE"),
    [activeCatalogItems],
  );
  const contextOptions = useMemo(
    () => activeCatalogItems.filter((item) => item.type === "CONTEXT"),
    [activeCatalogItems],
  );
  const selectedMedication = useMemo(
    () => medications.find((item) => item.key === medicationKey) ?? null,
    [medicationKey, medications],
  );
  const medicationDoseOptions = useMemo(
    () => getMedicationDoseOptions(selectedMedication?.metadata ?? null),
    [selectedMedication],
  );
  const selectedCaffeine = useMemo(
    () => caffeineOptions.find((item) => item.key === caffeineKey) ?? null,
    [caffeineKey, caffeineOptions],
  );
  const caffeineAmountOptions = useMemo(
    () => getCaffeineAmountOptions(selectedCaffeine?.metadata ?? null),
    [selectedCaffeine],
  );
  const medicationEventTypeKey = useMemo(() => {
    if (eventTypes.some((item) => item.key === "medication-intake")) {
      return "medication-intake";
    }
    return eventTypes[0]?.key ?? "medication-intake";
  }, [eventTypes]);
  const caffeineEventTypeKey = useMemo(() => {
    if (eventTypes.some((item) => item.key === "caffeine-intake")) {
      return "caffeine-intake";
    }
    return eventTypes[0]?.key ?? "caffeine-intake";
  }, [eventTypes]);
  const filteredCatalogItems = useMemo(() => {
    return catalogItems
      .filter((item) => item.type === catalogTypeFilter)
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [catalogItems, catalogTypeFilter]);

  const readingStats = useMemo(() => {
    if (readings.length === 0) {
      return null;
    }

    const systolicValues = readings.map((item) => item.systolic);
    const diastolicValues = readings.map((item) => item.diastolic);
    const pulseValues = readings.map((item) => item.pulse);

    return {
      count: readings.length,
      avgSystolic: average(systolicValues),
      avgDiastolic: average(diastolicValues),
      avgPulse: average(pulseValues),
      maxSystolic: Math.max(...systolicValues),
      minSystolic: Math.min(...systolicValues),
    };
  }, [readings]);

  const analyticsHighlights = useMemo(() => {
    const caffeineEvents = events.filter((item) => item.type === "caffeine-intake").length;
    const medicationEvents = events.filter((item) => item.type === "medication-intake").length;
    const highReadings = readings.filter((item) => item.systolic >= 140 || item.diastolic >= 90).length;
    return { caffeineEvents, medicationEvents, highReadings };
  }, [events, readings]);

  const statusText = useMemo(() => {
    if (loading) {
      return "Authentifizierung wird geprueft...";
    }
    if (user) {
      return `Angemeldet als ${user.username}`;
    }
    return "Nicht angemeldet";
  }, [loading, user]);

  function getCatalogLabelDraft(item: CatalogItem): string {
    return catalogLabelDrafts[item.id] ?? item.label;
  }

  function getCatalogMetadataDraft(item: CatalogItem): string {
    return catalogMetadataDrafts[item.id] ?? metadataToJsonText(item.metadata);
  }

  async function loadHealthData(): Promise<void> {
    if (!user) {
      return;
    }

    const [readingResponse, eventResponse, catalogResponse] = await Promise.all([
      fetch(`${API_BASE_URL}/api/health/readings`, {
        credentials: "include",
      }),
      fetch(`${API_BASE_URL}/api/health/events`, {
        credentials: "include",
      }),
      fetch(`${API_BASE_URL}/api/catalog/items?includeInactive=true`, {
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
      return;
    }
    void loadHealthData();
  }, [user]);

  useEffect(() => {
    if (!medications.length) {
      return;
    }
    if (!medications.some((item) => item.key === medicationKey)) {
      setMedicationKey(medications[0]!.key);
    }
  }, [medications, medicationKey]);

  useEffect(() => {
    if (!caffeineOptions.length) {
      return;
    }
    if (!caffeineOptions.some((item) => item.key === caffeineKey)) {
      const fallback = caffeineOptions[0]!;
      setCaffeineKey(fallback.key);
      const defaults = getCaffeineDefaults(fallback.metadata ?? null);
      if (defaults) {
        setCaffeineAmount(defaults.amount.toString());
        setCaffeineUnit(defaults.unit);
      }
    }
  }, [caffeineOptions, caffeineKey]);

  useEffect(() => {
    const defaults = getCaffeineDefaults(selectedCaffeine?.metadata ?? null);
    if (!defaults) {
      return;
    }

    if (caffeineUnit.trim().toLowerCase() !== defaults.unit.trim().toLowerCase()) {
      setCaffeineUnit(defaults.unit);
    }

    if (!caffeineAmountOptions.length) {
      return;
    }

    const currentAmount = Number(caffeineAmount);
    const isCurrentAmountValid = Number.isFinite(currentAmount)
      ? caffeineAmountOptions.some((option) => option === currentAmount)
      : false;
    if (!isCurrentAmountValid) {
      setCaffeineAmount(caffeineAmountOptions[0]!.toString());
    }
  }, [selectedCaffeine, caffeineAmountOptions, caffeineAmount, caffeineUnit]);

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

  useEffect(() => {
    if (!medicationDoseOptions.length) {
      return;
    }
    const isCurrentDoseValid = medicationDoseOptions.some(
      (option) => option.value.toString() === medicationDose && option.unit === medicationUnit,
    );
    if (!isCurrentDoseValid) {
      setMedicationDose(medicationDoseOptions[0]!.value.toString());
      setMedicationUnit(medicationDoseOptions[0]!.unit);
    }
  }, [medicationDoseOptions, medicationDose, medicationUnit]);

  function openPage(page: PageKey): void {
    setCurrentPage(page);
    setMenuOpen(false);
  }

  function handleMedicationSelection(nextKey: string): void {
    setMedicationKey(nextKey);
    const selected = medications.find((item) => item.key === nextKey);
    const doses = getMedicationDoseOptions(selected?.metadata ?? null);
    if (doses.length > 0) {
      setMedicationDose(doses[0]!.value.toString());
      setMedicationUnit(doses[0]!.unit);
    }
  }

  function handleCaffeineSelection(nextKey: string): void {
    setCaffeineKey(nextKey);
    const selected = caffeineOptions.find((item) => item.key === nextKey);
    const defaults = getCaffeineDefaults(selected?.metadata ?? null);
    if (defaults) {
      setCaffeineAmount(defaults.amount.toString());
      setCaffeineUnit(defaults.unit);
    }
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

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
    try {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
      setUser(null);
      setReadings([]);
      setEvents([]);
      setCatalogItems([]);
      setCurrentPage("capture");
      setCaptureView("overview");
      setMenuOpen(false);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateReading(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/health/readings`, {
        method: "POST",
        credentials: "include",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          systolic: Number(readingSystolic),
          diastolic: Number(readingDiastolic),
          pulse: Number(readingPulse),
          measuredAt: toIsoDateTimeValue(readingMeasuredAt),
          contexts: readingContextKeys,
          notes: readingNotes || undefined,
          source: "MANUAL",
        }),
      });

      if (!response.ok) {
        setError("Messwert konnte nicht gespeichert werden.");
        return;
      }

      setReadingNotes("");
      setCaptureView("overview");
      await loadHealthData();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateMedicationEvent(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/health/events`, {
        method: "POST",
        credentials: "include",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          type: medicationEventTypeKey,
          occurredAt: toIsoDateTimeValue(medicationOccurredAt),
          payload: {
            medication: medicationKey,
            dose: Number(medicationDose),
            unit: medicationUnit,
          },
          notes: "Einnahme ueber App erfasst",
        }),
      });

      if (!response.ok) {
        setError("Medikamentenereignis konnte nicht gespeichert werden.");
        return;
      }

      setCaptureView("overview");
      await loadHealthData();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateCaffeineEvent(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/health/events`, {
        method: "POST",
        credentials: "include",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          type: caffeineEventTypeKey,
          occurredAt: toIsoDateTimeValue(caffeineOccurredAt),
          payload: {
            caffeineType: caffeineKey,
            amount: Number(caffeineAmount),
            unit: caffeineUnit,
          },
          notes: "Koffeinereignis ueber App erfasst",
        }),
      });

      if (!response.ok) {
        setError("Koffeinereignis konnte nicht gespeichert werden.");
        return;
      }

      setCaptureView("overview");
      await loadHealthData();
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
          <form className="auth-form" onSubmit={(event) => void handleCreateReading(event)}>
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
            <button type="submit" disabled={submitting}>
              Messwert speichern
            </button>
          </form>
        </section>
      );
    }

    if (captureView === "medication") {
      return (
        <section className="page-panel">
          <div className="panel-head">
            <h3>Medikament erfassen</h3>
            <button type="button" className="inline-link-button" onClick={() => setCaptureView("overview")}>
              Zur Uebersicht
            </button>
          </div>
          <form className="auth-form" onSubmit={(event) => void handleCreateMedicationEvent(event)}>
            <label>
              Zeitpunkt
              <div className="datetime-input-row">
                <input
                  type="datetime-local"
                  value={medicationOccurredAt}
                  onChange={(value) => {
                    setMedicationOccurredAt(value.target.value);
                  }}
                />
                <button
                  type="button"
                  className="button-secondary datetime-now-button"
                  onClick={() => {
                    setMedicationOccurredAt(getLocalNowDateTimeValue());
                  }}
                >
                  Jetzt
                </button>
              </div>
            </label>
            <fieldset className="form-chip-fieldset">
              <legend>Medikament</legend>
              <div className="chip-grid medication-chip-grid">
                {medications.map((item) => {
                  const isActive = item.key === medicationKey;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={isActive ? "choice-chip active" : "choice-chip"}
                      aria-pressed={isActive}
                      onClick={() => {
                        handleMedicationSelection(item.key);
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
              {!medications.length ? <p className="muted-text">Keine Medikamente aktiv.</p> : null}
            </fieldset>
            {medicationDoseOptions.length > 0 ? (
              <fieldset className="form-chip-fieldset">
                <legend>Dosis</legend>
                <div className="chip-grid dose-chip-grid">
                  {medicationDoseOptions.map((option) => {
                    const isActive =
                      option.value.toString() === medicationDose &&
                      option.unit.trim().toLowerCase() === medicationUnit.trim().toLowerCase();
                    return (
                      <button
                        key={`${option.value}-${option.unit}`}
                        type="button"
                        className={isActive ? "choice-chip active" : "choice-chip"}
                        aria-pressed={isActive}
                        onClick={() => {
                          setMedicationDose(option.value.toString());
                          setMedicationUnit(option.unit);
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
                  Dosis
                  <input
                    inputMode="numeric"
                    value={medicationDose}
                    onChange={(event) => {
                      setMedicationDose(event.target.value);
                    }}
                  />
                </label>
                <label>
                  Einheit
                  <input
                    value={medicationUnit}
                    onChange={(event) => {
                      setMedicationUnit(event.target.value);
                    }}
                  />
                </label>
              </>
            )}
            <button type="submit" disabled={submitting || !medications.length}>
              Medikament speichern
            </button>
          </form>
        </section>
      );
    }

    if (captureView === "caffeine") {
      return (
        <section className="page-panel">
          <div className="panel-head">
            <h3>Koffein erfassen</h3>
            <button type="button" className="inline-link-button" onClick={() => setCaptureView("overview")}>
              Zur Uebersicht
            </button>
          </div>
          <form className="auth-form" onSubmit={(event) => void handleCreateCaffeineEvent(event)}>
            <label>
              Zeitpunkt
              <div className="datetime-input-row">
                <input
                  type="datetime-local"
                  value={caffeineOccurredAt}
                  onChange={(value) => {
                    setCaffeineOccurredAt(value.target.value);
                  }}
                />
                <button
                  type="button"
                  className="button-secondary datetime-now-button"
                  onClick={() => {
                    setCaffeineOccurredAt(getLocalNowDateTimeValue());
                  }}
                >
                  Jetzt
                </button>
              </div>
            </label>
            <fieldset className="form-chip-fieldset">
              <legend>Koffeinart</legend>
              <div className="chip-grid medication-chip-grid">
                {caffeineOptions.map((item) => {
                  const isActive = item.key === caffeineKey;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={isActive ? "choice-chip active" : "choice-chip"}
                      aria-pressed={isActive}
                      onClick={() => {
                        handleCaffeineSelection(item.key);
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
              {!caffeineOptions.length ? <p className="muted-text">Keine Koffeinarten aktiv.</p> : null}
            </fieldset>
            {caffeineAmountOptions.length > 0 ? (
              <fieldset className="form-chip-fieldset">
                <legend>Menge</legend>
                <div className="chip-grid dose-chip-grid">
                  {caffeineAmountOptions.map((option) => {
                    const isActive = Number(caffeineAmount) === option;
                    return (
                      <button
                        key={`${option}`}
                        type="button"
                        className={isActive ? "choice-chip active" : "choice-chip"}
                        aria-pressed={isActive}
                        onClick={() => {
                          setCaffeineAmount(option.toString());
                        }}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ) : (
              <label>
                Menge
                <input
                  inputMode="numeric"
                  value={caffeineAmount}
                  onChange={(value) => {
                    setCaffeineAmount(value.target.value.replace(/[^0-9.]/g, ""));
                  }}
                />
              </label>
            )}
            <button type="submit" disabled={submitting || !caffeineOptions.length}>
              Koffein speichern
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
          <button type="button" className="action-tile" onClick={() => setCaptureView("medication")}>
            <strong>Medikament</strong>
            <span>Typ und dosis aus katalog</span>
          </button>
          <button type="button" className="action-tile" onClick={() => setCaptureView("caffeine")}>
            <strong>Koffein</strong>
            <span>Espresso, tasse und menge erfassen</span>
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
    return (
      <section className="analytics-layout">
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
                <dt>Medikament Events</dt>
                <dd>{analyticsHighlights.medicationEvents}</dd>
              </div>
              <div>
                <dt>Koffein Events</dt>
                <dd>{analyticsHighlights.caffeineEvents}</dd>
              </div>
              <div>
                <dt>Erhoehte Werte</dt>
                <dd>{analyticsHighlights.highReadings}</dd>
              </div>
            </dl>
            <p className="muted-text">
              Diese Seite zeigt aktuell eine schnelle Uebersicht. Detaillierte Zeitraumfilter und Charts folgen im
              naechsten Implementierungsschritt.
            </p>
          </section>
        </div>
      </section>
    );
  }

  function renderSettingsPage(): JSX.Element {
    return (
      <section className="settings-layout">
        <section className="page-panel">
          <h3>Katalogtyp</h3>
          <div className="catalog-type-row">
            {CATALOG_TYPES.map((type) => (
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
                placeholder='{"doses":[{"value":2.5,"unit":"mg"}]}'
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
                  className={captureView === "medication" ? "tab-button active" : "tab-button"}
                  onClick={() => setCaptureView("medication")}
                >
                  Medikament
                </button>
                <button
                  type="button"
                  className={captureView === "caffeine" ? "tab-button active" : "tab-button"}
                  onClick={() => setCaptureView("caffeine")}
                >
                  Koffein
                </button>
              </div>
            ) : null}
          </section>

          {currentPage === "capture" ? renderCaptureContent() : null}
          {currentPage === "analytics" ? renderAnalyticsPage() : null}
          {currentPage === "settings" ? renderSettingsPage() : null}

          {error ? <p className="error-text global-error">{error}</p> : null}
        </>
      )}
    </main>
  );
}

export default App;
