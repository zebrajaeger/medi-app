import { FormEvent, useEffect, useMemo, useState } from "react";

type AuthUser = {
  id: string;
  username: string;
};

type CatalogType = "MEDICATION" | "CAFFEINE" | "EVENT_TYPE" | "CONTEXT";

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
      return {
        value,
        unit: unit.trim(),
      };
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
  return {
    amount,
    unit: unit.trim(),
  };
}

function App(): JSX.Element {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [username, setUsername] = useState("owner");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [readings, setReadings] = useState<ReadingItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);
  const [readingSystolic, setReadingSystolic] = useState("130");
  const [readingDiastolic, setReadingDiastolic] = useState("85");
  const [readingPulse, setReadingPulse] = useState("72");
  const [readingMeasuredAt, setReadingMeasuredAt] = useState(
    new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16),
  );
  const [readingContextKeys, setReadingContextKeys] = useState<string[]>([]);
  const [readingNotes, setReadingNotes] = useState("");
  const [medicationKey, setMedicationKey] = useState("");
  const [medicationDose, setMedicationDose] = useState("5");
  const [medicationUnit, setMedicationUnit] = useState("mg");
  const [caffeineKey, setCaffeineKey] = useState("");
  const [caffeineAmount, setCaffeineAmount] = useState("1");
  const [caffeineUnit, setCaffeineUnit] = useState("serving");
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
      setCaffeineKey(caffeineOptions[0]!.key);
    }
  }, [caffeineOptions, caffeineKey]);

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
        body: JSON.stringify({
          username,
          password,
        }),
      });

      if (!response.ok) {
        const apiMessage = await readApiErrorMessage(response);
        setError(apiMessage ?? "Login fehlgeschlagen. Bitte Zugangsdaten pruefen.");
        return;
      }

      const payload = (await response.json()) as { user: AuthUser };
      setUser(payload.user);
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
          measuredAt: new Date(readingMeasuredAt).toISOString(),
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
          occurredAt: new Date().toISOString(),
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
          occurredAt: new Date().toISOString(),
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

  return (
    <main className="app-shell">
      <header className="header-row">
        <div>
          <p className="kicker">Medi App</p>
          <h1>Health Tracker Foundation</h1>
        </div>
        <p className="status-badge">{statusText}</p>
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
          <section className="entry-grid">
            <article className="card">
              <h2>Blutdruck erfassen</h2>
              <form className="auth-form" onSubmit={(event) => void handleCreateReading(event)}>
                <label>
                  Systolisch
                  <input
                    inputMode="numeric"
                    value={readingSystolic}
                    onChange={(value) => {
                      setReadingSystolic(value.target.value);
                    }}
                  />
                </label>
                <label>
                  Diastolisch
                  <input
                    inputMode="numeric"
                    value={readingDiastolic}
                    onChange={(value) => {
                      setReadingDiastolic(value.target.value);
                    }}
                  />
                </label>
                <label>
                  Puls
                  <input
                    inputMode="numeric"
                    value={readingPulse}
                    onChange={(value) => {
                      setReadingPulse(value.target.value);
                    }}
                  />
                </label>
                <label>
                  Zeitpunkt
                  <input
                    type="datetime-local"
                    value={readingMeasuredAt}
                    onChange={(value) => {
                      setReadingMeasuredAt(value.target.value);
                    }}
                  />
                </label>
                <fieldset className="context-fieldset">
                  <legend>Kontexte</legend>
                  {contextOptions.map((option) => (
                    <label className="checkbox-row" key={option.id}>
                      <input
                        type="checkbox"
                        checked={readingContextKeys.includes(option.key)}
                        onChange={(event) => {
                          setReadingContextKeys((current) => {
                            if (event.target.checked) {
                              return current.includes(option.key) ? current : [...current, option.key];
                            }
                            return current.filter((entry) => entry !== option.key);
                          });
                        }}
                      />
                      <span>{option.label}</span>
                    </label>
                  ))}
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
            </article>

            <article className="card">
              <h2>Medikament</h2>
              <form className="auth-form" onSubmit={(event) => void handleCreateMedicationEvent(event)}>
                <label>
                  Medikament
                  <select
                    value={medicationKey}
                    onChange={(event) => {
                      const nextKey = event.target.value;
                      setMedicationKey(nextKey);
                      const selected = medications.find((item) => item.key === nextKey);
                      const doses = getMedicationDoseOptions(selected?.metadata ?? null);
                      if (doses.length > 0) {
                        setMedicationDose(doses[0]!.value.toString());
                        setMedicationUnit(doses[0]!.unit);
                      }
                    }}
                  >
                    {medications.map((item) => (
                      <option key={item.id} value={item.key}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
                {medicationDoseOptions.length > 0 ? (
                  <label>
                    Dosis
                    <select
                      value={`${medicationDose}|${medicationUnit}`}
                      onChange={(event) => {
                        const [dose, unit] = event.target.value.split("|");
                        setMedicationDose(dose ?? "");
                        setMedicationUnit(unit ?? "mg");
                      }}
                    >
                      {medicationDoseOptions.map((option) => (
                        <option key={`${option.value}-${option.unit}`} value={`${option.value}|${option.unit}`}>
                          {option.value} {option.unit}
                        </option>
                      ))}
                    </select>
                  </label>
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
            </article>

            <article className="card">
              <h2>Koffein</h2>
              <form className="auth-form" onSubmit={(event) => void handleCreateCaffeineEvent(event)}>
                <label>
                  Art
                  <select
                    value={caffeineKey}
                    onChange={(event) => {
                      const nextKey = event.target.value;
                      setCaffeineKey(nextKey);
                      const selected = caffeineOptions.find((item) => item.key === nextKey);
                      const defaults = getCaffeineDefaults(selected?.metadata ?? null);
                      if (defaults) {
                        setCaffeineAmount(defaults.amount.toString());
                        setCaffeineUnit(defaults.unit);
                      }
                    }}
                  >
                    {caffeineOptions.map((item) => (
                      <option key={item.id} value={item.key}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Menge
                  <input
                    inputMode="numeric"
                    value={caffeineAmount}
                    onChange={(value) => {
                      setCaffeineAmount(value.target.value);
                    }}
                  />
                </label>
                <label>
                  Einheit
                  <input
                    value={caffeineUnit}
                    onChange={(event) => {
                      setCaffeineUnit(event.target.value);
                    }}
                  />
                </label>
                <button type="submit" disabled={submitting || !caffeineOptions.length}>
                  Koffein speichern
                </button>
              </form>
            </article>
          </section>

          <section className="card-grid">
            <article className="card">
              <h2>Letzte Messwerte</h2>
              <ul className="data-list">
                {readings.slice(0, 5).map((item) => (
                  <li key={item.id}>
                    {new Date(item.measuredAt).toLocaleString()} - {item.systolic}/{item.diastolic} - P {item.pulse}
                  </li>
                ))}
                {!readings.length ? <li>Noch keine Messwerte.</li> : null}
              </ul>
            </article>
            <article className="card">
              <h2>Letzte Ereignisse</h2>
              <ul className="data-list">
                {events.slice(0, 5).map((item) => (
                  <li key={item.id}>
                    {new Date(item.occurredAt).toLocaleString()} - {item.type}
                  </li>
                ))}
                {!events.length ? <li>Noch keine Ereignisse.</li> : null}
              </ul>
            </article>
            <article className="card">
              <h2>Auth Foundation</h2>
              <p>Session-cookie login/logout plus geschuetzte API-Bereiche sind aktiv.</p>
            </article>
          </section>

          <section className="card settings-card">
            <h2>Kataloge verwalten</h2>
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

            <form className="catalog-create-form" onSubmit={(event) => void handleCreateCatalogItem(event)}>
              <h3>Neuer Eintrag</h3>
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

            <ul className="catalog-list">
              {filteredCatalogItems.map((item) => (
                <li key={item.id}>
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

          {error ? <p className="error-text global-error">{error}</p> : null}

          <div className="action-row">
            <button type="button" onClick={() => void handleLogout()} disabled={submitting}>
              Abmelden
            </button>
          </div>
        </>
      )}
    </main>
  );
}

export default App;
