# Medi App

Private, self-hosted health tracking application for recording blood pressure, pulse, and configurable personal events. The goal is to compare readings with surrounding events and find possible patterns over time without presenting medical diagnosis or treatment advice.

## Current Status

The project is in active implementation.

Implemented OpenSpec changes:

- `openspec/changes/bootstrap-health-tracker`
- `openspec/changes/add-ocr-assisted-capture`
- `openspec/changes/add-pattern-detection-insights`

Implemented foundation:

- npm workspaces with `apps/api`, `apps/web`, and `packages/shared`
- Fastify API scaffold with `/health` endpoint and global error handler
- React/Vite PWA scaffold with installable manifest configuration
- PWA installability checks in settings (install prompt status, update hint, offline-ready indicator)
- IndexedDB-based offline outbox foundation for pending readings and events
- Duplicate-safe sync via `externalRef` (client UUID) for readings/events on repeated retries
- Sync status UI in settings (pending, failed, synced-in-session, manual sync trigger)
- Reminder settings for weekdays, active time window, frequency per day, and quiet hours
- Web-Push subscription flow (where supported) and deterministic randomized reminder schedule preview
- TypeScript, ESLint, Prettier, and Vitest setup
- Docker Compose development stack with API, web, and PostgreSQL
- Production Dockerfiles for API/Web and `docker-compose.prod.yml` with migrate+seed bootstrap
- Prisma schema, migrations snapshot, required/sample seed workflow
- Session-cookie authentication with protected API routes
- Manual health data capture APIs and entry UI for readings plus configurable event areas
- OCR capture flow with photo/file picker, automatic OCR run, confidence-based auto-fill, and explicit save step
- Inline reading validation with visible reasons and disabled save button while values are invalid
- Mobile-first OCR interaction guards (camera availability handling, in-flight lock, status feedback)
- Deterministic pattern insights with transparent metadata (window, samples, baseline deltas, limitations)
- Optional LLM-based plain-language explanations for existing insight candidates with non-LLM fallback

Current stack:

- Node.js and TypeScript
- React/Vite PWA frontend
- Fastify backend API
- PostgreSQL with Prisma migrations
- Docker Compose for local and server deployment

## Planned Workflow

All major work should be specified in OpenSpec before implementation. Each completed implementation step should:

- keep previous features working
- run the relevant checks
- update this README when setup, configuration, verification, deployment, backup, or workflow changes
- be committed in Git

## Planned Data Strategy

PostgreSQL is the canonical database. Core data uses relational tables, while flexible event details use JSONB payloads validated by the backend.

The database plan includes two seed categories:

- required seed data for default catalogs and the initial configured user
- optional sample data for local development and verification

Sample data must be explicitly loaded and must not be inserted automatically in production.

## Configuration

Configuration will include database settings, authentication secrets, notification settings, and optional OpenAI-compatible LLM provider settings. LLM API keys must remain server-side and must not be exposed to the PWA.

Local baseline values are provided in `.env.example`.
Production baseline values for Docker Compose are provided in `.env.prod.example`.

For Web Push subscription setup, configure `VAPID_PUBLIC_KEY` (and later push delivery with `VAPID_PRIVATE_KEY`).

### Production Environment Variables (`docker-compose.prod.yml`)

| Variable | Bereich | Zweck |
| --- | --- | --- |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Database container | Initialisiert PostgreSQL-DB/User/Passwort (Secret: `POSTGRES_PASSWORD`) |
| `DATABASE_URL` | API, migrate, seed | Verbindungs-URL zur Datenbank (`postgresql://...`) |
| `WEB_PORT` | Web container | Oeffentlicher Port fuer die Web-App (Default `8080`) |
| `VITE_API_BASE_URL` | Web build arg | Oeffentliche API-Basis-URL im Browser-Bundle; leer = same-origin ueber nginx |
| `SEED_USERNAME`, `SEED_PASSWORD`, `SEED_PASSWORD_HASH` | Seed service | Required-Seed-User; Secret ist `SEED_PASSWORD` oder alternativ `SEED_PASSWORD_HASH` |
| `ENABLE_SAMPLE_DATA` | Seed service | Muss in Produktion `false` bleiben |
| `CATALOG_CONFIG_PATH` | Seed service | Optionaler Pfad fuer Katalog-Import |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | API | Web-Push-Konfiguration (Secret: `VAPID_PRIVATE_KEY`) |

### Optional: OpenAI-compatible LLM Provider (Server-side)

Diese Variablen steuern die bereits implementierte OCR-Analyse sowie spaetere Pattern-Features.  
Der API-Key bleibt immer serverseitig; die Web-App bekommt ihn nie.

| Variable | Zweck |
| --- | --- |
| `LLM_ENABLED` | Aktiviert/deaktiviert LLM-Funktionen (`true`/`false`) |
| `LLM_PRIMARY_BASE_URL` | Basis-URL des primaeren OpenAI-kompatiblen Providers |
| `LLM_PRIMARY_API_KEY` | API-Key des primaeren Providers (optional, wenn der Provider keinen Key verlangt) |
| `LLM_PRIMARY_TEXT_MODEL` | Textmodell des primaeren Providers |
| `LLM_PRIMARY_VISION_MODEL` | Visionmodell des primaeren Providers |
| `LLM_SECONDARY_BASE_URL` | Optionale Basis-URL des sekundaeren OpenAI-kompatiblen Providers |
| `LLM_SECONDARY_API_KEY` | Optionaler API-Key des sekundaeren Providers |
| `LLM_SECONDARY_TEXT_MODEL` | Optionales Textmodell des sekundaeren Providers |
| `LLM_SECONDARY_VISION_MODEL` | Optionales Visionmodell des sekundaeren Providers |
| `LLM_TIMEOUT_MS` | Request-Timeout in Millisekunden |
| `LLM_MAX_RETRIES` | Maximale Anzahl Retry-Versuche pro Provider |
| `API_BODY_LIMIT_BYTES` | Max. Request-Groesse fuer JSON-Uploads (z. B. OCR-Bilddaten als Data-URL) |
| `OCR_SAVE_TEST_IMAGES` | Speichert OCR-Bilder + Metadaten als lokale Testdaten (`true`/`false`) |
| `OCR_TEST_IMAGE_STORAGE_DIR` | Optionales Zielverzeichnis fuer OCR-Testbilder |
| `OCR_MAX_IMAGE_BYTES` | Maximale Groesse eines OCR-Bilds in Bytes |

Multi-Provider-Verhalten:

- Reihenfolge ist immer wie konfiguriert: zuerst `primary`, danach optional `secondary`.
- Bei Upstream-Fehlern wird automatisch auf den naechsten konfigurierten Provider gewechselt.
- Wenn nur `secondary` gesetzt ist, wird dieser allein genutzt.
- Base-URL darf mit oder ohne `/v1` gesetzt werden; die API prueft automatisch beide OpenAI-kompatiblen Pfadvarianten.

Bei langsamen Provider-Antworten (z. B. Ollama Cloud) erhoehe `LLM_TIMEOUT_MS` (z. B. `60000`) und ggf. `LLM_MAX_RETRIES`.

Default-Katalogwerte liegen in `config/catalog.defaults.json` und werden beim Required-Seed automatisch geladen.  
Das Format unterstuetzt beliebige `eventAreas` mit `items` und `values`.
Optional kann ein anderer Pfad ueber `CATALOG_CONFIG_PATH` gesetzt werden.

## Setup

Install dependencies:

```bash
npm install
```

Run API and web in one command:

```bash
npm run dev
```

API URL: `http://localhost:3001`  
Web URL: `http://localhost:5173`

Der Web-Dev-Server laeuft auf `0.0.0.0:5173`, damit Tests mit Smartphone im gleichen Netzwerk moeglich sind.
Die API laedt Umgebungsvariablen aus der Root-`.env` (optional mit lokalen Overrides aus `apps/api/.env`).

PWA files and behavior:

- Manifest and icons are generated through `vite-plugin-pwa` (see `apps/web/vite.config.ts` and `apps/web/public`).
- Service worker update/offline readiness events are forwarded to the UI.
- Installation status and install action are available in the settings page on supported devices.
- If API calls fail due missing connectivity, new readings/events are queued in local IndexedDB as pending.
- Queued outbox entries are retried automatically when the app is online again.
- Sync status is visible in settings (pending/failed/synced) and sync can be triggered manually.

Prisma client and schema validation:

```bash
npm run db:generate
npm run db:validate
```

Migration workflow (development):

```bash
npm run db:migrate:dev
```

Seed required base data:

```bash
npm run db:seed:required
```

Seed optional sample data for local verification:

```bash
npm run db:seed:sample
```

Sample data seeding is opt-in and controlled by `ENABLE_SAMPLE_DATA` or `--with-sample`.
Setze fuer den Seed entweder `SEED_PASSWORD` (Klartext, wird gehasht) oder `SEED_PASSWORD_HASH`.

## Authentication

API-Auth basiert auf Username/Password und einer HTTP-only Session-Cookie (`medi_session`).

Relevante Endpunkte:

- `POST /auth/login`
- `POST /auth/logout`
- `GET /auth/me`

Geschuetzte API-Bereiche (bereits abgesichert):

- `/api/health/*`
- `/api/catalog/*`
- `/api/reminders/*`
- `/api/llm/*`
- `/api/ocr/*`
- `/api/sync/*`
- `/api/analytics/*`
- `/api/export`

LLM-Testendpunkte (authentifiziert):

- `GET /api/llm/status` gibt Aktivierungs-/Konfigurationsstatus zurueck
- `GET /api/llm/models` listet verfuegbare Modelle aller erreichbaren konfigurierten Provider
- `POST /api/llm/smoke` mit `{ "prompt": "..." }` fuehrt einen echten Text-Request gegen den konfigurierten Provider aus

OCR-Endpunkt (authentifiziert):

- `POST /api/ocr/readings/analyze` mit `{ "imageDataUrl": "...", "saveTestImage": true|false }`
- liefert nur Kandidatenwerte zur bestaetigten Uebernahme, speichert keine Messung automatisch

Pattern-Insight-Endpunkte (authentifiziert):

- `GET /api/analytics/insights?period=day|week|month|all`
- `POST /api/analytics/insights/explanations` mit `{ "period": "...", "insightId": "..." }`
- Erklaerungen sind optional; bei deaktiviertem oder nicht erreichbarem LLM werden strukturierte Insights weiterhin geliefert

## Data Entry

Manuelle Erfassung ist bereits vorhanden:

- Blutdruck/Puls als Reading (`/api/health/readings`)
- Ereignisse fuer beliebige konfigurierte Bereiche (`/api/health/events`)
- Katalogverwaltung fuer `EVENT_AREA`, `EVENT_ITEM:<areaKey>` und `CONTEXT` (`/api/catalog/items`)
- OCR-Assistenz fuer Blutdruckfotos (`/api/ocr/readings/analyze`) mit:
  - automatischem OCR-Start nach Foto-/Dateiauswahl
  - automatischer Felduebernahme bei hoher Confidence
  - "Werte uebernehmen" nur bei erkannten, noch nicht uebernommenen Werten
  - sichtbarem OCR-Status und Schutz vor doppelten OCR-Requests
  - inline Messwertvalidierung mit deaktiviertem Save bei ungueltigen Eingaben

Die Dateneingabe nutzt aktive Katalogwerte konsistent:

- Kontexte fuer Messungen kommen aus dem Kontext-Katalog.
- Ereignisse nutzen den Bereich als `type` und validieren `payload.itemKey` plus `payload.value/unit` gegen konfigurierte Werte.
- Sync-Retries fuer Readings/Ereignisse mit gleicher `externalRef` erzeugen keine Duplikate.

Analytics-Ansicht:

- Zeitraum-basierte Auswertung (Tag/Woche/Monat/Alles) mit Verlauf und Kennzahlen
- Strukturierte Musterbeobachtungen aus deterministischer Berechnung (ohne LLM-Entscheidungslogik)
- Transparenz pro Beobachtung: Event-/Sample-Counts, Baseline-Vergleich, Zeitfenster und Limitations
- Neutraler Hinweistext: keine Diagnose- oder Behandlungsempfehlung
- Optionaler Button fuer LLM-Klartext-Erklaerung je Beobachtung

## Verification

- build
  `npm run build`
- lint
  `npm run lint`
- typecheck
  `npm run typecheck`
- tests
  `npm run test`
- database migrations
  `npm run db:validate` and `npm run db:migrate:dev` (requires reachable PostgreSQL)
- Docker Compose startup
  `docker compose up --build`
- Docker Compose production config check
  `docker compose -f docker-compose.prod.yml config`
- backup and restore verification
  see "Backup and Restore" section below

## Deployment

Production stack files are now available:

- `apps/api/Dockerfile`
- `apps/web/Dockerfile`
- `apps/web/nginx.conf` (SPA hosting + `/api`, `/auth`, `/health` reverse proxy)
- `docker-compose.prod.yml`

Start production-like stack:

```bash
cp .env.prod.example .env.prod
docker compose --env-file .env.prod -f docker-compose.prod.yml up --build -d
```

Default web URL in that setup: `http://localhost:8080`

The compose flow runs one-shot services for migrations and required seed data before API/web startup.

## Backup and Restore

Backup (custom format, suitable for `pg_restore`):

```bash
mkdir -p backups
docker compose --env-file .env.prod -f docker-compose.prod.yml exec -T db sh -lc 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > backups/medi_app.dump
```

Restore (destructive for existing data in target DB):

```bash
cat backups/medi_app.dump | docker compose --env-file .env.prod -f docker-compose.prod.yml exec -T db sh -lc 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --no-privileges'
```

Optional quick check after restore:

```bash
docker compose --env-file .env.prod -f docker-compose.prod.yml exec -T db sh -lc 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT COUNT(*) FROM \"BloodPressureReading\";"'
```

Hinweis: Vor einem Restore sollten API/web gestoppt werden, um Schreibzugriffe waehrend des Imports zu vermeiden.
