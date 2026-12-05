# Docera — Smarter Clinic Management

**An OS7 Product**

Docera is a clinic appointment, digital token, and live queue management SaaS platform designed for independent clinics, doctors, optional receptionists, and patients.

## Key Capabilities
- **Solo-Doctor & Receptionist Workflows:** Doctors can run the full queue independently or grant permission-scoped access to receptionists.
- **Unified Live Queue:** Online bookings, clinic QR bookings, and manually registered walk-ins (including walk-ins with no mobile phone) share one PostgreSQL-backed ordered queue.
- **Atomic Token Allocation:** PostgreSQL row-level locking (`SELECT ... FOR UPDATE`), unique constraints, and command idempotency prevent duplicate tokens and double advancements.
- **App-Free Patient Experience:** Patients book and track their token status and people-ahead count from any mobile browser using opaque high-entropy tracking credentials.
- **Real-Time & Resilient:** WebSockets with monotonic `queue_version` and REST snapshot resync; asynchronous ARQ/outbox notifications so messaging failures never roll back queue state.
- **OS7 Platform Administration:** Isolated `/admin` control panel with audited clinic lifecycle, user management, support workflows, and service monitoring.

## Repository Structure
- `apps/web` — Next.js + TypeScript + Tailwind CSS web application (public landing, clinic workspace, patient booking/tracking, OS7 admin).
- `apps/mobile` — React Native + Expo + TypeScript mobile application (Android-first) for doctors and clinic staff.
- `services/api` — Python + FastAPI modular monolith API, WebSocket server, Alembic migrations, and ARQ background worker.
- `packages/design-tokens` — Shared brand palette, contrast-verified semantic tokens, typography, spacing, and radii for web and mobile.
- `packages/shared-types` — Shared TypeScript API contracts, enums, and WebSocket event types.
- `packages/shared-config` — Shared TypeScript and linting configurations.
- `docs/` — Documentation index (`reference-index.md`), architecture (`architecture.md`), decisions (`implementation-decisions.md`), progress (`development-progress.md`), and setup (`setup.md`).
- `infrastructure/` — Docker Compose, container builds, and deployment/backup tooling.
- `Rerence docx/` — Original reference specifications and official Docera brand assets (read-only).

## Quick Start
See [docs/setup.md](docs/setup.md) once environment setup is complete.
