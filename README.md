# Medi App

Private, self-hosted health tracking application for recording blood pressure, pulse, medication intake, caffeine intake, and other personal events. The goal is to compare readings with surrounding events and find possible patterns over time without presenting medical diagnosis or treatment advice.

## Current Status

The project is in active implementation. The active change is:

- `openspec/changes/bootstrap-health-tracker`

Implemented foundation:

- npm workspaces with `apps/api`, `apps/web`, and `packages/shared`
- Fastify API scaffold with `/health` endpoint and global error handler
- React/Vite PWA scaffold with installable manifest configuration
- TypeScript, ESLint, Prettier, and Vitest setup
- Docker Compose development stack with API, web, and PostgreSQL
- Prisma schema, migrations snapshot, required/sample seed workflow
- Session-cookie authentication with protected API routes
- Manual health data capture APIs and entry UI for readings, medication, and caffeine events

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

Default-Katalogwerte liegen in `config/catalog.defaults.json` und werden beim Required-Seed automatisch geladen.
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
- `/api/sync/*`
- `/api/analytics/*`
- `/api/export`

## Data Entry

Manuelle Erfassung ist bereits vorhanden:

- Blutdruck/Puls als Reading (`/api/health/readings`)
- Ereignisse fuer Medikamente und Koffein (`/api/health/events`)
- Katalogverwaltung fuer Medikamente, Koffein, Event-Typen und Kontexte (`/api/catalog/items`)

Die Dateneingabe nutzt aktive Katalogwerte konsistent:

- Kontexte fuer Messungen kommen aus dem Kontext-Katalog.
- Medikamenteneintraege nutzen konfigurierte Medikamenten-Keys und Dosisoptionen.
- Koffeineintraege nutzen konfigurierte Koffein-Optionen.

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
- backup and restore verification
  planned in deployment tasks

## Deployment

The target deployment is Docker Compose on a private server, including the application and PostgreSQL. Backup and restore commands will be documented before production use.
