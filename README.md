# SeatDesk — Secured Seat-Booking Desk for Intercity Bus Travel

Backend REST API (`backend/`), deterministic seed & SQL reports (`backend/sql/reports.sql`), algorithms toolkit, offline assistant layer, and plain HTML/CSS/JavaScript browser client (`frontend/`).

---

## 1. Run

Run these commands in order from a clean clone (`Python 3.11+`):

```bash
# 1. Enter the backend directory and create/activate a virtual environment
cd backend
python -m venv .venv
# Linux / macOS:
source .venv/bin/activate
# Windows PowerShell:
# .venv\Scripts\Activate.ps1

# 2. Install pinned Python dependencies
pip install -r requirements.txt

# 3. Copy the runnable development environment file
cp .env.example .env

# 4. Initialize and seed the database (repeatable)
python load_seed.py

# 5. Start the FastAPI server
uvicorn main:app --port 8000
```

In a second terminal from the repository root, serve the browser client:

```bash
cd frontend
python -m http.server 5500
```

Open `http://localhost:5500` in your browser (use `localhost`, not `127.0.0.1`, to match the default `CORS_ORIGIN`). Interactive API docs are at `http://127.0.0.1:8000/docs`.

### Demo Accounts (Password: `SeatDesk@2026`)
- **Operator:** `ops.manager@seatdesk.test`, `ops.lead@seatdesk.test`
- **Conductor:** `conductor.one@seatdesk.test`, `conductor.two@seatdesk.test`
- **Passenger:** `aarav@mail.test`, `diya@mail.test`, `kabir@mail.test`, `rohan@mail.test`, `dev@mail.test`, `ishaan@mail.test` (all 16 passengers `ids 5–20`, or create a new passenger account via the UI / `POST /auth/register`)

---

## 2. Configuration

Environment variables are loaded from `backend/.env` using `python-dotenv`. `backend/.env.example` provides working local defaults with no real secrets:

| Key | Default in `.env.example` | Description |
| :--- | :--- | :--- |
| `DATABASE_URL` | `sqlite:///./seatdesk.db` | SQLAlchemy database URL. Defaults to local SQLite `sqlite:///./seatdesk.db` when unset. |
| `JWT_SECRET` | `seatdesk-dev-only-jwt-secret-key-at-least-32-chars` | HS256 JWT signing secret (at least 32 characters to avoid `InsecureKeyLengthWarning`). |
| `JWT_ALGORITHM` | `HS256` | JWT signing algorithm (defaults to `HS256`). |
| `JWT_EXPIRE_MINUTES` | `60` | Token expiration lifetime in minutes (uses real wall-clock UTC time). |
| `CORS_ORIGIN` | `http://localhost:5500` | Comma-separated allowed browser origin(s) for CORS. |
| `LLM_MODE` | `mock` | Trip-parser mode: `mock` (offline `mock_llm.py`) is the default; `gemini` uses Google's hosted model. |
| `GEMINI_API_KEY` | *(blank)* | Optional Gemini API key, only needed when `LLM_MODE=gemini`. |

### Switching to a Hosted Database or Hosted Model

- **PostgreSQL (optional):** Set `DATABASE_URL` in `backend/.env` to a PostgreSQL URI (`postgres://` and `postgresql://` are automatically normalized to `postgresql+psycopg://` in `backend/db.py`; `psycopg[binary]` is included in `backend/requirements.txt`). Because `load_seed.py` inserts explicit primary-key `id` values, PostgreSQL serial sequences must be advanced after loading (`load_seed.py` runs this automatically when `engine.dialect.name == "postgresql"`, or run manually per table):
  ```sql
  SELECT setval(pg_get_serial_sequence('users', 'id'), (SELECT MAX(id) FROM users));
  SELECT setval(pg_get_serial_sequence('routes', 'id'), (SELECT MAX(id) FROM routes));
  SELECT setval(pg_get_serial_sequence('trips', 'id'), (SELECT MAX(id) FROM trips));
  SELECT setval(pg_get_serial_sequence('bookings', 'id'), (SELECT MAX(id) FROM bookings));
  SELECT setval(pg_get_serial_sequence('ledger', 'id'), (SELECT MAX(id) FROM ledger));
  ```
- **Hosted Gemini model (optional):** Install `google-genai`, set `LLM_MODE=gemini`, and set `GEMINI_API_KEY` in `backend/.env` (never commit `.env`).
- **Frontend API base URL:** `frontend/js/config.js` defaults `API_BASE` to `http://127.0.0.1:8000` for local runs (and `frontend/build.sh` reads `API_BASE_URL` when deployed).

---

## 3. Endpoint Table

| Method and Path | Role | Success | Failure Cases |
| :--- | :--- | :--- | :--- |
| `GET /health` (and `GET /`) | Anyone | `200 {"status": "ok"}` | — |
| `POST /auth/register` | Anyone | `201 {"access_token", "token_type"}` | `400` email already registered; `422` password `< 8` chars or `> 72` bytes, or missing field |
| `POST /auth/login` | Anyone | `200 {"access_token", "token_type"}` | `401` `{"detail": "Wrong email or password"}` (unknown email, wrong password, or `> 72` bytes) |
| `GET /auth/me` | Any signed-in user | `200 {id, email, full_name, role}` | `401` missing, invalid, tampered, or expired token |
| `GET /trips` | Anyone | `200 {items, total, page, limit}` | `422` invalid `max_fare` (`<= 0`), `page` (`< 1`), or `limit` (`< 1` or `> 50`) |
| `GET /trips/{trip_id}` | Anyone | `200` single trip | `404` unknown trip |
| `POST /bookings` | `passenger` | `201` new `held` booking | `401` unauthenticated; `403` wrong role; `404` unknown trip; `400` departed or insufficient seats; `422` seats not in `1..6` |
| `GET /bookings` | `passenger` (own), `operator` (all) | `200 {items, total, page, limit}` | `401` unauthenticated; `403` for `conductor` |
| `POST /bookings/{booking_id}/pay` | `passenger` (owner) | `200` booking (`confirmed`) | `401` unauthenticated; `403` not owner / wrong role; `404` unknown booking; `400` not `held` |
| `PATCH /bookings/{booking_id}/status` | `operator`, `conductor` | `200` booking (`boarded` / `completed`) | `401` unauthenticated; `403` other roles; `404` unknown booking; `400` invalid transition; `422` status not `boarded` or `completed` |
| `POST /bookings/{booking_id}/cancel` | `passenger` (owner) | `200 {id, status: "cancelled", refund_inr}` | `401` unauthenticated; `403` not owner / wrong role; `404` unknown booking; `400` not `held` or `confirmed` |
| `GET /operator/summary` | `operator` | `200 {revenue_inr, bookings_by_status, busiest_route, busiest_route_seats}` | `401` unauthenticated; `403` other roles |
| `POST /operator/release-stale-holds` | `operator` | `200 {released, booking_ids}` | `401` unauthenticated; `403` other roles |
| `GET /routes/{route_id}/timetable` | Anyone | `200` merged list `[{trip_id, operator, departure_at}]` | `404` unknown route; `422` missing `operator_a` or `operator_b` |
| `POST /ai/search` | Anyone | `200 {parsed, total, trips}` | `422` invalid body; `502` empty or invalid model reply |
| `GET /advisories/search` | Anyone | `200` ranked `[{id, title, score}]` | `422` `q` missing / `< 3` chars, or `top_k` outside `1..8` |

---

## 4. Algorithms

Implemented in `backend/algo.py` using only the Python standard library:

| Function | Time Complexity | Measured Counts (50-Trip Fares) | Approach |
| :--- | :--- | :--- | :--- |
| `merge_sorted(a, b, key)` | `O(n + m)` | — | Two pointers in one pass; equal keys take from `a` first without `sort`/`sorted`. |
| `second_highest_fare(fares)` | `O(n)` | — | One pass tracking largest and second-largest distinct fares; returns `None` if fewer than two distinct values exist. |
| `duplicate_bookings(bookings)` | `O(n + d log d)` | — | One pass counting `(passenger_id, trip_id)` occurrences in a dictionary, then sorting the `d` duplicate pairs. |
| `pairs_for_budget_nested(fares, budget)` | `O(n^2)` | `1225` comparisons (`50 * 49 / 2`) | Two nested loops over pairs `(i, j)` with `i < j`. |
| `pairs_for_budget_hashed(fares, budget)` | `O(n)` pass (+ `O(k log k)` sort of `k` pairs) | `50` lookups | One pass storing earlier indices per fare in a dict and looking up `budget - fare`, then sorting the output pairs. |

A dictionary lookup does not grow with the list's length because Python hashes the complement key (`budget - fare`) to jump directly to its bucket in `O(1)` average time regardless of how many fares have been seen.

---

## 5. Verification Log

### Part A — Seed Loader & SQL Reports (`R1`–`R5`)

`python load_seed.py` run twice in succession:

```text
loaded: users=20 routes=10 trips=50 bookings=110 ledger=102
loaded: users=20 routes=10 trips=50 bookings=110 ledger=102
```

Outputs of `backend/sql/reports.sql` on `seatdesk.db`:

```text
-- R1 --
origin | destination | bookings | seats | amount_inr
Bengaluru | Chennai | 6 | 24 | 16440
Chennai | Bengaluru | 9 | 21 | 12230
Bengaluru | Hyderabad | 11 | 27 | 33070
Hyderabad | Bengaluru | 7 | 21 | 27900
Pune | Mumbai | 8 | 21 | 6620
Mumbai | Pune | 10 | 29 | 9730
Mumbai | Goa | 7 | 17 | 15450
Goa | Mumbai | 16 | 38 | 37440
Pune | Goa | 8 | 24 | 22100
Hyderabad | Pune | 10 | 18 | 14220

-- R2 --
bus_type | amount_inr
AC Seater | 67750
AC Sleeper | 70000

-- R3 --
id | origin | destination | bookings
13 | Bengaluru | Hyderabad | 0
17 | Hyderabad | Bengaluru | 0
20 | Hyderabad | Bengaluru | 0
50 | Hyderabad | Pune | 0

-- R4 --
id | created_at
8 | 2026-12-01 08:40:00
11 | 2026-12-01 08:02:00
14 | 2026-12-01 08:34:00
25 | 2026-12-01 08:02:00
28 | 2026-12-01 08:07:00
58 | 2026-12-01 08:41:00
63 | 2026-12-01 08:44:00
78 | 2026-12-01 08:29:00
104 | 2026-12-01 08:36:00
105 | 2026-12-01 08:09:00
106 | 2026-12-01 08:20:00
107 | 2026-12-01 08:21:00

-- R5 --
entry_type | entries | amount_inr
charge | 90 | 195670
refund | 12 | 12965
```

**R3 Interpretation:**
An `INNER JOIN` between `trips` and `bookings` returns `46` of the `50` trips (excluding the four trips with zero bookings). Using `COUNT(*)` instead of `COUNT(b.id)` in R3 would report `1` for each of those four empty trips, because the `LEFT JOIN` emits one `NULL`-padded row per unmatched trip and `COUNT(*)` counts rows whereas `COUNT(b.id)` ignores `NULL` booking IDs.

---

### Part B — Walkthrough (`W01`–`W28`), Tampered JWT & CORS Evidence

Run in order against a freshly seeded database (`uvicorn main:app --port 8000`):

```text
[W01] GET /health -> 200
{"status": "ok"}

[W02] POST /auth/login (aarav@mail.test wrong password) -> 401
{"detail": "Wrong email or password"}

[W03] GET /auth/me (aarav) -> 200
{"id": 5, "email": "aarav@mail.test", "full_name": "Aarav Rao", "role": "passenger"}

[TAMPERED_JWT] GET /auth/me (altered JWT signature) -> 401
{"detail": "Invalid or expired token"}

[W04] GET /auth/me (no token) -> 401
{"detail": "Not authenticated"}

[W05] POST /auth/register {"email": "new.user@mail.test", "password": "Passw0rd!", "full_name": "New User"} -> 201
{"access_token": "<jwt>", "token_type": "bearer"}

[W06] POST /auth/register (new.user@mail.test again) -> 400
{"detail": "Email already registered"}

[W07] POST /auth/register (password="short") -> 422
{"detail": [{"type": "string_too_short", "loc": ["body", "password"], "msg": "String should have at least 8 characters", "input": "short", "ctx": {"min_length": 8}}]}

[W08] GET /trips -> 200 (X-Process-Time: 0.008883)
total=40, page=1, limit=10, ids=[2, 3, 4, 5, 7, 8, 9, 10, 12, 13]
first item={"id": 2, "origin": "Bengaluru", "destination": "Chennai", "operator": "Highway Kings", "departure_at": "2026-12-01 18:00:00", "bus_type": "AC Sleeper", "fare_inr": 920, "seats_left": 26}

[W09] GET /trips?origin=Pune&destination=Goa -> 200
total=4, ids=[42, 43, 44, 45]

[W10] GET /trips?max_fare=600 -> 200
total=12, ids=[5, 8, 9, 10, 22, 23, 24, 25, 27, 28]

[W11] GET /trips?origin=pune&destination=goa&max_fare=800 -> 200
total=2, ids=[42, 43]

[W12] GET /trips?page=2&limit=15 -> 200
total=40, page=2, limit=15, ids=[20, 22, 23, 24, 25, 27, 28, 29, 30, 32, 33, 34, 35, 37, 38]

[W13] GET /trips?max_fare=0 -> 422; GET /trips?limit=51 -> 422

[W14] GET /trips/22 -> 200
{"id": 22, "origin": "Pune", "destination": "Mumbai", "operator": "Highway Kings", "departure_at": "2026-12-01 18:00:00", "bus_type": "AC Seater", "fare_inr": 280, "seats_left": 35}
GET /trips/999 -> 404 {"detail": "Trip not found"}

[W15] GET /operator/summary (aarav) -> 403
{"detail": "Insufficient permissions"}

[W16] GET /operator/summary (ops.manager@seatdesk.test) -> 200
{"revenue_inr": 182705, "bookings_by_status": {"cancelled": 18, "completed": 16, "confirmed": 62, "held": 14}, "busiest_route": "Goa to Mumbai", "busiest_route_seats": 38}

[W17] POST /operator/release-stale-holds (ops.manager) -> 200
{"released": 12, "booking_ids": [8, 11, 14, 25, 28, 58, 63, 78, 104, 105, 106, 107]}
POST /operator/release-stale-holds (again) -> 200
{"released": 0, "booking_ids": []}

[W18] GET /operator/summary (ops.manager) -> 200
{"revenue_inr": 182705, "bookings_by_status": {"cancelled": 30, "completed": 16, "confirmed": 62, "held": 2}, "busiest_route": "Goa to Mumbai", "busiest_route_seats": 34}

[W19] POST /bookings {"trip_id": 22, "seats": 3} (aarav) -> 201
{"id": 111, "trip_id": 22, "passenger_id": 5, "seats": 3, "amount_inr": 840, "status": "held", "created_at": "2026-12-01 09:00:00"}
notifications.log: booking 111: trip=22 passenger=5 seats=3 amount_inr=840 status=held
GET /trips/22 -> 200 seats_left=32

[W20] Invalid bookings:
- seats=0 (aarav) -> 422
- seats=7 (aarav) -> 422
- trip_id=999 (aarav) -> 404 {"detail": "Trip not found"}
- trip_id=1 departed (aarav) -> 400 {"detail": "Trip has already departed"}
- valid body (ops.manager) -> 403 {"detail": "Insufficient permissions"}
- valid body (no token) -> 401 {"detail": "Not authenticated"}

[W21] POST /bookings {"trip_id": 15, "seats": 6} (aarav) x4 -> 201 (ids 112, 113, 114, 115; amount_inr=8940 each)
GET /trips/15 -> 200 seats_left=0
POST /bookings {"trip_id": 15, "seats": 1} -> 400 {"detail": "Not enough seats available: 0 seats are left"}

[W22] POST /bookings/111/pay:
- (diya) -> 403 {"detail": "Not your booking"}
- (aarav) -> 200 {"id": 111, "status": "confirmed", ...}
- (aarav again) -> 400 {"detail": "Only held bookings can be paid"}

[W23] GET /operator/summary (ops.manager) -> 200
{"revenue_inr": 183545, "bookings_by_status": {"cancelled": 30, "completed": 16, "confirmed": 63, "held": 6}, "busiest_route": "Bengaluru to Hyderabad", "busiest_route_seats": 47}

[W24] PATCH /bookings/111/status & cancel:
- (aarav) {"status": "boarded"} -> 403
- (conductor.one) {"status": "completed"} -> 400 {"detail": "Cannot move booking from confirmed to completed"}
- (conductor.one) {"status": "held"} -> 422
- (conductor.one) {"status": "boarded"} -> 200 status="boarded"
- (conductor.one) {"status": "boarded"} -> 400 {"detail": "Cannot move booking from boarded to boarded"}
- (conductor.one) {"status": "completed"} -> 200 status="completed"
- POST /bookings/111/cancel (aarav) -> 400 {"detail": "Booking cannot be cancelled"}

[W25] Cancellations:
- POST /bookings/3/cancel (dev) -> 200 {"id": 3, "status": "cancelled", "refund_inr": 740}
- POST /bookings/18/cancel (ishaan) -> 200 {"id": 18, "status": "cancelled", "refund_inr": 2034}
- POST /bookings/1/cancel (rohan) -> 200 {"id": 1, "status": "cancelled", "refund_inr": 0}
- POST /bookings/1/cancel (rohan again) -> 400 {"detail": "Booking cannot be cancelled"}
- POST /bookings/6/cancel (kabir) -> 200 {"id": 6, "status": "cancelled", "refund_inr": 0}
- POST /bookings/2/cancel (rohan) -> 403 {"detail": "Not your booking"}

[W26] GET /bookings?status=held (ops.manager) -> 200
total=5, ids=[38, 112, 113, 114, 115]

[W27] GET /bookings:
- (aarav) -> 200 total=15, page 1 ids=[22, 27, 28, 35, 41, 62, 72, 82, 91, 106]
- (conductor.one) -> 403
- (ops.manager) -> 200 total=115

[W28] GET /operator/summary (ops.manager) -> 200
{"revenue_inr": 180771, "bookings_by_status": {"cancelled": 34, "completed": 17, "confirmed": 59, "held": 5}, "busiest_route": "Bengaluru to Hyderabad", "busiest_route_seats": 45}

Post-W28 ledger: 105 rows total (14 refunds)
```

**CORS Preflight Evidence:**

```text
OPTIONS /bookings (Origin: http://localhost:5500, Access-Control-Request-Method: POST) -> 200
access-control-allow-origin: http://localhost:5500
access-control-allow-methods: DELETE, GET, HEAD, OPTIONS, PATCH, POST, PUT, QUERY

OPTIONS /bookings (Origin: http://evil.test, Access-Control-Request-Method: POST) -> 400
Disallowed CORS origin
(no access-control-allow-origin header present)
```

---

### Part C — Algorithms & Assistant Checkpoints (`C1`–`C4`)

```text
C1 Unit & Seed Checkpoints:
merge_sorted([360, 540, 1320], [375, 540, 900]) -> [360, 375, 540, 540, 900, 1320]
merge_sorted([], [5]) -> [5]
merge_sorted([(1, 'a'), (2, 'a')], [(1, 'b'), (2, 'b')], key=lambda t: t[0]) -> [(1, 'a'), (1, 'b'), (2, 'a'), (2, 'b')]
second_highest_fare([920, 700, 920, 690, 700]) -> 700
second_highest_fare([500, 500]) -> None
second_highest_fare([]) -> None
duplicate_bookings([...]) -> [(1, 2)]
second_highest_fare(seed 50 trips) -> 1500 (max=1530)
duplicate_bookings(seed bookings) -> [(6, 15), (15, 48), (18, 47), (20, 43)]
pairs_for_budget_nested(fares, 1000) -> ([(0, 25), (2, 24), (23, 42), (27, 42)], 1225)
pairs_for_budget_hashed(fares, 1000) -> ([(0, 25), (2, 24), (23, 42), (27, 42)], 50)
pairs_for_budget_nested(fares, 1500) -> ([(0, 34), (2, 33), (17, 29), (20, 30), (20, 43), (25, 40), (35, 45), (35, 47), (42, 44), (45, 46), (46, 47)], 1225)
pairs_for_budget_hashed(fares, 1500) -> ([(0, 34), (2, 33), (17, 29), (20, 30), (20, 43), (25, 40), (35, 45), (35, 47), (42, 44), (45, 46), (46, 47)], 50)

C2 Combined Timetable (fresh DB):
GET /routes/1/timetable?operator_a=Coastline%20Express&operator_b=Highway%20Kings -> 200
[{"trip_id": 2, "operator": "Highway Kings", "departure_at": "2026-12-01 18:00:00"}, {"trip_id": 3, "operator": "Coastline Express", "departure_at": "2026-12-02 06:15:00"}, {"trip_id": 4, "operator": "Highway Kings", "departure_at": "2026-12-02 21:45:00"}, {"trip_id": 5, "operator": "Coastline Express", "departure_at": "2026-12-03 10:00:00"}]
GET /routes/1/timetable?operator_a=Highway%20Kings&operator_b=Coastline%20Express -> 200 (identical)
GET /routes/1/timetable?operator_a=Highway%20Kings&operator_b=Nobody -> 200 (trip_ids [2, 4])
GET /routes/999/timetable?operator_a=Highway%20Kings&operator_b=Nobody -> 404 {"detail": "Route not found"}

C3 Free-Text AI Trip Search (LLM_MODE=mock):
"Pune to Goa under 800" -> 200 parsed={"origin": "Pune", "destination": "Goa", "max_fare_inr": 800, "bus_type": null}, total=2, ids=[42, 43]
"I need an AC sleeper from Mumbai to Goa below INR 1,200" -> 200 parsed={"origin": "Mumbai", "destination": "Goa", "max_fare_inr": 1200, "bus_type": "AC Sleeper"}, total=0, ids=[]
"non ac bus Hyderabad to Pune" -> 200 parsed={"origin": "Hyderabad", "destination": "Pune", "max_fare_inr": null, "bus_type": "Non-AC Seater"}, total=2, ids=[47, 48]
"anything leaving Chennai" -> 200 parsed={"origin": "Chennai", "destination": null, "max_fare_inr": null, "bus_type": null}, total=4, ids=[7, 8, 9, 10]
"cheap bus to Bengaluru within 600 rupees" -> 200 parsed={"origin": null, "destination": "Bengaluru", "max_fare_inr": 600, "bus_type": null}, total=3, ids=[8, 9, 10]
"hello there" -> 502 {"detail": "Model returned an empty reply"}
"Delhi to Jaipur under 500" -> 502 {"detail": "Model returned an empty reply"}

C4 Cosine Similarity & Policy Search:
cosine_similarity([1, 0], [1, 0]) -> 1.0
cosine_similarity([1, 0], [0, 1]) -> 0.0
cosine_similarity([0, 0], [1, 1]) -> 0.0
cosine_similarity([1, 2, 3], [2, 4, 6]) -> 1.0
cosine_similarity([1, 1, 0], [1, 0, 1]) -> 0.4999999999999999 (math.isclose(..., 0.5, abs_tol=1e-9) True)

GET /advisories/search?q=refund+for+cancelling+a+ticket&top_k=3 -> 200
[{"id": 1, "title": "Cancellation and refund policy", "score": 0.4042}, {"id": 3, "title": "Boarding time", "score": 0.3397}, {"id": 8, "title": "Delayed departure", "score": 0.2981}]

GET /advisories/search?q=luggage+kg+allowance&top_k=3 -> 200
[{"id": 2, "title": "Luggage allowance", "score": 0.6236}, {"id": 6, "title": "Rest stops", "score": 0.2722}, {"id": 3, "title": "Boarding time", "score": 0.2265}]

GET /advisories/search?q=pay+seat+hold+within+minutes&top_k=3 -> 200
[{"id": 5, "title": "Seat hold timer", "score": 0.6025}, {"id": 7, "title": "Child fares", "score": 0.2683}, {"id": 3, "title": "Boarding time", "score": 0.2631}]

GET /advisories/search?q=child+ticket&top_k=3 -> 200
[{"id": 7, "title": "Child fares", "score": 0.4243}, {"id": 3, "title": "Boarding time", "score": 0.2774}, {"id": 8, "title": "Delayed departure", "score": 0.1826}]

GET /advisories/search?q=ab -> 422
```

---

### Part D — Browser Client Checkpoints (`F1`–`F10`)

- **F1 (Observed in headless Chromium at `http://localhost:5500` against `http://127.0.0.1:8000`):**
  - `#message`: `40 trips found`
  - `#trip-list`: `10` `<article class="trip-card">` elements rendered (`ids 2, 3, 4, 5, 7, 8, 9, 10, 12, 13`).
- **Static DOM/CSS/JS Checks on `frontend/`:**
  - Verified required element IDs (`login-form`, `email`, `password`, `search-form`, `origin`, `destination`, `max-fare`, `message`, `trip-list`), no inline `style=` or `on*=` attributes, `display: flex` + `justify-content: space-between` on `.navbar`, `display: grid` + `grid-template-columns: repeat(auto-fit, minmax(220px, 1fr))` + `gap: 1rem` on `#trip-list`, zero `innerHTML` usage, and single delegated `click` listener on `#trip-list`.
- **Live HTTP Sequence Backing `F2`–`F10` (fresh DB at `http://127.0.0.1:8000`):**
  - `F2`: `GET /trips?origin=Pune&destination=Goa` -> `200`, `total=4`, first card trip `42` (`Pune to Goa`, `fare_inr=620`, `seats_left=41`).
  - `F3`: Input validation in `frontend/js/app.js` (`isPositiveWholeNumber`) rejects `abc` and `0` client-side with `Max fare must be a positive whole number` before calling `fetch`.
  - `F4`: `GET /trips?max_fare=600` -> `200`, `total=12`, `10` items on page 1.
  - `F5`: `GET /trips?origin=Delhi` -> `200`, `total=0`, `items=[]` (renders `<p class="empty">No trips found</p>`).
  - `F6`: Missing `seatdesk_token` check in `#trip-list` click handler sets `Please log in first` before calling `fetch`.
  - `F7`: `POST /auth/login` (`diya@mail.test`, wrong password) -> `401 {"detail": "Wrong email or password"}` (nothing stored in `seatdesk_token`).
  - `F8`: `POST /auth/login` (`diya@mail.test`, `SeatDesk@2026`) -> `200`, 3-part JWT (2 dots).
  - `F9`: `POST /bookings` `{"trip_id": 42, "seats": 1}` -> `201 {"id": 111, "trip_id": 42, "passenger_id": 6, "seats": 1, "amount_inr": 620, "status": "held", "created_at": "2026-12-01 09:00:00"}` (`#message` holds `Seat held: booking #111, INR 620`, reload runs `loadTrips(false)` so `#message` is preserved).
  - `F10`: Reload `GET /trips?origin=Pune&destination=Goa` -> `200`, trip `42` `seats_left=40`.
- **Note on Interactive Browser Automation (`F2`–`F10`):** Interactive Chrome DevTools click/form steps `F2`–`F10` could not be driven automatically in this session because `chrome_devtools` MCP was unavailable; run steps `F1`–`F10` in Chrome at `http://localhost:5500` after starting both servers as shown in Section 1.
