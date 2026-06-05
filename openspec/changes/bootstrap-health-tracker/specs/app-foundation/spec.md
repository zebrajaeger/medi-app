## ADDED Requirements

### Requirement: Application architecture foundation
The system SHALL provide a Node.js/TypeScript application foundation with a PWA frontend, backend API, shared validation/type support where useful, and a repeatable local development workflow.

#### Scenario: Developer starts the application locally
- **WHEN** the developer runs the documented local start commands
- **THEN** the frontend, backend API, and database are available for development

### Requirement: PostgreSQL persistence foundation
The system SHALL use PostgreSQL as the canonical server database and SHALL manage schema changes through versioned migrations.

#### Scenario: Database schema is initialized
- **WHEN** the database container starts for a new environment and migrations are applied
- **THEN** the required application tables and indexes exist without manual database editing

### Requirement: Docker Compose deployment foundation
The system SHALL provide Docker Compose configuration that can run the application and PostgreSQL database together on a self-hosted server.

#### Scenario: Self-hosted stack starts
- **WHEN** the operator starts the documented Docker Compose stack
- **THEN** the web application, API, and database run with persistent database storage

### Requirement: Backup and restore baseline
The system SHALL document and support PostgreSQL backup and restore using standard tooling such as `pg_dump` and `pg_restore` or `psql`.

#### Scenario: Operator creates a backup
- **WHEN** the operator runs the documented backup command
- **THEN** a restorable database backup is produced outside the transient container filesystem

### Requirement: Sample data seed
The system SHALL provide an opt-in sample data seed that creates realistic readings, medication events, caffeine events, contexts, and analytics-relevant edge cases for development and verification.

#### Scenario: Developer loads sample data
- **WHEN** the developer runs the documented sample data seed command in a non-production environment
- **THEN** the database contains enough example readings and events to verify entry lists, charts, filters, and analytics

### Requirement: Production seed safety
The system SHALL prevent optional sample data from being loaded automatically in production deployments.

#### Scenario: Production stack starts
- **WHEN** the production Docker Compose stack starts without an explicit sample data command
- **THEN** no demo readings or demo events are inserted into the production database

### Requirement: Maintained README
The system SHALL include a root `README.md` that documents project purpose, local setup, configuration, verification commands, Docker usage, backup and restore, and the OpenSpec workflow.

#### Scenario: Setup or operation changes
- **WHEN** implementation changes how the application is run, configured, tested, deployed, backed up, or specified
- **THEN** the README is updated in the same implementation step

### Requirement: Incremental quality gates
Each implementation step SHALL preserve previously completed behavior through automated checks before the step is committed.

#### Scenario: Implementation step is completed
- **WHEN** a task is marked complete
- **THEN** relevant tests, type checks, linting, and migrations have been run or explicitly documented as not runnable
