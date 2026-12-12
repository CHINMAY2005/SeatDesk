"""Password hashing, JWT creation/verification, and role-based dependencies."""
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

import bcrypt
import jwt
from dotenv import load_dotenv
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from db import get_db
from models import User

load_dotenv(Path(__file__).resolve().parent / ".env")
load_dotenv()

bearer_scheme = HTTPBearer(auto_error=False)


def _get_jwt_secret() -> str:
    secret = os.getenv("JWT_SECRET")
    if not secret:
        raise RuntimeError("JWT_SECRET environment variable is not set")
    return secret


def _get_jwt_algorithm() -> str:
    return os.getenv("JWT_ALGORITHM") or "HS256"


def _get_expire_minutes() -> int:
    return int(os.getenv("JWT_EXPIRE_MINUTES") or "60")


def hash_password(password: str) -> str:
    """Hash a password with bcrypt after checking the 72-byte bcrypt limit."""
    pw_bytes = password.encode("utf-8")
    if len(pw_bytes) > 72:
        raise ValueError("Password exceeds 72 bytes")
    return bcrypt.hashpw(pw_bytes, bcrypt.gensalt()).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plain password against a bcrypt hash without crashing on >72 bytes."""
    pw_bytes = plain_password.encode("utf-8")
    if len(pw_bytes) > 72:
        return False
    try:
        return bcrypt.checkpw(pw_bytes, password_hash.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(user_id: int, role: str) -> str:
    """Create a signed HS256 JWT storing user id as string sub, role, and wall-clock exp."""
    expire = datetime.now(timezone.utc) + timedelta(minutes=_get_expire_minutes())
    payload = {
        "sub": str(user_id),
        "role": role,
        "exp": expire,
    }
    return jwt.encode(payload, _get_jwt_secret(), algorithm=_get_jwt_algorithm())


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Resolve and validate the authenticated user from the Bearer JWT."""
    auth_headers = {"WWW-Authenticate": "Bearer"}
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
            headers=auth_headers,
        )

    try:
        payload = jwt.decode(credentials.credentials, _get_jwt_secret(), algorithms=[_get_jwt_algorithm()])
        user_id = int(payload["sub"])
    except (jwt.InvalidTokenError, KeyError, TypeError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers=auth_headers,
        )

    user = db.get(User, user_id)
    if user is None or payload.get("role") != user.role:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers=auth_headers,
        )
    return user


def require_roles(*roles: str):
    """Build a FastAPI dependency enforcing that the current user has one of the given roles."""
    def _role_dependency(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions",
            )
        return current_user

    return _role_dependency
