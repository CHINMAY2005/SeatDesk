"""Repeatable database seed loader for SeatDesk."""
import bcrypt
from sqlalchemy import text

import seed_data
from db import Base, SessionLocal, engine
from models import Booking, Ledger, Route, Trip, User


def load() -> dict[str, int]:
    """Drop and recreate all tables, then load deterministic seed data."""
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    data = seed_data.build()
    password_bytes = data["demo_password"].encode("utf-8")

    db = SessionLocal()
    try:
        users = [
            User(
                id=row["id"],
                email=row["email"],
                password_hash=bcrypt.hashpw(password_bytes, bcrypt.gensalt()).decode("utf-8"),
                full_name=row["full_name"],
                role=row["role"],
            )
            for row in data["users"]
        ]
        db.add_all(users)
        db.flush()

        routes = [Route(**row) for row in data["routes"]]
        db.add_all(routes)
        db.flush()

        trips = [Trip(**row) for row in data["trips"]]
        db.add_all(trips)
        db.flush()

        bookings = [Booking(**row) for row in data["bookings"]]
        db.add_all(bookings)
        db.flush()

        ledger_entries = [Ledger(**row) for row in data["ledger"]]
        db.add_all(ledger_entries)
        db.commit()

        if engine.dialect.name == "postgresql":
            for table in ("users", "routes", "trips", "bookings", "ledger"):
                db.execute(
                    text(
                        f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), "
                        f"COALESCE((SELECT MAX(id) FROM {table}), 1))"
                    )
                )
            db.commit()

        return {
            "users": len(users),
            "routes": len(routes),
            "trips": len(trips),
            "bookings": len(bookings),
            "ledger": len(ledger_entries),
        }
    finally:
        db.close()


if __name__ == "__main__":
    counts = load()
    print(
        f"loaded: users={counts['users']} routes={counts['routes']} "
        f"trips={counts['trips']} bookings={counts['bookings']} ledger={counts['ledger']}"
    )
