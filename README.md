# Medi App

Private, self-hosted health tracking application for recording blood pressure, pulse, medication intake, caffeine intake, and other personal events. The goal is to compare readings with surrounding events and find possible patterns over time without presenting medical diagnosis or treatment advice.

## Current Status

The project is currently in OpenSpec planning. The active change is:

- `openspec/changes/bootstrap-health-tracker`

Implementation has not started yet. The planned stack is:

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

## Planned Configuration

Configuration will include database settings, authentication secrets, notification settings, and optional OpenAI-compatible LLM provider settings. LLM API keys must remain server-side and must not be exposed to the PWA.

## Verification

Verification commands will be added once the application scaffold exists. Expected checks include:

- build
- lint
- typecheck
- tests
- database migrations
- Docker Compose startup
- backup and restore verification

## Deployment

The target deployment is Docker Compose on a private server, including the application and PostgreSQL. Backup and restore commands will be documented before production use.
