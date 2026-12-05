# Docera Development Progress Tracker

**Product:** Docera — Smarter Clinic Management (An OS7 Product)  
**Allowed Statuses:** `Not Started` | `In Progress` | `Implemented` | `Tested` | `Blocked`

---

## Phase Summary

| Phase | Name | Status | Notes |
| --- | --- | --- | --- |
| Phase 0 | Documentation & Repository Audit | Tested | All 13 DOCX files & 2 logo PNGs reviewed; docs created. |
| Phase 1 | Foundation | Tested | Monorepo, design tokens, shared types, PostgreSQL, Redis, FastAPI, Next.js, CI. |
| Phase 2 | Authentication & Clinic Foundation | Tested | Argon2id, JWT + HttpOnly cookies + CSRF + Bearer, clinics, hours, RBAC, memberships. |
| Phase 3 | Queue Engine | Tested | Queue sessions, `SELECT ... FOR UPDATE` tokens, walk-ins (phone optional), FSM, idempotency. |
| Phase 4 | Patient Booking & Tracking | Tested | Public `/c/{slug}`, booking requests, approval/rejection, hashed opaque `/t/{token}` tracking. |
| Phase 5 | Real-time & Notifications | Tested | WebSockets, `queue_version` resync, Outbox, ARQ worker, WhatsApp DevMock + Meta adapter + webhook sigs. |
| Phase 6 | Web Application Completion | Tested | Dashboard, Live Queue, Bookings, QR poster, Clinic profile/hours, Team, Analytics, Settings. |
| Phase 7 | Mobile Application | Implemented | Expo Router + RN + TypeScript (`tsc --noEmit` passes); Android APK/AAB size not yet built/measured. |
| Phase 8 | Platform Administration | Tested | Isolated `/admin/*` OS7 console, clinic/user lifecycle, support tickets, audit logs, flags. |
| Phase 9 | QA & Production Readiness | Tested | Unit/Integration/Concurrency/WebSocket/E2E/Backup-Restore/Smoke checks passed; live WhatsApp BSP & EAS release build pending external credentials. |

---

## Module Progress

### 0. Discovery & Architecture Docs
- **Status:** `Tested`
- **Implemented features:** Audited all 13 `.docx` specifications and 2 PNG brand assets; created `docs/reference-index.md`, `docs/implementation-decisions.md`, `docs/architecture.md`, `docs/setup.md`, `docs/openapi.json`, `docs/development-progress.md`.
- **Pending features:** Product owner sign-off on open TBD policy items (currently using documented sensible MVP defaults).
- **Files created or changed:** `docs/reference-index.md`, `docs/implementation-decisions.md`, `docs/architecture.md`, `docs/setup.md`, `docs/openapi.json`, `docs/development-progress.md`.
- **Tests executed:** Verified extraction of all 13 `.docx` files and exported 62-path OpenAPI 3.x spec.
- **Test results:** Pass.
- **Known bugs:** None.
- **Blockers:** None.
- **Next actions:** Maintain as features evolve.

### 1. Foundation & Design System
- **Status:** `Tested`
- **Implemented features:** npm workspaces, `@docera/design-tokens` (OS7 brand palette + contrast-verified status tokens + CSS vars), `@docera/shared-types`, `@docera/shared-config`, Docker Compose, FastAPI `/health` & `/ready`, Alembic initial schema (`209589749f60`), Next.js App Router + Manrope & JetBrains Mono + official brand assets, GitHub Actions CI.
- **Pending features:** None.
- **Files created or changed:** `package.json`, `.env.example`, `.gitignore`, `README.md`, `packages/*`, `infrastructure/docker/*`, `.github/workflows/ci.yml`, `services/api/app/main.py`, `services/api/app/db/*`, `apps/web/src/components/primitives/*`.
- **Tests executed:** `pytest tests/unit/test_health.py tests/integration/test_ready.py`, `vitest run`, `tsc --noEmit`, `eslint .`, `next build`.
- **Test results:** Pass.
- **Known bugs:** None.
- **Blockers:** None.
- **Next actions:** Complete.

### 2. Authentication & Clinic Management
- **Status:** `Tested`
- **Implemented features:** Argon2id registration/login, rotating refresh tokens (`auth_sessions`), HttpOnly cookies + CSRF on web, Bearer auth on mobile, password reset tokens, clinic CRUD, draft/publish/pause, operating hours, staff invitations + acceptance, RBAC permission bundles (`owner`, `doctor`, `clinic_admin`, `receptionist` basic/queue_operator), membership revocation.
- **Pending features:** Optional SMS OTP provider when vendor is selected.
- **Files created or changed:** `services/api/app/modules/identity/*`, `services/api/app/modules/clinics/*`, `services/api/app/api/deps.py`, `services/api/app/api/v1/routers/auth.py`, `clinics.py`, `apps/web/src/app/(login|register|forgot-password|invitations|app/onboarding|app/clinic|app/team)/*`.
- **Tests executed:** `tests/unit/test_security.py`, `tests/unit/test_permissions.py`, `tests/integration/test_auth_and_clinics.py`.
- **Test results:** Pass.
- **Known bugs:** None.
- **Blockers:** None.
- **Next actions:** Complete.

### 3. Unified Queue Engine & Walk-ins
- **Status:** `Tested`
- **Implemented features:** Clinic-timezone `queue_sessions`, `SELECT ... FOR UPDATE` atomic token allocation + `UNIQUE(queue_session_id, token_number)`, phone-optional walk-in registration, unified FIFO ordering, state machine (`waiting`, `called`, `in_consultation`, `completed`, `skipped`, `no_show`, `cancelled`), atomic `next-patient` command, idempotency records, append-only audit logs.
- **Pending features:** Optional priority override UI (backend `priority` column ready).
- **Files created or changed:** `services/api/app/modules/queue_engine/*`, `services/api/app/modules/audit/*`, `services/api/app/api/v1/routers/queue.py`, `apps/web/src/app/app/queue/page.tsx`, `apps/web/src/components/queue/AddWalkInModal.tsx`.
- **Tests executed:** `tests/unit/test_queue_state_machine.py`, `tests/concurrency/test_queue_concurrency.py` (10 concurrent walk-ins + concurrent booking acceptance race).
- **Test results:** Pass (zero duplicate tokens).
- **Known bugs:** None.
- **Blockers:** None.
- **Next actions:** Complete.

### 4. Patient Booking & Tracking
- **Status:** `Tested`
- **Implemented features:** Public `/c/{slug}` clinic page (privacy-safe queue summary), booking request submission + separate WhatsApp consent capture, `/c/{slug}/status/{token}` pending view + patient cancel, doctor accept/reject, high-entropy HMAC-SHA256 hashed `patient_tracking_tokens`, `/t/{token}` live tracking view (`token_label`, `status`, `people_ahead`, `currently_called_token`, no other patient PII), Redis rate limiting.
- **Pending features:** None for MVP.
- **Files created or changed:** `services/api/app/modules/bookings/*`, `services/api/app/modules/patient_access/*`, `services/api/app/api/v1/routers/bookings.py`, `public.py`, `apps/web/src/app/c/[slug]/*`, `apps/web/src/app/t/[token]/page.tsx`.
- **Tests executed:** `tests/integration/test_queue_and_booking_flow.py`, `scripts/e2e_browser_verify.py`.
- **Test results:** Pass.
- **Known bugs:** None.
- **Blockers:** None.
- **Next actions:** Complete.

### 5. Real-time & Notifications
- **Status:** `Tested`
- **Implemented features:** Staff & patient WebSocket endpoints (`ws/queue-sessions/{id}`, `ws/track/{token}`), Redis Pub/Sub + in-process fan-out, client reconnect with backoff/jitter + version-gap REST resync, transactional `outbox_events`, ARQ worker (`app/worker.py`), `WhatsAppProvider` interface with `DevMockWhatsAppProvider` and `MetaCloudWhatsAppProvider`, HMAC webhook signature verification, notification failure isolation.
- **Pending features:** Live Meta WhatsApp Cloud API credentials & template approvals in staging/production.
- **Files created or changed:** `services/api/app/modules/realtime/publisher.py`, `services/api/app/modules/notifications/*`, `services/api/app/api/v1/routers/ws.py`, `notifications.py`, `services/api/app/worker.py`, `apps/web/src/hooks/useQueueRealtime.ts`.
- **Tests executed:** `tests/integration/test_websocket_and_admin.py`, `tests/integration/test_queue_and_booking_flow.py` (provider failure isolation + webhook HMAC verification).
- **Test results:** Pass.
- **Known bugs:** None.
- **Blockers:** External Meta BSP credentials not provisioned (expected for dev; DevMock active).
- **Next actions:** Configure Meta env vars when staging BSP account is ready.

### 6. Web Application Completion
- **Status:** `Tested`
- **Implemented features:** Full Next.js UI across landing, auth, onboarding, overview dashboard, live queue, bookings, QR poster (PNG download + print view), clinic profile/hours, settings + notification log, team invitations, and operational analytics/history.
- **Pending features:** Multi-language (Hindi/Marathi) translation files when translations are approved.
- **Files created or changed:** `apps/web/src/**/*`.
- **Tests executed:** `tsc --noEmit`, `eslint .`, `vitest run`, `next build`, `scripts/e2e_browser_verify.py`.
- **Test results:** Pass (all 22 Next.js routes built; E2E browser flow passed).
- **Known bugs:** None.
- **Blockers:** None.
- **Next actions:** Complete.

### 7. Mobile Application (React Native + Expo)
- **Status:** `Implemented`
- **Implemented features:** Expo Router app (`apps/mobile`) with Hermes enabled, `expo-secure-store` Bearer + refresh rotation, login, clinic switcher, live queue with WebSocket sync + pull-to-refresh + `Next Patient`, phone-optional walk-in screen, pending booking requests review, Expo Notifications device registration.
- **Pending features:** Android EAS release build & delivered Play Store size measurement (20–25 MB target), physical Android/iOS device E2E testing.
- **Files created or changed:** `apps/mobile/package.json`, `app.json`, `tsconfig.json`, `src/lib/*`, `app/**/*`.
- **Tests executed:** `npm --workspace=@docera/mobile run typecheck` (`tsc --noEmit`).
- **Test results:** Pass (0 TypeScript errors); runtime/APK size not yet measured in this environment.
- **Known bugs:** None known.
- **Blockers:** Android SDK / EAS Build environment required for native binary build and size measurement.
- **Next actions:** Run EAS Android preview/production build and verify AAB download size.

### 8. OS7 Platform Administration
- **Status:** `Tested`
- **Implemented features:** Separate `/admin/*` UI & `/api/v1/admin/*` routes gated by `platform_admin_memberships`, platform overview & Postgres/Redis health, clinic directory + audited suspend/restore, user directory (masked email) + suspend/reactivate, support tickets + time-bound access grants, audit log viewer, feature flags.
- **Pending features:** Subscription/billing screens (explicitly deferred post-MVP).
- **Files created or changed:** `services/api/app/modules/administration/*`, `services/api/app/api/v1/routers/admin.py`, `apps/web/src/components/layout/AdminShell.tsx`, `apps/web/src/app/admin/**/*`.
- **Tests executed:** `tests/integration/test_queue_and_booking_flow.py` (403 for non-admin, 200 for `super_admin`), `next build`.
- **Test results:** Pass.
- **Known bugs:** None.
- **Blockers:** None.
- **Next actions:** Complete.

### 9. QA & Production Readiness
- **Status:** `Tested`
- **Implemented features:** `scripts/seed_dev.py`, `scripts/smoke_test.py`, `scripts/e2e_browser_verify.py`, `scripts/export_openapi.py`, `infrastructure/deployment/backup_restore.sh`, `.github/workflows/ci.yml`.
- **Pending features:** Production cloud hosting provisioning, DPDP/legal counsel sign-off, EAS mobile release build size check.
- **Files created or changed:** `scripts/*`, `infrastructure/deployment/backup_restore.sh`, `.github/workflows/ci.yml`.
- **Tests executed:** Full backend `pytest` (16/16), `ruff check`, web `typecheck`/`lint`/`vitest`/`next build`, mobile `tsc --noEmit`, live `smoke_test.py`, Playwright `e2e_browser_verify.py`, PostgreSQL `pg_dump`/`pg_restore` drill.
- **Test results:** All executed checks passed.
- **Known bugs:** None.
- **Blockers:** None for staging; production launch requires external hosting, Meta WhatsApp approval, and legal review.
- **Next actions:** Ready for staging deployment and Android EAS build validation.
