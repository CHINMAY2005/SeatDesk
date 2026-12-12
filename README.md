# SeatDesk — Secured Seat-Booking Desk for Intercity Bus Travel

## 1. Project Overview

**SeatDesk** is a full-stack pilot corridor operations desk and booking system for intercity bus travel. It provides real-time seat inventory tracking, short-lived seat holds with stale-hold release, simulated payment and ledger accounting, conductor boarding lifecycle enforcement, time-tiered cancellation refunds, role-based access control (`passenger`, `conductor`, `operator`), an algorithms toolkit, an offline natural-language trip/policy assistant, and a thin vanilla HTML/CSS/JavaScript browser client.

---

## 2. Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Plain HTML5, CSS3 (Flexbox & CSS Grid), Vanilla JavaScript (`fetch` Promises, DOM APIs, `localStorage`) |
| **Backend** | Python 3.11+, FastAPI, Uvicorn, Pydantic v2, PyJWT, bcrypt, python-dotenv |
| **Database** | SQLite (local development default) / PostgreSQL (Supabase production) |
| **ORM & Driver** | SQLAlchemy 2.x (`mapped_column`, `DeclarativeBase`), `psycopg[binary]` v3 |
| **Assistant Mode** | Deterministic offline parser/embedder (`mock_llm.py`, `advisories.py`) with optional `google-genai` support |

---

## 3. Features List

- **Role-Based Authentication (RBAC):** Registration (`POST /auth/register`), login (`POST /auth/login`), and profile lookup (`GET /auth/me`) using bcrypt password hashing (with safe 72-byte validation) and HS256 JWT tokens.
- **Real-Time Seat Inventory & Filtering:** Search upcoming trips (`GET /trips`) by `origin`, `destination`, `bus_type`, `max_fare`, and pagination, computing `seats_left` dynamically across active (`held`, `confirmed`, `boarded`, `completed`) bookings.
- **Seat Holds & Background Notifications:** Passengers can hold 1–6 seats (`POST /bookings`) while a FastAPI background task appends audit lines to `notifications.log` after the response is sent.
- **Dummy Payment & Financial Ledger:** Paying a held booking (`POST /bookings/{id}/pay`) confirms it and records a `charge` row in the `ledger` table.
- **Conductor Boarding Lifecycle:** Conductors and operators advance confirmed bookings strictly along `confirmed -> boarded -> completed` (`PATCH /bookings/{id}/status`).
- **Time-Tiered Cancellation & Refunds:** Passengers cancel their own `held` or `confirmed` bookings (`POST /bookings/{id}/cancel`), receiving 90% refund (`>= 24h`), 50% (`12h–24h`), or 0% (`< 12h`) relative to `DESK_NOW`.
- **Operator Desk & Stale-Hold Cleanup:** Operators view net revenue, booking counts by status, and busiest route (`GET /operator/summary`) and release unpaid holds older than 15 minutes (`POST /operator/release-stale-holds`).
- **Algorithms Toolkit & Combined Timetable:** Standard-library algorithms (`merge_sorted`, `second_highest_fare`, `duplicate_bookings`, `pairs_for_budget_nested`, `pairs_for_budget_hashed`, `cosine_similarity`) powering `GET /routes/{route_id}/timetable`.
- **Assistant Trip & Policy Search:** Free-text trip parsing (`POST /ai/search`) with Pydantic validation and bag-of-words cosine similarity advisory ranking (`GET /advisories/search`).
- **Middleware & Configurable CORS:** `X-Process-Time` request timing/logging middleware and `CORS_ORIGIN`-driven `CORSMiddleware`.

---

## 4. Local Setup Instructions

### Repository Structure
- `backend/` — FastAPI app (`main.py`), SQLAlchemy models/DB (`db.py`, `models.py`), auth (`security.py`, `schemas.py`), seed (`seed_data.py`, `load_seed.py`), SQL reports (`sql/reports.sql`), algorithms & assistant (`algo.py`, `llm_client.py`, `mock_llm.py`, `advisories.py`), `requirements.txt`, and `.env.example`
- `frontend/` — Vanilla HTML/CSS/JS client (`index.html`, `css/style.css`, `js/config.js`, `js/api.js`, `js/app.js`), `build.sh`, and `vercel.json`

### Backend Setup

```bash
cd backend

# 1. Create and activate a virtual environment
python -m venv .venv
# Linux / macOS:
source .venv/bin/activate
# Windows PowerShell:
# .venv\Scripts\Activate.ps1

# 2. Install pinned dependencies
pip install -r requirements.txt

# 3. Copy the environment template
cp .env.example .env

# 4. Initialize and seed the database (repeatable)
python load_seed.py

# 5. Start the FastAPI server
uvicorn main:app --port 8000
```

### Frontend Setup

In a second terminal:

```bash
cd frontend
python -m http.server 5500
```

Open `http://localhost:5500` in your browser (`CORS_ORIGIN` defaults to `http://localhost:5500`).

---

## 5. Environment Variables

| Variable | Default (`.env.example`) | Required | Description |
| :--- | :--- | :--- | :--- |
| `DATABASE_URL` | `sqlite:///./seatdesk.db` | Yes | SQLite path locally, or PostgreSQL/Supabase connection string in production (`postgres://` and `postgresql://` auto-route through `psycopg` v3). |
| `JWT_SECRET` | `seatdesk-dev-only-jwt-secret-key-at-least-32-chars` | Yes | Secret key used to sign/verify JWTs (minimum 32 characters). Generate a strong random secret in production. |
| `JWT_ALGORITHM` | `HS256` | No | JWT signing algorithm (defaults to `HS256`). |
| `JWT_EXPIRE_MINUTES` | `60` | No | Access token lifetime in minutes (defaults to `60`). |
| `CORS_ORIGIN` | `http://localhost:5500` | Yes | Allowed frontend origin(s), comma-separated (e.g. your deployed Vercel URL). |
| `LLM_MODE` | `mock` | No | `mock` (offline deterministic `mock_llm.py`) or `gemini` (Google Gemini API). |
| `GEMINI_API_KEY` | *(blank)* | Conditional | Required only when `LLM_MODE=gemini`. |
| `API_BASE_URL` *(Vercel)* | `http://127.0.0.1:8000` | Yes (Vercel) | Used by `frontend/build.sh` during Vercel builds to write `frontend/js/config.js`. |

---

## 6. Deployment Guide & URLs

### Database (Supabase PostgreSQL)
1. Provisioned project **`SeatDesk`** (`zujnwpvuvtkdnkrehmdk`, `ap-south-1`, `https://zujnwpvuvtkdnkrehmdk.supabase.co`) with tables (`users`, `routes`, `trips`, `bookings`, `ledger`), foreign-key indexes, RLS enabled, deterministic seed data (`20 users`, `10 routes`, `50 trips`, `110 bookings`, `102 ledger`), and synchronized `id` sequences.
2. In Supabase **Connect** (Session Pooler for IPv4 compatibility on Render), copy the PostgreSQL connection string (`postgresql://postgres.<ref>:<password>@aws-0-ap-south-1.pooler.supabase.com:5432/postgres`).
3. If re-seeding from `backend/` locally, run `python load_seed.py` (which automatically updates primary-key sequences via `setval` so new bookings start cleanly after `id=110`).

### Backend Deployment on Render
1. Connect your GitHub account to Render and create a **New Web Service** from `CHINMAY2005/SeatDesk`.
2. Set **Root Directory** to `backend`.
3. Set **Build Command** to: `pip install -r requirements.txt`
4. Set **Start Command** to: `uvicorn main:app --host 0.0.0.0 --port $PORT`
5. Add environment variables in Render: `DATABASE_URL` (Supabase Session Pooler URI), `JWT_SECRET`, `JWT_ALGORITHM=HS256`, `JWT_EXPIRE_MINUTES=60`, `CORS_ORIGIN=https://seatdesk-frontend-sage.vercel.app,http://localhost:5500`, `LLM_MODE=mock`, and optionally `GEMINI_API_KEY`.
6. Deploy and verify `GET /health` returns `{"status": "ok"}`.

### Frontend Deployment on Vercel
1. Linked `CHINMAY2005/SeatDesk` (`main` branch, **Root Directory** `frontend`) to Vercel project `seatdesk-frontend` (`sh build.sh`, Output Directory `.`).
2. Once the Render backend URL is live, set Vercel's `API_BASE_URL` environment variable to `<your-render-backend-url>` and redeploy so `frontend/build.sh` embeds it into `js/config.js`.

### Deployment URLs

| Service | URL | Notes |
| :--- | :--- | :--- |
| **Frontend (Vercel)** | `https://seatdesk-frontend-sage.vercel.app` | Live on Vercel (`seatdesk-frontend`) |
| **Database (Supabase)** | `https://zujnwpvuvtkdnkrehmdk.supabase.co` | Postgres project `SeatDesk` (`ap-south-1`), seeded & RLS enabled |
| **Backend (Render)** | `<RENDER_BACKEND_URL>` *(pending Render creation)* | FastAPI server root & health check (`/`, `/health`) |
| **API Docs (Swagger UI)** | `<RENDER_BACKEND_URL>/docs` *(local: `http://127.0.0.1:8000/docs`)* | OpenAPI interactive documentation |

---

## 7. Demo Account Credentials

All seeded accounts use the password **`SeatDesk@2026`**:

| Role | Email | Notes |
| :--- | :--- | :--- |
| **Operator** | `ops.manager@seatdesk.test` | Full access to `/operator/summary`, `/operator/release-stale-holds`, `/bookings` |
| **Operator** | `ops.lead@seatdesk.test` | Operator desk access |
| **Conductor** | `conductor.one@seatdesk.test` | Allowed to update boarding status (`PATCH /bookings/{id}/status`) |
| **Conductor** | `conductor.two@seatdesk.test` | Allowed to update boarding status |
| **Passenger** | `aarav@mail.test` | Search, hold seats, pay, cancel own bookings (`id=5`) |
| **Passenger** | `diya@mail.test` | Search, hold seats, pay, cancel own bookings (`id=6`) |
| **Passenger** | `kabir@mail.test`, `rohan@mail.test`, `dev@mail.test`, `ishaan@mail.test` | Additional seeded passengers (`ids 7–20`) |

---

## 8. API Endpoints & Algorithms Reference

### Endpoints

| Method & Path | Role | Success | Failure Cases |
| :--- | :--- | :--- | :--- |
| `GET /` & `GET /health` | Anyone | `200 {"status": "ok"}` | — |
| `POST /auth/register` | Anyone | `201 {access_token, token_type}` | `400` duplicate email; `422` invalid input / password `<8` chars or `>72` bytes |
| `POST /auth/login` | Anyone | `200 {access_token, token_type}` | `401` (`Wrong email or password`) |
| `GET /auth/me` | Signed-in user | `200 {id, email, full_name, role}` | `401` missing, invalid, tampered, or expired token |
| `GET /trips` | Anyone | `200 {items, total, page, limit}` | `422` invalid query parameters |
| `GET /trips/{trip_id}` | Anyone | `200` trip object | `404` unknown trip |
| `POST /bookings` | `passenger` | `201` held booking | `401`, `403`, `404`, `400` departed/insufficient seats, `422` seats not in `1..6` |
| `GET /bookings` | `passenger` (own), `operator` (all) | `200 {items, total, page, limit}` | `401`; `403` for `conductor` |
| `POST /bookings/{booking_id}/pay` | `passenger` (owner) | `200` confirmed booking | `401`, `403`, `404`, `400` not `held` |
| `PATCH /bookings/{booking_id}/status` | `operator`, `conductor` | `200` updated booking | `401`, `403`, `404`, `400` invalid transition, `422` invalid status |
| `POST /bookings/{booking_id}/cancel` | `passenger` (owner) | `200 {id, status, refund_inr}` | `401`, `403`, `404`, `400` not cancellable |
| `GET /operator/summary` | `operator` | `200` revenue, status counts, busiest route | `401`, `403` |
| `POST /operator/release-stale-holds` | `operator` | `200 {released, booking_ids}` | `401`, `403` |
| `GET /routes/{route_id}/timetable` | Anyone | `200` merged operator schedule | `404` unknown route; `422` missing operator params |
| `POST /ai/search` | Anyone | `200 {parsed, total, trips}` | `422` invalid body; `502` empty/invalid model reply |
| `GET /advisories/search` | Anyone | `200` ranked advisories | `422` `q` `<3` chars or `top_k` outside `1..8` |

### Algorithms Complexity (`algo.py`)

| Function | Time Complexity | Measured Counts (50-Trip Fares) | Notes |
| :--- | :--- | :--- | :--- |
| `merge_sorted(a, b, key)` | `O(n + m)` | — | Two-pointer merge; ties pick from `a` first. |
| `second_highest_fare(fares)` | `O(n)` | — | Single pass tracking top two distinct fares. |
| `duplicate_bookings(bookings)` | `O(n + d log d)` | — | Hash-map frequency pass + sort of duplicate pairs. |
| `pairs_for_budget_nested(fares, budget)` | `O(n^2)` | `1225` comparisons | Nested `i < j` pair scan (`50 * 49 / 2`). |
| `pairs_for_budget_hashed(fares, budget)` | `O(n)` pass | `50` lookups | Hash lookup of `budget - fare` in `O(1)` average time independent of list length. |

---

## 9. Post-Deployment Testing & Local Verification Log

### Post-Deployment Testing Checklist
- [ ] Verify `<RENDER_BACKEND_URL>/health` returns `200 {"status": "ok"}` and `/docs` loads.
- [ ] Open `https://seatdesk-frontend-sage.vercel.app` (after setting `API_BASE_URL` and redeploying) and verify `GET /trips` populates trip cards with zero CORS console errors.
- [ ] Test invalid login (`diya@mail.test` / wrong password -> `Wrong email or password`) and valid login (`SeatDesk@2026` -> `Logged in as diya@mail.test` + JWT in `localStorage`).
- [ ] Hold a seat on a trip (`POST /bookings` -> `201`), confirm `seats_left` decrements on reload, pay (`POST /bookings/{id}/pay`), and cancel (`POST /bookings/{id}/cancel`).
- [ ] Sign in as `ops.manager@seatdesk.test` and verify `GET /operator/summary` reflects revenue and booking status counts accurately.
- [ ] Test `/ai/search` (`Pune to Goa under 800`) and `/advisories/search?q=refund+for+cancelling+a+ticket`.

### Local Verification Summary (Observed)
- **Part A (`backend/load_seed.py` & `backend/sql/reports.sql`):** Repeatable seed prints `loaded: users=20 routes=10 trips=50 bookings=110 ledger=102`; all `R1`–`R5` SQL reports match reference outputs (`R1` 10 routes, `R2` `AC Seater 67750` & `AC Sleeper 70000`, `R3` trips `13, 17, 20, 50`, `R4` 12 stale holds, `R5` `charge 90 / 195670` & `refund 12 / 12965`); `INNER JOIN` returns `46` trips while `COUNT(*)` on `LEFT JOIN` would return `1`.
- **Part B (`W01`–`W28`, Tampered JWT, CORS):** All 28 walkthrough steps passed against live `uvicorn`; tampered JWT returned `401`; `notifications.log` recorded `booking 111:`; post-W28 ledger held `105` rows (`14` refunds); CORS preflight returned `200` for `http://localhost:5500` and `400 Disallowed CORS origin` for `http://evil.test`.
- **Part C (`C1`–`C4`):** All unit & seed checks (`1500`, `[(6, 15), (15, 48), (18, 47), (20, 43)]`, `1225` vs `50`), `/routes/1/timetable`, `/ai/search` (including `502` cases), `cosine_similarity` unit tests, and `/advisories/search` rankings passed.
- **Part D (`frontend/`):** Headless Chromium verified `F1` (`40 trips found` and `10` `.trip-card` elements); static DOM/CSS/JS checks and live API sequence backing `F2`–`F10` passed.

---

## 10. Known Limitations

- **Fixed Desk Clock:** Booking expiry, departure checks, and refund windows evaluate against `DESK_NOW` (`2026-12-01 09:00:00`) from `seed_data.py` rather than live wall-clock time so behavior remains deterministic.
- **Simulated Payment Gateway:** `POST /bookings/{id}/pay` is a mock confirmation step without real payment processor integration.
- **Offline Mock Assistant Default:** `LLM_MODE=mock` uses keyword/regex parsing (`mock_llm.py`) and hashed bag-of-words vectors unless switched to `LLM_MODE=gemini` with a `GEMINI_API_KEY`.
- **Interactive Browser Steps (`F2`–`F10`):** Full interactive Chrome click/form verification (`F2`–`F10`) was not automated in this session because `chrome_devtools` MCP was not connected, and Render backend URL remains a placeholder until deployed.
