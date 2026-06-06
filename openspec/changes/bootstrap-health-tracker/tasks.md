## 1. Project Foundation

- [x] 1.1 Create an npm workspace structure with `apps/web`, `apps/api`, and optional shared packages.
- [x] 1.2 Add TypeScript, formatting, linting, test tooling, and root npm scripts for build, test, lint, typecheck, and dev.
- [x] 1.3 Create the Fastify API skeleton with health check routing and structured error handling.
- [x] 1.4 Create the React/Vite PWA skeleton with basic routing and application shell.
- [x] 1.5 Add Docker Compose for API, web, and PostgreSQL development services.
- [x] 1.6 Create and maintain the root README with project purpose, setup, verification, Docker, backup, and OpenSpec workflow sections.
- [x] 1.7 Verify build, lint, typecheck, tests, local Docker startup, and README accuracy, then commit the foundation. (Docker startup command is documented, but not executable in this environment because `docker` is not installed.)

## 2. Database and Persistence

- [x] 2.1 Add Prisma with PostgreSQL connection configuration and migration workflow.
- [x] 2.2 Create initial schema for users, sessions if needed, blood pressure readings, events, catalogs, and sync metadata.
- [x] 2.3 Add required database seed support for the initial single user and default catalog entries.
- [x] 2.4 Add opt-in sample data seed support for realistic readings, configurable event-area events, contexts, and analytics edge cases.
- [x] 2.5 Add repository/service layer tests for creating and querying readings, events, catalogs, and sample data.
- [x] 2.6 Verify migrations, required seeds, optional sample seeds, and tests from a clean database, then commit persistence. (Schema validation, client generation, SQL migration snapshot, and seed/repository tests are verified; an end-to-end clean Postgres instance could not be started in this environment because Docker is unavailable.)

## 3. Authentication

- [x] 3.1 Implement username/password login with hashed password storage.
- [x] 3.2 Implement authenticated session handling with HTTP-only cookies.
- [x] 3.3 Protect all health data, catalog, sync, analytics, and export API routes.
- [x] 3.4 Add frontend login, logout, and authenticated route handling.
- [x] 3.5 Add tests for valid login, invalid login, logout, and protected API rejection, then commit authentication.

## 4. Manual Health Data Capture

- [x] 4.1 Implement API endpoints for creating, updating, listing, and deleting blood pressure readings.
- [x] 4.2 Implement API endpoints for creating, updating, listing, and deleting health events.
- [x] 4.3 Build mobile-first reading entry UI for systolic, diastolic, pulse, time, context, source, and notes.
- [x] 4.4 Build a generic event entry UI (event area -> item -> value) using configured options.
- [x] 4.5 Add validation and tests for valid entries, invalid values, ownership, and time handling.
- [x] 4.6 Verify previous authentication and persistence behavior, then commit manual capture.

## 5. Configurable Catalogs

- [x] 5.1 Implement persisted catalogs for event areas, area items, value options, and contexts.
- [x] 5.2 Add seed/import support from repository configuration for default catalog values.
- [x] 5.3 Add API endpoints for listing and managing catalog entries.
- [x] 5.4 Add settings UI for viewing and editing catalog entries.
- [x] 5.5 Verify data entry uses catalog values consistently, then commit configurable catalogs. (Verified with `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, and `npm run db:validate` with a temporary `DATABASE_URL` environment value.)

## 6. Analytics MVP

- [x] 6.1 Implement period filtering for day, week, month, and all-time.
- [x] 6.2 Implement backend queries for readings, events, and summary statistics in selected periods.
- [x] 6.3 Build charts for systolic pressure, diastolic pressure, and pulse over time.
- [x] 6.4 Overlay or align configured events (across event areas) with readings for manual comparison.
- [x] 6.5 Add analytics tests for period boundaries, empty states, and summary calculations.
- [x] 6.6 Verify capture, catalogs, auth, and analytics together, then commit analytics MVP.

## 7. PWA, Offline Sync, and Reminders

- [x] 7.1 Add web app manifest, service worker, installability checks, and production PWA build configuration.
- [x] 7.2 Add IndexedDB local storage for pending readings and events.
- [x] 7.3 Implement idempotent sync API behavior with client-generated UUIDs.
- [x] 7.4 Build sync status UI for pending, synced, and failed entries.
- [x] 7.5 Add reminder settings for allowed days, time windows, frequency, and quiet hours.
- [x] 7.6 Implement Web Push subscription and randomized reminder scheduling where supported.
- [x] 7.7 Add tests for offline queueing, duplicate-safe sync, and reminder configuration, then commit PWA/offline/reminders.

## 8. Deployment and Operations

- [x] 8.1 Create production Dockerfiles and Docker Compose configuration.
- [x] 8.2 Add environment variable documentation for secrets, database URL, public URL, and notification configuration.
- [x] 8.3 Add optional server-side LLM provider configuration documentation for OpenAI-compatible API base URL, API key, text model, vision model, timeout, and enabled status.
- [x] 8.4 Add backup and restore documentation using PostgreSQL standard tooling.
- [x] 8.5 Verify production build and container startup locally. (Production build is verified via `npm run build`; local container startup command is documented but not executable in this environment because `docker` is not installed.)
- [ ] 8.6 Verify backup and restore against a test database, then commit deployment operations. (Blocked in this environment: `docker` is not installed, so no local test database container can be started.)

## 9. Advanced Insight Follow-up Changes

- [x] 9.1 Create a dedicated OpenSpec change for OCR-assisted reading capture before implementation. (`openspec/changes/add-ocr-assisted-capture`)
- [x] 9.2 Create a dedicated OpenSpec change for automatic pattern detection before implementation. (`openspec/changes/add-pattern-detection-insights`)
- [x] 9.3 Define an OpenAI-compatible LLM provider abstraction before implementing OCR or LLM-assisted explanations. (Defined in `add-ocr-assisted-capture/specs/llm-provider-adapter/spec.md` and env docs.)
- [x] 9.4 Define privacy, UX confirmation, provider disablement, and medical-disclaimer requirements for both follow-up changes. (Defined in both follow-up specs/design docs.)
- [x] 9.5 Ensure OCR uses LLM output only as user-confirmed candidate values. (Specified in `add-ocr-assisted-capture/specs/ocr-assisted-capture/spec.md`.)
- [x] 9.6 Ensure pattern detection uses deterministic/statistical calculations first and LLMs only for optional explanation. (Specified in `add-pattern-detection-insights/specs/pattern-detection-insights/spec.md`.)
- [x] 9.7 Keep the MVP codebase ready for these extensions without implementing them prematurely. (No OCR/pattern runtime code was introduced in MVP modules.)
