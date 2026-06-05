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

### Requirement: Incremental quality gates
Each implementation step SHALL preserve previously completed behavior through automated checks before the step is committed.

#### Scenario: Implementation step is completed
- **WHEN** a task is marked complete
- **THEN** relevant tests, type checks, linting, and migrations have been run or explicitly documented as not runnable

