# Docera Implementation Decisions Log

This document records all architectural, product-default, and implementation decisions made during development, distinguishing **Confirmed Requirements** from **Proposed Sensible Defaults** for unresolved TBDs in the reference documentation.

---

## Decision Categories

- **Baseline Confirmed**: Explicitly required by PRD/TRD/Master Prompt.
- **Sensible MVP Default**: Proposed engineering/product default chosen to unblock implementation for an unresolved `TBD`/`TD`/`UX` item while preserving schema/API extensibility so final product sign-off can adjust behavior cleanly.

---

## DEC-001: Monorepo Layout & Backend Package Structure
- **Category:** Baseline Confirmed + Alignment
- **Context:** `TRD §4.2` shows `backend/app/`, `TRD §19.1` shows `services/api` + `services/worker`, and Master Prompt §5 specifies `apps/{web,mobile}`, `services/api`, `packages/{design-tokens,shared-types,shared-config}`, `docs/`, `infrastructure/{docker,deployment}`, `scripts/`.
- **Decision:** Adopt the Master Prompt §5 root layout. Inside `services/api/`, organize `app/` following `TRD §4.2` (`main.py`, `api/v1/routers/`, `core/`, `modules/`, `db/`, `workers/`, `tests/`). Both the FastAPI HTTP/WS process and the ARQ background worker process run from `services/api` sharing identical SQLAlchemy models and domain services.
- **Impact:** Zero duplicated domain logic; single container image can run API or ARQ worker via different entrypoints.

## DEC-002: Authentication & Session Architecture (`TBD` / `TD-01`)
- **Category:** Sensible MVP Default
- **Context:** PRD/TRD/Onboarding leave exact auth mechanism (password vs OTP vs OAuth) open (`TD-01`), while requiring secure hashing (Argon2id if passwords used), HttpOnly cookies on web, secure token storage on mobile, and session revocation.
- **Decision:** Implement **Email + Password authentication** using **Argon2id** (`pwdlib`/`argon2-cffi`) with:
  - Short-lived JWT access tokens (15 min) + stateful rotating refresh tokens stored in `auth_sessions` in PostgreSQL (hashed at rest with SHA-256).
  - **Web clients (`apps/web`)**: Refresh & access tokens stored in `HttpOnly`, `SameSite=Lax` (and `Secure` in production) cookies, paired with explicit origin/CORS validation and CSRF token protection on cookie-authenticated mutations.
  - **Mobile clients (`apps/mobile`)**: Bearer access token + refresh token stored in `expo-secure-store`, sent via `Authorization: Bearer` header.
  - Explicit `auth_sessions` revocation on logout, password reset, account suspension, or manual session termination.
  - Pluggable email/OTP verification token table (`verification_tokens`) for email verification and password recovery (with dev console/log mock when SMTP is not configured).
- **Impact:** Works immediately with zero external IdP lock-in, satisfies both web cookie security and mobile bearer auth, and supports instant revocation.

## DEC-003: Single-Doctor vs Multi-Doctor & Staff Permissions (`TBD-08`, `TBD-09`, `TD-13`, `TD-14`, `UX-07`)
- **Category:** Sensible MVP Default (Aligned with Master Prompt §6.H)
- **Context:** Reference docs debate whether receptionist access and multi-doctor queues ship in MVP. Master Prompt §6.H explicitly requires implementing the Roles & Permissions matrix with optional receptionist access.
- **Decision:**
  - Implement full clinic-scoped `clinic_memberships` supporting roles `owner`, `doctor`, `receptionist` (with preset bundles `receptionist_basic` / `receptionist_queue_operator` or explicit `permission_overrides`), and `clinic_admin`.
  - A solo `owner` (who is also a doctor) can register, create a clinic, and operate every queue/booking/walk-in workflow with zero staff invited.
  - MVP supports **one unified queue per clinic**; multiple doctors in a clinic share access to the clinic's unified queue based on membership permissions (`TRD` future extension for per-doctor sub-queues remains clean via `queue_sessions`).
- **Impact:** Satisfies solo-doctor simplicity while delivering full permission-controlled staff support.

## DEC-004: Clinic Lifecycle Statuses (`draft`, `published`, `paused`, `suspended`, `archived`)
- **Category:** Cross-Doc Alignment
- **Context:** `Database Design §5.2` had `active/suspended/archived`; `Clinic Onboarding §15` and `Admin Panel §5.1` require `Draft → Published → Paused / Suspended → Archived`.
- **Decision:** Store `clinics.status` as `draft | published | paused | suspended | archived`. Newly created clinics start in `draft` (or immediately `published` once required fields pass and owner clicks Publish). Public `/c/{slug}` renders booking availability only when `published` (shows informative unavailable state when `paused`, and 404/unavailable when `draft`/`suspended`/`archived`).
- **Impact:** Cleanly supports onboarding preview, clinic-owner pause, and OS7 admin suspension/restoration.

## DEC-005: Queue Session Scope & Token Reset Policy (`TBD-01`, `TD-04`)
- **Category:** Sensible MVP Default
- **Context:** Token reset scope (daily vs per-session vs continuous) is marked `TBD-01` / `TD-04`.
- **Decision:**
  - Each `queue_sessions` row belongs to `(clinic_id, service_date, session_sequence)` where `service_date` is clinic-local `YYYY-MM-DD` and `session_sequence` defaults to `1` (supporting optional multiple sessions per day in future, while defaulting to one active session per clinic per local date).
  - Token numbers start at `1` (`next_token_number = 1`) for each new `queue_session` and are allocated atomically with `SELECT ... FOR UPDATE` on `queue_sessions` plus `UNIQUE(queue_session_id, token_number)` and formatted with optional `clinic_settings.token_prefix` (e.g., `1`, `2` or `A-001` if prefix set).
  - A clinic can only have one `open` or `paused` session at a time (`partial unique index` on `queue_sessions(clinic_id) WHERE status IN ('open', 'paused')`).
- **Impact:** Prevents overlapping active sessions, guarantees zero duplicate tokens under concurrency, and supports future multi-shift sessions without breaking schema.

## DEC-006: Queue State Machine & "Next Patient" Semantics (`TBD-06`, `TD-05`, `UX-02`)
- **Category:** Sensible MVP Default
- **Context:** Reference docs distinguish `waiting`, `called`, `in_consultation`, `completed`, `skipped`, `no_show`, `cancelled` and leave open whether "Next Patient" moves directly to `called` or `in_consultation`, and whether it completes the current patient atomically.
- **Decision:**
  - Support all canonical statuses: `waiting`, `called`, `in_consultation`, `completed`, `skipped`, `no_show`, `cancelled`.
  - Allowed server-validated transitions:
    - `waiting` → `called`, `in_consultation` (direct start if needed), `skipped`, `cancelled`, `no_show`
    - `called` → `in_consultation`, `skipped`, `no_show`, `waiting` (return to queue), `cancelled`
    - `in_consultation` → `completed`
    - `skipped` → `waiting` (recall to queue preserving original `joined_at` / `token_number` order), `called` (direct recall), `no_show`, `cancelled`
    - `no_show` → `waiting` (controlled audited reactivation), `cancelled`
    - `completed` & `cancelled` → terminal.
  - Provide individual commands (`/call`, `/start-consultation`, `/complete`, `/skip`, `/recall`, `/no-show`, `/cancel`) **AND** an atomic **`POST /queue-sessions/{session_id}/next-patient`** command:
    1. If an entry is currently `in_consultation` (or `called` if the clinic operates 1-step), complete it atomically (configurable or default: complete `in_consultation`; if an entry is `called` and not yet `in_consultation`, transition `called` -> `completed` if `complete_called_on_next` or require explicit start/skip—default: complete active `in_consultation` or `called` entry so solo doctors can run 1-tap `Next Patient`!).
    2. Select the next eligible `waiting` entry ordered by `(priority DESC, joined_at ASC, token_number ASC)` and transition it to `called` (or `in_consultation` if `clinic_settings.auto_start_on_call` is true; default `called` with clear "Start Consultation" and 1-tap "Next Patient" support).
    3. Enforce single active served patient (`called` or `in_consultation`) per single-doctor session unless explicitly recalling/overriding.
- **Impact:** Satisfies both fast 1-tap solo-doctor operation and granular 2-step `Called → In consultation → Completed` clinical flow.

## DEC-007: Queue Ordering Policy & Booking Approval (`TBD-02`, `TBD-03`, `TD-03`)
- **Category:** Sensible MVP Default
- **Context:** Ordering between request time vs approval time vs check-in time, and manual vs auto-confirmation are `TBD`.
- **Decision:**
  - **Booking Confirmation**: Default `clinic_settings.require_booking_approval = true` (manual doctor/staff acceptance per PRD §7.2). Also support `require_booking_approval = false` (auto-confirm on submit, allocating a token immediately inside a transaction) when explicitly enabled by the clinic owner.
  - **Ordering**: Deterministic FIFO by `(priority DESC, joined_at ASC, token_number ASC)`. `joined_at` is set when the `queue_entry` enters the active queue (approval time for manual-approval online/QR bookings; creation time for walk-ins and auto-confirmed bookings).
  - **Walk-ins**: `phone_e164` is strictly `NULL`-able; walk-ins without phone numbers join the exact same `queue_entries` table and ordering.
- **Impact:** Fair, deterministic, auditable ordering across online, QR, and walk-in patients.

## DEC-008: Patient Identity, Remote Phone Requirement & Tracking Tokens (`TBD-11`, `TBD-12`, `TD-02`)
- **Category:** Sensible MVP Default
- **Context:** Remote booking phone/OTP requirements and patient cancellation cutoff are `TBD`. Tracking tokens must be high-entropy, hashed at rest, and never reveal other patients' data.
- **Decision:**
  - Remote booking (`POST /public/clinics/{slug}/booking-requests`) requires `display_name` and `phone_e164` (validated E.164), plus explicit separate WhatsApp consent flag (`contact_consent`). OTP challenge is NOT enabled by default in MVP (kept behind a feature/setting flag and rate-limited by IP + clinic slug).
  - When a booking request is created, generate a **`request_status_token`** (high-entropy `secrets.token_urlsafe(32)`, SHA-256 hashed at rest on `booking_requests`) so the patient's browser confirmation page `/c/{slug}/status/{requestToken}` can safely poll/track pending → accepted/rejected status without exposing sequential IDs, and transition seamlessly to `/t/{trackingToken}` once accepted!
  - When a `queue_entry` is created (via booking acceptance or walk-in with tracking), generate an opaque `tracking_token` (`secrets.token_urlsafe(32)`), store only `SHA-256(tracking_token)` in `patient_tracking_tokens.token_hash`, and expose `/t/{trackingToken}` and `GET /api/v1/public/track/{tracking_token}`.
  - **Patient self-cancellation**: Patients holding a valid `request_status_token` (while `pending`) or `tracking_token` (while `waiting`) may cancel their own entry; cancellation is blocked once `called`, `in_consultation`, `completed`, or `cancelled`.
  - **Wait-time estimates**: Omitted from MVP public tracking responses (`people_ahead` and `currently_called_token` are returned).
- **Impact:** Solves the gap in the docs where a patient waiting for approval needed a secure way to check if their request was accepted without installing an app or leaking booking IDs.

## DEC-009: Real-Time Fan-out & Outbox Delivery (`TD-06`, `TD-07`)
- **Category:** Baseline Confirmed + Implementation Pattern
- **Context:** Queue mutations must commit outbox events atomically and propagate via WebSocket (`queue_version` + REST resync on gap) and ARQ workers.
- **Decision:**
  - Every queue mutation writes to `outbox_events` and `audit_logs` in the same PostgreSQL transaction and increments `queue_sessions.queue_version`.
  - After commit, an immediate in-process async publisher (when running single-instance) or Redis Pub/Sub channel (`docera:ws:session:{session_id}` and `docera:ws:track:{entry_id}`) fans out events to connected WebSocket clients across workers, while the ARQ worker polls/claims unpublished `outbox_events` as a durable safety net and processes `notification_messages` (WhatsApp, Push, Email).
  - WebSocket endpoints:
    - Staff: `WS /api/v1/ws/queue-sessions/{session_id}` (authenticated via cookie or Bearer/query ticket; verifies active clinic membership).
    - Patient: `WS /api/v1/ws/track/{tracking_token}` (authenticated via tracking token hash; receives ONLY privacy-safe `{token_label, status, people_ahead, currently_called_token, queue_status, queue_version}`).
- **Impact:** Zero lost events, horizontal-scaling ready via Redis Pub/Sub, and strict tenant/patient isolation on WebSockets.

## DEC-010: External Integrations (WhatsApp, Email, Push) & Dev Mocks (`TD-09`, `TD-10`)
- **Category:** Sensible MVP Default
- **Context:** No WhatsApp BSP, SMTP, or Expo Push credentials exist in the workspace yet. Prompt §13 requires clean adapter interfaces with clearly identified development mocks.
- **Decision:**
  - Implement provider interfaces:
    - `NotificationChannelAdapter` (`WhatsAppAdapter`, `EmailAdapter`, `PushAdapter`)
    - `DevMockWhatsAppAdapter` (records delivery state as `sent`/`delivered` in dev/test when `WHATSAPP_PROVIDER=mock`, logs non-PII `notification_id` + `template_key`, never logs phone numbers or tracking secrets)
    - `MetaCloudWhatsAppAdapter` (enabled when `WHATSAPP_PROVIDER=meta` and valid `WHATSAPP_ACCESS_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` / `WHATSAPP_WEBHOOK_SECRET` are configured)
  - Webhook verification endpoint `POST /api/v1/integrations/whatsapp/webhooks/{provider}` validates `X-Hub-Signature-256` HMAC and deduplicates by provider event ID.
- **Impact:** Full async notification pipeline works end-to-end and is testable right away, with zero fake claims of live Meta production connectivity when unconfigured.

## DEC-011: Brand Assets & Contrast-Verified Semantic Colors (`Design System §19`)
- **Category:** Sensible MVP Default + Brand Integrity
- **Context:** `Design System §19` requires contrast-tested hex values for `success`, `warning`, `danger`, `info` and preserving the official PNG logos untouched.
- **Decision:**
  - Copy the two original PNG files from `D:\Projects\Docera\Rerence docx\imgs\` untouched into `apps/web/public/brand/` and `apps/mobile/assets/brand/`. Because both PNGs have dark charcoal (`#1C1C1C`/`#202020`) backgrounds, display them inside crisp `#202020`-backed containers/header pills/badges so they integrate seamlessly onto `#FAF8F5` and `#FFFFFF` surfaces without distortion or recoloring.
  - Define contrast-verified semantic colors in `packages/design-tokens` (all ≥ 4.5:1 text contrast on `#FFFFFF` and `#FAF8F5`):
    - `success`: `#166534` (text/icon), `#DCFCE7` (soft bg), `#86EFAC` (border)
    - `warning`: `#9A5B13` (text/icon), `#FEF3C7` (soft bg), `#FCD34D` (border)
    - `danger`: `#B91C1C` (text/icon), `#FEE2E2` (soft bg), `#FCA5A5` (border)
    - `info`: `#1D4ED8` (text/icon), `#DBEAFE` (soft bg), `#93C5FD` (border)
  - Note on Primary Burnt Orange (`#C65D25`): `#C65D25` on `#FFFFFF` has ~4.18:1 contrast (passes WCAG AA large text & UI components ≥3:1; for small body text links use `#A94B1C` which achieves ~5.4:1 contrast, and white `#FFFFFF` on `#C65D25` buttons with bold 600–700 weight 15px+ or `#A94B1C` hover). Document this in `packages/design-tokens`.
- **Impact:** Preserves brand identity 100% while meeting WCAG 2.2 AA contrast expectations.

## DEC-012: Platform Admin Architecture (`Admin Panel §19`)
- **Category:** Sensible MVP Default
- **Context:** `Admin Panel §19` asks whether `/admin` is a separate Next.js app or an isolated route group.
- **Decision:** Implement OS7 Platform Administration as an **isolated route group `/admin/*`** within `apps/web` backed by dedicated `/api/v1/admin/*` endpoints and a separate `platform_admin_memberships` table (`super_admin`, `ops_admin`, `support_agent`, `readonly_analyst`). Clinic roles never grant `/admin` access, and `platform_admin` roles never bypass clinic tenant boundaries to browse raw patient PII without an audited `support_access_grant` (and no user impersonation in MVP).
- **Impact:** Clean deployment footprint while maintaining strict backend authorization isolation.

## DEC-013: Local Development Infrastructure Availability
- **Category:** Environment Observation
- **Context:** Local environment check shows Python 3.12.10, Node v24.20.0, npm 11.19.0, Git 2.55.0, and WSL (`docker-desktop` stopped). Native Windows `psql` / `redis-server` are not installed on PATH.
- **Decision:** Provide production-grade `infrastructure/docker/docker-compose.yml` (PostgreSQL 16 + Redis 7 + API + ARQ Worker + Web) for containerized execution, and check/start Docker Desktop via WSL or verify PostgreSQL/Redis connectivity during Phase 1 so all migrations, concurrency tests (`SELECT ... FOR UPDATE`), and integration tests run against real PostgreSQL and Redis (never faking PostgreSQL concurrency with SQLite!).
- **Impact:** Guarantees real PostgreSQL row-locking concurrency tests and Alembic migrations are genuinely verified.
