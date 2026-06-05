import { FormEvent, useEffect, useMemo, useState } from "react";

type AuthUser = {
  id: string;
  username: string;
};

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3001";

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

  const statusText = useMemo(() => {
    if (loading) {
      return "Authentifizierung wird geprueft...";
    }
    if (user) {
      return `Angemeldet als ${user.username}`;
    }
    return "Nicht angemeldet";
  }, [loading, user]);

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
          <section className="card-grid">
            <article className="card">
              <h2>API Status</h2>
              <p>Fastify backend scaffold with health endpoint.</p>
            </article>
            <article className="card">
              <h2>PWA Basis</h2>
              <p>Installable shell with offline-ready service worker setup.</p>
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
