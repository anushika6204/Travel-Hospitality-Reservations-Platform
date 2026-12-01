# TripSphere

TripSphere is a travel search and reservation platform built as a Next.js, Express, FastAPI, PostgreSQL, Redis, and Docker monorepo.

## Repository layout

- `apps/web` — Next.js App Router frontend
- `apps/api` — typed Express booking API
- `pricing` — FastAPI decimal pricing and ranking service
- `database/schema.sql` — PostgreSQL domain schema
- `docker-compose.yml` — local production-like stack
- `.github/workflows/ci.yml` — automated checks

## Prerequisites

- Node.js 20+
- Python 3.11+
- Docker optional for containers

## Local setup

```powershell
Copy-Item .env.example .env
npm install
npm run dev
```

Frontend

Booking API

Pricing API

Run each backend separately if desired:

```powershell
npm run dev --workspace=@tripsphere/api
python -m pip install -r pricing/requirements.txt
python -m uvicorn pricing.app:app --reload --port 8000
```

## Tests

```powershell
npm test --workspace=@tripsphere/api
python -m pytest pricing/test_app.py -v
npm run build
```

## Docker

Docker must be installed and running:

```powershell
docker compose up --build
docker compose down
```

This starts PostgreSQL, Redis, the web app, booking API, and pricing/search service. PostgreSQL seeds `database/schema.sql`.

## API workflow

1. `POST /api/v1/auth/dev-login` with a role to obtain a development JWT.
2. `GET /api/v1/properties?destination=Goa`
3. `POST /api/v1/holds` to lock a room for ten minutes.
4. `POST /api/v1/reservations` using the hold ID and traveler details.
5. `POST /api/v1/payments/sandbox` to record a synthetic payment result.
6. `POST /api/v1/reservations/:id/cancel` to cancel a reservation.

Use `Authorization: Bearer <token>`.

## Architecture decisions

- Express owns reservations, holds, travelers, payments, cancellations, and authorization.
- FastAPI owns stateless rate calculation and property ranking; it does not duplicate system-of-record booking data.
- PostgreSQL stores authoritative inventory and reservation state. Production confirmation should use serializable transactions or `SELECT ... FOR UPDATE` keyed by room/date.
- The in-memory API state is an educational implementation; PostgreSQL migrations define the intended durable state.
- Date-only booking boundaries use `[check_in, check_out)` overlap semantics and UTC timestamps for holds.
- JWTs are signed bearer tokens; the development login is not enabled in production.
- A hold expires after ten minutes. Expired holds are invalid and must be removed from availability calculation.
- Payment callbacks require provider signature verification and an idempotency key in a production payment integration.

## Security and operations

- Server-side Zod/Pydantic validation, Helmet/CORS, JWT authentication, and role/resource authorization.
- No real secrets or personal data are stored in the repository.
- Health endpoints: `/health` on the API and pricing service.
- Use TLS and a private database network in deployment.
- Backups: `pg_dump` and encrypted/restored backup verification.
- Monitoring: emit structured logs and correlate requests with `x-request-id`.

## Known limitations

PostgreSQL integration, Redis jobs, external sandbox callbacks, production provider verification, and deployed HTTPS/DNS are deployment checkpoints represented by configuration and schema, not live third-party credentials.
