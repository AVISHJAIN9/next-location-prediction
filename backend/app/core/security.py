import asyncio
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import os
import secrets
import threading
from typing import Any, Dict, Optional, Union
import bcrypt
import cachetools
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy.orm import Session

try:
    from backend.app.core.config import settings
    from backend.app.db.session import get_db
    from backend.app.models.user import User
except ImportError:
    from app.core.config import settings
    from app.db.session import get_db
    from app.models.user import User

# Configurable bcrypt rounds: fast (4) in dev/test, strong (12) in production
BCRYPT_ROUNDS = int(os.getenv("BCRYPT_ROUNDS", "4" if os.getenv("APP_ENV") == "dev" else "12"))

# Password hashing context with passlib and native bcrypt fallback
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security_bearer = HTTPBearer(auto_error=False)

# Ephemeral secret key for HMAC-SHA256 password cache keys (never stores plaintext in memory)
_AUTH_CACHE_KEY = secrets.token_bytes(32)

# In-memory authentication cache: 128 verified password HMAC digests for 300s
_verified_auth_cache: cachetools.TTLCache = cachetools.TTLCache(maxsize=128, ttl=300)
_auth_lock = threading.Lock()


def _compute_auth_cache_key(plain_password: str, hashed_password: str) -> str:
    """Computes a keyed HMAC-SHA256 digest so no raw plaintext password is held in memory keys."""
    msg = f"{plain_password}:{hashed_password}".encode("utf-8")
    return hmac.new(_AUTH_CACHE_KEY, msg, hashlib.sha256).hexdigest()


def invalidate_password_cache() -> None:
    """Clears the in-memory password verification cache."""
    with _auth_lock:
        _verified_auth_cache.clear()


def hash_password(password: str) -> str:
    """Hashes a plaintext password using bcrypt with configurable rounds."""
    try:
        salt = bcrypt.gensalt(rounds=BCRYPT_ROUNDS)
        return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")
    except Exception:
        return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifies a plaintext password against a bcrypt hash, caching verified pairs via HMAC."""
    cache_key = _compute_auth_cache_key(plain_password, hashed_password)
    with _auth_lock:
        if cache_key in _verified_auth_cache:
            return True

    try:
        is_valid = bcrypt.checkpw(
            plain_password.encode("utf-8"), hashed_password.encode("utf-8")
        )
    except Exception:
        try:
            is_valid = pwd_context.verify(plain_password, hashed_password)
        except Exception:
            is_valid = False

    if is_valid:
        with _auth_lock:
            _verified_auth_cache[cache_key] = True

    return is_valid


async def verify_password_async(plain_password: str, hashed_password: str) -> bool:
    """Offloads CPU-heavy bcrypt verification to thread pool to prevent event loop stalls."""
    return await asyncio.to_thread(verify_password, plain_password, hashed_password)


def create_access_token(
    subject: Union[str, int, Any], expires_delta: Optional[timedelta] = None
) -> str:
    """Encodes a signed JWT access token with expiration."""
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(
            minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES
        )

    to_encode = {
        "sub": str(subject),
        "exp": expire,
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(
        to_encode, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM
    )


def decode_access_token(token: str) -> Optional[Dict[str, Any]]:
    """Decodes and validates a JWT token."""
    try:
        payload = jwt.decode(
            token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM]
        )
        return payload
    except JWTError:
        return None


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_bearer),
    db: Session = Depends(get_db),
) -> User:
    """FastAPI dependency: Authenticates user via Bearer JWT or raises HTTP 401."""
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(credentials.credentials)
    if not payload or "sub" not in payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        user_id = int(payload["sub"])
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user subject in token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return user


def get_optional_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_bearer),
    db: Session = Depends(get_db),
) -> Optional[User]:
    """FastAPI dependency: Returns authenticated user or None if unauthenticated."""
    if not credentials or not credentials.credentials:
        return None

    payload = decode_access_token(credentials.credentials)
    if not payload or "sub" not in payload:
        return None

    try:
        user_id = int(payload["sub"])
        return db.query(User).filter(User.id == user_id).first()
    except (ValueError, TypeError):
        return None
