"""Supabase Auth JWT verification dependency for FastAPI routes."""

from __future__ import annotations

import hashlib
import logging
import threading
import time
from dataclasses import dataclass, field
from typing import Any, Optional

import httpx
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import Client

from app.db import get_db

logger = logging.getLogger("rfin.auth")

_BEARER_SCHEME = HTTPBearer(auto_error=False)
_TOKEN_CACHE_TTL_SEC = 60.0
_CACHE_LOCK = threading.Lock()
_VERIFIED_TOKEN_CACHE: dict[tuple[int, str], tuple[AuthenticatedUser, float]] = {}


def _is_transient_auth_error(exc: Exception) -> bool:
    if isinstance(exc, (httpx.TimeoutException, httpx.ConnectError, httpx.RemoteProtocolError, httpx.NetworkError)):
        return True
    msg = str(exc).lower()
    return any(
        needle in msg
        for needle in (
            "timed out",
            "timeout",
            "handshake",
            "connectionterminated",
            "connection reset",
            "connection aborted",
            "temporarily unavailable",
        )
    )


@dataclass(frozen=True)
class AuthenticatedUser:
    id: str
    email: Optional[str]
    full_name: str
    avatar_url: Optional[str] = None
    auth_provider: str = "email"
    phone: Optional[str] = None
    raw_user_metadata: dict[str, Any] = field(default_factory=dict)
    raw_app_metadata: dict[str, Any] = field(default_factory=dict)


def _extract_attr_or_key(obj: Any, key: str, default: Any = None) -> Any:
    if isinstance(obj, dict):
        return obj.get(key, default)
    return getattr(obj, key, default)


def _build_authenticated_user(user_obj: Any) -> AuthenticatedUser:
    uid = str(_extract_attr_or_key(user_obj, "id", "") or "").strip()
    if not uid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authenticated user payload missing subject ID.",
        )
    email_raw = _extract_attr_or_key(user_obj, "email")
    email = str(email_raw).strip() if email_raw else None

    user_meta = dict(_extract_attr_or_key(user_obj, "user_metadata") or {})
    app_meta = dict(_extract_attr_or_key(user_obj, "app_metadata") or {})

    full_name = str(
        user_meta.get("full_name")
        or user_meta.get("name")
        or (email.split("@", 1)[0] if email and "@" in email else "")
        or "Gadag Farmer"
    ).strip()

    avatar_raw = user_meta.get("avatar_url") or user_meta.get("picture")
    avatar_url = str(avatar_raw).strip() if avatar_raw else None

    provider = str(app_meta.get("provider") or "email").strip() or "email"
    phone_raw = _extract_attr_or_key(user_obj, "phone") or user_meta.get("phone")
    phone = str(phone_raw).strip() if phone_raw else None

    return AuthenticatedUser(
        id=uid,
        email=email,
        full_name=full_name,
        avatar_url=avatar_url,
        auth_provider=provider,
        phone=phone,
        raw_user_metadata=user_meta,
        raw_app_metadata=app_meta,
    )


def get_current_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_BEARER_SCHEME),
    db: Client = Depends(get_db),
) -> AuthenticatedUser:
    """Validate Supabase Bearer JWT and return verified AuthenticatedUser."""
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Provide a valid Bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials.strip()
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Empty Bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token_key = (id(db), hashlib.sha256(token.encode("utf-8")).hexdigest())
    now = time.monotonic()
    with _CACHE_LOCK:
        cached = _VERIFIED_TOKEN_CACHE.get(token_key)
        if cached and cached[1] > now:
            return cached[0]

    user_resp = None
    last_exc: Optional[Exception] = None
    for attempt in range(2):
        try:
            user_resp = db.auth.get_user(token)
            last_exc = None
            break
        except HTTPException:
            raise
        except Exception as exc:
            last_exc = exc
            if attempt == 0 and _is_transient_auth_error(exc):
                logger.warning("Transient Supabase auth error (%s); retrying once.", exc)
                time.sleep(0.25)
                continue
            break

    if last_exc is not None:
        if _is_transient_auth_error(last_exc):
            logger.warning("Supabase Auth unreachable: %s", last_exc)
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Authentication service temporarily unreachable. Please retry.",
            )
        logger.warning("Supabase JWT verification failed: %s", last_exc)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication session.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_obj = getattr(user_resp, "user", None)
    if user_obj is None and isinstance(user_resp, dict):
        user_obj = user_resp.get("user")
    if user_obj is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token could not be resolved to an active user.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    authed_user = _build_authenticated_user(user_obj)
    with _CACHE_LOCK:
        if len(_VERIFIED_TOKEN_CACHE) > 256:
            expired = [k for k, (_, exp) in _VERIFIED_TOKEN_CACHE.items() if exp <= now]
            for k in expired:
                _VERIFIED_TOKEN_CACHE.pop(k, None)
        _VERIFIED_TOKEN_CACHE[token_key] = (authed_user, now + _TOKEN_CACHE_TTL_SEC)
    return authed_user
