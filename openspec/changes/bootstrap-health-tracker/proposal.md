## Why

Blood pressure and pulse readings are most useful when they can be compared with surrounding events such as medication intake, caffeine, posture, rest, work context, and other personal factors. This change establishes the planned foundation for a private, self-hosted health tracking web application that can be installed on a smartphone and evolved safely through OpenSpec-driven implementation steps.

## What Changes

- Define the initial architecture for a Node.js/TypeScript web application with a backend API, installable PWA frontend, PostgreSQL database, and Docker Compose deployment.
- Introduce single-user username/password authentication for protecting all personal health data.
- Introduce manual blood pressure and pulse entry with contextual properties such as rest, work, standing, sitting, notes, and measurement source.
- Introduce a flexible event model for medication intake, caffeine intake, and future event types without requiring a schema change for every new category.
- Introduce configurable catalogs for medications, doses, caffeine types, and event types.
- Introduce reproducible sample data for development and verification without mixing it into production data by accident.
- Introduce time-based views and analysis periods for day, week, month, and all-time evaluation.
- Introduce an offline-capable smartphone workflow for capturing entries when the server is temporarily unreachable.
- Introduce configurable reminders that can notify at random times within user-defined windows.
- Define later extension points for OCR-assisted blood pressure capture and automatic pattern/correlation detection.
- Maintain a project README that documents setup, configuration, verification, deployment, backup, and current OpenSpec workflow.
- Define quality gates so each implementation step preserves previously completed behavior before committing.

## Capabilities

### New Capabilities

- `app-foundation`: Project structure, runtime architecture, persistence choice, Docker Compose topology, and engineering quality gates.
- `single-user-auth`: Username/password login and protection of application data and API endpoints.
- `health-data-capture`: Manual recording of blood pressure, pulse, medication intake, caffeine intake, and extensible health-related events.
- `configurable-catalogs`: Configuration and management of medications, doses, event types, and caffeine options.
- `health-analytics`: Time-windowed visualizations and correlation-oriented summaries across readings and events.
- `pwa-offline-reminders`: Installable smartphone PWA behavior, offline entry capture, synchronization, and randomized reminders.
- `advanced-insights-roadmap`: Future OCR and automatic pattern detection requirements that must be considered during the foundation design.

### Modified Capabilities

- None.

## Impact

- Creates the initial application architecture and OpenSpec implementation roadmap.
- Adds planned dependencies for Node.js/TypeScript, a frontend PWA framework, backend API framework, PostgreSQL, database migrations, authentication, testing, charting, and Docker Compose.
- Establishes PostgreSQL as the primary database because it supports reliable backups, relational constraints, time-based analysis, and flexible JSONB payloads for document-like event details.
- Establishes an incremental delivery process: each feature is specified before implementation, verified with tests and checks, and committed after a working step.
