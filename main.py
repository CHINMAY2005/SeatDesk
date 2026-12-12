"""FastAPI REST API for SeatDesk intercity bus seat booking."""
import logging
import time
from datetime import datetime, timedelta

from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, Query, Request, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

import seed_data
from db import Base, engine, get_db
from models import Booking, Ledger, Route, Trip, User
from schemas import (
    BookingCreate,
    BookingOut,
    BookingPageOut,
    BookingStatusUpdate,
    CancelBookingOut,
    HealthOut,
    LoginRequest,
    OperatorSummaryOut,
    RegisterRequest,
    ReleaseStaleHoldsOut,
    TokenResponse,
    TripOut,
    TripPageOut,
    UserOut,
)
from security import (
    create_access_token,
    get_current_user,
    hash_password,
    require_roles,
    verify_password,
)

FMT = "%Y-%m-%d %H:%M:%S"
DESK_NOW = seed_data.DESK_NOW
ACTIVE_BOOKING_STATUSES = ("held", "confirmed", "boarded", "completed")

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("seatdesk")


def hours_until(departure_at: str, now: str) -> float:
    """Return signed hours between desk time `now` and `departure_at`."""
    return (datetime.strptime(departure_at, FMT) - datetime.strptime(now, FMT)).total_seconds() / 3600


def _stale_hold_cutoff() -> str:
    return (datetime.strptime(DESK_NOW, FMT) - timedelta(minutes=15)).strftime(FMT)


Base.metadata.create_all(bind=engine)

app = FastAPI(title="SeatDesk API", version="1.0.0")


@app.middleware("http")
async def process_time_and_logging_middleware(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    elapsed = time.perf_counter() - start
    response.headers["X-Process-Time"] = f"{elapsed:.6f}"
    logger.info("%s %s -> %s (%.6fs)", request.method, request.url.path, response.status_code, elapsed)
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5500"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _booked_seats_by_trip(db: Session, trip_ids: list[int]) -> dict[int, int]:
    """Return total active booked seats per trip id."""
    if not trip_ids:
        return {}
    rows = (
        db.query(Booking.trip_id, func.coalesce(func.sum(Booking.seats), 0))
        .filter(Booking.trip_id.in_(trip_ids), Booking.status.in_(ACTIVE_BOOKING_STATUSES))
        .group_by(Booking.trip_id)
        .all()
    )
    return {trip_id: int(total) for trip_id, total in rows}


def _trip_to_out(trip: Trip, booked_seats: int) -> TripOut:
    return TripOut(
        id=trip.id,
        origin=trip.route.origin,
        destination=trip.route.destination,
        operator=trip.operator,
        departure_at=trip.departure_at,
        bus_type=trip.bus_type,
        fare_inr=trip.fare_inr,
        seats_left=trip.total_seats - booked_seats,
    )


def _build_trips_query(
    db: Session,
    origin: str | None = None,
    destination: str | None = None,
    bus_type: str | None = None,
    max_fare: int | None = None,
):
    query = (
        db.query(Trip)
        .join(Route)
        .options(joinedload(Trip.route))
        .filter(Trip.departure_at >= DESK_NOW)
    )
    if origin:
        query = query.filter(func.lower(Route.origin) == origin.lower())
    if destination:
        query = query.filter(func.lower(Route.destination) == destination.lower())
    if bus_type:
        query = query.filter(func.lower(Trip.bus_type) == bus_type.lower())
    if max_fare is not None:
        query = query.filter(Trip.fare_inr <= max_fare)
    return query.order_by(Trip.id.asc())


def _serialize_trips(db: Session, trips: list[Trip]) -> list[TripOut]:
    booked_map = _booked_seats_by_trip(db, [t.id for t in trips])
    return [_trip_to_out(t, booked_map.get(t.id, 0)) for t in trips]


@app.get("/health", response_model=HealthOut)
def health_check():
    return HealthOut(status="ok")


@app.post("/auth/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(body: RegisterRequest, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == body.email).first()
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email already registered")

    user = User(
        email=body.email,
        password_hash=hash_password(body.password),
        full_name=body.full_name,
        role="passenger",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return TokenResponse(access_token=create_access_token(user.id, user.role))


@app.post("/auth/login", response_model=TokenResponse)
def login(body: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == body.email).first()
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Wrong email or password")
    return TokenResponse(access_token=create_access_token(user.id, user.role))


@app.get("/auth/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@app.get("/trips", response_model=TripPageOut)
def list_trips(
    origin: str | None = None,
    destination: str | None = None,
    bus_type: str | None = None,
    max_fare: int | None = Query(default=None, gt=0),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
):
    query = _build_trips_query(db, origin=origin, destination=destination, bus_type=bus_type, max_fare=max_fare)
    total = query.count()
    trips = query.offset((page - 1) * limit).limit(limit).all()
    return TripPageOut(items=_serialize_trips(db, trips), total=total, page=page, limit=limit)


@app.get("/trips/{trip_id}", response_model=TripOut)
def get_trip(trip_id: int, db: Session = Depends(get_db)):
    trip = db.query(Trip).options(joinedload(Trip.route)).filter(Trip.id == trip_id).first()
    if trip is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found")
    booked = _booked_seats_by_trip(db, [trip.id]).get(trip.id, 0)
    return _trip_to_out(trip, booked)
