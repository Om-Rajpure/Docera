# Docera System Architecture

**Product:** Docera — Smarter Clinic Management (An OS7 Product)  
**Architecture Style:** Modular Monolith API + Asynchronous Worker + Multi-Surface Clients  
**Primary Source of Truth:** PostgreSQL  

---

## 1. High-Level System Architecture

```text
+---------------------------+     +---------------------------+     +---------------------------+
|   Patient Mobile Browser  |     |  Doctor / Staff Web App   |     |  Doctor / Staff Mobile    |
|  /c/{slug}, /t/{token}    |     |  /app/*, /admin/* (OS7)   |     |  React Native + Expo      |
+-------------+-------------+     +-------------+-------------+     +-------------+-------------+
              |                                 |                                 |
              +----------------+----------------+----------------+----------------+
                               | HTTPS REST (/api/v1) & WSS (/api/v1/ws)
                               v
              +-------------------------------------------------------------------+
              |                FastAPI Modular Monolith (services/api)            |
              |  - Identity & Access (Argon2id, JWT/Cookies, Refresh Rotation)    |
              |  - Clinics & Memberships (Multi-clinic RBAC & Tenant Isolation)   |
              |  - Queue Sessions & Queue Engine (SELECT FOR UPDATE, FSM)         |
              |  - Bookings & Walk-ins (Unified Queue, Phone-Optional Walk-in)    |
              |  - Public Patient Access (Hashed Opaque Tokens, Narrow DTOs)      |
              |  - Administration (OS7 Ops, Support Tickets, Incidents, Flags)    |
              |  - Realtime Manager (WebSocket + Redis Pub/Sub Fan-out)           |
              +----------------+---------------------------------+----------------+
                               |                                 |
          SQLAlchemy (Async)   |                                 | Redis Pub/Sub, Rate Limit,
          Atomic Transactions  |                                 | ARQ Job Enqueue
                               v                                 v
              +--------------------------------+   +------------------------------+
              |         PostgreSQL 16          |   |           Redis 7            |
              |   (Authoritative State Store)  |   | (Cache, Rate Limit, Broker)  |
              |  - users, auth_sessions        |   |  NEVER source of truth for   |
              |  - clinics, memberships        |   |  tokens or queue ordering    |
              |  - queue_sessions, entries     |   +--------------+---------------+
              |  - booking_requests, patients  |                  |
              |  - patient_tracking_tokens     |                  v
              |  - outbox_events, audit_logs   |   +------------------------------+
              |  - idempotency_records         |   |    ARQ Background Worker     |
              +--------------------------------+   |  (services/api worker entry) |
                                                   |  - Outbox Dispatcher         |
                                                   |  - WhatsApp / Push / Email   |
                                                   |  - Retries & Webhooks        |
                                                   +--------------+---------------+
                                                                  |
                                                                  v
                                                   +------------------------------+
                                                   |  External Adapters / Mocks   |
                                                   |  - Meta WhatsApp Cloud API   |
                                                   |  - Expo Push Service         |
                                                   |  - SMTP / Email Provider     |
                                                   +------------------------------+
```

---

## 2. Recommended Repository Structure

```text
Docera/
├── Rerence docx/                  # Original reference DOCX + logo PNGs (READ-ONLY)
├── apps/
│   ├── web/                       # Next.js (App Router, TypeScript, Tailwind, shadcn-style primitives)
│   └── mobile/                    # React Native + Expo + Expo Router + TypeScript (Android-first)
├── services/
│   └── api/                       # FastAPI modular monolith + ARQ worker + Alembic migrations
│       ├── app/
│       │   ├── main.py            # FastAPI app factory, CORS, RequestID, error handlers
│       │   ├── worker.py          # ARQ worker settings, tasks & cron schedules
│       │   ├── core/              # Config, security (Argon2id/JWT/HMAC), rate limits, logging, exceptions
│       │   ├── db/                # Async engine/session, Base, Alembic migrations
│       │   ├── api/v1/routers/    # HTTP & WS routers (/auth, /clinics, /queue, /public, /admin, /ws)
│       │   └── modules/           # Domain modules (services, models, schemas, repositories)
│       │       ├── identity/
│       │       ├── clinics/
│       │       ├── queue_sessions/
│       │       ├── bookings/
│       │       ├── queue_engine/
│       │       ├── patient_access/
│       │       ├── notifications/
│       │       ├── realtime/
│       │       ├── audit/
│       │       ├── analytics/
│       │       └── administration/
│       └── tests/                 # unit/, integration/, concurrency/, security/, contract/
├── packages/
│   ├── design-tokens/             # Brand colors, semantic colors, typography, spacing, radii (CSS + TS)
│   ├── shared-types/              # Shared TypeScript API DTOs, enums, error codes, WS event types
│   └── shared-config/             # Shared ESLint / TypeScript / Prettier configs
├── docs/
│   ├── reference-index.md
│   ├── implementation-decisions.md
│   ├── architecture.md
│   ├── development-progress.md
│   └── setup.md
├── infrastructure/
│   ├── docker/                    # Dockerfiles (api, web) & docker-compose.yml (postgres, redis, api, worker, web)
│   └── deployment/                # Production deployment guides, backup/restore scripts, nginx/reverse proxy sample
├── scripts/                       # Seed script, OpenAPI export, smoke test runner
├── .github/workflows/             # CI pipelines (lint, typecheck, backend tests, web build)
├── .env.example
├── package.json                   # npm workspaces root for apps/* and packages/*
└── README.md
```

---

## 3. Database Architecture (PostgreSQL)

All timestamps stored as `TIMESTAMPTZ` in UTC; clinic schedules and `service_date` are interpreted using `clinics.timezone` (IANA string, e.g., `Asia/Kolkata`).

### Core Tables
1. **Identity & Access**
   - `users`: `id` (UUID PK), `full_name`, `email` (unique case-insensitive), `phone_e164`, `password_hash` (Argon2id), `auth_provider`, `status` (`active`, `invited`, `suspended`), `email_verified_at`.
   - `auth_sessions`: `id`, `user_id` FK, `refresh_token_hash`, `user_agent`, `ip_hash`, `expires_at`, `revoked_at`.
   - `verification_tokens`: `id`, `user_id`, `purpose` (`email_verify`, `password_reset`), `token_hash`, `expires_at`, `used_at`.
   - `device_tokens`: `id`, `user_id` FK, `platform` (`android`, `ios`), `push_token`, `device_label`, `last_seen_at`, `revoked_at`.

2. **Clinics & Tenancy**
   - `clinics`: `id`, `name`, `slug` (unique), `specialty`, `public_phone`, `public_instructions`, `owner_user_id` FK, `address_line`, `locality`, `city`, `state`, `postal_code`, `country_code`, `timezone`, `status` (`draft`, `published`, `paused`, `suspended`, `archived`).
   - `clinic_settings`: `clinic_id` PK/FK, `booking_mode`, `require_booking_approval` (default `true`), `allow_walk_ins` (default `true`), `token_prefix`, `public_tracking_enabled` (default `true`), `auto_start_on_call` (default `false`), `default_language` (`en`).
   - `clinic_operating_hours`: `id`, `clinic_id` FK, `weekday` (0–6), `opens_at`, `closes_at`, `is_closed`.
   - `clinic_schedule_exceptions`: `id`, `clinic_id` FK, `service_date`, `is_closed`, `opens_at`, `closes_at`, `reason`.
   - `clinic_memberships`: `id`, `clinic_id` FK, `user_id` FK, `role` (`owner`, `doctor`, `receptionist`, `clinic_admin`), `status` (`invited`, `active`, `suspended`, `revoked`), `permission_overrides` (JSONB), `invited_by_user_id` FK, `joined_at`. `UNIQUE(clinic_id, user_id)`.
   - `clinic_invitations`: `id`, `clinic_id` FK, `email`, `phone_e164`, `role`, `permission_overrides`, `token_hash`, `invited_by_user_id`, `status` (`pending`, `accepted`, `expired`, `revoked`), `expires_at`, `accepted_at`.

3. **Patients, Bookings & Unified Queue**
   - `patients`: `id`, `clinic_id` FK, `display_name`, `phone_e164` (nullable — optional for walk-ins), `created_via` (`online`, `qr`, `walk_in`, `staff`), `archived_at`.
   - `patient_contact_consents`: `id`, `clinic_id` FK, `patient_id` FK, `channel` (`whatsapp`, `sms`, `email`), `purpose` (`service_update`, `reminder`, `marketing`), `status` (`granted`, `denied`, `withdrawn`), `captured_at`, `source`, `evidence` (JSONB).
   - `queue_sessions`: `id`, `clinic_id` FK, `service_date` (DATE), `session_sequence` (INT default 1), `status` (`planned`, `open`, `paused`, `closed`, `cancelled`), `next_token_number` (BIGINT default 1), `queue_version` (BIGINT default 0), `opened_at`, `closed_at`, `created_by_user_id`. Partial unique index on `(clinic_id) WHERE status IN ('open', 'paused')`.
   - `booking_requests`: `id`, `clinic_id` FK, `patient_id` FK, `requested_for_date`, `source` (`web`, `qr`), `status` (`pending`, `accepted`, `rejected`, `cancelled`, `expired`), `request_token_hash` (for patient pending status view), `requested_at`, `reviewed_at`, `reviewed_by_user_id`, `review_note`, `queue_entry_id` (unique nullable FK).
   - `queue_entries`: `id`, `clinic_id` FK, `queue_session_id` FK, `patient_id` FK, `booking_request_id` (unique nullable FK), `token_number` (BIGINT), `token_label` (VARCHAR), `source` (`online`, `qr`, `walk_in`, `staff`), `status` (`waiting`, `called`, `in_consultation`, `completed`, `skipped`, `cancelled`, `no_show`), `priority` (SMALLINT default 0), `joined_at`, `called_at`, `consultation_started_at`, `completed_at`, `last_status_changed_at`, `status_changed_by_user_id`. `UNIQUE(queue_session_id, token_number)`.
   - `patient_tracking_tokens`: `id`, `queue_entry_id` FK, `token_hash` (unique index), `expires_at`, `revoked_at`, `last_used_at`.

4. **Reliability, Notifications, Audit & Administration**
   - `outbox_events`: `id`, `clinic_id` FK nullable, `aggregate_type`, `aggregate_id`, `event_type`, `event_version`, `payload` (JSONB, non-PII), `occurred_at`, `published_at`, `attempt_count`, `last_error_code`.
   - `notification_messages`: `id`, `clinic_id` FK, `queue_entry_id` FK nullable, `patient_id` FK nullable, `channel`, `template_key`, `recipient_reference`, `status` (`queued`, `sending`, `sent`, `delivered`, `failed`, `cancelled`), `provider_message_id`, `attempt_count`, `scheduled_at`, `sent_at`, `delivered_at`, `last_error_code`.
   - `notification_templates`: `id`, `clinic_id` nullable, `template_key`, `channel`, `language_code`, `body_template`, `is_active`.
   - `audit_logs`: `id`, `clinic_id` nullable, `actor_user_id` nullable, `actor_type`, `action`, `resource_type`, `resource_id`, `before_data`, `after_data`, `ip_hash`, `created_at`.
   - `idempotency_records`: `id`, `scope_key`, `idempotency_key`, `request_hash`, `response_status`, `response_body`, `expires_at`. `UNIQUE(scope_key, idempotency_key)`.
   - `analytics_events`: `id`, `event_id` (unique), `schema_version`, `event_name`, `clinic_id_hash`, `actor_id_hash`, `properties` (allowlisted non-PII JSONB), `occurred_at`.
   - `platform_admin_memberships`, `support_tickets`, `support_access_grants`, `platform_incidents`, `feature_flags`.

---

## 4. Requirement-to-Module Mapping

| Requirement Area | PRD / Spec Reference | Backend Module (`services/api/app/modules/`) | Web Surface (`apps/web/src/app/`) | Mobile Surface (`apps/mobile/app/`) |
| --- | --- | --- | --- | --- |
| Auth & Sessions | FR-001, Security §4 | `identity` | `/login`, `/register`, `/forgot-password` | `/(auth)/login` |
| Clinic Profile & Hours | FR-002, FR-003, Onboarding §5 | `clinics` | `/app/onboarding`, `/app/clinic`, `/app/settings` | `/(app)/clinic-select`, `/(app)/settings` |
| Public Booking Link & QR | FR-004, FR-005, Onboarding §7-8 | `clinics`, `patient_access` | `/app/qr`, `/c/[slug]` | Share link action |
| Staff & Permissions | FR-019, Roles Matrix | `identity`, `clinics` | `/app/team`, `/invitations/[token]` | Role-filtered UI |
| Queue Sessions & Engine | FR-008..012, FR-015..018, TRD §5 | `queue_sessions`, `queue_engine` | `/app/dashboard`, `/app/queue` | `/(app)/queue` |
| Walk-in Intake (Phone Optional) | FR-010, PRD §7.4 | `queue_engine`, `bookings` | Walk-in Modal/Drawer on `/app/queue` | `/(app)/walk-in` |
| Booking Requests & Approval | FR-006, FR-007 | `bookings`, `patient_access` | `/app/bookings`, `/c/[slug]/book` | `/(app)/requests` |
| Patient Live Tracking | FR-013, API §6.4 | `patient_access` | `/c/[slug]/status/[token]`, `/t/[token]` | N/A (Browser-only) |
| Realtime & Notifications | FR-014, TRD §6-7 | `realtime`, `notifications`, `workers` | WS client + Notification status badge | WS client + Expo Push |
| Audit & Analytics | FR-020, Analytics §4, Security §12 | `audit`, `analytics` | `/app/history`, `/app/analytics` | `/(app)/activity` |
| OS7 Platform Admin | FR-024, Admin Spec | `administration` | `/admin/*` | N/A (Web-only internal) |

---

## 5. Phase-Wise Implementation Plan

- **Phase 0 (Complete):** Documentation audit, reference index, implementation decisions, architecture, progress tracker.
- **Phase 1 (Foundation):** Monorepo bootstrap, `packages/design-tokens`, `packages/shared-types`, `packages/shared-config`, FastAPI core + healthcheck + Alembic + PostgreSQL + Redis + Docker Compose + Next.js shell + CI workflow.
- **Phase 2 (Identity & Clinic Foundation):** Argon2id auth, JWT/cookie sessions, CSRF/CORS, clinic CRUD, operating hours, memberships, RBAC permissions, onboarding wizard, protected dashboard shell.
- **Phase 3 (Queue Engine):** `queue_sessions`, `patients`, `queue_entries`, `SELECT ... FOR UPDATE` token allocator, unified queue ordering, FSM transitions, atomic `next-patient`, phone-optional walk-in, idempotency, audit logs, concurrency tests.
- **Phase 4 (Patient Booking & Tracking):** Public clinic page `/c/[slug]`, booking form, pending status link, doctor accept/reject, opaque hashed tracking tokens, `/t/[token]` privacy-safe tracking page, patient cancellation, rate limiting.
- **Phase 5 (Realtime & Notifications):** Outbox event table, ARQ worker, Redis Pub/Sub WebSocket fan-out for staff & patient channels, version-gap REST resync, WhatsApp adapter + DevMock + Meta webhook verification, Expo push registration.
- **Phase 6 (Web Product Completion):** Complete overview, live queue, booking requests, walk-in drawer, clinic profile/hours/settings, QR poster preview/download/print, team invitations, operational history & analytics, full WCAG/loading/empty/error states.
- **Phase 7 (Mobile Application):** Expo + Expo Router + TypeScript app (Android-first): auth, clinic selector, live queue home, next patient, add walk-in (phone optional), booking requests, push notifications, settings, bundle size measurement.
- **Phase 8 (Platform Administration):** Isolated `/admin/*` OS7 surface: admin auth, platform overview, clinic directory/lifecycle (pause/suspend/restore/archive), user directory, support tickets & audited access grants, monitoring & audit log viewer.
- **Phase 9 (QA & Production Readiness):** Security/IDOR tests, concurrency stress tests, E2E verification, backup/restore drill script, production deployment & smoke tests.
