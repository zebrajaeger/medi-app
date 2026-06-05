import { FormEvent, useEffect, useMemo, useState } from "react";

type AuthUser = {
  id: string;
  username: string;
};

type CatalogItem = {
  id: string;
  type: "MEDICATION" | "CAFFEINE" | "EVENT_TYPE" | "CONTEXT";
  key: string;
  label: string;
  metadata: Record<string, unknown> | null;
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

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3001";

const DEFAULT_MEDICATIONS = ["Ramipril", "Metoprolol"];
const DEFAULT_CAFFEINE = ["Espresso", "Tasse Kaffee"];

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

function App(): JSX.Element {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [username, setUsername] = useState("owner");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [readings, setReadings] = useState<ReadingItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [medications, setMedications] = useState<CatalogItem[]>([]);
  const [caffeineOptions, setCaffeineOptions] = useState<CatalogItem[]>([]);
  const [readingSystolic, setReadingSystolic] = useState("130");
  const [readingDiastolic, setReadingDiastolic] = useState("85");
  const [readingPulse, setReadingPulse] = useState("72");
  const [readingMeasuredAt, setReadingMeasuredAt] = useState(
    new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16),
  );
  const [readingContexts, setReadingContexts] = useState("resting,sitting");
  const [readingNotes, setReadingNotes] = useState("");
  const [medicationKey, setMedicationKey] = useState("ramipril");
  const [medicationDose, setMedicationDose] = useState("5");
  const [caffeineKey, setCaffeineKey] = useState("espresso");
  const [caffeineAmount, setCaffeineAmount] = useState("1");

  const statusText = useMemo(() => {
    if (loading) {
      return "Authentifizierung wird geprueft...";
    }
    if (user) {
      return `Angemeldet als ${user.username}`;
    }
    return "Nicht angemeldet";
  }, [loading, user]);

  async function loadHealthData(): Promise<void> {
    if (!user) {
      return;
    }

    const [readingResponse, eventResponse, medicationResponse, caffeineResponse] = await Promise.all([
      fetch(`${API_BASE_URL}/api/health/readings`, {
        credentials: "include",
      }),
      fetch(`${API_BASE_URL}/api/health/events`, {
        credentials: "include",
      }),
      fetch(`${API_BASE_URL}/api/catalog/items?type=MEDICATION`, {
        credentials: "include",
      }),
      fetch(`${API_BASE_URL}/api/catalog/items?type=CAFFEINE`, {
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
    if (medicationResponse.ok) {
      const payload = (await medicationResponse.json()) as { items: CatalogItem[] };
      setMedications(payload.items ?? []);
      if (payload.items?.length) {
        setMedicationKey(payload.items[0]!.key);
      }
    }
    if (caffeineResponse.ok) {
      const payload = (await caffeineResponse.json()) as { items: CatalogItem[] };
      setCaffeineOptions(payload.items ?? []);
      if (payload.items?.length) {
        setCaffeineKey(payload.items[0]!.key);
      }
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
        setError("Login fehlgeschlagen. Bitte Zugangsdaten pruefen.");
        return;
      }

      const payload = (await response.json()) as { user: AuthUser };
      setUser(payload.user);
      setPassword("");
      await loadHealthData();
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
          contexts: readingContexts
            .split(",")
            .map((item) => item.trim())
            .filter((item) => item.length > 0),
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
          type: "medication-intake",
          occurredAt: new Date().toISOString(),
          payload: {
            medication: medicationKey,
            dose: Number(medicationDose),
            unit: "mg",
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
          type: "caffeine-intake",
          occurredAt: new Date().toISOString(),
          payload: {
            caffeineType: caffeineKey,
            amount: Number(caffeineAmount),
            unit: "serving",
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
                <label>
                  Kontext (kommagetrennt)
                  <input
                    value={readingContexts}
                    onChange={(value) => {
                      setReadingContexts(value.target.value);
                    }}
                  />
                </label>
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
                    onChange={(value) => {
                      setMedicationKey(value.target.value);
                    }}
                  >
                    {(medications.length
                      ? medications.map((item) => ({ key: item.key, label: item.label }))
                      : DEFAULT_MEDICATIONS.map((label) => ({
                          key: label.toLowerCase().replaceAll(" ", "-"),
                          label,
                        }))
                    ).map((item) => (
                      <option key={item.key} value={item.key}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Dosis (mg)
                  <input
                    inputMode="numeric"
                    value={medicationDose}
                    onChange={(value) => {
                      setMedicationDose(value.target.value);
                    }}
                  />
                </label>
                <button type="submit" disabled={submitting}>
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
                    onChange={(value) => {
                      setCaffeineKey(value.target.value);
                    }}
                  >
                    {(caffeineOptions.length
                      ? caffeineOptions.map((item) => ({ key: item.key, label: item.label }))
                      : DEFAULT_CAFFEINE.map((label) => ({
                          key: label.toLowerCase().replaceAll(" ", "-"),
                          label,
                        }))
                    ).map((item) => (
                      <option key={item.key} value={item.key}>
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
                <button type="submit" disabled={submitting}>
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
                    {new Date(item.measuredAt).toLocaleString()} · {item.systolic}/{item.diastolic} · P
                    {item.pulse}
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
                    {new Date(item.occurredAt).toLocaleString()} · {item.type}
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
