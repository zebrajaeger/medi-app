function App(): JSX.Element {
  return (
    <main className="app-shell">
      <header>
        <p className="kicker">Medi App</p>
        <h1>Health Tracker Foundation</h1>
      </header>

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
          <h2>Next Milestone</h2>
          <p>Database schema, seeds, and authentication flow.</p>
        </article>
      </section>
    </main>
  );
}

export default App;

