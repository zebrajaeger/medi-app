## Context

The project starts from an empty application repository with OpenSpec already initialized. The target product is a private, self-hosted health tracking web application for one primary user. It must capture blood pressure, pulse, medications, caffeine, and later additional events, then help identify possible relationships between events and elevated blood pressure.

The application must run on a smartphone as an installable web app and eventually be deployed on a personal server through Docker Compose. The implementation preference is npm/Node.js. The user accepts username/password authentication and does not require application-level database encryption.

## Goals / Non-Goals

**Goals:**

- Build an incremental, testable Node.js/TypeScript application foundation.
- Provide an installable PWA frontend optimized for fast personal data entry on a smartphone.
- Provide a backend API that owns authentication, validation, persistence, analysis, and synchronization.
- Use PostgreSQL as the canonical server database, with relational tables for core health data and JSONB for extensible event payloads.
- Support Docker Compose deployment with the app, database, migrations, and backup-friendly volume layout.
- Preserve implementation quality by verifying previous capabilities after every step and committing each working step.
- Keep OCR and automatic pattern detection in the architecture as later extension points.

**Non-Goals:**

- Multi-tenant SaaS behavior is not part of the first implementation.
- Medical diagnosis, treatment recommendations, or clinically validated analytics are out of scope.
- End-to-end encryption or field-level database encryption is out of scope.
- Native iOS or Android apps are out of scope; the smartphone target is a PWA.
- OCR and automatic pattern detection are not required for the first usable MVP.

## Decisions

### Use React/Vite PWA plus Fastify API

The application SHOULD use a small monorepo with npm workspaces:

- `apps/web`: React + Vite PWA frontend
- `apps/api`: Fastify backend API
- `packages/shared`: shared TypeScript types and validation schemas when useful

Alternatives considered:

- **Next.js full-stack**: convenient for combined web/API apps, but server rendering adds little value for this private data-entry workflow and can make PWA/offline behavior feel less explicit.
- **Single Express app serving static HTML**: simpler at first, but weaker structure once offline sync, charts, OCR upload, and analytics are added.

Rationale: React/Vite plus Fastify keeps frontend and backend responsibilities clear, keeps Docker deployment simple, and fits an installable PWA with explicit service worker and IndexedDB behavior.

### Use PostgreSQL with JSONB instead of a document database

PostgreSQL SHALL be the primary database. Core entities such as users, readings, events, catalogs, and sync metadata should use relational tables. Flexible event-specific properties should live in `JSONB` columns with validation at the API boundary.

Alternatives considered:

- **MongoDB/document database**: flexible event storage, but blood pressure analytics benefit from relational constraints, indexes, joins, time-window queries, migrations, and mature backup tooling.
- **SQLite**: excellent for local prototypes, but less suitable as the canonical server database once Docker deployment, backups, and future analysis jobs are expected.

Rationale: Postgres provides reliable backups through `pg_dump`, strong constraints for health data, good time-based indexing, and document-like flexibility through JSONB.

### Use Prisma for schema and migrations

The backend SHOULD use Prisma for database schema definition, migrations, and typed access. Raw SQL may be used for analysis queries when Prisma would make time-window or JSONB queries harder to read.

Alternatives considered:

- **Drizzle**: very good TypeScript-first SQL mapping, but Prisma is approachable and has mature migration ergonomics.
- **Handwritten SQL only**: maximally explicit, but slower to develop and easier to drift without discipline.

### Separate required seed data from sample data

Database seeding SHOULD distinguish between required operational seed data and optional sample data:

- required seed data: initial single user when configured, default catalogs, and any system-level lookup values
- sample data: realistic blood pressure readings, medication events, caffeine events, contexts, and edge cases for development and manual verification

Sample data MUST be opt-in through a documented command or environment flag and MUST NOT be loaded automatically in production deployments. Sample timestamps should be generated relative to the current date or through a fixed test fixture mode so analytics can be verified consistently.

Rationale: Required seeds make the app usable after setup, while sample data makes charts, analytics, filters, and sync behavior testable before real personal data exists.

### Keep README as maintained project entry point

The repository SHOULD include a root `README.md` that is updated whenever setup, configuration, verification, deployment, backup, or OpenSpec workflow changes. The README should point to the active OpenSpec change during planning and later describe the implemented commands once code exists.

Rationale: OpenSpec captures intent and requirements, while the README gives a practical entry point for running, testing, configuring, and operating the project.

### Model health records as readings and events

The initial model SHOULD separate measured readings from surrounding events:

- `blood_pressure_readings`: systolic, diastolic, pulse, measured_at, posture/context, notes, source
- `events`: type, occurred_at, payload JSONB, notes
- `catalog_items` or typed catalog tables: medications, dose options, caffeine options, event types

Correlation-oriented analytics can then query readings together with events in configurable time windows, such as "within 4 hours after coffee" or "same day after medication".

### Treat offline capture as an outbox

The PWA SHOULD store unsynced entries in IndexedDB with client-generated UUIDs and an outbox status. The API SHOULD accept idempotent create/update requests so repeated sync attempts do not create duplicates.

Because the first product is single-user, conflict handling can be simple:

- server data is canonical after sync
- client entries keep a local pending, synced, or failed state
- failed sync entries remain editable and retryable

### Use server-owned authentication with secure cookies

Authentication SHOULD use username/password login, Argon2id or bcrypt password hashing, and HTTP-only secure session cookies. All health APIs MUST require an authenticated session.

The first implementation can support exactly one configured user while keeping the schema compatible with more users later.

### Use Web Push where available for reminders

Randomized reminders SHOULD be configured by allowed days, local time windows, and target frequency. The backend should generate reminder times within those windows and deliver notifications through Web Push when supported. The PWA should provide an in-app fallback state when push permission or browser support is unavailable.

### Keep OCR and pattern detection as later capabilities

OCR SHOULD be added later as an assisted capture flow: upload or take a photo, extract candidate systolic/diastolic/pulse values, then require user confirmation before saving.

Automatic pattern detection SHOULD start with transparent, explainable summaries such as "readings within N hours after caffeine averaged X higher than baseline" before any opaque model is introduced.

### Use an OpenAI-compatible LLM provider only behind the backend

LLM integration SHOULD be implemented through a backend-owned provider abstraction that can call an OpenAI-compatible API. Configuration should include:

- provider enabled/disabled flag
- API base URL
- API key
- text model name
- vision-capable model name
- request timeout and retry limits
- optional maximum image size before upload

The browser/PWA MUST NOT receive the LLM API key. All LLM calls should go through backend endpoints that validate the authenticated user, limit input size, and persist only the confirmed result or an audit summary that is useful for troubleshooting.

Alternatives considered:

- **Direct browser-to-LLM calls**: simpler for prototypes, but exposes secrets and makes rate limiting harder.
- **Provider-specific SDK only**: convenient initially, but less flexible than an OpenAI-compatible adapter for self-hosted or alternative providers.

Rationale: An OpenAI-compatible adapter keeps the door open for hosted APIs and local-compatible gateways while preserving one internal contract.

### Use LLMs for OCR assistance, not automatic truth

For blood pressure device photos, an LLM with vision capability can be useful because real photos may be dark, angled, reflective, partially cropped, or visually noisy. The OCR workflow SHOULD ask the model for structured candidate values, confidence, and ambiguity notes, then require user confirmation before any reading is saved.

The system SHOULD keep image handling privacy-conscious: avoid storing original photos by default unless the user explicitly enables diagnostic retention, and never treat extracted values as final without confirmation.

### Use statistics first and LLMs second for pattern discovery

Automatic pattern detection SHOULD be driven primarily by deterministic/statistical analysis over structured data: time-window comparisons, before/after event windows, baseline comparisons, sample counts, outlier handling, and visible assumptions. An LLM MAY be used after that to summarize findings in plain language, suggest follow-up questions, or help explain limitations.

The LLM SHOULD NOT be the sole mechanism that decides whether a medication, caffeine, posture, work context, or other event is related to blood pressure changes. This avoids unverifiable conclusions and makes findings reproducible.

## Risks / Trade-offs

- **PWA notification behavior differs across mobile browsers** -> Mitigation: implement capability detection, Web Push subscriptions, and visible reminder status in settings.
- **Offline sync can create duplicate records** -> Mitigation: client-generated UUIDs and idempotent API operations.
- **Flexible JSONB payloads can become messy** -> Mitigation: validate each event type with versioned schemas and keep core fields relational.
- **Correlation can be mistaken for medical advice** -> Mitigation: label analytics as personal observations, avoid treatment recommendations, and expose the time windows used.
- **LLM output can be wrong or overconfident** -> Mitigation: require confirmation for OCR values, use deterministic analysis for pattern candidates, and display limitations with sample sizes.
- **LLM API keys can leak if handled in the frontend** -> Mitigation: keep provider configuration server-side and expose only capability/status information to the PWA.
- **Health data may be sent to an external model provider** -> Mitigation: make LLM features explicitly configurable, document the privacy implication, and allow the application to run without LLM features.
- **Docker backups can be forgotten** -> Mitigation: include documented `pg_dump` backup and restore commands plus a backup task in the deployment plan.
- **Scope can grow quickly** -> Mitigation: deliver in small OpenSpec-backed changes and keep OCR/pattern detection out of the initial MVP.

## Migration Plan

1. Bootstrap the monorepo, test tooling, Docker Compose, and database migration workflow.
2. Add authentication and protected API routing.
3. Add manual health data capture and server persistence.
4. Add configurable catalogs and event entry flows.
5. Add analytics views and time-window filtering.
6. Add PWA installability, offline outbox sync, and reminders.
7. Add production deployment documentation and backup/restore verification.
8. Add OCR and automatic pattern detection in later dedicated changes.

Rollback for early deployment should use database migration rollback where available and Postgres backup restore for destructive schema changes.

## Open Questions

- Exact medication names, dose options, caffeine options, and event types will be defined when configurable catalogs are implemented.
- The final server domain and reverse proxy setup are not yet known.
- The exact reminder policy needs a product decision: number per day, allowed weekdays, quiet hours, and whether missed reminders should be skipped or rescheduled.
- The concrete LLM provider, default model names, retention policy for uploaded photos, and whether local model providers should be preferred are not yet known.
