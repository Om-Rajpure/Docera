# Docera Local & Environment Setup Guide

**Product:** Docera — Smarter Clinic Management (An OS7 Product)

## Prerequisites
- **Python 3.12+**
- **Node.js 22+ & npm 10+**
- **PostgreSQL 16** and **Redis 7** (via Docker / Podman Compose or local install)

## 1. Environment Variables
Copy the root example file to `.env`:
```bash
cp .env.example .env
```
Do not commit `.env` or real provider secrets. Separate development, staging, and production `.env` configurations.

## 2. Start PostgreSQL and Redis
Using Docker Compose / Podman Compose:
```bash
docker compose -f infrastructure/docker/docker-compose.yml up -d postgres redis
```
Create the test database (for running pytest integration & concurrency suites):
```bash
docker exec docera-postgres psql -U docera -d docera -c "CREATE DATABASE docera_test;"
```

## 3. Backend API & Database Migrations (`services/api`)
```bash
cd services/api
python -m venv .venv
# Windows: .venv\Scripts\activate  |  Linux/macOS: source .venv/bin/activate
pip install -e ".[dev]"
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```
API health checks:
- `GET http://localhost:8000/health`
- `GET http://localhost:8000/ready` (verifies live PostgreSQL + Redis connections)
- OpenAPI Docs: `http://localhost:8000/api/docs`

## 4. Background Worker (ARQ)
In a separate terminal inside `services/api` (with `.venv` active):
```bash
arq app.worker.WorkerSettings
```

## 5. Web Frontend (`apps/web`)
From repository root:
```bash
npm install
npm run dev:web
```
Opens at `http://localhost:3000`.

## 6. Mobile Application (`apps/mobile`)
From `apps/mobile`:
```bash
npm install
npx expo start
```
For Android emulator, `.env.example` sets `EXPO_PUBLIC_API_URL=http://10.0.2.2:8000/api/v1`. For a physical device, set your machine's LAN IP.

## 7. External Integrations
- **WhatsApp:** Defaults to `WHATSAPP_PROVIDER=mock` (`DevMockWhatsAppAdapter`), which logs redacted notification attempts and records delivery state locally without external credentials. Set `WHATSAPP_PROVIDER=meta` with Meta Cloud API credentials in staging/production.
- **Email:** Defaults to `EMAIL_PROVIDER=mock`, logging verification/reset notices safely in dev without sending external email. Set `EMAIL_PROVIDER=smtp` for live SMTP.
- **Push Notifications:** Uses `EXPO_PUSH_ACCESS_TOKEN` when configured; safely no-ops in local dev when unset.

## 8. Running Tests & Linters
```bash
# Backend
cd services/api
ruff check app tests
pytest -v

# Web & Shared Packages
npm run typecheck:packages
npm run typecheck:web
npm run lint:web
npm run test:web
npm run build:web
```
