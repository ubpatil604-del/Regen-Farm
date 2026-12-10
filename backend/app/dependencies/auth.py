"""Supabase Auth JWT verification dependency for FastAPI routes."""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import Any, Optional

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import Client

from app.db import get_db

logger = logging.getLogger("rfin.auth")

_BEARER_SCHEME = HTTPBearer(auto_error=False)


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

    try:
        user_resp = db.auth.get_user(token)
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("Supabase JWT verification failed: %s", exc)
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

    return _build_authenticated_user(user_obj)
